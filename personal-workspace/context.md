# Context: personal-workspace

| File | Nội dung |
|---|---|
| `build-roadmap.md` | Mục tiêu, kiến trúc, mô hình dữ liệu, 13 giai đoạn (0–12) và bảng theo dõi |
| `docs/plans/english-agent-plan.md` | Đề xuất thay AI Studio bằng English, agent học tiếng Anh dùng DeepSeek, kiểm tra lại lộ trình và các mốc triển khai; chưa triển khai |
| `docs/plans/menu-development-plan.md` | Giải thích 9 mục menu hiện có; dẫn kế hoạch đã có, bổ sung Hôm nay, Lịch, Tài nguyên và trang Công việc kiểu Jira |
| `docs/prompt-crawl/prompt-crawl-management-plan.md` | Kế hoạch nhập và chuẩn hóa kho prompt từ 4 nguồn, quản lý crawl/batch/lịch hằng ngày trên web, media ngoài Git qua env; tạm hoãn tích hợp YouTube Studio, chưa triển khai |
| `docs/youtube-studio/youtube-studio-platform-plan.md` | File bàn bạc chung về Studio cấu hình trên web, bốn pipeline Remotion, kho local, máy chủ tại nhà và xem trước video (mục 11); chưa duyệt triển khai |
| `docs/youtube-studio/youtube-studio-muse-config.md` | Bàn cấu hình pipeline Muse trên web: đăng nhập nhiều tài khoản Muse, thư viện nhân vật/bối cảnh, cảnh, ghép Remotion; phần 1 (cài đặt AI, thư viện, kịch bản và duyệt cảnh) đã xong |
| `docs/prompt-crawl/prompt-crawl-runbook.md` | Sổ tay vận hành kho prompt và crawler: kiến trúc, cấu hình môi trường, giám sát, sao lưu, khôi phục và xử lý sự cố |
| `docs/prompt-crawl/prompt-crawl-acceptance.md` | Biên bản nghiệm thu kỹ thuật hệ thống crawl prompt theo các mốc T1–T8, kèm bằng chứng kiểm tra |
| `automation/` | Gói Python tự động hóa trình duyệt (`browser/`) và CLI Muse (`muse/`), kèm test |
| `dev-local.bat` | Chạy web `next dev` (hot reload, cổng 3010) và tiến trình nền `npm run worker` với PostgreSQL 17 local: bật service nếu tắt, `npm ci` nếu thiếu, generate và migrate rồi chạy |
| `AGENTS.md` | Quy tắc riêng, stack, bảng skill, lệnh (gồm Docker Compose) và quy tắc NotebookLM |
| `CLAUDE.md` | Nạp quy tắc, context và memory cho Claude Code |
| `memory.md` | Bài học kỹ thuật riêng của dự án |
| `design-system.md` | Nguồn chuẩn UI/UX: bố cục, màu, font, component và tiêu chí kiểm tra; bản đề xuất |
| `design-architecture.md` | Nguồn chuẩn kỹ thuật: module, dữ liệu, luồng xử lý, triển khai; có đánh giá Archify/Graphify |
| `app/` | Next.js với Better Auth email/mật khẩu, đăng ký công khai, sidebar lọc quyền; trang đăng nhập/đăng ký, tài khoản cá nhân, quản lý người dùng vi/en và module YouTube Studio phần 1+2 (`/youtube`, `/youtube/new`, `/youtube/library`, `/youtube/settings`, `/youtube/videos/[id]`, route clip `/api/studio/clips/[id]`) |
| `app/src/server/` | Prisma client dùng chung, cấu hình/hook Better Auth, kiểm tra phiên thật và test đổi mật khẩu/thu hồi phiên |
| `app/src/components/theme-toggle.tsx` | Chuyển Light/Dark ở đầu trang auth và app; next-themes lưu lựa chọn trong trình duyệt |
| `app/src/modules/account/` | Kiểm tra và lưu ảnh đại diện (`setAvatar`) |
| `app/src/modules/access/` | Quyền module, server action admin, hook bảo vệ admin duy nhất, promotion và test |
| `app/src/modules/tasks/http.ts`, `app/src/app/api/tasks/` | API đọc theo ID/mã, tạo/cập nhật, claim task có kiểm version và bình luận báo cáo; assignedAgent giao Antigravity/Codex/Claude/custom, Description là prompt. Dùng session/quyền sở hữu hiện có; phục vụ `../tools/delegate-tasks.mjs`, hướng dẫn `../docs/delegate-tasks-tool.md` |
| `app/src/modules/tasks/api-tokens.ts`, `token-actions.ts`, `app/src/app/(app)/settings/api-tokens/` | Tạo token một lần/thu hồi qua phiên đăng nhập; API hỗ trợ bearer planner/executor, kiểm owner/module/agent, hash token và hạn dùng; tool `../tools/tasks-auth.mjs` kết nối và lưu mã hóa Windows ngoài Git |
| `app/src/modules/studio/` | YouTube Studio phần 1+2: kho lưu ngoài Git (`storage.ts`), mã hóa API key AES-256-GCM (`secret.ts`), cài đặt AI (`ai-settings*`), thư viện nhân vật/bối cảnh (`library*`, `assets.ts`), hàng đợi công việc hai làn (`jobs.ts`), viết kịch bản AI (`ai-client.ts`, `script-job.ts`, `script-schema.ts`, `prompt.ts`), quản lý video/cảnh (`videos.ts`, `video-actions.ts`, `scene-actions.ts`); phần 2 Muse: tài khoản Muse (`muse-accounts.ts`, `muse-account-actions.ts`), clip (`clips.ts`, `clip-actions.ts`), khóa video dùng chung (`video-lock.ts`), HTTP Range (`range.ts`) và driver Playwright + job đăng nhập/tạo clip/dọn profile mồ côi (`muse/`); bộ test cô lập dữ liệu/chặn rò key |
| `app/worker/main.ts` | Tiến trình worker hai làn (`main`, `login`) xử lý hàng đợi `studio_jobs` (`ai_script`, `ai_check`, `muse_login`, `muse_check`, `muse_clips`), thu hồi job mồ côi và dọn thư mục profile Muse mồ côi lúc khởi động |
| `app/scripts/import-muse-library.ts` | Nhập thư viện nhân vật và bối cảnh từ lab `youtube-channel/remotion/pipeline/ai-muse` vào tài khoản Studio của người dùng |
| `app/prisma/` | Schema PostgreSQL, migration có ràng buộc một admin, bảng Studio phần 1 và phần 2 (`StudioMuseAccount`, `StudioClip`), seed local |
| `app/scripts/promote-admin.ts` | Cấp admin cho tài khoản đã đăng ký; chỉ thành công khi chưa có admin |
| `crawlers/` | Tài liệu giao thức IPC (`protocol.md`), kiểm toán 4 nguồn (`audit.md`), lockfile Python 3.12 (`requirements.lock`) và vector kiểm thử tổng hợp (`hash-vectors.json`) cùng cấp `app/`; adapter Python triển khai ở T3 |
| `../docs/superpowers/plans/2026-11-08-personal-workspace-auth-progress.md` | Phân công subagent, quyết định tích hợp và kết quả kiểm chứng auth |
| `.claude/skills/` | 11 skill riêng: UI UX Pro Max, frontend-design, React best practices, web guidelines, Prisma Client, Prisma ORM setup, Prisma CLI, shadcn, Graphify, Archify, Paperclip |
| `tools/graphify.ps1` | Chạy CLI Graphify bằng môi trường riêng, từ đúng thư mục dự án |
| `tools/graphify-requirements.txt` | Bộ phiên bản Python đã cài và kiểm tra cho Graphify |
| `tools/archify.ps1` | Chạy Archify trong phạm vi dự án |
| `tools/paperclip.ps1` | Chạy Paperclip bằng Node và dữ liệu riêng ngoài repo |
| `../docs/skills/personal-workspace/paperclip.md` | Cấu trúc cài Paperclip, địa chỉ dashboard, cách chạy lại và phạm vi quyền |
| `../docs/skills/README.md` | Hướng dẫn tiếng Việt và liên kết tài liệu từng skill |
| `../docs/skills/web-skills-sources.json` | Repo nguồn, commit và phạm vi của 13 skill đã cài |

