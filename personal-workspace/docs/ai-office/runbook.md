# AI Office — Runbook Vận Hành

Tài liệu hướng dẫn vận hành hệ thống AI Office: sao lưu (backup), phục hồi kiểm tra (restore-check), chính sách lưu trữ (retention), dừng tiến trình worker, và tích hợp Telegram.

---

## 1. Sao lưu dữ liệu (Backup)

Hệ thống cung cấp cơ chế sao lưu độc lập, không phụ thuộc vào tiện ích ngoài (`pg_dump`) và không yêu cầu quyền superuser PostgreSQL.

### Lệnh thực thi:
```bash
npm run ai-office:backup
```
Hoặc chỉ định thư mục đầu ra và thư mục artifacts:
```bash
npm run ai-office:backup -- --out-dir /path/to/backup-dir --artifacts-root /path/to/artifacts
```

### Nguyên lý hoạt động:
- Đọc toàn bộ 18 model bảng `AiOffice*` trong một transaction duy nhất với mức cô lập `RepeatableRead`.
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
DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/personal_workspace_test" npm run ai-office:restore-check -- --dir /path/to/backup-dir
```
Nếu không truyền `--dir`, script sẽ tự động tìm bản sao lưu mới nhất trong thư mục `backups/`.

---

## 3. Chính sách lưu trữ & dọn dẹp (Retention & Maintenance)

### Quy tắc lưu trữ:
- **Chỉ dọn dẹp**: Các tệp `runs/RUN-*/stdout.log` và `runs/RUN-*/stderr.log` của các task đã kết thúc (`COMPLETED` hoặc `CANCELLED`) và có thời gian cập nhật cũ hơn `keepDays` (mặc định 30 ngày).
- **Tuyệt đối không xóa**:
  - Không bao giờ xóa tệp của task đang thực thi (`RUNNING`, `QUEUED`, `WAITING_APPROVAL`...).
  - Không bao giờ xóa artifact được tham chiếu trong bất kỳ bản phê duyệt (`AiOfficeApproval`), bản phát hành (`AiOfficeRelease`), hoặc chuyển giao (`AiOfficeHandoff`).
  - Không bao giờ xóa bảng sự kiện (`AiOfficeEvent`) hoặc nhật ký kiểm toán (`AiOfficeAuditLog`).
  - Từ chối mọi đường dẫn symlink hoặc đường dẫn nằm ngoài thư mục gốc (`artifactsRoot`).

### Chế độ bảo trì định kỳ (Daily Maintenance Job):
- Worker bảo trì chỉ chạy chế độ **khảo sát (dry-run)** và ghi kết quả kế hoạch dọn dẹp vào bảng `AiOfficeAuditLog` với action `maintenance.retention_dry_run`. Không tự ý xóa tệp.

### Áp dụng dọn dẹp thực tế:
- Chỉ được gọi qua script quản trị với cờ xác nhận tường minh:
```ts
await applyRetention(items, { confirm: true })
```

---

## 4. Quản lý & Tắt Worker an toàn (Worker Shutdown)

### Quy trình dừng tiến trình:
- Worker hỗ trợ graceful shutdown qua tín hiệu `SIGINT` hoặc `SIGTERM`:
  1. Hủy đăng ký nhận job mới trên hàng đợi `pg-boss` (`offWork`).
  2. Dừng poller Telegram nếu đang chạy.
  3. Dừng bộ định thời giám sát `reaperTimer`.
  4. Đợi các tác vụ đang thực thi hoàn tất trong khoảng thời gian ân hạn.
  5. Đóng kết nối cơ sở dữ liệu Prisma an toàn.

### Chạy worker trên máy bằng systemd

Worker chạy trên máy, không chạy trong Docker, vì nó gọi CLI agent (claude, agy, codex) trong git worktree trên máy và dùng đăng nhập của máy. Worker dùng **runner thật**: job chạy CLI agent thật và tốn token thật. Dòng log `(fake adapter)` lúc khởi động là chữ cũ ghi cứng, không đúng; runner được chọn qua `isRealSandboxIsolationVerified()` trong `planning.ts`, hiện luôn trả `true`.

Service: systemd user service `personal-workspace-ai-office`. Unit mẫu ở `ops/systemd/personal-workspace-ai-office.service`, bản đang chạy ở `~/.config/systemd/user/`.

- Cài hoặc cài lại (từ `personal-workspace/`): `./tools/install-ai-office-service.sh`
- Trước khi chạy, service đợi DB Docker sẵn sàng ở `127.0.0.1:5433` (tối đa 2 phút), rồi chạy `npm run worker:ai-office` trong `app/` bằng Node 22.
- Giao việc trên web `http://localhost:3010/ai-office`; web phải đang chạy (`docker compose up -d` trong `app/`). Telegram đang tắt.

