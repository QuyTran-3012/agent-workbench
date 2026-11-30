# Kế hoạch nâng cấp rules hooks permissions handoff và project memory AI Office

Ngày lập: 2026-11-28. Bổ sung project memory: 2026-11-29. Trạng thái: **Đề xuất, chưa duyệt triển khai, chưa giao agent.**

## 1. Mục tiêu và phạm vi

Mở rộng AI Office hiện có để mỗi task/stage nhận đúng rules, coding conventions và hướng dẫn kiểm thử; các lần chạy có bằng chứng verification đáng tin, quyền được mô tả đúng và handoff đủ để review/resume. Ưu tiên module nhỏ có interface rõ, tận dụng policy snapshot, workflow, artifacts và event store sẵn có.

Phạm vi gồm core/workflow/stack/product case/project rules; syntax React/JavaScript/TypeScript; test FE/BE và `.spec.ts`; chọn rules có thể tái hiện; verification receipts; hooks runtime; permissions và scope; handoff và trạng thái release; project memory có nguồn, được chọn theo task và duyệt trước khi dùng lại.

Chỉ thực hiện sau khi người dùng duyệt plan. Việc duyệt plan không tự cấp quyền chạy migration, dispatch, restart worker, push, deploy hay đổi mô hình host. Không sửa nội dung/progress Engineering Studio, không nâng dependency, không tạo framework hook shell hay policy engine tổng quát.

## 2. Baseline và nguồn chuẩn

Baseline đọc khi lập plan: HEAD `570491d8a93b8c5312b9b7ff80faaa532ec86fa5`. Working tree có thay đổi ngoài phạm vi plan; khi triển khai phải ghi lại commit và diff baseline mới, tránh ghi đè công việc đang chạy. Khảo sát tĩnh không phải nghiệm thu runtime.

Đường dẫn trong plan tính từ `personal-workspace/`, trừ khi ghi khác. Các tên file mới là dự kiến, cần đối chiếu trước khi tạo.

| Nguồn | Hiện trạng đã xác minh | Hướng mở rộng |
|---|---|---|
| `app/src/modules/ai-office/policy.ts`: `resolvePolicy`, `ROLE_RULES` | Global/role/project/task layers có text/hash; role mapping cố định | Chọn thêm stack/syntax/test/case theo index, giữ snapshot |
| `app/src/modules/ai-office/service.ts`: `startTaskService` | Start/retry kiểm approval; đóng băng rules theo role | Đóng băng selection metadata và manifest theo stage |
| `app/src/modules/ai-office/planning.ts`, `pipeline.ts` | Prompt chứa rules, skill paths, brief, stageContext và evidence | Dùng chung resolver và context manifest cho planning/execution |
| `app/src/modules/ai-office/skills.ts`, `skill-scope.ts` | Skill registry kiểm hash/dependency; scope chủ yếu UI/backend | Giữ skill registry; rule selection bổ sung độ chi tiết, không tự grant quyền |
| `ai-office/config/rules/topics/README.md` | Đã có topic frontend/API/database/cache/workers/operations; brief liên kết để đọc theo nhu cầu | Index máy đọc và snapshot tự chọn; không coi README là selective loading runtime |
| `app/src/modules/ai-office/pipeline.ts`, `verification.ts` | Script output thật được đưa agent tổng hợp; gate dùng agent report và agent exit code | Runner receipt quyết định kết quả required checks |
| `app/src/modules/ai-office/roles.ts`, `adapters/types.ts`, `adapters/*.ts` | Có profile permissions; StageRunRequest chưa truyền quyền đó; execution adapters bỏ qua permission checks | Requested/effective/enforcement mode và target/action checks tại platform |
| `app/src/modules/ai-office/process.ts` | Host process, filtered env, shell:false, timeout/kill; host files/network vẫn reachable | Giữ quyết định host; không mô tả allowlist prompt như sandbox |
| `app/src/modules/ai-office/git-policy.ts` | Ngoài project bị chặn khi commit; ngoài allowedFiles trong project được report và vẫn có thể commit | Đề xuất chặn chấp nhận/commit ngoài scope, dùng grant được duyệt |
| `app/src/modules/ai-office/handoffs.ts`, `validation.ts` | Schema/artifacts/hash/path được kiểm; contract còn hẹp | Bind identity, revision, rules, quyền và receipts |
| `app/src/modules/ai-office/pipeline.ts`, `reaper.ts` | Restart stage, checkpoint/reaper; Push/Deployment sau COMPLETED | Resume có evidence freshness; báo riêng implementation/integration/deployment |
| `memory.md`, `AGENTS.md`; `pipeline.ts`: `planContextLines`; `planning.ts`; Prisma `AiOfficeProject` | Có memory theo project ở repo và context theo task; chưa thấy AI Office tự chọn, snapshot và duyệt cập nhật memory | Tận dụng memory.md, bổ sung index, candidate review và memory manifest; không coi execution history là long-term memory |
| `design-architecture.md`, `design-system.md` | Có phần mục tiêu và phần triển khai; không đồng nhất mọi sơ đồ với runtime | Quyết định đã duyệt và AGENTS.md là ràng buộc; không chép lại thành nguồn chuẩn thứ hai |

### Convention đã đọc thêm

