# Mẫu thiết kế (design patterns)

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

## Hiện trạng ngắn

- Code dùng ít mẫu thiết kế, phần lớn là hàm thuần trong module. Không có class service, không có DI container **[Code]**.
- Các mẫu lặp lại nhiều nhất: **Result type** (`{ ok: true } | { ok: false, code }`), **guard kiểm quyền ở đầu action**, **hàng đợi trong PostgreSQL**, **adapter HTTP mỏng** quanh service, và **khóa ở DB** (advisory lock, row lock, lease) **[Code]**.
- Tài liệu không ghi lý do chọn từng mẫu. Lý do trong bảng là **[Suy luận]** từ code trừ khi có ghi chú khác.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Result type | Hàm trả về object có `ok` thay vì ném lỗi, để caller xử lý lỗi bằng `if`. |
| Guard | Đoạn kiểm tra ở đầu hàm, trả lỗi sớm nếu không đủ điều kiện. |
| Repository | Lớp gom các câu truy vấn DB của một khu, để code nghiệp vụ không gọi Prisma rải rác. |
| Adapter | Lớp mỏng đổi một giao diện sang giao diện khác, ví dụ đổi Result của service thành HTTP Response. |
| Outbox / notify | Ghi sự kiện vào DB rồi báo cho bên nghe; ở đây là `CrawlEvent` + `pg_notify`. |
| Fencing token | Token kèm mỗi lần ghi, giúp chặn worker cũ đã mất lease. |
| Barrel | File `index.ts` chỉ để re-export các file khác. |

## Bảng mẫu

