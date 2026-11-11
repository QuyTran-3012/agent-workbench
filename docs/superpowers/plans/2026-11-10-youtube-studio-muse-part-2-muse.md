# YouTube Studio – Muse, phần 2: tài khoản Muse, worker hai làn, tạo clip — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (hoặc superpowers:subagent-driven-development) để làm từng task. Đánh dấu `- [ ]` → `- [x]` khi xong.

**Goal:** Từ web, người dùng thêm nhiều tài khoản Muse (đăng nhập trên máy chạy worker), bấm "Gửi Muse" để worker tạo clip cho từng cảnh (tự xoay tài khoản, dừng khi "Delivery not confirmed", đánh dấu "cần sửa"), xem và chọn phiên bản clip của từng cảnh.

**Architecture:** Worker giữ là Node/TypeScript (`worker/main.ts`), chạy hai vòng lặp song song trong cùng tiến trình: làn `login` (`muse_login`, `muse_check`) và làn `main` (`ai_script`, `ai_check`, `muse_clips`). Điều khiển Muse bằng `playwright-core` với Chrome trên máy (`channel: "chrome"`), chép logic từ lab `muse_video.py` sang `src/modules/studio/muse/driver.ts`. Handler job không gọi Playwright trực tiếp mà qua interface `MuseBrowser`, để test logic xoay tài khoản bằng bản giả. Clip lưu ngoài Git theo phiên bản, phục vụ qua route có kiểm quyền và HTTP Range.

**Tech Stack:** Next.js 16, React 19, Prisma 7.10.1, PostgreSQL 17, zod 4, Vitest, `playwright-core` (mới). Node 22: chạy từ `personal-workspace/app/` sau `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"`.

**Spec:** `docs/superpowers/specs/2026-11-09-youtube-studio-muse-pipeline-design.md` (mục 2, 4, 5.2, 5.3, 7.3, 9, 9.1, 10, 12, 13). Plan phần 1: `docs/superpowers/plans/2026-11-09-youtube-studio-muse-part-1-script.md`. Lab (chỉ đọc): `youtube-channel/remotion/pipeline/ai-muse/muse_video.py`, bài học Muse trong `youtube-channel/memory.md`.

## Global Constraints

- Không đọc/in `.env`, `.env.example`, API key, cookie. Không chạy `db reset`/`--accept-data-loss`. Migration bằng `npm run db:migrate -- --name <tên>`. Integration test chỉ dùng `personal_workspace_test`.
- Không commit, không push: orchestrator (Claude) review rồi commit. Không sửa `memory.md`, `context.md`, spec: ghi bài học và đề xuất cập nhật tài liệu vào báo cáo cuối.
- `youtube-channel/` chỉ đọc: **chép** logic sang, không import chéo, không sửa lab, không dùng profile lab `D:\claude-storage-local\muse-profile`.
- Không upload/đăng gì lên YouTube. Không gửi Muse khi người dùng chưa bấm "Gửi Muse" (không có chế độ tự gửi).
- Không bao giờ ghi đè hay xóa file clip khi tạo lại; mỗi lần tạo là một phiên bản mới.
- Đường dẫn profile, đường dẫn file, cookie không xuất hiện trong response, props client, log job hay `error` của job. Log job chỉ có tên gợi nhớ tài khoản, số cảnh, lý do, thời gian.
- Mốc giữ trong code (không đưa lên web), chép từ lab: poll 5 s; chờ trước khi gửi 10–15 s (ngẫu nhiên); giữa hai cảnh 20–30 s; bỏ cuộc khi hết loading 90 s mà không có video; gửi tối đa 3 lần/cảnh; video hợp lệ có cạnh dài ≥ 640 px. Thời gian chờ tối đa mỗi lần gửi = `StudioAiSettings.clipTimeoutSec` (mặc định 180).
- Cửa sổ đăng nhập tự đóng sau 10 phút. Muse URL `https://muse.ai/`.
- Một profile chỉ một Chrome/job tại một thời điểm (khóa profile ở database).
- Text giao diện song ngữ vi/en, sáng/tối, theo `personal-workspace/design-system.md` và component có sẵn (shadcn base-nova). Client component không import giá trị runtime từ module có import `prisma`.
- Thêm phụ thuộc: chỉ `playwright-core`, pin đúng phiên bản (bản ổn định đã phát hành ≥ 2 tuần). Không chạy `playwright install` (dùng Chrome có sẵn).

## Review Focus

1. Người dùng sửa một cảnh sau khi đã có clip → cảnh đó hiện "đã sửa, cần tạo lại", bấm "Gửi Muse" chỉ chạy cảnh đó; cảnh không sửa giữ clip. (Test ở Task 6.)
2. Worker bị tắt giữa job `muse_clips` → khởi động lại, job chạy tiếp từ cảnh chưa có clip, không tạo trùng phiên bản đã lưu; khóa profile của job cũ được nhả. `muse_login` mồ côi không mở lại cửa sổ. (Test ở Task 2.)
3. "Cho AI viết lại" hoặc xóa cảnh khi đã có clip → không mất file clip. (Test ở Task 6.)
4. Người dùng bấm "Gửi Muse" hai lần liền hoặc khi đang có job của video → lần sau bị từ chối, không có hai job song song cho một video. (Test ở Task 6.)
5. Range request sai (`bytes=999999999-`, nhiều khoảng, không có `bytes=`) → 416 hoặc trả cả file, không crash; clip của người khác → 404. (Test ở Task 7.)

