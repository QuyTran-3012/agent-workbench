"""Browser profile management and filesystem lock enforcement.

Ensures that Chrome profile directories are locked strictly by realpath to prevent
multiple concurrent Chrome processes from corrupting profile data (e.g. Default/LOCK).
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path
from typing import Optional

# Platform-specific file locking
if sys.platform == "win32":
    import msvcrt
else:
    import fcntl


class ProfileLockedError(RuntimeError):
    """Raised when a browser profile directory is already locked by another process."""

    def __init__(self, profile_dir: str, owner_pid: Optional[int] = None, message: str = ""):
        self.profile_dir = profile_dir
        self.owner_pid = owner_pid
        msg = message or f"Browser profile directory is already locked: {profile_dir} (owner pid: {owner_pid})"
        super().__init__(msg)


def canonicalize_profile_path(profile_dir: str) -> str:
    """Resolves junctions, symlinks, relative segments and case to a canonical path."""
    resolved = os.path.realpath(os.path.abspath(profile_dir))
    return resolved


class ProfileLock:
    """File-descriptor based exclusive lock on a browser profile directory.

    Guarantees cross-process mutual exclusion using kernel-level file locks
    (msvcrt on Windows, fcntl on POSIX).
    """

    LOCK_FILE_NAME = ".profile.lock"

    def __init__(self, profile_dir: str, timeout_sec: float = 0.0):
        self.raw_profile_dir = profile_dir
        self.canonical_dir = canonicalize_profile_path(profile_dir)
        self.timeout_sec = max(0.0, float(timeout_sec))
        self.lock_path = os.path.join(self.canonical_dir, self.LOCK_FILE_NAME)
        self._fd: Optional[int] = None
        self._is_locked = False

    @property
    def is_locked(self) -> bool:
        return self._is_locked

    def acquire(self) -> None:
        """Acquires exclusive lock. Raises ProfileLockedError if unavailable."""
        if self._is_locked:
            return

        os.makedirs(self.canonical_dir, exist_ok=True)

        start_time = time.monotonic()
        while True:
            try:
                # Open for read/write without truncating existing content yet
                flags = os.O_RDWR | os.O_CREAT
                if hasattr(os, "O_BINARY"):
                    flags |= os.O_BINARY

                fd = os.open(self.lock_path, flags, 0o600)
                try:
                    if sys.platform == "win32":
                        # Lock only byte 0 non-blocking as the lock marker
                        os.lseek(fd, 0, os.SEEK_SET)
                        msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
                    else:
                        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)

                    # Write lock marker at byte 0, metadata from byte 1
                    os.ftruncate(fd, 0)
                    meta = {
                        "pid": os.getpid(),
                        "locked_at": time.time(),
                        "canonical_dir": self.canonical_dir,
                    }
                    payload = json.dumps(meta).encode("utf-8")
                    os.lseek(fd, 0, os.SEEK_SET)
                    os.write(fd, b"\x00" + payload)
                    os.fsync(fd)

                    self._fd = fd
                    self._is_locked = True
                    return
                except (OSError, IOError) as lock_err:
                    # Attempt to read existing owner info for diagnostics
                    owner_pid = self._read_owner_pid(fd)
                    os.close(fd)
                    if time.monotonic() - start_time >= self.timeout_sec:
                        raise ProfileLockedError(
                            self.canonical_dir,
                            owner_pid=owner_pid,
                            message=f"Browser profile directory is already locked: {self.canonical_dir} (could not acquire within {self.timeout_sec}s: {lock_err})",
                        ) from lock_err
            except (OSError, IOError) as e:
                if isinstance(e, ProfileLockedError):
                    raise
                if time.monotonic() - start_time >= self.timeout_sec:
                    raise ProfileLockedError(
                        self.canonical_dir,
                        message=f"Browser profile directory lock failed for '{self.canonical_dir}': {e}",
                    ) from e

            time.sleep(0.05)

    def release(self) -> None:
        """Releases the exclusive lock and closes the file descriptor."""
        if not self._is_locked or self._fd is None:
            return

        try:
            if sys.platform == "win32":
                try:
                    os.lseek(self._fd, 0, os.SEEK_SET)
                    msvcrt.locking(self._fd, msvcrt.LK_UNLCK, 1)
                except (OSError, IOError):
                    pass
            else:
                try:
                    fcntl.flock(self._fd, fcntl.LOCK_UN)
                except (OSError, IOError):
                    pass

            try:
                os.close(self._fd)
            except (OSError, IOError):
                pass
        finally:
            self._fd = None
            self._is_locked = False

    def _read_owner_pid(self, fd: int) -> Optional[int]:
        try:
            offset = 1 if sys.platform == "win32" else 0
            os.lseek(fd, offset, os.SEEK_SET)
            content = os.read(fd, 512).decode("utf-8", errors="ignore")
            if content:
                content = content.lstrip("\x00")
                if content:
                    data = json.loads(content)
                    return data.get("pid")
        except Exception:
            pass
        return None

    def __enter__(self) -> ProfileLock:
        self.acquire()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.release()

    def __del__(self) -> None:
        try:
            self.release()
        except Exception:
            pass


def is_profile_locked(profile_dir: str) -> bool:
    """Checks whether a profile directory is currently locked by any process."""
    canonical = canonicalize_profile_path(profile_dir)
    lock_file = os.path.join(canonical, ProfileLock.LOCK_FILE_NAME)
    if not os.path.exists(lock_file):
        return False

    try:
        lock = ProfileLock(profile_dir, timeout_sec=0.0)
        lock.acquire()
        lock.release()
        return False
    except ProfileLockedError:
        return True
