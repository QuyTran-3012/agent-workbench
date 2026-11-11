"""Tests for network security policy, SSRF blocking, and challenge detection."""

import unittest

from automation.browser.policy import (
    BrowserCallbacks,
    ChallengeDetector,
    NetworkPolicy,
    is_private_ip,
)


class TestNetworkPolicy(unittest.TestCase):
    def test_private_ip_detection(self):
        self.assertTrue(is_private_ip("127.0.0.1"))
        self.assertTrue(is_private_ip("10.0.0.5"))
        self.assertTrue(is_private_ip("192.168.1.100"))
        self.assertTrue(is_private_ip("172.16.0.1"))
        self.assertTrue(is_private_ip("169.254.169.254"))  # AWS / GCP metadata
        self.assertTrue(is_private_ip("::1"))
        self.assertTrue(is_private_ip("fc00::1"))
        self.assertTrue(is_private_ip("invalid_ip"))

        self.assertFalse(is_private_ip("8.8.8.8"))
        self.assertFalse(is_private_ip("1.1.1.1"))
        self.assertFalse(is_private_ip("104.21.2.3"))

    def test_url_scheme_and_userinfo(self):
        policy = NetworkPolicy(allowed_page_hosts={"example.com"})

        # HTTP disallowed by default
        ok, reason = policy.check_url("http://example.com/test")
        self.assertFalse(ok)
        self.assertIn("DISALLOWED_SCHEME", reason or "")

        # FTP disallowed
        ok, reason = policy.check_url("ftp://example.com/file")
        self.assertFalse(ok)
        self.assertIn("DISALLOWED_SCHEME", reason or "")

        # Userinfo disallowed
        ok, reason = policy.check_url("https://user:pass@example.com/test")
        self.assertFalse(ok)
        self.assertIn("USERINFO", reason or "")

        # Empty or invalid URL
        ok, reason = policy.check_url("")
        self.assertFalse(ok)
        ok, reason = policy.check_url("not_a_url")
        self.assertFalse(ok)

    def test_host_allowlist(self):
        policy = NetworkPolicy(
            allowed_page_hosts={"prompthero.com", "*.subdomain.com"},
            allowed_media_hosts={"cdn.prompthero.com"},
            dns_resolver=lambda host: ["104.21.2.3"],  # Mock public IP
        )

        ok, _ = policy.check_url("https://prompthero.com/prompt/123", is_media=False)
        self.assertTrue(ok)

        ok, _ = policy.check_url("https://cdn.prompthero.com/img.jpg", is_media=True)
        self.assertTrue(ok)

        # Wildcard host matching
        ok, _ = policy.check_url("https://api.subdomain.com/v1/test", is_media=False)
        self.assertTrue(ok)
        ok, _ = policy.check_url("https://subdomain.com/v1/test", is_media=False)
        self.assertTrue(ok)

        # Host not allowed
        ok, reason = policy.check_url("https://evil.com/payload")
        self.assertFalse(ok)
        self.assertIn("DISALLOWED_HOST", reason or "")

    def test_ssrf_blocking(self):
        # Mock DNS resolver returning private IP for an allowed host
        policy = NetworkPolicy(
            allowed_page_hosts={"safe.com"},
            dns_resolver=lambda host: ["127.0.0.1"] if host == "safe.com" else ["8.8.8.8"],
            block_private_ips=True,
        )

        ok, reason = policy.check_url("https://safe.com/test")
        self.assertFalse(ok)
        self.assertIn("SSRF_PRIVATE_IP_BLOCKED", reason or "")

        # Mock DNS resolver failure
        policy_fail = NetworkPolicy(
            allowed_page_hosts={"safe.com"},
            dns_resolver=lambda host: [],
            block_private_ips=True,
        )
        ok, reason = policy_fail.check_url("https://safe.com/test")
        self.assertFalse(ok)
        self.assertIn("DNS_RESOLUTION_FAILED", reason or "")

        # Raw private IP host
        policy_raw = NetworkPolicy(
            allowed_page_hosts={"127.0.0.1"},
            block_private_ips=True,
        )
        ok, reason = policy_raw.check_url("https://127.0.0.1/test")
        self.assertFalse(ok)
        self.assertIn("PRIVATE_IP_BLOCKED", reason or "")


class TestChallengeDetector(unittest.TestCase):
    def test_detect_by_title(self):
        self.assertTrue(ChallengeDetector.is_challenge(title="Just a moment..."))
        self.assertTrue(ChallengeDetector.is_challenge(title="Attention Required! | Cloudflare"))
        self.assertTrue(ChallengeDetector.is_challenge(title="Performing security verification"))
        self.assertTrue(ChallengeDetector.is_challenge(title="Verify you are human"))
        self.assertTrue(ChallengeDetector.is_challenge(title="Turnstile Challenge"))
        self.assertFalse(ChallengeDetector.is_challenge(title="PromptHero | AI Prompts"))

    def test_detect_by_status_and_body(self):
        self.assertTrue(
            ChallengeDetector.is_challenge(
                status_code=403,
                body_sample="<html><body><div id='cf-turnstile'></div></body></html>",
            )
        )
        self.assertTrue(
            ChallengeDetector.is_challenge(
                status_code=403,
                body_sample="<script src='https://challenges.cloudflare.com/turnstile/v0/api.js'></script>",
            )
        )
        self.assertTrue(
            ChallengeDetector.is_challenge(
                status_code=403,
                body_sample="window._cf_chl_opt = {cvId: '3'};",
            )
        )
        self.assertTrue(
            ChallengeDetector.is_challenge(
                status_code=200,
                body_sample="<script src='https://challenges.cloudflare.com/turnstile/v0/api.js'></script>",
            )
        )
        self.assertFalse(
            ChallengeDetector.is_challenge(
                status_code=403,
                body_sample="<html><body>Forbidden: Permission Denied</body></html>",
            )
        )
        self.assertFalse(
            ChallengeDetector.is_challenge(
                status_code=200,
                body_sample="<html><body>Normal prompt page</body></html>",
            )
        )

    def test_browser_callbacks(self):
        logs = []
        challenges = []

        cb = BrowserCallbacks(
            logger=lambda msg: logs.append(msg),
            redactor=lambda text: text.replace("secret_token", "[REDACTED]"),
            on_challenge=lambda url, code, title: challenges.append((url, code, title)),
        )

        cb.log("Visiting https://prompthero.com?token=secret_token")
        self.assertEqual(logs, ["Visiting https://prompthero.com?token=[REDACTED]"])

        cb.notify_challenge("https://example.com/secret_token", 403, "Cloudflare")
        self.assertEqual(challenges, [("https://example.com/[REDACTED]", 403, "Cloudflare")])


if __name__ == "__main__":
    unittest.main()
