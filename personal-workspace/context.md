# Context: personal-workspace

Mục lục file, mỗi dòng một file hoặc thư mục. Chi tiết kiến trúc, dữ liệu, API và bảo mật nằm trong `../docs/repo-audit/personal-workspace/`.

## Tài liệu và rule

| File | Nội dung |
|---|---|
| `build-roadmap.md` | Mục tiêu, 13 giai đoạn (0–12) và bảng theo dõi |
| `design-system.md` | Nguồn chuẩn UI/UX (bản đề xuất) |
| `design-architecture.md` | Nguồn chuẩn kỹ thuật: module, dữ liệu, luồng, triển khai |
| `docs/local-setup.md` | Cài và chạy local: Node, Docker Compose, systemd AI Office worker, danh sách biến môi trường |
| `docs/runtime-overview.md` | Thành phần nào chạy trong Docker, thành phần nào chạy trên máy, cách bật và cách làm việc hằng ngày |
| `../.delegate/tasks/2026-11-29-ai-office-rules-memory/plan.md` | Bộ giao agy-cli nâng cấp rules, hooks, permissions, handoff và project memory: 15 brief, contracts và checklist handoff; chờ người dùng review 2026-11-29, chưa dispatch |
| `../docs/superpowers/plans/2026-11-30-ai-office-agent-instruction-isolation.md` | Plan chặn agent CLI của AI Office tự nạp ~89 KB CLAUDE.md/AGENTS.md/memory.md của repo: cờ cô lập theo CLI, rule `projects/<key>.md`, env `AI_OFFICE_AGENT_INSTRUCTIONS`; viết 2026-11-30, chờ duyệt |
| `docs/plans/ai-office-rules-hooks-handoff-plan.md` | Plan nâng cấp rules theo task/stage, syntax React/JS/TS, test FE/BE, verification receipts, hooks, permissions, handoff và project memory có review; đề xuất 2026-11-28, bổ sung memory 2026-11-29, chưa duyệt triển khai |
| `docs/plans/ai-office-clone-plan.md` | Lịch sử: kế hoạch gốc của AI Office (khi còn tên AI Office Clone, đổi tên ở commit `929b1dd`), phủ spec SDLC `../demo-labs/2026-11-ai-office-research/ai-office-sdlc-master-spec.md`: 14 task T0–T13 theo M1–M6 |
| `docs/plans/ai-office-clone-remaining-plan.md` | Lịch sử: plan phần còn lại T7–T13 của AI Office Clone; đường dẫn `ai-office-clone/` trong file nay là `ai-office/` |
| `docs/plans/ai-office-clone-cli-spike.md`, `docs/plans/ai-office-clone-review-T0.md` | Lịch sử: báo cáo spike CLI/model/cô lập (T0) và review của Codex, 2026-11-15 |
| `../.delegate/tasks/2026-11-15-ai-office-clone/plan.md` | Lịch sử: bộ giao việc 14 brief T0–T13 của AI Office Clone |
| `docs/plans/ai-office-canvas-workflow-lanes-plan.md` | Plan canvas AI Office vẽ theo workflow của task (lane Browser QA, Release); xong 2026-11-23 |
| `docs/plans/ai-office-browser-qa-plan.md` | Plan stage `browser-qa` chạy thật; xong code 2026-11-23, chưa chạy thử task thật |
| `docs/plans/ai-office-selective-rerun-plan.md` | Plan rework ngắn, bỏ qua stage không cần khi chạy lại; chưa duyệt (2026-11-28) |
| `docs/ai-office/browser-qa.md` | Cách stage Browser QA chạy: điều kiện bật, skill, báo cáo và file test sinh ra |
| `docs/ai-office/cli-worktree-check.md` | Kết quả kiểm chứng từng CLI trong worktree (2026-11-20), sinh bởi `app/scripts/ai-office/cli-worktree-check.ts` |
| `docs/ai-office/flow-roles-skills-review.md` | Rà luồng vai trò, skill và đề xuất giảm lặp (2026-11-20; §8–§13 đã làm) |
| `docs/ai-office/task-201-tracking.md` | Nhật ký lỗi pipeline khi chạy TASK-201 và cách sửa |
| `docs/ai-office/ui-audit-2026-11.md` | Soi UI và performance trang AI Office (2026-11-23) |
| `docs/ai-office/pipeline-lessons.md` | Bài học có ngày khi làm pipeline AI Office (stage, worker, CLI agent), chuyển từ `memory.md` 2026-12-13 |
| `docs/ai-office/project-memory.md` | Runbook project memory: bật tắt, vòng đời candidate, cách áp patch bằng tay, giới hạn, nghiệm thu |
| `docs/ai-office/runbook.md`, `docs/ai-office/acceptance.md` | Runbook vận hành AI Office (backup, retention, Telegram, biến môi trường) và biên bản nghiệm thu M1–M6 |
| `docs/plans/english-agent-plan.md` | Đề xuất agent học tiếng Anh dùng DeepSeek; chưa triển khai |
| `docs/plans/studio-visual-library-import-plan.md` | Kế hoạch nhập đủ 50 style, 40 mood, 15 preset; giữ 18 style cũ, chỉ lưu tham chiếu ảnh; chưa triển khai |
| `../.delegate/tasks/2026-11-17-studio-visual-library/plan.md` | Bộ giao việc 4 task tuần tự (T1–T4) cho Antigravity Desktop, Gemini 3.8 Flash Medium; cả 4 đã nghiệm thu, job xong 2026-11-17 |
| `docs/plans/menu-development-plan.md` | Kế hoạch các mục menu và trang Công việc kiểu Jira |
| `docs/plans/docker-dev-environment-plan.md` | Plan bỏ `dev-local.bat`, chạy DB, web và worker bằng Docker Compose (image dev chung, profile muse/crawl/tts, AI Office giữ trên máy); đã duyệt 2026-11-21 |
| `../.delegate/tasks/2026-11-21-docker-dev-environment/plan.md` | Bộ giao việc T1–T7 (agy CLI, Gemini 3.8 Flash Medium) và O1–O2 cho plan Docker; đang thực hiện |
| `docs/plans/runtime-ops-plan.md` | Plan tab Runtime trong AI Office: bảng trạng thái service Docker/systemd, restart/stop/start, xem log qua ops agent trên máy (TypeScript); đã làm xong 2026-11-21 |
| `../.delegate/tasks/2026-11-21-runtime-ops/plan.md` | Bộ giao việc T1–T6 (agy CLI, Gemini 3.8 Flash Medium) và O1 cho plan Runtime; xong 2026-11-21 |
| `docs/plans/ai-office-jobs-monitor-plan.md` | Plan tab Jobs trong AI Office: bảng job, batch, worker đang chạy và lịch sử, phát hiện job treo; đã làm xong 2026-11-22 |
| `../.delegate/tasks/2026-11-22-jobs-monitor/plan.md` | Bộ giao việc T1–T6 (agy CLI, Gemini 3.8 Flash Medium) và O1 cho plan Jobs; xong 2026-11-22 |
| `docs/plans/operations-menu-plan.md` | Plan tách menu Vận hành (Services, Jobs) khỏi AI Office, chuyển Batches sang Resources, nhóm Settings; đã làm xong 2026-11-22 |
| `../.delegate/tasks/2026-11-22-operations-menu/plan.md` | Bộ giao việc T1–T6 (agy CLI, Gemini 3.8 Flash Medium) và O1 cho plan Vận hành; xong 2026-11-22 |
| `docs/plans/engineering-studio-plan.md` | Plan menu Engineering Studio: nội dung là file trong repo (`app/content/engineering-studio/` + catalog `course.yaml`), reader, lab React Flow bài 22 theo mock (P1), rồi realtime, quiz, playground, quản trị nội dung (P2–P5); đã duyệt 2026-11-22, đang triển khai |
| `docs/engineering-studio/content-guide.md` | Cách sửa, thêm bài, lab và chạy sync nội dung Engineering Studio |
| `../.delegate/tasks/2026-11-22-engineering-studio/plan.md` | Bộ giao việc T1–T9 (agy CLI, Gemini 3.8 Flash Medium) và O1 cho P1; xong 2026-11-22 |
| `../.delegate/tasks/2026-11-23-engineering-studio-mock-fix/plan.md` | Bộ giao việc T1–T2 (agy CLI) và O1 sửa màn bài học Engineering Studio cho đúng mock; xong 2026-11-23 |
| `docs/plans/worker-platform-plan.md` | Kế hoạch pg-boss, bốn worker Studio độc lập và sửa lỗi crawler; code đã có `server/job-queue/` và các worker `studio-*`, dòng trạng thái trong plan cũ hơn code |
| `docs/plans/studio-scene-prompts-improvement-plan.md` | Kế hoạch cải thiện prompt Studio; A/B/C đã triển khai, giới hạn kiểm chứng xem biên bản bên dưới |
| `docs/youtube-studio/studio-scene-prompts-verification.md` | Kết quả triển khai, migration, backup prompt và kiểm chứng Studio ngày 2026-11-17 |
| `docs/plans/studio-muse-follow-up-fixes-plan.md` | Kế hoạch bổ sung sau kiểm tra 107/108: lời dẫn, âm thanh, overlay, nối cảnh, TTS, mô tả tiếng Anh và upload ảnh BIN; chưa triển khai |
| `docs/plans/tiktok-auto-posting-plan.md` | Kế hoạch kết nối nhiều tài khoản TikTok và đăng từ Philosophy; API-first, Playwright chỉ là fallback có điều kiện; chưa triển khai |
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
| `app/content/engineering-studio/` | Nội dung Engineering Studio: course.yaml, bài, lab, capstone, tài liệu |
| `app/src/modules/engineering-studio/` | Catalog, tách mục bài, tiến độ, lab engine |
| `app/src/app/` | Route: trang `(app)`, auth và `api/` |
| `app/src/lib/nav.ts` | Danh sách menu và slug module |
| `app/src/lib/legacy-redirects.ts` | Chuyển hướng từ đường dẫn cũ của AI Office |
| `app/src/server/` | Prisma client, cấu hình Better Auth, kiểm phiên |
| `app/src/modules/access/` | Quyền module, admin duy nhất, promote |
| `app/src/modules/account/` | Ảnh đại diện |
| `app/src/modules/api-keys/` | Provider AI, model, mã hóa API key |
| `app/src/modules/prompts/` | Kho prompt: dữ liệu, nhập, job crawl, media, lịch |
| `app/src/modules/realtime/` | SSE và LISTEN/NOTIFY cho tiến độ job |
| `app/src/modules/ai-office/` | AI Office: pipeline stage, adapter CLI, worktree, artifact, audit, deploy, project memory |
| `app/src/modules/runtime-ops/` | Services trong menu Vận hành: registry service, lệnh, trạng thái, ops agent |
| `app/src/modules/jobs-monitor/` | Jobs trong menu Vận hành: adapter đọc job/batch/worker, phát hiện job treo |
| `app/src/modules/studio/` | YouTube Studio: kịch bản AI, thư viện, video/cảnh, Muse (`muse/`), video triết lý (`philosophy/`), render demo |
| `app/src/modules/tasks/` | Tasks kiểu Jira và API cho `../tools/delegate-tasks.mjs` |
| `app/src/modules/today/` | Trang Hôm nay |
| `app/worker/main.ts` | Worker Studio hai làn (`main`, `login`) trên bảng `studio_jobs`; render đã tách sang `studio-render.ts` |
| `app/worker/studio-ai.ts`, `studio-render.ts`, `studio-muse-session.ts`, `studio-muse-clips.ts` | Worker Studio chạy riêng trên queue pg-boss (`src/server/job-queue/`) |
| `app/worker/ai-office-main.ts` | Worker AI Office (chạy trên máy, xem `docs/local-setup.md`) |
| `app/worker/ops-agent.ts` | Ops agent trên máy: thực thi lệnh Docker/systemd cho tab Runtime |
| `app/worker/studio-tts.ts` | Worker đọc giọng (queue `studio-tts`, gọi CIT) |
| `services/cit-voice/` | CIT VieNeu TTS đưa vào project (`UPSTREAM.md`, chạy bằng `tools/cit-voice.ps1`) |
| `app/worker/prompts-main.ts` | Worker crawl prompt và lịch hằng ngày |
| `app/prisma/` | Schema, migration, seed local |
| `app/scripts/` | Script CLI: promote admin, nhập thư viện Muse, thử API key |
| `automation/` | Gói Python tự động hóa trình duyệt và CLI Muse |
| `automation/pixabay/download_music.py` | Downloader nhạc Pixabay có giới hạn, filter CLI và manifest |
| `crawlers/` | Crawler Python 3.12: adapter, giao thức IPC (`protocol.md`), kiểm toán nguồn |
| `app/docker-compose.yml` + `app/Dockerfile.dev` | Stack Docker Compose cho môi trường dev (db, web, workers) |
| `app/docker/` | Dockerfile và cấu hình dịch vụ phụ trợ (db-init, desktop, vnc-gate, cit-voice) |
| `ops/systemd/` | Template systemd user service cho worker AI Office và ops agent |
| `tools/install-ai-office-service.sh`, `tools/install-ops-agent-service.sh` | Script cài đặt và kích hoạt systemd user service cho AI Office worker và ops agent |

