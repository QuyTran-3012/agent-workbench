# AGENTS.md

Shared rules for every coding agent in this repository. Antigravity and Codex read this file directly; Claude Code loads it through `@AGENTS.md` in `CLAUDE.md`. Put rules that apply to all agents here, and Claude-only rules (plugin skills, subagents) in `CLAUDE.md`.

## What this repo is

The user's personal repo, with three roles:

1. **Self-development:** learning material and exercises, starting with the AI Engineer study plan in `ai-engineer-roadmap/lo-trinh-ai-engineer.md`. Four more plans use the same format (parts with `- [ ]` checklists, tick as done, don't rewrite): `youtube-channel/ke-hoach-kenh-youtube.md` (starting a YouTube channel), `cv-job-search/ke-hoach-cv-tim-viec.md` (updating the CV and job hunting), `english-learning/lo-trinh-tieng-anh-mat-goc.md` (English from zero) and `claude-ai-learning/lo-trinh-hoc-claude.md` (using and configuring Claude: Claude Code, skills, MCP, hooks, Agent SDK). Each ends with a tracking table the user fills in. `README.md` lists every project with a count in its heading; when a project is added or removed, update that table and the count.
2. **Web apps:** the user builds their web apps inside this repo. None exist yet, so there is no build, lint or test setup. When an app is added, record its run/build/test commands here.
3. **Shared agent setup for other projects:** skills in `.claude/skills/` and plugin config in `.claude/settings.json` are the source of truth that other projects reuse. Keep them project-agnostic, and remember a change here affects every project that uses them. `.agents/skills` is a symlink to `.claude/skills`, so Antigravity and Claude Code share one set (`find-skills`, `grilling`, `humanizer`, `agy-delegate`, `codex-delegate`, `delegate-setup`, `notebooklm`); edit skills under `.claude/skills/` only. `docs/skills/` explains each skill in Vietnamese; when a skill or plugin is added or removed, update its doc and the list in `docs/skills/README.md`.

## Per-project rules

Each project folder (`ai-engineer-roadmap/`, `youtube-channel/`, `cv-job-search/`, `english-learning/`, `claude-ai-learning/`) has its own brain:

- `AGENTS.md`: rules for that project only. It may add or tighten the rules in this file, never loosen them; on conflict this file wins. Roadmap rules (one growing exercise project, stack, commands) live in `ai-engineer-roadmap/AGENTS.md`.
- `CLAUDE.md`: imports `@AGENTS.md`, `@context.md`, `@memory.md` for Claude Code.
- `context.md`: an index of the folder's files.
- `memory.md`: dated lessons for that project, committed to git, so no personal data in it.
- `.claude/skills/`: project-only skills, created only when one exists.
- NotebookLM: each project uses exactly one notebook, whose ID is in a `## NotebookLM` section of that project's `AGENTS.md`. Pass `-n <that id>` on every `notebooklm` command for the project, never `notebooklm use`, and never touch another project's notebook. If the section is missing, ask before creating a notebook named after the folder, then record its ID there.

When a project is added, give it the same files.

## Conventions

- Write docs and replies in Vietnamese (the user writes in Vietnamese).
- Never commit secrets or account files: API keys and tokens, service-account JSON, `~/.claude/settings.json`, Antigravity login files (`antigravity-oauth-token`, `google_accounts.json`, anything under `~/.gemini` or `~/.agy-profiles`). Each machine logs in by itself.

## Git

- Remote `origin` is `git@github-2:QuyTran-3012/Claude-storage.git`. `github-2` is an SSH host alias in `~/.ssh/config` that uses key `~/.ssh/id_ed25519_github2` (GitHub account QuyTran-3012). Keep the alias: switching to `git@github.com:` would push with this machine's other account (`yukitran30121997`).
- Commit author is set in this repo's local git config to `QuyTran-3012 <351791911+QuyTran-3012@users.noreply.github.com>`. The global git config on this machine belongs to the other account, so don't override the local setting.
- Default branch: `main`.
- Setting up a new machine: follow `docs/setup-may-moi.md`.
