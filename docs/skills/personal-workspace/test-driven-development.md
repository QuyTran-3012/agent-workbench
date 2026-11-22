# test-driven-development

**Làm gì:** làm theo vòng đỏ, xanh, refactor: viết test lỗi trước, sửa cho qua, rồi dọn code.

**Khi nào dùng:** viết logic mới, sửa bug, hoặc đổi hành vi; cần chứng minh code chạy đúng.

**Cách hoạt động:**
- Bước 0: dò bộ test và lệnh chạy của dự án trước.
- RED viết test thất bại, GREEN viết code tối thiểu cho qua, REFACTOR dọn mà test vẫn xanh.
- Sửa bug theo kiểu Prove-It: viết test tái hiện bug (đang đỏ) rồi mới sửa.
- Tháp test (nhỏ nhiều, lớn ít) và kích thước test theo tài nguyên.
- Test tốt: kiểm trạng thái thay vì tương tác, ưu tiên bản thật hơn mock, mẫu Arrange-Act-Assert, mỗi test một khái niệm, tên mô tả rõ.
- Có phần debug trên trình duyệt bằng DevTools và khi nào dùng subagent để test.

**Ví dụ:** “Sửa bug này: viết test tái hiện trước rồi mới sửa.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/test-driven-development/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `developer` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
