"""Protocol definitions, JSONL frame emitter, path validation, and redaction for crawlers."""

from __future__ import annotations

import calendar
import datetime
import json
import os
import re
import sys
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Set, TextIO, Tuple, Union
from urllib.parse import unquote, urlparse

PROMPT_PROTOCOL_VERSION = "1.0.0"

PROMPT_SOURCE_KEYS = ("meigen", "prompthero", "prompts-chat", "youmind")

CRAWL_MODES = (
    "legacy_import",
    "check_new",
    "incremental_sync",
    "reconcile_scan",
    "retry_media",
)

CRAWL_PHASES = (
    "discovery",
    "extraction",
    "normalization",
    "media",
    "reconciliation",
)

CRAWL_RUN_STATUSES = (
    "queued",
    "running",
    "succeeded",
    "partial",
    "failed",
    "cancelled",
    "cancelling",
    "waiting_for_user",
)

ADAPTER_ERROR_CODES = (
    "HTTP_403_BLOCKED",
    "HTTP_429_RATE_LIMITED",
    "CLOUDFLARE_CHALLENGE",
    "WAITING_FOR_USER",
    "TIMEOUT",
    "PARSE_ERROR",
    "SSRF_BLOCKED",
    "PATH_TRAVERSAL_BLOCKED",
    "CANCELLED",
    "NETWORK_ERROR",
    "INTERNAL_ERROR",
)

IDENTITY_KINDS = (
    "site_id",
    "route_site_id",
    "pack_child_key",
    "legacy_fallback",
)

IDENTITY_REVIEW_STATUSES = (
    "ok",
    "needs_review",
    "ambiguous",
)

NORMALIZED_PROMPT_TYPES = (
    "image",
    "video",
    "text",
    "audio",
    "website",
    "skill",
    "structured",
    "taste",
    "other",
)

CONTENT_STATUSES = (
    "valid",
    "incomplete",
    "needs_review",
)

MEDIA_ROLES = (
    "image",
    "video",
    "thumbnail",
    "derived_thumbnail",
)

MEDIA_ASSET_STATUSES = (
    "pending",
    "downloading",
    "ready",
    "missing",
    "failed",
    "restricted",
    "not_available",
)

MEDIA_MAPPING_CONFIDENCES = (
    "exact",
    "derived",
    "ambiguous",
)

ADAPTER_PROGRESS_COUNTER_KEYS: Tuple[str, ...] = (
    "discovered",
    "processed",
    "created",
    "updated",
    "unchanged",
    "needsReview",
    "mediaReady",
    "mediaPending",
    "mediaMissing",
    "mediaFailed",
    "errors",
    "restricted",
)

ALLOWED_PAGE_HOSTS: Dict[str, Tuple[str, ...]] = {
    "meigen": ("www.meigen.ai", "meigen.ai"),
    "prompthero": ("prompthero.com", "www.prompthero.com"),
    "prompts-chat": ("prompts.chat", "www.prompts.chat"),
    "youmind": ("youmind.com", "www.youmind.com"),
}

ALLOWED_MEDIA_HOSTS: Dict[str, Tuple[str, ...]] = {
    "meigen": ("images.meigen.ai",),
    "prompthero": ("cdn.prompthero.com", "img.prompthero.com"),
    "prompts-chat": (
        "prompts-chat-space.fra1.digitaloceanspaces.com",
        "cdn1.wiro.ai",
        "v3b.fal.media",
        "i.ibb.co",
        "pbs.twimg.com",
        "ik.imagekit.io",
    ),
    "youmind": (
        "youmind.com",
        "www.youmind.com",
        "cms-assets.youmind.com",
        "video.twimg.com",
        "pbs.twimg.com",
    ),
}

MODEL_ALIAS_MAP: Dict[str, Optional[str]] = {
    "agnes 2.5 flash": "agnes-2.5-flash",
    "agnes video 2.0": "agnes-video-2.0",
    "ai video": None,
    "chatgpt": "chatgpt",
    "claude opus 5.5": "claude-opus-5.5",
    "dall·e": "dall-e",
    "dall-e": "dall-e",
    "dreamshaper": "dreamshaper",
    "epicphotogasm": "epicphotogasm",
    "flux 3 image klein": "flux-3-image-klein",
    "flux video": "flux-video",
    "gemini 3.1 pro": "gemini-3.1-pro",
    "gpt image": "gpt-image",
    "gpt image 2": "gpt-image-2",
    "gpt image 2.5 sunburst": "gpt-image-2.5-sunburst",
    "gpt-6 astra": "gpt-6-astra",
    "grok imagine": "grok-imagine",
    "grok imagine video": "grok-imagine-video",
    "grok video 1.5": "grok-video-1.5",
    "hailuo": "hailuo",
    "happy": "happy",
    "hero": "hero",
    "hunyuan": "hunyuan",
    "kling": "kling",
    "luma": "luma",
    "midjourney": "midjourney",
    "minimax": "minimax",
    "minimax h3 heygen": "minimax-h3-heygen",
    "mistoon_sapphire": "mistoon-sapphire",
    "nano": "nano-banana",
    "nanobanana": "nano-banana",
    "nano banana pro": "nano-banana-pro",
    "openjourney": "openjourney",
    "other": None,
    "p-video-replace": "p-video-replace",
    "pixverse": "pixverse",
    "pony": "pony",
    "realistic": "realistic",
    "rev": "rev",
    "roop": "roop",
    "runway": "runway",
    "seedance": "seedance",
    "seedance 2.0": "seedance-2.0",
    "seedance 2.5": "seedance-2.5",
    "seedream 4.5": "seedream-4.5",
    "seedream 5.0 lite": "seedream-5.0-lite",
    "seedream 5.0 pro": "seedream-5.0-pro",
    "sora": "sora",
    "stable": "stable-diffusion",
    "topaz": "topaz",
    "unknown": None,
    "veo": "veo",
    "veo 3.1": "veo-3.1",
    "wanx": "wanx",
    "z image turbo": "z-image-turbo",
}


