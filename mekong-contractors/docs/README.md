# Hồ sơ thiết kế Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20. **Business Flow đã chốt; Architecture, System Design, UI/UX, Design System và bản vẽ đã đồng bộ. Giải pháp kỹ thuật/UI chưa được duyệt triển khai.**

Chưa code ứng dụng, chạy migration, cài package ứng dụng, mua dịch vụ, deploy hoặc commit trong lượt đồng bộ này.

## Nguồn chuẩn và thứ tự đọc

| Tài liệu | Trạng thái / trách nhiệm |
|---|---|
| [Business Flow](business-flow.md) | Baseline nghiệp vụ đã chốt: BF-01–BF-09, FR-001–FR-023; D-01–D-03 vẫn là chi tiết còn mở |
| [Software Architecture](software-architecture.md) | Module, phân lớp, actor và các bất biến |
| [System Design](system-design.md) | ERD logic, endpoint inventory, concurrency, media, bảo mật và vận hành |
| [UI/UX](ui-ux.md) | Route/màn hình, guest/customer auth boundary, verification, favorite và luồng nội bộ |
| [Design System](design-system.md) | Token, component, ba nhãn khác nghĩa và trạng thái |
| [Access and Content](access-and-content.md) | Ma trận quyền/media tóm tắt, suy ra từ Business Flow |
| [Tóm tắt tính năng](../business-features.md) | Danh mục nghiệp vụ hiện hành |

Business Flow quyết định WHAT/WHY. Bốn tài liệu thiết kế đề xuất HOW, không mở thêm quyền hoặc tính năng. [Project Definition](../project-definition.md) chỉ là chỉ mục; bản cũ được lưu [archive](archive/marketplace-v0-1/README.md) và [bản tổng hợp đầu](archive/initial-project-definition.md), không phải nguồn triển khai hiện hành.

## Quyền và media đã đồng bộ

- Khách vãng lai: xem public/comment không login; khách đăng nhập: xác thực từng công trình và yêu thích của mình.
- Contractor: Admin duyệt trước login và luôn kiểm approved/active/owner khi quản lý.
- Admin approval, moderation bài/comment, customer verification và nghiệm thu thi công tách nhau.
- Xác thực gắn bài/revision, không lan sang bài khác; favorite không phải quyết định thuê thầu.
- Bài đăng 10 ảnh/2 video; mỗi comment 5 ảnh/1 video. Không trộn media giữa hai parent hoặc suy ra giới hạn byte/duration.
- Customer không chọn báo giá, cập nhật/duyệt mốc hoặc nghiệm thu trên website, kể cả đã login/xác thực.
- Nhu cầu/báo giá ở nội bộ Admin–contractor; khách chỉ xem phần tiến độ được phép xuất bản. Không công khai quote/địa chỉ riêng.
- Không native app, chat, e-sign, thanh toán, escrow hoặc giao dịch vật liệu.

## Bản vẽ hiện hành

| Hình | PNG | SVG |
|---|---|---|
| Kiến trúc và bốn trạng thái truy cập | [Xem](diagrams/architecture-overview.png) | [Vector](diagrams/architecture-overview.svg) |
| Sequence khách xác thực đúng bài/revision | [Xem](diagrams/system-verification-sequence.png) | [Vector](diagrams/system-verification-sequence.svg) |
| Public/comment, editor, customer và Admin | [Xem](diagrams/ui-wireframes.png) | [Vector](diagrams/ui-wireframes.svg) |
| G01, G02 phong cách công khai | [Xem](diagrams/ui-wireframes-public.png) | [Vector](diagrams/ui-wireframes-public.svg) |
| Màn khách và nhà thầu (C01, C03, C05, T01, T02, T04–T06) | [Xem](diagrams/ui-wireframes-customer-contractor.png) | [Vector](diagrams/ui-wireframes-customer-contractor.svg) |
| Màn Admin (A02, A04, A05) | [Xem](diagrams/ui-wireframes-admin.png) | [Vector](diagrams/ui-wireframes-admin.svg) |
| Trang chủ giới thiệu thương hiệu | [Phối cảnh desktop đã chọn](diagrams/brand-homepage-concept.png) · [Bản phác responsive trước đó](diagrams/brand-homepage.png) | |
| Token, badge, favorite, verification, media quotas (v0.5, hai theme) | [Xem](diagrams/design-system-board.png) | [Vector](diagrams/design-system-board.svg) |

Đây là tài liệu tĩnh SVG/PNG và Mermaid, không có form hoạt động. Tên/số liệu trên hình là minh họa. Sequence khách chọn thầu v0.1 chỉ còn trong archive; không dùng làm flow customer hiện tại.

