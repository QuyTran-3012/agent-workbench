#!/bin/bash
set -eu

cleanup() {
  if [ -n "${X11VNC_PID:-}" ]; then kill "$X11VNC_PID" 2>/dev/null || true; fi
  if [ -n "${FLUXBOX_PID:-}" ]; then kill "$FLUXBOX_PID" 2>/dev/null || true; fi
  if [ -n "${XVFB_PID:-}" ]; then kill "$XVFB_PID" 2>/dev/null || true; fi
}
trap cleanup TERM INT

rm -f /tmp/.X11-unix/X99 2>/dev/null || true

Xvfb :99 -screen 0 1920x1080x24 -nolisten tcp -ac &
XVFB_PID=$!

timeout=20
while [ ! -S /tmp/.X11-unix/X99 ]; do
  if [ "$timeout" -le 0 ]; then
    echo "Timed out waiting for /tmp/.X11-unix/X99" >&2
    exit 1
  fi
  sleep 1
  timeout=$((timeout - 1))
done

DISPLAY=:99 fluxbox &
FLUXBOX_PID=$!

x11vnc -display :99 -forever -shared -nopw -localhost -rfbport 5900 -quiet &
X11VNC_PID=$!

exec websockify --web /usr/share/novnc 6080 localhost:5900
