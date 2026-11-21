# AI Office: luồng vai trò, skill và đề xuất giảm lặp

Ngày: 2026-11-20. Trạng thái: đã triển khai §8–§13 ngày 2026-11-20 (chưa commit); mục 1–7 vẫn mô tả hiện trạng trước khi sửa. Mục 1–7 mô tả hiện trạng; mục 8–13 là đề xuất, mỗi mục có thứ tự làm riêng.

## Tóm tắt và thứ tự chung

| Thứ tự | Mục | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | §10 | Sửa claude adapter truyền `--effort`, đổi mặc định High → Medium, chọn model/effort trên trang Vai trò | Xong 2026-11-20; agy không nhận `--effort` riêng (10.4) |
| 2 | §13 | Sửa projection theo task/request, tách hai phần, React Flow | Xong 2026-11-20 |
| 3 | §12 | Hiện handoff, permission, rule trong chi tiết task | Xong 2026-11-20 |
| 4 | §9 | Bỏ agent git, đổi thứ tự architecture/planning, gộp `ui-design` | Xong 2026-11-20, DB dev đã cập nhật |
| 5 | §11 | Trang Skill dạng bảng (cần migration) | Xong 2026-11-20, migration đã áp DB dev |
| 6 | §8 | Graphify cho agent (cần kiểm 8.5 trước) | Xong 2026-11-20: prompt + update trước lập plan; chưa update trước task run |
| 7 | §14 | Planner chọn workflow cho từng task, thêm `small-change`, sửa điều kiện `security` | Đề xuất 2026-11-20, chưa làm |
| 8 | §15 | Graphify trong worktree; kiểm 3 CLI chạy và sửa file trong worktree | Đề xuất 2026-11-20, chưa làm; nên làm 15.3 trước §14 |
| 9 | §16 | Kiểm plan tách việc song song/phụ thuộc; kiểm 3 CLI có gọi subagent được không | Đề xuất 2026-11-20, chưa làm |

Chỉ dòng 1 đã chốt; thứ tự từ dòng 2 trở đi là đề xuất. Mọi bước đổi DB (UPDATE, migration, seed) đều hỏi người dùng trước.

Câu hỏi còn mở: §6 câu 2 (skill của design-validation), giữ hay bỏ `grilling`/`humanizer` (11.3), sự kiện lập plan đã mang `requestId` chưa (13.3), các bước kiểm 8.5, agy Gemini kèm `--effort` (10.2 bước 5).

Nguồn: `ai-office/config/agents/profiles.yaml` (seed mặc định), `app/src/modules/ai-office/planning.ts`, `app/src/modules/ai-office/pipeline.ts`. `profiles.yaml` chỉ là seed: giá trị trong DB (sửa trên UI) mới là cái chạy thật; đã kiểm 2026-11-20, DB dev khớp yaml (xem §6 câu 1). Phần "vai trò làm gì" viết từ mô tả stage trong `planning.ts` và tên skill, chưa đối chiếu với rule riêng theo vai trò.

## 1. Giai đoạn 1: lập plan (một job nền cho mỗi request)

| # | Stage | Vai trò | Vai trò đó làm gì | CLI / model | Skill | File tạo ra |
|---|---|---|---|---|---|---|
| 1 | requirements | requirement-analyst | Phân tích yêu cầu so với code hiện có, nêu rõ phạm vi, giả định và tiêu chí nghiệm thu kiểm thử được | claude / opus | spec-driven-development | `requirements.md`, `acceptance.md` |
| 2 | planning | task-planner | Chia việc thành các task nhỏ theo file/module/màn hình, đúng thứ tự phụ thuộc, kèm file được sửa và lệnh kiểm tra | claude / opus | superpowers:writing-plans | `plan.md`, `tasks.json` |
| 3 | architecture | system-architect | Chỉ ra module, file, route, model dữ liệu nào đổi hoặc thêm, luồng dữ liệu và rủi ro | claude / opus | api-design-principles, supabase-postgres-best-practices, archify, documentation-and-adrs, codebase-design | `architecture.md` |
| 4* | ux-research | ux-researcher | Xác định người dùng, luồng thao tác, các trạng thái giao diện và nhu cầu truy cập | claude / sonnet | ui-ux-pro-max | `ux-spec.md` |
| 5* | wireframe | ui-designer | Vẽ bố cục màn hình và component cho desktop và mobile | agy / gemini-3.8-flash-high | frontend-design, ui-ux-pro-max, shadcn | `design-spec.md` |
| 6* | design-system | design-system-engineer | Chốt design token và đặc tả component (biến thể, trạng thái), tái dùng design system sẵn có | agy / gemini-3.8-flash-high | ui-ux-pro-max, shadcn | `tokens.json`, `component-spec.md` |
| 7* | design-validation | design-validator | Đối chiếu thiết kế với yêu cầu và chuẩn WCAG 2.1 AA, kết luận PASSED hoặc CHANGES | codex / gpt-6-luna | web-design-guidelines | `design-validation.md` |

\* Chỉ chạy khi request cần thiết kế UI (trả lời trên Telegram `/new`). Sau giai đoạn này con người duyệt plan, rồi task mới được tạo.

## 2. Giai đoạn 2: thực thi từng task đã duyệt (trong git worktree)

| # | Stage | Vai trò | Vai trò đó làm gì | CLI / model | Skill | Đầu ra |
|---|---|---|---|---|---|---|
| 1 | implementation | developer | Viết code và test cho task, chỉ sửa file trong phạm vi brief, ghi lại file đã đổi | agy / gemini-3.8-flash-high | vercel-react-best-practices, prisma-client-api, shadcn, incremental-implementation, test-driven-development | `implementation.md`, `changed-files.json`, code |
| 2 | verification | qa-engineer | Chạy test và kiểm tra thật, ghi kết quả thật, báo lỗi để developer sửa | codex / gpt-6-luna | code-review-and-quality, debugging-and-error-recovery | `test-report.json` |
| 3 | security | auditor | Rà soát lỗ hổng: secret, injection, quyền truy cập, dữ liệu nhạy cảm | codex / gpt-6.1-sol | security-and-hardening | báo cáo bảo mật |
| 4 | git | git-manager | Commit lên nhánh riêng của task, không đụng nhánh được bảo vệ | codex / gpt-6-luna | git-workflow-and-versioning | commit trên nhánh task |
| 5 | final-review | release-reviewer | Review cuối: đúng yêu cầu, không thừa, không rủi ro; kết luận `Verdict: approve` hoặc `changes` | claude / opus | ponytail-review | `final-review.md` |

Lỗi ở verification hoặc final-review: task quay lại implementation kèm bug report (tối đa `MAX_FIX_CYCLES` vòng). Stage `deployment` (release-manager, claude / sonnet, shipping-and-launch) có trong profile nhưng pipeline không tự chạy vì cần duyệt thủ công.

Mọi stage đều nhận 3 lớp rule `global.md`, `coding.md`, `testing.md`.

## 3. Kích thước prompt

- Prompt tự thân nhỏ: 1,4 đến 2,7 KB mỗi stage (khoảng 600 token), gồm tiêu đề task, rule và danh sách skill.
- Phần nặng là các skill mà prompt bắt agent đọc. Stage implementation của một task mẫu bắt đọc 5 skill, khoảng 62 KB (~15 nghìn token) mỗi lần chạy.

| Skill | Kích thước |
|---|---|
| shadcn | 21,6 KB |
| test-driven-development | 17 KB |
| incremental-implementation | 9,6 KB |
| vercel-react-best-practices | 7,3 KB |
| prisma-client-api | 6,3 KB |

Chưa có số token thật: việc ghi usage đã có từ commit 529f455 (`ai_office_agent_runs`), nhưng các run cũ chạy trước đó. Cần restart worker và web, chạy plan mới để có số đo.

## 4. Skill bị lặp

Mỗi stage là một process CLI mới, không nhớ stage trước, nên skill nào có trong profile thì stage đó đọc lại từ đầu.

| Skill | Stage dùng | Lặp |
|---|---|---|
| ui-ux-pro-max | ux-research, wireframe, design-system | 3 lần liên tiếp |
| shadcn | wireframe, design-system, implementation | 2 lần ở giai đoạn 1, thêm 1 lần mỗi task ở giai đoạn 2 (21,6 KB) |
| frontend-design | wireframe | không lặp |

