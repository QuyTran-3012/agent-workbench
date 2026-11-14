# Thiết kế hệ thống

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

> Mô tả hệ thống như nó chạy hôm nay trên máy của người dùng. Chưa có hạ tầng production **[Tài liệu]** (`personal-workspace/context.md`). Không đo gì, mọi số hiệu năng dưới đây là kế hoạch.

## Hiện trạng ngắn

- Ba tiến trình Node: web Next.js, worker Studio (`worker/main.ts`, ba làn `main`/`login`/`render`), worker crawl prompt (`worker/prompts-main.ts`). Tất cả nói chuyện qua một PostgreSQL 17 **[Code]**.
- PostgreSQL vừa là DB, vừa là hàng đợi (`FOR UPDATE SKIP LOCKED`, lease), vừa là kênh sự kiện (`pg_notify`/`LISTEN`) **[Code]**.
- Worker gọi Python (Muse CLI, crawler) qua tiến trình con, và Playwright điều khiển Chromium **[Code]**.
- File (ảnh, clip, video demo, media prompt) nằm trên đĩa ngoài git và ngoài DB **[Code]**.
- Chạy local bằng `dev-local.bat`. Docker Compose chỉ có web và db, không có worker. Không có CI/CD **[Code]**.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Container (C4) | Một thứ chạy riêng: tiến trình, DB, kho file. Không nhất thiết là Docker container. |
| Lease | Quyền giữ một job trong thời hạn; hết hạn mà không gia hạn thì người khác lấy lại. |
| Heartbeat | Tín hiệu định kỳ "tôi còn sống" để gia hạn lease. |
| Graceful shutdown | Khi nhận tín hiệu dừng: ngừng nhận việc mới, chờ việc đang làm, rồi thoát. |
| RPO / RTO | Mất tối đa bao nhiêu dữ liệu / mất bao lâu để chạy lại sau sự cố. |
| p95 | 95% request nhanh hơn số này. |

## Sơ đồ ngữ cảnh

Sơ đồ HTML (archify): [ngữ cảnh](diagrams/arch-context.html).

```mermaid
flowchart LR
  user[Người dùng<br/>trình duyệt, máy nhà hoặc LAN]
  agent[Agent<br/>delegate-tasks.mjs]
  pw[Personal Workspace]
  ai[Nhà cung cấp AI<br/>theo ApiProvider]
  muse[Muse web<br/>qua Chromium]
  sites[4 nguồn prompt<br/>trên web]
  modelapi[modelapi.vn<br/>demo AI Office]

  user -->|HTTP, cookie phiên| pw
  agent -->|REST /api/tasks, cookie phiên| pw
  pw -->|viết kịch bản| ai
  pw -->|đăng nhập, tạo clip| muse
  pw -->|crawl| sites
  pw -->|demo admin| modelapi
```

## Sơ đồ container

Sơ đồ HTML (archify): [container](diagrams/arch-container.html).

```mermaid
flowchart TB
  browser[Trình duyệt]
  subgraph host[Máy Windows của người dùng]
    web[Next.js web<br/>Node 22, cổng 3010 dev / 3000]
    sw[Worker Studio<br/>làn main, login, render]
    pwk[Worker prompt<br/>concurrency 1-4]
    py[Python 3.12<br/>Muse CLI, crawler]
    chrome[Chromium<br/>Playwright]
    db[(PostgreSQL 17<br/>dữ liệu, hàng đợi, NOTIFY)]
    files[(Đĩa ngoài git<br/>STUDIO_STORAGE_DIR, media prompt)]
  end
  ext[AI provider, Muse, nguồn prompt]

  browser -->|HTTP, SSE| web
  web -->|Prisma| db
  web -->|đọc file, Range| files
  web -->|LISTEN| db
  sw -->|claim job SKIP LOCKED| db
  pwk -->|claim run, lease| db
  pwk -->|pg_notify| db
  sw -->|spawn| py
  pwk -->|spawn| py
  py --> chrome
  chrome --> ext
  sw -->|HTTP| ext
  sw --> files
  pwk --> files
```

Bằng chứng: `worker/main.ts`, `worker/prompts-main.ts`, `modules/studio/jobs.ts:10` (`JobLane = "main" | "login" | "render"`), `modules/realtime/`, `modules/studio/muse/python-bridge.ts` **[Code]**. Việc worker Studio gọi AI trực tiếp hay qua Python cho từng loại job **[Suy luận]** từ tên module (`studio/ai-client.ts`).

## Độ tin cậy

