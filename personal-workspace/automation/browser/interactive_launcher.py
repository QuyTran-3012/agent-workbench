"""Interactive browser launcher for human-in-the-loop challenge resolution.

Acquires exclusive ProfileLock, launches Chrome with the crawler's persistent profile,
waits for the user to solve the challenge / login and close Chrome, then cleanly releases
the lock upon termination.
"""

from __future__ import annotations

import argparse
import subprocess
import sys
import os

from automation.browser.profile import ProfileLock, ProfileLockedError


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Interactive Crawler Browser Launcher")
    parser.add_argument("--profile", required=True, help="Path to browser profile directory")
    parser.add_argument("--url", required=True, help="Target URL to open")
    parser.add_argument("--chrome-bin", required=True, help="Path to Chrome executable")
    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if not os.path.isfile(args.chrome_bin):
        sys.stderr.write(f"CHROME_NOT_FOUND: {args.chrome_bin}\n")
        return 11

    # Acquire exclusive non-blocking lock on profile directory
    lock = ProfileLock(args.profile, timeout_sec=0.0)
    try:
        lock.acquire()
    except ProfileLockedError as e:
        sys.stderr.write(f"PROFILE_LOCKED: {e}\n")
        return 10

    try:
        cmd = [
            args.chrome_bin,
            f"--user-data-dir={lock.canonical_dir}",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-blink-features=AutomationControlled",
            "--disable-session-crashed-bubble",
            "--hide-crash-restore-bubble",
            args.url,
        ]
        proc = subprocess.Popen(cmd)
        sys.stdout.write("LAUNCHED\n")
        sys.stdout.flush()
        proc.wait()
        return 0
    except Exception as e:
        sys.stderr.write(f"LAUNCH_FAILED: {e}\n")
        return 1
    finally:
        lock.release()


if __name__ == "__main__":
    sys.exit(main())
