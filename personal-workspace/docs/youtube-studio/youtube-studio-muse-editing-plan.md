# Kế hoạch YouTube Studio: ghép clip Muse và render demo

- Ngày: 2026-11-13
- Trạng thái: đề xuất, chưa triển khai. Người dùng chọn phạm vi mốc đầu: xem và ghép clip, render demo.
- Phạm vi: một pipeline AI / Muse trong ứng dụng hiện có. Tài liệu này là kế hoạch thực hiện; `design-system.md` và `design-architecture.md` vẫn là nguồn chuẩn thiết kế.

## 1. Kết quả kiểm tra

- Người dùng cho biết đã nghiệm thu phần Muse. Trạng thái nghiệm thu này là thông tin người dùng cung cấp; kế hoạch này không thay thế biên bản hoặc log chạy thật.
- App đã có video, cảnh, clip nhiều phiên bản, lựa chọn clip, route phục vụ clip có kiểm quyền, khóa theo video và hàng đợi worker. Chưa tìm thấy composition hoặc Remotion Player trong module Studio.
- `youtube-studio-muse-config.md` mục 6 đã chốt hướng chỉnh clip, phụ đề, nhạc nền và xuất bằng Remotion. `youtube-studio-platform-plan.md` mục 11 từng đề xuất bản xem trước không có nút render. Lựa chọn mới của người dùng là **xem, ghép và render demo** trong mốc đầu; chưa có nghĩa sáu thao tác chỉnh sửa hay xuất cuối đã được triển khai.
- Lab `youtube-channel/remotion/` là nguồn tham khảo; không thay đổi nội dung hoặc tiến độ nguồn. Vị trí composition dự kiến là `personal-workspace/remotion/`, cùng cấp `app/`, theo kế hoạch nền tảng; cần kiểm chứng cách đóng gói trước khi chốt.

## 2. Mốc đầu: phạm vi và kết quả

Từ trang chi tiết một video Muse, lấy clip được chọn theo thứ tự cảnh, xem bản ghép bằng Player, gửi job render demo và xem/tải file demo có kiểm quyền. Giữ file clip gốc. Không tự tải lên hay đăng YouTube.

Mặc định bản đầu ghép nối tiếp theo thứ tự cảnh, giữ âm thanh gốc và tỷ lệ khung hình theo preset được chốt; chưa có giao diện chỉnh sáu thao tác, phụ đề tùy biến, nhạc nền hoặc render final. Không ngầm đổi thiết lập hay coi demo là đã duyệt. Nếu cảnh thiếu clip, clip cũ so với cảnh hoặc file không đọc được, hiển thị lý do và không render cho tới khi xử lý; quy tắc clip cũ kiểm theo trạng thái hiện có.

## 3. Các bước thực hiện

### A. Khảo sát và chốt hợp đồng

- [ ] Đọc quy tắc và skill Remotion của `youtube-channel`, khảo sát composition Muse có sẵn, timing, font, audio, định dạng clip và media thực tế; không chuyển hoặc sửa lab.
- [ ] Kiểm tra tài liệu Remotion hiện hành, phiên bản tương thích React/Next.js/Node 22, giấy phép theo trường hợp dùng và chốt phiên bản cố định trước khi cài.
- [ ] Xác định preset đầu tiên: tỷ lệ, kích thước, fps, codec, quy tắc fit/crop, chuyển cảnh và xử lý audio khác định dạng. Kiểm thử với mẫu có kích thước/thời lượng khác nhau, không giả định mọi clip 10 giây.
- [ ] Chốt hợp đồng manifest có version: video và revision, danh sách scene theo thứ tự, clip ID/phiên bản, timing tính theo frame, preset và metadata cần thiết. Chỉ chứa ID/giá trị được kiểm tra, không chứa secret, đường dẫn tùy ý hay code người dùng.
- [ ] Làm thử một composition mẫu trong môi trường phát triển và xác minh cùng dữ liệu chạy được ở Player và renderer; nếu vướng đóng gói thì ghi rõ trước khi triển khai UI.

### B. Bản dựng và dữ liệu

- [ ] Thiết kế revision/snapshot bất biến, mapping video → cảnh → clip đã chọn; khi đổi cảnh hoặc clip thì tạo bản dựng mới, giữ quan hệ với demo cũ và cảnh báo demo không còn mới nhất.
- [ ] Thiết kế lưu metadata, quan hệ và vòng đời file; chọn schema/migration sau khi khảo sát, bảo toàn clip và dữ liệu hiện có. Dùng khóa video hiện có khi chốt snapshot để tránh chọn clip và render đồng thời.
- [ ] Kiểm tra quyền sở hữu video, scene và từng clip ở server; không tin ID/đường dẫn từ client. Lưu file lớn ngoài Git và database, chỉ lưu metadata trong DB.
- [ ] Thêm test hợp đồng manifest, thứ tự cảnh, thiếu clip, clip cũ, quyền giữa người dùng và thay đổi đồng thời. Integration test chỉ dùng `personal_workspace_test`.