| Cơ chế | Ở đâu | Chống lại |
|---|---|---|
| Thu hồi job mồ côi lúc khởi động và mỗi 60 s (`requeueStale`) | `worker/main.ts:278,300` | Worker chết giữa job |
| Heartbeat gia hạn job | `worker/main.ts:156` | Job dài bị coi là chết nhầm |
| Graceful shutdown SIGINT/SIGTERM | `worker/main.ts:82-83`, `worker/prompts-main.ts:120-126` | Mất việc khi dừng |
| `FOR UPDATE SKIP LOCKED` | `studio/jobs.ts`, prompts scheduler | Hai worker lấy cùng job |
| Lease + fencing cho crawl run | `prompts/jobs/` | Worker cũ ghi đè sau khi mất lease |
| Advisory lock theo video | `studio/video-lock.ts` | Hai action sửa một video cùng lúc |
| Worker nghỉ 2 s khi vòng lặp lỗi | `worker/main.ts:262` | Vòng lặp lỗi đốt CPU |
| SSE heartbeat 15 s, `EventSource` tự nối lại | `realtime/sse-stream.ts` | Proxy cắt kết nối im lặng |

Tất cả **[Code]**. Điểm đơn lẻ: một PostgreSQL, một máy. DB dừng thì cả ba tiến trình dừng làm việc **[Suy luận]**.

## Quan sát (observability)

- Chỉ có `console.info/warn/error` với tiền tố `[worker]`, `[prompt-worker]` (8 file ngoài test dùng `console.error/warn`) **[Code]**.
- Không có thư viện log có cấu trúc, metrics hay tracing (không pino, winston, Sentry, OpenTelemetry) **[Code]**.
- Trạng thái nghiệp vụ nằm trong DB: `StudioJob.status/error`, `CrawlSourceRun`, sự kiện crawl; trang Resources hiển thị chúng. Đây là nguồn quan sát chính hiện nay **[Code]**.
- Log của `dev-local.bat` ghi chung một cửa sổ (`start /b`), không lưu file **[Code]**.

## Triển khai

| Cách | Chạy gì | Ghi chú |
|---|---|---|
| `dev-local.bat` | Bật service `postgresql-17`, `npm ci` nếu thiếu, generate, migrate, rồi `next dev` cổng 3010 + `npm run worker` + `npm run worker:prompts` (dòng 33-38) | Cách dùng hằng ngày **[Code]** |
| `docker compose up` (`app/`) | `db` (postgres:17, healthcheck, volume `db-data`) + `web` | **Không có service worker**, nên job Studio và crawl không chạy **[Code]** |
| `Dockerfile` | `node:22.23-slim`, `npm ci`, build với URL DB giả, `CMD npm run db:deploy && npm start` | Comment ghi worker prompt cần Node 22 gốc hoặc image riêng có Python 3.12 + Chromium **[Code]** |
| CI/CD | — | Stack ghi GitHub Actions + GHCR **[Tài liệu]** (`personal-workspace/AGENTS.md`), nhưng chưa có workflow **[Code]** |

Rủi ro **[Suy luận]**:

