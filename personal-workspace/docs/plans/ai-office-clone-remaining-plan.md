# AI Office Clone: phần còn lại (T7 fix, T8–T13) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

- Ngày: 2026-11-17. Trạng thái: **đề xuất, chưa duyệt.**
- Hiện trạng đã kiểm trên `main` (`611b78f`): T0–T6 done. T7 có code trên `worktree-task-3` (branch `codex/ai-office-clone-T7`, chưa commit), Codex review chưa đạt với 2 finding P1. T8–T13 chưa bắt đầu.

**Goal:** Hoàn tất module AI Office Clone từ Telegram tới release và nghiệm thu, chạy trọn luồng bằng adapter fake. CLI thật chỉ chạy được sau khi có sandbox đã kiểm chứng.

**Architecture:** Giữ modular monolith hiện có trong `app/src/modules/ai-office-clone/`. Orchestrator (`service.ts` + `pipeline.ts` mới) là nơi duy nhất chuyển state. Mọi lần chạy agent đi qua interface `StageRunner`: fake mặc định, real runner gọi `runSecureProcess` và hiện fail-closed. Git, push, deploy là lệnh backend tin cậy, chạy qua `runHostCommand` với allowlist binary, không đi qua agent.

**Tech Stack:** Next.js 16, React 19, TypeScript, Prisma 7.10.1 + PostgreSQL 17, pg-boss 12.38.2, Zod 4.6.7, React Flow 12.12.1, `yaml` 2.7.0 (đã có), Vitest.

**Spec:** [`ai-office-clone-plan.md`](ai-office-clone-plan.md) (§5–§9), brief từng task trong `../../.delegate/tasks/2026-11-15-ai-office-clone/T<n>.brief.md`, spike [`ai-office-clone-cli-spike.md`](ai-office-clone-cli-spike.md).

## Global Constraints

- Node 22.23.4: `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"`, chạy từ `app/`. Mỗi task: `npx vitest run <test đã chạm>` + `npm run typecheck` + `npx eslint <file đã chạm>`. Orchestrator chạy `npm run lint`, `npm test`, `npm run build`, `./tools/graphify.ps1 update .` sau review.
- Không import hay sửa code AI Office cũ (`components/ai-office/`, `ai-office-flow.tsx`, `ai-office-demo-action.ts`, route `ai-office`).
- Không gọi LLM API trực tiếp. (Cập nhật 2026-11-19: người dùng bỏ sandbox, `runSecureProcess` chạy CLI trong worktree với env đã lọc và `isRealSandboxIsolationVerified()` trả true; các dòng "fail-closed" bên dưới là lịch sử.)
- Implementer không commit, push, merge; orchestrator commit sau review. Runtime push/deploy chỉ kiểm bằng remote QA tạm và fake command runner.
- `DATABASE_URL_TEST` chỉ trỏ `personal_workspace_test`; thiếu thì integration skip và report ghi skip, không fallback dev. Không reset, không accept-data-loss.
- Mỗi chuyển state: transaction `UPDATE ... WHERE id AND version`, ghi `recordEvent` + `recordAuditLog`, rồi `pg_notify` (đã có trong `events.ts`).
- Prompt, tin nhắn người dùng không nội suy vào argv; prompt truyền qua file. Spawn bằng đường dẫn tuyệt đối, `shell: false`, env từ `buildSanitizedEnvironment`.
- Log và text gửi Telegram đi qua `redactSecrets`/`sanitizeLog` trước khi lưu hoặc gửi.
- Tối đa 3 vòng sửa cho mỗi task run, tính cả lần final-review trả về: `MAX_FIX_CYCLES = 3`.
- Nhánh runtime `ai-office-clone/<TASK-key>` (D6, còn chờ duyệt). Giữ prefix ở một hằng số `RUNTIME_BRANCH_PREFIX`.
- File rule agent (`config/rules/*.md`) viết tiếng Anh. UI có i18n en + vi trong `src/lib/i18n.ts`, nhóm `aiOfficeClone`.

## Quyết định cần chốt trước khi start

| # | Câu hỏi | Đề xuất trong plan này |
|---|---|---|
| R1 | Sandbox cho CLI thật chưa có, nên tiêu chí M3 "task thật Claude→agy→Codex→Claude" chưa thể đạt | Làm T8–T13 bằng fake. Chain thật là một thiết kế riêng (container/VM) sau T13. Chưa có task trong plan này |
| R2 | Ai commit trong stage git | Backend commit bằng git tin cậy; vai trò git-manager chỉ viết `commit-message.md`. Như vậy quyền git nằm ở backend (§6.1) |
| R3 | Chạy lại test do orchestrator tự làm cũng là chạy code AI sinh ra | Gate của orchestrator đi qua `runSecureProcess`. Chưa có sandbox thì stage `BLOCKED`/`FAILED(blocked)`, không bao giờ coi là pass |
| R4 | DB test `personal_workspace_test` kẹt migration (P3009) nên mọi integration test đang skip | Task 0: sửa trạng thái migration **chỉ trên DB test**, cần người dùng đồng ý |
| R5 | Mở rộng allowlist brief (ghi ở từng task, mục "Allowlist thêm") | Orchestrator sửa brief trước khi handoff |

## Review Focus

1. **Callback Telegram cũ hoặc sai action** (T7): nonce cấp cho `approve` gửi kèm `start` phải bị từ chối và không gọi service nào. Test ở Task 1.
2. **Worker restart giữa stage** (T8): job pg-boss chạy lại (at-least-once) không được tạo agent run thứ hai cho cùng stage đã `succeeded`, cũng không chấp nhận handoff hai lần. Test `pipeline is idempotent when the same job is delivered twice` ở Task 4.
3. **PID bị tái sử dụng** (T8): reaper chỉ kill khi PID còn thuộc đúng agent run (status `running`, `startedAt` khớp với thời điểm tiến trình bắt đầu). Test `refuses to kill a pid whose agent run is not running` ở Task 2.
4. **Deploy hai lần do double-click hoặc retry** (T12): hai `runDeployment` đồng thời chỉ một lần gọi runner. Test `concurrent runDeployment invokes runner once` ở Task 7 (chạy `Promise.all`).
5. **Design đổi sau khi duyệt** (T11): approval design cũ hết hiệu lực, Start trả 409. Test `design approval is invalidated by a new design digest` ở Task 8.

