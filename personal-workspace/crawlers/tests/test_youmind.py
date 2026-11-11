"""Unit tests for YouMind crawler adapter (crawlers.adapters.youmind).

Tests:
1. Sitemaps discovery (mock XML responses).
2. route_site_id separation ('prompt:<id>' vs 'video-prompt:<id>').
3. Pack child identity handling and needs_review/ambiguous flagging (never uses contentHash).
4. /cdn-cgi/image/... separation into remoteUrl and cdnOriginalUrl.
5. Video vs image classification from twimg/cms-assets (preventing pbs.twimg.com .jpg from being video).
6. Cloudflare challenge detection returning exit code 3 (WAITING_FOR_USER).
7. Cancellation / timeout handling returning exit code 4.
8. Legacy import mode from legacy all_prompts.json.
9. Overlap items stopping discovery in incremental_sync.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import tempfile
import unittest
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch

from crawlers.adapters.youmind import (
    AdapterCancelledError,
    AdapterTimeoutError,
    CloudflareChallengeError,
    classify_media_role,
    clean_title,
    compute_source_identity,
    discover_sitemaps,
    is_cloudflare_challenge,
    normalize_model,
    normalize_youmind_route,
    parse_youmind_pack_html,
    parse_youmind_page_html,
    resolve_youmind_image_url,
    run_adapter,
)
from crawlers.common.hash import compute_content_hash
from crawlers.common.protocol import (
    PROMPT_PROTOCOL_VERSION,
    AdapterItem,
    AdapterLimits,
    AdapterRequest,
    JsonlEmitter,
)


class MockHttpResponse:
    """Mock response for requests."""

    def __init__(self, status_code: int = 200, text: str = "", headers: Optional[Dict[str, str]] = None):
        self.status_code = status_code
        self.text = text
        self.headers = headers or {}

    def json(self) -> Any:
        return json.loads(self.text)


class BaseEmitterCaptureTest(unittest.TestCase):
    """Base helper capturing emitted JSONL frames."""

    def setUp(self):
        self.output_stream = io.StringIO()
        self.emitter = JsonlEmitter(source="youmind", run_id="test-run-001", stream=self.output_stream)

    def get_emitted_frames(self) -> List[Dict[str, Any]]:
        raw = self.output_stream.getvalue().strip()
        if not raw:
            return []
        return [json.loads(line) for line in raw.split("\n") if line.strip()]

    def get_emitted_items(self) -> List[Dict[str, Any]]:
        return [f["item"] for f in self.get_emitted_frames() if f.get("type") == "item"]

    def get_emitted_errors(self) -> List[Dict[str, Any]]:
        return [f for f in self.get_emitted_frames() if f.get("type") == "error"]

    def get_emitted_checkpoints(self) -> List[Dict[str, Any]]:
        return [f for f in self.get_emitted_frames() if f.get("type") == "checkpoint"]


# ---------------------------------------------------------------------------
# 1. Sitemaps Discovery Tests
# ---------------------------------------------------------------------------

class TestSitemapsDiscovery(BaseEmitterCaptureTest):

    def test_sitemaps_discovery_full_traversal(self):
        """Tests discovery across site-pages, prompt-library, and indexed sitemaps stopping at 404."""
        site_pages_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
            <url><loc>https://youmind.com/prompts-pack/ai-art-posters</loc></url>
            <url><loc>https://youmind.com/about</loc></url>
        </urlset>"""

        library_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
            <url><loc>https://youmind.com/prompts/image</loc></url>
            <url><loc>https://youmind.com/prompts/cyber-samurai-101</loc></url>
        </urlset>"""

        sitemap_0_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
            <url><loc>https://youmind.com/prompts/fantasy-landscape-202</loc></url>
            <url><loc>https://youmind.com/video-prompts/drone-hyperlapse-303</loc></url>
        </urlset>"""

        sitemap_1_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
            <url><loc>https://youmind.com/prompts/retro-anime-404</loc></url>
        </urlset>"""

        mock_client = MagicMock()

        def mock_get(url: str, **kwargs):
            if "site-pages" in url:
                return MockHttpResponse(200, site_pages_xml)
            if "prompt-library" in url:
                return MockHttpResponse(200, library_xml)
            if "sitemap/0.xml" in url:
                return MockHttpResponse(200, sitemap_0_xml)
            if "sitemap/1.xml" in url:
                return MockHttpResponse(200, sitemap_1_xml)
            if "sitemap/2.xml" in url:
                return MockHttpResponse(404, "Not Found")
            return MockHttpResponse(404, "Not Found")

        mock_client.get.side_effect = mock_get

        discovered = discover_sitemaps(http_client=mock_client, emitter=self.emitter)

        # Expected URLs:
        # pack: https://youmind.com/prompts-pack/ai-art-posters
        # prompt from library: https://youmind.com/prompts/cyber-samurai-101 (navigation hub skipped)
        # sitemap 0: https://youmind.com/prompts/fantasy-landscape-202, https://youmind.com/video-prompts/drone-hyperlapse-303
        # sitemap 1: https://youmind.com/prompts/retro-anime-404
        self.assertEqual(len(discovered), 5)
        self.assertIn("https://youmind.com/prompts-pack/ai-art-posters", discovered)
        self.assertIn("https://youmind.com/prompts/cyber-samurai-101", discovered)
        self.assertIn("https://youmind.com/prompts/fantasy-landscape-202", discovered)
        self.assertIn("https://youmind.com/video-prompts/drone-hyperlapse-303", discovered)
        self.assertIn("https://youmind.com/prompts/retro-anime-404", discovered)
        # Hub /prompts/image should be skipped
        self.assertNotIn("https://youmind.com/prompts/image", discovered)

    def test_sitemaps_max_pages_limit_enforced(self):
        """Tests that max_pages stops sitemap traversal early."""
        mock_client = MagicMock()
        mock_client.get.return_value = MockHttpResponse(
            200,
            """<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
                <url><loc>https://youmind.com/prompts/item-1</loc></url>
            </urlset>""",
        )

        discovered = discover_sitemaps(http_client=mock_client, emitter=self.emitter, max_pages=1)
        # Only 1 sitemap requested
        self.assertEqual(mock_client.get.call_count, 1)


# ---------------------------------------------------------------------------
# 2. Route Site ID Separation Tests
# ---------------------------------------------------------------------------

class TestRouteSiteIdSeparation(unittest.TestCase):

    def test_prompt_route_id_separation(self):
        """Tests that /prompts/...-id maps to 'prompt:<id>' and canonical URL."""
        source_id, kind, status, canon = compute_source_identity(
            "https://youmind.com/prompts/cyberpunk-girl-37434"
        )
        self.assertEqual(source_id, "prompt:37434")
        self.assertEqual(kind, "route_site_id")
        self.assertEqual(status, "ok")
        self.assertEqual(canon, "https://youmind.com/prompt/37434")

    def test_video_prompt_route_id_separation(self):
        """Tests that /video-prompts/...-id maps to 'video-prompt:<id>'."""
        source_id, kind, status, canon = compute_source_identity(
            "https://youmind.com/video-prompts/running-cheetah-12345"
        )
        self.assertEqual(source_id, "video-prompt:12345")
        self.assertEqual(kind, "route_site_id")
        self.assertEqual(status, "ok")
        self.assertEqual(canon, "https://youmind.com/video-prompt/12345")

    def test_language_prefixed_routes(self):
        """Tests that language prefixes (e.g. /vi-VN/) are cleanly normalized."""
        s1, k1, st1, c1 = compute_source_identity(
            "https://youmind.com/vi-VN/prompts/neon-car-55555"
        )
        self.assertEqual(s1, "prompt:55555")
        self.assertEqual(k1, "route_site_id")
        self.assertEqual(c1, "https://youmind.com/prompt/55555")

        s2, k2, st2, c2 = compute_source_identity(
            "https://youmind.com/vi-VN/video-prompts/ocean-wave-66666"
        )
        self.assertEqual(s2, "video-prompt:66666")
        self.assertEqual(k2, "route_site_id")
        self.assertEqual(c2, "https://youmind.com/video-prompt/66666")

    def test_slug_without_trailing_digits_fallback(self):
        """Tests that routes without trailing digits fall back to legacy_fallback with needs_review."""
        source_id, kind, status, canon = compute_source_identity(
            "https://youmind.com/prompts/pure-slug-without-id"
        )
        self.assertEqual(source_id, "prompt:slug:pure-slug-without-id")
        self.assertEqual(kind, "legacy_fallback")
        self.assertEqual(status, "needs_review")
        self.assertEqual(canon, "https://youmind.com/prompts/pure-slug-without-id")


# ---------------------------------------------------------------------------
# 3. Pack Child Identity & Ambiguity Handling Tests
# ---------------------------------------------------------------------------

class TestPackChildIdentity(unittest.TestCase):

    def test_pack_child_with_child_route_link(self):
        """Tests that inline child prompt with childRouteUrl uses route_site_id."""
        source_id, kind, status, canon = compute_source_identity(
            canonical_url="https://youmind.com/prompts-pack/travel-pack",
            pack_slug="travel-pack",
            child_route_url="https://youmind.com/prompts/child-detail-77777",
        )
        self.assertEqual(source_id, "prompt:77777")
        self.assertEqual(kind, "route_site_id")
        self.assertEqual(status, "ok")
        self.assertEqual(canon, "https://youmind.com/prompt/77777")

    def test_deterministic_pack_child_key(self):
        """Tests deterministic inline child prompt key in pack."""
        source_id, kind, status, canon = compute_source_identity(
            canonical_url="https://youmind.com/prompts-pack/travel-pack",
            pack_slug="travel-pack",
            child_key="photo-card-1",
            child_key_source="site_dom_id",
        )
        self.assertEqual(source_id, "pack:travel-pack:photo-card-1")
        self.assertEqual(kind, "pack_child_key")
        self.assertEqual(status, "ok")
        self.assertEqual(canon, "https://youmind.com/prompts-pack/travel-pack#child=photo-card-1")

    def test_ambiguous_pack_child_flagged_and_never_uses_content_hash(self):
        """Tests that ambiguous pack children are flagged needs_review/ambiguous and NEVER use contentHash."""
        source_id, kind, status, canon = compute_source_identity(
            canonical_url="https://youmind.com/prompts-pack/travel-pack",
            pack_slug="travel-pack",
            ambiguous=True,
            child_sequence_hint=3,
        )
        self.assertEqual(kind, "pack_child_key")
        self.assertIn(status, ("needs_review", "ambiguous"))
        self.assertEqual(source_id, "pack:travel-pack:ambiguous:seq-3")
        self.assertEqual(canon, "https://youmind.com/prompts-pack/travel-pack#unresolved=seq-3")
        # Absolutely ensure contentHash is NOT in the source_identity
        self.assertNotIn("sha256", source_id)
        self.assertFalse(len(source_id.split(":")[-1]) == 64)

    def test_legacy_manifest_pack_child(self):
        """Tests legacy manifest 1-1 child anchor creates legacy_fallback."""
        source_id, kind, status, canon = compute_source_identity(
            canonical_url="https://youmind.com/prompts-pack/ai-art-poster",
            pack_slug="ai-art-poster",
            legacy_id="ym_000001",
            child_key_source="legacy_manifest",
        )
        self.assertEqual(source_id, "pack:ai-art-poster:legacy:ym_000001")
        self.assertEqual(kind, "legacy_fallback")
        self.assertEqual(status, "needs_review")
        self.assertEqual(canon, "https://youmind.com/prompts-pack/ai-art-poster#legacy=ym_000001")


# ---------------------------------------------------------------------------
# 4. CDN Image Resizing & URL Separation Tests
# ---------------------------------------------------------------------------

class TestCdnImageSeparation(unittest.TestCase):

    def test_cloudflare_image_resizing_separated(self):
        """Tests that /cdn-cgi/image/... separates into remoteUrl and cdnOriginalUrl."""
        raw_url = (
            "https://youmind.com/cdn-cgi/image/width=1920,quality=90,format=auto,metadata=none/"
            "https%3A%2F%2Fcms-assets.youmind.com%2Fmedia%2F1794214891042_hv47py_HWoVSxyXEAIYa3o-900x1200.jpg"
        )
        resolved_url, cdn_orig, err = resolve_youmind_image_url(raw_url)
        self.assertIsNone(err)
        self.assertEqual(resolved_url, raw_url)
        self.assertEqual(
            cdn_orig,
            "https://cms-assets.youmind.com/media/1794214891042_hv47py_HWoVSxyXEAIYa3o-900x1200.jpg",
        )

    def test_relative_cdn_image_url(self):
        """Tests that relative /cdn-cgi/image/ URL is resolved to youmind.com and original extracted."""
        raw_url = "/cdn-cgi/image/width=800/https://cms-assets.youmind.com/media/image.png"
        resolved_url, cdn_orig, err = resolve_youmind_image_url(raw_url)
        self.assertIsNone(err)
        self.assertEqual(
            resolved_url,
            "https://youmind.com/cdn-cgi/image/width=800/https://cms-assets.youmind.com/media/image.png",
        )
        self.assertEqual(cdn_orig, "https://cms-assets.youmind.com/media/image.png")

    def test_direct_image_without_cdn_cgi(self):
        """Tests direct media URL without /cdn-cgi/image/ yields cdnOriginalUrl as None."""
        raw_url = "https://cms-assets.youmind.com/media/direct.jpg"
        resolved_url, cdn_orig, err = resolve_youmind_image_url(raw_url)
        self.assertIsNone(err)
        self.assertEqual(resolved_url, raw_url)
        self.assertIsNone(cdn_orig)

    def test_unauthorized_embedded_host_rejected(self):
        """Tests that unauthorized hosts inside /cdn-cgi/image/ do not produce cdnOriginalUrl."""
        raw_url = "https://youmind.com/cdn-cgi/image/https%3A%2F%2Funauthorized-domain.com%2Fpic.jpg"
        resolved_url, cdn_orig, err = resolve_youmind_image_url(raw_url)
        self.assertIsNone(err)
        self.assertIsNone(cdn_orig)


# ---------------------------------------------------------------------------
# 5. Media Role Classification Tests (twimg vs cms-assets)
# ---------------------------------------------------------------------------

class TestMediaClassification(unittest.TestCase):

    def test_video_twimg_classified_as_video(self):
        """Tests that MP4 URLs from video.twimg.com are classified as video."""
        role = classify_media_role("https://video.twimg.com/ext_tw_video/12345/pu/vid/720x1280/clip.mp4")
        self.assertEqual(role, "video")

    def test_pbs_twimg_jpg_never_classified_as_video(self):
        """Tests that .jpg from pbs.twimg.com is NEVER categorized as video even if mime hint suggests video."""
        role1 = classify_media_role("https://pbs.twimg.com/media/photo.jpg")
        self.assertEqual(role1, "image")

        role2 = classify_media_role("https://pbs.twimg.com/media/photo.jpg?name=large", mime_hint="video/mp4")
        self.assertEqual(role2, "image")

    def test_cms_assets_classification(self):
        """Tests video and image classification from cms-assets.youmind.com."""
        self.assertEqual(classify_media_role("https://cms-assets.youmind.com/media/film.mp4"), "video")
        self.assertEqual(classify_media_role("https://cms-assets.youmind.com/media/photo.webp"), "image")

    def test_youmind_host_classification(self):
        """Tests video and image classification on main youmind.com host."""
        self.assertEqual(classify_media_role("https://youmind.com/videos/animation.webm"), "video")
        self.assertEqual(classify_media_role("https://youmind.com/images/card.png"), "image")


# ---------------------------------------------------------------------------
# 6. Cloudflare Challenge Detection Tests (Exit Code 3)
# ---------------------------------------------------------------------------

class TestCloudflareChallengeDetection(BaseEmitterCaptureTest):

    def test_http_403_returns_exit_code_3(self):
        """Tests that HTTP 403 triggers WAITING_FOR_USER and exit code 3."""
        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="check_new",
            run_id="run-cf-403",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            limits=AdapterLimits(max_items=5),
        )

        with patch("crawlers.adapters.youmind.SafeHttpClient.get") as mock_get:
            mock_get.return_value = MockHttpResponse(status_code=403, text="Access Denied")
            exit_code = run_adapter(request, self.emitter)

        self.assertEqual(exit_code, 3)

        errors = self.get_emitted_errors()
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0]["code"], "WAITING_FOR_USER")
        self.assertTrue(errors[0]["requiresUserAction"])
        self.assertEqual(errors[0]["httpStatus"], 403)

        checkpoints = self.get_emitted_checkpoints()
        self.assertEqual(len(checkpoints), 1)
        self.assertFalse(checkpoints[0]["canAdvanceCursor"])

    def test_turnstile_html_challenge_returns_exit_code_3(self):
        """Tests that Turnstile challenge HTML returns exit code 3."""
        challenge_html = """<!DOCTYPE html>
        <html>
        <head><title>Just a moment...</title></head>
        <body>
            <div id="turnstile-wrapper">
                <iframe src="https://challenges.cloudflare.com/turnstile/v0/api.js"></iframe>
            </div>
        </body>
        </html>"""

        self.assertTrue(is_cloudflare_challenge(status_code=200, body_text=challenge_html, title="Just a moment..."))

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="reconcile_scan",
            run_id="run-cf-turnstile",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            target_urls=["https://youmind.com/prompts/test-12345"],
        )

        with patch("crawlers.adapters.youmind.SafeHttpClient.get") as mock_get:
            mock_get.return_value = MockHttpResponse(status_code=200, text=challenge_html)
            exit_code = run_adapter(request, self.emitter)

        self.assertEqual(exit_code, 3)
        errors = self.get_emitted_errors()
        self.assertEqual(errors[0]["code"], "WAITING_FOR_USER")


# ---------------------------------------------------------------------------
# 7. Cancellation & Timeout Tests (Exit Code 4)
# ---------------------------------------------------------------------------

class TestCancellationAndTimeout(BaseEmitterCaptureTest):

    def test_cancellation_returns_exit_code_4(self):
        """Tests that cancellation returns exit code 4 and emits CANCELLED error frame."""
        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="check_new",
            run_id="run-cancel",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
        )

        with patch("crawlers.adapters.youmind.discover_sitemaps") as mock_disc:
            mock_disc.side_effect = AdapterCancelledError("Signal received")
            exit_code = run_adapter(request, self.emitter)

        self.assertEqual(exit_code, 4)
        errors = self.get_emitted_errors()
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0]["code"], "CANCELLED")

        checkpoints = self.get_emitted_checkpoints()
        self.assertFalse(checkpoints[0]["canAdvanceCursor"])

    def test_timeout_returns_exit_code_4(self):
        """Tests that timeout returns exit code 4 and emits TIMEOUT error frame."""
        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="check_new",
            run_id="run-timeout",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            timeout_sec=0,
        )

        with patch("crawlers.adapters.youmind.discover_sitemaps") as mock_disc:
            mock_disc.side_effect = AdapterTimeoutError("Exceeded deadline")
            exit_code = run_adapter(request, self.emitter)

        self.assertEqual(exit_code, 4)
        errors = self.get_emitted_errors()
        self.assertEqual(len(errors), 1)
        self.assertEqual(errors[0]["code"], "TIMEOUT")

        checkpoints = self.get_emitted_checkpoints()
        self.assertFalse(checkpoints[0]["canAdvanceCursor"])


# ---------------------------------------------------------------------------
# 8. Legacy Import Mode Tests
# ---------------------------------------------------------------------------

class TestLegacyImportMode(BaseEmitterCaptureTest):

    def setUp(self):
        super().setUp()
        self.test_dir = tempfile.mkdtemp(prefix="youmind_legacy_test_")

    def tearDown(self):
        shutil.rmtree(self.test_dir, ignore_errors=True)

    def test_legacy_import_processes_items_and_maps_models(self):
        """Tests that legacy_import transforms all_prompts.json into valid AdapterItems."""
        data_dir = os.path.join(self.test_dir, "data")
        os.makedirs(data_dir, exist_ok=True)

        sample_records = [
            {
                "id": "ym_000001",
                "title": "Acrylic Hand Painted Poster Design",
                "original_title": "Acrylic Hand Painted Poster Design",
                "title_generated": False,
                "slug": "acrylic-poster-design-12345",
                "prompt_type": "image",
                "category": "Collection",
                "ai_model": "GPT Image 2",
                "prompt_text": "Draw an artistic minimalist poster with acrylic colors.",
                "image_url": "/cdn-cgi/image/width=1920/https%3A%2F%2Fcms-assets.youmind.com%2Fmedia%2Fposter.jpg",
                "video_url": None,
                "source_url": "https://youmind.com/vi-VN/prompts-pack/ai-art-posters",
                "created_at": "2026-08-19T10:00:00Z",
                "scraped_at": "2026-11-10T15:22:32Z",
            },
            {
                "id": "ym_000002",
                "title": "City Time Freeze Sequence",
                "original_title": "City Time Freeze Sequence",
                "title_generated": False,
                "slug": "city-time-freeze-3124",
                "prompt_type": "video",
                "category": "Video",
                "ai_model": "Seedance 2.0",
                "prompt_text": "Cinematic short film 15 seconds, girl freezing time in neon city.",
                "image_url": None,
                "video_url": "https://video.twimg.com/ext_tw_video/999/pu/vid/720x1280/freeze.mp4",
                "source_url": "https://youmind.com/vi-VN/video-prompts/city-time-freeze-3124",
                "created_at": "2026-09-01T12:00:00Z",
                "scraped_at": "2026-11-10T16:00:00Z",
            },
        ]

        all_json_path = os.path.join(data_dir, "all_prompts.json")
        with open(all_json_path, "w", encoding="utf-8") as f:
            json.dump(sample_records, f)

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="legacy_import",
            run_id="run-legacy",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=self.test_dir,
            legacy_root=self.test_dir,
        )

        exit_code = run_adapter(request, self.emitter)
        self.assertEqual(exit_code, 0)

        items = self.get_emitted_items()
        self.assertEqual(len(items), 2)

        # Check Item 1 (Pack item with legacy manifest fallback)
        item1 = items[0]
        self.assertEqual(item1["sourceIdentity"], "pack:ai-art-posters:legacy:ym_000001")
        self.assertEqual(item1["identityKind"], "legacy_fallback")
        self.assertEqual(item1["identityReviewStatus"], "needs_review")
        self.assertEqual(item1["normalizedModel"], "gpt-image-2")
        self.assertEqual(item1["normalizedType"], "image")
        self.assertEqual(len(item1["media"]), 1)
        self.assertEqual(item1["media"][0]["role"], "image")
        self.assertEqual(item1["media"][0]["cdnOriginalUrl"], "https://cms-assets.youmind.com/media/poster.jpg")

        # Verify contentHash matches deterministic algorithm
        expected_hash1 = compute_content_hash({
            "promptText": "Draw an artistic minimalist poster with acrylic colors.",
            "normalizedType": "image",
            "normalizedModel": "gpt-image-2",
            "title": "Acrylic Hand Painted Poster Design",
            "titleGenerated": False,
            "description": None,
            "language": None,
            "categories": ["Collection"],
            "tags": [],
            "sourceModels": ["GPT Image 2"],
        })
        self.assertEqual(item1["contentHash"], expected_hash1)

        # Check Item 2 (Video item with route_site_id)
        item2 = items[1]
        self.assertEqual(item2["sourceIdentity"], "video-prompt:3124")
        self.assertEqual(item2["identityKind"], "route_site_id")
        self.assertEqual(item2["identityReviewStatus"], "ok")
        self.assertEqual(item2["normalizedModel"], "seedance-2.0")
        self.assertEqual(item2["normalizedType"], "video")
        self.assertEqual(len(item2["media"]), 1)
        self.assertEqual(item2["media"][0]["role"], "video")
        self.assertEqual(
            item2["media"][0]["remoteUrl"],
            "https://video.twimg.com/ext_tw_video/999/pu/vid/720x1280/freeze.mp4",
        )

        checkpoints = self.get_emitted_checkpoints()
        self.assertTrue(checkpoints[0]["canAdvanceCursor"])


# ---------------------------------------------------------------------------
# 9. Incremental Sync Overlap Detection Tests
# ---------------------------------------------------------------------------

class TestIncrementalSyncOverlap(BaseEmitterCaptureTest):

    def test_overlap_items_stopping_discovery(self):
        """Tests that consecutive existing items halt discovery in incremental_sync."""
        discovered_urls = [
            "https://youmind.com/prompts/new-item-1",
            "https://youmind.com/prompts/known-item-101",
            "https://youmind.com/prompts/known-item-102",
            "https://youmind.com/prompts/known-item-103",
            "https://youmind.com/prompts/unreached-item-999",
        ]

        cursor = {
            "known_ids": ["prompt:101", "prompt:102", "prompt:103"],
            "last_seen_id": "prompt:101",
        }

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="incremental_sync",
            run_id="run-inc",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            cursor=cursor,
            limits=AdapterLimits(overlap_items=2),
        )

        detail_html = """<!DOCTYPE html>
        <html>
        <head><title>New Item 1 - YouMind</title></head>
        <body>
            <h1>New Item 1</h1>
            <textarea>Prompt text for new item 1</textarea>
            <span class="badge">PROMPT HÌNH ẢNH</span>
        </body>
        </html>"""

        with patch("crawlers.adapters.youmind.discover_sitemaps") as mock_disc:
            mock_disc.return_value = discovered_urls
            with patch("crawlers.adapters.youmind.SafeHttpClient.get") as mock_get:
                mock_get.return_value = MockHttpResponse(200, detail_html)
                exit_code = run_adapter(request, self.emitter)

        self.assertEqual(exit_code, 0)
        items = self.get_emitted_items()
        # Only new-item-1 should be processed before overlap stops discovery
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["sourceIdentity"], "prompt:1")

        checkpoints = self.get_emitted_checkpoints()
        self.assertEqual(len(checkpoints), 1)
        self.assertTrue(checkpoints[0]["canAdvanceCursor"])
        self.assertEqual(checkpoints[0]["cursor"]["last_seen_id"], "prompt:1")
        self.assertIn("prompt:1", checkpoints[0]["cursor"]["known_ids"])


# ---------------------------------------------------------------------------
# 10. HTML Parsing & Media Download Tests
# ---------------------------------------------------------------------------

class TestHtmlParsingAndMedia(unittest.TestCase):

    def test_parse_youmind_page_html(self):
        """Tests parsing a detail page HTML with images and video sources."""
        html = """<!DOCTYPE html>
        <html>
        <head>
            <title>Neon Cyber City - YouMind</title>
            <meta name="description" content="Cinematic flight through futuristic neon lights.">
        </head>
        <body>
            <h1>Neon Cyber City</h1>
            <span class="badge">PROMPT VIDEO</span>
            <button data-chat-model-trigger-label="true">Seedance 2.0</button>
            <textarea>Detailed prompt text for neon cyber city</textarea>
            <div>
                <a>@futurist_creator</a>
                <div>Đã xuất bản 2026-11-10T12:00:00Z</div>
                <div>Ngôn ngữ gốc en</div>
            </div>
            <img src="/cdn-cgi/image/width=1920/https%3A%2F%2Fcms-assets.youmind.com%2Fmedia%2Fcover.jpg">
            <video src="https://video.twimg.com/ext_tw_video/123/vid/clip.mp4"></video>
        </body>
        </html>"""

        req = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="check_new",
            run_id="run-detail",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            limits=AdapterLimits(download_media=False),
        )

        item = parse_youmind_page_html(
            html_content=html,
            page_url="https://youmind.com/video-prompts/neon-cyber-city-8888",
            request=req,
        )

        self.assertEqual(item.source_identity, "video-prompt:8888")
        self.assertEqual(item.identity_kind, "route_site_id")
        self.assertEqual(item.identity_review_status, "ok")
        self.assertEqual(item.title, "Neon Cyber City")
        self.assertFalse(item.title_generated)
        self.assertEqual(item.prompt_text, "Detailed prompt text for neon cyber city")
        self.assertEqual(item.source_model, "Seedance 2.0")
        self.assertEqual(item.normalized_model, "seedance-2.0")
        self.assertEqual(item.normalized_type, "video")
        self.assertEqual(item.author, {"name": "@futurist_creator", "username": "futurist_creator"})
        self.assertEqual(item.source_created_at, "2026-11-10T12:00:00Z")

        # Check media items: 1 image + 1 video
        self.assertEqual(len(item.media), 2)
        roles = [m.role for m in item.media]
        self.assertIn("image", roles)
        self.assertIn("video", roles)

    def test_parse_youmind_pack_html(self):
        """Tests parsing a prompts-pack collection page HTML with multiple child prompts."""
        pack_html = """<!DOCTYPE html>
        <html>
        <head><title>Retro Travel Posters - YouMind</title></head>
        <body>
            <h1>Retro Travel Posters</h1>
            <div data-child-key="card-alps">
                <h2>Alps Adventure</h2>
                <textarea>Poster of snowy swiss alps in vintage style</textarea>
            </div>
            <div data-child-key="card-tokyo">
                <h2>Tokyo Night</h2>
                <textarea>Vintage travel poster of Tokyo at night</textarea>
            </div>
        </body>
        </html>"""

        req = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="check_new",
            run_id="run-pack",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            limits=AdapterLimits(download_media=False),
        )

        items = parse_youmind_pack_html(
            html_content=pack_html,
            pack_url="https://youmind.com/prompts-pack/retro-travel",
            request=req,
        )

        self.assertEqual(len(items), 2)
        self.assertEqual(items[0].source_identity, "pack:retro-travel:card-alps")
        self.assertEqual(items[0].identity_kind, "pack_child_key")
        self.assertEqual(items[0].identity_review_status, "ok")
        self.assertEqual(items[0].title, "Alps Adventure")

        self.assertEqual(items[1].source_identity, "pack:retro-travel:card-tokyo")
        self.assertEqual(items[1].identity_kind, "pack_child_key")
        self.assertEqual(items[1].identity_review_status, "ok")
        self.assertEqual(items[1].title, "Tokyo Night")


class TestCrawlModesAndReconciliation(BaseEmitterCaptureTest):

    def test_reconcile_scan_mode(self):
        """Tests reconcile_scan mode audits specified target URLs."""
        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="reconcile_scan",
            run_id="run-reconcile",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            target_urls=["https://youmind.com/prompts/test-target-1111"],
            limits=AdapterLimits(download_media=False),
        )

        html = """<!DOCTYPE html>
        <html>
        <head><title>Reconciled Item - YouMind</title></head>
        <body>
            <h1>Reconciled Item</h1>
            <textarea>Target prompt content</textarea>
        </body>
        </html>"""

        with patch("crawlers.adapters.youmind.SafeHttpClient.get") as mock_get:
            mock_get.return_value = MockHttpResponse(200, html)
            exit_code = run_adapter(request, self.emitter)

        self.assertEqual(exit_code, 0)
        items = self.get_emitted_items()
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["sourceIdentity"], "prompt:1111")
        self.assertEqual(items[0]["promptText"], "Target prompt content")

        checkpoints = self.get_emitted_checkpoints()
        self.assertEqual(len(checkpoints), 1)
        self.assertTrue(checkpoints[0]["canAdvanceCursor"])

    def test_retry_media_mode(self):
        """Tests retry_media mode with target URLs."""
        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="youmind",
            mode="retry_media",
            run_id="run-retry-media",
            batch_id="batch-001",
            lease_token="lease-001",
            staging_dir=tempfile.gettempdir(),
            target_urls=["https://youmind.com/prompts/retry-media-2222"],
            limits=AdapterLimits(download_media=False),
        )

        html = """<!DOCTYPE html>
        <html>
        <head><title>Retry Item - YouMind</title></head>
        <body>
            <h1>Retry Item</h1>
            <textarea>Content needing media retry</textarea>
            <img src="/cdn-cgi/image/width=1024/https%3A%2F%2Fcms-assets.youmind.com%2Fmedia%2Fpic.jpg">
        </body>
        </html>"""

        with patch("crawlers.adapters.youmind.SafeHttpClient.get") as mock_get:
            mock_get.return_value = MockHttpResponse(200, html)
            exit_code = run_adapter(request, self.emitter)

        self.assertEqual(exit_code, 0)
        items = self.get_emitted_items()
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["sourceIdentity"], "prompt:2222")

        checkpoints = self.get_emitted_checkpoints()
        self.assertEqual(len(checkpoints), 1)
        self.assertEqual(checkpoints[0]["phase"], "media")
        self.assertTrue(checkpoints[0]["canAdvanceCursor"])

    def test_title_branding_and_model_aliases(self):
        """Tests that clean_title removes site branding and normalize_model maps correctly."""
        self.assertEqual(clean_title("Futuristic Girl - YouMind"), "Futuristic Girl")
        self.assertEqual(clean_title("Futuristic Girl — YouMind"), "Futuristic Girl")
        self.assertEqual(clean_title("Futuristic Girl | YouMind"), "Futuristic Girl")
        self.assertEqual(clean_title("Futuristic Girl YouMind"), "Futuristic Girl")

        self.assertEqual(normalize_model("GPT Image 2"), "gpt-image-2")
        self.assertEqual(normalize_model("Seedance 2.0"), "seedance-2.0")
        self.assertEqual(normalize_model("Kling"), "kling")
        self.assertEqual(normalize_model("midjourney"), "midjourney")
        self.assertIsNone(normalize_model("Unknown Model XYZ"))


if __name__ == "__main__":
    unittest.main()
