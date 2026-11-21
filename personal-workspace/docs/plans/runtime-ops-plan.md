# Plan: trang Runtime trong AI Office (ops agent)

Trạng thái: **đã duyệt 2026-11-21**, giao agy (`gemini-3.8-flash-medium`) qua `.delegate/tasks/2026-11-21-runtime-ops/`.

Chỉnh khi duyệt: web gửi lệnh qua API route (`POST`) thay cho server action, theo mẫu các route AI Office; agent quét `ops_commands` mỗi giây thay cho LISTEN/NOTIFY (bảng nhỏ, ít code hơn); giữ `redactSecrets` ở chỗ cũ và import thẳng; T6 chỉ là tài liệu, phần cài và chạy thật do Claude làm (O1).

## Mục tiêu

Thêm tab **Runtime** trong AI Office (`/ai-office/runtime`, chỉ admin): một bảng như `docs/runtime-overview.md`, cho xem trạng thái mọi service (Docker và systemd), restart, stop, start và xem log ngay trên web, thay cho việc gõ lệnh `docker compose` hay `systemctl`.

## Đã chốt

- **Cách A: ops agent trên máy.** Một service systemd user mới, `personal-workspace-ops-agent`, chạy cạnh AI Office. Web chỉ đọc và ghi DB; agent là bên duy nhất chạy lệnh `docker` và `systemctl`.
- **TypeScript**, chạy bằng `tsx` như các worker khác, dùng chung Prisma client và schema của app.
- Không mount `docker.sock` vào container và không gộp vào worker AI Office.

## Mặc định cần xác nhận khi duyệt

1. `db`: chỉ hiện trạng thái và log, **không có nút** restart/stop.
2. Log: xem N dòng cuối (200/500/1000), có nút làm mới và tùy chọn tự làm mới 3 giây; không stream liên tục kiểu `-f`.
3. Agent tự hiện trong bảng nhưng không có nút nào (không tự restart mình từ web).

## Kiến trúc

```
Trình duyệt ──(POST lệnh / GET 5s)    ──> web (Docker) ──> DB: ops_commands, ops_service_status
                                                              ▲            │ quét mỗi 1 giây
                                                              │            ▼
                                                  ops agent (systemd user, trên máy)
                                                  ├─ docker compose ps/restart/stop/up/logs
                                                  └─ systemctl --user / journalctl --user
```

- **Agent ghi trạng thái:** cứ 5 giây chạy `docker compose ... ps -a --format json` và `systemctl --user show personal-workspace-ai-office ...`, rồi upsert vào `ops_service_status`. Agent cũng ghi heartbeat của chính nó.
- **Web gửi lệnh:** `POST /api/ai-office/runtime/commands` chèn một dòng vào `ops_commands`. Agent quét bảng mỗi giây, claim lệnh bằng `FOR UPDATE SKIP LOCKED`, chạy, rồi ghi kết quả.
- **Lệnh cũ không chạy:** lệnh `queued` quá 60 giây (ví dụ agent đang tắt) bị đánh `expired`. Agent bật lại sẽ không restart bất ngờ.
- **Một lệnh mỗi service:** web từ chối lệnh mới khi service đó còn lệnh `queued`/`running`.
- **Trang web:** client gọi `GET /api/ai-office/runtime` mỗi 5 giây; heartbeat của agent cũ hơn 15 giây thì hiện banner "Ops agent không chạy, trạng thái có thể cũ". SSE qua module `realtime` để sau, không làm vòng này.

## Danh sách service (registry trong code)

`src/modules/runtime-ops/registry.ts` là nguồn sự thật duy nhất, web và agent cùng import. Không đọc danh sách lệnh từ DB hay từ request.

| id | Loại | Profile | Cổng | Hành động |
|---|---|---|---|---|
| `db` | docker | mặc định | 5433 | log |
| `migrate` | docker | mặc định | – | log |
| `web` | docker | mặc định | 3010 | restart, log (cảnh báo: trang mất kết nối vài giây) |
| `worker-studio-ai`, `worker-render` | docker | mặc định | – | restart, stop, start, log |
| `worker-prompts` | docker | `crawl` | – | restart, stop, start, log |
| `cit-voice`, `worker-tts` | docker | `tts` | – | restart, stop, start, log |
| `desktop` | docker | `muse` | 6080 | restart, stop, start, log |
| `worker-muse-session`, `worker-muse-clips`, `worker-main` | docker | `muse` | – | restart, stop, start, log (dialog nhắc rule profile Muse) |
| `web-prod` | docker | `prod` | 3000 | stop, start, log |
| `ai-office` | systemd `personal-workspace-ai-office` | – | – | restart, stop, start, log |
| `ops-agent` | systemd `personal-workspace-ops-agent` | – | – | chỉ trạng thái |

