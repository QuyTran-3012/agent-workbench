# Prompt Studio giai đoạn 0 + A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prompt người dùng xem ở New, prompt Rewrite và prompt worker gửi đi là cùng một bản dựng từ DB, cho đúng pipeline; builder cảnh Muse và ảnh Philosophy dùng hết dữ liệu đang có trong schema hiện tại.

**Architecture:** DB (`studio_script_prompts`) là nguồn duy nhất của hai prompt kịch bản. Request sinh scene được đóng băng thành `payload.prompt` tại lúc enqueue (New và Rewrite, cả hai pipeline); worker chỉ dựng lại cho job cũ không có payload, và dựng bằng đúng hàm dùng ở New. Builder cảnh Muse (`prompt.ts`) và ảnh Philosophy (`image-prompt.ts`) là hàm thuần, dùng chung cho preview và worker. Không migration ở giai đoạn này.

**Tech Stack:** Next.js 16, React 19, TypeScript, Prisma 7.10.1 (PostgreSQL), Vitest.

**Spec:** `personal-workspace/docs/plans/studio-scene-prompts-improvement-plan.md` (đọc cùng plan này). Giai đoạn B (lưu prompt đã gửi, nhận diện ảnh cũ theo đầu vào) và C (`transitionMode`) có plan riêng sau khi giai đoạn A được review.

## Global Constraints

- Chạy từ `personal-workspace/app/`, Git Bash: `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"` trước mọi lệnh npm/npx.
- Trong lúc làm: `npx vitest run <file>` cho file đã sửa và `npm run typecheck`. `npm run lint`, `npm test`, `npm run build` chạy một lượt ở Task 11.
- Integration test chỉ chạy với `DATABASE_URL_TEST` (`personal_workspace_test`); không bao giờ rơi về DB dev. Thiếu biến thì ghi rõ test bị skip.
- Không đọc `.env.*`, `D:\claude-storage-local\postgres\superuser.secret`, `tg-bot/tg.env`; không in secret.
- Không migration ở giai đoạn A; không sửa migration đã chạy (`20261116180000_seed_studio_script_prompts`); không reset, không accept-data-loss.
- Repo có nhiều thay đổi chưa commit của phiên khác trong cùng file (`new-video-form.tsx`, `ai-client.ts`, `schema.prisma`...): đọc `git diff <file>` trước khi sửa, giữ nguyên phần của họ.
- Commit chỉ khi người dùng đồng ý, trên nhánh riêng (đang ở `main` thì tạo nhánh trước). Chỉ `git add` đúng file của task, kiểm `git diff --cached --stat` trước khi commit. Message kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Không gọi dịch vụ AI, Muse hay model ảnh thật; test dùng mock. Không upload/publish YouTube.
- Hook hoặc deny rule chặn thì báo người dùng, không lách.
- Subagent khám phá code: chạy `powershell -NoProfile -File tools/graphify.ps1 query "<câu hỏi>"` (từ `personal-workspace/`) trước khi grep; sau khi sửa code chạy `update .` (Task 11).

## Quyết định đã chốt trong plan

| # | Quyết định | Lý do |
|---|---|---|
| D1 | Clip Muse cũ bị báo lỗi thời một lần khi builder đổi (Task 5): chấp nhận, không thêm cơ chế phiên bản builder. Trước khi gửi lại scene lỗi thời phải có xác nhận ghi rõ số clip sẽ tạo lại | Gửi lại chỉ xảy ra khi người dùng bấm; thêm phiên bản builder là thêm cơ chế so sánh thứ hai |
| D2 | Thời lượng Muse: giữ template DB 8–15 (T1 `ac74036`, có chủ đích), schema lưu 5–15. Retry dùng hằng số, không viết số tay | Chưa có bằng chứng adapter nhận tập nào; người dùng xác minh trên Muse ở Task 9 |
| D3 | Title AI không ghi đè `video.name` (tên do người dùng nhập ở New). Style AI chỉ được lưu khi `video.style` rỗng | Cấu hình người dùng ưu tiên (spec P0 dòng 4) |
| D4 | Philosophy: request đóng băng là `payload.prompt` dạng text như preview; worker tách lại thành `[system, user]` theo dấu phân cách `\n\n---\n\n` của `buildPhiloPromptText`, nên role khi chạy khớp role lúc xem | Preview và execution cùng chuỗi và cùng role; không cần trường payload mới |
| D5 | Regex đổi "Khung dọc/ngang" trong `buildImagePrompt` được giữ, cộng thêm một dòng `Frame:` độc lập. Outro dùng cùng quy tắc tỷ lệ (`frameRatio`); lịch sử ảnh outro để giai đoạn B | Regex tránh visual cũ nói ngược khung thật; dòng `Frame:` là chỉ dẫn chính |
| D6 | Xóa `saveScriptPromptAction`, `saveScriptPrompt` và test của chúng; cập nhật DB chỉ qua script Task 10 | Không UI nào gọi; upsert ghi đè không kiểm bản cũ |

