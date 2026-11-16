"""Unit tests for automation.muse.cli JSON-lines protocol and process lifecycle."""

import json
import os
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

# Ensure personal-workspace is in sys.path
_current_file = Path(__file__).resolve()
_workspace_dir = _current_file.parents[3]
if str(_workspace_dir) not in sys.path:
    sys.path.insert(0, str(_workspace_dir))

from automation.muse.cli import (
    is_safe_filename,
    is_safe_out_path,
    main,
    run_cli_with_stdin,
)
from automation.muse.errors import MuseError


class StreamingInput:
    """Simulates an interactive stdin stream where lines can be delayed until an event triggers."""

    def __init__(self, items):
        self.items = list(items)
        self.idx = 0

    def readline(self):
        if self.idx >= len(self.items):
            return ""
        item = self.items[self.idx]
        self.idx += 1
        if callable(item):
            return item()
        return item

    def __iter__(self):
        while True:
            line = self.readline()
            if not line:
                break
            yield line


class FakeSession:
    """Mock MuseSession for standard CLI testing."""

    def __init__(self):
        self._closed = False
        self._bsession = MagicMock()
        self._bsession.lifecycle = MagicMock()
        self._generate_called = False

    def new_chat(self, **opts):
        if self._closed:
            raise RuntimeError("Session closed")
        self.new_chat_opts = opts
        return {"reused": bool(opts.get("reuse_name"))}

    def reload(self):
        if self._closed:
            raise RuntimeError("Session closed")
        return {"fresh_chat": True}

    def generate(self, prompt, images, delay_ms, timeout_ms, out_path, chat_name=None, on_log=None, should_stop=None):
        self._generate_called = True
        if self._closed:
            raise RuntimeError("Session closed")
        if on_log:
            on_log("Processing video generation")
        return {"kind": "video", "width": 1280, "height": 720, "gen_ms": 1500}

    def close(self):
        self._closed = True


class ProcessTrackingSession:
    """Mock session simulating real process-level lifecycle behavior.

    Accepts should_stop in generate() and provides abort() matching MuseSession.
    """

    def __init__(self, tracked_pids=None, simulate_blocked=False):
        self._creator_thread_id = threading.get_ident()
        self._closed = False
        self._closed_thread_id = None
        self._generate_started = threading.Event()
        self._aborted = threading.Event()
        self._simulate_blocked = simulate_blocked
        self._bsession = MagicMock()
        self._lifecycle = MagicMock()
        self._bsession.lifecycle = self._lifecycle
        self._lifecycle._tracked_pids = list(tracked_pids) if tracked_pids is not None else []

    def _assert_thread_affinity(self):
        current_id = threading.get_ident()
        if current_id != self._creator_thread_id:
            raise RuntimeError(
                f"Thread affinity violation: created on {self._creator_thread_id}, "
                f"called on {current_id}"
            )

    def new_chat(self):
        self._assert_thread_affinity()
        if self._closed:
            raise RuntimeError("Session closed")

    def reload(self):
        self._assert_thread_affinity()
        if self._closed:
            raise RuntimeError("Session closed")
        return {"fresh_chat": True}

    def generate(
        self,
        prompt,
        images,
        delay_ms,
        timeout_ms,
        out_path,
        chat_name=None,
        on_log=None,
        should_stop=None,
    ):
        self._assert_thread_affinity()
        if self._closed:
            raise RuntimeError("Session closed")
        self._generate_started.set()
        if on_log:
            on_log("Processing video generation")

        deadline = time.time() + 2.0
        while time.time() < deadline:
            # If not simulating a blocked C call, cooperative should_stop fires
            if not self._simulate_blocked and should_stop and should_stop():
                raise BrowserCancelledError("Browser operation was cancelled")
            # If blocked or forced abort, abort() unblocks via TargetClosedError
            if self._aborted.is_set():
                raise RuntimeError("Target page, context or browser has been closed")
            time.sleep(0.01)

        return {"kind": "video", "width": 1280, "height": 720, "gen_ms": 2000}

    def abort(self):
        self._aborted.set()
        if hasattr(self._lifecycle, "cancel"):
            self._lifecycle.cancel()

    def close(self):
        self._assert_thread_affinity()
        self._closed = True
        self._closed_thread_id = threading.get_ident()


