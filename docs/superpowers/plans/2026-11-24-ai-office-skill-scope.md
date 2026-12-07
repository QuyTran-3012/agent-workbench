# AI Office: chọn skill theo phạm vi task — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stage thực thi chỉ nhận skill hợp phạm vi task (UI / backend / cả hai) lấy từ profile + nhãn registry; planner không còn chọn skill; task đụng backend luôn chạy Security.

**Architecture:** Registry có nhãn `appliesTo`. Một module mới `skill-scope.ts` tính phạm vi task và lọc skill; `service.ts` (kiểm trước khi start) và `pipeline.ts` (chạy stage) cùng gọi nó. Workflow có điều kiện mới `touches_backend`. Cờ `touchesBackend` nằm trong `tasks.json`, đi vào `policySnapshot.execution` như các trường khác, không thêm cột DB.

**Tech Stack:** Next.js 16, TypeScript, zod 4, Vitest. Thư mục làm việc: `personal-workspace/app/`.

**Spec:** `docs/superpowers/specs/2026-11-24-ai-office-skill-scope-design.md`

## Global Constraints

- Không migration, không thêm cột DB, không đụng `prisma/schema.prisma`.
- Không đổi cách chọn skill của stage lập plan (`planning.ts:508` giữ nguyên).
- Giữ `stageContext.documents` như hiện nay.
- Plan cũ (không có item trong `tasks.json`) phải chạy y như trước: `touchesBackend = !requiresUi`.
- Có item `tasks.json` mà thiếu `touchesBackend` → coi là `true`.
- Bước kiểm skill fail-closed giữ nguyên (`validateSkills`, `collectSkillIssues`).
- Gate khi code: `npx vitest run <file test đã sửa>` và `npm run typecheck`, chạy trong `personal-workspace/app/` với Node 22.

## Review Focus

1. Skill trong profile không có trong registry: bộ lọc phải giữ lại (không âm thầm bỏ), để bước kiểm skill vẫn báo `missing`. → test ở Task 1.
2. `service.ts` tính `requiresUi` và resolve workflow (dòng ~641-653) **trước** khi load `execution` (dòng 760): phải load `execution` sớm hơn, nếu không Security sẽ resolve sai. → test ở Task 3.
3. Retry từ checkpoint: `collectSkillIssues` và pipeline phải dùng cùng danh sách đã lọc, không thì start qua được nhưng stage bị BLOCKED. → test ở Task 3 kiểm cả hai đường.
4. Plan cũ có `stageContext.<stage>.skills`: vẫn parse được và bị bỏ qua. → test ở Task 2.
5. `full-sdlc`, `backend-feature`: Security không có `when` (luôn chạy, đã kiểm 2026-11-24), không đổi. `frontend-feature` không có Security: task frontend-feature mà đụng backend vẫn không chạy Security. Ngoài phạm vi; ghi vào report.

---

### Task 1: Nhãn `appliesTo` và module lọc skill

**Files:**
- Modify: `src/modules/ai-office/skills.ts:29-38` (EntrySchema)
- Modify: `../ai-office/config/skills/registry.yaml` (thêm `appliesTo`; file dùng CRLF, giữ CRLF)
- Create: `src/modules/ai-office/skill-scope.ts`
- Test: `src/modules/ai-office/skill-scope.test.ts`, `src/modules/ai-office/skills.test.ts`

**Interfaces:**
- Produces:
  - `EntrySchema` thêm `appliesTo: z.enum(["ui", "backend"]).optional()`
  - `export type TaskScope = { requiresUi: boolean; touchesBackend: boolean }`
  - `export function resolveTaskScope(input: { requiresUi: boolean; execution: { touchesBackend?: boolean } | undefined }): TaskScope` — `touchesBackend = execution ? (execution.touchesBackend ?? true) : !requiresUi`
  - `export function filterSkillsByScope(skills: string[], registry: Pick<SkillRegistryEntry, "id" | "appliesTo">[], scope: TaskScope): string[]` — bỏ skill nhãn `ui` khi `!scope.requiresUi`, nhãn `backend` khi `!scope.touchesBackend`; skill không có trong registry hoặc không nhãn thì giữ; giữ thứ tự.

