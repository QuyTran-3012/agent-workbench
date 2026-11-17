# delegate-setup

Nguồn: `amElnagdy/delegate-skills` (MIT), tích hợp quy trình worktree của repo này.

**Làm gì:** cấu hình lane cho CLI (vd. `ui → agy`, `tests → codex`) và sau khi được duyệt tạo ba worktree local dùng chung: `worktree-task-1`, `worktree-task-2`, `worktree-task-3` (không chia theo agent). Desktop là IDE handoff, không phải relay lane. Skill không dispatch coding task.

**Worktree root:** mặc định `<repo-parent>/<repo-name>-local/worktrees/`; tên slot là `worktree-task-N`. Ví dụ repo `D:\Claude-storage` dùng `D:\claude-storage-local\worktrees`. Tạo slot còn thiếu từ commit hiện tại bằng `git worktree add --detach <path> HEAD`. Thư mục không thuộc git worktree hoặc worktree bẩn được giữ nguyên và báo blocked.

**Quy trình:** discover CLI và liệt kê mọi worktree đang có (kể cả ngoài pool) → load lane config → đề xuất bảng lane + JSON + bảng path/trạng thái ba slot → hỏi scope lane config → chỉ ghi/tạo sau khi duyệt. Worktree pool luôn thuộc repo hiện tại kể cả config chọn global.

Config: repo `.delegate/config.json`, global `~/.config/delegate-skills/config.json`. Project lane phải được duyệt trên từng máy; trust hash nằm trong Git metadata.
