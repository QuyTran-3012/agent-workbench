# Memory: personal-workspace

Bài học kỹ thuật riêng của dự án, ghi theo ngày. Không ghi dữ liệu cá nhân hoặc secret; giữ dưới 100 dòng. Quyết định kiến trúc và phạm vi xem trong roadmap; cách cài đặt xem `docs/local-setup.md`. Bài học về pipeline AI Office (stage, worker, CLI agent) nằm ở `docs/ai-office/pipeline-lessons.md`; đọc file đó khi sửa module `ai-office`.

## 2026-11-08: Setup, Auth, PostgreSQL & Tooling
- Better Auth 1.7.18 dùng Prisma adapter fallback 7.10.1, khóa đúng phiên bản. Proxy (`src/proxy.ts`) chỉ kiểm cookie phiên; phiên thật và quyền kiểm ở layout, page và action (`src/server/session.ts`), đừng dựa vào proxy.
- Test setup chuyển `DATABASE_URL_TEST` trước khi import db/auth. Next 16 typegen thay validator cũ sau khi đổi route group.
- next-themes cần tránh forcedTheme để toggle hoạt động; ngôn ngữ mặc định fallback tiếng Anh nếu thiếu cookie locale `vi`.
- Client Component cấm import runtime từ module server (`pg`, `dns`, `fs`, `net`, `node:dns/promises`...); Turbopack kéo module Node vào bundle client và build crash. Tách metadata (vd. `registry.ts`) khỏi logic chạy server (`testing.ts`).
- Server component không được gọi hàm export từ module `"use client"` (lỗi "Attempted to call X() from the server"); hàm dùng chung để trong file thường (vd. `slugify.ts`).

## 2026-11-09: Docker Compose & Knowledge Graph iframe
- Dockerfile Next build cần URL DB giả để chạy `prisma generate`. Iframe sandbox Knowledge Graph đồng bộ theme qua query param và `postMessage`.

## 2026-11-10: Prisma, YouTube Studio, Muse AI
- Cột JSON nullable của Prisma 7 (`scriptIssues`) yêu cầu truyền `Prisma.DbNull` thay vì `null`.
- Script/worker ESM import `@/server/db` phải nạp `import "dotenv/config"` ở dòng đầu tiên trước các static import khác.
- Muse AI giới hạn thời lượng cảnh là 5s, 10s hoặc 15s (`thoi_luong`); prompt sinh cảnh cần kèm yêu cầu thời lượng cụ thể.
- `@updatedAt` do Prisma Client cập nhật; khi cập nhật bằng SQL trực tiếp phải ghi `updated_at` rõ ràng.
- Key đặt trong spread có điều kiện (`...(x ? { model: "y" } : {})`) không bị TS kiểm excess property, còn test dùng DB giả, nên `Unknown argument` chỉ lộ khi chạy thật (2026-12-01, TASK-303). Đổi lệnh ghi Prisma thì so key với `schema.prisma` hoặc chạy một luồng trên DB test.

## 2026-11-11: Remotion, HyperFrames & Review Muse
- Remotion Free License dùng cho cá nhân/doanh nghiệp ≤ 3 người. Mọi action khóa video dùng `pg_advisory_xact_lock` bắt mã `P2028`.
- Playwright chỉ map timeout cụ thể thành lỗi domain; dọn profile mồ côi trên Windows cần xác thực đường dẫn con thực trước khi `fs.rm`.

## 2026-11-13: Tasks, API Keys, crawl, UI
- Thử lại mục lỗi của crawl run đã kết thúc: đưa run về `queued` trong cùng transaction với các work item; worker tự claim và cấp lease. `running` với lease rỗng không được worker nhận hoặc reaper thu hồi.
- Reviewer nhận task `in_review`: chuyển `assignedAgent` sang reviewer, lưu history `oldValue` là executor. Khi reject, tìm executor từ history; task thiếu history báo `EXECUTOR_NOT_DETERMINED`, không tự đoán. Lệnh executor `get/start` vẫn chặn task của agent khác kể cả khi tài khoản có quyền reviewer/planner.
- Card Tasks trên board: tiêu đề dài cần `[overflow-wrap:anywhere]` và giới hạn 2 dòng, không thì vỡ layout.
- Base URL provider YouTube khóa cứng endpoint Google để chống SSRF. Key giải mã chỉ giữ trong state của dialog React, không đưa vào state chung hay URL.
- Chromium/Windows: `<select>` native bung popup trắng ở Dark Mode trừ khi có `dark:[color-scheme:dark] [color-scheme:light]`. Không đè `grid` lên `FieldGroup` (đã là `flex-col`); bọc select bằng `appearance-none pr-10` kèm icon mũi tên riêng.
- Creation endpoint không để payload client chọn trạng thái lifecycle: ép trạng thái đầu sau validation, có test gửi trạng thái cuối giả và kiểm service nhận `DRAFT` (2026-11-16).

