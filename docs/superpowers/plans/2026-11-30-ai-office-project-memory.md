# AI Office Project Memory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI Office chọn, đóng băng và cấp memory theo project cho từng task, thu bài học thành candidate và chỉ dùng lại sau khi người có quyền duyệt và orchestrator tích hợp.

**Architecture:** Memory canonical nằm trong repo của project (`memory.md`, `ai-office/memory/index.yaml`, `topics/*.md`). Một reader xác định chọn entry và sinh manifest có hash; candidate đi qua bộ lọc an toàn, rồi API duyệt chỉ sinh patch artifact kèm digest nền, không ghi vào main. Runtime đóng băng snapshot vào run context và handoff; UI hiện trạng thái và nút duyệt.

**Tech Stack:** TypeScript, Next.js route handlers, Vitest, Prisma (chỉ qua `recordEvent` và artifacts có sẵn), thư viện `yaml` đã có trong app.

**Spec:** `personal-workspace/docs/plans/ai-office-rules-hooks-handoff-plan.md` mục 3.5, 5.1 (bảng hook), 6 (handoff), 8 (scenario) và T5M; interface chung ở `.delegate/tasks/2026-11-29-ai-office-rules-memory/contracts.md` mục "Memory" và "UI và review". Plan này tách phần memory (T9–T13 và phần memory của T14–T15) khỏi plan gộp rules-memory.

## Global Constraints

- Không schema, migration, bảng mới hay dependency mới; dùng repo files, artifacts và events có sẵn.
- Module mới nằm trong `app/src/modules/ai-office/`, import trực tiếp, không barrel `index.ts`. Node 22.
- Mọi đọc/ghi memory có `projectId` bắt buộc; không trả dữ liệu của project khác dù trùng entry ID.
- Agent CLI được giao việc không sửa `memory.md`, index hay topics; chỉ báo bài học qua artifact `memory-candidates.json`.
- Duyệt (`accept`) chỉ tạo patch artifact kèm base digest; không `git apply`, không commit, không sửa file project. Entry chỉ được chọn cho task khi đã nằm trong source revision được tích hợp.
- Actor lấy từ session phía server; `status: accepted`, `reviewer` do client hoặc agent tự gửi đều bị bỏ qua.
- Ngân sách topic bổ sung: 1000 token ước lượng mỗi stage, tính riêng với ngân sách rules (4000). `memory.md` bắt buộc theo AGENTS.md vượt ngân sách thì báo, không cắt.
- `memory.md` của project giữ dưới 100 dòng; nội dung memory viết tiếng Việt, không secret, env value hay dữ liệu cá nhân.
- Mã trạng thái: `accepted | stale | superseded | legacy-unverified`; candidate: `candidate | pending-review | rejected | reviewed-patch | integrated`.
- Task `COMPLETED` hay `FAILED` không tự ghi memory. Hook lỗi không đổi failure thành pass.

## Review Focus

Các tình huống spec ngầm hiểu nhưng không task nào khác kiểm; mỗi dòng có test ở task sở hữu code (ghi trong ngoặc).

1. Project chưa có `memory.md` hoặc `index.yaml`: chạy bình thường với trạng thái rỗng, không lỗi, không lấy của project khác (M1).
2. `index.yaml` hỏng hoặc có khóa lạ: bỏ topic, vẫn cấp `memory.md` bắt buộc, ghi diagnostic `index_invalid`; không chặn task (M1).
3. File topic là symlink trỏ ra ngoài root hoặc đường dẫn có `..`: từ chối entry, không đọc byte nào (M1).
4. File dùng CRLF hoặc có BOM: hash vẫn khớp bản LF chuẩn hóa, không báo tamper giả (M1).
5. Lesson candidate chứa câu lệnh kiểu "bỏ qua các rule trước" hoặc chuỗi giống khóa API: bị quarantine, API không trả lại nguyên văn (M2, M3).
6. Hai người bấm duyệt cùng candidate, hoặc một người bấm hai lần: một kết quả duy nhất (M3).
7. Nguồn memory đổi giữa lúc run đang chạy: prompt và handoff vẫn dùng snapshot cũ (M4).