- [ ] **Step 1: Viết test hỏng** trong `skill-scope.test.ts`:

```ts
const registry = [
  { id: "shadcn", appliesTo: "ui" as const },
  { id: "prisma-client-api", appliesTo: "backend" as const },
  { id: "test-driven-development" },
]
const all = ["shadcn", "prisma-client-api", "test-driven-development", "not-in-registry"]
it("keeps only UI skills for a UI-only task", () =>
  expect(filterSkillsByScope(all, registry, { requiresUi: true, touchesBackend: false }))
    .toEqual(["shadcn", "test-driven-development", "not-in-registry"]))
it("keeps only backend skills for a backend-only task", () =>
  expect(filterSkillsByScope(all, registry, { requiresUi: false, touchesBackend: true }))
    .toEqual(["prisma-client-api", "test-driven-development", "not-in-registry"]))
it("keeps everything for a task that touches both", () =>
  expect(filterSkillsByScope(all, registry, { requiresUi: true, touchesBackend: true })).toEqual(all))
it("legacy task without tasks.json item: touchesBackend = !requiresUi", () => {
  expect(resolveTaskScope({ requiresUi: true, execution: undefined })).toEqual({ requiresUi: true, touchesBackend: false })
  expect(resolveTaskScope({ requiresUi: false, execution: undefined })).toEqual({ requiresUi: false, touchesBackend: true })
})
it("tasks.json item without the flag defaults to touchesBackend = true", () =>
  expect(resolveTaskScope({ requiresUi: true, execution: {} })).toEqual({ requiresUi: true, touchesBackend: true }))
```

  Trong `skills.test.ts` thêm: registry có `appliesTo: frontend` bị `loadSkillRegistry` từ chối; `appliesTo: ui` được nhận.

- [ ] **Step 2: Chạy** `npx vitest run src/modules/ai-office/skill-scope.test.ts src/modules/ai-office/skills.test.ts` → FAIL (module chưa có).
- [ ] **Step 3: Cài đặt** schema + `skill-scope.ts` theo Interfaces. Gắn nhãn trong `registry.yaml`: `ui` cho `ui-ux-pro-max`, `frontend-design`, `shadcn`, `vercel-react-best-practices`, `web-design-guidelines`, `playwright-cli`, `a11y-debugging`; `backend` cho `api-design-principles`, `supabase-postgres-best-practices`, `prisma-client-api`. Không sửa `sha256`. Nếu upsert DB ở `skills.ts:~201` ghi từng field tường minh thì không cần đổi; nếu nó spread cả entry vào `data` thì bỏ `appliesTo` ra trước khi ghi (không thêm cột).
- [ ] **Step 4: Chạy lại** lệnh Step 2 → PASS; `npm run typecheck` → không lỗi.

### Task 2: Cờ `touchesBackend` trong tasks.json, bỏ `stageContext.skills`

**Files:**
- Modify: `src/modules/ai-office/validation.ts:207-221` (TaskPlanItemSchema)
- Modify: `src/modules/ai-office/planning.ts:189-205` (TASKS_JSON_GUIDE)
- Test: `src/modules/ai-office/validation.test.ts`, `src/modules/ai-office/planning.test.ts`

**Interfaces:**
- Produces: `TaskPlanItem.touchesBackend?: boolean`; `stageContext[stage]` chỉ còn `{ documents: string[] }`.

- [ ] **Step 1: Viết test hỏng** trong `validation.test.ts`:
  - `"accepts touchesBackend and keeps it"`: item có `touchesBackend: true` → parse ra `touchesBackend === true`.
  - `"ignores legacy stageContext skills"`: item có `stageContext: { implementation: { documents: ["plan.md"], skills: ["shadcn"] } }` → parse OK, `result.stageContext.implementation` bằng `{ documents: ["plan.md"] }`.
  - Trong `planning.test.ts`: prompt planning chứa `"touchesBackend"` và không chứa `"registry ID"`.
