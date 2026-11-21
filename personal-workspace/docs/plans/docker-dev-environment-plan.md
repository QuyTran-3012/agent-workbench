# Plan: bỏ `dev-local.bat`, chạy web, DB và worker bằng Docker Compose

Trạng thái: **đề xuất, chưa duyệt**. Viết 2026-11-21 trên máy Ubuntu, sau khi đọc `dev-local.bat`, `app/Dockerfile`, `app/docker-compose.yml`, các script `worker:*` và code runtime của từng worker.

## Mục tiêu

- Một lệnh `docker compose up` (từ `app/`) dựng PostgreSQL, web có hot reload và các worker, thay cho `dev-local.bat` (chỉ chạy được trên Windows).
- Dữ liệu hiện có (DB dev 58 migration, file Studio, media crawl, profile trình duyệt) dùng tiếp được, không phải tạo lại.
- Test vẫn chạy trên máy (`npm test`) và dùng DB test riêng `personal_workspace_test`, không bao giờ dùng DB dev.

Ngoài phạm vi: deploy production, GitHub Actions/GHCR, đổi logic của worker.

## Hiện trạng

| Thành phần | Hiện giờ | Ghi chú |
|---|---|---|
| `dev-local.bat` | Windows: dọn node cũ, bật service `postgresql-17`, `npm ci`, `db:generate`, `db:deploy`, chạy 4 worker Studio, `worker`, `worker:tts` + CIT, `worker:prompts`, `worker:ai-office`, rồi `next dev -H 0.0.0.0 -p 3010` | Không có bản Linux |
| `app/docker-compose.yml` | Chỉ `db` (postgres:17, volume `db-data`, không publish cổng) và `web` (build production, cổng 3000) | Không có worker, không có Python, thiếu `STUDIO_SECRET_KEY`, `API_SECRET_KEY`, `STUDIO_STORAGE_DIR` |
| `app/Dockerfile` | `node:22.23-slim`, `npm ci`, `next build`, `db:deploy && npm start` | Chỉ cho web production |
| PostgreSQL | Service hệ thống Ubuntu, cổng 5432, DB `personal_workspace` + `personal_workspace_test` | Đã khôi phục dump, 58 migration |

## Ràng buộc tìm thấy trong code

1. **Đường dẫn tuyệt đối trong DB.** `studio_demo_renders.file_path` và file Studio lưu đường dẫn tuyệt đối (`demoPath`, `clipPath` trong `studio/storage.ts`). `storage.ts` mặc định tính `../claude-storage-local` từ vị trí repo. Nếu container thấy repo và `claude-storage-local` ở đường dẫn khác máy thật, file cũ sẽ "biến mất". Giải pháp: mount cả hai **ở đúng đường dẫn như trên máy** (`/home/yuki/Projects/Claude-storage`, `/home/yuki/Projects/claude-storage-local`), chạy container bằng uid/gid 1000.
2. **Chrome có giao diện.** Muse (`automation/muse/session.py`) không bao giờ dùng `headless=True`; chế độ ẩn chỉ đặt cửa sổ ra ngoài màn hình. TikTok login/publish đặt `headless: false`, và khi gặp CAPTCHA/2FA người dùng phải tự thao tác trên cửa sổ. Crawler và Muse dùng `channel="chrome"` (Chrome thật, không phải Chromium bundle). Trong container cần Google Chrome + một màn hình (Xvfb), và cần cách cho người dùng nhìn thấy cửa sổ (noVNC) khi phải can thiệp.
3. **Remotion.** `render-job.ts` bundle từ `src/modules/studio/remotion/index.ts` theo `process.cwd()`, nên worker render phải chạy với cwd là `app/`. Remotion cần thư viện của Chrome headless shell và `ffmpeg`/`ffprobe` (test `demo-render` kiểm codec bằng `ffprobe`).
4. **Python.** Muse bridge và crawler cần Python 3.12 với `playwright`, `opencv`, `curl-cffi` (lockfile `crawlers/requirements.lock`). Venv trên máy (`prompt-crawler/.venv`) trỏ `/usr/bin/python3.12` của máy, không dùng lại trong container được: image phải tự tạo venv.
5. **AI Office worker** gọi CLI `claude`, `agy`, `codex` (dò bằng `which`), dùng phiên đăng nhập của các CLI đó trên máy (keyring, `~/.claude`, `~/.codex`) và tạo git worktree trong repo thật. Đưa vào container nghĩa là phải mount thông tin đăng nhập vào container, trái với rule "không copy file đăng nhập" và rule cô lập code do AI sinh.
6. **CIT Voice** là dịch vụ Python riêng (`services/cit-voice`, cổng 8001, model trong `claude-storage-local/cit-voice/hf-cache`), có nhóm GPU NVIDIA tùy chọn. Worker `worker:tts` gọi nó qua `CIT_TTS_URL`.
7. **Kết nối DB.** Hiện `.env` trỏ `localhost:5432`. Trong mạng compose phải là `db:5432`; còn test và mọi tiến trình chạy trên máy vẫn cần một cổng publish ra `127.0.0.1`.
8. **Trùng cổng 5432** với service Postgres của Ubuntu trong giai đoạn chuyển.

