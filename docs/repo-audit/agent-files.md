# File cho agent: rule, context, memory, cấu hình

[← Tổng quan](README.md) · Nhãn bằng chứng: xem [README](README.md#nhãn-bằng-chứng) · Đề xuất sửa: [optimization.md](optimization.md)

Hiện trạng: repo có 1 bộ rule gốc (`AGENTS.md`, `CLAUDE.md`, `memory.md`), 8 bộ rule theo dự án (mỗi bộ 4 file `AGENTS.md`, `CLAUDE.md`, `context.md`, `memory.md`), 1 cặp file sinh tự động trong `personal-workspace/app/`, cấu hình Claude Code trong `.claude/settings.json` có hook chặn secret, và lane giao việc trong `.delegate/config.json` **[Code]**. Không có `GEMINI.md`, `.codex/` hay `.cursor/` được commit **[Code]** (`git ls-files`). Tài liệu này chỉ mô tả; không sửa file agent nào.

## Cơ chế nạp

| Cơ chế | Agent | Tự động hay quy ước | Bằng chứng |
|---|---|---|---|
| `CLAUDE.md` ở thư mục làm việc và các thư mục cha | Claude Code | Tự động | Hành vi của Claude Code; nhắc ở `CLAUDE.md` mục Harness enforcement **[Tài liệu]** |
| Dòng `@AGENTS.md`, `@memory.md`, `@context.md` trong `CLAUDE.md` | Claude Code | Tự động: dòng `@` nhúng nội dung file vào context | `CLAUDE.md` gốc dòng 5–6; 8 file `<project>/CLAUDE.md` đều có 3 dòng `@` **[Code]** |
| Link thường trong Markdown (`` `docs/...` ``, `[x](y)`) | Mọi agent | **Quy ước**: agent chỉ đọc khi tự chọn mở | Ví dụ `CLAUDE.md` trỏ `docs/harness-enforcement.md`, `docs/skills/` **[Code]** |
| `AGENTS.md` | Codex, Antigravity | Tự động theo công cụ **[Tài liệu]** | `AGENTS.md` gốc dòng 3; [memory.md](../../memory.md) 2026-11-10 (Codex không đọc `CLAUDE.md`) |
| `context.md`, `memory.md` dự án | Codex, Antigravity | **Quy ước**: rule bảo "read by hand" | `AGENTS.md` mục Lessons; `personal-workspace/AGENTS.md` dòng 5 |
| Skill trong `.claude/skills/` và `.agents/skills` (symlink) | Claude Code, Codex, Antigravity | Tự động cho mô tả skill; `SKILL.md` nạp khi dùng | `AGENTS.md` mục "What this repo is" ý 3; [skills.md](skills.md) |
| Skill lồng `<project>/.claude/skills/` | Claude Code (khi làm việc dưới thư mục đó) | Tự động với Claude Code; agent khác đọc tay | Danh sách skill trong phiên ghi "(from personal-workspace/.claude/skills — applies when working on files under personal-workspace/)" **[Code]** |
| `.claude/settings.json` (deny, ask, hook, plugin) | Claude Code | Tự động, **chỉ khi khởi động ở gốc repo** | `CLAUDE.md` mục Harness enforcement **[Tài liệu]** |
| `.delegate/config.json` | skill `codex-delegate`, `agy-delegate`, `delegate-plan` | Skill đọc khi chạy | [skills.md](skills.md) |

Thừa kế: `<project>/CLAUDE.md` nói rõ "The repo-root `CLAUDE.md` (and the root `AGENTS.md` it imports) still applies" (dòng 3 ở cả 8 file) **[Code]**. `<project>/AGENTS.md` chỉ được thêm hoặc siết rule, khi mâu thuẫn thì file gốc thắng (`AGENTS.md` gốc mục Per-project rules) **[Tài liệu]**. Với Claude Code, khi phiên mở ở `personal-workspace/`, các file gốc vẫn nạp vì là thư mục cha **[Suy luận]** (theo hành vi Claude Code, khớp với context của phiên này).

## Bảng file

| File | Phạm vi | Vai trò | Agent/công cụ sử dụng và cơ chế nạp | Nội dung hiện có | Khi cần cập nhật | Vấn đề/bằng chứng |
|---|---|---|---|---|---|---|
| `AGENTS.md` (80 dòng) | Toàn repo | Rule chung cho mọi agent | Codex, Antigravity tự đọc; Claude Code qua `@AGENTS.md` | Repo là gì (3 vai trò), Per-project rules, Picking skills, Lessons, Delegated tasks (Tasks app + `.delegate/`), Conventions, Git | Thêm/bớt dự án, đổi quy ước chung, đổi remote | **[Đã sửa 2026-11-14]** danh sách skill/kế hoạch thay bằng link tới `docs/skills/README.md`, `README.md`; mục nhận ticket Tasks còn 7 rule cấm, các bước ở `docs/delegate-tasks-tool.md` |
| `CLAUDE.md` (37 dòng) | Toàn repo, chỉ Claude Code | Rule riêng Claude (plugin skill, subagent, Telegram) | Claude Code tự nạp | `@AGENTS.md`, `@memory.md`; Harness enforcement; bảng chọn skill; Delegation; Telegram (đang tắt từ 2026-11-07) | Đổi plugin, đổi chính sách subagent, bật lại Telegram | **[Đã sửa 2026-11-14]** mục Telegram còn 1 đoạn; quy tắc khi bật lại nằm trong `tg-bot/README.md` |
| `memory.md` (70 dòng) | Toàn repo | Bài học công cụ, agent, git | Claude Code qua `@memory.md`; agent khác đọc tay | Bài học 2026-11-07 → 2026-11-13 (agy, Blender, Python, yt-dlp, Bun, cache D, đổi tên file, minisign, Codex, Next, PowerShell, git push, review task, rule chậm) | Khi task dạy điều tái dùng | **[Đã sửa 2026-11-14]** gộp mục trùng (93 → 70 dòng); luồng review task chuyển sang `personal-workspace/memory.md` |
| `<project>/CLAUDE.md` ×8 (7 dòng) | Từng dự án | Cầu nối cho Claude Code | Claude Code tự nạp khi làm việc dưới thư mục | Câu thừa kế + `@AGENTS.md @context.md @memory.md` | Hiếm khi | Giống nhau, chỉ khác tên thư mục: ổn **[Code]** |
| `ai-engineer-roadmap/AGENTS.md` (17) | Dự án | Stack bài tập, lệnh | Như trên | Một project bài tập lớn dần | Khi đổi stack | Không thấy vấn đề |
| `cv-job-search/AGENTS.md` (22) | Dự án | Rule CV, dữ liệu cá nhân | Như trên | Giới hạn dữ liệu, skill riêng | Khi đổi quy trình | Không thấy vấn đề |
| `youtube-channel/AGENTS.md` (36) | Dự án | Giới hạn YouTube (chỉ chuẩn bị bản nháp) | Như trên; `personal-workspace/AGENTS.md` dòng 15 trỏ tới | Quy trình video, skill riêng | Khi đổi pipeline | Không thấy vấn đề |
| `english-learning`, `claude-ai-learning`, `system-design-learning`, `demo-labs` `/AGENTS.md` (16–19) | Dự án | Rule kế hoạch học, sandbox | Như trên | Ngắn | Khi đổi format | `demo-labs/` chưa có thư mục thí nghiệm nào, nhưng có file `AI_Neural_Office_Kien_Thuc_Trien_Khai.md` sai quy ước tên **[Code]** |
| `<project>/context.md` ×8 | Dự án | Mục lục file | Claude Code qua `@context.md` | Bảng file → nội dung | Mỗi khi thêm/xóa/đổi vai trò file | `personal-workspace/context.md` viết lại 2026-11-14 (mỗi module một dòng) |
| `<project>/memory.md` ×8 | Dự án | Bài học riêng | Claude Code qua `@memory.md` | 6 file chỉ có tiêu đề (3–5 dòng); `youtube-channel` 66 dòng; `personal-workspace` 40 dòng | Khi task dạy điều tái dùng | `personal-workspace/memory.md` đã xếp lại theo ngày và sửa câu proxy (2026-11-14) |
| `personal-workspace/AGENTS.md` (73) | Dự án | Rule, Graphify, bảng skill, lệnh, env, DB, auth | Như trên | Xem các mục trong file | Đổi module, lệnh, env, stack | Đã sửa các chỗ lệch code ở mục dưới (2026-11-14) |
| `personal-workspace/app/AGENTS.md` (9), `app/CLAUDE.md` (1: `@AGENTS.md`) | `app/` | Cảnh báo "Next.js này khác bản bạn biết, đọc doc trong `node_modules/next/dist/docs/`" | Sinh bởi Next.js (`next dev`/create-next-app) **[Suy luận]** | Khối `<!-- BEGIN:nextjs-agent-rules -->` | Do Next.js quản lý | Không trùng rule repo; đừng sửa tay **[Suy luận]** |
| `.claude/settings.json` | Toàn repo, Claude Code | Deny/ask/hook/plugin | Claude Code tự nạp khi khởi động ở gốc | Plugin superpowers, claude-code-setup, ponytail; deny đọc `~/.claude/settings.json`, `~/.ssh/**`, `~/.gemini/**`, `~/.agy-profiles/**`, `./.env`, `./.env.*`; deny `git remote set-url`, sửa `english-learning/glossary-terms.*`; ask `git push`; hook PreToolUse Bash | Khi đổi chính sách an toàn | `Read(./.env.*)` chặn cả `.env.example` **[Code]**. Từ 2026-11-14 hai file rule/doc ghi rõ việc này và trỏ tới danh sách biến trong `personal-workspace/docs/local-setup.md`; quyền đọc template chưa đổi |
| `.claude/hooks/block-secrets-on-commit.sh` (+ test) | Toàn repo | Chặn commit chứa secret | PreToolUse trên mọi lệnh Bash | Script + test | Khi thêm mẫu secret | Chỉ chạy với tool Bash; lệnh PowerShell tool không đi qua hook **[Suy luận]** (matcher là `Bash`; chưa kiểm tra hành vi thực) |
| `docs/harness-enforcement.md` | Toàn repo | Giải thích cấu hình trên | Link thường | Danh sách deny/ask/hook | Khi đổi `settings.json` | **[Đã sửa 2026-11-14]** đã thêm `.env.*` |
| `.delegate/config.json` | Toàn repo | Lane giao việc | Skill delegate đọc | fast → agy gemini-3.8-flash-medium; tests → codex gpt-6-luna medium; feature → codex gpt-6.1-sol medium; complex → codex gpt-6.1-sol high | Khi đổi CLI/model | Không thấy vấn đề |
| `docs/delegate-tasks-tool.md`, `tools/delegate-tasks.mjs` | Toàn repo | Nhận ticket từ app Tasks | `AGENTS.md` bắt đọc trước khi làm `TASK-123` | Hướng dẫn + CLI | Khi đổi API Tasks | Xem [api-contracts.md](personal-workspace/api-contracts.md) |
| `README.md` | Toàn repo | Mục lục người đọc | Không nạp tự động | Bảng 8 dự án | Thêm/bớt dự án | Đếm khớp (8) **[Code]** |

## Lệch giữa rule và code (personal-workspace)

Bảng ghi hiện trạng lúc khảo sát; số dòng là của bản trước khi sửa. Ngày 2026-11-14 đã sửa mọi hàng trừ `build-roadmap.md` (cần người dùng duyệt).

| Chỗ | Rule/tài liệu nói | Code cho thấy |
|---|---|---|
| `personal-workspace/AGENTS.md` dòng 12 | "Three modules (YouTube, AI Engineer, AI Studio)" | Module nghiệp vụ trong `app/src/modules/`: access, account, api-keys, prompts, realtime, roadmap, studio, tasks, today **[Code]** |
| dòng 13 | Stack gồm "GitHub Actions and GHCR" | Không có `.github/workflows/` của repo **[Code]** (chỉ có trong skill humanizer). Là kế hoạch, chưa phải hiện trạng |
| dòng 54 | `dev-local.bat` chạy web và `npm run worker` | `dev-local.bat` dòng 36–39 còn chạy `npm run worker:prompts` trừ khi `PROMPT_WORKER_DISABLED=1`, và dùng `db:deploy` chứ không phải `db:migrate` **[Code]**; bản working tree thêm `-H 0.0.0.0` (chưa commit) |
| dòng 61 | Env: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DATABASE_URL_TEST`, `SEED_USER_PASSWORD` | Code còn đọc `STUDIO_SECRET_KEY`, `API_SECRET_KEY`, `STUDIO_STORAGE_DIR`, các biến `PROMPT_*` **[Code]**; xem [security.md](personal-workspace/security.md#secret-và-biến-môi-trường) |
| dòng 64 | "new users only get Today and Settings, one admin manages the other five modules" | Module bật/tắt được: roadmap, tasks, youtube, resources (4) **[Code]** (`modules/access/`); ngoài ra 3 trang chỉ admin |
| `personal-workspace/memory.md` mục 2026-11-08 | "proxy xác thực phiên thật thay vì chỉ xem cookie" | `app/src/proxy.ts` chỉ kiểm cookie tồn tại; kiểm phiên thật nằm ở `src/server/session.ts` (`requireUser`) **[Code]**. Câu đúng một nửa: phiên thật được kiểm, nhưng không ở proxy |
| `personal-workspace/memory.md` | Ghi theo ngày | Mục 2026-11-13 đứng đầu, trước 2026-11-08 **[Code]** |
| `personal-workspace/context.md` | Muse là "driver Playwright"; crawler "adapter Python triển khai ở T3"; worker xử lý 5 loại job | Muse gọi qua `studio/muse/python-bridge.ts` (Python `automation/muse/`); adapter đã có trong `crawlers/adapters/`; worker có thêm `muse_demo_render`; thiếu dòng cho realtime, api-keys, prompts, roadmap, today, `worker/prompts-main.ts` **[Code]** |
| `build-roadmap.md` | Mọi checkbox giai đoạn 0–6 đang `[ ]` | Auth, app Next, Docker Compose đã có trong code **[Code]**. Rule "tick khi thật xong" chưa được làm; không rõ là cố ý (chưa nghiệm thu) hay quên: **chưa có tài liệu ghi nhận** |

## Ranh giới giữa các loại file

| Loại | Nên chứa | Không nên chứa | Hiện trạng (sau khi sửa 2026-11-14) |
|---|---|---|---|
| Rule (`AGENTS.md`, `CLAUDE.md`) | Điều agent **phải/không được** làm, ngắn | Mô tả hiện trạng, đường dẫn cài đặt chi tiết, lịch sử | Chi tiết cài đặt đã chuyển sang `personal-workspace/docs/local-setup.md`; Telegram sang `tg-bot/README.md`; danh sách skill sang `docs/skills/README.md` |
| Runbook (`docs/...`) | Cách chạy, sửa sự cố | Rule bắt buộc | `docs/prompt-crawl/prompt-crawl-runbook.md` và `docs/local-setup.md` (mới) đúng vai trò |
| Context (`context.md`) | Mục lục file, một dòng mỗi file | Mô tả chi tiết tính năng | `personal-workspace/context.md` viết lại: mỗi file/thư mục một dòng ngắn |
| Memory (`memory.md`) | Bài học có ngày, tái dùng được | Quyết định kiến trúc, trạng thái tính năng | Đã bỏ các dòng trạng thái tính năng (default view board, khóa loại provider, CRUD model…) khỏi `personal-workspace/memory.md` |

## Chi phí và mức bảo vệ

Mỗi phiên Claude Code mở ở `personal-workspace/` nạp: `CLAUDE.md` gốc (39) + `AGENTS.md` gốc (93) + `memory.md` gốc (93) + `personal-workspace/CLAUDE.md` (7) + `AGENTS.md` (74) + `context.md` (49) + `memory.md` (40) ≈ **395 dòng** trước khi làm gì **[Code]** (đếm `wc -l` lúc khảo sát). Sau khi sửa 2026-11-14: 37 + 80 + 70 + 7 + 73 + 63 + 34 ≈ **364 dòng**. Thêm vào đó là mô tả của mọi skill. Chưa đo bằng token **[Chưa xác minh]**.

| Phần | Bảo vệ gì | Chi phí | Nhận xét |
|---|---|---|---|
| Deny đọc `.env`, `~/.ssh`, token agy | Lộ secret | Thấp | Đáng giữ. Bẫy phụ: chặn cả `.env.example` |
| Hook chặn secret khi commit | Commit nhầm secret | Thấp (chạy mỗi Bash) | Đáng giữ |
| Ask trước `git push` | Push nhầm | Một lần hỏi | Đáng giữ |
| Rule Graphify (query trước grep, `update .` sau code) | Đọc file thừa | Mỗi task code thêm 1–2 lệnh | Hữu ích khi graph mới; graph cũ (build từ `3a92fd34`, HEAD `0ce113c`) làm câu trả lời lệch **[Code]** |
| Mục Telegram trong `CLAUDE.md` | — (đang tắt) | 1 đoạn mỗi phiên | **[Đã sửa 2026-11-14]** chi tiết chuyển ra `tg-bot/README.md` |
| Mở đầu mỗi câu trả lời bằng gợi ý skill | Chọn đúng skill | Một dòng mỗi lượt | Đã rút gọn ngày 2026-11-13 ([memory.md](../../memory.md)) |

Đề xuất cụ thể (giữ, rút, chuyển, gộp) nằm ở [optimization.md](optimization.md#nhóm-1-agents-claude-memory-context-readme).
