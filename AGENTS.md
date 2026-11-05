# AGENTS.md

Shared rules for every coding agent in this repository. Antigravity and Codex read this file directly; Claude Code loads it through `@AGENTS.md` in `CLAUDE.md`. Put rules that apply to all agents here, and Claude-only rules (plugin skills, subagents) in `CLAUDE.md`.

## What this repo is

The user's personal repo, with three roles:

1. **Self-development:** learning material and exercises, starting with the AI Engineer study plan in `ai-engineer-roadmap/lo-trinh-ai-engineer.md`. Four more plans use the same format (parts with `- [ ]` checklists, tick as done, don't rewrite): `youtube-channel/ke-hoach-kenh-youtube.md` (starting a YouTube channel), `cv-job-search/ke-hoach-cv-tim-viec.md` (updating the CV and job hunting), `english-learning/lo-trinh-tieng-anh-mat-goc.md` (English from zero) and `claude-ai-learning/lo-trinh-hoc-claude.md` (using and configuring Claude: Claude Code, skills, MCP, hooks, Agent SDK). Each ends with a tracking table the user fills in. `README.md` lists every project with a count in its heading; when a project is added or removed, update that table and the count.
2. **Web apps:** the user builds their web apps inside this repo. None exist yet, so there is no build, lint or test setup. When an app is added, record its run/build/test commands here.
3. **Shared agent setup for other projects:** skills in `.claude/skills/` and plugin config in `.claude/settings.json` are the source of truth that other projects reuse. Keep them project-agnostic, and remember a change here affects every project that uses them. `.agents/skills` is a symlink to `.claude/skills`, so Antigravity and Claude Code share one set (`find-skills`, `grilling`, `humanizer`, `agy-delegate`, `codex-delegate`, `delegate-setup`); edit skills under `.claude/skills/` only. `docs/skills/` explains each skill in Vietnamese; when a skill or plugin is added or removed, update its doc and the list in `docs/skills/README.md`.

About the roadmap:

- The roadmap has 8 parts (Python basics → backend/DB → LLM API → prompting → RAG → agents → evaluation → production). Each part has `- [ ]` checklists and one exercise. Tick items (`- [x]`) as the user finishes them rather than rewriting the plan.
- The roadmap suggests growing the exercises into **one project** across parts (e.g. the Part 2 notes API/DB is reused by the Part 6 agent). When adding exercise code, build on earlier parts instead of starting separate throwaway projects, and record any new build/run/test commands in this file.
- Stack named in the roadmap: Python with `uv`/`venv`, FastAPI + Pydantic, PostgreSQL (+ pgvector), Docker / docker-compose.

## Conventions

- Write docs and replies in Vietnamese (the user writes in Vietnamese).
- Never commit secrets or account files: API keys and tokens, service-account JSON, `~/.claude/settings.json`, Antigravity login files (`antigravity-oauth-token`, `google_accounts.json`, anything under `~/.gemini` or `~/.agy-profiles`). Each machine logs in by itself.

## Git

- Remote `origin` is `git@github-2:QuyTran-3012/Claude-storage.git`. `github-2` is an SSH host alias in `~/.ssh/config` that uses key `~/.ssh/id_ed25519_github2` (GitHub account QuyTran-3012). Keep the alias: switching to `git@github.com:` would push with this machine's other account (`yukitran30121997`).
- Commit author is set in this repo's local git config to `QuyTran-3012 <351791911+QuyTran-3012@users.noreply.github.com>`. The global git config on this machine belongs to the other account, so don't override the local setting.
- Default branch: `main`.
- Setting up a new machine: follow `docs/setup-may-moi.md`.
