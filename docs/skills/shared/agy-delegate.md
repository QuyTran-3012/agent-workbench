# agy-delegate

Nguồn: [amElnagdy/delegate-skills](https://github.com/amElnagdy/delegate-skills) (MIT), commit `3aa72d6` (2026-10-14).

**Làm gì:** agent đang chạy (Claude) làm **người điều phối**, giao một việc code cho **Antigravity CLI (`agy`)** chạy nền, rồi review diff và tự commit. Antigravity chỉ code, không commit.

**Khi nào dùng:** "giao việc này cho Antigravity", "chạy qua agy", hoặc muốn xếp hàng nhiều task cho agy làm trong khi mình review. Không dùng cho việc nhỏ làm luôn được.

**Cần có:** `agy` đã cài và đăng nhập (`agy models` chạy được), Node.js, git.

**Quy trình mỗi task:**
1. Viết brief: mục tiêu, hiện trạng, sửa gì, không đụng gì, lệnh kiểm tra thật của project. Antigravity không thấy lịch sử chat, chỉ thấy brief và file trong repo.
2. Chạy `scripts/relay.mjs` để gửi brief cho `agy` và theo dõi.
3. Đọc báo cáo của Antigravity.
4. Review diff, chạy lệnh kiểm tra.
5. Tự commit.

**Lưu ý:**
- Mặc định **không** dùng `--dangerously-skip-permissions`. Ở chế độ chạy nền, agy có thể tự từ chối quyền ghi file; relay sẽ phát hiện và báo lại chứ không báo "xong".
- Trong repo này (người dùng quyết định ngày 2026-11-20): lượt ghi luôn thêm `--dangerously-skip-permissions`. Không có cờ này, agy 1.5.13 trên Windows từ chối lệnh shell đầu tiên và không sửa gì. Orchestrator vẫn review diff và chạy lại gate; allowlist trong brief là giới hạn duy nhất. Lượt chỉ đọc vẫn dùng `--read-only`.
- `--read-only`: chỉ nhờ Antigravity review hoặc đọc code, không sửa.
- Chi tiết: `.claude/skills/agy-delegate/references/`.

**Ví dụ:** "giao cho agy viết endpoint thêm tài liệu, mình review".