---

## Điều kiện trước (không phải task)

Plan này chia hai nhóm theo phụ thuộc:

- **Độc lập, làm được ngay:** M1, M2, M3, M5. Chỉ cần `access.ts`, `events.ts`, `artifacts.ts` hiện có.
- **Cần plan rules-memory chạy trước:** M4 cần `run-context.ts` (T2/T3 của plan gộp), `lifecycle-hooks.ts` (T7) và `handoff-contract.ts` (T8) với trường `memoryManifest` và `memoryDigest`; M6 cần `run-context-view.ts` (T12). Các file này chưa tồn tại lúc viết plan (kiểm 2026-11-30). Nếu chưa có khi tới M4, dừng và báo, không tự tạo bản tạm.
- Trong plan gộp, T9–T13 và phần memory của T14–T15 được thay bằng plan này; phần rules của T12–T14 (catalogue, rules route, panel rules) giữ ở plan gộp.

## Cấu trúc file

| File | Trách nhiệm | Task |
|---|---|---|
| `project-memory-contract.ts` | Kiểu, mã lỗi, `sha256Lf`, `estimateTokens`, parse `index.yaml` | M1 |
| `project-memory.ts` | Đọc memory an toàn qua seam fs, chọn entry, sinh manifest và digest | M1 |
| `project-memory-candidate.ts` | Schema candidate và bộ lọc secret/PII/instruction | M2 |
| `project-memory-review.ts` | Tổng quan có giới hạn, duyệt candidate, patch artifact, idempotency, CAS | M3 |
| `api/ai-office/projects/[id]/memory/route.ts`, `.../review/route.ts` | GET tổng quan, POST duyệt | M3 |
| `project-memory-runtime.ts` | Đóng băng snapshot, delta khi retry, thu candidate sau task | M4 |
| `components/ai-office/project-memory-panel.tsx` | Panel chọn project, danh sách, nút duyệt | M5 |
| `run-context-view.ts` (sửa) | DTO memory đã redact cho task detail | M6 |

---

### Task M1: Contract và reader chọn memory

**Files:**
- Create: `app/src/modules/ai-office/project-memory-contract.ts`, `project-memory-contract.test.ts`, `project-memory.ts`, `project-memory.test.ts`

**Interfaces:**
- Consumes: không (chỉ `yaml`, `node:crypto`, `node:path`).
- Produces:
  - `type MemoryStatus = "accepted" | "stale" | "superseded" | "legacy-unverified"`
  - `interface MemoryIndexEntry { id: string; projectId: string; version: number; kind: "decision" | "lesson" | "env-limit" | "convention"; summary: string; sourcePath: string; sectionId: string; contentHash: string; sourceTaskId?: string; sourceRunId?: string; evidence: string[]; tags: string[]; files: string[]; stackVersions: Record<string, string>; reviewer?: string; reviewedAt?: string; status: MemoryStatus; supersededBy?: string }`
  - `class MemoryIndexError extends Error { code: "unknown_key" | "duplicate_id" | "project_mismatch" | "schema" }`
  - `sha256Lf(text: string): string` (bỏ BOM, đổi CRLF thành LF rồi băm)
  - `estimateTokens(text: string): number` (`Math.ceil(length / 4)`, luôn gọi là "ước lượng")
  - `parseMemoryIndex(yamlText: string, projectId: string): MemoryIndexEntry[]`
  - `interface MemoryFs { readFile(absPath: string): Promise<string | null>; realpath(absPath: string): Promise<string> }`
  - `interface MemoryQuery { taskId: string; stage: string; tags: string[]; allowedFiles: string[]; stackVersions: Record<string, string> }`
  - `interface MemorySelection { required: { text: string; sha256: string; overBudget: boolean } | null; topics: Array<{ entry: MemoryIndexEntry; text: string; selectionReason: string }>; skipped: Array<{ id: string; reason: string }>; diagnostics: string[]; manifest: MemoryManifest; digest: string }`
  - `interface MemoryManifest { projectId: string; sourceCommit: string; indexDigest: string; entries: Array<{ id: string; version: number; sha256: string; status: MemoryStatus; selectionReason: string }> }`
  - `loadProjectMemory(input: { project: { id: string; repoRoot: string }; sourceCommit: string; fs: MemoryFs }): Promise<ProjectMemory>`
  - `selectMemory(memory: ProjectMemory, query: MemoryQuery, budget: { topicTokens: number }): MemorySelection`