---

### Task 0: Sửa trạng thái migration của DB test (cần người dùng đồng ý, R4)

**Files:** không sửa code. Ghi kết quả vào `../../.delegate/tasks/2026-11-15-ai-office-clone/plan.md` (nhật ký review).

- [ ] **Step 1:** Với `DATABASE_URL` tạm trỏ `personal_workspace_test`, chạy `npx prisma migrate status` từ `app/`. Ghi lại tên migration failed.
- [ ] **Step 2:** Đối chiếu bảng/cột thật (`\d ai_office_clone_projects` bằng psql theo `docs/local-setup.md`) với SQL của migration failed. Hỏi người dùng trước khi chạy bất kỳ lệnh nào ở bước 3.
- [ ] **Step 3:** Nếu đã áp một phần: bổ sung phần thiếu bằng SQL cộng thêm, rồi `npx prisma migrate resolve --applied <tên>`. Nếu chưa áp gì: `--rolled-back <tên>`. Sau đó `npx prisma migrate deploy`.
- [ ] **Step 4:** `DATABASE_URL_TEST=... npx vitest run src/modules/ai-office-clone/service.integration.test.ts`. Expected: 7 test pass, 0 skip.

### Task 1: T7 — sửa 2 finding P1 (worktree-task-3, branch `codex/ai-office-clone-T7`)

**Files:**
- Modify: `app/src/modules/ai-office-clone/telegram/callback.ts`, `telegram/commands.ts`, `telegram/status.ts`
- Test: `telegram/callback.test.ts`, `telegram/commands.test.ts`

**Interfaces:**
- Produces: `consumeCallbackNonce(tx, { nonce, chatUserId, expectedAction }): Promise<TelegramCallbackData>`; mới có `CallbackError` code `CALLBACK_ACTION_MISMATCH`. `isUserAllowlisted(user: TelegramUser, allowlist: readonly number[]): boolean`. `parseAllowlist(raw: string | undefined): number[]` (chỉ nhận số nguyên dương, bỏ phần tử khác).

- [ ] **Step 1: Viết test lỗi**

```ts
it("rejects a callback whose action differs from the stored nonce action", async () => {
  // nonce created with action "approve", callback data says "start"
  await expect(consumeCallbackNonce(tx, { nonce, chatUserId: 42, expectedAction: "start" }))
    .rejects.toMatchObject({ code: "CALLBACK_ACTION_MISMATCH" })
  expect(await db.aiOfficeCloneTelegramCallback.findUnique({ where: { nonce } }))
    .toMatchObject({ usedAt: null }) // mismatch must not burn the nonce
})
it("does not call approve or start services on action mismatch", ...) // commands.test.ts: spies approvePlanService/startTaskService not called
it("grants nothing to a username, even if listed", () => {
  expect(isUserAllowlisted({ id: 7, username: "owner" }, parseAllowlist("@owner,owner"))).toBe(false)
  expect(isUserAllowlisted({ id: 7 }, parseAllowlist("7, abc ,-3"))).toBe(true)
})
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/telegram/` → FAIL ở 3 test mới.
- [ ] **Step 3:** Thêm `action: expectedAction` vào điều kiện `where` của `updateMany` trong `consumeCallbackNonce`. Khi không update được dòng nào, đọc lại bản ghi để trả đúng code (`REPLAY`/`EXPIRED`/`USER_MISMATCH`/`ACTION_MISMATCH`). Handler trong `commands.ts` truyền action lấy từ `query.data`. `isUserAllowlisted` chỉ so `user.id`. `status.ts` dùng `parseAllowlist`.
- [ ] **Step 4:** Chạy lại thư mục telegram + `npm run typecheck` → PASS.
- [ ] **Step 5:** Cập nhật `T7.report.md`, giao Codex re-review. Đạt thì orchestrator commit `fix(ai-office-clone): bind telegram callback action and numeric allowlist`.

### Task 2: T8a — worktree, lệnh host tin cậy, kill cây tiến trình

**Files:**
- Create: `app/src/modules/ai-office-clone/worktrees.ts`
- Modify: `process.ts`, `reaper.ts`
- Test: `worktrees.test.ts`, `process.test.ts`, `reaper.test.ts`

**Interfaces:**
- Produces (`process.ts`):
  - `HOST_COMMAND_ALLOWLIST = ["git"] as const`; T12 thêm binary deploy.
  - `runHostCommand(binary: HostBinary, args: string[], opts: { cwd: string; timeoutMs?: number; signal?: AbortSignal }): Promise<ProcessExecutionResult>`: resolve đường dẫn tuyệt đối bằng `where`/`which`, `shell: false`, env `buildSanitizedEnvironment`.
  - `type HostCommandRunner = typeof runHostCommand` (để test inject).
  - `killOwnedProcessTree(db, agentRunId: string): Promise<"killed" | "not_running" | "not_owned">`: chỉ kill khi row có `status = "running"` và `pid` khác null. Windows dùng `taskkill /PID <pid> /T /F`, POSIX dùng `process.kill(-pid, "SIGKILL")`.
- Produces (`worktrees.ts`):
  - `RUNTIME_BRANCH_PREFIX = "ai-office-clone/"`
  - `taskWorktreePath(worktreesRoot: string, projectKey: string, taskKey: string): string`: kiểm path bằng `assertSafeArtifactPath`.
  - `ensureTaskWorktree({ repoRoot, worktreesRoot, projectKey, taskKey, baseBranch, run }): Promise<{ path: string; branch: string; created: boolean }>`: idempotent, gọi lại trả về worktree có sẵn.
  - `removeTaskWorktree({ repoRoot, worktreesRoot, path, run }): Promise<void>`: từ chối path ngoài `worktreesRoot` đã resolve.

