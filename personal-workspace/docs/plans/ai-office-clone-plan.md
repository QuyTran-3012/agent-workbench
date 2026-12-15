# Kế hoạch: menu AI Office Clone (AI Office SDLC)

- Ngày: 2026-11-14, cập nhật 2026-11-15
- Nguồn yêu cầu: [`demo-labs/2026-11-ai-office-research/ai-office-sdlc-master-spec.md`](../../../demo-labs/2026-11-ai-office-research/ai-office-sdlc-master-spec.md) (bản đề xuất v1.0). Plan này phủ **toàn bộ** spec; bảng truy vết ở mục 1.1.
- Quyết định: **giữ nguyên menu AI Office hiện tại.** Thêm menu mới AI Office Clone và dựng tính năng SDLC trong spec **từ đầu**, không chép tính năng hay giao diện nào của AI Office hiện tại. Module riêng trong app, chỉ dùng chung hạ tầng DB, auth, pg-boss và SSE của personal-workspace.
- Trạng thái: **đề xuất, chưa duyệt, chưa triển khai.** Không code trước khi người dùng duyệt plan và chọn task để start.

## 1. Phạm vi

```mermaid
flowchart LR
  subgraph Cu["AI Office (/ai-office) — giữ nguyên"]
    A1[Giám sát batch crawl]
    A2[Demo flow + DeepSeek]
  end
  subgraph Moi["AI Office Clone (/ai-office-clone) — mới"]
    IN[Intake: web + Telegram]
    CFG[Cấu hình: dự án, CLI, vai trò, skill, rule, workflow]
    PL[Requirements → plan → kiến trúc → design]
    AP[Duyệt plan / design]
    RUN[Start → implement → verify → git → review]
    REL[Push + deploy có duyệt riêng]
    MC[Mission Control theo event thật]
    IN --> PL --> AP --> RUN --> REL
    CFG --> PL
    RUN --> MC
  end
```

| Menu | Làm gì | Không làm gì |
|---|---|---|
| **AI Office** (`/ai-office`, có sẵn) | Giữ nguyên: giám sát crawl, demo DeepSeek | Không sửa file nào của nó |
| **AI Office Clone** (`/ai-office-clone`, mới) | Toàn bộ spec, viết mới | Không chép, không import code AI Office (`ai-office-flow.tsx`, `components/ai-office/`, `ai-office-demo-action`); không gọi LLM API trực tiếp |

Hai menu không chia sẻ component. Bản mới chỉ dùng hạ tầng chung (`server/`, `modules/realtime/`, `server/job-queue/`) và component shadcn trong `components/ui/`.

Trang `/ai-office-clone` có các tab: **Mission Control**, **Công việc** (request, plan, task), **Phát hành** (push, deploy), **Cấu hình** (Dự án, CLI, Vai trò, Skill, Rule, Workflow), **Telegram**.

### 1.1 Truy vết spec → plan

| Spec | Nội dung | Plan |
|---|---|---|
| §1 | 3 CLI thật, nhiều vai trò logic, không gọi LLM API | D1, mục 5.4, T0, T4, T5 |
| §2 | Modular monolith, orchestrator giữ quyền chuyển state | Mục 4, T2 |
| §3 | 13 bước SDLC, cổng người, state, bất biến duyệt | Mục 5.1, 5.2, T6, T8, T12 |
| §3 | Workflow `full-sdlc`, `frontend-feature`, `backend-feature`, `bugfix`, `hotfix` | Mục 5.5, T11 |
| §4 | Bảng vai trò + skill ID, delegate skills chưa kiểm chứng | Mục 5.4, T0, T10 |
| §5 | 14 bảng, PG là nguồn sự thật, idempotency, at-least-once, thư mục local, task/handoff contract, ghi file nguyên tử | Mục 5.3, 4.2, T2, T8 |
| §6 | Event chuẩn hóa, NOTIFY chỉ id, replay `Last-Event-ID`, mồ côi, pause/cancel thật | Mục 5.6, T3, T8 |
| §7 | Layout Mission Control, animation node/edge, a11y, hiệu năng, component, token | Mục 7, T9 |
| §8 | 10 lệnh Telegram, allowlist, callback, chống replay, audit | Mục 8, T7 |
| §9 | Skill Registry, Policy Resolver, Skill Validator, Design Lifecycle | Mục 5.7, T10, T11 |
| §10 | Subprocess an toàn, quyền ở backend, secret, giới hạn retry, backup, giám sát | Mục 6.1, T8, T13 |
| §11 | Workflow YAML, stage điều kiện, bỏ qua = đạt | Mục 5.5, T11 |
| §12 | Milestone 1–6 + tiêu chí nghiệm thu | Mục 9 (T0–T13 xếp theo M1–M6) |
| §13 | 8 điểm cần kiểm/chốt | Mục 3 (D1–D16), T0 |
| §14 | Quyết định kiến trúc giữ nguyên | Mục 4 |

Spec ghi Zustand, TanStack Query, ELK.js, Tailwind, shadcn, Zod là **gợi ý**. App đã có Tailwind, shadcn, Zod, React Flow; ba cái còn lại xử lý ở D13. Cấu trúc thư mục `apps/ packages/ workers/` của spec được ánh xạ vào app hiện có (mục 4.1), vì rule repo chỉ cho một sản phẩm lớn dần.

## 2. Hiện trạng liên quan (đã kiểm chứng 2026-11-14/15)

| Có sẵn | File | Dùng cho bản clone |
|---|---|---|
| Menu, quyền admin | `app/src/lib/nav.ts`, `app/src/modules/access/modules.ts` (`ADMIN_ROUTES`) | Thêm slug `ai-office-clone` |
| Mẫu trang admin | `app/src/app/(app)/knowledge-graph/page.tsx` | Mẫu kiểm quyền; không thêm nhánh vào `[module]/page.tsx` |
| i18n | `app/src/lib/i18n.ts` | Nhóm `aiOfficeClone` (en, vi) |
| pg-boss 12.38.2 | `app/src/server/job-queue/` | Queue `ai-office-clone-*` |
| SSE + LISTEN/NOTIFY | `app/src/modules/realtime/` (heartbeat có, **replay không có**) | Route SSE riêng có replay |
| React Flow 12.12.1, Zod 4.6.7 | `app/package.json` | Node/edge custom, validate contract |
| Tasks kiểu Jira | `app/src/modules/tasks/` | Liên kết hiển thị (D5) |
| Delegate skills | `../.claude/skills/{agy,codex}-delegate`, `delegate-quota` | T0 đọc để biết argv và cách bắt lỗi; không thay orchestrator |
| Script Telegram cho agent | `../tg-bot/{tg-send,tg-poll}.sh` (đang tắt) | Không dùng; bot của app viết mới (mục 8) |

