# AI Office project isolation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make AI Office run each task inside its project folder, auto-detect files that must be gitignored, give each project its own Postgres container with auto-created DBs and `.env`, and reduce NEEDS_INPUT to two clearly shown cases. Also switch agy from Gemini 3.8 Flash to Gemini 4 Hydrogen (Task 12).

**Architecture:** New focused modules under `personal-workspace/app/src/modules/ai-office/`: `project-dir.ts`, `ignore-check.ts`, `db-provision.ts`, `env-writer.ts`, `dev-db-sync.ts`, `input-request.ts`. `pipeline.ts` gains a preflight step and passes the project path everywhere. `git-policy.ts` calls the ignore check. The UI gets a "Cần bạn" tile and an input-request dialog.

**Tech Stack:** Next.js 16 / TypeScript, Prisma 7, vitest 5, Postgres 17 in Docker (`docker compose` on the host; the AI Office worker runs on the host via `npm run worker:ai-office`).

**Spec:** `docs/superpowers/specs/2026-11-26-ai-office-project-isolation-design.md`

## Global Constraints

- All paths below are relative to `personal-workspace/app/` unless they start with a project folder name or `docs/`.
- Every host command goes through the injected `HostCommandRunner` (`run`) so tests use a fake. No `child_process` in new modules.
- Secrets (DB passwords, env values) never go into events, audit logs, prompts, reports, `input-request.html` or git. Events carry key names only. Pass any free text through `redactSecrets` before storing it.
- Secret files are written with mode `0o600`: `<projectPath>/.env.db`, `$CLAUDE_STORAGE_LOCAL/ai-office/secrets/<key>/env.json`.
- DB naming: `<db>` = `dbKey(projectKey)` = lowercase, every run of non-`[a-z0-9]` replaced by `_` (`mekong-contractors` → `mekong_contractors`), exported from `db-provision.ts`. DBs `<db>_dev`, `<db>_test`, `<db>_shadow`; roles `<db>` (owns dev), `<db>_tester` (owns test and shadow). Everywhere below, `<key>` inside a DB, role or env-var name means `<db>`; file paths and the compose project use the raw project key.
- Container: image `postgres:17`, compose file `<projectPath>/docker-compose.db.yml`, compose project `<key>-db`, volume `<key>_db-data`, port `127.0.0.1:<port>`, where port is the first free port starting at `5434`, written into the compose file.
- Dumps: `$CLAUDE_STORAGE_LOCAL/ai-office/db-dumps/<key>/<ISO-timestamp>.dump`, `pg_dump -Fc` run inside the container; keep the newest 5.
- Destructive SQL patterns: `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM`, `ALTER ... TYPE` (case-insensitive).
- Ignore layer-4 thresholds: file > 1 MB, binary file, or > 50 new files in one directory.
- `inputKind` is exactly `"missing_env" | "approve_db_delete"`. Nothing else sets NEEDS_INPUT.
- Integration tests use `personal_workspace_test`, never a dev DB. Tests that need Docker are skipped unless `AI_OFFICE_DOCKER_TESTS=1`.
- UI copy is Vietnamese; file and route names are English kebab-case.

## Review Focus

1. **Project at repo root** (`projectDir` = `""`, e.g. personal-workspace): every path join and `git add -- <projectDir>` must still work, and `git add -A -- ""` must not be produced. The owner is Task 1, with test `resolves empty prefix to worktree root` and a Task 4 test `adds only inside project, root project uses "."`.
2. **Retry when `node_modules` already exists:** `prepareWorktree` installs nothing, so `generated` is empty. Generated files must still be caught by layers 1–2 and the Prisma `output` path. The owner is Task 3, with test `catches prisma output dir with empty generated list`.
3. **Port already taken by a non-Docker process, or two projects provisioned concurrently:** each project must get a distinct port that is actually free. The owner is Task 5, with test `skips ports in use and ports claimed by other compose files`.
4. **`.env.example` missing or with commented and blank lines:** parsing must not invent keys, and a missing file means DB keys only. The owner is Task 6, with tests `ignores comments and blanks` and `no example file yields DB keys only`.
5. **HTML injection through a file name or key name in `input-request.html`:** for example a migration named `<img onerror>`. Output must be escaped. The owner is Task 8, with test `escapes item text`.

---

### Task 1: Project directory and agent cwd

