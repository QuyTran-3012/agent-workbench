# Plan: rework ngắn và bỏ qua stage không cần trong pipeline AI Office

Trạng thái: **viết lại 2026-11-27 theo thảo luận, thêm phần chống rủi ro 2026-11-28; chưa duyệt, chưa giao việc.** Nối tiếp `ai-office-browser-qa-plan.md`.

## Vấn đề

Khi một stage sau `implementation` rớt (verification, browser-qa, final-review), pipeline quay về `implementation` rồi chạy lại **toàn bộ** các stage phía sau. Mỗi vòng rework tốn token cho cả những stage không liên quan đến phần code vừa sửa (verification tốn nhiều nhất, khoảng 327k token vào ở một lần chạy).

Hiện trạng trong `app/src/modules/ai-office/pipeline.ts` (đã đọc):

- `on_failure.goto` trong YAML chỉ được kiểm hợp lệ; khi chạy, quyết định `loop` luôn đi về `stages[0]`, rồi đi tiếp tuần tự.
- `loopOrFail` dùng chung ngân sách `MAX_FIX_CYCLES = 3` cho verification, browser-qa và final-review.
- Final review `Verdict: changes`: mọi mục `Owner: human` thì dừng chờ người; đã có 1 vòng review-fix (`MAX_REVIEW_FIX_CYCLES`) thì dừng; còn lại thì `loop`.
- Implementation chạy lại mà worktree không đổi thì task fail.
- Thứ tự hiện tại: `implementation → verification → security → browser-qa → git → final-review`; `git` đứng trước nên mỗi vòng rework có thể tạo thêm commit.
- `security` chưa có `on_failure`: ngoài phạm vi.

## Mục tiêu

Chỉ hai thay đổi:

1. **Sửa vị trí stage:** `git` xuống sau `final-review`.
2. **Sửa cơ chế rework:** sau khi sửa, chỉ chạy các stage cần cho phần code vừa đổi, dựa trên việc phân loại thay đổi; stage khác bỏ qua.

Không đổi quy tắc đậu/rớt, không đổi ngân sách vòng sửa, không thêm khóa YAML mới.

## Đã chốt (đề xuất, chờ duyệt)

### 1. Thứ tự stage

`implementation → verification → security → browser-qa → final-review → git → (deploy-approval) → deployment`. Reviewer thấy đủ bằng chứng trước khi quyết định; commit chỉ tạo khi review đã đậu.

### 2. Vòng rework ngắn

Mọi stage rớt vẫn quay về `implementation` (chỉ stage này sửa được code), kèm bug report như hiện nay. Sau đó không chạy lại toàn bộ: pipeline chạy vòng ngắn **Implement → Verify → Security → Final review**, mỗi stage chỉ xét **phần code vừa sửa** (diff của lần rework), không quét lại cả task. Stage nào bị bỏ qua theo mục 3. `git` chỉ chạy một lần, sau khi final-review approve.

### 3. Phân loại thay đổi để bỏ qua stage

Một thay đổi mang **nhiều cờ** cùng lúc (không phải một loại duy nhất):

| Cờ | Ý nghĩa | Stage cần chạy thêm |
|---|---|---|
| `docs` | chỉ docs, markdown, comment | không stage nào ngoài final-review |
| `code` | có file code (kể cả test) | verification |
| `ui` | có thể đổi thứ người dùng nhìn thấy | verification + browser-qa (nếu task đã tích "Chạy Browser QA") |
| `security` | auth, DB/migration, dependency, env | verification + security |

`final-review` luôn chạy lại, ở chế độ **delta**: nhận diff của lần rework, danh sách lỗi cũ và danh sách nơi gọi các hàm vừa đổi; xác nhận từng lỗi đã xử lý và quét phần mới. Diff rework lớn (trên 200 dòng hoặc trên 5 file) thì review đầy đủ thay vì delta.

**Hai nguồn xác định cờ, lấy hợp của cả hai:**

- **Tag do agent gắn:** mỗi mục lỗi trong báo cáo của final-review (và của verification, security) thêm dòng `Type: docs|code|ui|security`, cạnh `Owner:` đang có. Cho biết lần sửa tới nên đụng loại nào.
- **Diff thật do pipeline tính, không dùng AI:** sau khi implementation sửa xong, nhìn danh sách file đổi để gán cờ. Nếu tag nói `docs` mà diff có file `.ts` thì verification vẫn chạy.

