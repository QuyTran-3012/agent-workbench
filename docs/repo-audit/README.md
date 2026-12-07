# Khảo sát repo Claude-storage: tổng quan

> **Bản chụp cũ (2026-11-14):** chưa phản ánh việc chuyển sang Ubuntu, AI Office mới và spec-kit. Chỉ dùng để tham khảo lịch sử.

Đây là file vào cửa của bộ tài liệu khảo sát. Đọc file này trước, rồi đi theo [lộ trình đọc](#lộ-trình-đọc) ở cuối.

## Thông tin khảo sát

| Mục | Giá trị |
|---|---|
| Ngày khảo sát | 2026-11-14 |
| Commit gốc | `0ce113c` (nhánh `main`), cộng với các thay đổi chưa commit trong working tree (xem [Giới hạn](#giới-hạn)) |
| Phạm vi | Toàn repo `D:\Claude-storage` (file được git theo dõi). Không gồm `claude-storage-local/` (dữ liệu local, chưa theo dõi) và `D:\claude-storage-local\` cạnh repo |
| Cách làm | Đọc tĩnh: `git ls-files`, manifest (`package.json`, `package-lock.json`, `requirements*.txt`), file rule của agent, `.claude/settings.json`, schema Prisma, migration SQL, code trong `personal-workspace/app/src`, `worker/`, `scripts/`, `tests/`. Graphify `query` dùng để định vị, rồi đối chiếu bằng đọc code |
| Không làm | Không chạy app, test, build, lint, migration; không kết nối database; không gọi dịch vụ ngoài; không đọc `.env`, secret, cookie, file đăng nhập; không mở PDF/DOCX |

### Nhãn bằng chứng

Mỗi nhận định trong bộ tài liệu mang một nhãn:

| Nhãn | Nghĩa |
|---|---|
| **[Code]** | Đã xác minh từ code |
| **[Tài liệu]** | Chỉ có trong tài liệu/cấu hình, chưa thấy trong code |
| **[Suy luận]** | Suy ra từ code hoặc tài liệu, chưa kiểm chứng trực tiếp |
| **[Đề xuất]** | Ý kiến của người khảo sát, chưa có trong repo |
| **[Chưa xác minh]** | Không đủ thông tin để kết luận |

Khi một quyết định không có lý do được ghi, tài liệu viết "chưa có tài liệu ghi nhận".

### Giới hạn

- **[Code]** Working tree có 19 file đã sửa (+1046/−205 dòng, chủ yếu SSE realtime, render demo, job và worker) và 4 file code mới chưa theo dõi (`video-player-card.test.tsx`, `use-pipeline-realtime.test.ts`, `demo-filename.ts`, `worker-job-handling.test.ts`). Một số đoạn mô tả trong bộ tài liệu là code **chưa commit**, có đánh dấu tại chỗ: `trustedOrigins` cho mạng LAN trong `personal-workspace/app/src/server/auth.ts`, `allowedDevOrigins` trong `next.config.ts`, `-H 0.0.0.0` trong `dev-local.bat`.
- **[Code]** Rule deny `Read(./.env.*)` trong [`.claude/settings.json`](../../.claude/settings.json) chặn luôn `personal-workspace/app/.env.example`. Tôi không vượt rào. Tên biến môi trường lấy từ `process.env.*` trong code, nên vai trò của từng biến có thể thiếu chú thích mà template ghi.
- Graphify trong `personal-workspace/graphify-out/` được build từ commit `3a92fd34`. HEAD hiện tại chỉ khác ở tài liệu, nhưng graph không phản ánh thay đổi chưa commit. Mọi nhận định về code đều đã đọc lại file gốc.
- Không có số liệu coverage, hiệu năng hay lỗ hổng: không chạy công cụ nào để đo.

## Các project

README gốc ghi "Các dự án (8)", khớp với 8 thư mục dưới đây **[Code]**.

| Project | Mục đích | Đường dẫn | Loại project | Stack chính | Trạng thái xác minh |
|---|---|---|---|---|---|
| Học AI Engineer | Lộ trình 8 phần, Python → đưa sản phẩm AI lên production | [ai-engineer-roadmap/](../../ai-engineer-roadmap/) | Kế hoạch học (Markdown) | Markdown; stack bài tập ghi trong `AGENTS.md` | **[Code]** 7 file, chỉ tài liệu |
| Xây kênh YouTube | Quy trình kênh, làm video bằng Remotion/HyperFrames, phụ đề | [youtube-channel/](../../youtube-channel/) | Kế hoạch + công cụ dựng video | Remotion 4.0.541, React 19.3.1, TypeScript, pipeline Python | **[Code]** manifest `remotion/package.json`; pipeline Python không có manifest |
| Update CV + tìm việc | Viết lại CV, hồ sơ online, phỏng vấn | [cv-job-search/](../../cv-job-search/) | Kế hoạch + tư liệu | Markdown, 2 skill riêng | **[Code]** 17 file |
| Học tiếng Anh | Từ phát âm đến A2–B1 | [english-learning/](../../english-learning/) | Kế hoạch học | Markdown, một trang HTML glossary | **[Code]** 7 file |
| Học dùng Claude | Claude Code, skill, MCP, hook, Agent SDK | [claude-ai-learning/](../../claude-ai-learning/) | Kế hoạch học | Markdown | **[Code]** 6 file |
| Personal Workspace | Web app quản lý YouTube Studio, kho prompt, công việc, lộ trình học | [personal-workspace/](../../personal-workspace/) | Web app + worker + công cụ Python | Next.js 16.4.4, React 19.3.1, PostgreSQL 17, Prisma 7.10.1, Better Auth 1.7.18, Python 3.12 | **[Code]** đọc sâu; chưa chạy |
| Học System Design | 11 phần, 20 tuần; kèm lộ trình Design System 16 tuần | [system-design-learning/](../../system-design-learning/) | Kế hoạch học | Markdown | **[Code]** 8 file |
| Demo Labs | Sandbox thử tool, mỗi thí nghiệm một thư mục | [demo-labs/](../../demo-labs/) | Sandbox | Chưa có thí nghiệm dạng thư mục | **[Code]** 6 file, chưa có thư mục thí nghiệm nào |

## Cây thư mục có chú thích

Số trong ngoặc là số file git theo dõi (tổng 1796) **[Code]**.

```text
Claude-storage/
├── AGENTS.md, CLAUDE.md, memory.md, README.md   # rule chung, cầu nối Claude, bài học, mục lục project
├── .claude/ (261)          # nguồn chuẩn agent dùng chung
│   ├── settings.json       # plugin, deny/ask, hook PreToolUse
│   ├── hooks/              # block-secrets-on-commit.sh + script test
│   └── skills/             # 15 skill dùng chung
├── .agents/skills -> ../.claude/skills   # symlink cho Codex/Antigravity
├── .delegate/ (71)         # config lane + thư mục task giao cho agent
├── docs/ (54)              # skill docs, spec/plan superpowers, setup máy, harness
├── tools/ (6)              # delegate-tasks.mjs (CLI Tasks app) + auth + test
├── tg-bot/ (3)             # gửi/nhận Telegram (đang TẮT)
├── ai-engineer-roadmap/ (7)
├── youtube-channel/ (409)  # .claude/ 304 file skill, remotion/ 94
├── cv-job-search/ (17)
├── english-learning/ (7)
├── claude-ai-learning/ (6)
├── system-design-learning/ (8)
├── demo-labs/ (6)
└── personal-workspace/ (935)
    ├── AGENTS.md, CLAUDE.md, context.md, memory.md
    ├── build-roadmap.md, design-system.md, design-architecture.md   # kế hoạch + 2 nguồn thiết kế
    ├── docs/               # plan Studio, plan/runbook/nghiệm thu crawl prompt, repo-audit/
    ├── .claude/skills/     # 11 skill riêng (460 file)
    ├── .archify/           # 2 sơ đồ mục tiêu
    ├── tools/              # graphify.ps1, archify.ps1, paperclip.ps1
    ├── dev-local.bat       # chạy web + 2 worker với PostgreSQL local
    ├── automation/ (21)    # Python: browser lifecycle + CLI Muse, có test
    ├── crawlers/ (23)      # Python 3.12: adapter 4 nguồn prompt, protocol.md, test
    └── app/ (403)          # Next.js
        ├── prisma/         # schema.prisma (890 dòng), 19 migration, seed.ts
        ├── src/app/        # route: (auth), (app), api/
        ├── src/modules/    # access, account, api-keys, prompts, realtime, roadmap, studio, tasks, today
        ├── src/components/ # UI theo module + ui/ (13 component shadcn)
        ├── src/server/     # db.ts, auth.ts, session.ts
        ├── src/proxy.ts    # chặn trang khi không có cookie phiên
        ├── worker/         # main.ts (Studio), prompts-main.ts (crawl)
        ├── scripts/        # promote-admin, import thư viện Muse, test AI key...
        ├── tests/          # setup, e2e/prompts, prompts-acceptance
        └── Dockerfile, docker-compose.yml
```

Chi tiết kiến trúc app: [personal-workspace/docs/repo-audit/architecture.md](personal-workspace/architecture.md).

## Tài nguyên dùng chung

| Tài nguyên | Vai trò | Ghi chú |
|---|---|---|
| [.claude/skills/](../../.claude/skills/) | 15 skill dùng ở mọi project | Chi tiết: [skills.md](skills.md) |
| [.agents/skills](../../.agents/) | Symlink tới `.claude/skills` | Codex và Antigravity đọc tại đây **[Code]** |
| [.claude/settings.json](../../.claude/settings.json) | Plugin, deny/ask, hook | Chỉ nạp khi Claude Code mở ở gốc repo **[Tài liệu]** (`CLAUDE.md`) |
| [docs/skills/](../skills/README.md) | Tài liệu tiếng Việt cho từng skill | Theo thư mục `shared/`, `<project>/`, `plugins/` |
| [docs/harness-enforcement.md](../harness-enforcement.md) | Giải thích hook và deny | Không nhắc deny `.env.*` (xem [agent-files.md](agent-files.md)) |
| [tools/delegate-tasks.mjs](../../tools/delegate-tasks.mjs) | CLI đọc/claim/báo cáo ticket trong app Tasks | Hướng dẫn: [docs/delegate-tasks-tool.md](../delegate-tasks-tool.md) |
| [.delegate/config.json](../../.delegate/config.json) | Lane giao việc: fast → agy, tests/feature/complex → codex | 7 thư mục task trong `.delegate/tasks/` |
| [tg-bot/](../../tg-bot/README.md) | Kênh Telegram | Tắt từ 2026-11-07 theo `CLAUDE.md` |

## Từng project

### ai-engineer-roadmap

- Mục đích: lộ trình học AI Engineer, tick checklist khi xong.
- Cấu trúc: `ai-engineer-study-plan.md`, `deepseek-personal-agent-design.md`, `skill-proposals.md` cùng bộ file "não" (`AGENTS.md`, `CLAUDE.md`, `context.md`, `memory.md`).
- Bắt đầu đọc: `ai-engineer-study-plan.md`, rồi `AGENTS.md` (rule dự án bài tập lớn dần).
- Lệnh: không có lệnh chạy **[Code]**.
- Skill/thư viện: không có skill riêng, không có manifest.

### youtube-channel

- Mục đích: quy trình kênh YouTube và công cụ dựng video.
- Cấu trúc: `remotion/` (Remotion + pipeline Python), `notes/`, `.baoyu-skills/`, `.claude/skills/` (8 skill riêng).
- Bắt đầu đọc: `context.md`, rồi `AGENTS.md` (giới hạn: không tự đăng, lên lịch hay bình luận).
- Lệnh đã xác minh có trong manifest **[Code]**: `npm run dev`, `npm run build`, `npm run upgrade`, `npm run lint` trong `remotion/`. Chưa chạy.
- Skill: [skills.md#youtube-channel](skills.md#skill-riêng-của-youtube-channel). Thư viện: [libraries.md#youtube-channelremotion](libraries.md#youtube-channelremotion).

### cv-job-search

- Mục đích: CV và tìm việc.
- Cấu trúc: `cv-job-search-plan.md`, `past-projects/` (9 file), `skill-proposals.md`, 2 skill riêng.
- Bắt đầu đọc: `cv-job-search-plan.md`. CV gốc là dữ liệu cá nhân: theo rule, bản `.md` chuyển từ PDF/DOCX phải nằm ngoài git.
- Skill: [skills.md](skills.md#skill-riêng-của-cv-job-search).

### english-learning, claude-ai-learning, system-design-learning

- Kế hoạch học dạng Markdown, cùng định dạng checklist `- [ ]`.
- `english-learning/glossary-terms.*` được bảo vệ bằng deny `Edit(/english-learning/glossary-terms.*)` **[Code]**.
- `system-design-learning/` có thêm `design-system-senior-frontend-roadmap.md` và `notes/`.
- Không có lệnh, skill hay manifest.

### demo-labs

- Sandbox, theo rule mỗi thí nghiệm một thư mục.
- **[Code]** Hiện chưa có thư mục thí nghiệm; chỉ có file `AI_Neural_Office_Kien_Thuc_Trien_Khai.md` (tên vi phạm quy ước kebab-case tiếng Anh, xem [optimization.md](optimization.md)).

### personal-workspace

- Mục đích: một web app lớn dần, gồm các module YouTube Studio, kho prompt (Resources), Tasks, Roadmap và Today.
- Cấu trúc: xem cây ở trên và [architecture.md](personal-workspace/architecture.md).
- Bắt đầu đọc: `personal-workspace/AGENTS.md`, `context.md`, sau đó `app/src/server/auth.ts`, `app/src/modules/access/`, `app/prisma/schema.prisma`.
- Lệnh có trong `app/package.json` **[Code]**, chưa chạy:

| Lệnh | Việc làm |
|---|---|
| `npm run dev` / `build` / `start` | Next dev, build, chạy bản build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `eslint` (config `eslint-config-next` core-web-vitals + typescript) |
| `npm run format` | `prettier --write "**/*.{ts,tsx}"` |
| `npm test` | `vitest run` |
| `npm run db:generate` / `db:migrate` / `db:deploy` / `db:status` / `db:seed` | Prisma qua `prisma.config.ts` |
| `npm run admin:promote -- <email>` | Cấp admin, từ chối nếu đã có admin |
| `npm run worker` | Worker Studio (`worker/main.ts`) |
| `npm run worker:prompts` | Worker crawl (`tsx --conditions=react-server worker/prompts-main.ts`) |
| `npm run studio:import-library` / `studio:test-ai` | Nhập thư viện Muse, thử AI key |

- Skill: [skills.md](skills.md#skill-riêng-của-personal-workspace). Thư viện: [libraries.md](libraries.md#personal-workspaceapp).
- Bộ tài liệu chuyên đề (11 file): [personal-workspace/docs/repo-audit/](personal-workspace/architecture.md).

## Cách làm việc trong repo

1. Agent đọc `AGENTS.md` gốc, rồi `AGENTS.md`, `context.md`, `memory.md` của project. Claude Code nạp tự động qua `@` import trong `CLAUDE.md`; Codex chỉ đọc `AGENTS.md` (xem [agent-files.md](agent-files.md)).
2. Mở đầu mỗi câu trả lời bằng một dòng chọn skill (rule "Picking skills" trong `AGENTS.md`).
3. Trong `personal-workspace/`: chạy Graphify `query` trước lần grep đầu, `update .` sau khi sửa code.
4. Việc nhỏ (L1–L2) làm trực tiếp; việc lớn hoặc giao nhiều agent dùng `delegate-plan` khi người dùng yêu cầu.
5. Ghi bài học dùng lại được vào `memory.md` tương ứng, có ngày, không dữ liệu cá nhân.
6. Commit/push theo mục Git của `AGENTS.md`: remote `github-2`, author cấu hình local. `git push` luôn hỏi.

## Trải nghiệm phát triển (developer experience)

| Mục | Hiện trạng | Nhãn |
|---|---|---|
| Thiết lập máy | [docs/setup/new-machine-setup.md](../setup/new-machine-setup.md) | **[Tài liệu]** |
| Runtime | Node 22 cho app (máy mặc định Node 20.3.1); Python 3.12 cho crawler (`crawlers/requirements.lock`); PostgreSQL 17 service Windows cổng 5432 | **[Tài liệu]** `personal-workspace/AGENTS.md`; Node 22 cũng thấy trong `Dockerfile` (`node:22.23-slim`) **[Code]** |
| Biến môi trường | Danh sách tên lấy từ code: [security.md](personal-workspace/security.md#secret-và-biến-môi-trường) | **[Code]** |
| Chạy local | `personal-workspace/dev-local.bat`: bật service Postgres, `npm ci` nếu thiếu, generate, migrate, chạy web cổng 3010, `worker` và `worker:prompts` (trừ khi `PROMPT_WORKER_DISABLED=1`) | **[Code]** |
| Docker | `app/Dockerfile` + `docker-compose.yml` (web + Postgres 17), không có service worker | **[Code]** |
| Lint/typecheck/test/build | Có script; rule yêu cầu chạy đủ trước commit | **[Tài liệu]** |
| CI/CD | **Không có.** File `.github/workflows` duy nhất nằm trong skill `humanizer` (vendor). `AGENTS.md` của personal-workspace ghi stack có GitHub Actions và GHCR, nhưng chưa có workflow | **[Code]** |

## Lộ trình đọc

1. File này.
2. [agent-files.md](agent-files.md): agent nạp rule thế nào.
3. [skills.md](skills.md) và [libraries.md](libraries.md): công cụ có sẵn.
4. personal-workspace, theo thứ tự:
   [architecture.md](personal-workspace/architecture.md) →
   [domain-model.md](personal-workspace/domain-model.md) →
   [data-architecture.md](personal-workspace/data-architecture.md) →
   [software-design.md](personal-workspace/software-design.md) →
   [design-patterns.md](personal-workspace/design-patterns.md) →
   [api-contracts.md](personal-workspace/api-contracts.md) →
   [security.md](personal-workspace/security.md) →
   [testing-strategy.md](personal-workspace/testing-strategy.md) →
   [design-system.md](personal-workspace/design-system.md) →
   [system-design.md](personal-workspace/system-design.md) →
   [architecture-decisions.md](personal-workspace/architecture-decisions.md)
5. [optimization.md](optimization.md): đề xuất và thứ tự làm.

## Còn chưa xác minh / cần người dùng cho biết

- Plugin `superpowers`, `ponytail`, `claude-code-setup` có thực sự cài trên mọi máy không: cấu hình chỉ cho biết đã bật **[Chưa xác minh]**.
- `.env.example` ghi những biến nào và giải thích gì: bị deny rule chặn đọc.
- Test có đang xanh không, số test chạy với `DATABASE_URL_TEST`: không chạy.
- Có định deploy app lên VPS không, khi nào: roadmap giai đoạn 3 chưa tick mục nào.
- Studio có thật sự trả `NO_AI_KEY` sau khi key cũ được chuyển sang `ApiProvider` không: code cho thấy khả năng này (ba chỗ kiểm vẫn đọc cột `StudioAiSettings.apiKeyEnc`, cột này bị đặt `null` khi mở trang cài đặt key) nhưng chưa chạy test **[Suy luận]**. Xem [software-design.md](personal-workspace/software-design.md#lỗ-hổng-đã-thấy) và [optimization.md](optimization.md#nhóm-2-personal-workspace).
- Thay đổi LAN (`trustedOrigins`, `allowedDevOrigins`, `-H 0.0.0.0`) là tạm thời hay sẽ commit.
