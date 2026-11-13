# AGENTS.md: personal-workspace

Rules for `personal-workspace/`. Everything in the repo-root `AGENTS.md` still applies; this file may only add or tighten rules, never loosen them. If the two conflict, the root file wins.

Files, lessons and skills follow "Per-project rules" and "Picking skills" in the root `AGENTS.md`: read `context.md` and `memory.md` first, project skills go in `personal-workspace/.claude/skills/` with a doc in `docs/skills/personal-workspace/`.

## Project rules

- The roadmap is `build-roadmap.md`. Tick items as they are really finished; don't rewrite the plan, and don't mark something done just because code for it exists.
- Two design sources: `design-system.md` for UI/UX and `design-architecture.md` for the technical side. Read the matching part before building, and say clearly what is proposed versus what exists. Diagrams and graphs are derived from these files, never the source. Don't create a MASTER.md that repeats `design-system.md`.
- Build one product that grows: no separate app per phase.
- Three modules (YouTube, AI Engineer, AI Studio) share one platform with clearly separated business logic.
- Stack: Next.js, TypeScript, PostgreSQL, Prisma, Docker Compose, GitHub Actions and GHCR. Pick supported versions when adding a dependency, then pin them.
- When importing data from the source projects, don't change their progress or content unless asked. Personal data, heavy files and secrets stay out of git.
- Follow the YouTube project's limits: prepare drafts only; never upload, publish, schedule or comment for the user.
- AI-generated code runs in an isolated environment with no secrets and no production access. Deploying the app and running untrusted code are two separate scopes.
<!-- - After writing or changing UI, reopen the real page with the Playwright CLI (e.g. `npx playwright screenshot --viewport-size=390,844 <url> <file>.png`, add `--color-scheme=dark` for the dark theme) and look at the screenshots: desktop and mobile, light and dark, before saying it's done. Keep screenshots out of git (a temp folder or `../../claude-storage-local/`). -->

## Graphify

This project has a code graph in `graphify-out/` (git-ignored). Every agent (Claude Code, Codex, Antigravity) follows these rules; they adapt upstream's `graphify codex install` section to the local wrapper, because the upstream installers write global config or git hooks rooted at the repo top, which this repo doesn't allow. Call `graphify` only through the wrapper: `./tools/graphify.ps1 <args>` in PowerShell, `powershell -NoProfile -File tools/graphify.ps1 <args>` in Git Bash, run from this folder. For `query`, `path`, `explain` and `update` you don't need the graphify skill: don't load its `SKILL.md` (52 KB); read it only to build the graph from scratch or run LLM extraction.

- For a codebase question or before changing code, run `query "<question>"` before your first grep, search or source-file read, and put this rule in every subagent prompt that explores code. Use `path "<A>" "<B>"` for how two things connect and `explain "<concept>"` for one concept. Read raw files only for lines the graph or an earlier read already located. Skip the graph for a one-line fix in a file you already know.
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review or when query/path/explain don't surface enough. Its "Built from commit" line shows freshness; if it is behind `git rev-parse HEAD` by code changes you rely on, run `update .` first.
- The graph is a map, not the source: verify INFERRED edges in the code. It is built from code (AST) only; design docs stay in `design-system.md` and `design-architecture.md`, read those directly.
- After modifying code, run `update .` (local AST only, no LLM, no token cost) before saying the task is done. Don't run LLM steps (`label`, `/graphify --update` for docs) unless the user asks.
- Only skip Graphify when the task is about wrong graph output or the user says not to use it.

## Skills

Project skills live in `.claude/skills/` under this folder. Read the matching `SKILL.md` before using one, even when the tool doesn't discover nested skills. Pick them first, then the shared skills in `../.claude/skills/` (`api-design-principles` for APIs, `supabase-postgres-best-practices` for PostgreSQL). Vietnamese docs: `../docs/skills/README.md`.

| Skill | Use for |
|---|---|
| `ui-ux-pro-max` | Main design work: shared standards, UX, responsive; call `search.py` by the absolute path of the copied skill |
| `frontend-design` | Visual direction and polishing screens within the agreed standards |
| `vercel-react-best-practices` | Writing or reviewing React/Next.js code and performance |
| `web-design-guidelines` | UI and accessibility review, only when the user asks for one; fetch the current guidelines when used |
| `prisma-client-api` | CRUD, relation queries and transactions with Prisma |
| `prisma-orm-setup` | Installing Prisma, connecting PostgreSQL, fixing connection errors; pin versions |
| `prisma-cli` | migrate, generate, seed; ask before any command that deletes data |
| `shadcn` | Finding, adding and composing components; run the CLI only for a related UI task |
| `graphify` | Building or querying the code and docs graph for this project; Codex also reads `hosts/codex/guide.md` inside the skill |
| `archify` | HTML architecture or flow diagrams from a description or code evidence; the design docs stay the source |
| `paperclip` | Paperclip tasks and heartbeats when assigned; never create teams, post comments or run agents on its own |

