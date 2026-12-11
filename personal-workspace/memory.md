# Memory: personal-workspace

Bài học kỹ thuật riêng của dự án, ghi theo ngày. Không ghi dữ liệu cá nhân hoặc secret; giữ dưới 100 dòng. Quyết định kiến trúc và phạm vi xem trong roadmap; cách cài đặt xem `docs/local-setup.md`.

## 2026-11-19: Gộp AI Office cũ vào AI Office Clone
- Menu giờ chỉ có `ai-office` (slug, route, env `AI_OFFICE_*`, queue `ai-office`, script `worker:ai-office`, bảng `ai_office_*`). Các tên "clone" trong plan, review và `.delegate` cũ là lịch sử, không đổi. Tab Batches ở `/ai-office/batches`.
- Test DB có thể còn user admin `qa-backup-user-*` nếu `backup.test.ts` bị ngắt: mọi test tạo admin sau đó lỗi `users_single_admin`; xóa dòng đó rồi chạy lại.
- Thư mục `.next/qa-*` và `.next-qa` cũ nằm trong `tsconfig include`: xóa chúng trước khi typecheck sau khi đổi tên route, nếu không báo lỗi giả.

## 2026-11-17: Review và worktree thư viện hình ảnh
- Runtime Graphify hiện thiếu tree_sitter_sql: update AST thành công nhưng bỏ qua file SQL; review migration phải đọc SQL trực tiếp, không suy từ graph rằng migration đã được kiểm.
- Khi stage riêng một patch schema trong working tree dirty, `git diff` unstaged đổi dòng hash `index` dù các hunk cũ còn nguyên. So nội dung hunk thay vì toàn bộ chuỗi diff để tránh báo nhầm mất thay đổi.

## 2026-11-08: Setup, Auth, PostgreSQL & Tooling
- Better Auth 1.7.18 dùng Prisma adapter fallback 7.10.1, khóa đúng phiên bản. Proxy (`src/proxy.ts`) chỉ kiểm cookie phiên; phiên thật và quyền kiểm ở layout, page và action (`src/server/session.ts`), đừng dựa vào proxy.
- Test setup chuyển `DATABASE_URL_TEST` trước khi import db/auth. Next 16 typegen thay validator cũ sau khi đổi route group.
- next-themes cần tránh forcedTheme để toggle hoạt động; ngôn ngữ mặc định fallback tiếng Anh nếu thiếu cookie locale `vi`.
- Client Component cấm import runtime từ module server (`pg`, `dns`, `fs`, `net`...); Turbopack sẽ kéo module Node vào bundle client gây crash build.

## 2026-11-09: Docker Compose & Knowledge Graph iframe
- Dockerfile Next build cần URL DB giả để chạy `prisma generate`. Iframe sandbox Knowledge Graph đồng bộ theme qua query param và `postMessage`.

## 2026-11-10: YouTube Studio & Muse AI
- Cột JSON nullable của Prisma 7 (`scriptIssues`) yêu cầu truyền `Prisma.DbNull` thay vì `null`.
- Script/worker ESM import `@/server/db` phải nạp `import "dotenv/config"` ở dòng đầu tiên trước các static import khác.
- Muse AI giới hạn thời lượng cảnh là 5s, 10s hoặc 15s (`thoi_luong`); prompt sinh cảnh cần kèm yêu cầu thời lượng cụ thể.

## 2026-11-11: Remotion, HyperFrames & Review Muse
- Remotion Free License dùng cho cá nhân/doanh nghiệp ≤ 3 người. Mọi action khóa video dùng `pg_advisory_xact_lock` bắt mã `P2028`.
- Playwright chỉ map timeout cụ thể thành lỗi domain; dọn profile mồ côi trên Windows cần xác thực đường dẫn con thực trước khi `fs.rm`.

## 2026-11-13: Tasks, API Keys, crawl
- Thử lại mục lỗi của crawl run đã kết thúc: đưa run về `queued` trong cùng transaction với các work item; worker tự claim và cấp lease. `running` với lease rỗng không được worker nhận hoặc reaper thu hồi.
- Reviewer nhận task `in_review`: chuyển `assignedAgent` sang reviewer, lưu history `oldValue` là executor. Khi reject, tìm executor từ history để trả về `to_do` và gán lại; task thiếu history báo `EXECUTOR_NOT_DETERMINED`, không tự đoán.
- Phân quyền theo hành động: lệnh executor `get/start` vẫn chặn task của agent khác kể cả khi tài khoản có quyền reviewer/planner; muốn review phải dùng đúng luồng `review/approve/reject`.
- Card Tasks trên board: tiêu đề dài cần `[overflow-wrap:anywhere]` và giới hạn 2 dòng, không thì vỡ layout.
- Turbopack chặn build nếu Client Component import module chứa `node:dns/promises`: tách metadata provider (`registry.ts`) khỏi logic kiểm thử chạy server (`testing.ts`).
- Base URL provider YouTube khóa cứng endpoint Google để chống SSRF. Key giải mã chỉ giữ trong state của dialog React, không đưa vào state chung hay URL.
- Chromium/Windows: `<select>` native bung popup trắng ở Dark Mode trừ khi có `dark:[color-scheme:dark] [color-scheme:light]`. Không đè `grid` lên `FieldGroup` (đã là `flex-col`); bọc select bằng `appearance-none pr-10` kèm icon mũi tên riêng.

