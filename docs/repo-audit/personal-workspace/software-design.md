# Thiết kế phần mềm

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

## Hiện trạng ngắn

- Next.js App Router. Trang là Server Component, đọc dữ liệu trực tiếp qua module. Ghi dữ liệu qua **server action** (14 file `"use server"`) và một số **route handler** cho file, SSE và API Tasks **[Code]**.
- Logic nghiệp vụ nằm ở `src/modules/<khu>/`, hạ tầng (Prisma, Better Auth, session) ở `src/server/`. Việc nền chạy trong hai tiến trình riêng: `worker/main.ts` (Studio) và `worker/prompts-main.ts` (crawl) **[Code]**.
- Không có lớp cache dữ liệu riêng. Sau khi ghi, action gọi `revalidatePath` (14 file) và trang render lại **[Code]**.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Server Component | Component React chạy trên server, đọc DB được, không gửi JS của nó xuống trình duyệt. |
| Server action | Hàm `"use server"` mà form/client gọi như hàm thường; Next biến nó thành một POST. |
| Route handler | File `route.ts`, trả `Response` cho một URL, dùng cho REST, file, SSE. |
| `revalidatePath` | Báo Next bỏ bản render cũ của một đường dẫn để lần sau render lại. |
| Trust boundary | Ranh giới mà dữ liệu từ ngoài đi vào; phải kiểm ở đây. |

## Trách nhiệm từng module

| Module | Trách nhiệm | Điểm vào chính |
|---|---|---|
| `server/` | Prisma client (`db.ts`), cấu hình Better Auth (`auth.ts`), `getSessionUser` (`session.ts`) | dùng khắp nơi |
| `modules/access` | Quyền module (`can-access.ts`, `user-modules.ts`), admin duy nhất (`admin-guard.ts`, `promote.ts`), action admin | `admin-actions.ts` |
| `modules/account` | Ảnh đại diện | `avatar-actions.ts` |
| `modules/api-keys` | Nhà cung cấp AI, model, mã hóa key, test kết nối, di trú key cũ | `actions.ts`, `api-keys-repo.ts` |
| `modules/tasks` | Ticket, review, checklist, bình luận; dùng chung cho UI và REST | `service.ts`, `http.ts`, `actions.ts` |
| `modules/studio` | Video, cảnh, clip Muse, thư viện, job, demo render | `*-actions.ts`, `jobs.ts`, `muse/` |
| `modules/prompts` | Kho prompt, crawl, nhập legacy, media, lịch chạy | `data/`, `jobs/`, `import/`, `media/`, `scheduler/` |
| `modules/realtime` | `pg_notify`, `LISTEN`, SSE, hook client | `event-hub.ts`, `sse-stream.ts`, `use-pipeline-realtime.ts` |
| `modules/today` | Tổng hợp trang Hôm nay | `service.ts` |
| `modules/roadmap` | Dữ liệu lộ trình tĩnh | `data/` |

## Kiểm tra dữ liệu (validation) nằm ở đâu

- **Server action Studio**: kiểm tay từng trường (trim, độ dài, danh sách giá trị), ví dụ `createVideoAction` (`studio/video-actions.ts`) **[Code]**.
- **Tasks**: zod trong `tasks/validation.ts`, `.strict()` cho query (`TaskListQuerySchema`), parse ở `http.ts` và `actions.ts` **[Code]**.
- **Prompts**: zod cho giao thức IPC với crawler (`jobs/protocol.ts`) và chuẩn hóa (`data/normalize.ts`) **[Code]**.
- **Upload**: `isValidAvatar` (data URL png/jpeg/webp, giới hạn độ dài) và `sniffImage` (magic bytes, 5 MB) trong `studio/assets.ts` **[Code]**.
- **DB**: CHECK constraint cho Tasks, crawl, role, email (migration) là lớp cuối **[Code]**.
- Chỉ 4 file trong `modules/` import zod. Studio không dùng schema chung, nên quy tắc kiểm nằm rải trong action **[Code]**.

## Xử lý lỗi

