"""Safe HTTP client, SSRF guard, redirect re-check, and atomic staged media downloader."""

from __future__ import annotations

import hashlib
import ipaddress
import os
import socket
import tempfile
import time
import uuid
from typing import Any, Callable, Dict, List, Optional, Set, Tuple
from urllib.parse import urljoin, urlparse

import cv2
from PIL import Image
import requests

from .protocol import (
    is_safe_path_segment,
    is_safe_relative_path,
    redact_log_message,
    redact_url,
)


class HttpSecurityError(ValueError, ConnectionError):
    """Raised when an HTTP request violates security policies (SSRF, host allowlist, etc.)."""


class MediaValidationError(ValueError):
    """Raised when downloaded media fails content, MIME, or structure validation."""

    def __init__(self, message: str = "CORRUPT_OR_UNSUPPORTED_MEDIA", status: str = "failed"):
        super().__init__(f"{message} (status='{status}')")
        self.message = message
        self.status = status


class DownloadError(MediaValidationError):
    """Raised when media download or structural verification fails."""

    def __init__(self, message: str = "Media verification failed: file is corrupt or truncated", status: str = "failed"):
        ValueError.__init__(self, message)
        self.message = message
        self.status = status


def is_private_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
        return (
            not ip.is_global
            or ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        )
    except ValueError:
        return True


def verify_url_safety(
    url: str,
    allowed_hosts: Set[str],
    block_private_ips: bool = True,
    dns_resolver: Optional[Callable[[str], List[str]]] = None,
    is_redirect: bool = False,
) -> None:
    """Validates URL protocol, credentials, allowlist, and resolves DNS to prevent SSRF."""
    if not url or not isinstance(url, str):
        raise HttpSecurityError("Empty or invalid URL")

    try:
        parsed = urlparse(url)
    except Exception as e:
        raise HttpSecurityError(f"Malformed URL: {redact_url(url)}") from e

    scheme = parsed.scheme.lower()
    if scheme != "https":
        if is_redirect:
            raise HttpSecurityError(f"SSRF_BLOCKED: Disallowed redirect scheme: '{scheme}' (only https is allowed)")
        raise HttpSecurityError(f"SSRF_BLOCKED: Disallowed scheme: '{scheme}' (only https is allowed)")

    if parsed.username or parsed.password:
        raise HttpSecurityError("Credentials in URL prohibited")

    hostname = (parsed.hostname or "").lower()
    if not hostname:
        raise HttpSecurityError("Missing hostname")

    if block_private_ips:
        # Direct IP hostname check before allowlist
        try:
            ip = ipaddress.ip_address(hostname)
            is_direct_ip = True
        except ValueError:
            is_direct_ip = False

        if is_direct_ip and is_private_ip(str(ip)):
            if is_redirect:
                raise HttpSecurityError(f"SSRF_BLOCKED: Redirect host '{hostname}' is a private IP")
            raise HttpSecurityError(f"SSRF_BLOCKED: Direct private IP blocked: {hostname}")

    if allowed_hosts and hostname not in allowed_hosts:
        if is_redirect:
            raise HttpSecurityError(
                f"UNAUTHORIZED_REDIRECT_HOST: Host '{hostname}' not in allowlist: {sorted(allowed_hosts)}"
            )
        raise HttpSecurityError(
            f"UNAUTHORIZED_HOST: Host '{hostname}' not in allowlist: {sorted(allowed_hosts)}"
        )

    if block_private_ips and not is_direct_ip:
        # Domain name -> resolve DNS
        if dns_resolver:
            ips = dns_resolver(hostname)
        else:
            try:
                res = socket.getaddrinfo(hostname, None, socket.AF_UNSPEC, socket.SOCK_STREAM)
                ips = list({item[4][0] for item in res})
            except Exception as dns_err:
                raise HttpSecurityError(f"DNS resolution failed for {hostname}: {dns_err}") from dns_err

        if not ips:
            raise HttpSecurityError(f"No IP addresses resolved for {hostname}")

        for ip_str in ips:
            if is_private_ip(ip_str):
                if is_redirect:
                    raise HttpSecurityError(
                        f"SSRF_BLOCKED: Redirect host '{hostname}' resolved to private IP {ip_str}"
                    )
                raise HttpSecurityError(
                    f"SSRF_BLOCKED: '{hostname}' resolved to private IP {ip_str}"
                )


