# Biên bản Nghiệm thu Kỹ thuật & Bàn giao Hệ thống Crawl Prompt (Prompt Crawl Acceptance)

**Dự án:** Personal Workspace — Module Quản trị Kho Prompt & Crawling Data  
**Ngày kiểm chứng cuối:** 2026-11-11  
**Môi trường kiểm thử:** Node `v22.23.4`, PostgreSQL 17 (`personal_workspace_test`), Python `3.12.16` (`.venv`), Vitest `5.1.0`, Next.js `16.4.4` (Turbopack)  
**Đối chiếu quy chuẩn:** Mục 9 & 10 Kế hoạch `personal-workspace/docs/prompt-crawl/prompt-crawl-management-plan.md` và Brief Điều phối `continuous-handoff.md`.

---

## I. TỔNG KẾT KẾT QUẢ NGHIỆM THU THEO MỐC (T1 – T8)

| Hạng mục nghiệm thu | Trạng thái kỹ thuật | Bằng chứng kiểm tra thực tế |
|---|:---:|---|
| **Mốc T1: Contracts & IPC Protocol** | **ĐẠT (PASSED)** | Commit `60fdb26`; `contracts.test.ts` (38 tests) + `normalize.test.ts` (24 tests), 12/12 `hash-vectors.json` parity, path/NTFS ADS/secret redaction guards. |
| **Mốc T2: Schema, Access & Repository** | **ĐẠT (PASSED)** | Migration `20261111122500_add_prompt_crawl_management`, `repository.integration.test.ts` (8/8 tests) + `access.integration.test.ts` (12/12 tests), physical media fingerprinting, staging luôn khởi tạo `pending`, queue lease fencing & retry ceiling. |
| **Mốc T3: Python Adapters & Parity** | **ĐẠT (PASSED)** | Commit `f3d86a0`; `adapter-parity.test.ts` (8/8 tests), `crawlers/tests` (116/116 unittest) + `automation/browser/tests` (47/47 unittest) = 163/163 Python tests trên `.venv` Python 3.12.16. |
| **Mốc T4: Import Idempotent & Media Serving** | **ĐẠT (PASSED)** | `media/storage.test.ts` (32 tests), `import/manifest.test.ts` (4 tests, đã sửa O(N) folder indexing + đủ 4 nguồn legacy), `import/execute.test.ts` (5 tests), `api/prompts/media/[id]/route.test.ts` (10 tests: HTTP 200/206/416, HEAD, 404 RBAC fail-closed), cộng `/*turbopackIgnore: true*/` giúp build sạch 0 cảnh báo. |
| **Mốc T5: Worker, Queue & Batch Control** | **ĐẠT (PASSED)** | `jobs/protocol.test.ts` (3), `queue.test.ts` (10), `runner.test.ts` (10), `actions.test.ts` (7), `queries.test.ts` (5) = 35/35 tests; worker CLI `npm run worker:prompts -- --single-pass` (tsx `--conditions=react-server`) chạy thật trên `personal_workspace_test` exit 0. |
| **Mốc T6: Kho Prompt & Màn hình Quản trị** | **ĐẠT (PASSED)** | Đủ 8 route (`/resources`, `/resources/prompts`, `/resources/prompts/[id]`, `/resources/crawling-data`, `/sources`, `/jobs`, `/jobs/[id]`, `/import`), `crawl-components.test.tsx` (7/7 tests), formatter `format-date.ts` deterministic loại bỏ hoàn toàn React Hydration #418, chụp & kiểm 14 screenshot Chrome thật desktop/mobile, light/dark, vi/en, Tab bàn phím, zero Studio leakage. |
| **Mốc T7: Scheduler & Cấu hình Chạy** | **ĐẠT (PASSED)** | `scheduler.test.ts` (20/20 tests): múi giờ VN (`Asia/Ho_Chi_Minh`), staggered slots 15 phút, Sunday reconcile, unique `(sourceId, scheduledSlot)`, bounded offline catch-up tối đa 1 slot, `.env.example` Mục 5, kiểm kê 0 task crawler cũ đang chạy. |
| **Mốc T8: Acceptance & Runbook** | **ĐẠT KỸ THUẬT / CHỜ VẬN HÀNH THẬT** | `prompts-acceptance.test.ts` (12/12 tests) + `prompts-ui-e2e.test.tsx` (17/17 tests), diễn tập consistent backup/SHA-256/`pg_restore` trên `personal_workspace_test`, dry-run thật `16,154` bản ghi tại `D:/claude-data/crawl-prompt`, tài liệu `prompt-crawl-runbook.md`. *(2 chu kỳ lịch thật, smoke mạng thật và import vào DB chính vẫn ở trạng thái chờ vận hành).* |

---

## II. MA TRẬN ĐỐI CHIẾU TIÊU CHÍ KỸ THUẬT (MỤC 9 & 10)

