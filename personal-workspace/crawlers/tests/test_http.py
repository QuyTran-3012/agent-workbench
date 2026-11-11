"""Tests for HTTP client, SSRF protection, redirect verification, and staged media downloads."""

import hashlib
import io
import os
import shutil
import tempfile
import unittest
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch

import cv2
import numpy as np
from PIL import Image
import requests

from crawlers.common.http import (
    DownloadError,
    HttpSecurityError,
    MediaValidationError,
    SafeHttpClient,
    download_media_to_staging,
    is_private_ip,
    verify_media_structure,
    verify_url_safety,
)


def _make_valid_png_bytes(width: int = 16, height: int = 16, color: str = "red") -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (width, height), color=color)
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_valid_jpeg_bytes(width: int = 16, height: int = 16, color: str = "blue") -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (width, height), color=color)
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _make_valid_webp_bytes(width: int = 16, height: int = 16, color: str = "green") -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (width, height), color=color)
    img.save(buf, format="WEBP")
    return buf.getvalue()


def _make_valid_gif_bytes(width: int = 16, height: int = 16, color: str = "yellow") -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (width, height), color=color)
    img.save(buf, format="GIF")
    return buf.getvalue()


def _make_valid_mp4_bytes(width: int = 16, height: int = 16) -> bytes:
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as f:
        tmp_name = f.name
    try:
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        out = cv2.VideoWriter(tmp_name, fourcc, 10.0, (width, height))
        for _ in range(3):
            out.write(np.zeros((height, width, 3), dtype=np.uint8))
        out.release()
        with open(tmp_name, "rb") as f:
            return f.read()
    finally:
        if os.path.exists(tmp_name):
            try:
                os.remove(tmp_name)
            except OSError:
                pass


VALID_PNG = _make_valid_png_bytes()
VALID_JPEG = _make_valid_jpeg_bytes()
VALID_WEBP = _make_valid_webp_bytes()
VALID_GIF = _make_valid_gif_bytes()
VALID_MP4 = _make_valid_mp4_bytes()


class MockStreamResponse:
    """Mock requests.Response for SafeHttpClient and streaming downloads."""

    def __init__(
        self,
        status_code: int = 200,
        content: bytes = b"",
        headers: Optional[Dict[str, str]] = None,
        is_redirect: bool = False,
        chunks: Optional[List[bytes]] = None,
    ):
        self.status_code = status_code
        self.content = content
        self.headers = headers or {}
        self.is_redirect = is_redirect or (status_code in (301, 302, 303, 307, 308))
        self.chunks = chunks

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")

    def iter_content(self, chunk_size: int = 65536):
        if self.chunks is not None:
            for c in self.chunks:
                yield c
        else:
            yield self.content

    def close(self) -> None:
        pass

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        pass


