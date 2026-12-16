# Plugin vercel

Nguồn: marketplace `claude-plugins-official`, cài ở phạm vi user (không khai báo trong `.claude/settings.json` của repo). Máy mới cài bằng `claude plugins install vercel@claude-plugins-official`. Code nằm ở `~/.claude/plugins/cache/claude-plugins-official/vercel/<phiên-bản>/`.

**Làm gì:** hướng dẫn Claude dùng nền tảng Vercel (deploy, biến môi trường, domain, storage, functions, AI SDK...), kèm khai báo Vercel MCP (`https://mcp.vercel.com`).

**Khi nào dùng:** deploy app hoặc site lên Vercel, tìm lỗi deploy, cấu hình project Vercel. App không chạy trên Vercel thì không cần.

| Lệnh | Làm gì |
|---|---|
| `/vercel:status` | Xem trạng thái project và deployment |
| `/vercel:deploy` | Deploy project hiện tại |
| `/vercel:env` | Quản lý biến môi trường |
| `/vercel:bootstrap` | Chuẩn bị project: liên kết Vercel, biến môi trường, tài nguyên |

**Lưu ý:**
- Hook đầu phiên chèn thêm hướng dẫn Vercel vào mọi phiên, nên tốn thêm token. Không dùng thì tắt: `claude plugins disable vercel@claude-plugins-official`.
- Telemetry bật mặc định (tên skill của plugin được gọi, phiên bản, mã cài đặt ngẫu nhiên). Tắt bằng biến môi trường `VERCEL_PLUGIN_TELEMETRY=off`.
- MCP đăng nhập riêng với CLI: gõ `/mcp`, chọn `vercel`.