### 1. Tính Toàn vẹn Dữ liệu & Idempotency
- [x] **Schema Constraints**: Ràng buộc duy nhất `(source_id, source_identity)` trên `PromptEntry`, `(source_id, scheduled_slot)` trên `CrawlSourceRun`, `(prompt_id, version)` trên `PromptRevision`, `users_single_admin` bảo toàn nguyên vẹn.
- [x] **Không nhân bản dữ liệu**: Chạy import hoặc sync lặp lại cùng dữ liệu (kể cả sau khi đảo thứ tự JSON items) giữ `manifestSha256` bất biến, không tạo bản ghi hoặc revision trùng lặp (`prompts-acceptance.test.ts` Mục 2).
- [x] **Bảo toàn dữ liệu cá nhân & override**: Không ghi đè `PromptUserState` (notes/favorites) hay `PromptAdminOverride` của người dùng khi re-sync hoặc retry.
- [x] **Media Asset & Staging**: Asset từ staging luôn khởi tạo ở trạng thái `pending`, chỉ chuyển `ready` và bật `hasLocalMedia = true` sau khi verify magic bytes + SHA-256 và rename `.part` nguyên tử; đổi media cùng `mediaKey` sinh version asset mới và giữ nguyên revision cũ bất biến.

### 2. Kiến trúc Queue, Worker & Lập lịch
- [x] **Tách biệt hoàn toàn khỏi Studio**: Worker chạy tiến trình CLI riêng (`npm run worker:prompts` -> `tsx --conditions=react-server worker/prompts-main.ts`), hỗ trợ `--single-pass` và graceful shutdown.
- [x] **PostgreSQL SKIP LOCKED**: Claim tác vụ bằng CTE `WITH targets AS (... FOR UPDATE OF cwi SKIP LOCKED) UPDATE ... FROM targets` trong transaction ngắn, phân chia an toàn giữa 2 worker đồng thời với zero overlap.
- [x] **Fencing Token, Mutex & Crash Recovery**: Check `leaseToken`, partial unique index chống 2 run chạy song song cùng nguồn, `reapExpiredLeases()` chuyển item vượt `maxAttempts` sang `failed` (`LEASE_EXPIRED_MAX_ATTEMPTS`) hoặc `retry_wait` kèm backoff + jitter.
- [x] **Scheduler Việt Nam**: Kiểm thử 20 unit/integration tests + concurrent duplicate slot collision test (`duplicate_scheduled_slot` trên DB constraint).

