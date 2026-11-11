"""Python port of `app/src/modules/studio/muse/driver.ts`'s Playwright control flow.

Builds on `automation.browser.launch_browser_session` (the only module allowed
to call `sync_playwright()`/`chromium.launch*`). Everything here is page-level
Muse business logic: selectors, polling loops, the blob-url-vs-direct-url video
fetch, and the launch-option fix for the hidden-mode regression described in
`docs/superpowers/plans/2026-11-11-youtube-studio-muse-python-migration.md`
("Global Constraints").
"""

from __future__ import annotations

import base64
import random
import re
import time
from typing import Any, Callable, Dict, List, Optional

from automation.browser import launch_browser_session

from .errors import MuseError
from .pages import (
    CHAT_UI_JS,
    CONFIRM_TEXT,
    LOADING_JS,
    LOGIN_PANE_JS,
    MARK_JS,
    NEW_VIDEO_JS,
    PLUS,
    PREFIX,
    QUICK_JS,
    REPLY_JS,
    ROW,
    SEND_FAILED_JS,
    SWITCHER,
)

# shortcut: literal headless=True on Windows + channel="chrome" + launch_persistent_context
# still shows a visible window/taskbar icon (regression found live 2026-11-11). "Hidden" mode
# is therefore headful but parked off-screen, never real headless, per plan's Global Constraints.
HIDDEN_CHROME_ARGS = ["--window-position=-32000,-32000", "--window-size=1280,800"]
VISIBLE_CHROME_ARGS = ["--window-position=80,60", "--window-size=1200,800"]

# Chrome desktop UA chuẩn thay cho UA mặc định của phiên ẩn (vd. nếu Chromium tự gắn cờ tự động hóa).
HIDDEN_CHROME_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/134.0.0.0 Safari/537.36"
)

_OPEN_SESSION_TIMEOUT_SEC = 3600.0  # a Muse chat session can run for many minutes across calls
_CHECK_SESSION_TIMEOUT_SEC = 60.0


def _pause(page: Any, lo: float = 1.0, hi: float = 2.5) -> None:
    page.wait_for_timeout((random.random() * (hi - lo) + lo) * 1000)


def _human_click(page: Any, loc: Any) -> None:
    loc.hover()
    _pause(page, 0.4, 1.2)
    loc.click()
    _pause(page)


def _is_timeout_error(err: BaseException) -> bool:
    return "timeout" in type(err).__name__.lower() or "timeout" in str(err).lower()


def _build_launch_kwargs(profile_dir: str, hidden: bool, timeout_sec: float) -> Dict[str, Any]:
    return {
        "profile_dir": profile_dir,
        # Never literal headless=True (see module docstring) — hidden mode is off-screen instead.
        "headless": False,
        "channel": "chrome",
        "viewport": {"width": 1280, "height": 800} if hidden else None,
        "user_agent": HIDDEN_CHROME_UA if hidden else None,
        "extra_launch_args": list(HIDDEN_CHROME_ARGS if hidden else VISIBLE_CHROME_ARGS),
        "timeout_sec": timeout_sec,
    }


def _first_page(bsession: Any) -> Any:
    pages = bsession.context.pages
    return pages[0] if pages else bsession.new_page()


def keep_chat_panel(page: Any) -> bool:
    try:
        page.wait_for_function(CHAT_UI_JS, timeout=60_000)
    except Exception as err:
        if _is_timeout_error(err):
            raise MuseError("SESSION_EXPIRED", "Không thấy giao diện chat sau 60 s") from err
        raise

    plus = page.locator(PLUS).first
    if plus.is_visible():
        return False

    _human_click(page, page.locator(SWITCHER).first)
    plus.wait_for(timeout=10_000)
    _human_click(page, page.locator('[data-testid="hatch-side-chats-options"]').first)
    items = page.get_by_role("menuitemcheckbox")
    items.first.wait_for(timeout=10_000)
    named = items.filter(has_text=re.compile("keep chat panel", re.IGNORECASE))
    item = named.first if named.count() > 0 else items.first
    if item.get_attribute("aria-checked") != "true":
        _human_click(page, item)
    if items.first.is_visible():
        page.keyboard.press("Escape")
        _pause(page)
    return True


