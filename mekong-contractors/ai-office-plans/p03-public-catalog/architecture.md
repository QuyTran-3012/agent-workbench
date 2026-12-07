# Kiến trúc P03 · Trang chủ và danh mục công khai

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Presentation → application use case/policy → domain; infrastructure triển khai port storage/email/persistence. Domain không import Next/Prisma; transaction ngắn giữ mutation/audit/outbox cùng commit, email sau commit.

## Module, data model và API

Contractor/Catalog/ShowcasePost/PostRevision đọc qua public DTO; không đổi schema trong P03. Post public hiện ngay sau submit hợp lệ, không trả draft/hidden/private fields. Status DTO chờ code prerequisite P04/P07 được merge, không phải cổng quyết định mới.

### P03-A · Trang chủ thương hiệu

G00 hero/copy/metadata/menu/public links và ISR; chỉ nút liên hệ chính thức. Hoàn thiện DS v0.5 public header/nav, PublicButton, manager contact, ProjectCard, HeroBanner/SectionHeading/ServiceItem/ContactBand ở lần đầu G00 cần. Không thêm timeline hoặc dữ liệu quote/Project.

### P03-B · Public read API và projection

Public contractor/post DTO filter địa bàn/dịch vụ và cursor; chỉ bài public còn khả dụng, không nháp/ẩn/email/token/private file. Publication D-01 là hiện ngay sau submit hợp lệ, không premoderation. D-03 đọc field P04 đã có; public username được P07/P09 bổ sung sau, không phụ thuộc ngầm P07 để hoàn tất P03. Không tự dựng aggregate xác thực/status filter; cache ISR có invalidation.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/public-catalog/`
- `mekong-contractors/app/src/app/api/v1/contractors/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/route.ts`

### P03-C · Danh sách, profile và trang bài

G01/G02/G03 guest list/profile/bài, gallery 10/2 tách media comment, phone/Zalo và trạng thái empty/error. DS v0.5 ContractorCard/profile, post card/gallery, VideoPlayer, public empty/error; dành slot riêng cho P05 comments/reports, P06 favorite, P07 verification và P09 status/share. Không đợi duyệt nội dung trước khi public.

## Quyền và lỗi

Identity lấy từ session; contractor active/approved/owner; customer D-01 phải email verified match, admin đúng chức trách không trả lời thay khách. API `/api/v1` theo inventory System Design; path mới như reports/withdrawals và tên field/model là đề xuất, không coi đã có code. Public DTO chỉ dữ liệu public còn visibility, không email/token/PII private; private file đi route kiểm quyền, không alias cả /data/media qua Caddy. 401/403/404/409/422/429 có payload an toàn; replay vẫn kiểm quyền hiện hành.

## Schema, migration và kiểm chứng

Schema chain active: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Chờ task schema trước COMPLETED và merge vào `mekong-contractors`; không song song shared schema. P03/P09 không đổi schema; P08 hoãn, P10 chỉ kiểm drift. Task có schema delta sở hữu schema.prisma + prisma/migrations/, chỉ tạo đúng một migration qua `npm --prefix mekong-contractors/app run db:migrate -- --name pNN_x`, rồi db:generate/db:status/test:integration và dùng typed client. Không sửa/đổi tên/xóa migration cũ hay migration_lock.toml, không reset/drop/accept-data-loss; không delta bỏ migration.

Test DB dùng loadWorktreeTestEnv/createTestPrismaClient và chỉ mekong_contractors_test, thiếu/sai thì fail trước kết nối, không fallback dev. Test DB riêng tên pNN-x.test.ts chạy script test; test:integration của P01 chỉ cố định tests/db/integration.test.ts. Thao tác DB khi task chạy phải dump theo rule, tài liệu này không thực hiện DB.

P03-A chờ TASK-201 đã merge để có @axe-core/playwright; đây là prerequisite công cụ test, không tuần tự hóa P03-A với P03-B/C hoặc mở lại DS-01 đã duyệt 2026-11-27.