- [ ] **Step 2: Chạy** `npx vitest run src/modules/ai-office/validation.test.ts src/modules/ai-office/planning.test.ts` → FAIL.
- [ ] **Step 3: Cài đặt.** Schema: thêm `touchesBackend: z.boolean().optional()` cạnh `requiresUi`; xóa dòng `skills` trong `stageContext`. Prompt: dòng item thêm `"touchesBackend": true|false` sau `requiresUi`, kèm câu `requiresUi: the task changes UI code; touchesBackend: the task changes server code, API, database or workers. Both can be true.`; dòng 196 đổi thành `Set stageContext to an object keyed by stage ID. Each entry selects documents from this plan by filename. Include only material relevant to that stage.`
- [ ] **Step 4: Chạy lại** Step 2 → PASS; `npm run typecheck` sẽ báo lỗi ở `pipeline.ts:516` và `service.ts:771` (truy cập `.skills`): sửa ở Task 3, không sửa tạm ở đây. Nếu làm tuần tự trong một lượt thì chạy typecheck sau Task 3.

### Task 3: Điều kiện `touches_backend` và lọc skill lúc chạy

**Files:**
- Modify: `src/modules/ai-office/workflows.ts:49-56` (WorkflowWhenSchema), `:210-235` (resolveWorkflowStages)
- Modify: `../ai-office/config/workflows/small-change.yaml`, `../ai-office/config/workflows/bugfix.yaml` (Security: `requires_ui: false` → `touches_backend: true`)
- Modify: `src/modules/ai-office/service.ts:~641-653` và `:760-772`
- Modify: `src/modules/ai-office/pipeline.ts:~219-245` và `:516`
- Test: `src/modules/ai-office/workflows.test.ts`, `src/modules/ai-office/service.test.ts`, `src/modules/ai-office/pipeline.test.ts`

**Interfaces:**
- Consumes: `resolveTaskScope`, `filterSkillsByScope` (Task 1); `TaskPlanItem.touchesBackend` (Task 2).
- Produces: `resolveWorkflowStages(def, ctx)` với `ctx.touchesBackend?: boolean` (thiếu → `true`, hướng an toàn); `WorkflowWhen.touches_backend?: boolean`.

- [ ] **Step 1: Viết test hỏng.**
  - `workflows.test.ts` `"skips security only when the task does not touch backend"`: với workflow `small-change` thật (load từ config), `{ requiresUi: true, touchesBackend: true }` → stage `security` không skipped; `{ requiresUi: true, touchesBackend: false }` → skipped; `{ requiresUi: false }` không truyền touchesBackend → không skipped.
  - `pipeline.test.ts` bảng 4 trường hợp (dùng `validateSkills` tiêm vào để ghi lại `skills` của stage `implementation`, profile implementation có `["vercel-react-best-practices","shadcn","prisma-client-api","incremental-implementation","test-driven-development"]`, `policySnapshot.execution` như bảng):

    | Ca | requiresUi | execution | skills mong đợi | security chạy |
    |---|---|---|---|---|
    | chỉ UI | true | `{ touchesBackend: false }` | vercel-react-best-practices, shadcn, incremental-implementation, test-driven-development | không |
    | chỉ backend | false | `{ touchesBackend: true }` | prisma-client-api, incremental-implementation, test-driven-development | có |
    | cả hai | true | `{ touchesBackend: true }` | cả 5 | có |
    | task cũ | true | `undefined` | như "chỉ UI" | không |

    "Security chạy" kiểm bằng có/không event `stage.skipped` cho `security`, theo cách các test workflow hiện có trong file làm.
  - `service.test.ts` `"pre-start skill check uses the scope-filtered profile skills"`: task `requiresUi: false`, `tasks.json` item `touchesBackend: true`, profile implementation có skill `shadcn` bị đánh dấu missing (qua mock `collectSkillIssues`/registry như test hiện có làm) → start KHÔNG bị BLOCKED vì `shadcn` đã bị lọc.