def _thread_menu(page: Any, row: Any, action: str) -> None:
    row.hover()
    _pause(page, 0.4, 1.0)
    row.click(button="right")
    _pause(page, 0.6, 1.2)
    _human_click(
        page,
        page.locator(
            f'[role="menu"] [data-pel-click="chat_thread_{action}_open"], '
            f'[role="menu"] [data-pel-click="chat_thread_{action}_click"]'
        ).first,
    )


def ensure_name(page: Any, name: str) -> bool:
    row = page.locator(f'{ROW}[aria-current="page"]').first
    if row.count() == 0:
        return False
    title = row.locator("span[title]").first.get_attribute("title")
    if title == name:
        return True
    _thread_menu(page, row, "rename")
    box = page.locator('[data-testid="hatch-thread-rename-input"]')
    box.fill(name)
    _pause(page, 0.4, 1.0)
    box.press("Enter")
    _pause(page)
    return True


def _new_chat(page: Any) -> None:
    try:
        page.wait_for_function(CHAT_UI_JS, timeout=30_000)
    except Exception as err:
        raise MuseError("SESSION_EXPIRED", "Không thấy giao diện chat sau 30 s") from err

    plus = page.locator(PLUS).first
    if not plus.is_visible():
        _human_click(page, page.locator(SWITCHER).first)

    section = page.locator(f"section:has({PLUS}) h3 button[aria-expanded]").first
    if section.count() > 0 and section.get_attribute("aria-expanded") == "false":
        _human_click(page, section)
        handle = section.element_handle()
        if handle:
            page.wait_for_function(
                "(b) => b?.getAttribute('aria-expanded') === 'true'", arg=handle, timeout=10_000
            )

    _human_click(page, plus)
    page.wait_for_url("**/thread/new", timeout=15_000)
    page.wait_for_function(
        "() => !document.querySelector('.hatch-chat-groupable-bubble')", timeout=15_000
    )


def _detect_login_pane_or_chat_ui(page: Any, timeout_ms: int) -> str:
    """Single-threaded stand-in for `driver.ts`'s `Promise.race` between `CHAT_UI_JS`
    readiness and `detectLoginPaneQuickly`'s 2.5s-sustained `LOGIN_PANE_JS` sighting.

    Playwright's sync API must run on its creator thread, so this races the two
    conditions by polling both every 500ms instead of two real concurrent waits.
    """
    start = time.time()
    login_seen_at: Optional[float] = None
    while True:
        now = time.time()
        if (now - start) * 1000 > timeout_ms:
            return "expired"
        try:
            if page.evaluate(CHAT_UI_JS):
                return "ok"
        except Exception:
            pass  # trang có thể đang điều hướng
        try:
            on_login = bool(page.evaluate(LOGIN_PANE_JS))
        except Exception:
            on_login = False
        if on_login:
            if login_seen_at is None:
                login_seen_at = now
            elif (now - login_seen_at) * 1000 >= 2_500:
                return "expired"
        else:
            login_seen_at = None
        page.wait_for_timeout(500)