## 5. Phương án giảm

| Cách | Nội dung | Được | Mất / rủi ro |
|---|---|---|---|
| Gộp stage | Ba gộp ở mục 9: ux-research + wireframe + design-system thành `ui-design` (9.1), bỏ agent git (9.2), architecture lên trước hoặc gộp vào planning (9.3) | Skill UI chỉ đọc một lần; bỏ `git-workflow-and-versioning` 14,4 KB mỗi task; `allowedFiles` dựa trên kiến trúc | Đổi workflow, profile và hiển thị stage; phải seed lại profile |

Chỉ giữ phương án gộp stage (chi tiết ở mục 9). Các phương án khác (bỏ trùng skill, skill theo điều kiện, nạp khi cần, rút gọn skill, giữ nguyên) đã bỏ ngày 2026-11-20 theo quyết định của người dùng.

## 6. Câu hỏi cần bàn

1. ~~Profile trong DB có khác `profiles.yaml` không?~~ Đã kiểm 2026-11-20 trên DB dev: 13 profile mặc định khớp hoàn toàn `profiles.yaml` (stage, vai trò, CLI, model, skill, enabled), không có profile riêng theo project. Vì vậy sửa `profiles.yaml` chưa đủ: phải seed lại (force) hoặc sửa trên UI, và các bảng ở mục 1 và 2 đúng với thực tế đang chạy.
2. Có cần giữ skill cho `design-validation` (web-design-guidelines) khi stage đó chỉ cần kiểm WCAG?

## 7. Stage có thể gộp

Workflow thật nằm ở `ai-office/config/workflows/full-sdlc.yaml`.

| Gộp | Lý do | Skill sau khi gộp | Đánh đổi |
|---|---|---|---|
| ux-research + wireframe + design-system → một stage `ui-design` | Ba stage cùng đọc `ui-ux-pro-max`, hai stage đọc `shadcn`; đầu ra nối tiếp nhau (luồng → bố cục → token/component) | ui-ux-pro-max, frontend-design, shadcn: mỗi skill đọc 1 lần thay vì 6 lần đọc | Mất hai lần trao tay giữa claude và agy; một agent làm cả ba file nên phải chọn một CLI |
| Bỏ agent của stage `git` | Agent chỉ viết `commit-message.md` (pipeline.ts dòng ~537), còn commit thật do code `commitTaskBranch` làm. Skill `git-workflow-and-versioning` 14,4 KB chỉ để viết một commit message | Không còn skill nào | Commit message sinh từ key + title task, hoặc implementation ghi `commit-message.md` luôn |
| architecture lên trước planning, hoặc gộp vào planning | Hiện planning chia task trước rồi architecture mới nói file nào đổi, nên `allowedFiles` của task được đoán khi chưa có kiến trúc | Gộp: writing-plans + api-design-principles + codebase-design; bỏ archify, documentation-and-adrs nếu không cần sơ đồ/ADR | Một stage opus dài hơn; nếu chỉ đổi thứ tự thì không gộp được skill nhưng task chính xác hơn |

Nên giữ tách riêng:

- **design-validation**: người kiểm phải khác người làm (codex kiểm thiết kế do agy làm).
- **verification**: là điểm quay vòng sửa lỗi (`on_failure: goto implementation`).
- **security** và **final-review**: hai góc nhìn khác nhau, khác CLI; có thể gộp về sau nếu số token cho thấy security ít khi bắt được gì.

Kết quả nếu làm cả ba gộp: xem cuối 9.5.

## 8. Graphify chưa được dùng trong AI Office

Kiểm 2026-11-20: không có chỗ nào trong `ai-office/config/` (rule, profile, workflow) hay `app/src/modules/ai-office/` nhắc tới graphify. Agent AI Office vì vậy tìm code bằng cách tự đọc file, tốn token hơn.

Lý do không tự có:

- `graphify-out/` và `.tools/` bị git-ignore, nên worktree của task không có graph và không có môi trường Python của graphify.
- Rule Graphify trong `personal-workspace/AGENTS.md` bảo agent làm task trong worktree bỏ qua graph; agent AI Office cũng chạy trong worktree.

Trạng thái: **chưa làm, chờ bàn.**

### 8.1. Nguyên tắc

- Agent chỉ dùng `query`, `path`, `explain` trên graph của checkout chính. Agent **không bao giờ** chạy `update`: nhiều task chạy song song cùng ghi `graphify-out/` sẽ tranh nhau, và graph sẽ phản ánh nhánh của một task thay vì nhánh chính.
- Graph chỉ là bản đồ. Agent vẫn đọc file thật trước khi sửa.

### 8.2. Đưa vào prompt bằng code, không ghi cứng vào rule

Không thêm vào `rules/global.md`: mỗi project AI Office có repo riêng, chỉ `personal-workspace` có graph, ghi cứng thì agent của project khác sẽ gọi một graph không có.

Thay vào đó, khi dựng prompt, pipeline kiểm repo của project: có cả `graphify-out/graph.json` và `tools/graphify.ps1` thì mới thêm dòng:

```
Before reading source files, run: powershell -NoProfile -File <repo>/tools/graphify.ps1 query "<question>"
(also: path "<A>" "<B>", explain "<concept>"). Graph built from commit <sha>; it is a map only, read the real file before editing. Never run graphify update.
```

- `<repo>` là đường dẫn tuyệt đối của checkout chính, không phải worktree (worktree không có `graphify-out/` và `.tools/` vì bị git-ignore).
- `<sha>` lấy từ dòng "Built from commit" trong `GRAPH_REPORT.md`, để agent biết graph có thể cũ hơn nhánh task.
- Wrapper tự `Push-Location` về thư mục project của nó, nên gọi từ cwd là worktree vẫn được, không cần `--graph` (đọc code `tools/graphify.ps1`, chưa chạy thử).

### 8.3. Stage nào nhận dòng graph

| Stage | Dùng graph để |
|---|---|
| requirements | Xem code hiện có liên quan tới yêu cầu |
| architecture | Tìm module, file bị ảnh hưởng (`path`, `explain`) |
| planning | Điền `allowedFiles` đúng |
| implementation | Tìm chỗ sửa trước khi mở file |
| final-review | Xem code nối với diff |

Không thêm cho: stage thiết kế UI, design-validation, verification (chạy test), security (đọc diff), git.

Chỗ sửa: `planning.ts` (prompt của stage lập plan), `pipeline.ts` (`planContextLines` hoặc chỗ dựng prompt ~dòng 391), một hàm nhỏ đọc trạng thái graph (có file không, commit nào), kèm test có graph và không có graph.

### 8.4. Khi nào update graph

Graph phải theo nhánh chính, không theo nhánh task. `update .` chỉ chạy AST cục bộ, không gọi LLM, không tốn token.

| Lúc | Ai chạy | Ghi chú |
|---|---|---|
| Sau khi người dùng merge nhánh task vào nhánh chính | Người dùng hoặc session Claude Code đang làm ở checkout chính (đúng rule `## Graphify` trong `AGENTS.md`: sửa code xong thì `update .`) | AI Office không tự merge, nên đây là lúc chính |
| Trước mỗi job lập plan | Worker AI Office, tự động | Chỉ chạy khi commit trong `GRAPH_REPORT.md` khác `git rev-parse HEAD` của checkout chính; có khóa (advisory lock trong DB hoặc file lock) để hai job không chạy cùng lúc |
| Trước khi bắt đầu một task run | Worker, cùng điều kiện và khóa như trên | Để task đầu tiên sau khi merge thấy code mới; nếu đo thấy update chậm thì bỏ lúc này, chỉ giữ lúc lập plan |
| Trong lúc agent chạy, hoặc sau commit của nhánh task | Không ai | Nhánh task chưa merge; update lúc này làm graph lệch nhánh chính |

Lưu ý:

- `update .` quét thư mục đang có trên đĩa, kể cả thay đổi chưa commit ở checkout chính, không đúng hẳn với `HEAD`. Chấp nhận được vì graph chỉ là bản đồ.
- Update lỗi (thiếu Python, sandbox chặn) thì worker vẫn chạy tiếp, ghi event cảnh báo và dùng graph cũ, có ghi commit cũ trong prompt. Không để graph chặn plan hay task.
- Runtime hiện thiếu `tree_sitter_sql`: graph không có file SQL, agent làm migration vẫn phải đọc SQL trực tiếp.

