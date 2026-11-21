# Chạy personal-workspace trên máy local

Sổ tay cài đặt và chạy app trên máy Windows của người dùng. Rule bắt buộc (lệnh được chạy, cấm in secret, cấm reset DB) nằm trong `../AGENTS.md`; file này chỉ ghi chi tiết cài đặt.

## Node

App cần Node 22; Node mặc định trên máy (20.3.1) quá cũ. Trong Git Bash, chạy từ `app/`:

```bash
export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"
```

## PostgreSQL 17 trên Windows

- Cài thẳng trên Windows, service `postgresql-17`, cổng 5432.
- Thư mục dữ liệu: `D:\claude-storage-local\postgres\17\data` (ngoài git).
- App dùng database và role `personal_workspace` qua `DATABASE_URL` trong `app/.env` (không commit).
- Test tích hợp dùng database riêng `personal_workspace_test` qua `DATABASE_URL_TEST`, không bao giờ dùng database dev.
- `psql` nằm ở `/c/Program Files/PostgreSQL/17/bin/psql.exe` (không có trong PATH).
- Mật khẩu superuser nằm trong `D:\claude-storage-local\postgres\superuser.secret`. Không đọc, in hay chép file này.

## `dev-local.bat`

Chạy từ `personal-workspace/`. Script:

1. Báo lỗi nếu thiếu `app/.env`.
2. Bật service `postgresql-17` nếu đang tắt (có thể cần terminal admin).
3. `npm ci` nếu chưa có `node_modules`, rồi `db:generate` và `db:deploy` (không chạy `db:migrate`).
4. Chạy nền bốn worker Studio (`worker:studio-ai`, `worker:muse-session`, `worker:muse-clips`, `worker:render`) và `npm run worker:prompts` (crawler prompt; bỏ qua khi `PROMPT_WORKER_DISABLED=1`), `npm run worker` (worker cũ, lane login/TikTok) và `worker:ai-office` (adapter giả; bỏ qua khi `PROMPT_WORKER_DISABLED=1`).
5. Chạy `next dev -H 0.0.0.0 -p 3010`: máy khác trong mạng LAN mở được bằng IP.

`dev-local.bat` còn bật dịch vụ CIT Voice tại `127.0.0.1:8001` và worker `worker:tts` để đọc giọng. Đặt `CIT_DISABLED=1` để bỏ qua cả hai. Dịch vụ dùng Python trong `services/cit-voice/.venv/`; trên máy mới chạy `./tools/cit-voice.ps1 setup` trước (cần `uv`). Trên Linux dùng `./tools/cit-voice.sh` và `./dev-local.sh` (xem `docs/setup/migrate-windows-to-ubuntu.md` ở gốc repo). Kiểm tra bằng `./tools/cit-voice.ps1 health`, hoặc bật riêng bằng `./tools/cit-voice.ps1 start`. Nếu CIT đã trả health thành công, lệnh start giữ nguyên dịch vụ đang chạy.

## Worker Studio trên pg-boss

Web cộng năm tiến trình độc lập, mỗi tiến trình một lệnh `npm run` (từ `app/`, Node 22):

| Lệnh | Queue | Giới hạn toàn cục |
|---|---|---|
| `worker:muse-session` | `studio-muse-session` | 1 |
| `worker:muse-clips` | `studio-muse-clips` | 3 |
| `worker:render` | `studio-render` | 2 (Remotion `concurrency` mặc định 2, đổi bằng `STUDIO_RENDER_CONCURRENCY` 1..4) |
| `worker:studio-ai` | `studio-ai` | 3 |
| `worker:prompts` | không dùng pg-boss | crawler có hàng đợi, lease và lịch riêng |