## Nguồn liên quan

- `../ai-engineer-roadmap/ai-engineer-study-plan.md`: nội dung lộ trình học cần nhập; đọc quy tắc dự án nguồn trước khi tích hợp.
- `../youtube-channel/context.md`: chỉ mục quy trình video, Remotion, Blender, phụ đề và thuyết minh hiện có.
- `../youtube-channel/AGENTS.md`: giới hạn thao tác với YouTube.

Hiện có UI, auth/database local và module YouTube Studio phần 1+2 (Muse) trong `app/`; chưa chạy thử Muse thật trên máy người dùng, chưa có hạ tầng production hay notebook. Spec auth và spec YouTube Studio đã duyệt là nguồn bổ sung cho hai bản thiết kế. Tên `personal-workspace` là tên làm việc. Archify có hai sơ đồ mục tiêu trong `.archify/`; chưa phản ánh đầy đủ phần auth mới, cần tạo lại khi cần sơ đồ cập nhật. Graphify đã tạo graph ở `graphify-out/` (git-ignored) ngày 2026-11-08, loại `.claude/`, `.archify/`, `tools/` qua `.graphifyignore`; chạy `graphify update` khi code đổi nhiều. Paperclip đã tắt theo yêu cầu người dùng, giữ nguyên bản cài và database ngoài repo; không tự khởi động lại.