## Chia subagent

Agent chính điều phối: giao mỗi task cho một subagent với brief chỉ gồm task đó, kèm Global Constraints và khối Interfaces của các task nó dùng. Mỗi lượt chạy tối đa 3 subagent. Xong mỗi task, agent chính chạy lại test của task đó và `npm run typecheck` rồi mới mở lượt sau. Subagent không commit và không sửa file ngoài danh sách Files của task mình.

| Lượt | Task chạy song song | Vì sao song song được | Model gợi ý (Claude Code) |
|---|---|---|---|
| 1 | T1, T3 | T1 sửa schema và storage, T3 sửa package.json và `muse/`; không đụng file chung, T3 không cần bảng mới | sonnet, sonnet |
| 2 | T2, T7 | T2 sửa `jobs.ts`, `lock.ts`, `worker/main.ts`; T7 chỉ thêm route và `range.ts`, cần `clipPath` của T1 | sonnet, sonnet |
| 3 | T4, T6 | T4 cần khóa profile (T2) và `types.ts` (T3), T6 cần `JobType` có `muse_clips` (T2). Chỉ T4 sửa `worker/main.ts` | sonnet, sonnet |
| 4 | T5 | Cần T2, T3, T4 (`museRotationOrder`) và sửa `worker/main.ts` | opus (logic xoay tài khoản dễ sai) |
| 5 | T8 | Cần action của T4, T6; mọi màn hình dùng chung `i18n.ts`, nên giao một subagent | sonnet |
| 6 | T9 | Agent chính tự làm: kiểm chứng toàn bộ, chạy thật cùng người dùng, viết báo cáo | — |

`worker/main.ts` bị T2, T4, T5 cùng sửa, nên ba task này nằm ở ba lượt khác nhau. Migration chỉ có ở T1; task sau cần đổi schema thì dừng lại và báo agent chính, không tự tạo migration.

---

### Task 1: Schema Muse account, clip và đường dẫn lưu trữ

**Files:**
- Modify: `prisma/schema.prisma`
- Create: migration `npm run db:migrate -- --name add_muse_accounts_and_clips`
- Modify: `src/modules/studio/storage.ts`
- Test: `src/modules/studio/storage.test.ts`

**Interfaces:**
- Produces model `StudioMuseAccount` (`studio_muse_accounts`): `id` uuid, `userId` (FK users, cascade), `name String`, `position Int` (thứ tự danh sách, dùng cho xoay vòng), `isDefault Boolean @default(false)`, `sessionState String @default("unknown")` (`"unknown" | "ok" | "expired" | "restricted"`), `checkedAt DateTime?`, `lockedByJobId String?`, `lockedAt DateTime?`, `createdAt`, `updatedAt`. `@@unique([userId, name])`, `@@index([userId, position])`. Migration thêm tay một partial unique index: `CREATE UNIQUE INDEX ... ON studio_muse_accounts (user_id) WHERE is_default` (mỗi user tối đa một mặc định).
- Produces model `StudioClip` (`studio_clips`): `id` uuid, `userId` (FK, cascade), `videoId` (FK videos, cascade), `sceneId String?` (FK scenes, **onDelete SetNull**: xóa cảnh không xóa clip), `version Int` (1, 2, … theo cảnh), `museAccountId String?` (FK, SetNull), `prompt String` (đúng chuỗi `buildScenePrompt` lúc gửi, chưa kèm câu ảnh/tên chat), `width Int`, `height Int`, `sizeBytes Int`, `genMs Int` (từ lúc gửi tới lúc có video), `attempts Int`, `orientationWarning Boolean`, `createdAt`. `@@unique([sceneId, version])`, `@@index([videoId])`.
- Modify `StudioScene`: thêm `selectedClipId String? @unique` (FK clips, SetNull) và quan hệ `clips StudioClip[]`. Giữ `needsFix` có sẵn (dùng cho "cần sửa"). Giữa `StudioScene` và `StudioClip` có hai quan hệ nên phải đặt tên: `@relation("SceneClips")` cho `sceneId`/`clips`, `@relation("SelectedClip")` cho `selectedClipId`.
- Không thêm thao tác heartbeat trong handler: `processJob` đã gửi heartbeat theo `setInterval` suốt thời gian job chạy, kể cả khi chờ Muse vài phút.
- Modify `StudioVideo.museAccountId`: thêm quan hệ FK tới `StudioMuseAccount` (onDelete SetNull).
- Produces trong `storage.ts` (cùng `ID_REGEX`, ném `INVALID_ID`):
  - `museProfileDir(userId: string, accountId: string): string` → `<storageRoot>/muse-profiles/<userId>/<accountId>`
  - `clipPath(userId: string, videoId: string, sceneId: string, version: number): string` → `<storageRoot>/studio/<userId>/videos/<videoId>/clips/<sceneId>/<version>.mp4`; `version` phải là số nguyên ≥ 1.
  - `videoDir(userId: string, videoId: string): string` → `<storageRoot>/studio/<userId>/videos/<videoId>`