- Web chạy `db:deploy` mỗi lần khởi động: chạy nhiều bản web cùng lúc thì nhiều tiến trình cùng migrate. Prisma có khóa migrate, nhưng migration hỏng sẽ chặn web lên.
- Migration không có bước down; quay lui là viết migration mới hoặc khôi phục backup ([data-architecture.md](data-architecture.md#vòng-đời-dữ-liệu)).

## Hiệu năng

- Studio cập nhật bằng `router.refresh()` mỗi 2 s khi có job (`components/studio/job-status.tsx`): mỗi tab mở là một lần render server + truy vấn DB mỗi 2 s **[Code]** **[Suy luận]** về tải.
- Không có cache dữ liệu (`unstable_cache`, `"use cache"`) ([software-design.md](software-design.md#state-cache-và-làm-mới)) **[Code]**.
- Phân trang offset ở Tasks và danh sách prompt **[Code]**. Ổn ở quy mô một người.
- Video phục vụ bằng HTTP Range qua Node (`studio/range.ts`), không qua CDN **[Code]**.
- Một kết nối `LISTEN` dùng chung cho web (`realtime/event-hub.ts`) **[Suy luận]** từ tên file.

## Kịch bản sự cố

| Sự cố | Điều xảy ra | Phục hồi hiện có | Thiếu |
|---|---|---|---|
| Worker Studio chết giữa job | Job kẹt `running` | `requeueStale` khi worker lên lại | Không ai báo worker đã chết |
| PostgreSQL dừng | Web lỗi, worker lỗi vòng lặp và thử lại mỗi 2 s | Bật lại service | Không có cảnh báo |
| Kết nối `LISTEN` mất | SSE không nhận sự kiện mới | **[Chưa xác minh]** việc tự nối lại `LISTEN` | Kiểm và test nối lại |
| Đĩa đầy | Ghi clip/media lỗi, job `failed` | Không | Không theo dõi dung lượng |
| Phiên Muse hết hạn | Job `muse_clips` lỗi | Job `muse_login`/`muse_check` trên làn `login` | — |
| Nhà cung cấp AI lỗi hoặc hết quota | Job `ai_script` `failed` với mã lỗi | Người dùng chạy lại | Không retry có backoff **[Chưa xác minh]** |
| Chạy bằng Compose | Job nằm `queued` mãi | Không | Thêm service worker |

## Sao lưu và khôi phục

- `docs/prompt-crawl/prompt-crawl-runbook.md` mục 3 mô tả backup đồng mốc: dừng worker prompt, `pg_dump --format=custom` (snapshot `REPEATABLE READ`), chép thư mục media và manifest vào `D:\claude-storage-local\backups\prompts-<thời điểm>`. Secret (`app/.env`, profile đăng nhập) cất riêng **[Tài liệu]**.
- Runbook viết cho kho prompt. `pg_dump` toàn DB thì có cả dữ liệu Studio, nhưng **file Studio** (`STUDIO_STORAGE_DIR`) không nằm trong quy trình **[Suy luận]**.
- Không có lịch backup tự động, không thấy bằng chứng đã thử khôi phục **[Chưa xác minh]**.
- RPO hiện tại = thời gian từ lần backup tay gần nhất. RTO chưa đo.
- Mất khóa chủ (`API_SECRET_KEY`/`STUDIO_SECRET_KEY`) thì key AI trong backup không giải mã được ([security.md](security.md#secret-và-biến-môi-trường)).

## Kế hoạch đo

Đo trước khi tối ưu. Đề xuất theo thứ tự rẻ tới đắt **[Đề xuất]**:

| Câu hỏi | Đo gì | Cách đo rẻ nhất |
|---|---|---|
| Trang nào chậm? | Thời gian render server của `/youtube/videos/[id]`, `/tasks`, `/resources/...` | Log thời gian quanh truy vấn chính; `next build` xem kích thước route |
| Polling tốn bao nhiêu? | Số truy vấn/giây khi một video đang có job | `pg_stat_statements` trên DB local |
| Job chờ bao lâu? | `startedAt - createdAt` và `finishedAt - startedAt` theo `type` | SQL trên `studio_jobs` (cột đã có) |
| Crawl có ổn định? | Tỉ lệ `CrawlSourceRun` lỗi theo nguồn, số lần retry | SQL trên bảng crawl |
| Worker còn sống? | Thời điểm heartbeat cuối | Hiện heartbeat trên trang admin |
| Đĩa còn bao nhiêu? | Dung lượng `STUDIO_STORAGE_DIR`, thư mục media | Script đo khi khởi động worker |
| Khôi phục mất bao lâu? | RTO thật | Một lần thử restore vào DB tạm |

Ngưỡng hợp lý cho quy mô một người: trang chính dưới 1 s p95, job bắt đầu trong 5 s sau khi tạo **[Đề xuất]**, cần đo để xác nhận.

## Khoảng trống và đề xuất

| Ưu tiên | Việc | Lý do |
|---|---|---|
| P1 | Thêm worker vào Compose hoặc ghi rõ Compose chỉ cho web | Hiện Compose cho cảm giác chạy được cả app |
| P1 | Backup gồm file Studio, và thử restore một lần | Chưa có bằng chứng khôi phục được |
| P2 | Ghi log worker ra file, có thời gian | Điều tra sự cố sau khi cửa sổ đã đóng |
| P2 | Trang trạng thái worker (heartbeat cuối, job kẹt) | Biết worker chết mà không cần mở terminal |
| P3 | Chuyển Studio sang SSE | Bỏ polling 2 s |
| P3 | CI build image lên GHCR | Khi cần chạy ở máy khác |

## Bài học và câu hỏi tự kiểm tra

Bài học: dùng PostgreSQL cho DB, hàng đợi và sự kiện giữ hệ thống đơn giản ở quy mô một người, nhưng gom mọi điểm hỏng vào một chỗ. Muốn tin hệ thống thì phải biết khi nào nó dừng (quan sát) và chắc lấy lại được dữ liệu (thử restore).

1. Vì sao `FOR UPDATE SKIP LOCKED` cho phép nhiều worker chạy song song mà không lấy trùng job?
2. Chạy `docker compose up` rồi tạo video. Chuyện gì xảy ra, và vì sao?
3. RPO hiện tại của file clip Studio là bao nhiêu?
4. Bạn sẽ đo gì trước khi quyết định thêm Redis?
