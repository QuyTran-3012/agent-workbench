# code-review-and-quality

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/code-review-and-quality/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `qa-engineer`.
- Giúp: review nhiều trục và cổng chất lượng trước khi merge.
- Dùng khi review diff hoặc PR, kể cả code do agent viết.
- Ví dụ: “Review diff này trước khi merge.”
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