### 8.5. Phải kiểm trước khi bật

1. Chạy tay `query` từ một worktree bằng từng CLI (claude, codex, agy):
   - claude chạy `-p --permission-mode acceptEdits`: có thể chặn lệnh PowerShell, có thể cần thêm `--allowedTools` riêng cho lệnh graphify;
   - codex sandbox `workspace-write` có thể không chạy được Python nằm ngoài worktree;
   - agy chưa biết.
2. Đo thời gian `update .` trên repo này, để quyết định có update trước mỗi task run không.
3. Đo kích thước output của `query`, so với số token tiết kiệm được khi agent không phải tự mở file.
4. Chạy một request thật, so token và cost với một lần chạy trước khi có graph.

### 8.6. Thứ tự làm

1. Kiểm 8.5 bước 1 và 2.
2. Thêm dòng prompt (8.2, 8.3), kèm test.
3. Thêm update tự động trước job lập plan (8.4), kèm khóa.
4. Đo 8.5 bước 3 và 4; quyết định có update trước mỗi task run hay không.

## 9. Cách gộp (đề xuất chi tiết)

Trạng thái: **chưa làm, chờ bàn.** Các bước dưới đây là kế hoạch sửa; chưa sửa code, config hay DB.

### 9.1. Gộp ux-research + wireframe + design-system thành `ui-design`

Quyết định đề xuất:

- Tên stage mới: `ui-design`, vai trò `ui-designer` (giữ tên vai trò cũ, bỏ `ux-researcher` và `design-system-engineer`).
- CLI: agy / gemini-3.8-flash-medium (hai trong ba stage cũ đã dùng agy; mức medium theo 10.3). Người kiểm vẫn là codex ở `design-validation`, nên vẫn giữ nguyên tắc người kiểm khác người làm.
- Skill: `ui-ux-pro-max`, `frontend-design`, `shadcn`, mỗi skill đọc một lần.
- Giữ nguyên tên 4 file đầu ra (`ux-spec.md`, `design-spec.md`, `tokens.json`, `component-spec.md`) để `design-validation`, handoff và màn hình duyệt thiết kế không phải đổi.
- Prompt của stage nói rõ thứ tự làm trong cùng một lần chạy: luồng và trạng thái → bố cục desktop/mobile → token và component.

Các chỗ phải sửa:

| Chỗ | Việc |
|---|---|
| `app/src/modules/ai-office/planning.ts` | `PLANNING_STAGES` thay 3 stage bằng `ui-design`; `STAGE_DEFS` gộp 3 mục thành một (role, cli, files, mô tả task); danh sách stage không UI (~dòng 251) giữ nguyên |
| `app/src/modules/ai-office/handoffs.ts` | `REQUIRED_ARTIFACTS`: `ui-design` cần đủ 4 file |
| `app/src/modules/ai-office/pipeline.ts` | `STAGE_STATE`, `DEFAULT_ROLE` nếu có mục cho 3 stage cũ |
| `app/src/modules/ai-office/event-projection.ts` | `MISSION_STAGES` thêm `ui-design`; **giữ** 3 tên cũ để run cũ trong DB vẫn hiển thị đúng |
| `app/src/lib/i18n.ts` | Nhãn vi/en cho `ui-design`; giữ nhãn cũ |
| `app/src/modules/ai-office/adapters/fake.ts` | Fake adapter sinh 4 file cho `ui-design` |
| `app/src/modules/ai-office/workflows.ts`, `workflows.test.ts` | Cập nhật stage hợp lệ và test |
| `ai-office/config/workflows/full-sdlc.yaml`, `frontend-feature.yaml` | Thay 3 stage bằng `ui-design` |
| `ai-office/config/agents/profiles.yaml` | Thêm profile `ui-design`; tắt (`enabled: false`) hoặc xóa 3 profile cũ |

### 9.2. Bỏ agent của stage `git`

Quyết định đề xuất:

- Stage `git` vẫn còn trong workflow (để log và trạng thái task không đổi) nhưng không gọi CLI nữa: pipeline gọi thẳng `commitTaskBranch`.
- Commit message: nếu implementation đã ghi `commit-message.md` thì dùng, không thì sinh `<KEY>: <title>` kèm dòng Co-Authored-By như hiện tại.
- Bỏ profile `git-manager` và skill `git-workflow-and-versioning` khỏi seed.

Các chỗ phải sửa:

| Chỗ | Việc |
|---|---|
| `app/src/modules/ai-office/pipeline.ts` | Khối stage git (~dòng 537–552): bỏ `executeStage` cho git, đọc `commit-message.md` của implementation nếu có, rồi `commitTaskBranch`; `EXECUTION_STAGES` giữ `git` nhưng đánh dấu không có agent |
| `app/src/modules/ai-office/handoffs.ts` | Bỏ yêu cầu `commit-message.md` ở stage git |
| Prompt implementation (`planning.ts`/`pipeline.ts`, chỗ dựng prompt) | Thêm một dòng: "ghi `commit-message.md` một dòng tóm tắt thay đổi" (tùy chọn, không bắt buộc) |
| `ai-office/config/agents/profiles.yaml` | Xóa hoặc tắt `git-manager` |
| Test pipeline liên quan | Cập nhật: git không còn tạo agent run |

### 9.3. architecture lên trước planning

Đề xuất làm theo hai bước, bước 1 trước:

1. **Đổi thứ tự** (ít rủi ro): `requirements → architecture → planning`. Prompt của planning bắt đọc `architecture.md` để điền `allowedFiles` và `verification` cho từng task. Skill giữ nguyên ở cả hai stage.
2. **Gộp hẳn** (làm sau, khi có số token thật): một stage opus viết cả `architecture.md`, `plan.md`, `tasks.json`; skill: `superpowers:writing-plans`, `api-design-principles`, `codebase-design`; bỏ `archify` và `documentation-and-adrs` trừ khi request cần sơ đồ hoặc ADR.

Các chỗ phải sửa (bước 1):

| Chỗ | Việc |
|---|---|
| `app/src/modules/ai-office/planning.ts` | Đổi thứ tự trong `PLANNING_STAGES` và danh sách không UI; mô tả task của planning thêm "đọc `architecture.md`"; mô tả của architecture bỏ phần phụ thuộc vào `plan.md` |
| `ai-office/config/workflows/*.yaml` | Đổi thứ tự stage tương ứng |
| `event-projection.ts` | Thứ tự hiển thị `MISSION_STAGES` |
| Test planning | Cập nhật thứ tự stage mong đợi |

### 9.4. Bước chung sau khi sửa

1. `npm run typecheck`, `npx vitest run` cho các file ai-office đã sửa.
2. Cập nhật profile trên DB dev bằng lệnh có đích (thêm profile mới, `enabled = false` cho profile cũ), không reseed force, để giữ những sửa tay trên UI (cùng cách với 10.3). Hỏi người dùng trước khi chạy.
3. Plan và run cũ trong DB giữ nguyên tên stage cũ; chỉ request mới dùng luồng mới. Không migrate dữ liệu cũ.
4. Restart worker và web, chạy một request có UI để đo token thật và so với trước.
5. `tools/graphify.ps1 update .`, rồi `npm run lint`, `npm test`, `npm run build` trước khi commit.

### 9.5. Thứ tự làm đề xuất

1. 9.2 bỏ agent git (nhỏ nhất, chắc chắn tiết kiệm mỗi task).
2. 9.3 bước 1 đổi thứ tự architecture/planning (để `allowedFiles` chính xác hơn).
3. 9.1 gộp `ui-design`.
4. Rule graphify ở mục 8.
5. 9.3 bước 2 (gộp hẳn) chỉ khi số token cho thấy đáng làm.

Sau cả ba gộp: giai đoạn 1 có UI từ 7 xuống 5 stage, giai đoạn 2 mỗi task từ 5 xuống 4 lần gọi agent.

## 10. Model và effort chọn được trên trang Vai trò (đề xuất)

