# Kiến trúc dữ liệu

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

## Hiện trạng ngắn

- Một PostgreSQL 17, truy cập qua Prisma 7.10.1. Schema ở `app/prisma/schema.prisma` (khoảng 890 dòng, 38 model), 18 migration từ `20261108150520_auth_init` đến `20261113181500_add_api_provider_models` **[Code]**.
- File lớn (ảnh, clip, video demo, media prompt) nằm ngoài DB và ngoài git, trong thư mục cấu hình bằng biến môi trường (`STUDIO_STORAGE_DIR`, `PROMPT_MEDIA_ROOT`…). DB chỉ giữ đường dẫn, kích thước, hash **[Code]**.
- Ba môi trường DB: dev `personal_workspace` (PostgreSQL trên Windows), test `personal_workspace_test`, và Postgres trong Docker Compose (volume `app_db-data`) **[Tài liệu]** (`personal-workspace/AGENTS.md`).
- Tài liệu này đọc schema, migration và code. Không kết nối DB thật, nên dữ liệu thực tế (số dòng, kích thước) **[Chưa xác minh]**.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Migration | File SQL đổi schema theo thứ tự thời gian; Prisma ghi lại cái nào đã chạy. |
| Partial unique index | Unique chỉ áp cho một phần dòng, ví dụ chỉ dòng có `role = 'admin'`. |
| CHECK constraint | Điều kiện DB kiểm cho mỗi dòng, ví dụ `status IN (...)`. |
| Cascade | Xóa bản ghi cha thì DB tự xóa bản ghi con. `SetNull` thì đặt khóa ngoại về null. |
| Transaction | Nhóm câu lệnh thành công hết hoặc không gì cả. |
| Row lock | `SELECT … FOR UPDATE` khóa dòng tới hết transaction. |
| Soft delete | Đánh dấu `archivedAt` thay vì xóa thật. |

## ERD

Sơ đồ HTML (archify): [access](diagrams/erd-access.html), [tasks](diagrams/erd-tasks.html), [studio](diagrams/erd-studio.html), [prompts](diagrams/erd-prompts.html). Bản HTML vẽ đủ bảng và khóa ngoại theo `schema.prisma`, chia theo khu.

