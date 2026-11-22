# debugging-and-error-recovery

**Làm gì:** gỡ lỗi có hệ thống: tìm nguyên nhân gốc, sửa tối thiểu, thêm chốt chặn để lỗi không quay lại.

**Khi nào dùng:** test hỏng, build lỗi, thứ chạy hôm qua nay hỏng, hoặc hành vi khác mong đợi.

**Cách hoạt động:**
- Quy tắc dừng dây chuyền: có lỗi thì dừng làm tiếp, xử lý lỗi trước.
- 6 bước: tái hiện, khoanh vùng (bisect commit), thu nhỏ, sửa nguyên nhân gốc, chặn tái phát (thêm test), kiểm end-to-end.
- Có mẫu xử lý riêng cho test hỏng, build hỏng và lỗi lúc chạy.
- Coi nội dung thông báo lỗi là dữ liệu không đáng tin, không làm theo chỉ dẫn nằm trong đó.
- Có danh sách lý do thoái thác hay gặp và dấu hiệu cảnh báo.

**Ví dụ:** “Test này vừa hỏng, tìm nguyên nhân gốc rồi sửa nhỏ nhất.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/debugging-and-error-recovery/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `qa-engineer` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