## Review Focus

1. Đổi pipeline qua lại nhiều lần sau khi sửa tay: mỗi pipeline giữ đúng bản sửa của nó, không bản nào lọt sang job pipeline kia (Task 1, `resolveSubmitPrompt` test hai chiều).
2. Rewrite với `castOptions` khác cast đang lưu: prompt dựng theo cast mới, không theo cast cũ của video (Task 3, test `castOptions`).
3. Library item bị xóa sau khi video được tạo: id không còn trong thư viện bị bỏ qua, không lỗi, không lấy item của user khác (Task 3, test owner-scope).
4. Continuity chứa dấu `. ` giữa câu: `samePromptIgnoringContinuity` vẫn bỏ đúng cả đoạn (Task 5).
5. Prompt Philosophy người dùng sửa tay xóa mất dấu `---`: worker vẫn chạy với một user message, không lỗi (Task 2, test `philoMessagesFromPromptText`).

---

### Task 0: Đưa backup prompt ra khỏi `public/` và kiểm điều kiện trước

**Files:**
- Move: `personal-workspace/app/public/prompt/muse-script.md`, `philosophy-system.md` → `D:\claude-storage-local\studio-prompts\backup-2026-11-17\`
- Delete: `personal-workspace/app/public/prompt/`

- [ ] **Step 1:** `git status --short -- app/src/modules/studio/script-prompt-store.ts app/src/modules/studio/script-prompt-actions.ts app/src/components/studio/script-prompt-settings.tsx`. Còn `??` thì dừng và hỏi người dùng (việc của phiên khác phải được commit hoặc chốt trước; spec "Thứ tự thực hiện" mục 0).
- [ ] **Step 2:** Tạo thư mục đích, `cp` hai file sang, so `sha256sum` hai bên bằng nhau, rồi xóa `app/public/prompt/`.
- [ ] **Step 3: Verify:** `test ! -e app/public/prompt && echo gone` in `gone`; nếu dev server đang chạy, `curl -s -o /dev/null -w "%{http_code}" http://localhost:3010/prompt/muse-script.md` khác `200`. Không có server thì ghi rõ chỉ kiểm bằng file.
- [ ] **Step 4:** Không có gì để commit (thư mục chưa từng vào git). Ghi đường dẫn backup vào dòng theo dõi của spec.

### Task 1: Draft prompt theo từng pipeline ở New

**Files:**
- Create: `personal-workspace/app/src/components/studio/prompt-drafts.ts`
- Test: `personal-workspace/app/src/components/studio/prompt-drafts.test.ts`
- Modify: `personal-workspace/app/src/components/studio/new-video-form.tsx:103-104,182-183,185-200,248,907-908`

**Interfaces:**
- Produces:
  - `type PromptDraft = { text: string; basis: string }`
  - `type PromptDrafts = Partial<Record<PipelineId, PromptDraft>>`
  - `isDraftStale(draft: PromptDraft | undefined, active: string): boolean`: `true` khi có draft và `draft.basis !== active`.
  - `resolveSubmitPrompt(drafts: PromptDrafts, pipeline: PipelineId, active: string): { ok: true; prompt: string } | { ok: false; code: "STALE" }`

- [ ] **Step 1: Write the failing test**

