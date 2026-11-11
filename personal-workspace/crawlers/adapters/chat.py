"""Adapter for prompts.chat API crawler.

Implements discovery, extraction, media download, incremental sync, and reconciliation
strictly adhering to the prompt crawler protocol and contracts.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import os
import re
import sqlite3
import time
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple
from urllib.parse import urlparse

import requests

from crawlers.common.hash import compute_content_hash
from crawlers.common.http import (
    HttpSecurityError,
    SafeHttpClient,
    download_media_to_staging,
)
from crawlers.common.protocol import (
    ALLOWED_MEDIA_HOSTS,
    ALLOWED_PAGE_HOSTS,
    MODEL_ALIAS_MAP,
    NORMALIZED_PROMPT_TYPES,
    SAFE_ID_REGEX,
    AdapterItem,
    AdapterMediaItem,
    AdapterRequest,
    JsonlEmitter,
    is_safe_path_segment,
    parse_source_timestamp,
    redact_log_message,
    redact_url,
)

PROMPTS_CHAT_API_URL = "https://prompts.chat/api/prompts"
PROMPTS_CHAT_SITE_URL = "https://prompts.chat"

# Allowed hostnames: page hosts + the 6 allowed media CDN hosts
PROMPTS_CHAT_ALLOWED_HOSTS: Set[str] = {
    h.lower()
    for h in set(ALLOWED_PAGE_HOSTS.get("prompts-chat", ()))
    | set(ALLOWED_MEDIA_HOSTS.get("prompts-chat", ()))
}


class AdapterCancelledError(RuntimeError):
    """Raised when run is cancelled by signal."""


class AdapterTimeoutError(RuntimeError):
    """Raised when run exceeds timeoutSec."""


class DeadlineTracker:
    def __init__(self, timeout_sec: Optional[float]):
        self.timeout_sec = float(timeout_sec) if timeout_sec is not None else 300.0
        self.start_time = time.monotonic()
        self.deadline = self.start_time + self.timeout_sec

    @property
    def is_expired(self) -> bool:
        return time.monotonic() >= self.deadline

    @property
    def remaining_sec(self) -> float:
        return max(0.0, self.deadline - time.monotonic())

    def check(self, context_msg: str = "") -> None:
        if self.is_expired:
            elapsed = time.monotonic() - self.start_time
            msg = f"Timeout limit reached ({elapsed:.1f}s >= {self.timeout_sec}s)"
            if context_msg:
                msg += f" during {context_msg}"
            raise AdapterTimeoutError(msg)

    def capped_timeout(self, default_timeout_sec: float = 30.0) -> float:
        return max(0.5, min(default_timeout_sec, self.remaining_sec))

GENERIC_TITLES: Set[str] = {
    "prompt 1",
    "new prompt",
    "untitled",
    "chatgpt prompt",
    "ai prompt",
    "prompt",
    "test prompt",
    "untitled prompt",
    "my prompt",
}

TYPE_MAP: Dict[str, str] = {
    "TEXT": "text",
    "IMAGE": "image",
    "SKILL": "skill",
    "VIDEO": "video",
    "TASTE": "taste",
    "AUDIO": "audio",
    "STRUCTURED": "structured",
}

CF_CHALLENGE_KEYWORDS: Tuple[str, ...] = (
    "just a moment",
    "challenges.cloudflare.com",
    "turnstile",
    "security verification",
    "cf-chl-widget",
    "cf_chl_opt",
    "cloudflare",
)


def is_cloudflare_challenge(status_code: int, body_text: str) -> bool:
    """Detects whether an HTTP response is an anti-bot Cloudflare Challenge."""
    if status_code in (403, 503):
        lower = body_text.lower()
        return any(kw in lower for kw in CF_CHALLENGE_KEYWORDS)
    return False


def resolve_title(
    raw_title: Optional[str], prompt_text: str, slug: Optional[str]
) -> Tuple[str, bool]:
    """Resolves prompt title or generates one from slug / prompt text if generic."""
    if raw_title and raw_title.strip():
        trimmed = raw_title.strip()
        if trimmed.lower() not in GENERIC_TITLES:
            return trimmed, False

    # Slug fallback
    if slug and slug.strip():
        slug_title = " ".join(slug.replace("-", " ").split()).title()
        if len(slug_title) > 3 and slug_title.lower() not in GENERIC_TITLES:
            return slug_title, True

    # Prompt text fallback
    clean_text = re.sub(r'[#*`_{}\[\]()"]', " ", prompt_text or "")
    words = [w for w in clean_text.split() if len(w) > 1]
    if words:
        generated = " ".join(words[:10]).capitalize()
        if len(generated) > 10:
            return generated, True

    return "AI Task Assistant Prompt", True


def extract_tags(raw_tags: Any) -> List[str]:
    """Extracts tag strings from raw tags list or dict."""
    tags: List[str] = []
    if isinstance(raw_tags, list):
        for t in raw_tags:
            if isinstance(t, dict):
                inner = t.get("tag")
                if isinstance(inner, dict) and inner.get("name"):
                    tags.append(str(inner["name"]).strip())
                elif t.get("name"):
                    tags.append(str(t["name"]).strip())
                elif t.get("slug"):
                    tags.append(str(t["slug"]).strip())
            elif isinstance(t, str) and t.strip():
                tags.append(t.strip())
    elif isinstance(raw_tags, str) and raw_tags.strip():
        tags.append(raw_tags.strip())

    seen: Set[str] = set()
    deduped: List[str] = []
    for tag in tags:
        if tag and tag not in seen:
            seen.add(tag)
            deduped.append(tag)
    return deduped


def extract_categories(cat_obj: Any) -> List[str]:
    """Extracts category strings handling parent-child hierarchy."""
    categories: List[str] = []
    if isinstance(cat_obj, dict):
        cat_name = cat_obj.get("name")
        parent = cat_obj.get("parent")
        if isinstance(parent, dict) and parent.get("name"):
            cat_str = f"{parent['name']} > {cat_name}" if cat_name else str(parent["name"])
        else:
            cat_str = str(cat_name) if cat_name else ""
        if cat_str.strip():
            categories.append(cat_str.strip())
    elif isinstance(cat_obj, str) and cat_obj.strip():
        categories.append(cat_obj.strip())
    elif isinstance(cat_obj, list):
        for c in cat_obj:
            if isinstance(c, str) and c.strip():
                categories.append(c.strip())
    return categories


def extract_author(raw_author: Any) -> Optional[Dict[str, Any]]:
    """Extracts author metadata preserving external avatar URLs."""
    if not isinstance(raw_author, dict):
        return None
    username = raw_author.get("username")
    author_id = raw_author.get("id")
    avatar = raw_author.get("avatar") or raw_author.get("avatarUrl")
    profile_url = f"{PROMPTS_CHAT_SITE_URL}/@{username}" if username else None
    verified = raw_author.get("verified")
    return {
        "id": str(author_id) if author_id is not None else None,
        "name": str(raw_author["name"]) if raw_author.get("name") is not None else None,
        "username": str(username) if username is not None else None,
        "profileUrl": profile_url,
        "avatarUrl": str(avatar) if avatar is not None else None,
        "verified": bool(verified) if isinstance(verified, bool) else None,
    }


def normalize_type(raw_type: Optional[str], media_url: Optional[str] = None) -> str:
    """Maps raw type string to normalized prompt type."""
    t = (raw_type or "").upper().strip()
    if t in TYPE_MAP:
        return TYPE_MAP[t]
    if t.lower() in NORMALIZED_PROMPT_TYPES:
        return t.lower()
    if media_url:
        lower_m = media_url.lower()
        if any(lower_m.endswith(ext) for ext in [".mp4", ".webm", ".mov", ".m4v"]):
            return "video"
        if any(lower_m.endswith(ext) for ext in [".jpg", ".jpeg", ".png", ".webp", ".gif"]):
            return "image"
    return "other"


def extract_thumbnail_from_video(video_path: str, thumbnail_path: str) -> bool:
    """Extracts a video frame using OpenCV and saves as webp image."""
    try:
        import cv2

        cap = cv2.VideoCapture(str(video_path))
        if not cap.isOpened():
            return False

        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        target_frame = min(max(int(total_frames * 0.1), 0), max(total_frames - 1, 0))
        cap.set(cv2.CAP_PROP_POS_FRAMES, target_frame)
        success, frame = cap.read()
        if not success:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            success, frame = cap.read()
        cap.release()

        if success and frame is not None:
            os.makedirs(os.path.dirname(os.path.abspath(thumbnail_path)), exist_ok=True)
            cv2.imwrite(str(thumbnail_path), frame, [cv2.IMWRITE_WEBP_QUALITY, 90])
            return os.path.exists(thumbnail_path) and os.path.getsize(thumbnail_path) > 0
    except Exception:
        return False
    return False


def process_media(
    source_identity: str,
    raw_type: str,
    normalized_type: str,
    media_url: Optional[str],
    staging_dir: str,
    http_client: SafeHttpClient,
    download_media: bool,
    counters: Dict[str, int],
) -> List[AdapterMediaItem]:
    """Downloads media into stagingDir, deriving video thumbnail when applicable."""
    if not media_url or not media_url.strip():
        return []

    url = media_url.strip()
    media_items: List[AdapterMediaItem] = []

    lower_url = url.lower()
    is_video = normalized_type == "video" or any(
        lower_url.endswith(ext) for ext in [".mp4", ".webm", ".mov", ".m4v"]
    )

    if is_video:
        expected_mime = "video/webm" if ".webm" in lower_url else "video/mp4"

        if not download_media:
            counters["mediaPending"] += 1
            return [
                AdapterMediaItem(
                    media_key=f"{source_identity}-video",
                    role="video",
                    position=0,
                    remote_url=url,
                    status="pending",
                    mapping_confidence="exact",
                    expected_mime=expected_mime,
                )
            ]

        staged_video_rel = f"media/{source_identity}/video_01.mp4"
        try:
            rel_path, byte_size, sha256_hex = download_media_to_staging(
                http_client=http_client,
                remote_url=url,
                staging_dir=staging_dir,
                staged_relative_path=staged_video_rel,
            )
            counters["mediaReady"] += 1
            video_item = AdapterMediaItem(
                media_key=f"{source_identity}-video",
                role="video",
                position=0,
                remote_url=url,
                status="ready",
                mapping_confidence="exact",
                staged_relative_path=rel_path,
                expected_mime=expected_mime,
                bytes=byte_size,
                sha256=sha256_hex,
            )
            media_items.append(video_item)

            # Derive thumbnail using OpenCV
            staged_thumb_rel = f"media/{source_identity}/thumbnail.webp"
            video_abs = os.path.abspath(os.path.join(staging_dir, rel_path))
            thumb_abs = os.path.abspath(os.path.join(staging_dir, staged_thumb_rel))
            if extract_thumbnail_from_video(video_abs, thumb_abs):
                thumb_bytes = os.path.getsize(thumb_abs)
                with open(thumb_abs, "rb") as tf:
                    thumb_sha = hashlib.sha256(tf.read()).hexdigest().lower()
                counters["mediaReady"] += 1
                thumb_item = AdapterMediaItem(
                    media_key=f"{source_identity}-thumb",
                    role="derived_thumbnail",
                    position=1,
                    remote_url=url,
                    status="ready",
                    mapping_confidence="derived",
                    staged_relative_path=staged_thumb_rel,
                    expected_mime="image/webp",
                    bytes=thumb_bytes,
                    sha256=thumb_sha,
                )
                media_items.append(thumb_item)

        except HttpSecurityError as se:
            counters["restricted"] += 1
            counters["mediaFailed"] += 1
            media_items.append(
                AdapterMediaItem(
                    media_key=f"{source_identity}-video",
                    role="video",
                    position=0,
                    remote_url=url,
                    status="restricted",
                    mapping_confidence="exact",
                    expected_mime=expected_mime,
                    error=str(se),
                )
            )
        except (AdapterTimeoutError, AdapterCancelledError):
            raise
        except Exception as e:
            counters["mediaFailed"] += 1
            media_items.append(
                AdapterMediaItem(
                    media_key=f"{source_identity}-video",
                    role="video",
                    position=0,
                    remote_url=url,
                    status="failed",
                    mapping_confidence="exact",
                    expected_mime=expected_mime,
                    error=str(e),
                )
            )

    else:
        # Image asset
        ext = ".jpg"
        expected_mime = "image/jpeg"
        for candidate_ext, mime in [
            (".webp", "image/webp"),
            (".png", "image/png"),
            (".gif", "image/gif"),
            (".jpeg", "image/jpeg"),
            (".jpg", "image/jpeg"),
        ]:
            if candidate_ext in lower_url:
                ext = candidate_ext
                expected_mime = mime
                break

        if not download_media:
            counters["mediaPending"] += 1
            return [
                AdapterMediaItem(
                    media_key=f"{source_identity}-image",
                    role="image",
                    position=0,
                    remote_url=url,
                    status="pending",
                    mapping_confidence="exact",
                    expected_mime=expected_mime,
                )
            ]

        staged_img_rel = f"media/{source_identity}/image_01{ext}"
        try:
            rel_path, byte_size, sha256_hex = download_media_to_staging(
                http_client=http_client,
                remote_url=url,
                staging_dir=staging_dir,
                staged_relative_path=staged_img_rel,
            )
            counters["mediaReady"] += 1
            media_items.append(
                AdapterMediaItem(
                    media_key=f"{source_identity}-image",
                    role="image",
                    position=0,
                    remote_url=url,
                    status="ready",
                    mapping_confidence="exact",
                    staged_relative_path=rel_path,
                    expected_mime=expected_mime,
                    bytes=byte_size,
                    sha256=sha256_hex,
                )
            )
        except HttpSecurityError as se:
            counters["restricted"] += 1
            counters["mediaFailed"] += 1
            media_items.append(
                AdapterMediaItem(
                    media_key=f"{source_identity}-image",
                    role="image",
                    position=0,
                    remote_url=url,
                    status="restricted",
                    mapping_confidence="exact",
                    expected_mime=expected_mime,
                    error=str(se),
                )
            )
        except (AdapterTimeoutError, AdapterCancelledError):
            raise
        except Exception as e:
            counters["mediaFailed"] += 1
            media_items.append(
                AdapterMediaItem(
                    media_key=f"{source_identity}-image",
                    role="image",
                    position=0,
                    remote_url=url,
                    status="failed",
                    mapping_confidence="exact",
                    expected_mime=expected_mime,
                    error=str(e),
                )
            )

    return media_items


def build_adapter_item(
    raw_item: Dict[str, Any],
    staging_dir: str,
    http_client: SafeHttpClient,
    download_media: bool,
    counters: Dict[str, int],
) -> AdapterItem:
    """Builds and normalizes an AdapterItem from a raw API item."""
    raw_id = raw_item.get("id")
    source_identity = str(raw_id) if raw_id is not None else ""
    if (
        not source_identity
        or not is_safe_path_segment(source_identity)
        or not SAFE_ID_REGEX.match(source_identity)
    ):
        identity_review_status = "needs_review"
    else:
        identity_review_status = "ok"

    identity_kind = "site_id"
    slug = str(raw_item.get("slug") or "prompt")
    canonical_url = f"{PROMPTS_CHAT_SITE_URL}/prompts/{source_identity}_{slug}"

    content = (
        raw_item.get("content")
        or raw_item.get("promptText")
        or raw_item.get("prompt_text")
        or ""
    )
    prompt_text = str(content)

    raw_title = raw_item.get("title")
    title, title_generated = resolve_title(raw_title, prompt_text, slug)

    description = raw_item.get("description")
    description_str = str(description) if description is not None else None

    source_type = str(raw_item.get("type") or "TEXT")
    media_url = raw_item.get("mediaUrl") or raw_item.get("media_url")
    normalized_type = normalize_type(source_type, media_url)

    # Preserve bestWithModels in source_models
    raw_best_models = raw_item.get("bestWithModels")
    source_models: List[str] = []
    if isinstance(raw_best_models, list):
        for m in raw_best_models:
            if m and str(m).strip():
                source_models.append(str(m).strip())
    elif isinstance(raw_best_models, str) and raw_best_models.strip():
        source_models.append(raw_best_models.strip())

    source_model = source_models[0] if source_models else None
    normalized_model: Optional[str] = None
    if source_model:
        normalized_model = MODEL_ALIAS_MAP.get(source_model.lower().strip())

    categories = extract_categories(raw_item.get("category") or raw_item.get("categories"))
    tags = extract_tags(raw_item.get("tags"))
    language = raw_item.get("language") or "en"
    author = extract_author(raw_item.get("author"))

    # Content warnings and status
    content_warnings: List[str] = []
    delist_reason = raw_item.get("delistReason")
    if delist_reason:
        content_warnings.append(str(delist_reason))

    if not prompt_text.strip():
        content_status = "incomplete"
        content_warnings.append("EMPTY_PROMPT_TEXT")
    else:
        content_status = "valid"

    # Deterministic content hash computation
    hash_payload = {
        "promptText": prompt_text,
        "normalizedType": normalized_type,
        "title": title,
        "titleGenerated": title_generated,
        "description": description_str,
        "normalizedModel": normalized_model,
        "sourceModels": source_models,
        "categories": categories,
        "tags": tags,
        "language": language,
    }
    content_hash = compute_content_hash(hash_payload)

    # Strict UTC timestamps
    created_at_raw = raw_item.get("createdAt")
    created_at_iso, _ = parse_source_timestamp(created_at_raw)
    updated_at_raw = raw_item.get("updatedAt")
    updated_at_iso, _ = parse_source_timestamp(updated_at_raw)

    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    # Media items
    media = process_media(
        source_identity=source_identity,
        raw_type=source_type,
        normalized_type=normalized_type,
        media_url=media_url,
        staging_dir=staging_dir,
        http_client=http_client,
        download_media=download_media,
        counters=counters,
    )

    return AdapterItem(
        source_identity=source_identity,
        identity_kind=identity_kind,
        identity_review_status=identity_review_status,
        canonical_url=canonical_url,
        source_type=source_type,
        normalized_type=normalized_type,
        prompt_text=prompt_text,
        content_status=content_status,
        content_hash=content_hash,
        legacy_id=None,
        source_urls=[canonical_url],
        original_post_url=raw_item.get("workflowLink") or None,
        title=title,
        title_generated=title_generated,
        description=description_str,
        source_model=source_model,
        source_models=source_models,
        normalized_model=normalized_model,
        categories=categories,
        tags=tags,
        language=language,
        author=author,
        collection=None,
        content_warnings=content_warnings,
        media=media,
        scraped_at=now_iso,
        scraped_at_raw=now_iso,
        source_created_at=created_at_iso,
        source_created_at_raw=created_at_raw,
        source_updated_at=updated_at_iso,
        source_updated_at_raw=updated_at_raw,
        raw_metadata=raw_item,
    )


def extract_id_from_target(target: str) -> str:
    """Extracts prompt ID from target URL or raw identifier."""
    match = re.search(r"/prompts/([a-zA-Z0-9_.-]+?)(?:_|$)", target)
    if match:
        return match.group(1)
    return target.strip()


def run_adapter(request: AdapterRequest, emitter: JsonlEmitter) -> int:
    """Main entrypoint for prompts.chat crawler adapter.

    Exit codes:
      0: Success / normal completion
      1: Fatal error / unrecoverable failure
      3: WAITING_FOR_USER / Cloudflare challenge
      4: CANCELLED / TIMEOUT
    """
    counters: Dict[str, int] = {
        "discovered": 0,
        "processed": 0,
        "created": 0,
        "updated": 0,
        "unchanged": 0,
        "needsReview": 0,
        "mediaReady": 0,
        "mediaPending": 0,
        "mediaMissing": 0,
        "mediaFailed": 0,
        "errors": 0,
        "restricted": 0,
    }

    start_time = time.time()
    timeout_sec = float(request.timeout_sec if request.timeout_sec is not None else 300)
    deadline = DeadlineTracker(timeout_sec)

    # Immediate timeout check
    if deadline.is_expired:
        emitter.emit_checkpoint(
            phase="discovery",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Run timeout reached",
        )
        emitter.emit_error(
            code="TIMEOUT",
            message=f"Timeout of {timeout_sec}s reached",
            retryable=True,
            phase="discovery",
        )
        return 4

    http_client = SafeHttpClient(
        allowed_hosts=PROMPTS_CHAT_ALLOWED_HOSTS,
        default_timeout_sec=float(request.limits.request_timeout_sec or 30.0),
        max_redirects=3,
    )

    try:
        emitter.emit_progress(phase="discovery", counters=counters, message="Starting prompts.chat adapter")

        # -------------------------------------------------------------
        # Mode 1: legacy_import (if legacyRoot provided)
        # -------------------------------------------------------------
        if request.mode == "legacy_import" and request.legacy_root:
            db_path = os.path.join(request.legacy_root, "database", "prompts.db")
            exports_path = os.path.join(request.legacy_root, "exports", "all_prompts.json")

            raw_items: List[Dict[str, Any]] = []
            if os.path.exists(db_path):
                conn = sqlite3.connect(db_path)
                try:
                    cur = conn.cursor()
                    cur.execute("SELECT raw_data FROM prompts")
                    rows = cur.fetchall()
                    for (raw_str,) in rows:
                        try:
                            raw_items.append(json.loads(raw_str))
                        except Exception:
                            pass
                finally:
                    conn.close()
            elif os.path.exists(exports_path):
                with open(exports_path, "r", encoding="utf-8") as f:
                    raw_items = json.load(f)

            if raw_items:
                counters["discovered"] = len(raw_items)
                emitter.emit_progress(phase="extraction", counters=counters)

                max_items = request.limits.max_items
                download_media = bool(request.limits.download_media)

                for item in raw_items:
                    if max_items is not None and counters["processed"] >= max_items:
                        break
                    if time.time() - start_time >= timeout_sec:
                        emitter.emit_checkpoint(
                            phase="extraction",
                            cursor=request.cursor,
                            can_advance_cursor=False,
                            coverage_note="Timeout during legacy import",
                        )
                        emitter.emit_error(code="TIMEOUT", message="Legacy import timed out", phase="extraction")
                        return 4

                    adapter_item = build_adapter_item(
                        raw_item=item,
                        staging_dir=request.staging_dir,
                        http_client=http_client,
                        download_media=download_media,
                        counters=counters,
                    )
                    counters["processed"] += 1
                    counters["created"] += 1
                    if adapter_item.identity_review_status == "needs_review":
                        counters["needsReview"] += 1
                    emitter.emit_item(adapter_item)

                can_advance = (counters["errors"] == 0)
                emitter.emit_checkpoint(
                    phase="normalization",
                    cursor={"imported": counters["processed"]},
                    can_advance_cursor=can_advance,
                    coverage_note=f"Imported {counters['processed']} legacy prompts (errors: {counters['errors']})",
                )
                emitter.emit_progress(phase="normalization", counters=counters)
                return 0

        # -------------------------------------------------------------
        # Mode 2: retry_media with target_urls
        # -------------------------------------------------------------
        if request.mode == "retry_media" and request.target_urls:
            download_media = True if request.limits.download_media is None else bool(request.limits.download_media)
            for target in request.target_urls:
                if time.time() - start_time >= timeout_sec:
                    emitter.emit_checkpoint(
                        phase="media",
                        cursor=request.cursor or {},
                        can_advance_cursor=False,
                        coverage_note="Timeout during retry_media",
                    )
                    emitter.emit_error(code="TIMEOUT", message="retry_media timed out", phase="media")
                    return 4

                p_id = extract_id_from_target(target)
                target_api_url = f"{PROMPTS_CHAT_API_URL}?search={p_id}"
                try:
                    resp = http_client.get(target_api_url)
                except Exception as e:
                    counters["errors"] += 1
                    emitter.emit_error(code="NETWORK_ERROR", message=str(e), phase="media", target_url=target_api_url)
                    continue

                if is_cloudflare_challenge(resp.status_code, resp.text):
                    emitter.emit_error(
                        code="WAITING_FOR_USER",
                        message="Cloudflare anti-bot challenge encountered",
                        retryable=False,
                        requires_user_action=True,
                        http_status=403,
                        phase="media",
                        target_url=target_api_url,
                    )
                    emitter.emit_checkpoint(phase="media", cursor=request.cursor or {}, can_advance_cursor=False)
                    return 3

                if resp.status_code != 200:
                    counters["errors"] += 1
                    emitter.emit_error(
                        code="NETWORK_ERROR",
                        message=f"HTTP {resp.status_code} on {target_api_url}",
                        http_status=resp.status_code,
                        phase="media",
                        target_url=target_api_url,
                    )
                    continue

                try:
                    data = resp.json()
                    prompts_list = data.get("prompts", []) if isinstance(data, dict) else data
                except Exception:
                    prompts_list = []

                found_item = None
                for candidate in prompts_list:
                    if str(candidate.get("id")) == p_id:
                        found_item = candidate
                        break
                if not found_item and prompts_list:
                    found_item = prompts_list[0]

                if found_item:
                    adapter_item = build_adapter_item(
                        raw_item=found_item,
                        staging_dir=request.staging_dir,
                        http_client=http_client,
                        download_media=download_media,
                        counters=counters,
                    )
                    counters["processed"] += 1
                    emitter.emit_item(adapter_item)

            can_advance = (counters["errors"] == 0 and counters["mediaFailed"] == 0)
            emitter.emit_checkpoint(
                phase="media",
                cursor=request.cursor or {},
                can_advance_cursor=can_advance,
                coverage_note=f"Retried media for {len(request.target_urls)} items: {counters['mediaReady']} ready, {counters['mediaFailed']} failed",
            )
            emitter.emit_progress(phase="media", counters=counters)
            return 0

        # -------------------------------------------------------------
        # Mode 3: check_new / incremental_sync / reconcile_scan
        # -------------------------------------------------------------
        max_pages = request.limits.max_pages
        if request.mode == "check_new" and max_pages is None:
            max_pages = 2

        max_items = request.limits.max_items
        overlap_items = request.limits.overlap_items or 20
        download_media = bool(request.limits.download_media)

        cursor_data = request.cursor or {}
        last_seen_ids: Set[str] = set(cursor_data.get("lastSeenIds") or [])
        last_seen_id = cursor_data.get("lastSeenId")
        if last_seen_id:
            last_seen_ids.add(str(last_seen_id))

        page = 1
        consecutive_seen = 0
        reached_overlap = False
        top_new_ids: List[str] = []
        newest_seen_id: Optional[str] = None
        newest_seen_updated_at: Optional[str] = None

        while True:
            # Check timeout
            deadline.check("fetching page")

            if max_pages is not None and page > max_pages:
                break
            if max_items is not None and counters["processed"] >= max_items:
                break

            url = f"{PROMPTS_CHAT_API_URL}?page={page}&perPage=100"

            # Fetch page with 429 retry
            resp = None
            max_429_retries = 3
            for attempt_429 in range(max_429_retries + 1):
                try:
                    resp = http_client.get(url)
                except HttpSecurityError as se:
                    emitter.emit_error(
                        code="SSRF_BLOCKED",
                        message=str(se),
                        phase="discovery",
                        target_url=url,
                    )
                    emitter.emit_checkpoint(phase="discovery", cursor=request.cursor, can_advance_cursor=False)
                    return 1
                except requests.RequestException as e:
                    emitter.emit_error(
                        code="NETWORK_ERROR",
                        message=str(e),
                        retryable=True,
                        phase="discovery",
                        target_url=url,
                    )
                    emitter.emit_checkpoint(phase="discovery", cursor=request.cursor, can_advance_cursor=False)
                    return 1

                if resp.status_code == 429:
                    if attempt_429 < max_429_retries:
                        retry_after = resp.headers.get("Retry-After")
                        wait_sec = min(30.0, float(retry_after)) if retry_after else 2.0 * (attempt_429 + 1)
                        wait_sec = min(wait_sec, deadline.remaining_sec)
                        deadline.check("429 rate limit backoff")
                        time.sleep(wait_sec)
                        continue
                    else:
                        emitter.emit_error(
                            code="HTTP_429_RATE_LIMITED",
                            message=f"Rate limited (HTTP 429) after {max_429_retries} retries",
                            retryable=True,
                            http_status=429,
                            phase="discovery",
                            target_url=url,
                        )
                        emitter.emit_checkpoint(phase="discovery", cursor=request.cursor or {}, can_advance_cursor=False)
                        return 1

                break

            if resp is None:
                emitter.emit_error(code="NETWORK_ERROR", message="No response received", phase="discovery")
                emitter.emit_checkpoint(phase="discovery", cursor=request.cursor or {}, can_advance_cursor=False)
                return 1

            if is_cloudflare_challenge(resp.status_code, resp.text):
                emitter.emit_error(
                    code="WAITING_FOR_USER",
                    message="Cloudflare anti-bot challenge encountered",
                    retryable=False,
                    requires_user_action=True,
                    http_status=403,
                    phase="discovery",
                    target_url=url,
                )
                emitter.emit_checkpoint(phase="discovery", cursor=request.cursor or {}, can_advance_cursor=False)
                return 3

            if resp.status_code != 200:
                emitter.emit_error(
                    code="NETWORK_ERROR",
                    message=f"HTTP {resp.status_code} while fetching page {page}",
                    retryable=resp.status_code >= 500,
                    http_status=resp.status_code,
                    phase="discovery",
                    target_url=url,
                )
                emitter.emit_checkpoint(phase="discovery", cursor=request.cursor or {}, can_advance_cursor=False)
                return 1

            try:
                data = resp.json()
            except Exception as e:
                emitter.emit_error(
                    code="PARSE_ERROR",
                    message=f"Failed to parse JSON response on page {page}: {e}",
                    phase="discovery",
                    target_url=url,
                )
                emitter.emit_checkpoint(phase="discovery", cursor=request.cursor or {}, can_advance_cursor=False)
                return 1

            if isinstance(data, dict):
                prompts_list = data.get("prompts", [])
                total_pages = data.get("totalPages")
            elif isinstance(data, list):
                prompts_list = data
                total_pages = None
            else:
                prompts_list = []
                total_pages = None

            if not prompts_list:
                break

            counters["discovered"] += len(prompts_list)
            emitter.emit_progress(phase="discovery", counters=counters)

            for item in prompts_list:
                deadline.check("processing prompt item")
                if max_items is not None and counters["processed"] >= max_items:
                    break

                item_id = str(item.get("id") or "")
                if not newest_seen_id and item_id:
                    newest_seen_id = item_id
                    newest_seen_updated_at = item.get("updatedAt") or item.get("createdAt")

                if len(top_new_ids) < 50 and item_id:
                    top_new_ids.append(item_id)

                if item_id and item_id in last_seen_ids:
                    consecutive_seen += 1
                    counters["unchanged"] += 1
                else:
                    consecutive_seen = 0
                    counters["created"] += 1

                adapter_item = build_adapter_item(
                    raw_item=item,
                    staging_dir=request.staging_dir,
                    http_client=http_client,
                    download_media=download_media,
                    counters=counters,
                )
                counters["processed"] += 1
                if adapter_item.identity_review_status == "needs_review":
                    counters["needsReview"] += 1

                emitter.emit_item(adapter_item)

                if counters["processed"] % 25 == 0:
                    emitter.emit_progress(phase="extraction", counters=counters)

                if request.mode == "incremental_sync" and consecutive_seen >= overlap_items:
                    reached_overlap = True
                    break

            if reached_overlap:
                break

            if total_pages is not None and page >= total_pages:
                break

            page += 1

        # Advance cursor upon clean completion or safe overlap
        new_cursor = {
            "lastSeenId": newest_seen_id or cursor_data.get("lastSeenId"),
            "lastSeenUpdatedAt": newest_seen_updated_at or cursor_data.get("lastSeenUpdatedAt"),
            "lastSeenIds": top_new_ids if top_new_ids else list(last_seen_ids)[:50],
        }

        emitter.emit_progress(phase="normalization", counters=counters)
        can_advance = (counters["errors"] == 0)
        emitter.emit_checkpoint(
            phase="normalization",
            cursor=new_cursor,
            can_advance_cursor=can_advance,
            coverage_note=f"Successfully completed {request.mode} up to page {page-1}, processed {counters['processed']} items (errors: {counters['errors']})",
        )
        return 0

    except AdapterTimeoutError as to_err:
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note=f"Run timeout reached: {to_err}",
        )
        emitter.emit_error(
            code="TIMEOUT",
            message=str(to_err),
            retryable=True,
            phase="extraction",
        )
        return 4

    except AdapterCancelledError as ce:
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note=f"Run cancelled: {ce}",
        )
        emitter.emit_error(
            code="CANCELLED",
            message=str(ce),
            retryable=True,
            phase="extraction",
        )
        return 4

    except Exception as e:
        counters["errors"] += 1
        masked = redact_log_message(str(e))
        emitter.emit_error(code="INTERNAL_ERROR", message=f"Fatal exception: {masked}", phase="extraction")
        emitter.emit_checkpoint(phase="extraction", cursor=request.cursor or {}, can_advance_cursor=False)
        return 1

    finally:
        http_client.close()