- [ ] **Step 1: Viết test lỗi.** Dùng repo git QA tạo trong `os.tmpdir()` ở `beforeEach`.

```ts
it("creates branch ai-office-clone/TASK-1 and is idempotent", async () => {
  const a = await ensureTaskWorktree({ ...qa, taskKey: "TASK-1", run: runHostCommand })
  const b = await ensureTaskWorktree({ ...qa, taskKey: "TASK-1", run: runHostCommand })
  expect(a).toMatchObject({ branch: "ai-office-clone/TASK-1", created: true })
  expect(b).toMatchObject({ path: a.path, created: false })
})
it("rejects task keys that escape the worktrees root", () =>
  expect(() => taskWorktreePath(root, "p", "../x")).toThrow(ArtifactPathTraversalError))
it("refuses binaries outside the allowlist", () =>
  expect(runHostCommand("node" as never, [], { cwd })).rejects.toThrow())
it("kills parent and grandchild", ...)  // spawn `node -e` cha sinh con `setInterval`; ghi pid vào agent run fake; sau kill cả hai pid không còn sống
it("refuses to kill a pid whose agent run is not running", ...) // status "succeeded" → "not_running", process.kill không được gọi
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/worktrees.test.ts src/modules/ai-office-clone/process.test.ts` → FAIL.
- [ ] **Step 3:** Implement các signature trên. Thay đường kill trong `reapOrphanedAgentRuns` bằng `killOwnedProcessTree`.
- [ ] **Step 4:** Chạy lại 3 test file + `reaper.test.ts` → PASS. `runSecureProcess` vẫn ném `SandboxUnverifiedError` (test cũ vẫn xanh).
- [ ] **Step 5:** Bàn giao review (Codex chạy gate trong worktree). Commit: `feat(ai-office-clone): task worktrees and owned process-tree kill`.

### Task 3: T8b — StageRunner, contract, kiểm handoff

**Files:**
- Create: `app/src/modules/ai-office-clone/adapters/types.ts`, `handoffs.ts`, `verification.ts`
- Modify: `adapters/{claude,agy,codex,fake}.ts`, `validation.ts`, `types.ts`
- Test: `handoffs.test.ts`, `verification.test.ts`, `adapters/{claude,agy,codex,fake}.test.ts`
- Allowlist thêm: `adapters/types.ts`, `types.ts`

**Interfaces:**
- Produces (`adapters/types.ts`):
  ```ts
  export const EXECUTION_STAGES = ["implementation", "verification", "security", "git", "final-review"] as const
  export type ExecutionStage = (typeof EXECUTION_STAGES)[number]
  export interface StageRunRequest { taskId: string; taskRunId: string; agentRunId: string; stage: string; role: string;
    cli: ValidCli; model?: string; effort?: string; cwd: string; promptFile: string; outputDir: string; timeoutMs: number; signal: AbortSignal }
  export interface StageRunOutcome { exitCode: number; timedOut: boolean; pid?: number; sessionId?: string; errorKind?: ErrorKind; stdoutTail: string }
  export type StageRunner = (req: StageRunRequest) => Promise<StageRunOutcome>
  ```
- Produces (adapter): `buildClaudeArgv(req)`, `buildAgyArgv(req)`, `buildCodexArgv(req): string[]` dựng theo cờ T0 ghim trong `fixtures/*-capabilities.json`. `createRealStageRunner(): StageRunner` gọi `runSecureProcess`, nên hiện luôn ném `SandboxUnverifiedError`. `createFakeStageRunner(script: Record<string, FakeStageStep[]>): StageRunner`; mỗi `FakeStageStep` = `{ exitCode, writeFiles: Record<string,string>, handoff?: object, delayMs? }`, ghi file vào `outputDir`.
- Produces (`validation.ts`): `TaskContractSchema` (taskId, key, title, acceptance: string[], worktreePath, branch, stage, role, allowedPaths: string[]); `HandoffFileSchema` (`handoff.json` do agent ghi: `{ fromRole, toRole, artifacts: ArtifactReference[], claimedChecks }`).
- Produces (`handoffs.ts`):
  - `REQUIRED_ARTIFACTS: Record<ExecutionStage, string[]>` = implementation `["implementation.md", "changed-files.json"]`, verification `["test-report.json"]`, security `["security-report.md"]`, git `["commit-message.md"]`, final-review `["final-review.md"]`.
  - `type HandoffRejectReason = "exit_nonzero" | "timed_out" | "schema_invalid" | "artifact_missing" | "hash_mismatch" | "path_traversal" | "check_failed"`
  - `verifyHandoff({ stage, outcome, outputDir }): Promise<{ ok: true; artifacts: ArtifactReference[]; handoff: HandoffFile } | { ok: false; reason: HandoffRejectReason; detail: string }>`
  - `persistHandoffVerdict(tx, { taskId, fromRunId, verdict, fromStage, toStage }): Promise<string>`: tạo `AiOfficeCloneHandoff` với status `accepted` hoặc `rejected` cùng event `handoff.created` rồi `handoff.accepted`/`handoff.rejected`. Payload event: `{ fromStage, toStage, fromRole, toRole, reason? }`; T9 dựa vào payload này.
- Produces (`verification.ts`): `readTestReport(outputDir): Promise<{ passed: number; failed: number }>`; `verificationPassed(report, outcome): boolean` (đúng khi `exitCode === 0 && failed === 0 && passed > 0`); `fixCyclesUsed(db, taskRunId): Promise<number>` = số agent run `implementation` của task run trừ 1; `MAX_FIX_CYCLES = 3`.
- Produces (`types.ts`): thêm vào `EVENT_TYPES`: `"agent.progress"`, `"test.failed"`, `"stage.skipped"`, `"skill.loaded"`, `"cli.checked"`.

- [ ] **Step 1: Viết test lỗi**