| Việc | Lệnh |
|---|---|
| Xem trạng thái | `systemctl --user status personal-workspace-ai-office` |
| Xem log trực tiếp | `journalctl --user -u personal-workspace-ai-office -f` |
| Log 100 dòng gần nhất | `journalctl --user -u personal-workspace-ai-office -n 100 --no-pager` |
| Khởi động lại (sau khi sửa code AI Office hoặc `.env`) | `systemctl --user restart personal-workspace-ai-office` |
| Dừng (graceful, tối đa 60 giây) | `systemctl --user stop personal-workspace-ai-office` |
| Bật lại sau khi dừng | `systemctl --user start personal-workspace-ai-office` |
| Tắt hẳn, không tự chạy nữa | `systemctl --user disable --now personal-workspace-ai-office` |
| Nạp lại sau khi sửa file unit | `systemctl --user daemon-reload`, rồi `restart` |

Worker không tự nạp lại code: sửa code AI Office (`src/modules/ai-office/`, `worker/ai-office-main.ts`) thì phải restart.

### Tự khởi động và tự chạy lại

| Tình huống | Cách xử lý | Trạng thái 2026-11-21 |
|---|---|---|
| Đăng nhập vào máy | Service `enabled` nên tự chạy | có |
| Máy khởi động, chưa đăng nhập | Cần linger: chạy một lần `loginctl enable-linger $USER` | chưa bật |
| Worker crash (thoát mã khác 0) | `Restart=on-failure`, chạy lại sau 10 giây | có |
| Lỗi liên tục | Lỗi 10 lần trong 5 phút thì systemd ngừng thử lại (`StartLimitBurst=10`, `StartLimitIntervalSec=300`); sửa lỗi rồi `systemctl --user reset-failed personal-workspace-ai-office` và `start` | có |
| DB chưa lên | `ExecStartPre` đợi tối đa 2 phút; quá thời gian thì service lỗi và systemd thử lại | có |

Job (từng việc giao cho AI Office) cũng tự thử lại: queue `ai-office` của pg-boss thử lại tối đa 3 lần, lần đầu sau 10 giây và các lần sau đợi lâu dần, tối đa 5 job chạy cùng lúc, job chạy quá 15 phút thì bị coi là hết hạn (`AI_OFFICE_QUEUE_DEFINITION` trong `src/server/job-queue/registry.ts`). Mỗi lần thử lại gọi lại CLI agent nên tốn token thêm.

### Khi worker không chạy

1. `systemctl --user status personal-workspace-ai-office`: xem `Active` và mã thoát.
2. `journalctl --user -u personal-workspace-ai-office -n 100 --no-pager`: tìm `Fatal error`.
3. Kiểm DB: `docker compose ps db` trong `app/` phải là `healthy`; nếu không, chạy `docker compose up -d db`.
4. Thiếu `DATABASE_URL`: worker đọc `app/.env` (qua `dotenv`); kiểm biến có trong file, không in giá trị.
5. Sửa xong: `systemctl --user reset-failed personal-workspace-ai-office` rồi `systemctl --user restart personal-workspace-ai-office`.

### Ops agent (tab Services, menu Vận hành)

Ops agent chạy dưới dạng systemd user service `personal-workspace-ops-agent` trên máy host (Node 22, `npm run ops-agent`), chịu trách nhiệm đọc hàng đợi lệnh `ops_commands` và thực thi các thao tác điều khiển Docker / systemd cho tab Services (`/operations/services`). Agent hoàn toàn không dùng LLM và không tốn token.

- **Cài đặt hoặc cài lại** (chạy từ `personal-workspace/`):
  ```bash
  ./tools/install-ops-agent-service.sh
  systemctl --user enable --now personal-workspace-ops-agent
  ```
- Template unit nằm ở `ops/systemd/personal-workspace-ops-agent.service` (`Restart=always`, đợi DB cổng 5433 trước khi khởi động).

| Việc | Lệnh |
|---|---|
| Xem trạng thái | `systemctl --user status personal-workspace-ops-agent` |
| Xem log trực tiếp | `journalctl --user -u personal-workspace-ops-agent -f` |
| Log 100 dòng gần nhất | `journalctl --user -u personal-workspace-ops-agent -n 100 --no-pager` |
| Khởi động lại (sau khi sửa code ops agent) | `systemctl --user restart personal-workspace-ops-agent` |
| Dừng tiến trình | `systemctl --user stop personal-workspace-ops-agent` |
| Bật lại sau khi dừng | `systemctl --user start personal-workspace-ops-agent` |
| Tắt hẳn, không tự chạy nữa | `systemctl --user disable --now personal-workspace-ops-agent` |
| Nạp lại sau khi sửa file unit | `systemctl --user daemon-reload && systemctl --user restart personal-workspace-ops-agent` |