- `app/.prettierrc`: LF, không semicolon, double quotes, 2 spaces, trailing comma es5, print width 80; có Tailwind plugin. Dẫn tới config, không nhân bản toàn bộ giá trị thành rules độc lập.
- `app/eslint.config.mjs`: Next core-web-vitals và TypeScript; bỏ qua output/generated. Không suy rằng mọi coding rule mới đã được lint enforce.
- `app/vitest.config.ts`: môi trường Node, setup chung, fileParallelism=false, loại `tests/e2e/**`.
- `app/playwright.config.ts`: `testDir=tests/e2e`, `testMatch=browser-qa/**/*.spec.ts`; app được khởi động riêng, không có webServer.
- `app/src/components/ai-office/intake-form.test.tsx`: ví dụ dùng renderToString; kiểm markup tĩnh không chứng minh hành vi submit/focus trong browser.
- `app/src/modules/ai-office/verification.test.ts`: ví dụ test backend/module `.test.ts`.
- Giữ `.test.ts/.test.tsx` cho Vitest và `.spec.ts` cho Playwright theo cấu hình; không rename toàn repo. `.spec.ts` không phải tài liệu `spec.md`.

## 3. Kiến trúc rules

### 3.1 Cây thư mục mục tiêu

```text
ai-office/config/rules/
├── index.yaml                         # mới
├── global.md                          # core, giữ file hiện có
├── architecture.md
├── coding.md
├── testing.md
├── security.md
├── browser-qa.md
├── deployment.md
├── workflow/
│   ├── planning.md                    # mới
│   └── handoff-review.md              # mới
├── syntax/
│   ├── javascript.md                  # mới
│   ├── typescript.md                  # mới
│   └── react-nextjs.md                 # mới
├── tests/
│   ├── common.md                      # mới
│   ├── frontend.md                    # mới
│   └── backend.md                     # mới
├── topics/                            # giữ 6 topic hiện có và README
│   ├── frontend.md
│   ├── api.md
│   ├── database.md
│   ├── cache.md
│   ├── workers.md
│   └── operations.md
├── cases/
│   ├── crud-form.md                    # MVP
│   ├── background-integration.md       # MVP
│   ├── upload.md                       # giai đoạn mở rộng
│   └── realtime.md                     # giai đoạn mở rộng
└── projects/<project-key>.md           # cơ chế optional đã có; tạo khi có ngoại lệ thật
```

Không di chuyển file hiện có chỉ để đổi hình thức. Layer nằm trong index: core/workflow/stack/syntax/test/case/project. Mỗi rule có ID, version, owner theo vai trò, nguồn, điều kiện áp dụng, yêu cầu và bằng chứng; ví dụ đúng/sai ngắn khi cần. Rule file viết tiếng Anh theo convention rule files của repo; plan và tài liệu giải thích viết tiếng Việt.

### 3.2 Nội dung bắt buộc của syntax và tests

| File | Quy tắc cụ thể cần có | Cách kiểm chứng |
|---|---|---|
| syntax/javascript.md | const/let; equality; optional chaining và nullish; Promise/async-await; rejection/catch; cleanup; import/export | Ví dụ đúng/sai; phân biệt quy tắc lint được và review thủ công |
| syntax/typescript.md | type/interface theo pattern project; unknown thay any ở boundary; narrowing; nullability; discriminated union; assertion; type-only import; public contract; runtime validation | Không assertion dữ liệu ngoài để thay validation; ví dụ parser/type guard |
| syntax/react-nextjs.md | Function component; tên component/hook/handler; props; thứ tự Hooks; functional update; derived state; effect/cleanup; key; client/server imports; fetching và error boundaries | React Hooks khác lifecycle hooks; không thêm state library hay memoization theo thói quen |
| tests/common.md | File naming; describe/it; Arrange–Act–Assert; fixture; mock tại interface ngoài; restore globals/timers; await assertions; deterministic tests; isolation | Không sleep tùy tiện, snapshot thay hành vi hoặc test chỉ phản chiếu implementation |
| tests/frontend.md | SSR/static render vs interaction vs E2E; role/label queries khi có công cụ; form pending/error/draft; race; keyboard/focus; states và responsive | Hành vi tương tác dùng browser thật qua Playwright hiện có; không giả định đã cài DOM runner/Testing Library |
| tests/backend.md | Service/route/action; validation; auth/resource permission; transaction/constraint; duplicate/concurrency; timeout/retry/lease; test DB; external fake | Test DB riêng; skip/block nêu lý do; không suy mock pass thành tích hợp thật pass |

Phân biệt formatting (formatter), coding convention (cấu trúc/idiom), correctness (invariant), verification (bằng chứng). Mọi rule chưa có cơ chế enforce phải ghi là chỉ dẫn/review, không quảng bá là tự động chặn.

### 3.3 Index và lựa chọn

Schema YAML tối thiểu dự kiến:

```yaml
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Scope, secrets and truthful evidence
    layer: core
    priority: 100
    always: true
  - id: react-nextjs
    version: 1
    path: syntax/react-nextjs.md
    summary: React conventions and server client imports
    layer: syntax
    priority: 60
    stages: [implementation, verification, browser-qa, final-review]
    match:
      any:
        - tags: [react, nextjs]
        - paths: ["**/*.tsx", "**/*.jsx"]
```

Index chỉ trỏ file nằm trong rules root; kiểm traversal, realpath/symlink, duplicate ID, schema version và unknown keys. Thứ tự ổn định theo layer/priority/ID; priority không cho phép rule thấp hơn ghi đè core. Rule version có ý nghĩa con người; SHA-256 ràng buộc bytes thực tế, manifest ghi cả hai.