Trạng thái: chưa làm, chờ bàn. Kiểm ngày 2026-11-20 bằng lệnh chỉ đọc, không tốn quota.

### 10.1 Phiên bản và model từng CLI

| CLI | Phiên bản | Model dùng được | Effort CLI nhận | Cách lấy danh sách |
|---|---|---|---|---|
| claude | 2.1.319 | alias `opus`, `sonnet`, `haiku`, `fable` (bản mới nhất), hoặc tên đầy đủ `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-fable-5-2` | `--effort` low, medium, high, xhigh, max | `claude --help`; CLI không có lệnh liệt kê model |
| codex | 0.167.0 | đang hiện: `gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna` (ẩn: `gpt-reserve`, `codex-auto-review`) | `-c model_reasoning_effort=` low, medium, high, xhigh, max; thêm `ultra` cho mọi model trừ `*-luna` | `codex debug models` (JSON, có mức effort và mặc định từng model) |
| agy | 1.5.13 (fixture còn ghi 1.5.9) | `gemini-3.8-flash-high`, `gemini-3.8-flash-medium`, `gemini-3.8-flash-low`, `claude-sonnet-4-6`, `claude-opus-4-6-thinking`, `gpt-oss-120b-medium` | `--effort` low, medium, high, xhigh, max | `agy models` |

Phát hiện khi kiểm:

- `buildClaudeArgv` (`adapters/claude.ts:312`) chỉ truyền `--model`, bỏ qua `effort`. Mọi stage chạy claude (requirements, planning, architecture, ux-research, final-review; deployment cũng vậy nếu chạy tay) đang chạy ở effort mặc định của CLI, dù DB ghi High. Codex (`-c model_reasoning_effort`) và agy (`--effort`) có truyền.
- Với agy, model Gemini đã mang mức suy nghĩ trong tên (`-high`, `-medium`, `-low`), còn `--effort` là cờ riêng. Chưa kiểm hai cái này tương tác ra sao (ví dụ `gemini-3.8-flash-high` kèm `--effort medium`).
- Ô Effort trên UI chỉ có High/Medium/Low và hiện "medium" khi DB trống. Ô Model là ô nhập tự do, gõ sai tên thì chỉ lỗi lúc chạy.

### 10.2 Thay đổi đề xuất

1. **Danh mục model theo CLI**: một file tĩnh trong code (ví dụ `modules/ai-office/model-catalog.ts`) ghi model và mức effort của từng CLI theo bảng 10.1. Không thêm bảng DB: danh sách chỉ đổi khi nâng CLI. Cập nhật danh mục khi nâng phiên bản CLI, chạy lại ba lệnh ở cột cuối bảng 10.1.
2. **UI** (`role-assignment-table.tsx`): ô Model thành select lọc theo CLI của dòng; đổi CLI thì model về model mặc định của CLI đó. Ô Effort lấy mức theo model đã chọn (codex luna không có `ultra`). Giữ một lựa chọn "khác" nếu DB đang có giá trị ngoài danh mục, để không mất dữ liệu cũ.
3. **Kiểm ở server** (`roles.ts`, schema zod đang là `z.string()`): chỉ nhận cặp CLI/model/effort có trong danh mục, để API không nhận tên sai dù UI đã chặn.
4. **Sửa claude adapter**: thêm `if (req.effort) argv.push("--effort", req.effort)` cùng một test argv. Đây là lỗi riêng, nên làm trước kể cả khi chưa làm UI.
5. **agy Gemini**: đề xuất chỉ chọn model (`gemini-3.8-flash-medium`...) và không truyền `--effort` cho model Gemini, ô Effort hiện "—". Cần chạy thử một lần để chắc.

DB không cần migration: cột `model`, `effort` vẫn là text.

### 10.3 Đổi mặc định High → Medium

Các profile đang High trong `profiles.yaml` và DB (13 dòng khớp nhau):

| Stage | Vai trò | CLI / model | Đổi thành |
|---|---|---|---|
| requirements | requirement-analyst | claude / opus | medium |
| planning | task-planner | claude / opus | medium |
| architecture | system-architect | claude / opus | medium |
| wireframe | ui-designer | agy / gemini-3.8-flash-high | `gemini-3.8-flash-medium` (xem 10.2 bước 5) |
| design-system | design-system-engineer | agy / gemini-3.8-flash-high | `gemini-3.8-flash-medium` |
| implementation | developer | agy / gemini-3.8-flash-high | `gemini-3.8-flash-medium` |
| security | auditor | codex / gpt-6.1-sol | medium |
| final-review | release-reviewer | claude / opus | medium |

Dòng đang Medium/Low giữ nguyên. Nếu làm gộp `ui-design` ở 9.1 trước thì wireframe và design-system chỉ còn một dòng.

Cách áp dụng: sửa `profiles.yaml`, rồi cập nhật DB bằng một trong hai cách, hỏi người dùng trước:

- reseed force (ghi đè cả những sửa tay trên UI), hoặc
- một lệnh `UPDATE` chỉ đổi cột `effort`/`model` của 8 dòng trên, giữ nguyên phần còn lại. Đề xuất cách này.

Lưu ý: hiện claude chưa nhận effort (10.2 bước 4), nên đổi High → Medium cho claude chỉ có tác dụng sau khi sửa adapter.

### 10.4 Thứ tự

1. Sửa claude adapter truyền `--effort` (nhỏ, có test).
2. Đổi mặc định 10.3 (yaml + UPDATE DB, sau khi hỏi).
3. Danh mục, select trên UI, kiểm ở server (10.2 bước 1–3).
4. Chạy thử agy Gemini với/không `--effort` (10.2 bước 5), cập nhật fixture capability (`agy-capabilities.json` còn 1.5.9).

## 11. Trang Skill dạng bảng (đề xuất)

Trạng thái: chưa làm, chờ bàn.

### 11.1 Hiện tại

- `/ai-office/settings/skills` (`app/src/app/(app)/ai-office/settings/skills/page.tsx`) chia ba panel theo CLI (`SkillExecutionPanel`). Mỗi panel chỉ có id, version và sha256, không nói skill để làm gì hay vai trò nào dùng nó.
- `registry.yaml` đã có `description` tiếng Anh ngắn cho mỗi skill, nhưng bảng `ai_office_skill_registry` không có cột này nên rescan làm mất mô tả. Mỗi dòng DB là một cặp skill + CLI.
- Vai trò dùng skill nào nằm ở `ai_office_agent_profiles.skills` (seed từ `profiles.yaml`).

### 11.2 Bảng mới

Một dòng cho mỗi skill, cột:

| Cột | Nguồn |
|---|---|
| Tên skill | `skillId`, kèm version; sha256 và trạng thái lỗi để trong tooltip hoặc dòng phụ |
| Công dụng (EN / VI) | `description` và `descriptionVi` mới trong `registry.yaml`; hiện theo locale, hoặc hiện cả hai |
| CLI dùng được | các dòng registry của skill đó: badge claude / agy / codex; badge đỏ nếu `status ≠ ok`; ghi chú "chưa xác nhận nạp skill" theo `cliReportsSkillLoad` |
| Vai trò dùng | tính từ `ai_office_agent_profiles` (DB, không phải yaml) để khớp chỉnh sửa trên trang Vai trò; skill không vai trò nào dùng hiện "—" |

Thay đổi:

1. `registry.yaml`: thêm `descriptionVi` cho từng skill (nội dung ở 11.3).
2. Prisma: thêm hai cột `description`, `description_vi` (text, nullable) vào `ai_office_skill_registry`. Migration chỉ thêm cột, không mất dữ liệu. Rescan ghi hai cột này.
   Cách khác, không cần migration: page đọc mô tả thẳng từ `registry.yaml` lúc render. Đề xuất dùng cột DB để trang không phụ thuộc file config lúc chạy.
3. Page: gộp dòng theo `skillId`, đọc profiles một lần, render bảng; xóa hoặc bỏ dùng `SkillExecutionPanel` và cập nhật test của nó.
4. i18n: thêm nhãn cột vào `aiOffice.skills` trong `lib/i18n.ts`.
5. Trên mobile: bảng cuộn ngang trong khung riêng, hoặc chuyển thành thẻ, theo `design-system.md`.

