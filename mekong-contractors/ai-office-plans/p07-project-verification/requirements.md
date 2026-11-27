# Yêu cầu P07 · Xác thực email một khách mỗi bài

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Phạm vi: **BF-08; FR-018–020/023**; màn/phần việc **T04/C03/C04 và trạng thái G03/T02**. Quyết định có ngày 2026-11-27 ưu tiên hơn đoạn thiết kế/bản vẽ cũ còn ghi đề xuất.

## Quy tắc đã chốt áp dụng

D-01 đã chốt: một email/khách hiện hành mỗi bài đã xong; customer email verified trùng invitedEmail; link một lần hạn 14 ngày, resend void link cũ. Chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không mời người khác. Sau decline/withdraw, lời mời mới thay invitedEmail/verifier trên cùng record unique postId trong transaction, token mới/void token cũ, state invited, bài Đã xong chưa xác thực; VerificationEvent/audit giữ lịch sử cả hai, khách cũ và token cũ không còn quyền thao tác. Mỗi lúc chỉ một active invite/verifier. Edit sau verified vẫn hạ Đã xong chưa xác thực và cùng customer reverify; public chỉ username hiện hành. Bài/comment hợp lệ hiện ngay; report → Admin ẩn, không duyệt trước.

D-03 đã chốt: bài có Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực, contractor chỉ đặt hai giá trị đầu, customer D-01 tạo giá trị thứ ba; ai cũng xem. Share link là URL bài public, khác verification token link; không Project hoặc timeline riêng.

TECH-01 đã chốt: VPS 1–2 core/2–4 GB RAM/disk 30–40 GB, Compose web~768 MB/PG~512 MB/worker~256 MB/Caddy; PG shared_buffers 256 MB/max_connections~30, Prisma pool 5–10; pg-boss concurrency 1. Image build trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev. /data/media qua storage put/get, private read kiểm quyền; email provider ngoài và Mailpit dev; login PG~10/phút/IP/~5/phút/email, signed cookie session cache vẫn kiểm revoke/ban, public ISR/invalidation và overload 429. Swap 2 GB/log limits/alert disk 80%; pg_dump mỗi ngày giữ 7 + rsync media về dev, restore đo RPO/RTO; load test~50 users.

## Lát công việc của plan

- P07-A · Xác thực email một khách mỗi bài: D-01: owner bài đã xong gửi link xác thực tới đúng một email; tài khoản customer active có email verified bằng invitedEmail mới accept/decline/withdraw. Unique postId trên một verification record trong transaction; một active invite/post, token hash một lần hạn 14 ngày, resend void link cũ, chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không thêm người. Sửa bài verified hạ về Đã xong chưa xác thực và chính customer đó reverify bằng token mới cùng record, giữ lịch sử. Public chỉ username, không email/token. Email qua provider abstraction P02-A, Mailpit dev, gửi sau commit qua outbox/worker concurrency 1. Test hai accept độc lập đồng thời chỉ một thành công, sai email, token hết hạn/void/đã dùng, edit rồi cùng khách reverify; chống contractor tự-confirm.
- P07-B · Màn mời email và phản hồi xác thực: T04 nhập một email cho bài đã xong, gửi/resend/vô hiệu link trước, đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; C03/C04 login/email verified match, accept/decline/withdraw và reverify cùng khách. Hiển thị hạn 14 ngày, sai email/hết hạn/đã dùng/void, không auto accept sau login. Verification link riêng không dùng làm share URL công khai.
- P07-C · Nhãn xác thực và username công khai: G03/T02 nhãn verification theo cùng revision và chỉ public username; tách account approval/publication/D-03. Decline/withdraw/edit gỡ verified hiện hành, Đã xác thực chỉ bởi customer. Sửa cùng G03 nên sau P05-C đã merge; không gộp phần share/status trình bày của P09.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm chưa chốt

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Ranh giới

D-02 hoãn nhu cầu/báo giá/award; không thêm Project riêng/timeline/nghiệm thu. Không chat/payment/e-sign/native app. Không sửa demo/, project khác hoặc .env*. Credential chỉ từ môi trường đã cấp, không đưa vào artifact. Bộ này là nguồn tài liệu, chưa triển khai/test app.

## Thay người xác thực sau từ chối hoặc rút lại — D-01 (2026-11-27)

Sau decline hoặc withdraw, contractor được mời email B thay khách cũ trên cùng record unique postId: thay invitedEmail/verifier hiện hành trong transaction, cấp token mới và vô hiệu token cũ, state về invited, bài giữ/trở về Đã xong chưa xác thực. VerificationEvent/audit giữ lịch sử cả khách cũ và B, không xóa; token cũ và khách cũ không còn quyền thao tác. Khi đang verified không đổi email; edit sau verified vẫn reverify cùng customer, không dùng edit để đổi người.

## Tranh chấp xác thực đã duyệt 2026-11-27

Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

TASK-503 sở hữu ReportForm option Tranh chấp xác thực và A04 reason/Gỡ xác thực, chờ API TASK-701 merge; TASK-703 không dựng nút Admin. Nút mới chưa có trong A04 frame đã duyệt, so theo chữ UI/UX + Design System và liệt kê lệch trong Browser QA.
