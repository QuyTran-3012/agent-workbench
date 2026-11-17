# Hợp đồng API (route handler và server action)

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

## Hiện trạng ngắn

- **14 file route handler** dưới `app/src/app/api/` và **14 file server action** (`"use server"`, 75 hàm export) **[Code]**.
- REST thật chỉ có ở **Tasks** (cho `tools/delegate-tasks.mjs`). Các route khác phục vụ file (ảnh, clip, video demo, media prompt), SSE log crawl, iframe knowledge graph và Better Auth **[Code]**.
- Xác thực mọi nơi bằng cookie phiên Better Auth. Không có API key hay token riêng: bảng `TaskApiToken` đã bị xóa (migration `20261113143000_remove_task_api_tokens`) **[Code]** **[Tài liệu]** (`personal-workspace/memory.md` 2026-11-13).
- Không có OpenAPI hay schema API công bố. Hợp đồng nằm trong zod (`modules/tasks/validation.ts`) và kiểu TypeScript **[Code]**.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Route handler | `route.ts` export `GET`/`POST`…; một URL thật. |
| Server action | Hàm `"use server"` gọi từ form/client; Next gửi POST tới chính trang, không có URL công khai cố định. |
| Range request | Header `Range: bytes=…`; server trả 206 một phần file, dùng để tua video. |
| SSE | Server-Sent Events: kết nối HTTP giữ mở, server đẩy dòng `data:`. |
| Idempotent | Gọi lại nhiều lần cho cùng kết quả như một lần. |
| Pagination | Chia danh sách thành trang (`page`, `pageSize`). |

## Danh mục route handler

