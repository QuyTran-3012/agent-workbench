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

from automation.muse.cli import is_safe_filename, is_safe_out_path, main, run_cli_with_stdin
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
    """Mock MuseSession for CLI testing."""

    def __init__(self):
        self._closed = False
        self._bsession = MagicMock()
        self._bsession.lifecycle = MagicMock()
        self._generate_called = False

    def new_chat(self):
        if self._closed:
            raise RuntimeError("Session closed")

    def reload(self):
        if self._closed:
            raise RuntimeError("Session closed")
        return {"fresh_chat": True}

    def generate(self, prompt, images, delay_ms, timeout_ms, out_path, chat_name=None, on_log=None):
        self._generate_called = True
        if self._closed:
            raise RuntimeError("Session closed")
        if on_log:
            on_log("Processing video generation")
        return {"kind": "video", "width": 1280, "height": 720, "gen_ms": 1500}

    def close(self):
        self._closed = True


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
        # Startup config followed by cancel command on stdin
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
            # Wait up to 1 second for background reader to process cancel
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
        self.assertEqual(frames[0], {"type": "result", "data": {}})
        self.assertEqual(frames[1], {"type": "result", "data": {"fresh_chat": True}})
        self.assertEqual(frames[2], {"type": "result", "data": {}})
        self.assertTrue(fake_session._closed)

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

    def test_cancel_during_generate_closes_session_and_exits(self):
        fake_session = FakeSession()
        generate_started = threading.Event()
        cancel_seen = threading.Event()

        def slow_generate(*args, **kwargs):
            generate_started.set()
            deadline = time.time() + 3.0
            while time.time() < deadline:
                if fake_session._closed:
                    cancel_seen.set()
                    return {"kind": "no_video"}
                time.sleep(0.01)
            return {"kind": "no_video"}

        fake_session.generate = slow_generate

        def yield_cancel():
            # Wait for generate to actually start on the main thread
            generate_started.wait(timeout=2.0)
            return json.dumps({"cmd": "cancel"}) + "\n"

        stream = StreamingInput(
            [
                json.dumps({"command": "open", "profileDir": "D:/fake/profile"}) + "\n",
                json.dumps(
                    {
                        "cmd": "generate",
                        "prompt": "Generate slow video",
                        "outPath": self.safe_out_path,
                    }
                )
                + "\n",
                yield_cancel,
            ]
        )

        with patch("automation.muse.cli.open_session", return_value=fake_session):
            start = time.time()
            output = run_cli_with_stdin(stream)
            elapsed = time.time() - start

        self.assertTrue(fake_session._closed)
        self.assertTrue(fake_session._bsession.lifecycle.cancel.called)
        self.assertTrue(cancel_seen.is_set())
        # Confirms main() returned promptly without waiting out the full 3.0s deadline
        self.assertLess(elapsed, 2.5)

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

        # Verifies the loop did not crash and continued to process subsequent commands
        self.assertEqual(frames[2], {"type": "result", "data": {}})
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

        self.assertFalse(is_safe_out_path(""))
        self.assertFalse(is_safe_out_path("invalid\0path.mp4"))
        self.assertFalse(is_safe_out_path("C:/nonexistent_folder_abc/video.mp4"))
        self.assertFalse(is_safe_out_path("C:/video.mp4"))
        self.assertFalse(is_safe_out_path("/video.mp4"))

        # Windows system folder
        win_dir = os.environ.get("SystemRoot", "C:/Windows")
        self.assertFalse(is_safe_out_path(os.path.join(win_dir, "evil.mp4")))


if __name__ == "__main__":
    unittest.main()
