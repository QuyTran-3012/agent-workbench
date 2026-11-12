# YouTube Studio – Muse, phần 1: cấu hình, thư viện, kịch bản AI, duyệt cảnh

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Từ web, người dùng lưu API key AI, có thư viện nhân vật/bối cảnh (nhập từ lab), tạo video AI / Muse, cho AI viết kịch bản trong worker nền rồi duyệt và sửa từng cảnh, thấy đúng prompt sẽ gửi Muse.

**Architecture:** Mọi thứ nằm trong `personal-workspace/app`. Module nghiệp vụ `src/modules/studio/`; trang dưới `src/app/(app)/youtube/`. Worker là một tiến trình Node/TypeScript (`worker/`, chạy bằng `tsx`) dùng chung Prisma client và code module với web. Web chỉ ghi job vào bảng `studio_jobs`, worker nhận job nguyên tử bằng `FOR UPDATE SKIP LOCKED`.

**Tech Stack:** Next.js 16, React 19, Prisma 7.10.1 + PostgreSQL 17, zod 4.6.7, Node `crypto` (AES-256-GCM), Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-09-youtube-studio-muse-pipeline-design.md`

## Ba plan và thứ tự

Spec quá lớn cho một plan, nên chia thành ba plan. Mỗi plan để lại phần mềm chạy được, plan sau dựa trên interface của plan trước:

1. **Plan này:** cài đặt AI, thư viện, video, hàng đợi job + worker, AI viết kịch bản, màn hình duyệt (mục 5.1, 5.2 trừ phần Muse, 6, 7, 9 phần hàng đợi của spec).
2. **Phần 2, Muse:** tài khoản Muse (đăng nhập, kiểm tra, xóa, mặc định, khóa profile), hai làn worker, job `muse_clips` (xoay tài khoản, "Delivery not confirmed", "cần sửa", hướng khung), phiên bản clip, route clip có HTTP Range, nút "Gửi Muse" (mục 5.3, 9.1).
3. **Phần 3, ghép và render:** composition chung, Remotion Player, 6 thao tác, phụ đề từ thoại, nhạc nền, revision, job `render`, tab "Video đã render", tải về (mục 8, 9.2).

Plan 2 và 3 được viết sau khi plan này xong, vì chúng dựa trên tên bảng và hàm mà plan này tạo ra.

## Global Constraints

- Node 22 (`export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"` trong Bash), chạy lệnh trong `personal-workspace/app`.
- Phiên bản cố định: Prisma 7.10.1, zod `4.6.7` (exact, đã có sẵn trong lockfile qua better-auth).
- Không tạo `index.ts` gom export. Kiểm quyền ở server page/action: module `youtube` qua `canAccess` + `getEnabledModules`.
- Dữ liệu Studio của mỗi người chỉ người đó thấy: mọi truy vấn lọc theo `userId` của phiên.
- API key: mã hóa AES-256-GCM bằng biến môi trường `STUDIO_SECRET_KEY` (32 byte, base64), **không** dùng `BETTER_AUTH_SECRET`. Web chỉ hiện 4 ký tự cuối. Chỉ worker giải mã. Không trả key qua API, không ghi vào log, job payload hay lỗi.
- File nặng ở ngoài Git: `STUDIO_STORAGE_DIR`, mặc định `path.resolve(<thư mục app>, "../../../claude-storage-local")`. Database chỉ giữ asset ID, không lộ đường dẫn ra web.
- Ảnh upload: png/jpeg/webp, tối đa 5 MB, kiểm cả magic bytes.
- Tên file/thư mục tiếng Anh kebab-case. Chuỗi UI qua `src/lib/i18n.ts` (vi + en).
- Lab `youtube-channel/` chỉ đọc: chép, không import chéo, không sửa.
- Integration test chạy trên `personal_workspace_test` theo mẫu `src/modules/access/promote.test.ts` (`describe.skipIf(!DATABASE_URL_TEST)` + kiểm pathname).
- Không có ô nhập lệnh shell, filter FFmpeg hay đường dẫn trên web.

## Review Focus

1. **Người dùng B đoán ID của người dùng A** (video, cảnh, asset, mục thư viện): mọi action và route trả "không tìm thấy", không đọc hay ghi gì. Test ở Task 11.
2. **AI trả JSON bọc trong ```json ... ``` hoặc thêm chữ trước/sau:** parser lấy được khối JSON đầu tiên. Nếu vẫn sai schema thì thử lại 1 lần, rồi báo lỗi và không lưu cảnh nào. Test ở Task 8.
3. **Hai lần tạo video cùng lúc** (bấm hai lần): không trùng `index`, cả hai thành công với `video-muse-ai-N` và `-N+1`. Test ở Task 6.
4. **Worker chết giữa job:** job đang `running` có heartbeat quá 2 phút thì bị trả về `queued` khi worker khởi động hoặc quét định kỳ; `attempts` vượt 3 thì `failed`. Không chạy trùng. Test ở Task 5.
5. **Mốc thoại người dùng gõ sai** (bắt đầu = kết thúc, chồng câu, > 10 giây, rỗng): server từ chối lưu cảnh và chỉ ra câu sai, không chỉ dựa vào kiểm tra phía client. Test ở Task 7.

---

## Cấu trúc file

