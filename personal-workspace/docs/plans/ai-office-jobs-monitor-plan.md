# Plan: menu Jobs trong AI Office (job, batch, worker đang chạy và lịch sử)

Trạng thái: đề xuất 2026-11-22, chưa duyệt, chưa triển khai.

## Mục tiêu

Một menu (tab) mới **Jobs** trong AI Office, dạng bảng, cho admin thấy:
- cái gì đang chạy, đang xếp hàng, đang treo;
- batch job (crawl) tiến độ tới đâu;
- worker nào đang sống, đang ôm bao nhiêu việc;
- lịch sử những job đã xong, kèm trạng thái, thời lượng, lỗi.

Lý do: hôm 2026-11-22 job `muse_login` kẹt `running` mà không có tiến trình nào chạy nó, phải mò DB mới thấy. Menu này phải phát hiện được loại lỗi đó.

## Dữ liệu hiện có (không cần bảng mới cho bản đầu)

| Nguồn | Chứa gì | Ghi chú (đo ngày 2026-11-22) |
|---|---|---|
| `studio_jobs` | Job Studio/Muse/TikTok: `type`, `lane`, `status`, `attempts`, `heartbeat_at`, `started_at`, `finished_at`, `error`, `log`, `cancel_requested`, `boss_job_id` | 219 dòng, 25 loại `type` |
| `pgboss.job` | Hàng đợi thật: `name` (queue), `state`, `retry_count`, `started_on`, `completed_on`, `output` | Có `studio-muse-session` active 1 trong khi `studio_jobs` đã `failed` |
| `crawl_batches` + `crawl_source_runs` | Batch crawl prompt: `mode`, `status`, các bộ đếm, `error_summary` | 24 batch; đã có tab Batches |
| `ai_office_task_runs`, `ai_office_agent_runs` | Lần chạy task và agent CLI: `cli`, `role`, `stage`, token, `cost_usd`, `heartbeat_at` | 15 agent run |
| `crawl_worker_heartbeats` | Worker crawl: `status`, `active_runs_count`, `last_heartbeat_at` | Chỉ có crawl |
| Runtime snapshot (`runtime-ops`) | Trạng thái container/systemd của từng service | Đã có tab Runtime |

Worker Studio (muse-session, muse-clips, render, ai, tts) chưa có heartbeat riêng. Bản đầu suy ra "worker sống" từ runtime snapshot (container Up) cộng heartbeat của job đang chạy; heartbeat riêng là việc làm sau.

## Giao diện đề xuất

Tab **Jobs** cạnh Runtime, chỉ admin. Bốn khung nhìn (sub-tab):

1. **Đang chạy**: job `running` + batch `running`.
2. **Hàng đợi**: job `queued`/`created`/`retry`.
3. **Lịch sử**: job đã xong (`succeeded`, `failed`, `cancelled`), phân trang, lọc theo loại, trạng thái, khoảng ngày.
4. **Workers**: bảng worker/service.

### Cột bảng Jobs (Đang chạy, Hàng đợi, Lịch sử dùng chung)

| Cột | Nội dung | Ghi chú |
|---|---|---|
| Nguồn | Badge: Studio, Muse, TikTok, Crawl, AI Office | Từ bảng gốc |
| Loại | `muse_login`, `philo_tts`, batch `mode`, agent `stage`... | Tên dễ đọc, có tooltip mã gốc |
| Trạng thái | queued, running, succeeded, failed, cancelled, **treo?** | "Treo?" khi `running` mà heartbeat cũ quá ngưỡng hoặc lệch với pg-boss |
| Đối tượng | Video, tài khoản Muse/TikTok, project/task AI Office | Link tới trang liên quan |
| Queue / Lane | `studio-muse-session`, lane `login`... | Để biết worker nào lẽ ra nhận |
| Worker | Service chạy job | Chỉ có khi nguồn ghi được; không thì để trống, không đoán |
| Tiến độ | Batch: `processedCount / discoveredCount`, lỗi; job thường: trống | |
| Chờ | `started_at - created_at` | Phát hiện hàng đợi nghẽn |
| Thời lượng | `finished_at - started_at` (đang chạy: tính tới giờ) | |
| Bắt đầu / Kết thúc | Giờ địa phương | |
| Lần thử | `attempts` / `retry_count` | |
| Lỗi | Dòng đầu của `error`, bấm mở chi tiết | |
| Hành động | Xem log, Hủy (job đang chạy/hàng đợi) | Bản đầu chỉ xem log và hủy bằng cơ chế sẵn có; Thử lại để bản sau |

Cột riêng cho AI Office (hiện khi lọc nguồn này): CLI, role, token vào/ra, chi phí USD.

### Cột bảng Workers

