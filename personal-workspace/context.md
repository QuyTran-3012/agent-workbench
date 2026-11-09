# Context: personal-workspace

| File | Nội dung |
|---|---|
| `build-roadmap.md` | Mục tiêu, kiến trúc, mô hình dữ liệu, 13 giai đoạn (0–12) và bảng theo dõi |
| `menu-development-plan.md` | Giải thích 9 mục menu hiện có; dẫn kế hoạch đã có, bổ sung Hôm nay, Lịch, Tài nguyên và trang Công việc kiểu Jira |
| `youtube-studio-preview-plan.md` | Nhu cầu đã xác nhận: xem bản dựng Remotion và video đầu ra trong web; phương án tích hợp còn chờ duyệt |
| `youtube-studio-platform-plan.md` | File bàn bạc chung về Studio cấu hình trên web, bốn pipeline Remotion, kho local và máy chủ tại nhà; chưa duyệt triển khai |
| `AGENTS.md` | Quy tắc riêng, stack dự kiến, lệnh và quy tắc NotebookLM |
| `CLAUDE.md` | Nạp quy tắc, context và memory cho Claude Code |
| `memory.md` | Bài học kỹ thuật riêng của dự án |
| `design-system.md` | Nguồn chuẩn UI/UX: bố cục, màu, font, component và tiêu chí kiểm tra; bản đề xuất |
| `design-architecture.md` | Nguồn chuẩn kỹ thuật: module, dữ liệu, luồng xử lý, triển khai; có đánh giá Archify/Graphify |
| `app/` | Next.js với Better Auth email/mật khẩu, đăng ký công khai, sidebar lọc quyền; trang đăng nhập/đăng ký, tài khoản cá nhân và quản lý người dùng vi/en. Module nghiệp vụ còn là placeholder |
| `app/src/server/` | Prisma client dùng chung, cấu hình/hook Better Auth, kiểm tra phiên thật và test đổi mật khẩu/thu hồi phiên |
| `app/src/components/theme-toggle.tsx` | Chuyển Light/Dark ở đầu trang auth và app; next-themes lưu lựa chọn trong trình duyệt |
| `app/src/modules/account/` | Kiểm tra và lưu ảnh đại diện (`setAvatar`) |
| `app/src/modules/access/` | Quyền module, server action admin, hook bảo vệ admin duy nhất, promotion và test |
| `app/prisma/` | Schema PostgreSQL, migration có ràng buộc một admin, seed local |
| `app/scripts/promote-admin.ts` | Cấp admin cho tài khoản đã đăng ký; chỉ thành công khi chưa có admin |
| `../docs/superpowers/plans/2026-11-08-personal-workspace-auth-progress.md` | Phân công subagent, quyết định tích hợp và kết quả kiểm chứng auth |
| `.claude/skills/` | 11 skill riêng: UI UX Pro Max, frontend-design, React best practices, web guidelines, Prisma Client, Prisma ORM setup, Prisma CLI, shadcn, Graphify, Archify, Paperclip |
| `tools/graphify.ps1` | Chạy CLI Graphify bằng môi trường riêng, từ đúng thư mục dự án |
| `tools/graphify-requirements.txt` | Bộ phiên bản Python đã cài và kiểm tra cho Graphify |
| `tools/archify.ps1` | Chạy Archify trong phạm vi dự án |
| `tools/paperclip.ps1` | Chạy Paperclip bằng Node và dữ liệu riêng ngoài repo |
| `../docs/skills/paperclip.md` | Cấu trúc cài Paperclip, địa chỉ dashboard, cách chạy lại và phạm vi quyền |
| `../docs/skills/README.md` | Hướng dẫn tiếng Việt và liên kết tài liệu từng skill |
| `../docs/skills/web-skills-sources.json` | Repo nguồn, commit và phạm vi của 13 skill đã cài |

## Nguồn liên quan

- `../ai-engineer-roadmap/ai-engineer-study-plan.md`: nội dung lộ trình học cần nhập; đọc quy tắc dự án nguồn trước khi tích hợp.
- `../youtube-channel/context.md`: chỉ mục quy trình video, Remotion, Blender, phụ đề và thuyết minh hiện có.
- `../youtube-channel/AGENTS.md`: giới hạn thao tác với YouTube.

Hiện có UI và auth/database local trong `app/`; chưa có nội dung nghiệp vụ thật, Workspace, hạ tầng production hay notebook. Spec auth đã duyệt là nguồn bổ sung cho hai bản thiết kế. Tên `personal-workspace` là tên làm việc. Archify có hai sơ đồ mục tiêu trong `.archify/`; chưa phản ánh đầy đủ phần auth mới, cần tạo lại khi cần sơ đồ cập nhật. Graphify đã tạo graph ở `graphify-out/` (git-ignored) ngày 2026-11-08, loại `.claude/`, `.archify/`, `tools/` qua `.graphifyignore`; chạy `graphify update` khi code đổi nhiều. Paperclip đã tắt theo yêu cầu người dùng, giữ nguyên bản cài và database ngoài repo; không tự khởi động lại.
