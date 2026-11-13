# AGENTS.md

Shared rules for every coding agent in this repository. Antigravity and Codex read this file directly; Claude Code loads it through `@AGENTS.md` in `CLAUDE.md`. Put rules that apply to all agents here, and Claude-only rules (plugin skills, subagents) in `CLAUDE.md`.

## What this repo is

The user's personal repo, with three roles:

1. **Self-development:** learning material and exercises, starting with the AI Engineer study plan in `ai-engineer-roadmap/ai-engineer-study-plan.md`. Five more plans use the same format (parts with `- [ ]` checklists, tick as done, don't rewrite): `youtube-channel/youtube-channel-plan.md` (starting a YouTube channel), `cv-job-search/cv-job-search-plan.md` (updating the CV and job hunting), `english-learning/english-from-scratch-study-plan.md` (English from zero), `claude-ai-learning/learn-claude-study-plan.md` (using and configuring Claude: Claude Code, skills, MCP, hooks, Agent SDK) and `system-design-learning/system-design-study-plan.md` (senior full-stack system design: end-to-end web, API contracts, data, distributed systems, security, operations, AI systems, decision-making and interviews; the same folder also holds `design-system-senior-frontend-roadmap.md`, a 16-week frontend design-system plan). Each ends with a tracking table the user fills in. `demo-labs/` is the sandbox for trying tools and small apps, one folder per experiment; it has no plan. `README.md` lists every project with a count in its heading; when a project is added or removed, update that table and the count.
2. **Web apps:** the user builds their web apps inside this repo. `personal-workspace/app/` uses Next.js (Node 22): `npm run dev`, `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`. Auth uses Better Auth + PostgreSQL/Prisma; database commands and environment setup are in `personal-workspace/AGENTS.md`. Integration tests must use `personal_workspace_test`, never the development database.
3. **Shared agent setup for other projects:** skills in `.claude/skills/` and plugin config in `.claude/settings.json` are the source of truth that other projects reuse. Keep them project-agnostic, and remember a change here affects every project that uses them. `.agents/skills` is a symlink to `.claude/skills`, so Antigravity and Claude Code share one set (`find-skills`, `grilling`, `humanizer`, `markitdown`, `notebooklm`, `agy-delegate`, `codex-delegate`, `delegate-setup`, `delegate-plan`, `delegate-handoff`, `delegate-quota`, `last30days`, `prompt-master`, plus `api-design-principles` for API design and `supabase-postgres-best-practices` for PostgreSQL); edit skills under `.claude/skills/` only. Project-only skills live in `<project>/.claude/skills/` and are listed in that project's `AGENTS.md`; agents that don't discover nested skills read the `SKILL.md` there by hand. `docs/skills/` explains each skill in Vietnamese, one subfolder per location (`shared/`, `<project>/`, `plugins/`); when a skill or plugin is added or removed, update its doc and the list in `docs/skills/README.md`.

## Per-project rules

Each project folder (`ai-engineer-roadmap/`, `youtube-channel/`, `cv-job-search/`, `english-learning/`, `claude-ai-learning/`, `system-design-learning/`, `demo-labs/`, `personal-workspace/`) has its own brain:

- `AGENTS.md`: rules for that project only. It may add or tighten the rules in this file, never loosen them; on conflict this file wins. Roadmap rules (one growing exercise project, stack, commands) live in `ai-engineer-roadmap/AGENTS.md`.
- `CLAUDE.md`: imports `@AGENTS.md`, `@context.md`, `@memory.md` for Claude Code.
- `context.md`: an index of the folder's files.
- `memory.md`: dated lessons for that project, committed to git, so no personal data in it.
- `.claude/skills/`: project-only skills, created only when one exists.
- NotebookLM: each project uses one main notebook, plus topic notebooks only when the user asks for one; every ID is listed in a `## NotebookLM` section of that project's `AGENTS.md`. Pass `-n <the matching id>` on every `notebooklm` command for the project, never `notebooklm use`, and never touch another project's notebook. If the section is missing, ask before creating a notebook named after the folder, then record its ID there.

When a project is added, give it the same files.

## Picking skills

Pick skills yourself for every request; the user doesn't have to name one. This applies at the root and inside every project folder.

1. Before starting, match the request against, in this order: the project's own `<project>/.claude/skills/` (when working inside a project folder), the repo's shared `.claude/skills/` (usable from every project, not only at the root), and, for Claude Code, the plugin skills listed in `CLAUDE.md`. Use `docs/skills/README.md` (and the per-skill docs it links) as the catalogue to match against. Read the matching `SKILL.md` and follow it, even when the tool does not auto-discover nested skills.
2. For every request from the user, open your reply with a skill suggestion based on `docs/skills/`: the skill you will use, or "no skill fits" in one line. Show a table (skill | why it fits | recommended?) only when several skills fit and the choice changes the work; then wait for the user's answer. Otherwise name your pick in one line and go on.
3. Say which skill you are using before you start the work, not after.
4. When a project skill and a shared skill cover the same thing, the project one wins. When several match, process skills (brainstorming, debugging) come before domain skills; load only the ones the task needs.
5. When nothing matches, just do the work. If a capability is missing that deserves a skill, search with `find-skills` and propose it; install only after the user agrees.

## Lessons (memory.md)

Agents don't learn between sessions; only files carry knowledge forward. So:

- Before starting work, read the `memory.md` that applies: the project's own for work inside a project folder, the root `memory.md` for everything else (tooling, agents, skills, git, setup). Claude Code loads them through `CLAUDE.md`; other agents read them by hand.
- Before ending a task that taught something reusable, append a dated lesson (`## YYYY-MM-DD: topic`, short bullets) to that same file without being asked: a tool's limit or quirk, a command that works, an approach that failed and why, a fix, a user preference. Skip what the code, git history or docs already record.
- Never write personal data or secrets there; facts about the user go to Claude's auto memory. Keep each file under 100 lines by merging or dropping stale lessons.
- A delegated agent (see below) doesn't edit `memory.md`; it lists its lessons in its report and the orchestrator writes them.

## Delegated tasks

### Receiving a task from the local Tasks app

When the user asks to work on a ticket such as `TASK-123`, first read `docs/delegate-tasks-tool.md`
and use this repository's `tools/delegate-tasks.mjs` to retrieve that exact ticket. The ticket's
Description is the execution prompt; read it with the applicable repository/project rules and any
linked brief before working. Use your own agent slug (`antigravity`, `codex`, `claude`, or the
configured custom name); do not impersonate the assigned agent or change assignment to claim work.
The tool may decrypt its own saved Windows connection profile after the user connects it through
`node tools/delegate-tasks.mjs connect <profile>`, or use `DELEGATE_TASKS_COOKIE` from the environment.
Never print, copy into plans, or extract session credentials into chat. This permission covers only this tool's
own credential profile, not arbitrary browser cookies, other applications' secrets or account files.
If no key is given, list ready tasks assigned to your agent and ask which one when ambiguous.
No task is selected merely by listing. Do not execute backlog, archived, done, or unassigned work
without the user's direction and a ready assignment. Missing authentication is a blocker, not
permission to read credential files or write the database directly.

Claim the current version before editing; a failed claim means do not begin. Check dependencies and
approval recorded in the prompt/plan. After implementation, write the report allowed by the brief
and submit a concise result through the tool for review, not Done. An authorized reviewer closes it
after verification. These get/start/report tool calls are allowed for receiving agents; the planner
retains responsibility for plan edits, assignment, general synchronization and final acceptance.
For IDE handoff, the linked ticket remains `to_do` until the receiver successfully claims it. The
local plan may already say `running` to record that the handoff was issued. A running remote ticket
must not be reset or claimed by another session without resolving the existing run with the user.

`.delegate/tasks/YYYY-MM-DD-<slug>/` is the shared workspace for work split across agents (created by `delegate-plan`). If you were dispatched a task from it:

- Your brief (`Tn.brief.md`) is the whole job. Change only the files it allows.
- Don't edit anything under `.delegate/`, and don't run `git add` or `git commit`. The orchestrator reviews and commits. The one exception: when the prompt that handed you the task names a report file (`.delegate/tasks/<job>/Tn.report.md`), write exactly that file and no other.
- End your reply with the report the brief asks for, or write it to the report file the prompt names. Otherwise the orchestrator saves your reply as `Tn.report.md`.
- If the task can't be finished within the brief, stop and say so in the report instead of widening the scope.
- Subagents (any agent, delegated or not): fan out only when the parts are independent (no shared files, no dependency on each other's results), max 3 at once per main agent, queue the rest.
- Small work (complexity L1–L2: a bug fix, a few files, one clear change) is done inline by the agent handling the request. Don't write a delegate plan, brief or handoff for it unless the user asks for one by name. Subagents edit only files the brief (or the task) allows; the main agent merges their results into one report.

## Conventions

- Write docs, plans and replies in Vietnamese (the user writes in Vietnamese). Rule files (`AGENTS.md`, `CLAUDE.md`, `SKILL.md`) are written in English so every agent reads them the same way.
- File and folder names must be English (lowercase kebab-case, ASCII, no spaces or Vietnamese words), in every project, including URL routes, composition IDs and asset names. File contents may stay Vietnamese. Rename with `git mv` where the path is tracked, then fix every reference.
- Never read a `.pdf` or `.docx` directly. Convert it to Markdown first with the `markitdown` skill (`markitdown <file> -o <file>.md`) and read the `.md`, which costs far fewer tokens. If the file holds personal data (a CV, an ID), write the `.md` somewhere git-ignored or outside the repo.
- Never commit secrets or account files: API keys and tokens, service-account JSON, `~/.claude/settings.json`, Antigravity login files (`antigravity-oauth-token`, `google_accounts.json`, anything under `~/.gemini` or `~/.agy-profiles`). Each machine logs in by itself.

## Git

- Remote `origin` is `git@github-2:QuyTran-3012/Claude-storage.git`. `github-2` is an SSH host alias in `~/.ssh/config` that uses key `~/.ssh/id_ed25519_github2` (GitHub account QuyTran-3012). Keep the alias: switching to `git@github.com:` would push with this machine's other account (`yukitran30121997`).
- Commit author is set in this repo's local git config to `QuyTran-3012 <351791911+QuyTran-3012@users.noreply.github.com>`. The global git config on this machine belongs to the other account, so don't override the local setting.
- Default branch: `main`.
- Setting up a new machine: follow `docs/setup/new-machine-setup.md`.
