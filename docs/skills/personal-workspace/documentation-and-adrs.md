# documentation-and-adrs

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/documentation-and-adrs/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `system-architect`.
- Giúp: ghi quyết định kiến trúc (ADR) và phát hiện tài liệu lệch khỏi code.
- Dùng khi đổi API công khai, ra tính năng, hoặc nghi doc đã cũ.
- Ví dụ: “Ghi ADR vì sao chọn PostgreSQL thay vì SQLite.”
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