```ts
it.each([
  ["exit_nonzero", { exitCode: 1 }],
  ["timed_out", { exitCode: 0, timedOut: true }],
])("rejects %s", ...)
it("rejects when a declared artifact hash does not match file content", ...)   // reason "hash_mismatch"
it("rejects artifact paths with .. or absolute paths", ...)                   // reason "path_traversal"
it("rejects verification when test-report says failed > 0 even if handoff claims pass", ...)
it("rejects verification with zero tests run", ...)                           // passed: 0 → false
it("buildCodexArgv never contains prompt text", () =>
  expect(buildCodexArgv(req).join(" ")).not.toContain(PROMPT_SENTINEL))
it("real runner fails closed", () =>
  expect(createRealStageRunner()(req)).rejects.toThrow(SandboxUnverifiedError))
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/handoffs.test.ts src/modules/ai-office-clone/verification.test.ts src/modules/ai-office-clone/adapters/` → FAIL.
- [ ] **Step 3:** Implement. Hash tính bằng `computeSha256` trên file đọc qua `readArtifact`. Path kiểm bằng `assertSafeArtifactPath` + `assertNoSymlinks`.
- [ ] **Step 4:** Chạy lại → PASS; typecheck PASS.
- [ ] **Step 5:** Bàn giao review. Commit: `feat(ai-office-clone): stage runner contract and handoff verification`.

### Task 4: T8c — pipeline thực thi, vòng sửa, pause/cancel, commit nhánh

**Files:**
- Create: `app/src/modules/ai-office-clone/pipeline.ts`, `git-policy.ts`
- Modify: `worker.ts`, `service.ts`, `state-machine.ts`, `app/src/app/api/ai-office-clone/task-runs/[id]/retry/route.ts`
- Test: `pipeline.test.ts`, `pipeline.integration.test.ts`, `git-policy.test.ts`, `state-machine.test.ts`, `retry/route.test.ts`
- Allowlist thêm: `pipeline.ts`, `state-machine.ts`

**Interfaces:**
- Consumes: `StageRunner`, `verifyHandoff`, `persistHandoffVerdict`, `verificationPassed`, `fixCyclesUsed`, `ensureTaskWorktree`, `runHostCommand`, `captureProfileSnapshot` (đã có), `updateTaskStateWithVersion` (đã có).
- Produces (`git-policy.ts`): `assertRuntimeBranch(branch: string, protectedBranches: string[]): void` ném `ProtectedBranchError` hoặc `NonRuntimeBranchError`. `commitTaskBranch({ worktreePath, branch, message, protectedBranches, run }): Promise<{ sha: string }>` chạy `git add -A` rồi `git commit -F <file>`, từ chối khi branch hiện tại khác `branch`.
- Produces (`pipeline.ts`):
  - `RESUME_MODE = "restart-stage" as const`: chưa có sandbox nên chưa resume phiên CLI được (D4).
  - `runTaskPipeline(db, { taskRunId: string; runner: StageRunner; artifactsRoot: string; worktreesRoot: string; signal: AbortSignal; resolveStages?: (snapshot) => ExecutionStage[] }): Promise<{ finalState: TaskState }>`. T11 cung cấp `resolveStages`; mặc định trả `EXECUTION_STAGES`.
  - Event trên mỗi agent run: `run.started` / `run.completed` / `run.failed` với payload `{ stage, role, cli, agentRunId }`.
- `state-machine.ts`: thêm `REVIEWING → FAILED`. Lỗi giữa run (CLI chưa sẵn sàng, sandbox chặn) → `FAILED` với `errorKind: "blocked"` và lý do trong event. Không thêm `RUNNING → BLOCKED`.

Luồng state (bắt buộc đúng như sau):

| Sau stage | Kết quả | Chuyển |
|---|---|---|
| implementation | handoff accepted | RUNNING → VERIFYING |
| verification | pass | ở VERIFYING, chạy security |
| verification | fail, `fixCyclesUsed < 3` | event `test.failed`, VERIFYING → RUNNING, implementation mới nhận `test-report.json` làm bug report |
| verification | fail, đã đủ 3 vòng | VERIFYING → FAILED, `errorKind: "test_fail"` |
| security | handoff accepted | git: backend `commitTaskBranch`, ghi `git-receipt.json` {branch, sha} làm artifact, VERIFYING → REVIEWING |
| final-review | `final-review.md` có dòng `Verdict: approve` | REVIEWING → COMPLETED |
| final-review | `Verdict: changes` | REVIEWING → RUNNING nếu còn vòng sửa, không thì → FAILED |
| bất kỳ | handoff rejected / exit ≠ 0 | FAILED, `errorKind` lấy từ outcome |

Pause/cancel: worker đọc state task mỗi heartbeat. Gặp `PAUSE_REQUESTED`/`CANCEL_REQUESTED` thì abort `signal`, gọi `killOwnedProcessTree`, rồi chuyển sang `PAUSED`/`CANCELLED`. Resume tạo agent run mới cho stage đang dở.

- [ ] **Step 1: Viết test lỗi (`pipeline.test.ts`, fake runner + DB giả như `worker.test.ts`)**