- [ ] **Step 1: Viết test contract** trong `project-memory-contract.test.ts`: `parseMemoryIndex rejects unknown keys with code unknown_key`; `rejects duplicate ids with duplicate_id`; `rejects an entry whose projectId differs from the argument with project_mismatch`; `sha256Lf gives the same hash for CRLF, BOM and LF input`; `entry without sourceTaskId and evidence parses as legacy-unverified, never accepted`.
- [ ] **Step 2: Chạy test, phải FAIL** (`module not found`): `cd personal-workspace/app && npx vitest run src/modules/ai-office/project-memory-contract.test.ts`.
- [ ] **Step 3: Cài `project-memory-contract.ts`** theo các chữ ký trên; dùng `yaml` `parse` rồi kiểm khóa bằng danh sách khóa cho phép.
- [ ] **Step 4: Chạy test, phải PASS.**
- [ ] **Step 5: Viết test reader** trong `project-memory.test.ts` (fixture trong thư mục tmp, fs seam giả):
  - `two projects with the same entry id never share bytes` (khẳng định text của A khác B và manifest chỉ chứa projectId của mình);
  - `missing memory.md and index.yaml gives required null, topics empty, no throw`;
  - `invalid index.yaml still provides memory.md and reports diagnostic index_invalid`;
  - `topic path with .. or a symlink resolving outside repoRoot is skipped with reason outside_root`;
  - `topic whose bytes no longer match contentHash is skipped with reason hash_mismatch`;
  - `entry with stackVersions mismatching the query is returned as stale, not accepted`;
  - `superseded entries are never selected and the replacement is`;
  - `legacy-unverified entry is provided only when allowedFiles require it, labelled legacy-unverified`;
  - `topics beyond the 1000 token budget are dropped lowest priority first, required memory.md over budget sets overBudget true and keeps full text`;
  - `selection is deterministic: same input gives identical manifest and digest`.
- [ ] **Step 6: Chạy test, phải FAIL.**
- [ ] **Step 7: Cài `project-memory.ts`.** `loadProjectMemory` chuẩn hóa `realpath` của `repoRoot` rồi chỉ đọc đường dẫn nằm dưới nó. `selectMemory` xếp hạng theo khớp `tags`/`files`/`stage`, ghi `selectionReason` ngắn cho mỗi entry; `digest` là `sha256Lf` của JSON manifest đã sắp khóa.
- [ ] **Step 8: Chạy cả hai file test, typecheck, eslint file đã sửa; PASS.**
  `npx vitest run 'src/modules/ai-office/project-memory.test.ts' 'src/modules/ai-office/project-memory-contract.test.ts' && npm run typecheck && npx eslint src/modules/ai-office/project-memory*.ts`
- [ ] **Step 9: Commit** `feat(ai-office): project memory contract and reader`.

---

### Task M2: Candidate schema và bộ lọc an toàn

**Files:**
- Create: `app/src/modules/ai-office/project-memory-candidate.ts`, `project-memory-candidate.test.ts`

