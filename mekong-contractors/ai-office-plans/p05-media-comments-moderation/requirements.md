# Yêu cầu P05 · Media, bình luận và hậu kiểm

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Phạm vi: **BF-04/07; FR-007–009/012/015/016**; màn/phần việc **G03/A02**. Quyết định có ngày 2026-11-27 ưu tiên hơn đoạn thiết kế/bản vẽ cũ còn ghi đề xuất.

## Quy tắc đã chốt áp dụng

MEDIA-01 đã chốt: post10ảnh/2video, comment5/1; browser ảnh1920px webp/jpg~80% bỏ EXIF/GPS, video mp4 H.264≤30giây≤25MB/poster browser; server stream/kiểm loại thật, không ffmpeg/sharp server/MinIO/transcode. Quota500MB/contractor,tổng10GB, cảnh báo80%/chặn100%,30file/giờ/account; deleted media giữ30ngày, incomplete dọn24h.

D-01 đã chốt: một email/khách hiện hành mỗi bài đã xong; customer email verified trùng invitedEmail; link một lần hạn 14 ngày, resend void link cũ. Chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw; khi đang verified không mời người khác. Sau decline/withdraw, lời mời mới thay invitedEmail/verifier trên cùng record unique postId trong transaction, token mới/void token cũ, state invited, bài Đã xong chưa xác thực; VerificationEvent/audit giữ lịch sử cả hai, khách cũ và token cũ không còn quyền thao tác. Mỗi lúc chỉ một active invite/verifier. Edit sau verified vẫn hạ Đã xong chưa xác thực và cùng customer reverify; public chỉ username hiện hành. Bài/comment hợp lệ hiện ngay; report → Admin ẩn, không duyệt trước.

TECH-01 đã chốt: VPS1–2core/2–4GB RAM/disk30–40GB, Compose web~768MB/PG~512MB/worker~256MB/Caddy; PG shared_buffers256MB/max_connections~30, Prisma pool5–10; pg-boss concurrency1. Image build trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev. /data/media qua storage put/get, private read kiểm quyền; email provider ngoài và Mailpit dev; login PG~10/phút/IP/~5/phút/email, signed cookie session cache vẫn kiểm revoke/ban, public ISR/invalidation và overload429. Swap2GB/log limits/alert disk80%; pg_dump mỗi ngày giữ7 + rsync media về dev, restore đo RPO/RTO; load test~50users.

## Lát công việc của plan

- P05-A · Storage, upload stream và vòng đời media: Asset pipeline stream vào storage put/get local /data/media, real content-type/codec/size/duration validation, slot/byte reservation nguyên tử và private read kiểm quyền. Browser-only ảnh1920px webp/jpg~80% bỏ EXIF/GPS và poster; mp4 H.264≤30giây≤25MB, không ffmpeg/sharp server/MinIO/transcode. Quota500MB/contractor,tổng10GB, warning80%/block100%,30file/giờ/account; guest không ép login. Job pg-boss concurrency1 giữ deleted media30ngày, dọn incomplete24h; lỗi upload giữ phần nhập. Không queue duyệt nội dung; processing chỉ validation kỹ thuật.
- P05-B · Guest comment, report và hậu kiểm API: Guest draft/ticket/comment không login, quota5/1 mỗi submission và media tách gallery; comment hợp lệ hiện ngay. Thêm public report bài/comment và Admin report list/hide có lý do/audit; không pre-approval queue, không tự biến comment thành xác minh. Kiểm hidden-post race, submit replay và private file read; hạch toán qua asset service đã bàn giao.
- P05-C · Bình luận công khai và Admin xử lý báo cáo: G03 guest form/comment list/report, quota5/1 và browser xử lý media theo MEDIA-01, lỗi giữ draft; A02 danh sách báo cáo rồi Admin ẩn bài/comment. Gửi hợp lệ hiện ngay, file validating không giả usable; không màn chờ Admin duyệt trước. Tranh chấp xác thực Admin là phần chưa định quy trình, không suy ra từ report nội dung.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

## Điểm chưa chốt

- DS-01: token/brand và kiểm render cho các màn FE của plan.
- Tranh chấp xác thực Admin (phần còn mở của D-01): giữ riêng phần thủ tục Admin, không tự chốt quy trình; các quy tắc email/token/uniqueness/post-moderation đã chốt vẫn triển khai.

## Ranh giới

D-02 hoãn nhu cầu/báo giá/award; không thêm Project riêng/timeline/nghiệm thu. Không chat/payment/e-sign/native app. Không sửa demo/, project khác hoặc .env*. Credential chỉ từ môi trường đã cấp, không đưa vào artifact. Bộ này là nguồn tài liệu, chưa triển khai/test app.
