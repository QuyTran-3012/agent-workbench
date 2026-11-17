# Bảng prompt kịch bản Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin sửa prompt kịch bản Muse và Philosophy trên web; `/youtube/new` và worker `philo_script` đọc từ bảng DB, thiếu thì dùng hằng số trong code.

**Architecture:** Bảng `studio_script_prompts` (2 key cố định). Một module server đọc/ghi bảng. Hai hàm dựng prompt nhận nội dung prompt qua tham số có giá trị mặc định là hằng số hiện tại. Trang server truyền prompt xuống form bằng props; worker đọc qua `ctx.db`. Trang sửa là một mục admin trên `/youtube/settings`.

**Tech Stack:** Next.js 16, Prisma 7.10.1 (PostgreSQL), Vitest, shadcn.

**Spec:** `docs/superpowers/specs/2026-11-16-script-prompts-table-design.md`

## Global Constraints

- Chạy trong `personal-workspace/app` với Node 22: `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"`.
- Hằng số `SCRIPT_PROMPT_TEMPLATE` (script-prompt.ts) và `SYSTEM` (philosophy/prompt.ts) giữ nguyên nội dung; test so khớp với `docs/youtube-studio/video-script-prompt-en.md` vẫn phải pass.
- Prompt dài tối đa `SCRIPT_PROMPT_MAX_CHARS` (40_000), không rỗng sau `trim()`.
- Mẫu Muse bắt buộc còn đủ 8 chỗ trống: `{{content}}`, `{{input_type}}`, `{{style_and_mood}}`, `{{target_duration}}`, `{{aspect_ratio}}`, `{{output_language}}`, `{{selected_characters}}`, `{{selected_setting}}`.
- Quyền admin kiểm trong server action bằng `isAdmin(await getSessionUser())`, không chỉ ẩn UI.
- Client Component không import module chạm DB; code dùng chung phải thuần (không import `@/server/db`).
- Migration không xóa dữ liệu (`npm run db:migrate -- --name ...`). Test DB `personal_workspace_test` đang lệch migration: test mới dùng db giả, không cần Postgres.

## Review Focus

- Admin lưu mẫu Muse thiếu một chỗ trống → bị từ chối, không ghi DB.
- Admin lưu nội dung rỗng hoặc chỉ khoảng trắng → bị từ chối.
- Dòng trong bảng bị rỗng hoặc thiếu → vẫn dùng hằng số, tạo video không lỗi.
- User thường (không admin) hoặc chưa đăng nhập gọi action → `FORBIDDEN`, không ghi DB.
- Key lạ truyền vào action → `INVALID`, không tạo dòng.

---

## File Structure

- Modify `app/prisma/schema.prisma`: model `StudioScriptPrompt`. Create migration folder qua `db:migrate`.
- Create `app/src/modules/studio/script-prompt-store.ts`: đọc/ghi bảng (thuần theo `db` truyền vào).
- Create `app/src/modules/studio/script-prompt-store.test.ts`.
- Modify `app/src/modules/studio/script-prompt.ts`: thêm `SCRIPT_PROMPT_KEYS`, `validateScriptPrompt`, tham số `template` cho `buildScriptPrompt`.
- Modify `app/src/modules/studio/philosophy/prompt.ts`: export `PHILO_SYSTEM_PROMPT`, tham số `system` cho hai hàm dựng.
- Modify `app/src/modules/studio/philosophy/script-job.ts`: đọc system từ bảng.
- Modify `app/src/app/(app)/youtube/new/page.tsx`, `app/src/components/studio/new-video-form.tsx`: truyền và dùng `prompts`.
- Create `app/src/modules/studio/script-prompt-actions.ts` (+ test), `app/src/components/studio/script-prompt-settings.tsx`; modify `app/src/app/(app)/youtube/settings/page.tsx`.

### Task 1: Bảng, kiểm tra hợp lệ, module đọc/ghi

**Files:**
- Modify: `app/prisma/schema.prisma` (cạnh `StudioAiSettings`)
- Modify: `app/src/modules/studio/script-prompt.ts`
- Create: `app/src/modules/studio/script-prompt-store.ts`, `app/src/modules/studio/script-prompt-store.test.ts`
- Test: `app/src/modules/studio/script-prompt.test.ts` (thêm case)

**Interfaces:**
- Produces trong `script-prompt.ts`:
  - `export const SCRIPT_PROMPT_KEYS = ["muse_script", "philosophy_system"] as const`
  - `export type ScriptPromptKey = (typeof SCRIPT_PROMPT_KEYS)[number]`
  - `export function validateScriptPrompt(key: ScriptPromptKey, content: string): { ok: true } | { ok: false; code: "EMPTY" | "TOO_LONG" | "MISSING_PLACEHOLDER"; missing?: string[] }`