```ts
it("fake chain reaches COMPLETED with 5 accepted handoffs in stage order", ...)
it("failing verification loops back at most 3 times then FAILED(test_fail)", ...) // 4 agent runs implementation, không có cái thứ 5
it("final-review changes count toward the same 3-cycle budget", ...)
it("a rejected handoff never advances state", ...)               // hash sai ở implementation → FAILED, không có agent run verification
it("pipeline is idempotent when the same job is delivered twice", ...) // gọi runTaskPipeline 2 lần cho cùng taskRunId: runner gọi đúng 5 lần
it("cancel during implementation kills the tree and ends CANCELLED", ...)
it("pause ends PAUSED and resume restarts the interrupted stage", ...)
it("real runner marks FAILED with errorKind blocked, no spawn", ...)
// git-policy.test.ts (repo QA tạm)
it("refuses to commit on main or any protected branch", ...)
it("commits on ai-office-clone/TASK-1 and returns the HEAD sha", ...)
// retry/route.test.ts
it("retry returns 409 when fix cycles are exhausted", ...)
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/pipeline.test.ts src/modules/ai-office-clone/git-policy.test.ts` → FAIL.
- [ ] **Step 3:** Implement `pipeline.ts`. Idempotency: trước mỗi stage, nếu task run đã có agent run `succeeded` cho stage đó với handoff `accepted` thì bỏ qua. Nối `worker.ts`: job `ai-office-clone-agent` gọi `runTaskPipeline` với `createFakeStageRunner(DEFAULT_FAKE_SCRIPT)`, trừ khi `isRealSandboxIsolationVerified()` trả true (hiện luôn false).
- [ ] **Step 4:** Chạy lại các test trên + `worker.test.ts` + `service.test.ts` → PASS. Có `DATABASE_URL_TEST` thì chạy `pipeline.integration.test.ts` (chain fake trên DB thật) → PASS; không có thì ghi skip.
- [ ] **Step 5:** Bàn giao review. Commit: `feat(ai-office-clone): execution pipeline with fix cycles and branch commit`.

### Task 5: T9 — Mission Control

**Files:**
- Create: `app/src/modules/ai-office-clone/event-projection.ts`, `client-store.ts`, `src/components/ai-office-clone/{mission-control,agent-node,handoff-edge,stage-header,summary-metrics,task-board,task-card,terminal-viewer,execution-timeline,status-indicator}.tsx`
- Modify: `src/app/(app)/ai-office-clone/page.tsx`, `src/lib/i18n.ts`
- Test: `event-projection.test.ts`, `client-store.test.ts`, `mission-control.test.tsx`

**Interfaces:**
- Consumes: `EventRecord` (`types.ts`), payload `run.*` và `handoff.*` của Task 3/4, route `GET /api/ai-office-clone/events?project=&task=&lastEventId=` (đã có, ưu tiên header `Last-Event-ID`).
- Produces (`event-projection.ts`, pure):
  ```ts
  export const MISSION_STAGES = ["requirements","planning","architecture","ux-research","wireframe","design-system",
    "design-validation","implementation","verification","security","git","final-review","deployment"] as const
  export type NodeStatus = "idle" | "running" | "completed" | "failed" | "blocked"
  export type EdgeStatus = "idle" | "transferring" | "completed" | "failed"
  export interface MissionState { lastEventId: string | null; nodes: Record<string, { status: NodeStatus; cli?: string; role?: string; startedAt?: string }>;
    edges: Record<string, EdgeStatus>; tasks: Record<string, { key: string; title: string; state: TaskState }>; log: EventRecord[] }
  export function initialMissionState(): MissionState
  export function projectEvents(state: MissionState, events: EventRecord[]): MissionState
  ```
  Quy tắc: bỏ event có `id <= lastEventId` (so BigInt). `run.started` → node running. `run.completed` → completed. `run.failed` → failed. `task.blocked` → blocked. Edge `${fromStage}->${toStage}`: `handoff.created` → transferring, `handoff.accepted` → completed, `handoff.rejected` → failed. `log` giữ 500 event cuối. Không suy tiến độ từ text log.
- Produces (`client-store.ts`): `createMissionStore(initial: MissionState)` trả `{ subscribe, getSnapshot, enqueue(e: EventRecord): void }`; `enqueue` gom event và flush một lần mỗi `requestAnimationFrame`. `useMissionStore<T>(store, selector: (s) => T): T` dùng `useSyncExternalStore`.
- `page.tsx` (Server Component, admin guard như hiện tại): đọc tối đa 2000 event gần nhất của project bằng `getEventsAfter`, tính `projectEvents(initialMissionState(), rows)`, truyền state + `lastEventId` cho `<MissionControl>`. Client mở `EventSource` với `lastEventId` đó; khi reconnect, trình duyệt tự gửi header `Last-Event-ID`.
- Layout cố định theo `MISSION_STAGES`, không dùng ELK. `terminal-viewer` chỉ render 200 dòng cuối. Animation viền/edge dùng class CSS, tắt dưới `motion-reduce:`; mỗi trạng thái có icon + chữ.

- [ ] **Step 1: Viết test lỗi**

```ts
it("is idempotent: applying the same batch twice equals applying it once", ...)
it("reconnect replay with overlapping ids yields no duplicate log rows", ...)
it("node runs only between run.started and run.completed", ...)
it("edge transfers only after handoff.created and completes on handoff.accepted", ...)
it("covers idle/running/completed/failed/blocked from fixture", ...) // fixture events JSON
it("store flushes many enqueued events in one notification per frame", ...) // fake rAF, subscriber gọi 1 lần
// mission-control.test.tsx
it("renders status text and icon, not color only", ...)
it("adds no animation classes under reduced motion", ...) // matchMedia mock
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/event-projection.test.ts src/modules/ai-office-clone/client-store.test.ts "src/components/ai-office-clone/mission-control.test.tsx"` → FAIL.
- [ ] **Step 3:** Implement theo `design-system.md` (D16), dùng component trong `components/ui/`.
- [ ] **Step 4:** Test → PASS. Chạy app (`npx next dev -p 3010`), kiểm en/vi, sáng/tối, mobile 375px, Tab qua board, reduced-motion; chụp ảnh đính kèm report.
- [ ] **Step 5:** Bàn giao review. Commit: `feat(ai-office-clone): mission control from event projection`.

### Task 6: T10 — Skill Registry, Validator, Policy Resolver

**Files:**
- Create: `ai-office-clone/config/skills/registry.yaml`, `ai-office-clone/config/rules/{global,architecture,coding,testing,security,deployment}.md`, `app/src/modules/ai-office-clone/{skills,policy}.ts`, `app/prisma/migrations/<ts>_add_ai_office_clone_skills/migration.sql`, `src/app/api/ai-office-clone/{skills,skills/rescan,rules}/route.ts`, `src/app/(app)/ai-office-clone/settings/{skills,rules}/page.tsx`, `src/components/ai-office-clone/skill-execution-panel.tsx`
- Modify: `schema.prisma` (model `AiOfficeCloneSkillRegistry` theo §5.3), `service.ts`, `pipeline.ts`, `planning.ts`, `i18n.ts`
- Test: `skills.test.ts`, `policy.test.ts`, các `route.test.ts`
- Allowlist thêm: `pipeline.ts`, `planning.ts`

