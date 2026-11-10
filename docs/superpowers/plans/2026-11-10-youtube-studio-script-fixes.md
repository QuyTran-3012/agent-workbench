# YouTube Studio: sửa 5 lỗi tạo kịch bản AI — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (hoặc superpowers:subagent-driven-development) để làm từng task. Đánh dấu `- [ ]` khi xong.

**Goal:** Sửa 5 lỗi tìm thấy khi review luồng "Tạo video → AI viết kịch bản": trần thời lượng sai, chế độ kịch bản chi tiết dễ hỏng cả JSON, lần thử lại thiếu `duration`, không kiểm tổng thời lượng so với mục tiêu, số cảnh trong lưu ý bị lệch 1.

**Architecture:** Chỉ sửa trong `personal-workspace/app/src/modules/studio/` và 2 component. Không đổi schema Prisma, không migration. Giữ giới hạn 30 cảnh (người dùng chưa chốt nâng).

**Tech Stack:** Next.js 16, React 19, zod 4, Vitest. Node 22: chạy từ `personal-workspace/app/` sau `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"`.

**Spec:** `docs/superpowers/specs/2026-11-09-youtube-studio-muse-pipeline-design.md`, plan phần 1 `docs/superpowers/plans/2026-11-09-youtube-studio-muse-part-1-script.md`.

## Global Constraints

- Không đọc/in `.env`, API key. Không chạy `db reset`. Integration test chỉ dùng `personal_workspace_test`.
- Không commit, không push: orchestrator (Claude) review rồi commit.
- Chỉ sửa các file liệt kê trong từng task. Working tree đang có nhiều thay đổi chưa commit của đợt trước: không revert, không format lại file khác.
- Text giao diện song ngữ vi/en như code hiện có.
- Mỗi cảnh: `duration` ∈ {5, 10, 15}; tối đa 30 cảnh; tối đa 2 câu thoại/cảnh, mỗi câu ≤ 200 ký tự (giới hạn lưu `SceneInputSchema` giữ nguyên).

## Review Focus

1. Kịch bản chi tiết có cảnh 3–4 câu thoại → video vẫn tạo được, phần thừa bị bỏ và ghi vào scriptIssues (không ra `AI_BAD_JSON`).
2. Nhập "8p" hoặc "7:31" → form báo lỗi; "7p30s" được nhận.
3. Không nhập thời lượng → không có issue tổng thời lượng.
4. Tổng lệch đúng 5 giây → không báo; lệch 6 giây → báo.
5. Video cũ có scriptIssues dạng cũ (không có `total`) vẫn hiển thị như trước.

---

### Task 1: Trần thời lượng = 30 cảnh × 15 s (lỗi 1)

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/duration.ts:2`
- Modify: `personal-workspace/app/src/components/studio/new-video-form.tsx:138-139, 403-404`
- Test: `personal-workspace/app/src/modules/studio/duration.test.ts`

**Interfaces:**
- Produces: `TARGET_SECONDS_MAX = 450` (đã được `videos.ts:isValidVideoSource` và `parseTargetDuration` dùng sẵn).

- [x] **Step 1: Sửa test.** Trong `it.each` nhận: thêm `["7p30s", 450]`, `["7:30", 450]`. Trong danh sách `rejects`: thêm `"8p"`, `"7:31"`, `"451"` (giữ `"31p"`).
- [x] **Step 2: Chạy `npx vitest run src/modules/studio/duration.test.ts`** → FAIL ở 3 ca mới bị từ chối.
- [x] **Step 3:** `export const TARGET_SECONDS_MAX = 450 // 30 cảnh × 15 giây, khớp AiScriptSchema.max(30)`. Đổi 4 chuỗi lỗi trong form: "tối đa 30 phút" → "tối đa 7p30s", "max 30 minutes" → "max 7m30s".
- [x] **Step 4: Chạy lại test** → PASS.

### Task 2: Chế độ kịch bản chi tiết không làm hỏng cả JSON (lỗi 2)

