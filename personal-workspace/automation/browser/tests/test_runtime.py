"""Unit tests for BrowserSession and launch_browser_session with mocked Playwright."""

import os
import shutil
import socket
import tempfile
import threading
import time
import unittest
from unittest.mock import MagicMock, patch

from automation.browser.lifecycle import (
    BrowserCancelledError,
    BrowserLifecycle,
    BrowserTimeoutError,
)
from automation.browser.policy import BrowserCallbacks, NetworkPolicy
from automation.browser.profile import ProfileLock, is_profile_locked
from automation.browser.runtime import BrowserSession, launch_browser_session


class TestBrowserRuntimeMocked(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_runtime_")

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_session_close_order(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        mock_browser = MagicMock()
        mock_lock = MagicMock()
        mock_lifecycle = MagicMock()

        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            browser=mock_browser,
            profile_lock=mock_lock,
            lifecycle=mock_lifecycle,
        )

        session.close()

        mock_lifecycle.close.assert_called_once()
        mock_lock.release.assert_called_once()
        mock_pw.stop.assert_called_once()

    @patch("automation.browser.runtime.sync_playwright")
    def test_launch_incognito_session(self, mock_sync_pw):
        mock_pw_instance = MagicMock()
        mock_sync_pw.return_value.start.return_value = mock_pw_instance

        mock_browser = MagicMock()
        mock_context = MagicMock()
        mock_pw_instance.chromium.launch.return_value = mock_browser
        mock_browser.new_context.return_value = mock_context

        policy = NetworkPolicy(allowed_page_hosts={"example.com"})
        session = launch_browser_session(
            headless=True,
            network_policy=policy,
            channel="chrome",
        )

        self.assertIsNotNone(session)
        mock_pw_instance.chromium.launch.assert_called_once()
        mock_browser.new_context.assert_called_once()
        mock_context.route.assert_called_once()

        session.close()

    def test_challenge_detection_on_page(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        challenges = []

        callbacks = BrowserCallbacks(
            on_challenge=lambda url, status, title: challenges.append((url, status, title))
        )

        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            callbacks=callbacks,
        )

        mock_page = MagicMock()
        mock_page.title.return_value = "Just a moment..."
        mock_page.url = "https://prompthero.com/prompt/test"

        is_cf = session.check_page_challenge(mock_page)
        self.assertTrue(is_cf)
        self.assertEqual(len(challenges), 1)
        self.assertEqual(challenges[0][0], "https://prompthero.com/prompt/test")
        self.assertEqual(challenges[0][1], 403)
        self.assertIn("Just a moment", challenges[0][2])

    @patch("automation.browser.runtime.sync_playwright")
    def test_launch_failure_releases_profile_lock_on_pw_start_error(self, mock_sync_pw):
        mock_sync_pw.return_value.start.side_effect = RuntimeError("Playwright startup failed")
        profile_dir = os.path.join(self.temp_dir, "fail_profile_pw")

        with self.assertRaises(RuntimeError) as ctx:
            launch_browser_session(profile_dir=profile_dir)

        self.assertIn("Playwright startup failed", str(ctx.exception))
        # Profile lock MUST be released
        self.assertFalse(is_profile_locked(profile_dir))

        # Another lock can now be acquired immediately
        with ProfileLock(profile_dir) as lock:
            self.assertTrue(lock.is_locked)

    @patch("automation.browser.runtime.sync_playwright")
    def test_launch_failure_releases_profile_lock_on_context_error(self, mock_sync_pw):
        mock_pw_instance = MagicMock()
        mock_sync_pw.return_value.start.return_value = mock_pw_instance
        mock_pw_instance.chromium.launch_persistent_context.side_effect = RuntimeError("Context launch crash")

        profile_dir = os.path.join(self.temp_dir, "fail_profile_ctx")

        with self.assertRaises(RuntimeError) as ctx:
            launch_browser_session(profile_dir=profile_dir)

        self.assertIn("Context launch crash", str(ctx.exception))
        # Profile lock MUST be released and pw.stop() called
        self.assertFalse(is_profile_locked(profile_dir))
        mock_pw_instance.stop.assert_called_once()

    def test_deadline_enforcement_in_session(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        lifecycle = BrowserLifecycle(timeout_sec=0.1)

        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            lifecycle=lifecycle,
        )

        with lifecycle:
            # Advance start time to trigger timeout
            lifecycle._start_time = time.monotonic() - 2.0
            with self.assertRaises(BrowserTimeoutError):
                session.check_deadline()

            with self.assertRaises(BrowserTimeoutError):
                session.new_page()

    def test_cancellation_enforcement_in_session(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        lifecycle = BrowserLifecycle(timeout_sec=10.0)

        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            lifecycle=lifecycle,
        )

        with lifecycle:
            lifecycle.cancel("TEST_CANCEL")
            with self.assertRaises(BrowserCancelledError):
                session.check_deadline()

            with self.assertRaises(BrowserCancelledError):
                session.new_page()

    def test_thread_affinity_enforcement(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()

        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
        )

        errors = []

        def foreign_worker():
            try:
                session.new_page()
            except RuntimeError as e:
                errors.append(e)

            try:
                session.check_deadline()
            except RuntimeError as e:
                errors.append(e)

            try:
                session.close()
            except RuntimeError as e:
                errors.append(e)

        t = threading.Thread(target=foreign_worker, name="ForeignWorkerThread")
        t.start()
        t.join()

        self.assertEqual(len(errors), 3)
        for err in errors:
            self.assertIn("Thread affinity violation", str(err))

    @patch("automation.browser.runtime.BrowserLifecycle.find_child_pids")
    @patch("automation.browser.runtime.sync_playwright")
    def test_runtime_pid_registration(self, mock_sync_pw, mock_find_children):
        mock_pw_instance = MagicMock()
        mock_sync_pw.return_value.start.return_value = mock_pw_instance

        # Mock driver process PID
        mock_proc = MagicMock()
        mock_proc.pid = 9876
        mock_pw_instance._impl_obj._connection._transport._proc = mock_proc

        mock_find_children.return_value = [9877, 9878]

        mock_browser = MagicMock()
        mock_context = MagicMock()
        mock_pw_instance.chromium.launch.return_value = mock_browser
        mock_browser.new_context.return_value = mock_context

        session = launch_browser_session()
        self.assertIsNotNone(session.lifecycle)
        self.assertIn(9876, session.lifecycle.tracked_pids)
        self.assertIn(9877, session.lifecycle.tracked_pids)
        self.assertIn(9878, session.lifecycle.tracked_pids)

        session.close()

    def test_session_remaining_ms(self):
        lifecycle = BrowserLifecycle(timeout_sec=5.0)
        session = BrowserSession(
            playwright=MagicMock(),
            context=MagicMock(),
            lifecycle=lifecycle,
        )
        self.assertGreater(session.remaining_ms(), 4000)
        self.assertLessEqual(session.remaining_ms(), 5000)

        lifecycle._start_time = time.monotonic() - 10.0
        self.assertEqual(session.remaining_ms(raise_if_expired=False), 0)
        with self.assertRaises(BrowserTimeoutError):
            session.remaining_ms(raise_if_expired=True)

    def test_new_page_configures_default_timeouts(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        mock_page = MagicMock()
        mock_ctx.new_page.return_value = mock_page

        lifecycle = BrowserLifecycle(timeout_sec=1.0)
        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            lifecycle=lifecycle,
        )

        page = session.new_page()
        self.assertEqual(page, mock_page)
        mock_page.set_default_timeout.assert_called_once()
        mock_page.set_default_navigation_timeout.assert_called_once()

        def_timeout = mock_page.set_default_timeout.call_args[0][0]
        nav_timeout = mock_page.set_default_navigation_timeout.call_args[0][0]
        self.assertLessEqual(def_timeout, 1000)
        self.assertGreater(def_timeout, 0)
        self.assertLessEqual(nav_timeout, 1000)
        self.assertGreater(nav_timeout, 0)
        self.assertIs(getattr(page, "_lifecycle", None), lifecycle)

    def test_session_goto_bounds_timeout_to_remaining_budget(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        mock_page = MagicMock()

        lifecycle = BrowserLifecycle(timeout_sec=1.0)
        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            lifecycle=lifecycle,
        )

        session.goto(mock_page, "https://example.com", default_timeout_ms=30000)
        mock_page.goto.assert_called_once()
        timeout = mock_page.goto.call_args.kwargs.get("timeout")
        self.assertIsNotNone(timeout)
        self.assertLessEqual(timeout, 1000)
        self.assertGreater(timeout, 0)

    def test_session_goto_slow_page_fails_within_budget_not_45s(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        mock_page = MagicMock()

        def slow_goto(url, timeout=45000, **kwargs):
            time.sleep(timeout / 1000.0)
            raise TimeoutError(f"Navigation timed out after {timeout}ms")

        mock_page.goto.side_effect = slow_goto

        lifecycle = BrowserLifecycle(timeout_sec=1.0)
        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            lifecycle=lifecycle,
        )

        start = time.monotonic()
        with self.assertRaises((BrowserTimeoutError, TimeoutError)):
            session.goto(mock_page, "https://slow-page.test", default_timeout_ms=45000)
        elapsed = time.monotonic() - start

        # Must fail within 1s + small grace budget (NOT 45 seconds)
        self.assertLess(elapsed, 2.0)
        self.assertGreaterEqual(elapsed, 0.8)

    def test_session_goto_expired_deadline_raises_immediately(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        mock_page = MagicMock()

        lifecycle = BrowserLifecycle(timeout_sec=1.0)
        lifecycle._start_time = time.monotonic() - 10.0
        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
            lifecycle=lifecycle,
        )

        with self.assertRaises(BrowserTimeoutError):
            session.goto(mock_page, "https://example.com")
        mock_page.goto.assert_not_called()

    def test_session_goto_closed_session_raises(self):
        mock_pw = MagicMock()
        mock_ctx = MagicMock()
        mock_page = MagicMock()

        session = BrowserSession(
            playwright=mock_pw,
            context=mock_ctx,
        )
        session.close()

        with self.assertRaises(RuntimeError):
            session.goto(mock_page, "https://example.com")


class TestRealBrowserNavigationDeadline(unittest.TestCase):
    def test_real_browser_navigation_timeout_with_timeout_sec_1(self):
        # Create a local socket that accepts connection but doesn't send HTTP response
        server_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        server_sock.bind(("127.0.0.1", 0))
        server_sock.listen(1)
        port = server_sock.getsockname()[1]
        stop_event = threading.Event()

        def hanging_server():
            try:
                server_sock.settimeout(4.0)
                conn, _ = server_sock.accept()
                while not stop_event.is_set():
                    time.sleep(0.05)
                conn.close()
            except Exception:
                pass

        t = threading.Thread(target=hanging_server, daemon=True)
        t.start()

        try:
            with launch_browser_session(headless=True, timeout_sec=10.0) as session:
                # Set a strict 1.0s remaining budget for real browser navigation
                session.lifecycle._start_time = time.monotonic()
                session.lifecycle.timeout_sec = 1.0
                page = session.new_page()

                start = time.monotonic()
                with self.assertRaises((BrowserTimeoutError, Exception)):
                    session.goto(page, f"http://127.0.0.1:{port}", default_timeout_ms=45000)
                elapsed = time.monotonic() - start

                # With timeoutSec=1, navigation MUST NOT wait 45,000ms; must fail within ~1s + small grace budget
                self.assertLess(elapsed, 2.5)
                self.assertGreaterEqual(elapsed, 0.7)
        finally:
            stop_event.set()
            server_sock.close()



if __name__ == "__main__":
    unittest.main()