Tên service, loại (Docker/systemd), trạng thái, uptime, số job đang chạy, heartbeat cuối, lần xong job gần nhất, link sang tab Runtime để restart.

### Tóm tắt đầu trang

Thẻ nhỏ: đang chạy, hàng đợi, treo, thất bại 24 giờ qua, worker chết.

## Thiết kế kỹ thuật

- Module chỉ-đọc `src/modules/jobs-monitor/`: mỗi nguồn một adapter trả về cùng một kiểu `JobRow`; một hàm gộp, sắp xếp, phân trang theo con trỏ `(thời gian, id)`. Không import module server vào client (xem memory 2026-11-08).
- API: `GET /api/ai-office/jobs?view=running|queue|history&source=&type=&status=&from=&to=&cursor=` và `GET /api/ai-office/jobs/workers`. Admin-only, kiểm quyền ở route như tab Runtime.
- Làm mới: poll 5 giây cho khung Đang chạy/Hàng đợi/Workers; Lịch sử không tự làm mới. SSE (module `realtime`) để sau nếu cần.
- Phát hiện "treo": `running` và (`heartbeat_at` cũ hơn ngưỡng theo loại, mặc định 3 phút) hoặc `studio_jobs.status` khác trạng thái pg-boss của `boss_job_id`. Ngưỡng đặt trong registry của module, không rải trong code.
- Lịch sử dùng chính các bảng gốc; pg-boss tự xóa job cũ theo retention của nó nên Lịch sử lấy `studio_jobs`/`crawl_batches`/`ai_office_*` làm chuẩn, pg-boss chỉ để đối chiếu.
- Không thêm bảng, không migration ở bản đầu.
- Giao diện: dùng shadcn Table, chung kiểu với `runtime-panel.tsx`; từ điển song ngữ (vi/en) như các tab khác.

## Task đề xuất (mỗi task một nhóm file, làm tuần tự T1 → T6)

| ID | Việc | File chính | Gate |
|---|---|---|---|
| T1 | Kiểu `JobRow`, registry (tên dễ đọc, ngưỡng treo, ánh xạ trạng thái) | `modules/jobs-monitor/types.ts`, `registry.ts` + test | vitest file đó, typecheck |
| T2 | Adapter `studio_jobs` và `pgboss.job`, hàm phát hiện treo/lệch | `modules/jobs-monitor/studio.ts`, `stale.ts` + test | vitest, integration trên `personal_workspace_test` |
| T3 | Adapter crawl batch và AI Office run, hàm gộp và phân trang | `modules/jobs-monitor/crawl.ts`, `ai-office.ts`, `list.ts` + test | như trên |
| T4 | API route jobs và workers, kiểm quyền admin | `app/api/ai-office/jobs/**` + test | vitest |
| T5 | Trang `ai-office/jobs`, bảng, lọc, 4 khung nhìn, từ điển vi/en, mục menu | `app/(app)/ai-office/jobs/page.tsx`, `components/ai-office/jobs-*.tsx`, layout, dictionary | typecheck, lint, xem trên trình duyệt |
| T6 | Docs (`docs/runtime-overview.md` hoặc runbook AI Office, `context.md`) | docs | rà soát tay |

T1–T3 độc lập từng phần nhưng cùng thư mục, nên chạy tuần tự. T4 cần T3, T5 cần T4. Cổng đầy đủ (lint, test, build) chạy một lần sau T6.

## Rủi ro và điểm cần quyết

1. **Lệch `studio_jobs` và pg-boss**: bản đầu chỉ báo "treo?", không tự sửa. Việc tự dọn là chức năng riêng, cần duyệt.
2. **Nhiều nguồn, mỗi nguồn một kiểu trạng thái**: ánh xạ về năm trạng thái chuẩn trong registry; trạng thái lạ hiện nguyên văn, không giấu.
3. **Hiệu năng**: bảng có chỉ mục theo `(lane, status, created_at)` nên khung Đang chạy rẻ; Lịch sử phải phân trang bằng con trỏ, không `OFFSET` lớn.
4. **Hủy job**: dùng đúng đường `cancel_requested` hiện có; không thêm đường hủy mới.
5. **Dữ liệu nhạy cảm**: `payload`, `log`, `error` có thể chứa đường dẫn hoặc tên tài khoản; chỉ admin xem, không hiện `payload` thô.

Quyết định cần bạn chốt trước khi làm:
- Bản đầu chỉ xem (khuyên dùng) hay có luôn nút Hủy và Thử lại?
- Có cần heartbeat riêng cho từng worker Studio ngay (cần sửa worker và migration) hay chấp nhận suy ra từ Runtime?
- Giao cho agy (`gemini-3.8-flash-medium`) như job trước, hay làm trực tiếp ở đây?
