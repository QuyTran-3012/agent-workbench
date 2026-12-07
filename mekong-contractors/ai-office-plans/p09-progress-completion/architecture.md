# Kiến trúc P09 · Trạng thái bài và chia sẻ công khai

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Presentation → application use case/policy → domain; infrastructure triển khai port storage/email/persistence. Domain không import Next/Prisma; transaction ngắn giữ mutation/audit/outbox cùng commit, email sau commit.

## Module, data model và API

Không thay schema hoặc migration: dùng ShowcasePost.houseStatus/revisionId và binding username từ P04/P07. Public DTO không chứa tokenHash/invitedEmail/customer private ID. P09 chỉ composition/read/ISR và UI, không viết state machine, không Project/PublicProgress mới.

### P09-A · Public DTO trạng thái bài và URL chia sẻ

Public read contract cho trạng thái bài và share URL D-03, mở rộng DTO từ P03-B bằng dữ liệu P04/P07 và invalidation ISR. Không thêm model/field, Project, timeline hoặc completion; không tự viết lại state machine xác thực. publicPostUrl dùng đúng URL bài đã có, chỉ username hiện hành, ẩn bài/file trả unavailable.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/public-catalog/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/route.ts`

### P09-B · Trạng thái trên thẻ bài công khai

Gắn trạng thái D-03 vào các thẻ bài công khai hiện có ở G00/G02, đọc DTO P09-A và giữ theme G00. Không status timeline/filter vì nguồn chưa yêu cầu; không tổng hợp badge từ bài thành xác thực contractor. Không thêm điều khiển trạng thái (đã thuộc P04).

### P09-C · G04 trạng thái và chia sẻ trên trang bài

G04 định nghĩa lại là vùng trạng thái/share trên cùng trang URL G03; copy/link mở cùng publicPostUrl từ P04-B, không thêm URL share hoặc route /progress. Guest xem read-only, hidden/unavailable an toàn, không lộ email/token/private asset. G04 đã duyệt (UI-01, 2026-11-27); không lấy wireframe timeline cũ làm scope.

## Quyền và lỗi

Identity lấy từ session; contractor active/approved/owner; customer D-01 phải email verified match, admin đúng chức trách không trả lời thay khách. API `/api/v1` theo inventory System Design; path mới như reports/withdrawals và tên field/model là đề xuất, không coi đã có code. Public DTO chỉ dữ liệu public còn visibility, không email/token/PII private; private file đi route kiểm quyền, không alias cả /data/media qua Caddy. 401/403/404/409/422/429 có payload an toàn; replay vẫn kiểm quyền hiện hành.

## Schema, migration và kiểm chứng

Schema chain active: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Chờ task schema trước COMPLETED và merge vào `mekong-contractors`; không song song shared schema. P03/P09 không đổi schema; P08 hoãn, P10 chỉ kiểm drift. Task có schema delta sở hữu schema.prisma + prisma/migrations/, chỉ tạo đúng một migration qua `npm --prefix mekong-contractors/app run db:migrate -- --name pNN_x`, rồi db:generate/db:status/test:integration và dùng typed client. Không sửa/đổi tên/xóa migration cũ hay migration_lock.toml, không reset/drop/accept-data-loss; không delta bỏ migration.

Test DB dùng loadWorktreeTestEnv/createTestPrismaClient và chỉ mekong_contractors_test, thiếu/sai thì fail trước kết nối, không fallback dev. Test DB riêng tên pNN-x.test.ts chạy script test; test:integration của P01 chỉ cố định tests/db/integration.test.ts. Thao tác DB khi task chạy phải dump theo rule, tài liệu này không thực hiện DB.

G04 khi bài verified dùng vùng badge/username P07-C đã có (prerequisite merge), không render thêm nhãn xác thực hoặc username trùng. P09 chỉ bổ sung state chưa verified và vùng share; thẻ bài P09-B có nhãn trạng thái riêng vì P07-C không sở hữu thẻ bài.
