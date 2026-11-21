# Memory: mekong-contractors

Bài học kỹ thuật và vận hành của dự án, ghi theo ngày. Không ghi dữ liệu cá nhân hoặc secret; giữ dưới 100 dòng. Phạm vi và quyết định sản phẩm nằm trong `business-features.md`, quy tắc trong `AGENTS.md`.

## 2026-11-20: tài liệu thiết kế và skill

- Không dùng script suy luận kiến trúc từ cấu trúc thư mục khi dự án mới chỉ có tài liệu: dễ coi file skill hoặc tài liệu là thành phần sản phẩm. Dùng workflow/reference của skill để thiết kế từ yêu cầu.
- Bộ sinh UI/UX có thể trả hero/logo carousel cho truy vấn marketplace; thu hẹp sang directory/listing và kiểm kết quả trước dùng cho màn hình nghiệp vụ.

## 2026-11-20: dựng demo bằng agy

- `npm install` trong `demo/` lỗi `edgesOut` khi thiếu `vite` (peer của vitest 5.1.0); thêm `vite@^7` vào devDependencies thì cài bình thường.
- Chạy 8 task agy (gemini-3.8-flash-medium) tuần tự trên một slot: cả 8 task qua gate ngay lần đầu, không cần làm lại; vẫn phải tự chạy gate vì agy báo theo ý nó.
- Bảng chọn tài khoản chứa nhãn cố định "Chờ duyệt" lệch sau khi Admin duyệt: nhãn trạng thái phải lấy từ state, không từ seed.
- Phần 5 của `plan-demo.md` mới kiểm tay một phần (danh sách, cổng chờ duyệt, Admin duyệt, trình soạn bài, không tràn ngang ở 360px); luồng yêu thích/xác thực và trần media qua giao diện chưa đi hết.
