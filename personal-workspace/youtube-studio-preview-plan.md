# Kế hoạch xem trước video trong YouTube Studio

Ngày lập: 2026-11-09.

Kế hoạch tổng hợp và các lần bàn tiếp về cấu hình/pipeline/máy chủ được ghi tại `youtube-studio-platform-plan.md`. File này giữ yêu cầu chi tiết về hai chế độ xem.

Trạng thái: **người dùng đã xác nhận nhu cầu xem cả bản dựng và video đầu ra; phương án triển khai còn chờ duyệt**. Đây là module của Personal Workspace, không phải trang YouTube Studio chính thức của Google.

## 1. Yêu cầu đã xác nhận

Trang chi tiết video cần có khu vực Preview ngay trong web, với hai chế độ:

| Chế độ | Nội dung muốn xem | Hướng tích hợp đề xuất |
|---|---|---|
| Bản dựng | Cảnh, chữ, âm thanh và chuyển động trước khi render | Remotion Player với composition được chọn |
| Video đầu ra | File video đã render hoặc xử lý qua quy trình Remotion/FFmpeg | Trình phát video của trình duyệt |

FFmpeg là công cụ xử lý video được nhắc tới trong cuộc trao đổi. Yêu cầu này không có nghĩa phải chạy FFmpeg trong trình duyệt. Cần kiểm tra pipeline thực tế trước khi chọn cách kết nối.

## 2. Trải nghiệm đề xuất

- Hai tab: **Bản dựng** và **Video đã render**, tên được dịch theo ngôn ngữ của app.
- Có phát/tạm dừng, tua, thời lượng và điều chỉnh âm lượng; toàn màn hình khi trình duyệt hỗ trợ.
- Hiển thị rõ phiên bản đầu vào của bản dựng và phiên bản video đầu ra; cảnh báo khi video đầu ra thuộc bản cũ.
- Có trạng thái chưa có bản dựng, chưa render, đang tải và lỗi tải; không tự tạo dữ liệu hoặc tiến độ giả.
- Bản đầu chỉ xem trước, chưa bao gồm trình chỉnh sửa timeline hoặc nút chạy render trên web.

## 3. Các bước cần làm sau khi duyệt triển khai

- [ ] Khảo sát composition, props, font, âm thanh, phụ đề và file đầu ra đang có trong `youtube-channel`; đọc quy tắc và skill Remotion trước khi khảo sát kỹ thuật.
- [ ] Kiểm tra tài liệu Remotion Player hiện hành, tương thích React/Next.js và giấy phép theo cách sử dụng thực tế.
- [ ] Chọn một video mẫu và xác định composition có chạy được trong Player hay cần tách phần phụ thuộc môi trường render.
- [ ] Chốt nơi lưu/cấp quyền truy cập tài nguyên và video; không giả định website từ xa đọc được đường dẫn local.
- [ ] Chốt cách nhận diện phiên bản, cách đưa bản dựng và file đã render vào trang chi tiết video.
- [ ] Triển khai hai chế độ xem và xử lý lỗi; kiểm tra desktop/mobile, bàn phím, tiếng Việt/Anh và Light/Dark.
- [ ] Đối chiếu hình, thời điểm chuyển cảnh, phụ đề và âm thanh giữa bản xem trước và video đầu ra; ghi rõ khác biệt nếu có.

## 4. Điểm còn bàn

| Điểm cần chốt | Các lựa chọn cần đánh giá |
|---|---|
| Nơi dùng web | Chỉ máy cá nhân hay truy cập từ xa |
| Tài nguyên | File local qua dịch vụ có kiểm quyền, upload thủ công hoặc kho file riêng tư |
| Composition | Chọn một số composition đã kiểm tra hay hỗ trợ nhiều dự án |
| Cập nhật | Nhập từng phiên bản thủ công hay tự động đồng bộ |
| Render | Tiếp tục chạy ngoài web; nếu cần nút render trên web thì lập phạm vi worker riêng |
| Chi phí | Giấy phép Remotion theo điều kiện hiện hành, lưu trữ/băng thông và máy render nếu bổ sung |

Không khẳng định bản xem trước giống tuyệt đối video render trước khi kiểm tra với pipeline thực tế. Không chạy code composition tùy ý có quyền truy cập secret hoặc dữ liệu thật.

## 5. Ranh giới

- Xác nhận hai chế độ xem không đồng nghĩa duyệt nhập toàn bộ dự án `youtube-channel` vào web.
- Chưa sửa dự án nguồn, cài dependency, chạy render hoặc thay đổi database từ kế hoạch này.
- Không upload, đăng, lên lịch đăng hoặc bình luận YouTube thay người dùng.
- Kế hoạch này độc lập với `threejs-blender-plan.md`: model 3D trang trí giao diện và quy trình sản xuất/xem trước video là hai phạm vi riêng.
- Khi chốt triển khai, đối chiếu và cập nhật quyết định vào `design-system.md`, `design-architecture.md`; không tự tick roadmap chỉ vì đã tạo kế hoạch.

## 6. Tiêu chí nghiệm thu dự kiến

- Mở một video mẫu và xem được cả bản dựng lẫn file đầu ra trong trang chi tiết.
- Tua và phát âm thanh hoạt động; kiểm tra phụ đề, font và tỷ lệ khung hình.
- Tải lỗi hoặc thiếu file có thông báo và cách thử lại.
- Người không có quyền không truy cập được tài nguyên/video qua URL trực tiếp.
- Ghi rõ phiên bản đang xem; có thể phân biệt bản dựng mới với video đầu ra cũ.
- Mobile không tràn ngang; nội dung quản lý video vẫn dùng được khi player lỗi.
