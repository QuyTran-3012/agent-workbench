# chrome-devtools-cli

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/chrome-devtools-cli/`.
- Nguồn: [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp/tree/main/skills/chrome-devtools-cli) (Apache-2.0).
- Dùng Chrome DevTools từ terminal qua lệnh `chrome-devtools <tool>`: snapshot cây accessibility, trace hiệu năng, Lighthouse, heap snapshot, network, giả lập mạng/CPU chậm.
- Ví dụ: “Chạy Lighthouse cho trang Hôm nay ở chế độ mobile.”
- Cần CLI: `npm i -g chrome-devtools-mcp@latest`. Chỉ cài khi người dùng đồng ý.
- Đây là cửa vào cho 4 skill DevTools còn lại: các tool mà chúng gọi theo kiểu MCP (`take_snapshot`, `performance_start_trace`...) chạy bằng `chrome-devtools <tên tool>`. Project không cài MCP server.
- Mặc định CLI được đọc/ghi file ở mọi nơi (`--allowUnrestrictedPaths=true`); ghi output vào thư mục tạm, không commit.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
