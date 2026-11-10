# Thiết kế: skill `delegate-handoff` (giao việc qua IDE bằng prompt copy)

- Ngày: 2026-11-10
- Trạng thái: **spec đầy đủ, chờ người dùng duyệt**. Đã chốt cách A, phần 1/3 và các quyết định cho phần 2, 3 (2026-11-10). Chưa viết code hay skill nào.
- Quy trình: `superpowers:brainstorming` (loại architectural) → spec duyệt → `superpowers:writing-plans` → thực hiện.

## Cách tiếp tục trên máy khác

Mở Claude Code ở gốc repo, dán:

> Đọc `docs/superpowers/specs/2026-11-10-delegate-handoff-design.md`; nếu spec đã duyệt thì gọi `superpowers:writing-plans` cho skill delegate-handoff.

## 1. Mục tiêu

Người dùng làm việc với 3 agent trong IDE: Claude, Codex, Antigravity. Lập plan xong, người dùng gọi skill kèm tên agent và mã task (vd. `delegate-handoff codex T2`). Skill in ra một prompt để copy sang IDE của agent đó. Ba agent dùng một thư mục chung để nhận việc và báo cáo.

Thành công khi: plan xong là có prompt dán được ngay; agent nhận việc làm đúng phạm vi và để báo cáo trong thư mục chung; người lập plan đọc báo cáo là biết bước tiếp, không cần lịch sử chat.

## 2. Đã chốt với người dùng

| Agent | Lập plan | Thực thi | Báo cáo |
|---|---|---|---|
| Claude | ✓ | ✓ | ✓ |
| Codex | ✓ | ✓ | ✓ |
| Antigravity | ✗ | ✓ | ✓ |

- Giữ nguyên giao việc qua CLI hiện có (`delegate-plan` → `codex-delegate` / `agy-delegate`).
- Chọn **cách A**: thêm cách giao thứ hai (`ide`) vào `delegate-plan`, cộng một skill nhỏ `delegate-handoff` chỉ tạo prompt. Đã bỏ: cách B (skill riêng tự lập plan, trùng phần chấm độ khó/chọn model) và cách C (thêm `--print-prompt` vào script CLI, không có chỗ cho Claude nhận việc).
- Cả 3 agent đều có subagent. Prompt cho cả 3 cho phép chạy song song bằng subagent khi các phần độc lập (không sửa chung file, không phụ thuộc kết quả nhau), tối đa 3 cùng lúc, subagent chỉ sửa file brief cho phép, agent chính gộp lại thành **một** báo cáo.
- Chia task, chấm độ khó L1–L4 và chọn lane/model vẫn do bước lập plan của `delegate-plan` làm. Vì trong IDE người dùng tự chọn model, dòng đầu prompt ghi "Chọn model X, effort Y" cho người dùng đọc.

## 3. Sự thật đã kiểm

- Codex CLI 0.167.0 tìm skill ở `.agents/skills` (thấy trong binary, cùng `codex-home-skills`, `user-agent-skills`). `.agents/skills` là symlink tới `.claude/skills/`, nên cả 3 agent dùng chung skill mới.
- Repo đã có thư mục chung `.delegate/tasks/YYYY-MM-DD-<slug>/` (`plan.md`, `Tn.brief.md`, `Tn.report.md`, `runs/` git-ignore), dùng cho 2 job cũ. Dùng lại, không tạo thư mục mới.
- Hiện brief không ghi model (CLI nhận `--model`). `AGENTS.md` mục "Delegated tasks" cấm agent nhận việc sửa bất cứ gì trong `.delegate/`, nên phải nới đúng một file báo cáo.
- Lỗi phát hiện: `delegate-plan/SKILL.md` trỏ tới `.delegate/quy-uoc-model.md`, file thật là `.delegate/model-conventions.md`. Sửa cùng đợt này.

## 4. Thiết kế phần 1/3: file và luồng (đã duyệt)

Luồng:

```
Claude hoặc Codex lập plan (delegate-plan)
  → plan.md + T1.brief.md, T2.brief.md…   ← người dùng duyệt agent, model, cách giao
  → task "cli": chạy như hiện nay (codex-delegate / agy-delegate)
  → task "ide": gọi  delegate-handoff <agent> <task>
                 → in prompt, người dùng copy sang IDE của agent đó
                 → agent làm, tự ghi Tn.report.md vào thư mục job
  → người lập plan đọc báo cáo, kiểm lại, commit, cập nhật plan.md
```

File mới:

| File | Nội dung |
|---|---|
| `.claude/skills/delegate-handoff/SKILL.md` | Nhận agent (`claude` / `codex` / `agy`) và mã task; đọc `plan.md` và brief; in prompt trong một khối code; đổi trạng thái task thành `running` |
| `.claude/skills/delegate-handoff/assets/prompt-template.md` | Mẫu prompt (phần 2) |
| `docs/skills/shared/delegate-handoff.md` | Tài liệu tiếng Việt, thêm dòng vào `docs/skills/README.md` |

File sửa:

