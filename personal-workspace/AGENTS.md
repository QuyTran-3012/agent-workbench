# AGENTS.md: personal-workspace

Áp dụng thêm các quy tắc ở `../AGENTS.md`; khi xung đột, quy tắc gốc thắng.

- Đọc `context.md` và `memory.md` trước khi làm việc.
- Roadmap là `build-roadmap.md`. Hoàn thành đến đâu tick đến đó; không tự viết lại kế hoạch hoặc đánh dấu hoàn thành chỉ vì đã tạo code.
- Hai nguồn thiết kế chính: `design-system.md` cho UI/UX và `design-architecture.md` cho kỹ thuật. Đọc phần tương ứng trước khi triển khai, ghi rõ đề xuất so với thực trạng; sơ đồ/graph chỉ là bản dẫn xuất. Không tạo bản MASTER.md trùng nội dung design-system.md.
- Xây một sản phẩm phát triển dần: không tạo app riêng cho từng giai đoạn.
- Ba module: YouTube, AI Engineer và AI Studio; dùng chung nền tảng, tách nghiệp vụ rõ ràng.
- Stack dự kiến: Next.js, TypeScript, PostgreSQL, Prisma, Docker Compose, GitHub Actions và GHCR. Chọn phiên bản được hỗ trợ khi bắt đầu triển khai rồi khóa phiên bản.
- Không sửa tiến độ hoặc nội dung các dự án nguồn khi nhập dữ liệu nếu chưa được yêu cầu. Dữ liệu cá nhân, file nặng và secret không đưa vào Git.
- Tuân thủ giới hạn của dự án YouTube: chỉ chuẩn bị bản nháp, không upload, đăng, lên lịch đăng hay bình luận thay người dùng.
- Code do AI tạo phải chạy trong môi trường tách biệt, không có secret hay quyền truy cập production. Triển khai ứng dụng có sẵn và chạy code không tin cậy là hai phạm vi khác nhau.
- Sau khi code hoặc sửa UI, phải dùng Playwright CLI (ví dụ `npx playwright screenshot --viewport-size=390,844 <url> <file>.png`, thêm `--color-scheme=dark` cho theme tối) mở lại trang thật và xem ảnh: kiểm desktop và mobile, sáng và tối, rồi mới báo xong. Ảnh chụp để ngoài Git (thư mục tạm hoặc `../../claude-storage-local/`).
- Skill riêng chỉ tạo khi cần tại `.claude/skills/`; ghi bài học kỹ thuật vào `memory.md`, giữ dưới 100 dòng.

## Skills

Skill riêng nằm ở `.claude/skills/` tính từ thư mục dự án này. Agent đọc `SKILL.md` tương ứng trước khi dùng, kể cả khi công cụ không tự phát hiện skill lồng trong dự án.

Tự chọn skill theo mục "Picking skills" trong `../AGENTS.md`: skill riêng dưới đây trước, rồi skill dùng chung của repo gốc ở `../.claude/skills/`.

| Skill | Khi dùng |
|---|---|
| `ui-ux-pro-max` | Thiết kế chính: quy chuẩn chung, UX, responsive; gọi search.py bằng đường dẫn tuyệt đối của bản copy |
| `frontend-design` | Hướng thẩm mỹ và trau chuốt màn hình theo quy chuẩn đã chốt |
| `vercel-react-best-practices` | Viết/review React, Next.js và hiệu năng |
| `web-design-guidelines` | Rà soát UI và accessibility; tải guidelines hiện hành khi dùng |
| `prisma-client-api` | CRUD, query quan hệ và transaction bằng Prisma |
| `prisma-orm-setup` | Cài Prisma, nối PostgreSQL, sửa lỗi kết nối; khóa phiên bản |
| `prisma-cli` | migrate, generate, seed; hỏi trước lệnh xóa dữ liệu |
| `shadcn` | Tìm/thêm/ghép component; chỉ chạy CLI khi có tác vụ UI liên quan |
| `graphify` | Lập/tra cứu graph code và tài liệu trong phạm vi dự án; Codex đọc thêm `hosts/codex/guide.md` bên trong skill |
| `archify` | Tạo sơ đồ kiến trúc/luồng HTML từ mô tả hoặc bằng chứng code; tài liệu thiết kế vẫn là nguồn chuẩn |
| `paperclip` | Làm việc với task/heartbeat Paperclip khi được giao; không tự tạo đội, gửi comment hoặc chạy agent |

Skill dùng chung ở `../.claude/skills/`: `api-design-principles` cho API, `supabase-postgres-best-practices` cho PostgreSQL. Tài liệu tiếng Việt ở `../docs/skills/README.md`.

UI UX Pro Max và frontend-design không tự thay đổi quy chuẩn của nhau. Thiết kế đã được chốt và quy tắc repo ưu tiên hơn gợi ý trong skill. Chỉ nạp skill cần thiết cho công việc, không đọc toàn bộ bộ quy tắc cùng lúc.

