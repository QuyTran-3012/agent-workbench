#!/usr/bin/env bash
set -euo pipefail

DRY_RUN=false
for arg in "$@"; do
  case "$arg" in
    --dry-run)
      DRY_RUN=true
      ;;
    *)
      echo "Unknown argument: $arg" >&2
      echo "Usage: $0 [--dry-run]" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../app" && pwd)"
TEMPLATE_FILE="$SCRIPT_DIR/../ops/systemd/personal-workspace-ops-agent.service"

if [[ ! -f "$TEMPLATE_FILE" ]]; then
  echo "Error: template file not found: $TEMPLATE_FILE" >&2
  exit 1
fi

NODE_PATH="$(command -v node || true)"
if [[ -z "$NODE_PATH" ]]; then
  echo "Error: node command not found on PATH" >&2
  exit 1
fi

NODE_VER="$("$NODE_PATH" -v)"
if [[ "$NODE_VER" != v22* ]]; then
  echo "Error: node version must start with v22, found: $NODE_VER" >&2
  exit 1
fi

NODE_BIN_DIR="$(dirname "$NODE_PATH")"
TARGET_PATH="$NODE_BIN_DIR:$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"

for tool in docker systemctl; do
  if ! PATH="$TARGET_PATH" command -v "$tool" >/dev/null 2>&1; then
    echo "Warning: command '$tool' not found on PATH ($TARGET_PATH)" >&2
  fi
done

RENDERED="$(sed \
  -e "s|@APP_DIR@|$APP_DIR|g" \
  -e "s|@NODE_BIN_DIR@|$NODE_BIN_DIR|g" \
  -e "s|@PATH@|$TARGET_PATH|g" \
  "$TEMPLATE_FILE")"

if [[ "$DRY_RUN" == true ]]; then
  printf '%s\n' "$RENDERED"
  exit 0
fi

TARGET_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
mkdir -p "$TARGET_DIR"
TARGET_FILE="$TARGET_DIR/personal-workspace-ops-agent.service"

printf '%s\n' "$RENDERED" > "$TARGET_FILE"
systemctl --user daemon-reload

echo "Service file written to: $TARGET_FILE"
echo "systemd user daemon reloaded."
echo ""
echo "Next commands:"
echo "systemctl --user enable --now personal-workspace-ops-agent"
echo "journalctl --user -u personal-workspace-ops-agent -f"
echo "loginctl enable-linger $USER"
echo "Linger keeps the service running after logout."