## Thiết kế đề xuất

### Service trong `app/docker-compose.yml`

| Service | Image | Lệnh | Ghi chú |
|---|---|---|---|
| `db` | `postgres:17` | mặc định | Volume `db-data`; publish `127.0.0.1:5433:5432` (khác 5432 của máy để chạy song song khi chuyển); script init tạo cả `personal_workspace_test` |
| `migrate` | image `dev` | `npm run db:generate && npm run db:deploy` | Chạy một lần, các service khác `depends_on: service_completed_successfully` |
| `web` | image `dev` | `npx next dev -H 0.0.0.0 -p 3010` | Bind mount source, `node_modules` và `.next` trong named volume; cổng `3010` |
| `worker-studio-ai` | image `dev` | `npm run worker:studio-ai` | |
| `worker-render` | image `dev` | `npm run worker:render` | Cần Chrome headless shell + ffmpeg |
| `worker-muse-session`, `worker-muse-clips` | image `dev` | `npm run worker:muse-*` | Cần Xvfb + Chrome; profile mount từ `claude-storage-local` |
| `worker-main` | image `dev` | `npm run worker` | Lane login/TikTok, cần Xvfb + noVNC khi login |
| `worker-prompts` | image `dev` | `npm run worker:prompts` | Python venv trong image |
| `worker-tts` + `cit-voice` | image `dev` / image riêng | `npm run worker:tts` / `apps.web_stream` | Profile `tts`, bật tùy chọn |
| `desktop` (tùy chọn) | Xvfb + noVNC | | Một màn hình ảo dùng chung cho các worker cần Chrome có giao diện; mở `http://localhost:6080` để thao tác CAPTCHA |

Dùng `profiles` của compose để bật/tắt nhóm, thay cho các cờ `CIT_DISABLED`, `PROMPT_WORKER_DISABLED` của file bat:

- mặc định: `db`, `migrate`, `web`, `worker-studio-ai`, `worker-render`
- `--profile muse`: `desktop`, `worker-muse-session`, `worker-muse-clips`, `worker-main`
- `--profile crawl`: `worker-prompts`
- `--profile tts`: `cit-voice`, `worker-tts`

### Một image `dev` dùng chung (`app/Dockerfile.dev`)

- Nền `node:22.23` bản Debian (không dùng `slim`, vì cần thư viện của Chrome).
- Cài: Google Chrome stable (cho `channel="chrome"`), `ffmpeg`, Python 3.12 + `uv`, Xvfb, font tiếng Việt (Noto) để render chữ đúng.
- Tạo venv `/opt/prompt-crawler-venv` từ `crawlers/requirements.lock` (`--require-hashes`, đúng lệnh Linux ghi sẵn trong lockfile), đặt `PROMPT_PYTHON_BIN` và `MUSE_PYTHON_BIN` trỏ vào đó.
- `USER 1000:1000`, `WORKDIR /home/yuki/Projects/Claude-storage/personal-workspace/app`.
- Source không COPY vào image mà bind mount, nên sửa code là web reload; worker cần restart container (`docker compose restart worker-...`), vì `tsx` không theo dõi file.
- Giữ nguyên `app/Dockerfile` hiện tại cho web production; không trộn hai mục đích.

