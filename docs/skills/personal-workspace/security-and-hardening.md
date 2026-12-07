# security-and-hardening

**Làm gì:** rà và gia cố bảo mật: dựng mô hình đe dọa trước, rồi áp các biện pháp chuẩn (OWASP Top Ten, xác thực, đầu vào, phụ thuộc, dữ liệu cá nhân, tính năng LLM).

**Khi nào dùng:** xử lý đầu vào người dùng, xác thực và phiên đăng nhập, lưu dữ liệu, tích hợp bên thứ ba, kiểm phụ thuộc, hoặc có dữ liệu cá nhân.

**Cách hoạt động:**
- Bắt đầu bằng mô hình đe dọa: vẽ ranh giới tin cậy, nêu tài sản cần bảo vệ, rà STRIDE, viết ca lạm dụng.
- Hệ ba mức: luôn làm, hỏi người trước khi làm, không bao giờ làm.
- Biện pháp: chống injection/XSS và kiểm quyền, xác thực và phiên, header/CORS, kiểm đầu vào và upload, chống SSRF, giới hạn tần suất, quản lý secret.
- Phụ thuộc: kiểm audit trên lockfile, chặn script cài đặt, không dùng `audit fix --force` tự động.
- Có checklist review, dấu hiệu cảnh báo và mục kiểm chứng.

**Ví dụ:** “Kiểm luồng đăng nhập này theo OWASP và nêu lỗ hổng.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/security-and-hardening/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `auditor` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
- Có file phụ `references/hardening-patterns.md`; giữ đủ file khi cập nhật.