## 2026-11-13: Graphify cho mọi agent
- `graphify hook install` cd về gốc git (`D:\Claude-storage`) rồi mới tìm `graphify-out/`, nên không cập nhật graph nằm trong thư mục con. Giữ bước `update .` bằng rule trong `AGENTS.md`.
- `graphify codex install` chỉ ghi mục `## graphify` vào `AGENTS.md`, hook Codex đi kèm là no-op; Antigravity và Claude Code cũng đọc `AGENTS.md`, nên một mục viết tay (gọi qua `tools/graphify.ps1`) phủ cả ba agent.

## 2026-11-14: Runtime Graphify trên máy hiện tại
- Sandbox có thể khiến wrapper Graphify báo `No Python` dù Python311 vẫn chạy được: ngày 14/11, cùng lệnh `query` thành công khi chạy qua quyền ngoài sandbox được phê duyệt. Không kết luận Python bị gỡ chỉ từ lỗi venv hoặc PATH trống; xác minh quyền truy cập trước, không tự nâng cấp hay cài Python dùng chung.
- Graphify hiện dùng Python 3.11 riêng trong `.tools/graphify/python/`; venv trỏ tới bản này và giữ nguyên gói đã ghim. Khi chuyển thư mục project, tạo lại venv vì đường dẫn trong `pyvenv.cfg` là tuyệt đối; hướng dẫn ở `docs/local-setup.md`.

## 2026-11-15: Khôi phục server action trong dev
- Nếu action mới có trong manifest nhưng POST lỗi `undefined.apply`, kiểm tra bằng cookie giả không rỗng: proxy cho qua, action đúng phải chuyển sang đăng nhập. Có thể khôi phục bằng restart web và đổi tên cache `.next/dev`; sau tạo cache mới cần tải lại trang để nhận action ID mới.
- Khi khởi động Next bằng đường dẫn tuyệt đối tới Node 22, vẫn phải thêm Node 22 vào PATH cho tiến trình con PostCSS; chỉ chọn executable của tiến trình cha chưa đủ. QA build phải chạy từ thư mục checkout riêng khi web dev dùng bind mount: `NEXT_BUILD_DIR` chỉ tách output, Next vẫn ghi file dùng chung `next-env.d.ts` và `tsconfig.json`. Nếu dev lặp Fast Refresh sau build, chuyển output QA ra khỏi cây được theo dõi, hoàn tác thay đổi cấu hình do build và restart riêng web để Next tạo lại type cho dev.
- CIT cần cả dịch vụ Python ở cổng 8001 và worker `studio-tts`; chỉ chạy worker vẫn nhận `CIT_UNAVAILABLE`. Python trong `.venv` đã cài chạy được trực tiếp, không cần `uv` trong PATH; sandbox có thể chặn Python nền của uv dù môi trường không hỏng.


## 2026-11-16: Request intake lifecycle state

- Creation endpoints must not let client payloads choose lifecycle state. Force the server-defined initial state after validation, and regression-test a forged terminal state by asserting the service receives `DRAFT`.

## 2026-11-16: Muse AI update (T1–T6)
- Hai session cùng commit lên main có thể ghi đè `schema.prisma` bằng bản cũ: `de0a14f` (ai-office-clone) làm mất 3 cột `museNoVoice/museSubtitles/museVoiceMerge` của T4, phát hiện qua typecheck/test lỗi; khôi phục ở `3b55df3`. Sau mỗi commit của session khác, kiểm `git show HEAD:...schema.prisma` còn đủ cột trước khi review tiếp.
- Hash snapshot Muse gồm subtitles, captions, `audioAssetId`, `audioOffsetMs`: đổi công thức hash làm snapshot/demo cũ báo lỗi thời một lần, chấp nhận được.
- Test DB `personal_workspace_test` lệch migration AI Office nên `migrate deploy` lỗi; thêm cột bằng SQL cộng thêm qua `pg`, rồi `db:generate`. Slot worktree không có `.env`/`node_modules`: `npm test` và build đầy đủ chỉ chạy ở main.
- Chưa kiểm render Muse thật có giọng CIT (cần clip Muse và CIT cổng 8001).

## 2026-11-17: Prompt cảnh Muse (Phase A)
- Đổi cấu trúc `buildScenePrompt` (mốc thoại, trạng thái cuối) làm mọi clip Muse cũ báo lỗi thời một lần; dialog xác nhận gửi Muse ở `scene-editor.tsx` báo số clip sẽ tạo lại.
- Regex lookahead của `samePromptIgnoringContinuity` phải sửa cùng builder mỗi khi thêm/đổi phần đứng sau Continuity.

