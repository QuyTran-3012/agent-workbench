"""Unit tests for automation.muse.session, mocking automation.browser.launch_browser_session
the same way automation/browser/tests/test_runtime.py mocks sync_playwright.
"""

import io
import os
import shutil
import tempfile
import threading
import time
import unittest
from contextlib import redirect_stderr
from unittest.mock import MagicMock, patch

from automation.browser.lifecycle import BrowserCancelledError, BrowserLifecycle
from automation.browser.profile import ProfileLock
from automation.browser.runtime import launch_browser_session
from automation.muse import pages
from automation.muse.errors import MuseError
from automation.muse.session import (
    MuseSession,
    check_session,
    generate_video,
    open_session,
    run_login,
)


class FakeLocator:
    """Minimal stand-in for a Playwright Locator: always visible/present unless told otherwise."""

    def __init__(self, visible=True, count=1, attrs=None):
        self._visible = visible
        self._count = count
        self._attrs = attrs or {}

    @property
    def first(self):
        return self

    @property
    def last(self):
        return self

    def hover(self):
        pass

    def click(self, **kwargs):
        pass

    def is_visible(self):
        return self._visible

    def wait_for(self, timeout=None):
        pass

    def get_attribute(self, name):
        return self._attrs.get(name)

    def fill(self, value):
        pass

    def press(self, key):
        pass

    def count(self):
        return self._count

    def filter(self, **kwargs):
        return self

    def element_handle(self):
        return None

    def locator(self, selector):
        return FakeLocator()

    def set_input_files(self, files):
        pass


class FakePage:
    """Minimal stand-in for a Playwright Page.

    `eval_map` maps an exact JS constant (from automation.muse.pages) to the value
    `page.evaluate(...)` should return for it; values may be callables for scenarios
    that need the result to change across calls (e.g. a loading -> idle transition).
    `wait_ok` controls whether `wait_for_function` succeeds or raises a timeout.
    """

    def __init__(
        self, eval_map=None, wait_ok=True, url="https://muse.ai/thread/new", on_wait_timeout=None
    ):
        self.eval_map = eval_map or {}
        self.wait_ok = wait_ok
        self.url = url
        self.keyboard = MagicMock()
        self.on_wait_timeout = on_wait_timeout
        self.wait_timeout_calls = 0

    def evaluate(self, expr, *args):
        value = self.eval_map.get(expr)
        if value is None:
            return None
        return value() if callable(value) else value

    def wait_for_function(self, expr, *, arg=None, timeout=None):
        if not self.wait_ok:
            raise TimeoutError(f"Timeout {timeout}ms exceeded")
        return None

    def wait_for_timeout(self, ms):
        self.wait_timeout_calls += 1
        if self.on_wait_timeout:
            self.on_wait_timeout()

    def wait_for_url(self, pattern, timeout=None):
        pass

    def locator(self, selector):
        return FakeLocator()

    def get_by_role(self, role):
        return FakeLocator()

    def reload(self):
        pass


class FakeContext:
    def __init__(self, pages=None):
        self.pages = pages or []
        self.request = MagicMock()
        self._close_handlers = []

    def on(self, event, handler):
        if event == "close":
            self._close_handlers.append(handler)

    def fire_close(self):
        for handler in list(self._close_handlers):
            handler()


class FakeBrowserSession:
    def __init__(self, page=None, context=None):
        self._page = page or FakePage()
        self.context = context or FakeContext(pages=[self._page])
        self.closed = False

    def new_page(self):
        return self._page

    def goto(self, page, url, **kwargs):
        pass

    def close(self):
        self.closed = True


class Toggle:
    """Returns `first` once, then `rest` forever after."""

    def __init__(self, first, rest):
        self._first = first
        self._rest = rest
        self._called = False

    def __call__(self):
        if not self._called:
            self._called = True
            return self._first
        return self._rest


def _stepping_clock(step=1.0):
    state = {"t": 0.0}

    def _time():
        state["t"] += step
        return state["t"]

    return _time


