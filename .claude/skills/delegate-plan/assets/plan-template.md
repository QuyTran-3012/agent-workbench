# Plan: <tên công việc>

- Ngày tạo: <YYYY-MM-DD>
- Yêu cầu gốc: <lời của người dùng>
- Trạng thái plan: chờ duyệt <!-- chờ duyệt | đã duyệt | xong -->

## Mục tiêu

<Một đến ba câu: xong việc thì cái gì đúng.>

## Quyết định thiết kế đã chốt

<Những điều implementer phải tuân theo, không tự quyết lại.>

## Bảng giao việc

Agent và model là đề xuất cho tới khi người dùng duyệt. Giao qua `cli` = chạy bằng `codex-delegate` / `agy-delegate`; `ide` = người lập plan gọi `delegate-handoff`, người dùng dán prompt sang IDE. Task giao Claude luôn là `ide`. Cột Model / effort ghi `<model> / <effort>`, hoặc chỉ `<model>`.

| ID | Việc | Mức | Lane | Agent | Model / effort | Giao qua | File được sửa | Phụ thuộc | Trạng thái | Commit |
|---|---|---|---|---|---|---|---|---|---|---|
| T1 | | L1 | | | | cli | | – | pending | |

## Lệnh kiểm tra

<Lệnh test, lint, build thật của repo. Không có thì ghi rõ "không có".>

## Cần người dùng quyết định

- <Model cho từng task, và các câu hỏi còn mở.>

## Nhật ký review

<Sau mỗi task: đã kiểm tra gì, kết quả, implementer tự quyết điều gì.>

## Tasks sync

<Chỉ dùng nếu repo cấu hình task tool. Ghi ID task, ticket ID/key/link, version mới nhất và trạng thái sync; không ghi cookie/token. Nếu lỗi: sync pending + mã lỗi.>
