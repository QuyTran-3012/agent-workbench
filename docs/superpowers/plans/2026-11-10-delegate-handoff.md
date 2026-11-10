# delegate-handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm cách giao việc `ide` vào `delegate-plan` và skill nhỏ `delegate-handoff` in ra prompt để người dùng dán sang IDE của Claude, Codex hoặc Antigravity.

**Architecture:** Chỉ có file Markdown (skill, template, tài liệu, rule). `delegate-plan` vẫn lập plan; plan có thêm cột **Giao qua**. Task `cli` chạy như cũ. Task `ide` thì người lập plan gọi `delegate-handoff <agent> <Tn>` để in prompt; agent bên kia tự ghi `Tn.report.md`.

**Tech Stack:** Markdown, skill Claude Code/Codex/Antigravity (`.claude/skills/`, có symlink `.agents/skills`), git.

**Spec:** `docs/superpowers/specs/2026-11-10-delegate-handoff-design.md`

## Global Constraints

- Rule file (`SKILL.md`, `AGENTS.md`, `CLAUDE.md`) viết tiếng Anh. Tài liệu `docs/skills/**` và nội dung `plan.md` viết tiếng Việt. Prompt in ra viết tiếng Việt, đúng mẫu ở mục 5 của spec.
- Tên file/thư mục tiếng Anh, kebab-case.
- Giữ nguyên `codex-delegate`, `agy-delegate` cùng script của chúng, `.delegate/config.json` và hai job cũ trong `.delegate/tasks/`.
- Trạng thái: `pending` → `running` → `review` → `done`, cộng `blocked`. Chỉ người lập plan sửa `plan.md`.
- Agent nhận việc không `git add` / `git commit`. Trong `.delegate/` agent chỉ được ghi đúng `.delegate/tasks/<job>/<Tn>.report.md`, và chỉ với task `ide`.
- Subagent: chỉ khi các phần độc lập (không sửa chung file, không cần kết quả của nhau), tối đa 3 cùng lúc, chỉ sửa file brief cho phép, agent chính gộp thành một báo cáo.
- Repo không có test cho skill. "Test" ở plan này là lệnh `grep` có kết quả mong đợi, cộng một lần chạy thử ở Task 4.
- Mỗi task một commit, kết thúc message bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Không push.

## Review Focus

Spec không nói gì về các tình huống dưới đây. Mỗi dòng ghi luôn cách xử lý mong muốn; Task 2 viết cách xử lý vào `SKILL.md`, Task 4 chạy thử từng trường hợp.

1. Tên agent gõ vào khác cột Agent của task (vd. `delegate-handoff agy T2` cho task giao Codex): dừng, nói rõ hai tên, không in prompt.
2. Task có Giao qua = `cli`: không in prompt, bảo dùng `codex-delegate` / `agy-delegate`.
3. Plan chưa duyệt (dòng "Trạng thái plan" không bắt đầu bằng `đã duyệt`): dừng, nhắc duyệt trước.
4. Task phụ thuộc chưa `done`: báo task nào chưa xong, hỏi có giao luôn không.
5. Giao lại task đã có `Tn.report.md`: nhắc chép ghi chú review sang "Nhật ký review" trước, rồi mới in prompt và đưa về `running`.

---

### Task 1: `delegate-plan` có thêm cách giao `ide`

**Files:**
- Modify: `.claude/skills/delegate-plan/SKILL.md` (frontmatter `description`, dòng 25-39 "The shared workspace", dòng 47 đường dẫn convention, Phase 1 bước 4, Phase 3)
- Modify: `.claude/skills/delegate-plan/assets/plan-template.md` (bảng giao việc)
- Modify: `.claude/skills/delegate-plan/assets/brief-template.md`
- Modify: `.delegate/model-conventions.md` (mục 1, dòng "Claude (phiên đang chạy)")
- Modify: `docs/skills/shared/delegate-plan.md`

**Interfaces:**
- Produces: cột `Giao qua` trong bảng giao việc, đặt ngay sau cột `Model / effort`, giá trị `cli` hoặc `ide`. Giá trị cột Agent dùng đúng một trong ba chữ `Claude`, `Codex`, `Antigravity`. Task 2 đọc hai cột này.

- [ ] **Step 1: Chạy lệnh kiểm tra, thấy fail**

```bash
grep -c "quy-uoc-model" .claude/skills/delegate-plan/SKILL.md      # mong đợi sau sửa: 0
grep -c "Giao qua" .claude/skills/delegate-plan/assets/plan-template.md   # mong đợi sau sửa: >=1
grep -c "delegate-handoff" .claude/skills/delegate-plan/SKILL.md   # mong đợi sau sửa: >=2
grep -c "subagent" .claude/skills/delegate-plan/assets/brief-template.md  # mong đợi sau sửa: >=1
```
Expected bây giờ: lần lượt `1`, `0`, `0`, `0`.

