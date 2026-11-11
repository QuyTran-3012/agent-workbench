"""Unit tests for MeiGen AI crawler adapter.

Tests cover:
- Discovery and parsing with mock API JSON
- Model alias mapping
- Title generation (Rule 6)
- Incremental sync with overlap window (does not abort at first seen duplicate)
- Media download staging and binary verification (Pillow/OpenCV)
- Exit codes and error handling (Cloudflare Turnstile 403, Timeout, Fatal)
"""

from __future__ import annotations

import io
import json
import os
import shutil
import sqlite3
import tempfile
import time
import unittest
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch

from PIL import Image

from crawlers.adapters.meigen import (
    CloudflareChallengeError,
    MeiGenHttpClient,
    generate_title,
    normalize_model_meigen,
    parse_meigen_item,
    run_adapter,
    stage_and_verify_media,
)
from crawlers.common.protocol import (
    AdapterItem,
    AdapterLimits,
    AdapterMediaItem,
    AdapterRequest,
    JsonlEmitter,
)


class MockResponse:
    """Mock HTTP response matching requests and curl_cffi interfaces."""

    def __init__(
        self,
        status_code: int = 200,
        json_data: Optional[Dict[str, Any]] = None,
        text: str = "",
        content: bytes = b"",
        headers: Optional[Dict[str, str]] = None,
    ):
        self.status_code = status_code
        self._json_data = json_data or {}
        self.text = text or (json.dumps(self._json_data) if json_data else "")
        self.content = content or self.text.encode("utf-8")
        self.headers = headers or {"content-type": "application/json"}

    def iter_content(self, chunk_size: int = 65536):
        data = self.content
        for i in range(0, len(data), chunk_size):
            yield data[i:i + chunk_size]
        self.is_redirect = False

    def json(self) -> Dict[str, Any]:
        return self._json_data

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")

    def iter_content(self, chunk_size: int = 65536):
        yield self.content

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        pass