CLI trên máy: `claude` 2.1.319 (`-p --output-format stream-json --resume --agent`), `codex` 0.167.0 (`exec --json -C -s --output-schema -o`, `resume`), `agy` 1.5.3 tại `%LOCALAPPDATA%\agy\bin\agy` (`-p --output-format stream-json --json-schema --mode --sandbox --conversation`, `models`, `agents`). Không có binary `antigravity`. Mới đọc `--help`; schema event, exit code, kiểm đăng nhập, resume và cách nạp skill khi headless **chưa kiểm chứng** (T0).

## 3. Quyết định cần chốt trước khi start

| # | Câu hỏi | Đề xuất |
|---|---|---|
| D1 | `AGENTS.md` yêu cầu code AI chạy cô lập; CLI chạy trên máy local | Chấp nhận cho repo của người dùng: worktree riêng, env sạch, sandbox CLI, quyền chặn ở backend. Ghi rõ chưa phải sandbox cho code không tin cậy |
| D2 | Dự án đợt đầu | Hỗ trợ nhiều dự án (bảng `projects`, chọn dự án ở header); dự án đầu tiên `D:\Claude-storage` |
| D3 | Đồng thời | Giới hạn toàn hệ thống 1 và mỗi dự án 1, chỉnh được trong tab Dự án sau khi đo CPU/RAM/quota |
| D4 | Pause | Có `PAUSE_REQUESTED`/`PAUSED`. Nếu T0 xác nhận CLI resume được (`claude --resume`, `codex resume`, `agy --conversation`) thì Resume chạy tiếp phiên; nếu không, UI ghi đúng là "Dừng, chạy lại stage" |
| D5 | Hiện trên board Tasks? | Mỗi task của bản clone tạo một `Task` liên kết; state bản clone là nguồn sự thật |
| D6 | Git | git-manager commit nhánh `ai-office-clone/<task-key>`; push cần duyệt riêng, chỉ nhánh feature; nhánh bảo vệ (`main`…) chỉ qua PR, người dùng tự merge |
| D7 | Tên, slug, menu | "AI Office Clone", `ai-office-clone`, dưới AI Office, icon `Workflow` |
| D8 | Gán vai trò ở mức nào | `agent_profiles` chung toàn hệ thống, ghi đè được theo dự án; run chụp snapshot lúc Start |
| D9 | Kiểm CLI tốn quota? | Kiểm nhanh tự động không tốn quota; "Chạy thử" chỉ khi bấm |
| D10 | Stage tùy chọn | Do workflow và cờ `requires_ui`, `release.requested` quyết định (mục 5.5) |
| D11 | Đích deploy (spec §13.5 chưa chốt) | Đợt này: lệnh deploy khai báo trong cấu hình dự án (mảng argv), ví dụ `docker compose up -d` local làm staging. Production cần duyệt riêng và lệnh rollback. Backend chạy lệnh sau khi duyệt; Claude (release-manager) viết kế hoạch deploy, rollback và báo cáo |
| D12 | Telegram (spec §13.6) | Một chủ sở hữu, allowlist user ID. Bot **riêng** cho app, khác bot của `tg-bot/`. Mặc định tắt; bật cần người dùng đồng ý vì `CLAUDE.md` đang ghi Telegram tắt |
| D13 | Zustand, TanStack Query, ELK.js | Không thêm: store nhỏ bằng `useSyncExternalStore`, dữ liệu server qua Server Component + route; layout cố định vì stage biết trước. Thêm sau nếu đo thấy cần |
| D14 | Định dạng workflow | YAML như spec, thêm dependency `yaml` (ghim bản), validate bằng Zod |
| D15 | Config sống ở đâu | Trong git: `personal-workspace/ai-office-clone/config/{agents,rules,skills,workflows}/` (không secret). Artifact, log, worktree ngoài git: `D:\claude-storage-local\ai-office-clone\` |
| D16 | Token màu spec (`#0B1120`…) | Không dùng; `design-system.md` là nguồn chuẩn UI của repo |

Roadmap ghi Redis + BullMQ ở giai đoạn 7 trong khi `design-architecture.md` đã chốt pg-boss. Agent không được viết lại roadmap, nên người dùng cần sửa dòng đó; plan theo pg-boss.

## 4. Kiến trúc

Modular monolith trong app hiện có. Orchestrator (`service.ts` + `state-machine.ts`) là nơi duy nhất chuyển state và giao việc; CLI không tự quyết bước tiếp. PostgreSQL là nguồn sự thật, pg-boss phát job, thư mục local giữ artifact, SSE đẩy realtime.

### 4.1 Cấu trúc file

