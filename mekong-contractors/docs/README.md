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

Các quyết định active đã duyệt 2026-11-27, gồm DS-01 và thủ tục Tranh chấp xác thực; chỉ D-02 còn hoãn, không triển khai P08/A03 trong đợt này.

| Mã | Chi tiết cần hoàn thiện | Thiết kế hiện tại xử lý thế nào |
|---|---|---|
| D-01 | **Đã chốt 2026-11-27**: link xác thực gửi email một khách, chỉ bài đã xong, chỉ khách đó xác thực/sửa, công khai username. Chi tiết chốt cùng ngày: một người xác thực mỗi bài, email đăng nhập phải trùng email mời, link một lần hạn 14 ngày, sửa bài thì xác thực lại, khách từ chối/rút lại được, sau khi khách từ chối hoặc rút lại thì nhà thầu được mời một email khác (vẫn chỉ một người xác thực tại một thời điểm), bài/comment hiện ngay và Admin ẩn khi bị báo cáo. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA. | Giữ request/response đúng customer/revision; không cấp nhãn valid chỉ vì đã login |
| D-02 | **Hoãn 2026-11-27** (chưa làm) | P08 và A03 ngoài phạm vi đợt này |
| D-03 | **Đã chốt 2026-11-27**: trạng thái bài Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực, nhà thầu tự cập nhật, ai cũng xem, một link chia sẻ cho khách | Trạng thái nằm trên bài công trình, không mở Project hay quote |
| TECH-01 | **Đã chốt 2026-11-27** cho VPS 1–2 core, 2–4 GB RAM, 30–40 GB ổ: docker compose gồm web (giới hạn ~768 MB), Postgres (~512 MB, `shared_buffers` 256 MB, `max_connections` ~30) và một worker nhẹ (~256 MB, pg-boss concurrency 1); image build trên máy dev rồi chuyển lên VPS (không `next build` trên VPS; GitHub Actions/GHCR để sau); media lưu ổ VPS ở volume `/data/media`, Caddy phục vụ file và HTTPS, file riêng tư đi qua route kiểm quyền; lớp `storage` put/get để sau chuyển R2 không đổi logic; email qua dịch vụ ngoài (Resend/Brevo/SES), Mailpit ở dev; swap 2 GB, giới hạn log Docker, cảnh báo ổ 80%; backup pg_dump hằng ngày giữ 7 bản và rsync media về máy dev; staging chạy trên máy dev. Đăng nhập: giới hạn ~10 lần/phút mỗi IP và ~5 lần/phút mỗi email (đếm trong Postgres), cache phiên trong cookie ký, pool Prisma 5–10, trang công khai cache ISR, quá tải trả 429, thử tải k6/autocannon ~50 người dùng ở P10. Xác thực: unique `postId` trên bản ghi xác thực, ghi trong transaction | Stack app đã pin ở P01 (Next 16.4.6, React 19.3.1, Prisma 7.10.1) |
| MEDIA-01 | **Đã chốt 2026-11-27**: giữ 10 ảnh/2 video mỗi bài, 5 ảnh/1 video mỗi comment; ảnh do trình duyệt thu về cạnh dài 1920px, webp/jpg ~80%, xóa EXIF/GPS; video chỉ mp4 H.264, ≤30 giây và ≤25 MB, server không chuyển mã, poster lấy ở trình duyệt; upload stream xuống ổ và kiểm loại file thật; quota 500 MB mỗi nhà thầu, tổng 10 GB, cảnh báo 80% và chặn 100%; tối đa 30 file/giờ mỗi tài khoản; media của mục đã xóa giữ 30 ngày, upload dở dọn sau 24 giờ | Không dùng ffmpeg, sharp phía server hay MinIO trên VPS |
| DS-01 | **Đã duyệt 2026-11-27**: giữ tokens `docs/design-system.md` v0.5; public G00–G04 forest/amber CTA/Georgia, quản lý teal #0F766E + neutral | Mỗi FE task: tương phản WCAG AA 4.5:1 chữ thường, 3:1 chữ lớn và viền/focus UI; @axe-core/playwright trong E2E của task, fail serious/critical; Tab/focus ring; screenshot khoảng 1440/390. Không screen-reader testing hoặc full-site manual audit trong đợt này |
| UI-01 | **Đã duyệt 2026-11-27**: năm wireframe `ui-wireframes-post-status.png`, `ui-wireframes-customer-contractor.png`, `ui-wireframes-admin.png`, `ui-wireframes-public.png`, `ui-wireframes.png` (SVG cùng tên), gồm G04 là vùng trạng thái/chia sẻ trên URL bài theo D-03 | Nguồn so sánh Browser QA, vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng: so theo chữ UI/UX + Design System; không tự sinh khung, P08/A03 vẫn hoãn |

Không tạo lại câu hỏi nghiệp vụ đã được trả lời. Việc đồng bộ tài liệu không tự phê duyệt các giải pháp hoặc tạo báo giá mới.

## Kiểm chứng hồ sơ

Đã kiểm liên kết nội bộ, mốc FR/BF, scope/ma trận quyền, hash skill, XML SVG và render PNG; xem trực quan bản vẽ, kiểm text không vượt canvas và tính các cặp tương phản. Mermaid lưu như nguồn chỉnh sửa, không cam kết mọi viewer đều render giống nhau.

Chưa có code để chạy unit/integration/E2E, load test, pentest, restore drill hoặc WCAG audit. ERD/API inventory chưa thay thế schema migration và OpenAPI hoàn chỉnh. [Checklist dự án](../project-plan.md) phân biệt soạn/đồng bộ tài liệu với duyệt và triển khai.

## Skill và nguồn kỹ thuật

Bốn skill chính đã cài riêng dự án: architecture-patterns, senior-architect, ui-ux-pro-max, design-system-patterns. [Nguồn/commit/hash](skill-sources.json) được giữ nguyên; không cài thêm hoặc sửa nội dung skill trong lượt này.

Nguồn tham khảo đối chiếu 2026-11-20: [Better Auth Prisma adapter](https://better-auth.com/docs/adapters/prisma), [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OWASP file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html), [W3C WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/). Nguồn hỗ trợ nguyên tắc thiết kế, không chứng minh sản phẩm đã đáp ứng.