class TestMeiGenParsing(unittest.TestCase):
    """Test JSON parsing, title generation, and model normalization."""

    def test_parse_image_item(self):
        raw_item = {
            "id": "1924288320881750108",
            "prompt": "A Pixar-style 3D character illustration of Salvador Dalí.\nWith vibrant colors.",
            "title": "A high-resolution vertical Pixar-style 3D character illustration",
            "model": "GPT Image",
            "category": "illustration3d",
            "images": [
                "https://images.meigen.ai/tweets/1924288320881750108/0.jpg",
                "https://images.meigen.ai/tweets/1924288320881750108/1.jpg",
            ],
            "mediaType": "image",
            "author": {
                "name": "Dotey",
                "username": "dotey",
                "profileUrl": "https://x.com/dotey",
            },
            "stats": {"likes": 120, "views": 4500},
        }

        item = parse_meigen_item(raw_item)
        self.assertIsNotNone(item)
        self.assertEqual(item.source_identity, "1924288320881750108")
        self.assertEqual(item.identity_kind, "site_id")
        self.assertEqual(item.identity_review_status, "ok")
        self.assertEqual(item.normalized_type, "image")
        self.assertEqual(item.source_type, "image")
        self.assertEqual(item.canonical_url, "https://www.meigen.ai/prompt/1924288320881750108")
        self.assertEqual(item.original_post_url, "https://x.com/dotey/status/1924288320881750108")
        self.assertEqual(item.prompt_text, "A Pixar-style 3D character illustration of Salvador Dalí.\nWith vibrant colors.")
        self.assertEqual(item.content_status, "valid")
        self.assertEqual(len(item.content_hash), 64)
        self.assertEqual(item.normalized_model, "gpt-image")
        self.assertEqual(item.source_model, "GPT Image")
        self.assertEqual(item.categories, ["Illustration & 3D"])
        self.assertEqual(len(item.media), 2)
        self.assertEqual(item.media[0].role, "image")
        self.assertEqual(item.media[0].position, 0)
        self.assertEqual(item.media[0].remote_url, "https://images.meigen.ai/tweets/1924288320881750108/0.jpg")

    def test_parse_video_item(self):
        raw_video = {
            "id": "2072582444931231830",
            "prompt": "0:00 - 0:02 – A sleek, matte black BMW luxury sedan is parked in a dark studio.",
            "title": "Visuals:",  # Generic title -> triggers rule 6 generation
            "model": "Seedance",
            "category": "videos",
            "image": "https://images.meigen.ai/videos/2072582444931231830/thumb.jpg",
            "videoUrl": "https://images.meigen.ai/videos/2072582444931231830/video.mp4",
            "mediaType": "video",
            "author": {
                "name": "FATHELA",
                "username": "AmControo",
            },
        }

        item = parse_meigen_item(raw_video)
        self.assertIsNotNone(item)
        self.assertEqual(item.source_identity, "2072582444931231830")
        self.assertEqual(item.normalized_type, "video")
        self.assertTrue(item.title_generated)
        self.assertNotIn("Visuals:", item.title)
        self.assertEqual(item.normalized_model, "seedance")
        self.assertEqual(len(item.media), 2)
        self.assertEqual(item.media[0].role, "thumbnail")
        self.assertEqual(item.media[0].position, 0)
        self.assertEqual(item.media[1].role, "video")
        self.assertEqual(item.media[1].position, 1)

    def test_short_prompt_is_valid(self):
        """Short prompts <= 10 characters are still valid per audit.md."""
        raw_item = {
            "id": "community_12345",
            "prompt": "Batman",
            "title": "Batman Figure",
            "mediaType": "image",
        }
        item = parse_meigen_item(raw_item)
        self.assertIsNotNone(item)
        self.assertEqual(item.content_status, "valid")
        self.assertEqual(item.prompt_text, "Batman")

    def test_model_alias_mapping(self):
        # Mapped models
        s_m, s_ms, norm = normalize_model_meigen("Seedance")
        self.assertEqual(norm, "seedance")
        self.assertEqual(s_m, "Seedance")

        s_m, s_ms, norm = normalize_model_meigen("Nanobanana")
        self.assertEqual(norm, "nano-banana")

        s_m, s_ms, norm = normalize_model_meigen("Midjourney")
        self.assertEqual(norm, "midjourney")

        # Unknown / generic string mapped to None
        s_m, s_ms, norm = normalize_model_meigen("AI Video")
        self.assertIsNone(norm)
        self.assertEqual(s_m, "AI Video")

        s_m, s_ms, norm = normalize_model_meigen("other")
        self.assertIsNone(norm)

        # None / empty input does NOT fabricate a fallback
        s_m, s_ms, norm = normalize_model_meigen(None)
        self.assertIsNone(norm)
        self.assertIsNone(s_m)
        self.assertEqual(s_ms, [])


