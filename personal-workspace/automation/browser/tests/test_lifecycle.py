"""Tests for browser lifecycle, deadline checks, PID tracking, and graceful cleanup."""

import os
import subprocess
import sys
import time
import unittest
from unittest.mock import MagicMock, patch

from automation.browser.lifecycle import (
    BrowserCancelledError,
    BrowserLifecycle,
    BrowserTimeoutError,
    navigate_with_deadline,
)


class DummyClosable:
    def __init__(self):
        self.closed = False

    def close(self):
        self.closed = True


class HangingClosable:
    def __init__(self, hang_sec: float = 10.0):
        self.hang_sec = hang_sec
        self.close_called = False

    def close(self):
        self.close_called = True
        time.sleep(self.hang_sec)


class TestBrowserLifecycle(unittest.TestCase):
    def test_deadline_normal(self):
        with BrowserLifecycle(timeout_sec=5.0) as lifecycle:
            lifecycle.check_deadline()
            self.assertGreater(lifecycle.remaining_time(), 0)

    def test_timeout_enforcement(self):
        lifecycle = BrowserLifecycle(timeout_sec=0.1)
        with lifecycle:
            lifecycle._start_time = time.monotonic() - 2.0
            with self.assertRaises(BrowserTimeoutError):
                lifecycle.check_deadline()

    def test_cancellation(self):
        cancelled_called = []
        lifecycle = BrowserLifecycle(
            timeout_sec=10.0,
            on_cancel=lambda: cancelled_called.append(True),
        )
        with lifecycle:
            self.assertFalse(lifecycle.is_cancelled())
            lifecycle.cancel("USER_STOP")
            self.assertTrue(lifecycle.is_cancelled())
            self.assertEqual(cancelled_called, [True])

            with self.assertRaises(BrowserCancelledError):
                lifecycle.check_deadline()

    def test_sleep_deadline_enforcement(self):
        lifecycle = BrowserLifecycle(timeout_sec=0.2)
        with lifecycle:
            with self.assertRaises(BrowserTimeoutError):
                lifecycle.sleep(1.0)

    def test_wait_for_deadline_enforcement(self):
        lifecycle = BrowserLifecycle(timeout_sec=0.2)
        with lifecycle:
            with self.assertRaises(BrowserTimeoutError):
                lifecycle.wait_for(lambda: False, timeout_sec=2.0, poll_interval=0.05)

    def test_closable_cleanup(self):
        c1 = DummyClosable()
        c2 = DummyClosable()

        with BrowserLifecycle() as lifecycle:
            lifecycle.register_closable(c1)
            lifecycle.register_closable(c2)
            self.assertFalse(c1.closed)
            self.assertFalse(c2.closed)

        self.assertTrue(c1.closed)
        self.assertTrue(c2.closed)

    def test_track_pid(self):
        lifecycle = BrowserLifecycle()
        lifecycle.track_pid(12345)
        self.assertIn(12345, lifecycle.tracked_pids)

        # Cannot track current pid or <= 4
        lifecycle.track_pid(os.getpid())
        self.assertNotIn(os.getpid(), lifecycle.tracked_pids)
        lifecycle.track_pid(0)
        self.assertNotIn(0, lifecycle.tracked_pids)
        lifecycle.track_pid(4)
        self.assertNotIn(4, lifecycle.tracked_pids)

    def test_cleanup_wall_time_cap_with_hanging_closable(self):
        hanging = HangingClosable(hang_sec=10.0)
        lifecycle = BrowserLifecycle()
        lifecycle.register_closable(hanging)

        start = time.monotonic()
        lifecycle.cleanup(timeout_sec=0.3)
        duration = time.monotonic() - start

        # Must enforce wall-time cap and NOT block for 10 seconds
        self.assertLess(duration, 2.0)
        self.assertTrue(hanging.close_called)

    def test_cleanup_terminates_tracked_pid(self):
        # Spawn an actual sleeping child process
        proc = subprocess.Popen(
            [sys.executable, "-c", "import time; time.sleep(60)"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        pid = proc.pid
        self.assertTrue(BrowserLifecycle._is_pid_alive(pid))

        lifecycle = BrowserLifecycle()
        lifecycle.track_pid(pid)
        self.assertIn(pid, lifecycle.tracked_pids)

        # Cleanup should kill the tracked process
        lifecycle.cleanup(timeout_sec=0.3)

        # Process must be terminated
        time.sleep(0.1)
        self.assertFalse(BrowserLifecycle._is_pid_alive(pid))
        try:
            proc.kill()
        except Exception:
            pass

    def test_find_child_pids(self):
        # Spawn parent process that spawns a child process
        script = (
            "import subprocess, sys, time\n"
            "child = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'])\n"
            "print(child.pid, flush=True)\n"
            "time.sleep(60)\n"
        )
        parent = subprocess.Popen(
            [sys.executable, "-c", script],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
        )
        try:
            child_pid_str = parent.stdout.readline().strip()
            self.assertTrue(child_pid_str.isdigit())
            child_pid = int(child_pid_str)

            found_children = BrowserLifecycle.find_child_pids(parent.pid)
            self.assertIn(child_pid, found_children)
        finally:
            if parent.stdout:
                parent.stdout.close()
            parent.kill()
            try:
                parent.wait(timeout=2.0)
            except Exception:
                pass
            try:
                BrowserLifecycle._force_kill_process_tree(child_pid)
            except Exception:
                pass

    def test_remaining_ms(self):
        lifecycle = BrowserLifecycle(timeout_sec=5.0)
        rem = lifecycle.remaining_ms()
        self.assertGreater(rem, 4000)
        self.assertLessEqual(rem, 5000)

    def test_remaining_ms_expired(self):
        lifecycle = BrowserLifecycle(timeout_sec=0.1)
        lifecycle._start_time = time.monotonic() - 2.0
        self.assertEqual(lifecycle.remaining_ms(raise_if_expired=False), 0)
        with self.assertRaises(BrowserTimeoutError):
            lifecycle.remaining_ms(raise_if_expired=True)

    def test_remaining_ms_cancelled(self):
        lifecycle = BrowserLifecycle(timeout_sec=5.0)
        lifecycle.cancel()
        self.assertEqual(lifecycle.remaining_ms(raise_if_expired=False), 0)
        with self.assertRaises(BrowserCancelledError):
            lifecycle.remaining_ms(raise_if_expired=True)

    def test_navigate_with_deadline_budget_enforcement(self):
        mock_page = MagicMock()
        lifecycle = BrowserLifecycle(timeout_sec=1.0)
        navigate_with_deadline(
            page=mock_page,
            url="https://example.com",
            default_timeout_ms=30000,
            lifecycle=lifecycle,
        )
        mock_page.goto.assert_called_once()
        timeout = mock_page.goto.call_args.kwargs.get("timeout")
        self.assertIsNotNone(timeout)
        self.assertLessEqual(timeout, 1000)
        self.assertGreater(timeout, 0)

    def test_navigate_with_deadline_expired_raises_without_goto(self):
        mock_page = MagicMock()
        lifecycle = BrowserLifecycle(timeout_sec=0.1)
        lifecycle._start_time = time.monotonic() - 5.0
        with self.assertRaises(BrowserTimeoutError):
            navigate_with_deadline(mock_page, "https://example.com", lifecycle=lifecycle)
        mock_page.goto.assert_not_called()

    def test_navigate_with_deadline_cancelled_raises(self):
        mock_page = MagicMock()
        lifecycle = BrowserLifecycle(timeout_sec=5.0)
        lifecycle.cancel()
        with self.assertRaises(BrowserCancelledError):
            navigate_with_deadline(mock_page, "https://example.com", lifecycle=lifecycle)
        mock_page.goto.assert_not_called()

    def test_navigate_with_deadline_slow_navigation_bounded_by_budget(self):
        mock_page = MagicMock()

        def slow_goto(url, timeout=30000, **kwargs):
            time.sleep(timeout / 1000.0)
            raise TimeoutError(f"Navigation timed out after {timeout}ms")

        mock_page.goto.side_effect = slow_goto

        lifecycle = BrowserLifecycle(timeout_sec=0.5)
        start = time.monotonic()
        with self.assertRaises((BrowserTimeoutError, TimeoutError)):
            lifecycle.navigate_with_deadline(mock_page, "https://slow.test", default_timeout_ms=45000)
        duration = time.monotonic() - start
        # Must finish within budget (~0.5s), NOT 45 seconds
        self.assertLess(duration, 1.5)
        self.assertGreaterEqual(duration, 0.4)

    def test_navigate_with_deadline_page_lifecycle_attribute(self):
        mock_page = MagicMock()
        lifecycle = BrowserLifecycle(timeout_sec=2.0)
        mock_page._lifecycle = lifecycle
        navigate_with_deadline(mock_page, "https://example.com")
        mock_page.goto.assert_called_once()
        timeout = mock_page.goto.call_args.kwargs.get("timeout")
        self.assertLessEqual(timeout, 2000)
        self.assertGreater(timeout, 0)

    def test_kill_tracked_pids_verified_when_process_dies(self):
        lifecycle = BrowserLifecycle(timeout_sec=5.0)
        lifecycle.track_pid(9999)

        alive_states = [True, False]

        def fake_is_alive(pid):
            return alive_states.pop(0) if alive_states else False

        with patch.object(BrowserLifecycle, "_is_pid_alive", side_effect=fake_is_alive), patch.object(
            BrowserLifecycle, "_force_kill_process_tree"
        ) as mock_kill, patch.object(BrowserLifecycle, "find_child_pids", return_value=[]):
            res = lifecycle.kill_tracked_pids(timeout_sec=0.2)

        mock_kill.assert_called_once_with(9999)
        self.assertEqual(res["targeted_pids"], [9999])
        self.assertEqual(res["confirmed_killed"], [9999])
        self.assertEqual(res["failed_to_kill"], [])
        self.assertTrue(res["all_dead"])

    def test_kill_tracked_pids_reports_failure_when_kill_swallowed_or_process_remains_alive(self):
        lifecycle = BrowserLifecycle(timeout_sec=5.0)
        lifecycle.track_pid(8888)

        with patch.object(BrowserLifecycle, "_is_pid_alive", return_value=True), patch.object(
            BrowserLifecycle, "_force_kill_process_tree"
        ) as mock_kill, patch.object(BrowserLifecycle, "find_child_pids", return_value=[]):
            res = lifecycle.kill_tracked_pids(timeout_sec=0.1)

        mock_kill.assert_called_once_with(8888)
        self.assertEqual(res["targeted_pids"], [8888])
        self.assertEqual(res["confirmed_killed"], [])
        self.assertEqual(res["failed_to_kill"], [8888])
        self.assertFalse(res["all_dead"])

    def test_kill_tracked_pids_empty_when_no_pids(self):
        lifecycle = BrowserLifecycle(timeout_sec=5.0)
        res = lifecycle.kill_tracked_pids(timeout_sec=0.1)
        self.assertEqual(res["targeted_pids"], [])
        self.assertEqual(res["confirmed_killed"], [])
        self.assertEqual(res["failed_to_kill"], [])
        self.assertTrue(res["all_dead"])



if __name__ == "__main__":
    unittest.main()