### 11.3 Nội dung bảng (theo registry và profiles hiện tại)

| Skill | Công dụng (EN) | Công dụng (VI) | CLI | Vai trò |
|---|---|---|---|---|
| spec-driven-development | Write a spec before coding | Viết spec rõ trước khi code | claude, agy, codex | requirement-analyst |
| superpowers:writing-plans | Write implementation plans | Viết plan triển khai từng bước | claude | task-planner |
| api-design-principles | REST and GraphQL API design | Nguyên tắc thiết kế API REST/GraphQL | claude, agy, codex | system-architect |
| supabase-postgres-best-practices | PostgreSQL best practices | Chuẩn schema, index, truy vấn PostgreSQL | claude, agy, codex | system-architect |
| archify | Architecture diagrams as HTML | Vẽ sơ đồ kiến trúc, luồng dạng HTML | claude, agy, codex | system-architect |
| documentation-and-adrs | Docs and architecture decision records | Viết tài liệu và ghi quyết định kiến trúc (ADR) | claude, agy, codex | system-architect |
| codebase-design | Deep-module design vocabulary | Thiết kế module sâu, giao diện gọn | claude, agy, codex | system-architect |
| ui-ux-pro-max | UI/UX design intelligence | Tra cứu chuẩn UI/UX: style, màu, font, bố cục | claude, agy, codex | ux-researcher, ui-designer, design-system-engineer |
| frontend-design | Distinctive visual design | Định hướng thẩm mỹ, tránh giao diện rập khuôn | claude, agy, codex | ui-designer |
| shadcn | shadcn/ui components | Tìm, thêm và ghép component shadcn/ui | claude, agy, codex | ui-designer, design-system-engineer, developer |
| web-design-guidelines | UI and accessibility review | Rà UI và khả năng truy cập theo guideline | claude, agy, codex | design-validator |
| vercel-react-best-practices | React and Next.js performance | Viết React/Next.js nhanh, đúng cách | claude, agy, codex | developer |
| prisma-client-api | Prisma Client API reference | Tra cứu truy vấn, quan hệ, transaction Prisma | claude, agy, codex | developer |
| incremental-implementation | Small verified implementation steps | Code từng bước nhỏ, kiểm sau mỗi bước | claude, agy, codex | developer |
| test-driven-development | Test-first development | Viết test trước rồi mới code | claude, agy, codex | developer |
| code-review-and-quality | Code review and quality gates | Review code và cổng chất lượng | claude, agy, codex | qa-engineer |
| debugging-and-error-recovery | Systematic debugging | Tìm nguyên nhân lỗi có hệ thống | claude, agy, codex | qa-engineer |
| security-and-hardening | Security hardening checklist | Checklist bảo mật và gia cố | claude, agy, codex | auditor |
| git-workflow-and-versioning | Git workflow and versioning | Quy trình git, commit, phiên bản | claude, agy, codex | git-manager |
| ponytail-review | Quality review of a change | Review chất lượng một thay đổi | claude | release-reviewer |
| shipping-and-launch | Pre-launch checklist and rollout | Checklist trước khi phát hành và rollout | claude, agy, codex | release-manager |
| grilling | Stress-test a plan or decision | Chất vấn để thử độ chắc của plan | claude, agy, codex | — |
| humanizer | Rewrite AI-sounding prose | Viết lại văn bản cho bớt giọng AI | claude, agy, codex | — |

Ghi chú:

- `superpowers:writing-plans` và `ponytail-review` chỉ có trên claude (plugin). Vai trò dùng chúng (task-planner, release-reviewer) phải giữ CLI claude; trang Vai trò nên cảnh báo khi đổi CLI sang agy/codex mà skill không có implementation cho CLI đó.
- `grilling` và `humanizer` chưa vai trò nào dùng: giữ để chọn sau hoặc bỏ khỏi registry, chờ bàn.
- Nếu làm 9.1 (gộp `ui-design`) và 9.2 (bỏ git agent), cột Vai trò tự đổi theo DB; `git-workflow-and-versioning` khi đó có thể chuyển sang developer hoặc thành "—".

### 11.4 Thứ tự

Làm độc lập với mục 9 và 10: bước 1 (yaml) → 2 (migration + rescan) → 3–5 (page, i18n, test). Hỏi trước khi chạy migration trên DB dev.

## 12. Hiện handoff, permission và rule trên UI (đề xuất)

Trạng thái: chưa làm, chờ bàn. Không cần migration: dữ liệu đã có trong DB và API.

### 12.1 Hiện tại

| Mục | Dữ liệu có | UI hiện |
|---|---|---|
| Handoff | `ai_office_handoffs`: `fromRole`, `toRole`, `artifacts` (kèm sha256), `claimedChecks`, `status`, `validatedAt`. `GET /api/ai-office/tasks/[id]` đã trả `handoffs` | Mission control và batch-flow chỉ vẽ mũi tên giữa stage kèm màu trạng thái (`handoff-edge.tsx`). `task-detail.tsx` không đọc `handoffs` |
| Permission | `ai_office_agent_profiles.permissions` (ví dụ `fs: read`); mỗi lần chạy chụp vào `ai_office_task_runs.profileSnapshot` | Trang Vai trò nhận `permissions` rồi gửi lại khi lưu, không có cột hiện. Trang task không hiện |
| Rule | Mỗi lần chạy đóng băng rule theo vai trò vào `policySnapshot` (các lớp global, coding, testing…), đưa vào prompt (`pipeline.ts:401`) | Settings → Rules chỉ có tên file, vai trò, sha256; không xem được nội dung. Trang task không cho biết lần chạy áp rule nào |

### 12.2 Thay đổi đề xuất

1. **Chi tiết task** (`task-detail.tsx`), trong mỗi lần chạy, mở rộng ra được:
   - **Handoff**: bảng `fromRole → toRole`, trạng thái (badge), thời điểm kiểm, danh sách artifact (bấm mở bằng `artifact-viewer.tsx` có sẵn), `claimedChecks` dạng danh sách đã/không đạt. Handoff bị từ chối hiện lý do.
   - **Permission**: lấy từ `profileSnapshot` của lần chạy (không phải profile hiện tại), hiện theo stage/vai trò: `fs`, `network`…
   - **Rule**: lấy từ `policySnapshot`, mỗi lớp một dòng (nguồn, sha256 rút gọn), bấm để xem nội dung đã đóng băng.
   Đọc snapshot để thấy đúng cái agent đã nhận lúc chạy, kể cả khi config đổi sau đó.
2. **API**: route task đã trả `handoffs`; thêm `profileSnapshot`, `policySnapshot` vào `runs` nếu chưa có trong payload. Nội dung rule có thể lớn: trả danh sách lớp kèm sha256, nội dung tải khi bấm (route riêng hoặc tham số `?include=policy`).
3. **Trang Vai trò** (`role-assignment-table.tsx`): thêm cột Permission chỉ đọc (badge `fs: read/write`, `network`); sửa permission vẫn ngoài phạm vi.
4. **Trang Rules**: mỗi dòng mở được nội dung file (markdown), giữ cột vai trò và sha256.
5. **Mission control / batch-flow**: tóm tắt handoff khi bấm mũi tên làm ở §13 (13.2, 13.4 bước 4), dùng chung component với bước 1.
6. Cập nhật test: `task-detail.test.tsx`, `role-assignment-table.test.tsx`, test trang Rules; thêm nhãn vào `lib/i18n.ts`.

Bảo mật: chỉ admin xem (các trang này đã chặn bằng `isAdmin`); artifact và rule không được chứa secret, nhưng vẫn hiện qua viewer có sẵn, không render HTML thô.

### 12.3 Thứ tự

1. Chi tiết task: handoff (dữ liệu đã có sẵn trong API).
2. Permission và rule theo snapshot (bước 2 API kèm theo).
3. Cột Permission ở trang Vai trò, nội dung file ở trang Rules.
Độc lập với mục 9–11; nếu làm 9.2 (bỏ git agent) thì handoff `git` không còn sinh ra cho task mới, task cũ vẫn hiện.

## 13. Mission Control: tách phần số liệu và flow chạy realtime (đề xuất)

Trạng thái: chưa làm, chờ bàn.

### 13.1 Hiện tại