### Biến môi trường

- Compose đọc `app/.env` (`env_file`), rồi **ghi đè** trong compose: `DATABASE_URL=postgresql://...@db:5432/personal_workspace`, `STUDIO_STORAGE_DIR`, `CLAUDE_STORAGE_LOCAL`, `AI_OFFICE_DATA_DIR` theo đường dẫn mount, `CIT_TTS_URL=http://cit-voice:8001`, `DISPLAY=:99` cho worker cần Chrome.
- `.env` trên máy đổi `DATABASE_URL`/`DATABASE_URL_TEST` sang `localhost:5433` để test và lệnh Prisma chạy từ máy vẫn tới đúng DB container.
- Không ghi secret vào `docker-compose.yml`; giữ nguyên cách hiện tại (`${BETTER_AUTH_SECRET:?...}`).

### Những thứ **giữ trên máy** (đề xuất)

- **AI Office worker** (`worker:ai-office`): chạy trên máy bằng `npm run worker:ai-office`, kết nối DB container qua `localhost:5433`. Lý do ở ràng buộc 5.
- **Test** (`npm test`): chạy trên máy, DB test là `personal_workspace_test` trong container.
- **Graphify, Archify**: giữ wrapper hiện có.

## Các bước

### Phần 1: DB trong container

- [ ] Thêm service `db` publish `127.0.0.1:5433`, script `docker/db-init/01-test-db.sql` tạo `personal_workspace_test`.
- [ ] `pg_dump -Fc` DB dev từ Postgres của máy, `pg_restore --no-owner` vào container. Đối chiếu: 58 dòng `_prisma_migrations`, số user, số `studio_jobs`.
- [ ] `db:deploy` lên DB test của container.
- [ ] Đổi `DATABASE_URL`, `DATABASE_URL_TEST` trong `.env` sang cổng 5433 (người dùng tự sửa, agent không đọc `.env`).
- [ ] Kiểm: `npm run db:status`, `npm test` trên máy qua hết.

### Phần 2: image dev và web

- [ ] Viết `app/Dockerfile.dev` (Node 22 + Chrome + ffmpeg + Python 3.12/uv + venv crawler + Xvfb + font).
- [ ] Service `migrate` và `web` (bind mount, named volume cho `node_modules`, `.next`).
- [ ] Kiểm: sửa một file trong `src/` thì trang reload; `/sign-in` 200; đăng nhập bằng tài khoản cũ.

### Phần 3: worker không cần giao diện

- [ ] `worker-studio-ai`, `worker-render`, `worker-prompts`.
- [ ] Kiểm render: chạy một demo render thật, file ra đúng `claude-storage-local/studio/...`, mở được trên máy, `ffprobe` thấy h264 + aac.
- [ ] Kiểm crawl: một batch nhỏ (1 nguồn), media ghi đúng `PROMPT_MEDIA_ROOT`.
- [ ] Kiểm tắt êm: `docker compose stop` gửi SIGTERM, job đang chạy được pg-boss retry (đúng hành vi ghi trong `docs/local-setup.md`).

### Phần 4: worker cần Chrome có giao diện

- [ ] Service `desktop` (Xvfb `:99` + noVNC cổng 6080, chỉ bind `127.0.0.1`).
- [ ] `worker-muse-session`, `worker-muse-clips`, `worker-main` dùng `DISPLAY=:99`, mount profile Muse/TikTok từ `claude-storage-local`.
- [ ] Kiểm: Muse `check` một profile đã đăng nhập; TikTok login mở cửa sổ thấy được qua noVNC.
- [ ] Nếu profile Chrome tạo trên Windows không dùng được trên Chrome Linux, đăng nhập lại (không copy cookie bằng tay).