**Tag chỉ được thêm stage, không bao giờ bớt.** Việc bỏ qua một stage chỉ dựa vào diff. Tag sai thì nhiều nhất là chạy dư, không làm lọt lỗi.

**Cờ `ui` không tính theo đuôi file** (file `.tsx` vừa có logic vừa render UI). Quy tắc, theo thứ tự rộng dần:

1. File `.tsx`, `.css`, file i18n, `page`, `layout` thì có cờ `ui`, kể cả khi bên trong chỉ là logic.
2. File khác (ví dụ `lib/format.ts`) mà có file `.tsx` import tới, trực tiếp hoặc gián tiếp, cũng có cờ `ui`. Import được đọc ngay trên worktree lúc rework (phân tích import của TypeScript, hoặc đồ thị của `vitest related`), không dựa vào `graphify-out/` vì graph có thể cũ. Không đọc được import của một file thì coi như có cờ `ui`.
3. Còn lại (module server, worker, script, migration không ai ở UI import) thì không có cờ `ui`.

**Cờ `security`, `docs` xác định theo đường dẫn** (ít nhập nhằng hơn `ui`). Mọi quy tắc đường dẫn gom vào **một file cấu hình** có test đi kèm. File không khớp quy tắc nào thì mặc định mang cờ `code` + `ui`.

**Nghi ngờ thì chạy:** tag thiếu, tag lạ hoặc không phân loại được thì coi như có cờ tương ứng và chạy stage đó. An toàn trước, tiết kiệm sau.

**Ngoại lệ:** stage vừa rớt thì chạy lại (rớt do browser-qa thì phải chạy lại browser-qa, nếu không không biết lỗi đã hết chưa), bất kể cờ.

### 4. Verification

- Chạy lệnh bằng script (test, typecheck); agent chỉ đọc kết quả và ghi `test-report.json`. Phần lớn token hiện nay đi vào việc agent tự chạy và đọc output.
- Khi đã chạy bằng script, test không tốn token, chỉ tốn thời gian. Vì vậy **mỗi vòng chạy full suite + typecheck**, và chỉ đưa cho agent phần output đã cắt gọn (test rớt, lỗi, stack). Agent vẫn được tự chạy thêm lệnh khi cần, không phải chạy lại từ đầu.
- Chỉ khi full suite quá chậm (đo ở O1) mới chuyển vòng rework sang test theo file đổi (`vitest related --run <files>`) + typecheck, và full suite chạy một lần trước khi final-review approve.
- Diff chỉ `docs` thì không chạy.

### 5. Chống bỏ qua nhầm

- **Hàm chọn stage riêng:** logic chọn stage nằm trong một hàm, ví dụ `planReworkStages(cờ, stageRớt, stages)`, đặt ở file mới. Hàm chỉ nhận dữ liệu vào và trả về danh sách stage, nên test được từng dòng của bảng ví dụ. `pipeline.ts` chỉ gọi hàm này.
- **Công tắc tắt:** biến môi trường `AI_OFFICE_SELECTIVE_RERUN` nhận `off` / `shadow` / `on`. `off` quay về cách cũ (chạy lại toàn bộ). Đây là biến môi trường, không phải khóa YAML.
- **Chế độ bóng (`shadow`) trước khi bật thật:** pipeline vẫn tính stage nào sẽ bỏ qua nhưng vẫn chạy đủ, rồi ghi log. Sau vài task thật, kiểm xem có stage nào bị tính là bỏ qua mà thực tế lại rớt không. Chỉ chuyển sang `on` khi log sạch.
- **Ghi lý do:** mỗi lần bỏ qua (hoặc sẽ bỏ qua, ở chế độ bóng), ghi một dòng vào audit hoặc timeline của task. Ví dụ: "bỏ qua browser-qa: diff chỉ có `server/x.ts`, không có file UI nào import". Trạng thái riêng trên canvas làm sau.
- **Reviewer đọc diff trên working tree:** vì `git` chuyển xuống sau final-review, reviewer đọc `git diff <base>` trên worktree, có tính cả file mới (`git add -N`).
- **Chạy dư thì chấp nhận:** chạy dư do lấy hợp hai nguồn hoặc do "nghi ngờ thì chạy" được đếm trong log; chỉ chỉnh quy tắc sau khi có số đo ở O1.

