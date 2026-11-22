# incremental-implementation

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/incremental-implementation/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `developer`.
- Giúp: làm từng lát mỏng, kiểm từng lát.
- Dùng khi tính năng chạm nhiều file, hoặc nhận việc kế tiếp từ plan.
- Ví dụ: “Làm tính năng này thành 4 bước nhỏ, mỗi bước chạy test.”
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