## 2026-11-17: Gate QA và metadata prompt
- Build QA có `NEXT_BUILD_DIR` riêng: ESLint/Vitest cũng cần bỏ qua `.next-*`, nếu không lint quét output sinh tự động và có thể báo hàng nghìn lỗi giả. Dùng thư mục con `.next/` cho QA để không thay cache dev.
- `@updatedAt` do Prisma Client cập nhật; khi cập nhật bằng SQL trực tiếp phải ghi `updated_at` rõ ràng. Backup template DB để ngoài `public/` và ngoài git.
- DB test còn migration AI Office thất bại P3009 và thiếu `ai_office_clone_projects.version`; áp dụng SQL cộng thêm của Studio trong transaction chỉ kiểm được thay đổi đó, không chứng minh toàn bộ migration history đã khỏe.
- Sau `prisma generate`, web Next đang chạy có thể vẫn dùng bundle client cũ dù typecheck/test qua: log báo `Unknown field` ở field đã có trong schema. Khởi động lại riêng web và chuyển cache `.next/dev` sang thư mục backup để buộc nạp client mới; kiểm runtime và HTTP sau restart, không chỉ kiểm DB bằng SQL.

## 2026-11-17: ElevenLabs voice import
- ElevenLabs `/shared-voices` hỗ trợ `search` nhưng không có query `voice_id` riêng; import theo ID nên thử `GET /voices/:id`, rồi tìm exact ID trong kết quả shared voices.
- Voice ElevenLabs được người dùng đánh sao phải được giữ ở catalog khi sync; sync chỉ được xóa các voice không nằm trong favorites của bất kỳ user nào.
- Khi collection là nguồn sự thật, sync phải xóa cả voice và preference reference nằm ngoài collection; collection `Youtube` có thể tồn tại nhưng đang rỗng.

