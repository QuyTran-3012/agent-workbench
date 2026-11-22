# spec-driven-development

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/spec-driven-development/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `requirement-analyst`.
- Giúp: viết spec (mục tiêu, phạm vi, tiêu chí) trước khi code.
- Dùng khi bắt đầu tính năng mới mà chưa có spec, hoặc yêu cầu còn mơ hồ.
- Ví dụ: “Viết spec cho tính năng xuất báo cáo trước khi làm.”
- Thay `grilling` vì `grilling` hỏi người dùng liên tục, không hợp khi agent chạy ngầm. Skill vẫn có bước hỏi: khi chạy ngầm, ghi câu hỏi vào handoff thay vì chờ.
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
