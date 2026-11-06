# notebooklm

**Làm gì:** cho Claude điều khiển Google NotebookLM (nay gọi là Gemini Notebook) qua lệnh `notebooklm`: tạo notebook, thêm nguồn (URL, file, văn bản), hỏi đáp có trích dẫn, nghiên cứu sâu, tạo audio/mind map/quiz… Nguồn: [teng-lin/notebooklm-py](https://github.com/teng-lin/notebooklm-py) (MIT).

**Khi nào dùng:** nhắc tới NotebookLM hoặc muốn hỏi đáp trên tài liệu của một dự án.

**Mỗi dự án một notebook:** `AGENTS.md` của từng thư mục dự án có mục `## NotebookLM` ghi ID notebook của dự án đó. Claude luôn gọi lệnh kèm `-n <id>`, không dùng `notebooklm use`, nên không bao giờ hỏi nhầm notebook của dự án khác.

## Cài trên máy mới

Skill nằm sẵn trong repo, chỉ cần cài lệnh `notebooklm` và đăng nhập:

```bash
uv tool install "notebooklm-py[browser]"
notebooklm login
notebooklm auth check --test --json
```

`notebooklm login` mở trình duyệt để **bạn tự đăng nhập Google**. Lệnh cuối phải trả về `"status": "ok"`.

## Lưu ý

- Đây là API **không chính thức**: Google có thể đổi giao diện làm lệnh hỏng, hoặc hạn chế tài khoản. Nên dùng tài khoản Google phụ.
- File đăng nhập nằm ở `~/.notebooklm/`, ngoài repo. Đó là quyền truy cập toàn bộ tài khoản: không commit, không chia sẻ.
- Trong repo chỉ giữ `SKILL.md` và `LICENSE`. Lệnh `npx skills add teng-lin/notebooklm-py@notebooklm` chép cả repo gốc (khoảng 120MB). Muốn cập nhật thì chạy lại lệnh đó, rồi xóa mọi thứ trong `.claude/skills/notebooklm/` trừ hai file này.
- Cập nhật lệnh CLI: `uv tool upgrade notebooklm-py`.

**Ví dụ:** "thêm link này vào notebook của dự án cv-job-search rồi tóm tắt giúp tôi".
