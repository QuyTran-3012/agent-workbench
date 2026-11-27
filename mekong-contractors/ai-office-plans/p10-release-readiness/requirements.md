# Yêu cầu P10 · Sẵn sàng phát hành trên VPS

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Phạm vi: **BF/FR của các lát active P02–P07/P09; bỏ BF-05 và luồng Project cũ**; màn/phần việc **BE/ops, không màn FE**. Quyết định có ngày 2026-11-27 ưu tiên hơn đoạn thiết kế/bản vẽ cũ còn ghi đề xuất.

## Quy tắc đã chốt áp dụng

TECH-01 đã chốt: VPS1–2core/2–4GB RAM/disk30–40GB, Compose web~768MB/PG~512MB/worker~256MB/Caddy; PG shared_buffers256MB/max_connections~30, Prisma pool5–10; pg-boss concurrency1. Image build trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev. /data/media qua storage put/get, private read kiểm quyền; email provider ngoài và Mailpit dev; login PG~10/phút/IP/~5/phút/email, signed cookie session cache vẫn kiểm revoke/ban, public ISR/invalidation và overload429. Swap2GB/log limits/alert disk80%; pg_dump mỗi ngày giữ7 + rsync media về dev, restore đo RPO/RTO; load test~50users.

MEDIA-01 đã chốt: post10ảnh/2video, comment5/1; browser ảnh1920px webp/jpg~80% bỏ EXIF/GPS, video mp4 H.264≤30giây≤25MB/poster browser; server stream/kiểm loại thật, không ffmpeg/sharp server/MinIO/transcode. Quota500MB/contractor,tổng10GB, cảnh báo80%/chặn100%,30file/giờ/account; deleted media giữ30ngày, incomplete dọn24h.

D-01 đã chốt: một email/khách hiện hành mỗi bài đã xong; customer email verified trùng invitedEmail; link một lần hạn 14 ngày, resend void link cũ. Chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw; khi đang verified không mời người khác. Sau decline/withdraw, lời mời mới thay invitedEmail/verifier trên cùng record unique postId trong transaction, token mới/void token cũ, state invited, bài Đã xong chưa xác thực; VerificationEvent/audit giữ lịch sử cả hai, khách cũ và token cũ không còn quyền thao tác. Mỗi lúc chỉ một active invite/verifier. Edit sau verified vẫn hạ Đã xong chưa xác thực và cùng customer reverify; public chỉ username hiện hành. Bài/comment hợp lệ hiện ngay; report → Admin ẩn, không duyệt trước.

D-03 đã chốt: bài có Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực, contractor chỉ đặt hai giá trị đầu, customer D-01 tạo giá trị thứ ba; ai cũng xem. Share link là URL bài public, khác verification token link; không Project hoặc timeline riêng.

## Lát công việc của plan

- P10-A · VPS, image, backup và kiểm tải staging: BE/ops theo TECH-01: Compose VPS web/PG/worker/Caddy với RAM limits, pg-boss concurrency1, pool5–10 và PG max_connections~30/shared_buffers256MB. Build image trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev, không GH Actions/GHCR. Scripts backup pg_dump hằng ngày giữ7 + rsync media về dev, restore thật tách môi trường, runbook swap2GB/log limits/disk alert80%. Kiểm login429/counterPG, publicISR, media volume/private routes, drift fail; thêm autocannon staging~50users và report RAM/pool/queue/disk/latency. Không FE files, không sửa schema để chữa drift, không tự deploy production.
- P10-B · Luồng tích hợp giữa các vai trò: E2E liên vai trò trên bản tích hợp của các lát active: approval/login429, guest bài/comment hiện ngay/report-hide, media10/2–5/1/byte/quota, favorite isolation, email match/token14ngày/resend/withdraw/edit-reverify và status/share public. Không chạy quote/award/Project/timeline đã bỏ scope. Lưu Playwright report và kết quả load/restore P10-A để reviewer đối chiếu, không thay test từng task.

## Điểm chưa chốt

- DS-01: kiểm bằng chứng UI của các lát active trước release; P10 không tự dựng FE. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.
- Tranh chấp xác thực Admin (phần còn mở của D-01): giữ riêng phần thủ tục Admin, không tự chốt quy trình; các quy tắc email/token/uniqueness/post-moderation đã chốt vẫn triển khai.

## Ranh giới

D-02 hoãn nhu cầu/báo giá/award; không thêm Project riêng/timeline/nghiệm thu. Không chat/payment/e-sign/native app. Không sửa demo/, project khác hoặc .env*. Credential chỉ từ môi trường đã cấp, không đưa vào artifact. Bộ này là nguồn tài liệu, chưa triển khai/test app.
