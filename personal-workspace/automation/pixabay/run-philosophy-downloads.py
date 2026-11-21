"""Download five bounded tracks for each Philosophy music situation."""

from __future__ import annotations

import os
import re
import unicodedata
import json
from pathlib import Path

from automation.pixabay.download_music import MusicFilters, download_music


SITUATIONS = (
    ("Suy ngẫm, cô đơn", "Ambient", "Peaceful", "Floating"),
    ("Mất việc, mất phương hướng", "Solo Piano", "Sad", "Slow"),
    ("Khủng hoảng nội tâm", "Ambient", "Dark", "Suspense"),
    ("Nhận ra giá trị bản thân", "Modern Classical", "Hopeful", "Elegant"),
    ("Kết thúc chữa lành", "Ambient", "Dreamy", "Slow"),
    ("Mở đầu gây tò mò", "Ambient", "Suspense", "Medium"),
)


def main() -> None:
    root = Path("downloads/pixabay-music")
    storage_local = os.environ.get("CLAUDE_STORAGE_LOCAL") or "D:/claude-storage-local"
    profile = Path(storage_local) / "profiles" / "pixabay-music"
    for index, (situation, genre, mood, movement) in enumerate(SITUATIONS):
        slug = unicodedata.normalize("NFKD", situation.lower()).encode("ascii", "ignore").decode()
        slug = re.sub(r"[^a-z0-9]+", "-", slug).strip("-")
        manifest = root / slug / "manifest.json"
        if manifest.exists():
            try:
                existing = json.loads(manifest.read_text(encoding="utf-8"))
                if len(existing.get("tracks", [])) >= 5:
                    print(f"Skipping completed: {situation}", flush=True)
                    continue
            except (OSError, json.JSONDecodeError):
                pass
        print(f"Starting {index + 1}/{len(SITUATIONS)}: {situation}", flush=True)
        download_music(
            filters=MusicFilters(
                genre=genre,
                mood=mood,
                movement=movement,
                duration="30-120",
                theme="music for videos",
            ),
            output_dir=root / slug,
            limit=5,
            situation=situation,
            profile_dir=str(profile),
            headless=False,
            manual_challenge=True,
        )
    print("All Philosophy music situations downloaded.", flush=True)


if __name__ == "__main__":
    main()