class TestHttpSafety(unittest.TestCase):
    def test_verify_url_safety_ssrf(self):
        allowed = {"images.meigen.ai"}

        # HTTP rejected
        with self.assertRaises(HttpSecurityError) as ctx:
            verify_url_safety("http://images.meigen.ai/pic.jpg", allowed)
        self.assertIn("scheme", str(ctx.exception).lower())
        self.assertIn("SSRF_BLOCKED", str(ctx.exception))

        # Disallowed host rejected
        with self.assertRaises(HttpSecurityError) as ctx:
            verify_url_safety("https://malicious.com/pic.jpg", allowed)
        self.assertIn("not in allowlist", str(ctx.exception).lower())
        self.assertIn("UNAUTHORIZED_HOST", str(ctx.exception))

        # SSRF: allowed domain resolving to private IP
        with self.assertRaises(HttpSecurityError) as ctx:
            verify_url_safety(
                "https://images.meigen.ai/pic.jpg",
                allowed,
                dns_resolver=lambda host: ["192.168.1.50"],
            )
        self.assertIn("ssrf", str(ctx.exception).lower())
        self.assertIn("SSRF_BLOCKED", str(ctx.exception))

        # Direct private IP rejected
        with self.assertRaises(HttpSecurityError) as ctx:
            verify_url_safety("https://127.0.0.1/pic.jpg", allowed)
        self.assertIn("SSRF_BLOCKED", str(ctx.exception))

        # Cloud metadata IP (169.254.169.254) rejected
        with self.assertRaises(HttpSecurityError) as ctx:
            verify_url_safety("https://169.254.169.254/latest/meta-data", allowed)
        self.assertIn("SSRF_BLOCKED", str(ctx.exception))

        # Valid public IP
        try:
            verify_url_safety(
                "https://images.meigen.ai/pic.jpg",
                allowed,
                dns_resolver=lambda host: ["104.21.2.3"],
            )
        except HttpSecurityError:
            self.fail("Valid HTTPS URL with public IP should pass")

    def test_client_redirect_to_unlisted_host_blocked(self):
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai"},
            dns_resolver=lambda host: ["104.21.2.3"] if host == "images.meigen.ai" else ["104.21.2.4"],
        )

        mock_resp_redirect = MockStreamResponse(
            status_code=302,
            headers={"Location": "https://evil.internal/secret"},
        )

        with patch.object(client.session, "request", return_value=mock_resp_redirect):
            with self.assertRaises(HttpSecurityError) as ctx:
                client.get("https://images.meigen.ai/pic.jpg")
            self.assertIn("not in allowlist", str(ctx.exception).lower())
            self.assertIn("UNAUTHORIZED_REDIRECT_HOST", str(ctx.exception))
            self.assertIsInstance(ctx.exception, ValueError)
            self.assertIsInstance(ctx.exception, ConnectionError)

    def test_client_redirect_to_loopback_ip_blocked(self):
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai", "127.0.0.1"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        mock_resp_redirect = MockStreamResponse(
            status_code=302,
            headers={"Location": "https://127.0.0.1/admin"},
        )

        with patch.object(client.session, "request", return_value=mock_resp_redirect):
            with self.assertRaises(HttpSecurityError) as ctx:
                client.get("https://images.meigen.ai/pic.jpg")
            self.assertIn("SSRF_BLOCKED", str(ctx.exception))
            self.assertIsInstance(ctx.exception, ValueError)
            self.assertIsInstance(ctx.exception, ConnectionError)

    def test_client_redirect_to_metadata_ip_blocked(self):
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai", "169.254.169.254"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        mock_resp_redirect = MockStreamResponse(
            status_code=302,
            headers={"Location": "https://169.254.169.254/latest/meta-data"},
        )

        with patch.object(client.session, "request", return_value=mock_resp_redirect):
            with self.assertRaises(HttpSecurityError) as ctx:
                client.get("https://images.meigen.ai/pic.jpg")
            self.assertIn("SSRF_BLOCKED", str(ctx.exception))
            self.assertIsInstance(ctx.exception, ValueError)

    def test_client_redirect_dns_rebinding_ssrf_blocked(self):
        # Allowed host on redirect, but DNS resolves to private IP
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai", "internal-cdn.meigen.ai"},
            dns_resolver=lambda host: ["104.21.2.3"] if host == "images.meigen.ai" else ["127.0.0.1"],
        )

        mock_resp_redirect = MockStreamResponse(
            status_code=302,
            headers={"Location": "https://internal-cdn.meigen.ai/private.jpg"},
        )

        with patch.object(client.session, "request", return_value=mock_resp_redirect):
            with self.assertRaises(HttpSecurityError) as ctx:
                client.get("https://images.meigen.ai/pic.jpg")
            self.assertIn("SSRF_BLOCKED", str(ctx.exception))
            self.assertIn("127.0.0.1", str(ctx.exception))

    def test_client_redirect_to_insecure_scheme_blocked(self):
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        mock_resp_redirect = MockStreamResponse(
            status_code=302,
            headers={"Location": "http://images.meigen.ai/insecure.jpg"},
        )

        with patch.object(client.session, "request", return_value=mock_resp_redirect):
            with self.assertRaises(HttpSecurityError) as ctx:
                client.get("https://images.meigen.ai/pic.jpg")
            self.assertIn("SSRF_BLOCKED", str(ctx.exception))
            self.assertIn("Disallowed redirect scheme", str(ctx.exception))

    def test_client_max_redirects_exceeded(self):
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai"},
            dns_resolver=lambda host: ["104.21.2.3"],
            max_redirects=3,
        )

        mock_resp = MockStreamResponse(
            status_code=302,
            headers={"Location": "https://images.meigen.ai/next.jpg"},
        )

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(HttpSecurityError) as ctx:
                client.get("https://images.meigen.ai/start.jpg")
            self.assertIn("Too many redirects", str(ctx.exception))