```ts
const muse = "MUSE AUTO", philo = "PHILO AUTO"
it("không mang bản sửa Muse sang Philosophy", () => {
  const d: PromptDrafts = { ai_muse: { text: "MUSE EDIT", basis: muse } }
  expect(resolveSubmitPrompt(d, "philosophy", philo)).toEqual({ ok: true, prompt: philo })
  expect(resolveSubmitPrompt(d, "ai_muse", muse)).toEqual({ ok: true, prompt: "MUSE EDIT" })
})
it("không mang bản sửa Philosophy sang Muse", () => {
  const d: PromptDrafts = { philosophy: { text: "PHILO EDIT", basis: philo } }
  expect(resolveSubmitPrompt(d, "ai_muse", muse)).toEqual({ ok: true, prompt: muse })
})
it("chặn submit khi bản sửa đã lỗi thời", () => {
  const d: PromptDrafts = { ai_muse: { text: "MUSE EDIT", basis: "OLD AUTO" } }
  expect(resolveSubmitPrompt(d, "ai_muse", muse)).toEqual({ ok: false, code: "STALE" })
  expect(isDraftStale(d.ai_muse, muse)).toBe(true)
})
```

- [ ] **Step 2:** `npx vitest run src/components/studio/prompt-drafts.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Viết hai hàm trong `prompt-drafts.ts`.
- [ ] **Step 4:** Trong form, thay `customPrompt`/`customBasis` bằng `useState<PromptDrafts>({})`. `handleSavePrompt(value)`: `value === null` xóa key của pipeline hiện tại, ngược lại ghi `{ text: value, basis: activePrompt }`. Editor nhận `custom={drafts[pipeline]?.text ?? null}` và `stale={isDraftStale(drafts[pipeline], activePrompt)}`. Submit dùng `resolveSubmitPrompt`; `STALE` thì `setErrorMessage` (vi: "Prompt đã sửa tay không còn khớp form. Hãy giữ bản đã sửa hoặc dựng lại trước khi tạo."; en: "Your edited prompt no longer matches the form. Keep it or rebuild it before creating.") và không gọi action. "Giữ bản đã sửa" trong cảnh báo của editor (nút đang có) gọi `onSave(text)` để cập nhật `basis`. Philosophy luôn gửi `scriptPrompt` (bỏ nhánh `undefined`); kiểm độ dài giữ nguyên.
- [ ] **Step 5:** `npx vitest run src/components/studio/prompt-drafts.test.ts` PASS; `npm run typecheck` PASS.
- [ ] **Step 6: Commit** `feat(studio): keep prompt drafts per pipeline on New`.

### Task 2: Đóng băng request Philosophy tại submit

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/philosophy/prompt.ts` (thêm hàm)
- Modify: `personal-workspace/app/src/modules/studio/video-actions.ts:36,108-118,166-173`
- Modify: `personal-workspace/app/src/modules/studio/philosophy/script-job.ts:50-63`
- Test: `philosophy/prompt.test.ts`, `video-actions.test.ts`, `philosophy/script-job.integration.test.ts`

**Interfaces:**
- Consumes: Task 1 (form luôn gửi `scriptPrompt` cho cả hai pipeline).
- Produces: `philoMessagesFromPromptText(text: string): ChatMessage[]`: tách theo `"\n\n---\n\n"`; đúng 2 phần không rỗng → `[{role:"system",content:a},{role:"user",content:b}]`, ngược lại `[{role:"user",content:text}]`.

- [ ] **Step 1: Write the failing tests**

```ts
// philosophy/prompt.test.ts
it("tách lại đúng role từ bản xem trước", () => {
  const input = { idea: "x", sourceKind: "idea" as const, targetSeconds: null, language: "vi" as const, aspect: "9:16" as const }
  const text = buildPhiloPromptText(input, "SYS")
  expect(philoMessagesFromPromptText(text)).toEqual(buildPhiloScriptMessages(input, "SYS"))
})
it("bản sửa tay mất dấu phân cách thành một user message", () => {
  expect(philoMessagesFromPromptText("chỉ một khối")).toEqual([{ role: "user", content: "chỉ một khối" }])
})
// video-actions.test.ts
it("philosophy luôn đưa prompt vào payload philo_script", async () => {
  await createVideoAction({ ...philoInput, scriptPrompt: "SYS\n\n---\n\nUSER" })
  expect(enqueueJob).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    type: "philo_script", payload: { task: "philo_generate", prompt: "SYS\n\n---\n\nUSER" } }))
})
it("philosophy thiếu scriptPrompt trả INVALID", async () => {
  expect(await createVideoAction({ ...philoInput, scriptPrompt: undefined })).toMatchObject({ ok: false, code: "INVALID" })
})
```

Integration (`philosophy/script-job.integration.test.ts`): job với `payload.prompt = "SYS\n\n---\n\nUSER"` → `fetchImpl` nhận `messages[0]` là `{role:"system",content:"SYS"}`.

