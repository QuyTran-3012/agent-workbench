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

## 2026-11-27: plan P02–P10 do Codex viết, import vào AI Office
- Plan nguồn nằm ở `ai-office-plans/<folder>/` + `<folder>.request.md`; nhập bằng `npm run ai-office:import-plan` (dry-run mặc định, `--apply` mới ghi). Stage requirements/architecture/planning tự đánh complete khi đủ file.
- Codex lập plan lần đầu chỉ cho P10 sửa `schema.prisma`, nên task BE khác tạo migration mà không đổi schema; và ghi tên thư mục migration cố định (timestamp) không khớp tên `prisma migrate dev` sinh. Khi review plan phải kiểm: task BE nào đổi dữ liệu thì sở hữu `schema.prisma` + `prisma/migrations/`, đặt tên bằng `--name pNN_x`, chạy tuần tự sau khi task trước đã gộp vào nhánh `mekong-contractors`.