### 3. Bảo mật, RBAC & Kiểm chứng UI Thật
- [x] **Fail-closed Server-side**: Người dùng thiếu quyền `resources` bị `404` trên trang và `404 Not Found` text/plain không rò ETag/Accept-Ranges ở `/api/prompts/media/[id]`. User có `resources` bị chặn mọi action Admin. User A không đọc/sửa được notes của User B, kể cả Admin.
- [x] **UI Thật (Playwright Chromium trên `personal_workspace_test` cổng `3019`)**: Đã kiểm tra **8/8 routes**, desktop `1440x900` & mobile `390x844`, Light & Dark, `en` & `vi`, di chuyển `Tab` bàn phím. Kết quả: **0 console errors, 0 pageErrors (0 hydration mismatch #418), 0 failed HTTP responses, 0 horizontal overflow, 0 nút Studio**. Bằng chứng screenshot ngoài Git: `D:/claude-storage-local/screenshots/prompts-verify/` (14 ảnh).

---

## III. KẾT QUẢ CỔNG KIỂM TRA CHẠY SAU LẦN SỬA CODE CUỐI

1. **`npm run typecheck`** (`tsc --noEmit`): **PASS** (exit `0`, `0` errors).
2. **`npm run lint`** (`eslint`): **PASS** (exit `0`, `0` errors, `0` warnings toàn app).
3. **`npm run build`** (`next build`, Turbopack): **PASS** (exit `0`, compile `2.2s`, TS `5.8s`, `21/21` workers, `0` warnings).
4. **Vitest Prompts + Acceptance (`--no-file-parallelism`)**: **PASS** (`17/17` files, **`215/215` tests passed**, `0` failed, `0` skipped).
5. **Vitest Prompts UI E2E (`tests/e2e/prompts/vitest.config.ts`)**: **PASS** (`1/1` file, **`17/17` tests passed**, `0` failed, `0` skipped — *SSR `renderToString` component & navigation verification với mocked actions; kiểm chứng trình duyệt Chromium thật đã chạy riêng tại Mục II.3 với 14 PNG screenshots*).
6. **Vitest Toàn Repo (`npm test`)**: **PASS có 2 test Studio browser skip sẵn có** (`60` passed | `1` skipped `driver.browser.test.ts`; **`638` passed | `2` skipped (`640`)** trong `48.42s`, `0` failed).
7. **Python Unittest (`.venv` Python `3.12.16`)**: **PASS** (`crawlers/tests`: `116/116` tests in `0.263s`; `automation/browser/tests`: `47/47` tests in `5.834s` — tổng **`163/163` passed**).
8. **Diễn tập Backup + SHA-256 + Restore DB Test (`personal_workspace_test`)**: **PASS** (`pg_dump --format=custom` + `media/manifests` copy + CSV SHA-256 verify `3` files + `pg_restore --single-transaction --exit-on-error --clean --if-exists` -> `4` `prompt_sources` khôi phục sạch, chạy lại full test suite PASS 100%). Thư mục diễn tập ngoài Git: `D:/claude-storage-local/backups/drill-2026-11-11/`.
9. **Dry-run Manifest Thật trên Kho Legacy (`D:\claude-data\crawl-prompt`, chỉ đọc)**: **PASS** — quét thực tế **`16,154` bản ghi** (tăng từ mức `14,849` ước tính ban đầu trong kế hoạch do YouMind tăng lên `2,177`):
   - `meigen`: `10,428` prompts (`2,699` có media đủ `5,210` files, `7,729` thiếu media URLs/pending `12,864` items, `4` orphan files, `~16.72 GiB`).
   - `prompthero`: `646` prompts (`646` đủ `1,974` files, `0` missing, `0` orphan, `~8.56 GiB`).
   - `prompts-chat`: `2,903` prompts (`2,196` không cần media, `690` đủ `768` files gồm OpenCV `derived_thumbnail`, `17` missing, `0` orphan, `~0.50 GiB`).
   - `youmind`: `2,177` prompts (`988` video files có sẵn, `2,195` ảnh/video URL pending, `1` orphan file `Robot Chim Ruồi Có Thể Tháo Rời.mp4`, `~8.19 GiB`).
   - **Tổng kết xuất báo cáo**: **`16,154` prompts**, **`8,940` files media sẵn có** (`36,486,480,919` bytes ≈ **`33.98 GiB`**) vs dung lượng trống ổ `D:\` hiện tại **`360.03 GiB`**. Artifact ngoài Git: `D:/claude-storage-local/crawling-data/manifests/dry-run-summary-2026-11-11.json`.

---

## IV. PHẦN VẬN HÀNH CÒN CHỜ THỰC TẾ (PENDING LIVE OPERATIONAL ITEMS)

Theo đúng kỷ luật bàn giao của `continuous-handoff.md` (**không dùng fake clock hay mock để tuyên bố xong phần vận hành**), các hạng mục sau đây được bàn giao **Pending** để quản trị viên thực hiện ngoài môi trường live:

1. **Quan sát 2 chu kỳ lịch thật liên tiếp (`Pending Live Schedule Observation`)**:
   - Đã chứng minh logic bằng `scheduler.test.ts` (20/20) và concurrent duplicate slot test, nhưng chưa chạy daemon qua 2 ngày thực tế (gồm 1 lần worker offline/tắt máy rồi restart để quan sát live `catch_up`).
2. **Bounded Smoke Test mạng thật từng nguồn (`Pending Live Network Smoke Test`)**:
   - Đã verify Python adapters + protocol parity + offline mocks, chưa chạy scrape mạng live lên `meigen.ai`, `prompthero.com`, `prompts.chat`, `youmind.com`. Quản trị viên cần login thủ công bằng profile tách biệt `PROMPT_BROWSER_PROFILE_ROOT/<sourceKey>` khi gặp Cloudflare (`waiting_for_user`) rồi mới bật `enabled = true` và `PROMPT_SCHEDULER_ENABLED = "true"`.
3. **Import Thật Toàn bộ 16,154 Bản ghi vào DB Chính (`Pending Real Legacy Import Execution`)**:
   - Dry-run manifest đã pass (`dry-run-summary-2026-11-11.json`), backup/restore drill đã pass trên `personal_workspace_test`, dung lượng ổ `D:\` dư `360.03 GiB` đủ chứa `33.98 GiB` media copy. Bước cuối là quản trị viên chạy snapshot backup **DB chính thức (`personal_workspace`)** theo Mục 3 của `prompt-crawl-runbook.md` rồi bấm xác nhận trên `/resources/crawling-data/import`.
4. **Docker Hóa Prompt Worker (`Deferred / Native Node 22 Active`)**:
   - Web Next.js và PostgreSQL 17 sẵn sàng Docker Compose; Prompt Worker chạy Native trên Node 22 + `.venv` Python 3.12 vì Docker container hiện tại chưa cài sẵn Chromium OS libs & mount chung `PROMPT_MEDIA_ROOT`.

---

## V. BÀN GIAO & KÍCH HOẠT VẬN HÀNH

1. **Sổ tay Vận hành & DR**: [prompt-crawl-runbook.md](file:///D:/Claude-storage/personal-workspace/docs/prompt-crawl/prompt-crawl-runbook.md)
2. **Biên bản Nghiệm thu (file này)**: [prompt-crawl-acceptance.md](file:///D:/Claude-storage/personal-workspace/docs/prompt-crawl/prompt-crawl-acceptance.md)
3. **Báo cáo chi tiết từng T**: `.delegate/tasks/2026-11-11-prompt-crawl-management/T1.report.md` .. `T8.report.md` & `execution-report.md`
4. **Trạng thái khuyến nghị**: Giữ nguyên `PROMPT_SCHEDULER_ENABLED="false"` và 4 nguồn `enabled: false` cho đến khi hoàn tất Smoke Test từng nguồn với profile thật và snapshot backup DB chính trước khi bấm Import.