**Files:**
- Create: `src/modules/ai-office/project-dir.ts`
- Modify: `src/modules/ai-office/pipeline.ts` (runner `cwd` at ~711; `resolveTaskDirectory(wt.path, …)` at ~608, ~610; prompt assembly)
- Test: `src/modules/ai-office/project-dir.test.ts`, `src/modules/ai-office/pipeline.test.ts`

**Interfaces:**
- Produces: `resolveProjectDir(repoRoot: string, run: HostCommandRunner): Promise<string>` returns the `git rev-parse --show-prefix` output trimmed, with a trailing `/`, or `""` at repo root. It throws when `repoRoot` is missing or not a git repo, with the message `repo_root không tồn tại hoặc không phải repo git: <repoRoot>`.
- Produces: `projectPathIn(worktreePath: string, projectDir: string): Promise<string>`, implemented as `resolveTaskDirectory(worktreePath, projectDir || ".")`.

- [ ] **Step 1: Write failing tests** in `project-dir.test.ts`:
  - `resolves subfolder prefix`: the fake run returns `mekong-contractors/\n`, so the result is `"mekong-contractors/"`.
  - `resolves empty prefix to worktree root`: the fake returns `"\n"`, so the result is `""`, and `projectPathIn(wt, "")` gives `wt`.
  - `throws on non-git repoRoot`: the fake returns exitCode 128, so the error matches `/repo_root không tồn tại/`.
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/project-dir.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `project-dir.ts`.
- [ ] **Step 4:** Add a failing pipeline test `runs every stage with cwd = project path` in `pipeline.test.ts`. Set up a project whose fake `rev-parse --show-prefix` returns `mekong-contractors/`, and assert that every `runner` call gets `cwd === path.join(wt.path, "mekong-contractors")`. Add `verification appDir resolves from project path`, asserting that `verificationDir` is `<wt>/mekong-contractors/app` for `appDir: "app"`.
- [ ] **Step 5:** In `pipeline.ts`, compute `projectDir` once after `ensureWorktree` and `projectPath = await projectPathIn(wt.path, projectDir)`. Use `projectPath` for the runner `cwd` and as the base for every `resolveTaskDirectory`. Add this line to the stage prompt: `Thư mục project: <projectPath>. Chỉ đọc và sửa trong thư mục này; thư mục khác của repo chỉ được đọc khi AGENTS.md của project chỉ định.`
- [ ] **Step 6:** Run `npx vitest run src/modules/ai-office/`. Expected: PASS.
- [ ] **Step 7:** Commit `feat(ai-office): run stages inside the project folder`.

### Task 2: prepareWorktree per folder, report generated files

**Files:**
- Modify: `src/modules/ai-office/worktree-setup.ts`
- Modify: `src/modules/ai-office/pipeline.ts:1047` (call with `projectPath`, persist result)
- Test: `src/modules/ai-office/worktree-setup.test.ts`

**Interfaces:**
- Consumes: `projectPathIn` (Task 1).
- Produces: `prepareWorktree(projectPath: string, signal?: AbortSignal): Promise<{ generated: string[] }>`. `generated` lists the paths, relative to `projectPath` and POSIX-style, that appeared during `npm ci`/`prisma generate`, excluding anything under `node_modules/`.
- Produces: the pipeline writes `${taskId}/setup/generated.json` (`string[]`, union with the previous content) via `writeArtifactAtomic`. Task 4 reads it.

- [ ] **Step 1: Write failing tests:**
  - `prepares both project root and app`: lockfiles in `.` and `app` with no `node_modules` give two `npm ci` calls, and `cwd` takes both dirs.
  - `skips a folder that already has node_modules but still prepares the other`: `.` has `node_modules` and `app` does not, so there is exactly one `npm ci`, with `cwd = app`.
  - `reports files created by prisma generate`: the fake generate writes `app/src/generated/prisma/client.ts`, so `generated` contains `app/src/generated/prisma/client.ts`.
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/worktree-setup.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Rewrite the loop so that each folder is handled independently, with no early `return`. Snapshot with a recursive file list, skipping `node_modules` and `.git`, before and after each folder's work.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Update the pipeline call to `prepare(projectPath, signal)` and persist `generated`. Update the `PipelineDeps.prepareWorktree` fakes in `pipeline.test.ts` and `pipeline.integration.test.ts` to return `{ generated: [] }`.
- [ ] **Step 6:** Run `npx vitest run src/modules/ai-office/`. Expected: PASS.
- [ ] **Step 7:** Commit `fix(ai-office): prepare every node folder of the project`.

### Task 3: Ignore check module

