# delegate-plan

Nguồn: viết riêng cho repo này, phối hợp với `agy-delegate`, `codex-delegate`, `delegate-setup` và `delegate-handoff`.

**Làm gì:** chia yêu cầu thành task L1–L4; đề xuất target, model, worktree slot và path tuyệt đối cho từng task; sau khi duyệt, giao, review diff và tự commit.

**Ba target:**

- `agy-cli`: Antigravity CLI qua `agy-delegate`.
- `antigravity-desktop`: prompt handoff, người dùng mở đúng worktree trong Antigravity Desktop.
- `codex-cli`: Codex CLI qua `codex-delegate`.

CLI phù hợp task có scope/gates rõ và CLI đã sẵn sàng; Desktop phù hợp làm việc tương tác trong IDE. Đây là đề xuất theo task, không đánh đồng ba target.

**Worktree:** `delegate-setup` dựng sẵn ba slot `worktree-task-1`, `worktree-task-2`, `worktree-task-3` trong `<repo-parent>/<repo-name>-local/worktrees/`, không gắn với agent nào. Khi giao việc, liệt kê mọi worktree (`git worktree list --porcelain`) kèm branch/commit, sạch/bẩn và task `running`/`review` đang giữ (quét mọi plan chưa xong), rồi chọn slot sạch, rảnh, số nhỏ nhất. Chỉ làm việc trên 3 slot này (không main, không worktree khác); slot bận/bẩn thì task giữ `pending`, hết slot thì báo và chờ, không tự tạo thêm. Plan ghi slot/path; task song song phải dùng slot khác nhau. CLI relay nhận `--cd <path>`, Antigravity Desktop mở trực tiếp path đó. Slot được giữ tới khi review/commit xong, rồi tạo lại sạch tại commit mới.

**Gate:** brief chỉ ghi test của file task sửa, typecheck và lint file đó; agent không chạy `npm test` toàn bộ, build, lint toàn bộ hay Graphify. Review chạy lại đúng gate đó; Graphify `update .` chạy ở main sau khi task `done`; gate đầy đủ chạy một lần sau task cuối.

**Quy trình:** viết plan/brief → chờ duyệt → commit job folder → dispatch từ worktree được chỉ định → review gates/diff → commit trong main worktree → làm mới slot. Mặc định chạy tuần tự; chỉ song song khi được yêu cầu, file không trùng và slot riêng.

Skill không tự push. Xem chi tiết tại `.claude/skills/delegate-plan/SKILL.md`.
