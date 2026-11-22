# debugging-and-error-recovery

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/debugging-and-error-recovery/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `qa-engineer`.
- Giúp: gỡ lỗi có hệ thống: tìm nguyên nhân gốc, sửa tối thiểu.
- Dùng khi test hỏng, build lỗi, hoặc hành vi khác mong đợi.
- Ví dụ: “Test này vừa hỏng, tìm nguyên nhân gốc.”
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