**Files:**
- Create: `src/modules/ai-office/ignore-check.ts`
- Test: `src/modules/ai-office/ignore-check.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type IgnoreLayer = 1 | 2 | 3
  interface IgnoreHit { file: string; layer: IgnoreLayer; pattern: string }
  interface HeldFile { file: string; reason: "large" | "binary" | "bulk" }
  interface IgnoreResult { ignore: IgnoreHit[]; hold: HeldFile[] }
  function classifyChanges(input: {
    projectPath: string
    files: string[]          // relative to projectPath, changed + untracked + tracked-but-should-be-ignored candidates
    generated: string[]      // from Task 2
  }): Promise<IgnoreResult>
  function applyIgnore(input: { projectPath: string; hits: IgnoreHit[]; run: HostCommandRunner }): Promise<{ gitignorePath: string; added: string[]; untracked: string[] }>
  function listTrackedIgnorable(projectPath: string, run: HostCommandRunner): Promise<string[]>  // tracked files matching layer-1 patterns or prisma output
  ```
- Layer-1 patterns (exact strings used as `pattern`): `node_modules/`, `.next/`, `dist/`, `build/`, `coverage/`, `*.tsbuildinfo`, `.env*` (with `!.env.example`), `src/generated/`, `*.log`, `.DS_Store`.
- Layer-2 markers in the first 5 lines: `@generated`, `DO NOT EDIT`, `Code generated by`. The pattern is the file's own path.
- Layer 3: a file in `generated`, or under any `output = "<dir>"` found in a `prisma/schema.prisma` inside `projectPath`, resolved relative to the schema file. The pattern is that directory with a trailing `/`.
- `applyIgnore` appends missing patterns to the nearest existing `.gitignore` walking up from each file to `projectPath`, or creates `<projectPath>/.gitignore`, then runs `git rm -r --cached --quiet -- <file>` for hits that are tracked.

- [ ] **Step 1: Write failing tests:**
  - `layer 1 matches src/generated and .env but not .env.example`
  - `layer 2 detects @generated header in first lines only` (marker on line 10 is not a hit)
  - `catches prisma output dir with empty generated list` (schema in `app/prisma/` with `output = "../src/generated/prisma"` gives the hit `app/src/generated/prisma/x.ts` with pattern `app/src/generated/prisma/`)
  - `holds files over 1 MB, binary files, and >50 new files in one dir`
  - `applyIgnore appends once and untracks tracked hits` (running it twice gives `.gitignore` the pattern exactly once, and the `git rm --cached` call contains only the tracked file)
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/ignore-check.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Binary detection means a NUL byte in the first 8000 bytes.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ai-office): detect files that must be gitignored`.

### Task 4: Git stage uses project scope and ignore check

**Files:**
- Modify: `src/modules/ai-office/git-policy.ts` (`commitTaskBranch`)
- Modify: `src/modules/ai-office/pipeline.ts:948-960`
- Test: `src/modules/ai-office/git-policy.test.ts`, `src/modules/ai-office/pipeline.test.ts`

**Interfaces:**
- Consumes: `classifyChanges`, `applyIgnore`, `listTrackedIgnorable` (Task 3); `generated.json` (Task 2).
- Produces: `commitTaskBranch(opts)` gets new fields `projectDir: string` and `generated: string[]`. `allowedFiles` is now repo-relative, as today, and is used only for reporting. It returns:
  ```ts
  { sha: string; report: { ignored: IgnoreHit[]; held: HeldFile[]; outsidePlan: string[]; deleted: string[] } }
  ```
- Throws `OutsideProjectError` (exported) when any change is outside `projectDir`, with the message `Changes outside project folder: <first 10>`.
- The pipeline writes `${taskId}/git/git-report.md` with Vietnamese sections `## File đã ignore`, `## File ngoài plan`, `## File chưa commit`, `## File đã xóa`, and links it from the git receipt.