class TestMeiGenIncrementalOverlap(unittest.TestCase):
    """Test incremental sync overlap window."""

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_meigen_overlap_")

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_overlap_window_continues_past_first_seen(self):
        """Adapter must not stop at the first duplicate, but continue through overlap window."""
        # Simulated feed:
        # Page 1: item_101 (new), item_102 (seen), item_103 (seen), item_104 (new)
        # Page 2: item_105 (seen), item_106 (seen), item_107 (seen) -> consecutive=3 -> stop
        page_1_data = {
            "images": [
                {"id": "101", "prompt": "Prompt 101", "mediaType": "image"},
                {"id": "102", "prompt": "Prompt 102", "mediaType": "image"},
                {"id": "103", "prompt": "Prompt 103", "mediaType": "image"},
                {"id": "104", "prompt": "Prompt 104", "mediaType": "image"},
            ],
            "hasMore": True,
        }
        page_2_data = {
            "images": [
                {"id": "105", "prompt": "Prompt 105", "mediaType": "image"},
                {"id": "106", "prompt": "Prompt 106", "mediaType": "image"},
                {"id": "107", "prompt": "Prompt 107", "mediaType": "image"},
            ],
            "hasMore": False,
        }

        mock_client = MagicMock(spec=MeiGenHttpClient)
        mock_client.allowed_hosts = {"www.meigen.ai", "meigen.ai"}
        mock_client.dns_resolver = None

        def mock_get(url, **kwargs):
            if "offset=0" in url:
                return MockResponse(200, page_1_data)
            elif "offset=4" in url:
                return MockResponse(200, page_2_data)
            return MockResponse(200, {"images": [], "hasMore": False})

        mock_client.get.side_effect = mock_get

        out_stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run_test", stream=out_stream)

        # Overlap items threshold = 3
        # Known IDs include 102, 103, 105, 106, 107
        request = AdapterRequest(
            protocol_version="1.0.0",
            source="meigen",
            mode="incremental_sync",
            run_id="run_test",
            batch_id="batch_test",
            lease_token="lease_12345",
            staging_dir=self.temp_dir,
            cursor={"last_seen_ids": ["102", "103", "105", "106", "107"]},
            limits=AdapterLimits(overlap_items=3, max_pages=5, download_media=False),
        )

        exit_code = run_adapter(
            request=request,
            emitter=emitter,
            client=mock_client,
        )

        self.assertEqual(exit_code, 0)
        lines = [json.loads(l) for l in out_stream.getvalue().strip().split("\n") if l.strip()]

        emitted_items = [l["item"] for l in lines if l.get("type") == "item"]
        emitted_ids = [it["sourceIdentity"] for it in emitted_items]

        # Both 101 AND 104 must be discovered and emitted!
        # If it had stopped at the first duplicate (102), 104 would have been missed.
        self.assertIn("101", emitted_ids)
        self.assertIn("104", emitted_ids)
        self.assertEqual(len(emitted_ids), 2)

        checkpoints = [l for l in lines if l.get("type") == "checkpoint"]
        self.assertTrue(len(checkpoints) > 0)
        self.assertTrue(checkpoints[-1]["canAdvanceCursor"])


class TestMeiGenMediaStaging(unittest.TestCase):
    """Test staged media download and Pillow binary verification."""

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_meigen_media_")

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def _create_test_image_bytes(self) -> bytes:
        img = Image.new("RGB", (64, 64), color="red")
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        return buf.getvalue()

    def test_stage_and_verify_valid_image(self):
        image_bytes = self._create_test_image_bytes()
        media_item = AdapterMediaItem(
            media_key="test_img_0",
            role="image",
            position=0,
            remote_url="https://images.meigen.ai/test.jpg",
            status="pending",
            mapping_confidence="exact",
            staged_relative_path="meigen/12345/image_01.jpg",
        )

        mock_dl_client = MagicMock()
        mock_dl_client.allowed_hosts = {"images.meigen.ai"}
        mock_dl_client.dns_resolver = lambda h: ["104.21.2.3"]

        mock_resp = MockResponse(200, content=image_bytes)
        mock_dl_client.get.return_value = mock_resp
        mock_dl_client.request.return_value = mock_resp
        mock_dl_client.session.get.return_value = mock_resp

        success = stage_and_verify_media(
            media_item=media_item,
            staging_dir=self.temp_dir,
            media_client=mock_dl_client,
        )

        self.assertTrue(success)
        self.assertEqual(media_item.status, "ready")
        self.assertEqual(media_item.bytes, len(image_bytes))
        self.assertIsNotNone(media_item.sha256)
        # Verify file exists on disk
        target_path = os.path.join(self.temp_dir, "meigen", "12345", "image_01.jpg")
        self.assertTrue(os.path.exists(target_path))
        # Ensure .part file is removed
        self.assertFalse(os.path.exists(target_path + ".part"))

    def test_corrupt_image_is_rejected(self):
        corrupt_bytes = b"NOT_AN_IMAGE_RANDOM_CORRUPT_BYTES_DATA"
        media_item = AdapterMediaItem(
            media_key="test_img_corrupt",
            role="image",
            position=0,
            remote_url="https://images.meigen.ai/corrupt.jpg",
            status="pending",
            mapping_confidence="exact",
            staged_relative_path="meigen/corrupt/image_01.jpg",
        )

        mock_dl_client = MagicMock()
        mock_dl_client.allowed_hosts = {"images.meigen.ai"}
        mock_dl_client.dns_resolver = lambda h: ["104.21.2.3"]

        mock_resp = MockResponse(200, content=corrupt_bytes)
        mock_dl_client.get.return_value = mock_resp
        mock_dl_client.request.return_value = mock_resp
        mock_dl_client.session.get.return_value = mock_resp

        success = stage_and_verify_media(
            media_item=media_item,
            staging_dir=self.temp_dir,
            media_client=mock_dl_client,
        )

        self.assertFalse(success)
        self.assertEqual(media_item.status, "failed")
        self.assertTrue(len(media_item.error) > 0)
        # Corrupt file should be cleaned up
        target_path = os.path.join(self.temp_dir, "meigen", "corrupt", "image_01.jpg")
        self.assertFalse(os.path.exists(target_path))