## 2026-11-17: Thư viện hình ảnh nhập 105 bản ghi
- DB test `personal_workspace_test` được drop và tạo lại (người dùng đồng ý), `migrate deploy` áp đủ 46 migration; P3009 hết. Integration test importer (8) và AI Office service chạy thật, 56 pass. Migration đã seed S01 "Bright Cinematic 2D", nên test va chạm tên phải lọc theo `existingId`, không `find` theo tên.
- Importer áp trên DB dev: 50 style (tổng 68), 40 mood, 15 preset, dry-run lần hai 105 unchanged, 18 style cũ giữ nguyên so với backup trước nhập (`D:\claude-storage-local\backups\`).
- Chặn còn lại ngoài job: `npm run build` lỗi `node:fs` ở `ai-office-clone/settings/roles/page` (bundle client), và 7 test `tasks-full-integration` lệch `TASK-081` vs `TASK-81` khi chạy trên DB test thật.

## 2026-11-17: Plan TikTok publishing
- Đã chốt Playwright là phương án login/publish duy nhất cho TikTok; mỗi account dùng persistent profile riêng, challenge CAPTCHA/2FA phải handoff cho người dùng, không xây cơ chế né anti-bot.
- Publish phải tham chiếu snapshot + render bất biến và có idempotency riêng; không đăng theo “latest file” hoặc lưu cookie/token rõ trong DB/log.

## 2026-11-17: TikTok login worker startup
- Job `tiktok_login` dùng legacy `worker/main.ts` lane `login`; lệnh `npm run worker` phải chạy với `--tsconfig tsconfig.worker.json`, nếu không `server-only` làm worker crash và account đứng ở `queued`.

## 2026-11-18: Philosophy prompt backup và cập nhật an toàn
- Prompt Philosophy chạy thật lấy từ bảng `studio_script_prompts`; file `app/scripts/studio-prompts/philosophy-system.md` là bản cập nhật qua script, không được giả định migration/backup cũ còn khớp DB.
- Khi backup cũ lệch DB, chụp nội dung hiện tại trước rồi cập nhật theo điều kiện `key + content` trong transaction để tránh ghi đè sửa tay hoặc phiên cập nhật khác.

## 2026-11-19: agy stdin stream-json
- `agy --input-format stream-json` cần mỗi dòng stdin là `{"event":"user","message":{"content":"<prompt>"}}`; text thô làm agy thoát mã 1 ("failed to decode stream input"). `--print` trần không đọc stdin. Đã kiểm thật, agy ghi file được trong print mode.

## 2026-11-19: Skill vendor và quy tắc agent AI Office
- 10 skill cài vào `ai-office/config/skills/vendor/` (không phải `.claude/skills/`); thêm skill mới = copy thư mục, tính sha256 của `SKILL.md` sau khi đổi CRLF thành LF, thêm vào `registry.yaml` (LF trên Ubuntu, kiểm 2026-11-24) và `profiles.yaml`. `profiles.yaml` chỉ là seed: DB đã có profile thì phải seed lại (force) hoặc sửa trong UI.
- `global.md` cấm agent đụng `.env*` và bắt dump DB trước khi làm việc với DB. `prepareWorktree` (`worktree-setup.ts`) chạy `npm ci` và `prisma generate` cho worktree mới, nhưng chỉ tìm `package-lock.json` ở `.` và `app`, nên repo mà app nằm ở thư mục con khác (ví dụ `personal-workspace/app`) chưa được cài.

## 2026-11-19: Lập plan thật bằng claude
- Planning chạy nền: lệnh Telegram/web chỉ enqueue job `kind:"planning"` vào queue `ai-office`; worker chạy `runPlanningPipeline` với runner được truyền vào (`planning.ts` không được import `real-runner`, sẽ vòng import). Muốn chạy thật phải restart worker và web.
- `claude -p --output-format stream-json` cần `--verbose` và `--permission-mode acceptEdits --add-dir <outputDir>`, nếu không Write bị từ chối.
- Cột `ai_office_tasks.description` thêm bằng migration tay; DB test đã thêm cột bằng SQL (chưa ghi vào `_prisma_migrations`, `db:deploy` trên DB test có thể báo cột đã tồn tại).
- Nhiều file nguồn lẫn CRLF/LF: script sửa nhiều dòng phải chuẩn hóa `\r\n` trước; Bash tool làm hỏng `\n` trong heredoc, dùng `String.fromCharCode(10)`.

## 2026-11-20: Token/cost của CLI
- Usage đọc từ stdout stream-json: claude dòng `type:"result"` (có `total_cost_usd`), codex cộng các `turn.completed`, agy dòng `event:"result"`. Chỉ claude có cost; codex/agy chỉ có token. `inputTokens` đã gồm cache; lưu ở `ai_office_agent_runs` (`input/output/cached_tokens`, `cost_usd`) qua `usage-record.ts`.
- `runSecureProcess` chỉ giữ 1 MB đầu của stdout; dòng usage ở cuối nên đọc thêm `stdoutEnd` (64 KB cuối). Task bị hủy/lỗi trước khi runner trả về thì không có usage.
- DB test cần thêm 4 cột này bằng SQL (đã làm) vì migration history test lệch.

## 2026-11-21: tab Runtime giao agy flash
- agy `gemini-3.8-flash-medium` làm đạt gate cả 6 task, nhưng cần soi: race khi kiểm busy (phải dùng chung một advisory lock cho mọi lệnh thay đổi, kể cả `all-workers`), lỗi 500 lộ `err.message`, docs đoán sai nội dung cảnh báo. Đối chiếu với registry/code trước khi nhận.
- `npm run build` trên host không phá dev server trong Docker: container dùng volume `app-next` riêng cho `.next`.

## 2026-11-22: Chrome trong noVNC trắng trơn
- Chrome chạy ở container worker, Xvfb ở container `desktop` (chung socket X qua volume nhưng khác IPC namespace) → MIT-SHM hỏng, cửa sổ hiện trắng (cả thanh địa chỉ). Sửa: Xvfb `-extension MIT-SHM` và x11vnc `-noshm` (thiếu `-noshm` thì x11vnc chết, noVNC báo 404/connection refused).
- Thử nhanh: mở Chrome tạm với `--user-data-dir=/tmp/...` và trang `data:` nền đỏ trong container worker. Đừng `pkill -f <chuỗi>` trong cùng `sh -c` chứa chuỗi đó: nó tự giết lệnh.

## 2026-11-22: vnc-gate và ops agent
- Thêm service vào `runtime-ops/registry.ts` thì phải `systemctl --user restart personal-workspace-ops-agent`; agent nạp registry lúc khởi động, service mới bị báo "not allowed".
- `read` trong `docker compose run` (TTY container) giữ ký tự xóa lùi trong chuỗi; nhận tham số qua đối số lệnh thay vì hỏi.

## 2026-11-22: job tab Jobs giao agy flash
- agy hay chạm `--print-timeout` khi đang chạy gate cuối: 15m là quá ngắn cho task L3, dùng 25–30m; khi `result.json` báo `failed` nhưng file đã có thì chạy lại gate rồi review như thường. Slot sau mỗi task: `git checkout -- <file>` rồi `--detach`; `rm -rf` thư mục có file đã track thì phải khôi phục lại.
- Menu mới trong dev: server vẫn render bản cũ gây hydration mismatch, `docker compose restart web` là hết.
- Brief nên ghi file người dùng đang sửa dở (vd. `runbook.md`) vào danh sách cấm.
- `pipeline.test.ts` (runner settles after abort) lỗi ổn định từ trước ngày 2026-11-22, không liên quan job này.

## 2026-11-22: Engineering Studio (T1–T4, sync nội dung)

- agy relay: `--add-dir` thêm thư mục ngoài (NewMenu) làm agy lấy nhầm cwd và đọc tràn; brief phải ghi đường dẫn slot, `cd` vào `app/` và liệt kê vài file nguồn mẫu. Lỗi "backend returned an empty conversation id" là lỗi tạm, chạy lại là được.
- Dev DB lệch (`prompt_entries` thiếu 2 index từ trước) nên `migrate dev` đòi reset: không reset, tạo SQL bằng `DATABASE_URL=postgresql://u:p@localhost:1/x npx prisma migrate diff --from-schema <schema cũ> --to-schema prisma/schema.prisma --script`, ghi vào thư mục migration rồi `npm run db:deploy`. Auto mode chặn áp migration lên DB test bằng script tự nạp `.env`: để người dùng tự chạy.
- `yaml` Document API giữ nguyên flow style `{ ... }` của node cũ khi `set`; đặt `map.flow = false` và `doc.createNode(...)` để ghi ra block style dễ sửa tay.

## 2026-11-22: tách menu Vận hành khỏi AI Office
- Chuyển route trong Next để lại `.next/types` và `.next/dev/types` nhắc route cũ (2 lỗi typecheck giả): xóa hai thư mục rồi chạy lại. Menu mới cũng cần `docker compose restart web`.
- agy flash: task gộp nhiều khu (menu, quyền, layout, chuyển hướng) hết 15 phút mà không ghi file; tách nhỏ và để 25 phút. Run báo `failed` do hết giờ nhưng file có thể đã đủ: kiểm bằng `git status` trong slot và tự chạy gate.
- Reset slot sau task có `git mv`: dùng `git reset --hard` rồi `git clean -fd` (rename đã stage làm `checkout -- .` không dọn được).
- Repo dùng chung với phiên khác: `git add` chỉ đúng file của mình; file chung như `context.md` áp bằng `git apply` từ diff của slot thay vì chép đè.


## 2026-11-22: Engineering Studio
- Server component không được gọi hàm export từ module `"use client"` (lỗi "Attempted to call X() from the server"); hàm dùng chung để trong file thường (vd. `slugify.ts`).
- Browser pane bị ẩn thì trang chạy nền: transition không xong, screenshot trễ. Kiểm tra hành vi bằng JS/DOM; Ctrl+K thật bị pane chặn, phải dispatch bằng JS.

## 2026-11-23: canvas AI Office, migration, agy
- Thêm cột vào Prisma: sau `db:deploy` cho DB dev, phải áp migration lên cả `personal_workspace_test`, không thì cả bộ test tích hợp AI Office fail ("Invalid `findMany()`"). Áp bằng script đọc `DATABASE_URL_TEST` từ `.env` rồi chạy `prisma migrate deploy` (kiểm tên DB trước, không in chuỗi kết nối).
- `next build` chạy chung thư mục với `next dev` vẫn để dev server chạy được, nhưng lần tải đầu sau build chậm vài giây (compile lại).
- ReactFlow `fitView` thu sơ đồ theo chiều rộng: lane 6 node/hàng cho scale 0.5 (chữ ~5px) khi canvas không zoom được. Xuống hàng sau 4 node và để chiều cao canvas theo nội dung.
- `agy` flash-high hết `--print-timeout 25m` ở T1 (L3 nhiều file) nhưng đã sửa đủ file; xem `touchedFiles` + chạy lại gate thay vì làm lại. Dùng 40m cho L3 UI. Test `a runner that settles after abort ends CANCELLED` (pipeline.test.ts) fail sẵn trên bản gốc.

## 2026-11-23: stage mới trong pipeline AI Office
- Thêm stage thực thi cần đủ 4 chỗ: `EXECUTION_STAGES` (adapters/types.ts), `STAGE_STATE` + `DEFAULT_ROLE` (pipeline.ts), `REQUIRED_ARTIFACTS` (handoffs.ts), `KNOWN_STAGE_IDS` (workflows.ts); cộng profile trong `profiles.yaml` và seed vào DB (`POST /api/ai-office/roles/seed` không `force` chỉ thêm profile thiếu). Worker systemd phải restart để nạp code mới.
- Registry skill: `path` tính từ gốc repo (thư mục chứa `personal-workspace/`), sha256 của SKILL.md với LF; skill nằm trong `personal-workspace/.claude/skills/` thì path bắt đầu bằng `personal-workspace/`.

## 2026-11-24: skill theo phạm vi task (agy flash)
- Skill của stage thực thi = `profile.skills` lọc theo `appliesTo` (registry) và scope task (`requiresUi`, `touchesBackend` trong tasks.json); hàm chung ở `skill-scope.ts`, khớp task với tasks.json dùng `matchTaskItem` (`task-execution.ts`). Planner không chọn skill nữa.
- agy viết lại logic khớp task trong page thay vì dùng helper có sẵn; khi review, grep helper cùng việc trước khi nhận.

## 2026-11-24: job pipeline bị giao trùng (pg-boss)
- Một job pg-boss chạy cả pipeline (tối đa 3 vòng sửa). `expireInSeconds` 900 làm job bị giao lại giữa chừng, hai pipeline chạy chồng nhau và task FAILED. Đã nâng lên 6 giờ (`AI_OFFICE_TASK_JOB_EXPIRE_SECONDS`) và thêm guard theo `taskRunId` trong `worker.ts`.
- Nút Hủy trên UI chỉ hiện khi task ở RUNNING. Job pg-boss `retry` còn lại phải hủy trước (`pgboss.job` state `cancelled`), rồi mới dừng tiến trình CLI; reaper tự đóng agent run mồ côi thành `timed_out`.

## 2026-11-24: final-review lặp vòng sửa
- Final-review `changes` chỉ được 1 vòng sửa tự động (`MAX_REVIEW_FIX_CYCLES`); lần thứ hai task FAILED với lý do "needs human input". Vòng thứ 2 và 3 từng chỉ lặp một mục agy không sửa được (bản ghi duyệt trước Start trong `plan.md`, ngoài allowlist), tốn khoảng 600–800k token mỗi vòng.
- DB giả trong `pipeline.test.ts` chỉ hiểu `in`/`notIn`, không hiểu `not`; dùng `notIn: [x]`.
- Plan `plan.md` của P01 vẫn ghi "chờ duyệt" dù đã có bản ghi `ai_office_approvals` (web, 2026-11-23); sửa file này cần người dùng tự ghi hoặc tự cho phép.
- Final-review nhận bản ghi duyệt plan từ `ai_office_approvals` trong prompt, vì `plan.md` giữ chữ "chờ duyệt" từ lúc nhập. Prompt planning cấm ghi điều kiện "chỉ Start sau khi duyệt" vào plan hoặc mô tả task. Plan nhập tay (như P01) vẫn có dòng đó, nhưng reviewer không còn coi là lỗi khi có bản ghi duyệt.
- Final-review gắn `Owner: developer|human` cho từng mục `changes`; toàn `human` thì task FAILED ngay. Lượt Implementation của vòng sửa tự động (không áp cho Retry thủ công: fix có thể đã nằm sẵn trong worktree sau lần chết vì quota, sửa 2026-12-01 cho TASK-303) mà dấu vân tay worktree (HEAD + status + diff) không đổi thì task FAILED ngay, không chạy tiếp Verification/Security/Review. Lấy dấu vân tay lỗi thì coi như có đổi.
- Lời chê của final-review phải dẫn dắt được: mỗi mục có `File:`, `Problem:`, `Fix:`; việc ngoài phạm vi file thì `Owner: human`. Retry thủ công tạo task run mới nên `bugReportFor` lấy báo cáo từ `retryCheckpoint.sourceRunId` (chỉ khi review còn `changes` hoặc test còn fail), nếu không agy mò lại từ đầu.
- Lỗi "fix run changed nothing" ghi `stage` của `task.failed` là stage kế tiếp (`retryStage`), vì Retry đọc stage từ event này; nếu không, retry lặp lại đúng lượt agy vô ích. Task FAILED trước thay đổi này vẫn có event cũ (stage implementation).

## 2026-11-26: AI Office cô lập project (spec `docs/superpowers/specs/2026-11-26-ai-office-project-isolation-design.md`)
- NEEDS_INPUT chỉ còn hai loại: `missing_env` (điền `.env`) và `approve_db_delete` (migration phá dữ liệu trên DB dev, hoặc xóa DB cũ trên 5433). Hết vòng sửa, sửa không đổi file, review toàn `Owner: human` giờ là FAILED. Trang giải thích là `input-request.html` do pipeline dựng (CSP chặt, trong iframe sandbox), UI lấy loại và nhãn qua `GET .../input-request?format=json`.
- Mỗi project (trừ `personal-workspace`, dùng `app-db-1`) có container `postgres:17` riêng, file `docker-compose.db.yml` và `.env.db` (gitignore) trong thư mục project ở main; DB `<key>_dev|_test|_shadow` với key đổi `-` thành `_`. Preflight chạy trước agent đầu: provision, đồng bộ DB dev theo main (dump SQL text rồi `migrate deploy`), ghi `.env`.
- `project.repoRoot` đã là thư mục project trong repo; `projectDir` (`git rev-parse --show-prefix`) chỉ dùng cho worktree. Nối thêm `projectDir` vào `repoRoot` ra đường dẫn đôi.
- Pattern `.gitignore` có `/` ở giữa gắn với thư mục chứa file `.gitignore` đó; tính lại theo thư mục ấy (`anchorPattern`), nếu không `app/src/generated/` ghi vào `.gitignore` gốc không khớp gì.
- `HostCommandRunner` chỉ cho `git` và `docker` (không `npx`, không env); prisma chạy qua `runNodeScript` trên CLI của project. `pg_dump -Fc` là nhị phân, không đi qua chuỗi utf8: dùng dump SQL text.
- agy `gemini-4-hydrogen-medium` làm đúng cấu trúc nhưng sai ở chỗ phụ thuộc môi trường thật (allowlist, dump nhị phân, đường dẫn); review phải đối chiếu runtime, test giả không bắt được. Model agy trong profile lưu cũ (`gemini-3.8-flash-*`) được ánh xạ khi spawn (`LEGACY_AGY_MODELS`).
- Chưa làm: migration `20261126164000_agy_gemini_4_hydrogen` chưa áp lên dev/test DB (không bắt buộc nhờ ánh xạ); `repo_root` của project personal-workspace trong DB vẫn là đường dẫn Windows cũ, sửa ở Settings > Projects.
- Graphify trong AI Office cần `graphify-out/graph.json` và `tools/graphify.sh` trong `project.repoRoot`; thiếu một trong hai thì bị bỏ qua. Pipeline làm mới graph một lần mỗi lượt chạy, sau preflight (lỗi chỉ cảnh báo `graph.warning`); planning cũng làm mới trước khi lập plan. Project mới: chép wrapper (Mekong dùng chung venv của personal-workspace, đổi bằng `GRAPHIFY_PYTHON`) rồi chạy `./tools/graphify.sh update .` một lần.

## 2026-11-27: nhánh chung, stage Push và Deployment
- `deployConfig` của project (schema chặt trong `projects.ts`) có `integrationBranch` và `deploy {composeFile, projectName, appDir, port}`. Có nhánh chung thì task cắt từ nó (`syncTaskWithIntegration` thay bước gộp tiền đề), xong thì `integrateTask` gộp `--no-ff` và push (không force, không nhánh bảo vệ), rồi `deployProject`: đồng bộ DB dev, ghi `.env` dev, `docker compose -p <project> up -d --build`. Task vẫn COMPLETED khi gộp, push hoặc build lỗi: node Push/Deployment đỏ qua sự kiện `run.*` với `stage` là `push`/`deployment`.
- `next start` bỏ qua biến `HOSTNAME`: muốn chỉ nghe loopback phải truyền `-H 127.0.0.1` (log hiện dòng "Network" là dấu hiệu đang mở ra LAN). Compose `network_mode: host` để URL DB `127.0.0.1:5434` trong `.env` dùng được trong container.
- Nhánh chung `mekong-contractors` trùng tên thư mục cùng tên: git báo "ambiguous argument", dùng `refs/heads/mekong-contractors`.
- Tạo nhánh chung phải từ nhánh có code (`ai-office/TASK-104`), không từ `main` vì Mekong chưa có app trên `main`.
- agy vẫn tự `git commit` dù brief cấm (T4); kiểm `git log` của nhánh sau mỗi lượt giao và gộp commit trước khi push.
- Sửa dữ liệu plan đã duyệt (tasks.json, acceptance.md, mã băm trong `ai_office_artifacts`) bị chặn là đúng; dùng lại task bằng yêu cầu mới. `claude` CLI chạm hạn mức 5 giờ thì pipeline báo "claude exited 1" (đọc `stdout.log` của lượt chạy để thấy "hit your 5-hour limit"), chờ reset rồi Retry.
- Panel Tasks hiện id vì sự kiện của task nhập tay không mang key/title: trang `ai-office/page.tsx` ghi đè key, title, state từ DB lên trạng thái dựng từ sự kiện; `task.cancelled` phải được `event-projection` xử lý.


## 2026-11-28: rework chọn stage (T1, T2)
- Slot worktree không có `.env`: typecheck cần `DATABASE_URL=postgresql://u:p@localhost:1/x npx prisma generate` trước.
- DB giả trong `pipeline.test.ts` bỏ qua `orderBy`, `aiOfficeAgentRun.findMany` luôn trả mới nhất trước; code cần thứ tự tăng dần thì query `desc` rồi `.reverse()` để test và Prisma thật khớp nhau.
- `planReworkStages` chỉ nhìn diff của vòng sửa hiện tại: stage đã pass trước đó vẫn phải chạy lại nếu một vòng sửa trước đổi file thuộc cờ của nó mà nó chưa được chạy (vd. verification rớt trước security). Lấy cờ từ `rework.planned` (`agentRunId`) của các lượt implementation sau lần pass cuối.
- `runHostCommand` nhận `env` (gộp sau env đã lọc); snapshot worktree dùng `GIT_INDEX_FILE` tạm để không đụng index thật.

## 2026-11-28: review delta, verification chạy script (T3)
- Có `verificationScripts` thì pipeline tự chạy `npm run <script>` qua `runNodeScript` (npm-cli bên cạnh Node của worker) trước agent, rồi ghi `verification-output.md`; agent chỉ chạy thêm lệnh khi output chưa đủ. Thời gian stage verification bằng thời gian script cộng thời gian agent.
- Review delta chỉ bật ở mode `on`, khi lần final-review trước là `changes` và diff rework có tối đa 200 dòng, 5 file. Thiếu dữ liệu nào thì quay lại review đầy đủ.

## 2026-11-28: chạy TASK-201 (P2 Mekong) qua AI Office
- `appDir` trong plan ghi từ gốc repo (`mekong-contractors/app`); pipeline giờ bỏ tiền tố project trước khi ghép (`projectRelativeAppDir`). `git diff HEAD` không thấy file chưa track, nên fingerprint "agent không đổi gì" phải băm thêm nội dung file chưa track.
- `new PgBoss` không có listener `error` thì một lần mất kết nối DB làm sập cả worker (lỗi nổ khi máy hết RAM vì một test stream vô hạn, cgroup lên 54 GB). Đã thêm listener trong `job-queue/client.ts` và `MemoryMax=20G`, `OOMPolicy=continue` trong unit systemd.
- Review final-review không hội tụ khi mỗi vòng là agent mới và mọi finding đều là "phải sửa": cần tách Must fix/Follow-up, bật `AI_OFFICE_SELECTIVE_RERUN=on` (delta review ~260k token thay vì ~800k) và dặn agy sửa cả lớp lỗi. Plan phải chốt trước các quyết định thiết kế mơ hồ, nếu không reviewer đảo qua đảo lại.
- Bước `git` coi `node_modules/.vite` và `.vitest-cache` ở gốc worktree là "ngoài thư mục project"; `commitTaskBranch` giờ bỏ qua các thư mục cache này.
- Container deploy của pipeline dùng compose và `app/.env` trong worktree tích hợp, project `mekong-contractors-app`; đặt biến bí mật vào đó (không phải `.env` ở repo chính) và tạo lại bằng `docker compose -p mekong-contractors-app -f <compose trong worktree> up -d --force-recreate --no-build`.

## 2026-11-29: UX Overview AI Office (T1–T21)
- `dependsOnTask` từ `listTasks`/`getPlanWithDetails` không select `planId`; UI tra `taskId -> planId` từ tập task của project khi cần nhãn plan của tiền đề.
- Tab Releases đọc lịch sử deploy từ sự kiện `task.integrated` / `task.deployed` / `task.deployment_failed` / `stage.skipped` (`modules/ai-office/deploy-history.ts`), không từ bảng `AiOfficeRelease` (chỉ có phát hành thủ công).
- Chuỗi hiển thị của AI Office đi qua `lib/i18n.ts` (vi và en); component mới nhận `labels`, mặc định tiếng Việt chỉ để test.
- Hai node `browser-qa` chỉ vẽ khi task có `requiresUi && browserQaRequested` hoặc stage đã chạy; workflow `backend-feature` không chạy nó.


## 2026-11-30: project memory AI Office (M7)
- Nghiệm thu memory bằng fixture trong tmp (`project-memory-acceptance.test.ts`): áp patch tay cần thay placeholder `contentHash` bằng sha256 của topic đã chuẩn hóa LF, nếu không entry bị bỏ. Kiểm panel trình duyệt cần đăng nhập admin và build web mới (container `app-web-1` chạy bản build cũ), nên để người dùng làm.
- Review sau merge: "cờ tắt thì không đổi hành vi" không tự đúng. `ProtectedPathsError` vẫn ném ở scope mode off (task sửa tsconfig/package.json scripts bị FAILED); verification bằng script, receipt bám tree, lọc evidence và bỏ stage security theo `risk: low` cũng chạy không cờ. Mọi nhánh mới phải gate theo `runContext.mode` và có test chạy với `legacyContext()`.
- `runContext.mode` đóng băng trong `policySnapshot.runContext`; test đổi mode bằng cách đặt ở đó, stub env không có tác dụng.
- Timeout của Prisma interactive transaction không dừng callback: giữ `pg_advisory_xact_lock` quanh việc dài hơn timeout thì khóa nhả giữa chừng, tiến trình khác chen vào.
- Guard đường dẫn bảo vệ từng bỏ qua file mới (status `A`), nên agent tạo được `.npmrc`, `AGENTS.md` lồng, config test mới. Kiểm cả file thêm mới, và chặn `ai-office/memory/**` để agent không tự ghi memory "accepted" cho stage sau.
- Khóa duyệt memory dùng file `.review.lock` (`wx`, quá hạn 60 giây) vì web và worker là hai tiến trình; khóa trong bộ nhớ không đủ.

## 2026-12-01: field Prisma sai schema lọt qua tsc
- Key đặt trong spread có điều kiện (`...(x ? { model: "y" } : {})`) không bị TS kiểm excess property, còn test pipeline dùng DB giả, nên `Unknown argument` chỉ lộ khi chạy thật (TASK-303: `agentRun.model` từ 3bf2a0e làm mọi verification scripted bị reaper giết sau 60 giây). `pipeline.integration.test.ts` chỉ kiểm bảng tồn tại. Đổi lệnh ghi Prisma thì so key với `schema.prisma` hoặc chạy một luồng trên DB test.

## 2026-12-01: AI Office chỉ COMPLETED khi đủ stage
- Worktree integration dùng lại `node_modules` qua nhiều lần merge; `prepareWorktree` từng bỏ qua cả `prisma generate` khi đã có `node_modules`, nên client Prisma cũ làm typecheck sau merge fail (TASK-303). Nay luôn generate, `npm ci` lại khi `package-lock.json` mới hơn `node_modules/.package-lock.json`, không đụng `node_modules` là symlink.
- Có nhánh chung thì stage git giữ task ở REVIEWING; push/deploy lỗi → FAILED (`task.failed` stage `push`/`deployment`), Retry chạy lại chỉ phần tích hợp. Task COMPLETED cũ bị kẹt (trước bản sửa) không Retry được vì COMPLETED là terminal.
