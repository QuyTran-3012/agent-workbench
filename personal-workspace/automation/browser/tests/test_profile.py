"""Tests for browser profile locking, path canonicalization, and concurrency."""

import os
import shutil
import tempfile
import threading
import unittest

from automation.browser.profile import (
    ProfileLock,
    ProfileLockedError,
    canonicalize_profile_path,
    is_profile_locked,
)


class TestProfileLock(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp(prefix="test_profile_lock_")

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_canonicalize_profile_path(self):
        path1 = os.path.join(self.temp_dir, "foo", "..", "bar")
        canonical = canonicalize_profile_path(path1)
        expected = os.path.realpath(os.path.abspath(os.path.join(self.temp_dir, "bar")))
        self.assertEqual(canonical, expected)

    def test_acquire_and_release(self):
        profile_path = os.path.join(self.temp_dir, "profile_a")
        lock = ProfileLock(profile_path)
        self.assertFalse(lock.is_locked)
        self.assertFalse(is_profile_locked(profile_path))

        lock.acquire()
        self.assertTrue(lock.is_locked)
        self.assertTrue(is_profile_locked(profile_path))

        lock.release()
        self.assertFalse(lock.is_locked)
        self.assertFalse(is_profile_locked(profile_path))

        # Idempotent release
        lock.release()
        self.assertFalse(lock.is_locked)

    def test_context_manager(self):
        profile_path = os.path.join(self.temp_dir, "profile_ctx")
        with ProfileLock(profile_path) as lock:
            self.assertTrue(lock.is_locked)
            self.assertTrue(is_profile_locked(profile_path))
        self.assertFalse(lock.is_locked)
        self.assertFalse(is_profile_locked(profile_path))

    def test_realpath_locking_equivalence(self):
        """Locks acquired via different path representations of the same realpath must conflict."""
        base = os.path.join(self.temp_dir, "shared_profile")
        os.makedirs(os.path.join(base, "nested"), exist_ok=True)
        alias_path = os.path.join(base, "nested", "..")

        lock1 = ProfileLock(base)
        lock2 = ProfileLock(alias_path, timeout_sec=0.05)

        lock1.acquire()
        try:
            with self.assertRaises(ProfileLockedError):
                lock2.acquire()
        finally:
            lock1.release()

        # Once released, alias can acquire
        lock2.acquire()
        self.assertTrue(lock2.is_locked)
        lock2.release()

    def test_concurrent_lock_rejection(self):
        profile_path = os.path.join(self.temp_dir, "profile_b")
        lock1 = ProfileLock(profile_path)
        lock1.acquire()

        lock2 = ProfileLock(profile_path, timeout_sec=0.05)
        with self.assertRaises(ProfileLockedError) as ctx:
            lock2.acquire()

        self.assertIn("already locked", str(ctx.exception).lower())
        self.assertEqual(ctx.exception.owner_pid, os.getpid())

        lock1.release()
        # Now lock2 can acquire successfully
        lock2.acquire()
        self.assertTrue(lock2.is_locked)
        lock2.release()

    def test_concurrency_across_threads(self):
        profile_path = os.path.join(self.temp_dir, "profile_threads")
        lock1 = ProfileLock(profile_path)
        lock1.acquire()

        thread_errors = []

        def worker():
            lock_worker = ProfileLock(profile_path, timeout_sec=0.05)
            try:
                lock_worker.acquire()
                lock_worker.release()
            except ProfileLockedError as e:
                thread_errors.append(e)

        t = threading.Thread(target=worker)
        t.start()
        t.join()

        self.assertEqual(len(thread_errors), 1)
        self.assertEqual(thread_errors[0].owner_pid, os.getpid())

        lock1.release()

        # Thread after release succeeds
        worker_success = []

        def worker2():
            lock_worker = ProfileLock(profile_path, timeout_sec=0.1)
            try:
                lock_worker.acquire()
                worker_success.append(lock_worker.is_locked)
                lock_worker.release()
            except Exception:
                pass

        t2 = threading.Thread(target=worker2)
        t2.start()
        t2.join()

        self.assertEqual(worker_success, [True])


if __name__ == "__main__":
    unittest.main()
