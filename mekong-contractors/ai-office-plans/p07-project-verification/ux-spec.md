# UX P07 · Xác thực công trình

Nguồn: [UI/UX §3](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất), [§10](../../docs/ui-ux.md#10-wireframe-hiện-hành), [§11](../../docs/ui-ux.md#11-trạng-thái-chung-và-accessibility). Màn: **T04, C03–C04, trạng thái G03/T02**.

## Luồng

T04 chọn bài/revision và đúng khách theo D-01 → C03/C04 → login có target → đọc đúng revision → xác nhận hoặc từ chối → lịch sử; G03/T02 chỉ phản ánh kết quả hiện hành.

## Màn và route kiểm

- P07-B · Màn gửi, nhận và trả lời xác thực: `/contractor/posts/fixture-post-001/verification-requests`, `/customer/verifications`, `/customer/verifications/fixture-verification-001`.
- P07-C · Hiển thị trạng thái xác thực: `/contractors/fixture-contractor-approved-001/posts/fixture-post-001`, `/contractor/posts`.

Route theo inventory UI/UX; ID `fixture-*` là **đề xuất dữ liệu test**, task thêm fixture cùng tên vào test DB qua harness/use case. Đó không phải ID production; chạy Browser QA cần thay bằng fixture đã seed thật. Không dùng route literal có dấu `{}` hoặc `[]` trong browserQa.

## Trạng thái

- Loading: skeleton giữ bố cục; không giả số bài, favorite hoặc confirmed.
- Empty/no-result/unavailable: nói rõ không có dữ liệu/lọc không có kết quả/không còn khả dụng, không đổ dữ liệu demo.
- Input/upload error: error summary và inline error, giữ input/media hợp lệ; pending/scanning/rejected không giả usable.
- Timeout/offline: giữ ngữ cảnh, không báo thành công trước server; retry có giới hạn và tránh gửi lặp.
- 401/403/404: phân biệt cần login với sai quyền/tài nguyên không khả dụng, không lộ dữ liệu tài khoản khác.
- 409: trạng thái/revision đã đổi, yêu cầu đọc bản mới trước thao tác; 429 báo chờ theo policy đã chốt.

## Responsive và thao tác

Theo UI/UX §2/§10/§11: desktop header public/sidebar quản lý; 360–767px một cột, 768–1023px thu gọn, từ 1024px sidebar khoảng 240px và content tối đa 1280px. Mobile menu tối đa 5 mục chính; không cuộn ngang toàn trang. G00 mobile title/mô tả/CTA trước ảnh; cards xếp dọc. Kiểm reflow 320px/zoom, keyboard, focus không bị sticky che, label form luôn hiện, password manager/paste, dialog trả focus. Video có poster/controls, click-to-play, caption/transcript phù hợp; không autoplay.

DS-01/UI-01 và các cổng nghiệp vụ đúng theo requirements.md; hình có placeholder không quyết định policy.