# ---------------------------------------------------------------------------
# Path and Identifier Safety
# ---------------------------------------------------------------------------

SAFE_ID_REGEX = re.compile(r"^[A-Za-z0-9_.-]+$")

WINDOWS_RESERVED_NAME_REGEX = re.compile(
    r"^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3]|conin\$|conout\$|clock\$)$",
    re.IGNORECASE,
)
CONTROL_CHAR_REGEX = re.compile(r"[\u0000-\u001f\u007f-\u009f]")
BIDI_AND_FORMAT_REGEX = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")
NON_ASCII_SPACE_REGEX = re.compile(
    r"[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]"
)
WINDOWS_FORBIDDEN_CHARS = set('<>:"/\\|?*')


def is_safe_path_segment(segment: str) -> bool:
    """Validates that a path segment is safe across Windows/POSIX and free of ADS / traversal."""
    if not segment or not isinstance(segment, str):
        return False
    if segment in (".", ".."):
        return False

    # Check length
    if len(segment) > 255:
        return False
    try:
        encoded = segment.encode("utf-8")
        if len(encoded) > 255:
            return False
    except UnicodeEncodeError:
        return False

    # No leading/trailing space or trailing period
    if segment.startswith(" ") or segment.endswith(" ") or segment.endswith("."):
        return False

    # Illegal characters on Windows / NTFS: < > : " / \ | ? *
    if any(ch in WINDOWS_FORBIDDEN_CHARS for ch in segment):
        return False

    # Control characters, bidi / zero-width, non-ascii whitespace, and surrogates
    if CONTROL_CHAR_REGEX.search(segment):
        return False
    if BIDI_AND_FORMAT_REGEX.search(segment):
        return False
    if NON_ASCII_SPACE_REGEX.search(segment):
        return False
    if any(0xD800 <= ord(ch) <= 0xDFFF for ch in segment):
        return False

    # Windows reserved names stem check (CON, PRN, AUX, NUL, COM1-9, LPT1-9, CONIN$, CONOUT$, CLOCK$, etc.)
    first_dot = segment.find(".")
    stem = (segment[:first_dot] if first_dot >= 0 else segment).rstrip()
    if not stem or WINDOWS_RESERVED_NAME_REGEX.match(stem):
        return False

    return True


def is_safe_relative_path(path_str: str) -> bool:
    """Validates that a relative path stays entirely within its root and has safe segments."""
    if not path_str or not isinstance(path_str, str):
        return False
    if "\\" in path_str or "\0" in path_str:
        return False
    if path_str.startswith("/") or path_str.endswith("/"):
        return False
    if re.match(r"^[A-Za-z]:", path_str):
        return False
    segments = path_str.split("/")
    if not segments:
        return False
    return all(is_safe_path_segment(s) for s in segments)


# ---------------------------------------------------------------------------
# Strict Real-Calendar Date/Time Validation
# ---------------------------------------------------------------------------

def is_leap_year(year: int) -> bool:
    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)


