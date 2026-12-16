# QA report (2026-12-16)

| Kiểm tra | Lệnh / cách | Kết quả |
|---|---|---|
| Cấu trúc bài và code | `node src/check.mjs` | 60 bài, 720 code block, 353 block chạy thật, 0 lỗi |
| Build | `node src/build.mjs` | 60/60 bài, 1654 mục search |
| Luồng trên trình duyệt | `py -3.11 src/qa.py` (Playwright, Chrome) | all checks passed |
| 66 trang ở 1920, 1366, 375px | Playwright, mở bằng file:// | 0 trang tràn ngang, 0 lỗi JS |
| Link nội bộ | kiểm file đích của mọi link trên 66 trang | 0 link gãy (không kiểm anchor) |
| Số điện thoại, email trong site | grep | không có |

## Chưa kiểm

- Giao diện mới xem bằng mắt rất ít trang; phần còn lại kiểm bằng đo kích thước và test tự động.
- 29 simulator do một subagent thử, người điều phối không tự kiểm từng cái.
- Code framework (React, Vue, Angular, NestJS, Playwright) phần lớn không chạy trong checker.
- Chỉ chạy trên Chrome/Windows.
