#!/usr/bin/env bash
# Runs graphify for this project with the pinned venv of personal-workspace (one shared install, no second venv).
# Override the interpreter with GRAPHIFY_PYTHON.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python="${GRAPHIFY_PYTHON:-$root/../personal-workspace/.tools/graphify/.venv/bin/python}"
if [ ! -x "$python" ]; then
  echo "Graphify venv not found at $python (set GRAPHIFY_PYTHON or see docs/skills/personal-workspace/graphify.md)." >&2
  exit 1
fi
cd "$root"
if [ "$#" -eq 0 ]; then set -- --help; fi
exec "$python" -m graphify "$@"