| Route | Method | Caller | Auth / quyền | Vào | Ra / lỗi |
|---|---|---|---|---|---|
| `/api/auth/[...all]` | GET, POST | `lib/auth-client.ts`, form đăng nhập/đăng ký | Better Auth (`toNextJsHandler(auth)`) | Theo Better Auth | Theo Better Auth; rate limit ([security.md](security.md#xác-thực-và-phiên)) |
| `/api/admin/knowledge-graph` | GET | `components/admin/` (iframe) | `getSessionUser` + `isAdmin`, sai thì 404 | Query theme | HTML graph, header CSP, sandbox, `nosniff` |
| `/api/prompts/media/[id]` | GET, HEAD | Thẻ ảnh/video trong kho prompt | `handleMediaRequest` (`prompts/media/serve.ts`); không quyền thì 404 | `id` | File media |
| `/api/resources/crawling-data/jobs/[id]/events` | GET | `usePipelineRealtime` (EventSource) | `authorizePromptsRead()`: 401 `UNAUTHENTICATED`, 403 `FORBIDDEN` | `id` batch | `text/event-stream`, heartbeat 15 s; `dynamic = "force-dynamic"`, `runtime = "nodejs"` |
| `/api/studio/assets/[id]` | GET | Thư viện nhân vật/bối cảnh | `getStudioUser` + `userId` khớp, sai thì 404 | `id` | Ảnh |
| `/api/studio/clips/[id]` | GET | Player clip | như trên | `id`, `Range` | 200/206/416 (`studio/range.ts`) |
| `/api/studio/demos/[id]` | GET | Player demo, nút tải | như trên | `id`, `Range` | 200/206/416, `Content-Disposition` (tên file từ `studio/demo-filename.ts`, đang sửa trong working tree) |
| `/api/tasks` | GET, POST | `tools/delegate-tasks.mjs` | `getTasksUser()` | GET: query `TaskListQuerySchema.strict()`; POST: `CreateTaskInputSchema` | Xem [API Tasks](#api-tasks) |
| `/api/tasks/[id]` | GET, PATCH | như trên | như trên | PATCH: `UpdateTaskInputSchema` (có `expectedVersion`) | |
| `/api/tasks/[id]/claim` | POST | như trên | như trên | `expectedVersion` | |
| `/api/tasks/[id]/comments` | POST | như trên | như trên | `AddTaskCommentInputSchema` | |
| `/api/tasks/[id]/review` | POST | như trên | như trên | `action`: `claim` / `approve` / `reject` | |
| `/api/tasks/by-key/[ticketKey]` | GET | như trên | như trên | `TASK-001` | |
| `/api/tasks/identity` | GET | như trên | như trên | — | `{ role: "session", permissions: [planner, reviewer, executor], agent: null, user }` |

Tất cả **[Code]** từ các file `route.ts` và module chúng gọi.

## API Tasks

Luồng chung: route → hàm `*Http` (`modules/tasks/http.ts`) → service `*ForUser` (`modules/tasks/service.ts`) → repository.

### Lỗi

| `code` | HTTP | Khi nào |
|---|---|---|
| `FORBIDDEN` | 403 | Không có phiên, hoặc không có quyền module `tasks`. **Không có 401** |
| `INVALID_JSON` | 400 | Thân không phải JSON |
| `VALIDATION` | 400 | zod từ chối, kể cả query lạ (vì `.strict()`) |
| `NOT_FOUND` | 404 | Không có, hoặc không thuộc owner |
| `CONFLICT` | 409 | `expectedVersion` lệch, hoặc chuyển trạng thái không hợp lệ |

Mọi phản hồi có `Cache-Control: no-store` (`http.ts` `json()`). Ghi thành công thì `invalidate()` gọi `revalidatePath` cho `/`, `/tasks`, `/tasks/{key}` (`http.ts:87-91`) **[Code]**.

### Phân trang

`page`/`pageSize`, mặc định 20, tối đa 50 (`TASK_LIST_MAX_PAGE_SIZE`, `tasks/types.ts:84-85`) **[Code]**. Kiểu offset: dữ liệu đổi giữa hai lần gọi thì có thể lặp hoặc sót ticket **[Suy luận]**.

### Idempotency và đồng thời

- Các lệnh sửa cần `expectedVersion` (số nguyên ≥ 1). Gọi lại cùng `expectedVersion` sau khi lần đầu thành công sẽ nhận 409, không ghi hai lần. Đây là cơ chế chống ghi đè, không phải idempotency key: client không phân biệt được "đã thành công" với "người khác vừa sửa" nếu không đọc lại **[Suy luận]**.
- `POST /api/tasks` (tạo) không có idempotency key; gửi lại sẽ tạo ticket thứ hai **[Code]**.

### Ví dụ

```http
POST /api/tasks/abc123/claim
Cookie: better-auth.session_token=<phiên>
Content-Type: application/json

{ "expectedVersion": 3 }
```

```json
// 409
{ "ok": false, "code": "CONFLICT" }
```

Hình dạng thành công là `{ ok: true, data: TaskDetailDTO }` theo `TaskServiceResult` **[Code]**. Ví dụ trên viết tay, chưa chạy thử.

## Server action

| File | Hàm | Guard | Ghi chú |
|---|---|---|---|
| `modules/access/admin-actions.ts` | `toggleModule`, `banUser`, `unbanUser`, `setUserPassword` | admin | `ActionResult` |
| `modules/access/ai-office-demo-action.ts` | `runDeepSeekDemo` | admin (`isAdmin`) | Gọi `https://modelapi.vn/v1/chat/completions` với key người dùng nhập; giới hạn key 512, prompt 2000, kết quả cắt 12000 ký tự |
| `modules/account/avatar-actions.ts` | `setAvatar` | phiên | `isValidAvatar` |
| `modules/api-keys/actions.ts` | 11 hàm: tạo/sửa/xóa provider, model, `revealApiProviderKeyAction`, `testApiProviderConnectionAction`, `saveStudioAiSelectionAction`… | phiên + owner | Reveal cần hộp xác nhận ở UI **[Tài liệu]** |
| `modules/studio/ai-settings-actions.ts` | `saveAiSettings`, `saveMuseSettings`, `checkAiConnection`, `pollAiCheckJob` | `getStudioUser` | `checkAiConnection` kiểm cột cũ ([software-design.md](software-design.md#lỗ-hổng-đã-thấy)) |
| `modules/studio/video-actions.ts` | `createVideoAction`, `deleteVideoAction` | `getStudioUser` | Tạo job `ai_script` |
| `modules/studio/scene-actions.ts` | `updateVideoCast`, `saveScenes`, `rewriteScript`, `cancelJob` | `getStudioUser` + `withVideoLock` | |
| `modules/studio/clip-actions.ts` | `sendToMuse`, `regenerateScene`, `selectClip`, `setVideoMuseAccount` | `getStudioUser` + lock | Chỉ khi video `awaiting_review`/`editing` |
| `modules/studio/demo-actions.ts` | `requestDemoRender`, `cancelDemoRender`, `getVideoPlayerData` | `getStudioUser` | `FOR UPDATE` trên `studio_jobs` (dòng 169) |
| `modules/studio/library-actions.ts` | `saveLibraryItem`, `deleteLibraryItem` | `getStudioUser` | `sniffImage`, 5 MB |
| `modules/studio/muse-account-actions.ts` | 5 hàm tài khoản Muse | `getStudioUser` | Tạo job làn `login` |
| `modules/tasks/actions.ts` | 18 hàm (CRUD, checklist, comment, board, review) | `getTasksUser` (qua service) | Dùng chung service với REST |
| `components/prompts/catalog/actions.ts` | 7 hàm (yêu thích, ghi chú, lưu trữ, override, taxonomy) | prompts access | |
| `components/prompts/crawl/crawl-actions.ts` | 9 hàm (chạy, hủy, thử lại, lịch, nhập legacy) | prompts admin | Gọi `modules/prompts/jobs/actions.ts` |

Tất cả **[Code]**. Cột Guard tóm từ đầu mỗi hàm và tên module, chưa đọc hết 75 hàm **[Suy luận]** cho từng hàm cụ thể.

Hai file action nằm trong `components/` thay vì `modules/` (khác quy ước "logic ở modules") **[Code]**.

## Khoảng trống và đề xuất

| Vấn đề | Đề xuất | Khi nào |
|---|---|---|
| Không phân biệt "chưa đăng nhập" (401) với "không có quyền" (403) ở Tasks | Trả 401 khi không có phiên, để tool biết cần đăng nhập lại | Khi `delegate-tasks.mjs` cần thông báo rõ hơn |
| Tạo ticket không idempotent | Header `Idempotency-Key` lưu theo owner | Khi agent tự tạo ticket và có retry |
| Mã lỗi không thống nhất (`code` vs `error`) giữa module | Một kiểu chung cho module mới | Khi thêm API công khai |
| Không có tài liệu API máy đọc được | Sinh OpenAPI từ zod nếu có client thứ hai ngoài `delegate-tasks.mjs` | Chưa cần |
| Offset pagination | Cursor `(updatedAt, ticketNumber)`; index đã có sẵn thứ tự này | Khi danh sách lớn hoặc đổi nhanh |

## Bài học và câu hỏi tự kiểm tra

Bài học: server action cũng là một endpoint POST công khai. Ai đoán được action id thì gọi được, nên guard phải nằm trong action, không trong component gọi nó.

1. Vì sao route file trả 404 còn API Tasks trả 403 khi không có quyền?
2. Agent gọi `claim` hai lần do mạng chập chờn. Lần hai nhận gì, và agent nên làm gì tiếp?
3. Thêm một query param mới cho `GET /api/tasks` mà quên sửa schema thì chuyện gì xảy ra?
4. SSE route đặt `runtime = "nodejs"`. Vì sao không chạy được ở edge runtime?
