# Kiến trúc personal-workspace

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

## Hiện trạng ngắn

- `personal-workspace/app/` là một ứng dụng Next.js 16 (App Router, React 19), dùng PostgreSQL 17 qua Prisma 7.10.1 và Better Auth 1.7.18 **[Code]** (`app/package.json`, `app/prisma/schema.prisma`).
- Ngoài web server còn **hai tiến trình worker** chạy riêng: `worker/main.ts` cho YouTube Studio và `worker/prompts-main.ts` cho việc crawl prompt **[Code]**. Cả hai lấy việc từ bảng trong Postgres, không có message broker.
- Một số phần gọi ra **Python** (Muse bridge cho Studio, bộ crawler cho prompt) qua tiến trình con **[Code]** (biến `MUSE_PYTHON_BIN`, `PROMPT_CRAWLER_PYTHON` trong code).
- Chạy local trên Windows bằng `personal-workspace/dev-local.bat`. Có `Dockerfile` và `docker-compose.yml` nhưng compose chưa chạy worker **[Code]**.
- Khảo sát dựa trên working tree ngày 2026-11-14, gồm 19 file đang sửa chưa commit (SSE, demo render, `auth.ts`…). Phần nào chỉ có trong working tree thì có thể còn đổi **[Suy luận]**.

## Thuật ngữ

| Từ | Nghĩa trong repo này |
|---|---|
| App Router | Cách Next.js tổ chức route theo thư mục trong `src/app/`. Mỗi `page.tsx` là một trang, mỗi `route.ts` là một API endpoint. |
| Route group | Thư mục có ngoặc tròn như `(app)`, `(auth)`: chỉ để gom layout, không thành một đoạn URL. |
| Server Component | Component React chạy trên server, đọc DB trực tiếp, không gửi JS của nó xuống trình duyệt. Mặc định trong App Router. |
| Server Action | Hàm có `"use server"`, client gọi như gọi hàm; Next biến nó thành một POST tới server. |
| Proxy | `src/proxy.ts`, tên mới của middleware trong Next 16: chạy trước mọi request khớp `matcher`. |
| Worker | Tiến trình Node chạy vòng lặp, lấy job từ bảng Postgres và xử lý. |
| Lane | "Làn" của worker Studio: `main`, `login`, `render`. Mỗi làn xử lý tuần tự một job một lúc. |
| Module | Một khu chức năng có slug trong `src/lib/nav.ts` (roadmap, tasks, youtube, resources…), được bật/tắt theo người dùng. |

## Sơ đồ thành phần

Sơ đồ HTML (archify): [container](diagrams/arch-container.html).

```mermaid
flowchart LR
  B[Trình duyệt] -->|HTTP, cookie phiên| P[proxy.ts<br/>chỉ kiểm cookie]
  P --> W[Next.js web<br/>pages, server actions, route handlers]
  W -->|Prisma| DB[(PostgreSQL 17)]
  W -->|SSE| B
  DB -->|LISTEN/NOTIFY| W
  WS[worker/main.ts<br/>Studio: main, login, render] -->|claim job FOR UPDATE SKIP LOCKED| DB
  WP[worker/prompts-main.ts<br/>crawl, import] -->|claim work item, lease| DB
  WP -->|pg_notify| DB
  WS -->|spawn| PY1[Python Muse bridge]
  WP -->|spawn| PY2[Python crawlers]
  WS --> FS[(STUDIO_STORAGE_DIR<br/>ảnh, clip, demo)]
  WP --> FS2[(PROMPT_MEDIA_ROOT<br/>media prompt)]
  W --> FS
  W --> FS2
  WS -->|HTTPS| AI[Nhà cung cấp AI<br/>OpenAI-compatible]
```

Sơ đồ vẽ theo code **[Code]**: `worker/main.ts` (`runLane`, `claimJob`), `src/modules/realtime/event-hub.ts` (`LISTEN`), `postgres-notifier.ts` (`pg_notify`), `src/modules/studio/storage.ts`, `src/modules/prompts/media/storage.ts`. Mermaid chỉ kiểm bằng mắt, chưa render.

## Các lớp trong code