## Công cụ và skill

| File | Nội dung |
|---|---|
| `.claude/skills/` | 17 skill riêng (bảng trong `AGENTS.md`) |
| `ai-office/config/skills/vendor/` | 9 skill cho agent AI Office (addyosmani, mattpocock), khai báo trong `ai-office/config/skills/registry.yaml` và `agents/profiles.yaml`; xem `../docs/skills/personal-workspace/ai-office-vendor-skills.md` |
| `tools/graphify.ps1`, `tools/graphify-requirements.txt` | Chạy Graphify bằng môi trường riêng đã chốt phiên bản |
| `tools/archify.ps1` | Chạy Archify trong phạm vi dự án |
| `tools/paperclip.ps1` | Chạy Paperclip (đang tắt) |
| `../docs/skills/README.md` | Tài liệu tiếng Việt của từng skill |
| `../docs/skills/web-skills-sources.json` | Repo nguồn và commit của skill đã cài |
| `../docs/superpowers/plans/2026-11-08-personal-workspace-auth-progress.md` | Kết quả kiểm chứng auth |

## Nguồn liên quan

- `../ai-engineer-roadmap/ai-engineer-study-plan.md`: lộ trình học cần nhập.
- `../youtube-channel/context.md`, `../youtube-channel/AGENTS.md`: quy trình video và giới hạn thao tác với YouTube.
