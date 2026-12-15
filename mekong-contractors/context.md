# Context: mekong-contractors

Mục lục tài liệu của dự án Nhà Thầu Miền Tây.

| File | Nội dung |
|---|---|
| `README.md` | Giới thiệu, trạng thái, phạm vi đã chốt và liên kết tài liệu |
| `business-features.md` | Nghiệp vụ chính, tóm tắt tính năng, vai trò, business flow và phần loại khỏi phạm vi |
| `project-definition.md` | Chỉ mục hiện hành; bản tổng hợp/dự toán trước khi chốt nghiệp vụ được lưu trong archive |
| `project-plan.md` | Checklist tài liệu và triển khai, kèm bảng theo dõi để người dùng cập nhật |
| `plan-demo.md` | Kế hoạch demo frontend với dữ liệu và login mô phỏng, 9 nhóm màn hình, 5 phần công việc và bảng theo dõi; đã dựng bản demo ở `demo/`, còn các mục kiểm tra Phần 5 |
| `ai-office-plan.md` | Kế hoạch làm app Mekong bằng AI Office: các đợt P01–P10, nguồn hình cho task UI, cấu hình stage, điểm duyệt còn mở (chuyển từ `personal-workspace/ai-office/` ngày 2026-11-27) |
| `ai-office-plans/` | Plan từng đợt P02–P10 cho AI Office (`<đợt>.request.md` + thư mục plan, acceptance, architecture), `README.md` và `cross-plan-dependencies.json` (phụ thuộc giữa plan) |
| `app/` | Code ứng dụng thật (Next.js), chỉ làm qua task AI Office đã duyệt; quy tắc riêng trong `app/AGENTS.md` |
| `docker-compose.db.yml`, `docker-compose.app.yml` | PostgreSQL 17 và container app của dự án |
| `tools/graphify.sh` | Chạy Graphify cho dự án bằng venv đã ghim của `personal-workspace` |
| `demo/` | App Next.js demo (dữ liệu và đăng nhập mô phỏng), chạy theo `demo/README.md` |
| `docs/README.md` | Trạng thái đồng bộ, ma trận truy vết BF/FR, bản vẽ hiện hành và chi tiết còn mở |
| `docs/business-flow.md` | Baseline nghiệp vụ đã chốt: public/comment không login; customer login xác thực công trình/lưu yêu thích; nhu cầu/báo giá nội bộ và tiến độ read-only |
| `docs/access-and-content.md` | Các xác nhận về quyền Admin/nhà thầu/khách, xác thực công trình, yêu thích và giới hạn ảnh/video |
| `docs/software-architecture.md` | Kiến trúc phần mềm: module, phân lớp, phụ thuộc và đánh đổi |
| `docs/system-design.md` | Thiết kế hệ thống: tải, dữ liệu, API, transaction, bảo mật và vận hành |
| `docs/ui-ux.md` | Điều hướng, user flow, danh sách màn hình và wireframe responsive |
| `docs/design-system.md` | Token, component, accessibility và quy tắc giao diện |
| `docs/diagrams/` | Bản vẽ kiến trúc, hệ thống, UI và design system; có phối cảnh desktop đã chọn cho trang chủ thương hiệu, bản phác responsive trước đó, bảng Design System v0.5 và wireframe G01/G02 và 11 màn quản lý (`ui-wireframes-*.svg/png`) |
| `docs/browser-qa-roles-plan.md` | Nháp chờ duyệt (2026-11-27): Playwright CLI kiểm UI theo role ở stage Implementation và Browser QA; skill `mekong-playwright-qa` và `tools/qa/` trong file là đề xuất, chưa tạo |
| `docs/archive/` | Bản tổng hợp ban đầu và thiết kế/bản vẽ v0.1, chỉ để tham khảo lịch sử |
| `docs/skill-sources.json` | Nguồn cài đặt, commit và hash của bốn skill dự án |
| `.claude/skills/` | Bốn skill chính cho kiến trúc, hệ thống, UX và design system |
| `AGENTS.md` | Quy tắc dự án và trạng thái NotebookLM |
| `CLAUDE.md` | Cầu nối nạp quy tắc, mục lục và bài học cho Claude Code |
| `memory.md` | Bài học kỹ thuật và vận hành của dự án |

Tham chiếu: `../personal-workspace/` là nguồn đối chiếu công nghệ; `../docs/skills/README.md` là danh mục skill dùng chung.