- [ ] **Step 1: Write failing tests** in `git-policy.test.ts`:
  - `allows files in project but outside plan and reports them`
  - `rejects changes outside project folder` (throws `OutsideProjectError`)
  - `runs scope check even without stageContext` (pipeline test: the plan has no `stageContext`, an out-of-project file exists, so the git stage loops back to implementation)
  - `adds only inside project, root project uses "."` (asserts that the `git add` args equal `["add","-A","--","mekong-contractors/"]`, and `["add","-A","--","."]` for `projectDir ""`)
  - `untracks generated prisma files already committed` (tracked `mekong-contractors/app/src/generated/prisma/a.ts` gives a `git rm --cached` call and `.gitignore` gets `src/generated/`)
  - `held files are not staged` (a 2 MB file is absent from the add pathspec: add with `:(exclude)<file>`)
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/git-policy.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement in `commitTaskBranch`, in this order: branch checks (unchanged), changed and untracked list since merge-base, out-of-project check, `classifyChanges` plus `listTrackedIgnorable`, `applyIgnore`, then `git add -A -- <projectDir || ".">` with `:(exclude)` for held files, then commit.
- [ ] **Step 4:** In `pipeline.ts`, always pass `allowedFiles: execution?.allowedFiles`, plus `projectDir` and `generated`. Map `OutsideProjectError` to `{ kind: "loop", reason }` back to implementation (the existing fix loop). Write `git-report.md`.
- [ ] **Step 5:** Run `npx vitest run src/modules/ai-office/`. Expected: PASS.
- [ ] **Step 6:** Commit `feat(ai-office): git stage checks project scope and gitignore`.

### Task 5: Per-project DB container provisioning

**Files:**
- Create: `src/modules/ai-office/db-provision.ts`
- Test: `src/modules/ai-office/db-provision.test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface ProjectDb {
    key: string; port: number; composeFile: string
    urls: { dev: string; test: string; shadow: string }   // contain passwords: never log
  }
  function provisionProjectDb(input: { key: string; projectPath: string; run: HostCommandRunner; isPortFree?: (port: number) => Promise<boolean> }): Promise<ProjectDb>
  ```
- `.env.db` keys: `POSTGRES_PASSWORD`, `DB_PASSWORD_<KEY>`, `DB_PASSWORD_<KEY>_TESTER`, where `<KEY>` is the uppercase key. Values come from `crypto.randomBytes(24).toString("base64url")`, generated only when the key is missing.
- If `.env.db` is not git-ignored (`git check-ignore`), append `.env.db` to `<projectPath>/.gitignore` first.
- Steps: write the compose file if missing, `docker compose -f <file> -p <key>-db up -d`, poll `docker compose … exec -T db pg_isready` (30 tries × 1 s), then run idempotent SQL through `docker compose … exec -T db psql -U postgres -v ON_ERROR_STOP=1`. The SQL is piped on stdin, never put in argv, because it contains passwords. It creates any missing roles and DBs, sets the owners, and runs `REVOKE CONNECT ... FROM PUBLIC` plus `GRANT CONNECT` to the owner.
- The port is the first port ≥ 5434 that `isPortFree` reports free and that is not used by another `docker-compose.db.yml` under the same repo (scanned at `<repoRoot>/*/docker-compose.db.yml`).

