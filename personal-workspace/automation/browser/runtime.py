"""Shared Playwright Chrome browser runtime management.

Provides a unified, secure browser session factory for all Python automation tasks in personal-workspace.
Only this module may initialize Playwright and browser contexts.
"""

from __future__ import annotations

import os
import sys
import threading
from typing import Any, Callable, Dict, List, Optional, Union
from urllib.parse import urlparse

from playwright.sync_api import (
    Browser,
    BrowserContext,
    Page,
    Playwright,
    Response,
    Route,
    sync_playwright,
)

from .lifecycle import (
    BrowserCancelledError,
    BrowserLifecycle,
    BrowserTimeoutError,
    navigate_with_deadline,
)
from .policy import (
    BrowserCallbacks,
    ChallengeDetector,
    NetworkPolicy,
    PolicyViolationError,
)
from .profile import ProfileLock, ProfileLockedError


class BrowserSession:
    """An active, policy-enforced Playwright Chrome browser session."""

    def __init__(
        self,
        playwright: Playwright,
        context: BrowserContext,
        browser: Optional[Browser] = None,
        profile_lock: Optional[ProfileLock] = None,
        lifecycle: Optional[BrowserLifecycle] = None,
        network_policy: Optional[NetworkPolicy] = None,
        callbacks: Optional[BrowserCallbacks] = None,
    ):
        self._playwright = playwright
        self._context = context
        self._browser = browser
        self._profile_lock = profile_lock
        self._lifecycle = lifecycle
        self._network_policy = network_policy
        self._callbacks = callbacks or BrowserCallbacks()
        self._is_closed = False
        self._creator_thread_id = threading.get_ident()
        self._creator_thread_name = threading.current_thread().name

    def _assert_thread_affinity(self) -> None:
        """Enforces that Playwright sync API operations execute on the creator thread."""
        current_id = threading.get_ident()
        if current_id != self._creator_thread_id:
            raise RuntimeError(
                f"Thread affinity violation: BrowserSession was created on thread "
                f"'{self._creator_thread_name}' ({self._creator_thread_id}), but was invoked "
                f"from thread '{threading.current_thread().name}' ({current_id}). "
                f"Playwright sync API must only be invoked from its creator thread."
            )

    @property
    def context(self) -> BrowserContext:
        return self._context

    @property
    def browser(self) -> Optional[Browser]:
        return self._browser

    @property
    def lifecycle(self) -> Optional[BrowserLifecycle]:
        return self._lifecycle

    def check_deadline(self) -> None:
        """Checks lifecycle deadline; raises BrowserTimeoutError or BrowserCancelledError."""
        self._assert_thread_affinity()
        if self._lifecycle:
            self._lifecycle.check_deadline()

    def remaining_ms(self, raise_if_expired: bool = False) -> int:
        """Remaining duration in milliseconds before reaching session deadline."""
        self._assert_thread_affinity()
        if self._lifecycle:
            return self._lifecycle.remaining_ms(raise_if_expired=raise_if_expired)
        return 30000

    def goto(self, page: Page, url: str, default_timeout_ms: int = 30000, **kwargs: Any) -> Any:
        """Navigates page to url, bounding timeout by remaining lifecycle deadline."""
        self._assert_thread_affinity()
        if self._is_closed:
            raise RuntimeError("Cannot navigate on closed BrowserSession")
        if self._lifecycle:
            return self._lifecycle.navigate_with_deadline(
                page=page,
                url=url,
                default_timeout_ms=default_timeout_ms,
                **kwargs,
            )
        custom_timeout = kwargs.pop("timeout", None)
        timeout = custom_timeout if custom_timeout is not None else default_timeout_ms
        return page.goto(url, timeout=timeout, **kwargs)

    def new_page(self) -> Page:
        """Creates a new page in the managed context."""
        self._assert_thread_affinity()
        if self._is_closed:
            raise RuntimeError("Cannot open page on closed BrowserSession")
        if self._lifecycle:
            self._lifecycle.check_deadline()

        page = self._context.new_page()

        # Register page with lifecycle for graceful closure tracking
        if self._lifecycle:
            self._lifecycle.register_closable(page)
            page._lifecycle = self._lifecycle

        # Configure page default timeouts bounded by remaining lifecycle deadline
        rem = self.remaining_ms()
        bounded_timeout = max(1, min(30000, rem))
        page.set_default_timeout(bounded_timeout)
        page.set_default_navigation_timeout(bounded_timeout)

        # Attach response-level challenge detection listener
        if self._callbacks.on_challenge:
            def on_response(response: Response):
                try:
                    status = response.status
                    if status == 403:
                        url = response.url
                        # Quick check on response body sample if textual
                        content_type = response.headers.get("content-type", "")
                        body_sample = ""
                        if "html" in content_type or "text" in content_type:
                            try:
                                body_sample = response.text()[:2048]
                            except Exception:
                                pass
                        if ChallengeDetector.is_challenge(status_code=status, body_sample=body_sample):
                            self._callbacks.notify_challenge(url, status, "Cloudflare Challenge (HTTP 403)")
                except Exception:
                    pass

            page.on("response", on_response)

        return page

    def check_page_challenge(self, page: Page) -> bool:
        """Inspects current page DOM and title for Cloudflare Turnstile / anti-bot challenge.

        If detected, triggers the on_challenge callback and returns True.
        """
        self._assert_thread_affinity()
        try:
            title = page.title()
            if ChallengeDetector.is_challenge(title=title):
                self._callbacks.notify_challenge(page.url, 403, title)
                return True

            # Check DOM for turnstile iframe or challenge indicators
            cf_elements = page.locator(
                "iframe[src*='challenges.cloudflare.com'], div.cf-turnstile, #cf-challenge-running"
            ).count()
            if cf_elements > 0:
                self._callbacks.notify_challenge(page.url, 403, f"Cloudflare Challenge Element Detected ({title})")
                return True
        except Exception:
            pass
        return False

    def close(self) -> None:
        """Closes context, browser, unlocks profile, and releases Playwright."""
        if self._is_closed:
            return
        self._assert_thread_affinity()
        self._is_closed = True

        try:
            if self._lifecycle:
                self._lifecycle.close()
            else:
                try:
                    self._context.close()
                except Exception:
                    pass
                if self._browser:
                    try:
                        self._browser.close()
                    except Exception:
                        pass
        finally:
            if self._profile_lock:
                try:
                    self._profile_lock.release()
                except Exception:
                    pass
            try:
                self._playwright.stop()
            except Exception:
                pass

    def __enter__(self) -> BrowserSession:
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.close()


