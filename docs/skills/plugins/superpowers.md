# Plugin superpowers

Bộ quy trình làm việc: chốt thiết kế → lập kế hoạch → viết test → code → kiểm tra → review. Claude tự gọi skill phù hợp theo việc đang làm; cũng gọi trực tiếp được bằng `/superpowers:<tên>`.

Nguồn: marketplace `claude-plugins-official`. Trên máy, code nằm ở `~/.claude/plugins/cache/claude-plugins-official/superpowers/<phiên-bản>/skills/`.

## Thiết kế và lập kế hoạch

| Skill | Dùng khi | Làm gì |
|---|---|---|
| `brainstorming` | Trước mọi việc tạo mới: tính năng, component, thay đổi hành vi | Hỏi rõ mục đích, đề xuất cách làm, trình bày thiết kế và chờ bạn duyệt rồi mới code. Việc lớn thì viết spec vào `docs/superpowers/specs/` |
| `writing-plans` | Đã có spec, chuẩn bị code việc nhiều bước | Viết kế hoạch triển khai chi tiết từng bước |
| `executing-plans` | Chạy kế hoạch ngay trong session hiện tại | Claude tự làm lần lượt từng bước của kế hoạch |
| `subagent-driven-development` | Kế hoạch có nhiều task độc lập | Giao mỗi task cho một subagent, Claude điều phối và review |
| `dispatching-parallel-agents` | Có từ 2 việc độc lập trở lên | Chạy nhiều agent song song |

## Code và sửa lỗi

| Skill | Dùng khi | Làm gì |
|---|---|---|
| `test-driven-development` | Làm tính năng hoặc sửa lỗi | Viết test trước, thấy test fail, rồi mới viết code cho pass |
| `systematic-debugging` | Gặp lỗi, test fail, hành vi lạ | Tìm nguyên nhân gốc trước khi đề xuất sửa |
| `using-git-worktrees` | Bắt đầu tính năng cần tách khỏi thư mục đang làm | Tạo git worktree riêng để làm |

## Kiểm tra, review và kết thúc

| Skill | Dùng khi | Làm gì |
|---|---|---|
| `verification-before-completion` | Sắp báo "xong", "đã sửa", "test pass", trước khi commit/PR | Bắt buộc chạy lệnh kiểm tra và xem kết quả trước khi khẳng định |
| `requesting-code-review` | Xong task hoặc tính năng lớn, trước khi merge | Nhờ review xem đã đúng yêu cầu chưa |
| `receiving-code-review` | Nhận góp ý review | Kiểm chứng từng góp ý về mặt kỹ thuật thay vì làm theo mù quáng |
| `finishing-a-development-branch` | Code xong, test pass | Chọn cách đưa vào nhánh chính: merge, PR, hay giữ lại |

## Về chính superpowers

| Skill | Dùng khi | Làm gì |
|---|---|---|
| `using-superpowers` | Tự chạy đầu mỗi session | Dạy Claude tìm và dùng skill trước khi trả lời |
| `writing-skills` | Tạo hoặc sửa skill | Hướng dẫn viết skill và kiểm tra skill chạy đúng |
| `diagnosing-superpowers` | Session chạy tệ: làm lặp, bỏ qua kế hoạch, skill không kích hoạt, tốn kém | Tìm nguyên nhân, có thể tạo báo cáo lỗi gửi tác giả plugin |