- Planner khai báo tags/productCases và metadata hiện có; project stack lấy từ cấu hình/manifest package an toàn, không đọc env.
- Resolver xác định rules theo project, role, stage, metadata, allowedFiles; không dùng agent tự quyết toàn bộ catalogue.
- `stages` là AND với điều kiện match; các mục `match.any` là OR. Patterns tính từ project root sau chuẩn hóa prefix repo. Test thư mục có trailing slash và file chưa tồn tại.
- Đường dẫn `.ts` không tự chứng minh backend; `.test.tsx` không chứng minh test browser. Dùng module path, test config và metadata; mơ hồ thì nạp rule chung và ghi lý do.
- Role developer nhận syntax và hướng dẫn test cần viết; reviewer nhận tiêu chí liên quan. Không chờ tới stage QA mới nạp test rules.
- Core inline; các selected rule ngắn bắt buộc inline; skill/tài liệu dài dùng context directory và đường dẫn bản copy cố định. Giữ nguyên dependencies/resources tương đối của skill khi copy nếu skill cần chúng.
- Freeze selection trước dispatch, lưu text/hash/selectionReason/indexDigest/resolverVersion. Planning cũng có manifest.
- Sau implementation đối chiếu diff thật, bổ sung rules/gates khi phát hiện thay đổi liên quan; vượt approved scope thì chặn, không tự sửa metadata đã duyệt.
- Metadata thiếu: suy ra bảo thủ từ stack/phạm vi, ghi nguồn suy ra. Không rõ acceptance/phạm vi thì chưa dispatch. Không giảm gate hiện tại vì metadata thiếu.
- Xung đột: AGENTS.md và quyết định đã duyệt giữ ưu tiên. Task/project siết hoặc bổ sung; ngoại lệ phải dẫn quyết định hợp lệ. Report conflict, không dùng last-file-wins.
- Budget khởi đầu đề xuất 4.000 token rules/stage, đo trên fixture. Ghi cách ước tính, phần chọn/bỏ và lý do. Không cắt âm thầm core, acceptance hay permissions; không đủ thì chia task.
- Required rule thiếu/sai hash/version không tương thích: block. Optional rule lỗi: ghi nhận, chỉ tiếp tục nếu không mất invariant bắt buộc.
- Run đang chạy dùng snapshot. Retry mới chọn lại rule hiện hành và lưu delta; grant/quyền phải kiểm lại. Replay snapshot cũ không khôi phục quyền đã thu hồi.

### 3.4 Nguồn Engineering Studio

Chọn theo `app/content/engineering-studio/course.yaml`, không nạp toàn giáo trình:

| Nguồn | Rules rút ra |
|---|---|
| Bài 7, 9, 18; design-system mục 6–9 | Identity, effects, async races, state ownership, UX states, accessibility, đo hiệu năng |
| Bài 19, 39, 49; design-architecture mục API | Async/errors, validation, authorization, timeout, idempotency, contract |
| Bài 20, 50; database topic | Query bounds, constraints, transaction, migration/index và data access |
| Bài 21, 32, 51 | Lease/checkpoint, replay side effect, retry, outbox khi cần, realtime resync |
| Bài 23, 43, 45 | Upload/path/SSRF, secrets, tool permissions và prompt injection |
| Bài 13, 61 | Release/rollback, keyboard/focus, phân tầng test |

Bài giảng/lab là nguồn tham khảo, không phải bằng chứng runtime. Quy tắc theo API thư viện phải đối chiếu version thực tế và docs chính thức, ưu tiên docs đi kèm Next đã cài. Không suy các thư viện nhắc trong bài là dependency của app.

### 3.5 Project memory

Project memory lưu kiến thức đã xác minh dùng lại qua nhiều task trong cùng project: quyết định đã duyệt, lỗi từng gặp và cách xử lý, giới hạn môi trường, convention riêng. Rules quy định cách làm; task context/handoff mô tả công việc cụ thể. Memory không cấp quyền, không thay acceptance và không ghi đè AGENTS.md hay quyết định kiến trúc đã duyệt.

**Lưu tại từng project root, tận dụng file hiện có:**

```text
<project-root>/
├── memory.md                         # nguồn bài học hiện có; giữ dưới 100 dòng theo AGENTS.md
└── ai-office/memory/
    ├── index.yaml                    # metadata, ID/version/source/hash; không nhân bản prose
    └── topics/<topic>.md              # chỉ tạo khi cần tách bài học dài đã duyệt
```

Project chưa có memory bắt đầu rỗng; orchestrator chỉ tạo/cập nhật sau review, theo quy tắc project. Không tạo một kho prose cạnh tranh với memory.md; file này tóm tắt và dẫn tới topic khi cần. Nội dung memory viết tiếng Việt. T0 kiểm kê file cũ; việc curate xuống giới hạn 100 dòng là patch riêng có review, không tự xóa/viết lại lịch sử giữa task.

Index entry tối thiểu: `id`, `projectId`, `version`, `kind`, `summary`, `sourcePath` và định danh mục nguồn ổn định, `contentHash`, `sourceTaskId/sourceRunId` nếu có, evidence refs, tags/files/stackVersions, reviewer/reviewedAt, trạng thái `accepted|stale|superseded` và entry thay thế. Mục cũ thiếu provenance ghi `legacy-unverified`; không bịa task/evidence hay tự coi toàn memory cũ là đã được review.

