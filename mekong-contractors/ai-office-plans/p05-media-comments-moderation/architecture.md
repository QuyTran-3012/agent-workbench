# Kiến trúc P05 · Media, bình luận khách và duyệt nội dung

Nguồn: [Architecture §2–7](../../docs/software-architecture.md#3-a-02--phân-lớp-và-phụ-thuộc), [System Design §4–11](../../docs/system-design.md#4-mô-hình-dữ-liệu-logic). Mô tả kiến trúc là thiết kế đề xuất; nền P01 thực tế đã có Next.js/React/Prisma, model baseline và server/db.ts. Không coi nhãn “chưa code” trong hồ sơ thiết kế cũ là hiện trạng app.

Presentation → application/use case/policy → domain; persistence và provider ở adapter. Page không tự quyết định actor, quota, approval hoặc verification. Dùng DB/auth/storage riêng Mekong, không dùng chung Personal Workspace.

## Module và mô hình theo task

### P05-A · Asset pipeline dùng chung

Pipeline intent/finalize, ticket/slot scoped parent, quarantine/derivative và pending/rejected; kiểm concurrency, parent swap, MIME giả và scanner fail-closed. TECH-01/MEDIA-01 chưa chốt thì phần provider/limits chờ, không tự chọn giá trị.

Đề xuất Asset, UploadTicket, UploadIntent và Outbox: parentId/parentType, slotType, tokenHash/expiresAt/consumed, state/originalKey/derivativeKey, eventId/dedupe. Khóa parent khi reserve/finalize/release; không thêm field ngược vào Prisma model của module khác.

Phạm vi module/API đề xuất nằm tại:

- `mekong-contractors/app/src/modules/assets/`
- `mekong-contractors/app/src/app/api/v1/assets/`
- `mekong-contractors/app/src/app/api/v1/guest-upload-intents/`
- `mekong-contractors/app/worker/media/`
- `mekong-contractors/app/worker/outbox/`

### P05-B · Guest comment và moderation API

Guest draft/ticket/comment 5/1 theo post và moderation bài/comment có lý do/audit riêng; replay không nhân đôi, kiểm bài còn public dưới khóa; public comment GET chỉ DTO đủ điều kiện.

Comment/CommentMedia/AuditLog baseline; đề xuất guest draft/submissionHash, moderationStatus và FK asset, nullable userId; moderation transition do module Moderation sở hữu, tuân cùng bất biến post/revision với P04-A; không import service publication chỉ được P04-B bổ sung vì cột Chờ không gồm P04-B, không sửa file P04.

Phạm vi module/API đề xuất nằm tại:

- `mekong-contractors/app/src/modules/guest-contribution/`
- `mekong-contractors/app/src/modules/moderation/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/comments/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/comment-drafts/`
- `mekong-contractors/app/src/app/api/v1/admin/post-decisions/`
- `mekong-contractors/app/src/app/api/v1/admin/comment-decisions/`

### P05-C · Comment trên trang bài và màn Admin

Gắn vùng comment vào G03 và dựng A02; form guest 5/1, pending/lỗi giữ draft, danh sách comment và quyết định Admin theo policy. Sở hữu comment UI, không sửa gallery bài.

Không đổi model; gọi API comment/moderation P05-B.

Phạm vi module/API đề xuất nằm tại:



## API và transaction

Endpoint nguồn ở [System Design §8](../../docs/system-design.md#8-api-inventory-để-lập-openapi-sau-này), prefix `/api/v1`; segment `[id]` là tham số route Next.js, không phải chuỗi URL gửi đi. Endpoint auth theo Better Auth. Các endpoint profile/account/audit/access, post media và verification-status chỉ được nêu gián tiếp hoặc chưa có tên trong inventory: path ở tasks.json là **đề xuất**, giữ quyền từ nguồn; không coi đã chốt OpenAPI. GET/list mặc định 20, trần 100, cursor và filter allowlist theo nguồn, không thêm endpoint customer accept quote/completion.

401 chưa login, 403 sai role, 404 che tài nguyên ngoài scope, 409 stale version/state, 422 input và 429 rate. Payload code/message/fieldErrors/requestId không SQL/token. Replay kiểm quyền hiện tại; key gắn actor/draft + operation + payload hash. Transaction ngắn: mutation/audit/outbox cùng commit, không email/transcode trong transaction.

## Kiểm quyền trên server

Customer lấy identity từ session, active và đúng tài nguyên; contractor active + approved + owner/assignment hiện tại; Admin đúng chức trách, có reason/audit và không giả customer response. Không tin cookie role cũ, payload actor hoặc header fixture từ trình duyệt. Public chỉ DTO allowlist, không shared-cache dữ liệu private. Cổng D-01/D-02/D-03 liên quan giữ deny phần chưa được quyết định, không tự đặt policy thay thế.

## Dữ liệu, migration và kiểm chứng

Baseline `prisma/schema.prisma` đã có User/Session/Account/Verification, Contractor/ContractorMember, ShowcasePost/PostRevision/PostMedia, Comment/CommentMedia, VerificationRequest/Response, Favorite, ConstructionRequest/Quotation, Project/ProgressUpdate/PublicProgress và AuditLog; chưa có dịch vụ nghiệp vụ. Trường/model mới trong phần trên là **đề xuất**, không tạo lại model đã có. Quyền sửa schema chung và cách chia migration được ghi ở plan.md. Chỉ task có migration trong allowlist mới thay DB qua migration đó; task FE không đổi model.

Tên thư mục migration mới do Prisma tự sinh khi task chạy `npm --prefix mekong-contractors/app run db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`). Task được cấp quyền `mekong-contractors/app/prisma/migrations/` chỉ tạo đúng một migration mới nếu có schema delta; không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có delta thì bỏ qua migration. Thứ tự merge/deploy tuân dependency và cổng tuần tự hóa theo task trong plan.md. Foreign key/unique/check bảo vệ quan hệ, tiền decimal/JSON chuỗi và thời gian UTC/timestamptz theo §4. Dùng typed Prisma client được sinh từ `prisma/schema.prisma` đã cập nhật cùng migration trong chính task; không trì hoãn ánh xạ model/field đến P10. Giữ transaction và khóa parent theo contract.

Test dùng harness `tests/db/harness.ts` của P01: loadWorktreeTestEnv rồi createTestPrismaClient kiểm đúng `mekong_contractors_test` trước kết nối, thiếu DB thì fail. `test:integration` chỉ cố định file baseline; test DB riêng chạy bằng script test theo file, không sửa runner/harness chung. Không dùng DB dev hoặc DB project khác. DB operations khi triển khai cần dump theo rule; bộ nguồn tài liệu này không thực hiện DB.