- Các script dùng `tsconfig.worker.json` (thay `server-only` bằng stub). Không dùng `--conditions=react-server` cho render vì Remotion cần bản React đầy đủ.
- Khởi động: cả bốn tiến trình có thể lên cùng lúc. pg-boss tự khóa khi migrate schema và đăng ký queue lặp lại được; đã kiểm bằng tiến trình thật (`tests/worker-platform/`). Mỗi tiến trình khi lên còn chuyển hàng legacy chưa có `boss_job_id` sang pg-boss và quét lại mỗi 60 giây.
- Tắt: `Ctrl+C` hoặc SIGTERM. Worker dừng nhận job, abort việc đang chạy (render dừng Remotion, job được pg-boss retry với token mới) rồi thoát. Một tiến trình chết đột ngột không ảnh hưởng tiến trình khác; job của nó được pg-boss/reconcile thu hồi sau thời gian hết hạn.
- Cờ chuyển đổi: `STUDIO_AI_LEGACY_DRAINED`, `STUDIO_MUSE_LEGACY_DRAINED`, `STUDIO_RENDER_LEGACY_DRAINED`. Mặc định tắt: worker chỉ chuyển hàng `queued` legacy. Chỉ đặt `true` sau khi đã xác nhận mọi worker cũ (`npm run worker`, mọi cửa sổ `Studio Worker`) đã dừng hẳn; khi đó hàng legacy còn `running` mới bị thu hồi. Bật khi worker cũ còn chạy sẽ chạy trùng việc.
- Rollback: dừng bốn worker mới, bỏ các cờ `*_LEGACY_DRAINED`, chạy lại `npm run worker`. Hàng đã có `boss_job_id` bị `claimJob` cũ bỏ qua; muốn worker cũ nhận lại phải đặt `boss_job_id = NULL` cho từng hàng `queued` (làm tay, hỏi trước).
- Giới hạn đã biết: không phục hồi tự động profile Muse sau khi tiến trình chết (Chrome mồ côi và khóa DB chờ hết `maxStaleAgeMs`); không đảm bảo exactly-once với Muse bên ngoài; subprocess Python/Playwright của attempt cũ chỉ dừng ở lần kiểm hủy kế tiếp.
- Theo dõi: bảng `studio_jobs` (cột `status`, `attempts`, `boss_job_id`, `boss_retry_count`) và schema `pgboss` (bảng `job`, lọc theo `name`).

## Docker Compose

`docker compose up` (từ `app/`) hiện chỉ dựng web và database:

- Web ở cổng 3000; container chạy `db:deploy` trước `next start`.
- Postgres 17 riêng, dữ liệu trong volume `app_db-data`. Cổng db không publish ra máy nên không đụng service Windows ở 5432.
- Compose đọc `app/.env`.
- Chưa có service worker, image không có Python, và web chưa nhận `STUDIO_SECRET_KEY`, `API_SECRET_KEY`, `STUDIO_STORAGE_DIR`. Vì vậy Studio, crawler và lưu API key chưa chạy được trong Compose.

## Chọn giọng CIT và ElevenLabs

Trong YouTube → Cài đặt, mỗi tab Giọng CIT/Giọng ElevenLabs có toggle bật/tắt nguồn; từng giọng cũng có toggle riêng. Trạng thái lưu ngay và riêng cho từng tài khoản. Khi **cả nguồn và giọng đều bật**, Detail Muse/Philosophy hiển thị giọng đó; giọng khác ngôn ngữ video vẫn hiện với nhãn ngôn ngữ và bị vô hiệu hóa, không bị ẩn. Trang tạo mới tiếp tục lọc theo ngôn ngữ. Ô chọn giọng Muse luôn hiện; chỉ thao tác tạo audio yêu cầu bật Ghép giọng.

Mặc định hai nguồn bật, từng giọng tắt để người dùng chọn giọng cần dùng. Tắt nguồn giữ nguyên các giọng đã bật riêng. Tắt từng giọng đang là mặc định sẽ bỏ mặc định đó; sao yêu thích vẫn được giữ. Nút Lưu chỉ lưu mặc định/tốc độ/yêu thích, không ghi đè toggle.

Video cũ giữ giọng và audio đã chọn; giọng đang bị ẩn không xuất hiện trong các lựa chọn mới. Các toggle chỉ điều khiển danh sách chọn, không khởi động/tắt dịch vụ CIT hoặc xóa giọng ElevenLabs.

Dữ liệu ở `studio_voice_preferences.enabled_voice_ids` và `enabled_voice_engines`, thêm bởi hai migration `20261117160000_studio_enabled_voices` và `20261117163000_studio_voice_engine_visibility` (đã áp dụng local ngày 2026-11-17). DB test `personal_workspace_test` được tạo lại ngày 2026-11-17 và `migrate deploy` áp đủ 46 migration (hết P3009).