Nhóm **Restart tất cả worker** gồm các service `worker-*` đang chạy và `ai-office`.

Lệnh chạy bằng `execFile` (không qua shell), argv dựng từ registry:

| Hành động | Docker | systemd |
|---|---|---|
| restart | `docker compose <mọi profile> restart <svc>` | `systemctl --user restart <unit>` |
| stop | `docker compose <mọi profile> stop <svc>` | `systemctl --user stop <unit>` |
| start | `docker compose <mọi profile> up -d --no-build --no-deps <svc>` (tạo container nếu chưa có) | `systemctl --user start <unit>` |
| log | `docker compose <mọi profile> logs --no-color --tail <N> <svc>` | `journalctl --user -u <unit> -n <N> --no-pager -o short-iso` |

`<mọi profile>` = `--profile muse --profile crawl --profile tts --profile prod`, chạy trong `personal-workspace/app/`. Timeout 120 giây mỗi lệnh. Không bao giờ chạy `down`, `-v`, `rm`, `build` hay sửa `.env`.

## Ánh xạ trạng thái

| Badge | Docker | systemd |
|---|---|---|
| 🟢 Đang chạy | `running`, health `healthy` hoặc không có healthcheck | `active/running` |
| 🟡 Đang khởi động | `running` + health `starting` | `activating` |
| 🟠 Không khỏe | `running` + `unhealthy` | – |
| 🔴 Lỗi | `restarting` (crash loop), hoặc `exited` mã khác 0 mà không phải do lệnh stop | `failed` |
| ⚪ Đã dừng | `exited` sau lệnh stop, hoặc `created` | `inactive` |
| ✔ Đã xong | `migrate` `exited` mã 0 | – |
| ? Không rõ | Không có trong `ps` (profile chưa từng bật) | unit không tồn tại |

Kèm theo: thời gian chạy, số lần restart (`RestartCount` / `NRestarts`), mã thoát gần nhất.

## Dữ liệu (migration cộng thêm, không xóa gì)

- `ops_service_status`:
  - `service_id` (PK)
  - `state`, `detail` (chuỗi Status gốc)
  - `started_at`, `restart_count`, `exit_code`
  - `updated_at`
  - Heartbeat của agent là dòng có `service_id = 'ops-agent'`.
- `ops_commands`:
  - `id`, `service_id` (hoặc `all-workers`)
  - `action` (`restart`/`stop`/`start`/`logs`), `lines`
  - `status` (`queued`/`running`/`succeeded`/`failed`/`expired`)
  - `requested_by` (user id), `requested_at`, `started_at`, `finished_at`
  - `output` (đã che secret, tối đa 256 KB), `error`
- Dọn dẹp:
  - Dòng `logs` xóa sau 1 giờ.
  - Lệnh restart/stop/start giữ 90 ngày, làm lịch sử thao tác.
  - Agent tự dọn mỗi giờ.

## Bảo mật

- Trang và API route đều kiểm tra `isAdmin`, giống các trang AI Office khác; layout không phải lớp kiểm tra duy nhất.
- `service_id` và `action` được kiểm tra với registry hai lần: ở API route và ở agent. `lines` phải nằm trong danh sách 200/500/1000.
- Log chạy qua `redactSecrets` (import từ `ai-office/adapters/claude.ts`) trước khi ghi DB. Không bao giờ đọc hay trả về `.env`.
- Agent chạy với env tối thiểu: `PATH`, `HOME`, `XDG_RUNTIME_DIR`, `DBUS_SESSION_BUS_ADDRESS` (cho `systemctl --user`), `DATABASE_URL`. Agent không có API key nào.
- Lý do chấp nhận: user đã thuộc nhóm `docker` và có quyền systemd user. Agent không thêm quyền mới, chỉ giới hạn lại thành vài lệnh cố định.

## Giao diện