```
personal-workspace/app/
  prisma/schema.prisma                        (sửa: thêm model Studio*)
  prisma/migrations/<ts>_studio_part1/         (mới)
  src/modules/studio/
    storage.ts            đường dẫn kho ngoài Git, ghi/đọc asset
    secret.ts             mã hóa/giải mã API key
    access.ts             requireStudioUser()
    ai-settings.ts        đọc/ghi cài đặt AI (server)
    ai-settings-actions.ts
    assets.ts             kiểm tra ảnh upload, lưu asset
    library.ts            CRUD thư viện
    library-actions.ts
    script-schema.ts      zod schema cảnh, thoại, kết quả AI
    prompt.ts             ghép prompt cuối (port từ muse_video.py)
    videos.ts             tạo video, đọc video + cảnh
    video-actions.ts
    jobs.ts               enqueue, claim, heartbeat, finish, requeueStale, cancel
    ai-client.ts          gọi chat/completions, models
    script-job.ts         xử lý job ai_script, ai_check
  worker/main.ts          vòng lặp worker (làn chính)
  scripts/import-muse-library.ts
  src/app/(app)/youtube/
    page.tsx                       danh sách video + nút tạo
    new/page.tsx                   chọn pipeline + form thông tin
    settings/page.tsx              cài đặt AI + mặc định
    library/page.tsx               thư viện
    videos/[id]/page.tsx           trạng thái + duyệt cảnh
  src/app/api/studio/assets/[id]/route.ts
  src/components/studio/           form/client components
```

---

### Task 1: Schema, kho file, biến môi trường

**Files:**
- Modify: `prisma/schema.prisma`, `package.json` (thêm `zod@4.6.7`, script `"worker": "tsx worker/main.ts"`), `.env.example` (thêm `STUDIO_SECRET_KEY=`, `STUDIO_STORAGE_DIR=`, có comment cách tạo key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)
- Create: `prisma/migrations/<ts>_studio_part1/migration.sql` (sinh bằng `npm run db:migrate -- --name studio_part1`), `src/modules/studio/storage.ts`, `src/modules/studio/storage.test.ts`

**Interfaces:**
- Produces (Prisma, tên bảng snake_case qua `@@map`, cột `@map` như schema hiện có, mọi FK tới `User` có `onDelete: Cascade`):
  - `StudioAiSettings` (`studio_ai_settings`): `userId` PK, `baseUrl String`, `model String`, `apiKeyEnc String?`, `apiKeyLast4 String?`, `defaultLanguage String @default("vi")`, `clipTimeoutSec Int @default(180)`, `updatedAt`.
  - `StudioAsset` (`studio_assets`): `id` uuid, `userId`, `kind String` ("image"), `mime String`, `size Int`, `createdAt`.
  - `StudioLibraryItem` (`studio_library_items`): `id` uuid, `userId`, `kind String` ("character" | "setting"), `slug String`, `name String`, `description String`, `imageAssetId String?` (FK `StudioAsset`, `onDelete: SetNull`), timestamps; `@@unique([userId, kind, slug])`.
  - `StudioVideo` (`studio_videos`): `id` uuid, `userId`, `index Int`, `name String`, `pipeline String` ("ai_muse"), `idea String`, `style String`, `aspect String` ("16:9" | "9:16"), `language String` ("vi" | "en"), `museAccountId String?` (FK thêm ở plan 2), `status String @default("draft")`, `scriptIssues Json?` (id lạ AI dùng), timestamps; `@@unique([userId, index])`.
  - `StudioScene` (`studio_scenes`): `id` uuid, `videoId` (Cascade), `position Int`, `action String`, `characterIds String[]` (id `StudioLibraryItem`), `settingId String?`, `dialogue Json` (mảng `DialogueLine`, Task 7), `needsFix Boolean @default(false)`, timestamps; `@@index([videoId, position])`.
  - `StudioJob` (`studio_jobs`): `id` uuid, `userId`, `videoId String?` (Cascade), `type String`, `lane String` ("main" | "login"), `status String @default("queued")` ("queued" | "running" | "succeeded" | "failed" | "cancelled"), `payload Json @default("{}")`, `result Json?`, `log Json @default("[]")` (mảng `{ at: string, msg: string }`), `error String?`, `attempts Int @default(0)`, `cancelRequested Boolean @default(false)`, `heartbeatAt DateTime?`, `startedAt DateTime?`, `finishedAt DateTime?`, `createdAt`; `@@index([lane, status, createdAt])`.
- Produces (`storage.ts`): `storageRoot(): string`, `assetPath(userId: string, assetId: string): string` → `<root>/studio/<userId>/library/<assetId>`. Hàm từ chối `userId`/`assetId` không khớp `^[A-Za-z0-9_-]+$` (throw `INVALID_ID`).

