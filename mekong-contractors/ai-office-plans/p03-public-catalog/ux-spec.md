# UX P03 · Trang chủ và danh mục công khai

Nguồn: [UI/UX §3](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất), [§10](../../docs/ui-ux.md#10-wireframe-hiện-hành), [§11](../../docs/ui-ux.md#11-trạng-thái-chung-và-accessibility). Màn: **G00–G03**.

## Luồng

G00 CTA → G01 filter → G02 profile/contact → G03 bài/gallery. Không yêu cầu login; comment/favorite/verification chỉ là điểm gắn cho plan sở hữu.

## Màn và route kiểm

- P03-A · Trang chủ thương hiệu: `/`.
- P03-C · Danh sách, profile và trang bài: `/contractors`, `/contractors/fixture-contractor-approved-001`, `/contractors/fixture-contractor-approved-001/posts/fixture-post-001`.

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