- Produces trong `script-prompt-store.ts`:
  - `export type ScriptPrompts = { muse: string; philoSystem: string }`
  - `export async function getScriptPrompts(db: Pick<PrismaClient, "studioScriptPrompt">): Promise<ScriptPrompts>` — dòng thiếu/rỗng → hằng số (`SCRIPT_PROMPT_TEMPLATE`, `PHILO_SYSTEM_PROMPT` từ Task 2; trong Task 1 import `SYSTEM` bằng cách export nó trước, xem bước 3).
  - `export async function saveScriptPrompt(db: Pick<PrismaClient, "studioScriptPrompt">, key: ScriptPromptKey, content: string, userId: string): Promise<void>` — upsert theo `key`.

- [ ] **Step 1: Test thất bại** trong `script-prompt.test.ts`: `validateScriptPrompt("muse_script", "no placeholders")` → `{ ok: false, code: "MISSING_PLACEHOLDER", missing: [...8 tên] }`; mẫu hằng số → `{ ok: true }`; `"   "` → `EMPTY`; chuỗi dài `SCRIPT_PROMPT_MAX_CHARS + 1` → `TOO_LONG`; `validateScriptPrompt("philosophy_system", "any text")` → `{ ok: true }` (Philosophy không có chỗ trống bắt buộc).
- [ ] **Step 2: Test thất bại** trong `script-prompt-store.test.ts` với db giả (`studioScriptPrompt.findMany` / `upsert` là `vi.fn`): bảng rỗng → `getScriptPrompts` trả đúng hằng số; dòng `muse_script` có nội dung → trả nội dung đó; dòng có `content: "  "` → vẫn trả hằng số; `saveScriptPrompt` gọi `upsert` với `where: { key }`, `create` và `update` chứa `content`, `updatedBy`.
- [ ] **Step 3: Chạy test, xác nhận FAIL.** `npx vitest run src/modules/studio/script-prompt.test.ts src/modules/studio/script-prompt-store.test.ts`
- [ ] **Step 4: Thêm model** `StudioScriptPrompt { key String @id @db.Text; content String @db.Text; updatedBy String? @map("updated_by") @db.Text; updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6); @@map("studio_script_prompts") }`. Chạy `npm run db:migrate -- --name add_studio_script_prompts` rồi `npm run db:generate`.
- [ ] **Step 5: Cài đặt** `validateScriptPrompt` (thứ tự kiểm: rỗng, dài, chỗ trống bằng regex `\{\{(\w+)\}\}` so với danh sách 8 tên) và hai hàm trong store. Trong `philosophy/prompt.ts` chỉ đổi `const SYSTEM` thành `export const PHILO_SYSTEM_PROMPT` và sửa chỗ dùng trong cùng file.
- [ ] **Step 6: Chạy test, xác nhận PASS** (cùng lệnh bước 3) và `npm run typecheck`.
- [ ] **Step 7: Commit** `feat(studio): add script prompts table and store`.

### Task 2: Hai hàm dựng prompt nhận nội dung từ ngoài; nối `/youtube/new` và worker

**Files:**
- Modify: `script-prompt.ts` (`buildScriptPrompt`), `philosophy/prompt.ts`, `philosophy/script-job.ts`, `youtube/new/page.tsx`, `new-video-form.tsx`
- Test: `script-prompt.test.ts`, `philosophy/prompt.test.ts`, `philosophy/script-job.test.ts` (nếu có; xem bước 1)

**Interfaces:**
- Consumes: `getScriptPrompts`, `ScriptPrompts` (Task 1).
- Produces:
  - `buildScriptPrompt(input: ScriptPromptInput, template: string = SCRIPT_PROMPT_TEMPLATE): string`
  - `buildPhiloScriptMessages(input: PhiloPromptInput, system: string = PHILO_SYSTEM_PROMPT): ChatMessage[]`
  - `buildPhiloPromptText(input: PhiloPromptInput, system: string = PHILO_SYSTEM_PROMPT): string`
  - Prop mới `prompts: ScriptPrompts` của `NewVideoForm`.

