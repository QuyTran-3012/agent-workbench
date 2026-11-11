"""Python port of the Muse (muse.ai) browser-automation layer, on top of
`automation.browser`'s shared Playwright runtime.
"""

from .errors import MUSE_ERROR_CODES, MuseError
from .session import MuseSession, check_session, open_session, run_login

__all__ = [
    "MUSE_ERROR_CODES",
    "MuseError",
    "MuseSession",
    "check_session",
    "open_session",
    "run_login",
]
