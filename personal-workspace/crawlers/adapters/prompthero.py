"""PromptHero crawler adapter adhering to Prompt Protocol v1.0.0.

Provides robust discovery, extraction, incremental sync with overlap detection,
Cloudflare Turnstile challenge handling, and media download for PromptHero.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import os
import re
import shutil
import sys
import time
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

from crawlers.common.hash import compute_content_hash
from crawlers.common.http import SafeHttpClient, download_media_to_staging
from crawlers.common.protocol import (
    ALLOWED_MEDIA_HOSTS,
    ALLOWED_PAGE_HOSTS,
    MODEL_ALIAS_MAP,
    AdapterItem,
    AdapterLimits,
    AdapterMediaItem,
    AdapterRequest,
    JsonlEmitter,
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


HEX_ID_REGEX = re.compile(r"/prompt/([a-f0-9]+)", re.IGNORECASE)

DEFAULT_DISCOVERY_URLS = [
    "https://prompthero.com/video?sort=new",
    "https://prompthero.com/kling-prompts?sort=new",
    "https://prompthero.com/sora-prompts?sort=new",
    "https://prompthero.com/veo-prompts?sort=new",
    "https://prompthero.com/runway-prompts?sort=new",
    "https://prompthero.com/luma-prompts?sort=new",
    "https://prompthero.com/hailuo-prompts?sort=new",
    "https://prompthero.com/video",
]

GENERIC_TITLES = {
    "untitled",
    "prompt",
    "video prompt",
    "ai prompt",
    "ai generated video",
    "video",
    "p-video-replace",
    "prompt 001",
    "new prompt",
    "image prompt",
    "prompt text unavailable",
    "prompt unavailable",
    "no prompt text",
}

STOP_WORDS_END = {
    "in", "at", "to", "for", "with", "of", "and", "or", "by", "a", "an", "the", "on"
}

KNOWN_MODEL_KEYWORDS = [
    ("grok-imagine-video", "Grok Imagine Video"),
    ("grok imagine video", "Grok Imagine Video"),
    ("grok video 1.5", "Grok Video 1.5"),
    ("seedance 2.5", "Seedance 2.5"),
    ("seedance 2.0", "Seedance 2.0"),
    ("seedance", "Seedance"),
    ("hailuo", "Hailuo"),
    ("kling", "Kling"),
    ("sora", "Sora"),
    ("veo 3.1", "Veo 3.1"),
    ("veo", "Veo"),
    ("runway", "Runway"),
    ("luma", "Luma"),
    ("pika", "Pika"),
    ("wanx", "Wanx"),
    ("p-video-replace", "P-Video-Replace"),
    ("roop", "Roop"),
    ("flux video", "Flux Video"),
    ("flux", "Flux Video"),
    ("midjourney", "Midjourney"),
    ("dall-e", "DALL-E"),
    ("stable", "Stable Diffusion"),
    ("chatgpt", "ChatGPT"),
]


# ---------------------------------------------------------------------------
# Identifier & Canonical URL Helpers
# ---------------------------------------------------------------------------

def extract_prompt_hex_id(url: str) -> str:
    """Extracts hex ID from URL like https://prompthero.com/prompt/03f97fd3747-p-video-replace..."""
    m = HEX_ID_REGEX.search(url)
    if m:
        return m.group(1).lower()
    return hashlib.md5(url.encode("utf-8")).hexdigest()[:11].lower()


def build_identity(hex_id: str) -> Tuple[str, str]:
    """Returns (source_identity, canonical_url)."""
    source_identity = f"ph_{hex_id}"
    canonical_url = f"https://prompthero.com/prompt/{hex_id}"
    return source_identity, canonical_url


# ---------------------------------------------------------------------------
# Model, Title & Slug Extraction
# ---------------------------------------------------------------------------

def detect_model(soup: BeautifulSoup, url: str) -> Optional[str]:
    """Detects AI model from DOM or URL slug."""
    for el in soup.find_all(lambda t: t and "model used" in t.get_text().lower()):
        parent = el.find_parent("div")
        if parent:
            text = parent.get_text(separator=" ", strip=True)
            text = re.sub(r"model used", "", text, flags=re.IGNORECASE).strip()
            if text and len(text) < 60:
                for code, name in KNOWN_MODEL_KEYWORDS:
                    if code in text.lower() or name.lower() in text.lower():
                        return name
                first_token = text.split()[0]
                if len(first_token) > 1:
                    return first_token

    url_lower = url.lower()
    for code, name in KNOWN_MODEL_KEYWORDS:
        if code in url_lower:
            return name

    return None


