# incremental-implementation

**Làm gì:** làm từng lát mỏng, mỗi lát chạy được và kiểm được, thay vì viết một cục code lớn rồi mới thử.

**Khi nào dùng:** tính năng chạm nhiều file, nhận task kế tiếp từ plan, rollout sau feature flag, hoặc task có cảm giác quá lớn.

**Cách hoạt động:**
- Vòng lặp mỗi lát: làm phần nhỏ nhất đủ dùng, chạy test, kiểm lại, commit, sang lát tiếp theo.
- Cách cắt lát: theo chiều dọc (ưu tiên), theo hợp đồng giao diện trước, hoặc theo rủi ro trước.
- Quy tắc: đơn giản trước, đúng phạm vi, một việc một lúc, luôn biên dịch được, dùng feature flag cho tính năng dở dang, mặc định an toàn, dễ rollback.
- Có checklist cho từng lát và mục làm việc với agent.

**Ví dụ:** “Làm tính năng này thành 4 lát nhỏ, mỗi lát chạy test rồi mới tiếp.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/incremental-implementation/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `developer` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
- Skill nhắc đến `git-workflow-and-versioning` ở bước commit; skill đó đã bỏ nên bỏ qua gợi ý này.