- [ ] **Step 2: Sửa `plan-template.md`**

Thêm cột `Giao qua` sau `Model / effort`, dòng mẫu ghi `cli`. Ngay dưới câu "Agent và model là đề xuất…" thêm một câu: Giao qua `cli` = chạy bằng `codex-delegate` / `agy-delegate`; `ide` = người lập plan gọi `delegate-handoff`, người dùng dán prompt sang IDE. Task giao Claude luôn là `ide`.

- [ ] **Step 3: Sửa `brief-template.md`**

- Trong `<action_safety>`, thay câu "Do not edit anything under .delegate/." bằng: không sửa gì trong `.delegate/`, trừ đúng file báo cáo mà prompt giao việc chỉ định (chỉ có ở task `ide`).
- Thêm khối `<subagents>` sau `<action_safety>`, ghi rule subagent trong Global Constraints.
- Trong `<structured_output_contract>`, thêm một dòng: task `ide` thì ghi báo cáo vào file prompt chỉ định, dòng đầu là `Trạng thái: xong` hoặc `Trạng thái: blocked — <lý do>`; task `cli` thì kết thúc câu trả lời bằng báo cáo như cũ.

- [ ] **Step 4: Sửa `SKILL.md`**

- `description`: thêm ý người lập plan có thể là Claude hoặc Codex, task có thể giao qua CLI hoặc IDE (`delegate-handoff`). Giữ câu DO NOT USE.
- "The shared workspace": dòng `T1.report.md` thành "the implementer's report plus your review notes; for `ide` tasks the implementer writes it". Viết lại đoạn dòng 37-39: task `cli` thì người lập plan ghi báo cáo từ `finalMessage` (giữ lý do cũ); task `ide` thì agent nhận việc tự ghi, vì không có relay.
- Dòng 47: `.delegate/quy-uoc-model.md` → `.delegate/model-conventions.md`.
- Phase 1 bước 4: thêm câu về roles: planner là Claude hoặc Codex; agent nhận việc là Codex/Antigravity (`cli` hoặc `ide`) hoặc Claude (chỉ `ide`); Antigravity không lập plan. Đề xuất `cli` cho Codex/Antigravity, người dùng đổi được lúc duyệt.
- Phase 2: người dùng duyệt cả cột Giao qua.
- Phase 3: mở đầu bằng "Task `cli`: các bước 0-6 như hiện nay". Thêm mục "Task `ide`": (a) commit thư mục job như bước 1; (b) gọi `delegate-handoff <agent> <Tn>`, skill in prompt và đổi trạng thái sang `running`; (c) khi người dùng báo xong hoặc thấy `Tn.report.md`, đọc báo cáo, đổi sang `review`, kiểm lại như bước 3 (chạy lại lệnh kiểm tra, đọc diff, so file đã sửa với danh sách brief cho phép); (d) file ngoài phạm vi: báo người dùng tên file, rồi `git checkout -- <file>`; (e) commit như bước 4; `blocked` thì xử lý như "Stop and ask".

- [ ] **Step 5: Sửa `.delegate/model-conventions.md`**

Dòng "Claude (phiên đang chạy): không giao ra ngoài." đổi thành: Claude lập plan, chốt thiết kế, review, commit; khi Codex lập plan thì Claude cũng nhận được task `ide`.

- [ ] **Step 6: Sửa `docs/skills/shared/delegate-plan.md`**

Bảng "Ai ghi": dòng `T1.report.md` ghi "Claude (task `cli`) / agent nhận việc (task `ide`)". Thêm một đoạn "Hai cách giao" (`cli`, `ide` + link `delegate-handoff.md`). Sửa quy trình bước 3 cho hai cách giao.

- [ ] **Step 7: Chạy lại lệnh ở Step 1**

Expected: `0`, `>=1`, `>=2`, `>=1`. Thêm: `grep -n "Giao qua" .claude/skills/delegate-plan/SKILL.md docs/skills/shared/delegate-plan.md` có kết quả.

- [ ] **Step 8: Commit**

```bash
git add .claude/skills/delegate-plan .delegate/model-conventions.md docs/skills/shared/delegate-plan.md
git commit -m "feat(delegate-plan): add ide delivery and fix model-conventions path"
```

### Task 2: skill `delegate-handoff`