**Interfaces:**
- `registry.yaml`: `skills: [{ id, version, description, implementations: [{ cli: "claude"|"agy"|"codex", kind: "repo-skill"|"claude-plugin", path, sha256 }], inputs: string[], outputs: string[], dependencies: string[], permissions: { fs?, network? } }]`. Seed chỉ gồm skill đã có trong repo (danh sách `VERIFIED_REPO_SKILLS` hiện tại + `superpowers:writing-plans`, `ponytail-review` kind `claude-plugin`). sha256 lấy từ `SKILL.md`.
- Produces (`skills.ts`):
  - `loadSkillRegistry(file: string, repoRoot: string): Promise<SkillRegistryEntry[]>` (Zod strict; YAML lỗi thì ném lỗi).
  - `rescanSkillRegistry(db, opts): Promise<{ upserted: number; issues: SkillIssue[] }>`
  - `validateStageSkills({ skills: string[], cli: ValidCli, registry, repoRoot }): Promise<{ ok: true; resolved: ResolvedSkill[] } | { ok: false; issues: SkillIssue[] }>`; `SkillIssue.code`: `"missing" | "hash_mismatch" | "path_outside_root" | "cli_incompatible" | "plugin_requires_claude" | "dependency_missing"`.
- Produces (`policy.ts`):
  - `ROLE_RULES: Record<string, RuleFile[]>` (ví dụ developer → coding, testing; auditor → security; release-manager → deployment). `global` luôn đứng đầu.
  - `resolvePolicy({ rulesDir, projectKey, role, taskRules?: string }): Promise<PolicySnapshot>`; thứ tự global → role rules → `rules/projects/<projectKey>.md` (nếu có) → taskRules.
  - `PolicySnapshot = { layers: { layer: "global"|"role"|"project"|"task"; source: string; sha256: string }[]; sha256: string }`. Lưu vào `taskRun.policySnapshot.policy`; T11 thêm `.workflow` vào cùng object.
- Nối: `startTaskService` validate skill cho mọi stage trong snapshot. Thiếu skill: APPROVED → BLOCKED kèm `issues` trong event `task.blocked`. `pipeline.ts` validate lại trước mỗi stage; lỗi → FAILED(blocked). `planning.ts` thay `VERIFIED_REPO_SKILLS` bằng `validateStageSkills`. Chỉ phát `skill.loaded` khi capability fixture T0 của CLI đó có `skillLoadReported: true`; nếu không có, panel ghi "không xác minh được".
- Không cài skill mới. Danh sách "Cần cài" ở §5.4 do orchestrator xin duyệt riêng.

- [ ] **Step 1: Viết test lỗi**

```ts
it("blocks a skill whose SKILL.md hash changed", ...)            // code "hash_mismatch"
it("blocks a path that resolves outside repoRoot", ...)          // "../../x/SKILL.md" → "path_outside_root"
it("blocks a claude-plugin skill for agy or codex", ...)         // "plugin_requires_claude"
it("blocks when a dependency skill is missing", ...)
it("Start moves task to BLOCKED with issues when a stage skill is missing", ...)
it("policy layers are ordered global, role, project, task", ...)
it("a running task keeps its policy snapshot after a rule file changes", ...)
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/skills.test.ts src/modules/ai-office-clone/policy.test.ts` → FAIL.
- [ ] **Step 3:** Migration: `npm run db:migrate -- --name add_ai_office_clone_skills` (dev local, non-destructive), `npm run db:generate`. Implement.
- [ ] **Step 4:** Test + `service.test.ts` + `pipeline.test.ts` + `planning.test.ts` → PASS.
- [ ] **Step 5:** Bàn giao review. Commit: `feat(ai-office-clone): skill registry, validator and policy snapshot`.

### Task 7 (sau Task 6, cùng sửa file chung, xem cuối): T12 — push, release, deploy, rollback

**Files:**
- Create: `app/src/modules/ai-office-clone/deploy.ts`, `prisma/migrations/<ts>_add_ai_office_clone_releases/migration.sql`, `src/app/api/ai-office-clone/releases/{route,[id]/approve/route,[id]/approve-production/route,[id]/rollback/route}.ts`, `src/app/api/ai-office-clone/tasks/[id]/push/approve/route.ts`, `src/app/(app)/ai-office-clone/releases/page.tsx`, `src/components/ai-office-clone/release-panel.tsx`
- Modify: `schema.prisma`, `git-policy.ts`, `release-state-machine.ts`, `service.ts`, `repository.ts`, `worker.ts`, `process.ts` (allowlist binary), `telegram/commands.ts` (`/deploy` gọi `createReleaseService`), `i18n.ts`
- Test: `deploy.test.ts`, `deploy.integration.test.ts`, `git-policy.test.ts`, route tests
- Allowlist thêm: `process.ts`, `telegram/commands.ts`