| Kiến thức | Nội dung nên lưu | Điều kiện |
|---|---|---|
| Quyết định đã duyệt | Chọn strategy transaction/retry vì một ràng buộc cụ thể | Dẫn ADR/spec/approval làm nguồn chuẩn; không chép thành nguồn quyết định thứ hai |
| Lỗi và cách xử lý | Triệu chứng, nguyên nhân, fix, phép kiểm chứng | Chỉ promote khi có evidence; giả thuyết vẫn là candidate |
| Giới hạn môi trường | Quirk CLI/toolchain, điều kiện chạy check | Không env values, credentials, account files hay dữ liệu cá nhân |
| Convention riêng | Ngoại lệ test/layout đã được duyệt | Không lặp formatter/rules; conflict phải report và theo nguồn ưu tiên cao hơn |

**Chọn và nạp:**

1. Lấy projectId/repoRoot từ record được phép, chuẩn hóa realpath và kiểm path/symlink trong đúng project. API/UI kiểm quyền server theo project; tên folder không phải cơ chế authorization. Host mode không tạo OS isolation.
2. `beforeTask`/`beforeStage` chọn accepted entries theo task, stage, tags, allowedFiles, stack version và dependency. MVP dùng resolver xác định, chưa cần embeddings/vector DB.
3. Nếu AGENTS.md bắt đọc memory.md thì cấp bản snapshot bắt buộc đó; selective loading chỉ giảm topic bổ sung, không âm thầm bỏ yêu cầu của repo. Mục legacy còn được cấp theo yêu cầu đọc file phải giữ nhãn chưa xác minh.
4. Kiểm hash, nguồn và version applicability. Entry stale/thiếu nguồn không được trình bày như sự thật đã xác nhận; đánh dấu stale khi nguồn bị thay/xóa, stack đổi hoặc có evidence bác bỏ. Project không có memory ghi trạng thái rỗng rõ ràng, không lấy của project khác.
5. Freeze `memoryManifest`: projectId, sourceCommit, indexDigest, entry ID/version/hash/status, selectionReason và text đã cấp. Prompt dùng snapshot; handoff ghi memoryDigest. Phân biệt selected/provided với CLI đã báo đọc; không giả định agent đã tuân thủ.
6. Budget đề xuất 1.000 token topic memory bổ sung/stage; đo tổng context cùng rules budget. Bỏ topic tùy chọn trước. File bắt buộc vượt budget thì báo và curate bằng patch riêng, không truncate lặng lẽ; memory không lấn core/acceptance/permissions.
7. Resume cùng run giữ snapshot; retry mới dùng memory đã được chấp nhận tại source revision mới, ghi delta và kiểm lại quyền. Snapshot cũ phục vụ audit, không phục hồi grant đã revoke.

**Ghi và review:**

- Implementer/reviewer nộp artifact tùy chọn `memory-candidates.json`: lesson, applicability, task/run/revision, evidence, confidence và đề nghị add/supersede. Delegated agent không sửa memory.md; orchestrator là bên ghi.
- `afterTask` thu candidate, không tự promote vì COMPLETED. Failed task có thể tạo candidate nhưng vẫn cần evidence và review; side effect chưa rõ kết quả không thành bài học chắc chắn.
- Orchestrator kiểm nguồn/evidence, loại secrets/PII và nội dung prompt injection, dedup và tìm conflict, rồi tạo patch memory.md/index/topic. Reviewer có quyền duyệt theo project kiểm patch và source digest. CLI tự viết nhãn accepted không tạo approval hợp lệ.
- Patch chỉ tích hợp qua luồng Git được duyệt; không tự sửa main, task prompt hay plan đã duyệt. Task mới chỉ nhận memory sau review/tích hợp vào nguồn project được chấp nhận. Quyết định mới trong memory phải dẫn approval riêng, không dùng duyệt memory để cấp quyền deploy/migration.
- Ghi dùng expected source/index digest để phát hiện cập nhật đồng thời. Conflict thì đọc lại/review patch mới, không last-write-wins; promotion có idempotency key theo project + candidate ID/version.
- Entry sai được supersede hoặc revert bằng patch có review; giữ evidence/audit. Không copy memory sang project khác hoặc xóa lịch sử run nếu chưa được duyệt riêng.

MVP dùng repo files + artifacts/events sẵn có, chưa thêm bảng, kho vector hoặc background agent tổng hợp. Bảo vệ path/hash/review là kiểm soát ứng dụng; các file cùng OS user vẫn có giới hạn toàn vẹn như receipts, không gọi là kho bất biến chống mọi hành vi CLI.

## 4. Verification và bằng chứng

Runner ghi receipt riêng cho mỗi required check: checkId, task/run/stage, argv/script, cwd, input/output revision, startedAt/endedAt, exitCode, timedOut, pass/fail/skipped/blocked và evidence hash. Không đưa env values/secrets vào receipt; mô tả điều kiện môi trường bằng tên/loại.

- Script nonzero, timeout, lỗi spawn, không chạy đủ hoặc evidence sai revision thì không pass; agent không thể ghi đè bằng passed counter.
- Phân biệt check như lint/build với số test passed; không yêu cầu mọi script phải sinh test counter.
- Check do agent bổ sung chỉ được xem là independently verified nếu platform có receipt; nếu không phải ghi agent-reported/unverified.
- DB integration thiếu DATABASE_URL_TEST không được coi là đã kiểm; acceptance cần integration thì blocked/skipped không đủ để nghiệm thu.
- Evidence gắn tree hash và input/context liên quan. Reuse chỉ khi hợp lệ; giữ cơ chế selective rerun và review delta, không làm sống lại evidence đã stale.
- Platform-owned receipt lưu ngoài output do agent ghi và được đăng ký hash; agent nhận bản đọc để giải thích. Trên host cùng OS user, đây là kiểm tra ứng dụng, không phải kho bất biến chống mọi hành vi của CLI; không chỉ dựa vào việc đổi tên thư mục để tuyên bố chống giả mạo.