class SafeHttpClient:
    """HTTP client that enforces host allowlists, SSRF blocking, manual redirect checks, and 429 backoff."""

    def __init__(
        self,
        allowed_hosts: Set[str],
        default_timeout_sec: float = 30.0,
        max_redirects: int = 3,
        user_agent: Optional[str] = None,
        dns_resolver: Optional[Callable[[str], List[str]]] = None,
    ):
        self.allowed_hosts = {h.lower() for h in allowed_hosts}
        self.default_timeout_sec = default_timeout_sec
        self.max_redirects = max_redirects
        self.dns_resolver = dns_resolver
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": user_agent or "PromptCrawlAdapter/1.0",
            "Accept-Encoding": "gzip, deflate, br",
        })

    def request(
        self,
        method: str,
        url: str,
        headers: Optional[Dict[str, str]] = None,
        params: Optional[Dict[str, Any]] = None,
        data: Any = None,
        json_data: Any = None,
        timeout: Optional[float] = None,
        max_retries_429: int = 3,
        stream: bool = False,
        **kwargs: Any,
    ) -> requests.Response:
        current_url = url
        req_timeout = timeout or self.default_timeout_sec
        current_method = method

        for redirect_count in range(self.max_redirects + 1):
            is_redirect = redirect_count > 0
            verify_url_safety(
                current_url,
                allowed_hosts=self.allowed_hosts,
                block_private_ips=True,
                dns_resolver=self.dns_resolver,
                is_redirect=is_redirect,
            )

            # Retry loop for 429
            retry_count = 0
            while True:
                try:
                    resp = self.session.request(
                        method=current_method,
                        url=current_url,
                        headers=headers,
                        params=params if redirect_count == 0 else None,
                        data=data if redirect_count == 0 else None,
                        json=json_data if redirect_count == 0 else None,
                        timeout=req_timeout,
                        allow_redirects=False,
                        stream=stream,
                        **kwargs,
                    )
                except requests.RequestException as e:
                    masked_msg = redact_log_message(str(e))
                    raise requests.RequestException(f"Network error on {redact_url(current_url)}: {masked_msg}") from e

                if resp.status_code == 429 and retry_count < max_retries_429:
                    retry_count += 1
                    retry_after = resp.headers.get("Retry-After")
                    wait_sec = 2.0 * retry_count
                    if retry_after:
                        try:
                            wait_sec = min(30.0, float(retry_after))
                        except ValueError:
                            pass
                    time.sleep(wait_sec)
                    continue

                break

            # Handle redirects manually to inspect target URL security
            is_redirect_code = getattr(resp, "status_code", 0) in (301, 302, 303, 307, 308)
            is_redirect_flag = getattr(resp, "is_redirect", False) is True
            if is_redirect_code or is_redirect_flag:
                if redirect_count >= self.max_redirects:
                    if stream:
                        resp.close()
                    raise HttpSecurityError(
                        f"Too many redirects ({self.max_redirects}) starting from {redact_url(url)}"
                    )

                location = resp.headers.get("Location") if hasattr(resp, "headers") else None
                if not location or not isinstance(location, str):
                    return resp

                if stream:
                    resp.close()

                target_url = urljoin(current_url, location)
                current_url = target_url
                if resp.status_code in (301, 302, 303):
                    current_method = "GET"
                continue

            return resp

        raise HttpSecurityError(f"Too many redirects ({self.max_redirects}) starting from {redact_url(url)}")

    def get(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request("GET", url, **kwargs)

    def close(self) -> None:
        self.session.close()


def is_html_or_text(header: bytes) -> bool:
    """Checks whether initial bytes represent HTML, XML, JSON errors, or plain text document."""
    if not header:
        return True
    stripped = header.lstrip()
    prefix = stripped[:512].lower()

    # Common HTML / XML / markup markers
    html_markers = [
        b"<!doctype",
        b"<html",
        b"<?xml",
        b"<body",
        b"<head",
        b"<script",
        b"<div",
        b"<p>",
        b"<!--",
        b"<title",
    ]
    for marker in html_markers:
        if marker in prefix:
            return True

    # Error JSON responses
    if stripped.startswith(b"{") or stripped.startswith(b"["):
        for json_key in [b'"error"', b'"message"', b'"detail"', b'"status"', b'"code"', b'"errors"']:
            if json_key in prefix:
                return True

    return False


def detect_media_format(header: bytes) -> Optional[str]:
    """Inspects magic bytes to identify supported image and video formats.

    Supported formats:
    - JPEG: \\xff\\xd8\\xff
    - PNG: \\x89PNG\\r\\n\\x1a\\n
    - WebP: RIFF at offset 0, WEBP at offset 8
    - GIF: GIF87a or GIF89a
    - MP4: ftyp at offset 4
    - WebM: \\x1a\\x45\\xdf\\xa3
    - QuickTime: ftyp/moov/wide/mdat/free at offset 4
    """
    if len(header) < 3:
        return None

    # JPEG: \xff\xd8\xff
    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"

    # PNG: \x89PNG\r\n\x1a\n (8 bytes)
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"

    # GIF: GIF87a or GIF89a (6 bytes)
    if header.startswith(b"GIF87a") or header.startswith(b"GIF89a"):
        return "image/gif"

    # WebP: RIFF at offset 0, WEBP at offset 8 (12 bytes)
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return "image/webp"

    # MP4 / QuickTime: ftyp at offset 4 (8 bytes)
    if len(header) >= 8 and header[4:8] == b"ftyp":
        return "video/mp4"

    # QuickTime MOV boxes
    if len(header) >= 8 and header[4:8] in (b"moov", b"wide", b"mdat", b"free"):
        return "video/quicktime"

    # WebM: \x1a\x45\xdf\xa3 (4 bytes)
    if header.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"

    return None


def validate_mime_compatibility(expected_mime: str, detected_mime: str) -> None:
    expected = expected_mime.lower().strip()
    detected = detected_mime.lower().strip()
    if expected in ("image/jpg", "image/jpeg"):
        expected = "image/jpeg"

    if expected == detected:
        return

    # Wildcard or general category
    if expected in ("image/*", "image") and detected.startswith("image/"):
        return
    if expected in ("video/*", "video") and detected.startswith("video/"):
        return

    # Image vs Video mismatch
    if expected.startswith("image/") and not detected.startswith("image/"):
        raise MediaValidationError(
            f"CORRUPT_OR_UNSUPPORTED_MEDIA: Expected image '{expected_mime}' but detected '{detected_mime}'",
            status="failed",
        )
    if expected.startswith("video/") and not detected.startswith("video/"):
        raise MediaValidationError(
            f"CORRUPT_OR_UNSUPPORTED_MEDIA: Expected video '{expected_mime}' but detected '{detected_mime}'",
            status="failed",
        )

    # Specific MIME mismatch
    if expected != detected:
        raise MediaValidationError(
            f"CORRUPT_OR_UNSUPPORTED_MEDIA: MIME mismatch: expected '{expected_mime}', detected '{detected_mime}'",
            status="failed",
        )


def verify_media_structure(file_path: str, mime_type: str) -> None:
    """Verifies that a downloaded media file on disk is structurally intact.

    - For images (image/*): verifies headers, structural integrity, and decodability using Pillow.
      Ensures img.verify() and img.load() succeed and dimensions are valid.
      Rejects truncated files (e.g. 8-byte PNG signature, truncated JPEG) or corrupt images.
    - For videos (video/*): verifies video stream and frame decoding using OpenCV.
      Ensures cap.isOpened() is True and cap.read() decodes at least one valid frame.
      Rejects truncated MP4s or corrupt video files.

    Raises:
        DownloadError: If structural verification fails or file is corrupt/truncated.
    """
    if mime_type.startswith("image/"):
        try:
            with Image.open(file_path) as img:
                img.verify()
            with Image.open(file_path) as img:
                img.load()
                width, height = img.size
                if width <= 0 or height <= 0:
                    raise ValueError(f"Invalid image dimensions: {img.size}")
        except Exception as e:
            raise DownloadError("Media verification failed: file is corrupt or truncated") from e
    elif mime_type.startswith("video/"):
        cap = None
        try:
            cap = cv2.VideoCapture(file_path)
            if not cap.isOpened():
                raise ValueError("OpenCV failed to open video stream")
            ret, frame = cap.read()
            if not ret or frame is None or getattr(frame, "size", 0) == 0:
                raise ValueError("OpenCV failed to decode a valid video frame")
        except Exception as e:
            raise DownloadError("Media verification failed: file is corrupt or truncated") from e
        finally:
            if cap is not None:
                cap.release()
    else:
        raise DownloadError("Media verification failed: file is corrupt or truncated")


def download_media_to_staging(
    http_client: SafeHttpClient,
    remote_url: str,
    staging_dir: str,
    staged_relative_path: str,
    max_bytes: int = 500_000_000,
    expected_mime: Optional[str] = None,
) -> Tuple[str, int, str]:
    """Streams a remote media file safely into stagingDir using atomic .part replacement.

    Returns (staged_relative_path, byte_size, sha256_hex).
    """
    if not is_safe_relative_path(staged_relative_path):
        raise ValueError(f"Unsafe staged relative path: {staged_relative_path}")

    target_abs_path = os.path.realpath(os.path.abspath(os.path.join(staging_dir, staged_relative_path)))
    real_staging_root = os.path.realpath(os.path.abspath(staging_dir))

    # Path traversal check
    if not target_abs_path.startswith(real_staging_root + os.sep) and target_abs_path != real_staging_root:
        raise ValueError(f"Path traversal detected: {staged_relative_path} escapes {staging_dir}")

    os.makedirs(os.path.dirname(target_abs_path), exist_ok=True)
    part_path = f"{target_abs_path}.part.{os.getpid()}.{uuid.uuid4().hex[:8]}"

    hasher = hashlib.sha256()
    total_bytes = 0
    timeout = getattr(http_client, "default_timeout_sec", 30.0)

    try:
        # Pre-verify remote_url safety
        verify_url_safety(
            remote_url,
            allowed_hosts=getattr(http_client, "allowed_hosts", set()),
            dns_resolver=getattr(http_client, "dns_resolver", None),
        )

        resp = http_client.get(remote_url, stream=True, timeout=timeout)
        if hasattr(resp, "raise_for_status"):
            resp.raise_for_status()

        stream_iter = resp.iter_content(chunk_size=65536) if hasattr(resp, "iter_content") else [getattr(resp, "content", b"")]

        # Read initial bytes to validate media magic bytes and ensure it is not HTML/text
        initial_header = bytearray()
        stream_exhausted = False
        chunks_buffered: List[bytes] = []

        for chunk in stream_iter:
            if not chunk:
                continue
            initial_header.extend(chunk)
            chunks_buffered.append(chunk)
            if len(initial_header) >= 512:
                break
        else:
            stream_exhausted = True

        if not initial_header:
            raise MediaValidationError("CORRUPT_OR_UNSUPPORTED_MEDIA: Empty response payload", status="failed")

        header_bytes = bytes(initial_header)

        # 1. Reject HTML / XML / text documents
        if is_html_or_text(header_bytes):
            raise MediaValidationError(
                "CORRUPT_OR_UNSUPPORTED_MEDIA: Verification failed: HTML or text document cannot be media asset",
                status="failed",
            )

        # 2. Detect media format from magic bytes
        detected_mime = detect_media_format(header_bytes)
        if not detected_mime:
            raise MediaValidationError(
                "CORRUPT_OR_UNSUPPORTED_MEDIA: Verification failed: content does not match supported image/video magic bytes",
                status="failed",
            )

        # 3. If expected_mime is provided, validate compatibility
        if expected_mime:
            validate_mime_compatibility(expected_mime, detected_mime)

        # Open part_path and write buffered chunks + stream remaining
        with open(part_path, "wb") as f:
            for chunk in chunks_buffered:
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise ValueError(f"Media exceeds maximum byte limit of {max_bytes} bytes")
                hasher.update(chunk)
                f.write(chunk)

            if not stream_exhausted:
                for chunk in stream_iter:
                    if not chunk:
                        continue
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        raise ValueError(f"Media exceeds maximum byte limit of {max_bytes} bytes")
                    hasher.update(chunk)
                    f.write(chunk)

            f.flush()
            os.fsync(f.fileno())

        if hasattr(resp, "close"):
            resp.close()

        # Structural media verification before promotion
        verify_media_structure(part_path, detected_mime)

        # Atomic replacement: replace dest_path atomically without deleting beforehand
        os.replace(part_path, target_abs_path)

        return staged_relative_path, total_bytes, hasher.hexdigest().lower()

    except Exception as e:
        if os.path.exists(part_path):
            try:
                os.remove(part_path)
            except OSError:
                pass
        raise e
