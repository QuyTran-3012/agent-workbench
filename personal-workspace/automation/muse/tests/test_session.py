"""Unit tests for automation.muse.session, mocking automation.browser.launch_browser_session
the same way automation/browser/tests/test_runtime.py mocks sync_playwright.
"""

import unittest
from unittest.mock import MagicMock, patch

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


if __name__ == "__main__":
    unittest.main()
