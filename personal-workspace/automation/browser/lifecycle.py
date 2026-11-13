"""Browser lifecycle tracking, graceful context closing, timeout, and process cleanup.

Ensures that child Chrome processes and browser contexts are cleanly terminated
within a strict wall-time cap upon completion, cancellation, timeout, or unexpected crash.
"""

from __future__ import annotations

import os
import signal
import subprocess
import sys
import threading
import time
from typing import Any, Callable, Dict, List, Optional


class BrowserTimeoutError(TimeoutError):
    """Raised when browser execution exceeds timeoutSec."""


class BrowserCancelledError(RuntimeError):
    """Raised when browser execution is cancelled by external request or signal."""


class BrowserLifecycle:
    """Manages context closing, signal handling, timeout enforcement, and process termination."""

    def __init__(
        self,
        timeout_sec: float = 60.0,
        grace_period_sec: float = 5.0,
        on_cancel: Optional[Callable[[], None]] = None,
    ):
        self.timeout_sec = max(0.01, float(timeout_sec))
        self.grace_period_sec = max(0.05, float(grace_period_sec))
        self._on_cancel_callback = on_cancel

        self._cancel_event = threading.Event()
        self._close_event = threading.Event()
        self._start_time = time.monotonic()
        self._tracked_pids: List[int] = []
        self._closables: List[Any] = []
        self._creator_thread_id = threading.get_ident()

    @property
    def deadline(self) -> float:
        """Absolute monotonic deadline timestamp."""
        return self._start_time + self.timeout_sec

    @property
    def elapsed(self) -> float:
        """Elapsed time in seconds since lifecycle start."""
        return time.monotonic() - self._start_time

    def remaining_time(self) -> float:
        """Remaining duration in seconds before reaching the deadline."""
        return max(0.0, self.deadline - time.monotonic())

    def remaining_ms(self, raise_if_expired: bool = False) -> int:
        """Remaining duration in milliseconds before reaching the deadline.

        Args:
            raise_if_expired: If True and the deadline has elapsed (or execution was cancelled),
                raises BrowserTimeoutError or BrowserCancelledError.

        Returns:
            Remaining duration in milliseconds (int >= 0), or 0 if expired and raise_if_expired=False.
        """
        if self._cancel_event.is_set():
            if raise_if_expired:
                raise BrowserCancelledError("Browser operation was cancelled")
            return 0
        rem = int((self.deadline - time.monotonic()) * 1000)
        if rem <= 0:
            if raise_if_expired:
                raise BrowserTimeoutError("Deadline exceeded")
            return 0
        return rem

    def navigate_with_deadline(
        self,
        page: Any,
        url: str,
        default_timeout_ms: int = 30000,
        **kwargs: Any,
    ) -> Any:
        """Navigates page to url, bounding timeout by remaining lifecycle deadline.

        Calculates:
            timeout = max(1, min(default_timeout_ms, self.remaining_ms(raise_if_expired=True)))
        Calls:
            page.goto(url, timeout=timeout, **kwargs)
        """
        self.check_deadline()
        rem = self.remaining_ms(raise_if_expired=True)
        custom_timeout = kwargs.pop("timeout", None)
        base_timeout = custom_timeout if custom_timeout is not None else default_timeout_ms
        timeout = max(1, min(int(base_timeout), rem))
        try:
            return page.goto(url, timeout=timeout, **kwargs)
        except Exception as e:
            if self._cancel_event.is_set():
                raise BrowserCancelledError("Browser operation was cancelled") from e
            if time.monotonic() >= self.deadline:
                raise BrowserTimeoutError("Deadline exceeded") from e
            if "Timeout" in type(e).__name__ or isinstance(e, TimeoutError):
                if self.remaining_ms() <= 50:
                    raise BrowserTimeoutError("Deadline exceeded") from e
            raise

    def track_pid(self, pid: int) -> None:
        """Tracks an operating system PID associated with the browser process."""
        if pid and isinstance(pid, int) and pid > 0 and pid not in self._tracked_pids:
            # Never track current process PID or protected system PIDs
            if pid != os.getpid() and pid > 4:
                self._tracked_pids.append(pid)

    @property
    def tracked_pids(self) -> List[int]:
        """Returns a snapshot list of currently tracked process PIDs."""
        return list(self._tracked_pids)

    def register_closable(self, closable: Any) -> None:
        """Registers a Playwright Page, BrowserContext, Browser, or Playwright instance for shutdown."""
        if closable and closable not in self._closables:
            self._closables.append(closable)

    def is_cancelled(self) -> bool:
        return self._cancel_event.is_set()

    def cancel(self, reason: str = "CANCELLED") -> None:
        """Signals cancellation to all running tasks. Thread-safe."""
        if not self._cancel_event.is_set():
            self._cancel_event.set()
            if self._on_cancel_callback:
                try:
                    self._on_cancel_callback()
                except Exception:
                    pass

    def check_deadline(self) -> None:
        """Checks elapsed time against deadline.

        Raises:
            BrowserCancelledError: if execution was cancelled.
            BrowserTimeoutError: if monotonic time exceeds deadline.
        """
        if self._cancel_event.is_set():
            raise BrowserCancelledError("Browser operation was cancelled")
        if time.monotonic() > self.deadline:
            elapsed = self.elapsed
            raise BrowserTimeoutError(
                f"Browser operation timed out after {elapsed:.2f}s (deadline: {self.timeout_sec}s)"
            )

    def sleep(self, seconds: float) -> None:
        """Sleeps for given duration in small intervals, enforcing deadline and cancellation."""
        self.check_deadline()
        target = time.monotonic() + max(0.0, seconds)
        while time.monotonic() < target:
            self.check_deadline()
            step = min(0.05, max(0.005, target - time.monotonic()))
            time.sleep(step)
        self.check_deadline()

    def wait_for(
        self,
        predicate: Callable[[], bool],
        timeout_sec: Optional[float] = None,
        poll_interval: float = 0.1,
    ) -> bool:
        """Waits for predicate to become True while continuously enforcing lifecycle deadline."""
        limit = self.deadline
        if timeout_sec is not None:
            limit = min(limit, time.monotonic() + max(0.0, float(timeout_sec)))

        while True:
            self.check_deadline()
            if predicate():
                return True
            if time.monotonic() >= limit:
                if time.monotonic() > self.deadline:
                    self.check_deadline()
                return False
            time.sleep(min(poll_interval, max(0.01, limit - time.monotonic())))

    def cleanup(self, timeout_sec: float = 5.0) -> None:
        """Performs graceful shutdown within a strict wall-time cap, then force-kills tracked processes.

        Args:
            timeout_sec: Strict wall-time cap in seconds for the entire cleanup operation.
        """
        if self._close_event.is_set():
            return
        self._close_event.set()

        wall_start = time.monotonic()
        effective_timeout = max(0.05, float(timeout_sec))
        wall_deadline = wall_start + effective_timeout

        # 1. Graceful closure of registered closables (page, context, browser, playwright)
        # Bounded by remaining cleanup time (max 2.0s per closable)
        closables = list(reversed(self._closables))
        self._closables.clear()

        for closable in closables:
            remaining = wall_deadline - time.monotonic()
            if remaining <= 0:
                break
            per_closable_timeout = min(2.0, max(0.05, remaining))
            self._close_closable_bounded(closable, timeout_sec=per_closable_timeout)

        # 2. Check if tracked processes exited within the remaining grace window
        remaining = wall_deadline - time.monotonic()
        alive_pids = [p for p in self._tracked_pids if self._is_pid_alive(p)]

        while alive_pids and (wall_deadline - time.monotonic()) > 0:
            step = min(0.05, max(0.005, wall_deadline - time.monotonic()))
            time.sleep(step)
            alive_pids = [p for p in alive_pids if self._is_pid_alive(p)]

        # 3. Force-terminate ONLY tracked process PID(s) that are still alive
        for pid in alive_pids:
            self._force_kill_process_tree(pid)

        self._tracked_pids.clear()

    def close(self, timeout_sec: Optional[float] = None) -> None:
        """Performs shutdown within grace period. Delegates to cleanup."""
        timeout = timeout_sec if timeout_sec is not None else self.grace_period_sec
        self.cleanup(timeout_sec=timeout)

    def _close_closable_bounded(self, closable: Any, timeout_sec: float) -> None:
        """Closes a single closable without blocking indefinitely."""
        if not (hasattr(closable, "close") or hasattr(closable, "stop")):
            return

        def _do_close():
            try:
                if hasattr(closable, "close"):
                    closable.close()
                elif hasattr(closable, "stop"):
                    closable.stop()
            except Exception:
                pass

        # Check if closable is a Playwright sync object requiring creator thread affinity
        is_pw_sync = (
            hasattr(closable, "_dispatcher_fiber")
            and getattr(type(closable), "__module__", "").startswith("playwright")
        )

        if is_pw_sync:
            # Playwright sync API must execute on creator thread.
            # Arm a watchdog timer to kill tracked browser processes if close() hangs.
            watchdog = threading.Timer(
                timeout_sec,
                self._kill_tracked_pids_immediately,
            )
            watchdog.daemon = True
            watchdog.start()
            try:
                _do_close()
            finally:
                watchdog.cancel()
        else:
            # Generic or mock closable: execute in daemon thread bounded by timeout
            t = threading.Thread(target=_do_close, daemon=True)
            t.start()
            t.join(timeout=timeout_sec)

    def kill_tracked_pids(self, timeout_sec: float = 2.0) -> Dict[str, Any]:
        """Force-kills all tracked PIDs and dynamically discovered children, verifying termination.

        Returns a dictionary with verified outcome:
        {
            "targeted_pids": List[int],
            "confirmed_killed": List[int],
            "failed_to_kill": List[int],
            "all_dead": bool,
        }
        """
        # 1. Dynamically expand child processes for all currently tracked PIDs
        for pid in list(self._tracked_pids):
            try:
                for child in self.find_child_pids(pid):
                    self.track_pid(child)
            except Exception:
                pass

        # 2. Identify all currently living tracked PIDs
        living = [pid for pid in list(self._tracked_pids) if self._is_pid_alive(pid)]
        if not living:
            return {
                "targeted_pids": [],
                "confirmed_killed": [],
                "failed_to_kill": [],
                "all_dead": True,
            }

        # 3. Issue kill command to each living process tree
        for pid in living:
            self._force_kill_process_tree(pid)

        # 4. Verify termination within timeout_sec
        deadline = time.monotonic() + max(0.05, float(timeout_sec))
        while time.monotonic() < deadline:
            still_alive = [pid for pid in living if self._is_pid_alive(pid)]
            if not still_alive:
                break
            time.sleep(0.02)

        still_alive = [pid for pid in living if self._is_pid_alive(pid)]
        confirmed = [pid for pid in living if pid not in still_alive]

        return {
            "targeted_pids": living,
            "confirmed_killed": confirmed,
            "failed_to_kill": still_alive,
            "all_dead": len(still_alive) == 0,
        }

    def _kill_tracked_pids_immediately(self) -> Dict[str, Any]:
        """Watchdog handler: immediately terminates all living tracked PIDs with verification."""
        return self.kill_tracked_pids(timeout_sec=1.0)

    @classmethod
    def _is_pid_alive(cls, pid: int) -> bool:
        """Checks if a process with given PID is currently alive."""
        if pid <= 0 or pid == os.getpid() or pid <= 4:
            return False

        if sys.platform == "win32":
            try:
                import ctypes
                kernel32 = ctypes.windll.kernel32
                PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
                handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
                if not handle:
                    return False
                exit_code = ctypes.c_ulong()
                res = kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code))
                kernel32.CloseHandle(handle)
                # STILL_ACTIVE = 259
                return res != 0 and exit_code.value == 259
            except Exception:
                try:
                    out = subprocess.check_output(
                        ["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"],
                        stderr=subprocess.DEVNULL,
                        timeout=1.0,
                    ).decode("utf-8", errors="ignore")
                    return str(pid) in out
                except Exception:
                    return False
        else:
            try:
                os.kill(pid, 0)
                return True
            except OSError:
                return False

    @classmethod
    def _force_kill_process_tree(cls, pid: int) -> None:
        """Force-kills ONLY the specified process tree (never current or system processes)."""
        if pid <= 0 or pid == os.getpid() or pid <= 4:
            return
        if not cls._is_pid_alive(pid):
            return

        if sys.platform == "win32":
            try:
                subprocess.run(
                    ["taskkill", "/PID", str(pid), "/T", "/F"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=3.0,
                )
            except Exception:
                pass
        else:
            try:
                os.kill(pid, signal.SIGKILL)
            except OSError:
                pass

    @staticmethod
    def find_child_pids(parent_pid: int, recursive: bool = True) -> List[int]:
        """Finds direct or recursive child process PIDs of a given parent PID."""
        if parent_pid <= 0:
            return []

        children_map: dict[int, list[int]] = {}

        if sys.platform == "win32":
            try:
                import ctypes
                from ctypes import wintypes

                class PROCESSENTRY32(ctypes.Structure):
                    _fields_ = [
                        ("dwSize", wintypes.DWORD),
                        ("cntUsage", wintypes.DWORD),
                        ("th32ProcessID", wintypes.DWORD),
                        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
                        ("th32ModuleID", wintypes.DWORD),
                        ("cntThreads", wintypes.DWORD),
                        ("th32ParentProcessID", wintypes.DWORD),
                        ("pcPriClassBase", wintypes.LONG),
                        ("dwFlags", wintypes.DWORD),
                        ("szExeFile", ctypes.c_char * 260),
                    ]

                kernel32 = ctypes.windll.kernel32
                h = kernel32.CreateToolhelp32Snapshot(0x00000002, 0)
                if h and h != -1:
                    try:
                        entry = PROCESSENTRY32()
                        entry.dwSize = ctypes.sizeof(PROCESSENTRY32)
                        if kernel32.Process32First(h, ctypes.byref(entry)):
                            while True:
                                ppid = int(entry.th32ParentProcessID)
                                pid = int(entry.th32ProcessID)
                                if pid > 0 and pid != os.getpid():
                                    children_map.setdefault(ppid, []).append(pid)
                                if not kernel32.Process32Next(h, ctypes.byref(entry)):
                                    break
                    finally:
                        kernel32.CloseHandle(h)
            except Exception:
                pass
        else:
            try:
                out = subprocess.check_output(
                    ["ps", "-eo", "pid,ppid"],
                    stderr=subprocess.DEVNULL,
                    timeout=1.0,
                )
                for line in out.decode("utf-8", errors="ignore").splitlines()[1:]:
                    parts = line.strip().split()
                    if len(parts) >= 2 and parts[0].isdigit() and parts[1].isdigit():
                        pid, ppid = int(parts[0]), int(parts[1])
                        if pid > 0 and pid != os.getpid():
                            children_map.setdefault(ppid, []).append(pid)
            except Exception:
                pass

        result: List[int] = []
        queue = list(children_map.get(parent_pid, []))
        visited = set(queue)

        while queue:
            curr = queue.pop(0)
            result.append(curr)
            if recursive:
                for nxt in children_map.get(curr, []):
                    if nxt not in visited:
                        visited.add(nxt)
                        queue.append(nxt)

        return result

    def __enter__(self) -> BrowserLifecycle:
        self._start_time = time.monotonic()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.cleanup(timeout_sec=self.grace_period_sec)


def navigate_with_deadline(
    page: Any,
    url: str,
    default_timeout_ms: int = 30000,
    lifecycle: Optional[BrowserLifecycle] = None,
    **kwargs: Any,
) -> Any:
    """Helper to navigate page with monotonic deadline enforcement.

    Calculates:
        timeout = max(1, min(default_timeout_ms, lifecycle.remaining_ms(raise_if_expired=True)))
    Calls:
        page.goto(url, timeout=timeout, **kwargs)
    """
    if isinstance(page, BrowserLifecycle):
        lifecycle, page, url = page, url, default_timeout_ms
        default_timeout_ms = 30000
    elif isinstance(default_timeout_ms, BrowserLifecycle):
        lifecycle = default_timeout_ms
        default_timeout_ms = 30000

    if lifecycle is None and "lifecycle" in kwargs:
        lifecycle = kwargs.pop("lifecycle")
    if lifecycle is None:
        lifecycle = getattr(page, "_lifecycle", None)
    if lifecycle is None and hasattr(page, "context"):
        lifecycle = getattr(page.context, "_lifecycle", None)

    if lifecycle is not None:
        return lifecycle.navigate_with_deadline(
            page=page,
            url=url,
            default_timeout_ms=default_timeout_ms,
            **kwargs,
        )

    custom_timeout = kwargs.pop("timeout", None)
    timeout = custom_timeout if custom_timeout is not None else default_timeout_ms
    return page.goto(url, timeout=timeout, **kwargs)

