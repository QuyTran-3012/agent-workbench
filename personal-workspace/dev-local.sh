#!/usr/bin/env bash
# Linux counterpart of dev-local.bat: web (next dev, port 3010) plus the Studio, TikTok, TTS, prompt and AI Office workers.
# Needs: Node 22, a running PostgreSQL 17, app/.env. Ctrl+C stops everything.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/app" || exit 1
PORT="${PORT:-3010}"

if [ ! -f .env ]; then
  echo "[ERROR] app/.env is missing. Copy .env.example to .env and fill it in first." >&2
  exit 1
fi

# Stop workers left over from an earlier run (stale workers exhaust the DB connection slots).
pkill -f "node.*personal-workspace/app" 2>/dev/null || true

[ -d node_modules ] || npm ci || exit 1
npm run db:generate || exit 1
npm run db:deploy || exit 1

pids=()
trap 'kill "${pids[@]}" 2>/dev/null' EXIT INT TERM
run() { "$@" & pids+=($!); }

run npm run worker:studio-ai
run npm run worker:muse-session
run npm run worker:muse-clips
run npm run worker:render
run npm run worker
if [ "${CIT_DISABLED:-}" != "1" ]; then
  run ../tools/cit-voice.sh start
  run npm run worker:tts
fi
if [ "${PROMPT_WORKER_DISABLED:-}" != "1" ]; then run npm run worker:prompts; fi
run npm run worker:ai-office

echo "Web: http://localhost:$PORT (hot reload on file save)"
npx next dev -H 0.0.0.0 -p "$PORT"