class TestCliCheckCommand(unittest.TestCase):
    def test_check_command_emits_ok_result(self):
        input_json = json.dumps({"command": "check", "profileDir": "D:/fake/profile"}) + "\n"
        with patch("automation.muse.cli.check_session", return_value="ok") as mock_check:
            output = run_cli_with_stdin(input_json)
            mock_check.assert_called_once_with(profile_dir="D:/fake/profile", hidden=True)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0], {"type": "result", "data": {"status": "ok"}})

    def test_check_command_emits_expired_result(self):
        input_json = (
            json.dumps({"command": "check", "profileDir": "D:/fake/profile", "hidden": False}) + "\n"
        )
        with patch("automation.muse.cli.check_session", return_value="expired") as mock_check:
            output = run_cli_with_stdin(input_json)
            mock_check.assert_called_once_with(profile_dir="D:/fake/profile", hidden=False)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[-1], {"type": "result", "data": {"status": "expired"}})

    def test_check_command_emits_muse_error(self):
        input_json = json.dumps({"command": "check", "profileDir": "D:/fake/profile"}) + "\n"
        with patch(
            "automation.muse.cli.check_session",
            side_effect=MuseError("SESSION_EXPIRED", "Session timed out"),
        ):
            output = run_cli_with_stdin(input_json)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(
            frames[-1],
            {"type": "error", "code": "SESSION_EXPIRED", "message": "Session timed out"},
        )

    def test_check_command_emits_internal_error(self):
        input_json = json.dumps({"command": "check", "profileDir": "D:/fake/profile"}) + "\n"
        with patch(
            "automation.muse.cli.check_session",
            side_effect=RuntimeError("Browser launch crash"),
        ):
            output = run_cli_with_stdin(input_json)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(
            frames[-1],
            {"type": "error", "code": "INTERNAL", "message": "Browser launch crash"},
        )


class TestCliLoginCommand(unittest.TestCase):
    def test_login_command_success(self):
        input_json = (
            json.dumps(
                {
                    "command": "login",
                    "profileDir": "D:/fake/profile",
                    "maxMs": 60000,
                    "pollMs": 1000,
                }
            )
            + "\n"
        )

        captured_kwargs = {}

        def fake_run_login(**kwargs):
            captured_kwargs.update(kwargs)
            if kwargs.get("on_log"):
                kwargs["on_log"]("Waiting for user login")

        with patch("automation.muse.cli.run_login", side_effect=fake_run_login):
            output = run_cli_with_stdin(input_json)

        self.assertEqual(captured_kwargs["profile_dir"], "D:/fake/profile")
        self.assertEqual(captured_kwargs["max_ms"], 60000)
        self.assertEqual(captured_kwargs["poll_ms"], 1000)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0], {"type": "log", "msg": "Waiting for user login"})
        self.assertEqual(frames[1], {"type": "result", "data": {}})

    def test_login_command_cancelled_promptly(self):
        input_json = (
            json.dumps({"command": "login", "profileDir": "D:/fake/profile", "maxMs": 100000})
            + "\n"
            + json.dumps({"cmd": "cancel"})
            + "\n"
        )

        should_stop_result = None

        def fake_run_login(**kwargs):
            nonlocal should_stop_result
            should_stop_fn = kwargs.get("should_stop")
            deadline = time.time() + 1.0
            while time.time() < deadline:
                if should_stop_fn and should_stop_fn():
                    should_stop_result = True
                    break
                time.sleep(0.01)

        with patch("automation.muse.cli.run_login", side_effect=fake_run_login):
            output = run_cli_with_stdin(input_json)

        self.assertTrue(should_stop_result)
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[-1], {"type": "result", "data": {}})