- [x] **Step 1: Test** trong `storage.test.ts`: `museProfileDir("u1","a1")` kết thúc bằng `muse-profiles/u1/a1` (so bằng `path.join`); `clipPath("u1","v1","s1",2)` kết thúc bằng `studio/u1/videos/v1/clips/s1/2.mp4`; `"../x"` ở bất kỳ id nào và `version` 0, 1.5 → ném `INVALID_ID`.
- [x] **Step 2:** `npx vitest run src/modules/studio/storage.test.ts` → FAIL.
- [x] **Step 3:** Sửa schema, chạy migrate (thêm partial index vào file SQL vừa sinh trước khi apply, hoặc tạo bằng `--create-only` rồi sửa rồi `db:migrate`), `npm run db:generate`, viết 3 hàm.
- [x] **Step 4:** Test PASS; `npm run typecheck` sạch.

### Task 2: Hàng đợi hai làn và khóa profile

**Files:**
- Modify: `src/modules/studio/jobs.ts`
- Create: `src/modules/studio/muse/lock.ts`
- Modify: `worker/main.ts`
- Test: `src/modules/studio/jobs.integration.test.ts`, Create `src/modules/studio/muse/lock.integration.test.ts`

**Interfaces:**
- `JobType = "ai_script" | "ai_check" | "muse_login" | "muse_check" | "muse_clips"`; `LANE_OF`: `muse_login`, `muse_check` → `"login"`, còn lại `"main"`.
- `requeueStale`: job `muse_login` treo **không** được trả về hàng đợi mà chuyển `failed` với `error "STALE"` (không tự mở lại cửa sổ Chrome). Sau khi xử lý job treo, nhả khóa của các tài khoản có `lockedByJobId` trỏ tới job không còn `running`.
- `lock.ts`:
  - `acquireProfile(db, accountId: string, jobId: string): Promise<boolean>` — một câu `UPDATE studio_muse_accounts SET locked_by_job_id=$job, locked_at=now() WHERE id=$a AND (locked_by_job_id IS NULL OR locked_by_job_id=$job OR NOT EXISTS (SELECT 1 FROM studio_jobs WHERE id=locked_by_job_id AND status='running'))`, trả `true` khi 1 dòng bị đổi.
  - `releaseProfile(db, accountId: string, jobId: string): Promise<void>` — chỉ nhả khi đang do `jobId` giữ.
- `worker/main.ts`: tách vòng lặp hiện tại thành `runLane(lane: JobLane): Promise<void>`; `main()` chạy `Promise.all([runLane("main"), runLane("login")])`; tắt êm chờ job của cả hai làn. `requeueStale` chỉ chạy ở một chỗ (làn main hoặc trước `Promise.all`), không chạy hai lần song song. `HANDLERS` thêm ba loại job (Task 4, Task 5).
- Thêm vào `JobContext`: không đổi. Lỗi nghiệp vụ ném `Object.assign(new Error(code), { code })` như hiện có để `processJob` ghi `error = code`.

- [x] **Step 1: Test** (integration, `personal_workspace_test`):
  - `claimJob(db,"login")` lấy được `muse_login`, không lấy `muse_clips`; `claimJob(db,"main")` ngược lại.
  - Hai lần `acquireProfile` với hai job `running` khác nhau → lần hai `false`; job thứ nhất chuyển `failed` → lần hai `true`.
  - `releaseProfile` với job không giữ khóa → khóa vẫn còn.
  - `requeueStale`: `muse_clips` treo → `queued`; `muse_login` treo → `failed`/`STALE`; tài khoản bị job treo `failed` giữ → `lockedByJobId` thành `null`.
- [x] **Step 2:** Chạy test → FAIL.
- [x] **Step 3:** Viết code.
- [x] **Step 4:** Test PASS. Chạy `npm run worker` 10 giây (dừng bằng Ctrl+C) → log hai làn khởi động và tắt êm.

### Task 3: Driver Muse (chép từ lab sang Playwright Node)

**Files:**
- Modify: `package.json`, `package-lock.json` (thêm `playwright-core` pin đúng phiên bản)
- Create: `src/modules/studio/muse/types.ts`, `src/modules/studio/muse/driver.ts`, `src/modules/studio/muse/page-scripts.ts`
- Test: Create `src/modules/studio/muse/driver.browser.test.ts`

**Interfaces:**
- `types.ts` (không import Playwright, để test giả dùng được):
  ```ts
  export type MuseErrorCode = "DELIVERY_NOT_CONFIRMED" | "SESSION_EXPIRED" | "NOT_SENT"
  export class MuseError extends Error { code: MuseErrorCode }
  export type GenerateResult =
    | { kind: "video"; bytes: Buffer; width: number; height: number; genMs: number }
    | { kind: "no_video" }
  export interface MuseSession {               // một Chrome mở trên một profile
    newChat(): Promise<void>                    // ném SESSION_EXPIRED nếu không thấy giao diện chat sau 30 s
    reload(): Promise<{ freshChat: boolean }>   // tải lại; freshChat=true khi phải mở chat mới (URL /thread/new hoặc không có /thread/)
    generate(input: { prompt: string; images: string[]; delayMs: [number, number]; timeoutMs: number; chatName?: string }): Promise<GenerateResult>
    close(): Promise<void>
  }
  export interface MuseBrowser {
    open(profileDir: string, opts: { hidden: boolean }): Promise<MuseSession>
    login(profileDir: string, opts: { maxMs: number }): Promise<void>   // cửa sổ thật, chờ người dùng đóng hoặc hết maxMs
    check(profileDir: string): Promise<"ok" | "expired">              // cửa sổ ẩn, thấy giao diện chat trong 30 s = ok
  }
  ```