## 5. Hooks và permissions

### 5.1 Contract hook

MVP dùng hàm TypeScript cố định, không shell hooks tùy ý. Interface chung nhận task/run/stage/revision/policy digest; trả pass/block/fail, reason code, artifact refs và duration. Lưu hook ID/version/input digest/attempt/result trong event hoặc artifact hiện có, không thêm bảng trước khi chứng minh JSON/artifact không đủ.

| Hook | Trigger và dữ liệu riêng | Timeout đề xuất | Retry, idempotency và lỗi |
|---|---|---|---|
| beforeTask | Sau claim: approval/dependencies/scope/base SHA → manifest | 30s | Read tạm thời tối đa 2 retry; key run ID; không lặp provision có kết quả chưa rõ |
| beforeStage | Role/metadata/snapshot → rules/context/memory snapshot/effective permissions | 10s | I/O tạm thời tối đa 2 retry; input digest ổn định; required policy lỗi thì block |
| beforeRiskyAction | Platform action/argv/cwd/target/grant → allow/deny/approval request | 5s | Không tự retry quyết định; action ID + digest; timeout deny |
| beforeVerification | Diff/check plan/environment descriptor → checks | 10s | Tối đa 1 retry đọc; thiếu điều kiện check thì block/skip có lý do; actual check có timeout riêng |
| beforeHandoff | Artifact/manifest/receipts → verdict | 10s | Validator lặp lại cùng kết quả; identity/hash/revision sai thì reject |
| afterTask | Attempt terminal → summary code/integration/deployment và memory candidates chưa promote | 15s | Upsert theo run, tối đa 3 retry; lỗi summary không đổi failure thành pass |
| onError | Error/process ownership/checkpoint → recovery decision | 15s | Cleanup chỉ process của run; kết quả side effect chưa rõ thì reconcile, không blind retry |

Không chạy network/process lâu bên trong DB transaction chỉ để ghi hook result. Tận dụng reaper và lifecycle hiện có; hook không tạo state machine thứ hai.

### 5.2 Quyền và scope

Tính effective permissions bằng giao của system limits, project, role và task grants. Skill khai báo nhu cầu, không tự cấp quyền. Reviewer không kế thừa write của implementer. Grant gắn actor/task/stage/action/target/digest/thời hạn; revoke phải có hiệu lực khi retry và trước privileged action.

Ghi rõ enforcementMode: platform-enforced, cli-enforced (đã có capability test), post-action-detected hoặc prompt-only. Host mode không bảo đảm file/network isolation; filtered env không bảo đảm không đọc được credentials trên đĩa. Không tự đổi adapter flags trong hạng mục minh bạch quyền.

MVP kiểm những hành động platform quản lý: start, artifacts, commit/integration, DB target, deploy target. Kiểm cả argv/target, không chỉ allowlist binary git/docker. Script test/build trong repo cũng là code chạy host; receipt không làm script trở thành an toàn.

Đề xuất chặn handoff/commit khi có file ngoài allowedFiles (sau khi loại dependency changes/generated files hợp lệ), thay hành vi report-only hiện có. Đây là thay đổi hành vi cần duyệt. Không tự xóa/revert file ngoài scope; giữ evidence và yêu cầu scope grant. Empty allowlist cho run mới phải được xử lý rõ, không âm thầm hiểu là toàn repo; run cũ dùng compatibility path có cảnh báo.

Yêu cầu vượt quyền: lưu action cụ thể, lý do, file/target và bằng chứng; dừng phần phụ thuộc, không sửa profile để tự vượt. Tận dụng cơ chế scope grant hiện có. UI xử lý mới cho permission request chỉ thêm nếu luồng hiện có không đủ; không gom mọi blocker thành hai loại input-request hiện tại.

## 6. Handoff và resume

Mở rộng schema có version, hỗ trợ đọc legacy nhưng new run phải tuân contract mới. Trường platform-owned không lấy từ lời khai agent:

```text
schemaVersion
identity: taskId, taskRunId, agentRunId, fromStage/toStage, fromRole/toRole
objective, acceptanceCriteria[]
baseCommit, inputTreeHash, outputTreeHash, branch
allowedFiles[], dependencies[{taskId, acceptedCommit, reportHash}]
rules[{id, version, sha256}], resolverVersion, indexDigest, policyDigest
memory{projectId, sourceCommit, indexDigest, entries[{id, version, sha256, status}], memoryDigest}
permissions{requested, effective, enforcementMode, grantRefs}
changes[{path, summary}]
checks[{checkId, revision, status, exitCode, evidenceHash}]
artifacts[{path, type, sha256}]
remainingRisks[], blockers[], nextStep
```

Bind task/run/stage/role với kỳ vọng pipeline, kiểm required artifacts như hiện nay. Platform dựng manifest canonical và kết hợp phần agent báo cáo sau khi xác thực. Handoff hash chứng minh integrity của bytes, không tự chứng minh test thật đã chạy.

Resume giữ restart-stage: kiểm run/lease/approval/branch/revision/quyền; nhận accepted evidence và report attempt trước; không nhận task đã được run khác giữ. Crash sau side effect thì reconcile. Retry đóng băng rules mới và ghi delta; không backfill lịch sử thành đã kiểm theo contract mới.

Tách implementationStatus, verificationStatus, integrationStatus, deploymentStatus trong summary/event projection. Giữ TaskState COMPLETED theo semantics hiện tại trong MVP; thay semantics nếu cần là quyết định riêng. Không suy đã phát hành từ completed; không tự push/deploy để thử contract.

