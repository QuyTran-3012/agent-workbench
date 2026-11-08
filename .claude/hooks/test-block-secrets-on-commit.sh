#!/usr/bin/env bash
# Self-test for block-secrets-on-commit.sh. Run: bash .claude/hooks/test-block-secrets-on-commit.sh
# Fake secrets are built at runtime so this file never trips the hook itself.
set -u
hook="$(cd "$(dirname "$0")" && pwd)/block-secrets-on-commit.sh"
repo=$(mktemp -d); trap 'rm -rf "$repo"' EXIT
git -C "$repo" init -q && git -C "$repo" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
fail=0

run() { # run <expected-exit> <description> <command>
  jq -n --arg c "$3" --arg d "$repo" '{tool_name:"Bash",cwd:$d,tool_input:{command:$c}}' | bash "$hook" 2>/dev/null
  local got=$?
  if [[ $got == "$1" ]]; then echo "ok   $2"; else echo "FAIL $2 (exit $got, expected $1)"; fail=1; fi
}

echo "hello" >"$repo/clean.md"; git -C "$repo" add clean.md
run 0 "commit sạch được qua" "git commit -m x"
run 0 "lệnh không phải commit được qua" "ls -la"

key="sk-""ant-$(printf 'a%.0s' {1..30})"
echo "token=$key" >"$repo/leak.md"; git -C "$repo" add leak.md
run 2 "chặn API key đã stage" "git add . && git commit -m x"
run 0 "git log không bị chặn" "git log --oneline"
git -C "$repo" reset -q leak.md

touch "$repo/.env"; git -C "$repo" add .env
run 2 "chặn file .env" "git -C $repo commit -m x"
git -C "$repo" reset -q .env

git -C "$repo" -c user.email=t@t -c user.name=t commit -q -m clean
echo "\"private_""key\": \"x\"" >>"$repo/clean.md"
run 0 "thay đổi chưa stage không bị quét khi commit thường" "git commit -m x"
run 2 "commit -am quét cả thay đổi chưa stage" "git commit -am x"

exit $fail
