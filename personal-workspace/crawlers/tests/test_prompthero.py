"""Unit tests for PromptHero crawler adapter (crawlers.adapters.prompthero).

Tests:
1. HTML extraction & JSON-LD parsing (main video extracted, recommendations ignored).
2. Author extraction from JSON-LD and meta tags.
3. Content hash calculation and model alias normalization.
4. Cloudflare challenge detection returning exit code 3 and emitting WAITING_FOR_USER.
5. Incremental sync with overlap items stopping discovery.
6. Limits enforcement (max_items, max_pages).
7. Legacy import mode.
8. Cancellation and timeout handling returning exit code 4.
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

from automation.browser import (
    BrowserCancelledError,
    BrowserTimeoutError,
)
from crawlers.adapters.prompthero import (
    extract_main_player_video,
    extract_prompt_hex_id,
    extract_prompt_text,
    extract_thumbnail_url,
    parse_prompt_page_html,
    resolve_title,
    run_adapter,
)
from crawlers.common.protocol import (
    PROMPT_PROTOCOL_VERSION,
    AdapterLimits,
    AdapterRequest,
    JsonlEmitter,
)


SAMPLE_PROMPTHERO_DETAIL_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>P-Video-Replace prompt: Futuristic City Flight</title>
    <meta name="description" content="P-Video-Replace p-video prompt · &quot;Cinematic drone shot flying through a futuristic neo-tokyo cityscape at night&quot; - Explore this on Prompthero!">
    <meta name="article:published_time" content="2026-11-10T00:40:02.666Z">
    <meta name="article:author" content="mobileme466">
    <meta property="og:title" content="P-Video-Replace prompt: Futuristic City Flight">
    <meta property="og:video" content="https://cdn.prompthero.com/main_player_video_03f97fd3747.mp4">
    <meta property="og:video:type" content="video/mp4">
    <meta property="og:image" content="https://cdn.prompthero.com/main_thumbnail_03f97fd3747.jpg">
    <script type="application/ld+json">
    {
        "@context": "https://schema.org",
        "@type": "VideoObject",
        "@id": "https://prompthero.com/prompt/03f97fd3747-p-video-replace-city",
        "name": "P-Video-Replace prompt: Futuristic City Flight",
        "contentUrl": "https://cdn.prompthero.com/main_player_video_03f97fd3747.mp4",
        "thumbnailUrl": "https://cdn.prompthero.com/main_thumbnail_03f97fd3747.jpg",
        "uploadDate": "2026-11-10T00:40:02.666Z",
        "author": {
            "@type": "Person",
            "@id": "mobileme466",
            "name": "mobileme466",
            "image": "https://cdn.prompthero.com/avatars/mobileme466.jpg"
        },
        "keywords": "cyberpunk, neotokyo, sci-fi, cinematic"
    }
    </script>
</head>
<body>
    <header><a href="/">PromptHero</a></header>
    <main>
        <h1>P-Video-Replace prompt: Futuristic City Flight</h1>
        <div class="player-container">
            <video controls poster="https://cdn.prompthero.com/main_thumbnail_03f97fd3747.jpg">
                <source src="https://cdn.prompthero.com/main_player_video_03f97fd3747.mp4" type="video/mp4">
            </video>
        </div>

        <div>
            <h2>Prompt</h2>
            <div class="bg-muted/50 rounded-lg px-4 py-3">
                <span>Cinematic drone shot flying through a futuristic neo-tokyo cityscape at night</span>
            </div>
        </div>

        <div>
            <div>Model used: P-Video-Replace</div>
        </div>

        <!-- RECOMMENDATIONS SECTION WITH CONTAMINATING VIDEOS -->
        <section class="recommendations grid-cols-3">
            <h2>Related prompts & More by @mobileme466</h2>
            <div class="card">
                <a href="/prompt/badrec001-other-video">
                    <video src="https://cdn.prompthero.com/recommendation_video_badrec001.mp4"></video>
                </a>
            </div>
            <div class="card">
                <a href="/prompt/badrec002-another-video">
                    <video src="https://cdn.prompthero.com/recommendation_video_badrec002.mp4"></video>
                </a>
            </div>
        </section>
    </main>
</body>
</html>
"""