## 7. Các phần triển khai

Mọi checklist dưới đây còn chưa thực hiện. Độ phức tạp là ước lượng, không phải thời gian cam kết. Không phân agent hay tạo brief trong plan này.

### T0 Khóa baseline và quyết định

Lợi ích: tránh triển khai dựa trên code cũ hoặc chồng công việc khác. Độ phức tạp L1. Phụ thuộc: người dùng duyệt phạm vi.

Phạm vi: đọc config/runtime hiện có; cập nhật plan và tài liệu nghiệm thu dự kiến `docs/ai-office/rules-hooks-handoff-acceptance.md` khi thực hiện.

- [ ] Ghi commit/diff baseline, xác nhận các tối ưu selective rerun đã tích hợp; kiểm formatter/test conventions và dependency versions.
- [ ] Chốt quyết định D1–D6 ở mục 10; ghi các giới hạn môi trường trước test.
- [ ] Kiểm kê memory.md đúng project, provenance và giới hạn 100 dòng; phân biệt accepted với legacy-unverified.
- [ ] Không sửa file đang có thay đổi của công việc khác.

Nghiệm thu: baseline rõ, quyết định có người duyệt, danh sách gate và file scope xác định.

### T1 Rules syntax test và catalogue

Lợi ích: agent nhận chỉ dẫn coding/test cụ thể. L2–L3. Phụ thuộc T0.

Phạm vi: `ai-office/config/rules/` (index, syntax, tests, workflow, hai cases MVP và rà nội dung trùng trong file cũ). Không sửa global formatter/linter hay rename tests.

- [ ] Viết sáu file syntax/tests theo mục 3.2; thêm workflow và cases; giữ topics hiện có.
- [ ] Mỗi rule có source, version, điều kiện và evidence; ví dụ đúng/sai đủ ngắn.
- [ ] Catalogue không khuyên dùng library chưa cài; test interaction dựa Playwright hiện có.

Nghiệm thu: React form, Prisma API, job integration đều có bộ rule cụ thể; formatting không mâu thuẫn cấu hình; `.spec.ts` và `.test.tsx` được giải thích đúng.

### T2 Resolver và context manifest

Lợi ích: selective loading thật và tái hiện được. L3. Phụ thuộc T1.

Phạm vi: `app/src/modules/ai-office/{policy,validation,service,planning,pipeline,skill-scope}.ts`, tests tương ứng; chỉ tách `rule-index.ts`/`rule-selection.ts` nếu giúp cô lập interface thật.

- [ ] Validate index và paths; deterministic selection, scope normalization, metadata fallback/conflict/budget.
- [ ] Freeze manifest planning/execution; copy context đúng paths/resources; nhận rule delta khi retry/diff.
- [ ] Tích hợp mà không bỏ role policies, workflow gates hay skill hash validation hiện có.

Nghiệm thu: tests về unknown schema/duplicate ID/traversal/symlink; FE không nạp DB không liên quan; TS test không bị tự coi backend; file mới/dir scope đúng; required rule thiếu thì block; snapshot và selectionReason tái hiện được.

### T3 Verification receipts và gate

Lợi ích: required checks dựa kết quả runner. L3. Phụ thuộc T0; dùng manifest T2 trước tích hợp cuối.

Phạm vi: `app/src/modules/ai-office/{pipeline,verification,task-execution}.ts`, module receipt nhỏ nếu cần, tests tương ứng.

- [ ] Ghi receipts trước agent summary; gate kết hợp đủ required checks, actual exits và revision.
- [ ] Phân biệt lint/build success, test counters, integration skipped và agent-reported checks.
- [ ] Reuse evidence không phá selective rerun; timeout/cancel vẫn lưu kết quả đã biết.

Nghiệm thu: script fail + agent pass vẫn fail; thiếu script/timeout/spawn error không pass; lint/build không bị bắt có test counter; integration skipped không vượt acceptance cần DB thật; evidence cũ bị từ chối.

### T4 Permissions và file scope

Lợi ích: quyền được mô tả đúng và scope được kiểm ở platform. L3. Phụ thuộc T2; hành vi strict scope phụ thuộc D1.

Phạm vi: `app/src/modules/ai-office/{roles,process,git-policy,human-decision,service}.ts`, `adapters/types.ts`, tests; adapter invocation giữ nguyên trừ thay đổi được duyệt riêng.

- [ ] Tính requested/effective/enforcement mode và grants; kiểm lại khi retry/action.
- [ ] Kiểm platform argv/target/branch; strict scope trước acceptance/commit, xử lý generated/dependency changes và empty scope.
- [ ] Permission request không tự cấp quyền; giữ evidence, không tự revert ngoài scope.

Nghiệm thu: denied/expired/revoked grant không thực hiện action platform; changed action digest không dùng lại grant; out-of-scope không commit khi strict bật; host mode luôn hiển thị giới hạn; không tuyên bố CLI fs/network đã bị chặn.

### T5 Hooks và handoff phiên bản mới

Lợi ích: chuyển stage/resume có contract chung. L3. Phụ thuộc T2–T4.

Phạm vi: `app/src/modules/ai-office/{handoffs,validation,pipeline,planning,reaper}.ts`, thêm `lifecycle-hooks.ts` nếu cần, tests tương ứng.

