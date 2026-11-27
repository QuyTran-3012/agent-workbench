# UX P02 · Tài khoản, nhà thầu và Admin

Nguồn [UI/UX §3/§10/§11](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) và [quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở).

## Luồng

C01 sign-up/login/reset → email verified và username → về target an toàn; C05 account/session. A01 Admin duyệt/khóa account → T01 quyền tương ứng; A05 access/audit. Login quá khoảng10/phút/IP hoặc5/phút/email trả429; không tự accept sau login.

## Màn và route kiểm

- P02-C · Màn tài khoản khách: `/sign-in`, `/sign-up`, `/forgot-password`, `/customer/account`.
- P02-D · Màn nhà thầu và Admin access: `/contractor/profile`, `/admin/contractors`, `/admin/audit`, `/admin/access`.

Fixture IDs là đề xuất; task seed dữ liệu thật ở DB test qua harness/use case, không dùng header client giả role.

## Trạng thái

- Loading: skeleton giữ bố cục; không giả số bài, favorite hoặc confirmed.
- Empty/no-result/unavailable: nói rõ không có dữ liệu/lọc không có kết quả/không còn khả dụng, không đổ dữ liệu demo.
- Input/upload error: error summary và inline error, giữ input/media hợp lệ; uploading/validating/rejected không giả usable.
- Timeout/offline: giữ ngữ cảnh, không báo thành công trước server; retry có giới hạn và tránh gửi lặp.
- 401/403/404: phân biệt cần login với sai quyền/tài nguyên không khả dụng, không lộ dữ liệu tài khoản khác.
- 409: trạng thái/revision đã đổi, yêu cầu đọc bản mới trước thao tác; 429 báo chờ theo policy đã chốt.

## Responsive và thao tác

Theo UI/UX §2/§10/§11: desktop header public/sidebar quản lý; 360–767 px một cột, 768–1023 px thu gọn, từ 1024 px sidebar khoảng 240 px và content tối đa 1280 px. Mobile menu tối đa 5 mục chính; không cuộn ngang toàn trang. G00 mobile title/mô tả/CTA trước ảnh; cards xếp dọc. Kiểm reflow 320 px/zoom, keyboard, focus không bị sticky che, label form luôn hiện, password manager/paste, dialog trả focus. Video có poster/controls, click-to-play, caption/transcript phù hợp; không autoplay.

DS-01 đã duyệt 2026-11-27; wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh, Browser QA vẫn liệt kê mọi độ lệch; lõi D-01/D-03/TECH-01/MEDIA-01 đã chốt. Hình cũ không quyết định policy; thủ tục Tranh chấp xác thực đã duyệt 2026-11-27, thực hiện đúng A02/A04 và Gỡ xác thực.
