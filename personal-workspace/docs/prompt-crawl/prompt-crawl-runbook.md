# Sổ tay Vận hành Hệ thống Quản trị & Crawl Prompt (Prompt Crawl Runbook)

Tài liệu này cung cấp hướng dẫn vận hành, giám sát, sao lưu dự phòng, khôi phục thảm họa và xử lý sự cố cho hệ thống Quản trị Kho Prompt và Crawler Đa nguồn (`personal-workspace/app`).

---

## 1. Kiến trúc Tổng quan và Cấu hình Môi trường

### 1.1. Các thành phần chính
- **Next.js Web Application (`personal-workspace/app`)**: Cung cấp giao diện Kho Prompt (`/resources/prompts`) và Bảng điều khiển Quản trị Crawl (`/resources/crawling-data`).
- **Prompt Background Worker (`worker/prompts-main.ts`)**: Tiến trình Node CLI độc lập chạy nền, xử lý hàng đợi PostgreSQL (`SKIP LOCKED`), thực thi các adapter Python qua IPC stdin/stdout, tải media và chạy bộ lập lịch (`PromptScheduler`).
- **PostgreSQL Database (`personal_workspace`)**: Lưu trữ bảng prompt, revision, taxonomy, media assets, crawl batches, runs, work items và event logs.
- **Python Crawlers (`personal-workspace/crawlers/`)**: 4 adapter nguồn (MeiGen, PromptHero, prompts.chat, YouMind) chạy trên môi trường ảo riêng biệt (`.venv`).

### 1.2. Biến môi trường vận hành (`app/.env`)

```dotenv
# Gốc dữ liệu runtime (staging, manifest, logs, browser-profiles)
PROMPT_CRAWL_DATA_ROOT="D:/claude-storage-local/crawling-data"

# Kho media chuẩn mới; Web và Worker bắt buộc phải cùng đọc/ghi được đường dẫn này
PROMPT_MEDIA_ROOT="D:/claude-storage-local/crawling-data/media"

# Thư mục dữ liệu legacy (chỉ đọc khi nhập ban đầu, tuyệt đối không trả ra client)
PROMPT_LEGACY_ROOT="D:/claude-data/crawl-prompt"

# Đường dẫn Python venv dành riêng cho crawlers
PROMPT_PYTHON_BIN="D:/claude-storage-local/prompt-crawler/.venv/Scripts/python.exe"

# Thư mục lưu browser profiles riêng biệt (tách biệt hoàn toàn với Studio Muse)
PROMPT_BROWSER_PROFILE_ROOT="D:/claude-storage-local/prompt-crawler/browser-profiles"

# Số pipeline nguồn tối đa chạy song song (1 - 4, mặc định 2)
PROMPT_WORKER_CONCURRENCY="2"

# Chu kỳ kiểm tra hàng đợi (polling interval, ms, mặc định 5000)
PROMPT_WORKER_POLL_INTERVAL_MS="5000"

# Bật/tắt bộ lập lịch tự động (mặc định false cho đến khi adapter đạt smoke test)
PROMPT_SCHEDULER_ENABLED="false"

# Múi giờ scheduler (mặc định Asia/Ho_Chi_Minh)
PROMPT_SCHEDULER_TIMEZONE="Asia/Ho_Chi_Minh"
```

---

## 2. Quy trình Khởi động và Dừng Dịch vụ

### 2.1. Khởi động môi trường phát triển cục bộ (`dev-local.bat`)
Chạy script `dev-local.bat` từ thư mục `personal-workspace/`:
```cmd
cd D:\Claude-storage\personal-workspace
dev-local.bat
```
Script sẽ tự động:
1. Kiểm tra và bật Windows Service `postgresql-17`.
2. Chạy `npm run db:generate` và `npm run db:deploy`.
3. Khởi động các worker Studio (bốn lệnh `npm run worker:*` trong `docs/local-setup.md`, mục "Worker Studio trên pg-boss"; crawler độc lập với chúng) và Prompt Worker (`npm run worker:prompts`).
4. Khởi chạy máy chủ Next.js tại `http://localhost:3010`.

### 2.2. Khởi động Prompt Worker độc lập
Khi cần chạy hoặc gỡ lỗi riêng tiến trình Prompt Worker:
```powershell
$env:PATH = "$env:APPDATA\nvm\v22.23.4;$env:PATH"
cd D:\Claude-storage\personal-workspace\app
npm run worker:prompts
```