Hiện `AiSceneSchema.dialogue` dùng `DialogueLineSchema` (text ≤ 200) và `.max(2)`: chỉ cần một cảnh có 3 câu hoặc một câu dài là `safeParse` fail toàn bộ, 2 lần → `AI_BAD_JSON`, video về draft. Cách sửa: schema AI nới ra, job tự cắt và ghi issue; prompt dặn AI tách cảnh thay vì nhồi thoại.

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/script-schema.ts` (AiSceneSchema)
- Modify: `personal-workspace/app/src/modules/studio/script-job.ts:192-262` (vòng lọc thoại)
- Modify: `personal-workspace/app/src/modules/studio/ai-client.ts` (system prompt mục 4 và `sourceBlock` khi `isScript`)
- Modify: `personal-workspace/app/src/components/studio/scene-editor.tsx:360-370` (hiển thị reason mới)
- Test: `script-schema.test.ts`, `script-job.test.ts`, `ai-client.test.ts`

**Interfaces:**
- Produces: `AiDialogueLineSchema` = như `DialogueLineSchema` nhưng `text` max 1000, `speaker` max 60; `AiSceneSchema.dialogue = z.array(AiDialogueLineSchema).max(10)`.
- Produces: `ScriptIssue.reason` có thêm 2 giá trị `"TOO_LONG"` (câu > 200 ký tự, bị bỏ) và `"TOO_MANY"` (câu thứ 3 trở đi, bị bỏ). `dialogue` = index câu bị bỏ như hiện nay.

- [x] **Step 1: Test schema** (`script-schema.test.ts`): `AiSceneSchema.safeParse` một cảnh có 4 câu thoại hợp lệ → `success === true`; một câu 300 ký tự → `success === true`; 11 câu → `false`. `SceneInputSchema` với 3 câu vẫn `false` (không đổi).
- [x] **Step 2: Test job** (`script-job.test.ts`, theo mẫu test "slug lạ / thoại sai mốc" ở dòng ~270): AI trả 1 cảnh `duration: 15`, 4 câu không chồng mốc, câu thứ 2 dài 250 ký tự. Kỳ vọng: `res.scenes === 1`, status `awaiting_review`, scene lưu đúng 2 câu (câu 1 và câu 3), `scriptIssues` chứa `{scene:1, dialogue:1, reason:"TOO_LONG"}` và `{scene:1, dialogue:3, reason:"TOO_MANY"}`.
- [x] **Step 3: Chạy 2 test file** → FAIL.
- [x] **Step 4: Sửa schema** như Interfaces.
- [x] **Step 5: Sửa vòng lọc thoại trong `runScriptJob`:** với mỗi câu, theo thứ tự: `text.length > 200` → issue `TOO_LONG`, bỏ; đã có 2 câu hợp lệ → issue `TOO_MANY`, bỏ; còn lại giữ logic `validateDialogue` hiện có. Câu giữ lại phải qua được `SceneInputSchema` (để người dùng lưu lại được ở editor).
- [x] **Step 6: Sửa prompt.** Mục 4 system prompt: thêm "Mỗi câu thoại tối đa 200 ký tự." Khi `isScript`, `sourceBlock` thêm: "Nếu một đoạn có hơn 2 câu thoại hoặc câu quá dài, TÁCH thành nhiều cảnh liên tiếp (vẫn giữ nguyên chữ), không gộp, không cắt bớt." Test `ai-client.test.ts`: `buildScriptMessages({..., sourceKind:"script"})` có chứa chuỗi `"TÁCH thành nhiều cảnh"`; `sourceKind:"idea"` thì không.
- [x] **Step 7: Editor:** nhánh `issue.dialogue !== undefined` hiện in "do sai mốc giây (reason)". Đổi theo reason: `TOO_LONG` → "Bỏ câu thoại #n vì dài quá 200 ký tự" / "…longer than 200 characters"; `TOO_MANY` → "Bỏ câu thoại #n vì mỗi cảnh tối đa 2 câu" / "…max 2 lines per scene"; reason khác giữ câu cũ.
- [x] **Step 8: Chạy lại test** → PASS.

### Task 3: Lần thử lại gửi đủ schema, có `duration` (lỗi 3)

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/script-job.ts:~131-138` (retryMessages)
- Test: `script-job.test.ts`

