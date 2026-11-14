# delegate-plan

Nguồn: viết riêng cho repo này, dựa trên `agy-delegate` và `codex-delegate`.

**Làm gì:** biến một yêu cầu thô thành file plan giao việc: chia task, chấm độ phức tạp L1–L4, đề xuất agent và model cho từng task. Sau khi bạn duyệt, người lập plan (Claude hoặc Codex) giao từng task qua `codex-delegate` hoặc `agy-delegate`, đọc báo cáo, review diff rồi tự commit.

**Khi nào dùng:** "lên plan giao việc", "chia việc cho các agent", "việc nào giao cho con nào". Nếu chỉ có một việc và đã biết giao cho ai thì dùng thẳng `agy-delegate` hoặc `codex-delegate`.

**Nơi làm việc chung:** `.delegate/tasks/YYYY-MM-DD-<tên-việc>/`

| File | Ai ghi | Nội dung |
|---|---|---|
| `plan.md` | Người lập plan | Bảng giao việc và trạng thái |
| `T1.brief.md` | Người lập plan | Đề bài, tất cả những gì agent nhận được |
| `T1.report.md` | Người lập plan (task `cli`) / agent nhận việc (task `ide`) | Báo cáo của agent cộng với ghi chú review |
| `runs/T1/` | relay | `result.json` và log, không commit |

Với task `cli`, agent không tự ghi report: relay đã lấy sẵn báo cáo cuối của agent, còn file report do agent ghi sẽ lẫn vào diff cần review và bị bỏ khi chạy `--read-only`.

**Hai cách giao** (cột `Giao qua` trong bảng giao việc, bạn đổi được lúc duyệt):
- `cli`: chạy bằng `codex-delegate` / `agy-delegate`. Relay lấy báo cáo, người lập plan ghi `T1.report.md`.
- `ide`: người lập plan gọi `delegate-handoff` (xem [delegate-handoff.md](delegate-handoff.md)), in prompt để bạn dán sang IDE; agent nhận việc tự ghi `T1.report.md`. Task giao Claude luôn là `ide`.

**Quy trình:**
1. Viết plan và brief. Viết plan không cần cài CLI.
2. Dừng chờ duyệt. Bạn chọn model cho từng task ở bước này, cột agent và model trước đó chỉ là đề xuất.
3. Commit thư mục task, rồi giao lần lượt từng task theo thứ tự phụ thuộc: task `cli` qua relay, task `ide` qua `delegate-handoff` (bạn dán prompt sang IDE rồi báo xong).
4. Mỗi task: đọc báo cáo, chạy lại lệnh kiểm tra, đọc diff, so file đã sửa với danh sách brief cho phép, commit riêng.
5. Kiểm tra toàn bộ lần cuối và báo lại.

**Cấu hình:**
- Lane: `.delegate/config.json` (sửa bằng `delegate-setup`).
- Quy ước mức độ và model: `.delegate/model-conventions.md`. Có file này thì nó thắng bảng mặc định trong skill.

**Lưu ý:**
- Mặc định chạy tuần tự. Chỉ chạy song song khi bạn yêu cầu và các task không chung file.
- Skill không tự push.
- Chi tiết: `.claude/skills/delegate-plan/SKILL.md`.

**Ví dụ:** "thêm trang đăng nhập có test, lên plan giao việc cho Codex với Gemini".