## Truy vết Business Flow sang thiết kế

| Business Flow / FR | Architecture | System Design | UI/UX | Design System |
|---|---|---|---|---|
| BF-01; FR-001, FR-002, FR-014 | Identity và Contractor approval | Role/state gate, revoke | Login contractor, Admin approval | ApprovalBadge/AdminDecisionPanel |
| BF-02; FR-003, FR-004 | Showcase + Asset | PostRevision, slot10/2 | Editor Title/detail10/2 | ShowcasePostEditor/MediaQuotaCounter |
| BF-03; FR-005, FR-006, FR-017 | Public projection | Public DTO/cache | List/profile/post, điện thoại/Zalo | ContractorPublicProfile |
| BF-04; FR-007, FR-008, FR-009, FR-012, FR-015 | Guest Contribution | Nullable commenter, ticket, slot5/1 | Form không login, lỗi giữ draft | GuestCommentForm/CommentCard |
| BF-05; FR-010, FR-013 | Internal Work | Admin request/quote/award, D-02 | Admin/contractor, không Customer quote | InternalQuotePanel |
| BF-06; FR-011 | Construction Progress | Private Project và PublicProgress, D-03 | Read-only customer | PublicProgressTimeline |
| BF-07; FR-016 | Moderation/Audit | Quyền tách và trạng thái | Admin moderation | PublicationStatus |
| BF-08; FR-018, FR-019, FR-020, FR-023 | Customer Verification | Request/response/revision, eligibility | Login đúng target, xác nhận/từ chối | VerificationPanel/Badge |
| BF-09; FR-018, FR-020, FR-021, FR-022 | Favorites | Unique pair, private ownership | Lưu/xem/bỏ của mình | FavoriteButton/FavoritesList |

## Quyết định còn mở

Nghiệp vụ đã chốt không tự giải quyết chi tiết được ghi rõ còn mở trong Business Flow:

| Mã | Chi tiết cần hoàn thiện | Thiết kế hiện tại xử lý thế nào |
|---|---|---|
| D-01 | Eligibility khách–nhà, bằng chứng, hiệu lực revision, tranh chấp và moderation | Giữ request/response đúng customer/revision; không cấp nhãn valid chỉ vì đã login; public identity theo policy |
| D-02 | Admin tiếp nhận nhu cầu, ghi nhận thỏa thuận và hoàn thành ngoài website | Dành thao tác cho nội bộ; customer không có nút chọn/duyệt/nghiệm thu |
| D-03 | Nội dung/người xem và đường tìm tiến độ | Projection allowlist riêng; không mở nguyên Project hoặc quote |
| TECH-01 | Phiên bản auth/ORM/framework, storage/provider và topology | Chưa cài/pin app; kiểm tương thích trước plan/code |
| MEDIA-01 | Byte/duration/codec, rate/quota tổng, retention và budget video | Chỉ số lượng10/2 và5/1 đã chốt; không dùng số giả làm yêu cầu |
| DS-01 | Palette/brand, prototype và accessibility rendered | Token đề xuất có tính tương phản; chưa phải audit sản phẩm |

Không tạo lại câu hỏi nghiệp vụ đã được trả lời. Việc đồng bộ tài liệu không tự phê duyệt các giải pháp hoặc tạo báo giá mới.

## Kiểm chứng hồ sơ

Đã kiểm liên kết nội bộ, mốc FR/BF, scope/ma trận quyền, hash skill, XML SVG và render PNG; xem trực quan bản vẽ, kiểm text không vượt canvas và tính các cặp tương phản. Mermaid lưu như nguồn chỉnh sửa, không cam kết mọi viewer đều render giống nhau.

Chưa có code để chạy unit/integration/E2E, load test, pentest, restore drill hoặc WCAG audit. ERD/API inventory chưa thay thế schema migration và OpenAPI hoàn chỉnh. [Checklist dự án](../project-plan.md) phân biệt soạn/đồng bộ tài liệu với duyệt và triển khai.

## Skill và nguồn kỹ thuật

Bốn skill chính đã cài riêng dự án: architecture-patterns, senior-architect, ui-ux-pro-max, design-system-patterns. [Nguồn/commit/hash](skill-sources.json) được giữ nguyên; không cài thêm hoặc sửa nội dung skill trong lượt này.

Nguồn tham khảo đối chiếu 2026-11-20: [Better Auth Prisma adapter](https://better-auth.com/docs/adapters/prisma), [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OWASP file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html), [W3C WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/). Nguồn hỗ trợ nguyên tắc thiết kế, không chứng minh sản phẩm đã đáp ứng.