## 2026-11-13: Graphify
- `graphify hook install` cd về gốc git rồi mới tìm `graphify-out/`, nên không cập nhật graph nằm trong thư mục con. Giữ bước `update .` bằng rule trong `AGENTS.md`. `graphify codex install` chỉ ghi mục `## graphify` vào `AGENTS.md` (hook Codex là no-op), nên một mục viết tay phủ cả ba agent.
- Sandbox có thể khiến wrapper báo `No Python` dù Python vẫn chạy được: xác minh quyền truy cập trước, không tự cài lại Python dùng chung. Chuyển thư mục project thì tạo lại venv (`pyvenv.cfg` chứa đường dẫn tuyệt đối).
- Runtime Graphify thiếu tree_sitter_sql: bỏ qua file SQL, nên review migration phải đọc SQL trực tiếp.

## 2026-11-15: Dev server, cache Next, QA build
- Action mới có trong manifest nhưng POST lỗi `undefined.apply`: restart web và đổi tên cache `.next/dev`, rồi tải lại trang để nhận action ID mới. Sau `prisma generate`, web đang chạy có thể vẫn dùng client cũ (log `Unknown field`): cũng restart web và chuyển cache `.next/dev`.
- Chạy Next bằng đường dẫn tuyệt đối tới Node 22 vẫn phải thêm Node 22 vào PATH cho tiến trình con PostCSS.
- QA build: `NEXT_BUILD_DIR` chỉ tách output, Next vẫn ghi `next-env.d.ts` và `tsconfig.json` chung, nên khi web dev dùng bind mount thì build QA từ checkout riêng. ESLint/Vitest phải bỏ qua `.next-*`, nếu không báo hàng nghìn lỗi giả.
- Đổi tên/chuyển route để lại `.next/types`, `.next/dev/types`, `.next/qa-*`, `.next-qa` nhắc route cũ (lỗi typecheck giả): xóa rồi chạy lại. Menu mới trong dev bị hydration mismatch: `docker compose restart web`.
- `npm run build` trên host không phá dev server trong Docker (container dùng volume `app-next` riêng); chạy chung thư mục với `next dev` thì lần tải đầu sau build chậm vài giây.
- CIT cần cả dịch vụ Python ở cổng 8001 và worker `studio-tts`; chỉ chạy worker vẫn nhận `CIT_UNAVAILABLE`.

## 2026-11-16: DB test, schema, nhiều phiên
- Hai session cùng commit lên main có thể ghi đè `schema.prisma` bằng bản cũ (`de0a14f` làm mất 3 cột Muse, khôi phục ở `3b55df3`). Sau mỗi commit của session khác, kiểm `git show HEAD:...schema.prisma` còn đủ cột.
- Thêm cột Prisma: sau `db:deploy` cho DB dev phải áp migration lên cả `personal_workspace_test`, không thì cả bộ test tích hợp fail ("Invalid `findMany()`"). Áp bằng script đọc `DATABASE_URL_TEST` từ `.env` rồi `prisma migrate deploy` (kiểm tên DB trước, không in chuỗi kết nối).
- Dev DB lệch thì `migrate dev` đòi reset: không reset, tạo SQL bằng `DATABASE_URL=postgresql://u:p@localhost:1/x npx prisma migrate diff --from-schema <schema cũ> --to-schema prisma/schema.prisma --script`, ghi vào thư mục migration rồi `npm run db:deploy`. Auto mode chặn áp migration lên DB test bằng script tự nạp `.env`: để người dùng tự chạy.
- Test DB có thể còn user admin `qa-backup-user-*` nếu `backup.test.ts` bị ngắt: mọi test tạo admin sau đó lỗi `users_single_admin`; xóa dòng đó rồi chạy lại.
- Slot worktree không có `.env`/`node_modules`: typecheck cần `DATABASE_URL=postgresql://u:p@localhost:1/x npx prisma generate` trước; `npm test` và build đầy đủ chỉ chạy ở main.
- Stage riêng một patch trong working tree dirty làm dòng hash `index` của `git diff` đổi: so nội dung hunk, không so cả chuỗi diff.
- Đổi công thức hash snapshot Muse hoặc cấu trúc `buildScenePrompt` làm clip/demo cũ báo lỗi thời một lần (chấp nhận được); regex lookahead của `samePromptIgnoringContinuity` phải sửa cùng builder.

