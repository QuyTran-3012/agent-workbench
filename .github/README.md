# agent-workbench

Bộ cấu hình agent (Claude Code, Codex, Antigravity) và hai web app, lọc ra từ một repo cá nhân để công khai.

Repo này chỉ nhận dữ liệu một chiều. Mọi thay đổi được làm ở repo gốc (private); mỗi lần nhánh `main` ở đó có commit mới, GitHub Actions lọc lại lịch sử và đẩy sang đây. Pull request mở ở đây sẽ không được merge.

## Có gì trong repo

| Đường dẫn | Nội dung |
|---|---|
| `.claude/skills/` | Skill dùng chung. `.agents/skills` là symlink tới đây, nên Codex và Antigravity dùng cùng một bộ với Claude Code. |
| `.claude/settings.json`, `.claude/hooks/` | Quyền của Claude Code: chặn đọc `.env`, hỏi trước khi `git push`, hook chặn commit secret. Giải thích ở `docs/harness-enforcement.md`. |
| `AGENTS.md`, `CLAUDE.md` | Rule cho mọi agent. `CLAUDE.md` nạp `AGENTS.md` rồi thêm phần riêng của Claude Code. |
| `.specify/` | Cấu hình [spec-kit](https://github.com/github/spec-kit) (các skill `speckit-*`). |
| `personal-workspace/` | Web app cá nhân: Next.js, PostgreSQL/Prisma, Better Auth, Docker Compose. Có trang Hôm nay, Tasks kiểu Jira, Engineering Studio, YouTube Studio, kho prompt, và AI Office (giao task cho agent CLI chạy trong git worktree). |
| `mekong-contractors/` | Nhà Thầu Miền Tây: web kết nối chủ nhà với nhà thầu ở Đồng bằng sông Cửu Long. Gồm tài liệu nghiệp vụ, thiết kế, `demo/` và `app/`. |
| `tools/` | `delegate-tasks.mjs`: CLI để agent nhận và báo cáo ticket từ app Tasks. |
| `docs/` | Tài liệu tiếng Việt: danh mục skill, dựng máy mới, spec và plan đã duyệt. |

Tài liệu và plan viết bằng tiếng Việt; file rule (`AGENTS.md`, `CLAUDE.md`, `SKILL.md`) viết bằng tiếng Anh.

## Dùng lại skill

Chép thư mục skill cần dùng vào `.claude/skills/` của dự án bạn. Mỗi skill có một trang giải thích tiếng Việt, liệt kê trong [docs/skills/README.md](../docs/skills/README.md).

Một số skill chép từ repo khác. Nguồn và commit gốc ghi trong [docs/skills/web-skills-sources.json](../docs/skills/web-skills-sources.json); các skill đó theo giấy phép của repo gốc.

## Phần không có ở đây

Các dự án cá nhân trong repo gốc (kế hoạch học, kênh YouTube, CV, bot Telegram, thử nghiệm) không được đưa sang. `README.md` ở thư mục gốc và một số `AGENTS.md` vẫn nhắc tới chúng, nên vài link trong đó không mở được.