- Lỗi nghiệp vụ: trả Result `{ ok: false, code }` ([design-patterns.md](design-patterns.md#bảng-mẫu)). UI đọc `code` và dịch qua `lib/i18n.ts` **[Code]**.
- Lỗi HTTP Tasks: map `code` sang 400/403/404/409 (`tasks/http.ts:31-39`), JSON hỏng thì 400 `INVALID_JSON` **[Code]**.
- Route file: không có quyền hoặc không thuộc owner thì trả **404**, không phải 403, để không lộ id tồn tại (`studio/assets/[id]`, `prompts/media/serve.ts`) **[Code]**.
- Job nền: lỗi ghi vào `StudioJob.error` và `status = failed`; worker bắt lỗi trong vòng lặp, ngủ 2 s rồi chạy tiếp (`worker/main.ts`) **[Code]**.
- UI: chỉ `tasks/` có `error.tsx`. Studio và Resources không có error boundary riêng, cũng không có `error.tsx` toàn cục ([design-system.md](design-system.md#trạng-thái-loading-empty-error)) **[Code]**.

## State, cache và làm mới

| Lớp | Cơ chế | Bằng chứng |
|---|---|---|
| Session trong một request | `React.cache` | `server/session.ts:10` |
| Session giữa các request | Better Auth đọc DB mỗi lần, `session.cookieCache` tắt | `server/auth.ts` |
| Trang sau khi ghi | `revalidatePath` + `redirect` | `video-actions.ts:118,129` |
| Studio đang có job | `router.refresh()` mỗi 2 s | `components/studio/job-status.tsx:241-247` |
| Crawl đang chạy | SSE + `EventSource` tự kết nối lại | `modules/realtime/` |
| State giao diện | `useState`, `useTransition`, `useActionState` (24 file client) | `components/` |
| Theme, ngôn ngữ | next-themes (localStorage), cookie locale | `components/theme-provider.tsx`, `lib/i18n.ts` |

Không có `unstable_cache`, `revalidateTag` hay `"use cache"` trong `modules/`, `server/`, `lib/` **[Code]**. Mọi trang đọc DB mới mỗi lần render. Đơn giản và đúng, đổi lại tải DB tăng theo lượt xem **[Suy luận]**.

## Lần theo dữ liệu: claim một ticket qua REST

1. `tools/delegate-tasks.mjs` gửi `POST /api/tasks/{id}/claim` kèm cookie phiên và `{ expectedVersion }` **[Tài liệu]** (`docs/delegate-tasks-tool.md`).
2. `app/api/tasks/[id]/claim/route.ts` gọi `claimHttp` (`tasks/http.ts`).
3. `claimHttp` đọc JSON (lỗi thì 400 `INVALID_JSON`), parse zod (lỗi thì 400 `VALIDATION`).
4. Gọi `claimTaskForUser` (`tasks/service.ts:604`). Service gọi `getTasksUser()` (`tasks/access.ts:21`); không có phiên hoặc không có quyền module thì `FORBIDDEN` → **403** (không phải 401).
5. Service kiểm task thuộc `ownerId`, `assignedAgent` khớp agent, trạng thái hợp lệ, `version === expectedVersion`; lệch thì `CONFLICT` → 409.
6. Repository cập nhật `status = in_progress`, tăng `version`, ghi `TaskHistory` trong một transaction (`tasks/repository.ts`).
7. `result()` trả JSON với `Cache-Control: no-store`.

Bước 5 và 6 tóm tắt từ tên hàm và cấu trúc, chưa đọc từng dòng **[Suy luận]**.

## Hướng dẫn thêm một tính năng

1. Đọc phần liên quan trong `design-system.md` / `design-architecture.md` của dự án (rule trong `personal-workspace/AGENTS.md`).
2. Chạy `./tools/graphify.ps1 query "<câu hỏi>"` trước khi đọc code (rule Graphify).
3. Đặt logic vào `src/modules/<khu>/`. Import thẳng file, không tạo `index.ts`.
4. Server action: guard ở dòng đầu (`getStudioUser`, `getTasksUser`, `authorizePromptsRead`), lọc mọi truy vấn theo `userId`/`ownerId`, trả Result.
5. Đổi schema: `npm run db:migrate -- --name <tên>`, thêm CHECK nếu trường là tập giá trị cố định.
6. Việc chạy lâu: thêm `JobType` và làn trong `studio/jobs.ts`, đừng chạy trong request.
7. Test: unit cạnh file; nếu chạm DB thì integration test có guard tên `personal_workspace_test` ([testing-strategy.md](testing-strategy.md#cơ-sở-dữ-liệu-test)).
8. Trước khi bàn giao: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, rồi `graphify update .`.

## Lỗ hổng đã thấy

### 1. Studio chặn tạo video bằng cột key cũ

**[Code]**:

- `createVideoAction` (`studio/video-actions.ts:86-92`) đọc `prisma.studioAiSettings.findUnique({ select: { apiKeyEnc: true } })`, rỗng thì trả `NO_AI_KEY`. `scene-actions.ts:315` và `checkAiConnection` (`ai-settings-actions.ts:275-282`) làm tương tự.
- `migrateLegacyStudioAiSettings` (`api-keys/api-keys-repo.ts:100-150`) chuyển key cũ sang một `ApiProvider` mới, rồi đặt `apiKeyEnc = null`. Hàm này chạy ngầm trong `listApiProviders` (mở `/settings/api-keys` hoặc `/youtube/settings`), `getSelectedScriptwriterAi` và `getSelectedScriptwriterAiCredentials`.
- `saveAiSettings` không còn ghi `apiKeyEnc`.

**[Suy luận, chưa xác minh]**: sau khi người dùng mở trang cài đặt (hoặc chỉ nhập key ở trang API Keys mới), ba action trên sẽ luôn báo thiếu key, dù job viết kịch bản (`studio/ai-settings.ts:112`) lấy được key qua đường mới.

**[Đề xuất]**: viết integration test tái hiện trước (user chỉ có `ApiProvider`, gọi `createVideoAction`), rồi đổi ba chỗ kiểm sang `getSelectedScriptwriterAiCredentials(userId)`. Chỉ xóa cột sau khi không còn ai đọc nó ([data-architecture.md](data-architecture.md#vòng-đời-dữ-liệu)).

### 2. Không có error boundary cho Studio và Resources

Lỗi ném ra khi render trang Studio rơi về trang lỗi mặc định của Next **[Code]** (không có `error.tsx` ngoài `tasks/`). **[Đề xuất]** thêm `(app)/error.tsx` chung.

### 3. Trạng thái video không có nguồn chung

Xem [domain-model.md](domain-model.md#khoảng-trống-và-đề-xuất).

### 4. Scope realtime khai báo mà chưa dùng

`studio_job`, `ai_pipeline` trong `realtime/contracts.ts:1` chưa nơi nào phát **[Code]**. Không phải lỗi, nhưng người đọc dễ tưởng Studio đã có realtime.

## Khi nào nên cải thiện

- Khi thêm module thứ ba cần realtime: chuyển Studio sang SSE dùng lại `modules/realtime`, bỏ polling.
- Khi một trang danh sách chậm: đo trước ([system-design.md](system-design.md#kế-hoạch-đo)), rồi mới cân nhắc cache.
- Khi Studio thêm nhiều action: gom validation thành schema zod như Tasks.

## Bài học và câu hỏi tự kiểm tra

Bài học: ranh giới tin cậy thật nằm ở từng server action và route, không ở sidebar hay proxy. Mỗi điểm vào phải tự kiểm quyền và tự lọc theo owner.

1. Server action khác route handler ở đâu về cách gọi, CSRF và cách trả lỗi?
2. Vì sao route file trả 404 thay vì 403 khi không thuộc owner?
3. Nếu bật `session.cookieCache`, điều gì đổi khi admin ban một người dùng?
4. Lần theo luồng claim: bước nào chặn hai agent cùng claim một ticket?
