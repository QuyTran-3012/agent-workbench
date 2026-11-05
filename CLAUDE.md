# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. The shared rules for every agent (repo purpose, conventions, git) live in `AGENTS.md`, imported below; this file adds only what is specific to Claude Code.

@AGENTS.md

## Skills

Skill descriptions load automatically; `docs/skills/` has the details (not auto-loaded). Where skills overlap, use:

- New app, feature or restructure → `superpowers:brainstorming` → `writing-plans` → `executing-plans`
- Bug or failing test → `superpowers:systematic-debugging`
- Review a change → `ponytail-review`; whole repo → `ponytail-audit`
- Stress-test a plan or decision → `grilling`, only when the user asks
- Polish prose (README, docs, blog) → `humanizer`
- Hand a coding task to Antigravity or Codex → `agy-delegate` / `codex-delegate`, only when the user asks; you stay the reviewer and make the commit
- Missing capability → `find-skills`, but install into `.claude/skills/` (not `-g`) and add a doc in `docs/skills/`
- Before saying "done" → `superpowers:verification-before-completion`

The plugin skills above (`superpowers:*`, `ponytail*`, `claude-code-setup:*`) exist only in Claude Code, which is why they live here and not in `AGENTS.md`.

## Delegation

- Independent pieces of a task (no shared files, no result dependency) → run as parallel subagents (`superpowers:dispatching-parallel-agents`), max 3 at once per main agent; queue the rest.
- Subagent model by task: search/read/summarize → haiku; implement/test → sonnet; design, architecture, review → opus.
- Work for Antigravity/Codex → follow the lanes in `.delegate/config.json` (set up with `delegate-setup`) via `agy-delegate` / `codex-delegate`.
