#!/usr/bin/env bash
# Linux/macOS counterpart of graphify.ps1: runs graphify from the pinned venv in .tools/graphify/.venv.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python="$root/.tools/graphify/.venv/bin/python"
if [ ! -x "$python" ]; then
  echo "Chua co moi truong Graphify rieng. Xem docs/skills/personal-workspace/graphify.md de cai dat." >&2
  exit 1
fi
cd "$root"
if [ "$#" -eq 0 ]; then set -- --help; fi
exec "$python" -m graphify "$@"
