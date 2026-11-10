# Design System — Personal Workspace

> Bản đề xuất v0.1, ngày 2026-11-08. Nguồn chuẩn cho giao diện của dự án. Một phần đã triển khai, xem các dòng cập nhật bên dưới; phần còn lại vẫn là đề xuất.

**Cập nhật 2026-11-08:** đã triển khai ngôn ngữ mặc định English và Light/Dark theo yêu cầu mới. Nút chuyển theme ở header auth/app; lựa chọn lưu bằng next-themes. Đã kiểm tra chuyển theme, tải lại, đổi vi/en và ảnh mobile375px trên các trang đăng nhập/tài khoản.

## 1. Mục tiêu và nguyên tắc

Website phục vụ làm việc hằng ngày: học AI Engineer, sản xuất video YouTube và sau này phát triển website bằng AI Studio. Thiết kế ưu tiên đọc và thao tác nhanh, rõ trạng thái, ít nhiễu; song ngữ Anh/Việt, mặc định tiếng Anh khi chưa lưu lựa chọn.

- Một hành động chính nổi bật trên mỗi màn hình, ví dụ “Bắt đầu học” hoặc “Tạo video”.
- Nội dung thật và tiến độ quan trọng xuất hiện trước thống kê trang trí.
- Các module dùng chung token, component và cách phản hồi; màu module không thay thế màu trạng thái.
- Mặc định giao diện sáng; nút mặt trăng/mặt trời ở đầu trang chuyển Light/Dark, cả trang auth và phần đã đăng nhập. Theme lưu theo trình duyệt; giữ lựa chọn ngôn ngữ đã lưu trong cookie.
- Các lựa chọn dưới đây là đề xuất có thể điều chỉnh khi xem bản phác thảo; không tự đổi bộ token khi thêm trang.

## 2. Nguồn chuẩn và cách dùng skill

Đọc file này trước khi thiết kế hoặc sửa UI. UI UX Pro Max dùng để tra cứu; frontend-design giúp trau chuốt; shadcn cung cấp component; Web Design Guidelines dùng rà soát sau khi làm.

Đã thử bộ sinh design system với từ khóa productivity/workspace/dashboard. Nó trả phong cách phẳng và mật độ dashboard hữu ích, nhưng phần bố cục lại nghiêng về landing page. Vì vậy chỉ dùng các gợi ý phù hợp, không áp dụng hero, CTA quảng cáo hoặc scroll reveal vào ứng dụng làm việc.

Theo yêu cầu có hai tài liệu thiết kế chính, file này thay vai trò `design-system/.../MASTER.md` trong ví dụ upstream. Không tạo thêm bản MASTER trùng nội dung. Các trang có khác biệt ghi ngay tại mục quy tắc màn hình bên dưới. File [design-architecture.md](design-architecture.md) quản lý kỹ thuật và ranh giới nghiệp vụ.

### Nguồn tham khảo component (index)

Khi làm UI cần một chi tiết trang trí (loader, toggle, nút hiệu ứng, card, tooltip), tra kho Uiverse trước khi tự viết. Component nền vẫn lấy từ shadcn.

| Nguồn | Vị trí | Giấy phép |
|---|---|---|
| Uiverse Galaxy (~3800 phần tử) | `../claude-storage-local/references/uiverse-galaxy/` tính từ gốc repo (git-ignored; máy mới: `git clone --depth 1 https://github.com/uiverse-io/galaxy.git` vào đó). Xem trực quan: https://uiverse.io/ | MIT, giữ ghi công tác giả |
| Uinest | https://uinest.in/ (chỉ xem trên web, không có repo xác nhận) | Chưa có văn bản giấy phép; hỏi hoặc kiểm tra từng component trước khi dùng |

Thư mục trong Galaxy (số file): `Buttons` 1231, `Cards` 726, `loaders` 718, `Toggle-switches` 260, `Inputs` 226, `Forms` 180, `Checkboxes` 171, `Patterns` 103, `Radio-buttons` 102, `Tooltips` 62, `Notifications` 23. Mỗi file là một phần tử HTML + CSS tên `<tác-giả>_<tên>.html`; dòng chú thích đầu CSS ghi `Tags:`, nên tìm bằng `grep -il "tags:.*<từ khóa>" <thư mục>/*`.

Quy tắc dùng: chọn bản gần nhất với yêu cầu, chuyển thành component React trong `src/components/` (không dán HTML thô), đổi màu/font/bo góc sang token ở mục 4–5, kiểm tra sáng/tối và `prefers-reduced-motion`, giữ dòng ghi công tác giả. Không dùng cho form, bảng hay điều hướng chính.

