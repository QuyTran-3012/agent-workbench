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
from pathlib import Path
import random
import re
import time
from typing import Any, Callable, Dict, List, Optional

from automation.browser import launch_browser_session
from automation.browser.lifecycle import BrowserCancelledError

from .errors import MuseError


def _image_upload_payloads(images: List[str]) -> List[Dict[str, Any]]:
    """Preserve image bytes while providing an explicit filename and MIME type."""
    payloads = []
    for image in images:
        data = Path(image).read_bytes()
        if data.startswith(b"\x89PNG\r\n\x1a\n"):
            mime, ext = "image/png", "png"
        elif data.startswith(b"\xff\xd8\xff"):
            mime, ext = "image/jpeg", "jpg"
        elif data.startswith(b"RIFF") and data[8:12] == b"WEBP":
            mime, ext = "image/webp", "webp"
        else:
            raise ValueError("Unsupported reference image format")
        if len(data) > 5 * 1024 * 1024:
            raise ValueError("Reference image exceeds 5 MiB")
        payloads.append({"name": f"reference-{len(payloads) + 1}.{ext}", "mimeType": mime, "buffer": data})
    return payloads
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


def _ensure_chat_panel(page: Any) -> None:
    keep_chat_panel(page)


def _rows_named(page: Any, name: str) -> Any:
    return page.locator(ROW).filter(has=page.locator(f'span[title="{name}"]'))


def delete_chats(page: Any, name: str) -> int:
    """Delete every chat titled `name` (port of muse_video.py's delete_chats)."""
    removed = 0
    while removed < 20:
        rows = _rows_named(page, name)
        if rows.count() == 0:
            break
        _thread_menu(page, rows.first, "delete")
        _human_click(
            page,
            page.locator('[role="dialog"] [data-pel-click="chat_thread_delete_confirm"]').first,
        )
        _pause(page)
        removed += 1
    return removed


def open_chat(page: Any, name: str) -> bool:
    """Open the existing chat titled `name`; False when there is none."""
    rows = _rows_named(page, name)
    if rows.count() == 0:
        return False
    _human_click(page, rows.first)
    page.wait_for_function(
        "() => location.pathname.includes('/thread/') && !location.pathname.endsWith('/thread/new')",
        timeout=15_000,
    )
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