def days_in_month(year: int, month: int) -> int:
    if month == 2:
        return 29 if is_leap_year(year) else 28
    table = [0, 31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    if 1 <= month <= 12:
        return table[month]
    return 0


def is_valid_calendar_date(year: int, month: int, day: int) -> bool:
    """Validates real Gregorian calendar dates without automatic rollover."""
    if not isinstance(year, int) or isinstance(year, bool) or year < 1 or year > 9999:
        return False
    if not isinstance(month, int) or isinstance(month, bool) or month < 1 or month > 12:
        return False
    if not isinstance(day, int) or isinstance(day, bool) or day < 1:
        return False
    return day <= days_in_month(year, month)


def is_valid_clock_time(hour: int, minute: int, second: int, microsecond: int = 0) -> bool:
    if not isinstance(hour, int) or isinstance(hour, bool) or not (0 <= hour <= 23):
        return False
    if not isinstance(minute, int) or isinstance(minute, bool) or not (0 <= minute <= 59):
        return False
    if not isinstance(second, int) or isinstance(second, bool) or not (0 <= second <= 59):
        return False
    if not isinstance(microsecond, int) or isinstance(microsecond, bool) or not (0 <= microsecond <= 999999):
        return False
    return True


ISO_TIMESTAMP_REGEX = re.compile(
    r"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:Z|([+-])(\d{2}):?(\d{2}))$",
    re.IGNORECASE,
)
NAIVE_DATETIME_REGEX = re.compile(
    r"^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$"
)
ISO_DATE_ONLY_REGEX = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")


def parse_source_timestamp(raw_timestamp: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    """Strict ISO UTC timestamp parser validating real Gregorian dates and timezone offset bounds."""
    if not raw_timestamp or not isinstance(raw_timestamp, str) or not raw_timestamp.strip():
        return None, None

    trimmed = raw_timestamp.strip()
    match = ISO_TIMESTAMP_REGEX.match(trimmed)
    if match:
        year = int(match.group(1))
        month = int(match.group(2))
        day = int(match.group(3))
        hour = int(match.group(4))
        minute = int(match.group(5))
        second = int(match.group(6))

        if not is_valid_calendar_date(year, month, day):
            return None, "INVALID_CALENDAR_DATE"
        if not is_valid_clock_time(hour, minute, second):
            return None, "INVALID_CLOCK_TIME"

        frac_str = match.group(7)
        usec = int(frac_str[:6].ljust(6, "0")) if frac_str else 0

        tz_sign = match.group(8)
        tz_h = match.group(9)
        tz_m = match.group(10)

        if tz_sign is not None and tz_h is not None and tz_m is not None:
            offset_h = int(tz_h)
            offset_m = int(tz_m)
            if offset_m > 59:
                return None, "INVALID_TIMEZONE_OFFSET"
            total_offset_min = (offset_h * 60 + offset_m) * (1 if tz_sign == "+" else -1)
            if abs(total_offset_min) > 14 * 60:
                return None, "INVALID_TIMEZONE_OFFSET"
            tz = datetime.timezone(datetime.timedelta(minutes=total_offset_min))
        else:
            tz = datetime.timezone.utc

        try:
            dt = datetime.datetime(year, month, day, hour, minute, second, usec, tzinfo=tz)
            utc_dt = dt.astimezone(datetime.timezone.utc)
            iso_str = utc_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
            return iso_str, None
        except Exception:
            return None, "INVALID_TIMESTAMP"

    # Check naive datetime
    naive_match = NAIVE_DATETIME_REGEX.match(trimmed)
    if naive_match:
        y, m, d = int(naive_match.group(1)), int(naive_match.group(2)), int(naive_match.group(3))
        h, mi, s = int(naive_match.group(4)), int(naive_match.group(5)), int(naive_match.group(6))
        if not is_valid_calendar_date(y, m, d):
            return None, "INVALID_CALENDAR_DATE"
        if not is_valid_clock_time(h, mi, s):
            return None, "INVALID_CLOCK_TIME"
        return None, "NAIVE_DATETIME_NO_TIMEZONE"

    # Check date-only
    date_match = ISO_DATE_ONLY_REGEX.match(trimmed)
    if date_match:
        y, m, d = int(date_match.group(1)), int(date_match.group(2)), int(date_match.group(3))
        if not is_valid_calendar_date(y, m, d):
            return None, "INVALID_CALENDAR_DATE"
        return None, "DATE_ONLY_NO_TIMEZONE"

    # Check if shaped like ISO with timezone but invalid numbers
    if re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}", trimmed, re.IGNORECASE):
        return None, "INVALID_CALENDAR_DATE"

    return None, "UNPARSEABLE_TIMESTAMP"


# ---------------------------------------------------------------------------
# Redaction: Sensitive URLs, Tokens, Cookies, and HTTP Headers
# ---------------------------------------------------------------------------

SENSITIVE_QUERY_KEYS_PATTERN = (
    "access_token|refresh_token|id_token|auth_token|session_token|session_id|session|"
    "api_key|apikey|api-key|client_secret|secret_key|private_key|csrf_token|xsrf_token|"
    "x-amz-signature|x-amz-security-token|x-amz-credential|signature|sig|secret|token|"
    "code|auth|password|passwd|jwt"
)

SENSITIVE_QUERY_KEY_REGEX = re.compile(f"^(?:{SENSITIVE_QUERY_KEYS_PATTERN})$", re.IGNORECASE)

SENSITIVE_JSON_KEYS_PATTERN = (
    "proxy-authorization|authorization|set-cookie|cookies|cookie|x-api-key|x-auth-token|"
    "x-csrf-token|x-xsrf-token|x-session-token|x-access-token|x-amz-security-token|"
    "cf_clearance|__cf_bm|_cfuvid|access_token|refresh_token|id_token|auth_token|"
    "session_token|session_id|session|api_key|apikey|api-key|client_secret|secret_key|"
    "private_key|csrf_token|xsrf_token|signature|secret|token|password|passwd|jwt"
)

HEADER_ARRAY_JSON_REGEX = re.compile(
    r'(["\'])(cookie|cookies|set-cookie|authorization|proxy-authorization|x-api-key|x-auth-token|'
    r'x-csrf-token|x-xsrf-token|x-session-token|x-access-token|x-amz-security-token)\1\s*:\s*\[[^\]\r\n]*\]',
    re.IGNORECASE,
)

SENSITIVE_JSON_DQ_REGEX = re.compile(
    rf'(["\'])({SENSITIVE_JSON_KEYS_PATTERN})\1\s*:\s*"(?:\\.|[^"\\\r\n])*"',
    re.IGNORECASE,
)

SENSITIVE_JSON_SQ_REGEX = re.compile(
    rf'(["\'])({SENSITIVE_JSON_KEYS_PATTERN})\1\s*:\s*\'(?:\\.|[^\'\\\r\n])*\'',
    re.IGNORECASE,
)

RAW_URL_USERINFO_REGEX = re.compile(
    r"([a-z][a-z0-9+.-]*://)([^\s/?#\"<>'@]+(?::[^\s/?#\"<>'@]*)?)@",
    re.IGNORECASE,
)

ENCODED_URL_KV_REGEX = re.compile(
    r"(%3f|%26|%23)((?:(?!%3f|%26|%23|%3d)[A-Za-z0-9_.~%-])+)(%3d)(\[REDACTED\]|(?:(?!%26|%23|[&#\s\"'<>)\]}]).)*)",
    re.IGNORECASE,
)

DECODED_URL_PARAM_REGEX = re.compile(
    r"([?&#])([^?=&#\s\"'<>)\]}]+)=((?:\[REDACTED\]|[^&#\s\"'<>)\]}])*)",
    re.IGNORECASE,
)

URL_IN_LOG_REGEX = re.compile(r"\b[a-z][a-z0-9+.-]*://[^\s\"'<>`]+", re.IGNORECASE)

HTTP_HEADER_LINE_REGEX = re.compile(
    r"(^|[\r\n,;{\s])((?:proxy-)?authorization|set-cookie|cookie|x-api-key|x-auth-token|"
    r"x-csrf-token|x-xsrf-token|x-session-token|x-access-token|x-amz-security-token)\s*[:=]\s*[^\r\n]+",
    re.IGNORECASE,
)

STANDALONE_COOKIE_KV_REGEX = re.compile(
    r"(^|[\s;,&\"'({[])(cf_clearance|__cf_bm|_cfuvid|session_token|session_id|sessionid|session|"
    r"connect\.sid|better-auth\.session_token|__secure-next-auth\.session-token|csrftoken|"
    r"csrf_token|xsrf-token|auth_token|access_token|refresh_token|id_token|api_key|apikey|"
    r"client_secret|password|passwd|access%5[Ff]token|refresh%5[Ff]token|auth%5[Ff]token|"
    r"session%5[Ff]token|csrf%5[Ff]token|api%5[Ff]key)\s*=\s*(\[REDACTED\]|[^\s;&\"',}\]]+)",
    re.IGNORECASE,
)


def is_sensitive_query_key(raw_key: str, allow_double_decode: bool = False) -> bool:
    try:
        decoded_once = unquote(raw_key)
    except Exception:
        decoded_once = raw_key

    if SENSITIVE_QUERY_KEY_REGEX.match(decoded_once):
        return True
    if allow_double_decode:
        try:
            decoded_twice = unquote(decoded_once)
            if SENSITIVE_QUERY_KEY_REGEX.match(decoded_twice):
                return True
        except Exception:
            pass
    return False


def redact_encoded_query_segments(value: str) -> str:
    def repl(m: re.Match) -> str:
        sep, raw_key, eq, raw_val = m.group(1), m.group(2), m.group(3), m.group(4)
        if raw_val == "[REDACTED]" or not is_sensitive_query_key(raw_key, allow_double_decode=True):
            return m.group(0)
        return f"{sep}{raw_key}{eq}[REDACTED]"

    return ENCODED_URL_KV_REGEX.sub(repl, value)


def redact_param_list(raw_segment: str) -> str:
    if not raw_segment:
        return raw_segment
    parts = raw_segment.split("&")
    redacted_parts = []
    for part in parts:
        eq_idx = part.find("=")
        if eq_idx < 0:
            redacted_parts.append(part)
            continue
        raw_key = part[:eq_idx]
        raw_val = part[eq_idx + 1:]
        if is_sensitive_query_key(raw_key):
            redacted_parts.append(f"{raw_key}=[REDACTED]")
        else:
            redacted_parts.append(f"{raw_key}={redact_encoded_query_segments(raw_val)}")
    return "&".join(redacted_parts)


def redact_hash_segment(raw_hash: str) -> str:
    if not raw_hash.startswith("#"):
        return raw_hash
    q_idx = raw_hash.find("?")
    if q_idx >= 0:
        return f"{raw_hash[:q_idx + 1]}{redact_param_list(raw_hash[q_idx + 1:])}"
    if "=" in raw_hash:
        return f"#{redact_param_list(raw_hash[1:])}"
    return raw_hash


def try_redact_parsed_url(raw_url: str) -> Optional[str]:
    if not re.match(r"^[a-z][a-z0-9+.-]*://", raw_url, re.IGNORECASE):
        return None
    try:
        parsed = urlparse(raw_url)
    except Exception:
        return None

    auth_prefix = "[REDACTED]@" if (parsed.username or parsed.password) else ""
    hostname = parsed.hostname or ""
    netloc = f"{auth_prefix}{hostname}"
    if parsed.port:
        netloc = f"{netloc}:{parsed.port}"

    query = f"?{redact_param_list(parsed.query)}" if parsed.query else ""
    fragment = redact_hash_segment(f"#{parsed.fragment}") if parsed.fragment else ""
    return f"{parsed.scheme}://{netloc}{parsed.path}{query}{fragment}"


def redact_malformed_url_core(raw_url: str) -> str:
    without_userinfo = RAW_URL_USERINFO_REGEX.sub(r"\1[REDACTED]@", raw_url)
    hash_idx = without_userinfo.find("#")
    before_hash = without_userinfo[:hash_idx] if hash_idx >= 0 else without_userinfo
    hash_part = redact_hash_segment(without_userinfo[hash_idx:]) if hash_idx >= 0 else ""

    query_idx = before_hash.find("?")
    if query_idx < 0:
        return f"{before_hash}{hash_part}"
    head = before_hash[:query_idx + 1]
    query = redact_param_list(before_hash[query_idx + 1:])
    return f"{head}{query}{hash_part}"


def redact_url(raw_url: Optional[str]) -> Optional[str]:
    """Redacts userinfo, sensitive query/fragment tokens, and encoded callback secrets."""
    if not raw_url or not isinstance(raw_url, str) or not raw_url.strip():
        return raw_url
    parsed = try_redact_parsed_url(raw_url)
    if parsed is not None:
        return parsed
    return redact_log_non_url_primitives(redact_malformed_url_core(raw_url))


def redact_log_non_url_primitives(text: str) -> str:
    res = RAW_URL_USERINFO_REGEX.sub(r"\1[REDACTED]@", text)

    def param_repl(m: re.Match) -> str:
        sep, raw_key, raw_val = m.group(1), m.group(2), m.group(3)
        if raw_val == "[REDACTED]":
            return m.group(0)
        if is_sensitive_query_key(raw_key):
            return f"{sep}{raw_key}=[REDACTED]"
        masked = redact_encoded_query_segments(raw_val)
        return f"{sep}{raw_key}={masked}" if masked != raw_val else m.group(0)

    res = DECODED_URL_PARAM_REGEX.sub(param_repl, res)
    res = redact_encoded_query_segments(res)

    res = HEADER_ARRAY_JSON_REGEX.sub(r'\1\2\1: ["[REDACTED]"]', res)
    res = SENSITIVE_JSON_DQ_REGEX.sub(r'\1\2\1: "[REDACTED]"', res)
    res = SENSITIVE_JSON_SQ_REGEX.sub(r"\1\2\1: '[REDACTED]'", res)
    res = HTTP_HEADER_LINE_REGEX.sub(r"\1\2=[REDACTED]", res)
    res = re.sub(r"\bbearer\s+[^\s\"',;}\]]+", "Bearer [REDACTED]", res, flags=re.IGNORECASE)
    res = re.sub(r"\bbasic\s+[A-Za-z0-9+/]{8,}={0,2}(?=$|[\s\"',;}\]])", "Basic [REDACTED]", res, flags=re.IGNORECASE)
    res = STANDALONE_COOKIE_KV_REGEX.sub(r"\1\2=[REDACTED]", res)
    return res


def split_trailing_url_punctuation(candidate: str) -> Tuple[str, str]:
    end = len(candidate)
    while end > 0:
        ch = candidate[end - 1]
        slice_str = candidate[:end]
        if ch in ".,;:!?":
            end -= 1
            continue
        if ch == ")" and slice_str.count(")") > slice_str.count("("):
            end -= 1
            continue
        if ch == "]" and slice_str.count("]") > slice_str.count("["):
            end -= 1
            continue
        if ch == "}" and slice_str.count("}") > slice_str.count("{"):
            end -= 1
            continue
        break
    return candidate[:end], candidate[end:]


def redact_log_message(input_text: Optional[str]) -> str:
    """Redacts URLs, cookies, HTTP headers, Bearer tokens, and secrets within log messages."""
    if not input_text or not isinstance(input_text, str):
        return "" if input_text is None else str(input_text)

    def url_repl(m: re.Match) -> str:
        candidate = m.group(0)
        url, suffix = split_trailing_url_punctuation(candidate)
        if not url:
            return candidate
        redacted = try_redact_parsed_url(url) or redact_malformed_url_core(url)
        return f"{redacted}{suffix}"

    with_redacted_urls = URL_IN_LOG_REGEX.sub(url_repl, input_text)
    return redact_log_non_url_primitives(with_redacted_urls)


def is_valid_http_url(url: Any) -> bool:
    if not isinstance(url, str) or not url.strip():
        return False
    try:
        parsed = urlparse(url.strip())
        return parsed.scheme in ("http", "https") and bool(parsed.netloc)
    except Exception:
        return False


def normalize_progress_counters(counters: Optional[Dict[str, Any]]) -> Dict[str, int]:
    normalized: Dict[str, int] = {}
    input_counters = counters if isinstance(counters, dict) else {}
    for k in ADAPTER_PROGRESS_COUNTER_KEYS:
        val = input_counters.get(k, 0)
        if isinstance(val, bool):
            normalized[k] = 0
        elif isinstance(val, int):
            normalized[k] = max(0, val)
        else:
            try:
                normalized[k] = max(0, int(val))
            except (TypeError, ValueError):
                normalized[k] = 0
    return normalized


# ---------------------------------------------------------------------------
# Data Models and JSONL Frame Emitter
# ---------------------------------------------------------------------------

@dataclass
class AdapterLimits:
    max_pages: Optional[int] = None
    max_items: Optional[int] = None
    overlap_items: Optional[int] = None
    request_timeout_sec: Optional[int] = None
    download_media: Optional[bool] = True

    @classmethod
    def from_dict(cls, data: Optional[Dict[str, Any]]) -> AdapterLimits:
        if data is None:
            return cls()
        if not isinstance(data, dict):
            raise ValueError(f"INVALID_LIMITS: expected dict, got {type(data).__name__}")

        max_pages = data.get("maxPages")
        if max_pages is not None:
            if isinstance(max_pages, bool) or not isinstance(max_pages, int) or max_pages < 1 or max_pages > 10000:
                raise ValueError(f"INVALID_LIMITS_MAX_PAGES:{max_pages}")

        max_items = data.get("maxItems")
        if max_items is not None:
            if isinstance(max_items, bool) or not isinstance(max_items, int) or max_items < 1 or max_items > 100000:
                raise ValueError(f"INVALID_LIMITS_MAX_ITEMS:{max_items}")

        overlap_items = data.get("overlapItems")
        if overlap_items is not None:
            if isinstance(overlap_items, bool) or not isinstance(overlap_items, int) or overlap_items < 0 or overlap_items > 1000:
                raise ValueError(f"INVALID_LIMITS_OVERLAP_ITEMS:{overlap_items}")

        request_timeout_sec = data.get("requestTimeoutSec")
        if request_timeout_sec is not None:
            if (
                isinstance(request_timeout_sec, bool)
                or not isinstance(request_timeout_sec, int)
                or request_timeout_sec < 1
                or request_timeout_sec > 300
            ):
                raise ValueError(f"INVALID_LIMITS_REQUEST_TIMEOUT_SEC:{request_timeout_sec}")

        download_media = data.get("downloadMedia")
        if download_media is not None:
            if not isinstance(download_media, bool):
                raise ValueError(f"INVALID_LIMITS_DOWNLOAD_MEDIA:{download_media}")
        else:
            download_media = True

        return cls(
            max_pages=max_pages,
            max_items=max_items,
            overlap_items=overlap_items,
            request_timeout_sec=request_timeout_sec,
            download_media=download_media,
        )


@dataclass
class AdapterRequest:
    protocol_version: str
    source: str
    mode: str
    run_id: str
    batch_id: str
    lease_token: str
    staging_dir: str
    timeout_sec: int = 300
    cursor: Optional[Dict[str, Any]] = None
    limits: AdapterLimits = field(default_factory=AdapterLimits)
    target_urls: Optional[List[str]] = None
    legacy_root: Optional[str] = None
    browser_profile_dir: Optional[str] = None

    @classmethod
    def from_dict(cls, data: Any) -> AdapterRequest:
        if not isinstance(data, dict):
            raise ValueError("INVALID_PAYLOAD: expected dict")

        p_ver = data.get("protocolVersion")
        if p_ver != PROMPT_PROTOCOL_VERSION:
            raise ValueError(f"UNSUPPORTED_PROTOCOL_VERSION:{p_ver}")

        source = data.get("source")
        if not isinstance(source, str) or source not in PROMPT_SOURCE_KEYS:
            raise ValueError(f"INVALID_SOURCE:{source}")

        mode = data.get("mode")
        if not isinstance(mode, str) or mode not in CRAWL_MODES:
            raise ValueError(f"INVALID_MODE:{mode}")

        run_id = data.get("runId")
        if not isinstance(run_id, str) or not run_id or not SAFE_ID_REGEX.match(run_id) or not is_safe_path_segment(run_id):
            raise ValueError(f"INVALID_RUN_ID:{run_id}")

        batch_id = data.get("batchId")
        if not isinstance(batch_id, str) or not batch_id or not SAFE_ID_REGEX.match(batch_id) or not is_safe_path_segment(batch_id):
            raise ValueError(f"INVALID_BATCH_ID:{batch_id}")

        lease_token = data.get("leaseToken")
        if not isinstance(lease_token, str) or len(lease_token) < 8 or len(lease_token) > 128:
            raise ValueError(f"INVALID_LEASE_TOKEN:{lease_token}")

        staging_dir = data.get("stagingDir")
        if not isinstance(staging_dir, str) or len(staging_dir.strip()) < 1:
            raise ValueError("MISSING_STAGING_DIR" if not staging_dir else "INVALID_STAGING_DIR")

        cursor = data.get("cursor")
        if cursor is not None:
            if not isinstance(cursor, dict):
                raise ValueError(f"INVALID_CURSOR:{cursor}")
            if not all(isinstance(k, str) for k in cursor.keys()):
                raise ValueError("INVALID_CURSOR: keys must be strings")

        timeout_sec = data.get("timeoutSec", 300)
        if isinstance(timeout_sec, bool) or not isinstance(timeout_sec, int) or timeout_sec < 1 or timeout_sec > 7200:
            raise ValueError(f"INVALID_TIMEOUT_SEC:{timeout_sec}")

        limits = AdapterLimits.from_dict(data.get("limits"))

        target_urls = data.get("targetUrls")
        if target_urls is not None:
            if not isinstance(target_urls, list) or len(target_urls) > 500:
                raise ValueError("INVALID_TARGET_URLS: must be a list of at most 500 URLs")
            for u in target_urls:
                if not is_valid_http_url(u):
                    raise ValueError(f"INVALID_TARGET_URL:{u}")

        legacy_root = data.get("legacyRoot")
        if legacy_root is not None:
            if not isinstance(legacy_root, str) or len(legacy_root.strip()) < 1:
                raise ValueError("INVALID_LEGACY_ROOT")

        browser_profile_dir = data.get("browserProfileDir")
        if browser_profile_dir is not None:
            if not isinstance(browser_profile_dir, str) or len(browser_profile_dir.strip()) < 1:
                raise ValueError("INVALID_BROWSER_PROFILE_DIR")

        return cls(
            protocol_version=p_ver,
            source=source,
            mode=mode,
            run_id=run_id,
            batch_id=batch_id,
            lease_token=lease_token,
            staging_dir=staging_dir,
            timeout_sec=timeout_sec,
            cursor=cursor,
            limits=limits,
            target_urls=target_urls,
            legacy_root=legacy_root,
            browser_profile_dir=browser_profile_dir,
        )


@dataclass
class AdapterMediaItem:
    media_key: str
    role: str
    position: int
    remote_url: Optional[str]
    status: str
    mapping_confidence: str
    raw_remote_url: Optional[str] = None
    cdn_original_url: Optional[str] = None
    legacy_relative_path: Optional[str] = None
    staged_relative_path: Optional[str] = None
    expected_mime: Optional[str] = None
    bytes: Optional[int] = None
    sha256: Optional[str] = None
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "mediaKey": self.media_key,
            "role": self.role,
            "position": self.position,
            "remoteUrl": redact_url(self.remote_url) if self.remote_url else None,
            "status": self.status,
            "mappingConfidence": self.mapping_confidence,
            "rawRemoteUrl": redact_url(self.raw_remote_url) if self.raw_remote_url else None,
            "cdnOriginalUrl": redact_url(self.cdn_original_url) if self.cdn_original_url else None,
            "legacyRelativePath": self.legacy_relative_path,
            "stagedRelativePath": self.staged_relative_path,
            "expectedMime": self.expected_mime,
            "bytes": self.bytes,
            "sha256": self.sha256,
            "error": redact_log_message(self.error) if self.error else None,
        }