class TestOpenSessionLaunchOptions(unittest.TestCase):
    def test_hidden_session_never_uses_literal_headless(self):
        captured = {}

        def fake_launch(**kwargs):
            captured.update(kwargs)
            return FakeBrowserSession()

        with patch("automation.muse.session.launch_browser_session", fake_launch):
            open_session("D:/fake/profile", hidden=True)
        assert captured["headless"] is False
        assert any("--window-position=-32000" in a for a in captured["extra_launch_args"])

    def test_visible_session_also_never_uses_literal_headless(self):
        captured = {}

        def fake_launch(**kwargs):
            captured.update(kwargs)
            return FakeBrowserSession()

        with patch("automation.muse.session.launch_browser_session", fake_launch):
            open_session("D:/fake/profile", hidden=False)
        assert captured["headless"] is False
        assert not any("--window-position=-32000" in a for a in captured["extra_launch_args"])


class TestCheckSession(unittest.TestCase):
    def test_check_session_expired_on_chat_ui_timeout(self):
        page = FakePage()  # evaluate() returns None/falsy for both CHAT_UI_JS and LOGIN_PANE_JS
        with patch(
            "automation.muse.session.launch_browser_session",
            return_value=FakeBrowserSession(page),
        ), patch("automation.muse.session.time.time", side_effect=_stepping_clock(step=1.0)):
            result = check_session("D:/fake/profile", hidden=True)
        self.assertEqual(result, "expired")

    def test_check_session_ok_when_chat_ui_appears(self):
        page = FakePage(eval_map={pages.CHAT_UI_JS: True})
        with patch(
            "automation.muse.session.launch_browser_session",
            return_value=FakeBrowserSession(page),
        ):
            result = check_session("D:/fake/profile")
        self.assertEqual(result, "ok")

    def test_check_session_expired_on_sustained_login_pane(self):
        # CHAT_UI_JS stays falsy; LOGIN_PANE_JS is truthy on every poll, so the
        # 2.5s-sustained-login-pane branch should fire well before the 30s overall
        # chat-UI timeout would.
        page = FakePage(eval_map={pages.LOGIN_PANE_JS: True})
        fake_time = _stepping_clock(step=0.5)  # 500ms per call, matching the real poll interval
        with patch(
            "automation.muse.session.launch_browser_session",
            return_value=FakeBrowserSession(page),
        ), patch("automation.muse.session.time.time", side_effect=fake_time) as mock_time:
            result = check_session("D:/fake/profile", hidden=True)
        self.assertEqual(result, "expired")
        # The loop calls time.time() at least twice per iteration (the overall-timeout
        # check plus the "now" used for the 2.5s threshold); it must have returned
        # "expired" well before accumulating 30s of simulated time.
        total_simulated_ms = mock_time.call_count * 0.5 * 1000
        self.assertLess(total_simulated_ms, 30_000)


