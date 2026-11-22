# documentation-and-adrs

**Làm gì:** ghi lại quyết định kiến trúc (ADR) và lý do, viết tài liệu đúng chỗ, và phát hiện tài liệu đã lệch khỏi code.

**Khi nào dùng:** đổi kiến trúc hoặc API công khai, ra tính năng, nghi doc đã cũ, hoặc muốn thiết lập kiểm tra để doc không âm thầm lỗi thời.

**Cách hoạt động:**
- ADR theo mẫu: trạng thái, ngày, bối cảnh, quyết định, phương án đã xét, hệ quả. Ưu tiên theo quy ước ADR sẵn có của repo.
- Comment trong code chỉ giải thích “vì sao” và các chỗ dễ vấp; không chú thích điều code đã nói rõ.
- API: ưu tiên mô tả bằng kiểu (TypeScript), REST thì dùng OpenAPI.
- README có cấu trúc cố định (chạy nhanh, lệnh, kiến trúc, đóng góp); changelog theo mục Added/Fixed/Changed.
- Có phần viết doc cho agent, soát văn phong, và phát hiện “doc drift” để biết module nào doc còn đúng.

**Ví dụ:** “Ghi ADR: vì sao chọn PostgreSQL thay vì SQLite cho dự án này.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/documentation-and-adrs/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `system-architect` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
