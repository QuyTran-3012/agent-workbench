# security-and-hardening

- Phạm vi: riêng AI Office, tại `personal-workspace/ai-office/config/skills/vendor/security-and-hardening/`. Không nằm trong `.claude/skills/`, Claude Code Desktop không tự nạp; agent AI Office đọc qua `registry.yaml`.
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Vai dùng (`agents/profiles.yaml`): `auditor`.
- Giúp: checklist bảo mật: OWASP Top Ten, đầu vào, phiên đăng nhập, phụ thuộc.
- Dùng khi xử lý đầu vào người dùng, xác thực, lưu dữ liệu, hoặc kiểm phụ thuộc.
- Ví dụ: “Kiểm luồng đăng nhập theo OWASP.”
- Có `references/hardening-patterns.md`; giữ đủ file khi cập nhật.
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