class TestGenerateVideo(unittest.TestCase):
    def test_generate_raises_delivery_not_confirmed(self):
        page = FakePage(
            eval_map={
                pages.REPLY_JS: "",
                pages.LOADING_JS: False,
                pages.NEW_VIDEO_JS: None,
                pages.QUICK_JS: [],
                pages.SEND_FAILED_JS: True,
            }
        )
        with self.assertRaises(MuseError) as ctx:
            generate_video(MagicMock(), page, "prompt", [], (0, 0), 60_000, "D:/fake/out.mp4")
        self.assertEqual(ctx.exception.code, "DELIVERY_NOT_CONFIRMED")

    def test_generate_returns_no_video_after_90s_idle(self):
        loading_toggle = Toggle(True, False)
        page = FakePage(
            eval_map={
                pages.REPLY_JS: "",
                pages.LOADING_JS: loading_toggle,
                pages.NEW_VIDEO_JS: None,
                pages.QUICK_JS: [],
                pages.SEND_FAILED_JS: False,
            }
        )
        with patch("automation.muse.session.time.time", side_effect=_stepping_clock(step=10.0)):
            result = generate_video(
                MagicMock(), page, "prompt", [], (0, 0), 10**9, "D:/fake/out.mp4"
            )
        self.assertEqual(result, {"kind": "no_video"})

    def test_generate_not_sent_when_box_stays_filled(self):
        page = FakePage(wait_ok=False)
        with self.assertRaises(MuseError) as ctx:
            generate_video(MagicMock(), page, "prompt", [], (0, 0), 60_000, "D:/fake/out.mp4")
        self.assertEqual(ctx.exception.code, "NOT_SENT")

    def test_generate_raises_without_out_path(self):
        page = FakePage()
        with self.assertRaises(ValueError):
            generate_video(MagicMock(), page, "prompt", [], (0, 0), 60_000, None)
        with self.assertRaises(ValueError):
            generate_video(MagicMock(), page, "prompt", [], (0, 0), 60_000, "")

    def test_generate_video_cancelled_promptly_by_should_stop(self):
        page = FakePage()
        with self.assertRaises(BrowserCancelledError):
            generate_video(
                MagicMock(),
                page,
                "prompt",
                [],
                (0, 0),
                60_000,
                "D:/fake/out.mp4",
                should_stop=lambda: True,
            )

    def test_generate_video_cancelled_during_polling_loop(self):
        # should_stop returns False initially during pre-checks, then True in wait loop
        stop_toggle = Toggle(False, True)
        page = FakePage(
            eval_map={
                pages.REPLY_JS: "",
                pages.LOADING_JS: False,
                pages.NEW_VIDEO_JS: None,
                pages.QUICK_JS: [],
                pages.SEND_FAILED_JS: False,
            }
        )
        with self.assertRaises(BrowserCancelledError):
            generate_video(
                MagicMock(),
                page,
                "prompt",
                [],
                (0, 0),
                60_000,
                "D:/fake/out.mp4",
                should_stop=stop_toggle,
            )

    def test_generate_video_stepped_wait_unblocks_promptly_when_transport_fails_and_no_pids(self):
        """Proves that even when transport stop is unavailable and no process PIDs exist,

        a blocking wait_for call exits in <= 1.0s via stepped wait upon should_stop().
        """
        class FakeSlowLocator:
            def __init__(self):
                self.calls = 0

            def wait_for(self, timeout=None):
                self.calls += 1
                time.sleep(min(0.2, (timeout or 400) / 1000.0))
                raise TimeoutError("Element not found")

        page = MagicMock()
        slow_locator = FakeSlowLocator()
        page.get_by_role.return_value.last = slow_locator

        stop_event = threading.Event()

        def background_stop():
            time.sleep(0.3)
            stop_event.set()

        th = threading.Thread(target=background_stop, daemon=True)
        th.start()

        start = time.time()
        with self.assertRaises(BrowserCancelledError):
            generate_video(
                MagicMock(),
                page,
                "prompt",
                [],
                (0, 0),
                60_000,
                "D:/fake/out.mp4",
                should_stop=stop_event.is_set,
            )
        elapsed = time.time() - start
        th.join(timeout=1.0)
        # Stepped wait exited promptly (< 1.2s instead of full 60s)
        self.assertLess(elapsed, 1.2)
        self.assertGreaterEqual(slow_locator.calls, 1)


class TestMuseSessionReload(unittest.TestCase):
    def test_reload_detects_fresh_chat_from_thread_new_url(self):
        page = FakePage(url="https://muse.ai/thread/new")
        session = MuseSession(FakeBrowserSession(page), page)
        self.assertEqual(session.reload(), {"fresh_chat": True})

    def test_reload_keeps_existing_thread(self):
        page = FakePage(url="https://muse.ai/thread/abc123")
        session = MuseSession(FakeBrowserSession(page), page)
        self.assertEqual(session.reload(), {"fresh_chat": False})


