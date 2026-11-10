# find-skills

**Làm gì:** tìm skill có sẵn trong hệ sinh thái skill mở (https://skills.sh) cho việc bạn cần, rồi cài nếu bạn đồng ý.

**Khi nào dùng:** hỏi kiểu "có skill nào làm X không", "làm sao để X" mà X là việc phổ biến (React, test, deploy, viết changelog…).

**Cách hoạt động:**
1. Xem bảng xếp hạng skills.sh trước, sau đó tìm bằng `npx skills find <từ khóa>`.
2. Lọc chất lượng: ưu tiên skill trên 1K lượt cài, nguồn uy tín (`anthropics`, `vercel-labs`, `microsoft`), repo nhiều sao.
3. Đưa ra lựa chọn kèm lệnh cài `npx skills add <owner/repo@skill>`.

**Lưu ý:** lệnh cài mẫu trong skill dùng `-g` (cài global, vào `~/.claude`). Muốn skill đi theo repo này thì copy nó vào `.claude/skills/` và ghi lại trong [README](../README.md). Cần có Node.js để chạy `npx`.

**Ví dụ:** "tìm skill giúp viết test Playwright".