class TestMeiGenErrorHandling(unittest.TestCase):
    """Test Cloudflare challenge, timeout, and fatal error responses."""

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_meigen_err_")

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_cloudflare_challenge_exit_3(self):
        """Cloudflare 403 / Turnstile challenge must return exit code 3 (WAITING_FOR_USER)."""
        mock_client = MagicMock(spec=MeiGenHttpClient)
        mock_client.allowed_hosts = {"www.meigen.ai", "meigen.ai"}
        mock_client.dns_resolver = None

        # Simulate Cloudflare Turnstile challenge raising CloudflareChallengeError
        mock_client.get.side_effect = CloudflareChallengeError("Cloudflare Turnstile challenge detected")

        out_stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run_cf", stream=out_stream)

        request = AdapterRequest(
            protocol_version="1.0.0",
            source="meigen",
            mode="check_new",
            run_id="run_cf",
            batch_id="batch_cf",
            lease_token="lease_cf",
            staging_dir=self.temp_dir,
        )

        exit_code = run_adapter(request=request, emitter=emitter, client=mock_client)

        self.assertEqual(exit_code, 3)
        lines = [json.loads(l) for l in out_stream.getvalue().strip().split("\n") if l.strip()]

        errors = [l for l in lines if l.get("type") == "error"]
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0]["code"], "WAITING_FOR_USER")
        self.assertTrue(errors[0]["requiresUserAction"])

        checkpoints = [l for l in lines if l.get("type") == "checkpoint"]
        self.assertEqual(len(checkpoints), 1)
        self.assertFalse(checkpoints[0]["canAdvanceCursor"])

    def test_timeout_exit_4(self):
        """Adapter run exceeding timeoutSec must emit TIMEOUT and return exit code 4."""
        mock_client = MagicMock(spec=MeiGenHttpClient)
        mock_client.allowed_hosts = {"www.meigen.ai", "meigen.ai"}

        out_stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run_to", stream=out_stream)

        request = AdapterRequest(
            protocol_version="1.0.0",
            source="meigen",
            mode="incremental_sync",
            run_id="run_to",
            batch_id="batch_to",
            lease_token="lease_to",
            staging_dir=self.temp_dir,
            timeout_sec=0,  # Immediate timeout
        )

        exit_code = run_adapter(request=request, emitter=emitter, client=mock_client)
        self.assertEqual(exit_code, 4)

        lines = [json.loads(l) for l in out_stream.getvalue().strip().split("\n") if l.strip()]
        errors = [l for l in lines if l.get("type") == "error"]
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0]["code"], "TIMEOUT")

    def test_fatal_error_exit_1(self):
        """Unexpected internal exception returns exit code 1."""
        mock_client = MagicMock(spec=MeiGenHttpClient)
        mock_client.allowed_hosts = {"www.meigen.ai", "meigen.ai"}
        mock_client.get.side_effect = RuntimeError("Disk IO failure")

        out_stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run_fatal", stream=out_stream)

        request = AdapterRequest(
            protocol_version="1.0.0",
            source="meigen",
            mode="check_new",
            run_id="run_fatal",
            batch_id="batch_fatal",
            lease_token="lease_fatal",
            staging_dir=self.temp_dir,
        )

        exit_code = run_adapter(request=request, emitter=emitter, client=mock_client)
        self.assertEqual(exit_code, 1)

        lines = [json.loads(l) for l in out_stream.getvalue().strip().split("\n") if l.strip()]
        errors = [l for l in lines if l.get("type") == "error"]
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0]["code"], "INTERNAL_ERROR")