def launch_browser_session(
    profile_dir: Optional[str] = None,
    headless: bool = True,
    channel: str = "chrome",
    network_policy: Optional[NetworkPolicy] = None,
    callbacks: Optional[BrowserCallbacks] = None,
    timeout_sec: float = 60.0,
    viewport: Optional[Dict[str, int]] = None,
    user_agent: Optional[str] = None,
    extra_launch_args: Optional[List[str]] = None,
) -> BrowserSession:
    """Launches an exclusive, policy-controlled Playwright browser session.

    Args:
        profile_dir: If provided, locks and mounts persistent user data directory.
        headless: Whether to run in headless mode.
        channel: Browser channel (defaults to host system 'chrome').
        network_policy: Network and SSRF policy enforcing allowed domains/IPs.
        callbacks: Event callbacks (challenge detection, logging, redaction).
        timeout_sec: Maximum duration before timeout enforcement.
        viewport: Browser viewport size dict {'width': int, 'height': int}.
        user_agent: Custom User-Agent string.
        extra_launch_args: Optional Chromium command line arguments.

    Returns:
        BrowserSession context manager.
    """
    callbacks = callbacks or BrowserCallbacks()
    lifecycle = BrowserLifecycle(timeout_sec=timeout_sec)

    profile_lock: Optional[ProfileLock] = None
    pw: Optional[Playwright] = None
    browser: Optional[Browser] = None
    context: Optional[BrowserContext] = None

    if profile_dir:
        profile_lock = ProfileLock(profile_dir)
        profile_lock.acquire()

    try:
        # Launch Playwright engine
        pw = sync_playwright().start()

        # Track Playwright driver PID if available
        driver_pid: Optional[int] = None
        try:
            impl = getattr(pw, "_impl_obj", None)
            conn = getattr(impl, "_connection", None)
            trans = getattr(conn, "_transport", None)
            proc = getattr(trans, "_proc", None)
            driver_pid = getattr(proc, "pid", None)
            if isinstance(driver_pid, int) and driver_pid > 0:
                lifecycle.track_pid(driver_pid)
        except Exception:
            driver_pid = None

        launch_args = [
            "--disable-blink-features=AutomationControlled",
            "--no-default-browser-check",
            "--no-first-run",
            # Container stops kill Chrome uncleanly; skip the "Restore pages?" bubble.
            "--disable-session-crashed-bubble",
            "--hide-crash-restore-bubble",
        ]
        if extra_launch_args:
            launch_args.extend(extra_launch_args)

        vp = viewport or {"width": 1280, "height": 800}

        if profile_dir:
            # Persistent context using canonical profile directory
            context = pw.chromium.launch_persistent_context(
                user_data_dir=profile_lock.canonical_dir,
                channel=channel,
                headless=headless,
                args=launch_args,
                viewport=vp,
                user_agent=user_agent,
                ignore_https_errors=False,
            )
        else:
            browser = pw.chromium.launch(
                channel=channel,
                headless=headless,
                args=launch_args,
            )
            context = browser.new_context(
                viewport=vp,
                user_agent=user_agent,
                ignore_https_errors=False,
            )

        # Track child browser process PID(s) spawned by driver
        try:
            if driver_pid:
                for child_pid in BrowserLifecycle.find_child_pids(driver_pid):
                    lifecycle.track_pid(child_pid)
        except Exception:
            pass

        # Register for lifecycle tracking
        lifecycle.register_closable(context)
        if browser:
            lifecycle.register_closable(browser)
        lifecycle.register_closable(pw)

        # Configure context-level default timeouts bounded by remaining lifecycle deadline
        rem = lifecycle.remaining_ms()
        bounded_timeout = max(1, min(30000, rem))
        try:
            context.set_default_timeout(bounded_timeout)
            context.set_default_navigation_timeout(bounded_timeout)
        except Exception:
            pass
        context._lifecycle = lifecycle

        # If context already has open pages (e.g., persistent context), track & configure them
        try:
            for p in context.pages:
                p._lifecycle = lifecycle
                lifecycle.register_closable(p)
                p.set_default_timeout(bounded_timeout)
                p.set_default_navigation_timeout(bounded_timeout)
        except Exception:
            pass

        # Intercept network requests if network_policy is set
        if network_policy:
            def route_handler(route: Route):
                req_url = route.request.url
                # Allow data: and blob: URLs
                if req_url.startswith("data:") or req_url.startswith("blob:"):
                    route.continue_()
                    return

                res_type = route.request.resource_type
                is_media = res_type in ("image", "media")
                allowed, reason = network_policy.check_url(req_url, is_media=is_media)
                if not allowed:
                    callbacks.log(f"Blocked network request by policy [{reason}]: {req_url}")
                    route.abort("blockedbyclient")
                    return

                route.continue_()

            context.route("**/*", route_handler)

        session = BrowserSession(
            playwright=pw,
            context=context,
            browser=browser,
            profile_lock=profile_lock,
            lifecycle=lifecycle,
            network_policy=network_policy,
            callbacks=callbacks,
        )
        return session

    except Exception:
        # Launch failure: cleanly release ProfileLock and stop Playwright / close context
        if context is not None:
            try:
                context.close()
            except Exception:
                pass
        if browser is not None:
            try:
                browser.close()
            except Exception:
                pass
        if pw is not None:
            try:
                pw.stop()
            except Exception:
                pass
        if profile_lock is not None and profile_lock.is_locked:
            try:
                profile_lock.release()
            except Exception:
                pass
        raise
