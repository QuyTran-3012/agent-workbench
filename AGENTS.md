# AGENTS.md

Rules for Antigravity (and other agents that read `AGENTS.md`) in this repository.

- Read `CLAUDE.md` first: it holds this repo's purpose, conventions and git setup, and applies to every agent.
- Skills: `.agents/skills` is a symlink to `.claude/skills`, so Antigravity and Claude Code share one set (`find-skills`, `grilling`, `humanizer`, `agy-delegate`, `codex-delegate`, `delegate-setup`). Edit skills under `.claude/skills/` only.
- The plugin skills named in `CLAUDE.md` (`superpowers:*`, `ponytail*`, `claude-code-setup:*`) exist only in Claude Code. Ignore those routing rules in Antigravity.
- Never commit Antigravity account files (`antigravity-oauth-token`, `google_accounts.json`, anything under `~/.gemini` or `~/.agy-profiles`). Each machine logs in with `agy` itself.