### Phần 5: CIT Voice (tùy chọn)

- [ ] Image riêng cho `services/cit-voice` (`uv sync`), mount `hf-cache`; bản GPU chỉ khi máy có NVIDIA và đã cài NVIDIA Container Toolkit.
- [ ] `worker-tts` gọi `http://cit-voice:8001`. Kiểm: đọc giọng một cảnh Philosophy.

### Phần 6: bỏ `dev-local.bat`, cập nhật tài liệu

- [ ] `git rm personal-workspace/dev-local.bat`.
- [ ] Cập nhật: `personal-workspace/docs/local-setup.md` (thay mục `dev-local.bat` và Docker Compose), `personal-workspace/AGENTS.md` (mục Commands), `personal-workspace/context.md`, `app/README.md`, `docs/prompt-crawl/prompt-crawl-runbook.md`, `docs/setup/migrate-windows-to-ubuntu.md` (mục 4, 5), và xóa ghi chú cũ trong `docker-compose.yml`/`Dockerfile` nói worker chưa container hóa.
- [ ] `docs/repo-audit/` và `.delegate/tasks/` là tài liệu lịch sử: không sửa.
- [ ] Ghi bài học vào `personal-workspace/memory.md`.

### Phần 7: dọn sau khi chạy ổn một thời gian

- [ ] Khi đã dùng DB container ổn định (đề xuất ít nhất một tuần), tắt service Postgres của máy (`systemctl disable --now postgresql`). Chưa gỡ dữ liệu `/var/lib/postgresql` cho đến khi người dùng đồng ý.

## Rủi ro và cách lùi

| Rủi ro | Giảm thiểu |
|---|---|
| File cũ không mở được do lệch đường dẫn | Mount đúng đường dẫn máy thật; kiểm một demo render cũ ở Phần 3 |
| Quyền file do container ghi thành `root` | Chạy uid/gid 1000 |
| Chrome trong container bị site chặn khác Chrome máy | Chỉ dùng Chrome thật (`channel="chrome"`) như hiện nay; không thêm cơ chế né anti-bot (rule TikTok) |
| Hot reload chậm vì bind mount | Linux dùng inotify trực tiếp; nếu lỗi mới bật `WATCHPACK_POLLING` |
| Hai worker cũ và mới cùng nhận job | Trước khi bật worker container, dừng mọi worker chạy trên máy (memory 2026-11-21: worker mồ côi từng nhận mất job của test) |
| DB container lỗi | Postgres của máy giữ nguyên tới Phần 7; lùi bằng cách đổi `DATABASE_URL` về 5432 |

## Quyết định đã chốt (2026-11-21)

1. **AI Office worker giữ trên máy**, chạy dưới systemd (xem "Giám sát và tự chạy lại").
2. **Muse và TikTok vào container** với Xvfb + noVNC. Mọi profile Chrome hiện có (`muse-profile/`, `muse-profiles/`, `tiktok-profiles/`) được tạo trên Windows: `Local State` có khóa mã hóa DPAPI của Windows, Chrome trên Linux không giải mã được cookie. Vì vậy **phải đăng nhập lại Muse và TikTok một lần**, dù chạy trong container hay trên máy. Đăng nhập qua noVNC, profile mới lưu vào thư mục mount nên lần sau không phải đăng nhập nữa. Giữ profile Windows cũ làm bản lưu, không xóa.
3. **CIT Voice chạy bằng CPU.** Máy không có GPU NVIDIA (card AMD Radeon RX 580), nên nhóm GPU của CIT (CUDA) không dùng được; máy có 56 luồng CPU (Xeon E5-2680 v4 ×2) và 62 GB RAM, đủ cho chế độ CPU. Vẫn là Phần 5, tùy chọn.
4. **DB dùng cổng 5433 lâu dài.**
5. **Giữ `app/Dockerfile` production** song song với `Dockerfile.dev`.