### 2.3. Quy trình Dừng an toàn (Graceful Shutdown)
Khi gửi tín hiệu `SIGINT` (Ctrl+C) hoặc `SIGTERM`:
1. Worker dừng nhận công việc mới từ hàng đợi.
2. Dừng bộ lập lịch `PromptScheduler`.
3. Gửi tín hiệu `SIGTERM` tới tất cả các tiến trình con Python đang chạy. Nếu sau 3 giây tiến trình chưa dừng, worker tự động gửi tiếp `SIGKILL`.
4. Chờ các transaction DB dở dang hoàn tất và đóng kết nối cơ sở dữ liệu sạch sẽ.

---

## 3. Quy trình Sao lưu và Phục hồi Dự phòng (Backup & Restore)

Để đảm bảo tính toàn vẹn 100% giữa cơ sở dữ liệu, kho media vật lý và manifest đối soát, quy trình sao lưu **bắt buộc phải thực hiện theo mốc thời gian đồng nhất (Consistent Snapshot)**. Cấu hình/secrets (`app/.env`, cookie profile đăng nhập) phải lưu tách riêng trong kho bí mật an toàn, tuyệt đối không gộp chung vào gói backup chia sẻ thông thường.

### 3.1. Quy trình Sao lưu Đồng mốc (Consistent Backup)

#### Bước 1: Dừng Worker & Khóa ghi để Chốt Mốc Thời gian
Đảm bảo không có run hoặc import nào đang ghi song song giữa DB và đĩa:
```powershell
# 1. Dừng Prompt Worker theo Quy trình 2.3 (Ctrl+C / SIGTERM) và chờ tiến trình thoát hoàn toàn
# 2. Ghi nhận thư mục backup theo timestamp
$BACKUP_DATE = Get-Date -Format "yyyyMMdd-HHmmss"
$BACKUP_DIR = "D:\claude-storage-local\backups\prompts-$BACKUP_DATE"
New-Item -ItemType Directory -Path "$BACKUP_DIR\media", "$BACKUP_DIR\manifests" -Force | Out-Null
```

#### Bước 2: Sao lưu Cơ sở dữ liệu (PostgreSQL Snapshot)
`pg_dump` tự động tạo một giao dịch `REPEATABLE READ` nhất quán tại cùng thời điểm bắt đầu:
```powershell
pg_dump -U personal_workspace -h localhost -p 5432 -d personal_workspace `
  --format=custom --blobs --no-owner --no-privileges `
  --file="$BACKUP_DIR\database.dump"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }
```

#### Bước 3: Sao lưu Kho Media chuẩn (`PROMPT_MEDIA_ROOT`) và Manifests (`PROMPT_CRAWL_DATA_ROOT\manifests`)
```powershell
robocopy "D:\claude-storage-local\crawling-data\media" "$BACKUP_DIR\media" /E /ZB /COPY:DAT /R:3 /W:5
if ($LASTEXITCODE -ge 8) { throw "robocopy media failed with exit code $LASTEXITCODE" }

if (Test-Path "D:\claude-storage-local\crawling-data\manifests") {
  robocopy "D:\claude-storage-local\crawling-data\manifests" "$BACKUP_DIR\manifests" /E /ZB /COPY:DAT /R:3 /W:5
  if ($LASTEXITCODE -ge 8) { throw "robocopy manifests failed with exit code $LASTEXITCODE" }
}
```
*(Lưu ý Windows `robocopy`: mã thoát `0–7` là thành công; chỉ mã thoát `>= 8` mới là lỗi sao chép. Kho nguồn gốc `PROMPT_LEGACY_ROOT` không bao giờ bị sửa hoặc xóa).*

#### Bước 4: Tạo Checksum Manifest xác thực toàn vẹn (RelativePath) & Lưu cấu hình riêng
```powershell
$prefixLen = (Resolve-Path $BACKUP_DIR).Path.TrimEnd('\', '/').Length + 1
Get-ChildItem -Path $BACKUP_DIR -Recurse -File |
  Where-Object { $_.Name -ne "backup-manifest.csv" } |
  Get-FileHash -Algorithm SHA256 |
  Select-Object Algorithm, Hash, @{ Name = "RelativePath"; Expression = { $_.Path.Substring($prefixLen) } } |
  Export-Csv -Path "$BACKUP_DIR\backup-manifest.csv" -NoTypeInformation

# Sao lưu riêng file môi trường & profile (giữ quyền hạn chế, không trộn vào archive media public)
# Copy-Item "D:\Claude-storage\personal-workspace\app\.env" "$SECURE_SECRET_VAULT\.env.$BACKUP_DATE"
Write-Host "Consistent snapshot backup completed at $BACKUP_DIR"
```

### 3.2. Quy trình Thử Restore, Phục hồi và Đối soát (Restore & Verification)