| Lớp | Thư mục | Vai trò | Ví dụ |
|---|---|---|---|
| Route và UI | `app/src/app/` | Trang, layout, route handler. Trang là Server Component, đọc dữ liệu qua module. | `src/app/(app)/tasks/page.tsx`, `src/app/api/tasks/route.ts` |
| Component | `app/src/components/` | UI theo khu (`studio/`, `prompts/`, `tasks/`…) và `ui/` (shadcn). Một số file `actions.ts` server action nằm ở đây. | `components/prompts/crawl/crawl-actions.ts` |
| Module nghiệp vụ | `app/src/modules/<tên>/` | Kiểm quyền, validate, gọi DB, trả kết quả có mã lỗi. | `modules/tasks/service.ts`, `modules/studio/video-actions.ts` |
| Hạ tầng | `app/src/server/` | Prisma client (`db.ts`), Better Auth (`auth.ts`), phiên (`session.ts`), knowledge graph. | `server/session.ts` `getSessionUser` |
| Thư viện chung | `app/src/lib/` | `nav.ts`, `i18n.ts`, `utils.ts` (`cn`). | `lib/nav.ts` `navItems` |
| Worker | `app/worker/` | Hai tiến trình nền. | `worker/main.ts` `runLane` |
| Schema | `app/prisma/` | `schema.prisma` (38 model), 18 migration, `seed.ts`. | xem [data-architecture.md](data-architecture.md) |

