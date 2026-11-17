# Context: personal-workspace

Mục lục file, mỗi dòng một file hoặc thư mục. Chi tiết kiến trúc, dữ liệu, API và bảo mật nằm trong `../docs/repo-audit/personal-workspace/`.

## Tài liệu và rule

| File | Nội dung |
|---|---|
| `build-roadmap.md` | Mục tiêu, 13 giai đoạn (0–12) và bảng theo dõi |
| `design-system.md` | Nguồn chuẩn UI/UX (bản đề xuất) |
| `design-architecture.md` | Nguồn chuẩn kỹ thuật: module, dữ liệu, luồng, triển khai |
| `docs/local-setup.md` | Cài và chạy local: Node, PostgreSQL Windows, `dev-local.bat`, Docker Compose, danh sách biến môi trường |
| `docs/plans/ai-office-clone-plan.md` | Kế hoạch menu AI Office Clone phủ toàn bộ spec SDLC (`../demo-labs/AI_OFFICE_SDLC_MASTER_SPEC.md`): 14 task T0–T13 theo M1–M6, CLI, vai trò, skill, Telegram, deploy; không chép code AI Office; chưa duyệt |
| `../.delegate/tasks/2026-11-15-ai-office-clone/plan.md` | Bộ giao việc Antigravity Desktop qua IDE: 14 brief T0–T13, allowlist, phụ thuộc, gate kiểm tra và quyết định còn chờ; chưa duyệt, chưa dispatch |
| `docs/plans/english-agent-plan.md` | Đề xuất agent học tiếng Anh dùng DeepSeek; chưa triển khai |
| `docs/plans/menu-development-plan.md` | Kế hoạch các mục menu và trang Công việc kiểu Jira |
| `docs/plans/worker-platform-plan.md` | Kế hoạch pg-boss, bốn worker Studio độc lập và sửa lỗi crawler; chưa triển khai |
| `docs/plans/studio-scene-prompts-improvement-plan.md` | Đề xuất cải thiện prompt kịch bản, prompt từng cảnh Muse/Philosophy, nối cảnh và lịch sử prompt; chưa triển khai |
| `docs/prompt-crawl/prompt-crawl-management-plan.md` | Kế hoạch kho prompt từ 4 nguồn và quản lý crawl |
| `docs/prompt-crawl/prompt-crawl-runbook.md` | Vận hành crawler: cấu hình, giám sát, sao lưu, sự cố |
| `docs/prompt-crawl/prompt-crawl-acceptance.md` | Biên bản nghiệm thu crawl theo mốc T1–T8 |
| `docs/youtube-studio/youtube-studio-platform-plan.md` | Bàn bạc chung về Studio và bốn pipeline Remotion; chưa duyệt |
| `docs/youtube-studio/youtube-studio-muse-config.md` | Cấu hình pipeline Muse trên web |
| `docs/youtube-studio/youtube-studio-muse-editing-plan.md` | Kế hoạch ghép clip Muse và render demo |
| `AGENTS.md`, `CLAUDE.md`, `memory.md` | Rule riêng, cầu nối Claude Code, bài học có ngày |

## Code

| File | Nội dung |
|---|---|
| `app/` | App Next.js 16 (lệnh trong `AGENTS.md`) |
| `app/src/app/` | Route: trang `(app)`, auth và `api/` |
| `app/src/lib/nav.ts` | Danh sách menu và slug module |
| `app/src/server/` | Prisma client, cấu hình Better Auth, kiểm phiên |
| `app/src/modules/access/` | Quyền module, admin duy nhất, promote |
| `app/src/modules/account/` | Ảnh đại diện |
| `app/src/modules/api-keys/` | Provider AI, model, mã hóa API key |
| `app/src/modules/prompts/` | Kho prompt: dữ liệu, nhập, job crawl, media, lịch |
| `app/src/modules/realtime/` | SSE và LISTEN/NOTIFY cho tiến độ job |
| `app/src/modules/roadmap/` | Trang lộ trình |
| `app/src/modules/studio/` | YouTube Studio: kịch bản AI, thư viện, video/cảnh, Muse (`muse/`), video triết lý (`philosophy/`), render demo |
| `app/src/modules/tasks/` | Tasks kiểu Jira và API cho `../tools/delegate-tasks.mjs` |
| `app/src/modules/today/` | Trang Hôm nay |
| `app/worker/main.ts` | Worker Studio, ba làn (`main`, `login`, `render`) trên bảng `studio_jobs` |
| `app/worker/studio-tts.ts` | Worker đọc giọng (queue `studio-tts`, gọi CIT) |
| `services/cit-voice/` | CIT VieNeu TTS đưa vào project (`UPSTREAM.md`, chạy bằng `tools/cit-voice.ps1`) |
| `app/worker/prompts-main.ts` | Worker crawl prompt và lịch hằng ngày |
| `app/prisma/` | Schema, migration, seed local |
| `app/scripts/` | Script CLI: promote admin, nhập thư viện Muse, thử API key |
| `automation/` | Gói Python tự động hóa trình duyệt và CLI Muse |
| `crawlers/` | Crawler Python 3.12: adapter, giao thức IPC (`protocol.md`), kiểm toán nguồn |
| `dev-local.bat` | Chạy web và hai worker với PostgreSQL local (xem `docs/local-setup.md`) |

## Công cụ và skill

| File | Nội dung |
|---|---|
| `.claude/skills/` | 11 skill riêng (bảng trong `AGENTS.md`) |
| `tools/graphify.ps1`, `tools/graphify-requirements.txt` | Chạy Graphify bằng môi trường riêng đã chốt phiên bản |
| `tools/archify.ps1` | Chạy Archify trong phạm vi dự án |
| `tools/paperclip.ps1` | Chạy Paperclip (đang tắt) |
| `../docs/skills/README.md` | Tài liệu tiếng Việt của từng skill |
| `../docs/skills/web-skills-sources.json` | Repo nguồn và commit của skill đã cài |
| `../docs/superpowers/plans/2026-11-08-personal-workspace-auth-progress.md` | Kết quả kiểm chứng auth |

## Nguồn liên quan

- `../ai-engineer-roadmap/ai-engineer-study-plan.md`: lộ trình học cần nhập.
- `../youtube-channel/context.md`, `../youtube-channel/AGENTS.md`: quy trình video và giới hạn thao tác với YouTube.