- [ ] Gắn hooks mục 5 vào lifecycle hiện có; lưu input digest và kết quả, timeout/retry giới hạn.
- [ ] Canonical manifest do platform tạo; identity/revision/rules/permission/receipt binding.
- [ ] Legacy/new contract phân biệt; restart-stage không dùng evidence stale hoặc grant đã revoke.

Nghiệm thu: reject sai task/stage/role/hash; hook chạy lại không nhân đôi record; timeout hook bắt buộc không pass; lỗi afterTask không làm đổi verdict; unknown side effect không auto replay.

### T5M Project memory và vòng duyệt bài học

Lợi ích: dùng lại kiến thức đã xác minh giữa task, tránh mò lại lỗi cũ và không lẫn project. L3. Phụ thuộc T2, T3, T5; bổ sung ID T5M để giữ nguyên các ID task cũ.

Phạm vi: thêm `app/src/modules/ai-office/project-memory.ts` và tests nếu chưa có module tương đương; tích hợp `planning.ts`, `pipeline.ts`, `handoffs.ts`, `validation.ts`, artifacts/events. Patch `<project-root>/memory.md`, `ai-office/memory/index.yaml` và topics chỉ cho project pilot được duyệt, qua orchestrator/review; không quét/ghi mọi project.

- [ ] Index, selection/snapshot theo mục 3.5; bind identity/revision, metadata fallback và budget.
- [ ] Nạp memory bắt buộc theo AGENTS.md và accepted topics liên quan; lưu manifest và memoryDigest trong handoff.
- [ ] Candidate → orchestrator validate/dedup/conflict check → reviewed patch → integration → accepted memory cho task mới.
- [ ] Expected digest cho concurrent update; xử lý stale/superseded/legacy-unverified, retry delta và rollback có audit.

Nghiệm thu: hai project trùng entry ID không trao nhầm dữ liệu; project thiếu memory hoạt động với trạng thái rỗng; entry lệch stack version không được xem là accepted; candidate chứa secrets hay giả nhãn accepted không được promote; failed task không tự ghi memory; duplicate promotion chỉ một kết quả; concurrent patch không mất bài học; active run giữ snapshot; task mới nhận bài học sau review/tích hợp. Fixture/API tests chứng minh phân quyền ứng dụng, không tuyên bố chặn host filesystem.

### T6 Hiển thị và tài liệu vận hành

Lợi ích: người dùng xem được rule selection, quyền và kết quả thật. L3. Phụ thuộc T5 và T5M.

Phạm vi: trang/component AI Office Settings Rules, task detail/agent run hiện có; `policy.ts`, `agent-run-files.ts`, `event-projection.ts` nếu cần; `docs/ai-office/` và `context.md`. T0 xác định đúng file UI trước sửa.

- [ ] Hiển thị selected rules/version/hash/reason, context usage, effective permission/enforcement mode.
- [ ] Hiển thị memory entries đã cấp, source/version/status, candidate chờ review và quyền approve; không tự đánh dấu loaded.
- [ ] Link receipts/handoff; tách code/integration/deployment status; không leak text nhạy cảm.
- [ ] Ghi runbook lựa chọn rules, memory review/promotion/staleness, bổ sung scope, retry và legacy run.

Nghiệm thu: UI không gọi selected là loaded nếu chưa có chứng cứ; skipped khác passed; COMPLETED không hiển thị như deployed khi push/deploy lỗi; labels/keyboard/theme theo design-system. Trước sửa React đọc skill React và design-system liên quan.

### T7 Nghiệm thu MVP và rollout

Lợi ích: chứng minh luồng chung trên ba tình huống. L3. Phụ thuộc T1–T6, gồm T5M.

Phạm vi: tests AI Office, fixtures và `docs/ai-office/rules-hooks-handoff-acceptance.md`; không dispatch task thật hoặc deploy chỉ vì viết plan.

- [ ] Chạy ba scenario mục 8 bằng fake runner/isolated fixture; ghi selection, receipts, permissions và handoff.
- [ ] Kiểm hai task nối tiếp: task A tạo candidate → review/tích hợp → task B nạp đúng memory; thêm negative cases cross-project/stale/concurrent update.
- [ ] Chạy gates mục 9, ghi passed/failed/skipped/blocked và nguyên nhân.
- [ ] So sánh context với baseline cùng task/stage; không đánh đổi mất rule bắt buộc để đạt số token thấp.
- [ ] Xác minh legacy run, retry, pause/cancel, reaper và selective rerun không regression.
- [ ] Review và duyệt rollout trước restart worker/đổi cấu hình; cập nhật Graphify AST sau code changes.

Nghiệm thu: acceptance có evidence revision cụ thể, không có failed required gate bị summary che đi; rollback path rõ; người duyệt xác nhận MVP.

Thứ tự: T0 → T1 → T2 → T3 → T4 → T5 → T5M → T6 → T7. Có thể thực hiện phần thiết kế receipt T3 sau T0 nhưng chỉ tích hợp sau T2; mặc định triển khai tuần tự để tránh tranh chấp pipeline.ts/service.ts.

### Mở rộng sau MVP

| Hạng mục | Lợi ích và độ phức tạp | Phụ thuộc, file dự kiến | Nghiệm thu |
|---|---|---|---|
| Upload và realtime case rules | Bao phủ thêm sản phẩm; L2 | T7; `rules/cases/upload.md`, `realtime.md`, index/selection fixtures | Match đúng tags/paths; upload auth/size/path, reconnect replay/resync có evidence |
| Native authorization từng CLI | Chặn trước tool call nếu CLI hỗ trợ; L4 | T4/T7 và duyệt riêng; adapters/capability fixtures | Negative tests chứng minh từng quyền; unsupported không fallback âm thầm; không gọi đó là OS isolation |
| Release/rollback sâu hơn | Bằng chứng theo revision và recovery; L3–L4 | T6/T7; integration/deployment/release-state-machine và UI | Health/rollout/rollback receipts, queued jobs/migration compatibility; chỉ thực thi khi có quyền riêng |