Quy tắc phân lớp được ghi ở `personal-workspace/AGENTS.md` dòng 51: module nghiệp vụ trong `src/modules/<name>/`, hạ tầng trong `src/server/`, import thẳng từng file, không barrel **[Tài liệu]**. Code lệch rule ở ba chỗ: `modules/prompts/{import,media,scheduler}/index.ts` là barrel **[Code]**. Xem [design-patterns.md](design-patterns.md#code-smell).

Ví dụ một lần gọi đi qua các lớp, rút từ `src/app/api/tasks/route.ts` **[Code]**:

```ts
// src/app/api/tasks/route.ts: route chỉ nối vào lớp HTTP của module
export const GET = listHttp
export const POST = createHttp
// modules/tasks/http.ts  → parse query/body, map mã lỗi sang HTTP
// modules/tasks/service.ts → getTasksUser() rồi validate bằng zod
// modules/tasks/repository.ts → Prisma + transaction
```

## Các module chức năng

| Module (slug) | Code chính | Ai dùng được | Xử lý nền |
|---|---|---|---|
| Today (`""`) | `modules/today/` | Mọi người dùng (ALWAYS_ON) | Không |
| Settings (`settings`) | `modules/account/`, `modules/api-keys/` | Mọi người dùng | Không |
| Roadmap (`roadmap`) | `modules/roadmap/` (dữ liệu tĩnh trong `data/`) | Admin bật cho từng user | Không |
| Tasks (`tasks`) | `modules/tasks/` | Admin bật | Không |
| YouTube Studio (`youtube`) | `modules/studio/` | Admin bật | `worker/main.ts` |
| Resources (`resources`) | `modules/prompts/` | Admin bật | `worker/prompts-main.ts` |
| User management, Knowledge graph, AI Office | `modules/access/`, `server/knowledge-graph.ts`, `components/ai-office-flow.tsx` | Chỉ admin (ADMIN_ROUTES) | Không |

Nguồn: `src/lib/nav.ts`, `src/modules/access/modules.ts`, `can-access.ts` **[Code]**. Chi tiết quyền ở [security.md](security.md#phân-quyền).

Lúc khảo sát, `personal-workspace/AGENTS.md` dòng 12 ghi "Three modules (YouTube, AI Engineer, AI Studio)" **[Tài liệu]**, không khớp danh sách trên **[Code]**. Đã sửa ngày 2026-11-14: dòng đó nay trỏ tới `nav.ts` và `TOGGLEABLE`. Xem [optimization.md](../optimization.md#nhóm-1-agents-claude-memory-context-readme).

## Tiến trình chạy

| Tiến trình | Lệnh | Khi nào chạy | Ghi chú |
|---|---|---|---|
| Web | `npm run dev` (dev-local dùng `-p 3010 -H 0.0.0.0`) | Luôn | `-H 0.0.0.0` chỉ có trong working tree **[Code]** |
| Worker Studio | `npm run worker` | `dev-local.bat` khởi động cùng web | 3 làn chạy song song trong một tiến trình, mỗi làn 1 job **[Code]** `worker/main.ts` `runLane` |
| Worker prompt | `npm run worker:prompts` | `dev-local.bat` dòng 36–39, trừ khi `PROMPT_WORKER_DISABLED=1` | Chạy với `--conditions=react-server` **[Code]** |
| Migration | `npm run db:deploy` | `dev-local.bat` chạy trước web | Không dùng `migrate dev` **[Code]** |

Docker: `docker-compose.yml` có `db` (postgres:17) và `web`; không có worker, không có Python **[Code]**. `design-architecture.md` mục 8 mô tả bản deploy đầy đủ là kế hoạch **[Tài liệu]**. Xem [system-design.md](system-design.md#triển-khai).

## Ranh giới tin cậy

- Proxy chỉ kiểm xem có cookie phiên hay không, không kiểm phiên hợp lệ **[Code]** (`src/proxy.ts`, `getSessionCookie`). Kiểm thật nằm ở page và action qua `getSessionUser`/`requireUser`.
- Route `/api/*` không đi qua proxy (matcher loại `api`) **[Code]**, nên từng route phải tự kiểm. Bảng kiểm ở [api-contracts.md](api-contracts.md#danh-mục-route-handler).
- Worker tin dữ liệu trong DB và gọi Python với đường dẫn từ biến môi trường **[Code]**.

## Đổi X thì đọc Y

| Muốn đổi | Đọc trước | Kiểm bằng |
|---|---|---|
| Thêm trang trong một module | `src/app/(app)/<module>/`, `src/lib/nav.ts`, `modules/access/can-access.ts` | `npm run typecheck`, mở trang khi chưa được cấp module |
| Thêm/đổi bảng | `prisma/schema.prisma`, migration gần nhất, [data-architecture.md](data-architecture.md) | `npm run db:migrate -- --name <tên>` trên DB dev, test integration |
| Đổi quyền truy cập | `modules/access/`, `server/session.ts`, [security.md](security.md) | `modules/access/*.test.ts` |
| Thêm loại job Studio | `modules/studio/jobs.ts` (`JobType`, `LANE_OF`), `worker/main.ts` handler | `jobs.integration.test.ts`, `worker-job-handling.test.ts` |
| Đổi luồng crawl | `modules/prompts/jobs/` (`queue.ts`, `runner.ts`), `scheduler/`, `docs/prompt-crawl/prompt-crawl-runbook.md` | `prompts/jobs/*.test.ts`, `tests/prompts-acceptance/` |
| Đổi realtime (SSE) | `modules/realtime/`, route `api/resources/crawling-data/jobs/[id]/events` | `sse-stream.test.ts`, `crawl-realtime.integration.test.ts` |
| Đổi API Tasks | `modules/tasks/http.ts`, `validation.ts`, `tools/delegate-tasks.mjs` (người gọi bên ngoài), [api-contracts.md](api-contracts.md#api-tasks) | `tasks-full-integration.test.ts`, `review-flow.test.ts` |
| Đổi giao diện chung | `src/app/globals.css`, `src/components/ui/`, [design-system.md](design-system.md) | xem bằng mắt cả sáng và tối |
| Đổi key AI | `modules/api-keys/`, `modules/studio/ai-settings*.ts` | `api-keys.integration.test.ts`, `no-key-leak.test.ts` |
| Đổi cách deploy | `Dockerfile`, `docker-compose.yml`, `dev-local.bat`, [system-design.md](system-design.md) | `docker compose up` trên máy local |

## Khoảng trống và đề xuất

- Compose chưa có worker và Python, nên `docker compose up` chỉ chạy được phần web **[Code]**. **[Đề xuất]** thêm service worker khi bắt đầu deploy, xem [system-design.md](system-design.md#triển-khai).
- Không có tài liệu kiến trúc tổng hợp cho cả ba tiến trình trong repo trước bộ này; `context.md` mô tả Muse là "driver Playwright", trong khi code đã dùng `muse/python-bridge.ts` **[Code]** **[Tài liệu]**.
- Lý do chọn worker qua bảng Postgres thay vì hàng đợi riêng: chưa có tài liệu ghi nhận. Xem [architecture-decisions.md](architecture-decisions.md).

## Bài học và câu hỏi tự kiểm tra

Bài học: app này là một "monolith có worker". Web, worker và Python dùng chung một Postgres làm nơi chứa dữ liệu, hàng đợi và kênh báo tin (NOTIFY). Ít thành phần để vận hành, đổi lại Postgres thành điểm hỏng duy nhất.

1. Vì sao route `/api/tasks` không được proxy bảo vệ, và chỗ nào kiểm phiên cho nó?
2. Nếu tắt `worker/main.ts`, người dùng thấy gì khi bấm tạo video?
3. Làn `render` tách khỏi `main` để tránh chuyện gì?
4. Thêm module mới thì phải sửa ít nhất những file nào để nó hiện trong menu và bị chặn đúng?
