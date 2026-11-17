"""JSON-lines CLI for the Python Muse automation engine.

Accepts startup configuration on stdin, executes check/login/open commands,
and streams events (log, result, error) as newline-delimited JSON objects to stdout.
Diagnostic and traceback information is written exclusively to stderr.
"""

from __future__ import annotations

import io
import json
import math
import os
import queue
import sys
import threading
import traceback
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

# Ensure personal-workspace is in sys.path when invoked directly
_current_file = Path(__file__).resolve()
_workspace_dir = _current_file.parents[2]
if str(_workspace_dir) not in sys.path:
    sys.path.insert(0, str(_workspace_dir))

from automation.browser.lifecycle import BrowserCancelledError
from automation.muse.errors import MuseError
from automation.muse.session import MuseSession, check_session, open_session, run_login

WINDOWS_FORBIDDEN_CHARS = set('<>:"/\\|?*')
WINDOWS_RESERVED_NAMES = {
    "CON",
    "PRN",
    "AUX",
    "NUL",
    "COM1",
    "COM2",
    "COM3",
    "COM4",
    "COM5",
    "COM6",
    "COM7",
    "COM8",
    "COM9",
    "LPT1",
    "LPT2",
    "LPT3",
    "LPT4",
    "LPT5",
    "LPT6",
    "LPT7",
    "LPT8",
    "LPT9",
    "CONIN$",
    "CONOUT$",
    "CLOCK$",
}

MAX_ALLOWED_INT = 2_147_483_647  # Standard 32-bit signed integer limit (~24.8 days in ms)


def _parse_int(
    val: Any,
    default: int,
    field_name: str,
    min_val: int = 1,
    max_val: int = MAX_ALLOWED_INT,
) -> int:
    """Parses and validates an integer field with strict type, boundary, and overflow checks.

    Rejects booleans (since bool is an int subclass in Python), non-numeric values,
    infinities (e.g. 1e999), NaNs, values raising OverflowError, and values outside [min_val, max_val].
    """
    if val is None:
        return default
    if isinstance(val, bool):
        raise ValueError(f"{field_name} must be an integer, got bool")

    if isinstance(val, float):
        if math.isinf(val) or math.isnan(val):
            raise ValueError(f"{field_name} must be a finite number, got {val!r}")

    try:
        if isinstance(val, str):
            val_str = val.strip()
            if "." in val_str or "e" in val_str.lower():
                flt = float(val_str)
                if math.isinf(flt) or math.isnan(flt):
                    raise ValueError(f"{field_name} must be a finite number, got {val!r}")
                res = int(flt)
            else:
                res = int(val_str)
        elif isinstance(val, (int, float)):
            res = int(val)
        else:
            raise TypeError(f"unsupported type: {type(val).__name__}")
    except (ValueError, TypeError, OverflowError) as ex:
        raise ValueError(f"Invalid integer value for {field_name}: {val!r}") from ex

    if res < min_val:
        raise ValueError(f"{field_name} must be >= {min_val}, got {res}")
    if res > max_val:
        raise ValueError(f"{field_name} must be <= {max_val}, got {res}")
    return res


def _parse_bool(val: Any, default: bool, field_name: str) -> bool:
    """Parses a boolean value."""
    if val is None:
        return default
    if isinstance(val, bool):
        return val
    if isinstance(val, str):
        lower = val.strip().lower()
        if lower in ("true", "1", "yes"):
            return True
        if lower in ("false", "0", "no"):
            return False
    raise ValueError(f"{field_name} must be a boolean, got {val!r}")


def _parse_delay_ms(raw_delay: Any) -> Tuple[int, int]:
    """Parses and validates delayMs range [min_ms, max_ms]."""
    if raw_delay is None:
        return (1000, 2500)
    if not isinstance(raw_delay, (list, tuple)) or len(raw_delay) != 2:
        raise ValueError("delayMs must be a list or tuple of 2 numbers")
    d0 = _parse_int(raw_delay[0], 1000, "delayMs[0]", min_val=0)
    d1 = _parse_int(raw_delay[1], 2500, "delayMs[1]", min_val=0)
    return (min(d0, d1), max(d0, d1))


def is_safe_filename(name: str) -> bool:
    """Validates that a filename segment is safe and free of NTFS ADS / forbidden chars."""
    if not name or not isinstance(name, str) or len(name) > 255:
        return False
    if name in (".", ".."):
        return False
    if name.startswith(" ") or name.endswith(" ") or name.endswith("."):
        return False
    if any(ch in WINDOWS_FORBIDDEN_CHARS for ch in name):
        return False
    first_dot = name.find(".")
    stem = (name[:first_dot] if first_dot >= 0 else name).strip().upper()
    if stem in WINDOWS_RESERVED_NAMES:
        return False
    return True


