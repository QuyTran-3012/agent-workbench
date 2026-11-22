# shipping-and-launch

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/shipping-and-launch/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `release-manager`.
- Giúp: checklist trước khi phát hành: giám sát, rollout theo giai đoạn, rollback.
- Dùng khi chuẩn bị đưa lên production.
- Ví dụ: “Lập checklist trước khi deploy bản này.”
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
