# Tiến độ triển khai auth — 2026-11-08

Nguồn: kế hoạch `2026-11-08-personal-workspace-auth.md` và spec đã duyệt cùng ngày.

## Phân công

- Subagent auth_database: Task 1, 3, 4; cấu hình auth/Prisma, hook bảo vệ admin, promotion, migration, test database. Duy nhất agent này cài dependency.
- Subagent auth_frontend: UI Task 5, 6; route groups, sidebar, form và toàn bộ i18n.
- Subagent admin_ui: Task 7; server action, trang và bảng quản lý người dùng.
- Điều phối: Task 2, session/proxy, tích hợp, kiểm chứng, tài liệu và review sau triển khai.

## Quyết định tích hợp

- Giữ nguyên thay đổi sẵn có trong repo và app chưa commit; chia quyền sửa file giữa agent, không checkout/reset hoặc tạo commit. Không áp dụng các bước commit trong workflow upstream vì kế hoạch cấm commit khi chưa được yêu cầu.
- Prisma 7 là dự phòng được spec duyệt: tài liệu Prisma/Better Auth xác nhận Prisma adapter cần Prisma Client, trong khi Prisma 8 dùng API khác. Agent database ghi phiên bản và bằng chứng khi hoàn thành.
- Proxy chỉ chặn nhanh khi thiếu cookie ở route được bảo vệ. Trang auth phải kiểm tra phiên thật ở server trước khi chuyển về home; không chuyển hướng khỏi đăng nhập chỉ vì cookie tồn tại, nhằm tránh vòng lặp khi cookie đã hết hạn/thu hồi hoặc tài khoản bị khóa.
- Database test tách riêng; test setup không được dùng DATABASE_URL dev làm dự phòng.
- Không tick roadmap thay người dùng. Checklist kế hoạch sẽ được cập nhật theo bằng chứng kiểm chứng, tách rõ kiểm tra tự động và kiểm tra UI.

## Kết quả triển khai

| Task | Kết quả | Bằng chứng |
|---|---|---|
| 1 — Auth/database | Hoàn thành | Better Auth1.7.18, Prisma7.10.1; migration local/test đã áp dụng, status up-to-date |
| 2 — Quyền module | Hoàn thành | Test user mới/unknown slug/admin, chặn persistence module không hợp lệ |
| 3 — Bảo vệ admin | Hoàn thành | Hook kiểm endpoint, database CHECK/partial unique, test HTTP403 kể cả token revoke có userId dư |
| 4 — Promote/seed | Hoàn thành | Test promote đồng thời chỉ một admin; seed dev chỉ user, email không tồn tại trả exit1 |
| 5 — Đăng nhập/đăng ký | Hoàn thành | Trình duyệt: normalize email, form validation, vi/en, logout/login và mobile375px |
| 6 — Sidebar/tài khoản | Hoàn thành | Trình duyệt: direct URL404, đổi tên, sai mật khẩu hiện tại không đổi, đổi đúng dùng mật khẩu mới |
| 7 — Quản lý user | Hoàn thành | 26 unit tests; trình duyệt bật/tắt module, khóa phiên đang mở, mở khóa và đặt mật khẩu hộ |
| 8 — Tài liệu/review | Hoàn thành | Commands/context/memory cập nhật; reviewer độc lập xác nhận không còn finding actionable sau sửa |

## Kiểm chứng

- Vitest: 8 file, 62 tests qua; integration chạy trên `personal_workspace_test`, không bỏ qua.
- Typecheck, ESLint và production build qua. Migration ứng dụng up-to-date.
- Chrome headless trên bản production riêng cổng3011 dùng database test: 6 nhóm tình huống giao diện qua. Đã xem ảnh đăng nhập, tài khoản và quản trị ở375px; không có tràn ngang toàn trang, bảng quản trị cuộn trong vùng riêng.
- Các fixture QA có prefix riêng đã xóa khỏi database test. Không cấp admin hoặc đổi mật khẩu tài khoản thật; tài khoản dev mẫu vẫn là user.
- Không dừng dev server đang có cổng3010. Server QA được dọn sau kiểm tra; không chạy Paperclip lại.
- Không deploy, không Docker/CI, không commit hoặc xử lý `.git` lồng trong `app/`. Chưa tick roadmap.

## Review và sửa lỗi

- Sửa mã lỗi khóa tài khoản frontend thành `BANNED_USER` đúng phiên bản Better Auth đã cài; browser xác minh thông báo tiếng Việt.
- Reviewer phát hiện body có cả sessionToken và userId dư có thể chọn sai đối tượng kiểm tra. Hook nay ưu tiên sessionToken đúng endpoint; thêm case HTTP403 và reviewer đã đọc xác nhận.
- QA mobile phát hiện caption/legend absolute trong bảng có thể thoát scrollport vì containing block nằm ngoài. Thêm `relative` cho vùng cuộn; đo lại document width375px, không che lỗi bằng overflow-hidden trên body.

## Giới hạn đã biết

- Chưa có xác minh email, quên mật khẩu qua email, Google login hoặc Workspace theo phạm vi đã duyệt.
- Rate limit local dùng bộ nhớ tiến trình; bảo vệ phân tán/production là công việc sau.
- Máy mới phải tạo env, generate Prisma client và áp dụng migration trước khi chạy; generated client không vào Git.
- Đường dẫn và script QA tạm ở `personal-workspace/.tools/auth-qa/` đã git-ignore. Đây là kiểm chứng phiên làm việc, không thêm dependency Playwright vào ứng dụng.
