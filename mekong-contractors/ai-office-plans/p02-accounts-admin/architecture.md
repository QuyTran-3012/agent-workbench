# Kiến trúc P02 · Tài khoản, nhà thầu và Admin

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Presentation → application use case/policy → domain; infrastructure triển khai port storage/email/persistence. Domain không import Next/Prisma; transaction ngắn giữ mutation/audit/outbox cùng commit, email sau commit.

## Module, data model và API

User.username (đề xuất, không fallback email), emailVerified và LoginRateLimit(ipKey/emailKey, windowStart, count) nếu thiếu; Session/Account/Verification auth baseline. Contractor/ContractorMember/AuditLog có sẵn; approval state vẫn ở contractor, không mở quote/Project.

### P02-A · Auth và kiểm quyền server

Nối auth customer/contractor/Admin, email verified và username khác email; provider email abstraction có Mailpit dev, reset/revoke và signed cookie session cache. Login rate counter PG khoảng 10/phút/IP và 5/phút/email, vượt trả 429, mutation vẫn kiểm revoke/ban/role. Đề xuất model LoginRateLimit và User.username nếu baseline chưa có; không tự đổi stack P01. Email auth hạ tầng ở server/email dùng lại cho P07.

Ownership đề xuất:

- `mekong-contractors/app/src/server/auth/`
- `mekong-contractors/app/src/server/access/`
- `mekong-contractors/app/src/app/api/auth/[...all]/`
- `mekong-contractors/app/src/server/email/`
- `mekong-contractors/app/worker/email/`

### P02-B · Duyệt nhà thầu, hồ sơ và audit API

Admin duyệt/từ chối/đình chỉ contractor có lý do/audit; owner sửa hồ sơ, API Admin access/audit riêng. Approval account không đồng nghĩa premoderation bài/comment; C05 dùng auth protocol P02-A.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/contractor/`
- `mekong-contractors/app/src/modules/admin-access/`
- `mekong-contractors/app/src/server/audit/`
- `mekong-contractors/app/src/app/api/v1/contractor/profile/`
- `mekong-contractors/app/src/app/api/v1/admin/contractor-approvals/`
- `mekong-contractors/app/src/app/api/v1/admin/audit/`
- `mekong-contractors/app/src/app/api/v1/admin/access/`

### P02-C · Màn tài khoản khách

C01/C05 sign-up/login/reset/session/email verification/username, giữ return target nội bộ; không tự accept sau login. Hiển thị 429 login và hướng dẫn xác minh email, không public email thay username.

### P02-D · Màn nhà thầu và Admin access

T01/A01/A05 dùng dữ liệu thật và đúng quyền; approval/khóa account riêng với report rồi ẩn nội dung. Không đưa navigation quote/Project của đợt hoãn vào quản lý.

## Quyền và lỗi

Identity lấy từ session; contractor active/approved/owner; customer D-01 phải email verified match, admin đúng chức trách không trả lời thay khách. API `/api/v1` theo inventory System Design; path mới như reports/withdrawals và tên field/model là đề xuất, không coi đã có code. Public DTO chỉ dữ liệu public còn visibility, không email/token/PII private; private file đi route kiểm quyền, không alias cả /data/media qua Caddy. 401/403/404/409/422/429 có payload an toàn; replay vẫn kiểm quyền hiện hành.

## Schema, migration và kiểm chứng

Schema chain active: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Chờ task schema trước COMPLETED và merge vào `mekong-contractors`; không song song shared schema. P03/P09 không đổi schema; P08 hoãn, P10 chỉ kiểm drift. Task có schema delta sở hữu schema.prisma + prisma/migrations/, chỉ tạo đúng một migration qua `npm --prefix mekong-contractors/app run db:migrate -- --name pNN_x`, rồi db:generate/db:status/test:integration và dùng typed client. Không sửa/đổi tên/xóa migration cũ hay migration_lock.toml, không reset/drop/accept-data-loss; không delta bỏ migration.

Test DB dùng loadWorktreeTestEnv/createTestPrismaClient và chỉ mekong_contractors_test, thiếu/sai thì fail trước kết nối, không fallback dev. Test DB riêng tên pNN-x.test.ts chạy script test; test:integration của P01 chỉ cố định tests/db/integration.test.ts. Thao tác DB khi task chạy phải dump theo rule, tài liệu này không thực hiện DB.

Dependency kiểm FE: TASK-201 (BE, owner package.json/lock sớm nhất) thêm @axe-core/playwright devDependency; không FE task nào được sửa manifest. Các FE active cần dependency này trên nhánh tích hợp trước Start.