def is_safe_out_path(out_path: str) -> bool:
    """Validates that an output path is absolute and resolves inside a valid, non-system parent directory."""
    if not out_path or not isinstance(out_path, str) or "\0" in out_path:
        return False

    # Reject relative paths immediately before realpath resolution
    if not os.path.isabs(out_path):
        return False

    try:
        real_path = os.path.realpath(out_path)
    except Exception:
        return False

    parent_dir = os.path.dirname(real_path)
    if not parent_dir or parent_dir == real_path:
        return False

    if not os.path.isdir(parent_dir):
        return False

    # Disallow filesystem or drive root (e.g. C:\ or /)
    if os.path.dirname(parent_dir) == parent_dir:
        return False

    filename = os.path.basename(real_path)
    if not is_safe_filename(filename):
        return False

    # Disallow writing directly or nested into OS system directories
    norm_parent = os.path.normcase(parent_dir)
    system_roots: List[str] = []
    for env_var in ("SystemRoot", "windir", "ProgramFiles", "ProgramFiles(x86)", "ProgramData"):
        val = os.environ.get(env_var)
        if val:
            system_roots.append(os.path.normcase(os.path.realpath(val)))

    for posix_dir in ("/etc", "/bin", "/sbin", "/usr", "/sys", "/proc", "/root"):
        if os.path.exists(posix_dir):
            system_roots.append(os.path.normcase(os.path.realpath(posix_dir)))

    for sys_root in system_roots:
        if norm_parent == sys_root or norm_parent.startswith(sys_root + os.sep):
            return False

    return True


