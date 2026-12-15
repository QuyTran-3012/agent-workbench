# Chạy personal-workspace trên máy local

Sổ tay cài đặt và chạy app trên máy Windows của người dùng. Rule bắt buộc (lệnh được chạy, cấm in secret, cấm reset DB) nằm trong `../AGENTS.md`; file này chỉ ghi chi tiết cài đặt.

## Node

App cần Node 22; Node mặc định trên máy (20.3.1) quá cũ. Trong Git Bash, chạy từ `app/`:

```bash
export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"
```

## Chạy bằng Docker Compose

Toàn bộ stack dev chạy qua Docker Compose từ thư mục `personal-workspace/app/`.

### Lần đầu thiết lập

Khai báo hai biến đường dẫn trong `app/.env`:
- `CLAUDE_STORAGE_REPO`: đường dẫn tuyệt đối tới repo `Claude-storage` trên máy host.
- `CLAUDE_STORAGE_LOCAL`: đường dẫn tuyệt đối tới thư mục dữ liệu `claude-storage-local` trên máy host.

Trên máy host, cấu hình `DATABASE_URL` và `DATABASE_URL_TEST` trong `app/.env` trỏ vào container database ở cổng 5433:
- `DATABASE_URL="postgresql://personal_workspace:<password>@localhost:5433/personal_workspace"`
- `DATABASE_URL_TEST="postgresql://personal_workspace:<password>@localhost:5433/personal_workspace_test"`

Các lệnh kiểm thử (`npm test`), Prisma CLI và Graphify vẫn chạy trực tiếp trên máy host.

Build image dev trước lần chạy đầu tiên:
```bash
docker compose build
```

### Các service và profile

- **Service mặc định** (chạy khi gọi `docker compose up -d`):
  - `db`: PostgreSQL 17 tại `127.0.0.1:5433` (script khởi tạo tự tạo cả `personal_workspace_test`).
  - `migrate`: container chạy một lần (`npm ci`, `db:generate`, `db:deploy`).
  - `web`: Next.js bản production (`next build` rồi `next start`, build mất khoảng 80 giây mỗi lần khởi động) tại cổng 3010. Không có hot reload: sửa code xong chạy `docker compose restart web`.
  - `worker-studio-ai`: worker xử lý tác vụ AI Studio.
  - `worker-render`: worker Remotion render video.
- **Profile `muse`**:
  - `desktop`: Xvfb `:99` + noVNC tại `http://localhost:6080/vnc.html` (không mật khẩu, chỉ mở ở máy chủ).
  - `vnc-gate`: Caddy có mật khẩu trước noVNC tại `127.0.0.1:6081`, cho truy cập từ xa qua Cloudflare Tunnel.
  - `worker-muse-session`: worker quản lý phiên Muse.
  - `worker-muse-clips`: worker tạo clip Muse.
  - `worker-main`: lane đăng nhập TikTok và Muse.
- **Profile `crawl`**:
  - `worker-prompts`: crawler kho prompt đa nguồn.
- **Profile `tts`**:
  - `cit-voice`: dịch vụ CIT VieNeu TTS (CPU).
  - `worker-tts`: worker đọc giọng qua CIT.
- **Profile `prod`**:
  - `web-prod`: image production cũ (chạy tại cổng 3000).

> [!WARNING]
> **Tuyệt đối không bật profile `muse` với database chưa có tài khoản Muse thật** (DB trống, DB throwaway hoặc trước khi restore dữ liệu). Khi khởi động, `worker-main` sẽ xóa mọi thư mục profile trong `$CLAUDE_STORAGE_LOCAL/muse-profiles/` nếu tài khoản tương ứng không có trong bảng `studio_muse_accounts`. Khi cần chạy thử với compose project throwaway, phải trỏ `CLAUDE_STORAGE_LOCAL` và `STUDIO_STORAGE_DIR` sang thư mục tạm.

### Đăng nhập Muse và TikTok qua noVNC