## 3. Bố cục và điều hướng

| Khu vực | Máy tính | Điện thoại |
|---|---|---|
| Điều hướng | Sidebar 240px, có thể thu gọn | Nút mở drawer, đóng sau khi chọn trang |
| Thanh đầu trang | Tên trang, tìm kiếm theo ngữ cảnh, hành động chính | Tên trang và tối đa một hành động chính |
| Nội dung | Rộng tối đa 1440px, lề 24–32px | Lề 16px, ưu tiên một cột |
| Chi tiết | Trang riêng có link trực tiếp | Trang riêng, giữ hành vi nút quay lại |

Mốc bố cục đề xuất: dưới 768px một cột; 768–1023px gọn; từ 1024px có sidebar đầy đủ. Đây là quy tắc thiết kế, sẽ điều chỉnh theo nội dung thực tế.

Điều hướng: Hôm nay → AI Engineer → YouTube → AI Studio → Lịch → Tài nguyên → Cài đặt. Ẩn module chưa triển khai. Giữ bộ lọc/tìm kiếm trong URL khi hữu ích; quay lại danh sách phải giữ ngữ cảnh.

## 4. Màu sắc và semantic token

Tên token là hợp đồng thiết kế. Khi khởi tạo shadcn/Tailwind, ánh xạ sang biến theme tương ứng; component không tự gán màu theo từng trang.

| Token | Sáng | Tối | Mục đích |
|---|---|---|---|
| background | `#F8FAFC` | `#0F172A` | Nền ứng dụng |
| surface | `#FFFFFF` | `#1E293B` | Card, bảng, dialog |
| foreground | `#0F172A` | `#F1F5F9` | Chữ chính |
| muted-foreground | `#475569` | `#CBD5E1` | Chữ phụ, không dùng opacity tùy ý |
| primary | `#0F766E` | `#5EEAD4` | Hành động chính, trạng thái chọn |
| primary-foreground | `#FFFFFF` | `#042F2E` | Chữ trên primary |
| border | `#CBD5E1` | `#475569` | Phân tách trang trí; không dùng làm chỉ dấu duy nhất cho input |
| input-border | `#64748B` | `#94A3B8` | Ranh giới điều khiển cần nhìn rõ |
| ring | `#0F766E` | `#5EEAD4` | Focus, dùng khoảng cách viền để phân biệt nền |
| success | `#15803D` | `#86EFAC` | Thành công, kèm nhãn/icon |
| warning | `#92400E` | `#FDE68A` | Cần chú ý, kèm nhãn/icon |
| destructive | `#B91C1C` | `#FCA5A5` | Lỗi hoặc thao tác xóa |

Màu trạng thái success/warning/destructive dùng làm chữ/icon trên surface hoặc nền rất nhạt đã kiểm tra; không mặc định đặt chữ trắng lên các màu pastel ở theme tối. Không dùng màu làm cách truyền đạt duy nhất.

## 5. Chữ, khoảng cách và hình dạng

- Font đề xuất: **Be Vietnam Pro**, fallback `system-ui, sans-serif`; kiểm tra giấy phép khi đưa font vào app, ưu tiên tự phục vụ file font có dấu tiếng Việt.
- Nội dung chính 16px/24px; bảng dữ liệu 14px/20px; chú thích tối thiểu 12px/18px, không dùng cho thông tin quan trọng.
- Tiêu đề trang 28px/36px, tiêu đề khu vực 20px/28px; font weight 400, 500, 600, 700.
- Dãy khoảng cách: 4, 8, 12, 16, 24, 32, 48px. Form/card thường dùng 16–24px, hàng dữ liệu dùng 12–16px.
- Bo góc: input/button 8px, card/dialog 12px. Shadow nhẹ dành cho lớp nổi; card thông thường dùng nền và viền.
- Icon dùng Lucide hoặc bộ SVG nhất quán, thường 16–20px; nút chỉ có icon phải có accessible name và tooltip phù hợp.
- Số liệu dùng tabular numerals. Nội dung dài giới hạn độ rộng đọc, không trải kịch bản đầy toàn bộ màn hình lớn.

## 6. Component và tương tác