def generate_video(
    context: Any,
    page: Any,
    prompt: str,
    images: List[str],
    delay_ms: tuple,
    timeout_ms: int,
    out_path: str,
    chat_name: Optional[str] = None,
    on_log: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    if not out_path:
        raise ValueError("generate_video requires a non-empty out_path to write video bytes to")

    box = page.get_by_role("textbox").last
    box.wait_for(timeout=60_000)

    if images:
        page.locator("input[type=file]").first.set_input_files(images)

    min_delay, max_delay = delay_ms
    page.wait_for_timeout(min_delay + random.random() * (max_delay - min_delay))

    _human_click(page, box)
    box.fill(prompt)
    _pause(page)
    box.press("Enter")

    box_handle = box.element_handle()
    try:
        page.wait_for_function(
            "(b) => !b?.textContent?.trim() && !(b && b.value)", arg=box_handle, timeout=30_000
        )
    except Exception as err:
        raise MuseError(
            "NOT_SENT", "Muse chưa gửi tin: chữ vẫn nằm trong ô nhập sau khi bấm Enter"
        ) from err

    prompt_prefix = prompt[:PREFIX]
    page.wait_for_function(MARK_JS, arg=prompt_prefix, timeout=30_000)

    start_time = time.time()
    src: Optional[str] = None
    seen_reply = ""
    was_loading = False
    idle_since: Optional[float] = None
    confirmed = False
    name_check_pending = bool(chat_name)

    while src is None and (time.time() - start_time) * 1000 <= timeout_ms:
        page.wait_for_timeout(5000)
        now = time.time()

        page.evaluate(MARK_JS, prompt_prefix)

        if name_check_pending and chat_name and (now - start_time) * 1000 > 20_000:
            if ensure_name(page, chat_name):
                name_check_pending = False

        reply = page.evaluate(REPLY_JS) or ""
        loading = bool(page.evaluate(LOADING_JS))
        if loading != was_loading:
            if on_log:
                on_log("Muse đang xử lý..." if loading else "Muse hết loading, kiểm tra video")
            was_loading = loading
            idle_since = None if loading else now

        if reply and reply != seen_reply:
            delta = reply[len(seen_reply):] if reply.startswith(seen_reply) else reply
            clean_delta = re.sub(r"^\s*\|\s*", "", delta).strip()
            if clean_delta and on_log:
                on_log(f"Muse: {clean_delta}")
            seen_reply = reply

        if not loading:
            src = page.evaluate(NEW_VIDEO_JS)

        if not src and not loading and not confirmed:
            opts = page.evaluate(QUICK_JS)
            if opts:
                if on_log:
                    on_log(f'Muse hỏi lại ({" / ".join(opts)}), gửi: "{CONFIRM_TEXT}"')
                _human_click(page, box)
                box.fill(CONFIRM_TEXT)
                _pause(page)
                box.press("Enter")
                confirmed = True
                idle_since = now
                continue

        if not src and idle_since is not None and (now - idle_since) * 1000 > 90_000:
            return {"kind": "no_video"}

        if not src and page.evaluate(SEND_FAILED_JS):
            raise MuseError("DELIVERY_NOT_CONFIRMED", "Muse báo 'Delivery not confirmed'")

    if not src:
        return {"kind": "no_video"}

    if name_check_pending and chat_name:
        ensure_name(page, chat_name)

    dims = page.evaluate(
        """() => {
    const a = document.querySelector('[data-muse-anchor]');
    if (!a) return null;
    const v = [...document.querySelectorAll('video')].find(
        (vid) =>
            Boolean(a.compareDocumentPosition(vid) & Node.DOCUMENT_POSITION_FOLLOWING) &&
            Boolean(vid.currentSrc || vid.src) &&
            Math.max(vid.videoWidth, vid.videoHeight) >= 640
    );
    return v ? { width: v.videoWidth, height: v.videoHeight } : null;
}"""
    )
    width = dims["width"] if dims else 0
    height = dims["height"] if dims else 0

    if src.startswith("blob:"):
        b64 = page.evaluate(
            """async (source) => {
    const resp = await fetch(source);
    const buf = await resp.arrayBuffer();
    let s = '';
    const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i += 0x8000) {
        s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    }
    return btoa(s);
}""",
            src,
        )
        video_bytes = base64.b64decode(b64)
    else:
        resp = context.request.get(src)
        if not resp.ok:
            raise RuntimeError(f"Tải video lỗi HTTP {resp.status}: {src}")
        video_bytes = resp.body()

    with open(out_path, "wb") as f:
        f.write(video_bytes)

    return {
        "kind": "video",
        "width": width,
        "height": height,
        "gen_ms": int((time.time() - start_time) * 1000),
    }


class MuseSession:
    """Mirrors `types.ts`'s `MuseSession` interface for a single open Muse chat."""

    def __init__(self, bsession: Any, page: Any):
        self._bsession = bsession
        self._page = page
        self._closed = False

    def new_chat(self) -> None:
        _new_chat(self._page)

    def reload(self) -> Dict[str, bool]:
        self._page.reload()
        url = self._page.url
        fresh_chat = "/thread/" not in url or url.endswith("/thread/new")
        if fresh_chat:
            _new_chat(self._page)
        return {"fresh_chat": fresh_chat}

    def generate(
        self,
        prompt: str,
        images: List[str],
        delay_ms: tuple,
        timeout_ms: int,
        out_path: str,
        chat_name: Optional[str] = None,
        on_log: Optional[Callable[[str], None]] = None,
    ) -> Dict[str, Any]:
        return generate_video(
            self._bsession.context,
            self._page,
            prompt,
            images,
            delay_ms,
            timeout_ms,
            out_path,
            chat_name=chat_name,
            on_log=on_log,
        )

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        self._bsession.close()


def open_session(profile_dir: str, hidden: bool) -> MuseSession:
    bsession = launch_browser_session(
        **_build_launch_kwargs(profile_dir, hidden, _OPEN_SESSION_TIMEOUT_SEC)
    )
    try:
        page = _first_page(bsession)
        bsession.goto(page, "https://muse.ai/")
        keep_chat_panel(page)
        return MuseSession(bsession, page)
    except Exception:
        bsession.close()
        raise


def run_login(
    profile_dir: str,
    max_ms: int,
    poll_ms: int = 2000,
    should_stop: Optional[Callable[[], bool]] = None,
    on_log: Optional[Callable[[str], None]] = None,
) -> None:
    """Ports `driver.ts`'s `playwrightMuse.login` (user-facing login window).

    Always headful and on-screen (never the off-screen "hidden" launch options —
    this path exists specifically so the user can see and interact with the
    real Chrome window). Polls every `poll_ms` until the user closes the
    window, `should_stop()` returns True, or `max_ms` elapses; keeps the chat
    panel pinned once the chat UI first appears, same as the TS driver.
    """
    bsession = launch_browser_session(
        **_build_launch_kwargs(profile_dir, False, _OPEN_SESSION_TIMEOUT_SEC)
    )
    is_closed = False

    def _on_close(*_args: Any) -> None:
        nonlocal is_closed
        is_closed = True

    try:
        try:
            bsession.context.on("close", _on_close)
        except Exception:
            pass

        page = _first_page(bsession)
        bsession.goto(page, "https://muse.ai/")

        deadline = time.time() + max_ms / 1000
        panel_kept = False
        while not is_closed and time.time() < deadline:
            if should_stop and should_stop():
                break
            if not panel_kept:
                try:
                    if page.evaluate(CHAT_UI_JS):
                        panel_kept = True
                        try:
                            keep_chat_panel(page)
                        except Exception:
                            pass
                except Exception:
                    pass  # trang có thể đang chuyển hướng OAuth hoặc cửa sổ đang đóng
            wait_s = min(poll_ms / 1000, max(0.0, deadline - time.time()))
            if wait_s <= 0:
                break
            page.wait_for_timeout(wait_s * 1000)
    finally:
        if not is_closed:
            bsession.close()


def check_session(profile_dir: str, hidden: bool = True) -> str:
    try:
        bsession = launch_browser_session(
            **_build_launch_kwargs(profile_dir, hidden, _CHECK_SESSION_TIMEOUT_SEC)
        )
    except Exception:
        return "expired"
    try:
        page = _first_page(bsession)
        bsession.goto(page, "https://muse.ai/")
        return _detect_login_pane_or_chat_ui(page, timeout_ms=30_000)
    except Exception:
        return "expired"
    finally:
        bsession.close()
