# delegate-handoff

Nguồn: viết riêng cho repo này, đi cùng `delegate-plan`.

**Làm gì:** in ra một prompt để bạn copy sang IDE của Claude, Codex hoặc Antigravity, giao một task trong plan đã duyệt. Prompt chỉ trỏ tới `Tn.brief.md` trong `.delegate/tasks/<job>/`, nên brief chỉ có một bản. Skill chạy trong phiên của người lập plan (Claude hoặc Codex), không chạy trong phiên agent nhận việc.

**Khi nào dùng:** task có cột `Giao qua` = `ide` (task giao cho Claude luôn là `ide`). Cách nói: "giao task qua IDE", "in prompt cho codex T2", "handoff T3 cho agy". Giao qua CLI thì dùng `codex-delegate` / `agy-delegate`; chưa có plan thì dùng [delegate-plan](delegate-plan.md).

**Cách gọi:** `delegate-handoff codex T2` hoặc `delegate-handoff agy T3 2026-11-10-ten-viec`. Agent là `claude`, `codex` hoặc `agy` (`antigravity` cũng được). Bỏ tên job thì skill tự tìm job có task đó giao qua `ide`; không có hoặc có nhiều thì hỏi bạn.

**Hỏi trước khi chạy:** nếu bạn không tự gõ `/delegate-handoff` (agent tự chọn skill từ câu bạn nói, hoặc đi từ `delegate-plan` sang), skill hỏi lại "Bạn có cần tôi lập plan giao việc cho agent khác (delegate-plan) trước không?". Có thì chạy `delegate-plan`; không thì giao task như bình thường.

**Kết quả:**
- Nếu repo có `.delegate/tasks-tool.json`, handoff dùng tool riêng để lưu prompt đầy đủ vào Description và assignee riêng. Ticket sẵn sàng ở Cần làm; agent nhận và claim thành công mới sang Đang làm. Orchestrator giữ ID/link/version trong plan; giao lại không tạo ticket mới hoặc tự mở lại phiên đang chạy. Xem [hướng dẫn tool](../../delegate-tasks-tool.md).
- Một khối code trong chat chứa prompt, không tạo file prompt. Dòng đầu cho bạn biết dán vào IDE nào, chọn model và effort nào.
- Trạng thái task trong `plan.md` đổi thành `running` (ô đó, cộng ghi chú review cũ nếu giao lại).
- Agent nhận việc ghi `Tn.report.md` vào thư mục job (file duy nhất nó được ghi trong `.delegate/`), không `git add`, không `git commit`. Xong thì bạn báo lại để người lập plan review.

**4 trường hợp skill dừng lại** (nói lý do và việc bạn cần làm):
1. Plan chưa duyệt (dòng `Trạng thái plan` không bắt đầu bằng `đã duyệt`).
2. Agent bạn gọi không khớp cột `Agent` của task.
3. Cột `Giao qua` không phải `ide`.
4. Thiếu `Tn.brief.md`.

Có task trong cột `Phụ thuộc` chưa `done`: skill nêu tên task đó và hỏi bạn có giao luôn không.

Ngoài ra: đã có `Tn.report.md` thì skill tự chép ghi chú review sang "Nhật ký review" rồi mới giao lại; task đang `done` thì hỏi trước.

Trước khi giao, nếu một file trong danh sách brief cho phép đang có thay đổi chưa commit thì skill hỏi bạn trước (để không lẫn với phần agent sửa).

Thiết kế: `docs/superpowers/specs/2026-11-10-delegate-handoff-design.md`. Chi tiết: `.claude/skills/delegate-handoff/SKILL.md`.
