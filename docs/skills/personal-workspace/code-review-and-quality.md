# code-review-and-quality

**Làm gì:** review thay đổi theo năm trục và đưa ra kết luận có phân loại, trước khi code vào nhánh chính.

**Khi nào dùng:** review diff hoặc PR, kể cả code do agent hoặc chính mình viết.

**Cách hoạt động:**
- Năm trục: đúng đắn, dễ đọc và đơn giản, kiến trúc, bảo mật, hiệu năng.
- Quy trình 5 bước: hiểu bối cảnh, đọc test trước, đọc phần cài đặt, phân loại phát hiện, kiểm lại việc đã kiểm.
- Có hướng dẫn cỡ thay đổi hợp lý, cách viết mô tả thay đổi, xử lý code chết, cách giải quyết bất đồng.
- Quy tắc nâng phụ thuộc: đọc changelog, mỗi lần một gói, để test quyết định, soi lockfile.
- Kết quả theo mẫu: bối cảnh, từng trục, kiểm chứng, kết luận (verdict).

**Ví dụ:** “Review diff này theo 5 trục trước khi merge.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/code-review-and-quality/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `qa-engineer` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