## 8. Ba scenario nghiệm thu

| Scenario | Rules chính | Permissions và hooks | Bằng chứng bắt buộc |
|---|---|---|---|
| Sửa form React | core/coding/testing, TS, React/Next, tests common/FE, frontend, crud-form | Scope component+tests; beforeStage/verification/handoff; browser QA khi acceptance yêu cầu | Pending chống gửi lặp, lỗi giữ draft, label/focus, response cũ không ghi đè; static render không được thay interaction evidence |
| Thêm API Prisma | core/coding/testing/security, TS, API/database, tests common/BE | Scope route/service/test; schema chỉ khi duyệt; DB test; beforeRiskyAction kiểm target | Invalid input, unauthenticated/forbidden/resource scope, concurrency/duplicate, transaction rollback; migration evidence riêng nếu có |
| Job tích hợp ngoài | core, TS, API/workers/operations, tests common/BE, background-integration | Fake provider mặc định; không production key; onError reconcile | Lost response sau side effect, crash/retry/duplicate, lease cũ, shutdown/timeout; fake pass khác live integration pass |

Mỗi scenario kiểm memory phù hợp: form nhận bài học state/focus; API nhận bài học transaction/authorization; job nhận bài học timeout/idempotency. Task sau chỉ nhận bản đã review/tích hợp, không nhận candidate hoặc memory project khác.

Scenario phải có negative cases: thiếu metadata, vượt budget, required rule bị sửa, agent nói pass khi check fail, handoff sai run, quyền bị revoke và action ngoài scope. Không thực hiện tác dụng phụ ngoài fixture chỉ để chứng minh policy.

## 9. Kiểm tra rollout và rollback

Trong từng task chạy test liên quan và typecheck. Trước bàn giao phần code hoàn chỉnh chạy một lần lint, full test và production build theo AGENTS.md; integration chỉ trên personal_workspace_test khi làm app này. Không đọc/in env values. Phần document-only của lần lập plan không cần chạy build/test.

Rollout đề xuất off → shadow → on cho **rule selection/scope mới**, lưu quyết định khác biệt trong shadow nhưng không thay input của run cũ. Required verification failure phải block trong chế độ enforce được duyệt, không dùng shadow để che check lỗi. Dùng cơ chế cấu hình hiện có nếu đủ, không tạo bảng cấu hình mới mặc định.

Rollback: ngừng cấp new-format run khi có lỗi, giữ nguyên artifacts/receipts, trả resolver về chế độ trước cho run mới sau khi duyệt; active run tiếp tục snapshot hoặc pause qua lifecycle hiện có. Không gỡ gate kiểm kết quả script chỉ để task xanh. Không rewrite lịch sử, không downgrade handoff đang chạy hoặc rollback database tự động. Candidate chưa duyệt giữ pending; memory lỗi được supersede bằng patch có review, không xóa lịch sử hoặc đổi snapshot active run.

MVP ưu tiên JSON snapshots/events/artifacts sẵn có; không dự kiến migration. Nếu cần schema mới, dừng phần đó để đề xuất migration có lý do, đọc skill PostgreSQL và xin quyền áp dụng đúng target theo quy định.

## 10. Quyết định cần duyệt

| ID | Đề xuất mặc định | Ảnh hưởng |
|---|---|---|
| D1 | Strict allowedFiles tại acceptance/commit cho run mới; ngoại lệ qua scope grant | Thay đổi report-only hiện tại; không chặn filesystem host trước ghi |
| D2 | Giữ host mode; minh bạch quyền, chỉ enforce platform actions trong MVP | Không tự đổi CLI flags; native permissions để giai đoạn sau |
| D3 | Budget 4.000 token rules/stage, đo rồi điều chỉnh | Required content không bị cắt âm thầm; vượt thì chia task |
| D4 | Giữ TaskState COMPLETED; tách code/integration/deployment trong summary/UI | Không coi completed là đã deploy |
| D5 | Retry dùng rules hiện hành, manifest delta; active run giữ snapshot | Quyền luôn kiểm lại; replay cũ là chế độ riêng nếu cần |
| D6 | Memory canonical tại project; candidate qua review và orchestrator tích hợp; budget topic bổ sung 1.000 token/stage | Không tự ghi sau COMPLETED, không tạo kho vector/chung; giữ yêu cầu đọc memory.md của repo |

Convention test được đề xuất giữ nguyên: Vitest `.test.ts/.test.tsx`, Playwright browser QA `.spec.ts`. Nếu cần DOM component testing mới, lập phần phụ thuộc riêng và duyệt trước cài đặt.

## 11. Theo dõi triển khai

Người duyệt cập nhật bảng; checklist chỉ tick khi có bằng chứng nghiệm thu.

| Phần | Trạng thái | Revision và evidence | Ghi chú người duyệt |
|---|---|---|---|
| T0 | Chưa triển khai | | |
| T1 | Chưa triển khai | | |
| T2 | Chưa triển khai | | |
| T3 | Chưa triển khai | | |
| T4 | Chưa triển khai | | |
| T5 | Chưa triển khai | | |
| T5M | Chưa triển khai | | |
| T6 | Chưa triển khai | | |
| T7 | Chưa triển khai | | |