- `page-scripts.ts`: chép **nguyên văn** các chuỗi JS từ `muse_video.py` dòng 30–95 (`MARK_JS`, `NEW_VIDEO_JS`, `REPLY_JS`, `QUICK_JS`, `LOADING_JS`, `SEND_FAILED_JS`, `CHAT_UI_JS`), các selector `PLUS`, `SWITCHER`, `ROW` và `CONFIRM_TEXT = "Làm mới tiếp tục"`, `PREFIX = 40`. Ghi một dòng nguồn: `// copied from youtube-channel/remotion/pipeline/ai-muse/muse_video.py (2026-11-10)`.
- `driver.ts`: `export const playwrightMuse: MuseBrowser`. Chép hành vi của `open_ctx` (persistent context, `channel: "chrome"`, `headless: false`, ẩn = cờ `--window-position=-32000,-32000` cùng ba cờ chống giảm tốc, không dùng headless), `keep_chat_panel`, `new_chat`, `ensure_name`, `download` (blob → base64 qua `page.evaluate`, http → `context.request`), `generate` (vòng poll, trả lời hỏi lại một lần bằng `CONFIRM_TEXT`, bỏ cuộc sau 90 s idle, `SEND_FAILED_JS` → `MuseError("DELIVERY_NOT_CONFIRMED")`, ô nhập không xóa sau Enter → `MuseError("NOT_SENT")`), `login` (chờ `close` của cả context hoặc `maxMs`, rồi đóng). Không chép `delete_chats`, selftest Python, lệnh CLI. `width/height` lấy từ `videoWidth/videoHeight` của thẻ video đã chọn. Không ghi ảnh chụp lỗi ra đĩa (lab ghi `out/*.png`): bỏ.

- [x] **Step 1: Test** `driver.browser.test.ts`, bỏ qua trừ khi `STUDIO_BROWSER_TESTS=1` (`describe.skipIf(!process.env.STUDIO_BROWSER_TESTS)`). Chép các assert trang giả của selftest lab (`muse_video.py` dòng 434–470): `MARK_JS` khớp phần đầu; `NEW_VIDEO_JS` bỏ video trước prompt và video linh vật 480×480, lấy video ≥ 640; `SEND_FAILED_JS` thấy "Delivery not confirmed" sau prompt; `QUICK_JS` chỉ lấy nút sau prompt. Dùng `chromium.launch({ channel: "chrome" })` + `page.setContent`.
- [x] **Step 2:** `STUDIO_BROWSER_TESTS=1 npx vitest run src/modules/studio/muse/driver.browser.test.ts` → FAIL (chưa có file).
- [x] **Step 3:** Cài `playwright-core`, viết ba file.
- [x] **Step 4:** Test PASS với `STUDIO_BROWSER_TESTS=1`; `npm test` (không cờ) vẫn PASS và bỏ qua file này.

### Task 4: Tài khoản Muse: module, action, job đăng nhập/kiểm tra

**Files:**
- Create: `src/modules/studio/muse-accounts.ts`, `src/modules/studio/muse-account-actions.ts`, `src/modules/studio/muse/login-job.ts`
- Modify: `worker/main.ts` (HANDLERS)
- Test: Create `src/modules/studio/muse-accounts.integration.test.ts`, `src/modules/studio/muse/login-job.test.ts`

**Interfaces:**
- `muse-accounts.ts`:
  - `type MuseAccountView = { id: string; name: string; position: number; isDefault: boolean; sessionState: "unknown"|"ok"|"expired"|"restricted"; checkedAt: Date | null; busy: boolean; pendingJob: "login" | "check" | null }` — `busy` = đang bị job `running` khóa; `pendingJob` = có `muse_login`/`muse_check` `queued|running` của tài khoản. Không có trường đường dẫn.
  - `listMuseAccounts(userId): Promise<MuseAccountView[]>` theo `position`.
  - `museRotationOrder(accounts: {id; position}[], selectedId: string | null): string[]` — tài khoản đã chọn trước, rồi các tài khoản còn lại theo `position` (hàm thuần).
- `muse-account-actions.ts` (server actions, kiểm `requireStudioUser`, kiểm chủ sở hữu, trả `{ ok: true } | { ok: false; code }`):
  - `addMuseAccount({ name })`: `name` trim 1–40 ký tự, không trùng → tạo (position = max+1; tài khoản đầu tiên tự là mặc định) và enqueue `muse_login` `{ accountId }`. Codes: `INVALID`, `DUPLICATE`.
  - `reloginMuseAccount(id)`, `checkMuseAccount(id)`: enqueue `muse_login`/`muse_check`; từ chối `BUSY` nếu đã có job đăng nhập/kiểm tra `queued|running` cho tài khoản đó.
  - `setDefaultMuseAccount(id)`: bỏ cờ cũ và đặt cờ mới trong một transaction.
  - `deleteMuseAccount(id)`: từ chối `BUSY` khi `lockedByJobId` trỏ tới job `running` hoặc có job `queued` dùng tài khoản (`muse_clips` của video có `museAccountId` = id, hoặc job login/check của nó). Xóa bản ghi rồi `fs.rm(museProfileDir(...), { recursive: true, force: true })`. Nếu xóa tài khoản mặc định thì tài khoản `position` nhỏ nhất còn lại thành mặc định.