class TestRunLogin(unittest.TestCase):
    def test_run_login_returns_when_user_closes_window(self):
        context = FakeContext()
        page = FakePage(
            eval_map={pages.CHAT_UI_JS: False}, on_wait_timeout=context.fire_close
        )
        context.pages = [page]
        bsession = FakeBrowserSession(page, context)
        with patch("automation.muse.session.launch_browser_session", return_value=bsession):
            run_login("D:/fake/profile", max_ms=60_000, poll_ms=10)
        # The context "closed" itself (user closed the window); run_login must not
        # call bsession.close() a second time, and it must have returned promptly
        # (one poll tick), not kept polling.
        self.assertFalse(bsession.closed)
        self.assertEqual(page.wait_timeout_calls, 1)

    def test_run_login_closes_window_itself_once_chat_ui_appears(self):
        page = FakePage(eval_map={pages.CHAT_UI_JS: True})
        bsession = FakeBrowserSession(page)
        logs = []
        with patch(
            "automation.muse.session.launch_browser_session", return_value=bsession
        ), patch("automation.muse.session.keep_chat_panel"):
            run_login(
                "D:/fake/profile",
                max_ms=60_000,
                poll_ms=10,
                on_log=logs.append,
                auto_close_after_ms=0,
            )
        self.assertTrue(bsession.closed)
        self.assertEqual(page.wait_timeout_calls, 1)
        self.assertTrue(any("tự đóng" in m for m in logs))

    def test_run_login_keeps_waiting_when_auto_close_disabled(self):
        context = FakeContext()
        page = FakePage(
            eval_map={pages.CHAT_UI_JS: True}, on_wait_timeout=context.fire_close
        )
        context.pages = [page]
        bsession = FakeBrowserSession(page, context)
        with patch(
            "automation.muse.session.launch_browser_session", return_value=bsession
        ), patch("automation.muse.session.keep_chat_panel"):
            run_login("D:/fake/profile", max_ms=60_000, poll_ms=10, auto_close_after_ms=None)
        # Only the user closing the window ends it.
        self.assertFalse(bsession.closed)

    def test_run_login_stops_promptly_when_should_stop_returns_true(self):
        page = FakePage(eval_map={pages.CHAT_UI_JS: False})
        bsession = FakeBrowserSession(page)
        with patch("automation.muse.session.launch_browser_session", return_value=bsession):
            run_login("D:/fake/profile", max_ms=60_000, poll_ms=2000, should_stop=lambda: True)
        # should_stop breaks the loop before any wait; run_login closes the browser itself.
        self.assertTrue(bsession.closed)
        self.assertEqual(page.wait_timeout_calls, 0)

    def test_run_login_returns_at_deadline_without_hanging(self):
        page = FakePage(eval_map={pages.CHAT_UI_JS: False})
        bsession = FakeBrowserSession(page)
        with patch(
            "automation.muse.session.launch_browser_session", return_value=bsession
        ), patch("automation.muse.session.time.time", side_effect=_stepping_clock(step=1.0)):
            run_login("D:/fake/profile", max_ms=1)  # 1ms deadline; clock jumps 1s/call
        self.assertTrue(bsession.closed)
        self.assertEqual(page.wait_timeout_calls, 0)


class TestMuseSessionAbort(unittest.TestCase):
    def test_muse_session_abort_calls_transport_request_stop_and_lifecycle(self):
        page = FakePage()
        bsession = FakeBrowserSession(page)
        bsession._playwright = MagicMock()
        mock_transport = MagicMock()
        bsession._playwright._impl_obj._connection._transport = mock_transport
        mock_lifecycle = MagicMock()
        mock_lifecycle.kill_tracked_pids.return_value = {
            "targeted_pids": [1234],
            "confirmed_killed": [1234],
            "failed_to_kill": [],
            "all_dead": True,
        }
        bsession.lifecycle = mock_lifecycle

        session = MuseSession(bsession, page)
        outcome = session.abort()

        self.assertTrue(mock_transport.request_stop.called)
        self.assertTrue(mock_lifecycle.cancel.called)
        self.assertTrue(outcome["transport_stopped"])
        self.assertTrue(outcome["lifecycle_cancelled"])
        self.assertTrue(outcome["pids_killed"])
        self.assertEqual(outcome["pids_confirmed_killed"], [1234])
        self.assertEqual(outcome["errors"], [])

    def test_muse_session_abort_captures_errors_when_transport_fails(self):
        page = FakePage()
        bsession = FakeBrowserSession(page)
        bsession._playwright = MagicMock()
        mock_transport = MagicMock()
        mock_transport.request_stop.side_effect = RuntimeError("Broken pipe")
        bsession._playwright._impl_obj._connection._transport = mock_transport
        mock_lifecycle = MagicMock()
        bsession.lifecycle = mock_lifecycle

        session = MuseSession(bsession, page)
        outcome = session.abort()

        self.assertFalse(outcome["transport_stopped"])
        self.assertTrue(any("Broken pipe" in err for err in outcome["errors"]))

    def test_muse_session_abort_reports_when_no_transport_and_no_lifecycle(self):
        page = FakePage()
        bsession = FakeBrowserSession(page)
        bsession._playwright = None
        bsession.lifecycle = None

        session = MuseSession(bsession, page)
        outcome = session.abort()

        self.assertFalse(outcome["transport_stopped"])
        self.assertFalse(outcome["pids_killed"])
        self.assertTrue(any("unavailable" in err for err in outcome["errors"]))

    def test_muse_session_abort_verified_pids_when_kill_swallowed_or_process_remains_alive(self):
        page = FakePage()
        bsession = FakeBrowserSession(page)
        bsession._playwright = None
        mock_lifecycle = MagicMock()
        mock_lifecycle.kill_tracked_pids.return_value = {
            "targeted_pids": [999999],
            "confirmed_killed": [],
            "failed_to_kill": [999999],
            "all_dead": False,
        }
        bsession.lifecycle = mock_lifecycle

        session = MuseSession(bsession, page)
        outcome = session.abort()

        self.assertFalse(outcome["pids_killed"])
        self.assertEqual(outcome["pids_failed_to_kill"], [999999])
        self.assertTrue(any("failed to terminate" in err for err in outcome["errors"]))