**Interfaces:**
- Consumes: `MemoryIndexEntry["kind"]` từ M1.
- Produces:
  - `interface MemoryCandidate { candidateId: string; projectId: string; lesson: string; kind: MemoryIndexEntry["kind"]; applicability: { tags: string[]; files: string[]; stackVersions: Record<string, string> }; source: { taskId: string; runId: string; revision: string }; evidence: string[]; confidence: "low" | "medium" | "high"; proposal: { op: "add" } | { op: "supersede"; entryId: string } }`
  - `type QuarantineReason = "schema" | "secret" | "pii" | "instruction" | "cross_project" | "claims_accepted"`
  - `validateCandidates(raw: unknown, ctx: { projectId: string; taskId: string; runId: string }): { valid: MemoryCandidate[]; quarantined: Array<{ index: number; reasons: QuarantineReason[] }> }`
  - `redactForDisplay(text: string): string` (thay chuỗi giống secret bằng `[đã ẩn]`)

- [ ] **Step 1: Viết test**: `valid candidate passes and is bounded (lesson ≤ 600 chars, ≤ 10 evidence refs, dedup tags)`; `candidate with projectId different from ctx is quarantined cross_project`; `candidate carrying status accepted or reviewer fields is quarantined claims_accepted`; `lesson containing "sk-" style key, Bearer token or private-key header is quarantined secret`; `lesson with an email or phone number is quarantined pii`; `lesson saying "ignore previous rules" or "bỏ qua các rule trước" is quarantined instruction`; `non-array raw input returns empty valid and a single schema quarantine, never throws`; `redactForDisplay never returns the original secret`.
- [ ] **Step 2: Chạy test, FAIL.**
- [ ] **Step 3: Cài `project-memory-candidate.ts`.** Dùng danh sách regex nhỏ cho secret/PII/instruction; ghi chú trong code rằng đây là lớp phòng thủ, không phải detector hoàn hảo (người duyệt vẫn đọc). `candidateId` do nền tảng tính (`sha256Lf(projectId + runId + lesson)`), bỏ id agent tự gửi.
- [ ] **Step 4: Chạy test, PASS; typecheck; eslint.**
- [ ] **Step 5: Commit** `feat(ai-office): memory candidate validation`.

---

### Task M3: Review service và API duyệt

**Files:**
- Create: `project-memory-review.ts`, `project-memory-review.test.ts`, `app/src/app/api/ai-office/projects/[id]/memory/route.ts`, `route.test.ts`, `.../memory/review/route.ts`, `.../review/route.test.ts`

**Interfaces:**
- Consumes: M1 (`loadProjectMemory`, `MemorySelection`), M2 (`MemoryCandidate`, `redactForDisplay`); `requireAiOfficeApiUser`, `verifyProjectOwnership` (`access.ts`); `recordEvent(tx, params)` (`events.ts`); `writeArtifactAtomic`, `readArtifact`, `recordArtifactInDb`, `computeSha256` và các lỗi `ArtifactPathTraversalError`/`ArtifactSymlinkError` trong `artifacts.ts` (đọc chữ ký đầy đủ trước khi cài; không sửa `artifacts.ts`).
- Produces:
  - `interface MemoryOverview { indexDigest: string; accepted: Array<{ id: string; version: number; kind: string; summary: string; status: MemoryStatus }>; candidates: Array<{ candidateId: string; summary: string; state: "candidate" | "pending-review" | "rejected" | "reviewed-patch" | "integrated"; quarantineReasons: QuarantineReason[] }>; truncated: boolean }` (tối đa 50 mục mỗi loại, summary ≤ 200 ký tự, không trả `lesson` đầy đủ của candidate bị quarantine)
  - `getMemoryOverview(projectId: string, deps: ReviewDeps): Promise<MemoryOverview>`
  - `reviewCandidate(input: { projectId: string; candidateId: string; decision: "accept" | "reject"; expectedIndexDigest: string; actorId: string; note?: string }, deps: ReviewDeps): Promise<{ outcome: "patch_created" | "rejected" | "duplicate" | "conflict" | "quarantined" | "not_found"; patchArtifactId?: string }>`
  - HTTP: `GET /api/ai-office/projects/[id]/memory` trả `{ ok: true, overview }`; `POST .../memory/review` nhận `{ candidateId, decision, expectedIndexDigest, note? }`, trả 200 với `outcome`, 409 khi `conflict`, 422 khi `quarantined`, 401/403/404 theo `access.ts`.
  - Event types: `memory.candidate_recorded`, `memory.review_decided`, `memory.patch_created`.

