# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. The shared rules for every agent (repo purpose, conventions, git) live in `AGENTS.md`, imported below; this file adds only what is specific to Claude Code.

@AGENTS.md
@memory.md

## Harness enforcement

`.claude/settings.json` denies some reads and commands, asks before `git push`, and runs `.claude/hooks/block-secrets-on-commit.sh` before every Bash call (details in `docs/harness-enforcement.md`). It loads only when Claude Code starts at the repo root, so tell the user to start there, not inside a project folder. If the hook or a deny rule blocks you, report it to the user instead of working around it.

## Skills

Skill descriptions load automatically; `docs/skills/` has the details (not auto-loaded). Where skills overlap, use:

- New app, new feature/module or restructure → `superpowers:brainstorming` → `writing-plans` → `executing-plans`. Bug fixes, small changes and edits inside an existing feature skip this chain: code directly.
- Bug or failing test → `superpowers:systematic-debugging`
- Review a change → `ponytail-review`; whole repo → `ponytail-audit`
- Stress-test a plan or decision → `grilling`, only when the user asks
- Polish prose (README, docs, blog) → `humanizer`
- Hand a coding task to Antigravity or Codex → `agy-delegate` / `codex-delegate`, only when the user asks; you stay the reviewer and make the commit
- Plan who does what across several agents → `delegate-plan`, only when the user asks; it stops for approval before dispatching
- Quota left on Codex / agy before a big dispatch → `delegate-quota`
- Missing capability → `find-skills`, but install into `.claude/skills/` (not `-g`) and add a doc in `docs/skills/shared/`
- Before saying "done" → `superpowers:verification-before-completion`

The plugin skills above (`superpowers:*`, `ponytail*`, `claude-code-setup:*`) exist only in Claude Code, which is why they live here and not in `AGENTS.md`.

## Delegation

- Independent pieces of a task → parallel subagents via `superpowers:dispatching-parallel-agents`, within the limits in `AGENTS.md` (Delegated tasks).
- Subagent model by task: search/read/summarize → haiku; implement/test → sonnet; design, architecture, review → opus.
- Work for Antigravity/Codex → follow the lanes in `.delegate/config.json` (set up with `delegate-setup`) via `agy-delegate` / `codex-delegate`.

## Telegram

**Off since 2026-11-07, at the user's request:** don't send status messages or run `tg-bot/tg-poll.sh`. If the user turns it back on, read the agent rules in `tg-bot/README.md` first. Never read or print `tg-bot/tg.env`.