> **Khuyến nghị diễn tập trước khi chạm DB chính:** Thử restore bản backup lên DB kiểm thử cô lập (`personal_workspace_test`) và thư mục media tạm trước để xác nhận tính toàn vẹn rồi mới chạy trên môi trường chính thức.

#### Bước 1: Dừng Web và Prompt Worker & Xác thực Checksum trước khi Restore
Dừng cả Next.js server và Prompt Worker để giải phóng kết nối DB và tránh ghi đè file khi đang phục hồi *(dùng `RelativePath` kết hợp `$RESTORE_DIR` để xác thực được ngay cả khi đã di chuyển/copy gói backup sang thư mục hoặc ổ đĩa khác)*:
```powershell
$manifest = Import-Csv -Path "$RESTORE_DIR\backup-manifest.csv"
foreach ($row in $manifest) {
  $targetPath = Join-Path $RESTORE_DIR $row.RelativePath
  if (-not (Test-Path $targetPath)) {
    throw "Missing backup file: $targetPath"
  }
  $currentHash = (Get-FileHash -Path $targetPath -Algorithm SHA256).Hash
  if ($currentHash -ne $row.Hash) {
    throw "Checksum mismatch for file: $targetPath"
  }
}
```

#### Bước 2: Phục hồi Cơ sở dữ liệu (Atomic Transaction)
Sử dụng `--single-transaction --exit-on-error` để đảm bảo quá trình restore DB hoặc thành công toàn bộ hoặc rollback sạch sẽ:
```powershell
pg_restore -U personal_workspace -h localhost -p 5432 -d personal_workspace `
  --single-transaction --exit-on-error --clean --if-exists --no-owner `
  "$RESTORE_DIR\database.dump"
if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE" }
```

#### Bước 3: Phục hồi Kho Media và Manifests
```powershell
robocopy "$RESTORE_DIR\media" "D:\claude-storage-local\crawling-data\media" /E /ZB /COPY:DAT /R:3 /W:5
if ($LASTEXITCODE -ge 8) { throw "robocopy media restore failed with exit code $LASTEXITCODE" }

if (Test-Path "$RESTORE_DIR\manifests") {
  robocopy "$RESTORE_DIR\manifests" "D:\claude-storage-local\crawling-data\manifests" /E /ZB /COPY:DAT /R:3 /W:5
  if ($LASTEXITCODE -ge 8) { throw "robocopy manifests restore failed with exit code $LASTEXITCODE" }
}
```

#### Bước 4: Khởi động lại Dịch vụ & Kiểm chứng Sau Restore
1. Khởi động lại Next.js Web và Prompt Worker.
2. **Kiểm chứng toàn vẹn file vật lý (`PROMPT_MEDIA_ROOT`)**: Toàn vẹn byte của media đã được xác thực ở Bước 1 qua SHA-256 (`backup-manifest.csv`) và `robocopy` (mã thoát `< 8`). Sau khi bật Web, kiểm tra ngẫu nhiên hoặc qua ứng dụng endpoint `/api/prompts/media/[id]` (trả `200`/`206`) và xem danh sách prompt có media trên `/resources/prompts`.
   - *Lưu ý quan trọng:* Hiện chưa có job quét đĩa tự động để đối chiếu chéo `media_assets.storage_key` với từng file vật lý trên `PROMPT_MEDIA_ROOT` và hạ trạng thái DB nếu thiếu file. Chức năng **"Quét đối soát" (`reconcile_scan`)** trên `/resources/crawling-data/sources` gọi adapter Python để đối soát metadata/nội dung với **nguồn web từ xa**, không tự quét đĩa cục bộ. Nếu phát hiện asset thiếu hoặc lỗi tải sau phục hồi, phục hồi từ bản snapshot media nguyên vẹn hoặc chọn **"Tải lại media lỗi" (`retry_media`)** trên `/resources/crawling-data/sources`.

---

## 4. Xử lý Sự cố & Vận hành Thường nhật

### 4.1. Worker Crash và Giải phóng Lease bị treo (`reapExpiredLeases`)
- Khi worker bị tắt đột ngột (mất điện, crash OS), các work items và runs đang xử lý sẽ giữ `leaseExpiresAt` cũ.
- Khi khởi động lại, hàm `reapExpiredLeases()` được tự động kích hoạt trước mỗi chu kỳ claim:
  - Nếu item đã vượt trần `maxAttempts` (mặc định 3): chuyển trạng thái sang `failed` (`LEASE_EXPIRED_MAX_ATTEMPTS`).
  - Nếu item còn lượt thử lại: chuyển trạng thái sang `retry_wait` kèm tính toán backoff `nextAttemptAt`.
  - Nếu run hết hạn lease: chuyển run sang `failed` (`LEASE_EXPIRED`).