#### Khi tab Services báo agent mất kết nối

1. Kiểm tra trạng thái service: `systemctl --user status personal-workspace-ops-agent`.
2. Kiểm tra log gần nhất: `journalctl --user -u personal-workspace-ops-agent -n 100 --no-pager`.
3. Kiểm tra database: DB Docker phải đang hoạt động ở cổng 5433 (`docker compose ps db` trong `app/`). Agent cần kết nối DB để cập nhật trạng thái heartbeat và nhận lệnh.
4. Nếu service gặp lỗi: chạy `systemctl --user reset-failed personal-workspace-ops-agent` rồi `systemctl --user restart personal-workspace-ops-agent`.
5. Heartbeat & lệnh hết hạn: Agent cập nhật heartbeat mỗi 5 giây. Nếu quá 15 giây không có heartbeat, UI báo agent offline. Lệnh ở trạng thái `queued` quá 60 giây sẽ tự chuyển thành `expired`, tránh chạy bất ngờ khi agent kết nối lại.

#### Nguyên tắc an toàn

- **Quyền hạn:** Chỉ tài khoản admin mới được truy cập `/operations/services` và gửi lệnh ops.
- **Registry cố định:** Agent chỉ chạy các service và action nằm trong danh sách định sẵn (`src/modules/runtime-ops/registry.ts`). Lệnh được gọi trực tiếp bằng `execFile` (không qua shell), tuyệt đối không nhận lệnh tùy ý từ người dùng hay DB.
- **Bảo toàn dữ liệu:** Không bao giờ chạy lệnh `down -v` hoặc xóa volume database.
- **Bao phủ profile:** Lệnh Docker luôn kèm đủ mọi profile (`--profile muse --profile crawl --profile tts --profile prod`).
- **Giới hạn & dọn dẹp output:** Log đầu ra được lọc mã bí mật (`redactSecrets`) và giới hạn tối đa 256 KB. Bản ghi lệnh log tự động dọn dẹp sau 1 giờ, các lệnh khác lưu tối đa 90 ngày.

---

## 5. Tích hợp Telegram (Telegram Bot)

### Cấu hình:
- `AI_OFFICE_TELEGRAM_BOT_TOKEN`: Token của bot Telegram.
- `AI_OFFICE_TELEGRAM_ALLOWLIST`: Danh sách ID người dùng được phép tương tác.
- `AI_OFFICE_TELEGRAM_DISABLED=1`: Vô hiệu hóa polling Telegram (mặc định trong test/dev).

### Kiểm tra trạng thái:
- API endpoint quản trị: `GET /api/ai-office/telegram/status`
- Giao diện quản trị: `/ai-office/settings/telegram`
- Trạng thái phản hồi bao gồm: `enabled`, `configured`, `polling`, `allowlistCount`, `botUsername`, `lastPolledAt`, và `lastError`. Toàn bộ token và secret đều được giấu (`redactSecrets`).

## Planning và workflow của task

Pipeline planning chọn các stage trong `app/src/modules/ai-office/planning.ts`. Mọi request chạy `requirements`, `architecture` và `planning`. Khi request có `requiresUi`, pipeline chạy thêm `ui-design` và `design-validation`. Đổi thứ tự trong YAML workflow không đổi danh sách stage planning này.

Các file `ai-office/config/workflows/*.yaml` định nghĩa stage cho workflow của task. Khi planning, danh sách ID và mô tả workflow được đưa vào prompt để agent chọn workflow cho từng task. Nếu task chọn ID không có trong danh sách đã nạp, hệ thống dùng workflow hợp lệ của request hoặc `full-sdlc` và ghi cảnh báo. Nếu không nạp được danh sách, hệ thống chấp nhận workflow của request và tiếp tục planning.

`requiresUi` của task được ưu tiên khi có giá trị, sau đó đến giá trị của request và mặc định là `false`. Các điều kiện `when` trong workflow quyết định stage tương ứng có được chạy cho task hay không.

## Kiểm tra cấu hình AI Office

Chạy từ thư mục `app/`:

- `npm run ai-office:validate-config` kiểm tra workflow, profile mặc định và skill đang bật, gồm đường dẫn, CLI và SHA-256. Lệnh trả mã lỗi khi phát hiện vấn đề. Skill plugin phải có tại đường dẫn được đăng ký trên máy chạy lệnh.
- `npm run ai-office:compare-profiles` đọc profile mặc định trong DB và liệt kê các trường khác với `profiles.yaml`. Profile riêng theo project không nằm trong báo cáo. Lệnh chỉ đọc và giữ nguyên dữ liệu.