**Files:**
- Create: `.claude/skills/delegate-handoff/SKILL.md`
- Create: `.claude/skills/delegate-handoff/assets/prompt-template.md`
- Create: `docs/skills/shared/delegate-handoff.md`
- Modify: `docs/skills/README.md` (danh sách skill trong repo, sau dòng `delegate-plan`)
- Modify: `AGENTS.md` (danh sách skill dùng chung trong ngoặc, mục "What this repo is" ý 3)

**Interfaces:**
- Consumes: cột `Agent`, `Model / effort`, `Giao qua`, `Phụ thuộc`, `Trạng thái` của `plan.md` (Task 1); dòng `- Trạng thái plan:`.
- Produces: lệnh `delegate-handoff <agent> <Tn> [job]`. `agent` ∈ `claude` | `codex` | `agy` (`antigravity` cũng được, coi như `agy`); `job` là tên thư mục trong `.delegate/tasks/`, có thể bỏ trống.

- [ ] **Step 1: Chạy lệnh kiểm tra, thấy fail**

```bash
test -f .claude/skills/delegate-handoff/SKILL.md && echo ok        # mong đợi sau sửa: ok
grep -c "delegate-handoff" docs/skills/README.md AGENTS.md         # mong đợi sau sửa: mỗi file >=1
```
Expected bây giờ: không in `ok`; số đếm `0`.

- [ ] **Step 2: Tạo `assets/prompt-template.md`**

Chép nguyên khối prompt ở mục 5 của spec, giữ các chỗ trống: `<Claude Code | Codex | Antigravity>`, `<model>`, `<effort>`, `<Tn>`, `<job>`. Thêm một dòng ghi chú ngoài khối: model/effort lấy nguyên chữ ở cột `Model / effort`; cột chỉ có model thì bỏ phần ", effort <effort>".

- [ ] **Step 3: Tạo `SKILL.md`**

Frontmatter: `name: delegate-handoff`, `description` theo kiểu `delegate-quota` (làm gì; khi nào dùng, kèm cụm tiếng Việt như "giao task qua IDE", "in prompt cho codex T2", "handoff T3 cho agy"; DO NOT USE để lập plan (`delegate-plan`) hoặc giao qua CLI (`codex-delegate` / `agy-delegate`)), `license: MIT`, `compatibility: Requires git.`

Thân bài, tiếng Anh, gồm các bước:
1. **Tìm job.** Có `job` thì dùng `.delegate/tasks/<job>/`. Không có thì lấy các thư mục có `plan.md` chứa dòng task `<Tn>` với Giao qua = `ide`; đúng một thì dùng, không có hoặc nhiều hơn một thì liệt kê ra và hỏi.
2. **Kiểm tra trước khi in** (Review Focus 1-5): plan đã duyệt; Agent khớp; Giao qua = `ide`; có `<Tn>.brief.md`; phụ thuộc đều `done`. Đã có `<Tn>.report.md` thì nhắc chép ghi chú review sang "Nhật ký review" trước. Task đang `done` thì hỏi trước khi giao lại. Mỗi lần dừng phải nói lý do và việc người dùng cần làm.
3. **Thư mục job sạch.** Còn thay đổi chưa commit trong thư mục job thì commit trước, như Phase 3 bước 1 của `delegate-plan`, để diff sau này chỉ có việc của agent.
4. **In prompt** điền từ template, nằm trong một khối code, ngoài ra không tạo file nào. Tên trong ngoặc vuông: `claude` → Claude Code, `codex` → Codex, `agy` → Antigravity.
5. **Đổi trạng thái** của task trong `plan.md` thành `running`, chỉ sửa ô đó.
6. Sau khi in, nói một dòng: dán prompt vào IDE nào; xong thì báo lại để kiểm theo Phase 3 (`ide`) của `delegate-plan`.

Ghi rõ: skill chạy trong phiên của người lập plan (Claude hoặc Codex), không chạy trong phiên agent nhận việc.

- [ ] **Step 4: Tạo `docs/skills/shared/delegate-handoff.md`**

Tiếng Việt, theo khung của `delegate-plan.md`: Nguồn, Làm gì, Khi nào dùng, Cách gọi (`delegate-handoff codex T2`), output là prompt in trong chat để copy, 5 trường hợp skill dừng lại, link spec.

- [ ] **Step 5: Thêm vào danh sách**

- `docs/skills/README.md`: thêm `- [delegate-handoff](shared/delegate-handoff.md): in prompt giao một task qua IDE cho Claude, Codex hoặc Antigravity` sau dòng `delegate-plan`.
- `AGENTS.md`: thêm `delegate-handoff` vào danh sách skill trong ngoặc, sau `delegate-plan`.

- [ ] **Step 6: Chạy lại lệnh ở Step 1**

Expected: `ok`; mỗi file `>=1`. Thêm: `ls .agents/skills/delegate-handoff/SKILL.md` thấy file qua symlink.