### 6. Giữ nguyên

Điều kiện dừng: hết 3 vòng sửa, hết vòng review-fix, mục `Owner: human`, implementation không đổi file. Đếm vòng sửa chung như hiện nay.

## Ví dụ

| Final review chê | Sau Implement chạy |
|---|---|
| Đặt tên biến sai, thiếu comment, sửa docs | Thẳng tới Final review |
| Thiếu xử lý lỗi trong hàm backend | Verify → Final review |
| Nút bị lệch, sai text trên UI | Verify → Browser QA → Final review |
| Thiếu kiểm quyền, đổi schema DB, thêm package | Verify → Security → Final review |
| Sửa `lib/format.ts` mà trang UI import | Verify → Browser QA → Final review |
| Browser QA rớt | Implement → Browser QA → Final review |
| Verify rớt | Implement → Verify rồi các stage sau chạy như lần đầu |

## Giao việc

| ID | Việc | Ai | File chính |
|---|---|---|---|
| T1 | Engine: file cấu hình quy tắc đường dẫn; tính cờ từ diff (docs, code, ui qua import đọc trên worktree, security); đọc tag `Type:` (chỉ thêm stage); hàm `planReworkStages` thay vì về `stages[0]`; công tắc `AI_OFFICE_SELECTIVE_RERUN` (off/shadow/on); ghi lý do bỏ qua vào audit; truyền diff cho stage; verification chạy full suite + typecheck bằng script, cắt gọn output cho agent; test các case trong bảng ví dụ | agy | `pipeline.ts`, `verification.ts`, file mới cho phân loại + cấu hình + test |
| T2 | Đổi thứ tự `final-review` trước `git` ở các workflow có cả hai; reviewer đọc `git diff <base>` trên worktree (kể cả file mới); test parser và thứ tự | agy | `ai-office/config/workflows/*.yaml`, `workflows.ts` + test |
| T3 | Prompt/báo cáo: thêm `Type:` vào mục lỗi của final-review, verification, security; chế độ review delta (diff rework + lỗi cũ + nơi gọi hàm đổi, diff lớn thì review đầy đủ); verification đọc output script đã cắt gọn | agy | chỗ dựng prompt trong `pipeline.ts`, `ai-office/config/rules/*` |
| O1 | Chạy chế độ `shadow` trên task thật có rework (lỗi docs, backend, UI), kiểm log bỏ qua; đo thời gian full suite và token trước/sau; bật `on` khi log sạch; cập nhật `docs/ai-office/flow-roles-skills-review.md` | Claude | docs |

T2 làm trước hoặc song song T1; T3 cần định dạng `Type:` do T1 chốt. Canvas không đổi (stage bị bỏ qua dùng trạng thái hiện có; nếu cần trạng thái riêng thì làm sau).

## Phần 1: engine (T1, T2)

- [x] File cấu hình quy tắc đường dẫn, có test; file không khớp thì mang cờ `code` + `ui`.
- [x] Hàm tính cờ từ danh sách file đổi: `docs`, `code`, `ui`, `security`; `ui` đọc import trên worktree, không đọc được thì có cờ.
- [x] Đọc tag `Type:` từ báo cáo; tag chỉ thêm stage, không bớt; tag thiếu/lạ thì coi như có cờ.
- [x] Hàm `planReworkStages` (file riêng): sau `implementation`, chỉ xếp các stage cần chạy (verification, security, browser-qa theo cờ, final-review luôn), stage rớt luôn chạy lại. `pipeline.ts` gọi hàm này khi `decision.kind === "loop"`.
- [x] Công tắc `AI_OFFICE_SELECTIVE_RERUN` (`off` / `shadow` / `on`); ghi lý do bỏ qua vào audit hoặc timeline.
- [x] `git` chỉ chạy sau final-review approve.
- [x] Đổi thứ tự `git` và `final-review` trong các workflow; reviewer đọc `git diff <base>` trên worktree, kể cả file mới.
- [x] Test cho từng dòng bảng ví dụ, cộng case nghi ngờ (tag lạ), case diff mâu thuẫn với tag, case file không khớp quy tắc, và ba chế độ của công tắc.

