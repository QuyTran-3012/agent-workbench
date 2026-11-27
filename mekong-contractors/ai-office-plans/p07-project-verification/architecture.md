# Kiến trúc P07 · Xác thực công trình

Nguồn: [Architecture §2–7](../../docs/software-architecture.md#3-a-02--phân-lớp-và-phụ-thuộc), [System Design §4–11](../../docs/system-design.md#4-mô-hình-dữ-liệu-logic). Mô tả kiến trúc là thiết kế đề xuất; nền P01 thực tế đã có Next.js/React/Prisma, model baseline và server/db.ts. Không coi nhãn “chưa code” trong hồ sơ thiết kế cũ là hiện trạng app.

Presentation → application/use case/policy → domain; persistence và provider ở adapter. Page không tự quyết định actor, quota, approval hoặc verification. Dùng DB/auth/storage riêng Mekong, không dùng chung Personal Workspace.

## Module và mô hình theo task

### P07-A · Verification request/response API

Request/response đúng customer/revision/eligibility, confirm/decline có lịch sử; kiểm replay, sai người, tự-confirm và publication đổi revision. Policy chưa chốt giữ phần tương ứng chờ D-01.

VerificationRequest/Response baseline; đề xuất request.version, viewedRevisionId, idempotency key và trạng thái needs_reconfirmation theo policy còn chờ. Unique request-response, khóa post → request giống publication; public aggregate theo cùng revision.

Phạm vi module/API đề xuất nằm tại:

- `mekong-contractors/app/src/modules/customer-verification/`
- `mekong-contractors/app/src/app/api/v1/contractor/posts/[id]/verification-requests/`
- `mekong-contractors/app/src/app/api/v1/customer/verifications/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/verification-status/`

### P07-B · Màn gửi, nhận và trả lời xác thực

Dựng T04/C03/C04 đúng khách/bài/revision, login có ngữ cảnh, confirm/decline/hết hạn/thu hồi/lịch sử; không tự-confirm sau login.

Không đổi model; dùng request/response P07-A và nội dung revision khách được quyền xem.

Phạm vi module/API đề xuất nằm tại:



### P07-C · Hiển thị trạng thái xác thực

Gắn nhãn verification G03/T02 từ cùng revision với nội dung, tách approval/publication; public identity chỉ theo D-01. Vì chọn sửa cùng G03, thực hiện sau P05-C đã merge.

Không đổi model; đọc endpoint aggregate status P07-A. Không lộ target customer hoặc response raw.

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