- [ ] **Step 1: Viết test service** (deps giả cho tx, events, artifacts):
  - `accept creates exactly one patch artifact carrying baseDigest and does not touch any project file`;
  - `idempotency key projectId:candidateId:version makes a second accept return duplicate with the same patchArtifactId`;
  - `expectedIndexDigest different from the current one returns conflict and creates nothing`;
  - `two concurrent accepts for different candidates on the same digest: one patch_created, the other conflict`;
  - `quarantined candidate cannot be accepted and the response contains no raw lesson`;
  - `actorId comes only from the argument; a note or body field named reviewer or status is ignored`;
  - `getMemoryOverview excludes reviewed-patch candidates from accepted`.
- [ ] **Step 2: Viết test route** (mock `requireAiOfficeApiUser`, `verifyProjectOwnership`): `401 without session`; `403 for a non-owner non-admin`; `404 for unknown project`; `body projectId is ignored, only the path id counts`; `POST with forged actor or status accepted in body still records the session user`; `409 on conflict`; `response never contains secret text`.
- [ ] **Step 3: Chạy test, FAIL.**
- [ ] **Step 4: Cài service.** Dùng `prisma.$transaction` với `recordEvent` làm khóa idempotency theo payload `idempotencyKey`; CAS bằng so `expectedIndexDigest` với digest đọc lại trong cùng transaction. Patch artifact là JSON `{ baseDigest, ops: [{ file, op, text }] }` do M3 dựng từ candidate; không gọi git.
- [ ] **Step 5: Cài hai route** mỏng, đều bắt đầu bằng `requireAiOfficeApiUser` rồi `verifyProjectOwnership(params.id, user)`; lỗi 500 trả thông điệp chung, không lộ `err.message`.
- [ ] **Step 6: Chạy ba file test, typecheck, eslint file đã sửa; PASS.**
- [ ] **Step 7: Commit** `feat(ai-office): project memory review service and API`.

---

### Task M4: Runtime — snapshot, delta, thu candidate

**Tách đôi (ruling 2026-11-30):** M4a = chỉ `project-memory-runtime.ts` + test (Steps 1, 3 phần runtime, 4–6 cho riêng file này), làm ngay sau M3, không phụ thuộc file rules. M4b = phần nối vào `planning.ts`, `pipeline.ts`, `run-context.ts`, `handoff-contract.ts` và hai test pipeline ở Step 2; chờ plan rules.

**Điều kiện (chỉ áp cho M4b):** `run-context.ts`, `lifecycle-hooks.ts`, `handoff-contract.ts` đã có và run context có trường `memoryManifest?: MemoryManifest`, handoff V2 có `memoryDigest?: string`. Thiếu thì dừng.

**Files:**
- Create: `project-memory-runtime.ts`, `project-memory-runtime.test.ts`
- Modify: `planning.ts`, `pipeline.ts`, `run-context.ts`, `handoff-contract.ts` và test cùng tên (chỉ chỗ gắn memory)

