# Memory: personal-workspace

Bài học kỹ thuật riêng của dự án, ghi theo ngày. Không ghi dữ liệu cá nhân hoặc secret; giữ dưới 100 dòng. Quyết định kiến trúc và phạm vi xem trong roadmap.

## 2026-11-13: retry crawl source run
- Khi thử lại mục lỗi của run đã kết thúc, đưa run về `queued` trong cùng transaction với các work item; worker phải tự claim và cấp lease. `running` với lease rỗng không được worker nhận hoặc reaper thu hồi.

## 2026-11-08: Setup, Auth, PostgreSQL & Tooling
- PostgreSQL 17 Windows unattended service data tại `D:\claude-storage-local\postgres\17\data`. Next.js dùng Node 22 via nvm. Better Auth 1.7.18 dùng Prisma adapter fallback 7.10.1 khóa exact phiên bản; proxy xác thực phiên thật thay vì chỉ xem cookie.
- Test setup chuyển `DATABASE_URL_TEST` trước khi import db/auth. Next 16 typegen thay validator cũ sau khi đổi route group.
- next-themes cần tránh forcedTheme để toggle hoạt động; ngôn ngữ mặc định fallback tiếng Anh nếu thiếu cookie locale `vi`.
- Client Component cấm import runtime từ module server (`pg`, `dns`, `fs`, `net`...); Turbopack sẽ kéo module Node vào bundle client gây crash build.

## 2026-11-09: Docker Compose & Knowledge Graph iframe
- Dockerfile Next build cần URL DB giả để chạy `prisma generate`. Iframe sandbox Knowledge Graph đồng bộ theme qua query param và `postMessage`.

## 2026-11-10: YouTube Studio & Muse AI
- Cột JSON nullable của Prisma 7 (`scriptIssues`) yêu cầu truyền `Prisma.DbNull` thay vì `null`.
- Script/worker ESM import `@/server/db` phải nạp `import "dotenv/config"` ở dòng đầu tiên trước các static import khác.
- Muse AI giới hạn thời lượng cảnh là 5s, 10s hoặc 15s (`thoi_luong`); prompt sinh cảnh cần kèm yêu cầu thời lượng cụ thể.

## 2026-11-11: Remotion, HyperFrames & Review Muse
- Remotion Free License dùng cho cá nhân/doanh nghiệp ≤ 3 người. Mọi action khóa video dùng `pg_advisory_xact_lock` bắt mã `P2028`.
- Playwright chỉ map timeout cụ thể thành lỗi domain; dọn profile mồ côi trên Windows cần xác thực đường dẫn con thực trước khi `fs.rm`.

## 2026-11-13: UI Kanban Board & Tasks Session Auth
- Tasks chuyển sang bảo vệ 100% bằng phiên đăng nhập (`better-auth.session_token`); xóa bảng `TaskApiToken` và route `/settings/api-tokens`.
- Default view Tasks đổi sang `board`, ẩn nhãn trên card tránh vỡ layout, tiêu đề rút gọn chuẩn 2 dòng với `[overflow-wrap:anywhere]`.

## 2026-11-13: API Keys, Provider Models & Reveal Key an toàn
- Turbopack chặn build nếu Client Component import module chứa `node:dns/promises`: tách metadata provider (`registry.ts`) thuần túy khỏi server testing logic (`testing.ts`).
- Provider type khóa cố định sau khi tạo (read-only khi edit). Base URL YouTube khóa cứng Google endpoint chống SSRF.
- Reveal API key: hiển thị masked mặc định, mở confirmation dialog trước khi gọi action giải mã, chỉ giữ key trong React dialog state và chặn chéo tài khoản.
- Quản lý `ApiProviderModel` riêng cho từng AI provider: CRUD tên/modelKey/status, chặn trùng modelKey, chặn xóa model/provider đang được YouTube Scriptwriter chọn.
- YouTube Studio tách chọn provider + model riêng qua `AiProviderModelPicker`, xóa bỏ cài đặt ngôn ngữ kịch bản thừa.
- Trình duyệt Chromium/Windows native `<select>` luôn bung popup options màu trắng ở Dark Mode trừ khi áp dụng `dark:[color-scheme:dark] [color-scheme:light]`. Tránh đè `grid` lên `FieldGroup` (vốn chứa `flex-col`) và bọc select với `appearance-none pr-10` kèm icon mũi tên custom để giữ layout cân đối trên cả mobile và desktop.

## 2026-11-13: Graphify cho mọi agent
- `graphify hook install` cd về gốc git (`D:\Claude-storage`) rồi mới tìm `graphify-out/`, nên không cập nhật graph nằm trong thư mục con. Giữ bước `update .` bằng rule trong `AGENTS.md`.
- `graphify codex install` chỉ ghi mục `## graphify` vào `AGENTS.md`, hook Codex đi kèm là no-op; Antigravity và Claude Code cũng đọc `AGENTS.md`, nên một mục viết tay (gọi qua `tools/graphify.ps1`) phủ cả ba agent.