### C. Player trên trang video

- [ ] Tạo composition chung cho snapshot được validate; cung cấp clip qua route có xác thực và hỗ trợ Range hiện có, kiểm tra Player truy cập được trong trình duyệt.
- [ ] Thêm khu vực xem bản dựng: phát/dừng, tua, âm lượng, thời lượng, tỷ lệ và trạng thái đang tải/lỗi/thiếu clip; giữ thao tác quản lý hiện tại dùng được nếu player lỗi.
- [ ] Kiểm tra desktop/mobile, bàn phím, vi/en và light/dark theo thiết kế. Sau khi viết UI, chụp và xem trang thật bằng Playwright CLI ở bốn tổ hợp desktop/mobile và light/dark.

### D. Job render demo

- [ ] Mở rộng worker/job hiện có với loại render demo riêng và snapshot cố định; ghi trạng thái, log/progress, heartbeat, timeout, hủy, phục hồi sau restart và retry không ghi đè demo cũ.
- [ ] Chạy renderer trong tiến trình phù hợp, không giữ request web. Cấp tài nguyên cho renderer an toàn theo môi trường thực tế; kiểm chứng quyền đọc clip của worker và renderer mà không đưa session cookie/secret vào manifest, log hoặc output.
- [ ] Ghi file tạm theo job; chỉ công bố file sau khi render thành công, lưu metadata revision và đường dẫn nội bộ; dọn file tạm khi lỗi/hủy, không xóa clip gốc hoặc demo cũ.
- [ ] Thêm action gửi/hủy render, trạng thái job, xem/tải demo có xác thực và hỗ trợ Range; báo demo cũ khi snapshot hiện tại thay đổi. Không nhận lệnh FFmpeg hoặc code tùy ý.
- [ ] Test quyền, lỗi/thiếu media, hủy, retry, phục hồi worker, chống render trùng và giữ bản cũ; chạy một render mẫu thật cục bộ, đối chiếu hình/âm thanh/thời gian với Player.

### E. Kiểm tra và bàn giao

- [ ] Chạy typecheck, lint, test, build theo lệnh dự án; ghi điều kiện và kết quả kiểm tra media/render, không suy ra từ unit test.
- [ ] Kiểm thử người dùng khác không xem/tải được clip hoặc demo qua URL trực tiếp; kiểm tra Range và các trạng thái lỗi.
- [ ] Ghi hướng dẫn chạy, phụ thuộc, dung lượng, vị trí file, cách dọn và khôi phục; cập nhật `context.md` khi file/tính năng thực sự được thêm. Không tick roadmap trước khi đạt nghiệm thu.

## 4. Tiêu chí nghiệm thu mốc đầu

1. Video có ít nhất hai cảnh với clip đã chọn: mở trang chi tiết, xem liền mạch đúng thứ tự và nghe được âm thanh.
2. Bấm render demo, thấy job và kết quả, xem/tải được file; đầu ra bám snapshot đã gửi. Demo cũ vẫn còn và được đánh dấu cũ khi đổi clip/cảnh.
3. Thiếu clip, clip cũ, file lỗi, hủy và worker khởi động lại đều có trạng thái rõ ràng; không báo thành công giả, không làm mất clip hoặc demo cũ.
4. Quyền sở hữu được kiểm tra cả ở trang, action, job và URL media; dữ liệu test không dùng DB phát triển.
5. Đối chiếu thực tế Player và demo về thứ tự, thời lượng, hình và âm thanh; ghi nhận khác biệt. UI đáp ứng desktop/mobile, light/dark, vi/en.

## 5. Các mốc sau — chưa thuộc mốc đầu

- **Chỉnh sửa:** sáu thao tác đã tạm chốt: cắt đầu/cuối, âm lượng, khung hình, phụ đề và thời điểm, chuyển cảnh, tốc độ; xem tức thời, lưu thông số theo revision, không sửa đè clip gốc. Kiểu phụ đề và nhạc nền là yêu cầu đã chốt trong cấu hình Muse, cần thiết kế và đưa vào kế hoạch chi tiết của mốc này.
- **Duyệt và xuất cuối:** quản lý trạng thái duyệt demo, render final từ đúng revision được duyệt, giữ đầu ra cũ và kiểm tra kết quả. Người dùng tự đăng YouTube.

## 6. Quyết định cần chốt trước khi code

1. Preset video đầu tiên (tỷ lệ, độ phân giải, fps và fit/crop); đo đặc tính clip thật trước khi chọn.
2. Máy chạy renderer và cách renderer truy cập clip có xác thực; bắt đầu local, chỉ mở rộng từ xa khi có thiết kế rõ ràng.
3. Chính sách khi clip đã chọn bị đánh dấu cũ hoặc file mất; đề xuất chặn render và chỉ rõ cảnh cần xử lý.
4. Hợp đồng snapshot và cơ chế tạo revision; lựa chọn schema và phiên bản thư viện là kết quả khảo sát, chưa quyết sẵn ở đây.