### 4.2. Thử lại có chọn lọc (Selective Retry)
1. Đăng nhập với quyền **Admin**.
2. Truy cập `/resources/crawling-data/jobs/[id]`.
3. Trong bảng **Work Items lỗi**, nhấn:
   - **"Thử lại mục này"**: Chỉ đưa đúng work item đó về trạng thái `queued` và đặt lại `attempt = 0`.
   - **"Thử lại tất cả lỗi"**: Đưa toàn bộ các mục lỗi trong đợt chạy về hàng đợi để worker tiếp tục xử lý.
4. Để tải lại riêng các media bị thiếu/lỗi mà không crawl lại prompt text, vào `/resources/crawling-data/sources` chọn **"Tải lại media lỗi"** (`retry_media`).

### 4.3. Hủy Tác vụ Theo Chuỗi (Cascade Cancel) & Dừng Khẩn cấp
Khi cần dừng ngay một batch crawl đang chạy hoặc kẹt:
1. Đăng nhập quyền **Admin** và vào `/resources/crawling-data/jobs/[id]`.
2. Nhấn **"Hủy đợt chạy"** (gọi `cancelCrawlBatch` / `cancelCrawlBatchAction`):
   - Hệ thống chuyển `CrawlBatch.status` từ `cancelling` → `cancelled`.
   - Chuyển toàn bộ `CrawlSourceRun` con đang ở trạng thái `queued`, `running`, `waiting_for_user` sang `cancelled` theo chuỗi (cascade).
   - Chuyển toàn bộ `CrawlWorkItem` đang `queued` hoặc `retry_wait` của các run đó sang `cancelled`.
   - Ghi sự kiện kiểm toán `BATCH_CANCELLED` vào `crawl_events`.
3. Ở phía Worker: vòng heartbeat kiểm tra fencing token (`leaseToken`) và trạng thái run; ngay khi phát hiện bị hủy sẽ kích hoạt `AbortSignal` gửi `SIGTERM` → (chờ 3 giây) → `SIGKILL` để chấm dứt tiến trình con Python ngay lập tức.
4. *(Nếu muốn hủy toàn bộ lịch tự động khẩn cấp)*: đặt `PROMPT_SCHEDULER_ENABLED="false"` trong `app/.env` và dừng Prompt Worker; tắt từng nguồn trên `/resources/crawling-data/sources` nếu cần điều tra sâu.

### 4.4. Xử lý Thử thách Bot / Cloudflare (`waiting_for_user`)
- Khi crawler gặp màn hình bảo vệ Cloudflare Turnstile hoặc Captcha:
  - Run chuyển sang trạng thái `waiting_for_user` với `waitingReason` rõ ràng.
  - Adapter **tuyệt đối không** tự động vượt/giải CAPTCHA và **không** báo sai là "0 prompt mới".
- **Cách xử lý của Quản trị viên**:
  1. Mở trình duyệt với thư mục browser profile **riêng của crawler** (tuyệt đối tách biệt với profile cá nhân hoặc Studio Muse):
     `PROMPT_BROWSER_PROFILE_ROOT\<sourceKey>` (mặc định `D:\claude-storage-local\prompt-crawler\browser-profiles\<sourceKey>`).
  2. Truy cập trang nguồn và hoàn thành xác thực/đăng nhập thủ công.
  3. Đóng toàn bộ cửa sổ trình duyệt để mở khóa profile.
  4. Trên `/resources/crawling-data/sources`, nhấn **"Kiểm tra mới"** hoặc **"Đồng bộ ngay"** để chạy tiếp.

### 4.5. Mở rộng Dung lượng Đĩa hoặc Đổi Đường dẫn Root (`env`)
Khi ổ đĩa sắp đầy hoặc cần dời thư mục dữ liệu (`PROMPT_MEDIA_ROOT`, `PROMPT_CRAWL_DATA_ROOT`, `PROMPT_BROWSER_PROFILE_ROOT`, `PROMPT_LEGACY_ROOT`):
1. Dừng Prompt Worker theo Quy trình 2.3 (và tạm dừng thao tác import trên Web). Nếu sự cố xảy ra do hết đĩa giữa chừng, kiểm tra và dọn các file tạm `.part` hoặc thư mục staging dở dang trong `PROMPT_CRAWL_DATA_ROOT\staging` trước khi bật lại worker.
2. Sao chép giữ nguyên cấu trúc thư mục đích bằng `robocopy` (kiểm tra dung lượng trống trước khi chép và xác nhận exit code `< 8`):
   ```powershell
   # Ví dụ mở rộng kho media sang ổ E:
   robocopy "D:\claude-storage-local\crawling-data\media" "E:\prompt-data\media" /E /ZB /COPY:DAT /R:3 /W:5
   if ($LASTEXITCODE -ge 8) { throw "Copy failed" }
   ```
