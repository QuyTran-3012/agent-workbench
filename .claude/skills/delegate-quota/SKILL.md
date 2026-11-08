---
name: delegate-quota
description: >-
  Check how much usage quota is left on the delegate CLIs (Codex and Antigravity `agy`) before handing
  them work, so a queue does not die halfway on a rate limit. Use this whenever the user asks about quota,
  tokens left, usage limits, "còn bao nhiêu quota/token", "kiểm tra quota codex/agy", or before dispatching
  several tasks with delegate-plan, codex-delegate or agy-delegate, or when a delegated run failed with a
  429 or rate-limit error. DO NOT USE to configure lanes (delegate-setup) or to run tasks.
license: MIT
compatibility: Needs Node.js, plus `codex` and `agy` installed and logged in for their own checks.
---

# Delegate Quota

Delegation spends the user's subscription, not Claude's. A queue of five tasks that hits a limit at task
three leaves a half-finished plan, so look at the balance before dispatching and tell the user what is left.

## Codex: automatic

```bash
node "<skill-dir>/scripts/codex-quota.mjs"          # short summary
node "<skill-dir>/scripts/codex-quota.mjs" --json   # raw result, account id removed
```

`<skill-dir>` is the folder containing this `SKILL.md`. The script asks `codex app-server` for
`account/rateLimits/read`. That is a read of account state, so it uses no model tokens and changes
nothing. It reports the plan, the short window (about 5 hours) and the long window (7 days) as percent
used with the reset time, credits, and whether a limit has been reached.

If it fails, the message says why: `codex` missing from PATH, not logged in (`codex login status`), or no
reply within 30 seconds. Report that; do not guess a number.

## Side pane (Claude Code Desktop only)

If the `delegate-quota-panel` mod is installed, expanding this skill (or typing `/quota-panel`) opens a
"Quota" pane beside the chat with the same Codex and agy figures as bars and a refresh button.
It runs the scripts itself, so still answer the user in the chat. When the pane is not there, the
script output is all there is.

## Antigravity (`agy`): automatic

```bash
node "<skill-dir>/scripts/agy-quota.mjs"          # short summary
node "<skill-dir>/scripts/agy-quota.mjs" --json   # groups and windows
```

The script runs `agy -p /usage --output-format json`. agy answers that command itself, with no model call
and 0 tokens, and handles its own login. It reports percent used and the reset time of the 5-hour and
weekly windows for each model group (Gemini; Claude and GPT). Set `AGY_BIN` when `agy` is not on PATH.

The JSON shape is undocumented. If the script fails, report its message, do not guess a number. Also
watch for the real signal: a run that fails on rate limiting shows up as `status: "failed"` in the
relay's `result.json`, with a 429 or rate-limit message in `stderrTail`. Report it and wait rather than
retrying in a loop.

## How to report

Give one line per CLI with what you measured, and state what you could not measure:

> Codex (plus): cửa sổ 5 giờ đã dùng 1%, tuần 0%, reset 17:10. agy: Gemini 5 giờ đã dùng 1%, tuần 1%;
> Claude và GPT 0%.

When a plan is about to be dispatched, compare against its size. Several L3 or L4 tasks on a window that
is already mostly used is a reason to move work to the other CLI or wait for the reset; say so and let
the user decide.

Percent used is not tokens left. OpenAI does not publish how many tokens a percent is, and a heavy task
may use several percent, so do not convert it into a token count.