- `login-job.ts`:
  - `runMuseLoginJob(ctx: JobContext, browser: MuseBrowser): Promise<{ sessionState: "ok"|"expired" }>` — đọc `payload.accountId` (phải thuộc `job.userId`, không thì `NOT_FOUND`); `acquireProfile` (không được → `PROFILE_BUSY`); log "Đang chờ đăng nhập trên máy chủ"; `browser.login(dir, { maxMs: 600_000 })`; rồi `browser.check(dir)`; cập nhật `sessionState`, `checkedAt`; luôn `releaseProfile` trong `finally`.
  - `runMuseCheckJob(ctx, browser)`: như trên, chỉ `check`.
  - Worker đăng ký `muse_login: (ctx) => runMuseLoginJob(ctx, playwrightMuse)`, tương tự `muse_check`.

- [x] **Step 1: Test.**
  - Integration: user A thêm "Acc 1" → là mặc định, có job `muse_login` lane `login`; thêm "Acc 1" lần hai → `DUPLICATE`; user B không list/xóa/đặt mặc định được tài khoản của A (`NOT_FOUND`); xóa khi khóa bởi job `running` → `BUSY`; xóa tài khoản mặc định → tài khoản còn lại thành mặc định; thư mục profile (tạo giả trong `STUDIO_STORAGE_DIR` tạm) bị xóa. Kết quả `listMuseAccounts` serialize JSON không chứa chuỗi `muse-profiles`.
  - Unit `museRotationOrder([{a,0},{b,1},{c,2}], "b")` → `["b","a","c"]`; `null` → `["a","b","c"]`.
  - Unit login-job với `MuseBrowser` giả: check trả `"expired"` → `sessionState "expired"`; profile bị khóa → ném `PROFILE_BUSY` và không gọi `login`; `login` ném lỗi → khóa vẫn được nhả.
- [x] **Step 2:** Chạy test → FAIL.
- [x] **Step 3:** Viết code.
- [x] **Step 4:** Test PASS.

### Task 5: Job `muse_clips`

**Files:**
- Create: `src/modules/studio/muse/clips-job.ts`
- Modify: `worker/main.ts` (HANDLERS)
- Test: Create `src/modules/studio/muse/clips-job.test.ts` (unit với `MuseBrowser` giả và db test, hoặc integration trên `personal_workspace_test`, builder chọn)

**Interfaces:**
- Payload: `{ sceneIds?: string[] }`. Không có `sceneIds` = mọi cảnh "cần chạy": chưa có `selectedClipId`, hoặc clip được chọn có `prompt` khác `buildScenePrompt` hiện tại (cảnh đã sửa). Có `sceneIds` = đúng các cảnh đó (người dùng bấm "Tạo lại"), bỏ id không thuộc video.
- `runMuseClipsJob(ctx: JobContext, browser: MuseBrowser, opts?: { sleep?: (ms: number) => Promise<void>; random?: () => number }): Promise<{ done: number; needsFix: number; skipped: number }>` (`sleep`/`random` để test chạy nhanh).
- Luồng:
  1. Video thuộc `job.userId`; danh sách tài khoản theo `museRotationOrder(accounts, video.museAccountId)`, bỏ tài khoản `restricted`. Không có tài khoản nào → `NO_MUSE_ACCOUNT`.
  2. Đặt video `status "generating_clips"`. Mở session tài khoản đầu (`acquireProfile`, không được → coi như tài khoản lỗi và chuyển tiếp, log "đang bận"), `newChat()`; tên chat = `video.name`.
  3. Mỗi cảnh theo `position`: trước cảnh kiểm `ctx.cancelled()` (hủy → đóng Chrome, nhả khóa, trả về). Ghép prompt = `buildScenePrompt(...)` + câu ảnh (chép `image_note` lab: ảnh mẫu `imageAssetId` của nhân vật/bối cảnh, đường dẫn từ `assetPath`; chỉ đính kèm ảnh chưa gửi trong **session hiện tại**; đổi tài khoản/chat mới → gửi lại ảnh) + `" Tên đoạn chat: <name>."` cho tin đầu của chat mới. Gửi tối đa 3 lần; lần 2–3 `reload()` trước (freshChat → đính kèm lại ảnh, thêm lại tên chat). `delayMs` = [10000,15000] cho tin đầu sau khi mở/tải lại, [20000,30000] giữa hai cảnh; `timeoutMs = clipTimeoutSec*1000`.
  4. Có video → `version = max(version của cảnh)+1`, ghi file vào `clipPath` (tạo thư mục, file tạm rồi `rename`, không ghi đè file có sẵn), tạo `StudioClip` (`prompt` = phần `buildScenePrompt`, `genMs`, `attempts`, `orientationWarning = (aspect "16:9" && height > width) || (aspect "9:16" && width > height)`), đặt `selectedClipId` = clip mới, `needsFix = false`. Log `Cảnh N: xong sau Xs (tài khoản <name>)`.
  5. 3 lần `no_video` → `needsFix = true`, log, chạy tiếp cảnh sau, không đổi tài khoản.
  6. `SESSION_EXPIRED` (lúc `newChat` hoặc trong `generate`) → đánh dấu tài khoản `expired` + `checkedAt`, log "Chuyển từ <A> sang <B>: hết phiên", đóng session, nhả khóa, mở tài khoản kế tiếp, gửi lại cảnh đang dở. Tài khoản đã lỗi không dùng lại trong job. Hết tài khoản → `ALL_ACCOUNTS_FAILED`.
  7. `DELIVERY_NOT_CONFIRMED` → tài khoản `restricted`, log, dừng cả job với `error "DELIVERY_NOT_CONFIRMED"`; clip đã lưu giữ nguyên.
  8. Kết thúc (mọi nhánh, trong `finally`): đóng Chrome, nhả khóa, đặt `status` video = `"editing"` nếu mọi cảnh có clip được chọn, không `needsFix`, không lệch prompt; ngược lại `"awaiting_review"`.
