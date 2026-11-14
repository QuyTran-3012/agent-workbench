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
4. Chạy nền `npm run worker` (Studio) và `npm run worker:prompts` (crawler prompt; bỏ qua khi `PROMPT_WORKER_DISABLED=1`).
5. Chạy `next dev -H 0.0.0.0 -p 3010`: máy khác trong mạng LAN mở được bằng IP.

## Docker Compose

`docker compose up` (từ `app/`) hiện chỉ dựng web và database:

- Web ở cổng 3000; container chạy `db:deploy` trước `next start`.
- Postgres 17 riêng, dữ liệu trong volume `app_db-data`. Cổng db không publish ra máy nên không đụng service Windows ở 5432.
- Compose đọc `app/.env`.
- Chưa có service worker, image không có Python, và web chưa nhận `STUDIO_SECRET_KEY`, `API_SECRET_KEY`, `STUDIO_STORAGE_DIR`. Vì vậy Studio, crawler và lưu API key chưa chạy được trong Compose.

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

