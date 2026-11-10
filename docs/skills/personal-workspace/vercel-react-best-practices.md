# vercel-react-best-practices

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/vercel-react-best-practices/`.
- Nguồn: [Vercel](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices).
- Dùng khi viết/review component React, trang Next.js, lấy dữ liệu và tối ưu hiệu năng.
- Ưu tiên tránh tải dữ liệu nối tiếp không cần thiết, giảm bundle và giữ ranh giới server/client hợp lý.
- Ví dụ: “Review trang bảng video để tránh truy vấn nối tiếp và render thừa.”
- Bộ quy tắc chi tiết nằm trong `rules/`, có `AGENTS.md` tổng hợp đi kèm. Chỉ đọc phần cần cho tác vụ.
- Tên thư mục upstream là `react-best-practices`; tên skill trong frontmatter là `vercel-react-best-practices`.
- Đối chiếu phiên bản React/Next.js thực tế trước khi áp dụng; không thêm memoization chỉ để làm theo checklist.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