@dataclass
class AdapterItem:
    source_identity: str
    identity_kind: str
    identity_review_status: str
    canonical_url: str
    source_type: str
    normalized_type: str
    prompt_text: str
    content_status: str
    content_hash: str
    legacy_id: Optional[str] = None
    source_urls: List[str] = field(default_factory=list)
    original_post_url: Optional[str] = None
    title: Optional[str] = None
    original_title: Optional[str] = None
    title_generated: bool = False
    description: Optional[str] = None
    source_model: Optional[str] = None
    source_models: List[str] = field(default_factory=list)
    normalized_model: Optional[str] = None
    categories: List[str] = field(default_factory=list)
    tags: List[str] = field(default_factory=list)
    language: Optional[str] = None
    author: Optional[Dict[str, Any]] = None
    collection: Optional[Dict[str, Any]] = None
    content_warnings: List[str] = field(default_factory=list)
    media: List[AdapterMediaItem] = field(default_factory=list)
    scraped_at: Optional[str] = None
    scraped_at_raw: Optional[str] = None
    source_created_at: Optional[str] = None
    source_created_at_raw: Optional[str] = None
    source_updated_at: Optional[str] = None
    source_updated_at_raw: Optional[str] = None
    raw_metadata: Optional[Dict[str, Any]] = None
    slug: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "sourceIdentity": self.source_identity,
            "identityKind": self.identity_kind,
            "identityReviewStatus": self.identity_review_status,
            "canonicalUrl": redact_url(self.canonical_url),
            "sourceUrls": (
                [redact_url(u) for u in self.source_urls]
                if self.source_urls
                else [redact_url(self.canonical_url)]
            ),
            "originalPostUrl": redact_url(self.original_post_url) if self.original_post_url else None,
            "legacyId": self.legacy_id,
            "slug": self.slug or self.source_identity,
            "title": self.title or "",
            "originalTitle": self.original_title,
            "titleGenerated": self.title_generated,
            "description": self.description,
            "sourceType": self.source_type,
            "normalizedType": self.normalized_type,
            "sourceModel": self.source_model,
            "sourceModels": self.source_models,
            "normalizedModel": self.normalized_model,
            "categories": self.categories,
            "tags": self.tags,
            "promptText": self.prompt_text,
            "language": self.language,
            "author": (
                {key: self.author.get(key) for key in (
                    "id", "name", "username", "profileUrl", "avatarUrl", "verified"
                )}
                if self.author is not None else None
            ),
            "collection": self.collection,
            "contentStatus": self.content_status,
            "contentWarnings": self.content_warnings,
            "contentHash": self.content_hash,
            "media": [m.to_dict() for m in self.media],
            "scrapedAt": self.scraped_at,
            "scrapedAtRaw": self.scraped_at_raw,
            "sourceCreatedAt": self.source_created_at,
            "sourceCreatedAtRaw": self.source_created_at_raw,
            "sourceUpdatedAt": self.source_updated_at,
            "sourceUpdatedAtRaw": self.source_updated_at_raw,
            "rawMetadata": self.raw_metadata if self.raw_metadata is not None else {},
        }