def clean_text_for_title(text: str) -> str:
    t = re.sub(r"--[a-zA-Z0-9_-]+(\s+[^\s]+)?", " ", text)
    t = re.sub(r"\([a-zA-Z0-9_\s,.:-]+\:[0-9.]+\)", " ", t)
    t = re.sub(r"[<>{}\[\]]", " ", t)
    filler_patterns = [
        r"\b(masterpiece|best quality|ultra realistic|hyperrealistic|photorealistic|8k resolution|4k resolution|cinematic lighting|trending on artstation|unreal engine 5)\b"
    ]
    for fp in filler_patterns:
        t = re.sub(fp, " ", t, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", t).strip()


def generate_title_from_prompt(
    prompt_text: str, model_name: str = "", raw_title: str = "", url: str = ""
) -> str:
    cleaned = clean_text_for_title(prompt_text)
    if not cleaned or len(cleaned) < 3 or cleaned.startswith("[") or "unavailable" in cleaned.lower():
        cleaned = ""
        if raw_title:
            cleaned_raw = re.sub(
                r"^(Video|Grok Imagine Video|Veo|Sora|Kling|Runway|Luma|P-Video-Replace|Hailuo|Pika|Seedance)\s+prompt:\s*",
                "",
                raw_title,
                flags=re.IGNORECASE,
            ).strip()
            if cleaned_raw and len(cleaned_raw) > 2 and not any(g in cleaned_raw.lower() for g in GENERIC_TITLES):
                cleaned = cleaned_raw
        if not cleaned and url:
            slug_part = url.split("/prompt/")[-1].split("?")[0]
            tokens = re.split(r"[-_]+", slug_part)
            meaningful = [w for w in tokens[1:] if w.lower() not in {"v1", "v2", "v3", "prompt", "video"}]
            if meaningful:
                cleaned = " ".join(meaningful)
        if not cleaned:
            cleaned = f"{model_name or 'Cinematic'} Video Scene"

    sentences = re.split(r"[.!?\n;]+", cleaned)
    first_chunk = sentences[0].strip()
    words = first_chunk.split()
    if len(words) < 5 and len(sentences) > 1:
        first_chunk = (sentences[0].strip() + " " + sentences[1].strip()).strip()
        words = first_chunk.split()

    if len(words) > 12:
        selected_words = words[:12]
    elif len(words) < 4:
        all_words = cleaned.split()
        selected_words = all_words[: min(10, len(all_words))]
    else:
        selected_words = words

    while selected_words and (
        selected_words[-1].lower() in STOP_WORDS_END or re.match(r"^[\W_]+$", selected_words[-1])
    ):
        selected_words.pop()

    title = " ".join(selected_words)
    title = re.sub(r"[\s,.:;_\-]+$", "", title)
    title_words = title.split()
    if len(title_words) < 4:
        if model_name and model_name.lower() not in title.lower():
            title_words.insert(0, model_name)
        if len(title_words) < 4:
            title_words.append("Video")
        if len(title_words) < 4:
            title_words.append("Scene")

    final_title_words = []
    minor_words = {"a", "an", "the", "and", "but", "or", "for", "nor", "on", "at", "to", "by", "with", "in", "of"}
    for idx, w in enumerate(title_words):
        w_clean = re.sub(r"[\W_]+", "", w)
        w_lower = w_clean.lower()
        if idx == 0 or idx == len(title_words) - 1 or w_lower not in minor_words:
            final_title_words.append(w.capitalize())
        else:
            final_title_words.append(w.lower())
    final_title = " ".join(final_title_words)
    return final_title if final_title else f"{model_name or 'Cinematic'} Video Scene"


def resolve_title(
    raw_title: Optional[str], prompt_text: str, model_name: str = "", url: str = ""
) -> Tuple[str, bool]:
    """Resolves title and returns (title, title_generated). title_generated is strictly boolean."""
    cleaned_raw = ""
    is_truncated = False
    if raw_title:
        cleaned_raw = raw_title.strip()
        if "..." in cleaned_raw or "…" in cleaned_raw:
            is_truncated = True
        cleaned_raw = re.sub(r"\s*-\s*PromptHero.*$", "", cleaned_raw, flags=re.IGNORECASE)
        cleaned_raw = re.sub(
            r"^(Video|Grok Imagine Video|Veo|Sora|Kling|Runway|Luma|P-Video-Replace|Hailuo|Pika|Seedance)\s+prompt:\s*",
            "",
            cleaned_raw,
            flags=re.IGNORECASE,
        )
        cleaned_raw = re.sub(r"[\s.…]+$", "", cleaned_raw).strip()

    is_generic = (not cleaned_raw) or (cleaned_raw.lower() in GENERIC_TITLES) or len(cleaned_raw) < 5
    words = cleaned_raw.split()
    if words and words[-1].lower() in STOP_WORDS_END:
        is_truncated = True

    if not is_generic and not is_truncated and len(words) >= 4:
        raw_words = cleaned_raw.split()
        final_raw_words = []
        minor_words = {"a", "an", "the", "and", "but", "or", "for", "nor", "on", "at", "to", "by", "with", "in", "of"}
        for idx, w in enumerate(raw_words):
            w_lower = w.lower()
            if idx == 0 or idx == len(raw_words) - 1 or w_lower not in minor_words:
                final_raw_words.append(w.capitalize())
            else:
                final_raw_words.append(w.lower())
        formatted_raw = " ".join(final_raw_words)
        return formatted_raw, False

    gen_title = generate_title_from_prompt(prompt_text, model_name=model_name, raw_title=raw_title or "", url=url)
    return gen_title, True


# ---------------------------------------------------------------------------
# Prompt Text, JSON-LD, Media & Author Extraction
# ---------------------------------------------------------------------------

def extract_prompt_text(soup: BeautifulSoup) -> str:
    """Extracts raw prompt text without collapsing internal whitespace."""
    for c in soup.find_all("div", class_=lambda cl: cl and "bg-muted" in cl):
        span = c.find("span")
        if span:
            txt = span.get_text()
            if len(txt.strip()) > 3 and not txt.strip().startswith("["):
                return txt
        c_text = c.get_text()
        if len(c_text.strip()) > 3 and not c_text.strip().startswith("["):
            return c_text

    for h in soup.find_all(["h2", "h3"]):
        if h.get_text(strip=True).lower() == "prompt":
            parent = h.find_parent("div")
            if parent:
                parent_text = parent.get_text()
                if "No prompt text was saved" in parent_text:
                    return ""
                cleaned = (
                    parent_text.replace("Prompt", "")
                    .replace("Try this prompt", "")
                    .replace("Copy", "")
                )
                if len(cleaned.strip()) > 3 and not cleaned.strip().startswith("["):
                    return cleaned

    for meta_name in ["description", "og:description"]:
        meta_desc = soup.find("meta", attrs={"name": meta_name}) or soup.find("meta", attrs={"property": meta_name})
        if meta_desc and meta_desc.get("content"):
            content = meta_desc["content"]
            m_quote = re.search(r'·\s*"([^"]+)"', content)
            if m_quote:
                return m_quote.group(1)
            if " - Explore this" in content:
                extracted = content.split(" - Explore this")[0]
                extracted = re.sub(r"^.*?prompt\s*", "", extracted, flags=re.IGNORECASE)
                if len(extracted.strip()) > 5 and not extracted.strip().startswith("["):
                    return extracted

    return ""


def find_json_ld(soup: BeautifulSoup) -> Optional[Dict[str, Any]]:
    for s in soup.find_all("script", type="application/ld+json"):
        if not s.string:
            continue
        try:
            data = json.loads(s.string)
            if isinstance(data, dict):
                if data.get("@type") in ("VideoObject", "ImageObject") or "contentUrl" in data:
                    return data
                if "@graph" in data and isinstance(data["@graph"], list):
                    for item in data["@graph"]:
                        if isinstance(item, dict) and item.get("@type") in ("VideoObject", "ImageObject"):
                            return item
            elif isinstance(data, list):
                for item in data:
                    if isinstance(item, dict) and item.get("@type") in ("VideoObject", "ImageObject"):
                        return item
        except Exception:
            continue
    return None


def extract_main_player_video(
    soup: BeautifulSoup, json_ld: Optional[Dict[str, Any]], current_hex_id: str
) -> Optional[str]:
    """Extracts ONLY the main player video URL.

    Strictly avoids recommendation cards, related prompts, and global video tag contamination.
    """
    # 1. From JSON-LD VideoObject contentUrl
    if json_ld and json_ld.get("@type") == "VideoObject" and json_ld.get("contentUrl"):
        v_url = json_ld["contentUrl"].strip()
        if v_url.startswith("https://"):
            return v_url

    # 2. From meta og:video
    og_video = soup.find("meta", property="og:video")
    if og_video and og_video.get("content"):
        v_url = og_video["content"].strip()
        if v_url.startswith("https://"):
            return v_url

    # 3. From main player DOM <video>
    for v in soup.find_all("video"):
        # Check if video is inside a recommendation link (<a href="/prompt/OTHER_ID">)
        parent_link = v.find_parent("a", href=True)
        if parent_link:
            href = parent_link["href"]
            if "/prompt/" in href:
                m = HEX_ID_REGEX.search(href)
                if m and m.group(1).lower() != current_hex_id.lower():
                    continue

        # Check if video is inside a container marking recommendations/related
        parent_section = v.find_parent(
            lambda tag: tag.name in ("div", "section")
            and any(
                c in " ".join(tag.get("class", [])).lower()
                for c in ["recommend", "related", "more-by", "feed", "grid-cols"]
            )
        )
        if parent_section:
            heading = parent_section.find(["h2", "h3", "h4"])
            if heading and any(kw in heading.get_text().lower() for kw in ["more by", "related", "similar"]):
                continue

        src = v.get("src")
        if src and src.startswith("https://"):
            return src

        for s in v.find_all("source"):
            ssrc = s.get("src")
            if ssrc and ssrc.startswith("https://"):
                return ssrc

    return None


def extract_thumbnail_url(soup: BeautifulSoup, json_ld: Optional[Dict[str, Any]]) -> Optional[str]:
    """Extracts thumbnail URL strictly from allowed domains."""
    candidates: List[Optional[str]] = []

    if json_ld:
        thumb = json_ld.get("thumbnailUrl") or json_ld.get("image")
        if isinstance(thumb, str):
            candidates.append(thumb)
        elif isinstance(thumb, dict) and "url" in thumb:
            candidates.append(thumb["url"])

    og_img = soup.find("meta", property="og:image")
    if og_img and og_img.get("content"):
        candidates.append(og_img["content"])

    tw_img = soup.find("meta", attrs={"name": "twitter:image"})
    if tw_img and tw_img.get("content"):
        candidates.append(tw_img["content"])

    for v in soup.find_all("video"):
        poster = v.get("poster")
        if poster:
            candidates.append(poster)

    for cand in candidates:
        if cand and cand.startswith("https://"):
            parsed = urlparse(cand)
            host = (parsed.hostname or "").lower()
            if host in ALLOWED_MEDIA_HOSTS.get("prompthero", ("cdn.prompthero.com", "img.prompthero.com")):
                return cand.strip()

    return None


def extract_author(soup: BeautifulSoup, json_ld: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Extracts author profile information."""
    author_name: Optional[str] = None
    author_id: Optional[str] = None
    author_image: Optional[str] = None

    if json_ld and "author" in json_ld:
        author_data = json_ld["author"]
        if isinstance(author_data, dict):
            author_name = author_data.get("name")
            author_id = author_data.get("@id") or author_data.get("id") or author_name
            author_image = author_data.get("image")
        elif isinstance(author_data, str):
            author_name = author_data
            author_id = author_data

    if not author_name:
        meta_auth = soup.find("meta", attrs={"name": "article:author"}) or soup.find(
            "meta", attrs={"property": "article:author"}
        )
        if meta_auth and meta_auth.get("content"):
            author_name = meta_auth["content"].strip()
            author_id = author_name

    if not author_name:
        for a in soup.find_all("a", href=True):
            href = a["href"]
            if href.startswith("/@") or href.startswith("/u/"):
                uname = href.split("/")[-1].lstrip("@")
                if uname and len(uname) < 40:
                    author_name = uname
                    author_id = uname
                    break

    if not author_name:
        return None

    clean_uname = str(author_name).strip().lstrip("@")
    profile_url = f"https://prompthero.com/@{clean_uname}"

    avatar_url = None
    if author_image and isinstance(author_image, str) and author_image.startswith("https://"):
        avatar_url = author_image

    return {
        "id": str(author_id) if author_id else clean_uname,
        "name": str(author_name),
        "username": clean_uname,
        "profileUrl": profile_url,
        "avatarUrl": avatar_url,
        "verified": None,
    }


def parse_prompt_page_html(
    html_content: str,
    page_url: str,
    hex_id: str,
    request: AdapterRequest,
    media_client: Optional[SafeHttpClient] = None,
) -> AdapterItem:
    """Parses prompt detail page HTML into an AdapterItem."""
    soup = BeautifulSoup(html_content, "html.parser")
    source_identity, canonical_url = build_identity(hex_id)

    json_ld = find_json_ld(soup)
    detected_model_name = detect_model(soup, page_url)

    prompt_text = extract_prompt_text(soup)

    h1 = soup.find("h1")
    raw_title = h1.get_text(strip=True) if h1 else None
    if not raw_title and json_ld:
        raw_title = json_ld.get("name")
    if not raw_title:
        meta_og_title = soup.find("meta", property="og:title")
        if meta_og_title and meta_og_title.get("content"):
            raw_title = meta_og_title["content"].strip()

    title, title_generated = resolve_title(
        raw_title=raw_title,
        prompt_text=prompt_text,
        model_name=detected_model_name or "",
        url=page_url,
    )

    main_video_url = extract_main_player_video(soup, json_ld, hex_id)
    thumbnail_url = extract_thumbnail_url(soup, json_ld)

    is_video = bool(main_video_url)
    source_type = "video" if is_video else "image"
    normalized_type = "video" if is_video else "image"

    source_model = detected_model_name
    source_models = [source_model] if source_model else []
    normalized_model: Optional[str] = None
    if source_model:
        normalized_model = MODEL_ALIAS_MAP.get(source_model.lower().strip())

    categories = ["Video"] if is_video else ["Image"]
    tags: List[str] = []
    if json_ld and json_ld.get("keywords"):
        kw = json_ld["keywords"]
        if isinstance(kw, str):
            tags = [t.strip() for t in kw.split(",") if t.strip()]
        elif isinstance(kw, list):
            tags = [str(t).strip() for t in kw if str(t).strip()]

    author = extract_author(soup, json_ld)

    has_valid_prompt = bool(prompt_text and not prompt_text.startswith("["))
    if has_valid_prompt:
        content_status = "valid"
    else:
        content_status = "incomplete"

    source_created_at_raw: Optional[str] = None
    if json_ld:
        source_created_at_raw = json_ld.get("uploadDate") or json_ld.get("dateCreated")
    if not source_created_at_raw:
        m_pub = soup.find("meta", attrs={"name": "article:published_time"}) or soup.find(
            "meta", attrs={"property": "article:published_time"}
        )
        if m_pub and m_pub.get("content"):
            source_created_at_raw = m_pub["content"].strip()

    source_created_at, _ = parse_source_timestamp(source_created_at_raw)

    source_updated_at_raw: Optional[str] = None
    if json_ld:
        source_updated_at_raw = json_ld.get("dateModified")
    if not source_updated_at_raw:
        m_mod = soup.find("meta", attrs={"property": "article:modified_time"})
        if m_mod and m_mod.get("content"):
            source_updated_at_raw = m_mod["content"].strip()

    source_updated_at, _ = parse_source_timestamp(source_updated_at_raw)

    scraped_at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    # Content hash
    hash_payload = {
        "promptText": prompt_text,
        "normalizedType": normalized_type,
        "title": title,
        "titleGenerated": title_generated,
        "description": None,
        "sourceModels": source_models,
        "normalizedModel": normalized_model,
        "categories": categories,
        "tags": tags,
        "language": "en",
    }
    content_hash = compute_content_hash(hash_payload)

    # Process Media items
    media_items: List[AdapterMediaItem] = []
    download_requested = bool(request.limits and request.limits.download_media)

    if main_video_url:
        v_item = AdapterMediaItem(
            media_key=f"{source_identity}_video_0",
            role="video",
            position=0,
            remote_url=main_video_url,
            status="pending",
            mapping_confidence="exact",
            expected_mime="video/mp4",
        )
        if download_requested and request.staging_dir and media_client:
            v_staged_rel = f"{source_identity}/video_00.mp4"
            try:
                staged_rel, byte_size, sha256_hex = download_media_to_staging(
                    http_client=media_client,
                    remote_url=main_video_url,
                    staging_dir=request.staging_dir,
                    staged_relative_path=v_staged_rel,
                )
                v_item.status = "ready"
                v_item.staged_relative_path = staged_rel
                v_item.bytes = byte_size
                v_item.sha256 = sha256_hex
            except (BrowserTimeoutError, BrowserCancelledError):
                raise
            except Exception as e:
                v_item.status = "failed"
                v_item.error = redact_log_message(str(e))
        media_items.append(v_item)

    if thumbnail_url:
        t_ext = ".jpg"
        if ".png" in thumbnail_url.lower():
            t_ext = ".png"
        elif ".webp" in thumbnail_url.lower():
            t_ext = ".webp"

        t_item = AdapterMediaItem(
            media_key=f"{source_identity}_thumb_0",
            role="thumbnail",
            position=len(media_items),
            remote_url=thumbnail_url,
            status="pending",
            mapping_confidence="derived" if main_video_url else "exact",
            expected_mime="image/jpeg" if t_ext == ".jpg" else f"image/{t_ext.strip('.')}",
        )
        if download_requested and request.staging_dir and media_client:
            t_staged_rel = f"{source_identity}/thumbnail{t_ext}"
            try:
                staged_rel, byte_size, sha256_hex = download_media_to_staging(
                    http_client=media_client,
                    remote_url=thumbnail_url,
                    staging_dir=request.staging_dir,
                    staged_relative_path=t_staged_rel,
                )
                t_item.status = "ready"
                t_item.staged_relative_path = staged_rel
                t_item.bytes = byte_size
                t_item.sha256 = sha256_hex
            except (BrowserTimeoutError, BrowserCancelledError):
                raise
            except Exception as e:
                t_item.status = "failed"
                t_item.error = redact_log_message(str(e))
        media_items.append(t_item)

    return AdapterItem(
        source_identity=source_identity,
        identity_kind="site_id",
        identity_review_status="ok",
        canonical_url=canonical_url,
        source_urls=[page_url],
        original_post_url=page_url,
        legacy_id=None,
        title=title,
        title_generated=title_generated,
        description=None,
        source_type=source_type,
        normalized_type=normalized_type,
        source_model=source_model,
        source_models=source_models,
        normalized_model=normalized_model,
        categories=categories,
        tags=tags,
        prompt_text=prompt_text,
        language="en",
        author=author,
        collection=None,
        content_status=content_status,
        content_warnings=[],
        content_hash=content_hash,
        media=media_items,
        scraped_at=scraped_at,
        scraped_at_raw=scraped_at,
        source_created_at=source_created_at,
        source_created_at_raw=source_created_at_raw,
        source_updated_at=source_updated_at,
        source_updated_at_raw=source_updated_at_raw,
        raw_metadata=None,
    )


# ---------------------------------------------------------------------------
# Cloudflare Turnstile Challenge Detection
# ---------------------------------------------------------------------------

def is_page_challenge(page: Any, session: Any, response: Any = None) -> bool:
    """Detects Cloudflare Turnstile or anti-bot challenge page."""
    if response and getattr(response, "status", None) == 403:
        return True

    if hasattr(session, "check_page_challenge") and session.check_page_challenge(page):
        return True

    try:
        title = page.title()
        if ChallengeDetector.is_challenge(title=title):
            return True
    except Exception:
        pass

    try:
        content = page.content()[:4096]
        if ChallengeDetector.is_challenge(body_sample=content):
            return True
    except Exception:
        pass

    return False


# ---------------------------------------------------------------------------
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


# Crawl Modes Execution
# ---------------------------------------------------------------------------

def run_legacy_import(request: AdapterRequest, emitter: JsonlEmitter) -> int:
    """Imports legacy crawled data without active browser session."""
    legacy_root = request.legacy_root
    if not legacy_root or not os.path.exists(legacy_root):
        emitter.emit_error("INTERNAL_ERROR", f"Missing or invalid legacyRoot: {legacy_root}")
        return 1

    emitter.emit_progress("discovery", make_counters(discovered=0))

    records: List[Dict[str, Any]] = []

    # Check for all_prompts.json
    all_json_candidates = [
        os.path.join(legacy_root, "all_prompts.json"),
        os.path.join(legacy_root, "exports", "all_prompts.json"),
        os.path.join(legacy_root, "data", "all_prompts.json"),
    ]
    for c_path in all_json_candidates:
        if os.path.isfile(c_path):
            try:
                with open(c_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        records = data
                        break
            except Exception:
                pass

    # If no export JSON found, inspect prompts directory
    if not records:
        prompts_dir = os.path.join(legacy_root, "prompts")
        if os.path.isdir(prompts_dir):
            for entry in os.listdir(prompts_dir):
                sub = os.path.join(prompts_dir, entry)
                if os.path.isdir(sub):
                    meta_path = os.path.join(sub, "metadata.json")
                    if os.path.isfile(meta_path):
                        try:
                            with open(meta_path, "r", encoding="utf-8") as f:
                                meta_item = json.load(f)
                                meta_item["_legacy_folder"] = sub
                                records.append(meta_item)
                        except Exception:
                            pass

    max_items = request.limits.max_items if request.limits else None
    if max_items:
        records = records[:max_items]

    emitter.emit_progress("discovery", make_counters(discovered=len(records)))

    media_client: Optional[SafeHttpClient] = None
    if request.limits and request.limits.download_media:
        media_client = SafeHttpClient(
            allowed_hosts=set(ALLOWED_MEDIA_HOSTS.get("prompthero", ("cdn.prompthero.com", "img.prompthero.com"))),
            default_timeout_sec=30.0,
        )

    processed_count = 0
    start_time = time.monotonic()
    timeout_sec = float(request.timeout_sec or 300)
    try:
        for idx, rec in enumerate(records):
            if (time.monotonic() - start_time) >= timeout_sec:
                raise BrowserTimeoutError(f"Legacy import exceeded timeout ({timeout_sec}s)")
            raw_id = rec.get("id") or extract_prompt_hex_id(rec.get("source_url") or "")
            hex_id = raw_id.replace("ph_", "").lower()
            source_identity, canonical_url = build_identity(hex_id)

            prompt_text = rec.get("prompt_text") or ""
            source_model = rec.get("model")
            source_models = [source_model] if source_model else []
            normalized_model = MODEL_ALIAS_MAP.get(source_model.lower().strip()) if source_model else None

            title = rec.get("title") or f"{source_model or 'AI'} Video"
            title_generated = bool(rec.get("title_generated", False))

            video_urls = rec.get("video_urls") or []
            main_video_url = video_urls[0] if video_urls else None
            thumbnail_url = rec.get("thumbnail_url")

            is_video = bool(main_video_url)
            source_type = "video" if is_video else "image"
            normalized_type = "video" if is_video else "image"

            categories = ["Video"] if is_video else ["Image"]
            tags = rec.get("tags") or []

            hash_payload = {
                "promptText": prompt_text,
                "normalizedType": normalized_type,
                "title": title,
                "titleGenerated": title_generated,
                "description": None,
                "sourceModels": source_models,
                "normalizedModel": normalized_model,
                "categories": categories,
                "tags": tags,
                "language": "en",
            }
            content_hash = compute_content_hash(hash_payload)

            source_created_at, _ = parse_source_timestamp(rec.get("created_at"))
            scraped_at = rec.get("scraped_at") or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

            # Media items
            media_items: List[AdapterMediaItem] = []
            folder = rec.get("_legacy_folder")

            if main_video_url:
                v_item = AdapterMediaItem(
                    media_key=f"{source_identity}_video_0",
                    role="video",
                    position=0,
                    remote_url=main_video_url,
                    status="pending",
                    mapping_confidence="exact",
                    expected_mime="video/mp4",
                )
                if request.limits and request.limits.download_media and request.staging_dir:
                    staged_rel = f"{source_identity}/video_00.mp4"
                    local_staged_full = os.path.join(request.staging_dir, staged_rel)
                    os.makedirs(os.path.dirname(local_staged_full), exist_ok=True)

                    copied = False
                    if folder:
                        local_video_file = os.path.join(folder, "video_01.mp4")
                        if os.path.isfile(local_video_file):
                            try:
                                shutil.copyfile(local_video_file, local_staged_full)
                                size = os.path.getsize(local_staged_full)
                                with open(local_staged_full, "rb") as f:
                                    sha256 = hashlib.sha256(f.read()).hexdigest().lower()
                                v_item.status = "ready"
                                v_item.staged_relative_path = staged_rel
                                v_item.bytes = size
                                v_item.sha256 = sha256
                                copied = True
                            except Exception:
                                pass
                    if not copied and media_client:
                        try:
                            rel_p, b_len, s_hex = download_media_to_staging(
                                http_client=media_client,
                                remote_url=main_video_url,
                                staging_dir=request.staging_dir,
                                staged_relative_path=staged_rel,
                            )
                            v_item.status = "ready"
                            v_item.staged_relative_path = rel_p
                            v_item.bytes = b_len
                            v_item.sha256 = s_hex
                        except Exception as e:
                            v_item.status = "failed"
                            v_item.error = redact_log_message(str(e))
                media_items.append(v_item)

            if thumbnail_url:
                t_item = AdapterMediaItem(
                    media_key=f"{source_identity}_thumb_0",
                    role="thumbnail",
                    position=len(media_items),
                    remote_url=thumbnail_url,
                    status="pending",
                    mapping_confidence="derived" if main_video_url else "exact",
                    expected_mime="image/jpeg",
                )
                if request.limits and request.limits.download_media and request.staging_dir:
                    staged_rel = f"{source_identity}/thumbnail.jpg"
                    local_staged_full = os.path.join(request.staging_dir, staged_rel)
                    os.makedirs(os.path.dirname(local_staged_full), exist_ok=True)

                    copied = False
                    if folder:
                        local_thumb_file = os.path.join(folder, "thumbnail.jpg")
                        if os.path.isfile(local_thumb_file):
                            try:
                                shutil.copyfile(local_thumb_file, local_staged_full)
                                size = os.path.getsize(local_staged_full)
                                with open(local_staged_full, "rb") as f:
                                    sha256 = hashlib.sha256(f.read()).hexdigest().lower()
                                t_item.status = "ready"
                                t_item.staged_relative_path = staged_rel
                                t_item.bytes = size
                                t_item.sha256 = sha256
                                copied = True
                            except Exception:
                                pass
                    if not copied and media_client:
                        try:
                            rel_p, b_len, s_hex = download_media_to_staging(
                                http_client=media_client,
                                remote_url=thumbnail_url,
                                staging_dir=request.staging_dir,
                                staged_relative_path=staged_rel,
                            )
                            t_item.status = "ready"
                            t_item.staged_relative_path = rel_p
                            t_item.bytes = b_len
                            t_item.sha256 = s_hex
                        except Exception as e:
                            t_item.status = "failed"
                            t_item.error = redact_log_message(str(e))
                media_items.append(t_item)

            adapter_item = AdapterItem(
                source_identity=source_identity,
                identity_kind="site_id",
                identity_review_status="ok",
                canonical_url=canonical_url,
                source_urls=[rec.get("source_url") or canonical_url],
                original_post_url=rec.get("source_url") or canonical_url,
                legacy_id=raw_id,
                title=title,
                title_generated=title_generated,
                description=None,
                source_type=source_type,
                normalized_type=normalized_type,
                source_model=source_model,
                source_models=source_models,
                normalized_model=normalized_model,
                categories=categories,
                tags=tags,
                prompt_text=prompt_text,
                language="en",
                author=None,
                collection=None,
                content_status="valid" if prompt_text else "incomplete",
                content_warnings=[],
                content_hash=content_hash,
                media=media_items,
                scraped_at=scraped_at,
                scraped_at_raw=scraped_at,
                source_created_at=source_created_at,
                source_created_at_raw=rec.get("created_at"),
                source_updated_at=None,
                source_updated_at_raw=None,
                raw_metadata=None,
            )
            emitter.emit_item(adapter_item)
            processed_count += 1

            if (idx + 1) % 50 == 0:
                emitter.emit_progress("extraction", make_counters(discovered=len(records), processed=processed_count))

    finally:
        if media_client:
            media_client.close()

    emitter.emit_checkpoint(
        phase="extraction",
        cursor={"total_imported": processed_count},
        can_advance_cursor=True,
        coverage_note=f"Legacy import completed for {processed_count} items",
    )
    return 0


def run_browser_crawl(request: AdapterRequest, emitter: JsonlEmitter) -> int:
    """Runs browser-driven crawl modes (check_new, incremental_sync, reconcile_scan, retry_media)."""
    profile_dir = request.browser_profile_dir
    # The interactive login action is the only flow that opens a visible Chrome window.
    # Crawl runs reuse the persistent profile without showing a window.
    is_headless = True
    session_timeout = float(request.timeout_sec or 300)

    network_policy = NetworkPolicy(
        allowed_page_hosts=set(ALLOWED_PAGE_HOSTS.get("prompthero", ("prompthero.com", "www.prompthero.com"))),
        allowed_media_hosts=set(ALLOWED_MEDIA_HOSTS.get("prompthero", ("cdn.prompthero.com", "img.prompthero.com"))),
    )
    callbacks = BrowserCallbacks(
        redactor=redact_url,
        logger=lambda msg: None,
    )

    try:
        with launch_browser_session(
            profile_dir=profile_dir,
            headless=is_headless,
            channel="chrome",
            network_policy=network_policy,
            callbacks=callbacks,
            timeout_sec=session_timeout,
            extra_launch_args=["--disable-blink-features=AutomationControlled"],
        ) as session:

            # ------------------------------------------------------------------
            # Phase 1: Discovery
            # ------------------------------------------------------------------
            items_to_crawl: List[Tuple[str, str]] = []  # (url, hex_id)
            seen_source_ids: Set[str] = set()

            cursor = request.cursor or {}
            known_ids = set(cursor.get("known_ids") or [])
            last_seen_id = cursor.get("last_seen_id")
            if last_seen_id:
                known_ids.add(last_seen_id)

            max_pages = (
                request.limits.max_pages
                if (request.limits and request.limits.max_pages is not None)
                else (1 if request.mode == "check_new" else 10)
            )
            max_items = request.limits.max_items if request.limits else None
            overlap_threshold = (
                request.limits.overlap_items
                if (request.limits and request.limits.overlap_items is not None)
                else 5
            )

            # If target URLs are explicitly provided in request, bypass listing discovery
            if request.target_urls:
                for u in request.target_urls:
                    hid = extract_prompt_hex_id(u)
                    items_to_crawl.append((u, hid))
                    seen_source_ids.add(f"ph_{hid}")
                emitter.emit_progress(
                    phase="discovery",
                    counters=make_counters(discovered=len(items_to_crawl)),
                )
            else:
                consecutive_overlap = 0
                stop_discovery = False

                discovery_page = session.new_page()
                pages_scanned_count = 0
                try:
                    for base_url in DEFAULT_DISCOVERY_URLS:
                        if stop_discovery:
                            break
                        for page_idx in range(1, max_pages + 1):
                            if stop_discovery:
                                break
                            session.check_deadline()

                            if page_idx == 1:
                                list_url = base_url
                            else:
                                sep = "&" if "?" in base_url else "?"
                                list_url = f"{base_url}{sep}page={page_idx}"

                            try:
                                resp = session.goto(discovery_page, list_url, wait_until="domcontentloaded", default_timeout_ms=45000)
                            except (BrowserTimeoutError, BrowserCancelledError):
                                raise
                            except Exception as nav_err:
                                emitter.emit_error(
                                    code="NETWORK_ERROR",
                                    message=f"Failed to load listing page {list_url}: {nav_err}",
                                    phase="discovery",
                                    target_url=list_url,
                                    retryable=True,
                                )
                                break

                            if is_page_challenge(discovery_page, session, resp):
                                emitter.emit_error(
                                    code="WAITING_FOR_USER",
                                    message="Cloudflare Turnstile challenge detected",
                                    retryable=False,
                                    requires_user_action=True,
                                    http_status=403,
                                    target_url=list_url,
                                    phase="discovery",
                                )
                                return 3

                            pages_scanned_count += 1
                            links = discovery_page.query_selector_all("a[href*='/prompt/']")
                            page_found_any = False

                            for a in links:
                                session.check_deadline()
                                href = a.get_attribute("href")
                                if not href:
                                    continue
                                full_url = urljoin(list_url, href).split("#")[0].split("?")[0]
                                hex_id = extract_prompt_hex_id(full_url)
                                source_id = f"ph_{hex_id}"

                                if source_id in seen_source_ids:
                                    continue
                                seen_source_ids.add(source_id)
                                page_found_any = True

                                if source_id in known_ids:
                                    consecutive_overlap += 1
                                    if consecutive_overlap >= overlap_threshold:
                                        stop_discovery = True
                                        break
                                else:
                                    consecutive_overlap = 0
                                    items_to_crawl.append((full_url, hex_id))
                                    if max_items and len(items_to_crawl) >= max_items:
                                        stop_discovery = True
                                        break

                            emitter.emit_progress(
                                phase="discovery",
                                counters=make_counters(discovered=len(items_to_crawl)),
                            )

                            if not page_found_any:
                                break
                finally:
                    try:
                        discovery_page.close()
                    except Exception:
                        pass

            # ------------------------------------------------------------------
            # Phase 2: Extraction & Media Download
            # ------------------------------------------------------------------
            processed_items: List[AdapterItem] = []
            errors_count = 0
            media_client = SafeHttpClient(
                allowed_hosts=set(ALLOWED_MEDIA_HOSTS.get("prompthero", ("cdn.prompthero.com", "img.prompthero.com"))),
                default_timeout_sec=30.0,
            )

            detail_page = session.new_page()
            try:
                for idx, (detail_url, hex_id) in enumerate(items_to_crawl):
                    session.check_deadline()
                    try:
                        resp = session.goto(detail_page, detail_url, wait_until="domcontentloaded", default_timeout_ms=45000)
                    except (BrowserTimeoutError, BrowserCancelledError):
                        raise
                    except Exception as nav_err:
                        errors_count += 1
                        emitter.emit_error(
                            code="NETWORK_ERROR",
                            message=f"Failed to load detail page {detail_url}: {nav_err}",
                            phase="extraction",
                            target_url=detail_url,
                            retryable=True,
                        )
                        continue

                    if is_page_challenge(detail_page, session, resp):
                        emitter.emit_error(
                            code="WAITING_FOR_USER",
                            message="Cloudflare Turnstile challenge detected",
                            retryable=False,
                            requires_user_action=True,
                            http_status=403,
                            target_url=detail_url,
                            phase="extraction",
                        )
                        return 3

                    status_code = getattr(resp, "status", None)
                    if status_code == 404:
                        errors_count += 1
                        emitter.emit_error(
                            code="PARSE_ERROR",
                            message="HTTP 404 Not Found",
                            phase="extraction",
                            target_url=detail_url,
                            http_status=404,
                            retryable=False,
                        )
                        continue

                    html_content = detail_page.content()
                    try:
                        adapter_item = parse_prompt_page_html(
                            html_content=html_content,
                            page_url=detail_url,
                            hex_id=hex_id,
                            request=request,
                            media_client=media_client,
                        )
                        emitter.emit_item(adapter_item)
                        processed_items.append(adapter_item)
                    except Exception as parse_err:
                        errors_count += 1
                        emitter.emit_error(
                            code="PARSE_ERROR",
                            message=f"Failed to parse prompt {detail_url}: {parse_err}",
                            phase="extraction",
                            target_url=detail_url,
                            retryable=False,
                        )
                        continue

                    emitter.emit_progress(
                        phase="extraction",
                        counters=make_counters(
                            discovered=len(items_to_crawl),
                            processed=len(processed_items),
                            errors=errors_count,
                        ),
                    )
            finally:
                try:
                    detail_page.close()
                except Exception:
                    pass
                media_client.close()

            # ------------------------------------------------------------------
            # Phase 3: Checkpoint & Cursor Advance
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

    except (BrowserCancelledError, KeyboardInterrupt):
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

    except BrowserTimeoutError:
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Crawl timed out",
        )
        emitter.emit_error(
            code="TIMEOUT",
            message="Browser automation timed out",
            retryable=True,
            phase="extraction",
        )
        return 4


# ---------------------------------------------------------------------------
# Main Adapter Entrypoint
# ---------------------------------------------------------------------------

def run_adapter(request: AdapterRequest, emitter: JsonlEmitter) -> int:
    """Standard adapter entrypoint matching the prompt-crawler protocol.

    Returns exit code:
      0: Success / controlled completion
      3: WAITING_FOR_USER (Cloudflare Turnstile challenge detected)
      4: CANCELLED / TIMEOUT
      1: Fatal internal error
    """
    try:
        if request.mode == "legacy_import":
            return run_legacy_import(request, emitter)
        return run_browser_crawl(request, emitter)
    except (BrowserCancelledError, KeyboardInterrupt):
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
    except BrowserTimeoutError as bte:
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=request.cursor or {},
            can_advance_cursor=False,
            coverage_note="Crawl timed out",
        )
        emitter.emit_error(
            code="TIMEOUT",
            message=str(bte) or "Browser automation timed out",
            retryable=True,
            phase="extraction",
        )
        return 4
