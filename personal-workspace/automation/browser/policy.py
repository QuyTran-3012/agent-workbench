"""Browser network security policy, SSRF prevention, and challenge detection.

Enforces strict host allowlists, DNS-level private/local IP rejection (SSRF defense),
and detects Cloudflare / Turnstile challenges without attempting automated bypass.
"""

from __future__ import annotations

import ipaddress
import re
import socket
from dataclasses import dataclass, field
from typing import Callable, Iterable, Optional, Set, Tuple
from urllib.parse import urlparse


class PolicyViolationError(RuntimeError):
    """Raised when a browser navigation or network request violates security policy."""


@dataclass
class BrowserCallbacks:
    """Callbacks injected by caller into browser runtime.

    Caller cannot pass arbitrary executable code strings; only typed Python callables.
    """

    on_challenge: Optional[Callable[[str, int, str], None]] = None
    redactor: Optional[Callable[[str], str]] = None
    logger: Optional[Callable[[str], None]] = None

    def log(self, message: str) -> None:
        if self.logger:
            masked = self.redactor(message) if self.redactor else message
            self.logger(masked)

    def notify_challenge(self, url: str, status_code: int, title: str) -> None:
        if self.on_challenge:
            masked_url = self.redactor(url) if self.redactor else url
            self.on_challenge(masked_url, status_code, title)


class ChallengeDetector:
    """Detects Cloudflare Turnstile, anti-bot gates, and CAPTCHA challenges."""

    CHALLENGE_TITLES = (
        "just a moment...",
        "attention required! | cloudflare",
        "performing security verification",
        "cloudflare",
        "human verification",
        "verify you are human",
        "turnstile challenge",
    )

    CHALLENGE_SUBSTRINGS = (
        "challenges.cloudflare.com",
        "cf-turnstile",
        "cf-challenge",
        "cf_challenge",
        "turnstile-wrapper",
        "_cf_chl_opt",
        "cf_chl_prog",
        "cf-browser-verification",
        "challenge-platform",
    )

    @classmethod
    def is_challenge(
        cls,
        status_code: Optional[int] = None,
        title: Optional[str] = None,
        body_sample: Optional[str] = None,
    ) -> bool:
        """Determines if a page or response represents a Cloudflare / bot challenge."""
        if title:
            low_title = title.strip().lower()
            if any(marker in low_title for marker in cls.CHALLENGE_TITLES):
                return True

        if status_code == 403:
            # 403 combined with challenge markers
            if title or body_sample:
                sample = (body_sample or "").lower()
                if any(sub in sample for sub in cls.CHALLENGE_SUBSTRINGS):
                    return True

        if body_sample:
            sample = body_sample.lower()
            if "challenges.cloudflare.com/turnstile" in sample:
                return True
            if "cf-turnstile" in sample:
                return True

        return False


def is_private_ip(ip_str: str) -> bool:
    """Checks whether an IP address is private, loopback, link-local, multicast, or reserved."""
    try:
        ip = ipaddress.ip_address(ip_str)
        return (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        )
    except ValueError:
        return True


@dataclass
class NetworkPolicy:
    """Network egress policy defining allowed domains and IP ranges."""

    allowed_page_hosts: Set[str] = field(default_factory=set)
    allowed_media_hosts: Set[str] = field(default_factory=set)
    allowed_schemes: Set[str] = field(default_factory=lambda: {"https"})
    block_private_ips: bool = True
    dns_resolver: Callable[[str], list[str]] = field(default=None)  # type: ignore

    def __post_init__(self):
        self.allowed_page_hosts = {h.lower().strip() for h in self.allowed_page_hosts if h.strip()}
        self.allowed_media_hosts = {h.lower().strip() for h in self.allowed_media_hosts if h.strip()}
        if self.dns_resolver is None:
            self.dns_resolver = self._default_dns_resolve

    @staticmethod
    def _default_dns_resolve(hostname: str) -> list[str]:
        try:
            results = socket.getaddrinfo(hostname, None, socket.AF_UNSPEC, socket.SOCK_STREAM)
            ips = []
            for item in results:
                sockaddr = item[4]
                ip = sockaddr[0]
                if ip not in ips:
                    ips.append(ip)
            return ips
        except Exception:
            return []

    @staticmethod
    def _matches_host_set(hostname: str, host_set: Set[str]) -> bool:
        if not host_set:
            return True
        if hostname in host_set:
            return True
        for allowed in host_set:
            if allowed.startswith("*.") and (hostname == allowed[2:] or hostname.endswith(allowed[1:])):
                return True
            if allowed.startswith(".") and hostname.endswith(allowed):
                return True
        return False

    def check_url(self, url: str, is_media: bool = False) -> Tuple[bool, Optional[str]]:
        """Validates a target URL against protocol, host allowlists, and SSRF rules.

        Returns (is_allowed, error_reason).
        """
        if not url or not isinstance(url, str):
            return False, "EMPTY_URL"

        try:
            parsed = urlparse(url)
        except Exception:
            return False, "INVALID_URL"

        # Scheme check
        scheme = parsed.scheme.lower()
        if scheme not in self.allowed_schemes:
            return False, f"DISALLOWED_SCHEME:{scheme}"

        # Host extraction
        hostname = parsed.hostname
        if not hostname:
            return False, "MISSING_HOSTNAME"
        hostname = hostname.lower()

        # Reject credentials in URL
        if parsed.username or parsed.password:
            return False, "USERINFO_IN_URL_PROHIBITED"

        # Check domain allowlist
        allowed_set = self.allowed_media_hosts if is_media else self.allowed_page_hosts
        if allowed_set and not self._matches_host_set(hostname, allowed_set):
            # Also check if media url fits page allowlist
            if is_media and self._matches_host_set(hostname, self.allowed_page_hosts):
                pass
            else:
                return False, f"DISALLOWED_HOST:{hostname}"

        # SSRF check: resolve DNS and ensure no private IPs
        if self.block_private_ips:
            # Check if hostname itself is raw IP
            try:
                ip = ipaddress.ip_address(hostname)
                if is_private_ip(str(ip)):
                    return False, f"PRIVATE_IP_BLOCKED:{hostname}"
            except ValueError:
                # Hostname is a domain name -> resolve DNS
                resolved_ips = self.dns_resolver(hostname)
                if not resolved_ips:
                    return False, f"DNS_RESOLUTION_FAILED:{hostname}"
                for rip in resolved_ips:
                    if is_private_ip(rip):
                        return False, f"SSRF_PRIVATE_IP_BLOCKED:{hostname}->{rip}"

        return True, None