- Mở Chrome ở chế độ `hidden: false` (cửa sổ thật, như lab đã chạy ổn). shortcut: chế độ ẩn chưa chạy thật lần nào (`youtube-channel/memory.md`), đổi khi người dùng muốn và đã thử.

- [x] **Step 1: Test** với browser giả ghi lại lời gọi:
  - 3 cảnh, cảnh 2 đã có clip được chọn khớp prompt → chỉ gửi cảnh 1, 3; clip version 1; video thành `editing`.
  - Cảnh 1 đã có clip version 1 nhưng `action` đã sửa → tạo version 2, version 1 và file của nó còn, `selectedClipId` = version 2.
  - `payload.sceneIds = [s2]` với s2 đã có clip khớp → vẫn tạo version mới cho s2, không chạm s1, s3.
  - Tài khoản A: `newChat` ném `SESSION_EXPIRED` → A `expired`, B tạo đủ cảnh; log có chuỗi tên A, tên B và "hết phiên"; không có `muse-profiles` trong log.
  - A và B đều `SESSION_EXPIRED` → job ném `ALL_ACCOUNTS_FAILED`; video về `awaiting_review`.
  - Cảnh 2 ném `DELIVERY_NOT_CONFIRMED` → A `restricted`, không thử B, clip cảnh 1 còn, job ném `DELIVERY_NOT_CONFIRMED`.
  - Cảnh 2 trả `no_video` 3 lần → `needsFix` true, cảnh 3 vẫn chạy, `reload` được gọi 2 lần cho cảnh 2; video `awaiting_review`.
  - Ảnh: cảnh 1 và 2 cùng nhân vật có ảnh → chỉ cảnh 1 có `images`; sau khi đổi tài khoản, cảnh kế tiếp có lại `images`.
  - Video 9:16 nhận clip 1280×720 → `orientationWarning` true, vẫn được chọn.
  - `ctx.cancelled()` trả true sau cảnh 1 → không gửi cảnh 2, `close` được gọi, khóa nhả.
- [x] **Step 2:** Chạy test → FAIL.
- [x] **Step 3:** Viết code, đăng ký handler `muse_clips: (ctx) => runMuseClipsJob(ctx, playwrightMuse)`.
- [x] **Step 4:** Test PASS.

### Task 6: Action gửi Muse, tạo lại, chọn phiên bản; bảo vệ clip

**Files:**
- Create: `src/modules/studio/clip-actions.ts`, `src/modules/studio/clips.ts`
- Modify: `src/modules/studio/scene-actions.ts` (`saveScenes`, `rewriteScript`), `src/modules/studio/videos.ts` (`getVideoForUser`, `createVideo`, `deleteVideo`), `src/modules/studio/video-actions.ts` (`createVideoAction`)
- Test: Create `src/modules/studio/clips.integration.test.ts`; Modify `videos.integration.test.ts`

**Interfaces:**
- `clips.ts`: `type ClipView = { id: string; version: number; width: number; height: number; genMs: number; attempts: number; orientationWarning: boolean; createdAt: Date; accountName: string | null }`; `sceneClipState(scene, selectedClip, currentPrompt): "none" | "ok" | "stale" | "needs_fix"` (hàm thuần: `needsFix` → `needs_fix`; không có clip → `none`; `prompt` khác → `stale`; còn lại `ok`).
- `getVideoForUser` trả thêm cho mỗi cảnh `clips: ClipView[]` (mới nhất trước), `selectedClipId`, `clipState`; và cho video: `museAccountId`, `activeJob: { id; type; status } | null`. Không trả đường dẫn.
- `clip-actions.ts` (server actions, kiểm quyền, `revalidatePath`):
  - `sendToMuse(videoId)`: chỉ khi `status ∈ {"awaiting_review","editing"}`, có ít nhất 1 cảnh, `museAccountId` khác null và thuộc user (không có → `NO_MUSE_ACCOUNT`), không có job `queued|running` nào của video (`BUSY`), có ít nhất một cảnh cần chạy (`NOTHING_TO_DO`). Enqueue `muse_clips` `{}`.
  - `regenerateScene(videoId, sceneId)`: như trên nhưng payload `{ sceneIds: [sceneId] }`, bỏ kiểm `NOTHING_TO_DO`.
  - `selectClip(sceneId, clipId)`: clip phải thuộc cảnh và user; đặt `selectedClipId`.
  - `setVideoMuseAccount(videoId, accountId)`: tài khoản thuộc user; từ chối `BUSY` khi video có job đang chạy.
