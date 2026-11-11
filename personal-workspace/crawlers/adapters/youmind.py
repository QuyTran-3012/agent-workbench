"""YouMind crawler adapter adhering to Prompt Protocol v1.0.0.

Provides discovery via sitemaps and pack navigation, extraction, media download staging,
incremental sync with overlap detection, Cloudflare Turnstile challenge handling,
and legacy import for YouMind.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import logging
import os
import re
import signal
import sys
import time
from typing import Any, Callable, Dict, List, Optional, Sequence, Set, Tuple, Union
from urllib.parse import unquote, urljoin, urlparse

from bs4 import BeautifulSoup
import requests

from crawlers.common.hash import compute_content_hash, normalize_text_preserve_whitespace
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
    NORMALIZED_PROMPT_TYPES,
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
from automation.browser import (
    BrowserCallbacks,
    BrowserCancelledError,
    BrowserTimeoutError,
    ChallengeDetector,
    NetworkPolicy,
    launch_browser_session,
)

logger = logging.getLogger("crawlers.adapters.youmind")

YOUMIND_SITE_URL = "https://youmind.com"

# Sitemaps specified by requirements
DEFAULT_SITEMAP_URLS = [
    "https://youmind.com/site-pages/sitemap.xml",
    "https://youmind.com/prompt-library/sitemap.xml",
]

IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg", ".bmp", ".avif")
VIDEO_EXTENSIONS = (".mp4", ".webm", ".mov", ".m4v", ".mkv", ".ts")


class CloudflareChallengeError(RuntimeError):
    """Raised when YouMind returns a Cloudflare Turnstile challenge or HTTP 403."""


class AdapterCancelledError(RuntimeError):
    """Raised when crawl is cancelled by signal or user request."""


class AdapterTimeoutError(RuntimeError):
    """Raised when crawl exceeds timeout limit."""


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


# ---------------------------------------------------------------------------
# Route and Identity Helpers
# ---------------------------------------------------------------------------

def normalize_youmind_route(raw_url: str) -> Dict[str, str]:
    """Normalizes YouMind page route and extracts segments, stripped path, and clean URL.

    Matches contracts.ts normalizeYouMindRoute byte-for-byte.
    """
    if not raw_url or not isinstance(raw_url, str):
        raise ValueError("INVALID_YOUMIND_URL")
    try:
        parsed = urlparse(raw_url.strip())
    except Exception as e:
        raise ValueError("INVALID_YOUMIND_URL") from e

    if parsed.scheme.lower() != "https":
        raise ValueError("INVALID_YOUMIND_URL")
    if parsed.username or parsed.password:
        raise ValueError("INVALID_YOUMIND_URL")

    allowed_hosts = [
        h.lower() for h in ALLOWED_PAGE_HOSTS.get("youmind", ("youmind.com", "www.youmind.com"))
    ]
    hostname = (parsed.hostname or "").lower()
    if hostname not in allowed_hosts:
        raise ValueError("INVALID_YOUMIND_URL")

    normalized_path = parsed.path.rstrip("/") or "/"
    # Strip optional language prefix e.g. /vi-VN/ or /en/
    stripped_path = re.sub(
        r"^/[a-z]{2}(?:-[a-z]{2})?(?=/(?:prompts|video-prompts|prompt|video-prompt|prompts-pack)(?:/|$))",
        "",
        normalized_path,
        flags=re.IGNORECASE,
    )
    segments = [s for s in stripped_path.split("/") if s]
    ns = segments[0] if segments else ""
    last_seg = segments[-1] if segments else ""
    clean_url = f"https://youmind.com{stripped_path}"

    return {
        "ns": ns,
        "last_seg": last_seg,
        "stripped_path": stripped_path,
        "clean_url": clean_url,
    }


def sanitize_provisional_token(raw: Any) -> str:
    """Sanitizes provisional tokens for pack child prompts."""
    if raw is None:
        return ""
    cleaned = re.sub(r"[^A-Za-z0-9_.-]+", "-", str(raw).strip()).strip("-")
    if not cleaned or not is_safe_path_segment(cleaned):
        return ""
    return cleaned[:64]


def compute_source_identity(
    canonical_url: str,
    pack_slug: Optional[str] = None,
    child_key: Optional[str] = None,
    child_key_source: Optional[str] = None,
    child_route_url: Optional[str] = None,
    legacy_id: Optional[str] = None,
    ambiguous: bool = False,
    child_sequence_hint: Optional[Any] = None,
) -> Tuple[str, str, str, str]:
    """Computes (source_identity, identity_kind, identity_review_status, canonical_url).

    Adheres strictly to protocol.md Section 4.2.A and contracts.ts computeSourceIdentity.
    Separates route_site_id into 'prompt:<id>' and 'video-prompt:<id>'.
    Ensures pack child identity NEVER uses contentHash.
    """
    route = normalize_youmind_route(canonical_url)

    if route["ns"] in ("prompts", "prompt", "video-prompts", "video-prompt"):
        trailing_match = re.search(r"(?:^|-)(\d+)$", route["last_seg"])
        prefix = "prompt" if route["ns"] in ("prompts", "prompt") else "video-prompt"
        canonical_ns = "prompt" if prefix == "prompt" else "video-prompt"

        if trailing_match:
            item_id = trailing_match.group(1)
            return (
                f"{prefix}:{item_id}",
                "route_site_id",
                "ok",
                f"https://youmind.com/{canonical_ns}/{item_id}",
            )
        return (
            f"{prefix}:slug:{route['last_seg']}",
            "legacy_fallback",
            "needs_review",
            route["clean_url"],
        )

    if route["ns"] in ("prompts-pack", "pack"):
        p_slug = (pack_slug or route["last_seg"]).strip()
        if not p_slug or not SAFE_ID_REGEX.match(p_slug) or not is_safe_path_segment(p_slug):
            raise ValueError(f"INVALID_PACK_SLUG:{p_slug}")
        clean_pack_url = f"https://youmind.com/prompts-pack/{p_slug}"

        # 1. Individual child route link takes precedence if not ambiguous
        if not ambiguous and child_route_url:
            try:
                child_route = normalize_youmind_route(child_route_url)
                if child_route["ns"] in ("prompts", "prompt", "video-prompts", "video-prompt"):
                    child_match = re.search(r"(?:^|-)(\d+)$", child_route["last_seg"])
                    c_prefix = "prompt" if child_route["ns"] in ("prompts", "prompt") else "video-prompt"
                    c_canonical_ns = "prompt" if c_prefix == "prompt" else "video-prompt"
                    if child_match:
                        c_id = child_match.group(1)
                        return (
                            f"{c_prefix}:{c_id}",
                            "route_site_id",
                            "ok",
                            f"https://youmind.com/{c_canonical_ns}/{c_id}",
                        )
            except Exception:
                pass

        # 2. Deterministic inline child key
        clean_child_key = (child_key or "").strip()
        has_durable_key = child_key_source in ("site_dom_id", "manifest_verified", "pack_child_key")
        if (
            not ambiguous
            and has_durable_key
            and clean_child_key
            and SAFE_ID_REGEX.match(clean_child_key)
            and is_safe_path_segment(clean_child_key)
        ):
            return (
                f"pack:{p_slug}:{clean_child_key}",
                "pack_child_key",
                "ok",
                f"{clean_pack_url}#child={clean_child_key}",
            )

        # 3. Legacy manifest 1-1 fallback
        clean_legacy_id = (legacy_id or "").strip()
        if (
            not ambiguous
            and child_key_source == "legacy_manifest"
            and clean_legacy_id
            and SAFE_ID_REGEX.match(clean_legacy_id)
            and is_safe_path_segment(clean_legacy_id)
        ):
            return (
                f"pack:{p_slug}:legacy:{clean_legacy_id}",
                "legacy_fallback",
                "needs_review",
                f"{clean_pack_url}#legacy={clean_legacy_id}",
            )

        # 4. Ambiguous / unkeyed inline child prompt
        provisional = (
            sanitize_provisional_token(clean_child_key)
            or sanitize_provisional_token(clean_legacy_id)
            or (
                f"seq-{sanitize_provisional_token(child_sequence_hint) or 'item'}"
                if child_sequence_hint is not None
                else "unkeyed"
            )
        )
        review_status = "ambiguous" if ambiguous else "needs_review"
        return (
            f"pack:{p_slug}:ambiguous:{provisional}",
            "pack_child_key",
            review_status,
            f"{clean_pack_url}#unresolved={provisional}",
        )

    return (
        f"url:{route['stripped_path']}",
        "legacy_fallback",
        "needs_review",
        route["clean_url"],
    )


# ---------------------------------------------------------------------------
# Media & CDN Handling
# ---------------------------------------------------------------------------

def resolve_youmind_image_url(
    raw_url: Optional[str],
) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    """Resolves YouMind image URL, separating /cdn-cgi/image/... into remoteUrl and cdnOriginalUrl.

    Matches contracts.ts resolveYouMindImageUrl byte-for-byte.
    Returns (resolved_url, cdn_original_url, error).
    """
    if not raw_url or not str(raw_url).strip():
        return None, None, None

    trimmed = str(raw_url).strip()
    if trimmed.startswith("/"):
        resolved_url = f"https://youmind.com{trimmed}"
    else:
        resolved_url = trimmed

    try:
        parsed = urlparse(resolved_url)
    except Exception:
        return None, None, "INVALID_URL"

    if parsed.scheme.lower() != "https":
        return None, None, "NON_HTTPS_URL"

    cdn_original_url: Optional[str] = None
    if parsed.path.startswith("/cdn-cgi/image/"):
        marker = "/https%3A%2F%2F"
        plain_marker = "/https://"
        path = parsed.path
        raw_embedded = None

        marker_idx = path.lower().find(marker.lower())
        plain_idx = path.lower().find(plain_marker)

        if marker_idx >= 0:
            raw_embedded = unquote(path[marker_idx + 1:])
        elif plain_idx >= 0:
            raw_embedded = path[plain_idx + 1:]

        if raw_embedded:
            try:
                inner = urlparse(raw_embedded)
                allowed_media = [
                    h.lower() for h in ALLOWED_MEDIA_HOSTS.get("youmind", ())
                ]
                if (
                    inner.scheme.lower() == "https"
                    and (inner.hostname or "").lower() in allowed_media
                ):
                    cdn_original_url = inner.geturl()
            except Exception:
                cdn_original_url = None

    return parsed.geturl(), cdn_original_url, None


def classify_media_role(url: str, mime_hint: Optional[str] = None) -> str:
    """Classifies a media URL into role 'video' or 'image'.

    Strictly prevents .jpg from pbs.twimg.com or image files from being categorized as video.
    Intercepts video formats from allowed hosts (video.twimg.com, cms-assets.youmind.com, etc.).
    """
    if not url:
        return "image"
    try:
        parsed = urlparse(url)
        path = parsed.path.lower()
        host = (parsed.hostname or "").lower()
    except Exception:
        path = url.lower()
        host = ""

    # Check for image extension
    if any(path.endswith(ext) or f"{ext}?" in url.lower() for ext in IMAGE_EXTENSIONS):
        return "image"

    # pbs.twimg.com is an image CDN host
    if host == "pbs.twimg.com":
        return "image"

    # Check for video extension
    if any(path.endswith(ext) or f"{ext}?" in url.lower() for ext in VIDEO_EXTENSIONS):
        return "video"

    # video.twimg.com is a video CDN host
    if host == "video.twimg.com":
        return "video"

    if mime_hint:
        m = mime_hint.lower()
        if "video" in m:
            return "video"
        if "image" in m:
            return "image"

    if "/video" in path or "/videos/" in path:
        return "video"

    return "image"


def normalize_model(source_model: Optional[str]) -> Optional[str]:
    """Maps raw source model string to canonical model slug using MODEL_ALIAS_MAP."""
    if not source_model or not source_model.strip():
        return None
    cleaned = source_model.strip().lower()
    if cleaned in MODEL_ALIAS_MAP:
        return MODEL_ALIAS_MAP[cleaned]
    # Check values for reverse match
    for val in MODEL_ALIAS_MAP.values():
        if val and val == cleaned:
            return val
    return None


def clean_title(title: Optional[str]) -> str:
    """Strips site branding suffixes from prompt title."""
    if not title:
        return ""
    cleaned = title.strip()
    for brand in ["- YouMind", "| YouMind", "— YouMind", "YouMind"]:
        if brand in cleaned:
            cleaned = cleaned.replace(brand, "").strip()
    return cleaned.strip()


def parse_metadata_box_soup(soup: BeautifulSoup) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    """Extracts author, published timestamp string, and language from YouMind metadata section."""
    text_content = soup.get_text()

    author: Optional[str] = None
    for a in soup.find_all("a"):
        txt = a.get_text().strip()
        if txt.startswith("@") and len(txt) > 1 and "YouMind" not in txt:
            author = txt
            break
    if not author:
        m = re.search(
            r'(@[\w\s\u00C0-\u1EF9\u4e00-\u9fff💕]+?)(?:Xem bản gốc|View original|$)',
            text_content,
        )
        if m:
            author = m.group(1).strip()

    published: Optional[str] = None
    m_pub = re.search(
        r'(?:Đã xuất bản|Published)\s*:?\s*([^\n\r\t]+)',
        text_content,
        re.IGNORECASE,
    )
    if m_pub:
        pub_val = m_pub.group(1).strip()
        pub_val = re.split(
            r'(?:Ngôn ngữ gốc|Original language|Lượt|Likes)',
            pub_val,
            flags=re.IGNORECASE,
        )[0].strip()
        published = pub_val or None

    if not published:
        meta_pub = soup.find("meta", attrs={"property": re.compile(r"published|created", re.I)}) or soup.find(
            "meta", attrs={"name": re.compile(r"published|created", re.I)}
        )
        if meta_pub and meta_pub.get("content"):
            published = meta_pub.get("content").strip()

    language: Optional[str] = None
    m_lang = re.search(r'(?:Ngôn ngữ gốc|Original language)\s*:?\s*([A-Za-z\-]+)', text_content, re.IGNORECASE)
    if m_lang:
        language = m_lang.group(1).strip().lower()

    if not language and soup.html and soup.html.get("lang"):
        language = soup.html.get("lang").strip().lower()

    return author, published, language


# ---------------------------------------------------------------------------
# Challenge and Error Detection
# ---------------------------------------------------------------------------

def is_cloudflare_challenge(
    status_code: Optional[int],
    body_text: Optional[str] = None,
    title: Optional[str] = None,
) -> bool:
    """Detects Cloudflare Turnstile, anti-bot challenge, or HTTP 403."""
    if status_code == 403:
        return True
    return ChallengeDetector.is_challenge(
        status_code=status_code,
        title=title,
        body_sample=body_text[:2048] if body_text else None,
    )


def make_counters(**kwargs: int) -> Dict[str, int]:
    """Helper to return exact 12-counter dictionary for AdapterProgressFrame."""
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
    counters.update(kwargs)
    return counters


# ---------------------------------------------------------------------------
# Sitemaps Discovery
# ---------------------------------------------------------------------------

def discover_sitemaps(
    http_client: SafeHttpClient,
    emitter: Optional[JsonlEmitter] = None,
    max_pages: Optional[int] = None,
    deadline: Optional[DeadlineTracker] = None,
) -> List[str]:
    """Discovers prompt and pack URLs from YouMind sitemaps.

    Traverses:
      1. https://youmind.com/site-pages/sitemap.xml
      2. https://youmind.com/prompt-library/sitemap.xml
      3. https://youmind.com/prompts/sitemap/{0..n}.xml (stopping on 404/empty)
    """
    discovered_urls: List[str] = []
    seen: Set[str] = set()
    pages_scanned = 0

    def add_url(raw_loc: str) -> None:
        loc = raw_loc.strip()
        if not loc or loc in seen:
            return
        # Only collect prompt details, video prompts, or prompts-pack
        if any(marker in loc for marker in ("/prompts/", "/video-prompts/", "/prompts-pack/")):
            # Exclude top-level category navigation hubs
            parts = loc.rstrip("/").split("/")
            last_part = parts[-1]
            if last_part in ("image", "video", "webpage", "styles", "subjects", "use-cases"):
                return
            seen.add(loc)
            discovered_urls.append(loc)

    # 1. Fetch site-pages sitemap and prompt-library sitemap
    for sm_url in DEFAULT_SITEMAP_URLS:
        if max_pages and pages_scanned >= max_pages:
            break
        if deadline:
            deadline.check("sitemap fetch")
        try:
            req_timeout = deadline.capped_timeout(30.0) if deadline else 30.0
            resp = http_client.get(sm_url, timeout=req_timeout)
            pages_scanned += 1
            if is_cloudflare_challenge(resp.status_code, resp.text):
                raise CloudflareChallengeError(f"Cloudflare challenge encountered on sitemap {sm_url}")
            if resp.status_code == 200:
                locs = re.findall(r"<loc>(.*?)</loc>", resp.text, re.IGNORECASE)
                for loc in locs:
                    add_url(loc)
        except (CloudflareChallengeError, AdapterTimeoutError, BrowserTimeoutError, AdapterCancelledError):
            raise
        except Exception as e:
            logger.warning("Error fetching sitemap %s: %s", sm_url, e)

        if emitter:
            emitter.emit_progress(
                phase="discovery",
                counters=make_counters(discovered=len(discovered_urls)),
            )

    # 2. Traverse prompts/sitemap/{0..n}.xml until 404 or empty
    idx = 0
    use_nested_prefix = False

    while True:
        if max_pages and pages_scanned >= max_pages:
            break
        if deadline:
            deadline.check("sitemap index traversal")

        prefix = "/sitemaps/prompts/sitemap" if use_nested_prefix else "/prompts/sitemap"
        sm_url = f"{YOUMIND_SITE_URL}{prefix}/{idx}.xml"

        try:
            req_timeout = deadline.capped_timeout(30.0) if deadline else 30.0
            resp = http_client.get(sm_url, timeout=req_timeout)
            pages_scanned += 1

            if is_cloudflare_challenge(resp.status_code, resp.text):
                raise CloudflareChallengeError(f"Cloudflare challenge encountered on sitemap {sm_url}")

            if resp.status_code == 404:
                # If index 0 failed with /prompts/sitemap/, try /sitemaps/prompts/sitemap/ once
                if idx == 0 and not use_nested_prefix:
                    use_nested_prefix = True
                    continue
                # Normal termination on 404
                break

            if resp.status_code != 200:
                break

            locs = re.findall(r"<loc>(.*?)</loc>", resp.text, re.IGNORECASE)
            if not locs:
                # Empty sitemap indicates end of indexed sitemaps
                break

            for loc in locs:
                add_url(loc)

            idx += 1

        except CloudflareChallengeError:
            raise
        except Exception as e:
            logger.warning("Error traversing sitemap index %d: %s", idx, e)
            break

        if emitter:
            emitter.emit_progress(
                phase="discovery",
                counters=make_counters(discovered=len(discovered_urls)),
            )

    return discovered_urls


# ---------------------------------------------------------------------------
# HTML Extraction & Item Builders
# ---------------------------------------------------------------------------

def stage_and_record_media(
    media_item: AdapterMediaItem,
    staging_dir: str,
    media_client: SafeHttpClient,
) -> bool:
    """Safely stages a remote media file into request.staging_dir and records sha256 + bytes."""
    allowed_hosts = [h.lower() for h in ALLOWED_MEDIA_HOSTS.get("youmind", ())]
    parsed = urlparse(media_item.remote_url)
    host = (parsed.hostname or "").lower()

    if host not in allowed_hosts:
        media_item.status = "restricted"
        media_item.error = f"Host '{host}' not in ALLOWED_MEDIA_HOSTS.youmind"
        return False

    try:
        staged_rel, byte_count, sha256_hex = download_media_to_staging(
            http_client=media_client,
            remote_url=media_item.remote_url,
            staging_dir=staging_dir,
            staged_relative_path=media_item.staged_relative_path or f"youmind/{media_item.media_key.replace(':', '_')}.bin",
        )
        media_item.staged_relative_path = staged_rel
        media_item.bytes = byte_count
        media_item.sha256 = sha256_hex
        media_item.status = "ready"
        return True
    except (AdapterTimeoutError, BrowserTimeoutError, AdapterCancelledError):
        raise
    except Exception as e:
        media_item.status = "failed"
        media_item.error = redact_log_message(str(e))
        return False


def parse_youmind_page_html(
    html_content: str,
    page_url: str,
    request: AdapterRequest,
    media_client: Optional[SafeHttpClient] = None,
    intercepted_videos: Optional[Sequence[str]] = None,
) -> AdapterItem:
    """Parses YouMind detail prompt page HTML into a validated AdapterItem."""
    soup = BeautifulSoup(html_content, "html.parser")

    # 1. Challenge check
    page_title = soup.title.get_text() if soup.title else ""
    if is_cloudflare_challenge(None, html_content[:2048], page_title):
        raise CloudflareChallengeError("Cloudflare Turnstile challenge detected in HTML")

    # 2. Identity and canonical URL
    source_identity, identity_kind, identity_review_status, canonical_url = compute_source_identity(page_url)

    # 3. Title
    h1 = soup.find("h1")
    raw_title = clean_title(h1.get_text()) if h1 else ""
    title_generated = False
    if not raw_title and page_title:
        raw_title = clean_title(page_title.split("—")[0].split("-")[0])

    # 4. Prompt Text (Preserved raw 100%, never stripped!)
    textarea = soup.find("textarea")
    prompt_text = textarea.get_text() if textarea else ""
    if not prompt_text:
        composer = soup.find(attrs={"class": re.compile(r"input|composer|prompt-text", re.I)})
        if composer:
            prompt_text = composer.get_text()

    if not prompt_text:
        content_status = "incomplete"
        content_warnings = ["MISSING_PROMPT_TEXT"]
        prompt_text = ""
    else:
        content_status = "valid"
        content_warnings = []

    if not raw_title and prompt_text:
        first_line = prompt_text.replace("\r\n", " ").replace("\n", " ").strip()
        raw_title = (first_line[:60] + "...") if len(first_line) > 60 else first_line
        title_generated = True

    # 5. Description
    meta_desc = soup.find("meta", attrs={"name": "description"}) or soup.find(
        "meta", attrs={"property": "og:description"}
    )
    description = meta_desc.get("content", "").strip() if meta_desc else ""
    if not description and h1:
        for sib in h1.find_next_siblings():
            if sib.name in ("p", "div") and sib.get_text().strip():
                txt = sib.get_text().strip()
                if len(txt) > 20 and not any(k in txt for k in ["Tạo ảnh", "Sao chép", "PROMPT", "Câu lệnh"]):
                    description = txt
                    break

    # 6. Type
    badge_type = None
    for sp in soup.find_all("span"):
        stxt = sp.get_text().strip().upper()
        if stxt in ("PROMPT HÌNH ẢNH", "IMAGE PROMPT"):
            badge_type = "image"
            break
        elif stxt in ("PROMPT VIDEO", "VIDEO PROMPT"):
            badge_type = "video"
            break
        elif any(k in stxt for k in ("TẠO WEBSITE", "WEBSITE PROMPT", "PROMPT WEB")):
            badge_type = "website"
            break

    if badge_type:
        source_type = badge_type
    elif "/video-prompts/" in page_url.lower() or "/video-prompt/" in page_url.lower():
        source_type = "video"
    elif "/webpage" in page_url.lower() or "/website" in page_url.lower():
        source_type = "website"
    else:
        source_type = "image"

    normalized_type = source_type if source_type in ("image", "video", "website", "text") else "image"

    # 7. AI Model
    source_model: Optional[str] = None
    model_btn = soup.find(attrs={"data-chat-model-trigger-label": "true"})
    if model_btn:
        source_model = model_btn.get_text().strip()
    else:
        model_link = soup.find("a", href=re.compile(r"/models/"))
        if model_link:
            source_model = model_link.get_text().strip()

    normalized_model = normalize_model(source_model)
    source_models = [source_model] if source_model else []

    # 8. Author, published date, language
    author_name, published_raw, lang_raw = parse_metadata_box_soup(soup)
    author = {"name": author_name, "username": author_name.lstrip("@")} if author_name else None

    source_created_at, _ = parse_source_timestamp(published_raw)
    source_created_at_raw = published_raw

    # 9. Media extraction
    media_items: List[AdapterMediaItem] = []
    safe_ident = re.sub(r"[^A-Za-z0-9_.-]+", "_", source_identity)

    # Images
    candidate_images: List[str] = []
    for img in soup.find_all("img"):
        src = img.get("src", "")
        if src and not any(k in src.lower() for k in ("avatar", "icon", "logo", "flag", "svg")):
            candidate_images.append(src)

    for pos, img_src in enumerate(candidate_images[:3]):
        resolved_img, cdn_orig, err = resolve_youmind_image_url(img_src)
        if resolved_img:
            ext = os.path.splitext(urlparse(resolved_img).path)[1] or ".jpg"
            staged_path = f"youmind/{safe_ident}/image_{pos}{ext}"
            m_item = AdapterMediaItem(
                media_key=f"{source_identity}:image:{pos}",
                role="image",
                position=pos,
                remote_url=resolved_img,
                raw_remote_url=img_src,
                cdn_original_url=cdn_orig,
                staged_relative_path=staged_path,
                expected_mime="image/jpeg" if ext in (".jpg", ".jpeg") else "image/png",
                status="pending",
                mapping_confidence="exact",
            )
            if request.limits.download_media and media_client:
                stage_and_record_media(m_item, request.staging_dir, media_client)
            media_items.append(m_item)

    # Videos from DOM and intercepted requests
    video_urls: List[str] = []
    for v in soup.find_all("video"):
        v_src = v.get("src")
        if v_src and v_src.startswith("http"):
            video_urls.append(v_src)
        for s in v.find_all("source"):
            s_src = s.get("src")
            if s_src and s_src.startswith("http"):
                video_urls.append(s_src)

    if intercepted_videos:
        for iv in intercepted_videos:
            if iv not in video_urls:
                video_urls.append(iv)

    # Filter and classify videos
    valid_videos: List[str] = []
    for vu in video_urls:
        if classify_media_role(vu) == "video":
            if vu not in valid_videos:
                valid_videos.append(vu)

    for vpos, v_url in enumerate(valid_videos[:2]):
        ext = os.path.splitext(urlparse(v_url).path)[1] or ".mp4"
        staged_path = f"youmind/{safe_ident}/video_{vpos}{ext}"
        vm_item = AdapterMediaItem(
            media_key=f"{source_identity}:video:{vpos}",
            role="video",
            position=vpos,
            remote_url=v_url,
            raw_remote_url=v_url,
            cdn_original_url=None,
            staged_relative_path=staged_path,
            expected_mime="video/mp4",
            status="pending",
            mapping_confidence="exact",
        )
        if request.limits.download_media and media_client:
            stage_and_record_media(vm_item, request.staging_dir, media_client)
        media_items.append(vm_item)

    # 10. ContentHash v1
    hash_payload = {
        "promptText": prompt_text,
        "normalizedType": normalized_type,
        "normalizedModel": normalized_model,
        "title": raw_title if not title_generated else None,
        "titleGenerated": title_generated,
        "description": description or None,
        "language": lang_raw.lower() if lang_raw else None,
        "categories": [source_type.capitalize()] if source_type else [],
        "tags": [],
        "sourceModels": source_models,
    }
    content_hash = compute_content_hash(hash_payload)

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
        source_urls=[page_url],
        title=raw_title,
        title_generated=title_generated,
        description=description,
        source_model=source_model,
        source_models=source_models,
        normalized_model=normalized_model,
        categories=[source_type.capitalize()] if source_type else [],
        tags=[],
        language=lang_raw.lower() if lang_raw else None,
        author=author,
        collection=None,
        content_warnings=content_warnings,
        media=media_items,
        scraped_at=datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        source_created_at=source_created_at,
        source_created_at_raw=source_created_at_raw,
    )


def parse_youmind_pack_html(
    html_content: str,
    pack_url: str,
    request: AdapterRequest,
    media_client: Optional[SafeHttpClient] = None,
) -> List[AdapterItem]:
    """Parses YouMind prompts-pack page extracting all child prompts with safe deterministic keys."""
    soup = BeautifulSoup(html_content, "html.parser")

    # Challenge check
    pack_page_title = soup.title.get_text() if soup.title else ""
    if is_cloudflare_challenge(None, html_content[:2048], pack_page_title):
        raise CloudflareChallengeError("Cloudflare Turnstile challenge detected in pack HTML")

    h1 = soup.find("h1")
    collection_title = clean_title(h1.get_text()) if h1 else "Prompt Pack"
    route = normalize_youmind_route(pack_url)
    pack_slug = route["last_seg"]

    author_name, published_raw, lang_raw = parse_metadata_box_soup(soup)
    author = {"name": author_name, "username": author_name.lstrip("@")} if author_name else None
    source_created_at, _ = parse_source_timestamp(published_raw)

    items: List[AdapterItem] = []
    textareas = soup.find_all("textarea")

    for idx, ta in enumerate(textareas):
        prompt_text = ta.get_text()
        if not prompt_text or not prompt_text.strip():
            continue

        # Look for child key on container
        parent_container = ta.find_parent(attrs={"data-child-key": True}) or ta.find_parent(attrs={"id": True})
        child_key = None
        child_key_source = None
        if parent_container:
            child_key = parent_container.get("data-child-key") or parent_container.get("id")
            if child_key:
                child_key_source = "site_dom_id"

        # Check for child route link
        child_route_url = None
        child_link = ta.find_parent("div").find("a", href=re.compile(r"/(?:video-)?prompts/")) if ta.find_parent("div") else None
        if child_link:
            href = child_link.get("href", "")
            child_route_url = urljoin(pack_url, href)

        ambiguous = child_key is None and child_route_url is None

        source_ident, ident_kind, ident_status, canon_url = compute_source_identity(
            canonical_url=pack_url,
            pack_slug=pack_slug,
            child_key=child_key,
            child_key_source=child_key_source,
            child_route_url=child_route_url,
            ambiguous=ambiguous,
            child_sequence_hint=idx + 1,
        )

        prev_heading = None
        for prev in ta.find_all_previous(["h2", "h3", "h4"]):
            ptxt = prev.get_text().strip()
            if ptxt and not any(k in ptxt for k in ["Lý do", "About", "Cách", "Phù hợp", "Thêm gói", "Dành cho", "Tạo ảnh"]):
                prev_heading = ptxt
                break

        child_title = prev_heading or f"{collection_title} - Prompt {idx + 1}"
        title_generated = prev_heading is None

        prompt_type = "image"
        norm_type = "image"
        collection_info = {
            "packSlug": pack_slug,
            "title": collection_title,
            "url": f"https://youmind.com/prompts-pack/{pack_slug}",
            "childKey": child_key or f"seq-{idx + 1}",
            "childKeySource": child_key_source or "ambiguous",
            "childUrl": canon_url,
        }

        hash_payload = {
            "promptText": prompt_text,
            "normalizedType": norm_type,
            "normalizedModel": None,
            "title": child_title if not title_generated else None,
            "titleGenerated": title_generated,
            "description": f"Collection: {collection_title}",
            "language": lang_raw.lower() if lang_raw else None,
            "categories": ["Collection"],
            "tags": [],
            "sourceModels": [],
        }
        c_hash = compute_content_hash(hash_payload)

        item = AdapterItem(
            source_identity=source_ident,
            identity_kind=ident_kind,
            identity_review_status=ident_status,
            canonical_url=canon_url,
            source_type=prompt_type,
            normalized_type=norm_type,
            prompt_text=prompt_text,
            content_status="valid",
            content_hash=c_hash,
            source_urls=[pack_url],
            title=child_title,
            title_generated=title_generated,
            description=f"Collection: {collection_title}",
            source_model=None,
            source_models=[],
            normalized_model=None,
            categories=["Collection"],
            tags=[],
            language=lang_raw.lower() if lang_raw else None,
            author=author,
            collection=collection_info,
            content_warnings=[],
            media=[],
            scraped_at=datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            source_created_at=source_created_at,
            source_created_at_raw=published_raw,
        )
        items.append(item)

    return items


# ---------------------------------------------------------------------------
# Legacy Import Mode
# ---------------------------------------------------------------------------

def run_legacy_import(request: AdapterRequest, emitter: JsonlEmitter) -> int:
    """Imports legacy crawled data from all_prompts.json into protocol v1.0.0 items."""
    legacy_root = request.legacy_root
    if not legacy_root or not os.path.exists(legacy_root):
        emitter.emit_error(
            code="INTERNAL_ERROR",
            message=f"Missing or invalid legacyRoot: {legacy_root}",
            phase="discovery",
        )
        return 1

    emitter.emit_progress(phase="discovery", counters=make_counters(discovered=0))

    candidate_files = [
        os.path.join(legacy_root, "all_prompts.json"),
        os.path.join(legacy_root, "data", "all_prompts.json"),
        os.path.join(legacy_root, "exports", "all_prompts.json"),
    ]
    raw_records: List[Dict[str, Any]] = []

    for cpath in candidate_files:
        if os.path.isfile(cpath):
            try:
                with open(cpath, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        raw_records = data
                        break
            except Exception as e:
                logger.warning("Failed to parse legacy JSON at %s: %s", cpath, e)

    if not raw_records:
        emitter.emit_error(
            code="PARSE_ERROR",
            message=f"No valid all_prompts.json found in {legacy_root}",
            phase="discovery",
        )
        return 1

    max_items = request.limits.max_items if request.limits else None
    if max_items:
        raw_records = raw_records[:max_items]

    processed_count = 0
    deadline = DeadlineTracker(request.timeout_sec)
    for idx, rec in enumerate(raw_records):
        deadline.check("legacy import item")
        source_url = rec.get("source_url") or ""
        legacy_id = rec.get("id")

        try:
            # Handle pack vs individual prompt
            if "/prompts-pack/" in source_url:
                source_ident, ident_kind, ident_status, canon_url = compute_source_identity(
                    canonical_url=source_url,
                    legacy_id=legacy_id,
                    child_key_source="legacy_manifest",
                )
            else:
                source_ident, ident_kind, ident_status, canon_url = compute_source_identity(
                    canonical_url=source_url,
                )
        except Exception:
            # Fallback identity if source_url cannot be normalized
            safe_leg = sanitize_provisional_token(legacy_id) or f"item-{idx}"
            source_ident = f"legacy:{safe_leg}"
            ident_kind = "legacy_fallback"
            ident_status = "needs_review"
            canon_url = source_url or f"https://youmind.com/prompt/{safe_leg}"

        raw_prompt_text = rec.get("prompt_text") or ""
        source_model = rec.get("ai_model")
        normalized_model = normalize_model(source_model)
        source_models = [source_model] if source_model else []

        raw_type = (rec.get("prompt_type") or "image").lower()
        norm_type = raw_type if raw_type in ("image", "video", "website", "text") else "image"

        title = rec.get("title") or ""
        title_generated = bool(rec.get("title_generated", False))

        source_created_at, _ = parse_source_timestamp(rec.get("created_at"))
        scraped_at, _ = parse_source_timestamp(rec.get("scraped_at"))
        if not scraped_at:
            scraped_at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        # Media items
        media_items: List[AdapterMediaItem] = []
        safe_ident = re.sub(r"[^A-Za-z0-9_.-]+", "_", source_ident)

        raw_img = rec.get("image_url")
        if raw_img:
            resolved_img, cdn_orig, _ = resolve_youmind_image_url(raw_img)
            if resolved_img:
                ext = os.path.splitext(urlparse(resolved_img).path)[1] or ".jpg"
                media_items.append(
                    AdapterMediaItem(
                        media_key=f"{source_ident}:image:0",
                        role="image",
                        position=0,
                        remote_url=resolved_img,
                        raw_remote_url=raw_img,
                        cdn_original_url=cdn_orig,
                        staged_relative_path=f"youmind/{safe_ident}/image_0{ext}",
                        status="pending",
                        mapping_confidence="exact",
                    )
                )

        raw_vid = rec.get("video_url")
        if raw_vid:
            role = classify_media_role(raw_vid)
            if role == "video":
                ext = os.path.splitext(urlparse(raw_vid).path)[1] or ".mp4"
                media_items.append(
                    AdapterMediaItem(
                        media_key=f"{source_ident}:video:0",
                        role="video",
                        position=0,
                        remote_url=raw_vid,
                        raw_remote_url=raw_vid,
                        cdn_original_url=None,
                        staged_relative_path=f"youmind/{safe_ident}/video_0{ext}",
                        status="pending",
                        mapping_confidence="exact",
                    )
                )
            elif role == "image":
                # Strayed .jpg from pbs.twimg.com in video_url
                resolved_vimg, cdn_vorig, _ = resolve_youmind_image_url(raw_vid)
                if resolved_vimg:
                    ext = os.path.splitext(urlparse(resolved_vimg).path)[1] or ".jpg"
                    media_items.append(
                        AdapterMediaItem(
                            media_key=f"{source_ident}:image:1",
                            role="image",
                            position=1,
                            remote_url=resolved_vimg,
                            raw_remote_url=raw_vid,
                            cdn_original_url=cdn_vorig,
                            staged_relative_path=f"youmind/{safe_ident}/image_1{ext}",
                            status="pending",
                            mapping_confidence="derived",
                        )
                    )

        # ContentHash v1
        hash_payload = {
            "promptText": raw_prompt_text,
            "normalizedType": norm_type,
            "normalizedModel": normalized_model,
            "title": title if not title_generated else None,
            "titleGenerated": title_generated,
            "description": rec.get("description") or None,
            "language": rec.get("language", "").lower() if rec.get("language") else None,
            "categories": [rec.get("category")] if rec.get("category") else [],
            "tags": rec.get("tags") if isinstance(rec.get("tags"), list) else [],
            "sourceModels": source_models,
        }
        content_hash = compute_content_hash(hash_payload)

        author_val = rec.get("author")
        author_dict = (
            {"name": author_val, "username": str(author_val).lstrip("@")}
            if author_val
            else None
        )

        adapter_item = AdapterItem(
            source_identity=source_ident,
            identity_kind=ident_kind,
            identity_review_status=ident_status,
            canonical_url=canon_url,
            source_type=raw_type,
            normalized_type=norm_type,
            prompt_text=raw_prompt_text,
            content_status="valid" if raw_prompt_text else "incomplete",
            content_hash=content_hash,
            legacy_id=legacy_id,
            source_urls=[source_url] if source_url else [],
            title=title,
            title_generated=title_generated,
            description=rec.get("description"),
            source_model=source_model,
            source_models=source_models,
            normalized_model=normalized_model,
            categories=[rec.get("category")] if rec.get("category") else [],
            tags=rec.get("tags") if isinstance(rec.get("tags"), list) else [],
            language=rec.get("language", "").lower() if rec.get("language") else None,
            author=author_dict,
            collection={"title": rec.get("collection_title")} if rec.get("collection_title") else None,
            content_warnings=[],
            media=media_items,
            scraped_at=scraped_at,
            scraped_at_raw=rec.get("scraped_at"),
            source_created_at=source_created_at,
            source_created_at_raw=rec.get("created_at"),
        )

        emitter.emit_item(adapter_item)
        processed_count += 1

    emitter.emit_checkpoint(
        phase="extraction",
        cursor={"last_import_count": processed_count},
        can_advance_cursor=True,
        coverage_note=f"Imported {processed_count} items from legacy data",
    )
    return 0


# ---------------------------------------------------------------------------
# Main Crawl Execution
# ---------------------------------------------------------------------------

def run_crawler(request: AdapterRequest, emitter: JsonlEmitter) -> int:
    """Coordinates YouMind crawl across discovery, extraction, media download, and checkpoints."""
    cancelled = False
    start_time = time.time()
    timeout_sec = float(request.timeout_sec or 300)
    deadline = DeadlineTracker(timeout_sec)

    # Signal handling
    def handle_sig(sig, frame):
        nonlocal cancelled
        cancelled = True

    old_sigint = None
    old_sigterm = None
    try:
        old_sigint = signal.signal(signal.SIGINT, handle_sig)
        if hasattr(signal, "SIGTERM"):
            old_sigterm = signal.signal(signal.SIGTERM, handle_sig)
    except Exception:
        pass

    allowed_all = set(ALLOWED_PAGE_HOSTS.get("youmind", ())) | set(ALLOWED_MEDIA_HOSTS.get("youmind", ()))
    http_client = SafeHttpClient(allowed_hosts=allowed_all, default_timeout_sec=30.0)

    try:
        deadline.check("before crawl began")
        cursor = request.cursor or {}
        known_ids: Set[str] = set(cursor.get("known_ids", []))
        last_seen_id: Optional[str] = cursor.get("last_seen_id")

        # ------------------------------------------------------------------
        # Mode: retry_media
        # ------------------------------------------------------------------
        if request.mode == "retry_media":
            target_urls = request.target_urls or []
            processed_items: List[AdapterItem] = []

            for target_url in target_urls:
                if cancelled:
                    raise AdapterCancelledError("Crawl cancelled by signal")
                deadline.check("retry_media")

                resp = http_client.get(target_url)
                if is_cloudflare_challenge(resp.status_code, resp.text):
                    raise CloudflareChallengeError(f"Challenge on {target_url}")
                if resp.status_code != 200:
                    continue

                item = parse_youmind_page_html(resp.text, target_url, request, media_client=http_client)
                emitter.emit_item(item)
                processed_items.append(item)

            emitter.emit_checkpoint(
                phase="media",
                cursor=cursor,
                can_advance_cursor=True,
                coverage_note=f"Retried media for {len(processed_items)} items",
            )
            return 0

        # ------------------------------------------------------------------
        # Mode: reconcile_scan
        # ------------------------------------------------------------------
        if request.mode == "reconcile_scan":
            target_urls = request.target_urls or []
            processed_items = []

            for target_url in target_urls:
                if cancelled:
                    raise AdapterCancelledError("Crawl cancelled by signal")
                deadline.check("reconcile_scan")

                resp = http_client.get(target_url)
                if is_cloudflare_challenge(resp.status_code, resp.text):
                    raise CloudflareChallengeError(f"Challenge on {target_url}")
                if resp.status_code != 200:
                    continue

                if "/prompts-pack/" in target_url:
                    pack_items = parse_youmind_pack_html(resp.text, target_url, request, media_client=http_client)
                    for pi in pack_items:
                        emitter.emit_item(pi)
                        processed_items.append(pi)
                else:
                    item = parse_youmind_page_html(resp.text, target_url, request, media_client=http_client)
                    emitter.emit_item(item)
                    processed_items.append(item)

            emitter.emit_checkpoint(
                phase="reconciliation",
                cursor=cursor,
                can_advance_cursor=True,
                coverage_note=f"Reconciled {len(processed_items)} items",
            )
            return 0

        # ------------------------------------------------------------------
        # Discovery Phase (check_new & incremental_sync)
        # ------------------------------------------------------------------
        emitter.emit_progress(phase="discovery", counters=make_counters(discovered=0))
        candidate_urls = discover_sitemaps(
            http_client=http_client,
            emitter=emitter,
            max_pages=request.limits.max_pages,
            deadline=deadline,
        )

        overlap_threshold = (
            request.limits.overlap_items
            if (request.limits and request.limits.overlap_items is not None)
            else 5
        )
        consecutive_overlap = 0
        items_to_crawl: List[str] = []

        for candidate_url in candidate_urls:
            if cancelled:
                raise AdapterCancelledError("Crawl cancelled during discovery")
            deadline.check("discovery")

            # Determine predicted identity for overlap check
            try:
                pred_id, _, _, _ = compute_source_identity(candidate_url)
            except Exception:
                pred_id = None

            is_overlap = pred_id and (pred_id in known_ids or pred_id == last_seen_id)
            if is_overlap:
                if request.mode == "incremental_sync":
                    consecutive_overlap += 1
                    if consecutive_overlap >= overlap_threshold:
                        break
            else:
                consecutive_overlap = 0
                items_to_crawl.append(candidate_url)
                if request.limits and request.limits.max_items and len(items_to_crawl) >= request.limits.max_items:
                    break

        emitter.emit_progress(
            phase="discovery",
            counters=make_counters(discovered=len(items_to_crawl)),
        )

        # ------------------------------------------------------------------
        # Extraction & Media Download Phase
        # ------------------------------------------------------------------
        processed_items = []
        errors_count = 0
        for idx, item_url in enumerate(items_to_crawl):
            if cancelled:
                raise AdapterCancelledError("Crawl cancelled during extraction")
            deadline.check("extraction")

            resp = http_client.get(item_url)
            if is_cloudflare_challenge(resp.status_code, resp.text):
                raise CloudflareChallengeError(f"Cloudflare Turnstile challenge on {item_url}")

            if resp.status_code == 404:
                continue
            if resp.status_code != 200:
                errors_count += 1
                continue

            try:
                if "/prompts-pack/" in item_url:
                    pack_items = parse_youmind_pack_html(resp.text, item_url, request, media_client=http_client)
                    for pi in pack_items:
                        deadline.check("processing pack item")
                        emitter.emit_item(pi)
                        processed_items.append(pi)
                        if request.limits and request.limits.max_items and len(processed_items) >= request.limits.max_items:
                            break
                else:
                    item = parse_youmind_page_html(resp.text, item_url, request, media_client=http_client)
                    emitter.emit_item(item)
                    processed_items.append(item)
            except (AdapterTimeoutError, BrowserTimeoutError, AdapterCancelledError, CloudflareChallengeError):
                raise
            except Exception as parse_err:
                errors_count += 1
                logger.warning("Error parsing item %s: %s", item_url, parse_err)
                continue

            if request.limits and request.limits.max_items and len(processed_items) >= request.limits.max_items:
                break

            emitter.emit_progress(
                phase="extraction",
                counters=make_counters(
                    discovered=len(items_to_crawl),
                    processed=len(processed_items),
                    errors=errors_count,
                ),
            )

        # ------------------------------------------------------------------
        # Checkpoint & Cursor Advance
        # ------------------------------------------------------------------
        new_cursor = dict(cursor)
        if processed_items:
            new_cursor["last_seen_id"] = processed_items[0].source_identity

        updated_known = list(known_ids.union({it.source_identity for it in processed_items}))
        new_cursor["known_ids"] = updated_known[-1000:]
        new_cursor["last_crawl_at"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        can_advance = (errors_count == 0 and len(processed_items) == len(items_to_crawl))
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=new_cursor,
            can_advance_cursor=can_advance,
            coverage_note=f"Extracted {len(processed_items)}/{len(items_to_crawl)} items (errors: {errors_count})",
        )
        return 0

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
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Cloudflare Turnstile challenge encountered",
        )
        return 3

    except (AdapterCancelledError, BrowserCancelledError, KeyboardInterrupt):
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Crawl cancelled by signal or user request",
        )
        emitter.emit_error(
            code="CANCELLED",
            message="Crawl cancelled",
            retryable=True,
            phase="extraction",
        )
        return 4

    except (AdapterTimeoutError, BrowserTimeoutError):
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Crawl exceeded timeout limit",
        )
        emitter.emit_error(
            code="TIMEOUT",
            message="Timeout limit reached",
            retryable=True,
            phase="extraction",
        )
        return 4

    except Exception as exc:
        emitter.emit_error(
            code="INTERNAL_ERROR",
            message=f"Fatal exception in YouMind adapter: {str(exc)}",
            retryable=True,
            phase="extraction",
        )
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note=f"Fatal exception: {str(exc)}",
        )
        return 1

    finally:
        http_client.close()
        try:
            if old_sigint is not None:
                signal.signal(signal.SIGINT, old_sigint)
            if old_sigterm is not None and hasattr(signal, "SIGTERM"):
                signal.signal(signal.SIGTERM, old_sigterm)
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

def run_adapter(request: AdapterRequest, emitter: JsonlEmitter) -> int:
    """Standard adapter entrypoint matching Prompt Protocol v1.0.0.

    Exit codes:
      0: Success / controlled completion
      1: Fatal internal error
      3: WAITING_FOR_USER (Cloudflare Turnstile challenge)
      4: CANCELLED / TIMEOUT
    """
    try:
        if request.mode == "legacy_import":
            return run_legacy_import(request, emitter)
        return run_crawler(request, emitter)
    except (AdapterCancelledError, BrowserCancelledError, KeyboardInterrupt):
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Crawl cancelled",
        )
        emitter.emit_error(
            code="CANCELLED",
            message="Crawl cancelled by signal or user request",
            retryable=True,
            phase="extraction",
        )
        return 4
    except (AdapterTimeoutError, BrowserTimeoutError) as to_err:
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Crawl exceeded timeout limit",
        )
        emitter.emit_error(
            code="TIMEOUT",
            message=str(to_err) or "Timeout limit reached",
            retryable=True,
            phase="extraction",
        )
        return 4