```text
personal-workspace/
├── ai-office-clone/config/                         # trong git, không secret
│   ├── agents/profiles.yaml                        # vai trò → CLI, skill, quyền (seed agent_profiles)
│   ├── rules/{global,architecture,coding,testing,security,deployment}.md
│   ├── skills/registry.yaml                        # skill ID logic → đường dẫn thật theo từng CLI
│   └── workflows/{full-sdlc,frontend-feature,backend-feature,bugfix,hotfix}.yaml
└── app/
    ├── prisma/schema.prisma                        # model AiOfficeClone*
    ├── src/lib/nav.ts, src/lib/i18n.ts, src/modules/access/modules.ts
    ├── src/app/(app)/ai-office-clone/
    │   ├── page.tsx                                # Mission Control
    │   ├── work/page.tsx, work/[id]/page.tsx       # request, plan, task, chi tiết task
    │   ├── releases/page.tsx                       # push, deploy
    │   ├── settings/{projects,clis,roles,skills,rules,workflows,telegram}/page.tsx
    ├── src/app/api/ai-office-clone/...             # route (mục 6)
    ├── src/modules/ai-office-clone/
    │   ├── state-machine.ts, release-state-machine.ts
    │   ├── service.ts                              # orchestrator: intake, duyệt, start, pause, cancel, retry, handoff
    │   ├── repository.ts, events.ts, audit.ts
    │   ├── workflows.ts                            # nạp YAML, giải stage điều kiện
    │   ├── roles.ts                                # agent_profiles + snapshot
    │   ├── skills.ts                               # registry + validator
    │   ├── policy.ts                               # ghép rule global → project → role → task
    │   ├── artifacts.ts                            # ghi temp + rename, sha256
    │   ├── worktrees.ts, process.ts                # git worktree; spawn argv, taskkill /T /F
    │   ├── cli-health.ts, git-policy.ts, deploy.ts
    │   ├── telegram/{bot,commands,callbacks}.ts
    │   └── adapters/{claude,agy,codex,fake}.ts     # argv, parser stream-json, healthCheck(), resume
    ├── src/components/ai-office-clone/
    │   ├── mission-control.tsx, agent-node.tsx, handoff-edge.tsx, stage-header.tsx
    │   ├── summary-metrics.tsx, task-board.tsx, task-card.tsx, task-detail.tsx
    │   ├── approval-dialog.tsx, terminal-viewer.tsx, execution-timeline.tsx
    │   ├── status-indicator.tsx, artifact-viewer.tsx, skill-execution-panel.tsx
    │   ├── cli-health-panel.tsx, role-assignment-table.tsx, release-panel.tsx
    └── worker/ai-office-clone-main.ts              # + script "worker:ai-office-clone"
D:\claude-storage-local\ai-office-clone\projects\<project>\
    ├── plans/PLAN-<n>/{requirements,plan,architecture,acceptance}.md, tasks.json, ux-spec.md, design-spec.md
    ├── tasks/TASK-<n>/{task.json,instructions.md,context/,handoffs/,reports/,runs/RUN-<n>/{stdout.log,stderr.log,result.json}}
    └── worktrees/TASK-<n>/
```

`dev-local.bat` thêm worker `npm run worker:ai-office-clone`, tắt bằng `AI_OFFICE_CLONE_WORKER_DISABLED=1`. Worker có các queue: `ai-office-clone-agent` (chạy CLI), `ai-office-clone-cli-check`, `ai-office-clone-deploy`, `ai-office-clone-maintenance` (reaper, dọn log, backup), và vòng long-poll Telegram khi bật.

### 4.2 Contract

Task contract và handoff contract theo ví dụ spec §5, định nghĩa bằng Zod trong `validation.ts`. Orchestrator tự kiểm các `checks` mà CLI khai báo (exit code, artifact tồn tại, sha256, quality gate) rồi mới ghi handoff `accepted` trong transaction. File artifact ghi temp rồi rename; không dùng file làm khóa hay state.

## 5. Dữ liệu và luồng

### 5.1 SDLC và cổng người

| Bước | Vai trò mặc định | Ra |
|---|---|---|
| 1 Intake (web/Telegram) | — | request `DRAFT` |
| 2 Requirements | claude.requirement-analyst | `requirements.md` |
| 3 Planning | claude.task-planner | `plan.md`, `tasks.json`, `acceptance.md` (version mới) |
| 4 Architecture | claude.system-architect | `architecture.md`, ADR |
| 5 Design Lifecycle (khi `requires_ui`) | mục 5.7 | `ux-spec.md`, `design-spec.md`, token, component spec, báo cáo kiểm |
| 6 **Người duyệt** plan version + task + digest (và design nếu có) | người | approval |
| 7 **Người bấm Start** task đã duyệt; backend kiểm phụ thuộc, quyền, sức chứa | người | `QUEUED` |
| 8 Implementation trong worktree | agy.developer | code, `implementation.md`, `changed-files.json` |
| 9 Verification (lint, typecheck, unit/integration/E2E, diff review) | codex.qa-engineer (+ codex.auditor) | `test-report.json`, báo cáo bảo mật/hiệu năng; lỗi → bug report về bước 8, tối đa 3 vòng |
| 10 Git commit (push cần duyệt riêng) | codex.git-manager | branch, commit SHA, biên nhận push |
| 11 Final review | claude.release-reviewer | `final-review.md`; trả về sửa hoặc duyệt release candidate |
| 12 Deploy (state machine riêng) | claude.release-manager + backend | `deployment-report.md`, mốc rollback |
| 13 Closure | — | lưu artifact, báo Telegram, giữ audit |

Bất biến: lập plan không tự code; duyệt đúng `plan_version` + phạm vi task + digest, Start là hành động riêng; sửa plan sau khi duyệt làm approval cũ hết hiệu lực; push, merge, deploy production có quyền và cổng riêng; CLI tự báo thành công chưa đủ để qua bước.

### 5.2 State

Task: `DRAFT → PLANNED → WAITING_APPROVAL → APPROVED → QUEUED → RUNNING → VERIFYING → REVIEWING → COMPLETED`, thêm `BLOCKED`, `FAILED`, `CANCEL_REQUESTED`, `CANCELLED`, `PAUSE_REQUESTED`, `PAUSED`. `WAITING_DEPLOY_APPROVAL` nằm trong state machine release riêng để task không phải deploy cũng hoàn thành được.

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PLANNED: planner ghi tasks.json
  PLANNED --> WAITING_APPROVAL: đủ artifact (và design nếu cần)
  WAITING_APPROVAL --> APPROVED: người duyệt đúng digest
  APPROVED --> WAITING_APPROVAL: plan version mới
  APPROVED --> QUEUED: người bấm Start
  APPROVED --> BLOCKED: phụ thuộc chưa xong / skill thiếu / CLI lỗi
  BLOCKED --> APPROVED: điều kiện đã đủ
  QUEUED --> RUNNING: developer nhận job
  RUNNING --> VERIFYING: handoff accepted
  VERIFYING --> RUNNING: test fail (≤ 3 vòng)
  VERIFYING --> REVIEWING: git-manager commit
  REVIEWING --> RUNNING: release-reviewer trả về sửa
  REVIEWING --> COMPLETED: release-reviewer duyệt
  RUNNING --> PAUSE_REQUESTED
  PAUSE_REQUESTED --> PAUSED
  PAUSED --> QUEUED: Resume
  RUNNING --> FAILED
  VERIFYING --> FAILED
  FAILED --> QUEUED: Retry (run mới)
  QUEUED --> CANCEL_REQUESTED
  RUNNING --> CANCEL_REQUESTED
  PAUSED --> CANCEL_REQUESTED
  CANCEL_REQUESTED --> CANCELLED
