# Thiết kế: skill `delegate-handoff` (giao việc qua IDE bằng prompt copy)

- Ngày: 2026-11-10
- Trạng thái: **bản nháp, đang brainstorm**. Đã chốt cách làm A và phần 1/3 của thiết kế (chưa duyệt). Chưa viết code hay skill nào.
- Quy trình: `superpowers:brainstorming` (loại architectural) → spec duyệt → `superpowers:writing-plans` → thực hiện.

## Cách tiếp tục trên máy khác

Mở Claude Code ở gốc repo, dán:

> Đọc `docs/superpowers/specs/2026-11-10-delegate-handoff-design.md` và tiếp tục brainstorm skill delegate-handoff từ mục "Việc còn lại": duyệt phần 1, rồi trình bày phần 2 và 3.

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

## 4. Thiết kế phần 1/3: file và luồng (đã trình bày, chờ duyệt)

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

## 5. Việc còn lại

1. Người dùng duyệt phần 1 (hoặc sửa).
2. Phần 2: định dạng prompt cho từng agent. Ý đã có: dòng đầu cho người dùng (agent, model, effort); dặn agent đọc `AGENTS.md` (Codex, Antigravity không đọc `CLAUDE.md`) và `memory.md` liên quan; trỏ tới file brief thay vì chép đề bài; đoạn subagent; đường dẫn file báo cáo. Cần quyết: prompt chép nguyên brief hay chỉ trỏ đường dẫn.
3. Phần 3: báo cáo và xử lý lỗi. Cần quyết: với `ide`, ai ghi báo cáo (dự kiến agent tự ghi `Tn.report.md`), trạng thái trong `plan.md` (dự kiến dùng lại `running` → `review` → `done`, `blocked`), làm gì khi agent làm sai phạm vi hoặc báo `blocked`, người lập plan kiểm lại thế nào.
4. Viết spec chính thức vào file này (bỏ chữ "bản nháp"), tự rà, người dùng duyệt.
5. Gọi `superpowers:writing-plans`.
