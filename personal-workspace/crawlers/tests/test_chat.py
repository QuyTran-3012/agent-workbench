"""Unit tests for prompts.chat crawler adapter.

Covers:
- Pagination with mock API response and limit handling (max_pages, max_items).
- Retry / backoff on HTTP 429 response (transient recovery & persistent failure).
- Preservation of bestWithModels in sourceModels and SKILL multi-file delimiters 100%.
- Derived thumbnail assignment (role='derived_thumbnail', mappingConfidence='derived') both mock and real OpenCV.
- Media download to staging, atomic rename, sha256 checksums, and author avatar metadata preservation.
- Allowed CDN hosts (the 6 allowed CDN hosts) vs unauthorized media hosts.
- Cloudflare challenge detection (exit code 3 / WAITING_FOR_USER).
- Incremental sync overlap window stopping and cursor advancement.
- Legacy import mode reading from SQLite database and JSON export.
- Retry media mode with target URLs.
- Timeout handling (exit code 4 / TIMEOUT).
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import shutil
import sqlite3
import tempfile
import unittest
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch

import cv2
import numpy as np
from PIL import Image

from crawlers.adapters.chat import (
    PROMPTS_CHAT_ALLOWED_HOSTS,
    PROMPTS_CHAT_API_URL,
    build_adapter_item,
    extract_author,
    extract_categories,
    extract_tags,
    extract_thumbnail_from_video,
    normalize_type,
    process_media,
    resolve_title,
    run_adapter,
)
from crawlers.common.hash import compute_content_hash
from crawlers.common.http import SafeHttpClient
from crawlers.common.protocol import (
    PROMPT_PROTOCOL_VERSION,
    AdapterLimits,
    AdapterRequest,
    JsonlEmitter,
)


class TestChatAdapter(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_chat_adapter_")
        self.stream = io.StringIO()
        self.emitter = JsonlEmitter(source="prompts-chat", run_id="run-chat-01", stream=self.stream)

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def _get_emitted_frames(self) -> List[Dict[str, Any]]:
        self.stream.seek(0)
        lines = [line.strip() for line in self.stream.getvalue().splitlines() if line.strip()]
        return [json.loads(line) for line in lines]

    def _create_request(
        self,
        mode: str = "incremental_sync",
        limits: Optional[AdapterLimits] = None,
        cursor: Optional[Dict[str, Any]] = None,
        timeout_sec: int = 60,
        target_urls: Optional[List[str]] = None,
        legacy_root: Optional[str] = None,
    ) -> AdapterRequest:
        return AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompts-chat",
            mode=mode,
            run_id="run-chat-01",
            batch_id="batch-chat-01",
            lease_token="lease-test-123",
            staging_dir=self.temp_dir,
            timeout_sec=timeout_sec,
            cursor=cursor,
            limits=limits or AdapterLimits(download_media=False),
            target_urls=target_urls,
            legacy_root=legacy_root,
        )

    # -------------------------------------------------------------------------
    # 1. Test pagination with mock API response & limits
    # -------------------------------------------------------------------------
    def test_pagination_and_limits(self):
        """Tests that pagination traverses multiple pages, collects items, and advances cursor."""
        page1_data = {
            "page": 1,
            "perPage": 2,
            "total": 3,
            "totalPages": 2,
            "prompts": [
                {
                    "id": "cmw1111110001",
                    "title": "Prompt One",
                    "slug": "prompt-one",
                    "content": "Content for prompt 1",
                    "type": "TEXT",
                    "createdAt": "2026-11-10T12:00:00Z",
                    "updatedAt": "2026-11-10T12:00:00Z",
                },
                {
                    "id": "cmw2222220002",
                    "title": "Prompt Two",
                    "slug": "prompt-two",
                    "content": "Content for prompt 2",
                    "type": "TEXT",
                    "createdAt": "2026-11-10T11:00:00Z",
                    "updatedAt": "2026-11-10T11:00:00Z",
                },
            ],
        }
        page2_data = {
            "page": 2,
            "perPage": 2,
            "total": 3,
            "totalPages": 2,
            "prompts": [
                {
                    "id": "cmw3333330003",
                    "title": "Prompt Three",
                    "slug": "prompt-three",
                    "content": "Content for prompt 3",
                    "type": "TEXT",
                    "createdAt": "2026-11-10T10:00:00Z",
                    "updatedAt": "2026-11-10T10:00:00Z",
                }
            ],
        }

        def mock_get(url: str, **kwargs):
            resp = MagicMock()
            resp.status_code = 200
            if "page=1" in url:
                resp.json.return_value = page1_data
                resp.text = json.dumps(page1_data)
            elif "page=2" in url:
                resp.json.return_value = page2_data
                resp.text = json.dumps(page2_data)
            else:
                resp.json.return_value = {"prompts": [], "page": 3, "totalPages": 2}
                resp.text = json.dumps({"prompts": []})
            return resp

        req = self._create_request(limits=AdapterLimits(download_media=False))

        with patch("crawlers.common.http.SafeHttpClient.get", side_effect=mock_get):
            exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 0)
        frames = self._get_emitted_frames()

        item_frames = [f for f in frames if f["type"] == "item"]
        self.assertEqual(len(item_frames), 3)
        self.assertEqual(item_frames[0]["item"]["sourceIdentity"], "cmw1111110001")
        self.assertEqual(item_frames[1]["item"]["sourceIdentity"], "cmw2222220002")
        self.assertEqual(item_frames[2]["item"]["sourceIdentity"], "cmw3333330003")

        # Check final checkpoint
        checkpoint_frames = [f for f in frames if f["type"] == "checkpoint"]
        self.assertTrue(len(checkpoint_frames) > 0)
        final_checkpoint = checkpoint_frames[-1]
        self.assertTrue(final_checkpoint["canAdvanceCursor"])
        self.assertEqual(final_checkpoint["cursor"]["lastSeenId"], "cmw1111110001")

    def test_pagination_max_pages_limit(self):
        """Tests that max_pages stops crawling after the specified page limit."""
        page1_data = {
            "page": 1,
            "totalPages": 5,
            "prompts": [
                {
                    "id": "cmw_p1",
                    "title": "Page 1 Item",
                    "content": "Text",
                    "type": "TEXT",
                }
            ],
        }

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = page1_data
        mock_resp.text = json.dumps(page1_data)

        req = self._create_request(limits=AdapterLimits(max_pages=1, download_media=False))

        with patch("crawlers.common.http.SafeHttpClient.get", return_value=mock_resp) as mock_get_call:
            exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 0)
        self.assertEqual(mock_get_call.call_count, 1)
        frames = self._get_emitted_frames()
        item_frames = [f for f in frames if f["type"] == "item"]
        self.assertEqual(len(item_frames), 1)

    def test_pagination_max_items_limit(self):
        """Tests that max_items stops processing once counter is reached."""
        page_data = {
            "page": 1,
            "totalPages": 1,
            "prompts": [
                {"id": "item_1", "title": "Item 1", "content": "Text 1", "type": "TEXT"},
                {"id": "item_2", "title": "Item 2", "content": "Text 2", "type": "TEXT"},
                {"id": "item_3", "title": "Item 3", "content": "Text 3", "type": "TEXT"},
            ],
        }

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = page_data
        mock_resp.text = json.dumps(page_data)

        req = self._create_request(limits=AdapterLimits(max_items=2, download_media=False))

        with patch("crawlers.common.http.SafeHttpClient.get", return_value=mock_resp):
            exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 0)
        frames = self._get_emitted_frames()
        item_frames = [f for f in frames if f["type"] == "item"]
        self.assertEqual(len(item_frames), 2)

    # -------------------------------------------------------------------------
    # 2. Test retry / backoff on 429 response
    # -------------------------------------------------------------------------
    def test_retry_backoff_on_429_success(self):
        """Tests that a 429 response is retried and succeeds on second attempt."""
        resp_429 = MagicMock()
        resp_429.status_code = 429
        resp_429.headers = {"Retry-After": "0.01"}
        resp_429.text = "Too Many Requests"

        resp_200 = MagicMock()
        resp_200.status_code = 200
        resp_200.json.return_value = {
            "page": 1,
            "totalPages": 1,
            "prompts": [{"id": "p_after_429", "title": "Recovered", "content": "Text", "type": "TEXT"}],
        }
        resp_200.text = json.dumps(resp_200.json.return_value)

        req = self._create_request(limits=AdapterLimits(download_media=False))

        with patch("crawlers.common.http.SafeHttpClient.get", side_effect=[resp_429, resp_200]):
            with patch("time.sleep", return_value=None) as mock_sleep:
                exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 0)
        mock_sleep.assert_called_once()
        frames = self._get_emitted_frames()
        item_frames = [f for f in frames if f["type"] == "item"]
        self.assertEqual(len(item_frames), 1)
        self.assertEqual(item_frames[0]["item"]["sourceIdentity"], "p_after_429")

    def test_retry_backoff_on_429_persistent_failure(self):
        """Tests that persistent 429 emits HTTP_429_RATE_LIMITED and returns exit code 1."""
        resp_429 = MagicMock()
        resp_429.status_code = 429
        resp_429.headers = {"Retry-After": "0.01"}
        resp_429.text = "Too Many Requests"

        req = self._create_request(limits=AdapterLimits(download_media=False))

        with patch("crawlers.common.http.SafeHttpClient.get", return_value=resp_429):
            with patch("time.sleep", return_value=None):
                exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 1)
        frames = self._get_emitted_frames()
        error_frames = [f for f in frames if f["type"] == "error"]
        self.assertTrue(len(error_frames) > 0)
        self.assertEqual(error_frames[0]["code"], "HTTP_429_RATE_LIMITED")

        checkpoint_frames = [f for f in frames if f["type"] == "checkpoint"]
        self.assertTrue(len(checkpoint_frames) > 0)
        self.assertFalse(checkpoint_frames[-1]["canAdvanceCursor"])

    # -------------------------------------------------------------------------
    # 3. Test preservation of bestWithModels and SKILL multi-file delimiter
    # -------------------------------------------------------------------------
    def test_preservation_of_best_with_models_and_skill_delimiter(self):
        """Tests that bestWithModels is stored in sourceModels and SKILL \\u001fFILE:...\\u001e is 100% preserved."""
        skill_text = (
            "\u001fFILE:skills/fashion/SKILL.md\u001e\n"
            "---\n"
            "name: fashion-showcase\n"
            "description: outfit showcase\n"
            "---\n"
            "# Showcase Skill\n"
            "\u001fFILE:skills/fashion/rules.txt\u001e\n"
            "Rule 1: Always preserve whitespace.\n"
            "  Indented line 1\n"
            "    Indented line 2\n"
        )

        raw_item = {
            "id": "cmw_skill_01",
            "title": "Fashion Showcase Skill",
            "slug": "fashion-showcase",
            "content": skill_text,
            "type": "SKILL",
            "bestWithModels": ["claude-3-5-sonnet", "gpt-4o", "gemini-2-5-pro"],
            "category": {"name": "Fashion", "parent": {"name": "Skills"}},
            "tags": [{"tag": {"name": "Fashion"}}, {"tag": {"name": "Showcase"}}],
            "author": {"id": "auth1", "username": "creator", "name": "Creator"},
            "createdAt": "2026-11-10T15:00:00Z",
            "updatedAt": "2026-11-10T15:00:00Z",
        }

        counters = {"mediaPending": 0, "mediaReady": 0, "mediaFailed": 0, "restricted": 0}
        client = SafeHttpClient(allowed_hosts={"prompts.chat"})

        adapter_item = build_adapter_item(
            raw_item=raw_item,
            staging_dir=self.temp_dir,
            http_client=client,
            download_media=False,
            counters=counters,
        )

        # 1. bestWithModels preserved in sourceModels
        self.assertEqual(adapter_item.source_models, ["claude-3-5-sonnet", "gpt-4o", "gemini-2-5-pro"])
        self.assertEqual(adapter_item.source_model, "claude-3-5-sonnet")

        # 2. SKILL delimiter preserved byte-for-byte
        self.assertEqual(adapter_item.prompt_text, skill_text)
        self.assertIn("\u001fFILE:skills/fashion/SKILL.md\u001e", adapter_item.prompt_text)
        self.assertIn("\u001fFILE:skills/fashion/rules.txt\u001e", adapter_item.prompt_text)
        self.assertIn("  Indented line 1\n", adapter_item.prompt_text)

        # 3. Normalized type is 'skill'
        self.assertEqual(adapter_item.normalized_type, "skill")

        # 4. Content hash matches compute_content_hash
        expected_hash = compute_content_hash({
            "promptText": skill_text,
            "normalizedType": "skill",
            "title": "Fashion Showcase Skill",
            "titleGenerated": False,
            "description": None,
            "normalizedModel": None,
            "sourceModels": ["claude-3-5-sonnet", "gpt-4o", "gemini-2-5-pro"],
            "categories": ["Skills > Fashion"],
            "tags": ["Fashion", "Showcase"],
            "language": "en",
        })
        self.assertEqual(adapter_item.content_hash, expected_hash)

    # -------------------------------------------------------------------------
    # 4. Test derived thumbnail assignment (mock & real cv2 frame)
    # -------------------------------------------------------------------------
    def test_derived_thumbnail_assignment(self):
        """Tests that a video item assigns role='derived_thumbnail' and mappingConfidence='derived' to its thumbnail."""
        source_identity = "cmw_video_01"
        raw_type = "VIDEO"
        normalized_type = "video"
        media_url = "https://prompts-chat-space.fra1.digitaloceanspaces.com/prompt-media/video.mp4"

        client = SafeHttpClient(
            allowed_hosts={"prompts-chat-space.fra1.digitaloceanspaces.com"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        counters = {"mediaPending": 0, "mediaReady": 0, "mediaFailed": 0, "restricted": 0}

        def mock_download_media_to_staging(http_client, remote_url, staging_dir, staged_relative_path):
            video_abs = os.path.join(staging_dir, staged_relative_path)
            os.makedirs(os.path.dirname(video_abs), exist_ok=True)
            with open(video_abs, "wb") as f:
                f.write(b"mock_mp4_bytes_123456789")
            return staged_relative_path, len(b"mock_mp4_bytes_123456789"), "mock_sha256_video"

        def mock_extract_thumbnail(video_path: str, thumbnail_path: str) -> bool:
            os.makedirs(os.path.dirname(os.path.abspath(thumbnail_path)), exist_ok=True)
            with open(thumbnail_path, "wb") as f:
                f.write(b"mock_webp_thumbnail_frame_bytes")
            return True

        with patch("crawlers.adapters.chat.download_media_to_staging", side_effect=mock_download_media_to_staging):
            with patch("crawlers.adapters.chat.extract_thumbnail_from_video", side_effect=mock_extract_thumbnail):
                media_items = process_media(
                    source_identity=source_identity,
                    raw_type=raw_type,
                    normalized_type=normalized_type,
                    media_url=media_url,
                    staging_dir=self.temp_dir,
                    http_client=client,
                    download_media=True,
                    counters=counters,
                )

        self.assertEqual(len(media_items), 2)

        # Video asset
        video_item = media_items[0]
        self.assertEqual(video_item.role, "video")
        self.assertEqual(video_item.mapping_confidence, "exact")
        self.assertEqual(video_item.status, "ready")
        self.assertEqual(video_item.staged_relative_path, "media/cmw_video_01/video_01.mp4")

        # Derived thumbnail asset
        thumb_item = media_items[1]
        self.assertEqual(thumb_item.role, "derived_thumbnail")
        self.assertEqual(thumb_item.mapping_confidence, "derived")
        self.assertEqual(thumb_item.status, "ready")
        self.assertEqual(thumb_item.staged_relative_path, "media/cmw_video_01/thumbnail.webp")
        self.assertEqual(thumb_item.expected_mime, "image/webp")
        self.assertEqual(thumb_item.bytes, len(b"mock_webp_thumbnail_frame_bytes"))
        self.assertEqual(
            thumb_item.sha256,
            hashlib.sha256(b"mock_webp_thumbnail_frame_bytes").hexdigest().lower(),
        )

    def test_real_opencv_thumbnail_extraction(self):
        """Tests that extract_thumbnail_from_video extracts a frame from a real OpenCV MP4 video."""
        video_path = os.path.join(self.temp_dir, "test_video.mp4")
        thumb_path = os.path.join(self.temp_dir, "test_thumb.webp")

        # Generate a real 10-frame test video using OpenCV
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        out = cv2.VideoWriter(video_path, fourcc, 10.0, (64, 64))
        for _ in range(10):
            frame = np.full((64, 64, 3), 128, dtype=np.uint8)
            out.write(frame)
        out.release()

        self.assertTrue(os.path.exists(video_path))
        self.assertTrue(os.path.getsize(video_path) > 0)

        # Test extraction
        ok = extract_thumbnail_from_video(video_path, thumb_path)
        self.assertTrue(ok)
        self.assertTrue(os.path.exists(thumb_path))
        self.assertTrue(os.path.getsize(thumb_path) > 0)

    # -------------------------------------------------------------------------
    # 5. Test media download to staging and author avatar metadata preservation
    # -------------------------------------------------------------------------
    def test_media_download_and_author_avatar(self):
        """Tests image download to staging and author avatar preservation as metadata only."""
        buf = io.BytesIO()
        Image.new("RGB", (10, 10), color="blue").save(buf, format="PNG")
        image_bytes = buf.getvalue()
        image_sha256 = hashlib.sha256(image_bytes).hexdigest().lower()

        client = SafeHttpClient(
            allowed_hosts={"cdn1.wiro.ai", "prompts.chat"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.is_redirect = False
        mock_resp.headers = {"Content-Type": "image/png"}
        mock_resp.iter_content.return_value = [image_bytes]
        mock_resp.__enter__.return_value = mock_resp
        mock_resp.__exit__.return_value = False

        raw_item = {
            "id": "cmw_image_01",
            "title": "Generated Artwork",
            "slug": "artwork",
            "content": "A beautiful painting",
            "type": "IMAGE",
            "mediaUrl": "https://cdn1.wiro.ai/artwork.png",
            "author": {
                "id": "auth99",
                "username": "artist_jane",
                "name": "Jane Artist",
                "avatar": "https://avatars.githubusercontent.com/u/998877?v=4",
                "verified": True,
            },
        }

        counters = {"mediaPending": 0, "mediaReady": 0, "mediaFailed": 0, "restricted": 0}

        with patch.object(client.session, "request", return_value=mock_resp):
            adapter_item = build_adapter_item(
                raw_item=raw_item,
                staging_dir=self.temp_dir,
                http_client=client,
                download_media=True,
                counters=counters,
            )

        # 1. Image downloaded to staging
        self.assertEqual(len(adapter_item.media), 1)
        media_item = adapter_item.media[0]
        self.assertEqual(media_item.role, "image")
        self.assertEqual(media_item.mapping_confidence, "exact")
        self.assertEqual(media_item.status, "ready")
        self.assertEqual(media_item.bytes, len(image_bytes))
        self.assertEqual(media_item.sha256, image_sha256)
        self.assertEqual(media_item.staged_relative_path, "media/cmw_image_01/image_01.png")

        staged_abs_file = os.path.join(self.temp_dir, "media", "cmw_image_01", "image_01.png")
        self.assertTrue(os.path.exists(staged_abs_file))

        # 2. Author avatar kept in metadata, not in media[]
        self.assertIsNotNone(adapter_item.author)
        self.assertEqual(adapter_item.author["avatarUrl"], "https://avatars.githubusercontent.com/u/998877?v=4")
        self.assertEqual(adapter_item.author["username"], "artist_jane")
        self.assertEqual(adapter_item.author["profileUrl"], "https://prompts.chat/@artist_jane")
        self.assertTrue(adapter_item.author["verified"])

    def test_unauthorized_media_cdn_host_rejected(self):
        """Tests that media from hosts outside the 6 allowed CDN hosts is marked restricted/failed."""
        client = SafeHttpClient(
            allowed_hosts=PROMPTS_CHAT_ALLOWED_HOSTS,
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        counters = {"mediaPending": 0, "mediaReady": 0, "mediaFailed": 0, "restricted": 0}

        media_items = process_media(
            source_identity="cmw_malicious_host",
            raw_type="IMAGE",
            normalized_type="image",
            media_url="https://malicious-cdn.com/evil.jpg",
            staging_dir=self.temp_dir,
            http_client=client,
            download_media=True,
            counters=counters,
        )

        self.assertEqual(len(media_items), 1)
        self.assertEqual(media_items[0].status, "restricted")
        self.assertEqual(counters["restricted"], 1)
        self.assertEqual(counters["mediaFailed"], 1)

    # -------------------------------------------------------------------------
    # 6. Test Cloudflare challenge detection
    # -------------------------------------------------------------------------
    def test_cloudflare_challenge_detection(self):
        """Tests that Cloudflare challenge responses exit with code 3 (WAITING_FOR_USER)."""
        challenge_html = "<html><head><title>Just a moment...</title></head><body>challenges.cloudflare.com</body></html>"
        resp_403 = MagicMock()
        resp_403.status_code = 403
        resp_403.text = challenge_html

        req = self._create_request()

        with patch("crawlers.common.http.SafeHttpClient.get", return_value=resp_403):
            exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 3)
        frames = self._get_emitted_frames()
        error_frames = [f for f in frames if f["type"] == "error"]
        self.assertEqual(len(error_frames), 1)
        self.assertEqual(error_frames[0]["code"], "WAITING_FOR_USER")
        self.assertTrue(error_frames[0]["requiresUserAction"])

        checkpoint_frames = [f for f in frames if f["type"] == "checkpoint"]
        self.assertFalse(checkpoint_frames[-1]["canAdvanceCursor"])

    # -------------------------------------------------------------------------
    # 7. Test incremental sync overlap window
    # -------------------------------------------------------------------------
    def test_incremental_sync_overlap(self):
        """Tests that incremental_sync stops when consecutive existing items hit overlap_items."""
        page_data = {
            "page": 1,
            "totalPages": 5,
            "prompts": [
                {"id": "new_1", "title": "New 1", "content": "Text 1", "type": "TEXT"},
                {"id": "seen_1", "title": "Seen 1", "content": "Text 2", "type": "TEXT"},
                {"id": "seen_2", "title": "Seen 2", "content": "Text 3", "type": "TEXT"},
                {"id": "old_skipped", "title": "Skipped", "content": "Text 4", "type": "TEXT"},
            ],
        }

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = page_data
        mock_resp.text = json.dumps(page_data)

        req = self._create_request(
            mode="incremental_sync",
            cursor={"lastSeenIds": ["seen_1", "seen_2", "seen_3"]},
            limits=AdapterLimits(overlap_items=2, download_media=False),
        )

        with patch("crawlers.common.http.SafeHttpClient.get", return_value=mock_resp):
            exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 0)
        frames = self._get_emitted_frames()
        item_frames = [f for f in frames if f["type"] == "item"]
        # It processes new_1, seen_1, seen_2 and stops before old_skipped
        self.assertEqual(len(item_frames), 3)
        processed_ids = [f["item"]["sourceIdentity"] for f in item_frames]
        self.assertEqual(processed_ids, ["new_1", "seen_1", "seen_2"])

        checkpoint_frames = [f for f in frames if f["type"] == "checkpoint"]
        self.assertTrue(checkpoint_frames[-1]["canAdvanceCursor"])
        self.assertEqual(checkpoint_frames[-1]["cursor"]["lastSeenId"], "new_1")

    # -------------------------------------------------------------------------
    # 8. Test legacy_import mode
    # -------------------------------------------------------------------------
    def test_legacy_import_from_sqlite(self):
        """Tests that legacy_import reads from an SQLite database in legacy_root."""
        legacy_dir = os.path.join(self.temp_dir, "legacy_source")
        db_dir = os.path.join(legacy_dir, "database")
        os.makedirs(db_dir, exist_ok=True)
        db_path = os.path.join(db_dir, "prompts.db")

        conn = sqlite3.connect(db_path)
        conn.execute("CREATE TABLE prompts (id TEXT, raw_data TEXT)")
        conn.execute(
            "INSERT INTO prompts VALUES (?, ?)",
            (
                "legacy_01",
                json.dumps({
                    "id": "legacy_01",
                    "title": "Legacy Item",
                    "content": "Legacy content",
                    "type": "TEXT",
                    "bestWithModels": ["gpt-4o"],
                }),
            ),
        )
        conn.commit()
        conn.close()

        req = self._create_request(
            mode="legacy_import",
            legacy_root=legacy_dir,
            limits=AdapterLimits(download_media=False),
        )

        exit_code = run_adapter(req, self.emitter)
        self.assertEqual(exit_code, 0)

        frames = self._get_emitted_frames()
        item_frames = [f for f in frames if f["type"] == "item"]
        self.assertEqual(len(item_frames), 1)
        self.assertEqual(item_frames[0]["item"]["sourceIdentity"], "legacy_01")
        self.assertEqual(item_frames[0]["item"]["sourceModels"], ["gpt-4o"])

    # -------------------------------------------------------------------------
    # 9. Test retry_media mode with target_urls
    # -------------------------------------------------------------------------
    def test_retry_media_with_target_urls(self):
        """Tests that retry_media targets specified URLs."""
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "prompts": [
                {
                    "id": "target_123",
                    "title": "Target Item",
                    "slug": "target-item",
                    "content": "Target content",
                    "type": "TEXT",
                }
            ]
        }
        mock_resp.text = json.dumps(mock_resp.json.return_value)

        req = self._create_request(
            mode="retry_media",
            target_urls=["https://prompts.chat/prompts/target_123_target-item"],
            limits=AdapterLimits(download_media=False),
        )

        with patch("crawlers.common.http.SafeHttpClient.get", return_value=mock_resp):
            exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 0)
        frames = self._get_emitted_frames()
        item_frames = [f for f in frames if f["type"] == "item"]
        self.assertEqual(len(item_frames), 1)
        self.assertEqual(item_frames[0]["item"]["sourceIdentity"], "target_123")

    # -------------------------------------------------------------------------
    # 10. Test timeout handling
    # -------------------------------------------------------------------------
    def test_timeout_handling(self):
        """Tests that timeout triggers exit code 4 and emits TIMEOUT error frame."""
        req = self._create_request(timeout_sec=0)

        exit_code = run_adapter(req, self.emitter)

        self.assertEqual(exit_code, 4)
        frames = self._get_emitted_frames()
        error_frames = [f for f in frames if f["type"] == "error"]
        self.assertEqual(len(error_frames), 1)
        self.assertEqual(error_frames[0]["code"], "TIMEOUT")

        checkpoint_frames = [f for f in frames if f["type"] == "checkpoint"]
        self.assertFalse(checkpoint_frames[-1]["canAdvanceCursor"])


if __name__ == "__main__":
    unittest.main()
