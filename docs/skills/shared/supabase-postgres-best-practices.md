# supabase-postgres-best-practices

- Phạm vi: dùng chung, tại `.claude/skills/supabase-postgres-best-practices/`.
- Nguồn: [Supabase](https://github.com/supabase/agent-skills/tree/main/skills/supabase-postgres-best-practices).
- Dùng khi thiết kế bảng PostgreSQL, viết/review SQL, chọn index, quản lý kết nối và điều tra truy vấn chậm.
- Ví dụ: “Review schema và index cho danh sách video lọc theo kênh, trạng thái và hạn hoàn thành.”
- Đọc quy tắc phù hợp trong `references/`; áp dụng phần PostgreSQL chung khi dùng database tự quản lý.
- Không yêu cầu chuyển sang dịch vụ Supabase; các hướng dẫn riêng dịch vụ hoặc RLS chỉ áp dụng khi kiến trúc có dùng.
- Mọi thay đổi schema vẫn cần migration, kiểm thử và kế hoạch phục hồi phù hợp.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
