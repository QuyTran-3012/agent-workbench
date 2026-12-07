#!/usr/bin/env bash
# Linux/macOS counterpart of cit-voice.ps1: CIT Voice Studio local service (setup | start | health). Binds 127.0.0.1 only.
set -euo pipefail
cmd="${1:-}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
svc="$here/../services/cit-voice"
storage_local="${CLAUDE_STORAGE_LOCAL:-$here/../../../claude-storage-local}"
export HF_HOME="$storage_local/cit-voice/hf-cache"
export PORT="${CIT_PORT:-8001}"
case "$cmd" in
  setup)
    mkdir -p "$HF_HOME"
    cd "$svc" && uv sync
    ;;
  start)
    if curl -fsS --max-time 5 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
      echo "CIT Voice is already running."
      exit 0
    fi
    cd "$svc"
    if [ -x .venv/bin/python ]; then exec .venv/bin/python -m apps.web_stream; else exec uv run vieneu-stream; fi
    ;;
  health)
    curl -fsS --max-time 5 -w '\nHTTP %{http_code}\n' "http://127.0.0.1:$PORT/health"
    ;;
  *)
    echo "usage: cit-voice.sh setup|start|health" >&2
    exit 2
    ;;
esac
