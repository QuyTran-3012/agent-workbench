# AI Office Clone — Runbook Vận Hành

Tài liệu hướng dẫn vận hành hệ thống AI Office Clone: sao lưu (backup), phục hồi kiểm tra (restore-check), chính sách lưu trữ (retention), dừng tiến trình worker, và tích hợp Telegram.

---

## 1. Sao lưu dữ liệu (Backup)

Hệ thống cung cấp cơ chế sao lưu độc lập, không phụ thuộc vào tiện ích ngoài (`pg_dump`) và không yêu cầu quyền superuser PostgreSQL.

### Lệnh thực thi:
```bash
npm run ai-office-clone:backup
```
Hoặc chỉ định thư mục đầu ra và thư mục artifacts:
```bash
npm run ai-office-clone:backup -- --out-dir /path/to/backup-dir --artifacts-root /path/to/artifacts
```

### Nguyên lý hoạt động:
- Đọc toàn bộ 18 model bảng `AiOfficeClone*` trong một transaction duy nhất với mức cô lập `RepeatableRead`.
- Ghi dữ liệu bảng thành các file JSONL dưới thư mục `tables/<TableName>.jsonl`.
- Tính mã băm SHA-256 cho từng file dữ liệu và sao chép toàn bộ cây thư mục artifact hợp lệ sang `artifacts/`.
- Tạo file `manifest.json` ghi nhận thời điểm tạo, mã migration mới nhất (`latestMigration`), số dòng và mã băm SHA-256 của từng bảng và artifact.

---

## 2. Kiểm tra phục hồi dữ liệu (Restore Check)

Nhằm đảm bảo an toàn tối đa cho môi trường production và development, lệnh phục hồi kiểm tra áp dụng hàng rào bảo vệ nghiêm ngặt:

### Hàng rào bảo vệ:
- **Chỉ chấp nhận cơ sở dữ liệu `personal_workspace_test`**. Nếu kết nối tới bất kỳ cơ sở dữ liệu nào khác (kể cả dev hay prod), tiến trình lập tức từ chối (`TARGET_DB_MISMATCH`) và ném lỗi.
- Kiểm tra toàn vẹn mã băm SHA-256 của tất cả các file JSONL và artifact trước khi thực hiện bất kỳ thao tác thay đổi cơ sở dữ liệu nào (`BackupHashMismatchError`).

### Lệnh thực thi:
```bash
DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/personal_workspace_test" npm run ai-office-clone:restore-check -- --dir /path/to/backup-dir
```
Nếu không truyền `--dir`, script sẽ tự động tìm bản sao lưu mới nhất trong thư mục `backups/`.

---

## 3. Chính sách lưu trữ & dọn dẹp (Retention & Maintenance)

### Quy tắc lưu trữ:
- **Chỉ dọn dẹp**: Các tệp `runs/RUN-*/stdout.log` và `runs/RUN-*/stderr.log` của các task đã kết thúc (`COMPLETED` hoặc `CANCELLED`) và có thời gian cập nhật cũ hơn `keepDays` (mặc định 30 ngày).
- **Tuyệt đối không xóa**:
  - Không bao giờ xóa tệp của task đang thực thi (`RUNNING`, `QUEUED`, `WAITING_APPROVAL`...).
  - Không bao giờ xóa artifact được tham chiếu trong bất kỳ bản phê duyệt (`AiOfficeCloneApproval`), bản phát hành (`AiOfficeCloneRelease`), hoặc chuyển giao (`AiOfficeCloneHandoff`).
  - Không bao giờ xóa bảng sự kiện (`AiOfficeCloneEvent`) hoặc nhật ký kiểm toán (`AiOfficeCloneAuditLog`).
  - Từ chối mọi đường dẫn symlink hoặc đường dẫn nằm ngoài thư mục gốc (`artifactsRoot`).

### Chế độ bảo trì định kỳ (Daily Maintenance Job):
- Worker bảo trì chỉ chạy chế độ **khảo sát (dry-run)** và ghi kết quả kế hoạch dọn dẹp vào bảng `AiOfficeCloneAuditLog` với action `maintenance.retention_dry_run`. Không tự ý xóa tệp.

### Áp dụng dọn dẹp thực tế:
- Chỉ được gọi qua script quản trị với cờ xác nhận tường minh:
```ts
await applyRetention(items, { confirm: true })
```

---

## 4. Quản lý & Tắt Worker an toàn (Worker Shutdown)

### Biến môi trường điều khiển:
- `AI_OFFICE_CLONE_WORKER_ENABLED=1`: Bật worker xử lý hàng đợi. Mặc định là tắt (0).
- `AI_OFFICE_CLONE_MAINTENANCE_ENABLED=1`: Bật lắng nghe hàng đợi bảo trì `ai-office-clone-maintenance`.

### Quy trình dừng tiến trình:
- Worker hỗ trợ graceful shutdown qua tín hiệu `SIGINT` hoặc `SIGTERM`:
  1. Hủy đăng ký nhận job mới trên hàng đợi `pg-boss` (`offWork`).
  2. Dừng poller Telegram nếu đang chạy.
  3. Dừng bộ định thời giám sát `reaperTimer`.
  4. Đợi các tác vụ đang thực thi hoàn tất trong khoảng thời gian ân hạn.
  5. Đóng kết nối cơ sở dữ liệu Prisma an toàn.

---

## 5. Tích hợp Telegram (Telegram Bot)

### Cấu hình:
- `AI_OFFICE_CLONE_TELEGRAM_BOT_TOKEN`: Token của bot Telegram.
- `AI_OFFICE_CLONE_TELEGRAM_ALLOWLIST`: Danh sách ID người dùng được phép tương tác.
- `AI_OFFICE_CLONE_TELEGRAM_DISABLED=1`: Vô hiệu hóa polling Telegram (mặc định trong test/dev).

### Kiểm tra trạng thái:
- API endpoint quản trị: `GET /api/ai-office-clone/telegram/status`
- Giao diện quản trị: `/ai-office-clone/settings/telegram`
- Trạng thái phản hồi bao gồm: `enabled`, `configured`, `polling`, `allowlistCount`, `botUsername`, `lastPolledAt`, và `lastError`. Toàn bộ token và secret đều được giấu (`redactSecrets`).