- `saveScenes`: cho phép thêm `status "editing"`; từ chối `BUSY` khi video có job `queued|running`. Sau khi lưu, nếu video `editing` và có cảnh `stale`/`none` thì đặt lại `awaiting_review`. Sửa `action` của cảnh `needsFix` → `needsFix = false`.
- `rewriteScript`: từ chối `HAS_CLIPS` khi video đã có bất kỳ `StudioClip` nào (UI giải thích; Claude tự quyết, tránh mất liên kết clip).
- `createVideo`/`createVideoAction`: nhận `museAccountId?: string | null`; mặc định = tài khoản `isDefault` của user; id lạ → `INVALID`.
- `deleteVideo`: sau khi xóa bản ghi, `fs.rm(videoDir(userId, videoId), { recursive: true, force: true })` (người dùng chủ động xóa cả video; Claude tự quyết, spec không nói rõ).

- [x] **Step 1: Test** (integration):
  - `sendToMuse` lần hai khi job đầu còn `queued` → `BUSY`; video không có `museAccountId` → `NO_MUSE_ACCOUNT`; mọi cảnh `ok` → `NOTHING_TO_DO`; user B gọi với video của A → `NOT_FOUND`.
  - `saveScenes` đổi `action` cảnh có clip → `clipState "stale"`, video về `awaiting_review`; xóa cảnh có clip → bản ghi `StudioClip` còn với `sceneId null`, file vẫn còn.
  - `rewriteScript` khi có clip → `HAS_CLIPS`.
  - `selectClip` với clip của cảnh khác → `NOT_FOUND`.
  - `createVideo` không truyền tài khoản → dùng tài khoản mặc định.
  - `getVideoForUser` serialize JSON không chứa `claude-storage-local`, `muse-profiles`, `.mp4`.
- [x] **Step 2:** Chạy test → FAIL.
- [x] **Step 3:** Viết code.
- [x] **Step 4:** Test PASS; các test cũ của `scene-actions`, `videos` vẫn PASS (sửa test cũ nếu chỉ vì chữ ký mới).

### Task 7: Route phát clip có HTTP Range

**Files:**
- Create: `src/app/api/studio/clips/[id]/route.ts`, `src/modules/studio/range.ts`
- Test: Create `src/modules/studio/range.test.ts`, `src/app/api/studio/clips/[id]/route.test.ts` (hoặc gộp vào `clips.integration.test.ts`)

**Interfaces:**
- `parseRange(header: string | null, size: number): { start: number; end: number } | "unsatisfiable" | null` — `null` = trả cả file; chỉ nhận một khoảng `bytes=a-b`, `bytes=a-`, `bytes=-n`; nhiều khoảng hoặc sai cú pháp → `null`; `a >= size` → `"unsatisfiable"`; `b` bị cắt về `size-1`.
- `GET`: `getStudioUser` (không có → 404), clip `findFirst({ id, userId })` (không có → 404), `fs.stat(clipPath(...))` (lỗi → 404). Header luôn có `Accept-Ranges: bytes`, `Content-Type: video/mp4`, `Cache-Control: private, max-age=3600`. Có range → 206 + `Content-Range: bytes s-e/size` + `Content-Length`, body là `Readable.toWeb(fs.createReadStream(path, { start, end }))`; `"unsatisfiable"` → 416 + `Content-Range: bytes */size`; không range → 200 cả file (stream).

- [x] **Step 1: Test** `parseRange`: `("bytes=0-99",1000)` → `{0,99}`; `("bytes=900-",1000)` → `{900,999}`; `("bytes=-100",1000)` → `{900,999}`; `("bytes=0-5000",1000)` → `{0,999}`; `("bytes=1000-",1000)` → `"unsatisfiable"`; `("bytes=0-1,5-6",1000)`, `("items=0-1",1000)`, `(null,1000)` → `null`. Route: chủ clip với `Range: bytes=0-9` → 206, body 10 byte; người khác → 404.
- [x] **Step 2:** Chạy test → FAIL.
- [x] **Step 3:** Viết code.
- [x] **Step 4:** Test PASS.

### Task 8: Giao diện

**Files:**
- Create: `src/components/studio/muse-accounts-card.tsx`, `src/components/studio/scene-clips.tsx`
- Modify: `src/app/(app)/youtube/settings/page.tsx`, `src/components/studio/new-video-form.tsx`, `src/app/(app)/youtube/new/page.tsx`, `src/components/studio/scene-editor.tsx`, `src/components/studio/scene-card.tsx`, `src/app/(app)/youtube/videos/[id]/page.tsx`, `src/components/studio/job-status.tsx` (nếu cần cho job `muse_clips`), `src/lib/i18n.ts`