## 2026-11-17: ElevenLabs, TikTok, prompt Philosophy
- ElevenLabs `/shared-voices` có `search` nhưng không có query `voice_id`; import theo ID thì thử `GET /voices/:id`, rồi tìm exact ID trong shared voices. Sync giữ voice có trong favorites của bất kỳ user nào; collection là nguồn sự thật thì xóa cả voice và preference nằm ngoài collection.
- TikTok: Playwright là phương án login/publish duy nhất, mỗi account một persistent profile, CAPTCHA/2FA handoff cho người dùng, không né anti-bot. Publish tham chiếu snapshot + render bất biến, có idempotency riêng; không lưu cookie/token rõ trong DB/log.
- Job `tiktok_login` dùng `worker/main.ts` lane `login`; `npm run worker` phải có `--tsconfig tsconfig.worker.json`, nếu không `server-only` làm worker crash và account đứng ở `queued`.
- Prompt Philosophy chạy thật lấy từ bảng `studio_script_prompts`; backup cũ lệch DB thì chụp nội dung hiện tại trước rồi cập nhật theo điều kiện `key + content` trong transaction.

## 2026-11-22: Docker, noVNC, ops agent
- Chrome ở container worker, Xvfb ở container `desktop` (khác IPC namespace) → MIT-SHM hỏng, cửa sổ trắng. Sửa: Xvfb `-extension MIT-SHM` và x11vnc `-noshm`. Đừng `pkill -f <chuỗi>` trong cùng `sh -c` chứa chuỗi đó: nó tự giết lệnh.
- Thêm service vào `runtime-ops/registry.ts` thì phải restart `personal-workspace-ops-agent` (nạp registry lúc khởi động). `read` trong `docker compose run` (TTY) giữ ký tự xóa lùi: nhận tham số qua đối số lệnh.
- `yaml` Document API giữ flow style `{ ... }` khi `set`; đặt `map.flow = false` và `doc.createNode(...)` để ra block style.
- ReactFlow `fitView` thu sơ đồ theo chiều rộng: quá 4 node/hàng thì chữ còn ~5px; xuống hàng và để chiều cao canvas theo nội dung.
- Browser pane bị ẩn thì trang chạy nền (transition không xong, screenshot trễ): kiểm bằng JS/DOM; Ctrl+K bị pane chặn, dispatch bằng JS.

## 2026-11-22: giao việc cho agy trong dự án này
- agy flash/hydrogen qua gate nhưng hay sai chỗ phụ thuộc runtime (race khi kiểm busy, lộ `err.message`, viết lại helper có sẵn): đối chiếu registry/code và grep helper trước khi nhận.
- `--print-timeout` 15m quá ngắn cho L3; dùng 25–40m, tách task gộp nhiều khu. Run `failed` vì hết giờ có thể đã đủ file: xem `git status`/`touchedFiles` trong slot rồi tự chạy gate. agy vẫn tự `git commit` dù brief cấm: kiểm `git log` của nhánh.
- `--add-dir` thư mục ngoài làm agy lấy nhầm cwd; brief ghi đường dẫn slot, `cd app/` và vài file mẫu, kèm danh sách file người dùng đang sửa dở để cấm. "empty conversation id" là lỗi tạm.
- Reset slot sau task có `git mv`: `git reset --hard` rồi `git clean -fd`. Repo dùng chung với phiên khác: chỉ `git add` file của mình; file chung như `context.md` áp bằng `git apply` từ diff của slot.

## 2026-11-21: Docker Compose dev (chuyển từ memory gốc 2026-12-13)
- Worker trong compose gọi thẳng `node_modules/.bin/tsx` dạng exec; `npm run` làm PID 1 nhận SIGTERM rồi cắt worker trước khi tắt êm.
- Chrome trong container lỗi "failed to move to new namespaces" do seccomp mặc định của Docker (không phải AppArmor); `seccomp=unconfined` chạy được.
- Project compose tạm (`-p ...-check`) có DB rỗng phải dùng `CLAUDE_STORAGE_LOCAL`/`STUDIO_STORAGE_DIR` tạm: `worker-main` xóa profile Muse không có trong DB (đã mất một profile thật).

## 2026-11-25: Engineering Studio code runner
- Test iframe sandbox của code runner phải trong trình duyệt thật: CSP `script-src 'unsafe-inline'` chặn eval nên ví dụ không chạy dù unit test xanh; cần thêm `'unsafe-eval'` (iframe không allow-same-origin, default-src none).
