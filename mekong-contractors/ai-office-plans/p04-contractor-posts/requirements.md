# Yêu cầu P04 · Bài công trình nhà thầu

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Phạm vi: **BF-02 và D-03; FR-002/003/004**; màn/phần việc **T02/T03**. Quyết định có ngày 2026-11-27 ưu tiên hơn đoạn thiết kế/bản vẽ cũ còn ghi đề xuất.

## Quy tắc đã chốt áp dụng

D-03 đã chốt: bài có Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực, contractor chỉ đặt hai giá trị đầu, customer D-01 tạo giá trị thứ ba; ai cũng xem. Share link là URL bài public, khác verification token link; không Project hoặc timeline riêng.

D-01 đã chốt: một email/khách hiện hành mỗi bài đã xong; customer email verified trùng invitedEmail; link một lần hạn 14 ngày, resend void link cũ. Chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không mời người khác. Sau decline/withdraw, lời mời mới thay invitedEmail/verifier trên cùng record unique postId trong transaction, token mới/void token cũ, state invited, bài Đã xong chưa xác thực; VerificationEvent/audit giữ lịch sử cả hai, khách cũ và token cũ không còn quyền thao tác. Mỗi lúc chỉ một active invite/verifier. Edit sau verified vẫn hạ Đã xong chưa xác thực và cùng customer reverify; public chỉ username hiện hành. Bài/comment hợp lệ hiện ngay; report → Admin ẩn, không duyệt trước.

MEDIA-01 đã chốt: post 10 ảnh/2 video, comment 5/1; browser ảnh 1920 px webp/jpg~80% bỏ EXIF/GPS, video mp4 H.264≤ 30 giây≤ 25 MB/poster browser; server stream/kiểm loại thật, không ffmpeg/sharp server/MinIO/transcode. Quota 500 MB/contractor, tổng 10 GB, cảnh báo 80%/chặn 100%, 30 file/giờ/account; deleted media giữ 30 ngày, incomplete dọn 24 h.

## Lát công việc của plan

- P04-A · CRUD bài và revision: CRUD Title/detail, immutable revision/expectedVersion và approved/active/owner; bổ sung ShowcasePost.houseStatus D-03 (đề xuất enum finishing/finished_unverified/verified). Contractor chỉ đặt Đang hoàn thiện / Đã xong chưa xác thực, cấm payload tự đặt Đã xác thực. Khi lưu sửa bài đã verified phải hạ về Đã xong chưa xác thực trong cùng transaction và giữ identity khách, phối hợp cùng khóa post với P07; không chờ publish mới gỡ nhãn.
- P04-B · Gắn media và trạng thái xuất bản: Gắn asset đúng revision, quota 10 ảnh/2 video kể cả reserve đồng thời. Submit hợp lệ hiện ngay, không premoderation; hide theo quyền không cho owner tự vượt Admin hide. Cấp canonical publicPostUrl làm URL share (khác token link), giữ phiên bản và invalidation ISR khi đổi trạng thái/nội dung. Kiểm media theo MEDIA-01 đã chốt.
- P04-C · Màn danh sách và editor: T02/T03 draft → preview → gửi hiện ngay, editor browser xử lý ảnh/poster qua module P05, quota 10/2, lỗi giữ draft. Thêm đúng hai lựa chọn trạng thái contractor, Đã xác thực read-only, copy publicPostUrl từ P04-B; link gửi xác thực email đi T04 sau P07-B. Cảnh báo sửa bài verified làm mất xác thực hiện hành.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm chưa chốt

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Ranh giới

D-02 hoãn nhu cầu/báo giá/award; không thêm Project riêng/timeline/nghiệm thu. Không chat/payment/e-sign/native app. Không sửa demo/, project khác hoặc .env*. Credential chỉ từ môi trường đã cấp, không đưa vào artifact. Bộ này là nguồn tài liệu, chưa triển khai/test app.