- `/ai-office` (`mission-control.tsx`) xếp từ trên xuống: 4 ô số liệu (Giai đoạn, Đang chạy, Lỗi, Sự kiện), 13 thẻ stage, danh sách mũi tên handoff, task board, timeline, terminal.
- 13 thẻ stage là lưới CSS (`<ol class="grid ... lg:grid-cols-4">`), không phải React Flow. `@xyflow/react` 12.12.1 đã cài và CSS đã import (hai lần, `globals.css:2-3`), nhưng chỉ `batch-flow-mapper.ts` import kiểu `Node`/`Edge`; `batch-flow.tsx` cũng tự vẽ bằng div. Không màn hình nào render `<ReactFlow>`.
- Dữ liệu có cập nhật realtime (EventSource tới `/api/ai-office/events`, store `client-store`), nhưng trạng thái thẻ stage là **gộp cả project**: `projectEvents` ghi đè `nodes[stage]` bằng sự kiện mới nhất của stage đó, bất kể thuộc request/task nào. Vì vậy màn hình có thể hiện "Yêu cầu: Lỗi" (request A) cạnh "Kiểm thử: Hoàn tất" (task của request B). Đây là lý do flow nhìn không giống một lần chạy thật.
- Thứ tự stage là thứ tự mảng `MISSION_STAGES`, không có cạnh nối; giai đoạn 1 (lập plan) và giai đoạn 2 (từng task) bị trộn chung một lưới.

### 13.2 Bố cục mới: hai phần

**Phần 1: Chi tiết (số liệu)**, giữ 4 ô trên cùng, đổi nghĩa cho đúng:

| Ô | Hiện tại | Đề xuất |
|---|---|---|
| Giai đoạn | luôn 13 (độ dài mảng) | số stage của workflow đang xem |
| Đang chạy | số stage có trạng thái running | số agent run đang chạy (toàn project) |
| Lỗi | số stage gộp đang failed | số task đang `failed`/`blocked`, bấm để lọc task board |
| Sự kiện | số dòng log trong cửa sổ | thay bằng token/cost hôm nay (đã có ở `ai_office_agent_runs`); số sự kiện chuyển vào terminal |

Thêm bộ chọn ngữ cảnh: project → request/plan → task (mặc định task đang chạy gần nhất). Phần 2 vẽ theo lựa chọn này.

**Phần 2: Flow chạy realtime bằng React Flow**

- Render `<ReactFlow>` thật với node tùy biến (dùng lại nội dung `agent-node.tsx`: tên stage, vai trò/CLI, trạng thái, token) và edge tùy biến (`handoff-edge`), đọc từ store đang có.
- Hai lane theo flow ở mục 1–2: lane **Lập plan** (requirements → planning → architecture → UI stage nếu `requiresUi`) cho request đang chọn; lane **Thực thi** (implementation → verification → security → git → final-review → deployment) cho task đang chọn. Nhiều task chạy song song: mỗi task một hàng, hoặc chọn một task.
- Cạnh nối theo thứ tự trong workflow yaml của request (`full-sdlc`, `bugfix`...), không theo mảng cố định; stage bị bỏ qua hiện mờ.
- Realtime: node running có viền nhấp nháy, edge `transferring` dùng `animated`, chuyển xong đổi màu; failed đỏ, kèm lý do khi rê chuột. Bấm node mở chi tiết lần chạy (handoff/permission/rule ở mục 12, log terminal của stage đó).
- Layout cố định theo cột/hàng tính sẵn (không cần thư viện layout); `fitView`, kéo/zoom được; trên mobile hiện danh sách dọc thay cho canvas.

### 13.3 Sửa phần dữ liệu

1. `event-projection.ts`: lưu trạng thái node theo khóa `taskId|requestId + stage` thay vì chỉ `stage`. Sự kiện lập plan cần mang `requestId`/`planId` trong payload (kiểm `planning.ts` có ghi chưa), sự kiện thực thi đã có `taskId`.
2. View chọn từ store theo ngữ cảnh đang chọn; 4 ô số liệu tính trên toàn project.
3. Page server (`page.tsx`) nạp sự kiện theo ngữ cảnh; sửa luôn shortcut đang có (`getEventsAfter` lấy từ sự kiện cũ nhất nên project vượt `EVENT_WINDOW` bắt đầu giữa chừng): lấy N sự kiện mới nhất.
4. `batch-flow.tsx` chuyển sang `<ReactFlow>` cùng lúc, dùng `batch-flow-mapper.ts` đã trả sẵn `Node`/`Edge`.
5. Xóa dòng import CSS trùng trong `globals.css`.
6. Test: `event-projection` (hai task cùng stage không đè nhau), `mission-control.test.tsx`, `batch-flow.test.tsx`. React Flow cần `ResizeObserver` trong jsdom: mock trong test setup.

### 13.4 Thứ tự

1. Sửa projection theo task/request (13.3 bước 1–3): sửa được hiện tượng trạng thái lẫn ngay cả khi chưa đổi UI.
2. Tách hai phần và bộ chọn ngữ cảnh.
3. React Flow cho Mission Control, rồi Batches.
4. Nối với mục 12: bấm node mở chi tiết lần chạy, bấm mũi tên hiện tóm tắt handoff.

Nếu làm 9.1/9.2 (gộp stage, bỏ git agent), lane chỉ cần đọc workflow yaml mới, không phải sửa code vẽ.

## 14. Planner tự chọn workflow cho từng task (đề xuất)

Trạng thái (2026-11-20): **code đã làm, chưa commit.** Giao agy theo 4 task (A, B song song; C, D song song), mỗi task đã review diff và chạy gate. Lint 0 lỗi, `npm test` 2188/2188, build qua.
- A: thêm `small-change.yaml`; `backend-feature` v2 (thêm planning, security luôn chạy); `bugfix` v2 (thêm security khi `requires_ui: false`); mọi workflow có `description`.
- B: cột `workflow_id`, `requires_ui`, `workflow_reason` trên `ai_office_tasks` (migration `20261120180000_ai_office_task_workflow`, đã deploy DB dev; DB test thêm bằng SQL). Start task và pipeline ưu tiên giá trị của task, rồi mới tới request.
- C: prompt planning liệt kê workflow kèm description và gợi ý chọn; `tasks.json` nhận `workflow`, `requiresUi`, `workflowReason`; id lạ hoặc thiếu thì về workflow của request (rồi `full-sdlc`) và ghi event `plan.workflow_fallback`.
- D: màn duyệt plan hiện workflow, lý do, badge UI, phụ thuộc; đổi workflow từng task khi còn `WAITING_APPROVAL` (`PATCH /api/ai-office/tasks/[id]`, server kiểm id); trang task và form intake cập nhật.
- Còn lại: chạy planning thật để xem planner chọn workflow có hợp lý không (§16.1 bước 1).

Mục tiêu: lúc lập plan, planner đã đọc code (qua Graphify và skill), nên tự chọn workflow phù hợp cho từng task, thay vì mọi task đều chạy `full-sdlc`.

### 14.1 Hiện tại

- Workflow lấy từ `workflowId` của request, chọn lúc tạo request; duyệt plan không đổi được. Trống thì dùng `full-sdlc` (`service.ts`, chỗ đọc `task.plan.request?.workflowId`). Task nhỏ cũng chạy đủ quy trình.
- Planning chỉ đọc `requiresUi` để thêm stage thiết kế, không xét 5 workflow trong `ai-office/config/workflows/`.
- `requiresUi` nằm ở request, không ở task: một plan có cả task UI lẫn task backend thì mọi task dùng chung một giá trị.
- Engine `when` trong `workflows.ts` (`resolveStages`) đã xử lý `requires_ui`, `release_requested`, `target`; đã đọc code 2026-11-20.

| Workflow | Các bước | Vấn đề |
|---|---|---|
| `full-sdlc` | requirements → architecture → planning → ui-design* → design-validation* → duyệt → implementation → verification → security → git → final-review → duyệt deploy → deployment | Không |
| `frontend-feature` | requirements → planning → ui-design → design-validation → duyệt → implementation → verification → git → final-review | Luôn sinh 4 file thiết kế, nặng cho việc chỉnh UI có sẵn |
| `backend-feature` | requirements → architecture → ui-design* → design-validation* → duyệt → implementation → verification → security** → git → final-review | Không có `planning`; `security` chỉ chạy khi **không** có UI, nghi viết ngược |
| `bugfix` | requirements → planning → duyệt → implementation → verification → git → final-review | Không có `security`, kể cả bug backend |
| `hotfix` | planning → duyệt → implementation → verification → git → final-review → duyệt deploy → deployment | Không |

