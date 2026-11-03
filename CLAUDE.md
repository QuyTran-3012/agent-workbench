# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

The user's personal repo, with three roles:

1. **Self-development:** learning material and exercises, starting with the AI Engineer study plan in `ai-engineer-roadmap/lo-trinh-ai-engineer.md`. Three more plans use the same format (parts with `- [ ]` checklists, tick as done, don't rewrite): `youtube-channel/ke-hoach-kenh-youtube.md` (starting a YouTube channel), `cv-job-search/ke-hoach-cv-tim-viec.md` (updating the CV and job hunting) and `english-learning/lo-trinh-tieng-anh-mat-goc.md` (English from zero). Each ends with a tracking table the user fills in. `README.md` lists every project with a count in its heading; when a project is added or removed, update that table and the count.
2. **Web apps:** the user builds their web apps inside this repo. None exist yet, so there is no build, lint or test setup. When an app is added, record its run/build/test commands here.
3. **Shared Claude setup for other projects:** skills in `.claude/skills/` and plugin config in `.claude/settings.json` are the source of truth that other projects reuse. Keep them project-agnostic, and remember a change here affects every project that uses them. Antigravity shares the same skills through the `.agents/skills` → `.claude/skills` symlink and reads `AGENTS.md`; keep both in sync with this file. `docs/skills/` explains each skill in Vietnamese; when a skill or plugin is added or removed, update its doc and the list in `docs/skills/README.md`.

About the roadmap:

- The roadmap has 8 parts (Python basics → backend/DB → LLM API → prompting → RAG → agents → evaluation → production). Each part has `- [ ]` checklists and one exercise. Tick items (`- [x]`) as the user finishes them rather than rewriting the plan.
- The roadmap suggests growing the exercises into **one project** across parts (e.g. the Part 2 notes API/DB is reused by the Part 6 agent). When adding exercise code, build on earlier parts instead of starting separate throwaway projects, and record any new build/run/test commands in this file.
- Stack named in the roadmap: Python with `uv`/`venv`, FastAPI + Pydantic, PostgreSQL (+ pgvector), Docker / docker-compose.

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

## Delegation

- Independent pieces of a task (no shared files, no result dependency) → run as parallel subagents (`superpowers:dispatching-parallel-agents`), max 3 at once per main agent; queue the rest.
- Subagent model by task: search/read/summarize → haiku; implement/test → sonnet; design, architecture, review → opus.
- Work for Antigravity/Codex → follow the lanes in `.delegate/config.json` (set up with `delegate-setup`) via `agy-delegate` / `codex-delegate`.

## Conventions

- Write docs and replies in Vietnamese (the user writes in Vietnamese).

## Git

- Remote `origin` is `git@github-2:QuyTran-3012/Claude-storage.git`. `github-2` is an SSH host alias in `~/.ssh/config` that uses key `~/.ssh/id_ed25519_github2` (GitHub account QuyTran-3012). Keep the alias: switching to `git@github.com:` would push with this machine's other account (`yukitran30121997`).
- Commit author is set in this repo's local git config to `QuyTran-3012 <351791911+QuyTran-3012@users.noreply.github.com>`. The global git config on this machine belongs to the other account, so don't override the local setting.
- Default branch: `main`.