3. Cập nhật các biến đường dẫn mới trong `personal-workspace/app/.env` (`PROMPT_MEDIA_ROOT`, `PROMPT_CRAWL_DATA_ROOT`, `PROMPT_BROWSER_PROFILE_ROOT`, `PROMPT_LEGACY_ROOT`). **Lưu ý:** Web và Worker bắt buộc phải trỏ đến **cùng một thư mục vật lý** (hoặc cùng mount point) cho `PROMPT_MEDIA_ROOT` vì DB chỉ lưu `storageKey` tương đối.
4. Khởi động lại cả Web Next.js và Prompt Worker. Nếu trước đó có media bị `failed` do hết đĩa, chạy **"Tải lại media lỗi"** (`retry_media`) — các file đã ở trạng thái `ready` sẽ không bị ghi đè hay tải lại.

### 4.6. Dọn dẹp Sự kiện Log Cũ (Retention & Pruning)
Hệ thống hỗ trợ dọn dẹp các sự kiện `crawl_events` quá hạn lưu trữ mà **tuyệt đối không** xóa `PromptEntry`, `PromptRevision`, `MediaAsset`, hay lịch sử đối soát *(lưu ý dùng `-r dotenv/config` và PowerShell backtick `` `$disconnect `` để chạy đúng trên PowerShell)*:
```powershell
$env:PATH = "$env:APPDATA\nvm\v22.23.4;$env:PATH"
cd D:\Claude-storage\personal-workspace\app
npx tsx -r dotenv/config --conditions=react-server -e "import { prisma } from './src/server/db'; import { pruneOldCrawlEvents } from './src/modules/prompts/jobs/queries'; console.log(await pruneOldCrawlEvents(prisma, 30)); await prisma.`$disconnect()"
```

### 4.7. Quy trình Rollback Mã nguồn An toàn (Không Drop Bảng)
Khi phát hiện lỗi nghiêm trọng sau triển khai cần quay lui:
- **Bước 1 (Cách ly):** Đặt `PROMPT_SCHEDULER_ENABLED="false"`, tắt các nguồn trên giao diện (`/resources/crawling-data/sources`), và dừng Prompt Worker. **Giữ nguyên** database, manifest và kho `PROMPT_LEGACY_ROOT` để điều tra — không sửa/xóa nguồn legacy hay media mồ côi.
- **Bước 2 (Bảo toàn Schema & Dữ liệu):** **TUYỆT ĐỐI KHÔNG** chạy `prisma migrate reset` hoặc `DROP TABLE` đối với `prompt_entries`, `prompt_revisions`, `media_assets`, `prompt_media`, `crawl_batches`, `crawl_source_runs`, `crawl_work_items`. Toàn bộ provenance và lịch sử revision được giữ lại an toàn.
- **Bước 3 (Quay lui Ứng dụng):** Chỉ checkout commit mã nguồn ổn định trước đó tương thích với schema migration bổ sung đã áp, chạy `npm run db:generate` và khởi động lại dịch vụ.

---

## 5. Hướng dẫn Kiểm tra và Tắt Lịch Cũ

Để đảm bảo pipeline mới là nơi quản lý lịch duy nhất và không có hai pipeline cùng ghi đồng thời, quản trị viên cần kiểm kê **cả Windows Task Scheduler lẫn WSL (cron/systemd)**:

```powershell
# 1. Kiểm tra Windows Task Scheduler
Get-ScheduledTask | Where-Object { $_.TaskName -match "crawl|meigen|prompthero|youmind" }

# 2. Nếu phát hiện task crawler cũ đã xác nhận thuộc hệ thống cũ, vô hiệu hóa (không tự xóa task không liên quan):
Disable-ScheduledTask -TaskName "Ten_Task_Crawler_Cu"

# 3. Kiểm tra thêm trong WSL nếu từng chạy script trên Ubuntu
wsl -d Ubuntu-24.04 -- bash -lc "crontab -l 2>/dev/null || true; ls -la /etc/cron.d /etc/cron.daily 2>/dev/null || true"
```
*(Ghi chú: Quá trình kiểm kê tại Mốc T7 & T8 đã xác nhận trên máy trạm Windows không có task scheduler crawler nào đang active; WSL `Ubuntu-24.04` và `docker-desktop` hiện đang ở trạng thái `Stopped`).*
