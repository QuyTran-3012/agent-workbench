"""Tests for crawler protocol, request parsing, path validation, calendar checks, and redaction."""

import io
import json
import unittest

from crawlers.common.protocol import (
    ADAPTER_PROGRESS_COUNTER_KEYS,
    PROMPT_PROTOCOL_VERSION,
    AdapterItem,
    AdapterLimits,
    AdapterMediaItem,
    AdapterRequest,
    JsonlEmitter,
    is_safe_path_segment,
    is_safe_relative_path,
    is_valid_calendar_date,
    is_valid_clock_time,
    is_valid_http_url,
    normalize_progress_counters,
    parse_source_timestamp,
    redact_log_message,
    redact_url,
)


class TestProtocolValidation(unittest.TestCase):
    def test_adapter_request_validation(self):
        valid_payload = {
            "protocolVersion": PROMPT_PROTOCOL_VERSION,
            "source": "prompthero",
            "mode": "incremental_sync",
            "runId": "run-2026-11-11-01",
            "batchId": "batch-01",
            "leaseToken": "lease-token-12345",
            "stagingDir": "D:/staging/run-01",
            "limits": {
                "maxPages": 5,
                "maxItems": 100,
                "overlapItems": 10,
                "requestTimeoutSec": 30,
                "downloadMedia": True,
            },
            "targetUrls": ["https://prompthero.com/prompt/1"],
            "legacyRoot": "D:/legacy",
            "browserProfileDir": "D:/profiles/01",
            "timeoutSec": 600,
        }
        req = AdapterRequest.from_dict(valid_payload)
        self.assertEqual(req.protocol_version, "1.0.0")
        self.assertEqual(req.source, "prompthero")
        self.assertEqual(req.mode, "incremental_sync")
        self.assertEqual(req.run_id, "run-2026-11-11-01")
        self.assertEqual(req.batch_id, "batch-01")
        self.assertEqual(req.lease_token, "lease-token-12345")
        self.assertEqual(req.staging_dir, "D:/staging/run-01")
        self.assertEqual(req.limits.max_pages, 5)
        self.assertEqual(req.limits.max_items, 100)
        self.assertEqual(req.limits.overlap_items, 10)
        self.assertEqual(req.limits.request_timeout_sec, 30)
        self.assertTrue(req.limits.download_media)
        self.assertEqual(req.target_urls, ["https://prompthero.com/prompt/1"])
        self.assertEqual(req.legacy_root, "D:/legacy")
        self.assertEqual(req.browser_profile_dir, "D:/profiles/01")
        self.assertEqual(req.timeout_sec, 600)

    def test_request_validation_matrix(self):
        base = {
            "protocolVersion": PROMPT_PROTOCOL_VERSION,
            "source": "prompthero",
            "mode": "incremental_sync",
            "runId": "run-01",
            "batchId": "batch-01",
            "leaseToken": "lease-token-12345",
            "stagingDir": "D:/staging/run-01",
        }

        # Non-dict payload
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict("invalid-string")

        # Invalid protocol version
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, protocolVersion="2.0.0"))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, protocolVersion=""))

        # Invalid source
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, source="unknown_site"))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, source=123))

        # Invalid mode
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, mode="fast_sync"))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, mode=""))

        # Unsafe / invalid runId
        for bad_id in ["../escape", "run:stream", "run\x00id", "run\x1fid", "CON", "aux.txt", " run", "run.", "", "run@123", "run 123"]:
            with self.assertRaises(ValueError, msg=f"Should reject bad runId: {bad_id}"):
                AdapterRequest.from_dict(dict(base, runId=bad_id))

        # Unsafe / invalid batchId
        for bad_id in ["..", "batch:1", "", "NUL", "batch/sub"]:
            with self.assertRaises(ValueError, msg=f"Should reject bad batchId: {bad_id}"):
                AdapterRequest.from_dict(dict(base, batchId=bad_id))

        # Invalid leaseToken
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, leaseToken="short"))  # < 8 chars
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, leaseToken="x" * 129))  # > 128 chars
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, leaseToken=12345678))

        # Invalid stagingDir
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, stagingDir=""))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, stagingDir="   "))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, stagingDir=123))

        # Invalid cursor
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, cursor="not-a-dict"))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, cursor=[1, 2, 3]))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, cursor={123: "non-str-key"}))

        # Valid cursor dict or None
        req_none_cursor = AdapterRequest.from_dict(dict(base, cursor=None))
        self.assertIsNone(req_none_cursor.cursor)
        req_dict_cursor = AdapterRequest.from_dict(dict(base, cursor={"page": 2}))
        self.assertEqual(req_dict_cursor.cursor, {"page": 2})

        # Limits validation
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits="not-a-dict"))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"maxPages": 0}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"maxPages": 10001}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"maxPages": True}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"maxItems": 0}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"maxItems": 100001}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"overlapItems": -1}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"overlapItems": 1001}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"requestTimeoutSec": 0}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"requestTimeoutSec": 301}))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, limits={"downloadMedia": "yes"}))

        # Target URLs validation
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, targetUrls="https://example.com"))  # not a list
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, targetUrls=["not_a_valid_url"]))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, targetUrls=["ftp://invalid-scheme.com"]))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, targetUrls=["https://example.com"] * 501))

        # Legacy root validation
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, legacyRoot=""))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, legacyRoot="   "))

        # Browser profile dir validation
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, browserProfileDir=""))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, browserProfileDir="   "))

        # TimeoutSec validation
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, timeoutSec=0))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, timeoutSec=-1))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, timeoutSec=7201))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, timeoutSec=True))
        with self.assertRaises(ValueError):
            AdapterRequest.from_dict(dict(base, timeoutSec="600"))

    def test_safe_path_segments(self):
        self.assertTrue(is_safe_path_segment("run_123-abc.part"))
        self.assertTrue(is_safe_path_segment("my-prompt-image.jpg"))
        self.assertTrue(is_safe_path_segment("prompt_001"))

        # Traversal and illegal characters
        self.assertFalse(is_safe_path_segment("."))
        self.assertFalse(is_safe_path_segment(".."))
        self.assertFalse(is_safe_path_segment("folder/sub"))
        self.assertFalse(is_safe_path_segment("folder\\sub"))
        self.assertFalse(is_safe_path_segment("file:stream"))  # NTFS ADS
        self.assertFalse(is_safe_path_segment("file?.txt"))
        self.assertFalse(is_safe_path_segment("file*.txt"))
        self.assertFalse(is_safe_path_segment("file<1>.txt"))
        self.assertFalse(is_safe_path_segment("file>1.txt"))
        self.assertFalse(is_safe_path_segment('file"quote"'))
        self.assertFalse(is_safe_path_segment("file|pipe"))

        # Windows reserved names
        self.assertFalse(is_safe_path_segment("CON.txt"))
        self.assertFalse(is_safe_path_segment("CON .txt"))
        self.assertFalse(is_safe_path_segment("con"))
        self.assertFalse(is_safe_path_segment("NUL"))
        self.assertFalse(is_safe_path_segment("aux"))
        self.assertFalse(is_safe_path_segment("prn"))
        self.assertFalse(is_safe_path_segment("com1"))
        self.assertFalse(is_safe_path_segment("com9"))
        self.assertFalse(is_safe_path_segment("com¹"))
        self.assertFalse(is_safe_path_segment("lpt1"))
        self.assertFalse(is_safe_path_segment("lpt9"))
        self.assertFalse(is_safe_path_segment("lpt²"))
        self.assertFalse(is_safe_path_segment("conin$"))
        self.assertFalse(is_safe_path_segment("conout$"))
        self.assertFalse(is_safe_path_segment("clock$"))

        # Leading/trailing spaces or dots
        self.assertFalse(is_safe_path_segment(" leading_space"))
        self.assertFalse(is_safe_path_segment("trailing_space "))
        self.assertFalse(is_safe_path_segment("trailing_dot."))
        self.assertFalse(is_safe_path_segment(".dotfile"))

        # Control and bidi/format chars
        self.assertFalse(is_safe_path_segment("ctrl\x00char"))
        self.assertFalse(is_safe_path_segment("ctrl\x01char"))
        self.assertFalse(is_safe_path_segment("ctrl\x1fchar"))
        self.assertFalse(is_safe_path_segment("del\x7fchar"))
        self.assertFalse(is_safe_path_segment("a\u200bb"))
        self.assertFalse(is_safe_path_segment("a\ufeffb"))
        self.assertFalse(is_safe_path_segment("a\u00a0b"))
        self.assertFalse(is_safe_path_segment("a\u3000b"))

        # Length > 255
        self.assertFalse(is_safe_path_segment("a" * 256))

    def test_safe_relative_path(self):
        self.assertTrue(is_safe_relative_path("images/sub/file.jpg"))
        self.assertTrue(is_safe_relative_path("meigen/123/video.mp4"))
        self.assertFalse(is_safe_relative_path("/root/file.jpg"))
        self.assertFalse(is_safe_relative_path("images/file.jpg/"))
        self.assertFalse(is_safe_relative_path("C:/windows/file.jpg"))
        self.assertFalse(is_safe_relative_path("images/../escaped.jpg"))
        self.assertFalse(is_safe_relative_path("images/CON.txt"))
        self.assertFalse(is_safe_relative_path("images\\sub\\file.jpg"))
        self.assertFalse(is_safe_relative_path("images//file.jpg"))
        self.assertFalse(is_safe_relative_path("images/file:stream.jpg"))
        self.assertFalse(is_safe_relative_path(""))

    def test_strict_calendar_date_validation(self):
        # Valid leap year
        self.assertTrue(is_valid_calendar_date(2024, 2, 29))
        self.assertTrue(is_valid_calendar_date(2000, 2, 29))
        self.assertTrue(is_valid_calendar_date(2400, 2, 29))

        # Non-leap years
        self.assertFalse(is_valid_calendar_date(2023, 2, 29))
        self.assertFalse(is_valid_calendar_date(2025, 2, 29))
        self.assertFalse(is_valid_calendar_date(1900, 2, 29))
        self.assertFalse(is_valid_calendar_date(2100, 2, 29))

        # Impossible calendar dates
        self.assertFalse(is_valid_calendar_date(2026, 2, 30))
        self.assertFalse(is_valid_calendar_date(2026, 2, 31))
        self.assertFalse(is_valid_calendar_date(2026, 4, 31))
        self.assertFalse(is_valid_calendar_date(2026, 6, 31))
        self.assertFalse(is_valid_calendar_date(2026, 9, 31))
        self.assertFalse(is_valid_calendar_date(2026, 11, 31))
        self.assertFalse(is_valid_calendar_date(2026, 13, 1))
        self.assertFalse(is_valid_calendar_date(2026, 0, 1))
        self.assertFalse(is_valid_calendar_date(2026, 5, 0))
        self.assertFalse(is_valid_calendar_date(2026, 5, 32))
        self.assertFalse(is_valid_calendar_date(0, 1, 1))
        self.assertFalse(is_valid_calendar_date(10000, 1, 1))
        self.assertFalse(is_valid_calendar_date(True, 1, 1))

        # Clock time
        self.assertTrue(is_valid_clock_time(23, 59, 59))
        self.assertTrue(is_valid_clock_time(0, 0, 0))
        self.assertFalse(is_valid_clock_time(24, 0, 0))
        self.assertFalse(is_valid_clock_time(12, 60, 0))
        self.assertFalse(is_valid_clock_time(12, 0, 60))
        self.assertFalse(is_valid_clock_time(-1, 0, 0))
        self.assertFalse(is_valid_clock_time(True, 0, 0))

    def test_parse_source_timestamp(self):
        # Valid UTC
        iso, err = parse_source_timestamp("2026-11-11T03:00:00Z")
        self.assertEqual(iso, "2026-11-11T03:00:00Z")
        self.assertIsNone(err)

        # Valid with offset
        iso2, err2 = parse_source_timestamp("2026-11-11T10:00:00+07:00")
        self.assertEqual(iso2, "2026-11-11T03:00:00Z")
        self.assertIsNone(err2)

        # Valid leap year date
        iso_leap, err_leap = parse_source_timestamp("2024-02-29T12:00:00Z")
        self.assertEqual(iso_leap, "2024-02-29T12:00:00Z")
        self.assertIsNone(err_leap)

        # Invalid leap year date
        iso_noleap, err_noleap = parse_source_timestamp("2025-02-29T12:00:00Z")
        self.assertIsNone(iso_noleap)
        self.assertEqual(err_noleap, "INVALID_CALENDAR_DATE")

        # Invalid calendar dates (Feb 30, April 31)
        iso3, err3 = parse_source_timestamp("2026-02-30T12:00:00Z")
        self.assertIsNone(iso3)
        self.assertEqual(err3, "INVALID_CALENDAR_DATE")

        iso_apr, err_apr = parse_source_timestamp("2026-04-31T00:00:00Z")
        self.assertIsNone(iso_apr)
        self.assertEqual(err_apr, "INVALID_CALENDAR_DATE")

        # Timezone offset out of range (>14 hours)
        iso_tz, err_tz = parse_source_timestamp("2026-11-11T10:00:00+15:00")
        self.assertIsNone(iso_tz)
        self.assertEqual(err_tz, "INVALID_TIMEZONE_OFFSET")

        # Date-only warning
        iso4, err4 = parse_source_timestamp("2026-11-11")
        self.assertIsNone(iso4)
        self.assertEqual(err4, "DATE_ONLY_NO_TIMEZONE")

        # Date-only with invalid date
        iso_bad_date, err_bad_date = parse_source_timestamp("2026-02-30")
        self.assertIsNone(iso_bad_date)
        self.assertEqual(err_bad_date, "INVALID_CALENDAR_DATE")

        # Naive datetime
        iso_naive, err_naive = parse_source_timestamp("2026-11-11T12:00:00")
        self.assertIsNone(iso_naive)
        self.assertEqual(err_naive, "NAIVE_DATETIME_NO_TIMEZONE")


