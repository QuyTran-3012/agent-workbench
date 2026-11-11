"""MeiGen AI Crawler Adapter.

Follows T1 contracts, protocol.md, and audit.md.
Provides discovery, extraction, media download staging, and incremental sync.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import logging
import os
import re
import signal
import sqlite3
import time
from typing import Any, Callable, Dict, List, Optional, Sequence, Set, Tuple

try:
    import curl_cffi.requests as curl_requests
except ImportError:
    curl_requests = None

import requests
from PIL import Image

try:
    import cv2
except ImportError:
    cv2 = None

from crawlers.common.hash import compute_content_hash
from crawlers.common.http import (
    HttpSecurityError,
    SafeHttpClient,
    download_media_to_staging,
    verify_url_safety,
)
from crawlers.common.protocol import (
    ADAPTER_ERROR_CODES,
    ALLOWED_MEDIA_HOSTS,
    ALLOWED_PAGE_HOSTS,
    MODEL_ALIAS_MAP,
    SAFE_ID_REGEX,
    AdapterItem,
    AdapterLimits,
    AdapterMediaItem,
    AdapterRequest,
    JsonlEmitter,
    is_safe_path_segment,
    is_safe_relative_path,
    parse_source_timestamp,
    redact_log_message,
    redact_url,
)

logger = logging.getLogger("crawlers.adapters.meigen")


class CloudflareChallengeError(RuntimeError):
    """Raised when MeiGen returns a Cloudflare Turnstile challenge or 403."""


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


CATEGORY_MAP: Dict[str, str] = {
    "product": "Ads & Product",
    "logo": "Brand & Logo",
    "poster": "Poster Design",
    "design": "Posters & Visuals",
    "photography": "Portraits",
    "portrait": "Portrait",
    "girl": "Girl",
    "illustration3d": "Illustration & 3D",
    "storyboard": "Storyboard & Characters",
    "wallpaper": "Wallpaper",
    "foodDrink": "Food & Drink",
    "worldcup": "FIFA 2026",
    "videos": "Videos",
}

GENERIC_TITLE_WORDS: Set[str] = {
    "visuals:", "visuals", "prompt", "untitled", "image", "video", "test",
    "meigen", "gpt image", "seedance", "nanobanana", "midjourney", "unknown"
}


def make_safe_slug(title: str, fallback_id: str, category: Optional[str] = None) -> str:
    """Generates a clean URL-safe slug for folder/file naming."""
    ascii_slug = re.sub(r"[^a-zA-Z0-9]+", "-", title.lower()).strip("-")
    if len(ascii_slug) >= 3:
        return ascii_slug[:45]

    uni_slug = re.sub(r"[^\w]+", "-", title.lower(), flags=re.UNICODE).strip("-_")
    uni_slug = re.sub(r'[\\/:*?"<>|]+', "", uni_slug)
    if len(uni_slug) >= 3:
        return uni_slug[:45]

    cat_part = (category or "prompt").lower().replace(" ", "-")
    cat_part = re.sub(r"[^a-zA-Z0-9]+", "-", cat_part).strip("-")
    return f"{cat_part}-{fallback_id}"[:45]


def generate_title(item: Dict[str, Any], category_hint: Optional[str] = None) -> Tuple[str, bool]:
    """Generates clean title following Rule 6 specifications.

    Returns (title, title_generated).
    """
    orig_title = (item.get("title") or item.get("original_title") or "").strip()
    prompt_text = (item.get("prompt") or item.get("prompt_text") or "").strip()
    media_type = (item.get("mediaType") or item.get("prompt_type") or "image").lower()
    model = item.get("model") or item.get("ai_model") or ""
    item_id = str(item.get("id", ""))

    # Check if original title is already descriptive and complete
    is_generic = (
        not orig_title
        or orig_title.lower() in GENERIC_TITLE_WORDS
        or orig_title.endswith("...")
        or orig_title.endswith("…")
        or len(orig_title) < 8
        or orig_title.lower().startswith("visuals:")
        or orig_title.lower().startswith("prompt:")
    )

    if not is_generic and len(orig_title.split()) >= 3:
        clean_title = re.sub(r"[\r\n\t]+", " ", orig_title).strip()
        return clean_title, False

    # Generate a descriptive 5-12 word title from prompt
    cleaned = prompt_text
    # Remove script labels
    cleaned = re.sub(
        r"^(?:Visuals|Audio|Transcript|OVERALL INSTRUCTION|INSTRUCTION|Scene \d+|Shot \d+):\s*",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()
    # Remove timestamps like 00:00.000:
    cleaned = re.sub(r"^\d{2}:\d{2}(?:\.\d{3})?:\s*", "", cleaned).strip()
    # Remove common video script fillers
    cleaned = re.sub(
        r"^(?:The scene opens with|The camera opens with|We see|A shot of)\s+",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()

    lines = [l.strip() for l in cleaned.split("\n") if l.strip()]
    first_meaningful = lines[0] if lines else ""

    if (
        3 <= len(first_meaningful.split()) <= 12
        and len(first_meaningful) <= 80
        and not any(p in first_meaningful for p in [". ", "? ", "! "])
    ):
        cand = first_meaningful
    else:
        sentences = re.split(r"(?<=[.!?])\s+", first_meaningful)
        cand = sentences[0] if sentences else first_meaningful
        words = cand.split()
        if len(words) > 12:
            cand = " ".join(words[:10])

    cand = re.sub(r"[\r\n\t]+", " ", cand).strip()
    cand = cand.rstrip(".,;:-")
    if cand:
        cand = cand[0].upper() + cand[1:]

    if not cand or len(cand) < 6:
        cat_desc = category_hint or model or media_type.capitalize()
        cand = f"Cinematic {cat_desc} Composition"

    return cand, True


def normalize_model_meigen(raw_model: Optional[str]) -> Tuple[Optional[str], List[str], Optional[str]]:
    """Normalizes MeiGen model against MODEL_ALIAS_MAP without fabricating defaults.

    Returns (source_model, source_models, normalized_model).
    """
    if not raw_model or not str(raw_model).strip():
        return None, [], None

    clean_raw = str(raw_model).strip()
    lower_raw = clean_raw.lower()

    normalized = MODEL_ALIAS_MAP.get(lower_raw)
    return clean_raw, [clean_raw], normalized


def parse_meigen_item(
    item_data: Dict[str, Any],
    category_hint: Optional[str] = None,
) -> Optional[AdapterItem]:
    """Parses raw MeiGen API item or legacy dictionary into AdapterItem."""
    raw_id = item_data.get("id")
    if not raw_id:
        return None
    source_identity = str(raw_id).strip()
    if not SAFE_ID_REGEX.match(source_identity):
        return None

    # Prompt text: 100% preservation, no bare strip()
    prompt_text = item_data.get("prompt")
    if prompt_text is None:
        prompt_text = item_data.get("prompt_text")
    if prompt_text is None:
        prompt_text = ""
    prompt_text = str(prompt_text)

    # Content status: short prompts <=10 chars are still valid
    content_status = "valid" if len(prompt_text) > 0 else "incomplete"

    # Type
    raw_type = (item_data.get("mediaType") or item_data.get("prompt_type") or "").lower()
    if raw_type in ("video", "videos") or item_data.get("videoUrl") or item_data.get("videos"):
        source_type = "video"
        normalized_type = "video"
    else:
        source_type = "image"
        normalized_type = "image"

    # Title & title_generated
    if "title_generated" in item_data and item_data.get("title"):
        title = str(item_data["title"])
        title_generated = bool(item_data["title_generated"])
    else:
        title, title_generated = generate_title(item_data, category_hint)

    # Model
    raw_model = item_data.get("model") or item_data.get("ai_model")
    source_model, source_models, normalized_model = normalize_model_meigen(raw_model)

    # Category
    cat_val = category_hint or item_data.get("category")
    if cat_val:
        cat_str = str(cat_val)
        cat_mapped = CATEGORY_MAP.get(cat_str, cat_str)
        categories = [cat_mapped]
    else:
        categories = ["Videos" if normalized_type == "video" else "General"]

    # Tags
    raw_tags = item_data.get("tags")
    if isinstance(raw_tags, str):
        try:
            raw_tags = json.loads(raw_tags)
        except Exception:
            raw_tags = []
    tags = [str(t) for t in (raw_tags or []) if t]

    # Author
    author_info = None
    if isinstance(item_data.get("author"), dict):
        a_dict = item_data["author"]
        author_info = {
            "name": a_dict.get("name"),
            "username": a_dict.get("username"),
            "profileUrl": a_dict.get("profileUrl"),
        }
    elif item_data.get("creator"):
        author_info = {
            "name": item_data.get("creator"),
            "username": None,
            "profileUrl": item_data.get("creator_url"),
        }

    # URLs
    canonical_url = f"https://www.meigen.ai/prompt/{source_identity}"
    source_urls = [canonical_url]
    original_post_url = item_data.get("original_post_url")
    if not original_post_url:
        author_username = author_info.get("username") if author_info else None
        if author_username and source_identity.isdigit():
            original_post_url = f"https://x.com/{author_username}/status/{source_identity}"
        elif author_info and author_info.get("profileUrl"):
            original_post_url = author_info["profileUrl"]

    # Timestamps
    scraped_at_raw = item_data.get("scraped_at")
    scraped_at, _ = parse_source_timestamp(scraped_at_raw)
    if not scraped_at:
        now_dt = datetime.datetime.now(datetime.timezone.utc)
        scraped_at = now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        scraped_at_raw = scraped_at

    source_created_at_raw = item_data.get("createdAt") or item_data.get("created_at")
    source_created_at, _ = parse_source_timestamp(str(source_created_at_raw) if source_created_at_raw else None)

    # Compute content hash
    content_hash = compute_content_hash({
        "promptText": prompt_text,
        "normalizedType": normalized_type,
        "language": None,
        "title": title,
        "titleGenerated": title_generated,
        "description": None,
        "normalizedModel": normalized_model,
        "categories": categories,
        "tags": tags,
        "sourceModels": source_models,
    })

    # Prepare media objects
    media_items: List[AdapterMediaItem] = []
    if normalized_type == "image":
        raw_imgs = item_data.get("images")
        if isinstance(raw_imgs, str):
            try:
                raw_imgs = json.loads(raw_imgs)
            except Exception:
                raw_imgs = [raw_imgs]
        if not raw_imgs and item_data.get("image"):
            raw_imgs = [item_data.get("image")]
        if not raw_imgs:
            raw_imgs = []

        for idx, img_url in enumerate(raw_imgs):
            if not isinstance(img_url, str) or not img_url.strip():
                continue
            ext = ".png" if ".png" in img_url.lower() else (".webp" if ".webp" in img_url.lower() else ".jpg")
            mime = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
            staged_rel = f"meigen/{source_identity}/image_{idx+1:02d}{ext}"
            media_items.append(AdapterMediaItem(
                media_key=f"{source_identity}_img_{idx}",
                role="image",
                position=idx,
                remote_url=img_url.strip(),
                status="pending",
                mapping_confidence="exact",
                expected_mime=mime,
                staged_relative_path=staged_rel,
            ))
    elif normalized_type == "video":
        # Thumbnail poster
        thumb_url = item_data.get("image")
        if not thumb_url:
            raw_imgs = item_data.get("images")
            if isinstance(raw_imgs, str):
                try:
                    raw_imgs = json.loads(raw_imgs)
                except Exception:
                    raw_imgs = [raw_imgs]
            if raw_imgs and isinstance(raw_imgs, list):
                thumb_url = raw_imgs[0]
        if thumb_url and isinstance(thumb_url, str):
            thumb_ext = ".webp" if ".webp" in thumb_url.lower() else ".jpg"
            thumb_mime = "image/webp" if thumb_ext == ".webp" else "image/jpeg"
            media_items.append(AdapterMediaItem(
                media_key=f"{source_identity}_thumb",
                role="thumbnail",
                position=0,
                remote_url=thumb_url.strip(),
                status="pending",
                mapping_confidence="exact",
                expected_mime=thumb_mime,
                staged_relative_path=f"meigen/{source_identity}/thumbnail{thumb_ext}",
            ))

        # Video MP4
        video_url = item_data.get("videoUrl")
        if not video_url:
            raw_vids = item_data.get("videos")
            if isinstance(raw_vids, str):
                try:
                    raw_vids = json.loads(raw_vids)
                except Exception:
                    raw_vids = [raw_vids]
            if raw_vids and isinstance(raw_vids, list):
                video_url = raw_vids[0]
        if video_url and isinstance(video_url, str):
            media_items.append(AdapterMediaItem(
                media_key=f"{source_identity}_video",
                role="video",
                position=1,
                remote_url=video_url.strip(),
                status="pending",
                mapping_confidence="exact",
                expected_mime="video/mp4",
                staged_relative_path=f"meigen/{source_identity}/video.mp4",
            ))

    return AdapterItem(
        source_identity=source_identity,
        identity_kind="site_id",
        identity_review_status="ok",
        canonical_url=canonical_url,
        source_type=source_type,
        normalized_type=normalized_type,
        prompt_text=prompt_text,
        content_status=content_status,
        content_hash=content_hash,
        source_urls=source_urls,
        original_post_url=original_post_url,
        title=title,
        title_generated=title_generated,
        source_model=source_model,
        source_models=source_models,
        normalized_model=normalized_model,
        categories=categories,
        tags=tags,
        author=author_info,
        media=media_items,
        scraped_at=scraped_at,
        scraped_at_raw=scraped_at_raw,
        source_created_at=source_created_at,
        source_created_at_raw=str(source_created_at_raw) if source_created_at_raw else None,
        raw_metadata={"stats": item_data.get("stats")} if item_data.get("stats") else None,
    )


def stage_and_verify_media(
    media_item: AdapterMediaItem,
    staging_dir: str,
    media_client: SafeHttpClient,
    legacy_file_path: Optional[str] = None,
) -> bool:
    """Downloads or copies media to stagingDir and verifies binary structure."""
    if not media_item.staged_relative_path or not is_safe_relative_path(media_item.staged_relative_path):
        media_item.status = "failed"
        media_item.error = "Unsafe staged relative path"
        return False

    abs_target = os.path.realpath(os.path.abspath(os.path.join(staging_dir, media_item.staged_relative_path)))
    os.makedirs(os.path.dirname(abs_target), exist_ok=True)

    # If local legacy file exists, copy and hash
    if legacy_file_path and os.path.exists(legacy_file_path):
        try:
            hasher = hashlib.sha256()
            size = 0
            part_path = abs_target + ".part"
            with open(legacy_file_path, "rb") as src, open(part_path, "wb") as dst:
                while True:
                    chunk = src.read(65536)
                    if not chunk:
                        break
                    hasher.update(chunk)
                    size += len(chunk)
                    dst.write(chunk)
            os.replace(part_path, abs_target)
            media_item.bytes = size
            media_item.sha256 = hasher.hexdigest().lower()
        except (AdapterTimeoutError, AdapterCancelledError):
            raise
        except Exception as e:
            media_item.status = "failed"
            media_item.error = f"Legacy copy failed: {str(e)}"
            return False
    else:
        # Download from remote URL
        try:
            rel, size, sha = download_media_to_staging(
                http_client=media_client,
                remote_url=media_item.remote_url,
                staging_dir=staging_dir,
                staged_relative_path=media_item.staged_relative_path,
            )
            media_item.bytes = size
            media_item.sha256 = sha
        except (AdapterTimeoutError, AdapterCancelledError):
            raise
        except Exception as e:
            media_item.status = "failed"
            media_item.error = str(e)
            return False

    # Binary verification
    try:
        if media_item.role in ("image", "thumbnail"):
            with Image.open(abs_target) as img:
                img.verify()
        elif media_item.role == "video":
            if cv2 is not None:
                cap = cv2.VideoCapture(abs_target)
                if not cap.isOpened():
                    cap.release()
                    raise ValueError("Cannot open video stream")
                fc = cap.get(cv2.CAP_PROP_FRAME_COUNT)
                cap.release()
                if fc <= 0:
                    raise ValueError(f"Invalid video frame count: {fc}")
        media_item.status = "ready"
        return True
    except (AdapterTimeoutError, AdapterCancelledError):
        raise
    except Exception as e:
        if os.path.exists(abs_target):
            try:
                os.remove(abs_target)
            except OSError:
                pass
        media_item.status = "failed"
        media_item.error = f"Verification failed: {str(e)}"
        return False


class MeiGenHttpClient(SafeHttpClient):
    """Safe HTTP client with Cloudflare Turnstile / 403 detection and impersonation."""

    def __init__(
        self,
        allowed_hosts: Optional[Set[str]] = None,
        default_timeout_sec: float = 30.0,
        dns_resolver: Optional[Callable[[str], List[str]]] = None,
        use_curl_cffi: bool = True,
    ):
        hosts = allowed_hosts or (
            set(ALLOWED_PAGE_HOSTS.get("meigen", ("www.meigen.ai", "meigen.ai")))
            | set(ALLOWED_MEDIA_HOSTS.get("meigen", ("images.meigen.ai",)))
        )
        super().__init__(
            allowed_hosts=hosts,
            default_timeout_sec=default_timeout_sec,
            dns_resolver=dns_resolver,
        )

        if use_curl_cffi and curl_requests is not None:
            try:
                self.session = curl_requests.Session(impersonate="chrome120")
            except Exception:
                pass

        self.session.headers.update({
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            ),
            "Accept": "application/json, text/plain, */*",
            "Referer": "https://www.meigen.ai/",
        })

    def request(self, method: str, url: str, **kwargs) -> Any:
        resp = super().request(method, url, **kwargs)

        if resp.status_code == 403:
            raise CloudflareChallengeError(f"HTTP 403 Cloudflare challenge on {redact_url(url)}")

        text_sample = ""
        try:
            ct = resp.headers.get("content-type", "").lower()
            if "html" in ct or "text" in ct:
                text_sample = resp.text[:2048].lower()
        except Exception:
            pass

        if "just a moment..." in text_sample or "challenges.cloudflare.com" in text_sample or "turnstile" in text_sample:
            raise CloudflareChallengeError(f"Cloudflare Turnstile challenge detected on {redact_url(url)}")

        return resp


def run_adapter(
    request: AdapterRequest,
    emitter: JsonlEmitter,
    client: Optional[MeiGenHttpClient] = None,
    media_client: Optional[SafeHttpClient] = None,
) -> int:
    """Main execution entrypoint for MeiGen crawler adapter.

    Exit codes:
    0: Succeeded / normal completion
    1: Fatal internal error
    3: WAITING_FOR_USER / Cloudflare challenge
    4: CANCELLED / TIMEOUT
    """
    start_time = time.time()
    timeout_sec = request.timeout_sec if request.timeout_sec is not None else 300
    deadline = DeadlineTracker(timeout_sec)
    counters = {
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

    cancelled = False

    def sig_handler(signum, frame):
        nonlocal cancelled
        cancelled = True

    old_sigint = None
    old_sigterm = None
    try:
        old_sigint = signal.signal(signal.SIGINT, sig_handler)
        if hasattr(signal, "SIGTERM"):
            old_sigterm = signal.signal(signal.SIGTERM, sig_handler)
    except Exception:
        pass

    http_client = client or MeiGenHttpClient()
    dl_client = media_client or SafeHttpClient(allowed_hosts=set(ALLOWED_MEDIA_HOSTS.get("meigen", ("images.meigen.ai",))))

    current_cursor = request.cursor or {}

    try:
        # Check cancellation or immediate timeout
        if cancelled:
            raise AdapterCancelledError("Cancelled before run began")
        deadline.check("before run began")

        # -------------------------------------------------------------
        # Mode 1: legacy_import
        # -------------------------------------------------------------
        if request.mode == "legacy_import":
            legacy_root = request.legacy_root
            if not legacy_root or not os.path.exists(legacy_root):
                emitter.emit_error(
                    code="PARSE_ERROR",
                    message=f"Missing or invalid legacyRoot: {legacy_root}",
                    retryable=False,
                    phase="discovery",
                )
                emitter.emit_checkpoint(
                    phase="discovery",
                    cursor=current_cursor,
                    can_advance_cursor=False,
                    coverage_note="Legacy root not found",
                )
                return 1

            records: List[Dict[str, Any]] = []
            db_candidates = [
                os.path.join(legacy_root, "database", "meigen.db"),
                os.path.join(legacy_root, "meigen.db"),
            ]
            json_candidates = [
                os.path.join(legacy_root, "exports", "all_prompts.json"),
                os.path.join(legacy_root, "all_prompts.json"),
            ]

            found_db = next((p for p in db_candidates if os.path.exists(p)), None)
            found_json = next((p for p in json_candidates if os.path.exists(p)), None)

            if found_db:
                conn = sqlite3.connect(found_db)
                cur = conn.cursor()
                cur.execute("SELECT * FROM prompts")
                cols = [d[0] for d in cur.description]
                for row in cur.fetchall():
                    records.append(dict(zip(cols, row)))
                conn.close()
            elif found_json:
                with open(found_json, "r", encoding="utf-8") as f:
                    records = json.load(f)
            else:
                emitter.emit_error(
                    code="PARSE_ERROR",
                    message="Neither meigen.db nor all_prompts.json found in legacyRoot",
                    retryable=False,
                    phase="discovery",
                )
                emitter.emit_checkpoint(
                    phase="discovery",
                    cursor=current_cursor,
                    can_advance_cursor=False,
                    coverage_note="Legacy data sources missing",
                )
                return 1

            counters["discovered"] = len(records)
            emitter.emit_progress(phase="discovery", counters=counters, message=f"Discovered {len(records)} legacy records")

            max_items = request.limits.max_items or len(records)
            for idx, rec in enumerate(records[:max_items]):
                if cancelled:
                    raise AdapterCancelledError("Cancelled during legacy import")
                deadline.check("legacy import")

                item = parse_meigen_item(rec)
                if not item:
                    continue

                if request.limits.download_media:
                    for m in item.media:
                        # Attempt to locate legacy file
                        legacy_file = None
                        if item.normalized_type == "video":
                            vid_dir = os.path.join(legacy_root, "prompts", "video")
                            if os.path.exists(vid_dir):
                                for d in os.listdir(vid_dir):
                                    if d.endswith(f"-{item.source_identity}") or d == item.source_identity:
                                        target_name = "thumbnail.jpg" if m.role == "thumbnail" else "video.mp4"
                                        cand = os.path.join(vid_dir, d, target_name)
                                        if os.path.exists(cand):
                                            legacy_file = cand
                                            break
                        else:
                            img_dir = os.path.join(legacy_root, "prompts", "image")
                            if os.path.exists(img_dir):
                                for d in os.listdir(img_dir):
                                    if d.endswith(f"-{item.source_identity}") or d == item.source_identity:
                                        cand = os.path.join(img_dir, d, f"image_{m.position+1:02d}.jpg")
                                        if os.path.exists(cand):
                                            legacy_file = cand
                                            break

                        success = stage_and_verify_media(
                            media_item=m,
                            staging_dir=request.staging_dir,
                            media_client=dl_client,
                            legacy_file_path=legacy_file,
                        )
                        if success:
                            counters["mediaReady"] += 1
                        else:
                            counters["mediaFailed"] += 1
                else:
                    for m in item.media:
                        m.status = "pending"
                        counters["mediaPending"] += 1

                emitter.emit_item(item)
                counters["processed"] += 1

                if counters["processed"] % 25 == 0:
                    emitter.emit_progress(phase="extraction", counters=counters)

            emitter.emit_checkpoint(
                phase="extraction",
                cursor={"last_imported_count": counters["processed"]},
                can_advance_cursor=True,
                coverage_note=f"Imported {counters['processed']} items from legacy",
            )
            return 0

        # -------------------------------------------------------------
        # Mode 2 & 3: check_new and incremental_sync
        # -------------------------------------------------------------
        elif request.mode in ("check_new", "incremental_sync"):
            is_check_new = request.mode == "check_new"
            overlap_limit = 1 if is_check_new else (request.limits.overlap_items if request.limits.overlap_items is not None else 10)
            max_pages = request.limits.max_pages or (1 if is_check_new else 15)
            max_items = request.limits.max_items

            known_ids: Set[str] = set()
            if request.cursor and isinstance(request.cursor.get("last_seen_ids"), list):
                known_ids = set(request.cursor["last_seen_ids"])

            new_seen_ids: Set[str] = set()

            feeds = [
                ("https://www.meigen.ai/api/videos?sort=featured", "Videos"),
                ("https://www.meigen.ai/api/images?sort=newest", "General"),
            ]

            for base_url, feed_cat in feeds:
                if cancelled:
                    raise AdapterCancelledError("Cancelled during incremental feed sync")
                deadline.check("incremental feed sync")

                offset = 0
                page = 0
                consecutive_seen = 0

                while page < max_pages:
                    if cancelled:
                        raise AdapterCancelledError("Cancelled during page fetch")
                    deadline.check("page fetch")

                    page_url = f"{base_url}&offset={offset}&limit=20"
                    resp = http_client.get(page_url, timeout=deadline.capped_timeout(request.limits.request_timeout_sec or 30.0))
                    if resp.status_code != 200:
                        emitter.emit_error(
                            code="HTTP_403_BLOCKED" if resp.status_code == 403 else "NETWORK_ERROR",
                            message=f"HTTP {resp.status_code} on {page_url}",
                            retryable=resp.status_code in (429, 500, 502, 503, 504),
                            phase="discovery",
                            target_url=page_url,
                            http_status=resp.status_code,
                        )
                        break

                    data = resp.json()
                    items = data.get("images") or data.get("items") or data.get("prompts") or []
                    if not items:
                        break

                    page += 1
                    counters["discovered"] += len(items)

                    for it in items:
                        deadline.check("processing item")
                        it_id = str(it.get("id", "")).strip()
                        if not it_id:
                            continue

                        if it_id in known_ids or it_id in new_seen_ids:
                            consecutive_seen += 1
                            if consecutive_seen >= overlap_limit:
                                break
                            continue
                        else:
                            consecutive_seen = 0
                            new_seen_ids.add(it_id)

                            item = parse_meigen_item(it, category_hint=feed_cat)
                            if not item:
                                continue

                            if request.limits.download_media:
                                for m in item.media:
                                    success = stage_and_verify_media(
                                        media_item=m,
                                        staging_dir=request.staging_dir,
                                        media_client=dl_client,
                                    )
                                    if success:
                                        counters["mediaReady"] += 1
                                    else:
                                        counters["mediaFailed"] += 1
                            else:
                                for m in item.media:
                                    m.status = "pending"
                                    counters["mediaPending"] += 1

                            emitter.emit_item(item)
                            counters["processed"] += 1

                            if max_items and counters["processed"] >= max_items:
                                break

                    if consecutive_seen >= overlap_limit:
                        break
                    if max_items and counters["processed"] >= max_items:
                        break
                    if not data.get("hasMore", True):
                        break

                    offset += len(items)

                if max_items and counters["processed"] >= max_items:
                    break

            now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            combined_recent = list(new_seen_ids | known_ids)[:200]
            new_cursor = {
                "last_seen_ids": combined_recent,
                "last_scraped_at": now_iso,
            }

            can_advance = (counters["errors"] == 0)
            emitter.emit_checkpoint(
                phase="extraction",
                cursor=new_cursor,
                can_advance_cursor=can_advance,
                coverage_note=f"Completed {request.mode} with {counters['processed']} new items (errors: {counters['errors']})",
            )
            return 0

        # -------------------------------------------------------------
        # Mode 4: reconcile_scan
        # -------------------------------------------------------------
        elif request.mode == "reconcile_scan":
            max_pages = request.limits.max_pages or 10
            max_items = request.limits.max_items

            categories_to_scan = [
                ("all", "featured"),
                ("all", "newest"),
                ("all", "popular"),
            ]
            for cat_slug in CATEGORY_MAP.keys():
                categories_to_scan.append((cat_slug, "featured"))

            for cat_slug, sort_type in categories_to_scan:
                if cancelled:
                    raise AdapterCancelledError("Cancelled during reconcile scan")
                deadline.check("reconcile scan category")

                offset = 0
                page = 0
                while page < max_pages:
                    deadline.check("reconcile page fetch")
                    url = f"https://www.meigen.ai/api/images?offset={offset}&limit=20&sort={sort_type}"
                    if cat_slug != "all":
                        url += f"&category={cat_slug}"

                    resp = http_client.get(url, timeout=deadline.capped_timeout(request.limits.request_timeout_sec or 30.0))
                    if resp.status_code != 200:
                        break
                    data = resp.json()
                    items = data.get("images") or data.get("items") or []
                    if not items:
                        break

                    page += 1
                    counters["discovered"] += len(items)

                    for it in items:
                        deadline.check("processing reconcile item")
                        item = parse_meigen_item(it, category_hint=CATEGORY_MAP.get(cat_slug, "General"))
                        if not item:
                            continue

                        if request.limits.download_media:
                            for m in item.media:
                                success = stage_and_verify_media(
                                    media_item=m,
                                    staging_dir=request.staging_dir,
                                    media_client=dl_client,
                                )
                                if success:
                                    counters["mediaReady"] += 1
                                else:
                                    counters["mediaFailed"] += 1
                        else:
                            for m in item.media:
                                m.status = "pending"
                                counters["mediaPending"] += 1

                        emitter.emit_item(item)
                        counters["processed"] += 1
                        if max_items and counters["processed"] >= max_items:
                            break

                    if max_items and counters["processed"] >= max_items:
                        break
                    if not data.get("hasMore", True):
                        break
                    offset += len(items)

                if max_items and counters["processed"] >= max_items:
                    break

            can_advance = (counters["errors"] == 0)
            emitter.emit_checkpoint(
                phase="extraction",
                cursor=current_cursor,
                can_advance_cursor=can_advance,
                coverage_note=f"Reconcile scan processed {counters['processed']} items (errors: {counters['errors']})",
            )
            return 0

        # -------------------------------------------------------------
        # Mode 5: retry_media
        # -------------------------------------------------------------
        elif request.mode == "retry_media":
            target_urls = request.target_urls or []
            if not target_urls:
                # Scan recent feeds for media downloads
                target_urls = ["https://www.meigen.ai/api/images?offset=0&limit=20&sort=newest"]

            for target_url in target_urls:
                if cancelled:
                    raise AdapterCancelledError("Cancelled during retry media")
                deadline.check("retry media target")

                verify_url_safety(target_url, allowed_hosts=http_client.allowed_hosts, dns_resolver=http_client.dns_resolver)
                resp = http_client.get(target_url, timeout=deadline.capped_timeout(request.limits.request_timeout_sec or 30.0))
                if resp.status_code != 200:
                    continue

                try:
                    data = resp.json()
                    items = data.get("images") or data.get("items") or [data]
                except Exception:
                    items = []

                for it in items:
                    deadline.check("processing retry media item")
                    item = parse_meigen_item(it)
                    if not item:
                        continue
                    for m in item.media:
                        success = stage_and_verify_media(
                            media_item=m,
                            staging_dir=request.staging_dir,
                            media_client=dl_client,
                        )
                        if success:
                            counters["mediaReady"] += 1
                        else:
                            counters["mediaFailed"] += 1
                    emitter.emit_item(item)
                    counters["processed"] += 1

            can_advance = (counters["errors"] == 0 and counters["mediaFailed"] == 0)
            emitter.emit_checkpoint(
                phase="media",
                cursor=current_cursor,
                can_advance_cursor=can_advance,
                coverage_note=f"Media retry completed: {counters['mediaReady']} ready, {counters['mediaFailed']} failed",
            )
            return 0

        else:
            emitter.emit_error(
                code="INTERNAL_ERROR",
                message=f"Unsupported crawl mode for MeiGen: {request.mode}",
                retryable=False,
                phase="discovery",
            )
            emitter.emit_checkpoint(
                phase="discovery",
                cursor=current_cursor,
                can_advance_cursor=False,
                coverage_note="Unsupported mode",
            )
            return 1

    except CloudflareChallengeError as cf_err:
        emitter.emit_error(
            code="WAITING_FOR_USER",
            message=str(cf_err),
            retryable=False,
            requires_user_action=True,
            phase="extraction",
            http_status=403,
        )
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=current_cursor,
            can_advance_cursor=False,
            coverage_note="Cloudflare challenge encountered",
        )
        return 3

    except AdapterTimeoutError as to_err:
        emitter.emit_error(
            code="TIMEOUT",
            message=str(to_err),
            retryable=True,
            requires_user_action=False,
            phase="extraction",
        )
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=current_cursor,
            can_advance_cursor=False,
            coverage_note="Timeout limit reached",
        )
        return 4

    except AdapterCancelledError as can_err:
        emitter.emit_error(
            code="CANCELLED",
            message=str(can_err),
            retryable=True,
            requires_user_action=False,
            phase="extraction",
        )
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=current_cursor,
            can_advance_cursor=False,
            coverage_note="Crawl cancelled",
        )
        return 4

    except Exception as exc:
        emitter.emit_error(
            code="INTERNAL_ERROR",
            message=f"Fatal exception: {str(exc)}",
            retryable=True,
            phase="extraction",
        )
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=current_cursor,
            can_advance_cursor=False,
            coverage_note=f"Fatal exception: {str(exc)}",
        )
        return 1

    finally:
        try:
            if old_sigint is not None:
                signal.signal(signal.SIGINT, old_sigint)
            if old_sigterm is not None and hasattr(signal, "SIGTERM"):
                signal.signal(signal.SIGTERM, old_sigterm)
        except Exception:
            pass
