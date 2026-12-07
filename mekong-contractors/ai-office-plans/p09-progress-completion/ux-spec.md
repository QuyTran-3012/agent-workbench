# UX P09 · Trạng thái bài và chia sẻ công khai

Nguồn [UI/UX §3/§10/§11](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) và [quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở).

## Luồng

P09-B hiển thị state hiện hành trên thẻ bài G00/G02; P09-C G04 là vùng trạng thái/share trên chính URL G03. Copy/share đúng URL public không token; guest đọc không login. Không /progress, Project, timeline, filter status hoặc contractor control mới; G04 đã duyệt (UI-01, 2026-11-27); Browser QA vẫn liệt kê mọi độ lệch.

## Màn và route kiểm

- P09-B · Trạng thái trên thẻ bài công khai: `/`, `/contractors/fixture-contractor-approved-001`.
- P09-C · G04 trạng thái và chia sẻ trên trang bài: `/contractors/fixture-contractor-approved-001/posts/fixture-post-001`, `/contractors/fixture-contractor-approved-001/posts/unavailable`.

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

G04 khi bài verified dùng vùng badge/username P07-C đã có (prerequisite merge), không render thêm nhãn xác thực hoặc username trùng. P09 chỉ bổ sung state chưa verified và vùng share; thẻ bài P09-B có nhãn trạng thái riêng vì P07-C không sở hữu thẻ bài.