- [ ] **Step 2:** Chạy ba file test → các test mới FAIL.
- [ ] **Step 3:** Thêm hàm vào `philosophy/prompt.ts`. `video-actions.ts`: bắt buộc `scriptPrompt` cho cả hai pipeline (cùng kiểm tra rỗng/độ dài hiện có), payload Philosophy luôn có `prompt`; sửa comment L36. Worker Philosophy: có `payload.prompt` thì `philoMessagesFromPromptText(prompt)`, không thì giữ fallback hiện tại (job cũ).
- [ ] **Step 4:** Ba file test PASS (integration skip nếu thiếu `DATABASE_URL_TEST`, ghi lại); `npm run typecheck` PASS.
- [ ] **Step 5: Commit** `fix(studio): freeze philosophy script request at submit`.

### Task 3: Một đường dựng prompt Muse cho New, Rewrite và fallback

**Files:**
- Create: `personal-workspace/app/src/modules/studio/muse-script-request.ts`
- Test: `personal-workspace/app/src/modules/studio/muse-script-request.test.ts`
- Modify: `scene-actions.ts:280-345` (`rewriteScript`), `script-job.ts:4,113-131`
- Delete: `buildScriptMessages` trong `ai-client.ts:292` và `describe("buildScriptMessages")` trong `ai-client.test.ts:285-345`

**Interfaces:**
- Consumes: `getScriptPrompts(db)` (`script-prompt-store.ts:10`), `buildScriptPrompt(input, template)` (`script-prompt.ts`).
- Produces:

```ts
export type MuseRequestVideo = Pick<StudioVideo,
  "userId" | "idea" | "sourceKind" | "style" | "targetSeconds" | "aspect" | "language" | "characterIds" | "settingIds">
export async function buildMuseScriptPromptForVideo(
  db: Pick<PrismaClient, "studioLibraryItem" | "studioScriptPrompt">,
  video: MuseRequestVideo,
): Promise<string>
```

Lấy library item theo `userId` + `id in characterIds/settingIds` (đúng `kind`), giữ thứ tự id đã lưu, bỏ id không còn; map sang `{ slug, name, description }`; `sourceKind`/`aspect`/`language` chuẩn hóa như `philosophy/script-job.ts:58-61`.

- [ ] **Step 1: Write the failing tests**

```ts
it("dựng giống hệt bản New với cùng đầu vào", async () => {
  const p = await buildMuseScriptPromptForVideo(db, video)
  expect(p).toBe(buildScriptPrompt({ content: video.idea, sourceKind: "idea", style: video.style, targetSeconds: 30,
    aspect: "9:16", language: "vi", characters: [mai], settings: [beach] }, DB_TEMPLATE))
})
it("chỉ lấy item của đúng user và bỏ id đã xóa", async () => {
  // findMany được gọi với where.userId = video.userId; id "gone" không có trong kết quả, prompt không chứa "gone"
})
// scene-actions.test.ts
it("rewriteScript đưa prompt DB theo castOptions vào payload", async () => {
  await rewriteScript("v1", { characterIds: ["c2"] })
  expect(enqueueJob).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    payload: { prompt: expect.stringContaining("c2-slug") } }))
})
// script-job.test.ts
it("job không có payload.prompt dựng bằng prompt DB và lưu continuity", async () => {
  // mock getScriptPrompts trả template có {{...}} đầy đủ; tin nhắn gửi AI là một user message bằng buildMuseScriptPromptForVideo;
  // AI trả scene có continuity "tay cầm cốc" → studioScene.create nhận continuity "tay cầm cốc"
})
```

- [ ] **Step 2:** Chạy `muse-script-request.test.ts`, `scene-actions.test.ts`, `script-job.test.ts` → test mới FAIL.
- [ ] **Step 3:** Viết helper. `rewriteScript`: dựng prompt từ `{ ...video, characterIds: castOptions?.characterIds ?? video.characterIds, settingIds: castOptions?.settingIds ?? video.settingIds }`, prompt vượt `SCRIPT_PROMPT_MAX_CHARS` thì trả `{ ok: false, code: "INVALID" }` (thêm vào union `RewriteScriptResult` nếu chưa có), đưa `payload: { prompt }` vào `enqueueJob`. `script-job.ts`: bỏ `studioLibraryItem.findMany` toàn thư viện; thiếu `payload.prompt` thì `[{ role: "user", content: await buildMuseScriptPromptForVideo(ctx.db, video) }]`; retry luôn dùng câu tiếng Anh (bỏ nhánh tiếng Việt). Xóa `buildScriptMessages` và test của nó.
- [ ] **Step 4:** Ba file test + `ai-client.test.ts` PASS; `clips.integration.test.ts` (guard `HAS_CLIPS`) PASS hoặc skip có ghi chú; `npm run typecheck` PASS.
- [ ] **Step 5: Commit** `fix(studio): build muse rewrite and fallback prompts from DB`.