| File | Sửa gì |
|---|---|
| `delegate-plan/SKILL.md` | Codex cũng được làm người lập plan; thêm Claude vào agent nhận việc (chỉ `ide`); Antigravity chỉ nhận việc; Phase 3 chia `cli` (như cũ) và `ide` (nhắc gọi `delegate-handoff`); sửa đường dẫn `model-conventions.md` |
| `delegate-plan/assets/plan-template.md` | Bảng giao việc thêm cột **Giao qua** (`cli` / `ide`) |
| `delegate-plan/assets/brief-template.md` | Thêm đoạn subagent; phần báo cáo theo cách giao (phần 3) |
| `AGENTS.md` (Delegated tasks) | Cho agent nhận việc ghi đúng một file `Tn.report.md` của mình khi prompt yêu cầu; thêm rule subagent chung |
| `CLAUDE.md` (Delegation) | Bỏ phần đã chuyển lên `AGENTS.md`, giữ phần chọn model haiku/sonnet/opus riêng của Claude |
| `docs/skills/shared/delegate-plan.md` | Cập nhật theo |

Giữ nguyên: `codex-delegate`, `agy-delegate` và script, `.delegate/config.json`, hai job cũ.

Mặc định cột "Giao qua": task cho Claude luôn `ide` (không có CLI gọi Claude); task cho Codex/agy đề xuất `cli`, người dùng đổi khi duyệt.

## 5. Thiết kế phần 2/3: prompt

Prompt **chỉ trỏ đường dẫn** tới brief, không chép nội dung: brief có một bản duy nhất, sửa một chỗ là đủ, prompt ngắn. Cả 3 agent đều đọc được file trong repo.

`assets/prompt-template.md` dùng chung cho 3 agent, chỉ khác dòng đầu. `<...>` do skill điền từ `plan.md`:

```
[Cho người dùng: dán vào <Claude Code | Codex | Antigravity>. Chọn model <model>, effort <effort>.]

Bạn nhận task <Tn> của job .delegate/tasks/<job>/.

1. Đọc AGENTS.md ở gốc repo và memory.md áp dụng (của thư mục dự án nếu task nằm trong dự án, không thì memory.md gốc).
2. Đọc .delegate/tasks/<job>/<Tn>.brief.md. Brief là toàn bộ việc của bạn; chỉ sửa các file brief cho phép.
3. Phần nào độc lập (không sửa chung file, không cần kết quả của nhau) thì được chạy song song bằng subagent, tối đa 3 cùng lúc. Subagent cũng chỉ sửa file brief cho phép. Bạn gộp kết quả thành một báo cáo.
4. Không git add, không git commit. Trong .delegate/ chỉ được ghi đúng một file: .delegate/tasks/<job>/<Tn>.report.md.
5. Xong (hoặc kẹt) thì ghi báo cáo theo mẫu trong brief vào file đó, dòng đầu là "Trạng thái: xong" hoặc "Trạng thái: blocked — <lý do>".
```

- Dòng đầu nằm trong ngoặc vuông để người dùng đọc; agent bỏ qua cũng không sao.
- Bước 1 cần vì Codex và Antigravity không đọc `CLAUDE.md`.
- Skill in prompt ra chat trong một khối code để copy một lần, không tạo file prompt. Đã cân nhắc cách tag thẳng file brief bằng `@` rồi bỏ (2026-11-10): brief phải gánh thêm các dặn dò, và dán prompt thì IDE nào cũng làm được.

## 6. Thiết kế phần 3/3: báo cáo và xử lý lỗi

- **Ai ghi báo cáo:** với `ide`, agent nhận việc tự ghi `Tn.report.md` (với `cli` giữ như cũ: người lập plan lưu báo cáo từ output). Người lập plan ghi thêm ghi chú review vào cuối file đó.
- **Trạng thái trong `plan.md`:** dùng lại `pending` → `running` → `review` → `done`, cộng `blocked`. Chỉ người lập plan sửa `plan.md`:
  - `delegate-handoff` đổi task sang `running` khi in prompt.
  - Người dùng báo agent đã xong (hoặc người lập plan thấy `Tn.report.md` xuất hiện) → đọc báo cáo, đổi sang `review`.
  - Kiểm xong và commit → `done`, ghi hash commit.
- **Người lập plan kiểm lại thế nào:** như luồng `cli` hiện nay: xem `git diff`, so file đã sửa với danh sách file brief cho phép, chạy lệnh kiểm tra trong `plan.md`, rồi commit mỗi task một commit.
- **Agent sửa vượt phạm vi:** revert các file nằm ngoài danh sách cho phép (`git checkout -- <file>`, sau khi nói cho người dùng biết file nào), giữ phần đúng. Nếu phần đúng không dùng được khi thiếu phần bị revert, sửa brief cho rõ rồi giao lại.
- **Agent báo `blocked`:** đánh dấu `blocked` trong `plan.md`, nêu lý do cho người dùng. Lỗi do brief thì sửa brief và gọi lại `delegate-handoff`; lỗi do plan thì dừng và hỏi người dùng, như quy tắc "Stop and ask" hiện có của `delegate-plan`.
- **Giao lại:** gọi lại `delegate-handoff <agent> <Tn>` sẽ in prompt mới và đưa trạng thái về `running`. Báo cáo cũ bị ghi đè; người lập plan chép ghi chú review cũ sang "Nhật ký review" của `plan.md` trước khi giao lại.

## 7. Bước tiếp

Người dùng duyệt spec này → gọi `superpowers:writing-plans`.