class TestCliOpenCommand(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.safe_out_path = os.path.join(self.temp_dir.name, "output.mp4")

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_open_new_chat_and_reload(self):
        fake_session = FakeSession()
        commands = [
            {"command": "open", "profileDir": "D:/fake/profile", "hidden": True},
            {"cmd": "new_chat"},
            {"cmd": "reload"},
            {"cmd": "close"},
        ]
        input_text = "\n".join(json.dumps(c) for c in commands) + "\n"

        with patch("automation.muse.cli.open_session", return_value=fake_session):
            output = run_cli_with_stdin(input_text)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(len(frames), 3)
        self.assertEqual(frames[0], {"type": "result", "data": {"reused": False}})
        self.assertEqual(frames[1], {"type": "result", "data": {"fresh_chat": True}})
        self.assertEqual(frames[2], {"type": "result", "data": {}})
        self.assertTrue(fake_session._closed)

    def test_new_chat_passes_lifecycle_options(self):
        fake_session = FakeSession()
        commands = [
            {"command": "open", "profileDir": "D:/fake/profile", "hidden": True},
            {"cmd": "new_chat", "deleteName": "vid"},
            {"cmd": "new_chat", "reuseName": "vid"},
            {"cmd": "close"},
        ]
        input_text = "\n".join(json.dumps(c) for c in commands) + "\n"
        with patch("automation.muse.cli.open_session", return_value=fake_session):
            output = run_cli_with_stdin(input_text)
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(fake_session.new_chat_opts, {"reuse_name": "vid"})
        self.assertEqual(frames[1]["data"], {"reused": True})

    def test_open_generate_video(self):
        fake_session = FakeSession()
        commands = [
            {"command": "open", "profileDir": "D:/fake/profile"},
            {
                "cmd": "generate",
                "prompt": "Create anime video",
                "images": ["test.png"],
                "delayMs": [500, 1000],
                "timeoutMs": 30000,
                "chatName": "Scene 1",
                "outPath": self.safe_out_path,
            },
            {"cmd": "close"},
        ]
        input_text = "\n".join(json.dumps(c) for c in commands) + "\n"

        with patch("automation.muse.cli.open_session", return_value=fake_session):
            output = run_cli_with_stdin(input_text)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertTrue(fake_session._generate_called)
        self.assertEqual(frames[0], {"type": "log", "msg": "Processing video generation"})
        self.assertEqual(
            frames[1],
            {
                "type": "result",
                "data": {"kind": "video", "width": 1280, "height": 720, "gen_ms": 1500},
            },
        )
        self.assertEqual(frames[2], {"type": "result", "data": {}})

    def test_generate_unsafe_out_path_rejected(self):
        fake_session = FakeSession()
        unsafe_paths = [
            "C:/Windows/System32/hacked.mp4",
            "C:/nonexistent_dir_12345/sub/test.mp4",
            "C:/evil.mp4",
            os.path.join(self.temp_dir.name, "bad:stream.mp4"),
            os.path.join(self.temp_dir.name, "CON.mp4"),
        ]

        for bad_path in unsafe_paths:
            commands = [
                {"command": "open", "profileDir": "D:/fake/profile"},
                {
                    "cmd": "generate",
                    "prompt": "Test",
                    "outPath": bad_path,
                },
                {"cmd": "close"},
            ]
            input_text = "\n".join(json.dumps(c) for c in commands) + "\n"

            with patch("automation.muse.cli.open_session", return_value=fake_session):
                output = run_cli_with_stdin(input_text)

            frames = [json.loads(line) for line in output.splitlines() if line.strip()]
            self.assertEqual(
                frames[0],
                {"type": "error", "code": "INTERNAL", "message": "unsafe outPath"},
                f"Failed to reject unsafe path: {bad_path}",
            )

    def test_generate_relative_out_path_rejected(self):
        fake_session = FakeSession()
        relative_paths = [
            "video.mp4",
            "./video.mp4",
            "../video.mp4",
            "sub/nested/output.mp4",
            r".\local_out.mp4",
        ]

        for rel_path in relative_paths:
            commands = [
                {"command": "open", "profileDir": "D:/fake/profile"},
                {
                    "cmd": "generate",
                    "prompt": "Test Relative Path",
                    "outPath": rel_path,
                },
                {"cmd": "close"},
            ]
            input_text = "\n".join(json.dumps(c) for c in commands) + "\n"

            with patch("automation.muse.cli.open_session", return_value=fake_session):
                output = run_cli_with_stdin(input_text)

            frames = [json.loads(line) for line in output.splitlines() if line.strip()]
            self.assertEqual(
                frames[0],
                {"type": "error", "code": "INTERNAL", "message": "unsafe outPath"},
                f"Failed to reject relative outPath: {rel_path}",
            )

    def test_generate_numeric_validation_error(self):
        fake_session = FakeSession()
        commands = [
            {"command": "open", "profileDir": "D:/fake/profile"},
            {
                "cmd": "generate",
                "prompt": "Test Invalid timeoutMs string",
                "outPath": self.safe_out_path,
                "timeoutMs": "not_numeric",
            },
            {
                "cmd": "generate",
                "prompt": "Test Invalid timeoutMs overflow",
                "outPath": self.safe_out_path,
                "timeoutMs": 1e999,
            },
            {
                "cmd": "generate",
                "prompt": "Test Invalid delayMs overflow",
                "outPath": self.safe_out_path,
                "delayMs": [1e999, 2500],
            },
            {
                "cmd": "generate",
                "prompt": "Test Invalid delayMs non-numeric",
                "outPath": self.safe_out_path,
                "delayMs": ["bad", 2000],
            },
            {
                "cmd": "generate",
                "prompt": "Test Invalid images",
                "outPath": self.safe_out_path,
                "images": "not_a_list",
            },
            # Subsequent valid command continues to work cleanly
            {
                "cmd": "generate",
                "prompt": "Valid follow-up",
                "outPath": self.safe_out_path,
                "timeoutMs": 30000,
            },
            {"cmd": "close"},
        ]
        input_text = "\n".join(json.dumps(c) for c in commands) + "\n"

        with patch("automation.muse.cli.open_session", return_value=fake_session):
            output = run_cli_with_stdin(input_text)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")
        self.assertIn("timeoutMs", frames[0]["message"])

        # Overflow 1e999
        self.assertEqual(frames[1]["type"], "error")
        self.assertEqual(frames[1]["code"], "INTERNAL")
        self.assertIn("timeoutMs", frames[1]["message"])

        # DelayMs 1e999
        self.assertEqual(frames[2]["type"], "error")
        self.assertEqual(frames[2]["code"], "INTERNAL")
        self.assertIn("delayMs", frames[2]["message"])

        self.assertEqual(frames[3]["type"], "error")
        self.assertEqual(frames[3]["code"], "INTERNAL")
        self.assertIn("delayMs", frames[3]["message"])

        self.assertEqual(frames[4]["type"], "error")
        self.assertEqual(frames[4]["code"], "INTERNAL")
        self.assertIn("images", frames[4]["message"])

        # Follow-up valid generate succeeded
        self.assertEqual(frames[5]["type"], "log")
        self.assertEqual(frames[6]["type"], "result")
        self.assertEqual(frames[6]["data"]["kind"], "video")

        # Session closed cleanly
        self.assertEqual(frames[7], {"type": "result", "data": {}})

    def test_cancel_during_generate_no_pid_cooperative(self):
        """Proves that when PID list is empty, cancel unblocks generate promptly

        via cooperative should_stop without needing process PIDs, and cleans up
        strictly on the creator thread.
        """
        session = ProcessTrackingSession(tracked_pids=[])

        def yield_cancel():
            session._generate_started.wait(timeout=2.0)
            return json.dumps({"cmd": "cancel"}) + "\n"

        stream = StreamingInput(
            [
                json.dumps({"command": "open", "profileDir": "D:/fake/profile"}) + "\n",
                json.dumps(
                    {
                        "cmd": "generate",
                        "prompt": "Generate video without PIDs",
                        "outPath": self.safe_out_path,
                    }
                )
                + "\n",
                yield_cancel,
            ]
        )

        with patch("automation.muse.cli.open_session", return_value=session):
            start = time.time()
            output = run_cli_with_stdin(stream)
            elapsed = time.time() - start

        # 1. Exited early upon cooperative should_stop (< 1.5s instead of full 2.0s deadline)
        self.assertLess(elapsed, 1.5)

        # 2. No fake success result emitted
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertFalse(any(f.get("type") == "result" for f in frames))

        # 3. Session was closed
        self.assertTrue(session._closed)

        # 4. Cleanup executed strictly on creator thread
        self.assertEqual(session._closed_thread_id, session._creator_thread_id)

    def test_cancel_during_blocked_playwright_call_via_abort(self):
        """Proves that even when Playwright is blocked in a synchronous driver call,

        cancel triggers session.abort() to unblock the call with TargetClosedError
        without requiring process PIDs, and cleans up strictly on creator thread.
        """
        session = ProcessTrackingSession(tracked_pids=[], simulate_blocked=True)

        def yield_cancel():
            session._generate_started.wait(timeout=2.0)
            return json.dumps({"cmd": "cancel"}) + "\n"

        stream = StreamingInput(
            [
                json.dumps({"command": "open", "profileDir": "D:/fake/profile"}) + "\n",
                json.dumps(
                    {
                        "cmd": "generate",
                        "prompt": "Generate video simulating blocked call",
                        "outPath": self.safe_out_path,
                    }
                )
                + "\n",
                yield_cancel,
            ]
        )

        with patch("automation.muse.cli.open_session", return_value=session):
            start = time.time()
            output = run_cli_with_stdin(stream)
            elapsed = time.time() - start

        # 1. Abort was called and unblocked the blocked operation prematurely
        self.assertTrue(session._aborted.is_set())
        self.assertLess(elapsed, 1.5)

        # 2. No fake success result emitted
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertFalse(any(f.get("type") == "result" for f in frames))

        # 3. Session closed cleanly
        self.assertTrue(session._closed)

        # 4. Cleanup executed strictly on creator thread
        self.assertEqual(session._closed_thread_id, session._creator_thread_id)

    def test_cancel_when_kill_swallowed_or_pids_unreachable(self):
        """Proves that even when PID termination fails or is swallowed by OS/runtime,

        cancel unblocks promptly via abort/should_stop without returning fake success,
        and cleans up strictly on the creator thread.
        """
        session = ProcessTrackingSession(tracked_pids=[999999])
        # Simulate real _force_kill_process_tree which swallows exceptions and returns None
        session._lifecycle._kill_tracked_pids_immediately = MagicMock(return_value=None)

        def yield_cancel():
            session._generate_started.wait(timeout=2.0)
            return json.dumps({"cmd": "cancel"}) + "\n"

        stream = StreamingInput(
            [
                json.dumps({"command": "open", "profileDir": "D:/fake/profile"}) + "\n",
                json.dumps(
                    {
                        "cmd": "generate",
                        "prompt": "Generate video with swallowed kill",
                        "outPath": self.safe_out_path,
                    }
                )
                + "\n",
                yield_cancel,
            ]
        )

        with patch("automation.muse.cli.open_session", return_value=session):
            start = time.time()
            output = run_cli_with_stdin(stream)
            elapsed = time.time() - start

        # 1. Exited early
        self.assertLess(elapsed, 1.5)

        # 2. No fake success result emitted
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertFalse(any(f.get("type") == "result" for f in frames))

        # 3. Session closed cleanly
        self.assertTrue(session._closed)

        # 4. Cleanup executed strictly on creator thread
        self.assertEqual(session._closed_thread_id, session._creator_thread_id)

    def test_cancel_races_with_generate_result_prefers_cancel(self):
        """Proves that when cancel acquires cancel_lock before result emission,

        synchronization ensures the result frame is suppressed and cleanup runs on creator thread.
        """
        session = ProcessTrackingSession(tracked_pids=[])
        cancel_delivered = threading.Event()

        def cancel_supplier():
            cancel_delivered.wait(timeout=2.0)
            return json.dumps({"cmd": "cancel"}) + "\n"

        stream = StreamingInput(
            [
                json.dumps({"command": "open", "profileDir": "D:/fake/profile"}) + "\n",
                json.dumps(
                    {
                        "cmd": "generate",
                        "prompt": "Video racing with cancel",
                        "outPath": self.safe_out_path,
                    }
                )
                + "\n",
                cancel_supplier,
            ]
        )

        def generate_with_racing_cancel(*args, **kwargs):
            # Signal the input stream that generate is finishing now
            cancel_delivered.set()
            # Brief sleep so reader thread reads cancel and invokes on_cancel()
            time.sleep(0.05)
            # Return result normally
            return {"kind": "video", "width": 1280, "height": 720, "gen_ms": 100}

        session.generate = generate_with_racing_cancel

        with patch("automation.muse.cli.open_session", return_value=session):
            output = run_cli_with_stdin(stream)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        # Because cancel arrived before return synchronization, no result frame was emitted
        self.assertFalse(any(f.get("type") == "result" for f in frames))
        self.assertTrue(session._closed)
        self.assertEqual(session._closed_thread_id, session._creator_thread_id)

    def test_cancel_arriving_after_result_emitted_handles_cleanly(self):
        """Proves that if generate result has already been emitted before cancel arrives,

        the result frame is preserved and subsequent cancel cleanly closes the session.
        """
        fake_session = FakeSession()
        generate_finished = threading.Event()

        def cancel_supplier():
            generate_finished.wait(timeout=2.0)
            return json.dumps({"cmd": "cancel"}) + "\n"

        stream = StreamingInput(
            [
                json.dumps({"command": "open", "profileDir": "D:/fake/profile"}) + "\n",
                json.dumps(
                    {
                        "cmd": "generate",
                        "prompt": "Video completed before cancel",
                        "outPath": self.safe_out_path,
                    }
                )
                + "\n",
                cancel_supplier,
            ]
        )

        original_generate = fake_session.generate

        def gen_and_signal(*args, **kwargs):
            res = original_generate(*args, **kwargs)
            # Signal after a brief delay so main thread has time to acquire lock and emit result
            threading.Timer(0.05, generate_finished.set).start()
            return res

        fake_session.generate = gen_and_signal

        with patch("automation.muse.cli.open_session", return_value=fake_session):
            output = run_cli_with_stdin(stream)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        result_frames = [f for f in frames if f.get("type") == "result"]
        self.assertEqual(len(result_frames), 1)
        self.assertEqual(result_frames[0]["data"]["kind"], "video")
        self.assertTrue(fake_session._closed)

    def test_unknown_command_emits_internal_error_not_crash(self):
        fake_session = FakeSession()
        input_lines = (
            json.dumps({"command": "open", "profileDir": "D:/fake/profile"})
            + "\n"
            + "NOT VALID JSON\n"
            + json.dumps({"cmd": "unknown_action"})
            + "\n"
            + json.dumps({"cmd": "new_chat"})
            + "\n"
            + json.dumps({"cmd": "close"})
            + "\n"
        )

        with patch("automation.muse.cli.open_session", return_value=fake_session):
            output = run_cli_with_stdin(input_lines)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")

        self.assertEqual(frames[1]["type"], "error")
        self.assertEqual(frames[1]["code"], "INTERNAL")
        self.assertIn("Unknown command", frames[1]["message"])

        self.assertEqual(frames[2], {"type": "result", "data": {"reused": False}})
        self.assertEqual(frames[3], {"type": "result", "data": {}})

    def test_muse_error_during_command_emitted_cleanly(self):
        fake_session = FakeSession()

        def fail_generate(*args, **kwargs):
            raise MuseError("DELIVERY_NOT_CONFIRMED", "Delivery not confirmed after send")

        fake_session.generate = fail_generate

        commands = [
            {"command": "open", "profileDir": "D:/fake/profile"},
            {"cmd": "generate", "prompt": "Hi", "outPath": self.safe_out_path},
            {"cmd": "close"},
        ]
        input_text = "\n".join(json.dumps(c) for c in commands) + "\n"

        with patch("automation.muse.cli.open_session", return_value=fake_session):
            output = run_cli_with_stdin(input_text)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(
            frames[0],
            {
                "type": "error",
                "code": "DELIVERY_NOT_CONFIRMED",
                "message": "Delivery not confirmed after send",
            },
        )
        self.assertEqual(frames[1], {"type": "result", "data": {}})


class TestCliStartupValidation(unittest.TestCase):
    def test_empty_startup_input(self):
        output = run_cli_with_stdin("")
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")

    def test_malformed_startup_json(self):
        output = run_cli_with_stdin("{bad json}\n")
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")

    def test_startup_non_dict_json(self):
        output = run_cli_with_stdin("[\"command\", \"check\"]\n")
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")
        self.assertIn("JSON object", frames[0]["message"])

    def test_startup_missing_command(self):
        output = run_cli_with_stdin(json.dumps({"profileDir": "D:/fake"}) + "\n")
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")
        self.assertIn("command is required", frames[0]["message"])

    def test_startup_missing_profile_dir(self):
        output = run_cli_with_stdin(json.dumps({"command": "check"}) + "\n")
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")
        self.assertIn("profileDir", frames[0]["message"])

    def test_startup_unknown_command(self):
        output = run_cli_with_stdin(
            json.dumps({"command": "nonexistent", "profileDir": "D:/fake"}) + "\n"
        )
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")
        self.assertIn("Unknown command", frames[0]["message"])

    def test_startup_invalid_max_ms_type(self):
        bad_inputs = ["bad", -10, 0, True, 1e999, "1e999"]
        for bad_val in bad_inputs:
            raw = json.dumps({"command": "login", "profileDir": "D:/fake", "maxMs": bad_val}) + "\n"
            output = run_cli_with_stdin(raw)
            frames = [json.loads(line) for line in output.splitlines() if line.strip()]
            self.assertEqual(len(frames), 1, f"Failed for maxMs={bad_val}")
            self.assertEqual(frames[0]["type"], "error")
            self.assertEqual(frames[0]["code"], "INTERNAL")
            self.assertIn("maxMs", frames[0]["message"])

    def test_startup_invalid_poll_ms_type(self):
        bad_inputs = ["bad", -5, 0, False, 1e999]
        for bad_val in bad_inputs:
            raw = json.dumps({"command": "login", "profileDir": "D:/fake", "pollMs": bad_val}) + "\n"
            output = run_cli_with_stdin(raw)
            frames = [json.loads(line) for line in output.splitlines() if line.strip()]
            self.assertEqual(len(frames), 1, f"Failed for pollMs={bad_val}")
            self.assertEqual(frames[0]["type"], "error")
            self.assertEqual(frames[0]["code"], "INTERNAL")
            self.assertIn("pollMs", frames[0]["message"])

    def test_startup_invalid_hidden_type(self):
        raw = json.dumps({"command": "check", "profileDir": "D:/fake", "hidden": "invalid"}) + "\n"
        output = run_cli_with_stdin(raw)
        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0]["type"], "error")
        self.assertEqual(frames[0]["code"], "INTERNAL")
        self.assertIn("hidden", frames[0]["message"])

    def test_open_session_failure_emits_error(self):
        input_json = json.dumps({"command": "open", "profileDir": "D:/fake"}) + "\n"
        with patch(
            "automation.muse.cli.open_session",
            side_effect=MuseError("SESSION_EXPIRED", "Chat UI not found"),
        ):
            output = run_cli_with_stdin(input_json)

        frames = [json.loads(line) for line in output.splitlines() if line.strip()]
        self.assertEqual(
            frames[0],
            {"type": "error", "code": "SESSION_EXPIRED", "message": "Chat UI not found"},
        )