- [ ] **Step 1: Write failing tests** (fake `run`, temp dir):
  - `dbKey normalizes project keys` (`mekong-contractors` → `mekong_contractors`, `Personal Workspace` → `personal_workspace`)
  - `writes compose file with postgres:17, 127.0.0.1 port and named volume`
  - `skips ports in use and ports claimed by other compose files` (5434 is in another project's compose and 5435 is not free, so the result is 5436)
  - `reuses existing compose port and passwords on second run` (idempotent: there is no rewrite of `.env.db`)
  - `sql goes through stdin, never argv` (no `run` call has an argv containing a password)
  - `writes .env.db with mode 600 and gitignores it`
  - `skipped unless AI_OFFICE_DOCKER_TESTS=1: real container comes up and tester cannot connect to <key>_dev`
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/db-provision.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. If `HostCommandRunner` has no stdin option, add `input?: string` to it in `process.ts`, with a test in `process.test.ts` (`passes input to child stdin`).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ai-office): provision a Postgres container per project`.

### Task 6: `.env` writer

**Files:**
- Create: `src/modules/ai-office/env-writer.ts`
- Test: `src/modules/ai-office/env-writer.test.ts`

**Interfaces:**
- Consumes: `ProjectDb` (Task 5).
- Produces:
  ```ts
  const DB_ENV_KEYS = ["DATABASE_URL", "DATABASE_URL_TEST", "SHADOW_DATABASE_URL"] as const
  function readEnvExample(appDir: string): Promise<{ key: string; comment: string }[]>
  function loadProjectSecrets(key: string, storageRoot: string): Promise<Record<string, string>>
  function saveProjectSecrets(key: string, storageRoot: string, values: Record<string, string>): Promise<void> // merge, 0600
  function writeEnvFiles(input: {
    db: ProjectDb; appDirInWorktree: string; appDirInMain: string; key: string; storageRoot: string; run: HostCommandRunner
  }): Promise<{ missing: { key: string; comment: string }[] }>
  ```
- Worktree `.env`: `DATABASE_URL` and `DATABASE_URL_TEST` are `urls.test`, and `SHADOW_DATABASE_URL` is `urls.shadow`. Main checkout `.env`: `DATABASE_URL` is `urls.dev`. Both files get the stored secrets for the other keys. Existing keys in the main `.env` that are not in the example are kept. If `missing` is non-empty, nothing is written.
- `storageRoot` = `process.env.CLAUDE_STORAGE_LOCAL` + `/ai-office`.

- [ ] **Step 1: Write failing tests:**
  - `ignores comments and blanks` (the example contains `# note`, a blank line and `FOO=` with the comment above it, so the keys are `[FOO]` with comment `note`)
  - `no example file yields DB keys only`
  - `worktree env points at test and shadow, main env at dev`
  - `reports missing non-DB keys and writes nothing`
  - `gitignores .env before writing when not ignored`
  - `keeps unknown keys already in main .env`
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/env-writer.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ai-office): write project .env files`.

### Task 7: Dev DB follows main

**Files:**
- Create: `src/modules/ai-office/dev-db-sync.ts`
- Test: `src/modules/ai-office/dev-db-sync.test.ts`

**Interfaces:**
- Consumes: `ProjectDb` (Task 5).
- Produces:
  ```ts
  type DevSyncResult =
    | { kind: "up-to-date" }
    | { kind: "deployed"; dump: string; migrations: string[] }
    | { kind: "needs-approval"; migrations: { name: string; statements: string[] }[] }
    | { kind: "restored"; dump: string; error: string }
  function syncDevDb(input: { db: ProjectDb; appDirInMain: string; storageRoot: string; approvedMigrations: string[]; run: HostCommandRunner }): Promise<DevSyncResult>
  function findDestructive(sql: string): string[]  // matching statements, trimmed to 200 chars
  ```
- Pending migrations are found with `prisma migrate status` (from `appDirInMain`, `DATABASE_URL = urls.dev`): parse the names under "Following migration(s) have not yet been applied". Each pending `prisma/migrations/<name>/migration.sql` goes through `findDestructive`. Any hit whose name is not in `approvedMigrations` gives `needs-approval`, with no dump and no deploy.
- Otherwise: dump via `docker compose … exec -T db pg_dump -Fc -U <key> <key>_dev` with stdout to the dump file, prune the dumps to 5, then `prisma migrate deploy`. On failure, `pg_restore --clean --if-exists -d <key>_dev`, with the dump piped on stdin, gives `restored`.

- [ ] **Step 1: Write failing tests:**
  - `up-to-date when status lists nothing pending`
  - `findDestructive flags DROP TABLE, DROP COLUMN, TRUNCATE, DELETE FROM, ALTER COLUMN TYPE, case-insensitive; ignores CREATE TABLE`
  - `needs approval before dumping when destructive and not approved`
  - `approved destructive migration deploys`
  - `dumps before deploy and keeps newest 5`
  - `restores from dump when deploy fails`
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/dev-db-sync.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ai-office): keep each project's dev DB on main's migrations`.

### Task 8: NEEDS_INPUT with two kinds, input-request page, preflight

**Files:**
- Create: `src/modules/ai-office/input-request.ts`
- Create: `src/app/api/ai-office/tasks/[id]/input-request/route.ts` (GET html, POST resolve)
- Modify: `src/modules/ai-office/pipeline.ts` (Decision type ~128, `failTask` ~870, NEEDS_INPUT sites 469/817/826/828, preflight before `startStage` ~1053)
- Modify: `src/modules/ai-office/human-decision.ts` (keep `getTaskDecision` for old tasks only)
- Test: `src/modules/ai-office/input-request.test.ts`, `src/modules/ai-office/pipeline.test.ts`, `src/app/api/ai-office/tasks/[id]/input-request/route.test.ts`

**Interfaces:**
- Consumes: Tasks 5, 6, 7.
- Produces:
  ```ts
  type InputRequest =
    | { kind: "missing_env"; items: { key: string; comment: string }[] }
    | { kind: "approve_db_delete"; items: { label: string; detail: string[] }[]; migrations?: string[]; dropLegacy?: { host: "5433"; databases: string[]; roles: string[] } }
  function renderInputRequestHtml(input: { taskKey: string; taskTitle: string; stage: string; request: InputRequest }): string
  function getOpenInputRequest(db, taskId): Promise<(InputRequest & { htmlPath: string }) | null>
  function resolveInputRequest(db, input: { taskId: string; actorId: string; action: { kind: "missing_env"; values: Record<string, string> } | { kind: "approve_db_delete"; approve: boolean; note?: string } }): Promise<void>
  ```
