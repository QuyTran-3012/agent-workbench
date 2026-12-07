#!/bin/sh
# Đặt tên đăng nhập và mật khẩu cho cổng vnc-gate (noVNC từ xa).
# Chạy từ personal-workspace/app trong terminal: ./scripts/vnc-gate-password.sh <tên-đăng-nhập>
# Mật khẩu được hỏi (không hiện chữ). Chỉ lưu hash bcrypt vào $CLAUDE_STORAGE_LOCAL/vnc-gate/users (ngoài git).
set -eu
user="${1:-}"
case "$user" in
  ""|*[!A-Za-z0-9._-]*) echo "Cách dùng: $0 <tên-đăng-nhập>   (chỉ chữ, số, . _ -)" >&2; exit 1;;
esac
cd "$(dirname "$0")/.."
uid="$(id -u)"
gid="$(id -g)"
docker compose --profile muse run --rm --no-deps --user 0 --entrypoint sh vnc-gate -c '
set -eu
hash="$(caddy hash-password)"
umask 077
printf "%s %s\n" "'"$user"'" "$hash" > /etc/caddy/auth/users
chown '"$uid:$gid"' /etc/caddy/auth /etc/caddy/auth/users
echo "Đã lưu cho tài khoản '"$user"'. Bật cổng: docker compose --profile muse up -d vnc-gate"
'