class TestStagedMediaDownload(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_staged_media_")

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def _make_client(self):
        return SafeHttpClient(
            allowed_hosts={"images.meigen.ai", "cdn.meigen.ai"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

    def test_valid_jpeg_download_and_sha256(self):
        client = self._make_client()
        jpeg_payload = VALID_JPEG
        mock_resp = MockStreamResponse(200, content=jpeg_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            rel_path, bytes_count, sha256_hex = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/photo.jpg",
                staging_dir=self.temp_dir,
                staged_relative_path="media/photo.jpg",
                expected_mime="image/jpeg",
            )

        self.assertEqual(rel_path, "media/photo.jpg")
        self.assertEqual(bytes_count, len(jpeg_payload))
        expected_sha = hashlib.sha256(jpeg_payload).hexdigest().lower()
        self.assertEqual(sha256_hex, expected_sha)

        dest_file = os.path.join(self.temp_dir, "media", "photo.jpg")
        self.assertTrue(os.path.exists(dest_file))
        with open(dest_file, "rb") as f:
            self.assertEqual(f.read(), jpeg_payload)

        # Check no .part files left
        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_valid_png_download(self):
        client = self._make_client()
        png_payload = VALID_PNG
        mock_resp = MockStreamResponse(200, content=png_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            rel_path, bytes_count, sha256_hex = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/logo.png",
                staging_dir=self.temp_dir,
                staged_relative_path="media/logo.png",
                expected_mime="image/png",
            )

        self.assertEqual(bytes_count, len(png_payload))
        self.assertEqual(sha256_hex, hashlib.sha256(png_payload).hexdigest().lower())
        dest_file = os.path.join(self.temp_dir, "media", "logo.png")
        self.assertTrue(os.path.exists(dest_file))

    def test_valid_webp_download(self):
        client = self._make_client()
        webp_payload = VALID_WEBP
        mock_resp = MockStreamResponse(200, content=webp_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            rel_path, bytes_count, sha256_hex = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/image.webp",
                staging_dir=self.temp_dir,
                staged_relative_path="media/image.webp",
                expected_mime="image/webp",
            )

        self.assertEqual(bytes_count, len(webp_payload))
        self.assertEqual(sha256_hex, hashlib.sha256(webp_payload).hexdigest().lower())

    def test_valid_gif_download(self):
        client = self._make_client()
        gif_payload = VALID_GIF
        mock_resp = MockStreamResponse(200, content=gif_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            rel_path, bytes_count, sha256_hex = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/anim.gif",
                staging_dir=self.temp_dir,
                staged_relative_path="media/anim.gif",
                expected_mime="image/gif",
            )

        self.assertEqual(bytes_count, len(gif_payload))
        self.assertEqual(sha256_hex, hashlib.sha256(gif_payload).hexdigest().lower())

    def test_valid_mp4_video_download(self):
        client = self._make_client()
        mp4_payload = VALID_MP4
        mock_resp = MockStreamResponse(200, content=mp4_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            rel_path, bytes_count, sha256_hex = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/clip.mp4",
                staging_dir=self.temp_dir,
                staged_relative_path="media/clip.mp4",
                expected_mime="video/mp4",
            )

        self.assertEqual(bytes_count, len(mp4_payload))
        self.assertEqual(sha256_hex, hashlib.sha256(mp4_payload).hexdigest().lower())

    def test_html_doctype_disguised_as_image_rejected(self):
        client = self._make_client()
        html_payload = b"<!DOCTYPE html><html><head><title>404 Not Found</title></head><body><h1>Error</h1></body></html>"
        mock_resp = MockStreamResponse(200, content=html_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(MediaValidationError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/fake.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/fake.jpg",
                )

        self.assertIn("CORRUPT_OR_UNSUPPORTED_MEDIA", str(ctx.exception))
        self.assertEqual(ctx.exception.status, "failed")
        # Ensure dest does not exist and no .part remains
        dest_file = os.path.join(self.temp_dir, "media", "fake.jpg")
        self.assertFalse(os.path.exists(dest_file))
        media_dir = os.path.join(self.temp_dir, "media")
        if os.path.exists(media_dir):
            part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
            self.assertEqual(part_files, [])

    def test_html_tag_disguised_as_video_rejected(self):
        client = self._make_client()
        html_payload = b"<html lang=\"en\"><body><h1>Access Denied</h1></body></html>"
        mock_resp = MockStreamResponse(200, content=html_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(MediaValidationError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/video.mp4",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/video.mp4",
                    expected_mime="video/mp4",
                )

        self.assertIn("CORRUPT_OR_UNSUPPORTED_MEDIA", str(ctx.exception))
        self.assertEqual(ctx.exception.status, "failed")

    def test_error_json_disguised_as_image_rejected(self):
        client = self._make_client()
        json_payload = b'{"error": "Forbidden", "message": "Access Denied", "status": 403}'
        mock_resp = MockStreamResponse(200, content=json_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(MediaValidationError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/error.png",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/error.png",
                )

        self.assertIn("CORRUPT_OR_UNSUPPORTED_MEDIA", str(ctx.exception))

    def test_plain_text_rejected(self):
        client = self._make_client()
        plain_text = b"Plain text payload pretending to be image"
        mock_resp = MockStreamResponse(200, content=plain_text)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(MediaValidationError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/text.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/text.jpg",
                )

        self.assertIn("CORRUPT_OR_UNSUPPORTED_MEDIA", str(ctx.exception))

    def test_interrupted_download_cleans_up_part_and_fails_safely(self):
        client = self._make_client()
        valid_header = VALID_JPEG[:512]

        def failing_chunks():
            yield valid_header
            # Interruption during mid-stream
            raise requests.exceptions.ChunkedEncodingError("Connection broken mid-stream")

        mock_resp = MockStreamResponse(
            status_code=200,
            chunks=failing_chunks(),
        )

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(requests.exceptions.ChunkedEncodingError):
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/interrupted.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/interrupted.jpg",
                )

        dest_file = os.path.join(self.temp_dir, "media", "interrupted.jpg")
        self.assertFalse(os.path.exists(dest_file))
        media_dir = os.path.join(self.temp_dir, "media")
        if os.path.exists(media_dir):
            part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
            self.assertEqual(part_files, [])

    def test_atomic_replacement_without_deleting_target_beforehand(self):
        client = self._make_client()
        dest_rel = "media/replace_me.jpg"
        dest_abs = os.path.join(self.temp_dir, "media", "replace_me.jpg")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        old_data = b"PREVIOUS_LEGACY_IMAGE_DATA_12345"
        with open(dest_abs, "wb") as f:
            f.write(old_data)

        new_data = VALID_JPEG
        mock_resp = MockStreamResponse(200, content=new_data)

        real_remove = os.remove
        removed_paths = []

        def spy_remove(path):
            removed_paths.append(os.path.abspath(path))
            return real_remove(path)

        with patch("os.remove", side_effect=spy_remove), patch.object(client.session, "request", return_value=mock_resp):
            download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/replace_me.jpg",
                staging_dir=self.temp_dir,
                staged_relative_path=dest_rel,
            )

        # Ensure target file was NEVER deleted beforehand
        self.assertNotIn(os.path.abspath(dest_abs), removed_paths)

        # Ensure target now contains the new content
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), new_data)

    def test_download_streaming_redirect_hop_to_private_ip_blocked(self):
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai", "127.0.0.1"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        mock_redirect = MockStreamResponse(
            status_code=302,
            headers={"Location": "https://127.0.0.1/leaked_media.jpg"},
        )

        with patch.object(client.session, "request", return_value=mock_redirect):
            with self.assertRaises(HttpSecurityError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/initial.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/blocked.jpg",
                )

        self.assertIn("SSRF_BLOCKED", str(ctx.exception))
        dest_file = os.path.join(self.temp_dir, "media", "blocked.jpg")
        self.assertFalse(os.path.exists(dest_file))

    def test_download_streaming_redirect_hop_to_unauthorized_host_blocked(self):
        client = SafeHttpClient(
            allowed_hosts={"images.meigen.ai"},
            dns_resolver=lambda host: ["104.21.2.3"],
        )

        mock_redirect = MockStreamResponse(
            status_code=302,
            headers={"Location": "https://unauthorized.com/pic.jpg"},
        )

        with patch.object(client.session, "request", return_value=mock_redirect):
            with self.assertRaises(HttpSecurityError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/initial.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/blocked.jpg",
                )

        self.assertIn("UNAUTHORIZED_REDIRECT_HOST", str(ctx.exception))
        dest_file = os.path.join(self.temp_dir, "media", "blocked.jpg")
        self.assertFalse(os.path.exists(dest_file))

    def test_max_bytes_enforcement(self):
        client = self._make_client()
        jpeg_payload = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00" + b"\x55" * 2000
        mock_resp = MockStreamResponse(200, content=jpeg_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(ValueError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/photo.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/too_large.jpg",
                    max_bytes=500,
                )

        self.assertIn("exceeds maximum byte limit", str(ctx.exception))
        dest_file = os.path.join(self.temp_dir, "media", "too_large.jpg")
        self.assertFalse(os.path.exists(dest_file))
        media_dir = os.path.join(self.temp_dir, "media")
        if os.path.exists(media_dir):
            part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
            self.assertEqual(part_files, [])

    def test_mime_mismatch_rejected(self):
        client = self._make_client()
        png_payload = VALID_PNG
        mock_resp = MockStreamResponse(200, content=png_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(MediaValidationError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/mismatch.png",
                    staging_dir=self.temp_dir,
                    staged_relative_path="media/mismatch.png",
                    expected_mime="video/mp4",
                )

        self.assertIn("CORRUPT_OR_UNSUPPORTED_MEDIA", str(ctx.exception))
        self.assertIn("Expected video", str(ctx.exception))

    def test_unsafe_path_rejection(self):
        client = SafeHttpClient(allowed_hosts={"images.meigen.ai"})
        with self.assertRaises(ValueError):
            download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/img.jpg",
                staging_dir=self.temp_dir,
                staged_relative_path="../escaped.jpg",
            )

    def test_truncated_png_8bytes_signature_rejected(self):
        """Reject truncated 8-byte PNG signature, delete .part, and preserve existing target."""
        client = self._make_client()
        dest_rel = "media/truncated_8byte.png"
        dest_abs = os.path.join(self.temp_dir, "media", "truncated_8byte.png")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"PRESERVED_EXISTING_TARGET_DATA_PNG"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        # Truncated PNG signature: exactly 8 bytes \x89PNG\r\n\x1a\n without any chunks
        truncated_payload = b"\x89PNG\r\n\x1a\n"
        mock_resp = MockStreamResponse(200, content=truncated_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(DownloadError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/logo.png",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                    expected_mime="image/png",
                )

        self.assertIn("Media verification failed: file is corrupt or truncated", str(ctx.exception))

        # Target file must remain intact
        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        # .part file must be cleaned up
        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_truncated_png_partial_chunk_rejected(self):
        """Reject truncated PNG with partial chunk, clean up .part, and preserve target."""
        client = self._make_client()
        dest_rel = "media/truncated_chunk.png"
        dest_abs = os.path.join(self.temp_dir, "media", "truncated_chunk.png")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"PRESERVED_TARGET_DATA_PARTIAL_CHUNK"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        # Cut valid PNG in half
        truncated_payload = VALID_PNG[: len(VALID_PNG) // 2]
        mock_resp = MockStreamResponse(200, content=truncated_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(DownloadError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/partial.png",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                    expected_mime="image/png",
                )

        self.assertIn("Media verification failed: file is corrupt or truncated", str(ctx.exception))
        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_truncated_jpeg_rejected(self):
        """Reject truncated JPEG, clean up .part, and preserve existing target."""
        client = self._make_client()
        dest_rel = "media/truncated.jpg"
        dest_abs = os.path.join(self.temp_dir, "media", "truncated.jpg")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"PRESERVED_EXISTING_TARGET_DATA_JPEG"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        # SOI + APP0 header only without scan data and EOI
        truncated_payload = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
        mock_resp = MockStreamResponse(200, content=truncated_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(DownloadError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/photo.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                    expected_mime="image/jpeg",
                )

        self.assertIn("Media verification failed: file is corrupt or truncated", str(ctx.exception))
        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_truncated_mp4_rejected(self):
        """Reject truncated MP4 (ftyp header only), clean up .part, and preserve target."""
        client = self._make_client()
        dest_rel = "media/truncated.mp4"
        dest_abs = os.path.join(self.temp_dir, "media", "truncated.mp4")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"PRESERVED_EXISTING_TARGET_DATA_MP4"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        # ftyp box only without moov/mdat/frames
        truncated_payload = b"\x00\x00\x00\x1cftypisom\x00\x00\x02\x00isomiso2mp41" + b"\x00" * 32
        mock_resp = MockStreamResponse(200, content=truncated_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(DownloadError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/clip.mp4",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                    expected_mime="video/mp4",
                )

        self.assertIn("Media verification failed: file is corrupt or truncated", str(ctx.exception))
        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_corrupt_image_rejected(self):
        """Reject corrupt image, clean up .part, and preserve target."""
        client = self._make_client()
        dest_rel = "media/corrupt.png"
        dest_abs = os.path.join(self.temp_dir, "media", "corrupt.png")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"ORIGINAL_TARGET_STAYS_INTACT"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        # Valid PNG magic + corrupted bytes
        corrupt_payload = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + b"\xff\x00\xde\xad\xbe\xef" * 30
        mock_resp = MockStreamResponse(200, content=corrupt_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(DownloadError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/corrupt.png",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                )

        self.assertIn("Media verification failed: file is corrupt or truncated", str(ctx.exception))
        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_corrupt_video_rejected(self):
        """Reject corrupt video stream, clean up .part, and preserve target."""
        client = self._make_client()
        dest_rel = "media/corrupt.mp4"
        dest_abs = os.path.join(self.temp_dir, "media", "corrupt.mp4")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"ORIGINAL_VIDEO_STAYS_INTACT"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        corrupt_payload = b"\x00\x00\x00\x1cftypisom\x00\x00\x02\x00isomiso2mp41" + b"\xde\xad\xbe\xef" * 50
        mock_resp = MockStreamResponse(200, content=corrupt_payload)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(DownloadError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/corrupt.mp4",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                    expected_mime="video/mp4",
                )

        self.assertIn("Media verification failed: file is corrupt or truncated", str(ctx.exception))
        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_target_file_preservation_when_download_fails(self):
        """When an existing target file exists and network fails mid-stream, target is preserved."""
        client = self._make_client()
        dest_rel = "media/preserved_network_error.jpg"
        dest_abs = os.path.join(self.temp_dir, "media", "preserved_network_error.jpg")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"STABLE_PRE_EXISTING_IMAGE_DATA"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        def broken_stream():
            yield VALID_JPEG[:100]
            raise requests.exceptions.ChunkedEncodingError("Stream broken mid-transfer")

        mock_resp = MockStreamResponse(200, chunks=broken_stream())

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(requests.exceptions.ChunkedEncodingError):
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/photo.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                )

        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_target_file_preservation_on_mime_mismatch(self):
        """When MIME mismatch occurs, existing target file is untouched and .part is cleaned up."""
        client = self._make_client()
        dest_rel = "media/mismatch_preserve.mp4"
        dest_abs = os.path.join(self.temp_dir, "media", "mismatch_preserve.mp4")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"EXISTING_VIDEO_DO_NOT_TOUCH"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        mock_resp = MockStreamResponse(200, content=VALID_PNG)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(MediaValidationError):
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/image.png",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                    expected_mime="video/mp4",
                )

        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_target_file_preservation_on_max_bytes_exceeded(self):
        """When media exceeds max_bytes, existing target file is preserved and .part is deleted."""
        client = self._make_client()
        dest_rel = "media/preserved_max_bytes.jpg"
        dest_abs = os.path.join(self.temp_dir, "media", "preserved_max_bytes.jpg")
        os.makedirs(os.path.dirname(dest_abs), exist_ok=True)

        original_data = b"EXISTING_ORIGINAL_FILE_MAX_BYTES"
        with open(dest_abs, "wb") as f:
            f.write(original_data)

        mock_resp = MockStreamResponse(200, content=VALID_JPEG)

        with patch.object(client.session, "request", return_value=mock_resp):
            with self.assertRaises(ValueError) as ctx:
                download_media_to_staging(
                    http_client=client,
                    remote_url="https://images.meigen.ai/big.jpg",
                    staging_dir=self.temp_dir,
                    staged_relative_path=dest_rel,
                    max_bytes=10,
                )

        self.assertIn("exceeds maximum byte limit", str(ctx.exception))
        self.assertTrue(os.path.exists(dest_abs))
        with open(dest_abs, "rb") as f:
            self.assertEqual(f.read(), original_data)

        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_valid_media_promotion_and_atomic_replace(self):
        """Valid PNG, JPEG, and MP4 successfully verified and promoted via atomic os.replace."""
        client = self._make_client()

        # 1. Valid PNG
        dest_rel_png = "media/promoted.png"
        mock_png_resp = MockStreamResponse(200, content=VALID_PNG)
        with patch.object(client.session, "request", return_value=mock_png_resp):
            rel, size, sha = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/promoted.png",
                staging_dir=self.temp_dir,
                staged_relative_path=dest_rel_png,
                expected_mime="image/png",
            )
            self.assertEqual(rel, dest_rel_png)
            self.assertEqual(size, len(VALID_PNG))
            self.assertEqual(sha, hashlib.sha256(VALID_PNG).hexdigest().lower())
            with open(os.path.join(self.temp_dir, dest_rel_png), "rb") as f:
                self.assertEqual(f.read(), VALID_PNG)

        # 2. Valid JPEG
        dest_rel_jpg = "media/promoted.jpg"
        mock_jpg_resp = MockStreamResponse(200, content=VALID_JPEG)
        with patch.object(client.session, "request", return_value=mock_jpg_resp):
            rel, size, sha = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/promoted.jpg",
                staging_dir=self.temp_dir,
                staged_relative_path=dest_rel_jpg,
                expected_mime="image/jpeg",
            )
            self.assertEqual(rel, dest_rel_jpg)
            self.assertEqual(size, len(VALID_JPEG))
            self.assertEqual(sha, hashlib.sha256(VALID_JPEG).hexdigest().lower())
            with open(os.path.join(self.temp_dir, dest_rel_jpg), "rb") as f:
                self.assertEqual(f.read(), VALID_JPEG)

        # 3. Valid MP4
        dest_rel_mp4 = "media/promoted.mp4"
        mock_mp4_resp = MockStreamResponse(200, content=VALID_MP4)
        with patch.object(client.session, "request", return_value=mock_mp4_resp):
            rel, size, sha = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/promoted.mp4",
                staging_dir=self.temp_dir,
                staged_relative_path=dest_rel_mp4,
                expected_mime="video/mp4",
            )
            self.assertEqual(rel, dest_rel_mp4)
            self.assertEqual(size, len(VALID_MP4))
            self.assertEqual(sha, hashlib.sha256(VALID_MP4).hexdigest().lower())
            with open(os.path.join(self.temp_dir, dest_rel_mp4), "rb") as f:
                self.assertEqual(f.read(), VALID_MP4)

        # Check no .part files left
        media_dir = os.path.join(self.temp_dir, "media")
        part_files = [fn for fn in os.listdir(media_dir) if ".part" in fn]
        self.assertEqual(part_files, [])

    def test_mock_at_client_get_interface(self):
        """Mock directly at the client.get guarded production interface."""
        client = self._make_client()
        mock_resp = MockStreamResponse(200, content=VALID_PNG)

        with patch.object(client, "get", return_value=mock_resp) as mock_get:
            rel_path, bytes_count, sha256_hex = download_media_to_staging(
                http_client=client,
                remote_url="https://images.meigen.ai/clean_get.png",
                staging_dir=self.temp_dir,
                staged_relative_path="media/clean_get.png",
            )
            mock_get.assert_called_once()

        self.assertEqual(rel_path, "media/clean_get.png")
        self.assertEqual(bytes_count, len(VALID_PNG))
        self.assertEqual(sha256_hex, hashlib.sha256(VALID_PNG).hexdigest().lower())


if __name__ == "__main__":
    unittest.main()