- The `Decision` fail variant replaces `needsInput?: true` with `input?: InputRequest`. `failTask` writes `<artifactsRoot>/<taskId>/input/input-request.html` and emits `task.needs_input` with `{ inputKind, itemLabels: string[], htmlPath }` (labels only).
- Sites 469, 817, 826 and 828 now produce plain `fail` (FAILED) with the same reason.
- `resolveInputRequest`:
  - `missing_env`: `saveProjectSecrets`, then requeue. This is the same transition as Retry (NEEDS_INPUT to QUEUED).
  - `approve_db_delete` approve: record an `aiOfficeApproval` with `scope: "db_delete"`, digest = sha256 of the item list, then requeue. The pipeline passes the approved migration names to `syncDevDb`, and runs `dropLegacy` via `docker exec app-db-1 psql -U personal_workspace` (stdin SQL `DROP DATABASE IF EXISTS …; DROP ROLE IF EXISTS …`) only when an approval with a matching digest exists.
  - `approve_db_delete` reject: for migrations, back to implementation with the note as a fix request; for `dropLegacy`, record the rejection and requeue without dropping.
- Preflight (new function `preflight()` in `pipeline.ts`, run once per task run before the first stage, after `prepare`), in this order:
  1. `resolveProjectDir`.
  2. `provisionProjectDb`.
  3. Legacy check: a constant `LEGACY_DBS: Record<projectKey, string[]>` in `input-request.ts`, with only `{ "mekong-contractors": ["mekong_dev", "mekong_test"] }`. If any listed DB exists in `app-db-1`, and no `db_delete` approval or rejection with a matching digest exists yet, NEEDS_INPUT `approve_db_delete` with `dropLegacy`. Its `roles` are the owners of those DBs read from `pg_database`, excluding `postgres` and `personal_workspace`.
  4. `syncDevDb`: `needs-approval` gives NEEDS_INPUT, `restored` gives FAILED.
  5. `writeEnvFiles`: `missing` gives NEEDS_INPUT `missing_env`.
  A thrown error gives FAILED `blocked` with the reason `preflight: …`.
- Route GET returns the HTML with headers `Content-Type: text/html; charset=utf-8`, `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'` and `X-Content-Type-Options: nosniff`. POST uses a zod body that matches `action`, uses the auth from `requireAiOfficeApiUser` and `verifyTaskAccess` (same as `decision/route.ts`), and returns 409 `NO_INPUT_REQUEST` when nothing is open.

- [ ] **Step 1: Write failing tests:**
  - `escapes item text` (an item `<img src=x onerror=alert(1)>` appears as `&lt;img`)
  - `html never contains env values` (renders with keys only; no `=` value present)
  - `html lists task, stage, Vietnamese reason, what the user does and what AI Office does next` (for `missing_env`, each key with its `.env.example` comment; for `approve_db_delete`, each statement plus the dump path that will be created)
  - `review exhaustion now fails instead of needs_input` (pipeline: each of the 4 former sites ends in FAILED)
  - `preflight missing env sets NEEDS_INPUT before any agent runs` (runner never called; event `inputKind: "missing_env"`)
  - `destructive pending migration sets approve_db_delete`
  - `resolve missing_env saves secrets and requeues`
  - `approve_db_delete approval digest must match before drop runs`
  - `route GET sets CSP and nosniff; POST 409 when no request`
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/input-request.test.ts src/modules/ai-office/pipeline.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the module, route, pipeline changes and preflight.
- [ ] **Step 4:** Run `npx vitest run src/modules/ai-office/ src/app/api/ai-office/`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ai-office): needs-input only for env and DB deletes, with an explain page`.

### Task 9: UI "Cần bạn"

**Files:**
- Create: `src/components/ai-office/input-request-dialog.tsx`
- Modify: `src/components/ai-office/mission-control.tsx:226,258` (separate count and filter), `src/components/ai-office/summary-metrics.tsx` (new tile), `src/components/ai-office/task-card.tsx`, `src/components/ai-office/task-board.tsx` (pass `onOpenInput`), `src/components/ai-office/task-detail.tsx:337-400,686-710` (use the dialog for NEEDS_INPUT; keep the old scope block only when `getOpenInputRequest` is null and `getTaskDecision` returns data)
- Modify: `src/lib/i18n` dictionaries (`aiOffice.metrics.needsYou`: "Cần bạn", `aiOffice.input.open`: "Xem cần làm gì", `aiOffice.input.approve`: "Duyệt", `aiOffice.input.reject`: "Từ chối", `aiOffice.input.save`: "Lưu và chạy tiếp")
- Test: component tests next to each file (follow existing `*.test.tsx` style in `src/components/ai-office/`)

**Interfaces:**
- Consumes: GET/POST `/api/ai-office/tasks/[id]/input-request` (Task 8); event payload `{ inputKind, itemLabels }` via `event-projection.ts` (add `inputKind` and `itemLabels` to the projected task).
- Produces: `<InputRequestDialog taskId open onOpenChange />`. The top half is `<iframe sandbox="" src="/api/ai-office/tasks/<id>/input-request">`. The bottom half is a form: for `missing_env`, one `<input type="password">` per key, and the submit posts `values`; for `approve_db_delete`, the buttons Duyệt and Từ chối plus an optional note.

- [ ] **Step 1: Write failing tests:**
  - `metric "Cần bạn" counts only NEEDS_INPUT; "lỗi" excludes it`
  - `task card in NEEDS_INPUT shows reason and "Xem cần làm gì" button`
  - `dialog renders sandboxed iframe without allow-scripts`
  - `missing_env form posts values and closes`
  - `approve_db_delete posts approve=true / false`
- [ ] **Step 2:** Run `npx vitest run src/components/ai-office/`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ai-office): show what a needs-input task wants on the overview`.