class TestRedaction(unittest.TestCase):
    def test_redact_url_sensitive_tokens(self):
        # Basic query token
        url1 = "https://youmind.com/api?token=SECRET_123&page=2"
        res1 = redact_url(url1)
        self.assertNotIn("SECRET_123", res1)
        self.assertIn("token=[REDACTED]", res1)
        self.assertIn("page=2", res1)

        # Percent-encoded parameter name (access%5Ftoken)
        url2 = "https://youmind.com/x?access%5Ftoken=TEST_SECRET_123&page=2"
        res2 = redact_url(url2)
        self.assertNotIn("TEST_SECRET_123", res2)
        self.assertIn("[REDACTED]", res2)
        self.assertIn("page=2", res2)

        # Lowercase percent-encoded parameter name (access%5ftoken)
        url2b = "https://youmind.com/x?access%5ftoken=TEST_SECRET_456&page=3"
        res2b = redact_url(url2b)
        self.assertNotIn("TEST_SECRET_456", res2b)
        self.assertIn("[REDACTED]", res2b)
        self.assertIn("page=3", res2b)

        # Userinfo credentials
        url3 = "https://admin:my_password@site.com/resource"
        res3 = redact_url(url3)
        self.assertNotIn("my_password", res3)
        self.assertIn("https://[REDACTED]@site.com/resource", res3)

    def test_redact_log_message_comprehensive(self):
        log_input = (
            "request failed: https://youmind.com/x?access%5Ftoken=SECRET_ABC&page=2 "
            "and https://prompthero.com/api?secret=XYZ_456 "
            "Cookie: session=MY_SESSION_COOKIE; other=OTHER_COOKIE\r\n"
            "Authorization: Bearer my-jwt-token+12345=\r\n"
            "Standalone token was Bearer secret-standalone-token here.\r\n"
            "Details: {'api_key': 'KEY_999', 'host': 'api.com'}"
        )
        redacted = redact_log_message(log_input)

        self.assertNotIn("SECRET_ABC", redacted)
        self.assertNotIn("XYZ_456", redacted)
        self.assertNotIn("MY_SESSION_COOKIE", redacted)
        self.assertNotIn("OTHER_COOKIE", redacted)
        self.assertNotIn("my-jwt-token+12345=", redacted)
        self.assertNotIn("secret-standalone-token", redacted)
        self.assertNotIn("KEY_999", redacted)

        self.assertIn("page=2", redacted)
        self.assertIn("api.com", redacted)
        self.assertIn("Bearer [REDACTED]", redacted)

    def test_redact_headers_and_multi_value_cookies(self):
        # Cookie header with multiple values: Cookie: a=1; b=2 -> Cookie=[REDACTED]
        cookie_header = "Sending request with Cookie: a=1; b=2\r\nDone"
        redacted = redact_log_message(cookie_header)
        self.assertNotIn("a=1", redacted)
        self.assertNotIn("b=2", redacted)
        self.assertIn("Cookie=[REDACTED]", redacted)

        # Authorization header
        auth_header = "Authorization: Bearer super-secret-token\r\n"
        redacted_auth = redact_log_message(auth_header)
        self.assertNotIn("super-secret-token", redacted_auth)
        self.assertIn("Authorization=[REDACTED]", redacted_auth)


