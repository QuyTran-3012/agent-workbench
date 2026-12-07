# Tổng quan runtime: Docker và trên máy

Trang này cho biết thành phần nào chạy trong Docker, thành phần nào chạy thẳng trên máy (Ubuntu), cách bật và cách làm việc hằng ngày. Lệnh và biến môi trường đầy đủ xem [local-setup.md](local-setup.md).

Trạng thái ghi ngày 2026-11-21. Xem trạng thái hiện tại bằng các lệnh ở mục [Kiểm tra trạng thái](#kiểm-tra-trạng-thái).

## Trong Docker Compose

File: [`app/docker-compose.yml`](../app/docker-compose.yml). Mọi lệnh `docker compose` chạy từ `personal-workspace/app/`.

| Service | Profile | Cổng | Image / Dockerfile | Việc | 2026-11-21 |
|---|---|---|---|---|---|
| `db` | mặc định | `127.0.0.1:5433` | `postgres:17` | DB `personal_workspace` và `personal_workspace_test` | đang chạy |
| `migrate` | mặc định | – | `Dockerfile.dev` | `npm ci`, `db:generate`, `db:deploy` rồi thoát | tắt |
| `web` | mặc định | `3010` | `Dockerfile.dev` | Next dev server | tắt |
| `worker-studio-ai` | mặc định | – | `Dockerfile.dev` | Worker AI của Studio (viết kịch bản Philosophy, kiểm tra bằng AI) | tắt |
| `worker-render` | mặc định | – | `Dockerfile.dev` | Render Remotion (Chrome) | tắt |
| `worker-prompts` | `crawl` | – | `Dockerfile.dev` | Crawl prompt và lịch hằng ngày | tắt |
| `cit-voice` | `tts` | 8001 (nội bộ) | `docker/cit-voice/Dockerfile` | Dịch vụ TTS CIT (CPU) | tắt |
| `worker-tts` | `tts` | – | `Dockerfile.dev` | Worker đọc giọng, gọi `cit-voice` | tắt |
| `desktop` | `muse` | `127.0.0.1:6080` | `docker/desktop/Dockerfile` | Xvfb và noVNC cho trình duyệt có giao diện | tắt |
| `vnc-gate` | `muse` | `127.0.0.1:6081` | `docker/vnc-gate/Caddyfile` | Cổng có mật khẩu trước noVNC, cho truy cập từ xa qua Cloudflare Tunnel | tắt |
| `worker-muse-session` | `muse` | – | `Dockerfile.dev` | Phiên đăng nhập Muse | tắt |
| `worker-muse-clips` | `muse` | – | `Dockerfile.dev` | Tạo clip Muse | tắt |
| `worker-main` | `muse` | – | `Dockerfile.dev` | Worker Studio cũ (lane `main`, `login`, `render`), đăng nhập TikTok | tắt |
| `web-prod` | `prod` | `3000` | `Dockerfile` | Bản build production để thử | tắt |

Volume: `db-data` (dữ liệu DB), `app-node-modules`, `app-next`, `x11-socket`. Dữ liệu nặng (profile trình duyệt, cache model CIT, file render) nằm ở `$CLAUDE_STORAGE_LOCAL`, được mount vào container.

## Trên máy (ngoài Docker)

| Thành phần | Chạy thế nào | Ghi chú | 2026-11-21 |
|---|---|---|---|
| AI Office worker | systemd user service `personal-workspace-ai-office` | Gọi CLI agent (claude/agy/codex) trong git worktree trên máy, nên không đưa vào Docker. Chờ DB cổng 5433 rồi mới chạy `npm run worker:ai-office` | đang chạy |
| Ops agent | systemd user service `personal-workspace-ops-agent` | Chạy trên máy để thực thi lệnh Docker/systemd cho tab Services trong menu Vận hành. Chờ DB cổng 5433 rồi mới chạy `npm run ops-agent`. Không dùng LLM, không tốn token | đang chạy |
| Postgres cài trên máy | systemd `postgresql`, cổng `127.0.0.1:5432` | App không còn dùng; giữ dự phòng đến bước O2 (sau 2026-11-28 thì tắt, giữ dữ liệu) | đang chạy |
| Lệnh dev (`npm test`, `typecheck`, `lint`, `build`, Prisma) | Node 22 trên máy, trong `app/` | Kết nối DB Docker qua `localhost:5433` (`DATABASE_URL`, `DATABASE_URL_TEST` trong `app/.env`) | chạy khi cần |
| Graphify | [`tools/graphify.sh`](../tools/graphify.sh), venv `.tools/graphify/.venv` | Chỉ AST, không dùng LLM; chạy `update .` sau khi sửa code | chạy khi cần |
| CLI agent (claude, agy, codex) | Trên máy | AI Office worker gọi, hoặc người dùng tự chạy | – |

Muốn AI Office tự chạy sau khi khởi động máy mà không cần đăng nhập, chạy một lần: `loginctl enable-linger $USER` (chưa bật).

## Services trong menu Vận hành

Trang `/operations/services` (tab Services, menu Vận hành, chỉ admin) hiển thị bảng trạng thái thời gian thực của mọi service Docker Compose và 2 user service systemd (`personal-workspace-ai-office`, `personal-workspace-ops-agent`), tự làm mới mỗi 5 giây. Bảng bao gồm trạng thái container/systemd cùng hai cột theo dõi tác vụ: **Job đang chạy** và **Job xong gần nhất** (lấy từ API worker). Các đường dẫn cũ (`/ai-office/runtime`, `/ai-office/jobs`) tự động chuyển hướng sang trang mới tương ứng.

- **Thao tác:** Các nút restart, stop, start và xem log (200, 500 hoặc 1000 dòng); nút "Khởi động lại tất cả worker" cho các worker đang chạy và AI Office. Riêng `db` và `migrate` chỉ xem log và trạng thái (không có nút restart/stop); `ops-agent` chỉ hiển thị trạng thái.
- **Yêu cầu ops agent:** Lệnh từ web được ghi vào database (`ops_commands`) và cần service `personal-workspace-ops-agent` đang chạy trên máy để thực thi qua `execFile`. Agent quét lệnh mỗi 1 giây và gửi heartbeat mỗi 5 giây; nếu mất heartbeat quá 15 giây, giao diện sẽ báo agent offline và lệnh chờ quá 60 giây sẽ tự hết hạn.
- **Hộp thoại xác nhận:** Hiện trước mọi lệnh stop, trước "restart tất cả worker", và trước restart các service có cảnh báo: `web` (trang mất kết nối vài giây), `worker-main`/`worker-muse-*` (phiên Muse/TikTok có thể phải đăng nhập lại), `ai-office` (job AI Office đang chạy bị dừng rồi thử lại). Restart/start service khác gửi ngay.
- **Kế hoạch chi tiết:** Xem [plans/runtime-ops-plan.md](plans/runtime-ops-plan.md) và [plans/operations-menu-plan.md](plans/operations-menu-plan.md).

## Jobs trong menu Vận hành

Trang `/operations/jobs` (tab Jobs, menu Vận hành, chỉ admin, chỉ đọc) dùng để theo dõi tiến độ các tác vụ nền và hàng đợi. Đường dẫn cũ `/ai-office/jobs` tự động chuyển hướng về `/operations/jobs` (khi có tham số `?view=workers` sẽ chuyển hướng về `/operations/services`). Dữ liệu được tổng hợp từ `studio_jobs`, `pgboss.job`, `crawl_batches`/`crawl_source_runs`, `ai_office_agent_runs` và snapshot từ tab Services qua module `app/src/modules/jobs-monitor/` (API `GET /api/ai-office/jobs` và `GET /api/ai-office/jobs/workers`).

Ba khung nhìn (view) (khung nhìn Workers trước đây đã chuyển sang trang Services tại `/operations/services`):
- **Đang chạy (Running):** Hiển thị các job hoặc batch đang chạy (`running`), job có trạng thái `unknown`, hoặc job bị nghi ngờ treo (`stale`).
- **Hàng đợi (Queue):** Hiển thị các job đang chờ xử lý (`queued`).
- **Lịch sử (History):** Hiển thị các job đã kết thúc ở trạng thái cuối (`succeeded`, `partial`, `failed`, `cancelled`), hỗ trợ phân trang theo con trỏ và bộ lọc. Dữ liệu lịch sử được lấy trực tiếp từ các bảng nguồn (`studio_jobs`, `crawl_batches`, `ai_office_*`) chứ không dựa vào `pgboss.job` vì pg-boss tự động dọn dẹp (prune) các dòng job đã xong theo chu kỳ retention.

### Từ vựng trạng thái (Status vocabulary)
Các nguồn dữ liệu khác nhau được chuẩn hóa về tập trạng thái chuẩn:
- `queued`: Đang xếp hàng chờ worker tiếp nhận.
- `running`: Đang được thực thi.
- `succeeded`: Hoàn thành thành công.
- `partial`: Hoàn thành một phần (dùng cho crawl batch khi có một số nguồn crawl thành công nhưng một số nguồn khác lỗi).
- `failed`: Thất bại.
- `cancelled`: Đã bị hủy.
- `unknown`: Trạng thái lạ hoặc chưa được định nghĩa từ nguồn dữ liệu gốc, không giấu mà hiển thị rõ để admin nhận biết.

### Phát hiện job treo (Stuck / Stale)
Bản hiện tại là chế độ chỉ đọc (read only), không tự can thiệp dọn dẹp mà hiển thị huy hiệu (badge) cảnh báo khi phát hiện bất thường:
- **Nguyên nhân treo (`stale`):**
  - `heartbeat`: Job đang ở trạng thái `running` nhưng không còn dấu hiệu hoạt động (`heartbeat_at` hoặc `started_at`) vượt quá ngưỡng thời gian cho phép (stale threshold). Ngưỡng mặc định là 180 giây (3 phút). Riêng các job đăng nhập trình duyệt tương tác dài (`muse_login`, `tiktok_login`), ngưỡng là 660 giây (11 phút). Job `running` thiếu cả hai mốc thời gian cũng bị tính là treo heartbeat.
  - `queue-mismatch`: Trạng thái giữa bảng nghiệp vụ (`studio_jobs`) và hàng đợi thật (`pgboss.job`) không đồng nhất (ví dụ: bảng nghiệp vụ báo `running` nhưng pg-boss đã kết thúc, hoặc bảng nghiệp vụ đã kết thúc nhưng pg-boss vẫn báo `queued`/`running`). Khi cả hai lý do cùng xảy ra, `queue-mismatch` được ưu tiên hiển thị trước.
- **Cách xử lý khi job bị treo:**
  1. Sang tab **Services** (`/operations/services`) kiểm tra container hoặc service worker phụ trách queue tương ứng xem còn sống hay gặp sự cố.
  2. Khởi động lại worker bị lỗi (bằng nút Restart trên tab Services hoặc lệnh qua CLI/systemd).
  3. Thử lại (retry) tác vụ trực tiếp từ chính trang chức năng của job đó (ví dụ: trang Studio, trang Crawl, hoặc phiên đăng nhập).
- **Kế hoạch chi tiết:** Xem [plans/ai-office-jobs-monitor-plan.md](plans/ai-office-jobs-monitor-plan.md) và [plans/operations-menu-plan.md](plans/operations-menu-plan.md).

## Cách chạy

Từ `personal-workspace/app/`:

```bash
docker compose up -d                                   # db, migrate, web, worker-studio-ai, worker-render
docker compose --profile tts --profile crawl up -d     # thêm TTS và crawl
docker compose --profile muse up -d                    # Muse/TikTok: chỉ khi đã đăng nhập lại qua noVNC
docker compose ps                                      # xem trạng thái
docker compose logs -f web                             # xem log một service
docker compose up -d --build                           # build lại image sau khi đổi Dockerfile hoặc package.json
docker compose stop                                    # dừng, giữ dữ liệu
```

Không dùng `docker compose down -v`: lệnh này xóa volume `db-data`, tức là mất DB.

Mở web: `http://localhost:3010`. noVNC (profile `muse`): `http://localhost:6080/vnc.html`; từ xa qua `https://vnc.quytran-studio.site` (`vnc-gate`, có mật khẩu).

AI Office:

```bash
systemctl --user status personal-workspace-ai-office
journalctl --user -u personal-workspace-ai-office -f
systemctl --user restart personal-workspace-ai-office
```

Cài lại service: [`tools/install-ai-office-service.sh`](../tools/install-ai-office-service.sh) (unit mẫu ở [`ops/systemd/`](../ops/systemd/)). Vận hành đầy đủ (tự khởi động, tự chạy lại, xử lý lỗi): [ai-office/runbook.md](ai-office/runbook.md), mục "Chạy worker trên máy bằng systemd". Worker dùng runner thật, tức là gọi CLI agent thật và tốn token thật.

## Cách làm việc hằng ngày

1. Bật `db` và nhóm mặc định (`docker compose up -d`). Code trong repo được mount vào container, nên sửa file là `web` tự nạp lại, không cần build lại.
2. Worker không tự nạp lại code: sửa code worker thì `docker compose restart <service>`. Sửa code AI Office thì `systemctl --user restart personal-workspace-ai-office`. Các thao tác restart này cũng có thể thực hiện trực tiếp từ tab Services trong menu Vận hành (`/operations/services`).
3. Sửa `schema.prisma`: chạy `npm run db:migrate -- --name <tên>` trên máy (DB ở 5433), rồi `docker compose restart web` và restart các worker liên quan.
4. Kiểm tra trên máy, trong `app/`: lúc đang code chỉ chạy `npx vitest run <file>` và `npm run typecheck`; trước khi commit chạy `npm run lint`, `npm test`, `npm run build`. Test tích hợp chỉ dùng `personal_workspace_test`.
5. Sau khi sửa code: `./tools/graphify.sh update .` (chạy từ `personal-workspace/`).
6. Profile `muse`: đăng nhập lại Muse/TikTok qua noVNC trước. Không bật khi DB thiếu tài khoản Muse thật, vì `worker-main` xóa những profile Muse không có trong DB.

## Kiểm tra trạng thái

```bash
cd personal-workspace/app && docker compose ps -a
systemctl --user is-active personal-workspace-ai-office
systemctl --user is-active personal-workspace-ops-agent
systemctl is-active postgresql
```

## Tài liệu liên quan

- [local-setup.md](local-setup.md): lần đầu thiết lập, service và profile, đăng nhập noVNC, lệnh vận hành, AI Office systemd, biến môi trường.
- [plans/runtime-ops-plan.md](plans/runtime-ops-plan.md): thiết kế chức năng Runtime ban đầu và ops agent.
- [plans/ai-office-jobs-monitor-plan.md](plans/ai-office-jobs-monitor-plan.md): thiết kế màn hình Jobs monitor ban đầu.
- [plans/operations-menu-plan.md](plans/operations-menu-plan.md): tách menu Vận hành (Services, Jobs) khỏi AI Office.
- [plans/docker-dev-environment-plan.md](plans/docker-dev-environment-plan.md): lý do và thiết kế môi trường Docker.
- [../AGENTS.md](../AGENTS.md): rule của dự án, mục Commands và Graphify.
- [../../docs/setup/migrate-windows-to-ubuntu.md](../../docs/setup/migrate-windows-to-ubuntu.md): chuyển từ Windows sang Ubuntu.
- [prompt-crawl/prompt-crawl-runbook.md](prompt-crawl/prompt-crawl-runbook.md): vận hành crawler.
- [ai-office/runbook.md](ai-office/runbook.md): vận hành AI Office.
