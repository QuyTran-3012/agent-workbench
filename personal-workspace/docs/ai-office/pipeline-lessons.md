# AI Office: bài học khi làm pipeline

Chuyển từ `memory.md` của dự án ngày 2026-12-13 để file đó dưới 100 dòng. Ghi chép theo ngày về cách pipeline, worker, stage và CLI agent (claude, codex, agy) chạy trong AI Office; đọc khi sửa `app/src/modules/ai-office/` hoặc `app/worker/ai-office-main.ts`. Bài học mới về AI Office vẫn ghi vào đây.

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

## 2026-12-01: AI Office chỉ COMPLETED khi đủ stage
- Worktree integration dùng lại `node_modules` qua nhiều lần merge; `prepareWorktree` từng bỏ qua cả `prisma generate` khi đã có `node_modules`, nên client Prisma cũ làm typecheck sau merge fail (TASK-303). Nay luôn generate, `npm ci` lại khi `package-lock.json` mới hơn `node_modules/.package-lock.json`, không đụng `node_modules` là symlink.
- Có nhánh chung thì stage git giữ task ở REVIEWING; push/deploy lỗi → FAILED (`task.failed` stage `push`/`deployment`), Retry chạy lại chỉ phần tích hợp. Task COMPLETED cũ bị kẹt (trước bản sửa) không Retry được vì COMPLETED là terminal.

## 2026-11-29: kiểm layout và phụ thuộc giữa plan (chuyển từ memory gốc)
- Test SSR (`renderToString`) không đo được kích thước: lỗi React Flow cao 0 chỉ lộ khi đo `.react-flow` trong trình duyệt thật. Đổi layout thì kiểm bằng `playwright-cli` (`state-save`/`state-load`, `eval` đo getBoundingClientRect).
- Plan đã duyệt bất biến (mã băm `tasks.json`), nên phụ thuộc giữa plan lưu ở `mekong-contractors/ai-office-plans/cross-plan-dependencies.json` và áp bằng `npm run ai-office:apply-dependencies -- --project <key> --file <f> --actor <userId> [--apply]` (mặc định chạy thử, idempotent). Cạnh từ task đã COMPLETED đến task chưa xong thì không thêm (sẽ chặn Retry).

## 2026-11-30: test pipeline (chuyển từ memory gốc)
- `selectMemory` chấm điểm theo tag/file/stage; điểm 0 là not_relevant, nên test snapshot memory phải đặt `execution.tags` khớp.
- Test resume sau khi abort: agentRun và taskRun đang `running` làm resume đứng ở VERIFYING; đặt về cancelled/pending trước khi chạy lại, và lấy agentRun cuối của stage khi đọc artifact.
- Worktree ngoài repo dùng node_modules symlink: `next build` (Turbopack) báo "Could not find next/package.json"; trong worktree dùng `tsc --noEmit` + eslint, build đầy đủ ở repo chính sau merge.
