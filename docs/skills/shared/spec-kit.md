# spec-kit (speckit-*)

Nguồn: `github/spec-kit` (repo chính chủ của GitHub, khoảng 150K sao), CLI `specify-cli` v1.4.3. Cài ngày 2026-11-20 bằng `specify init --here --force --integration claude --integration-options="--no-model-invocation" --script sh` ở gốc repo.

**Làm gì:** quy trình Spec-Driven Development: viết spec (làm gì, vì sao) → plan kỹ thuật → danh sách task → code → kiểm tra còn thiếu gì. Mỗi bước là một skill, chạy lần lượt trong chat của agent, đọc kết quả rồi mới sang bước sau.

**Các skill (9 cái, trong `.claude/skills/speckit-*`):**
- `/speckit-constitution`: nguyên tắc chung của dự án, chạy một lần (ghi vào `.specify/memory/constitution.md`)
- `/speckit-specify <mô tả tính năng>`: tạo spec
- `/speckit-clarify` (tùy chọn): hỏi lại chỗ mơ hồ, chạy trước plan
- `/speckit-plan <stack, ràng buộc>`: plan kỹ thuật
- `/speckit-checklist` (tùy chọn): checklist kiểm tra độ đầy đủ của yêu cầu
- `/speckit-tasks`: chia task
- `/speckit-analyze` (tùy chọn): kiểm tra spec/plan/tasks có khớp nhau
- `/speckit-implement`: code theo task
- `/speckit-converge`: so code với spec, thêm task còn thiếu; lặp implement + converge tới khi báo `Converged`

**Khi nào dùng:** chỉ khi người dùng gọi. Các skill đặt `disable-model-invocation: true` để không chiếm chỗ trong danh sách skill và không tranh với chuỗi `superpowers:brainstorming` → `writing-plans` mặc định. Codex và Antigravity thấy chúng qua symlink `.agents/skills`.

**Lưu ý:**
- Không sửa tay các file `speckit-*` và `.specify/`; đổi qua `specify` (vd. `specify integration upgrade claude`). Nâng cấp: `uv tool upgrade specify-cli`.
- CLI nằm ở `~/.local/bin/specify.exe`, chưa có trong PATH (chạy `uv tool update-shell` nếu cần). Không có extension git: spec-kit không tự tạo branch.
- Script là bản `sh`, chạy qua Git Bash trên Windows.

**Ví dụ:** "/speckit-specify Trang quản lý hợp đồng cho mekong-contractors, lọc theo trạng thái".