**Interfaces:**
- Consumes: `MuseAccountView`, các action ở Task 4 và Task 6, `ClipView`, `clipState`, route `/api/studio/clips/<id>`.

- [x] **Step 1: Cài đặt → thẻ "Tài khoản Muse"** (đặt cạnh `MuseSettingsForm`): danh sách tên, nhãn trạng thái (đã đăng nhập / hết phiên / bị hạn chế / chưa kiểm tra) kèm thời điểm kiểm tra, sao "mặc định", nút Kiểm tra / Đăng nhập lại / Xóa (hộp xác nhận ghi rõ "xóa luôn phiên đăng nhập trên máy chủ"). Ô thêm tài khoản (tên gợi nhớ) + nút "Thêm và đăng nhập". Khi `pendingJob = "login"` hiện "Đang chờ đăng nhập trên máy chủ: đăng nhập Meta trong cửa sổ Chrome vừa mở, xong thì đóng cửa sổ (tự đóng sau 10 phút)". Poll `router.refresh()` 3 giây khi có `pendingJob`. Lỗi `BUSY`, `DUPLICATE`, `INVALID` có chữ riêng.
- [x] **Step 2: Tạo video:** select "Tài khoản Muse", chọn sẵn tài khoản mặc định; chưa có tài khoản → chữ hướng dẫn kèm link `/youtube/settings` (vẫn cho tạo video).
- [x] **Step 3: Trang video:** select tài khoản Muse ở phần thông tin (gọi `setVideoMuseAccount`, khóa khi có job). Nút "Gửi Muse" bật khi `status ∈ {awaiting_review, editing}`, không có thay đổi chưa lưu, có tài khoản, không có job; tooltip nêu lý do khi khóa; bấm → hộp xác nhận "Gửi N cảnh cho Muse" (N = số cảnh cần chạy). Bỏ nhãn "Phần 2". "Cho AI viết lại" hiện lý do khi `HAS_CLIPS`. Khi `generating_clips` (hoặc có job `muse_clips`) hiện tiến độ và log job như `ai_script` (nút hủy dùng `cancelJob` có sẵn); cảnh khóa sửa trong lúc đó.
- [x] **Step 4: Mỗi thẻ cảnh (`scene-clips.tsx`):** nhãn `clipState` (chưa có clip / có clip / đã sửa, cần tạo lại / cần sửa: "Muse 3 lần không ra video, hãy viết lại hành động"), cảnh báo hướng khung khi `orientationWarning`; `<video controls preload="metadata" src="/api/studio/clips/<id>">` cho bản được chọn; danh sách phiên bản (v1, v2… kèm thời gian tạo `genMs` dạng "1p05s", tài khoản) để chọn bản; nút "Tạo lại cảnh này" (gọi `regenerateScene`, xác nhận trước).
- [x] **Step 5:** `npm run typecheck`, `npm run lint` sạch. Chụp Playwright CLI 4 ảnh cho mỗi trang `/youtube/settings`, `/youtube/new`, `/youtube/videos/<id>` (có ít nhất một cảnh có 2 phiên bản clip; tạo dữ liệu bằng script tạm hoặc test fixture, file mp4 nhỏ bất kỳ): 1440×900 và 390×844, sáng và tối. Ảnh để ngoài Git (`D:\claude-storage-local\screenshots\studio-part-2\`). Xem từng ảnh.

### Task 9: Kiểm chứng toàn bộ và chạy thật

- [x] **Step 1:** `npm run typecheck`, `npm run lint`, `npm test` (có `DATABASE_URL_TEST`), `npm run build` đều sạch; `STUDIO_BROWSER_TESTS=1 npx vitest run src/modules/studio/muse/driver.browser.test.ts` PASS.
- [ ] **Step 2: Chạy thật (cần người dùng ngồi tại máy):** `../dev-local.bat`; thêm tài khoản Muse trên web → cửa sổ Chrome mở → người dùng đăng nhập Meta và đóng cửa sổ → trạng thái "đã đăng nhập". Tạo video 1–2 cảnh, Gửi Muse, chờ clip về, xem được và tua được trong trình duyệt; tạo lại một cảnh → có v2, chọn lại v1 được. Ghi thời gian từng clip vào báo cáo. Nếu Muse hiện màn hình hết lượt/bị chặn mới, chụp màn hình (không chứa thông tin tài khoản) để orchestrator quyết cách nhận diện (spec mục 12).
- [ ] **Step 3: Báo cáo** cho orchestrator: file đã đổi, kết quả lệnh, ảnh đã xem, kết quả chạy thật (hoặc lý do chưa chạy), bài học đề xuất cho `personal-workspace/memory.md`, các dòng cần cập nhật ở `personal-workspace/context.md` và dòng trạng thái của spec.

## Ngoài phạm vi (phần 3)

Composition Remotion, Player, 6 thao tác sửa clip, phụ đề, nhạc nền, revision, job `render`, tab "Video đã render", tải video. Nhận diện màn hình "hết lượt" của Muse (chưa có mẫu, spec mục 12). Chế độ Chrome ẩn cho `muse_clips`. Nhập profile lab cũ vào tài khoản mới.
