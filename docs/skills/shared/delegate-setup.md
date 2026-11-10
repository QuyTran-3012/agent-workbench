# delegate-setup

Nguồn: [amElnagdy/delegate-skills](https://github.com/amElnagdy/delegate-skills) (MIT), commit `3aa72d6` (2026-10-14).

**Làm gì:** thiết lập **lane**: loại việc nào giao cho agent CLI nào, với model và mức effort nào. Ví dụ: `ui` → `agy`, `tests` → `codex`. Skill này chỉ soạn bảng lane, không giao việc. Việc giao do [agy-delegate](agy-delegate.md) / [codex-delegate](codex-delegate.md) làm, theo bảng lane này.

**Khi nào dùng:** "thiết lập lane", "việc UI giao cho agy, test giao cho codex", đổi model cho một loại việc.

**Cách hoạt động:**
1. Tự tìm các CLI có trên máy (agy, codex…).
2. Đề xuất 3–5 lane, hiện bảng và JSON đầy đủ.
3. Hỏi phạm vi: chỉ repo này hay mọi dự án.
4. Chỉ ghi file khi bạn nói "yes". Không tự bịa tên model, không sửa `CLAUDE.md`/`AGENTS.md`.

**File cấu hình:**
- Riêng repo này: `.delegate/config.json`. Commit file này để máy khác dùng cùng bảng lane.
- Mọi dự án trên máy: `~/.config/delegate-skills/config.json`.
- Lane của repo phải được duyệt trên mỗi máy mới chạy được: dấu duyệt lưu trong `.git/`, không đi theo repo. Lane lấy từ repo mà chưa duyệt sẽ hiện là **untrusted**.

**Ví dụ:** "thiết lập lane cho repo này".