- Tab **Runtime** thêm vào `MAIN` trong `src/components/ai-office/ai-office-nav.tsx`, sau Batches. Nhãn vi/en trong `src/lib/i18n.ts`.
- Bảng shadcn có các cột: Service (tên và mô tả) · Chạy ở (Docker + profile / Máy) · Cổng · Trạng thái (badge) · Thời gian chạy / số lần restart · Hành động.
- Lọc nhanh: Tất cả · Đang lỗi · Đã dừng.
- Nút đầu trang: **Restart tất cả worker**, kèm popover "sửa gì thì restart gì" (lấy từ bảng trong `runtime-overview.md`).
- **Dialog xác nhận** cho stop và restart. Restart `ai-office` thì báo số job AI Office đang chạy, vì job sẽ bị dừng và thử lại.
- Nút đang chờ lệnh thì hiện spinner và bị khóa. Kết quả hiện bằng toast (thành công hoặc lỗi kèm `error`).
- **Dialog log:**
  - Chọn số dòng, nút làm mới, công tắc tự làm mới 3 giây.
  - Font mono, cuộn xuống cuối, nút sao chép.
  - Mở dialog là tạo lệnh `logs`, rồi gọi lại 500 ms một lần cho đến khi xong (tối đa 10 giây).
- Responsive: dưới `md` bảng chuyển thành thẻ.

## Task

| ID | Việc | File chính | Phụ thuộc |
|---|---|---|---|
| T1 | Prisma: hai bảng mới và migration cộng thêm | `prisma/schema.prisma`, `prisma/migrations/…` | – |
| T2 | Module `src/modules/runtime-ops/`: registry, dựng argv, parse `docker compose ps --format json` và `systemctl show`, ánh xạ trạng thái, repository (tạo lệnh, claim, hết hạn, dọn dẹp, upsert trạng thái). Unit test và integration test trên `personal_workspace_test` | `src/modules/runtime-ops/*` | T1 |
| T3 | Agent `worker/ops-agent.ts` và script `ops-agent`: vòng trạng thái, quét lệnh mỗi giây, `execFile` có timeout, graceful shutdown. Unit systemd `ops/systemd/personal-workspace-ops-agent.service` và `tools/install-ops-agent-service.sh` | `worker/ops-agent.ts`, `package.json`, `ops/systemd/`, `tools/` | T2 |
| T4 | API: `GET /api/ai-office/runtime` (trạng thái, heartbeat, lệnh đang chờ), `POST .../commands` tạo lệnh, `GET .../commands/[id]` (cho log). Test quyền admin và test từ chối id/action lạ | `src/app/api/ai-office/runtime/**` | T2 |
| T5 | UI: trang `/ai-office/runtime`, bảng, dialog xác nhận, dialog log, tab nav, i18n. Test render các component | `src/app/(app)/ai-office/runtime/*`, `src/components/ai-office/runtime-*.tsx`, `ai-office-nav.tsx`, `src/lib/i18n.ts` | T4 |
| T6 | Cập nhật tài liệu: `docs/runtime-overview.md`, `docs/ai-office/runbook.md`, `docs/local-setup.md`, `context.md` | docs, `context.md` | T3, T5 |
| O1 | Claude: cài agent, kiểm tra thật trên máy, gate đầy đủ | không sửa file | T1–T6 |

T3 và T4 chạy song song được sau T2 (khác file).

## Kiểm tra

- Trong lúc làm: `npx vitest run <file test vừa sửa>` và `npm run typecheck`.
- Trước khi commit: `npm run lint`, `npm test`, `npm run build`.
- Chạy thật (T6) trên stack đang chạy:
  1. Bảng khớp với `docker compose ps -a` và `systemctl --user status`.
  2. Restart `worker-render` thì thời gian chạy về 0 và `docker compose ps` xác nhận.
  3. Stop rồi Start `worker-prompts`.
  4. Restart `ai-office` thì `journalctl` có dòng khởi động mới.
  5. Log `cit-voice` 200 dòng hiện đủ, không có secret.
  6. Tắt agent thì trang hiện banner, lệnh tạo lúc đó chuyển `expired` sau 60 giây và không chạy khi agent bật lại.
  7. User không phải admin thì nhận 404 ở trang và lỗi ở action/API.
- Sau khi xong: `./tools/graphify.sh update .`.

## Ngoài phạm vi

- Build image, `down`, xóa volume, sửa `.env` hay unit systemd từ web.
- Stream log liên tục, lịch sử log dài hạn, cảnh báo qua Telegram.
- Sửa dòng log `(fake adapter)` của AI Office (việc nhỏ riêng).
- Điều khiển dev server ngoài stack (ví dụ `mekong-contractors/demo` ở cổng 3000).
