# spec-driven-development

**Làm gì:** viết bản spec trước khi code: mục tiêu, lệnh, cấu trúc, phong cách code, chiến lược test, ranh giới, tiêu chí thành công. Code chỉ bắt đầu sau khi spec được duyệt.

**Khi nào dùng:** bắt đầu dự án hoặc tính năng mới chưa có spec, yêu cầu còn mơ hồ, cần viết PRD, hoặc cần cập nhật spec cho bản V2.

**Cách hoạt động:**
- Chạy theo cổng, từng pha: 0 kiểm phạm vi, 1 viết spec, 2 lập plan, 3 chia task, 4 làm.
- Pha 0: nếu yêu cầu gồm nhiều khả năng test độc lập thì tách thành bản đồ module (capability map) trước.
- Pha 1: spec gồm 6 phần (mục tiêu, lệnh chạy đầy đủ, cấu trúc thư mục, một đoạn code mẫu cho phong cách, chiến lược test, ranh giới theo 3 mức) kèm tiêu chí thành công, phần để sau (V2), câu hỏi còn mở.
- Sau khi viết spec phải dừng lượt và chờ người duyệt; không được sang plan hay code trong cùng lượt.
- Spec là tài liệu sống: cập nhật khi quyết định đổi. Thay đổi sau này viết thành spec delta (hành vi hiện tại, hành vi mới, tiêu chí).

**Ví dụ:** “Viết spec cho tính năng xuất báo cáo PDF trước khi làm.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/spec-driven-development/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `requirement-analyst` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
- Thay `grilling` vì `grilling` hỏi người dùng liên tục, không hợp khi agent chạy ngầm. Skill vẫn có bước dừng chờ duyệt: khi chạy ngầm, ghi câu hỏi vào handoff thay vì chờ.