```

Release: `DRAFT → WAITING_DEPLOY_APPROVAL → DEPLOYING → DEPLOYED`, thêm `FAILED`, `ROLLING_BACK`, `ROLLED_BACK`. Staging chỉ cần duyệt release; production cần thêm duyệt production riêng.

### 5.3 Bảng (migration `add_ai_office_clone`, tách nhiều migration theo task)

| Bảng | Cột chính | Ràng buộc |
|---|---|---|
| `ai_office_clone_projects` | id, key, name, repo_root, default_branch, protected_branches[], concurrency_limit, deploy_config jsonb (argv staging/production/rollback), owner_id | unique key |
| `ai_office_clone_requests` | id, project_id, source (`web`/`telegram`), title, body, workflow_id, requires_ui, state, created_by | |
| `ai_office_clone_plans` | id, request_id, plan_version, digest sha256, status (`draft`/`active`/`superseded`), artifact_dir, created_by_run_id | unique (request_id, plan_version) |
| `ai_office_clone_tasks` | id, project_id, plan_id, key (`TASK-<n>`), title, phase, assigned_role, priority, state, version, branch, worktree_path, linked_task_id? → `tasks` | `version` optimistic lock |
| `ai_office_clone_task_dependencies` | task_id, depends_on_task_id | PK hai cột, chặn vòng |
| `ai_office_clone_task_runs` | id, task_id, attempt, idempotency_key, status, profile_snapshot jsonb, policy_snapshot jsonb, started_at, ended_at | unique idempotency_key; retry = run mới |
| `ai_office_clone_agent_runs` | id, task_run_id?, request_id?, stage, cli, role, pid, session_id (để resume), exit_code, heartbeat_at, status, error_kind (`quota`/`auth`/`test_fail`/`crash`/`timeout`/`blocked`), started_at, ended_at | |
| `ai_office_clone_agent_profiles` | id, project_id? (null = chung), stage, role, cli, model?, effort?, skills[], permissions jsonb (fs/git/network/deploy), enabled, version | unique (project_id, stage, role) |
| `ai_office_clone_events` | id bigserial (SSE id), project_id, request_id?, task_id?, run_id?, type, payload jsonb, created_at | index (task_id, id), (project_id, id) |
| `ai_office_clone_handoffs` | id, task_id, from_run_id, from_role, to_role, artifacts jsonb (path + sha256), claimed_checks jsonb, status (`created`/`accepted`/`rejected`), validated_at | |
| `ai_office_clone_approvals` | id, scope (`plan`/`task`/`design`/`push`/`release`/`production`), target_id, plan_version?, digest, actor_id, channel (`web`/`telegram`), action (`approve`/`revoke`), created_at | |
| `ai_office_clone_artifacts` | id, task_id?, plan_id?, path, type, sha256, produced_by_run_id, version | |
| `ai_office_clone_releases` / `_deployments` | release: id, task_id, sha, target (`staging`/`production`), state, idempotency_key; deployment: id, release_id, started_at, result, report_path, rollback_ref | unique idempotency_key: không deploy lại release đã xong |
| `ai_office_clone_skill_registry` | id, skill_id, version, cli, path, sha256, inputs[], outputs[], dependencies[], permissions jsonb, status | unique (skill_id, cli, version) |
| `ai_office_clone_audit_logs` | id, actor (user/telegram/system), action, target, before, after, created_at | chỉ thêm, không sửa |
| `ai_office_clone_cli_checks` | id, cli, kind (`quick`/`smoke`), binary_path, version, expected_version, auth_ok, status, duration_ms, error, checked_at | giữ 50 lần gần nhất mỗi CLI |
| `ai_office_clone_telegram_callbacks` | nonce, chat_user_id, action, target_id, expires_at, used_at | nonce dùng một lần, hết hạn 10 phút |

Worker thiết kế cho at-least-once: mọi side effect (spawn CLI, commit, push, deploy) kiểm idempotency key và state trước khi làm.

### 5.4 Vai trò và CLI mặc định (spec §4)

Skill ID trong spec là tên logic, chưa có thật. Ngày 2026-11-15 đã tìm trên skills.sh và gán skill thật cho từng vai trò. Cột "Đã có" là skill đang nằm trong repo. Cột "Cần cài" là skill đề xuất, **chưa cài, chưa đọc nội dung**. Mặc định lấy từ `addyosmani/agent-skills` (117K sao, MIT, cập nhật 2026-11-14); số trong ngoặc là lượt cài.

| Stage | Vai trò | CLI | Model, effort | Đã có | Cần cài | Ra |
|---|---|---|---|---|---|---|
| requirements | requirement-analyst | claude | `opus`, high | `grilling` | `spec-driven-development` (77.6K), `interview-me` (69.4K) | `requirements.md`, `acceptance.md` |
| planning | task-planner | claude | `opus`, high | `superpowers:writing-plans` (plugin, chỉ Claude) | `planning-and-task-breakdown` (76.5K) | `plan.md`, `tasks.json` |
| architecture | system-architect | claude | `opus`, high | `api-design-principles`, `supabase-postgres-best-practices`, `archify` | `documentation-and-adrs` (76.6K), `api-and-interface-design` (75.4K) | `architecture.md`, ADR |
| ux-research | ux-researcher | claude | `sonnet`, medium | `ui-ux-pro-max` | Không tìm được skill đủ tin cậy | `ux-spec.md` |
| wireframe | ui-designer | agy | `gemini-3.8-flash-high` | `frontend-design`, `ui-ux-pro-max`, `shadcn` | — | `design-spec.md` |
| design-system | design-system-engineer | agy | `gemini-3.8-flash-high` | `ui-ux-pro-max`, `shadcn` | `addyosmani/web-quality-skills@accessibility` (70.2K) | token, component spec |
| design-validation | design-validator | codex | `gpt-6-luna`, medium | `web-design-guidelines` | `accessibility` (như trên) | báo cáo kiểm design |
| implementation | developer | agy | `gemini-3.8-flash-high`* | `vercel-react-best-practices`, `prisma-client-api`, `shadcn` | `frontend-ui-engineering` (81.1K), `test-driven-development` (74.2K) | code, `implementation.md` |
| verification | qa-engineer | codex | `gpt-6-luna`, medium | — | `test-driven-development`, `browser-testing-with-devtools` (70.8K), `debugging-and-error-recovery` (75.5K) | `test-report.json` |
| security | auditor | codex | `gpt-6.1-sol`, high | — | `security-and-hardening` (84.8K), `performance-optimization` (78.3K); tùy chọn `getsentry/skills@security-review` (23.5K, Apache-2.0) | báo cáo bảo mật/hiệu năng |
| git | git-manager | codex | `gpt-6-luna`, low | — | `git-workflow-and-versioning` (71.9K) | branch, SHA, biên nhận push |
| final-review | release-reviewer | claude | `opus`, high | `ponytail-review` (plugin, chỉ Claude) | `code-review-and-quality` (87.7K) | `final-review.md` |
| deployment | release-manager | claude | `sonnet`, medium | — | `shipping-and-launch` (70.3K); tùy chọn `github/awesome-copilot@devops-rollout-plan` (9.7K) cho kế hoạch rollback | `deployment-report.md` |

Model, effort là seed của `agent_profiles` (đổi được ở tab Vai trò), chọn theo `CLAUDE.md` (Delegation): thiết kế, kiến trúc, review dùng model mạnh nhất; implement, test dùng model vừa; việc máy móc dùng model nhẹ. Claude: `opus` = Opus 5.5, `sonnet` = Sonnet 5.5. agy gắn effort trong tên model (lấy từ `agy models`); \* task đơn giản hạ xuống `gemini-3.8-flash-medium` (làn `fast`). Model codex lấy từ `.delegate/config.json` và `~/.codex/config.toml` (2026-11-15).

Cách truyền model khi chạy: claude `--model`, codex `-m` + `-c model_reasoning_effort=`, agy chọn model qua tên (cờ cụ thể chốt ở T0). Danh sách model tab Vai trò lấy động lúc kiểm CLI (`agy models`; claude và codex dùng danh sách ghim trong config vì chưa thấy lệnh liệt kê). Model không còn trong danh sách → kiểm CLI báo `warn`, Start trả 409.

Skill tùy chọn dùng chung: `debugging-and-error-recovery` (bug-triage), `documentation-and-adrs` (documentation), `anthropics/knowledge-work-plugins@incident-response` (6K), `humanizer` (đã có). `task-handoff`, `artifact-management`, `progress-reporting` và `skill-validator` do orchestrator làm (mục 4.2, 5.6, 5.7), không cần skill.

Đã loại: `jwynia/agent-skills@requirements-analysis` (187 sao, không có giấy phép), các skill Playwright E2E và deployment-rollback (dưới 3K lượt cài, có cái chỉ vài chục).

Lưu ý:
- Skill plugin (`superpowers:*`, `ponytail*`) chỉ chạy trong Claude. Vai trò giao cho agy hoặc codex phải dùng `SKILL.md` nằm trong repo.
- Mỗi CLI nạp skill theo cách riêng; T0 kiểm chứng cách nạp.
- Cài theo rule repo: vào `.claude/skills/` (không `-g`), ghim commit trong `../docs/skills/web-skills-sources.json`, mỗi skill có một doc trong `../docs/skills/shared/`. Phải đọc hết từng `SKILL.md` trước khi cài, vì nội dung này được nạp thẳng vào prompt của agent.

Tab Vai trò cho đổi CLI, model, effort, skill của từng vai trò; cảnh báo (không chặn) khi developer và qa-engineer cùng CLI. Cổng người không gán CLI được.

### 5.5 Workflow

| Workflow | Stage |
|---|---|
| `full-sdlc` | requirements → planning → architecture → design lifecycle (khi `requires_ui`) → duyệt → implementation → verification ⇄ implementation (≤ 3) → security → git → final-review → duyệt deploy (khi production) → deployment (khi `release.requested`) |
| `frontend-feature` | requirements → planning → design lifecycle (bắt buộc) → duyệt → implementation → verification → git → final-review |
| `backend-feature` | requirements → planning → architecture → duyệt → implementation → verification → security → git → final-review |
| `bugfix` | requirements (`bug-triage`) → planning → duyệt → implementation → verification → git → final-review |
| `hotfix` | planning → duyệt → implementation → verification → git → final-review → duyệt deploy → deployment |

Ngữ nghĩa phải định nghĩa rõ (spec §11): stage bị bỏ do `when` tính là đạt; `on_failure` + `max_fix_cycles` là giới hạn cứng; mỗi workflow có `version`, run ghi version đã dùng.

### 5.6 Realtime

Adapter đọc stdout/stderr, exit, heartbeat và stream-json nếu CLI có; **không đoán bước nội bộ từ text tự do**. Ghi event chuẩn hóa (`type, taskId, runId, agent, stage, status, message, sequence`) rồi mới `pg_notify` (chỉ id). Loại event: `plan.created`, `plan.approved`, `task.queued`, `task.started`, `agent.started`, `agent.progress`, `agent.completed`, `agent.failed`, `handoff.created`, `handoff.accepted`, `test.failed`, `approval.requested`, `deploy.started`, `deploy.completed`, `task.completed`, thêm `cli.checked`, `skill.loaded`. SSE: replay theo `Last-Event-ID`, heartbeat, nối lại, thứ tự theo id, client bỏ trùng, kiểm quyền theo dự án. Mất heartbeat quá hạn → run `orphaned`, reaper đối chiếu PID và job queue rồi kill cây tiến trình.

### 5.7 Skill, rule, Design Lifecycle

- **Skill Registry:** quét `config/skills/registry.yaml`, ánh xạ skill ID logic sang đường dẫn thật cho từng CLI, lưu version, sha256, input/output, phụ thuộc, quyền. Cách nạp skill riêng từng CLI (Claude: skill dir/`--agent`; Codex, agy: chốt ở T0); không giả định chung một định dạng.
- **Policy Resolver:** ghép rule `global → project → role → task` theo thứ tự cố định, ghi version + sha256 đã nạp vào `policy_snapshot` của run.
- **Skill Validator:** trước mỗi agent run kiểm skill tồn tại, sha256 khớp, hợp CLI, đủ phụ thuộc và input; thiếu → task `BLOCKED` kèm lý do.
- **Design Lifecycle** (khi `requires_ui`): ux-researcher (Claude) → ui-designer (agy) → design-system-engineer (agy) → design-validator (Codex) → **người duyệt design** (approval scope `design`, giữ digest) → implementation → verification. Task backend bỏ qua.

### 5.8 Kiểm CLI

| Mục | Cách làm | Tốn quota |
|---|---|---|
| Có binary | `where` trong PATH của worker; agy thêm `%LOCALAPPDATA%\agy\bin` | Không |
| Phiên bản | `<cli> --version`, so bản đã ghim sau T0; lệch → `warn` | Không |
| Đăng nhập | Lệnh trạng thái từng CLI (chốt ở T0); không có thì ghi "không kiểm được" | Không |
| Năng lực | headless, stream-json, resume, nạp skill: lấy từ kết quả T0 theo version | Không |
| Chạy thử | Prompt "trả về OK" trong thư mục tạm, timeout 60 s | Có, chỉ khi bấm |

Chạy trong worker qua `ai-office-clone-cli-check` để dùng đúng env của run thật. Start/Retry/Resume tự kiểm nhanh các CLI trong snapshot; `fail` → 409 kèm lý do. Header Mission Control hiện trạng thái CLI và worker.

## 6. API (admin-only, kiểm quyền trong từng route)

| Method + path | Việc | Lỗi |
|---|---|---|
| `GET/POST /api/ai-office-clone/projects`, `PATCH /projects/:id` | Dự án, giới hạn đồng thời, cấu hình deploy | 400, 409 |
| `POST /api/ai-office-clone/requests` | Intake web → DRAFT, xếp requirements/planning | 400 |
| `GET /requests`, `/requests/:id`, `/plans/:id` | Danh sách, chi tiết, artifact plan | 404 |
| `POST /plans/:id/approve` | Body `{ planVersion, digest, taskIds[] }` | 409 digest lệch/sai state |
| `POST /designs/:id/approve` | Duyệt design theo digest | 409 |
| `POST /tasks/:id/start` | Kiểm phụ thuộc, quyền, sức chứa, CLI, skill → QUEUED | 409 kèm lý do |
| `POST /tasks/:id/pause`, `/resume`, `/cancel` | Tác động lên cây tiến trình thật | 409 |
| `POST /task-runs/:id/retry` | Run mới, tối đa 3 vòng sửa | 409 |
| `POST /tasks/:id/push/approve` | Duyệt push nhánh feature | 409 nhánh bảo vệ |
| `POST /releases`, `/releases/:id/approve`, `/releases/:id/approve-production`, `/releases/:id/rollback` | Release và deploy | 409 đã deploy / thiếu duyệt |
| `GET /events?project=&task=` | SSE, replay `Last-Event-ID` | 401/403 |
| `GET/PUT /roles` | `agent_profiles`, body `{ version, profiles[] }` | 400 CLI lạ, 409 version |
| `GET /clis`, `POST /clis/:cli/check` | `{ kind: "quick" \| "smoke" }` | 400, 409 đang kiểm |
| `GET /skills`, `POST /skills/rescan` | Registry + kết quả validate | |
| `GET /rules`, `GET /workflows` | Xem rule, workflow đã nạp (sửa qua file trong git) | |
| `GET /audit` | Audit log có lọc | |

Mỗi chuyển state là transaction `UPDATE ... WHERE id = $1 AND version = $2`, ghi event + audit, rồi `pg_notify` (scope `ai_office_clone`).

### 6.1 An toàn khi chạy CLI

Spawn bằng đường dẫn tuyệt đối + mảng argv, không qua shell, **không nội suy tin nhắn người dùng vào lệnh** (prompt truyền qua stdin hoặc file). `cwd` = worktree, env tối thiểu (không `.env`, SSH key, token Telegram, credential provider), timeout từng stage, kill cây tiến trình. Quyền fs/git/network/deploy chặn ở backend theo `permissions` của profile; skill và prompt không phải ranh giới bảo mật. Log được che secret trước khi lưu và trước khi gửi Telegram. Phân biệt lỗi CLI tạm thời, test fail và chặn do duyệt; không retry vô hạn; kiểm `delegate-quota` trước Start.

## 7. UI Mission Control (spec §7)

- **Header:** chọn dự án, sức khỏe worker, trạng thái đăng nhập/năng lực CLI, thông báo.
- **Chỉ số:** agent sẵn sàng, job đang chạy, task chờ, task bị chặn.
- **Giữa:** React Flow, node agent + node stage, edge handoff. **Phải:** board task (planned, approved, running, blocked, done), lọc, chọn task. **Dưới:** drawer terminal, event, skill đang chạy, test output, artifact, lịch sử duyệt.
- **Chi tiết task:** plan version, acceptance criteria, phụ thuộc, nhánh, worktree, lịch sử attempt, nút approve/start/pause/resume/cancel/retry (server kiểm quyền).
- **Animation:** node `running` có viền sáng chạy; `idle` mờ; `completed` xanh tĩnh; `failed` đỏ; `blocked` vàng. Edge `transferring` dải sáng chạy từ nguồn tới đích, bắt đầu ở `handoff.created`, chuyển khi stage đích `agent.started`; `completed` đường tĩnh; `failed` đỏ. Stage đang chạy hiện CLI, vai trò, thời gian, skill (chỉ khi biết chắc), log mới nhất. Không dùng animation để giả tiến độ.
- **A11y:** `prefers-reduced-motion`, trạng thái có icon + chữ, điều hướng bàn phím, đủ tương phản.
- **Hiệu năng:** không render lại cả graph mỗi dòng log; gom cập nhật theo khung hình; ảo hóa log và danh sách task.
- Thiết kế theo `design-system.md` (D16), không lấy style của AI Office.

## 8. Telegram (spec §8)

| Lệnh | Việc |
|---|---|
| `/projects`, `/plans`, `/plan TASK-n` | Liệt kê dự án, plan; xem plan và version |
| `/new <dự án> <yêu cầu>` | Intake, tạo request `source=telegram` |
| `/approve TASK-n`, `/start TASK-n` | Gửi tóm tắt + nút xác nhận; callback mang nonce một lần |
| `/status`, `/logs TASK-n` | Stage, vai trò, sức khỏe; log gần nhất đã che secret, có giới hạn độ dài |
| `/pause`, `/cancel TASK-n` | Như API |
| `/deploy TASK-n` | Mở luồng release; production vẫn cần duyệt riêng |

Long polling trong worker (không mở webhook ra ngoài). Allowlist user ID, mọi lệnh ghi audit, callback chống replay qua `ai_office_clone_telegram_callbacks`. Token bot ở env của worker, không bao giờ vào plan, skill, prompt hay log. Cùng state với web, không có hàng đợi riêng. Closure báo kết quả qua Telegram. Tắt bằng `AI_OFFICE_CLONE_TELEGRAM_DISABLED=1` (mặc định).

## 9. Các task triển khai

```mermaid
flowchart LR
  subgraph M1[M1 Core]
    T0[T0 Spike CLI + delegate]
    T1[T1 Menu + trang trống]
    T2[T2 Schema + state machine]
    T3[T3 API + SSE replay + worker giả]
  end
  subgraph M2[M2 Planning + Telegram]
    T4[T4 Tab CLI]
    T5[T5 Dự án + Vai trò]
    T6[T6 Requirements/plan/kiến trúc + duyệt + Start]
    T7[T7 Telegram]
  end
  subgraph M3[M3 Multi-CLI]
    T8[T8 Worktree + implement/verify/git + handoff + pause/cancel]
  end
  subgraph M4[M4 Mission Control]
    T9[T9 Mission Control]
  end
  subgraph M5[M5 Skill + design]
    T10[T10 Skill Registry/Validator + Policy]
    T11[T11 Workflow + Design Lifecycle]
  end
  subgraph M6[M6 Hardening]
    T12[T12 Push + release + deploy]
    T13[T13 Backup, retention, audit, E2E]
  end
  T1 --> T2 --> T3
  T0 --> T4
  T3 --> T4 --> T6
  T3 --> T5 --> T6
  T6 --> T7
  T6 --> T8
  T3 --> T9
  T8 --> T10 --> T11
  T8 --> T12 --> T13
  T11 --> T13
