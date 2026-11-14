"""Automated URL checker using the crawler's persistent browser profile.

Verifies whether the source's configured URL is accessible using its persistent
browser profile, strictly distinguishing between:
- accessible: clean navigation without challenge or login redirect
- login_required: redirected to a login/auth page
- challenge: Cloudflare Turnstile, CAPTCHA, or bot challenge (even if HTTP 200)
- network_error: DNS error, connection refused, or timeout
- profile_in_use: profile is locked by another process
"""

from __future__ import annotations

import argparse
import json
import sys
from urllib.parse import urlparse

from automation.browser.policy import ChallengeDetector
from automation.browser.profile import ProfileLock, ProfileLockedError


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Crawler Profile URL Checker")
    parser.add_argument("--profile", required=True, help="Path to browser profile directory")
    parser.add_argument("--url", required=True, help="Configured target URL to verify")
    parser.add_argument("--timeout", type=float, default=15.0, help="Navigation timeout in seconds")
    return parser.parse_args()


def output_result(status: str, code: str, message: str, status_code: int | None = None, final_url: str | None = None) -> None:
    result = {
        "status": status,
        "code": code,
        "message": message,
    }
    if status_code is not None:
        result["statusCode"] = status_code
    if final_url is not None:
        result["finalUrl"] = final_url
    sys.stdout.write(json.dumps(result, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def check_url() -> int:
    args = parse_args()

    # 1. Non-blocking lock check
    lock = ProfileLock(args.profile, timeout_sec=0.0)
    try:
        lock.acquire()
    except ProfileLockedError:
        output_result(
            status="profile_in_use",
            code="PROFILE_LOCKED",
            message="Browser profile của crawler hiện đang được sử dụng hoặc chưa được đóng.",
        )
        return 0
    except Exception:
        output_result(
            status="error",
            code="LOCK_ERROR",
            message="Không thể kiểm tra khóa browser profile.",
        )
        return 0

    try:
        from playwright.sync_api import sync_playwright

        pw = sync_playwright().start()
    except Exception:
        lock.release()
        output_result(
            status="error",
            code="PLAYWRIGHT_START_FAILED",
            message="Không thể khởi tạo môi trường trình duyệt trên máy chủ.",
        )
        return 0

    context = None
    try:
        launch_args = [
            "--disable-blink-features=AutomationControlled",
            "--no-default-browser-check",
            "--no-first-run",
        ]

        try:
            context = pw.chromium.launch_persistent_context(
                user_data_dir=lock.canonical_dir,
                channel="chrome",
                headless=True,
                args=launch_args,
                timeout=int(args.timeout * 1000),
            )
        except Exception:
            # Fallback to bundled chromium if channel="chrome" fails
            context = pw.chromium.launch_persistent_context(
                user_data_dir=lock.canonical_dir,
                headless=True,
                args=launch_args,
                timeout=int(args.timeout * 1000),
            )

        page = context.pages[0] if context.pages else context.new_page()

        try:
            response = page.goto(
                args.url,
                timeout=int(args.timeout * 1000),
                wait_until="domcontentloaded",
            )
        except Exception as e:
            err_str = str(e).lower()
            if any(term in err_str for term in ["timeout", "err_name_not_resolved", "err_connection_refused", "err_timed_out", "err_connection_reset", "err_network"]):
                output_result(
                    status="network_error",
                    code="NETWORK_ERROR",
                    message="Lỗi kết nối mạng: không thể tải URL nguồn cấu hình.",
                )
            else:
                output_result(
                    status="network_error",
                    code="NAVIGATION_FAILED",
                    message="Không thể tải trang web nguồn do lỗi kết nối.",
                )
            return 0

        final_url = page.url or args.url
        title = page.title() or ""
        status_code = response.status if response else 200

        try:
            body_sample = page.content()[:20000]
        except Exception:
            body_sample = ""

        # Check 1: Cloudflare / CAPTCHA challenge
        # IMPORTANT: Do not consider HTTP 200 of challenge page as success!
        is_challenge = ChallengeDetector.is_challenge(
            status_code=status_code,
            title=title,
            body_sample=body_sample,
        )
        if not is_challenge:
            sample_low = body_sample.lower()
            if "challenges.cloudflare.com" in sample_low or "cf-turnstile" in sample_low or "cf-challenge" in sample_low:
                is_challenge = True

        if is_challenge:
            output_result(
                status="challenge",
                code="CHALLENGE_DETECTED",
                message="Gặp thử thách Cloudflare/CAPTCHA bảo vệ trang web.",
                status_code=status_code,
                final_url=final_url,
            )
            return 0

        # Check 2: Redirected to login page
        parsed_final = urlparse(final_url)
        path_lower = parsed_final.path.lower()
        is_login_path = any(
            seg in path_lower
            for seg in ["/login", "/signin", "/sign-in", "/session/new", "/auth/login", "/users/sign_in"]
        )
        is_login_title = any(
            marker in title.lower()
            for marker in ["log in", "sign in", "đăng nhập", "login"]
        )

        if is_login_path or is_login_title or status_code == 401:
            output_result(
                status="login_required",
                code="LOGIN_REQUIRED",
                message="Bị chuyển đến trang đăng nhập. Cần thực hiện Đăng nhập để lưu phiên.",
                status_code=status_code,
                final_url=final_url,
            )
            return 0

        # Check 3: HTTP error status
        if status_code >= 400:
            output_result(
                status="network_error",
                code=f"HTTP_{status_code}",
                message=f"Máy chủ nguồn phản hồi mã lỗi HTTP {status_code}.",
                status_code=status_code,
                final_url=final_url,
            )
            return 0

        # Check 4: Success!
        output_result(
            status="accessible",
            code="ACCESSIBLE",
            message="Vào được URL nguồn thành công bằng browser profile.",
            status_code=status_code,
            final_url=final_url,
        )
        return 0

    finally:
        if context:
            try:
                context.close()
            except Exception:
                pass
        try:
            pw.stop()
        except Exception:
            pass
        lock.release()


def main() -> int:
    return check_url()


if __name__ == "__main__":
    sys.exit(main())
