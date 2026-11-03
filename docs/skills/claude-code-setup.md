# Plugin claude-code-setup

Nguồn: marketplace `claude-plugins-official`. Trên máy, code nằm ở `~/.claude/plugins/cache/claude-plugins-official/claude-code-setup/<phiên-bản>/skills/`.

## claude-automation-recommender

**Làm gì:** phân tích repo rồi gợi ý các tự động hóa cho Claude Code: hooks, subagent, skill, plugin, MCP server.

**Khi nào dùng:**
- Lần đầu thiết lập Claude Code cho một dự án.
- Muốn tối ưu cách làm việc với Claude.
- Hỏi "nên thêm hook/skill/MCP gì cho repo này".

Có ích nhất khi repo đã có code, vì gợi ý dựa trên ngôn ngữ, framework và công cụ repo đang dùng.

**Ví dụ:** `/claude-code-setup:claude-automation-recommender` hoặc "gợi ý tự động hóa Claude Code cho repo này".