Rút gọn, chỉ giữ quan hệ chính. Đối chiếu với các dòng `@relation` trong schema (lần kiểm 2026-11-14) **[Code]**.

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Account : has
  User ||--o{ UserModule : granted
  User ||--o| StudioAiSettings : owns
  User ||--o{ ApiProvider : owns
  ApiProvider ||--o{ ApiProviderModel : has
  StudioAiSettings }o--o| ApiProvider : selectedProvider
  StudioAiSettings }o--o| ApiProviderModel : selectedModel
  User ||--o{ StudioAsset : owns
  User ||--o{ StudioLibraryItem : owns
  StudioLibraryItem }o--o| StudioAsset : image
  User ||--o{ StudioMuseAccount : owns
  User ||--o{ StudioVideo : owns
  StudioVideo }o--o| StudioMuseAccount : uses
  StudioVideo ||--o{ StudioScene : has
  StudioScene ||--o{ StudioClip : clips
  StudioScene |o--o| StudioClip : selectedClip
  StudioVideo ||--o{ StudioClip : has
  StudioVideo ||--o{ StudioJob : has
  StudioVideo ||--o{ StudioVideoSnapshot : has
  StudioVideoSnapshot ||--o{ StudioDemoRender : renders
  StudioDemoRender |o--o| StudioJob : job
  User ||--o{ Task : owns
  Task ||--o{ TaskComment : has
  Task ||--o{ TaskHistory : has
  Task ||--o{ TaskChecklistItem : has
  Task ||--o{ TaskTicketLabel : tagged
  TaskLabel ||--o{ TaskTicketLabel : used
  PromptSource ||--o{ PromptEntry : has
  PromptEntry ||--o{ PromptRevision : versions
  PromptEntry |o--o| PromptRevision : currentRevision
  PromptRevision ||--o{ PromptMedia : has
  PromptMedia }o--o| MediaAsset : asset
  PromptEntry ||--o{ PromptUserState : per_user
  PromptEntry ||--o{ PromptEntryTag : tagged
  PromptEntry ||--o{ PromptEntryCategory : categorized
  CrawlBatch ||--o{ CrawlSourceRun : has
  PromptSource ||--o{ CrawlSourceRun : runs
  CrawlSourceRun ||--o{ CrawlWorkItem : has
  CrawlBatch ||--o{ CrawlEvent : logs
  PromptRevision }o--o| CrawlBatch : batch
```

Còn thiếu trong sơ đồ: `Verification`, `PromptAdminOverride`, `PromptCategory`, `PromptTag`, quan hệ người dùng với `CrawlBatch` (triggeredBy, cancelRequestedBy) và `PromptEntry.archivedBy`.

## Ràng buộc và index đáng chú ý

| Bảng | Ràng buộc / index | Ý nghĩa | Nguồn |
|---|---|---|---|
| `users` | `users_single_admin` (partial unique), CHECK role, CHECK email chữ thường | Một admin; email chuẩn hóa | migration `auth_init` |
| `studio_videos` | unique `(userId, index)` | Số thứ tự video theo user | `schema.prisma:171` |
| `studio_scenes` | `selectedClipId` unique | Một clip chỉ được chọn cho một cảnh | `schema.prisma:186` |
| `studio_clips` | unique `(sceneId, version)` | Version clip không trùng trong cảnh | `schema.prisma:239` |
| `studio_jobs` | index `(lane, status, createdAt)` | Phục vụ `claimJob` theo làn | `schema.prisma:267` |
| `studio_muse_accounts` | unique `(userId, name)`, partial unique mặc định | Một tài khoản mặc định | `schema.prisma:213`, migration |
| `studio_video_snapshots` | unique `(videoId, version)`, index `(videoId, snapshotHash)` | Tìm snapshot trùng nội dung | `schema.prisma:291-293` |
| `tasks` | `ticketKey` unique, CHECK `^TASK-[0-9]{3,}$`, CHECK status, CHECK `version >= 1`, 5 index bắt đầu bằng `ownerId` | Danh sách theo owner, lọc, sắp xếp | `schema.prisma:385-408` |
| `api_provider_models` | unique `(providerId, modelKey)` | Không trùng model trong provider | `schema.prisma:106` |
| `prompt_entries` | unique `(sourceId, sourceIdentity)`, 13 index | Upsert theo danh tính nguồn; nhiều kiểu lọc danh sách | `schema.prisma:572-585` |
| `crawl_batches` | `idempotencyKey` unique | Không tạo trùng đợt | `schema.prisma:757` |
| `crawl_source_runs` | unique `(batchId, sourceId)`, unique `(sourceId, scheduledSlot)`, partial unique một run active mỗi nguồn, index `(status, leaseExpiresAt)` | Lịch không chạy trùng; reaper tìm lease hết hạn | `schema.prisma:830-833`, migration dòng 592 |
| `crawl_work_items` | unique `(sourceRunId, itemKey, operation)`, index `(status, nextAttemptAt)` | Không tạo trùng việc; claim việc đến hạn | `schema.prisma:861-863` |

Studio và `ApiProvider.status` không có CHECK cho trạng thái **[Code]**.

## Transaction và đồng thời

- 20 file trong `src/modules/` dùng `$transaction` (không tính test và client sinh ra) **[Code]**.
- Kỹ thuật khóa ([design-patterns.md](design-patterns.md#bảng-mẫu)):
  - `FOR UPDATE SKIP LOCKED` khi nhận job (`studio/jobs.ts` `claimJob`, `prompts/jobs/queue.ts:26`).
  - `FOR UPDATE` trên `studio_jobs` khi tạo demo render (`demo-actions.ts:169`).
  - `pg_advisory_xact_lock` theo video (`studio/video-lock.ts`).
  - Lease + fencing cho crawl run (`crawl-repo.ts:348`, `queue.ts:74-90`).
  - `expectedVersion` cho Tasks.
- Thử lại một run đã kết thúc: đưa run về `queued` trong cùng transaction với work item **[Tài liệu]** (`personal-workspace/memory.md` 2026-11-13).

## Migration

- Tạo: `npm run db:migrate -- --name <tên>` (chỉ local). Áp dụng: `npm run db:deploy`. Container web chạy `db:deploy` trước `next start` (Dockerfile) **[Code]**.
- Migration có SQL viết tay cho thứ Prisma không biểu diễn được: partial unique index, CHECK **[Code]**.
- Có migration xóa bảng: `20261113143000_remove_task_api_tokens` **[Code]**. Không thấy migration nào có bước down/rollback; Prisma không sinh down **[Code]**.
- Rule: không dùng reset hay `--accept-data-loss` trừ khi người dùng yêu cầu rõ **[Tài liệu]**.

## Seed

- `prisma/seed.ts`: dừng với `LOCAL_SEED_ONLY` khi `NODE_ENV === "production"`; cần `SEED_USER_PASSWORD`, thiếu thì `SEED_PASSWORD_REQUIRED`; không tạo session dùng được **[Code]** (`seed.ts:6-25`).
- Chạy: `npm run db:seed` (`prisma.config.ts`: `tsx prisma/seed.ts`).

## Tách môi trường

| Môi trường | DB | Cách chọn | Rủi ro |
|---|---|---|---|
| Dev | `personal_workspace` trên Windows | `DATABASE_URL` trong `app/.env` | — |
| Test | `personal_workspace_test` | `tests/setup.ts` đè `DATABASE_URL` bằng `DATABASE_URL_TEST`; thiếu thì dùng URL giả cổng 1 | Một số test chỉ kiểm có biến chứ không kiểm tên DB ([testing-strategy.md](testing-strategy.md#cơ-sở-dữ-liệu-test)) |
| Compose | Postgres 17 trong volume `app_db-data`, cổng không publish | `docker-compose.yml` | Mật khẩu DB mặc định trong compose (chỉ hợp cho local) |
| Production | Chưa có | — | `context.md`: "chưa có hạ tầng production" **[Tài liệu]** |

## Vòng đời dữ liệu

- **Xóa user**: phần lớn bảng con có `onDelete: Cascade` theo `userId`/`ownerId` (Studio, Tasks, ApiProvider, Session…). Prompt và crawl thì `SetNull` cho người tạo/lưu trữ, nên dữ liệu kho prompt còn lại khi xóa user **[Code]**.
- **File ngoài DB**: khi cascade xóa `StudioClip`/`StudioDemoRender`, file trên đĩa có bị xóa không thì **[Chưa xác minh]** (chưa thấy hook xóa file theo cascade). Profile Muse mồ côi được dọn lúc worker khởi động (`cleanupOrphanMuseProfiles`) **[Code]**.
- **Soft delete**: `Task.archivedAt`, `PromptEntry.archivedAt` (+ `archivedById`). Index đều bắt đầu bằng `archivedAt` hoặc có nó **[Code]**.
- **Lịch sử**: `TaskHistory`, `PromptRevision`, `CrawlEvent` chỉ thêm, chưa thấy chính sách dọn hay giới hạn tuổi **[Code]** **[Suy luận]**.
- **Key AI**: lưu mã hóa (`ApiProvider`), chỉ giữ `last4` dạng rõ. Cột cũ `StudioAiSettings.apiKeyEnc` vẫn còn và ba chỗ vẫn đọc nó ([software-design.md](software-design.md#lỗ-hổng-đã-thấy)). **[Đề xuất]** đổi ba chỗ đọc trước, sau đó mới viết migration xóa cột.
- **Sao lưu**: runbook prompt mô tả `pg_dump` cùng thời điểm với thư mục media, thư mục đích trong `D:\claude-storage-local\backups\` **[Tài liệu]** (`docs/prompt-crawl/prompt-crawl-runbook.md`). Chưa có hướng dẫn backup cho Studio, chưa thấy lịch tự động ([system-design.md](system-design.md#sao-lưu-và-khôi-phục)).

## Khoảng trống và đề xuất

| Vấn đề | Đề xuất | Khi nào |
|---|---|---|
| Trạng thái Studio không có CHECK | Thêm CHECK sau khi gom union `VideoStatus` | Khi sửa máy trạng thái video |
| File không bị dọn khi xóa bản ghi | Job dọn file mồ côi so với DB | Khi đĩa đầy hoặc trước khi có nhiều người dùng |
| Bảng log tăng mãi | Giới hạn tuổi `CrawlEvent` | Khi bảng lớn, đo bằng `pg_total_relation_size` |
| Backup chỉ có cho prompt | Một script backup DB + hai thư mục storage | Trước khi lưu dữ liệu khó tạo lại |

## Bài học và câu hỏi tự kiểm tra

Bài học: các invariant quan trọng nhất nằm trong SQL viết tay của migration, không nằm trong `schema.prisma`. Đọc schema thôi thì sẽ bỏ sót chúng.

1. `users_single_admin` không có trong `schema.prisma`. Vậy làm sao biết nó tồn tại?
2. Vì sao `prompt_entries` dùng `SetNull` cho `archivedById` mà Studio dùng `Cascade` cho `userId`?
3. `(sourceId, scheduledSlot)` unique chặn kịch bản lỗi nào của scheduler?
4. Bạn sẽ xóa cột `apiKeyEnc` theo những bước nào để không làm hỏng dữ liệu đang dùng?