Do các profile trình duyệt tạo trên Windows dùng mã hóa DPAPI (Linux không giải mã được), cần mở giao diện desktop qua trình duyệt tại `http://localhost:6080/vnc.html` và đăng nhập lại Muse/TikTok một lần sau khi dựng container.

Từ máy khác hoặc mạng khác: mở `https://vnc.quytran-studio.site`, nhập tên và mật khẩu của `vnc-gate`.
- Tunnel `quytran-studio` có route `vnc.quytran-studio.site` → `http://localhost:6081`. Không bao giờ trỏ route vào 6080, vì noVNC và x11vnc không có mật khẩu.
- Đặt hoặc đổi mật khẩu trong terminal: `./scripts/vnc-gate-password.sh <tên>` (chạy từ `app/`), rồi `docker compose --profile muse up -d vnc-gate`. Hash bcrypt nằm ở `$CLAUDE_STORAGE_LOCAL/vnc-gate/users`, ngoài git.
- Chưa có file đó thì `vnc-gate` không khởi động và link trả 502 (đóng an toàn).

### Lệnh vận hành thường dùng

- Khởi động service mặc định:
  ```bash
  docker compose up -d
  ```
- Khởi động kèm các profile (ví dụ muse và crawl):
  ```bash
  docker compose --profile muse --profile crawl up -d
  ```
- Xem log service:
  ```bash
  docker compose logs -f <tên_service>
  ```
- Khởi động lại worker sau khi sửa code (do `tsx` trong worker không tự watch):
  ```bash
  docker compose restart <tên_worker>
  ```
- Dừng toàn bộ stack (giữ nguyên volume dữ liệu):
  ```bash
  docker compose down
  ```

## AI Office worker trên máy (systemd)

Mục này dành cho Linux. Trên Windows không có systemd: mở một tab terminal, đặt PATH sang Node 22 rồi chạy `npm run worker:ai-office` trong `app/`.

Worker AI Office cần chạy các công cụ CLI và truy cập git worktree trên máy host nên không đưa vào Docker. Worker chạy dưới dạng user service systemd `personal-workspace-ai-office`:
- Template unit nằm tại `personal-workspace/ops/systemd/`.
- Cài đặt và kích hoạt bằng script (chạy từ `personal-workspace/`):
  ```bash
  ./tools/install-ai-office-service.sh
  ```

Ops agent cho tab Runtime (`personal-workspace-ops-agent`) cũng chạy trên máy host và được cài đặt tương tự bằng script `./tools/install-ops-agent-service.sh`, không cần cấu hình thêm biến môi trường mới.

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

## Chọn giọng CIT và ElevenLabs

Trong YouTube → Cài đặt, mỗi tab Giọng CIT/Giọng ElevenLabs có toggle bật/tắt nguồn; từng giọng cũng có toggle riêng. Trạng thái lưu ngay và riêng cho từng tài khoản. Khi **cả nguồn và giọng đều bật**, Detail Muse/Philosophy hiển thị giọng đó; giọng khác ngôn ngữ video vẫn hiện với nhãn ngôn ngữ và bị vô hiệu hóa, không bị ẩn. Trang tạo mới tiếp tục lọc theo ngôn ngữ. Ô chọn giọng Muse luôn hiện; chỉ thao tác tạo audio yêu cầu bật Ghép giọng.

Mặc định hai nguồn bật, từng giọng tắt để người dùng chọn giọng cần dùng. Tắt nguồn giữ nguyên các giọng đã bật riêng. Tắt từng giọng đang là mặc định sẽ bỏ mặc định đó; sao yêu thích vẫn được giữ. Nút Lưu chỉ lưu mặc định/tốc độ/yêu thích, không ghi đè toggle.

Video cũ giữ giọng và audio đã chọn; giọng đang bị ẩn không xuất hiện trong các lựa chọn mới. Các toggle chỉ điều khiển danh sách chọn, không khởi động/tắt dịch vụ CIT hoặc xóa giọng ElevenLabs.