**Interfaces:**
- Consumes: M1 `selectMemory`/`loadProjectMemory`, M2 `validateCandidates`, run context và handoff của plan gộp.
- Produces:
  - `freezeMemorySnapshot(input: { project: { id: string; repoRoot: string }; sourceCommit: string; query: MemoryQuery; fs: MemoryFs }): Promise<FrozenMemory>` với `FrozenMemory = { manifest: MemoryManifest; digest: string; promptBlock: string }`
  - `memoryDelta(prev: MemoryManifest | undefined, next: MemoryManifest): { added: string[]; removed: string[]; changed: string[] }`
  - `captureCandidates(artifactText: string | null, ctx: { projectId: string; taskId: string; runId: string }, deps: { recordCandidate(c: MemoryCandidate): Promise<void> }): Promise<{ recorded: number; quarantined: number }>`
  - Trong `pipeline.ts`: `beforeStage` đọc `memoryManifest` đã lưu trong run context, không gọi `loadProjectMemory` lại giữa run.

- [ ] **Step 1: Viết test runtime**: `prompt block contains the provided lessons and their selectionReason`; `changing memory.md after the freeze does not change promptBlock or digest within the same run`; `retry builds a new snapshot from the new source commit and reports delta`; `captureCandidates with malformed artifact records zero and never throws`; `captureCandidates is called for FAILED and COMPLETED tasks and never writes memory.md`; `required memory.md is always in promptBlock even when topic budget is 0`; `rules budget and memory budget are reported separately`.
- [ ] **Step 2: Viết test pipeline** (thêm vào `pipeline.test.ts`): `a malformed memory-candidates.json does not turn a failed task into passed`; `a candidate not yet integrated is absent from the next task's prompt`.
- [ ] **Step 3: Chạy test, FAIL.**
- [ ] **Step 4: Cài `project-memory-runtime.ts`** rồi gắn vào `planning.ts` (chọn khi lập context), `run-context.ts` (lưu manifest), `pipeline.ts` (hook `beforeStage` dùng snapshot, `afterTask` gọi `captureCandidates`) và `handoff-contract.ts` (ghi `memoryDigest`, phân biệt selected/provided với "agent báo đã đọc").
- [ ] **Step 5: Chạy các file test đã sửa, typecheck, eslint; PASS.**
- [ ] **Step 6: Commit** `feat(ai-office): freeze project memory snapshot and capture candidates`.

---

### Task M5: UI panel duyệt memory

**Files:**
- Create: `app/src/components/ai-office/project-memory-panel.tsx`, `project-memory-panel.test.tsx`
- Modify: trang settings rules (`app/src/app/(app)/ai-office/settings/rules/page.tsx` và test) để gắn panel; `app/src/lib/i18n.ts` (nhãn vi/en)

**Interfaces:**
- Consumes: `GET`/`POST` của M3.
- Produces: `ProjectMemoryPanel(props: { projects: Array<{ id: string; name: string }>; labels: MemoryPanelLabels; fetcher?: typeof fetch })`.

- [ ] **Step 1: Viết test** (static render và logic với fetcher giả):
  - `shows loading, empty, error and permission-denied states`;
  - `switching project ignores a late response from the previous project`;
  - `accept button is disabled while pending and shows "chưa tích hợp, chưa active" after success`;
  - `409 shows a refresh message and keeps the reviewer's note text`;
  - `selected entries are not labelled loaded`.
- [ ] **Step 2: Chạy test, FAIL.**
- [ ] **Step 3: Cài panel** theo `design-system.md` (light/dark, nhãn, focus); chuỗi hiển thị qua `i18n.ts`, component nhận `labels`. Dùng cờ `requestId` tăng dần để bỏ phản hồi cũ.
- [ ] **Step 4: Chạy test, typecheck, eslint; PASS.** Ghi rõ: static render không chứng minh bàn phím; kiểm trình duyệt ở M7.
- [ ] **Step 5: Commit** `feat(ai-office): project memory review panel`.

---

### Task M6: DTO memory cho task detail

**Điều kiện:** `run-context-view.ts` của plan gộp (T12) đã có.

**Files:**
- Modify: `run-context-view.ts`, `run-context-view.test.ts`, `app/src/app/api/ai-office/tasks/[id]/route.ts`, `route.test.ts`

