# delegate-handoff

Nguồn: viết riêng cho repo này, đi cùng `delegate-plan`.

**Làm gì:** in prompt giao một task trong plan đã duyệt cho Antigravity Desktop trên worktree riêng đã phân bổ. Không dùng skill này cho Antigravity CLI hoặc Codex CLI; hai target đó chạy relay tương ứng.

**Cách gọi:** `delegate-handoff antigravity-desktop T3 [job]`. Prompt nêu path tuyệt đối; người dùng mở đúng worktree trong Antigravity Desktop. Chỉ dùng `worktree-task-1/2/3`; slot bận/bẩn thì task giữ `pending`, không handoff. Task được đánh dấu `running` để giữ slot tới khi review xong. Re-handoff cùng task được giữ worktree dirty khi mọi thay đổi thuộc allowlist và là phần triển khai cũ; không reset/clean.

Prompt dặn agent chỉ chạy gate trong brief, không chạy test toàn bộ, build hay Graphify. Agent chỉ ghi report file được chỉ định trong brief, không stage/commit. Sau review và commit trong main worktree, tái tạo slot sạch tại commit mới nhất.

Chi tiết: `.claude/skills/delegate-handoff/SKILL.md`.