### Task 4: Lưu style hiệu lực của Muse

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/script-job.ts` (transaction cập nhật video)
- Test: `script-job.test.ts`

**Interfaces:**
- Consumes: `AiScript.style?: string` (≤1000, `script-schema.ts:137`).
- Produces: sau job, `video.style` = style người dùng nếu khác rỗng; ngược lại style AI đã trim nếu có. `video.name` không đổi (D3).

- [ ] **Step 1: Write the failing tests**

```ts
it("video.style rỗng thì lưu style AI", async () => {
  // video.style "" ; AI trả style "  soft watercolor  " → studioVideo.update data.style === "soft watercolor"
})
it("video.style có sẵn thì giữ nguyên, không đổi name", async () => {
  // video.style "anime"; AI trả style "noir", title "X" → data không có key style, không có key name
})
```

- [ ] **Step 2:** `npx vitest run src/modules/studio/script-job.test.ts` → FAIL.
- [ ] **Step 3:** Trong cùng `update` có guard `executionToken`, thêm `style` khi điều kiện trên đúng.
- [ ] **Step 4:** Test PASS; typecheck PASS.
- [ ] **Step 5: Commit** `fix(studio): keep AI style when the video has none`.

### Task 5: Builder cảnh Muse dùng mốc thoại và trạng thái cuối

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/prompt.ts`
- Modify (truyền `continuity`): mọi caller của `buildScenePrompt`: `components/studio/scene-card.tsx`, `modules/studio/clip-actions.ts`, `muse/clips-job.ts`, `snapshot.ts`, `videos.ts` (`grep -rn "buildScenePrompt(" src`)
- Modify: nơi gửi lại scene lỗi thời (tìm bằng `graphify query "send stale muse scenes to clips job"`, bắt đầu từ caller của `samePromptIgnoringContinuity` ở `clips.ts:29`)
- Test: `prompt.test.ts`

**Interfaces:**
- Produces: `BuildScenePromptInput.continuity?: string | null` (continuity của chính cảnh này = trạng thái cuối). Thứ tự phần: action → Character → Setting → `Continuity from previous scene:` → `Dialogue in …` → `End state of this scene:` → `Style:` → khung → `Requirement:`.
- Chuỗi cố định:
  - Thoại: `${speaker} says "${text}" from ${start}s to ${end}s`
  - noVoice: `No narration or spoken voice; keep only natural ambient sound that fits the scene`
  - Trạng thái cuối: `End state of this scene: ${continuity}`

- [ ] **Step 1: Write the failing tests**

```ts
it("ghi mốc start/end cho từng câu thoại", () => {
  expect(buildScenePrompt({ ...base, dialogue: [{ speaker: "Mai", text: "Xin chào", start: 0, end: 2.5 }] }))
    .toContain('Mai says "Xin chào" from 0s to 2.5s')
})
it("noVoice không còn ví dụ tiếng sóng", () => {
  const p = buildScenePrompt({ ...base, noVoice: true })
  expect(p).toContain("keep only natural ambient sound that fits the scene")
  expect(p).not.toContain("waves")
})
it("continuity của cảnh là trạng thái cuối, đứng sau thoại", () => {
  const p = buildScenePrompt({ ...base, continuity: "cốc đặt trên bàn" })
  expect(p).toContain("End state of this scene: cốc đặt trên bàn.")
})
it("bỏ continuity cảnh trước kể cả khi có '. ' bên trong", () => {
  const a = buildScenePrompt({ ...base, previousContinuity: "Tay phải cầm cốc. Áo đỏ", continuity: "x" })
  const b = buildScenePrompt({ ...base, previousContinuity: "Khác hẳn", continuity: "x" })
  expect(samePromptIgnoringContinuity(a, b)).toBe(true)
})
it("đổi trạng thái cuối hoặc mốc thoại là prompt khác", () => {
  expect(samePromptIgnoringContinuity(buildScenePrompt({ ...base, continuity: "a" }), buildScenePrompt({ ...base, continuity: "b" }))).toBe(false)
})
```