## Cấu hình máy (kiểm 2026-11-21)

| Mục | Giá trị |
|---|---|
| OS | Ubuntu 24.04.5 LTS, kernel 7.0 |
| CPU | Intel Xeon E5-2680 v4, 56 luồng |
| RAM | 62 GB |
| GPU | AMD Radeon RX 580 (không CUDA) |
| Đĩa | `/` 937 GB, còn trống 761 GB; `claude-storage-local` 78 GB |
| Docker | Có **hai** engine: Docker Desktop (context `desktop-linux`, đang chọn) và Docker Engine gốc (context `default`, service `docker` đang chạy) |

**Chọn engine.** Docker Desktop chạy trong một máy ảo, hiện giới hạn **7,7 GB RAM** và đi qua lớp chia sẻ file của VM. Chrome (Muse, TikTok, crawler) cộng Remotion render dễ vượt mức này, và bind mount qua VM chậm hơn. Đề xuất dùng Docker Engine gốc: `docker context use default`, có đủ 62 GB RAM, bind mount trực tiếp, uid 1000 giữ nguyên. Nếu muốn giữ Docker Desktop thì phải nâng giới hạn RAM trong Settings → Resources (ít nhất 16 GB).

## Giám sát và tự chạy lại

### Hiện có trong code (mức job)

- **pg-boss**: job Studio và AI Office có `expireInSeconds` và `retryLimit`. Job của một tiến trình chết được pg-boss coi là hết hạn rồi chạy lại (AI Office: task thường hết hạn 900 giây, thử lại 3 lần).
- **Reaper AI Office** (`reaper.ts`, chạy mỗi 10 giây trong worker): nhận lại task `QUEUED` chưa vào hàng đợi, thu hồi run mồ côi theo heartbeat, giết cây tiến trình CLI còn sót (`killOwnedProcessTree`).
- **Crawler**: lease và bảng `crawl_worker_heartbeats`; work item của worker chết được reaper trả lại.
- **Studio**: mỗi worker quét hàng legacy mỗi 60 giây.

### Chưa có (mức tiến trình)

Không có gì tự chạy lại **tiến trình worker** khi nó thoát (`main().catch → process.exit(1)`) hoặc bị treo, và không có kiểm tra sức khỏe từ bên ngoài. `dev-local.bat` cũ cũng không có.

### Đề xuất

- **Worker trong container**: `restart: unless-stopped` để tự chạy lại khi thoát. Thêm `healthcheck` cho từng worker. Lưu ý: Docker Compose **chỉ đánh dấu** container `unhealthy`, không tự restart nó (chỉ Swarm mới làm). Để xử lý trường hợp treo, mỗi worker tự thoát khi phát hiện mình không còn khỏe (ví dụ mất kết nối DB quá N lần), rồi `restart` lo phần còn lại.
- **AI Office worker trên máy**: một systemd user service `personal-workspace-ai-office.service` với `Restart=on-failure`, `RestartSec=10`, chạy sau `docker.service` và chờ DB lên, ghi log vào journal (`journalctl --user -u personal-workspace-ai-office`). Bật bằng `systemctl --user enable --now`.
- **Heartbeat cho kiểm tra sức khỏe**: crawler đã có bảng heartbeat. Studio và AI Office chưa có; đề xuất mỗi worker ghi heartbeat định kỳ (bảng mới `worker_heartbeats` hoặc dùng lại cơ chế crawler), healthcheck đọc dòng của chính nó. Thay đổi này đụng schema nên làm thành bước riêng, có migration và test.

## Câu hỏi còn mở

1. ~~Docker Engine gốc hay Docker Desktop?~~ Đã chốt 2026-11-21: Docker Engine gốc (context `default`); Docker Desktop đã tắt và không tự chạy khi khởi động.
2. Heartbeat cho Studio và AI Office: làm trong đợt này (thêm migration), hay tạm chỉ dùng `restart` + tự thoát khi mất DB?