- [ ] **Step 7: Commit**

```bash
git add .claude/skills/delegate-handoff docs/skills/shared/delegate-handoff.md docs/skills/README.md AGENTS.md
git commit -m "feat(skills): add delegate-handoff for ide delivery"
```

### Task 3: rule chung cho agent nhận việc

**Files:**
- Modify: `AGENTS.md` (mục "Delegated tasks")
- Modify: `CLAUDE.md` (mục "Delegation")

- [ ] **Step 1: Chạy lệnh kiểm tra, thấy fail**

```bash
grep -n "report.md" AGENTS.md                 # mong đợi sau sửa: có dòng cho phép ghi Tn.report.md
grep -n "max 3 at once" CLAUDE.md AGENTS.md   # mong đợi sau sửa: chỉ có trong AGENTS.md
```

- [ ] **Step 2: Sửa `AGENTS.md` "Delegated tasks"**

- Câu "Don't edit anything under `.delegate/`…" thêm ngoại lệ: khi prompt giao việc chỉ định file báo cáo (`.delegate/tasks/<job>/Tn.report.md`), ghi đúng file đó, không file nào khác; vẫn không `git add` / `git commit`.
- Câu "End your reply with the report…": thêm "or write it to the report file the prompt names".
- Thêm một gạch đầu dòng về subagent theo Global Constraints, áp dụng cho mọi agent.

- [ ] **Step 3: Sửa `CLAUDE.md` "Delegation"**

Câu về subagent song song (max 3) rút còn: dùng `superpowers:dispatching-parallel-agents`, giới hạn theo `AGENTS.md`. Giữ nguyên dòng chọn model haiku/sonnet/opus và dòng Antigravity/Codex.

- [ ] **Step 4: Chạy lại lệnh ở Step 1**

Expected: `AGENTS.md` có dòng nhắc `report.md`; `max 3` chỉ còn trong `AGENTS.md`.

- [ ] **Step 5: Commit**

```bash
git add AGENTS.md CLAUDE.md
git commit -m "docs(agents): let ide delegates write their report, share subagent rule"
```

### Task 4: chạy thử từ đầu đến cuối

**Files:**
- Tạm thời: `.delegate/tasks/2026-11-10-handoff-dry-run/` (`plan.md`, `T1.brief.md`, `T2.brief.md`). Không commit, xóa khi xong.
- Modify: `memory.md` (gốc), chỉ khi có bài học dùng lại được.

- [ ] **Step 1: Tạo job thử**

Dùng `plan-template.md` đã sửa: plan "đã duyệt"; T1 Codex `ide` `pending`, phụ thuộc `–`; T2 Codex `cli` `pending`, phụ thuộc T1. Brief T1 nhỏ, chỉ được sửa một file nháp trong thư mục job thử.

- [ ] **Step 2: Đường đúng**

Gọi `delegate-handoff codex T1 2026-11-10-handoff-dry-run`. Expected: một khối code đúng mẫu ở spec mục 5, ghi đúng đường dẫn brief và report, dòng đầu ghi Codex cùng model/effort của T1; ô trạng thái T1 thành `running`; không có file mới nào ngoài `plan.md` bị sửa (`git status`).

- [ ] **Step 3: Năm trường hợp trong Review Focus**

Mỗi trường hợp chạy một lệnh, expected là dừng lại và không in prompt (trừ trường hợp 4 và 5, có hỏi lại):
1. `delegate-handoff agy T1 …` → báo lệch agent.
2. `delegate-handoff codex T2 …` → báo task `cli`.
3. Sửa dòng trạng thái plan thành `chờ duyệt`, gọi lại T1 → báo chưa duyệt. Sửa lại như cũ.
4. Đổi T2 sang `ide`, gọi `codex T2` → báo T1 chưa `done`, hỏi.
5. Tạo `T1.report.md` giả, gọi lại `codex T1` → nhắc chép ghi chú review.

- [ ] **Step 4: Báo cáo do agent ghi**

Dán prompt của Step 2 vào một phiên Codex (người dùng làm bên IDE, hoặc chạy `codex exec` với prompt đó). Expected: chỉ file nháp và `T1.report.md` thay đổi, dòng đầu báo cáo là `Trạng thái: xong`, không có commit mới.

- [ ] **Step 5: Dọn và ghi bài học**

Xóa `.delegate/tasks/2026-11-10-handoff-dry-run/` (thư mục chưa từng commit, xóa xong `git status` sạch). Có bài học dùng lại được thì thêm `## 2026-11-10: delegate-handoff` vào `memory.md` gốc rồi commit:

```bash
git add memory.md
git commit -m "docs(memory): delegate-handoff dry-run lessons"
```