## Commands

Ứng dụng nằm ở `app/` (Next.js 16, React 19, Tailwind v4, shadcn base-nova); code trong `app/src/`, alias `@/*` trỏ vào `src/`. Module nghiệp vụ đặt ở `src/modules/<tên>/`, hạ tầng (Prisma client, auth) ở `src/server/`; chỉ tạo thư mục khi có code. Import thẳng từng file, không tạo `index.ts` gom export. Cần Node 22; Node 20.3.1 mặc định quá cũ. Trong Git Bash, chạy từ `app/`:

- `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"` trước mọi lệnh dưới.
- `npm run dev` (chạy thử, mặc định cổng 3000; `npx next dev -p 3010` để đổi cổng), `npm run build`, `npm run typecheck`, `npm run lint`.
- `npm test`: Vitest, gồm test thuần và test tích hợp Better Auth/Prisma trên database test riêng. Có `DATABASE_URL_TEST` thì chạy đủ integration; thiếu thì integration bỏ qua và test runner không được fallback database dev.
- `npm run db:generate`, `npm run db:migrate -- --name <ten>` (migration local không phá dữ liệu), `npm run db:deploy`, `npm run db:status`, `npm run db:seed` (chỉ local). Không dùng reset/accept-data-loss nếu chưa có yêu cầu rõ ràng.
- `npm run admin:promote -- <email>`: người dùng tự đăng ký tài khoản trước, sau đó chạy lệnh một lần để cấp admin; từ chối nếu đã có bất kỳ admin nào. Không có UI đổi vai trò.
- Auth dùng Better Auth 1.7.18 và Prisma/client/adapter 7.10.1 (fallback đã duyệt vì Better Auth Prisma adapter chưa hỗ trợ ORM8). Prisma client được generate tại `src/generated/prisma/`, git-ignored; cần generate sau khi clone/cài dependency.
- Biến môi trường: `DATABASE_URL`, `BETTER_AUTH_SECRET` (random tối thiểu 32 ký tự), `BETTER_AUTH_URL` (local hiện tại `http://localhost:3010`), `DATABASE_URL_TEST` trỏ database `personal_workspace_test`, `SEED_USER_PASSWORD` chỉ phục vụ seed local. Không in giá trị thật. Mẫu ở `.env.example`.
- Database: PostgreSQL 17 cài thẳng trên Windows, dịch vụ `postgresql-17` (cổng 5432), dữ liệu ở `D:\claude-storage-local\postgres\17\data`. App dùng database/role `personal_workspace`, kết nối qua `DATABASE_URL` trong `app/.env` (không commit; mẫu ở `.env.example`). `psql` ở `/c/Program Files/PostgreSQL/17/bin/psql.exe`. Mật khẩu superuser nằm ở `D:\claude-storage-local\postgres\superuser.secret`: không in ra.

Auth đã triển khai theo spec duyệt `../docs/superpowers/specs/2026-11-08-personal-workspace-auth-database-design.md`: đăng ký công khai bằng email/mật khẩu; user mới chỉ có Hôm nay/Cài đặt, một admin quản lý năm module còn lại. Kiểm quyền nằm ở server page/action, không chỉ sidebar hoặc proxy. Workspace/Membership chưa thuộc lần triển khai này. Chỉ điều phối viên cập nhật memory/tài liệu sau review.

Công cụ Graphify riêng (từ thư mục dự án): `./tools/graphify.ps1 --help`. Wrapper dùng `.tools/graphify/.venv/`, không thay cấu hình global. Skill nguồn có hướng dẫn tự cài/nâng cấp; với repo này luôn dùng môi trường đã chốt, không tự nâng cấp hoặc cài vào Python chung. Chưa tạo graph, hook, MCP hoặc watch nền. Tuân thủ quy tắc markitdown khi đầu vào có PDF/DOCX và kiểm tra tập loại trừ trước khi quét.

Archify: `./tools/archify.ps1 doctor`, chạy runtime của skill trong dự án.

Paperclip: `./tools/paperclip.ps1 --version`, `./tools/paperclip.ps1 doctor`, `./tools/paperclip.ps1 run` (foreground khi instance chưa chạy). Ứng dụng, Node portable, config, secret và database nằm ngoài Git ở `../claude-storage-local/paperclip/` tính từ gốc repo. Dashboard chỉ mở loopback tại `http://127.0.0.1:3100`. Không đọc/in secret hoặc đưa log/config vào Git. Xem `../docs/skills/paperclip.md` trước khi đổi cấu hình hoặc quản lý tiến trình.

## NotebookLM

Chưa tạo notebook cho dự án. Chỉ tạo sau khi hỏi và được người dùng đồng ý; ghi ID vào đây. Mọi lệnh phải truyền `-n <id>` đúng dự án, không dùng `notebooklm use`.