class TestMeiGenModes(unittest.TestCase):
    """Test legacy_import, check_new, reconcile_scan, and retry_media modes."""

    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_meigen_modes_")
        self.legacy_root = os.path.join(self.temp_dir, "legacy")
        os.makedirs(self.legacy_root, exist_ok=True)

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_legacy_import_from_json(self):
        exports_dir = os.path.join(self.legacy_root, "exports")
        os.makedirs(exports_dir, exist_ok=True)
        json_file = os.path.join(exports_dir, "all_prompts.json")

        sample_items = [
            {
                "id": "1924288320881750108",
                "title": "Pixar Character",
                "prompt_text": "A Pixar character illustration",
                "prompt_type": "image",
                "ai_model": "GPT Image",
                "category": "illustration3d",
                "images": ["https://images.meigen.ai/1.jpg"],
            },
            {
                "id": "2072582444931231830",
                "title": "BMW Car Video",
                "prompt_text": "A sleek matte black car",
                "prompt_type": "video",
                "ai_model": "Seedance",
                "videos": ["https://images.meigen.ai/v.mp4"],
            },
        ]
        with open(json_file, "w", encoding="utf-8") as f:
            json.dump(sample_items, f)

        out_stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run_legacy", stream=out_stream)

        request = AdapterRequest(
            protocol_version="1.0.0",
            source="meigen",
            mode="legacy_import",
            run_id="run_legacy",
            batch_id="batch_legacy",
            lease_token="lease_legacy",
            staging_dir=os.path.join(self.temp_dir, "staging"),
            legacy_root=self.legacy_root,
            limits=AdapterLimits(download_media=False),
        )

        exit_code = run_adapter(request=request, emitter=emitter)
        self.assertEqual(exit_code, 0)

        lines = [json.loads(l) for l in out_stream.getvalue().strip().split("\n") if l.strip()]
        items = [l["item"] for l in lines if l.get("type") == "item"]
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["sourceIdentity"], "1924288320881750108")
        self.assertEqual(items[1]["sourceIdentity"], "2072582444931231830")

    def test_retry_media_with_target_urls(self):
        mock_client = MagicMock(spec=MeiGenHttpClient)
        mock_client.allowed_hosts = {"www.meigen.ai", "meigen.ai"}
        mock_client.dns_resolver = None

        mock_resp = MockResponse(
            status_code=200,
            json_data={
                "images": [
                    {
                        "id": "community_99999",
                        "prompt": "Cyberpunk city street",
                        "mediaType": "image",
                        "images": ["https://images.meigen.ai/cyber.jpg"],
                    }
                ]
            },
        )
        mock_client.get.return_value = mock_resp

        mock_dl_client = MagicMock()
        mock_dl_client.allowed_hosts = {"images.meigen.ai"}
        mock_dl_client.dns_resolver = lambda h: ["104.21.2.3"]

        img = Image.new("RGB", (32, 32), color="blue")
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        mock_dl_resp = MockResponse(200, content=buf.getvalue())
        mock_dl_client.get.return_value = mock_dl_resp
        mock_dl_client.request.return_value = mock_dl_resp
        mock_dl_client.session.get.return_value = mock_dl_resp

        out_stream = io.StringIO()
        emitter = JsonlEmitter(source="meigen", run_id="run_retry", stream=out_stream)

        request = AdapterRequest(
            protocol_version="1.0.0",
            source="meigen",
            mode="retry_media",
            run_id="run_retry",
            batch_id="batch_retry",
            lease_token="lease_retry",
            staging_dir=os.path.join(self.temp_dir, "staging"),
            target_urls=["https://www.meigen.ai/prompt/community_99999"],
            limits=AdapterLimits(download_media=True),
        )

        exit_code = run_adapter(
            request=request,
            emitter=emitter,
            client=mock_client,
            media_client=mock_dl_client,
        )
        self.assertEqual(exit_code, 0)

        lines = [json.loads(l) for l in out_stream.getvalue().strip().split("\n") if l.strip()]
        items = [l["item"] for l in lines if l.get("type") == "item"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["sourceIdentity"], "community_99999")
        self.assertEqual(items[0]["media"][0]["status"], "ready")


if __name__ == "__main__":
    unittest.main()
