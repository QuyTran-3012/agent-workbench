#!/usr/bin/env bash
# PreToolUse hook (Bash): block `git commit` when the changes being committed contain secrets.
# Exit 2 = Claude Code blocks the tool call and shows stderr to Claude.
# Patterns use [x] tricks so this file itself never matches when committed.
set -u

input=$(cat)
cmd=$(jq -r '.tool_input.command // ""' <<<"$input")
cwd=$(jq -r '.cwd // "."' <<<"$input")

grep -Eq '(^|[;&|[:space:]])git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+commit\b' <<<"$cmd" || exit 0
git -C "$cwd" rev-parse --git-dir >/dev/null 2>&1 || exit 0

diff_args=(--cached)
# shortcut: `git commit -a` scans all tracked changes; `git commit <paths>` is not handled specially.
grep -Eq '[[:space:]](-a|--all|-[a-zA-Z]*a[a-zA-Z]*)([[:space:]]|$)' <<<"$cmd" && diff_args=(HEAD)

names=$(git -C "$cwd" diff "${diff_args[@]}" --name-only 2>/dev/null)
bad_names=$(grep -E '(^|/)(antigravity-oauth-toke[n]|google_accounts\.jso[n]|settings\.local\.jso[n]|\.en[v](\..*)?)$' <<<"$names")

added=$(git -C "$cwd" diff "${diff_args[@]}" -U0 2>/dev/null | grep -E '^\+[^+]')
bad_lines=$(grep -E 'sk[-]ant-[A-Za-z0-9_-]{20,}|ANTHROPIC_AUTH_TOKE[N]"?[[:space:]]*[:=][[:space:]]*"?[A-Za-z0-9_-]{20,}|"private_ke[y]"[[:space:]]*:|BEGIN [A-Z ]*PRIVATE KE[Y]|gh[p]_[A-Za-z0-9]{30,}|AIz[a][0-9A-Za-z_-]{35}' <<<"$added" | cut -c1-80)

if [[ -n "$bad_names" || -n "$bad_lines" ]]; then
  {
    echo "Chặn commit: có vẻ đang commit secret (quy tắc trong AGENTS.md)."
    [[ -n "$bad_names" ]] && echo "File không được commit:" && sed 's/^/  /' <<<"$bad_names"
    [[ -n "$bad_lines" ]] && echo "Dòng nghi là secret (cắt 80 ký tự):" && sed 's/^/  /' <<<"$bad_lines"
    echo "Bỏ các file/dòng này khỏi stage rồi commit lại. Nếu chắc chắn không phải secret, nhờ người dùng tự commit."
  } >&2
  exit 2
fi
exit 0