### Task 10: Agent rules and Mekong-facing prompt

**Files:**
- Modify: `personal-workspace/ai-office/config/rules/global.md` (lines 4 and 6)
- Test: `src/modules/ai-office/policy.test.ts` or the existing rules test, whichever loads `global.md`

- [ ] **Step 1: Write failing test** `global rules allow reading worktree .env and forbid docker and dev DB`. It asserts that the rules text contains each of: `.env` read-only, `docker`, `<key>_dev`, `test and shadow DBs need no dump`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Replace line 4 with: you may read the `.env` that AI Office wrote in the worktree, never edit it, and never print values. Replace line 6 with: use only the URLs in that `.env`; reset, migrate and integration tests are allowed on `*_test`/`*_shadow` without a dump; never connect to `*_dev`, never run `docker`, never read `.env.db`; the pipeline dumps and deploys dev.
- [ ] **Step 4:** Run `npx vitest run src/modules/ai-office/`. Expected: PASS.
- [ ] **Step 5:** Commit `docs(ai-office): agent rules for project-local DBs and .env`.

### Task 11: Full gate, data fix, docs

**Files:**
- Modify: `memory.md` (root), `AGENTS.md` (root; AI Office line in "What this repo is" → point to the spec), `personal-workspace/memory.md`

- [ ] **Step 1:** Run `npm run typecheck && npm run lint && npm test` in `personal-workspace/app`. Expected: all pass.
- [ ] **Step 2:** Run the Docker-backed tests with `AI_OFFICE_DOCKER_TESTS=1 npx vitest run src/modules/ai-office/db-provision.test.ts`. Expected: PASS, and `docker ps -a` shows no `aiotest-db` container left behind (the test uses key `aiotest` and runs `down -v`).
- [ ] **Step 3:** Fix the personal-workspace project `repo_root` from `D:/Claude-storage` to `/home/yuki/Projects/Claude-storage` via Settings → Projects in the running app (`/ai-office/settings/projects`).
- [ ] **Step 4:** Add a dated lesson to `memory.md`: PG16+ `CREATEROLE` limits, which is why a container per project was chosen; `rev-parse --show-prefix` for monorepo projects; NEEDS_INPUT kinds.
- [ ] **Step 5:** Commit `docs: AI Office project isolation lessons`.

### Task 12: agy uses Gemini 4 Hydrogen instead of Gemini 3.8 Flash

Requested by the user on 2026-11-26. This task is independent of Tasks 1–11 and may run first. `agy models` (agy 1.5.17) lists `gemini-4-hydrogen-{low,medium,high,xhigh}`.