def _emit_frame(frame: Dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(frame, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def _emit_result(data: Any) -> None:
    _emit_frame({"type": "result", "data": data})


def _emit_log(msg: str) -> None:
    _emit_frame({"type": "log", "msg": msg})


def _emit_error(code: str, message: str) -> None:
    _emit_frame({"type": "error", "code": code, "message": message})


def handle_check(profile_dir: str, hidden: bool) -> None:
    try:
        status = check_session(profile_dir=profile_dir, hidden=hidden)
        _emit_result({"status": status})
    except MuseError as me:
        _emit_error(me.code, str(me))
    except Exception as ex:
        traceback.print_exc(file=sys.stderr)
        _emit_error("INTERNAL", str(ex))


def handle_login(
    profile_dir: str,
    max_ms: int,
    poll_ms: int,
    input_stream: Any,
) -> None:
    cancel_event = threading.Event()

    def reader() -> None:
        for raw_line in input_stream:
            line = raw_line.strip()
            if not line:
                continue
            try:
                parsed = json.loads(line)
            except Exception:
                continue
            if isinstance(parsed, dict) and parsed.get("cmd") == "cancel":
                cancel_event.set()
                break

    reader_thread = threading.Thread(target=reader, daemon=True)
    reader_thread.start()

    def on_log(msg: str) -> None:
        _emit_log(msg)

    try:
        run_login(
            profile_dir=profile_dir,
            max_ms=max_ms,
            poll_ms=poll_ms,
            should_stop=lambda: cancel_event.is_set(),
            on_log=on_log,
        )
        _emit_result({})
    except MuseError as me:
        _emit_error(me.code, str(me))
    except Exception as ex:
        traceback.print_exc(file=sys.stderr)
        _emit_error("INTERNAL", str(ex))


def handle_open(
    profile_dir: str,
    hidden: bool,
    input_stream: Any,
) -> None:
    session = open_session(profile_dir=profile_dir, hidden=hidden)

    cmd_queue: queue.Queue[Any] = queue.Queue()
    cancel_event = threading.Event()
    cancel_lock = threading.Lock()

    def on_cancel() -> None:
        """Invoked on reader_thread when cancel command arrives.

        Cancels browser lifecycle, signals should_stop, and aborts any in-flight
        Playwright operation without violating thread affinity.
        Synchronized with cancel_lock: if cancel acquires the lock before result emission,
        the result is suppressed; if result emission acquires the lock first, the result
        is emitted and cancel cleanly closes the session.
        Session closure is strictly deferred to the creator thread.
        """
        with cancel_lock:
            cancel_event.set()

        abort_res = None
        if hasattr(session, "abort"):
            try:
                abort_res = session.abort()
            except Exception as abort_err:
                traceback.print_exc(file=sys.stderr)
                abort_res = {"errors": [f"abort call raised: {abort_err}"]}

        if isinstance(abort_res, dict) and abort_res.get("errors"):
            for err in abort_res["errors"]:
                sys.stderr.write(f"[muse.cli] cancel abort warning: {err}\n")

        bsession = getattr(session, "_bsession", None)
        lifecycle = getattr(bsession, "lifecycle", None) or getattr(bsession, "_lifecycle", None)
        if lifecycle:
            if hasattr(lifecycle, "cancel"):
                try:
                    lifecycle.cancel()
                except Exception as ex:
                    sys.stderr.write(f"[muse.cli] lifecycle.cancel warning: {ex}\n")
            if hasattr(lifecycle, "_kill_tracked_pids_immediately"):
                try:
                    lifecycle._kill_tracked_pids_immediately()
                except Exception as ex:
                    sys.stderr.write(f"[muse.cli] _kill_tracked_pids_immediately warning: {ex}\n")

        cmd_queue.put({"cmd": "cancel"})

    def reader() -> None:
        for raw_line in input_stream:
            line = raw_line.strip()
            if not line:
                continue
            try:
                parsed = json.loads(line)
            except Exception as parse_err:
                cmd_queue.put({"_error": "JSON_DECODE_ERROR", "_message": str(parse_err)})
                continue

            if isinstance(parsed, dict) and parsed.get("cmd") == "cancel":
                on_cancel()
            else:
                cmd_queue.put(parsed)
        cmd_queue.put(None)  # EOF

    reader_thread = threading.Thread(target=reader, daemon=True)
    reader_thread.start()

    try:
        while True:
            with cancel_lock:
                if cancel_event.is_set():
                    break

            cmd_obj = cmd_queue.get()
            if cmd_obj is None:
                # EOF reached
                break

            with cancel_lock:
                if cancel_event.is_set():
                    break

            if isinstance(cmd_obj, dict) and "_error" in cmd_obj:
                _emit_error("INTERNAL", f"Invalid command line: {cmd_obj.get('_message')}")
                continue

            if not isinstance(cmd_obj, dict):
                _emit_error("INTERNAL", f"Command must be a JSON object, got {type(cmd_obj).__name__}")
                continue

            cmd = cmd_obj.get("cmd")
            if cmd == "close":
                if hasattr(session, "close"):
                    session.close()
                _emit_result({})
                break

            if cmd == "cancel":
                on_cancel()
                break

            if cmd == "new_chat":
                try:
                    opts = {}
                    if cmd_obj.get("deleteName"):
                        opts["delete_name"] = cmd_obj["deleteName"]
                    if cmd_obj.get("reuseName"):
                        opts["reuse_name"] = cmd_obj["reuseName"]
                    res = session.new_chat(**opts)
                    _emit_result(res if isinstance(res, dict) else {})
                except MuseError as me:
                    _emit_error(me.code, str(me))
                except Exception as ex:
                    traceback.print_exc(file=sys.stderr)
                    _emit_error("INTERNAL", str(ex))

            elif cmd == "reload":
                try:
                    res = session.reload()
                    _emit_result(res)
                except MuseError as me:
                    _emit_error(me.code, str(me))
                except Exception as ex:
                    traceback.print_exc(file=sys.stderr)
                    _emit_error("INTERNAL", str(ex))

            elif cmd == "generate":
                prompt = cmd_obj.get("prompt", "")
                images = cmd_obj.get("images") or []
                if not isinstance(images, list):
                    _emit_error("INTERNAL", "images must be a list of strings")
                    continue

                raw_delay = cmd_obj.get("delayMs") if "delayMs" in cmd_obj else cmd_obj.get("delay_ms")
                try:
                    delay_ms = _parse_delay_ms(raw_delay)
                except (ValueError, TypeError, OverflowError) as err:
                    _emit_error("INTERNAL", str(err))
                    continue

                raw_timeout = cmd_obj.get("timeoutMs") if "timeoutMs" in cmd_obj else cmd_obj.get("timeout_ms")
                try:
                    timeout_ms = _parse_int(raw_timeout, 120000, "timeoutMs")
                except (ValueError, TypeError, OverflowError) as err:
                    _emit_error("INTERNAL", str(err))
                    continue

                chat_name = cmd_obj.get("chatName") or cmd_obj.get("chat_name")
                out_path = cmd_obj.get("outPath") or cmd_obj.get("out_path")

                if not out_path or not is_safe_out_path(out_path):
                    _emit_error("INTERNAL", "unsafe outPath")
                    continue

                def on_log(msg: str) -> None:
                    _emit_log(msg)

                generate_kwargs = {
                    "prompt": prompt,
                    "images": images,
                    "delay_ms": delay_ms,
                    "timeout_ms": timeout_ms,
                    "out_path": out_path,
                    "chat_name": chat_name,
                    "on_log": on_log,
                }
                try:
                    import inspect

                    sig = inspect.signature(session.generate)
                    if "should_stop" in sig.parameters:
                        generate_kwargs["should_stop"] = lambda: cancel_event.is_set()
                except Exception:
                    pass

                try:
                    res = session.generate(**generate_kwargs)
                    with cancel_lock:
                        if cancel_event.is_set():
                            break
                        _emit_result(res)
                except MuseError as me:
                    with cancel_lock:
                        if cancel_event.is_set():
                            break
                        _emit_error(me.code, str(me))
                except BrowserCancelledError:
                    if cancel_event.is_set():
                        break
                    _emit_error("INTERNAL", "Browser operation was cancelled")
                except Exception as ex:
                    with cancel_lock:
                        if cancel_event.is_set():
                            break
                    traceback.print_exc(file=sys.stderr)
                    _emit_error("INTERNAL", str(ex))
            else:
                _emit_error("INTERNAL", f"Unknown command: {cmd}")
    finally:
        # Ensures session.close() is strictly called on creator thread
        if hasattr(session, "close"):
            try:
                session.close()
            except Exception:
                traceback.print_exc(file=sys.stderr)


def main(input_stream: Optional[Any] = None) -> int:
    if input_stream is None:
        input_stream = sys.stdin

    try:
        startup_line = input_stream.readline()
        if not startup_line:
            _emit_error("INTERNAL", "Startup configuration expected on stdin")
            return 1

        try:
            config = json.loads(startup_line.strip())
        except Exception as ex:
            _emit_error("INTERNAL", f"Invalid startup JSON: {ex}")
            return 1

        if not isinstance(config, dict):
            _emit_error("INTERNAL", "Startup configuration must be a JSON object")
            return 1

        command = config.get("command")
        if not command or not isinstance(command, str):
            _emit_error("INTERNAL", "command is required and must be a string")
            return 1

        profile_dir = config.get("profileDir") or config.get("profile_dir")
        if not profile_dir or not isinstance(profile_dir, str):
            _emit_error("INTERNAL", "profileDir is required and must be a string")
            return 1

        default_hidden = True if command == "check" else False
        hidden_val = config.get("hidden")
        hidden = _parse_bool(hidden_val, default_hidden, "hidden")

        raw_max_ms = config.get("maxMs") if "maxMs" in config else config.get("max_ms")
        max_ms = _parse_int(raw_max_ms, 120000, "maxMs")

        raw_poll_ms = config.get("pollMs") if "pollMs" in config else config.get("poll_ms")
        poll_ms = _parse_int(raw_poll_ms, 2000, "pollMs")

    except (ValueError, TypeError, OverflowError) as val_err:
        _emit_error("INTERNAL", str(val_err))
        return 1
    except Exception as ex:
        traceback.print_exc(file=sys.stderr)
        _emit_error("INTERNAL", str(ex))
        return 1

    if command == "check":
        handle_check(profile_dir=profile_dir, hidden=hidden)
        return 0
    elif command == "login":
        handle_login(
            profile_dir=profile_dir,
            max_ms=max_ms,
            poll_ms=poll_ms,
            input_stream=input_stream,
        )
        return 0
    elif command == "open":
        try:
            handle_open(
                profile_dir=profile_dir,
                hidden=hidden,
                input_stream=input_stream,
            )
            return 0
        except MuseError as me:
            _emit_error(me.code, str(me))
            return 1
        except Exception as ex:
            traceback.print_exc(file=sys.stderr)
            _emit_error("INTERNAL", str(ex))
            return 1
    else:
        _emit_error("INTERNAL", f"Unknown command: {command}")
        return 1


def run_cli_with_stdin(input_source: Any) -> str:
    """Helper for unit tests: executes cli.main() with string or stream input and captures stdout."""
    if isinstance(input_source, str):
        in_stream: Any = io.StringIO(input_source)
    else:
        in_stream = input_source

    out_stream = io.StringIO()
    old_stdout = sys.stdout
    old_stdin = sys.stdin
    try:
        sys.stdout = out_stream
        sys.stdin = in_stream
        main(input_stream=in_stream)
    finally:
        sys.stdout = old_stdout
        sys.stdin = old_stdin
    return out_stream.getvalue()


if __name__ == "__main__":
    sys.exit(main())