class TestPathSafetyFunctions(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_is_safe_filename(self):
        self.assertTrue(is_safe_filename("video.mp4"))
        self.assertTrue(is_safe_filename("clip_123-final.webm"))
        self.assertFalse(is_safe_filename(""))
        self.assertFalse(is_safe_filename("."))
        self.assertFalse(is_safe_filename(".."))
        self.assertFalse(is_safe_filename(" leading_space.mp4"))
        self.assertFalse(is_safe_filename("trailing_dot."))
        self.assertFalse(is_safe_filename("illegal:stream.mp4"))
        self.assertFalse(is_safe_filename("illegal*char.mp4"))
        self.assertFalse(is_safe_filename("CON.mp4"))
        self.assertFalse(is_safe_filename("nul.txt"))
        self.assertFalse(is_safe_filename("aux.mov"))

    def test_is_safe_out_path(self):
        safe_path = os.path.join(self.temp_dir.name, "my_video.mp4")
        self.assertTrue(is_safe_out_path(safe_path))

        # Relative paths rejected before realpath resolution
        self.assertFalse(is_safe_out_path("output.mp4"))
        self.assertFalse(is_safe_out_path("./output.mp4"))
        self.assertFalse(is_safe_out_path("../output.mp4"))
        self.assertFalse(is_safe_out_path("sub/folder/video.mp4"))
        self.assertFalse(is_safe_out_path(r"sub\folder\video.mp4"))

        # Empty and null bytes
        self.assertFalse(is_safe_out_path(""))
        self.assertFalse(is_safe_out_path("invalid\0path.mp4"))

        # Non-existent parent directory
        self.assertFalse(is_safe_out_path("C:/nonexistent_folder_abc/video.mp4"))

        # Drive roots
        self.assertFalse(is_safe_out_path("C:/video.mp4"))
        self.assertFalse(is_safe_out_path("/video.mp4"))

        # Windows system folder
        win_dir = os.environ.get("SystemRoot", "C:/Windows")
        self.assertFalse(is_safe_out_path(os.path.join(win_dir, "evil.mp4")))


if __name__ == "__main__":
    unittest.main()
