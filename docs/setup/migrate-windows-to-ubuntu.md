# Chuyển repo từ Windows sang Ubuntu

Hướng dẫn đưa 4 thư mục sang Ubuntu và sửa đường dẫn tham chiếu. Dùng `~/Projects` làm thư mục gốc; 4 thư mục phải nằm **cạnh nhau**, giống bố cục `D:\` bên Windows:

```
~/Projects/
├── Claude-storage/          # repo chính (git)
├── claude-storage-local/    # dữ liệu nặng, bí mật, không vào git
├── Yuki-tool-main/          # dự án Android (git)
└── tiktok-data/             # dữ liệu TikTok
```

Ubuntu phân biệt hoa thường: giữ đúng `claude-storage-local` (chữ thường) và `Claude-storage` (chữ C hoa).

## 1. Đường dẫn tự đúng, không cần sửa

Các file này tính đường dẫn theo vị trí repo (`../claude-storage-local`), nên chạy đúng khi hai thư mục nằm cạnh nhau:

- `personal-workspace/app/src/modules/studio/storage.ts`
- `personal-workspace/app/src/modules/prompts/jobs/protocol.ts` (đường dẫn venv của crawler)
- `tools/tasks-auth.mjs`
- `personal-workspace/tools/paperclip.ps1`

Các file `.delegate/tasks/`, `docs/`, `memory.md` có nhiều chỗ ghi `D:\...` nhưng chỉ là lịch sử: không `sed` hàng loạt.

## 2. Sửa `personal-workspace/app/.env`

Code đã được sửa (2026-11-21) để mọi mặc định `D:/claude-storage-local` đọc từ một biến chung `CLAUDE_STORAGE_LOCAL`. Không đặt biến thì giữ nguyên `D:/claude-storage-local` (Windows không đổi). Trên Ubuntu chỉ cần đặt biến này:

```bash
cd ~/Projects/Claude-storage/personal-workspace/app
sed -i "s#D:/claude-storage-local#$HOME/Projects/claude-storage-local#g; s#\.venv/Scripts/python\.exe#.venv/bin/python#" .env
grep -q '^CLAUDE_STORAGE_LOCAL=' .env || echo "CLAUDE_STORAGE_LOCAL=\"$HOME/Projects/claude-storage-local\"" >> .env
```

- `.env` không vào git: bản trên Windows giữ giá trị `D:/...`, chỉ bản copy trên Ubuntu mới đổi sang đường dẫn Ubuntu bằng lệnh trên. Không sửa `.env` Windows sang đường dẫn Ubuntu, vì giá trị trong `.env` đè mặc định của code.
- Dòng `sed` đổi `AI_OFFICE_DATA_DIR`, `AI_OFFICE_WORKTREES_DIR`, `CLAUDE_STORAGE_LOCAL` và `PROMPT_PYTHON_BIN` (`Scripts/python.exe` thành `bin/python`) đang có sẵn trong `.env`.
- `CLAUDE_STORAGE_LOCAL` phủ các mặc định của kho prompt (`prompts/media/storage.ts`, `prompts/jobs/protocol.ts`, `prompts/import/manifest.ts`), AI Office (`ai-office/artifacts.ts`) và script Pixabay. Biến riêng (`PROMPT_CRAWL_DATA_ROOT`, `PROMPT_MEDIA_ROOT`, `PROMPT_BROWSER_PROFILE_ROOT`, `AI_OFFICE_DATA_DIR`) vẫn được ưu tiên hơn nếu đặt.
- Thiếu biến thì trên Linux mặc định `D:/...` thành `<thư-mục-hiện-tại>/D:/...`, ghi dữ liệu sai chỗ mà không báo lỗi.
- Sửa `DATABASE_URL` trỏ tới Postgres trên Ubuntu.
- `PROMPT_LEGACY_ROOT` (`D:/claude-data/crawl-prompt`) nằm ngoài 4 thư mục: bỏ trống nếu không cần.

## 3. Script ngoài app

- `personal-workspace/automation/pixabay/run-philosophy-downloads.py`: đọc `CLAUDE_STORAGE_LOCAL` từ **môi trường của shell**, không đọc `.env`. Chạy bằng `export CLAUDE_STORAGE_LOCAL=~/Projects/claude-storage-local` trước.
- CIT Voice: trên Ubuntu dùng `personal-workspace/tools/cit-voice.sh setup|start|health` (bản `.ps1` dành cho Windows). Cả hai đọc `CLAUDE_STORAGE_LOCAL` để đặt `HF_HOME`; bản `.sh` còn tự suy ra `../claude-storage-local` nếu không đặt biến.
- Graphify: `personal-workspace/tools/graphify.sh <lệnh>` thay cho `graphify.ps1`; cần tạo lại venv `.tools/graphify/.venv` (Linux dùng `bin/python`). AI Office tự chọn `.sh` hoặc `.ps1` theo hệ điều hành.
- Chạy stack phát triển: dùng Docker Compose (thay thế cho `dev-local` cũ; xem `personal-workspace/docs/local-setup.md`).

Các mặc định `D:/claude-storage-local` còn lại trong code là giá trị dự phòng của Windows, nên `grep` vẫn thấy chúng. Muốn kiểm tra chỉ cần chắc `CLAUDE_STORAGE_LOCAL` đã đặt:

```bash
cd ~/Projects/Claude-storage
grep -rn "D:[/\\\\]" --include=*.ts --include=*.py --include=*.mjs --include=*.sh personal-workspace/app/src personal-workspace/automation personal-workspace/tools tools | grep -v "\.test\."
```

## 4. Thứ không mang sang được

| Thứ | Cách xử lý |
|---|---|
| Postgres (`claude-storage-local/postgres`) | Data dir Windows không mở được trên Linux. Dump ở Windows, restore ở Ubuntu: xem "Dump và restore database" ngay dưới bảng |
| `node_modules`, `.venv` (crawler, `.tools/graphify`) | Tạo lại. Venv Windows có `Scripts\*.exe`, Linux là `bin/` |
| Prisma client (`src/generated/prisma/`) | Sinh lại sau khi cài |
| `delegate-tasks-auth/*.dpapi` | DPAPI của Windows, Linux không đọc được: chạy lại `connect <profile>` hoặc đặt `DELEGATE_TASKS_COOKIE` |
| `dev-local.bat` / `dev-local.sh` | Đã bỏ; dùng Docker Compose theo `personal-workspace/docs/local-setup.md` |
| Adapter AI Office (`agy.ts`, `claude.ts`, `codex.ts`), `process.ts`, `muse/python-bridge.ts`, `muse/last-frame.ts`, `crawler-browser.ts` | Đã có nhánh Linux (`which`, `bin/python`, `ffmpeg`, `/usr/bin/google-chrome`); chỉ cần CLI nằm trong PATH. Chưa chạy thử trên Ubuntu |
| `delegate-tasks-auth` trên Linux | `tools/tasks-auth.mjs` báo `USE_DELEGATE_TASKS_COOKIE_ENV_ON_THIS_OS`: đặt `DELEGATE_TASKS_COOKIE` thay vì dùng `connect` |

### Dump và restore database

Chỉ dump `personal_workspace`. DB `personal_workspace_test` là DB test, tạo lại bằng `npm run db:deploy` trên Ubuntu. Cả hai máy dùng Postgres 17 để tránh lệch bản major.

**Trên Windows** (PowerShell; `pg_dump` không có trong PATH nên gọi bằng đường dẫn đầy đủ). Dump nằm trong `claude-storage-local\backups`, thư mục này đã được chép sang Ubuntu cùng bộ 4 thư mục và không vào git:

```powershell
$pg = 'C:\Program Files\PostgreSQL\17\bin'
$out = 'D:\claude-storage-local\backups'
New-Item -ItemType Directory -Force $out | Out-Null
& "$pg\pg_dump.exe" -h localhost -U personal_workspace -d personal_workspace -Fc -f "$out\personal_workspace-ubuntu.dump"
```

- Lệnh hỏi mật khẩu của user `personal_workspace` (mật khẩu trong `DATABASE_URL`); gõ vào không hiện ký tự.
- `-Fc` là định dạng custom, restore bằng `pg_restore`.
- Kiểm dump có dữ liệu: `(Get-Item "$out\personal_workspace-ubuntu.dump").Length` phải lớn hơn 0. Dump chứa dữ liệu thật và khóa API đã mã hóa: không đưa vào git, không gửi qua chat.
- Dừng web và worker trước khi dump để dữ liệu không đổi giữa chừng.

**Trên Ubuntu**, sau khi cài Postgres 17:

```bash
sudo -u postgres psql -c "CREATE USER personal_workspace WITH PASSWORD '<mat-khau-moi>';"
sudo -u postgres psql -c "CREATE DATABASE personal_workspace OWNER personal_workspace;"
sudo -u postgres psql -c "CREATE DATABASE personal_workspace_test OWNER personal_workspace;"
pg_restore -h localhost -U personal_workspace -d personal_workspace --no-owner \
  ~/Projects/claude-storage-local/backups/personal_workspace-ubuntu.dump
```

Rồi sửa `DATABASE_URL` và `DATABASE_URL_TEST` trong `.env` (bản Ubuntu) cho khớp mật khẩu mới, chạy `npm run db:generate` và `npm run db:status` để xác nhận migration khớp. Không chạy `reset`. Bảng pg-boss của worker nằm cùng DB nên được mang theo. Nếu `pg_restore` báo lỗi về extension, cài gói `postgresql-contrib` rồi restore lại.

## 5. Cài môi trường và chạy

Cần Node 22 (cài bằng nvm):

```bash
cd ~/Projects/Claude-storage/personal-workspace/app
npm ci
npm run db:generate
npm run db:deploy
npx next dev -p 3010          # web
npm run worker                # worker Studio
npm run worker:prompts        # worker crawl prompt
npm run worker:ai-office      # worker AI Office
```

Mỗi worker chạy trong một terminal riêng.

## 6. Git

### Claude-storage

Remote là `git@github-2:QuyTran-3012/Claude-storage.git`; alias `github-2` chưa có trên Ubuntu. Hai cách:

- **HTTPS** (đơn giản nhất):
  ```bash
  git remote set-url origin https://github.com/QuyTran-3012/Claude-storage.git
  ```
  (Lệnh `git remote set-url` bị chặn cho agent trong `.claude/settings.json`, người dùng tự chạy.)
- **SSH**: tạo key mới trên Ubuntu, thêm vào tài khoản `QuyTran-3012`, khai báo `Host github-2` trong `~/.ssh/config`.

Thư mục `.git` mang theo cấu hình author `QuyTran-3012`, giữ nguyên, không đặt lại bằng cấu hình global.

Sau khi copy từ NTFS:

- `git status` báo gần như mọi file đã sửa: chạy `git config core.fileMode false`, và kiểm `core.autocrlf`.
- Báo "dubious ownership": `git config --global --add safe.directory ~/Projects/Claude-storage`.

### Yuki-tool-main

Trên Windows, `git remote -v` ở thư mục này báo không phải git repo. Kiểm bằng `ls -a ~/Projects/Yuki-tool-main`:

- Có `.git`: `git remote -v` để xem remote.
- Không có `.git`: `git init` rồi `git remote add origin <url>`, hoặc clone lại từ GitHub và chép file vào.

Đây là dự án Android (Gradle): sửa `sdk.dir` trong `local.properties` sang đường dẫn Android SDK trên Ubuntu.

### tiktok-data

Không có file nào trong repo tham chiếu tới thư mục này, không cần sửa gì.

## 7. Kiểm tra sau khi chuyển

- [ ] `git status` trong `Claude-storage` sạch như bên Windows (không có thay đổi lạ về quyền hoặc xuống dòng)
- [ ] `grep` ở mục 3 không còn `D:` trong code
- [ ] `npm run typecheck` và `npm test` (đặt `DATABASE_URL_TEST` trỏ DB test, không dùng DB dev) chạy được
- [ ] Web lên ở cổng 3010, đăng nhập được
- [ ] Dữ liệu cũ (prompt, media, Studio) đọc được từ `claude-storage-local`
- [ ] Đã push thử một commit

## Chưa kiểm chứng

Hướng dẫn rút ra từ việc đọc code trên Windows, chưa chạy trên Ubuntu. Các script `.sh` mới (`graphify.sh`, `cit-voice.sh`) mới chỉ qua `bash -n`, chưa chạy thật. Chưa kiểm: nội dung `.env` và `.env.local` (`.claude/settings.json` đang chặn agent đọc), nhánh Linux của adapter AI Office và việc chạy CIT / Playwright trên Linux.
