# shipping-and-launch

**Làm gì:** chuẩn bị phát hành lên production: checklist trước khi ra, rollout theo giai đoạn, giám sát và kế hoạch rollback.

**Khi nào dùng:** chuẩn bị deploy, cần checklist trước phát hành, thiết lập giám sát, hoặc lập kế hoạch rollback.

**Cách hoạt động:**
- Checklist trước khi ra: chất lượng code, bảo mật, hiệu năng, accessibility, hạ tầng, tài liệu.
- Feature flag và rollout theo giai đoạn, kèm ngưỡng để quyết định tiếp tục hay rollback.
- Giám sát: chỉ số cần theo dõi, báo lỗi, kiểm tra sau phát hành.
- Cổng theo ngân sách lỗi (error budget).
- Kế hoạch rollback theo mẫu: điều kiện kích hoạt, các bước, lưu ý database, thời gian quay lại.

**Ví dụ:** “Lập checklist và kế hoạch rollback cho bản phát hành này.”

**Trong AI Office:**
- Skill riêng của AI Office, tại `personal-workspace/ai-office/config/skills/vendor/shipping-and-launch/`; không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp. Vai dùng: `release-manager` (`agents/profiles.yaml`).
- Nguồn (MIT): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills); commit ghim trong [web-skills-sources.json](../web-skills-sources.json).
- `sha256` của `SKILL.md` (đã đổi CRLF thành LF) nằm trong `registry.yaml`; sai hash thì stage bị chặn, cập nhật skill thì tính lại hash.