class TestRealPlaywrightAbort(unittest.TestCase):
    def test_real_playwright_abort_unblocks_blocking_wait(self):
        """Verifies in an isolated environment that:
        1. A blocking Playwright wait exits promptly upon session.abort().
        2. Creator thread completes full cleanup.
        3. Associated driver and browser processes are verified terminated.
        4. Profile lock is released and can be reacquired.
        5. Zero 'Future exception was never retrieved' warnings are emitted to stderr.
        Runs in an isolated headless Chromium environment without network or Muse login.
        """
        temp_dir = tempfile.mkdtemp(prefix="test_pw_isolated_")
        stderr_buf = io.StringIO()
        try:
            with redirect_stderr(stderr_buf):
                bsession = launch_browser_session(profile_dir=temp_dir, headless=True)
                page = bsession.new_page()
                session = MuseSession(bsession, page)

                proc = bsession._playwright._impl_obj._connection._transport._proc
                driver_pid = proc.pid
                self.assertIsNotNone(driver_pid)

                child_pids = BrowserLifecycle.find_child_pids(driver_pid)

                abort_outcome = []
                unblocked = threading.Event()
                duration = []

                def background_abort():
                    time.sleep(0.2)
                    t0 = time.time()
                    res = session.abort()
                    abort_outcome.append(res)
                    unblocked.wait(timeout=5.0)
                    duration.append(time.time() - t0)

                th = threading.Thread(target=background_abort, daemon=True)
                th.start()

                caught_ex = None
                try:
                    page.wait_for_selector("#never-exists-element", timeout=15000)
                except Exception as ex:
                    unblocked.set()
                    caught_ex = ex

                th.join(timeout=2.0)
                self.assertTrue(unblocked.is_set())
                self.assertIsNotNone(caught_ex)
                self.assertLess(duration[0], 0.5)
                self.assertTrue(abort_outcome[0]["transport_stopped"])

                # Creator thread completes cleanup
                bsession.close()
                self.assertTrue(bsession._is_closed)

                # Wait briefly for process reap
                time.sleep(0.3)

                # Verify driver and child processes are confirmed dead
                self.assertFalse(BrowserLifecycle._is_pid_alive(driver_pid))
                for cpid in child_pids:
                    self.assertFalse(BrowserLifecycle._is_pid_alive(cpid))

                # Verify profile lock is released and can be reacquired
                self.assertFalse(bsession._profile_lock.is_locked)
                test_lock = ProfileLock(temp_dir)
                test_lock.acquire()
                test_lock.release()
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

        stderr_output = stderr_buf.getvalue()
        # Verify NO unhandled future warnings on stderr
        self.assertNotIn("Future exception was never retrieved", stderr_output)


if __name__ == "__main__":
    unittest.main()
