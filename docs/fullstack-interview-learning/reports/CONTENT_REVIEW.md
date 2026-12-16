# Content review (2026-12-16)

60/60 bài đã qua một lượt review kỹ thuật bằng Codex (gpt-6.2-sol, high), chia 8 lượt. Sau đó chạy lại `node src/check.mjs`: 0 lỗi.

Lỗi được sửa thuộc các nhóm: mô tả sai hoặc thiếu điều kiện so với tài liệu chuẩn, code mẫu không đúng với lời giải thích, câu tiếng Anh nói rộng hơn phần tiếng Việt, và case viết như kinh nghiệm thật.

## Giới hạn

- Review do model thực hiện, người điều phối chỉ đọc báo cáo và chạy lại kiểm tra, không đối chiếu từng chỗ sửa với tài liệu gốc.
- Một lượt review không bảo đảm hết lỗi. Gặp điểm nghi ngờ thì tra tài liệu chính thức trước khi trả lời phỏng vấn.
- Phần lớn code framework không chạy trong checker.

Chỗ ghi `[điền chi tiết thực tế]` là CV không có dữ kiện; người dùng cần tự điền.
