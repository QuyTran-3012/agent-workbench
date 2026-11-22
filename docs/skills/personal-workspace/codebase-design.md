# codebase-design

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/codebase-design/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [mattpocock/skills](https://github.com/mattpocock/skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `system-architect`.
- Giúp: từ vựng thiết kế module sâu: giao diện nhỏ, ruột lớn, chọn chỗ đặt seam.
- Dùng khi thiết kế hoặc cải thiện giao diện module, làm code dễ test và dễ dò cho AI.
- Ví dụ: “Module này nông quá, gộp lại thành module sâu hơn.”
- Thư mục kèm `DEEPENING.md`, `DESIGN-IT-TWICE.md`; giữ đủ file khi cập nhật.
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