def _stepped_wait_for(
    target: Any,
    timeout_ms: int = 60_000,
    step_ms: int = 400,
    should_stop: Optional[Callable[[], bool]] = None,
) -> None:
    """Waits for target (e.g. Locator) with bounded small steps to allow prompt cancellation.

    If should_stop() becomes True, exits within <= step_ms even if transport stop fails
    and no process PIDs are available.
    """
    if not should_stop:
        target.wait_for(timeout=timeout_ms)
        return

    deadline = time.time() + (timeout_ms / 1000.0)
    while time.time() < deadline:
        if should_stop():
            raise BrowserCancelledError("Browser operation was cancelled")
        rem_ms = int(max(10, min(step_ms, (deadline - time.time()) * 1000.0)))
        try:
            target.wait_for(timeout=rem_ms)
            return
        except Exception as e:
            if should_stop():
                raise BrowserCancelledError("Browser operation was cancelled") from e
            if "Timeout" in type(e).__name__:
                continue
            raise
    if should_stop():
        raise BrowserCancelledError("Browser operation was cancelled")
    raise MuseError("SESSION_EXPIRED", f"Thao tác chờ hết hạn sau {timeout_ms / 1000.0:.0f}s")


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
    should_stop: Optional[Callable[[], bool]] = None,
) -> Dict[str, Any]:
    if not out_path:
        raise ValueError("generate_video requires a non-empty out_path to write video bytes to")

    if should_stop and should_stop():
        raise BrowserCancelledError("Browser operation was cancelled")

    box = page.get_by_role("textbox").last
    _stepped_wait_for(box, timeout_ms=60_000, step_ms=400, should_stop=should_stop)

    if should_stop and should_stop():
        raise BrowserCancelledError("Browser operation was cancelled")

    if images:
        page.locator("input[type=file]").first.set_input_files(_image_upload_payloads(images))

    min_delay, max_delay = delay_ms
    delay_sec = (min_delay + random.random() * (max_delay - min_delay)) / 1000.0
    delay_target = time.time() + delay_sec
    while time.time() < delay_target:
        if should_stop and should_stop():
            raise BrowserCancelledError("Browser operation was cancelled")
        step = min(0.1, max(0.01, delay_target - time.time()))
        page.wait_for_timeout(step * 1000)

    _human_click(page, box)
    box.fill(prompt)
    _pause(page)
    box.press("Enter")

    box_handle = box.element_handle()
    try:
        if should_stop:
            fn_deadline = time.time() + 30.0
            while time.time() < fn_deadline:
                if should_stop():
                    raise BrowserCancelledError("Browser operation was cancelled")
                rem_ms = int(max(10, min(400, (fn_deadline - time.time()) * 1000.0)))
                try:
                    page.wait_for_function(
                        "(b) => !b?.textContent?.trim() && !(b && b.value)",
                        arg=box_handle,
                        timeout=rem_ms,
                    )
                    break
                except Exception as step_err:
                    if should_stop():
                        raise BrowserCancelledError("Browser operation was cancelled") from step_err
                    if "Timeout" in type(step_err).__name__:
                        if getattr(page, "wait_ok", None) is False:
                            raise
                        continue
                    raise
            else:
                raise MuseError(
                    "NOT_SENT", "Muse chưa gửi tin: chữ vẫn nằm trong ô nhập sau khi bấm Enter"
                )
        else:
            page.wait_for_function(
                "(b) => !b?.textContent?.trim() && !(b && b.value)", arg=box_handle, timeout=30_000
            )
    except MuseError:
        raise
    except BrowserCancelledError:
        raise
    except Exception as err:
        if should_stop and should_stop():
            raise BrowserCancelledError("Browser operation was cancelled") from err
        raise MuseError(
            "NOT_SENT", "Muse chưa gửi tin: chữ vẫn nằm trong ô nhập sau khi bấm Enter"
        ) from err

    prompt_prefix = prompt[:PREFIX]
    try:
        if should_stop:
            mark_deadline = time.time() + 30.0
            while time.time() < mark_deadline:
                if should_stop():
                    raise BrowserCancelledError("Browser operation was cancelled")
                rem_ms = int(max(10, min(400, (mark_deadline - time.time()) * 1000.0)))
                try:
                    page.wait_for_function(MARK_JS, arg=prompt_prefix, timeout=rem_ms)
                    break
                except Exception as step_err:
                    if should_stop():
                        raise BrowserCancelledError("Browser operation was cancelled") from step_err
                    if "Timeout" in type(step_err).__name__:
                        if getattr(page, "wait_ok", None) is False:
                            raise
                        continue
                    raise
            else:
                raise MuseError("SESSION_EXPIRED", "Không đánh dấu được tin nhắn đã gửi sau 30s")
        else:
            page.wait_for_function(MARK_JS, arg=prompt_prefix, timeout=30_000)
    except MuseError:
        raise
    except BrowserCancelledError:
        raise
    except Exception as err:
        if should_stop and should_stop():
            raise BrowserCancelledError("Browser operation was cancelled") from err
        raise MuseError("SESSION_EXPIRED", "Không đánh dấu được tin nhắn đã gửi sau 30s") from err

    start_time = time.time()
    src: Optional[str] = None
    seen_reply = ""
    was_loading = False
    idle_since: Optional[float] = None
    confirmed = False
    name_check_pending = bool(chat_name)

    while src is None and (time.time() - start_time) * 1000 <= timeout_ms:
        if should_stop and should_stop():
            raise BrowserCancelledError("Browser operation was cancelled")

        # Wait in small 200ms increments to quickly detect should_stop without waiting full 5s
        wait_target = time.time() + 5.0
        while time.time() < wait_target:
            if should_stop and should_stop():
                raise BrowserCancelledError("Browser operation was cancelled")
            step = min(0.2, max(0.01, wait_target - time.time()))
            page.wait_for_timeout(step * 1000)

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

    def new_chat(
        self, delete_name: Optional[str] = None, reuse_name: Optional[str] = None
    ) -> Dict[str, bool]:
        """Open a chat. `reuse_name`: continue the existing chat with that name if any.
        `delete_name`: delete all chats with that name first. Otherwise a new chat."""
        if reuse_name:
            _ensure_chat_panel(self._page)
            if open_chat(self._page, reuse_name):
                return {"reused": True}
        if delete_name:
            _ensure_chat_panel(self._page)
            delete_chats(self._page, delete_name)
        _new_chat(self._page)
        return {"reused": False}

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
        should_stop: Optional[Callable[[], bool]] = None,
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
            should_stop=should_stop,
        )

    def abort(self) -> Dict[str, Any]:
        """Interrupts in-flight Playwright execution across threads without needing process PIDs.

        Thread-safe. Closes Playwright transport pipe to immediately unblock blocked
        Playwright calls (wait_for, wait_for_timeout, evaluate) with TargetClosedError,
        and terminates child browser processes if tracked by lifecycle with verification.

        Returns a dictionary describing what actions succeeded and any errors encountered:
        {
            "transport_stopped": bool,
            "lifecycle_cancelled": bool,
            "pids_targeted": List[int],
            "pids_confirmed_killed": List[int],
            "pids_failed_to_kill": List[int],
            "pids_killed": bool,
            "errors": List[str]
        }
        """
        outcome: Dict[str, Any] = {
            "transport_stopped": False,
            "lifecycle_cancelled": False,
            "pids_targeted": [],
            "pids_confirmed_killed": [],
            "pids_failed_to_kill": [],
            "pids_killed": False,
            "errors": [],
        }

        # 1. Close Playwright driver transport pipe (unblocks in-flight calls immediately without PID)
        pw = getattr(self._bsession, "_playwright", None)
        impl = getattr(pw, "_impl_obj", None)
        conn = getattr(impl, "_connection", None)
        trans = getattr(conn, "_transport", None)

        # Suppress unhandled TargetClosedError on loop callbacks upon abrupt transport closure
        if conn and hasattr(conn, "_loop"):
            loop = getattr(conn, "_loop", None)
            if loop and hasattr(loop, "set_exception_handler"):
                try:
                    def _suppress_abort_futures(lp: Any, ctx: Dict[str, Any]) -> None:
                        exc = ctx.get("exception")
                        if exc and any(
                            term in str(type(exc)) or term in str(exc)
                            for term in ("TargetClosedError", "connection closed", "Connection closed")
                        ):
                            return
                        lp.default_exception_handler(ctx)

                    loop.set_exception_handler(_suppress_abort_futures)
                except Exception:
                    pass

        if trans and hasattr(trans, "request_stop"):
            try:
                trans.request_stop()
                outcome["transport_stopped"] = True
            except Exception as e:
                outcome["errors"].append(f"transport.request_stop failed: {e}")
        else:
            outcome["errors"].append("transport.request_stop unavailable")

        # 2. Also signal lifecycle cancel and terminate tracked processes if known with verification
        lifecycle = getattr(self._bsession, "lifecycle", None) or getattr(self._bsession, "_lifecycle", None)
        if lifecycle:
            if hasattr(lifecycle, "cancel"):
                try:
                    lifecycle.cancel()
                    outcome["lifecycle_cancelled"] = True
                except Exception as e:
                    outcome["errors"].append(f"lifecycle.cancel failed: {e}")

            if hasattr(lifecycle, "kill_tracked_pids"):
                try:
                    res = lifecycle.kill_tracked_pids(timeout_sec=1.5)
                    outcome["pids_targeted"] = res.get("targeted_pids", [])
                    outcome["pids_confirmed_killed"] = res.get("confirmed_killed", [])
                    outcome["pids_failed_to_kill"] = res.get("failed_to_kill", [])
                    outcome["pids_killed"] = bool(
                        outcome["pids_targeted"] and len(outcome["pids_failed_to_kill"]) == 0
                    )
                    if outcome["pids_failed_to_kill"]:
                        outcome["errors"].append(f"PIDs failed to terminate: {outcome['pids_failed_to_kill']}")
                except Exception as e:
                    outcome["errors"].append(f"lifecycle.kill_tracked_pids failed: {e}")
            elif hasattr(lifecycle, "_kill_tracked_pids_immediately"):
                try:
                    res = lifecycle._kill_tracked_pids_immediately()
                    if isinstance(res, dict):
                        outcome["pids_targeted"] = res.get("targeted_pids", [])
                        outcome["pids_confirmed_killed"] = res.get("confirmed_killed", [])
                        outcome["pids_failed_to_kill"] = res.get("failed_to_kill", [])
                        outcome["pids_killed"] = bool(
                            outcome["pids_targeted"] and len(outcome["pids_failed_to_kill"]) == 0
                        )
                    else:
                        outcome["pids_killed"] = True
                except Exception as e:
                    outcome["errors"].append(f"lifecycle._kill_tracked_pids_immediately failed: {e}")
        else:
            outcome["errors"].append("lifecycle unavailable")

        return outcome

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
    auto_close_after_ms: Optional[int] = 5000,
) -> None:
    """Ports `driver.ts`'s `playwrightMuse.login` (user-facing login window).

    Always headful and on-screen (never the off-screen "hidden" launch options —
    this path exists specifically so the user can see and interact with the
    real Chrome window). Polls every `poll_ms` until the user closes the
    window, `should_stop()` returns True, or `max_ms` elapses; keeps the chat
    panel pinned once the chat UI first appears, same as the TS driver.
    Once the chat UI has been seen (the user is logged in) the window is closed
    by itself after `auto_close_after_ms` so the profile is flushed to disk;
    pass None to wait for the user to close it instead.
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
        logged_in_at: Optional[float] = None
        while not is_closed and time.time() < deadline:
            if should_stop and should_stop():
                break
            if (
                logged_in_at is not None
                and auto_close_after_ms is not None
                and (time.time() - logged_in_at) * 1000 >= auto_close_after_ms
            ):
                if on_log:
                    on_log("Đã đăng nhập, tự đóng cửa sổ Chrome.")
                break
            if not panel_kept:
                try:
                    if page.evaluate(CHAT_UI_JS):
                        panel_kept = True
                        logged_in_at = time.time()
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