## Phần 2: prompt và verification (T3)

- [x] Thêm `Type:` vào định dạng mục lỗi của final-review, verification, security (cạnh `File/Problem/Fix/Owner`).
- [x] Final-review lần 2 trở đi: nhận diff rework + lỗi cũ + nơi gọi hàm đổi, trả lời từng lỗi đã xử lý hay chưa; diff trên 200 dòng hoặc trên 5 file thì review đầy đủ.
- [x] Verification: full suite + typecheck chạy bằng script mỗi vòng; agent đọc output đã cắt gọn (test rớt, lỗi, stack) và được chạy thêm lệnh khi cần.

## Phần 3: kiểm chứng (O1)

- [ ] Bật `shadow`, chạy task thật, final-review chê một lỗi docs: log ghi "sẽ đi thẳng tới final-review".
- [ ] Task thật, chê lỗi backend: log ghi Verify → Final review, không Browser QA.
- [ ] Task thật, chê lỗi UI: log ghi thêm Browser QA.
- [ ] Kiểm log: không có stage nào bị tính là bỏ qua mà thực tế lại rớt. Có thì sửa quy tắc trước khi bật `on`.
- [ ] Đo thời gian full suite; quá chậm thì chuyển vòng rework sang `vitest related` (mục 4).
- [ ] Bật `on`, so token một vòng rework trước và sau.

## Câu hỏi mở

- Reviewer hiện có đọc commit của stage `git` không? Hướng đã chọn là đọc `git diff <base>` trên worktree (mục 5); T2 kiểm prompt hiện tại trước khi đổi.
- Full suite (`npm test`) chạy mất bao lâu trong worktree? Quyết định có giữ full suite mỗi vòng hay không (mục 4).
- Báo cáo của security hiện có định dạng cố định không (như `test-report.json` của verification)? T1/T3 cần xác định chỗ ghi `Type:`.
- Rework sửa UI mà Browser QA trước đó đã chạy: mặc định chạy lại (đã tính vào cờ `ui`); nếu thấy tốn thì đổi.

## Sơ đồ luồng

```mermaid
flowchart TD
  IMPL[Implementation] --> VER[Verification]
  VER -->|đậu| SEC[Security]
  VER -->|rớt| RW{Còn vòng sửa?}
  SEC --> BQA[Browser QA]
  BQA -->|đậu hoặc skipped| REV[Final review]
  BQA -->|rớt| RW
  REV -->|approve| GIT[Git] --> REL[Push / Deployment]
  REV -->|changes| RW
  REV -->|Owner human hoặc hết vòng review-fix| HUM[Cần người]
  RW -->|còn| IMPL
  RW -->|hết 3 vòng| FAIL[Failed]
  IMPL -->|không đổi file| FAIL
```

Sau `RW → IMPL`, pipeline tính cờ từ diff và tag, rồi chỉ chạy stage cần (xem mục 3).

## Theo dõi

| ID | Trạng thái | Ngày | Ghi chú |
|---|---|---|---|
| T1 | xong | 2026-11-28 | agy hydrogen-high. Lệch plan: tag `Type:` thiếu thì chỉ diff quyết định (tag lạ vẫn coi như đủ cờ). Orchestrator thêm: stage đã chạy nhưng bỏ lỡ thay đổi của vòng sửa trước vẫn chạy lại. Script full suite cho verification chuyển sang T3. Mặc định `shadow`. |
| T2 | xong | 2026-11-28 | agy hydrogen-high; `git` sau `final-review` ở 7 workflow. |
| T3 | xong | 2026-11-28 | agy hydrogen-high. Review delta và `call-sites.md` chỉ chạy ở mode `on`; verification chạy `verificationScripts` (15 phút/script) trước agent, ghi `verification-output.md` đã cắt gọn. Orchestrator gộp `findNpmCli` trùng ở `worktree-setup.ts`. |
| O1 | chưa | | |