- [x] **Step 1: Test:** mock fetch trả lần 1 `"không phải json"`, lần 2 JSON hợp lệ; bắt body của lần gọi thứ 2 (`JSON.parse(mockFetch.mock.calls[1][1].body)`), message cuối có chứa `"duration"` và `"5, 10 hoặc 15"`.
- [x] **Step 2: Chạy** → FAIL.
- [x] **Step 3:** Thêm `"duration": 5 | 10 | 15` vào cấu trúc mẫu trong chuỗi retry, kèm một câu: "duration chỉ được là 5, 10 hoặc 15; tối đa 2 câu thoại mỗi cảnh, mỗi câu ≤ 200 ký tự."
- [x] **Step 4: Chạy** → PASS.

### Task 4: Báo khi tổng thời lượng lệch mục tiêu > 5 giây (lỗi 4)

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/script-job.ts` (type `ScriptIssue`, sau vòng tạo `scenesToCreate`)
- Modify: `personal-workspace/app/src/components/studio/scene-editor.tsx:347-370`
- Test: `script-job.test.ts`

**Interfaces:**
- Produces: `ScriptIssue` thêm `total?: number; target?: number`. Issue tổng có dạng `{ scene: 0, reason: "TOTAL_DURATION", total, target }`.

- [x] **Step 1: Test** (3 ca, video mock có `targetSeconds`):
  - target 60, AI trả 3 cảnh × 10 s → `scriptIssues` chứa `{scene:0, reason:"TOTAL_DURATION", total:30, target:60}`, status vẫn `awaiting_review`.
  - target 35, 3 × 10 s (lệch 5) → không có issue `TOTAL_DURATION`.
  - `targetSeconds: null` → không có issue `TOTAL_DURATION`.
- [x] **Step 2: Chạy** → FAIL.
- [x] **Step 3:** Sau vòng lặp: `total = sum(scenesToCreate.duration)`; nếu `video.targetSeconds` khác null và `Math.abs(total - target) > 5` thì `issues.push(...)`. Không gọi AI lại.
- [x] **Step 4: Editor:** issue có `total !== undefined` thì không in tiền tố "Cảnh n:", in "Tổng thời lượng {formatTargetDuration(total)}, mục tiêu {formatTargetDuration(target)}. Thêm/bớt cảnh hoặc đổi thời lượng cảnh." / "Total length … target …". `formatTargetDuration` import từ `@/modules/studio/duration` (file thuần, không import prisma).
- [x] **Step 5: Chạy** → PASS.

### Task 5: Số cảnh trong lưu ý bị lệch 1 (lỗi 5)

`runScriptJob` lưu `scene: i + 1` (đếm từ 1), nhưng `scene-editor.tsx` lại in `issue.scene + 1`, nên lưu ý của cảnh đầu hiện thành "Cảnh 2". Dữ liệu cũ trong DB cũng đếm từ 1, nên sửa ở UI, không sửa job.

**Files:**
- Modify: `personal-workspace/app/src/components/studio/scene-editor.tsx:~350-352`

- [x] **Step 1:** Đổi `Cảnh ${issue.scene + 1}` / `Scene ${issue.scene + 1}` thành `issue.scene`. Không đổi `script-job.ts` (test hiện có kỳ vọng `scene: 1` cho cảnh đầu, giữ nguyên).
- [x] **Step 2:** Kiểm bằng ảnh chụp ở Task 6: video có lưu ý ở cảnh đầu phải hiện "Cảnh 1".

### Task 6: Kiểm chứng toàn bộ

- [x] `npm run typecheck` → 0 lỗi.
- [x] `npm run lint` → 0 lỗi mới.
- [x] `npm test` → toàn bộ PASS (integration chỉ chạy nếu có `DATABASE_URL_TEST`).
- [x] UI: mở `/youtube/new` và một trang `/youtube/videos/<id>` có scriptIssues bằng Playwright CLI, chụp desktop + mobile (390×844), light + dark, ảnh lưu ngoài git (`../../claude-storage-local/`). Kiểm form báo lỗi khi nhập "8p".
- [x] Viết report: file đã sửa, kết quả từng lệnh, ảnh chụp ở đâu, bài học (orchestrator ghi vào memory.md).

## Ngoài phạm vi (không làm)

- Nâng giới hạn 30 cảnh, chia AI viết theo đợt.
- `response_format` JSON, timeout 120 s cứng, gửi cả thư viện vào prompt.