- [ ] **Step 1: Viết test `storage.test.ts`**: `assetPath("u1","a1")` kết thúc bằng `studio/u1/library/a1` (so sánh sau khi chuẩn hóa `\` thành `/`). `assetPath("../x","a1")` và `assetPath("u1","a/../b")` throw `INVALID_ID`. Khi đặt `process.env.STUDIO_STORAGE_DIR = "D:/tmp-x"` thì `storageRoot()` trả đúng giá trị đó.
- [ ] **Step 2: Chạy `npx vitest run src/modules/studio/storage.test.ts`**, kỳ vọng FAIL (module chưa có).
- [ ] **Step 3: Thêm các model vào schema, chạy `npm run db:migrate -- --name studio_part1`, cài `npm i -E zod@4.6.7`, viết `storage.ts`.** `storageRoot()` đọc env mỗi lần gọi (để test đổi được).
- [ ] **Step 4: Chạy `npx vitest run src/modules/studio/storage.test.ts && npm run typecheck`**, kỳ vọng PASS. Áp migration vào DB test: `DATABASE_URL=$DATABASE_URL_TEST npm run db:deploy`.
- [ ] **Step 5: Commit** `feat(studio): add studio schema and storage paths`.

### Task 2: Mã hóa API key

**Files:**
- Create: `src/modules/studio/secret.ts`, `src/modules/studio/secret.test.ts`

**Interfaces:**
- Produces: `encryptSecret(plain: string): string` (định dạng `v1:<iv b64>:<tag b64>:<data b64>`), `decryptSecret(enc: string): string`, `last4(plain: string): string`. Thiếu hoặc sai độ dài `STUDIO_SECRET_KEY` thì throw `STUDIO_SECRET_KEY_MISSING` (thông báo không chứa giá trị).

- [ ] **Step 1: Viết test**: mã hóa rồi giải mã ra lại đúng chuỗi; hai lần mã hóa cùng chuỗi cho kết quả khác nhau (IV ngẫu nhiên); chuỗi mã hóa không chứa bản rõ; sửa một ký tự trong phần data thì `decryptSecret` throw; thiếu env thì throw `STUDIO_SECRET_KEY_MISSING`; `last4("sk-abcd1234")` = `"1234"`.
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết `secret.ts`** bằng `createCipheriv("aes-256-gcm")`, IV 12 byte.
- [ ] **Step 4: Chạy test**, kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat(studio): encrypt AI API keys`.

### Task 3: Quyền Studio, cài đặt AI (không có nút kiểm tra kết nối)

**Files:**
- Create: `src/modules/studio/access.ts`, `src/modules/studio/ai-settings.ts`, `src/modules/studio/ai-settings-actions.ts`, `src/modules/studio/ai-settings-actions.test.ts`, `src/app/(app)/youtube/settings/page.tsx`, `src/components/studio/ai-settings-form.tsx`
- Modify: `src/lib/i18n.ts` (nhóm khóa `studio`), `src/app/(app)/[module]/page.tsx` không cần sửa (thư mục tĩnh `youtube/` được ưu tiên hơn `[module]`), nhưng kiểm tra lại rằng `/youtube` không còn rơi vào Placeholder.

**Interfaces:**
- Produces: `getStudioUser(): Promise<SessionUser | null>` (phiên hợp lệ + `canAccess(..., "youtube")`), `requireStudioUser(): Promise<SessionUser>` (gọi `notFound()` khi không có quyền, `redirect("/sign-in")` khi chưa đăng nhập).
- Produces: `getAiSettingsView(userId): Promise<{ baseUrl: string; model: string; keyLast4: string | null; defaultLanguage: "vi" | "en"; clipTimeoutSec: number }>`. Mặc định khi chưa có bản ghi: `baseUrl "https://api.shopaikey.com/v1"`, `model "gpt-5"`, `defaultLanguage "vi"`, `clipTimeoutSec 180`.
- Produces: `saveAiSettings(input: { baseUrl: string; model: string; apiKey?: string; defaultLanguage: string; clipTimeoutSec: number }): Promise<{ ok: true } | { ok: false; code: "FORBIDDEN" | "INVALID" }>`. `apiKey` rỗng hoặc bỏ trống thì giữ key cũ. `baseUrl` phải là `https:` (cho phép `http://localhost`/`127.0.0.1`), bỏ `/` cuối. `clipTimeoutSec` từ 60 đến 900. Action không bao giờ trả key.
- Produces: `getAiCredentials(userId): Promise<{ baseUrl: string; model: string; apiKey: string } | null>` trong `ai-settings.ts`, chỉ worker được gọi (comment ghi rõ). Đầu file có `import "server-only"` thì worker không import được, nên file này **không** import `server-only`. Thay vào đó, action và page không import hàm này (Task 11 có test grep để chặn).

- [ ] **Step 1: Viết test action** (mock `getStudioUser` và `prisma` theo mẫu `admin-actions.test.ts`): chưa có quyền thì `FORBIDDEN` và không ghi; `baseUrl "ftp://x"` thì `INVALID`; key mới được lưu dạng mã hóa (`apiKeyEnc` bắt đầu bằng `v1:` và không chứa key), `apiKeyLast4` đúng; `apiKey: ""` thì không đụng `apiKeyEnc`; kết quả trả về `toEqual({ ok: true })` (không có field nào khác).
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết access/settings/action và trang.** Trang có ba ô (base URL, model, API key kiểu password, placeholder `••••<last4>`), select ngôn ngữ thoại mặc định, ô số "thời gian chờ tối đa mỗi clip (giây)". Thêm tab con Studio: Video / Thư viện / Cài đặt (component `src/components/studio/studio-nav.tsx` dùng ở mọi trang `youtube/*`).
- [ ] **Step 4: Chạy `npx vitest run src/modules/studio && npm run typecheck && npm run lint`**, kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat(studio): AI settings with encrypted key`.

### Task 4: Thư viện nhân vật/bối cảnh, asset ảnh

**Files:**
- Create: `src/modules/studio/assets.ts`, `src/modules/studio/assets.test.ts`, `src/modules/studio/library.ts`, `src/modules/studio/library-actions.ts`, `src/modules/studio/library-actions.test.ts`, `src/app/api/studio/assets/[id]/route.ts`, `src/app/(app)/youtube/library/page.tsx`, `src/components/studio/library-list.tsx`, `src/components/studio/library-item-dialog.tsx`

**Interfaces:**
- Produces: `sniffImage(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null`; `IMAGE_MAX_BYTES = 5 * 1024 * 1024`; `saveImageAsset(userId: string, bytes: Uint8Array): Promise<{ ok: true; assetId: string } | { ok: false; code: "INVALID_IMAGE" | "TOO_LARGE" }>` (ghi file vào `assetPath`, tạo `StudioAsset`).
- Produces: `listLibrary(userId, kind): Promise<Array<{ id; slug; name; description; imageAssetId: string | null; usedBy: number }>>`. `usedBy` là số video có cảnh dùng mục này (cảnh có `characterIds` chứa id, hoặc `settingId` = id).
- Produces action: `saveLibraryItem(formData: FormData)` với các trường `id?`, `kind`, `name`, `description`, `image?: File`, `removeImage?`. Khi tạo mới, `slug` sinh từ `name` (bỏ dấu, kebab-case), thêm `-2`, `-3`… nếu trùng. `deleteLibraryItem(id)` trả `{ ok: false, code: "IN_USE" }` khi `usedBy > 0`, xóa cả file ảnh khi xóa được. Kết quả chung: `{ ok: true } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "IN_USE" | "INVALID_IMAGE" | "TOO_LARGE" }`.
- Produces route: `GET /api/studio/assets/:id` trả file với `Content-Type` = `mime`, `Cache-Control: private, max-age=3600`. Trả 404 khi asset không thuộc người dùng phiên hoặc không có quyền module.

- [ ] **Step 1: Viết test**: `sniffImage` nhận đúng header PNG `89 50 4E 47`, JPEG `FF D8 FF`, WebP `RIFF....WEBP`, từ chối SVG/GIF/rỗng; `saveImageAsset` trả `TOO_LARGE` khi dài 5 MB + 1. Test action (mock prisma): xóa mục có `usedBy` 1 trả `IN_USE` và không gọi `delete`; sửa mục của người khác (`findFirst({ where: { id, userId } })` trả null) thì `NOT_FOUND`; slug của "Mèo Đen Béo" là `meo-den-beo`.
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết module, route và trang.** Trang có hai tab Nhân vật / Bối cảnh. Danh sách hiện ảnh thu nhỏ, tên, 1–2 dòng đầu mô tả, "đang dùng ở N video". Bấm vào mở dialog để xem đủ, sửa, xóa (nút xóa bị khóa kèm lý do khi `usedBy > 0`).
- [ ] **Step 4: Chạy `npx vitest run src/modules/studio && npm run typecheck && npm run lint`**, kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat(studio): character and setting library`.

### Task 5: Hàng đợi job và worker (làn chính)

**Files:**
- Create: `src/modules/studio/jobs.ts`, `src/modules/studio/jobs.integration.test.ts`, `worker/main.ts`
- Modify: `tsconfig.json` nếu cần để `worker/` được typecheck và dùng alias `@/`. `tsx` đọc `paths` của tsconfig.

**Interfaces:**
- Produces:
  - `JobType = "ai_script" | "ai_check"`. Plan 2 thêm `muse_login | muse_check | muse_clips`, plan 3 thêm `render`.
  - `enqueueJob(db, input: { userId: string; type: JobType; videoId?: string; payload?: object }): Promise<{ id: string }>`. `lane` suy ra từ type (`LANE_OF: Record<JobType, "main" | "login">`).
  - `claimJob(db, lane: "main" | "login"): Promise<StudioJob | null>`. Một câu `$queryRaw`: `UPDATE studio_jobs SET status='running', attempts=attempts+1, started_at=now(), heartbeat_at=now() WHERE id = (SELECT id FROM studio_jobs WHERE lane=$1 AND status='queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`.
  - `heartbeat(db, jobId)`, `appendLog(db, jobId, msg: string)` (thêm `{ at, msg }` vào cột `log`, tối đa 200 dòng cuối), `finishJob(db, jobId, outcome: { status: "succeeded"; result?: object } | { status: "failed"; error: string } | { status: "cancelled" })`.
  - `requeueStale(db, olderThanMs = 120_000): Promise<number>`: job `running` có `heartbeat_at` cũ hơn ngưỡng thì về `queued` nếu `attempts < 3`, ngược lại thành `failed` với `error "STALE"`.
  - `requestCancel(db, userId, jobId): Promise<boolean>`: job `queued` thì thành `cancelled` ngay; job `running` thì đặt `cancelRequested = true`. Chỉ áp cho job của `userId`.
  - `isCancelRequested(db, jobId): Promise<boolean>`.
  - `db` là `PrismaClient` truyền vào (worker tự tạo client bằng `createDatabaseClient`).
- Produces (`worker/main.ts`): dòng đầu nạp `.env` bằng `dotenv` (`config({ path: ".env", quiet: true })`) rồi mới import `@/server/db` (file này throw khi thiếu `DATABASE_URL`). Vòng lặp làn `main`: `requeueStale` khi khởi động và mỗi 60 giây; `claimJob` rồi gọi handler theo `type` từ bảng `HANDLERS: Record<JobType, (ctx: JobContext) => Promise<object | void>>`, với `JobContext = { db; job: StudioJob; log(msg: string): Promise<void>; cancelled(): Promise<boolean> }`. Không có job thì nghỉ 2 giây. Heartbeat mỗi 15 giây trong lúc chạy handler. Handler throw thì `finishJob(failed, error: err.code ?? "INTERNAL")`, `error` chỉ là mã ngắn, không có nội dung response hay key. SIGINT thì chạy xong job hiện tại rồi thoát. Plan 2 thêm làn `login` vào cùng file.

- [ ] **Step 1: Viết integration test (DB test)**: hai `claimJob` song song (`Promise.all`) trên một job `queued` thì đúng một cái nhận được; job lane `login` không bị `claimJob("main")` nhận; job `running` có heartbeat cũ 3 phút thì `requeueStale` trả nó về `queued`, còn khi `attempts` = 3 thì thành `failed` với `STALE`; `requestCancel` của người khác trả `false` và không đổi gì; `appendLog` giữ tối đa 200 dòng.
- [ ] **Step 2: Chạy `npx vitest run src/modules/studio/jobs.integration.test.ts`** (có `DATABASE_URL_TEST`), kỳ vọng FAIL.
- [ ] **Step 3: Viết `jobs.ts` và `worker/main.ts`.** Lúc này `HANDLERS` chưa có handler nào (Task 8 thêm). Job có type chưa có handler thì `failed` với `UNKNOWN_TYPE`.
- [ ] **Step 4: Chạy test**, kỳ vọng PASS. Chạy `npm run worker`, thấy log khởi động, Ctrl+C thoát sạch.
- [ ] **Step 5: Commit** `feat(studio): job queue and worker loop`.

### Task 6: Tạo video và danh sách video

**Files:**
- Create: `src/modules/studio/videos.ts`, `src/modules/studio/video-actions.ts`, `src/modules/studio/videos.integration.test.ts`, `src/app/(app)/youtube/page.tsx`, `src/app/(app)/youtube/new/page.tsx`, `src/components/studio/pipeline-picker.tsx`, `src/components/studio/new-video-form.tsx`

**Interfaces:**
- Produces: `PIPELINES = [{ id: "ai_muse", enabled: true }, { id: "vietsub", enabled: false }, { id: "news", enabled: false }, { id: "blender", enabled: false }] as const`.
- Produces: `createVideo(db, userId, input: { idea: string; style: string; aspect: "16:9" | "9:16"; language: "vi" | "en" }): Promise<{ id: string; name: string }>`. `index` = max + 1 trong một transaction. Gặp lỗi unique `P2002` thì thử lại tối đa 3 lần. `name = "video-muse-ai-" + index`. `idea` từ 1 đến 4000 ký tự, `style` tối đa 500.
- Produces action: `createVideoAction(input)` sẽ kiểm quyền, gọi `createVideo`, đặt `status "writing_script"`, `enqueueJob({ type: "ai_script", videoId })`, rồi `redirect("/youtube/videos/<id>")`. Kết quả lỗi: `{ ok: false; code: "FORBIDDEN" | "INVALID" | "NO_AI_KEY" }`. Chưa có key thì trả `NO_AI_KEY` và không tạo video.
- Produces: `listVideos(userId)`: id, name, status, aspect, createdAt, mới nhất trước.

- [ ] **Step 1: Viết integration test**: hai `createVideo` song song cho cùng người tạo ra `video-muse-ai-1` và `video-muse-ai-2`; người khác bắt đầu lại từ `-1`; `aspect "4:3"` bị từ chối.
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết module, action và trang.** `/youtube/new` bước 1 là bốn thẻ pipeline, chỉ AI / Muse bấm được, ba thẻ còn lại mờ với nhãn "sắp có". Bước 2 là form: ý tưởng (textarea), phong cách chung, tỷ lệ 16:9/9:16, ngôn ngữ thoại (chọn sẵn theo `defaultLanguage`). Nút "Tạo và cho AI viết kịch bản". Tài khoản Muse thêm ở plan 2. `/youtube` là danh sách video kèm nhãn trạng thái và nút "Tạo video mới".
- [ ] **Step 4: Chạy test + typecheck + lint**, kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat(studio): create and list videos`.

### Task 7: Schema cảnh, thoại theo mốc giây, ghép prompt

**Files:**
- Create: `src/modules/studio/script-schema.ts`, `src/modules/studio/script-schema.test.ts`, `src/modules/studio/prompt.ts`, `src/modules/studio/prompt.test.ts`

**Interfaces:**
- Produces (zod):
  - `DialogueLine = { speaker: string (1–60); text: string (1–200); start: number; end: number }`.
  - `SceneInput = { action: string (1–1000); characterIds: string[] (≤ 6); settingId: string | null; dialogue: DialogueLine[] (≤ 2) }`.
  - `AiScript = { scenes: Array<{ action; characters: string[]; setting: string | null; dialogue: Array<{ speaker; text; start; end }> }> (1–30) }`. Trong đó `characters`/`setting` là **slug** thư viện, vì AI thấy slug.
  - `CLIP_SECONDS = 10`.
  - `validateDialogue(lines): { ok: true } | { ok: false; index: number; reason: "RANGE" | "ORDER" | "OVERLAP" }`. Điều kiện: `0 ≤ start < end ≤ 10`, sau khi sắp theo `start` thì câu sau bắt đầu ≥ câu trước kết thúc. Mốc giây cho phép một chữ số thập phân.
  - `SceneInput` dùng `superRefine` gọi `validateDialogue`.
- Produces: `buildScenePrompt(input: { action: string; characters: Array<{ description: string }>; setting: { description: string } | null; dialogue: DialogueLine[]; language: "vi" | "en"; style: string; aspect: "16:9" | "9:16" }): string`. Port `build_prompts` trong `youtube-channel/remotion/pipeline/ai-muse/muse_video.py:170-196`:
  - thứ tự phần: hành động → `Nhân vật: <mô tả>` (mỗi nhân vật một phần) → `Bối cảnh: <mô tả>` → `Lời thoại bằng tiếng Việt|tiếng Anh, nói rõ ràng: <speaker> nói "<text>"; ...` → `Phong cách: <style>` (bỏ khi rỗng) → **câu hướng khung** → `Yêu cầu: tạo VIDEO 10 giây có chuyển động và tiếng, không tạo ảnh tĩnh`.
  - mỗi phần bỏ dấu `.` cuối rồi thêm `.`, nối bằng một dấu cách; mô tả gộp khoảng trắng thành một dấu cách.
  - câu hướng khung (copy cố định): 16:9 → `Khung hình ngang 16:9`, 9:16 → `Khung hình dọc 9:16`.
  - thoại trong prompt không kèm mốc giây (Muse không dùng); mốc giây dành cho phụ đề ở plan 3.
  - phần ghi chú ảnh đính kèm (`image_note`) thuộc plan 2, vì nó phụ thuộc phiên chat.

- [ ] **Step 1: Viết test.** `validateDialogue`: `[{start:0,end:3},{start:3,end:6}]` ok; `start 3, end 3` → `ORDER`, index 0; `end 10.5` → `RANGE`; `[0–4, 3–6]` → `OVERLAP`, index 1. Prompt: chép các assert trong `selftest()` của lab (`muse_video.py:271-281`) sang dạng mới, ví dụ prompt bắt đầu bằng `"Cô gái vẫy tay. Nhân vật: "`, chứa `"Bối cảnh: "`, không có `".."`, không có `"Lời thoại"` khi không có thoại, bản tiếng Anh chứa `Lời thoại bằng tiếng Anh, nói rõ ràng: Cô gái nói "Hi there!".`; aspect 9:16 thì chứa `"Khung hình dọc 9:16."` và câu này đứng ngay trước `"Yêu cầu: tạo VIDEO 10 giây"`; prompt kết thúc bằng `"không tạo ảnh tĩnh."`.
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết hai file.**
- [ ] **Step 4: Chạy test**, kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat(studio): scene schema, timed dialogue and Muse prompt`.

### Task 8: AI client, job viết kịch bản, job kiểm tra kết nối

**Files:**
- Create: `src/modules/studio/ai-client.ts`, `src/modules/studio/ai-client.test.ts`, `src/modules/studio/script-job.ts`, `src/modules/studio/script-job.test.ts`
- Modify: `worker/main.ts` (đăng ký `ai_script`, `ai_check`), `src/modules/studio/ai-settings-actions.ts` (thêm `checkAiConnection()`: enqueue `ai_check`, trả `{ ok: true; jobId }`), `src/components/studio/ai-settings-form.tsx` (nút "Kiểm tra kết nối", poll `getJobStatus` mỗi 2 giây, hiện kết quả), `src/modules/studio/jobs.ts` (thêm `getJobStatus(db, userId, jobId): Promise<{ status; error; result; log } | null>`, chỉ trả job của userId)

**Interfaces:**
- Produces:
  - `chatCompletion(cred, messages, fetchImpl = fetch): Promise<{ content: string; usage?: { prompt_tokens: number; completion_tokens: number } }>`. Gửi `POST <baseUrl>/chat/completions` với `{ model, messages }`, header `Authorization: Bearer`, timeout 120 giây (`AbortSignal.timeout`). HTTP lỗi thì throw `AiError` với `code: "AI_HTTP_<status>"`. Message lỗi không chứa key và không chứa body response.
  - `listModels(cred, fetchImpl): Promise<string[]>` từ `GET <baseUrl>/models` (`data[].id`).
  - `extractJson(text: string): unknown`. Bỏ rào ```` ```json ```` nếu có, lấy từ `{` đầu tiên đến `}` cân bằng. Không có thì throw `AI_BAD_JSON`.
  - `buildScriptMessages(video, library: Array<{ kind; slug; name; description }>): ChatMessage[]`. System prompt ghi rõ: chỉ trả JSON đúng mẫu `AiScript`; chỉ dùng slug có trong danh sách; mỗi cảnh là một clip khoảng 10 giây; mỗi cảnh 0–2 câu thoại ngắn bằng ngôn ngữ của video, có `start`/`end` (giây, 0–10, không chồng nhau); `action` viết bằng tiếng Việt như lab. User message gồm ý tưởng, phong cách, tỷ lệ khung, danh sách thư viện.
  - `runScriptJob(ctx)`, handler `ai_script`:
    1. `getAiCredentials`; thiếu thì `NO_AI_KEY`.
    2. Gọi AI. Parse + validate bằng `AiScript`. Sai thì gọi lại **một lần** (thêm tin nhắn báo lỗi validate ngắn gọn), vẫn sai thì `AI_BAD_JSON`.
    3. Ánh xạ slug sang id. Slug lạ bị bỏ và ghi vào `scriptIssues` (`{ scene: number; unknown: string[] }[]`). Thoại vi phạm `validateDialogue` thì cũng bỏ câu đó và ghi issue (`{ scene; dialogue: index; reason }`), để AI sai mốc giây không làm hỏng cả kịch bản.
    4. Trong **một transaction**: xóa cảnh cũ của video, tạo cảnh mới (`position` 0..n-1), đặt `status "awaiting_review"` và `scriptIssues`.
    5. Trả `result { scenes: n, usage, attempts }`.
    - Lỗi thì video về `status "draft"` và cảnh cũ giữ nguyên (không lưu nửa vời).
  - `runAiCheckJob(ctx)`, handler `ai_check`: `listModels`, trả `result { modelFound: boolean, models: number }`.

- [ ] **Step 1: Viết test** (fetch giả, prisma giả hoặc DB test):
  - `extractJson` lấy được JSON trong ```` ```json\n{...}\n``` ```` và trong `"Đây: {...} xong"`; với `"không có"` thì throw `AI_BAD_JSON`.
  - `chatCompletion` gửi đúng URL, header và body `{model, messages}`; HTTP 401 thì throw `AI_HTTP_401`, `err.message` không chứa key.
  - `runScriptJob`: lần 1 trả JSON hỏng, lần 2 trả JSON đúng thì lưu cảnh và `attempts 2`; hai lần đều hỏng thì throw `AI_BAD_JSON`, cảnh cũ còn nguyên, video về `draft`; slug `ghost` bị bỏ và có trong `scriptIssues`; câu thoại `end 12` bị bỏ và có issue; `usage` được trả trong result; log của job không chứa key (`expect(JSON.stringify(logs)).not.toContain(key)`).
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết code, đăng ký handler, thêm nút kiểm tra kết nối.**
- [ ] **Step 4: Chạy `npx vitest run src/modules/studio && npm run typecheck && npm run lint`**, kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat(studio): AI script job and connection check`.

### Task 9: Màn hình video và duyệt cảnh

**Files:**
- Create: `src/app/(app)/youtube/videos/[id]/page.tsx`, `src/components/studio/scene-editor.tsx`, `src/components/studio/scene-card.tsx`, `src/components/studio/job-status.tsx`, `src/modules/studio/scene-actions.ts`, `src/modules/studio/scene-actions.test.ts`
- Modify: `src/modules/studio/videos.ts` (thêm `getVideoForUser(db, userId, id)` trả video + cảnh đã sắp + job mới nhất + `scriptIssues`, kèm `prompt` của từng cảnh đã ghép bằng `buildScenePrompt`)

**Interfaces:**
- Consumes: `buildScenePrompt`, `SceneInput`, `validateDialogue` (Task 7), `getJobStatus`, `enqueueJob`, `requestCancel` (Task 5/8).
- Produces actions (đều kiểm quyền và kiểm video thuộc người dùng):
  - `saveScenes(videoId, scenes: Array<SceneInput & { id?: string }>)`: thay toàn bộ danh sách cảnh theo thứ tự gửi lên. Cảnh có `id` thì cập nhật, không có thì tạo, cảnh không còn trong danh sách thì xóa. Id nhân vật/bối cảnh phải thuộc thư viện của người dùng. Chỉ cho lưu khi `status` là `awaiting_review` hoặc `draft`; plan 2 mở rộng cho `editing`. Lỗi: `{ ok: false; code: "INVALID"; scene: number; field: string; reason?: string }`.
  - `rewriteScript(videoId)`: enqueue lại `ai_script`, chỉ khi không có job `ai_script` đang `queued`/`running`.
  - `cancelJob(jobId)`.
- Trang: phần đầu hiện tên, ý tưởng, phong cách, tỷ lệ, ngôn ngữ, nhãn trạng thái. Khi đang `writing_script` thì hiện tiến độ job (poll 2 giây qua `router.refresh()` hoặc route nhỏ) và nút hủy. Khi `awaiting_review` thì hiện danh sách cảnh. Mỗi thẻ cảnh có: kéo thả bằng HTML5 drag-and-drop **và** nút lên/xuống (cho bàn phím và mobile); ô hành động; chọn nhiều nhân vật và một bối cảnh từ thư viện (có ảnh nhỏ); 0–2 câu thoại (người nói, chữ, bắt đầu, kết thúc, kiểm tra ngay phía client bằng cùng `validateDialogue`); khối "Prompt sẽ gửi Muse" chỉ đọc, cập nhật theo ô đang sửa; nút thêm/xóa cảnh. Có banner liệt kê `scriptIssues`. Có các nút "Lưu", "Cho AI viết lại" (xác nhận trước vì cảnh hiện tại sẽ bị thay), và "Gửi Muse" bị khóa kèm chú thích "có ở phần 2".
- `failed`: hiện mã lỗi đã dịch (`NO_AI_KEY` → "Chưa có API key, vào Cài đặt", `AI_BAD_JSON`, `AI_HTTP_401` → "Key sai hoặc hết hạn", `AI_HTTP_429`…) và nút thử lại.

- [ ] **Step 1: Viết test action**: `saveScenes` với thoại chồng nhau thì `INVALID` kèm `scene`, `reason "OVERLAP"`, không ghi gì; với `characterIds` chứa id thư viện của người khác thì `INVALID`, `field "characterIds"`; với `videoId` của người khác thì `NOT_FOUND`; danh sách đổi thứ tự thì `position` được cập nhật theo đúng thứ tự gửi; `rewriteScript` khi đang có job chạy thì `{ ok: false, code: "BUSY" }`.
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết action, trang và component.**
- [ ] **Step 4: Chạy test + typecheck + lint**, kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat(studio): scene review screen`.

### Task 10: Nhập thư viện từ lab

**Files:**
- Create: `scripts/import-muse-library.ts`, `scripts/import-muse-library.test.ts`
- Modify: `package.json` (`"studio:import-library": "tsx scripts/import-muse-library.ts"`)

**Interfaces:**
- Consumes: `saveImageAsset` (Task 4), `prisma.studioLibraryItem`.
- Produces: `npm run studio:import-library -- --email <email>`. Script đọc `../../youtube-channel/remotion/pipeline/ai-muse/{characters,scenes}/*.txt` (tính đường dẫn từ vị trí script). `slug` = tên file. `name` = phần trước dấu `,` đầu tiên trong mô tả, giống cách lab lấy tên ảnh. `description` = toàn bộ nội dung đã gộp khoảng trắng. Ảnh = file cùng tên có đuôi `.png/.jpg/.jpeg/.webp`, nếu có. `characters` ánh xạ sang `kind "character"`, `scenes` sang `kind "setting"`. Mục đã có (trùng `userId, kind, slug`) thì bỏ qua và báo "đã có". Không có user với email đó thì thoát mã 1. In tóm tắt: số mục đã nhập, đã có, số ảnh. Chỉ đọc lab, không ghi vào lab.
- Hàm thuần `parseLabItem(fileName: string, text: string): { slug: string; name: string; description: string }` để test.

- [ ] **Step 1: Viết test `parseLabItem`**: `("fat-black-cat.txt", "Mèo đen béo,  lông mượt\n mắt vàng")` → `{ slug: "fat-black-cat", name: "Mèo đen béo", description: "Mèo đen béo, lông mượt mắt vàng" }`.
- [ ] **Step 2: Chạy test**, kỳ vọng FAIL.
- [ ] **Step 3: Viết script.**
- [ ] **Step 4: Chạy test PASS.** Chạy thật với email tài khoản của người dùng trên DB dev: kỳ vọng nhập 9 nhân vật (7 có ảnh) và 5 bối cảnh. Chạy lại lần hai thì báo "đã có" cho tất cả.
- [ ] **Step 5: Commit** `feat(studio): import library from the Muse lab`.

### Task 11: Cô lập dữ liệu, chặn rò key, kiểm tra giao diện, tài liệu

**Files:**
- Create: `src/modules/studio/isolation.integration.test.ts`, `src/modules/studio/no-key-leak.test.ts`
- Modify: `personal-workspace/context.md`, `personal-workspace/memory.md` (bài học mới, nếu có), `personal-workspace/docs/youtube-studio/youtube-studio-muse-config.md` (§8 nhật ký: "phần 1 xong")

**Interfaces:**
- Consumes: mọi action và route ở Task 3–9.

- [ ] **Step 1: Viết integration test cô lập (DB test).** Tạo user A và user B, cả hai có module `youtube`. A có video, cảnh, mục thư viện, asset, job. Mock `getStudioUser` trả B. Kiểm: `getVideoForUser`, `saveScenes`, `deleteLibraryItem`, `saveLibraryItem` (sửa id của A), `requestCancel`, `getJobStatus`, route `GET /api/studio/assets/<id của A>` đều trả `NOT_FOUND`/null/404, và dữ liệu của A không đổi. User không được cấp module `youtube` gọi bất kỳ action nào cũng nhận `FORBIDDEN`.
- [ ] **Step 2: Viết test chặn rò key**: 
  - đọc nguồn `src/app/**` và `src/components/**`, kỳ vọng không file nào import `getAiCredentials` hoặc `decryptSecret`;
  - `getAiSettingsView` không có field `apiKeyEnc`/`apiKey`;
  - `saveAiSettings` trả đúng `{ ok: true }`.
- [ ] **Step 3: Chạy toàn bộ `npm test && npm run typecheck && npm run lint && npm run build`**, kỳ vọng PASS.
- [ ] **Step 4: Kiểm tra bằng tay qua dev server (`dev-local.bat`) và worker (`npm run worker`):** lưu key thật (người dùng tự nhập), bấm "Kiểm tra kết nối" và xem có thấy `gpt-5` không; nhập thư viện; tạo một video 16:9 và một video 9:16; AI viết xong thì video sang chờ duyệt; sửa thoại, đổi thứ tự, lưu, tải lại trang thì dữ liệu còn. Chụp ảnh Playwright các trang `/youtube`, `/youtube/new`, `/youtube/library`, `/youtube/settings`, `/youtube/videos/<id>` ở desktop 1440 và mobile 390, sáng và tối; kiểm tra không tràn ngang.
- [ ] **Step 5: Cập nhật tài liệu và commit** `test(studio): isolation and key-leak checks, docs`.

---

## Những gì plan này không làm (thuộc plan 2–3)

Tài khoản Muse, Chrome, khóa profile, làn `login`, job `muse_clips`, phiên bản clip, nút "Gửi Muse", composition, Player, phụ đề, nhạc nền, revision, render, tải video.