- [ ] **Step 1: Test thất bại:** `buildScriptPrompt(input, "X {{content}} Y")` trả `"X <content> Y"`; không truyền template → kết quả giống hiện tại; `buildPhiloScriptMessages(base, "CUSTOM SYS")[0].content === "CUSTOM SYS"`; `buildPhiloPromptText(base, "CUSTOM SYS")` bắt đầu bằng `CUSTOM SYS`. Nếu `philosophy/script-job.test.ts` tồn tại, thêm case: bảng có `philosophy_system` → tin nhắn `system` gửi cho AI đúng nội dung đó khi job không có prompt người dùng lưu sẵn.
- [ ] **Step 2: Chạy test, xác nhận FAIL.**
- [ ] **Step 3: Thêm tham số** (mặc định là hằng số) ở hai hàm dựng; `buildPhiloPromptText` truyền `system` xuống `buildPhiloScriptMessages`.
- [ ] **Step 4: Worker:** trong `runPhiloScriptJob`, ở nhánh dùng `buildPhiloScriptMessages` (khi không có `payload.prompt`), lấy `const { philoSystem } = await getScriptPrompts(ctx.db)` rồi truyền làm `system`.
- [ ] **Step 5: Trang và form:** `NewStudioVideoPage` gọi `getScriptPrompts(prisma)` trong `Promise.all` hiện có, truyền `prompts={prompts}`; `NewVideoForm` thêm prop `prompts`, dùng `prompts.muse` làm `template` cho `buildScriptPrompt` và `prompts.philoSystem` làm `system` cho `buildPhiloPromptText` (cập nhật mảng phụ thuộc của hai `useMemo`).
- [ ] **Step 6: Chạy test** các file đã đụng, `new-video-form` test nếu có (thêm `prompts` vào props test), rồi `npm run typecheck`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(studio): read script prompts from table on new video and worker`.

### Task 3: Action và trang sửa cho admin

**Files:**
- Create: `app/src/modules/studio/script-prompt-actions.ts`, `script-prompt-actions.test.ts`, `app/src/components/studio/script-prompt-settings.tsx`
- Modify: `app/src/app/(app)/youtube/settings/page.tsx`

**Interfaces:**
- Consumes: `validateScriptPrompt`, `saveScriptPrompt`, `getScriptPrompts`, `SCRIPT_PROMPT_KEYS` (Task 1).
- Produces:
  - `saveScriptPromptAction(key: string, content: string): Promise<{ ok: true } | { ok: false; code: "FORBIDDEN" | "INVALID" | "EMPTY" | "TOO_LONG" | "MISSING_PLACEHOLDER" }>` (`"use server"`, theo mẫu `voices-actions.ts`).
  - `ScriptPromptSettings({ prompts, isAdmin }: { prompts: ScriptPrompts; isAdmin: boolean })`.

- [ ] **Step 1: Test thất bại** (mock `@/server/session`, `@/server/db`, `next/cache`): không đăng nhập hoặc user thường → `FORBIDDEN` và `upsert` không được gọi; admin + key lạ `"foo"` → `INVALID`; admin + `muse_script` thiếu chỗ trống → `MISSING_PLACEHOLDER`, không gọi `upsert`; admin + mẫu hợp lệ → `{ ok: true }`, `upsert` gọi một lần với `updatedBy` là id admin, và `revalidatePath("/youtube/settings")` + `revalidatePath("/youtube/new")` được gọi.
- [ ] **Step 2: Chạy test, xác nhận FAIL.**
- [ ] **Step 3: Cài đặt action** (thứ tự: `isAdmin(await getSessionUser())` → key hợp lệ → `validateScriptPrompt` → `saveScriptPrompt`).
- [ ] **Step 4: Cài đặt UI:** mỗi prompt một khối (tiêu đề "Muse" / "Philosophy"), `Textarea` với nội dung hiện hành, nút Lưu, nút "Khôi phục mặc định" (điền hằng số vào textarea rồi người dùng bấm Lưu), hiển thị mã lỗi bằng tiếng Việt, đặc biệt liệt kê chỗ trống thiếu. Không phải admin: không render khối này (trang chỉ truyền `isAdmin`, action vẫn tự chặn). Theo `design-system.md`; khai báo hằng số mặc định để nút khôi phục dùng được ở client mà không import DB (hằng số nằm trong module thuần).
- [ ] **Step 5: Gắn vào trang:** `settings/page.tsx` gọi `getScriptPrompts(prisma)` và render `<ScriptPromptSettings prompts={prompts} isAdmin={isAdmin(user)} />` dưới `VoiceSettings`.
- [ ] **Step 6: Chạy test action, `npm run typecheck`.** Expected: PASS.
- [ ] **Step 7: Commit** `feat(studio): admin page to edit script prompts`.

### Task 4: Kiểm tra cuối

- [ ] **Step 1:** `npm run lint`, `npm test`, `npm run build` từ `app/`. Expected: không lỗi mới (test tích hợp bị bỏ qua nếu không có `DATABASE_URL_TEST`; nói rõ trong báo cáo).
- [ ] **Step 2:** Mở `/youtube/settings` bằng admin, lưu một prompt Philosophy ngắn thêm một dòng, vào `/youtube/new` chọn Philosophy và thấy dòng đó trong prompt xem trước; khôi phục mặc định. Ghi lại nếu không chạy được trình duyệt.
- [ ] **Step 3:** `./tools/graphify.ps1 update .` từ `personal-workspace/`.
- [ ] **Step 4:** Thêm một dòng vào `context.md` (bảng Code, `modules/studio`) nếu cần; báo orchestrator cập nhật memory.