Kiểm chứng 2026-11-17: typecheck và lint qua (3 warning cũ); 35 test liên quan qua, bổ sung kiểm giữ mặc định/yêu thích khi tạo preference lần đầu cũng qua. Full suite có 1.661 test qua, 7 skip và suite `ai-office-clone/service.integration.test.ts` lỗi setup; build vẫn lỗi `node:fs` ở AI Office Clone settings/roles. Graphify đã cập nhật sau thay đổi code.

## Biến môi trường

Chỉ ghi tên và vai trò, không ghi giá trị. Template là `app/.env.example`; Claude Code không mở được file này vì `.claude/settings.json` chặn đọc `.env.*`, nên danh sách dưới đây lấy từ `process.env` trong code.

| Biến | Vai trò |
|---|---|
| `DATABASE_URL` | Database dev |
| `DATABASE_URL_TEST` | Database test `personal_workspace_test`; không có thì test tích hợp bị bỏ qua |
| `BETTER_AUTH_SECRET` | Khóa ký phiên, ngẫu nhiên, ít nhất 32 ký tự |
| `BETTER_AUTH_URL` | Địa chỉ app; local là `http://localhost:3010` |
| `SEED_USER_PASSWORD` | Mật khẩu tài khoản seed, chỉ dùng local |
| `STUDIO_SECRET_KEY` | Khóa AES-256-GCM (base64) mã hóa API key và mật khẩu Muse |
| `API_SECRET_KEY` | Khóa riêng cho module api-keys; thiếu thì dùng `STUDIO_SECRET_KEY` |
| `STUDIO_STORAGE_DIR` | Thư mục ngoài git chứa file Studio (asset, clip, render) |
| `MUSE_PYTHON_BIN`, `PYTHON_BIN` | Python chạy bridge Muse |
| `CLAUDE_STORAGE_LOCAL` | Thư mục dữ liệu nặng ngoài git (mặc định `D:/claude-storage-local`); đặt trên máy khác Windows, các biến `PROMPT_*` và `AI_OFFICE_DATA_DIR` vẫn được ưu tiên |
| `PROMPT_CRAWL_DATA_ROOT`, `PROMPT_MEDIA_ROOT`, `PROMPT_LEGACY_ROOT`, `PROMPT_CRAWLERS_ROOT`, `PROMPT_BROWSER_PROFILE_ROOT` | Thư mục dữ liệu, media, nguồn cũ, mã crawler và profile trình duyệt của kho prompt |
| `PROMPT_CRAWLER_PYTHON`, `PROMPT_PYTHON_BIN`, `PROMPT_PYTHON_EXECUTABLE` | Python chạy crawler |
| `PROMPT_WORKER_CONCURRENCY`, `PROMPT_WORKER_POLL_INTERVAL_MS` | Số job song song và chu kỳ hỏi hàng đợi của worker prompt |
| `PROMPT_SCHEDULER_ENABLED`, `PROMPT_SCHEDULER_TIMEZONE` | Bật lịch crawl hằng ngày và múi giờ của lịch |
| `PROMPT_WORKER_DISABLED` | `1` thì `dev-local.bat` không chạy worker prompt |
| `STUDIO_AI_API_KEY`, `OPENAI_API_KEY` | Chỉ dùng cho script `scripts/test-ai-key.ts` |

Vận hành crawler (sao lưu, khôi phục, sự cố): [prompt-crawl-runbook.md](prompt-crawl/prompt-crawl-runbook.md).
# Python riêng cho Graphify (Windows)

Graphify dùng Python 3.11 riêng tại `personal-workspace/.tools/graphify/python/` và môi trường `.tools/graphify/.venv/`; cả hai được Git bỏ qua. Wrapper `tools/graphify.ps1` dùng môi trường này, không cài gói vào Python chung. Các gói Graphify được ghim trong `tools/graphify-requirements.txt`.

Khi cài lại trên máy mới, đặt một bản Python 3.11 đầy đủ vào `.tools/graphify/python/`, tạo venv bằng `.tools/graphify/python/python.exe -m venv .tools/graphify/.venv`, rồi chạy `.tools/graphify/.venv/Scripts/python.exe -m pip install -r tools/graphify-requirements.txt` từ `personal-workspace`. Kiểm tra bằng `./tools/graphify.ps1 --help` và một truy vấn graph. Nếu đổi vị trí project, tạo lại venv để cập nhật đường dẫn tuyệt đối; không xóa graph hay dữ liệu người dùng.