class JsonlEmitter:
    """Streams JSONL frames line-by-line to stdout with immediate flushing."""

    def __init__(self, source: str, run_id: str, stream: Optional[TextIO] = None):
        self.source = source
        self.run_id = run_id
        self.stream = stream or sys.stdout

    def _now_iso(self) -> str:
        return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    def _emit_frame(self, frame_dict: Dict[str, Any]) -> None:
        full_frame: Dict[str, Any] = {
            "protocolVersion": PROMPT_PROTOCOL_VERSION,
            "source": self.source,
            "runId": self.run_id,
            "emittedAt": self._now_iso(),
        }
        full_frame.update(frame_dict)
        payload = json.dumps(full_frame, ensure_ascii=False)
        self.stream.write(payload + "\n")
        self.stream.flush()

    def emit_item(self, item: AdapterItem) -> None:
        self._emit_frame({
            "type": "item",
            "item": item.to_dict(),
        })

    def emit_progress(
        self,
        phase: str,
        counters: Optional[Dict[str, Any]] = None,
        message: Optional[str] = None,
    ) -> None:
        frame: Dict[str, Any] = {
            "type": "progress",
            "phase": phase or "extraction",
            "counters": normalize_progress_counters(counters),
        }
        if message is not None:
            frame["message"] = redact_log_message(message)[:1000]
        self._emit_frame(frame)

    def emit_checkpoint(
        self,
        phase: str,
        cursor: Optional[Dict[str, Any]] = None,
        can_advance_cursor: bool = False,
        coverage_note: Optional[str] = None,
    ) -> None:
        frame: Dict[str, Any] = {
            "type": "checkpoint",
            "phase": phase or "extraction",
            "cursor": cursor if isinstance(cursor, dict) else {},
            "canAdvanceCursor": bool(can_advance_cursor),
        }
        if coverage_note is not None:
            frame["coverageNote"] = redact_log_message(coverage_note)[:500]
        self._emit_frame(frame)

    def emit_error(
        self,
        code: str,
        message: str,
        retryable: bool = False,
        requires_user_action: bool = False,
        phase: Optional[str] = None,
        target_url: Optional[str] = None,
        http_status: Optional[int] = None,
        retry_after_sec: Optional[int] = None,
    ) -> None:
        frame: Dict[str, Any] = {
            "type": "error",
            "code": code,
            "retryable": bool(retryable),
            "requiresUserAction": bool(requires_user_action),
            "phase": phase or "extraction",
            "targetUrl": redact_url(target_url) if target_url else None,
            "httpStatus": int(http_status) if http_status is not None else None,
            "retryAfterSec": int(retry_after_sec) if retry_after_sec is not None else None,
            "message": redact_log_message(message)[:2000] if message else "",
        }
        self._emit_frame(frame)
