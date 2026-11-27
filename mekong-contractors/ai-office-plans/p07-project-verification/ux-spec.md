# UX P07 · Xác thực email một khách mỗi bài

Nguồn [UI/UX §3/§10/§11](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) và [quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở).

## Luồng

T04 chỉ bài đã xong, nhập một email → provider gửi link14ngày/một lần (Mailpit dev). Customer C03/C04 login/email verified match → xem revision → accept/decline, có withdraw. Resend void link cũ, email đổi trước lần xác thực đầu hoặc sau decline/withdraw; edit → cùng khách reverify, không thêm verifier; public chỉ username.

## Màn và route kiểm

- P07-B · Màn mời email và phản hồi xác thực: `/contractor/posts/fixture-post-001/verification-requests`, `/customer/verifications`, `/customer/verifications/fixture-verification-001`.
- P07-C · Nhãn xác thực và username công khai: `/contractors/fixture-contractor-approved-001/posts/fixture-post-001`, `/contractor/posts`.

Fixture IDs là đề xuất; task seed dữ liệu thật ở DB test qua harness/use case, không dùng header client giả role.

## Trạng thái

- Loading: skeleton giữ bố cục; không giả số bài, favorite hoặc confirmed.
- Empty/no-result/unavailable: nói rõ không có dữ liệu/lọc không có kết quả/không còn khả dụng, không đổ dữ liệu demo.
- Input/upload error: error summary và inline error, giữ input/media hợp lệ; uploading/validating/rejected không giả usable.
- Timeout/offline: giữ ngữ cảnh, không báo thành công trước server; retry có giới hạn và tránh gửi lặp.
- 401/403/404: phân biệt cần login với sai quyền/tài nguyên không khả dụng, không lộ dữ liệu tài khoản khác.
- 409: trạng thái/revision đã đổi, yêu cầu đọc bản mới trước thao tác; 429 báo chờ theo policy đã chốt.

## Responsive và thao tác

Theo UI/UX §2/§10/§11: desktop header public/sidebar quản lý; 360–767px một cột, 768–1023px thu gọn, từ 1024px sidebar khoảng 240px và content tối đa 1280px. Mobile menu tối đa 5 mục chính; không cuộn ngang toàn trang. G00 mobile title/mô tả/CTA trước ảnh; cards xếp dọc. Kiểm reflow 320px/zoom, keyboard, focus không bị sticky che, label form luôn hiện, password manager/paste, dialog trả focus. Video có poster/controls, click-to-play, caption/transcript phù hợp; không autoplay.

DS-01 còn gate; wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh, Browser QA vẫn liệt kê mọi độ lệch; lõi D-01/D-03/TECH-01/MEDIA-01 đã chốt. Hình cũ không quyết định policy; tranh chấp Admin được giữ ngoài thủ tục tự định nghĩa.

## Thay người xác thực sau từ chối hoặc rút lại — D-01 (2026-11-27)

Sau decline hoặc withdraw, contractor được mời email B thay khách cũ trên cùng record unique postId: thay invitedEmail/verifier hiện hành trong transaction, cấp token mới và vô hiệu token cũ, state về invited, bài giữ/trở về Đã xong chưa xác thực. VerificationEvent/audit giữ lịch sử cả khách cũ và B, không xóa; token cũ và khách cũ không còn quyền thao tác. Khi đang verified không đổi email; edit sau verified vẫn reverify cùng customer, không dùng edit để đổi người.