class TestJsonlEmitter(unittest.TestCase):
    def test_flat_error_frame(self):
        stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run-01", stream=stream)

        emitter.emit_error(
            code="HTTP_403_BLOCKED",
            message="Got 403 Forbidden with Cookie: secret=XYZ",
            retryable=False,
            requires_user_action=True,
            phase="discovery",
            target_url="https://youmind.com/api?token=SECRET_KEY&page=1",
            http_status=403,
            retry_after_sec=120,
        )

        output = stream.getvalue()
        line = json.loads(output.strip())

        # Top-level FLAT schema verification: NO nested "error" object!
        self.assertNotIn("error", line)
        self.assertEqual(line["protocolVersion"], "1.0.0")
        self.assertEqual(line["source"], "meigen")
        self.assertEqual(line["runId"], "run-01")
        self.assertEqual(line["type"], "error")
        self.assertEqual(line["code"], "HTTP_403_BLOCKED")
        self.assertFalse(line["retryable"])
        self.assertTrue(line["requiresUserAction"])
        self.assertEqual(line["phase"], "discovery")
        self.assertEqual(line["httpStatus"], 403)
        self.assertEqual(line["retryAfterSec"], 120)
        self.assertIn("emittedAt", line)

        # Message and targetUrl redaction
        self.assertNotIn("XYZ", line["message"])
        self.assertIn("[REDACTED]", line["message"])
        self.assertNotIn("SECRET_KEY", line["targetUrl"])
        self.assertIn("token=[REDACTED]", line["targetUrl"])
        self.assertIn("page=1", line["targetUrl"])

    def test_progress_frame_12_counters(self):
        stream = io.StringIO()
        emitter = JsonlEmitter(source="prompthero", run_id="run-02", stream=stream)

        # Pass subset of counters and invalid values
        emitter.emit_progress(
            phase="extraction",
            counters={"discovered": 15, "processed": 10, "errors": -1, "restricted": "invalid"},
            message="Processing batch 1",
        )

        output = stream.getvalue()
        line = json.loads(output.strip())

        self.assertEqual(line["type"], "progress")
        self.assertEqual(line["phase"], "extraction")
        self.assertEqual(line["message"], "Processing batch 1")

        counters = line["counters"]
        # MUST contain exactly the 12 counters
        self.assertEqual(len(counters), 12)
        expected_keys = set(ADAPTER_PROGRESS_COUNTER_KEYS)
        self.assertEqual(set(counters.keys()), expected_keys)

        # Provided values
        self.assertEqual(counters["discovered"], 15)
        self.assertEqual(counters["processed"], 10)
        # Negative / invalid values defaulted to 0
        self.assertEqual(counters["errors"], 0)
        self.assertEqual(counters["restricted"], 0)
        # Missing values defaulted to 0
        self.assertEqual(counters["created"], 0)
        self.assertEqual(counters["updated"], 0)
        self.assertEqual(counters["unchanged"], 0)
        self.assertEqual(counters["needsReview"], 0)
        self.assertEqual(counters["mediaReady"], 0)
        self.assertEqual(counters["mediaPending"], 0)
        self.assertEqual(counters["mediaMissing"], 0)
        self.assertEqual(counters["mediaFailed"], 0)

    def test_checkpoint_frame(self):
        stream = io.StringIO()
        emitter = JsonlEmitter(source="youmind", run_id="run-03", stream=stream)

        # When cursor is None, it MUST emit {} and NEVER null
        emitter.emit_checkpoint(
            phase="extraction",
            cursor=None,
            can_advance_cursor=True,
            coverage_note="Checked page 1",
        )

        # When cursor is a dict
        emitter.emit_checkpoint(
            phase="extraction",
            cursor={"lastSlug": "abc-123", "page": 5},
            can_advance_cursor=False,
        )

        output = stream.getvalue()
        lines = [json.loads(l) for l in output.strip().split("\n")]
        self.assertEqual(len(lines), 2)

        # Frame 1: cursor is None -> emitted as {}
        self.assertEqual(lines[0]["type"], "checkpoint")
        self.assertEqual(lines[0]["cursor"], {})
        self.assertIsNotNone(lines[0]["cursor"])
        self.assertTrue(lines[0]["canAdvanceCursor"])
        self.assertEqual(lines[0]["coverageNote"], "Checked page 1")

        # Frame 2: cursor is dict
        self.assertEqual(lines[1]["type"], "checkpoint")
        self.assertEqual(lines[1]["cursor"], {"lastSlug": "abc-123", "page": 5})
        self.assertFalse(lines[1]["canAdvanceCursor"])

    def test_item_frame(self):
        stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run-04", stream=stream)

        item = AdapterItem(
            source_identity="meigen_001",
            identity_kind="site_id",
            identity_review_status="ok",
            canonical_url="https://meigen.ai/p/1",
            source_type="image",
            normalized_type="image",
            prompt_text="A scenic landscape",
            content_status="valid",
            content_hash="a" * 64,
            title="Scenic Mountain",
            author={"name": "Creator", "username": "creator"},
            media=[
                AdapterMediaItem(
                    media_key="meigen_001_img",
                    role="image",
                    position=0,
                    remote_url="https://images.meigen.ai/img.jpg",
                    status="ready",
                    mapping_confidence="exact",
                )
            ],
        )

        emitter.emit_item(item)
        output = stream.getvalue()
        line = json.loads(output.strip())

        self.assertEqual(line["type"], "item")
        self.assertEqual(line["item"]["author"], {
            "id": None, "name": "Creator", "username": "creator",
            "profileUrl": None, "avatarUrl": None, "verified": None,
        })
        self.assertEqual(line["protocolVersion"], "1.0.0")
        self.assertEqual(line["source"], "meigen")
        self.assertEqual(line["runId"], "run-04")
        self.assertIn("emittedAt", line)

        item_dict = line["item"]
        self.assertEqual(item_dict["sourceIdentity"], "meigen_001")
        self.assertEqual(item_dict["slug"], "meigen_001")
        self.assertEqual(item_dict["title"], "Scenic Mountain")
        self.assertEqual(item_dict["canonicalUrl"], "https://meigen.ai/p/1")
        self.assertEqual(item_dict["sourceUrls"], ["https://meigen.ai/p/1"])
        self.assertEqual(item_dict["rawMetadata"], {})
        self.assertEqual(len(item_dict["media"]), 1)
        self.assertEqual(item_dict["media"][0]["mediaKey"], "meigen_001_img")


if __name__ == "__main__":
    unittest.main()
