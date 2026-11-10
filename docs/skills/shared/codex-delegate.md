# codex-delegate

Nguồn: [amElnagdy/delegate-skills](https://github.com/amElnagdy/delegate-skills) (MIT), commit `3aa72d6` (2026-10-14).

**Làm gì:** agent đang chạy (Claude) làm **người điều phối**, giao một việc code cho **OpenAI Codex CLI (`codex`)** chạy nền, rồi review diff và tự commit. Codex chỉ code, không commit.

**Khi nào dùng:** "giao việc này cho Codex", "chạy qua Codex", hoặc muốn xếp hàng nhiều task cho Codex làm trong khi mình review. Không dùng cho việc nhỏ làm luôn được.

**Cần có:** `codex` CLI đã cài và đăng nhập, Node 18+, git. **Máy này chưa có `codex` trên PATH**: cài bằng `npm i -g @openai/codex` rồi chạy `codex` để đăng nhập.

**Quy trình mỗi task:**
1. Viết brief: mục tiêu, hiện trạng, sửa gì, không đụng gì, lệnh kiểm tra thật của project. Codex không thấy lịch sử chat, chỉ thấy brief và file trong repo.
2. Chạy `scripts/relay.mjs` để gửi brief cho `codex` và theo dõi.
3. Đọc báo cáo của Codex.
4. Review diff, chạy lệnh kiểm tra.
5. Tự commit.

**Lưu ý:**
- Mặc định Codex chạy trong sandbox `workspace-write`: sửa được file trong repo nhưng không ghi được `.git`, nên commit luôn do agent điều phối làm.
- `--read-only`: chỉ nhờ Codex review hoặc chẩn đoán, không sửa.
- `--network-access`: cho phép Codex dùng mạng trong sandbox (cài package, `gh`, `curl`). Chỉ bật khi task cần.
- Chi tiết: `.claude/skills/codex-delegate/references/`.

**Ví dụ:** "giao cho Codex viết endpoint thêm tài liệu, mình review".