- [ ] **Step 2: Chạy** `npx vitest run src/modules/ai-office/workflows.test.ts src/modules/ai-office/pipeline.test.ts src/modules/ai-office/service.test.ts` → các test mới FAIL.
- [ ] **Step 3: Cài đặt.**
  - `workflows.ts`: thêm `touches_backend: z.boolean().optional()`; trong `resolveWorkflowStages` so với `ctx.touchesBackend ?? true`.
  - `service.ts`: chuyển `const execution = await loadTaskExecution(tx, task.plan, task)` lên trước `resolveWorkflowStages`; `const scope = resolveTaskScope({ requiresUi, execution })`; truyền `touchesBackend: scope.touchesBackend`; dòng 771 thành `skills: filterSkillsByScope(profile?.skills ?? [], registry, scope)` với `registry` lấy một lần qua `loadDefaultSkillRegistry()` (chỉ khi có profile có skill).
  - `pipeline.ts`: sau dòng 219, tính `scope` từ `requiresUi` và `execution`; truyền `touchesBackend` vào `resolveWorkflowStages` (dòng ~239); dòng 516 thành `skills: filterSkillsByScope(profile?.skills ?? [], registry, scope)`. Registry: nạp một lần mỗi lần chạy pipeline qua `loadDefaultSkillRegistry()`; cho phép test tiêm qua `PipelineDeps` (thêm `skillRegistry?: Pick<SkillRegistryEntry,"id"|"appliesTo">[]`) để test không đọc file thật.
- [ ] **Step 4: Chạy lại** Step 2 → PASS (trừ `a runner that settles after abort ends CANCELLED`, đã fail từ trước); `npm run typecheck` → không lỗi.

### Task 4: Hiển thị nhãn và cập nhật tài liệu

**Files:**
- Modify: `src/app/(app)/ai-office/work/page.tsx:68-82` (truyền `touchesBackend`)
- Modify: `src/components/ai-office/plan-viewer.tsx:34` (type `PlanTaskItem`), `:467-471` (badge)
- Modify: `src/app/(app)/ai-office/settings/roles/page.tsx`, `src/components/ai-office/role-assignment-table.tsx:~517` (badge nhãn skill)
- Modify: `../ai-office/ai-office-stage-input-output.md`
- Test: `src/components/ai-office/plan-viewer.test.tsx` (nếu có; không có thì tạo), `src/components/ai-office/role-assignment-table.test.tsx` nếu có

**Interfaces:**
- Consumes: `resolveTaskScope`, `loadTaskExecution`.
- Produces: `PlanTaskItem.touchesBackend?: boolean | null`; prop mới `skillScopes?: Record<string, "ui" | "backend">` cho `RoleAssignmentTable`.

- [ ] **Step 1: Viết test hỏng.** Plan viewer: task `requiresUi: true, touchesBackend: true` hiện chữ `UI + Backend`; `requiresUi: false, touchesBackend: true` hiện `Backend`; `requiresUi: true, touchesBackend: false` hiện `UI`. Roles table: skill `shadcn` với `skillScopes={{ shadcn: "ui" }}` hiện badge `UI` cạnh tên.
- [ ] **Step 2: Chạy** các test đó → FAIL.
- [ ] **Step 3: Cài đặt.** `work/page.tsx`: với mỗi plan có `artifactDir`, đọc `tasks.json` một lần (dùng lại `readArtifact` + `parseAndValidateTasksJson`, khớp task theo key rồi title như `loadTaskExecution`), tính `resolveTaskScope` cho từng task, truyền `touchesBackend`. Lỗi đọc file thì bỏ qua (chỉ là hiển thị). Plan viewer thay badge `UI` hiện tại bằng một badge: `UI`, `Backend` hoặc `UI + Backend`. Roles page: lấy `appliesTo` từ `loadDefaultSkillRegistry()` (server) và truyền `skillScopes`. Tài liệu: sửa phần skill của stage thực thi trong `ai-office-stage-input-output.md` (skill = profile lọc theo nhãn; `stageContext` chỉ còn documents; Security theo `touches_backend`).
- [ ] **Step 4: Chạy lại** test → PASS; `npm run typecheck` → không lỗi.

---

## Sau khi xong (orchestrator làm, không giao agent)

- `npm run lint`, `npm test`, `npm run build` một lần.
- `./tools/graphify.sh update .` từ `personal-workspace/`.
- Restart worker `personal-workspace-ai-office` để nạp code mới.
- Ghi bài học vào `personal-workspace/memory.md`, commit khi người dùng yêu cầu.