| Component | Quy tắc |
|---|---|
| Button | Primary/secondary/ghost/destructive; có loading và disabled rõ ràng; không để bấm gửi trùng |
| Form | Label luôn hiện, lỗi cạnh trường, giữ dữ liệu khi lưu lỗi; validate lại phía server |
| Table | Có sort/lọc/phân trang khi cần; mobile ưu tiên cột chính hoặc chuyển dạng danh sách |
| Card | Thể hiện một đối tượng hoặc nhóm việc; tránh lồng nhiều lớp card |
| Status badge | Tên tiếng Việt, icon hoặc hình dạng bổ sung; không chỉ một chấm màu |
| Dialog | Dùng cho thao tác ngắn; quản lý focus/escape/quay lại vị trí cũ; tác vụ dài mở trang riêng |
| Toast | Xác nhận ngắn, không là nơi duy nhất chứa lỗi quan trọng |
| Progress | Có nhãn trạng thái và số liệu nếu đo được; không giả phần trăm tiến độ |
| Editor | Hiển thị đang lưu/đã lưu/lưu lỗi; thông báo xung đột phiên bản, không tự ghi đè |

Target tương tác trên mobile tối thiểu đề xuất 44×44px. Nút xóa dữ liệu quan trọng cần xác nhận cụ thể hoặc có hoàn tác đáng tin cậy.

## 7. Quy tắc theo màn hình

| Màn hình | Nội dung chính | Hành động chính |
|---|---|---|
| Hôm nay | Buổi học dự kiến, việc video đến hạn, tác vụ đang chạy | Tiếp tục việc đang làm |
| Lộ trình | Phần học, checklist, phần đang học; chưa học/đang học/hoàn thành | Mở bài tiếp theo |
| Chi tiết bài học | Nội dung, bài tập, ghi chú, nhật ký và liên kết video | Ghi kết quả học |
| Bảng video | Kanban và chế độ danh sách; trạng thái và hạn | Tạo video |
| Chi tiết video | Kịch bản phiên bản, tài nguyên, checklist và lịch dự kiến | Lưu hoặc chuyển bước |
| AI Studio | Danh sách file, yêu cầu, diff, kết quả kiểm tra và preview | Tạo đề xuất thay đổi |
| Tác vụ nền | Trạng thái, bước đang chạy, log tóm tắt, kết quả | Xem kết quả/thử lại/hủy khi hợp lệ |

Kanban phải có phương án chuyển trạng thái bằng menu/nút cho bàn phím và mobile, không chỉ kéo thả. AI Studio trên mobile dùng tab File/Chat/Diff/Preview thay vì ép ba cột.

## 8. Trạng thái và phản hồi

- Loading: skeleton phù hợp bố cục, không gây nhảy nội dung.
- Empty: giải thích chưa có dữ liệu và đưa đúng một bước bắt đầu.
- Error: nội dung lỗi dễ hiểu, có cách thử lại, không lộ stack trace/token.
- Saving: báo trạng thái lưu thật; không báo đã lưu trước khi server xác nhận.
- Offline/mất kết nối: hiển thị nội dung còn xem được và thao tác chưa gửi; không tự gắn nhãn hoàn thành.
- Permission denied: thông báo rõ không có quyền, không để lộ nội dung đối tượng.

Chuyển động 120–200ms cho phản hồi ngắn, ưu tiên opacity/transform. Tôn trọng reduced motion; không animation lặp hoặc scroll reveal cho danh sách việc.

## 9. Tiêu chí kiểm tra khi triển khai

- [ ] Kiểm tra 375, 768, 1024 và 1440px; không có tràn ngang toàn trang.
- [ ] Tiếng Việt đủ dấu, tên video dài không phá bố cục.
- [ ] Tất cả luồng chính dùng được bằng bàn phím; focus nhìn rõ và không bị che.
- [ ] Contrast chữ thường mục tiêu ít nhất 4.5:1; điều khiển/thông tin phi văn bản cần thiết mục tiêu ít nhất 3:1.
- [ ] Kiểm tra loading/empty/error/saving/permission cho từng trang.
- [ ] Không tự đánh dấu hoàn thành bài học hoặc đăng video bằng hành động AI.
- [ ] Thử mất kết nối khi lưu kịch bản và đổi trạng thái video.
- [ ] Review thực tế trước khi bật theme tối; kiểm tra cả hover, focus và disabled.

## 10. Lịch sử thay đổi

| Ngày | Bản | Nội dung | Trạng thái |
|---|---|---|---|
| 2026-11-08 | 0.1 | Bố cục, token, component và quy tắc màn hình ban đầu | Đề xuất để review trước khi code |
| 2026-11-09 | 0.2 | Thêm index nguồn tham khảo component (Uiverse Galaxy, Uinest) ở mục 2 | Đề xuất |