```

Mỗi task duyệt và start riêng, review diff trước task sau. Ước lượng là khối lượng một người.

### M1 — Core platform

**T0 — Spike CLI và delegate skills (1 ngày, không đụng app).** Chạy `claude`, `agy`, `codex` mỗi cái một prompt nhỏ headless trong thư mục tạm: mẫu stream-json, exit code khi thành công/lỗi/timeout/hết quota, lệnh kiểm đăng nhập, resume, cách nạp skill và rule, cờ chọn model và effort (kiểm mọi model ở bảng model mục 5.4 chạy được). Đọc `agy-delegate`, `codex-delegate`, `delegate-quota` (argv, bắt lỗi, định dạng kết quả); kiểm nguồn gốc `amElnagdy/delegate-skills` trong `../docs/skills/web-skills-sources.json` trước khi dùng gì từ đó. Ra `docs/plans/ai-office-clone-cli-spike.md` + fixture trong `adapters/fixtures/`.
**Xong khi:** biết chắc argv, schema event, cách nhận thất bại, có/không resume và cách nạp skill của cả ba CLI theo version đã ghim.

**T1 — Menu và trang trống (0,5 ngày).** `nav.ts`, `i18n.ts`, `ADMIN_ROUTES`, `ai-office-clone/page.tsx` kiểm admin như `knowledge-graph/page.tsx`, trạng thái rỗng.
**Xong khi:** admin thấy menu, user thường 404, không import code AI Office, `git diff` không đụng file AI Office, `TOGGLEABLE` không có slug mới.

**T2 — Schema, state machine, event store (2–3 ngày).** Bảng lõi mục 5.3 (projects, requests, plans, tasks, dependencies, task_runs, agent_runs, events, handoffs, approvals, artifacts, audit_logs), `state-machine.ts` + `release-state-machine.ts` có test cho mọi chuyển hợp lệ/không hợp lệ, `events.ts`, `audit.ts`, `repository.ts`, `service.ts`.
**Xong khi (spec M1):** bấm Start hai lần chỉ tạo một run; duyệt digest cũ trả 409; plan mới vô hiệu approval cũ; phụ thuộc vòng bị từ chối.

**T3 — API + SSE replay + worker giả (2 ngày).** Route lõi mục 6, queue trong registry, `worker/ai-office-clone-main.ts` chạy adapter `fake`, heartbeat, reaper.
**Xong khi (spec M1):** job giả ghi đủ event; restart web/worker không mất state; SSE nối lại với `Last-Event-ID` nhận đủ event bị lỡ.

### M2 — Planning và Telegram

**T4 — Tab CLI (1 ngày, sau T0, T3).** `ai_office_clone_cli_checks`, `cli-health.ts`, `healthCheck()` ba adapter, job kiểm, `settings/clis`, header hiện trạng thái.
**Xong khi:** đổi tên binary hoặc đăng xuất thì thẻ báo `fail` đúng lý do; "Chạy thử" không chạy khi chưa bấm.

**T5 — Dự án và Vai trò (1,5 ngày, sau T3).** `settings/projects` (repo root, nhánh bảo vệ, giới hạn đồng thời), `agent_profiles` seed từ `config/agents/profiles.yaml` theo mục 5.4, `settings/roles` với `role-assignment-table.tsx`, snapshot lúc Start.
**Xong khi:** lưu hai tab cùng lúc → tab sau 409; đổi profile không đổi run đang chạy; cảnh báo trùng CLI hiện đúng.

**T6 — Requirements, planning, kiến trúc, duyệt, Start (3 ngày, sau T4, T5).** Adapter cho ba stage đầu bằng CLI được gán, ghi artifact nguyên tử, plan version + digest, tách `tasks.json` thành task + phụ thuộc, tab Công việc: form intake, xem plan/artifact, chọn task để duyệt, nút Start (kiểm phụ thuộc, sức chứa, CLI).
**Xong khi (spec M2):** nhiều plan nằm chờ; không worker code nào chạy khi task chưa Start; task có phụ thuộc chưa xong bị `BLOCKED`.

**T7 — Telegram (2 ngày, sau T6; cần người dùng bật, D12).** `telegram/` theo mục 8, allowlist, nonce callback, audit, che log, tab `settings/telegram` hiện trạng thái kết nối (không hiện token).
**Xong khi:** user ngoài allowlist bị từ chối và ghi audit; bấm lại callback cũ không có tác dụng; duyệt qua Telegram và web cho cùng một state.

### M3 — Multi-CLI và handoff

**T8 — Worktree, implement, verify, git, handoff, pause/cancel (4–5 ngày, sau T6).** `worktrees.ts`, `process.ts` (spawn argv, `taskkill /T /F`), adapter agy/codex/claude cho implementation, verification, security, git, final-review theo snapshot; task contract + handoff contract (Zod), orchestrator tự kiểm checks; vòng sửa ≤ 3 với bug report; commit nhánh `ai-office-clone/<key>`; pause/resume theo kết quả T0 (D4).
**Xong khi (spec M3):** một task thật đi Claude → agy → Codex → Claude đủ artifact và handoff truy vết được; test fail không tự qua bước; cancel giết hết tiến trình con (có test).

### M4 — Mission Control

**T9 — Mission Control (3–4 ngày, sau T3, nên sau T8 để có event thật).** Toàn bộ mục 7 và component ở mục 4.1.
**Xong khi (spec M4):** viền node theo đúng `agent.started`/`agent.completed`; edge chỉ chạy khi handoff được xác nhận; reload hoặc mất mạng rồi nối lại dựng đúng trạng thái; reduced-motion tắt animation nhưng vẫn rõ trạng thái.

### M5 — Vai trò, skill, design

**T10 — Skill Registry, Validator, Policy Resolver (2–3 ngày, sau T8).** `config/skills/registry.yaml`, `config/rules/*.md`, `skills.ts`, `policy.ts`, tab Skill và Rule, `skill-execution-panel.tsx`, snapshot policy vào run. Bước đầu: người dùng duyệt danh sách "Cần cài" ở mục 5.4, rồi đọc nội dung, cài, ghim commit từng skill.
**Xong khi (spec M5):** skill đúng vai trò được nạp (kiểm trong log CLI); skill thiếu hoặc không hợp CLI chặn run với lý do rõ.

**T11 — Workflow và Design Lifecycle (2–3 ngày, sau T10).** Năm workflow YAML (mục 5.5), `workflows.ts` (stage điều kiện, bỏ qua = đạt, version), chọn workflow lúc intake, chuỗi design và duyệt design.
**Xong khi (spec M5):** task UI phải qua duyệt design khi được cấu hình; task backend bỏ qua design mà vẫn hoàn thành; workflow sai schema bị từ chối lúc nạp.

### M6 — Hardening và phát hành

**T12 — Push, release, deploy (3 ngày, sau T8).** `git-policy.ts` (push nhánh feature sau duyệt, từ chối nhánh bảo vệ, idempotency), release state machine, `deploy.ts` chạy argv từ cấu hình dự án sau duyệt, duyệt production riêng, rollback, `deployment-report.md`, tab Phát hành.
**Xong khi (spec M6):** deploy production thiếu duyệt bị 409; retry không deploy lại release đã `DEPLOYED`; push lên `main` luôn bị chặn.

**T13 — Backup, retention, giám sát, audit, E2E (2–3 ngày, sau T11, T12).** Script backup PostgreSQL (các bảng `ai_office_clone_*`) + thư mục artifact, có hướng dẫn restore thử; dọn log/run cũ theo hạn giữ; trang audit; E2E cho luồng chính với adapter `fake`; review bảo mật toàn module.
**Xong khi (spec M6):** restore thử từ backup chạy được; test fail không thể âm thầm qua bước (E2E); audit có mọi duyệt, Start, push, deploy.

T0 ‖ T1 song song được. T4 ‖ T5 (chỉ chung `schema.prisma`: làm lần lượt hoặc gộp migration). T9 song song T6–T8 nếu không sửa chung file. T10 ‖ T12.

Kiểm tra mỗi task: test của file đã sửa + `npm run typecheck`; trước khi bàn giao chạy `npm run lint`, `npm test`, `npm run build` (Node 22) và `./tools/graphify.ps1 update .`.

Tổng ước lượng: khoảng 30–38 ngày công.

## 10. Rủi ro

| Rủi ro | Giảm thiểu |
|---|---|
| `i18n.ts` đang có thay đổi chưa commit | Commit baseline trước T1 |
| Tên "Clone" dễ hiểu nhầm | Đổi ở D7, ảnh hưởng 3 file |
| Schema stream-json đổi theo bản CLI | Ghim bản đã spike; adapter kiểm `--version`, lệch thì từ chối chạy |
| CLI không resume được | Pause ghi đúng là dừng + chạy lại stage (D4) |
| Hết quota/phiên giữa run | `error_kind`, không retry vô hạn, kiểm `delegate-quota` trước Start |
| Tiến trình mồ côi trên Windows | PID + heartbeat, reaper kill cây tiến trình |
| Agent chạm file ngoài worktree hoặc đọc secret | cwd = worktree, env tối thiểu, sandbox CLI, quyền ở backend; vẫn không phải ranh giới tuyệt đối (D1) |
| Hai poller dùng chung token Telegram làm mất update | Bot riêng cho app (D12) |
| Deploy chạy nhầm môi trường | Lệnh deploy khai báo sẵn từng môi trường, duyệt production riêng, idempotency key, rollback bắt buộc |
| Ba CLI tranh CPU/RAM với web + worker Studio | Giới hạn đồng thời (D3) |
| Phạm vi lớn (14 task) | Làm theo milestone; mỗi milestone dùng được độc lập, dừng sau milestone nào cũng có giá trị |