`ui-ux-pro-max` and `frontend-design` don't override each other's standards. Agreed designs and repo rules win over skill suggestions. Load only the skills the task needs, not the whole rule set at once.

## Commands

The app is in `app/` (Next.js 16, React 19, Tailwind v4, shadcn base-nova); code in `app/src/`, alias `@/*` points to `src/`. Business modules go in `src/modules/<name>/`, infrastructure (Prisma client, auth) in `src/server/`; create a folder only when it has code. Import each file directly, no `index.ts` barrels. Needs Node 22 (the default Node 20.3.1 is too old). In Git Bash on Windows, run from `app/`:

- `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"` before every command below.
- `npm run dev` (default port 3000; `npx next dev -p 3010` for another port), `npm run build`, `npm run typecheck`, `npm run lint`. `../dev-local.bat` starts web (port 3010) and `npm run worker` against the local PostgreSQL.
- Checks while coding: run only the tests for the files you touched (`npx vitest run <path>`) and `npm run typecheck`. Run `npm run lint`, the full `npm test` and `npm run build` once, before committing or handing the work back, not after every edit.
- `npm test`: Vitest, unit tests plus Better Auth/Prisma integration tests on a separate test database. With `DATABASE_URL_TEST` set the integration tests run; without it they are skipped, and the runner must never fall back to the dev database.
- `npm run db:generate`, `npm run db:migrate -- --name <name>` (non-destructive local migration), `npm run db:deploy`, `npm run db:status`, `npm run db:seed` (local only). Don't use reset or accept-data-loss unless clearly asked.
- `npm run admin:promote -- <email>`: the user signs up first, then this runs once to grant admin; it refuses if any admin already exists. There is no UI for changing roles.
- `docker compose up` (from `app/`): web on port 3000 plus its own Postgres 17 in volume `app_db-data`. The db port is not published, so it doesn't clash with the Windows `postgresql-17` on 5432. Compose reads `app/.env`; the web container runs `db:deploy` before `next start`.
- Auth uses Better Auth 1.7.18 with Prisma/client/adapter 7.10.1 (approved fallback: the Better Auth Prisma adapter doesn't support Prisma 8 yet). The Prisma client is generated into `src/generated/prisma/` (git-ignored); generate it after cloning or installing dependencies.
- Environment: `DATABASE_URL`, `BETTER_AUTH_SECRET` (random, at least 32 characters), `BETTER_AUTH_URL` (local: `http://localhost:3010`), `DATABASE_URL_TEST` pointing at `personal_workspace_test`, `SEED_USER_PASSWORD` for local seeding only. Never print real values. Template: `.env.example`.
- Database: PostgreSQL 17 installed directly on Windows, service `postgresql-17` (port 5432), data in `D:\claude-storage-local\postgres\17\data`. The app uses database/role `personal_workspace` through `DATABASE_URL` in `app/.env` (not committed). `psql` is at `/c/Program Files/PostgreSQL/17/bin/psql.exe`. The superuser password is in `D:\claude-storage-local\postgres\superuser.secret`: never print it.

Auth follows the approved spec `../docs/superpowers/specs/2026-11-08-personal-workspace-auth-database-design.md`: public email/password sign-up; new users only get Today and Settings, and one admin manages the other five modules. Permission checks live in server pages and actions, not only in the sidebar or proxy. Workspace/Membership is not part of this round. Only the orchestrator updates memory and docs after review.

Graphify (from this folder): `./tools/graphify.ps1 --help`. The wrapper uses `.tools/graphify/.venv/` and leaves global config alone. The skill has its own install/upgrade steps; in this repo always use the pinned environment, never upgrade it or install into the shared Python. No graph hooks, MCP or background watch: `hook install` would root the rebuild at the repo top, not this folder, and `antigravity install` copies the skill into `~/.gemini`; the `## Graphify` rules above replace them. Follow the markitdown rule for PDF/DOCX input and check the ignore list before a scan.

Archify: `./tools/archify.ps1 doctor` runs the skill's runtime inside this project.

Paperclip: `./tools/paperclip.ps1 --version`, `./tools/paperclip.ps1 doctor`, `./tools/paperclip.ps1 run` (foreground when no instance is running). The app, portable Node, config, secrets and database live outside git in `../claude-storage-local/paperclip/` from the repo root. The dashboard listens on loopback only, `http://127.0.0.1:3100`. Never read or print secrets, and keep logs and config out of git. Read `../docs/skills/personal-workspace/paperclip.md` before changing its config or managing its process.

## NotebookLM

No notebook for this project yet. Create one only after asking the user, then record its ID here. Every command passes `-n <id>` for this project; never `notebooklm use`.