**Interfaces:**
- Schema: `AiOfficeCloneRelease { id, taskId, sha, target ("staging"|"production"), state, version, idempotencyKey @unique, configDigest, createdBy }`; `AiOfficeCloneDeployment { id, releaseId, attempt, result ("running"|"succeeded"|"failed"|"unknown"), reportPath?, rollbackRef?, startedAt, endedAt? }`, `@@unique([releaseId, attempt])`.
- Produces (`git-policy.ts`): `approvePushService({ taskId, sha, actorId, channel })` ghi approval scope `push`, digest = sha. `pushTaskBranch({ db, taskId, remote, run })` push đúng refspec `refs/heads/<b>:refs/heads/<b>`, không `--force`; sha HEAD phải trùng sha đã duyệt; branch qua `assertRuntimeBranch`.
- Produces (`deploy.ts`):
  - `DeployConfigSchema = z.object({ staging: Cmd.optional(), production: Cmd.optional(), rollback: Cmd.optional() })`, `Cmd = { argv: z.array(z.string()).min(1), cwd: z.string() }`; `argv[0]` phải là đường dẫn tuyệt đối trong `DEPLOY_BINARY_ALLOWLIST` (rỗng cho tới khi D11 chốt → UI hiện "chưa cấu hình").
  - `releaseDigest(sha, target, configDigest): string` = sha256 của `${sha}:${target}:${configDigest}`.
  - `createReleaseService({ taskId, target, actorId, idempotencyKey })`: task phải COMPLETED. Trùng key thì trả release cũ.
  - `approveReleaseService` (scope `release`), `approveProductionService` (scope `production`, chỉ target production): cả hai dùng digest hiện tại, lệch → 409.
  - `runDeployment(db, releaseId, runner: CommandRunner): Promise<"deployed" | "already_deployed" | "not_approved" | "failed">`: claim bằng `UPDATE ... SET state='DEPLOYING' WHERE id AND state='WAITING_DEPLOY_APPROVAL' AND version`; ghi `deployment-report.md` qua `writeArtifactAtomic`.
  - `rollbackReleaseService({ releaseId, actorId, runner })`: DEPLOYED/FAILED → ROLLING_BACK → ROLLED_BACK.
  - Reaper: deployment `running` quá hạn → `result: "unknown"`, release → FAILED; **không tự retry**.

- [ ] **Step 1: Viết test lỗi**

```ts
it("production without production approval returns not_approved and runner is not called", ...)
it("changing sha or deploy config invalidates the release approval", ...)
it("concurrent runDeployment invokes runner once", ...)          // Promise.all, integration
it("DEPLOYED release is a no-op on retry", ...)                  // "already_deployed"
it("unknown crash result is never retried automatically", ...)
it("push to main or any protected branch is always refused", ...) // kể cả khi có approval
it("push of a sha different from the approved one is refused", ...)
it("rollback writes a report and audit entry", ...)
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/deploy.test.ts src/modules/ai-office-clone/git-policy.test.ts` → FAIL.
- [ ] **Step 3:** Migration `add_ai_office_clone_releases` + generate. Implement. Test push dùng bare repo QA trong `os.tmpdir()` làm remote.
- [ ] **Step 4:** Test + route tests → PASS; integration chạy khi có `DATABASE_URL_TEST`.
- [ ] **Step 5:** Bàn giao review. Commit: `feat(ai-office-clone): push gate, releases, deploy and rollback`.

### Task 8: T11 — Workflow và Design Lifecycle (sau Task 5 + Task 6)

**Files:**
- Create: `ai-office-clone/config/workflows/{full-sdlc,frontend-feature,backend-feature,bugfix,hotfix}.yaml`, `app/src/modules/ai-office-clone/workflows.ts`, `src/app/api/ai-office-clone/{workflows/route,designs/[id]/approve/route}.ts`, `src/app/(app)/ai-office-clone/settings/workflows/page.tsx`
- Modify: `validation.ts`, `service.ts`, `pipeline.ts`, `planning.ts`, `worker.ts`, `src/components/ai-office-clone/{intake-form,approval-dialog,task-detail,artifact-viewer}.tsx`, `i18n.ts`
- Test: `workflows.test.ts`, `service.test.ts`, `designs/[id]/approve/route.test.ts`, `intake-form.test.tsx`
- Allowlist thêm: `pipeline.ts`, `planning.ts`

**Interfaces:**
- YAML (Zod `.strict()`):
  ```yaml
  id: backend-feature
  version: 1
  stages:
    - { id: requirements, role: requirement-analyst }
    - { id: architecture, role: system-architect }
    - { id: approval, gate: human }
    - { id: implementation, role: developer }
    - { id: verification, role: qa-engineer, on_failure: { goto: implementation, max_fix_cycles: 3 } }
    - { id: security, role: auditor, when: { requires_ui: false } }
  ```
  `when` chỉ nhận object `{ requires_ui?: boolean; release_requested?: boolean; target?: "staging"|"production" }`, không có biểu thức. `max_fix_cycles` ≤ `MAX_FIX_CYCLES`. Nội dung từng workflow theo bảng §5.5.
- Produces (`workflows.ts`):
  - `loadWorkflows(dir: string): Promise<Map<string, WorkflowDef>>`: từ chối id stage lạ, id trùng, `goto` trỏ về stage đứng sau, hoặc vòng ngoài `on_failure`.
  - `resolveWorkflowStages(def, ctx: { requiresUi: boolean; releaseRequested: boolean; target?: string }): { id: string; role?: string; gate?: "human"; skipped: boolean }[]`
  - `workflowSnapshot(def): { id; version; sha256; stages }`: lưu vào `taskRun.policySnapshot.workflow` lúc Start; pipeline đọc snapshot, không đọc file.
  - Stage bị `when` loại thì phát event `stage.skipped` và tính là đạt.
- Produces (`service.ts`): `approveDesignService({ planId, digest, actorId, channel })` (scope `design`); digest = sha256 của các artifact design (`ux-spec.md`, `design-spec.md`, token, component spec, báo cáo kiểm). `startTaskService` trả `DesignApprovalMissingError` (409) khi workflow snapshot có design stage mà approval design mới nhất không khớp digest hiện tại.
- Design stages (ux-research → wireframe → design-system → design-validation) chạy ở pha planning, qua cùng `StageRunner` (fake mặc định), trước khi người duyệt.
- `intake-form`: chọn workflow (danh sách lấy từ `GET /workflows`) và checkbox `requires_ui`. `release_requested` lấy từ việc có release (T12), không phải field intake.

- [ ] **Step 1: Viết test lỗi**

