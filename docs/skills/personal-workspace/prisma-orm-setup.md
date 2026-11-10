# prisma-orm-setup

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/prisma-orm-setup/`.
- Nguồn: [Prisma](https://github.com/prisma/skills/tree/main/prisma-orm-setup). Thay cho `prisma-database-setup`, tên cũ nay chỉ còn trỏ sang skill này.
- Dùng khi cài Prisma vào app, nối với PostgreSQL hoặc sửa lỗi kết nối.
- Ví dụ: “Cài Prisma cho app Next.js và nối PostgreSQL chạy bằng Docker Compose.”
- App mới mặc định Prisma ORM 8; hướng dẫn chi tiết của bản 8 nằm trong gói Prisma, lấy bằng `prisma skills sync` rồi đọc `prisma-8/SKILL.md`. Phải khóa phiên bản Prisma, không dùng `latest`.
- Không tự tạo database đám mây; dùng database đã chọn của dự án.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
