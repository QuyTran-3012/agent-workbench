# codebase-design

**Làm gì:** cho agent bộ từ vựng chung để thiết kế module “sâu”: giao diện nhỏ gọn, bên trong làm nhiều việc.

**Khi nào dùng:** thiết kế hoặc cải thiện giao diện module, tìm chỗ gộp module nông, quyết định đặt seam ở đâu, hoặc làm code dễ test và dễ cho AI dò.

**Cách hoạt động:**
- Phân biệt module sâu (giao diện nhỏ, nhiều hành vi) và module nông (giao diện gần bằng phần ruột).
- Thiết kế cho dễ test: nhận phụ thuộc từ ngoài thay vì tự tạo, trả kết quả thay vì gây side effect, giữ bề mặt nhỏ.
- Có bảng thuật ngữ, quan hệ giữa các khái niệm, và các cách nhìn đã bị loại.
- File phụ `DEEPENING.md` (cách làm sâu module) và `DESIGN-IT-TWICE.md` (thiết kế hai lần rồi so sánh).

**Ví dụ:** “Hai module này nông quá, đề xuất cách gộp thành một module sâu.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/codebase-design/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `system-architect` (`agents/profiles.yaml`).
- Nguồn (MIT): [mattpocock/skills](https://github.com/mattpocock/skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
- Giữ đủ các file phụ khi cập nhật skill.
