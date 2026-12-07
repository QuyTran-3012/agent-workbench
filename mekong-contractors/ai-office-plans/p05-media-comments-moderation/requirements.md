# Yêu cầu P05 · Media, bình luận và hậu kiểm

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Phạm vi: **BF-04/07; FR-007–009/012/015/016**; màn/phần việc **G03/A02**. Quyết định có ngày 2026-11-27 ưu tiên hơn đoạn thiết kế/bản vẽ cũ còn ghi đề xuất.

## Quy tắc đã chốt áp dụng

MEDIA-01 đã chốt: post 10 ảnh/2 video, comment 5/1; browser ảnh 1920 px webp/jpg~80% bỏ EXIF/GPS, video mp4 H.264≤ 30 giây≤ 25 MB/poster browser; server stream/kiểm loại thật, không ffmpeg/sharp server/MinIO/transcode. Quota 500 MB/contractor, tổng 10 GB, cảnh báo 80%/chặn 100%, 30 file/giờ/account; deleted media giữ 30 ngày, incomplete dọn 24 h.

D-01 đã chốt: một email/khách hiện hành mỗi bài đã xong; customer email verified trùng invitedEmail; link một lần hạn 14 ngày, resend void link cũ. Chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không mời người khác. Sau decline/withdraw, lời mời mới thay invitedEmail/verifier trên cùng record unique postId trong transaction, token mới/void token cũ, state invited, bài Đã xong chưa xác thực; VerificationEvent/audit giữ lịch sử cả hai, khách cũ và token cũ không còn quyền thao tác. Mỗi lúc chỉ một active invite/verifier. Edit sau verified vẫn hạ Đã xong chưa xác thực và cùng customer reverify; public chỉ username hiện hành. Bài/comment hợp lệ hiện ngay; report → Admin ẩn, không duyệt trước.

TECH-01 đã chốt: VPS 1–2 core/2–4 GB RAM/disk 30–40 GB, Compose web~768 MB/PG~512 MB/worker~256 MB/Caddy; PG shared_buffers 256 MB/max_connections~30, Prisma pool 5–10; pg-boss concurrency 1. Image build trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev. /data/media qua storage put/get, private read kiểm quyền; email provider ngoài và Mailpit dev; login PG~10/phút/IP/~5/phút/email, signed cookie session cache vẫn kiểm revoke/ban, public ISR/invalidation và overload 429. Swap 2 GB/log limits/alert disk 80%; pg_dump mỗi ngày giữ 7 + rsync media về dev, restore đo RPO/RTO; load test~50 users.

## Lát công việc của plan

- P05-A · Storage, upload stream và vòng đời media: Asset pipeline stream vào storage put/get local /data/media, real content-type/codec/size/duration validation, slot/byte reservation nguyên tử và private read kiểm quyền. Browser-only ảnh 1920 px webp/jpg~80% bỏ EXIF/GPS và poster; mp4 H.264≤ 30 giây≤ 25 MB, không ffmpeg/sharp server/MinIO/transcode. Quota 500 MB/contractor, tổng 10 GB, warning 80%/block 100%, 30 file/giờ/account; guest không ép login. Job pg-boss concurrency 1 giữ deleted media 30 ngày, dọn incomplete 24 h; lỗi upload giữ phần nhập. Không queue duyệt nội dung; processing chỉ validation kỹ thuật.
- P05-B · Guest comment, report và hậu kiểm API: Guest draft/ticket/comment không login, quota 5/1 mỗi submission và media tách gallery; comment hợp lệ hiện ngay. Thêm public report bài/comment và Admin report list/hide có lý do/audit; không pre-approval queue, không tự biến comment thành xác minh. Kiểm hidden-post race, submit replay và private file read; hạch toán qua asset service đã bàn giao.
- P05-C · Bình luận công khai và Admin xử lý báo cáo: G03 guest form/comment list/report, quota 5/1 và browser xử lý media theo MEDIA-01, lỗi giữ draft; A02 danh sách báo cáo rồi Admin ẩn bài/comment. Gửi hợp lệ hiện ngay, file validating không giả usable; không màn chờ Admin duyệt trước. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm chưa chốt

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Ranh giới

D-02 hoãn nhu cầu/báo giá/award; không thêm Project riêng/timeline/nghiệm thu. Không chat/payment/e-sign/native app. Không sửa demo/, project khác hoặc .env*. Credential chỉ từ môi trường đã cấp, không đưa vào artifact. Bộ này là nguồn tài liệu, chưa triển khai/test app.

## Tranh chấp xác thực đã duyệt 2026-11-27

Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

TASK-503 sở hữu ReportForm option Tranh chấp xác thực và A04 reason/Gỡ xác thực, chờ API TASK-701 merge; TASK-703 không dựng nút Admin. Nút mới chưa có trong A04 frame đã duyệt, so theo chữ UI/UX + Design System và liệt kê lệch trong Browser QA.
