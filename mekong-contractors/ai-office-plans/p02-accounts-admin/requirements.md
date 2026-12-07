# Yêu cầu P02 · Tài khoản, nhà thầu và Admin

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Phạm vi: **BF-01; FR-001/002/014/018/020**; màn/phần việc **C01/C05/T01/A01/A05**. Quyết định có ngày 2026-11-27 ưu tiên hơn đoạn thiết kế/bản vẽ cũ còn ghi đề xuất.

## Quy tắc đã chốt áp dụng

TECH-01 đã chốt: VPS 1–2 core/2–4 GB RAM/disk 30–40 GB, Compose web~768 MB/PG~512 MB/worker~256 MB/Caddy; PG shared_buffers 256 MB/max_connections~30, Prisma pool 5–10; pg-boss concurrency 1. Image build trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev. /data/media qua storage put/get, private read kiểm quyền; email provider ngoài và Mailpit dev; login PG~10/phút/IP/~5/phút/email, signed cookie session cache vẫn kiểm revoke/ban, public ISR/invalidation và overload 429. Swap 2 GB/log limits/alert disk 80%; pg_dump mỗi ngày giữ 7 + rsync media về dev, restore đo RPO/RTO; load test~50 users.

D-01 đã chốt: một email/khách hiện hành mỗi bài đã xong; customer email verified trùng invitedEmail; link một lần hạn 14 ngày, resend void link cũ. Chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không mời người khác. Sau decline/withdraw, lời mời mới thay invitedEmail/verifier trên cùng record unique postId trong transaction, token mới/void token cũ, state invited, bài Đã xong chưa xác thực; VerificationEvent/audit giữ lịch sử cả hai, khách cũ và token cũ không còn quyền thao tác. Mỗi lúc chỉ một active invite/verifier. Edit sau verified vẫn hạ Đã xong chưa xác thực và cùng customer reverify; public chỉ username hiện hành. Bài/comment hợp lệ hiện ngay; report → Admin ẩn, không duyệt trước.

## Lát công việc của plan

- P02-A · Auth và kiểm quyền server: Nối auth customer/contractor/Admin, email verified và username khác email; provider email abstraction có Mailpit dev, reset/revoke và signed cookie session cache. Login rate counter PG khoảng 10/phút/IP và 5/phút/email, vượt trả 429, mutation vẫn kiểm revoke/ban/role. Đề xuất model LoginRateLimit và User.username nếu baseline chưa có; không tự đổi stack P01. Email auth hạ tầng ở server/email dùng lại cho P07.
- P02-B · Duyệt nhà thầu, hồ sơ và audit API: Admin duyệt/từ chối/đình chỉ contractor có lý do/audit; owner sửa hồ sơ, API Admin access/audit riêng. Approval account không đồng nghĩa premoderation bài/comment; C05 dùng auth protocol P02-A.
- P02-C · Màn tài khoản khách: C01/C05 sign-up/login/reset/session/email verification/username, giữ return target nội bộ; không tự accept sau login. Hiển thị 429 login và hướng dẫn xác minh email, không public email thay username.
- P02-D · Màn nhà thầu và Admin access: T01/A01/A05 dùng dữ liệu thật và đúng quyền; approval/khóa account riêng với report rồi ẩn nội dung. Không đưa navigation quote/Project của đợt hoãn vào quản lý.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm chưa chốt

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Ranh giới

D-02 hoãn nhu cầu/báo giá/award; không thêm Project riêng/timeline/nghiệm thu. Không chat/payment/e-sign/native app. Không sửa demo/, project khác hoặc .env*. Credential chỉ từ môi trường đã cấp, không đưa vào artifact. Bộ này là nguồn tài liệu, chưa triển khai/test app.