**Files:**
- Modify: `src/modules/ai-office/model-catalog.ts:43-51`, `personal-workspace/ai-office/config/agents/profiles.yaml` (lines 55, 84, 99, 127, 173), `src/modules/ai-office/adapters/fixtures/agy-capabilities.json`, the comment at `src/modules/ai-office/adapters/agy.ts:205`
- Create: a Prisma migration `prisma/migrations/<timestamp>_agy_gemini_4_hydrogen/migration.sql` (data only)
- Test: `model-catalog.test.ts`, `adapters/agy.test.ts`, plus the tests that hard-code `gemini-3.8-*` (`roles.test.ts`, `service.test.ts`, `repository.test.ts`, `api/ai-office/roles/route.test.ts`, `role-assignment-table.test.tsx`, `settings/roles/page.test.tsx`)

**Interfaces:**
- Produces: the agy catalog `defaultModel: "gemini-4-hydrogen-medium"`, with `models` = `gemini-4-hydrogen-xhigh`, `-high`, `-medium`, `-low`, `claude-sonnet-4-6`, `claude-opus-4-6-thinking`, `gpt-oss-120b-medium`. No `gemini-3.8-*` remains.
- Produces: `LEGACY_AGY_MODELS: Record<string, string>` in `model-catalog.ts`, mapping `gemini-3.8-flash-<x>` to `gemini-4-hydrogen-<x>` for `low`, `medium` and `high`, plus `resolveAgyModel(id: string): string`. The agy adapter calls it before building `--model`, so plans and tasks saved earlier with a 3.8 id still run on Hydrogen.
- Mapping in profiles: `medium` → `gemini-4-hydrogen-medium` (4 roles), browser-qa `high` → `gemini-4-hydrogen-high`.

- [ ] **Step 1: Write failing tests:**
  - `agy catalog defaults to gemini-4-hydrogen-medium and lists no gemini-3.8`
  - `resolveAgyModel maps 3.8 flash ids to hydrogen and leaves others unchanged`
  - `agy adapter passes --model gemini-4-hydrogen-medium for a stored gemini-3.8-flash-medium`
  - `profiles.yaml has no gemini-3.8 model` (load the file through the existing profile loader)
- [ ] **Step 2:** Run `npx vitest run src/modules/ai-office/model-catalog.test.ts src/modules/ai-office/adapters/agy.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Update the catalog, add the alias map, call it from the adapter, and update `profiles.yaml`, the fixture (models list, verified notes dated 2026-11-26 for agy 1.5.17) and the adapter comment. In the other tests, replace `gemini-3.8-flash-<x>` with `gemini-4-hydrogen-<x>`.
- [ ] **Step 4:** Write the data migration. It updates `ai_office_agent_profiles.model` with three `UPDATE ... SET model = 'gemini-4-hydrogen-<x>' WHERE cli = 'agy' AND model = 'gemini-3.8-flash-<x>'` statements. Apply it with `npx prisma migrate deploy` to `personal_workspace_test` only; the dev DB gets it through the normal deploy.
- [ ] **Step 5:** Run `npx vitest run src/modules/ai-office/ src/app/api/ai-office/ src/components/ai-office/ "src/app/(app)/ai-office/"`, then `grep -rn "gemini-3.8" src ../ai-office/config`. Expected: tests PASS; grep shows only `LEGACY_AGY_MODELS` and its test.
- [ ] **Step 6:** Live check: `agy --model gemini-4-hydrogen-medium -p "trả lời đúng một chữ: ok" --print-timeout 60s`. Expected: the output contains `ok`. Never run `agy -p /usage`.
- [ ] **Step 7:** Commit `feat(ai-office): switch agy roles to Gemini 4 Hydrogen`.

### Task 13: Unblock TASK-102 (operational, after Tasks 1–12 are merged and the worker restarted)

- [ ] **Step 1:** Restart the worker (`npm run worker:ai-office` in its terminal tab).
- [ ] **Step 2:** Retry TASK-102 with this fix note: rewrite `tests/db/runner.ts`, `tests/db/target.ts` and `prisma.config.ts` per spec §4.8 (drop the metadata/dump proof; allow reset/drop only on `_test`/`_shadow`; the test URL must point to `mekong_contractors_test`; add `shadowDatabaseUrl`).
- [ ] **Step 3:** Expected: preflight creates `mekong-contractors/docker-compose.db.yml` and the container, then stops at NEEDS_INPUT `approve_db_delete` for the legacy `mekong_dev`/`mekong_test` on 5433. The user approves this in the dialog.
- [ ] **Step 4:** Expected: the run continues. The git stage report lists `app/src/generated/prisma/` under "File đã ignore", and `git -C <worktree> ls-files mekong-contractors/app/src/generated` is empty.
- [ ] **Step 5:** Report the task outcome to the user. Do not push: push needs the user's approval as today.
