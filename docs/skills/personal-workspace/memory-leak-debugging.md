# memory-leak-debugging

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/memory-leak-debugging/`.
- Nguồn: [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp/tree/main/skills/memory-leak-debugging) (Apache-2.0).
- Tìm rò bộ nhớ JS/Node: chụp heap snapshot trước, sau và sau khi trả lại trạng thái cũ (lặp thao tác 10 lần), so sánh, lần chuỗi giữ tham chiếu (DOM đã tách, event listener, closure, cache phình).
- Ví dụ: “Tab Jobs để lâu thì trình duyệt ngốn RAM, tìm chỗ rò.”
- Cần khởi động `chrome-devtools` với `--memoryDebugging=true`. Không đọc thẳng file `.heapsnapshot` (rất lớn); hỏi người dùng trước khi xóa DOM tách rời vì có thể là cache cố ý.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
