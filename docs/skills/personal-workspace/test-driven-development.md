# test-driven-development

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/test-driven-development/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `developer`.
- Giúp: viết test lỗi trước, rồi sửa code (đỏ, xanh, refactor).
- Dùng khi viết logic mới, sửa bug hoặc đổi hành vi.
- Ví dụ: “Sửa bug này: viết test tái hiện trước.”
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