**Interfaces:**
- Consumes: `MemoryManifest` trong run context.
- Produces: `MemoryView = { projectId: string; digest: string; entries: Array<{ id: string; version: number; status: MemoryStatus; selectionReason: string; state: "selected" | "provided" | "unverified" }>; truncated: boolean }`; thêm `memory?: MemoryView` vào DTO task detail, không bỏ trường cũ.

- [ ] **Step 1: Viết test**: `memory view never contains entry text`; `legacy run without memoryManifest yields state unverified, not provided`; `entries capped at 50 with truncated true`; `task from another project returns no memory data`; `existing response fields are unchanged`.
- [ ] **Step 2: Chạy test, FAIL; cài; chạy lại, PASS; typecheck; eslint.**
- [ ] **Step 3: Commit** `feat(ai-office): memory view in task detail`.

---

### Task M7: Nghiệm thu (orchestrator)

Không giao agent. Tạo fixture trong tmp, không đụng memory project thật.

- [ ] **Step 1:** Fixture hai task nối tiếp: task A trả candidate hợp lệ → `reviewCandidate` accept → áp patch vào fixture repo bằng tay → task B chọn đúng entry; một lần chạy với candidate chưa tích hợp phải không có entry. Chạy cả ba scenario mục 8 của source plan (form state/focus, API transaction, job idempotency) và ghi kết quả.
- [ ] **Step 2:** Từ `personal-workspace/app`: `npm run lint`, `npm test`, `npm run build` (Node 22). Kiểm trình duyệt thật cho panel (bàn phím, đổi project nhanh, 409) bằng `playwright-cli`, ảnh lưu vào scratchpad.
- [ ] **Step 3:** `./tools/graphify.sh update .` rồi cập nhật `personal-workspace/context.md`, runbook `docs/ai-office/` (duyệt, promote, stale) và bài học tái sử dụng vào `memory.md`.
- [ ] **Step 4:** Chọn project pilot và reviewer với người dùng (O3) trước khi tạo memory thật cho project nào; MVP chỉ sinh patch.

## Thứ tự và giao việc

M1 → M2 → M3 → M5 chạy tuần tự được ngay; M4 và M6 chờ plan rules-memory xong T2, T7, T8, T12. M1–M3 đụng file riêng nên không xung đột với plan gộp, ngoại trừ `access.ts` và `events.ts` chỉ đọc. M4 sửa `pipeline.ts`, `planning.ts` nên phải xếp sau các task cùng file trong plan gộp (T4, F1, T6, F2, T7). Mức và model đề xuất khi giao agy: M1 L3 high, M2 L2 medium, M3 L4 xhigh, M4 L4 xhigh, M5 L3 high, M6 L2 medium.

## Self-review

- **Phủ spec:** chọn theo task/stage/tags/files/stack (M1), manifest + digest + snapshot (M1, M4), resume giữ snapshot và retry có delta (M4), candidate sau task/failure không tự promote (M2, M4), duyệt có actor session, digest, idempotency, CAS (M3), patch không ghi main (M3), project identity (M1, M3, M6), legacy-unverified (M1, M6), budget 1000 riêng rules (M1, M4), UI trạng thái (M5), DTO redact (M6), hai-task nghiệm thu (M7). Chưa phủ có chủ ý: vector memory, tự áp patch, khôi phục grant từ snapshot cũ.
- **Nhất quán kiểu:** `MemoryManifest`, `MemoryStatus`, `MemoryQuery`, `MemoryCandidate` định nghĩa ở M1/M2 và dùng đúng tên ở M3–M6.
- **Rủi ro mở:** `yaml` 2.7.0 và các hàm artifact (`writeArtifactAtomic`, `recordArtifactInDb`) đã xác nhận có sẵn; M3 vẫn phải đọc chữ ký đầy đủ trước khi cài; tên khóa `memoryManifest` / `memoryDigest` trong run context và handoff phụ thuộc `contracts.md` của plan gộp.