Dữ liệu ở `studio_voice_preferences.enabled_voice_ids` và `enabled_voice_engines`, thêm bởi hai migration `20261117160000_studio_enabled_voices` và `20261117163000_studio_voice_engine_visibility` (đã áp dụng local ngày 2026-11-17). DB test `personal_workspace_test` được tạo lại ngày 2026-11-17 và `migrate deploy` áp đủ 46 migration (hết P3009).

Kiểm chứng 2026-11-17: typecheck và lint qua (3 warning cũ); 35 test liên quan qua, bổ sung kiểm giữ mặc định/yêu thích khi tạo preference lần đầu cũng qua. Full suite có 1.661 test qua, 7 skip và suite `ai-office-clone/service.integration.test.ts` (nay là `ai-office/service.integration.test.ts`) lỗi setup; build vẫn lỗi `node:fs` ở AI Office Clone settings/roles (lỗi của ngày đó). Graphify đã cập nhật sau thay đổi code.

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
| `CLAUDE_STORAGE_REPO` | Đường dẫn tuyệt đối tới repo `Claude-storage` trên máy host (dùng cho Docker Compose bind mount) |
| `CLAUDE_STORAGE_LOCAL` | Thư mục dữ liệu nặng ngoài git (mặc định `D:/claude-storage-local`); đặt trên máy khác Windows, các biến `PROMPT_*` và `AI_OFFICE_DATA_DIR` vẫn được ưu tiên |
| `HOST_UID`, `HOST_GID` | UID và GID của user trên host (tùy chọn, mặc định 1000) |
| `POSTGRES_PASSWORD` | Mật khẩu tài khoản database của container (tùy chọn) |
| `PROMPT_CRAWL_DATA_ROOT`, `PROMPT_MEDIA_ROOT`, `PROMPT_LEGACY_ROOT`, `PROMPT_CRAWLERS_ROOT`, `PROMPT_BROWSER_PROFILE_ROOT` | Thư mục dữ liệu, media, nguồn cũ, mã crawler và profile trình duyệt của kho prompt |
| `PROMPT_CRAWLER_PYTHON`, `PROMPT_PYTHON_BIN`, `PROMPT_PYTHON_EXECUTABLE` | Python chạy crawler |
| `PROMPT_WORKER_CONCURRENCY`, `PROMPT_WORKER_POLL_INTERVAL_MS` | Số job song song và chu kỳ hỏi hàng đợi của worker prompt |
| `PROMPT_SCHEDULER_ENABLED`, `PROMPT_SCHEDULER_TIMEZONE` | Bật lịch crawl hằng ngày và múi giờ của lịch |
| `PROMPT_WORKER_DISABLED` | Không còn dùng (thay bằng profile `crawl` trong Docker Compose) |
| `STUDIO_AI_API_KEY`, `OPENAI_API_KEY` | Chỉ dùng cho script `scripts/test-ai-key.ts` |

Vận hành crawler (sao lưu, khôi phục, sự cố): [prompt-crawl-runbook.md](prompt-crawl/prompt-crawl-runbook.md).
# Python riêng cho Graphify (Windows)

Graphify dùng Python 3.11 riêng tại `personal-workspace/.tools/graphify/python/` và môi trường `.tools/graphify/.venv/`; cả hai được Git bỏ qua. Wrapper `tools/graphify.ps1` dùng môi trường này, không cài gói vào Python chung. Các gói Graphify được ghim trong `tools/graphify-requirements.txt`.

Khi cài lại trên máy mới, đặt một bản Python 3.11 đầy đủ vào `.tools/graphify/python/`, tạo venv bằng `.tools/graphify/python/python.exe -m venv .tools/graphify/.venv`, rồi chạy `.tools/graphify/.venv/Scripts/python.exe -m pip install -r tools/graphify-requirements.txt` từ `personal-workspace`. Kiểm tra bằng `./tools/graphify.ps1 --help` và một truy vấn graph. Nếu đổi vị trí project, tạo lại venv để cập nhật đường dẫn tuyệt đối; không xóa graph hay dữ liệu người dùng.