```ts
it("rejects a workflow with an unknown key or an expression in when", ...)
it("rejects goto to a later stage and max_fix_cycles > 3", ...)
it("backend-feature skips design and completes with stage.skipped events", ...)
it("UI task without design approval: Start 409 and developer runner never called", ...)
it("design approval is invalidated by a new design digest", ...)
it("editing a workflow file does not change a running task's stages", ...)
it("missing role for a required stage blocks, gate is never auto-passed", ...)
```

- [ ] **Step 2:** `npx vitest run src/modules/ai-office-clone/workflows.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Truyền `resolveStages` vào `runTaskPipeline`, đọc từ snapshot.
- [ ] **Step 4:** Test + `service.test.ts` + `pipeline.test.ts` + component tests → PASS.
- [ ] **Step 5:** Bàn giao review. Commit: `feat(ai-office-clone): workflows and design lifecycle`.

### Task 9: T13 — backup, retention, audit, E2E, nghiệm thu (sau Task 1, 5, 7, 8)

**Files:**
- Create: `app/src/modules/ai-office-clone/{maintenance,backup,retention}.ts`, `app/scripts/ai-office-clone/{backup,restore-check}.ts`, `src/app/api/ai-office-clone/audit/route.ts`, `src/app/(app)/ai-office-clone/audit/page.tsx`, `app/tests/ai-office-clone/e2e.integration.test.ts`, `docs/ai-office-clone/{runbook,acceptance}.md`
- Modify: `audit.ts` (lọc), `worker.ts` (queue `ai-office-clone-maintenance`), `app/package.json` (script `ai-office-clone:backup`, `ai-office-clone:restore-check`)
- Test: `backup.test.ts`, `retention.test.ts`, `audit/route.test.ts`

**Interfaces:**
- Produces (`backup.ts`):
  - `BACKUP_TABLES`: mọi model `AiOfficeClone*`, xếp theo thứ tự FK (cha trước con).
  - `createBackup(db, { artifactsRoot, outDir }): Promise<BackupManifest>`: đọc trong một `$transaction` với `isolationLevel: RepeatableRead`, ghi `tables/<name>.jsonl` và copy artifact. Manifest `{ createdAt, latestMigration, tables: { name, rows, sha256 }[], artifacts: { path, sha256 }[] }`. Không dùng `pg_dump` để khỏi phụ thuộc binary và quyền superuser.
  - `restoreBackup(db, dir): Promise<void>`: kiểm `verifyTargetDatabase` (đã có trong `app/scripts/`); tên DB khác `personal_workspace_test` thì ném lỗi. Kiểm sha256 trước khi insert.
- Produces (`retention.ts`):
  - `planRetention(db, { artifactsRoot, now: Date, keepDays = 30 }): Promise<RetentionItem[]>`: chỉ chọn `runs/RUN-*/{stdout,stderr}.log` của task terminal cũ hơn `keepDays`. Không chọn artifact có trong approval, release hoặc handoff, không chọn path ngoài root đã resolve. Event và audit không bao giờ xóa.
  - `applyRetention(items, { confirm: true })`: chỉ script gọi, với cờ `--apply`. Job maintenance hằng ngày chỉ dry-run và ghi kết quả vào audit.
- `GET /api/ai-office-clone/audit?projectId=&actor=&action=&from=&to=&cursor=`: admin-only, phân trang theo id.
- E2E (fake runner, `DATABASE_URL_TEST`): intake → planning → approve → Start → implementation → verification fail 1 lần → pass → security → git (repo QA) → review → COMPLETED → release staging → approve → deploy (fake) → DEPLOYED. Thêm các nhánh cancel, retry sau FAILED, SSE replay với `Last-Event-ID`.

- [ ] **Step 1: Viết test lỗi**

```ts
it("backup then restore into the test DB round-trips row counts and artifact hashes", ...)
it("restore refuses a database other than personal_workspace_test", ...)
it("retention never selects artifacts of running tasks or referenced by approvals", ...)
it("retention rejects symlinked or outside-root paths", ...)
it("e2e: a failing test can never reach REVIEWING", ...)
it("e2e: audit has entries for every approve, start, push and deploy", ...)
```

- [ ] **Step 2:** `DATABASE_URL_TEST=... npx vitest run tests/ai-office-clone/ src/modules/ai-office-clone/backup.test.ts src/modules/ai-office-clone/retention.test.ts` → FAIL.
- [ ] **Step 3:** Implement, viết `runbook.md` (backup, restore thử, retention, tắt worker, Telegram). Viết `acceptance.md`: bảng M1–M6 với cột "Đã chứng minh bằng fake", "Chờ CLI thật/sandbox", "Chờ deploy target D11", "Chờ Telegram live D12".
- [ ] **Step 4:** Test → PASS. Chạy `npm run ai-office-clone:backup` rồi `npm run ai-office-clone:restore-check` vào DB test → exit 0. Kiểm hồi quy `npx vitest run src/modules/access src/modules/tasks src/modules/studio`.
- [ ] **Step 5:** Bàn giao review. Orchestrator chạy full gates một lần. Commit: `feat(ai-office-clone): backup, retention, audit and e2e acceptance`.

---

## Thứ tự và song song

`Task 0` → `Task 1 (T7 fix)` ‖ `Task 2 → 3 → 4 (T8)` → `Task 5 (T9)` ‖ `Task 6 (T10)` ‖ `Task 7 (T12)` → `Task 8 (T11)` → `Task 9 (T13)`.

T7 fix chỉ chạm `telegram/**`, nên chạy song song T8 được. Task 5, 6, 7 cùng sửa `i18n.ts`; Task 6 và 7 cùng sửa `schema.prisma`, `service.ts`, `worker.ts`, `pipeline.ts`/`git-policy.ts`. Vì vậy chỉ Task 5 chạy song song an toàn. Task 6 → Task 7 làm lần lượt, trừ khi orchestrator làm owner duy nhất cho các file chung. Theo memory 2026-11-16, sau mỗi commit của session khác phải kiểm `schema.prisma` còn đủ cột.

Ngoài phạm vi: sandbox thật và chain CLI thật (R1), bật Telegram live (D12), cài skill "Cần cài" (§5.4), deploy target thật (D11).
