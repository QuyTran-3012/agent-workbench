# shadcn

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/shadcn/`.
- Nguồn: [shadcn/ui](https://github.com/shadcn-ui/ui/tree/main/skills/shadcn).
- Dùng khi thêm, tìm kiếm, sửa và ghép component shadcn/ui: sidebar, bảng, dialog, biểu mẫu hoặc giao diện chat.
- Ví dụ: “Làm màn hình quản lý video bằng component shadcn có sẵn, giữ đúng design token của dự án.”
- Skill có quy tắc trong `rules/` và tài liệu hỗ trợ; giữ đủ các file khi cập nhật.
- Có chỉ dẫn chạy CLI để lấy thông tin dự án và tài liệu component. Chỉ chạy khi đang thực hiện công việc UI phù hợp; cài skill không có nghĩa đã khởi tạo shadcn hoặc cài dependency vào ứng dụng.
- Dùng package runner đúng dự án và xem thay đổi trước khi chấp nhận preset/registry bên ngoài.
- Frontmatter đặt `user-invocable: false`; agent dùng khi phù hợp, không trông chờ lệnh slash ở mọi công cụ.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
