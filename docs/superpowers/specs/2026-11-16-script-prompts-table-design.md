# Bảng prompt kịch bản (Muse + Philosophy)

Ngày: 2026-11-16. Trạng thái: đã duyệt bằng lời ("ok làm đi").

## Mục đích
Admin sửa 2 prompt kịch bản của `/youtube/new` trên web, không cần đổi code hay deploy lại.

## Goals / non-goals
- Goals: 2 prompt nằm trong một bảng DB; `/youtube/new` và worker `philo_script` đọc từ bảng; chỉ admin sửa.
- Non-goals: lịch sử phiên bản, 18 style preset, prompt tạo ảnh, phần ghép phía người dùng của Philosophy (vẫn trong code).
- Anti-goal: admin lưu prompt hỏng làm mọi kịch bản mới lỗi.

## Approaches
Chỉ một cách hợp lý: bảng DB, server đọc rồi truyền props cho form (form chạy ở trình duyệt, không đọc DB được), worker đọc cùng hàm. Đã loại: chỉ trang xem (không sửa được), bảng chỉ đọc (không có giao diện sửa).

## Thiết kế
- Bảng `studio_script_prompts`: `key` (PK: `muse_script`, `philosophy_system`), `content`, `updatedBy`, `updatedAt`. Không seed trong migration (tránh chép lại 50 dòng prompt vào SQL và lệch với code): dòng chỉ được tạo khi admin lưu lần đầu; trang sửa hiển thị bản mặc định khi chưa có dòng.
- Hàm đọc: lấy dòng theo key; thiếu hoặc rỗng thì dùng hằng số trong code (`SCRIPT_PROMPT_TEMPLATE`, `SYSTEM`). Hằng số giữ nguyên (mặc định, nút "khôi phục mặc định", test so khớp với `docs/youtube-studio/video-script-prompt-en.md`).
- `buildScriptPrompt` và `buildPhiloScriptMessages`/`buildPhiloPromptText` nhận nội dung prompt qua tham số.
- Trang sửa trong Cài đặt, chỉ admin; quyền kiểm trong server action. Khi lưu: Muse phải còn đủ chỗ trống bắt buộc của mẫu, độ dài <= `SCRIPT_PROMPT_MAX_CHARS`, không rỗng.
- Đã bỏ nút "Tạo lại kịch bản" của Philosophy (xong trước đó), nên prompt Philosophy chỉ còn `/youtube/new` và worker.

## Việc để builder quyết
Tên file/route trang sửa, cách đặt tên hàm đọc, chi tiết giao diện trang sửa (theo design-system.md).
