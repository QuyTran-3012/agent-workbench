# Upstream

- Repo: `Cuongyd196/cit-voice-studio`, commit `6fc8d14`.
- Copied on 2026-11-15 from `../youtube-channel/cit-voice-studio/` (lab copy). `LICENSE` and `NOTICE` are kept as is.
- Used only as a local TTS service on `127.0.0.1:8001` (`uv run vieneu-stream`).

Left out of the copy:

- `.git/`, `.github/`, `.venv/`, `gpu_venv/`, `models/` (recreated by `tools/cit-voice.ps1 setup`).
- `app-desktop/`, `packaging/` (desktop installer, not needed).
- `docs/screenshots/`, `assets/*.png` (screenshots).
- `__pycache__/`, `*.egg-info`, history, audio and output data.
