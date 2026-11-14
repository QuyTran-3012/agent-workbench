# Plan: Prompt tạo kịch bản YouTube Studio

- Ngày: 2026-11-14
- Yêu cầu: điền thông tin tự tạo prompt gửi API; mở xem và sửa prompt bằng tay.
- Trạng thái plan: đã duyệt 2026-11-14

## Mục tiêu và thiết kế đề xuất

- Dùng nội dung prompt tại `docs/youtube-studio/video-script-prompt-en.md`; thay biến bằng ý tưởng/kịch bản, phong cách, thời lượng, tỷ lệ và thông tin nhân vật, bối cảnh được chọn. Không đưa toàn bộ thư viện vào prompt.
- Trong trang tạo video, cập nhật prompt tự động theo form. Nút mở hộp thoại cho xem và chỉnh nội dung đầy đủ; Lưu áp dụng bản sửa, Hủy bỏ thay đổi. Có nút khôi phục prompt tự động. Nếu form thay đổi sau khi sửa tay, giữ bản sửa, báo prompt có thể cũ và cho chủ động tạo lại; không âm thầm ghi đè.
- Khi tạo video, job nhận và gửi đúng prompt đang được xem/sửa. Lưu snapshot vào payload job để worker, retry và restart dùng cùng nội dung; không tin dữ liệu phía client về quyền hoặc slug, server kiểm tra quyền, dữ liệu và giới hạn kích thước.
- AI trả `title`, `style`, `scenes` theo prompt tiếng Anh. Chuyển đổi, validate và lưu cảnh; `dialogue` vắng được hiểu là rỗng. Giữ `continuity` xuyên suốt lưu, sửa, xuất JSON và prompt gửi Muse, không chỉ xuất câu nối cảnh mặc định. Giữ khả năng xử lý video/job cũ và viết lại kịch bản. Không đổi định dạng JSON xuất Muse nếu chưa cần; mapping sang các khóa hiện có.
- Nếu cần thay schema PostgreSQL để lưu continuity, dùng migration không phá dữ liệu và đọc skill `supabase-postgres-best-practices` trước; không reset database. Không gửi key hay thông tin đăng nhập vào prompt.

## Bảng giao việc

| ID | Việc | Mức | Lane | Agent | Model | Giao qua | Phụ thuộc | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| T1 | Prompt, review/sửa và luồng API đến JSON/Muse | L4 | complex | Antigravity | Mặc định trên Desktop | ide | – | pending |

Theo cấu hình hiện tại lane L4 mặc định là Codex; Antigravity là lựa chọn theo yêu cầu người dùng. Chưa khẳng định model vì cấu hình không nêu model Antigravity cho L4. Các file đang có thay đổi chưa liên quan phải được giữ nguyên.

## Kiểm tra và nghiệm thu

- Test render template, chọn đúng dữ liệu, sửa/hủy/khôi phục, cảnh báo khi form đổi, request và job dùng đúng snapshot.
- Test parse JSON tiếng Anh, continuity từ AI đến DB/export/Muse, trường thoại tùy chọn, input lỗi, video/job cũ, retry/rewrite và quyền người dùng.
- Test các file chạm, `npm run typecheck`; trước bàn giao chạy `npm run lint`, `npm test`, `npm run build` với Node 22. Integration test chỉ dùng `personal_workspace_test`.
- Từ thư mục project chạy `./tools/graphify.ps1 update .` sau sửa code. Review diff và kết quả thực tế trước nhận việc.

## Phê duyệt

Người dùng đã yêu cầu giao qua Antigravity Desktop.