| Pattern | File/symbol | Vấn đề giải quyết | Cách triển khai | Đánh đổi |
|---|---|---|---|---|
| Result type | `ActionResult` (`modules/access/admin-actions.ts:13`, `modules/api-keys/types.ts:70`), `TaskServiceResult`, `PromptsServiceResult` (`prompts/data/service.ts:56`) | Lỗi nghiệp vụ là chuyện bình thường (không quyền, trùng, sai version), không nên ném exception qua ranh giới server action | Union `{ ok: true, ... } \| { ok: false, code: "FORBIDDEN" \| ... }` | Mỗi module tự định nghĩa một kiểu, mã lỗi không thống nhất (`code` ở chỗ này, `error` ở chỗ khác) **[Code]** |
| Guard kiểm quyền đầu action | `getStudioUser()`, `getTasksUser()`, `authorizePromptsRead()` (`modules/prompts/access.ts`) | Không tin sidebar hay proxy; mỗi action tự kiểm | Dòng đầu action gọi guard, `null` thì trả `FORBIDDEN` | Dễ quên ở action mới; chưa có test quét mọi action **[Suy luận]** |
| Session cache theo request | `getSessionUser = cache(...)` (`server/session.ts:10`) | Nhiều component cùng gọi session trong một request | `React.cache` | Chỉ sống trong một request, không giảm truy vấn giữa các request **[Code]** |
| Service + adapter HTTP | `modules/tasks/service.ts` (`*ForUser`), `modules/tasks/http.ts` (`result()`, dòng 31-39) | Cùng logic phục vụ cả server action (UI) và REST cho `tools/delegate-tasks.mjs` | `http.ts` parse JSON, validate zod, gọi service, map `code` → 400/403/404/409, thêm `Cache-Control: no-store` | Service 778 dòng, đang lớn dần **[Code]** |
| Repository | `modules/tasks/repository.ts`, `prompts/data/prompts-repo.ts`, `prompts/data/crawl-repo.ts`, `api-keys/api-keys-repo.ts` | Gom truy vấn và transaction | Hàm export nhận `userId`/`tx` | Studio không có repository riêng; truy vấn nằm thẳng trong action (`video-actions.ts`) **[Code]** |
| Hàng đợi trong PostgreSQL | `claimJob` (`studio/jobs.ts`), `jobs/queue.ts:26` | Có việc nền mà không thêm Redis/queue ngoài | `FOR UPDATE SKIP LOCKED`, heartbeat, `requeueStale` | Polling 2 s mỗi làn; tải DB tăng theo số worker; không có ưu tiên hay retry backoff cho Studio **[Code]** **[Suy luận]** |
| Lane (làn) | `LANE_OF` trong `studio/jobs.ts`, `runLane` (`worker/main.ts`) | Job đăng nhập Muse chạy lâu, cần trình duyệt có người nhìn, không nên chặn job AI | Ba làn `main`, `login`, `render`, mỗi làn một vòng lặp | Tài liệu cũ vẫn ghi hai làn ([domain-model.md](domain-model.md#khoảng-trống-và-đề-xuất)) |
| Lease + fencing | `acquireLease` (`crawl-repo.ts:348`), `updateSourceRunWithFencing` (`queue.ts:74-90`) | Worker treo rồi sống lại không được ghi đè worker mới | `leaseToken` so trong `WHERE`, sai thì trả `false` | Mỗi câu ghi phải nhớ dùng hàm fencing **[Code]** |
| Advisory lock theo video | `withVideoLock` (`studio/video-lock.ts`) | Hai thao tác sửa cùng một video | `pg_advisory_xact_lock` trong transaction, bắt `P2028` | Khóa giữ suốt transaction; transaction dài làm người khác chờ **[Tài liệu]** (`memory.md` 2026-11-11) |
| Optimistic concurrency | `expectedVersion` (`tasks/validation.ts:108-145`) | Agent và người cùng sửa một ticket | So `version` khi update, lệch thì `CONFLICT` | Caller phải đọc lại và thử lại |
| Idempotency key | `CrawlBatch.idempotencyKey`, `MediaAsset.idempotencyKey` (unique) | Bấm hai lần không tạo hai đợt crawl | Unique index, bắt trùng thì trả bản cũ (`crawl-repo.ts:205-311`) | Studio và Tasks chưa có **[Code]** |
| Event + notify | `CrawlEvent`, `postgres-notifier.ts`, `event-hub.ts`, `sse-stream.ts` | Log crawl realtime mà không thêm broker | Ghi DB rồi `pg_notify`; web `LISTEN` và đẩy SSE | Payload tối đa 8000 byte; nếu web rớt `LISTEN` thì client phải đọc lại từ DB **[Code]** **[Suy luận]** |
| Bridge sang tiến trình con | `studio/muse/python-bridge.ts`, crawler Python | Tận dụng code Python có sẵn (Playwright, crawler) | Spawn Python, giao thức dòng JSON (giới hạn 16 MB/dòng), `taskkill` khi hết giờ | Tiến trình con nhận toàn bộ `process.env` ([security.md](security.md#secret-và-biến-môi-trường)) **[Code]** |
| Snapshot bất biến | `StudioVideoSnapshot` (`studio/snapshot.ts`), unique `(videoId, version)` | Render demo đúng nội dung tại lúc bấm | Lưu bản chụp + `snapshotHash` | Tốn chỗ nếu bấm nhiều; chưa thấy chính sách dọn **[Suy luận]** |
| Envelope mã hóa key | `modules/api-keys/secret.ts`, `studio/secret.ts` | Không lưu key AI dạng rõ | AES-256-GCM, khóa từ `API_SECRET_KEY \|\| STUDIO_SECRET_KEY` | Đổi khóa chủ thì key cũ không giải mã được; chưa có luồng xoay khóa **[Suy luận]** |

## Ví dụ code: adapter HTTP của Tasks

```ts
// modules/tasks/http.ts:31-39
function result<T>(value: TaskServiceResult<T>, success = 200) {
  if (value.ok) return json(value, success)
  return json(
    value,
    { FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, VALIDATION: 400 }[value.code]
  )
}
```

Service không biết HTTP; route chỉ gọi `*Http`. Muốn thêm mã lỗi mới thì phải thêm vào bảng này, nếu không status sẽ là `undefined` (Response mặc định 200) **[Suy luận]**. Kiểm bằng type: `value.code` là union, TypeScript báo lỗi khi bảng thiếu khóa nếu bảng được khai báo `Record<Code, number>`; hiện bảng là object literal nên **[Chưa xác minh]** TypeScript có bắt hay không.

## Code smell

| Mùi | Nơi | Vì sao đáng lưu ý | Đề xuất |
|---|---|---|---|
| Barrel `index.ts` | `modules/prompts/import/index.ts`, `prompts/media/index.ts`, `prompts/scheduler/index.ts` | Trái rule "no `index.ts` barrels" (`personal-workspace/AGENTS.md`, mục Commands) **[Tài liệu]** **[Code]** | **[Đề xuất]** import thẳng file, xóa barrel ([optimization.md](../optimization.md#nhóm-2-personal-workspace)) |
| Kiểm key ở cột cũ | `video-actions.ts:86-92`, `scene-actions.ts:315`, `ai-settings-actions.ts:275-282` | Ba chỗ còn đọc `StudioAiSettings.apiKeyEnc`, cột mà luồng mới đã xóa | Xem [software-design.md](software-design.md#lỗ-hổng-đã-thấy) |
| Trạng thái dạng chuỗi rời | `status: "awaiting_review"` lặp ở nhiều file Studio | Gõ sai không bị bắt, không có danh sách chuẩn | **[Đề xuất]** union `VideoStatus` |
| File lớn | `tasks/service.ts` 778 dòng, `prompts/data/types.ts` 734 dòng | Khó đọc, dễ xung đột khi nhiều agent cùng sửa | Tách theo nhóm thao tác (review, checklist) khi sửa tới |
| Màu cứng | 587 class màu Tailwind palette, 29 hex tùy ý trong `components/` | Lệch token, dark mode khó đồng bộ | Xem [design-system.md](design-system.md#khoảng-trống-và-đề-xuất) |
| Kiểu Result không thống nhất | `code` vs `error` giữa các module | Client phải xử lý nhiều dạng | **[Đề xuất]** một kiểu chung khi làm module mới, không cần sửa hàng loạt |
| Hai cơ chế cập nhật UI | Crawl dùng SSE, Studio polling `router.refresh()` 2 s (`job-status.tsx:241-247`) | Studio refresh cả trang mỗi 2 s khi có job | Chỉ đổi khi đo thấy chậm ([system-design.md](system-design.md#kế-hoạch-đo)) |

## Khi nào nên cải thiện

- Thêm module mới: dùng lại Result type, guard, repository như Tasks; không tạo mẫu mới.
- Thêm loại job nền: thêm vào `JobType` và `LANE_OF`, không dựng hàng đợi thứ hai.
- Chỉ thêm broker (Redis, NATS) khi đo thấy polling DB là nút thắt, không làm trước.

## Bài học và câu hỏi tự kiểm tra

Bài học: dự án dựa vào PostgreSQL cho cả hàng đợi, khóa, sự kiện và idempotency. Ít thành phần phải vận hành, đổi lại mọi thứ phụ thuộc một DB.

1. `SKIP LOCKED` khác `NOWAIT` thế nào, và vì sao hàng đợi chọn `SKIP LOCKED`?
2. Nếu bỏ `leaseToken` khỏi `WHERE`, kịch bản lỗi nào xảy ra?
3. Một route mới quên gọi guard. Lớp nào còn chặn được, và lớp nào không?
4. Vì sao service Tasks trả Result thay vì ném lỗi?
