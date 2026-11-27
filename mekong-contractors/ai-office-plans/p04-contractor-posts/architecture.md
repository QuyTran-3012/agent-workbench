# Kiến trúc P04 · Bài công trình nhà thầu

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Presentation → application use case/policy → domain; infrastructure triển khai port storage/email/persistence. Domain không import Next/Prisma; transaction ngắn giữ mutation/audit/outbox cùng commit, email sau commit.

## Module, data model và API

P04-A sở hữu ShowcasePost.houseStatus đề xuất enum finishing/finished_unverified/verified và version; P04-B sở hữu liên kết Asset/PostMedia và canonical publicPostUrl (tính từ route, không lưu token hoặc thêm share secret). P04-A edit dùng transaction khóa post, đặt finished_unverified nếu trước verified; giữ verification identity hiện có, không thao tác xoá record. P07-A thêm unique verification postId và customer binding sau, cùng thứ tự khóa post → verification.

### P04-A · CRUD bài và revision

CRUD Title/detail, immutable revision/expectedVersion và approved/active/owner; bổ sung ShowcasePost.houseStatus D-03 (đề xuất enum finishing/finished_unverified/verified). Contractor chỉ đặt Đang hoàn thiện / Đã xong chưa xác thực, cấm payload tự đặt Đã xác thực. Khi lưu sửa bài đã verified phải hạ về Đã xong chưa xác thực trong cùng transaction và giữ identity khách, phối hợp cùng khóa post với P07; không chờ publish mới gỡ nhãn.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/showcase/drafts/`
- `mekong-contractors/app/src/app/api/v1/contractor/posts/route.ts`
- `mekong-contractors/app/src/app/api/v1/contractor/posts/[id]/route.ts`

### P04-B · Gắn media và trạng thái xuất bản

Gắn asset đúng revision, quota 10 ảnh/2 video kể cả reserve đồng thời. Submit hợp lệ hiện ngay, không premoderation; hide theo quyền không cho owner tự vượt Admin hide. Cấp canonical publicPostUrl làm URL share (khác token link), giữ phiên bản và invalidation ISR khi đổi trạng thái/nội dung. Kiểm media theo MEDIA-01 đã chốt.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/showcase/publication/`
- `mekong-contractors/app/src/app/api/v1/contractor/posts/[id]/publications/`
- `mekong-contractors/app/src/app/api/v1/contractor/posts/[id]/media/`

### P04-C · Màn danh sách và editor

T02/T03 draft → preview → gửi hiện ngay, editor browser xử lý ảnh/poster qua module P05, quota 10/2, lỗi giữ draft. Thêm đúng hai lựa chọn trạng thái contractor, Đã xác thực read-only, copy publicPostUrl từ P04-B; link gửi xác thực email đi T04 sau P07-B. Cảnh báo sửa bài verified làm mất xác thực hiện hành.

## Quyền và lỗi

Identity lấy từ session; contractor active/approved/owner; customer D-01 phải email verified match, admin đúng chức trách không trả lời thay khách. API `/api/v1` theo inventory System Design; path mới như reports/withdrawals và tên field/model là đề xuất, không coi đã có code. Public DTO chỉ dữ liệu public còn visibility, không email/token/PII private; private file đi route kiểm quyền, không alias cả /data/media qua Caddy. 401/403/404/409/422/429 có payload an toàn; replay vẫn kiểm quyền hiện hành.

## Schema, migration và kiểm chứng

Schema chain active: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Chờ task schema trước COMPLETED và merge vào `mekong-contractors`; không song song shared schema. P03/P09 không đổi schema; P08 hoãn, P10 chỉ kiểm drift. Task có schema delta sở hữu schema.prisma + prisma/migrations/, chỉ tạo đúng một migration qua `npm --prefix mekong-contractors/app run db:migrate -- --name pNN_x`, rồi db:generate/db:status/test:integration và dùng typed client. Không sửa/đổi tên/xóa migration cũ hay migration_lock.toml, không reset/drop/accept-data-loss; không delta bỏ migration.

Test DB dùng loadWorktreeTestEnv/createTestPrismaClient và chỉ mekong_contractors_test, thiếu/sai thì fail trước kết nối, không fallback dev. Test DB riêng tên pNN-x.test.ts chạy script test; test:integration của P01 chỉ cố định tests/db/integration.test.ts. Thao tác DB khi task chạy phải dump theo rule, tài liệu này không thực hiện DB.
