"""Shared Playwright browser automation package for personal-workspace."""

from .lifecycle import (
    BrowserCancelledError,
    BrowserLifecycle,
    BrowserTimeoutError,
    navigate_with_deadline,
)
from .policy import (
    BrowserCallbacks,
    ChallengeDetector,
    NetworkPolicy,
    PolicyViolationError,
    is_private_ip,
)
from .profile import ProfileLock, ProfileLockedError, canonicalize_profile_path, is_profile_locked
from .runtime import BrowserSession, launch_browser_session

__all__ = [
    "BrowserCancelledError",
    "BrowserLifecycle",
    "BrowserTimeoutError",
    "navigate_with_deadline",
    "BrowserCallbacks",
    "ChallengeDetector",
    "NetworkPolicy",
    "PolicyViolationError",
    "is_private_ip",
    "ProfileLock",
    "ProfileLockedError",
    "canonicalize_profile_path",
    "is_profile_locked",
    "BrowserSession",
    "launch_browser_session",
]
