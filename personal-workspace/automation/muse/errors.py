"""Mirrors `MuseError`/`MuseErrorCode` from `app/src/modules/studio/muse/types.ts`."""

from __future__ import annotations

from typing import Optional

#: Mirrors TypeScript's `MuseErrorCode` union.
MUSE_ERROR_CODES = ("DELIVERY_NOT_CONFIRMED", "SESSION_EXPIRED", "NOT_SENT")


class MuseError(Exception):
    """Raised for the three Muse-domain failure codes the Node bridge understands.

    Mirrors `app/src/modules/studio/muse/types.ts`'s `MuseError` class: a `code`
    restricted to `MUSE_ERROR_CODES`, with `message` defaulting to the code itself.
    """

    def __init__(self, code: str, message: Optional[str] = None):
        if code not in MUSE_ERROR_CODES:
            raise ValueError(f"Invalid MuseError code: {code!r}")
        super().__init__(message or code)
        self.code = code
        self.message = message or code
