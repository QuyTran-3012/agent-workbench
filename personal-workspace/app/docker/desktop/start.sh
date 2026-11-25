#!/bin/bash
set -eu

cleanup() {
  if [ -n "${X11VNC_PID:-}" ]; then kill "$X11VNC_PID" 2>/dev/null || true; fi
  if [ -n "${FLUXBOX_PID:-}" ]; then kill "$FLUXBOX_PID" 2>/dev/null || true; fi
  if [ -n "${XVFB_PID:-}" ]; then kill "$XVFB_PID" 2>/dev/null || true; fi
}
trap cleanup TERM INT

# Khoá cũ còn lại sau khi container bị dừng đột ngột làm Xvfb báo "Server is already active for display 99"
rm -f /tmp/.X11-unix/X99 /tmp/.X99-lock 2>/dev/null || true

# Chrome chạy ở container worker khác IPC namespace, nên không dùng được X shared memory
# (cửa sổ hiện trắng trơn). Tắt MIT-SHM để client gửi ảnh qua socket X thường.
Xvfb :99 -screen 0 1920x1080x24 -nolisten tcp -ac -extension MIT-SHM &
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

x11vnc -display :99 -noshm -forever -shared -nopw -localhost -rfbport 5900 -quiet &
X11VNC_PID=$!

exec websockify --web /usr/share/novnc 6080 localhost:5900