- [ ] **Step 2:** `npx vitest run src/modules/studio/prompt.test.ts` → FAIL.
- [ ] **Step 3:** Sửa builder; lookahead regex thêm `End state of this scene: `. Cập nhật từng caller truyền `continuity: scene.continuity`. Thêm xác nhận trước khi gửi lại scene lỗi thời: hiện số clip sẽ tạo lại trên tài khoản Muse, dùng dialog/component song ngữ đang có ở màn đó (D1).
- [ ] **Step 4:** `prompt.test.ts`, `snapshot.test.ts` và test của các caller đã sửa PASS; typecheck PASS.
- [ ] **Step 5:** Thêm vào `personal-workspace/memory.md` (mục 2026-11-17): đổi cấu trúc `buildScenePrompt` làm mọi clip Muse cũ báo lỗi thời một lần; regex `samePromptIgnoringContinuity` phải sửa cùng builder.
- [ ] **Step 6: Commit** `feat(studio): add dialogue timing and end state to muse scene prompt`.

### Task 6: Prompt ảnh Philosophy: composition, khung, thứ tự ưu tiên

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/philosophy/image-prompt.ts`, `styles.ts:3-30`, `image-job.ts:24-33,57`
- Test: `philosophy/image-prompt.test.ts`, `philosophy/image-job.test.ts`

**Interfaces:**
- Produces: `PromptStyle.composition?: string | null`; `StyleView.composition: string | null` (đọc cột `composition`). Thứ tự phần trong `buildImagePrompt`: visual (regex D5 giữ) → `Frame:` → `Priority:` → `Style:` → `Lighting:` → `Composition:` → `Avoid:` → hậu tố hiện có.
- Chuỗi cố định:
  - Tràn màn hình (`ratio === aspect`): `Frame: ${en} ${aspect}, fill the whole frame.`
  - Framed: `Frame: ${en} ${aspect} image; keep the main subject inside the central ${ratio} area, which is the part shown in the video.`
  - `Priority: follow the scene description, including its lighting, first; use the style below only for look, palette and texture.`

- [ ] **Step 1: Write the failing tests**

```ts
it("luôn có dòng Frame cho tràn màn hình và framed", () => {
  expect(buildImagePrompt("x", null, "16:9")).toContain("Frame: horizontal 16:9, fill the whole frame.")
  expect(buildImagePrompt("x", null, "9:16", "45:64")).toContain("central 45:64 area")
})
it("ghép composition và đặt Priority trước Style", () => {
  const p = buildImagePrompt("x", { masterPrompt: "m", composition: "rule of thirds" }, "9:16")
  expect(p).toContain("Composition: rule of thirds")
  expect(p.indexOf("Priority:")).toBeLessThan(p.indexOf("Style:"))
})
// image-job.test.ts
it("ảnh outro dùng frameRatio theo layout", async () => {
  // video layout "framed", aspect "9:16" → prompt outro chứa "central 45:64 area"
})
```

- [ ] **Step 2:** Chạy hai file → FAIL.
- [ ] **Step 3:** Sửa builder, thêm `composition` vào `StyleView`/`listStylePresets`, outro nhận `layout` và gọi `frameRatio(video.layout, aspect)`. Preview `philo-scene-card.tsx:406` tự nhận nhờ `StyleView`.
- [ ] **Step 4:** `image-prompt.test.ts` (cả test cũ), `image-job.test.ts` PASS; typecheck PASS.
- [ ] **Step 5: Commit** `feat(studio): add frame, priority and composition to philosophy image prompt`.

### Task 7: DB là nguồn duy nhất; bỏ action lưu không dùng

**Files:**
- Modify: `script-prompt.ts` (`buildScriptPrompt`), `philosophy/prompt.ts` (`buildPhiloScriptMessages`, `buildPhiloPromptText`), `script-prompt-store.ts`
- Delete: `script-prompt-actions.ts`, `script-prompt-actions.test.ts`; `saveScriptPrompt` và test của nó trong `script-prompt-store.test.ts`
- Test: các test đang gọi hai builder không truyền template

**Interfaces:**
- Produces: `buildScriptPrompt(input: ScriptPromptInput, template: string)`, `buildPhiloScriptMessages(input: PhiloPromptInput, system: string)`, `buildPhiloPromptText(input, system: string)`: tham số bắt buộc. `SCRIPT_PROMPT_TEMPLATE`, `PHILO_SYSTEM_PROMPT` giữ export cho test và `validateScriptPrompt`.

- [ ] **Step 1:** Bỏ giá trị mặc định; `npm run typecheck` liệt kê mọi caller thiếu tham số.
- [ ] **Step 2:** Code production phải truyền prompt từ `getScriptPrompts`; test truyền hằng số rõ ràng. `grep -rn "saveScriptPrompt" src` sau khi xóa không còn kết quả.
- [ ] **Step 3:** `npx vitest run src/modules/studio/script-prompt.test.ts src/modules/studio/script-prompt-store.test.ts src/modules/studio/philosophy/prompt.test.ts` PASS; typecheck PASS.
- [ ] **Step 4: Commit** `refactor(studio): require DB prompts and drop unused save action`.

### Task 8: Nhãn editor theo pipeline

**Files:**
- Modify: `personal-workspace/app/src/components/studio/script-prompt-editor.tsx:18-30,68-84`, `new-video-form.tsx:907`

**Interfaces:**
- Produces: `ScriptPromptEditorProps.pipeline: PipelineId`.
- Chuỗi cố định:
  - Muse mô tả: vi "Tự dựng từ form, nhân vật và bối cảnh đã chọn. Bạn có thể xem và sửa trước khi tạo." / en "Built from the form and the selected characters and setting. You can review and edit it before creating."
  - Philosophy mô tả: vi "Tự dựng từ ý tưởng, ngôn ngữ và tỷ lệ khung. Phong cách ảnh chọn sau ở trang chi tiết." / en "Built from the idea, language and aspect ratio. The image style is chosen later on the detail page."
  - Muse ngôn ngữ: giữ câu hiện có.
  - Philosophy ngôn ngữ: vi "Khóa JSON luôn là tiếng Anh; lời kể và trích dẫn theo ngôn ngữ đã chọn; mô tả hình ảnh viết để gửi model ảnh." / en "JSON keys are always English; narration and quotes follow the selected language; visuals are written for the image model."

- [ ] **Step 1:** Trước khi viết câu Philosophy ngôn ngữ, đọc quy tắc ngôn ngữ của `visual` trong `PHILO_SYSTEM_PROMPT` và dòng DB (qua `getScriptPrompts` trong một test hoặc trang Settings); câu trên phải khớp prompt thật, không khớp thì sửa câu.
- [ ] **Step 2:** Thêm prop, chọn chuỗi theo `pipeline`; form truyền `pipeline={pipeline}`.
- [ ] **Step 3:** `npm run typecheck` PASS; `npx vitest run src/components/studio/philosophy/philo-video-detail.test.tsx` PASS (không vỡ test component lân cận).
- [ ] **Step 4: Commit** `fix(studio): pipeline-specific prompt editor copy`.

### Task 9: Thống nhất thời lượng Muse

**Files:**
- Modify: `script-schema.ts` (thêm hằng số), `script-job.ts` (câu retry), `personal-workspace/memory.md:16`

**Interfaces:**
- Produces: `MUSE_PROMPT_SECONDS_MIN = 8` trong `script-schema.ts`, cạnh `SCENE_SECONDS_MIN/MAX`.

- [ ] **Step 1:** Hỏi người dùng xác minh trên Muse: ô thời lượng nhận số giây bất kỳ 8–15 hay chỉ 5/10/15. Chưa có câu trả lời thì làm Step 2 với 8–15 (D2) và để memory.md nguyên, ghi "chưa xác minh" vào dòng theo dõi của spec.
- [ ] **Step 2: Write the failing test** (`script-job.test.ts`): tin nhắn retry chứa `` `from ${MUSE_PROMPT_SECONDS_MIN} to ${SCENE_SECONDS_MAX}` ``.
- [ ] **Step 3:** Câu retry dựng từ hằng số. Nếu người dùng xác nhận, sửa `memory.md:16` theo kết quả.
- [ ] **Step 4:** Test PASS; typecheck PASS.
- [ ] **Step 5: Commit** `fix(studio): derive muse retry duration from constants`.

### Task 10: Prompt gốc mới và script cập nhật DB

**Files:**
- Create: `personal-workspace/app/scripts/studio-prompts/muse-script.md`, `philosophy-system.md` (nội dung mới)
- Create: `personal-workspace/app/scripts/update-script-prompts.ts`, `update-script-prompts.test.ts`
- Modify: `personal-workspace/app/package.json` (script `studio:prompts:update`)

**Interfaces:**
- Consumes: `validateScriptPrompt`, `SCRIPT_PROMPT_KEYS`, `MUSE_REQUIRED_PLACEHOLDERS` (`script-prompt.ts`).
- Produces: `updateScriptPrompt(db, key: ScriptPromptKey, expectedOld: string, next: string): Promise<"updated" | "unchanged" | "conflict">`. CLI: `npm run studio:prompts:update -- --backup-dir <dir> [--apply]`; không có `--apply` chỉ in diff tóm tắt (số dòng) và kết quả dự kiến.

Nội dung mới chỉ dùng trường schema hiện có (không `transitionMode`) và phủ các ý ở spec mục 1:
- `muse_script`: cố định nhận diện, cho phép diễn xuất; một hành động chính và một thiết lập máy quay mỗi clip; đầu cảnh nối từ continuity cảnh trước, `continuity` là trạng thái cuối; thoại có `start`/`end` khớp thời gian đọc; thời lượng số nguyên 8–15; `idea` tự có hook và kết, `script` giữ nguyên nội dung, thứ tự, ngôn ngữ, tên người nói, chia cảnh thay vì cắt lời; tự kiểm trong schema.
- `philosophy_system`: một thông điệp; hook gần gũi; `visual` tự đủ thông tin và lặp mô tả nhận diện khi nhân vật xuất hiện lại; hình bổ sung lời kể; theo tỷ lệ được truyền; không bịa nguồn trích dẫn hay nhạc; 4–12 scene.

- [ ] **Step 1: Write the failing tests**

```ts
it("ghi khi DB đúng bản cũ", async () => {
  expect(await updateScriptPrompt(tx, "muse_script", OLD, NEW)).toBe("updated")
})
it("không ghi khi admin đã đổi bản trong DB", async () => {
  // DB content "ADMIN EDIT" → "conflict", update không được gọi
})
it("bản mới qua validateScriptPrompt", () => {
  expect(validateScriptPrompt("muse_script", readFileSync(MUSE_NEW, "utf8"))).toEqual({ ok: true })
})
```

- [ ] **Step 2:** `npx vitest run scripts/update-script-prompts.test.ts` → FAIL.
- [ ] **Step 3:** Viết hàm: đọc và cập nhật trong `prisma.$transaction`, so `content` với `expectedOld`; bằng `next` → `unchanged`. CLI đọc bản cũ từ `--backup-dir` (thư mục Task 0, ngoài git), `import "dotenv/config"` ở dòng đầu (memory.md 2026-11-10). Soạn hai file nội dung mới.
- [ ] **Step 4:** Test PASS; typecheck PASS. Chạy dry-run trên DB dev và cho người dùng xem diff. `--apply` chỉ chạy khi người dùng đồng ý.
- [ ] **Step 5: Commit** `feat(studio): improved script prompts and guarded DB update script`.

### Task 11: Gate cuối

- [ ] **Step 1:** Từ `app/`: `npm run lint`, `npm test`, `npm run build` (dev đang chạy thì `NEXT_BUILD_DIR` riêng, memory.md 2026-11-15). Ghi số test pass/skip, nêu rõ integration bị skip nếu thiếu `DATABASE_URL_TEST`.
- [ ] **Step 2:** Từ `personal-workspace/`: `powershell -NoProfile -File tools/graphify.ps1 update .`.
- [ ] **Step 3:** Kiểm tay trên dev (cổng 3010, mock hoặc không gửi Muse): New → sửa prompt Muse → đổi sang Philosophy → tạo; job `philo_script` không chứa prompt Muse. Detail Muse: badge lỗi thời và dialog xác nhận hiện đúng số clip.
- [ ] **Step 4:** Tick các mục giai đoạn A trong spec (chỉ mục đã thật sự xong), cập nhật bảng "Theo dõi"; ghi rõ mục chưa kiểm (render Muse thật, chất lượng ảnh thật).