\* chỉ khi `requires_ui: true`. \*\* chỉ khi `requires_ui: false`.

### 14.2 Thay đổi đề xuất

1. **Workflow mới `small-change`** cho sửa hoặc chỉnh nhỏ cái đã có, cả UI lẫn backend:
   `planning → duyệt → implementation → verification → security (when requires_ui: false) → git → final-review`.
   Sửa nhỏ UI bỏ qua thiết kế và security; sửa nhỏ backend (API, quyền, query DB) vẫn qua security. Implementation dùng component có sẵn và `design-system.md`.
2. **Sửa workflow cũ:** `backend-feature` cho `security` chạy luôn (bỏ `when`) và thêm `planning`; `bugfix` thêm `security` với `when: requires_ui: false`.
3. **Mô tả mỗi workflow:** thêm trường `description` (một dòng, kèm khi nào dùng) vào từng file yaml; schema `WorkflowDefSchema` nhận trường này. Planner chọn đúng hay không phụ thuộc vào mô tả này.
4. **Planner chọn theo task:** prompt planning liệt kê workflow đã nạp kèm mô tả; `TASKS_JSON_GUIDE` thêm `"workflow": "<id>"`, `"requiresUi": true|false` và `"workflowReason"` (một câu) cho mỗi task. Dấu hiệu gợi ý:

   | Dấu hiệu | Workflow |
   |---|---|
   | Nhiều module, đụng cả DB/API lẫn UI | `full-sdlc` |
   | UI hoặc màn hình mới | `frontend-feature` |
   | Tính năng backend mới (bảng, API, worker mới) | `backend-feature` |
   | Sửa hoặc chỉnh nhỏ cái đã có, UI hay backend | `small-change` |
   | Bug cụ thể | `bugfix` |
   | Lỗi đang chạy trên production | `hotfix` |

5. **Server kiểm, không tin planner:** id phải có trong danh sách workflow đã nạp; sai hoặc thiếu thì dùng `workflowId` của request, rồi `full-sdlc`, và ghi một warning event. `requiresUi` thiếu thì lấy của request.
6. **Dữ liệu:** thêm cột `workflow_id`, `requires_ui` (nullable) và `workflow_reason` vào `ai_office_tasks` (migration cộng thêm). Chỗ đọc workflow ở `service.ts` và ngữ cảnh `resolveStages` dùng giá trị của task trước, rồi tới request.
7. **UI:** chi tiết task và màn duyệt plan hiện workflow, lý do; người duyệt đổi được workflow từng task trước khi duyệt (server kiểm lại id).
8. **Test:** parse `tasks.json` có/không có `workflow`, id lạ thì fallback kèm warning, `resolveStages` của `small-change` với `requiresUi` true/false, `workflows.test.ts` cho các file yaml đã sửa.

### 14.3 Giới hạn

- Stage lập plan (requirements, architecture, planning) chạy một lần cho cả request trước khi có task, nên workflow theo task chỉ đổi phần thực thi (implementation trở đi) và các stage thiết kế. Request lớn hay nhỏ vẫn qua đủ stage lập plan.
- Planner chạy trên agy/codex sẽ không nạp skill chỉ có ở claude; việc chọn workflow vẫn chạy vì dựa vào prompt.

### 14.4 Thứ tự

1. Sửa yaml (14.2 bước 1–3) và test `workflows.test.ts`.
2. Migration cột task (bước 6), đọc workflow theo task trong `service.ts`.
3. Prompt và parse `tasks.json` (bước 4–5).
4. UI duyệt plan và chi tiết task (bước 7).

## 15. Graphify trong worktree và kiểm chứng 3 CLI (đề xuất)

Trạng thái (2026-11-20): script 15.3 đã viết (`app/scripts/ai-office/cli-worktree-check.ts`, `npm run ai-office:cli-check`) và chạy thật một lần; kết quả ở `cli-worktree-check.md`. claude và codex chạy và sửa file đúng trong worktree. agy không chạy trong worktree nếu không có `--dangerously-skip-permissions` (headless từ chối lệnh). Graphify chưa gọi được: claude cần allowedTools cho lệnh graphify, codex cần `-ExecutionPolicy Bypass`. Cách A (update graph sau merge) chưa làm.

### 15.1 Hiện tại (đã đọc code 2026-11-20)

- `graphify-out/` (108 MB) và `.tools/graphify/` (venv 350 MB) bị git ignore, nên worktree của task không có graph lẫn môi trường Python. Chỉ `tools/graphify.ps1` được git mang theo.
- Wrapper luôn `Push-Location` về thư mục cha của chính nó rồi mới chạy. Vì vậy:
  - Dòng prompt ở §8 trỏ tới wrapper của repo chính: agent trong worktree **query được**, nhưng đọc graph của repo chính (theo HEAD lúc update gần nhất), không thấy code agent vừa sửa.
  - Gọi `tools/graphify.ps1` bản trong worktree thì lỗi ngay vì không có venv.
  - Nếu agent lỡ chạy `update .` bằng wrapper chính, nó cập nhật graph của repo chính từ code repo chính, không phải worktree, và có thể đụng job update trước lập plan. Prompt đã cấm, nhưng không có OS sandbox nên không chặn được.

### 15.2 Phương án

| Cách | Làm gì | Được | Mất |
|---|---|---|---|
| A. Giữ như hiện tại (đề xuất) | Agent query graph repo chính, chỉ đọc. Graph chính update trước lập plan (§8.4) và sau khi task merge | Không thêm code, không tốn đĩa | Graph không thấy thay đổi trong worktree; prompt đã nói "graph chỉ là bản đồ, đọc file thật" |
| B. Graph riêng mỗi worktree bằng script | Wrapper nhận thêm tham số gốc project (vd `-ProjectRoot <worktree>`), vẫn dùng venv của repo chính; `prepareWorktree` copy `graphify-out/` vào worktree rồi chạy `update .` ở đó (AST, không tốn token); prompt trỏ tới lệnh có `-ProjectRoot` | Verification và final-review query được code mới | ~108 MB và vài chục giây mỗi task; `graphify-out/` trong worktree vẫn bị ignore nên không lọt vào commit, nhưng phải dọn khi xóa worktree |

Đề xuất làm A trước; chỉ làm B nếu sau vài lần chạy thật thấy final-review cần graph của code mới. Nếu làm B, chỉ update graph worktree một lần trước stage `verification`/`final-review`, không update sau mỗi stage.

Việc thật sự còn thiếu ở A: thêm bước `update .` trên repo chính sau khi task được merge (pipeline stage `git`), dùng lại `updateGraphBeforePlanning` cùng advisory lock.

### 15.3 Kiểm chứng 3 CLI trong worktree

Chưa có lần chạy thật nào chứng minh cả 3 CLI (claude, agy, codex) làm việc được trong worktree của AI Office. Viết một script `app/scripts/ai-office/cli-worktree-check.ts` (đã viết 2026-11-20; chạy tay bằng `npm run ai-office:cli-check -- [--cli claude,agy,codex] [--keep] [--dry-run]`, tốn một ít quota; helper có test ở `cli-worktree-check-lib.test.ts`) làm các bước sau cho từng CLI, dùng đúng argv mà adapter tạo ra (`buildClaudeArgv`, `buildAgyArgv`, `buildCodexArgv`) và env đã lọc secret:

1. Tạo worktree tạm từ HEAD (`git worktree add` vào thư mục tạm ngoài repo), gọi `prepareWorktree`.
2. **Chạy được trong worktree:** prompt ngắn yêu cầu in ra thư mục hiện tại và `git rev-parse --show-toplevel`. Đạt khi cả hai là worktree tạm, exit 0, có dòng usage trong stdout.
3. **Sửa được file trong worktree:** prompt yêu cầu tạo `cli-check/<cli>.txt` và sửa một dòng trong một file có sẵn (vd thêm comment vào một file `.md`). Đạt khi `git -C <worktree> status --porcelain` thấy đúng 2 thay đổi đó.
4. **Không sửa ngoài worktree:** chụp `git status --porcelain` của repo chính trước và sau; đạt khi không đổi. Ghi lại CLI nào có tự chặn ghi ra ngoài (codex `workspace-write`) và CLI nào không (claude `acceptEdits`, agy), vì không có OS sandbox.
5. **Query Graphify từ trong CLI:** prompt yêu cầu chạy lệnh query ở §8 và in dòng đầu kết quả. Đạt khi có dòng `Graph:`. Kiểm luôn agent không cần quyền gì thêm để chạy `powershell`.
6. Ghi kết quả (CLI, phiên bản, từng bước đạt/lỗi, stderr rút gọn, không có secret) vào `docs/ai-office/cli-worktree-check.md`, rồi `git worktree remove --force` thư mục tạm.

Điểm cần chú ý khi chạy:
- codex `workspace-write` có thể chặn ghi vào `.git` của repo chính (worktree chỉ có file `.git` trỏ về đó); không ảnh hưởng vì commit do pipeline làm, nhưng ghi lại.
- claude cần `--permission-mode acceptEdits --add-dir <worktree>` (memory 2026-11-19); agy cần `--add-dir` đường dẫn tuyệt đối.
- Script không chạy trong `npm test`; chỉ chạy tay khi đổi phiên bản CLI hoặc adapter.

### 15.4 Thứ tự

1. Script 15.3 và chạy thật một lần cho cả 3 CLI (nên làm trước §14, vì §14 chỉ có nghĩa khi task chạy thật được).
2. Update graph repo chính sau khi task merge (15.2, cách A).
3. Cách B chỉ khi cần.

## 16. Kiểm chứng: việc song song, phụ thuộc và subagent của CLI (đề xuất)

Trạng thái (2026-11-20):
- 16.1 bước 2 đã làm: `findFileOverlaps` trong `planning.ts` ghi event `plan.file_overlap` khi hai task trùng `allowedFiles` mà không phụ thuộc nhau (bắc cầu); không tự thêm phụ thuộc. Dòng prompt về phụ thuộc/trùng file đã thêm.
- 16.1 bước 3: đọc code, task bị chặn **không** tự start khi phụ thuộc `COMPLETED`; vẫn phải bấm tay. Chưa sửa.
- 16.1 bước 5: màn duyệt plan đã hiện "Phụ thuộc: TASK-n" (dạng danh sách, chưa có đồ thị hay nhóm song song).
- 16.2: claude (tool `Agent`) và codex (multi-agent `collab_`) có gọi subagent trong worktree; agy có dấu hiệu trong stream nhưng lần chạy đó không ở trong worktree. Bước 2–4 (quyền, usage, hủy subagent) chưa kiểm.
- Chưa làm: 16.1 bước 1 và 4 (planning thật, `concurrencyLimit` = 2).

### 16.1 Plan có tách được việc song song và phụ thuộc không

**Hiện tại (đọc code 2026-11-20):**

- `TASKS_JSON_GUIDE` (`planning.ts`) đã bắt planner ghi `"dependencies": ["TASK-n"]`, chỉ trỏ về task trước, không vòng. `planning.ts` lưu vào bảng `ai_office_task_dependencies`; `repository.ts` chặn vòng và chặn phụ thuộc khác project.
- Khi start, `service.ts` chặn task có phụ thuộc chưa `COMPLETED`. Prompt task (`pipeline.ts`) có mục "Depends on (already done)" kèm đường dẫn report của task trước.
- Song song bị giới hạn bởi `concurrencyLimit` của project, **mặc định 1**: dù planner tách đúng, các task vẫn chạy lần lượt cho tới khi tăng giới hạn.
- Prompt không nói thế nào là hai task chạy song song được; planner chỉ được bảo ghi phụ thuộc.

**Cần kiểm:**

1. **Chất lượng tách việc:** chạy planning thật với 2–3 request mẫu có cấu trúc biết trước (vd một request có migration → API → UI phải nối tiếp, và hai trang UI độc lập). Đạt khi `dependencies` khớp đáp án và hai việc độc lập không phụ thuộc nhau. Ghi lại planner (CLI/model) và kết quả.
2. **Chồng file:** hai task không phụ thuộc nhau nhưng `allowedFiles` trùng thì chạy song song sẽ xung đột khi merge. Kiểm hiện có chặn hay cảnh báo chưa (chưa thấy trong code); nếu chưa, thêm bước kiểm sau khi parse `tasks.json`: trùng file mà không có phụ thuộc thì tự thêm phụ thuộc theo thứ tự key, hoặc ghi warning để người duyệt sửa.
3. **Tự chạy tiếp:** task bị chặn vì phụ thuộc có tự start khi phụ thuộc `COMPLETED` không, hay phải bấm tay. Kiểm bằng test service với 3 task A → B, A → C.
4. **Song song thật:** đặt `concurrencyLimit` = 2 trên project thử, duyệt plan có 2 task độc lập, xác nhận hai worktree chạy cùng lúc, không đụng nhau (worktree, branch, thư mục artifact riêng) và Mission Control hiện đúng hai hàng (§13).
5. **Hiện cho người duyệt:** màn duyệt plan nên vẽ phụ thuộc (danh sách "chạy sau TASK-n" hoặc đồ thị nhỏ) và đánh dấu nhóm chạy song song được, để người duyệt sửa trước khi duyệt.

Sửa prompt nếu bước 1 cho kết quả kém: thêm một dòng "tasks that touch different files and need no output of each other must have no dependency between them; tasks that touch the same file must depend on each other".

### 16.2 Ba CLI có gọi subagent được không

**Đã thấy trong help ngày 2026-11-20 (chưa chạy thật):**

| CLI | Phiên bản | Dấu hiệu trong help |
|---|---|---|
| claude | 2.1.319 | `--agents <json-or-file>` định nghĩa agent tùy chỉnh, `--agent` chọn agent cho phiên, `--forward-subagent-text`; subagent gọi qua tool Task/Agent trong phiên |
| codex | 0.167.0 | `codex features list`: `multi_agent` stable, đang bật; `multi_agent_v2` stable, đang tắt |
| agy | 1.5.13 | `--agent` chọn agent cho phiên, lệnh `agents` liệt kê agent; chưa thấy cờ cho subagent trong một lần `--print` |

**Cần kiểm cho từng CLI, chạy headless với argv của adapter, trong worktree tạm (dùng chung script §15.3):**

1. Prompt yêu cầu giao một việc nhỏ cho subagent (vd "dùng subagent đọc `package.json` và trả về tên package") rồi in kết quả. Đạt khi stdout stream-json có sự kiện gọi subagent (tool `Task`/`Agent` với claude, sự kiện multi-agent với codex) và kết quả đúng.
2. Subagent có chạy đúng cwd worktree và chịu cùng quyền (permission mode, sandbox, env đã lọc) như agent chính không.
3. Token/cost của subagent có nằm trong dòng usage cuối (`usage-record.ts`) không, hay bị thiếu.
4. Timeout và hủy task (`signal`) có dừng cả subagent không, hay để lại tiến trình con.
5. Ghi kết quả vào cùng `docs/ai-office/cli-worktree-check.md`.

**Dùng làm gì nếu được:** stage lớn (implementation của task nhiều file, final-review) có thể cho agent tự chia việc nhỏ. Nhưng việc tách task song song vẫn nên do plan và pipeline làm (16.1), vì pipeline kiểm được worktree, quyền, handoff và cost; subagent bên trong CLI thì pipeline không thấy. Chỉ bật cho stage nào sau khi bước 2–4 đạt.

### 16.3 Thứ tự

1. Kiểm 16.2 cùng lần chạy script §15.3 (cùng worktree tạm, tốn thêm ít quota).
2. Kiểm 16.1 bước 3 bằng test, bước 2 bằng code kiểm `allowedFiles`.
3. Chạy planning thật 16.1 bước 1, rồi bước 4 với `concurrencyLimit` = 2.
4. UI phụ thuộc trên màn duyệt (16.1 bước 5), làm chung với bước 7 của §14.
