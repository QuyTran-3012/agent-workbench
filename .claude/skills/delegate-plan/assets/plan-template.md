# Plan: <tên công việc>

- Ngày tạo: <YYYY-MM-DD>
- Yêu cầu gốc: <lời của người dùng>
- Trạng thái plan: chờ duyệt <!-- chờ duyệt | đã duyệt | xong -->

## Mục tiêu

<Một đến ba câu: xong việc thì cái gì đúng.>

## Quyết định thiết kế đã chốt

<Những điều implementer phải tuân theo, không tự quyết lại.>

## Bảng giao việc

Execution target, model và worktree là đề xuất tới khi duyệt. Chọn `agy-cli`, `antigravity-desktop` hoặc `codex-cli`; slot là `worktree-task-1..3`, dùng chung cho mọi target; chọn slot sạch chưa có task `running`/`review` giữ; task song song dùng slot khác nhau. Chỉ làm việc trên 3 slot này; slot bận hoặc bẩn thì task giữ `pending`. Ghi đường dẫn worktree tuyệt đối. Model / effort ghi `<model> / <effort>` hoặc chỉ `<model>`.

| ID | Việc | Mức | Lane | Agent / target | Model / effort | Worktree slot | Worktree path | File được sửa | Phụ thuộc | Trạng thái | Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|
| T1 | | L1 | | agy-cli / antigravity-desktop / codex-cli | | | | | – | pending | |

## Lệnh kiểm tra

<Lệnh test, lint, build thật của repo. Không có thì ghi rõ "không có".>

## Cần người dùng quyết định

- <Model, execution target và các câu hỏi còn mở.>

## Nhật ký review

<Sau mỗi task: đã kiểm tra gì, kết quả, implementer tự quyết điều gì.>
