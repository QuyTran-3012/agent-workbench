# debug-optimize-lcp

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/debug-optimize-lcp/`.
- Nguồn: [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp/tree/main/skills/debug-optimize-lcp) (Apache-2.0).
- Tìm vì sao nội dung chính tải chậm: ghi trace, chia LCP thành 4 phần (TTFB, chờ tải, thời gian tải, chờ render), sửa phần nghẽn nhất, đo lại với 3G và CPU chậm 4 lần.
- Ví dụ: “Trang Engineering Studio tải chậm, tìm nguyên nhân LCP.”
- Bổ sung cho `vercel-react-best-practices` (quy tắc viết code); skill này là bước đo.
- Viết cho MCP; ở đây chạy các tool qua `chrome-devtools` (xem [chrome-devtools-cli](chrome-devtools-cli.md)).

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