SAMPLE_PROMPTHERO_IMAGE_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
    <title>Midjourney prompt: Enchanted Forest Sanctuary</title>
    <meta name="description" content="Midjourney prompt · &quot;An enchanted ancient forest with glowing bioluminescent mushrooms and spirits&quot; - Explore this on Prompthero!">
    <meta name="article:published_time" content="2026-11-09T18:20:00.000Z">
    <meta property="og:image" content="https://img.prompthero.com/forest_image_thumb.png">
    <script type="application/ld+json">
    {
        "@context": "https://schema.org",
        "@type": "ImageObject",
        "name": "Midjourney prompt: Enchanted Forest Sanctuary",
        "thumbnailUrl": "https://img.prompthero.com/forest_image_thumb.png",
        "uploadDate": "2026-11-09T18:20:00.000Z",
        "author": {
            "@type": "Person",
            "name": "nature_artist",
            "@id": "nature_artist"
        }
    }
    </script>
</head>
<body>
    <h1>Midjourney prompt: Enchanted Forest Sanctuary</h1>
    <div class="bg-muted/50">
        <span>An enchanted ancient forest with glowing bioluminescent mushrooms and spirits</span>
    </div>
    <div>Model used: Midjourney</div>
</body>
</html>
"""


class TestPromptHeroExtraction(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp(prefix="prompthero_test_")
        self.request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="incremental_sync",
            run_id="run-test-01",
            batch_id="batch-01",
            lease_token="lease-123",
            staging_dir=self.tmp_dir,
            limits=AdapterLimits(download_media=False),
        )

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def test_extract_video_prompt_ignores_recommendations(self):
        url = "https://prompthero.com/prompt/03f97fd3747-p-video-replace-city"
        item = parse_prompt_page_html(
            html_content=SAMPLE_PROMPTHERO_DETAIL_HTML,
            page_url=url,
            hex_id="03f97fd3747",
            request=self.request,
            media_client=None,
        )

        self.assertEqual(item.source_identity, "ph_03f97fd3747")
        self.assertEqual(item.canonical_url, "https://prompthero.com/prompt/03f97fd3747")
        self.assertEqual(item.identity_kind, "site_id")
        self.assertEqual(item.identity_review_status, "ok")
        self.assertEqual(item.source_type, "video")
        self.assertEqual(item.normalized_type, "video")
        self.assertEqual(item.normalized_model, "p-video-replace")
        self.assertEqual(item.content_status, "valid")

        # Author checks
        self.assertIsNotNone(item.author)
        self.assertEqual(item.author["username"], "mobileme466")
        self.assertEqual(item.author["name"], "mobileme466")
        self.assertEqual(item.author["profileUrl"], "https://prompthero.com/@mobileme466")
        self.assertEqual(item.author["avatarUrl"], "https://cdn.prompthero.com/avatars/mobileme466.jpg")

        # Main player video vs recommendations
        # Must have exactly 1 video item and 1 thumbnail item
        video_items = [m for m in item.media if m.role == "video"]
        self.assertEqual(len(video_items), 1)
        self.assertEqual(
            video_items[0].remote_url,
            "https://cdn.prompthero.com/main_player_video_03f97fd3747.mp4",
        )

        # Check NO contaminating recommendation videos exist
        for m in item.media:
            self.assertNotIn("badrec001", m.remote_url)
            self.assertNotIn("badrec002", m.remote_url)

        # Thumbnail check
        thumb_items = [m for m in item.media if m.role == "thumbnail"]
        self.assertEqual(len(thumb_items), 1)
        self.assertEqual(
            thumb_items[0].remote_url,
            "https://cdn.prompthero.com/main_thumbnail_03f97fd3747.jpg",
        )

        # Content hash
        self.assertEqual(len(item.content_hash), 64)
        self.assertEqual(item.source_created_at, "2026-11-10T00:40:02Z")

    def test_extract_image_prompt(self):
        url = "https://prompthero.com/prompt/11223344556-midjourney-forest"
        item = parse_prompt_page_html(
            html_content=SAMPLE_PROMPTHERO_IMAGE_HTML,
            page_url=url,
            hex_id="11223344556",
            request=self.request,
            media_client=None,
        )

        self.assertEqual(item.source_identity, "ph_11223344556")
        self.assertEqual(item.normalized_type, "image")
        self.assertEqual(item.normalized_model, "midjourney")
        self.assertEqual(len(item.media), 1)
        self.assertEqual(item.media[0].role, "thumbnail")
        self.assertEqual(item.media[0].remote_url, "https://img.prompthero.com/forest_image_thumb.png")
        self.assertEqual(len(item.content_hash), 64)

    def test_title_resolution_and_boolean_flag(self):
        # Raw title with standard prefix
        title, is_gen = resolve_title(
            raw_title="Video prompt: Beautiful Sunset Over Mountain Lake",
            prompt_text="A beautiful sunset glowing over a calm mountain lake in 8k",
            model_name="Luma",
        )
        self.assertIsInstance(is_gen, bool)

        # Generic title triggers generation
        title_gen, is_gen2 = resolve_title(
            raw_title="untitled",
            prompt_text="A sleek red sports car accelerating down a neon highway",
            model_name="Kling",
        )
        self.assertTrue(is_gen2)
        self.assertIn("Car", title_gen)


class TestPromptHeroCloudflareDetection(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp(prefix="prompthero_cf_test_")
        self.stream = io.StringIO()
        self.emitter = JsonlEmitter(source="prompthero", run_id="run-cf-test", stream=self.stream)
        self.request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="check_new",
            run_id="run-cf-test",
            batch_id="batch-01",
            lease_token="lease-cf",
            staging_dir=self.tmp_dir,
            target_urls=["https://prompthero.com/prompt/03f97fd3747"],
        )

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    @patch("crawlers.adapters.prompthero.launch_browser_session")
    def test_cloudflare_403_returns_exit_code_3(self, mock_launch):
        self.request.browser_profile_dir = os.path.join(self.tmp_dir, "browser-profile")
        mock_page = MagicMock()
        mock_resp = MagicMock()
        mock_resp.status = 403
        mock_page.goto.return_value = mock_resp
        mock_page.title.return_value = "Just a moment..."

        mock_session = MagicMock()
        mock_session.new_page.return_value = mock_page
        mock_session.check_page_challenge.return_value = True
        mock_launch.return_value.__enter__.return_value = mock_session

        exit_code = run_adapter(self.request, self.emitter)

        self.assertTrue(mock_launch.call_args.kwargs["headless"])
        self.assertEqual(mock_launch.call_args.kwargs["profile_dir"], self.request.browser_profile_dir)

        self.assertEqual(exit_code, 3)

        # Verify error frame
        output_lines = [json.loads(line) for line in self.stream.getvalue().strip().split("\n") if line]
        error_frames = [f for f in output_lines if f.get("type") == "error"]
        self.assertEqual(len(error_frames), 1)
        err = error_frames[0]
        self.assertEqual(err["code"], "WAITING_FOR_USER")
        self.assertTrue(err["requiresUserAction"])
        self.assertEqual(err["httpStatus"], 403)

    @patch("crawlers.adapters.prompthero.launch_browser_session")
    def test_cloudflare_turnstile_iframe_returns_exit_code_3(self, mock_launch):
        mock_page = MagicMock()
        mock_resp = MagicMock()
        mock_resp.status = 200
        mock_page.goto.return_value = mock_resp
        mock_page.title.return_value = "Verify you are human"
        mock_page.content.return_value = "<html><iframe src='https://challenges.cloudflare.com/turnstile/v0'></iframe></html>"

        mock_session = MagicMock()
        mock_session.new_page.return_value = mock_page
        mock_session.check_page_challenge.return_value = True
        mock_launch.return_value.__enter__.return_value = mock_session

        exit_code = run_adapter(self.request, self.emitter)
        self.assertEqual(exit_code, 3)


class TestPromptHeroIncrementalOverlap(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp(prefix="prompthero_overlap_test_")
        self.stream = io.StringIO()
        self.emitter = JsonlEmitter(source="prompthero", run_id="run-overlap-test", stream=self.stream)

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    @patch("crawlers.adapters.prompthero.launch_browser_session")
    def test_overlap_items_stopping_discovery(self, mock_launch):
        # 5 items on page: 2 new items, then 3 previously known items
        candidate_hrefs = [
            "/prompt/aa0011-new-item-1",
            "/prompt/bb0022-new-item-2",
            "/prompt/cc0033-known-item-3",
            "/prompt/dd0044-known-item-4",
            "/prompt/ee0055-known-item-5",
        ]

        def make_mock_link(href):
            mock_a = MagicMock()
            mock_a.get_attribute.return_value = href
            return mock_a

        mock_discovery_page = MagicMock()
        mock_resp = MagicMock()
        mock_resp.status = 200
        mock_discovery_page.goto.return_value = mock_resp
        mock_discovery_page.title.return_value = "PromptHero AI Videos"
        mock_discovery_page.content.return_value = "<html><body>Listing</body></html>"
        mock_discovery_page.query_selector_all.return_value = [make_mock_link(h) for h in candidate_hrefs]

        mock_detail_page = MagicMock()
        mock_detail_page.goto.return_value = mock_resp
        mock_detail_page.title.return_value = "Video prompt: Neo Scene"
        mock_detail_page.content.return_value = SAMPLE_PROMPTHERO_DETAIL_HTML

        mock_session = MagicMock()
        # First page call is for discovery, second is for detail crawling
        mock_session.new_page.side_effect = [mock_discovery_page, mock_detail_page]
        mock_session.check_page_challenge.return_value = False
        mock_launch.return_value.__enter__.return_value = mock_session

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="incremental_sync",
            run_id="run-overlap-test",
            batch_id="batch-01",
            lease_token="lease-overlap",
            staging_dir=self.tmp_dir,
            cursor={
                "known_ids": ["ph_cc0033", "ph_dd0044", "ph_ee0055"],
                "last_seen_id": "ph_cc0033",
            },
            limits=AdapterLimits(max_pages=2, overlap_items=2, download_media=False),
        )

        exit_code = run_adapter(request, self.emitter)
        self.assertEqual(exit_code, 0)

        # Parse emitted JSONL lines
        lines = [json.loads(line) for line in self.stream.getvalue().strip().split("\n") if line]
        item_frames = [f for f in lines if f.get("type") == "item"]
        checkpoint_frames = [f for f in lines if f.get("type") == "checkpoint"]

        # Only 2 new items should have been processed because overlap threshold was 2!
        self.assertEqual(len(item_frames), 2)
        emitted_ids = [f["item"]["sourceIdentity"] for f in item_frames]
        self.assertIn("ph_aa0011", emitted_ids)
        self.assertIn("ph_bb0022", emitted_ids)
        self.assertNotIn("ph_cc0033", emitted_ids)

        # Checkpoint advanced
        self.assertTrue(len(checkpoint_frames) > 0)
        final_checkpoint = checkpoint_frames[-1]
        self.assertTrue(final_checkpoint["canAdvanceCursor"])
        self.assertIn("ph_aa0011", final_checkpoint["cursor"]["known_ids"])

    @patch("crawlers.adapters.prompthero.launch_browser_session")
    def test_max_items_limit_enforced(self, mock_launch):
        candidate_hrefs = [
            "/prompt/aa1111-item-1",
            "/prompt/bb2222-item-2",
            "/prompt/cc3333-item-3",
        ]

        def make_mock_link(href):
            mock_a = MagicMock()
            mock_a.get_attribute.return_value = href
            return mock_a

        mock_discovery_page = MagicMock()
        mock_resp = MagicMock()
        mock_resp.status = 200
        mock_discovery_page.goto.return_value = mock_resp
        mock_discovery_page.title.return_value = "Listing"
        mock_discovery_page.content.return_value = "<html>Listing</html>"
        mock_discovery_page.query_selector_all.return_value = [make_mock_link(h) for h in candidate_hrefs]

        mock_detail_page = MagicMock()
        mock_detail_page.goto.return_value = mock_resp
        mock_detail_page.title.return_value = "Detail"
        mock_detail_page.content.return_value = SAMPLE_PROMPTHERO_DETAIL_HTML

        mock_session = MagicMock()
        mock_session.new_page.side_effect = [mock_discovery_page, mock_detail_page]
        mock_session.check_page_challenge.return_value = False
        mock_launch.return_value.__enter__.return_value = mock_session

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="check_new",
            run_id="run-max-items-test",
            batch_id="batch-01",
            lease_token="lease-max",
            staging_dir=self.tmp_dir,
            limits=AdapterLimits(max_items=1, download_media=False),
        )

        exit_code = run_adapter(request, self.emitter)
        self.assertEqual(exit_code, 0)

        lines = [json.loads(line) for line in self.stream.getvalue().strip().split("\n") if line]
        item_frames = [f for f in lines if f.get("type") == "item"]
        self.assertEqual(len(item_frames), 1)


class TestPromptHeroLegacyImportAndSignals(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp(prefix="prompthero_legacy_test_")
        self.legacy_root = os.path.join(self.tmp_dir, "legacy_repo")
        os.makedirs(self.legacy_root, exist_ok=True)
        self.stream = io.StringIO()
        self.emitter = JsonlEmitter(source="prompthero", run_id="run-legacy-test", stream=self.stream)

    def tearDown(self):
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def test_legacy_import_from_all_prompts_json(self):
        all_prompts_path = os.path.join(self.legacy_root, "all_prompts.json")
        sample_legacy_records = [
            {
                "id": "ph_leg001",
                "title": "Legacy Cyberpunk Scene",
                "title_generated": False,
                "prompt_text": "A futuristic city in neon rain",
                "model": "Kling",
                "source_url": "https://prompthero.com/prompt/leg001-cyberpunk",
                "video_urls": ["https://cdn.prompthero.com/leg001.mp4"],
                "thumbnail_url": "https://cdn.prompthero.com/leg001.jpg",
                "created_at": "2026-10-01T12:00:00Z",
                "tags": ["cyberpunk", "neon"],
            }
        ]
        with open(all_prompts_path, "w", encoding="utf-8") as f:
            json.dump(sample_legacy_records, f)

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="legacy_import",
            run_id="run-legacy-test",
            batch_id="batch-01",
            lease_token="lease-leg",
            staging_dir=os.path.join(self.tmp_dir, "staging"),
            legacy_root=self.legacy_root,
            limits=AdapterLimits(download_media=False),
        )

        exit_code = run_adapter(request, self.emitter)
        self.assertEqual(exit_code, 0)

        lines = [json.loads(line) for line in self.stream.getvalue().strip().split("\n") if line]
        item_frames = [f for f in lines if f.get("type") == "item"]
        self.assertEqual(len(item_frames), 1)
        it = item_frames[0]["item"]
        self.assertEqual(it["sourceIdentity"], "ph_leg001")
        self.assertEqual(it["canonicalUrl"], "https://prompthero.com/prompt/leg001")
        self.assertEqual(it["normalizedModel"], "kling")
        self.assertEqual(len(it["media"]), 2)  # 1 video, 1 thumb
        self.assertEqual(len(it["contentHash"]), 64)

    @patch("crawlers.adapters.prompthero.launch_browser_session")
    def test_cancellation_returns_exit_code_4(self, mock_launch):
        mock_launch.side_effect = BrowserCancelledError("Browser cancelled by signal")

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="check_new",
            run_id="run-cancel-test",
            batch_id="batch-01",
            lease_token="lease-cancel",
            staging_dir=os.path.join(self.tmp_dir, "staging"),
        )

        exit_code = run_adapter(request, self.emitter)
        self.assertEqual(exit_code, 4)

        lines = [json.loads(line) for line in self.stream.getvalue().strip().split("\n") if line]
        error_frames = [f for f in lines if f.get("type") == "error"]
        self.assertEqual(len(error_frames), 1)
        self.assertEqual(error_frames[0]["code"], "CANCELLED")

    @patch("crawlers.adapters.prompthero.launch_browser_session")
    def test_timeout_returns_exit_code_4(self, mock_launch):
        mock_launch.side_effect = BrowserTimeoutError("Automation deadline exceeded")

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="check_new",
            run_id="run-timeout-test",
            batch_id="batch-01",
            lease_token="lease-timeout",
            staging_dir=os.path.join(self.tmp_dir, "staging"),
        )

        exit_code = run_adapter(request, self.emitter)
        self.assertEqual(exit_code, 4)

        lines = [json.loads(line) for line in self.stream.getvalue().strip().split("\n") if line]
        error_frames = [f for f in lines if f.get("type") == "error"]
        self.assertEqual(len(error_frames), 1)
        self.assertEqual(error_frames[0]["code"], "TIMEOUT")

    @patch("crawlers.adapters.prompthero.launch_browser_session")
    def test_slow_navigation_aborts_with_timeout_exit_code_4_and_cursor_false(self, mock_launch):
        mock_page = MagicMock()
        mock_session = MagicMock()
        mock_session.new_page.return_value = mock_page
        mock_session.check_page_challenge.return_value = False

        # When session.goto is called, simulate navigation deadline exceeded
        mock_session.goto.side_effect = BrowserTimeoutError("Navigation deadline exceeded (budget: 1s)")
        mock_launch.return_value.__enter__.return_value = mock_session

        request = AdapterRequest(
            protocol_version=PROMPT_PROTOCOL_VERSION,
            source="prompthero",
            mode="check_new",
            run_id="run-slow-nav-test",
            batch_id="batch-01",
            lease_token="lease-slow-nav",
            staging_dir=os.path.join(self.tmp_dir, "staging"),
            timeout_sec=1,
        )

        exit_code = run_adapter(request, self.emitter)
        self.assertEqual(exit_code, 4)

        lines = [json.loads(line) for line in self.stream.getvalue().strip().split("\n") if line]
        error_frames = [f for f in lines if f.get("type") == "error"]
        self.assertEqual(len(error_frames), 1)
        self.assertEqual(error_frames[0]["code"], "TIMEOUT")

        checkpoint_frames = [f for f in lines if f.get("type") == "checkpoint"]
        self.assertTrue(len(checkpoint_frames) > 0)
        self.assertFalse(checkpoint_frames[-1]["canAdvanceCursor"])


if __name__ == "__main__":
    unittest.main()
