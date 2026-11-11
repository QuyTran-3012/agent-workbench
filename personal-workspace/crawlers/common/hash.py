"""Deterministic content hash computation (SHA-256 v1) matching contracts.ts byte-for-byte."""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from typing import Any, Dict, List, Optional, Sequence, Union

CONTENT_HASH_VERSION = 1

# Explicit 25 ECMAScript WhiteSpace + LineTerminator code points (ES2024).
# Python adapters MUST use .strip(ES_TRIM_CHARS) rather than bare .strip()
# because Python .strip() also strips ASCII separators 0x1C..0x1F (used in SKILL multi-file delimiters).
ES_TRIM_CHARS = (
    " \t\n\r\x0b\x0c\xa0\u1680"
    "\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a"
    "\u2028\u2029\u202f\u205f\u3000\ufeff"
)


def assert_well_formed_unicode(value: str, field_name: str) -> None:
    """Verifies that the string contains no lone surrogates or unencodable codepoints."""
    try:
        value.encode("utf-8", errors="strict")
    except (UnicodeEncodeError, UnicodeError) as e:
        raise ValueError(f"LONE_SURROGATE_IN_{field_name}") from e


def normalize_text_preserve_whitespace(value: str, field_name: str) -> str:
    """Replaces CRLF/CR with LF and normalizes to Unicode NFC, preserving all whitespace and delimiters."""
    assert_well_formed_unicode(value, field_name)
    replaced = value.replace("\r\n", "\n").replace("\r", "\n")
    return unicodedata.normalize("NFC", replaced)


def normalize_optional_trimmed_text(value: Optional[str], field_name: str) -> Optional[str]:
    """Replaces CRLF with LF, normalizes to NFC, and strips only ES_TRIM_CHARS."""
    if value is None:
        return None
    normalized = normalize_text_preserve_whitespace(value, field_name).strip(ES_TRIM_CHARS)
    return normalized if len(normalized) > 0 else None


def code_point_key(text: str) -> List[int]:
    """Returns a list of Unicode scalar code point integers for true lexicographical ordering."""
    return [ord(c) for c in text]


def normalize_sorted_string_list(
    values: Optional[Sequence[Optional[str]]],
    field_name: str,
) -> List[str]:
    """Normalizes, trims, deduplicates, and sorts a string list by Unicode code point."""
    if not values:
        return []
    unique: set[str] = set()
    for item in values:
        norm = normalize_optional_trimmed_text(item, field_name)
        if norm is not None:
            unique.add(norm)
    return sorted(unique, key=code_point_key)


def compute_content_hash_payload(input_data: Dict[str, Any]) -> Dict[str, Any]:
    """Builds the deterministic v1 content payload excluded from volatile fields."""
    prompt_text_raw = input_data.get("promptText")
    if prompt_text_raw is None:
        raise ValueError("MISSING_PROMPT_TEXT")

    prompt_text = normalize_text_preserve_whitespace(str(prompt_text_raw), "promptText")

    normalized_type_raw = normalize_optional_trimmed_text(
        input_data.get("normalizedType"), "normalizedType"
    )
    if not normalized_type_raw:
        raise ValueError("EMPTY_NORMALIZED_TYPE")

    language_raw = normalize_optional_trimmed_text(input_data.get("language"), "language")

    title_generated = bool(input_data.get("titleGenerated", False))
    if title_generated:
        title = None
    else:
        title = normalize_optional_trimmed_text(input_data.get("title"), "title")

    return {
        "v": CONTENT_HASH_VERSION,
        "categories": normalize_sorted_string_list(input_data.get("categories"), "categories"),
        "description": normalize_optional_trimmed_text(input_data.get("description"), "description"),
        "language": language_raw.lower() if language_raw is not None else None,
        "normalizedModel": normalize_optional_trimmed_text(
            input_data.get("normalizedModel"), "normalizedModel"
        ),
        "normalizedType": normalized_type_raw.lower(),
        "promptText": prompt_text,
        "sourceModels": normalize_sorted_string_list(input_data.get("sourceModels"), "sourceModels"),
        "tags": normalize_sorted_string_list(input_data.get("tags"), "tags"),
        "title": title,
    }


def canonical_json_dumps(obj: Any) -> str:
    """Serializes compact deterministic JSON without whitespace, with keys sorted by Unicode code point."""
    if obj is None:
        return "null"
    if isinstance(obj, bool):
        return "true" if obj else "false"
    if isinstance(obj, (int, float)):
        return json.dumps(obj)
    if isinstance(obj, str):
        assert_well_formed_unicode(obj, "canonical_json_dumps")
        return json.dumps(obj, ensure_ascii=False)
    if isinstance(obj, (list, tuple)):
        items = [canonical_json_dumps(item) for item in obj]
        return f"[{','.join(items)}]"
    if isinstance(obj, dict):
        # Sort keys by Unicode scalar code point
        sorted_keys = sorted(obj.keys(), key=code_point_key)
        entries = [
            f"{canonical_json_dumps(k)}:{canonical_json_dumps(obj[k])}"
            for k in sorted_keys
            if obj[k] is not None or k in obj  # preserve explicit None/null
        ]
        return f"{{{','.join(entries)}}}"
    raise TypeError(f"Unsupported type in canonical JSON: {type(obj)}")


def compute_content_hash(input_data: Dict[str, Any]) -> str:
    """Computes deterministic SHA-256 lowercase hex digest matching TypeScript contract v1."""
    payload = compute_content_hash_payload(input_data)
    canonical_json = canonical_json_dumps(payload)
    return hashlib.sha256(canonical_json.encode("utf-8")).hexdigest().lower()
