# Skill của project

Tài liệu giải thích các skill Claude Code dùng trong repo này. Có 2 nguồn:

1. **Skill trong repo** (`.claude/skills/`): code nằm ngay trong repo, clone về là có. Mỗi skill có một file giải thích riêng:
   - [find-skills](find-skills.md): tìm và cài thêm skill
   - [grilling](grilling.md): hỏi vặn để kiểm tra một kế hoạch hoặc ý tưởng
   - [humanizer](humanizer.md): sửa văn bản bớt giọng AI
   - [agy-delegate](agy-delegate.md): giao việc code cho Antigravity, rồi review và tự commit
   - [codex-delegate](codex-delegate.md): giao việc code cho Codex, rồi review và tự commit
   - [delegate-setup](delegate-setup.md): chia lane, loại việc nào giao cho agent nào với model nào
   - [delegate-plan](delegate-plan.md): lên file plan giao việc nào cho agent nào, chờ duyệt rồi giao và thu báo cáo
   - [delegate-quota](delegate-quota.md): xem quota còn lại của Codex và agy trước khi giao nhiều việc
   - [notebooklm](notebooklm.md): làm việc với NotebookLM, mỗi dự án một notebook
   - [markitdown](markitdown.md): đổi PDF, Word, Excel... sang Markdown cho AI đọc đỡ tốn token
   - [api-design-principles](api-design-principles.md): thiết kế và review API, dùng chung cho các dự án
   - [supabase-postgres-best-practices](supabase-postgres-best-practices.md): thiết kế và tối ưu PostgreSQL, dùng chung cả database tự quản lý
   Antigravity cũng dùng chung các skill này qua symlink `.agents/skills` → `.claude/skills`, và đọc quy tắc trong `AGENTS.md`.

   Skill riêng của một project nằm trong `<project>/.claude/skills/`, chỉ có tác dụng khi làm việc trong thư mục đó:
   - [remotion](remotion.md) (`youtube-channel`): dựng video bằng React, xuất MP4
   - [watch-video](watch-video.md) (`youtube-channel`): xem và phân tích video (chép lời, khung hình, tóm tắt có mốc thời gian)
   - [hyperframes](hyperframes.md) (`youtube-channel`): dựng video bằng HTML, xuất MP4
   - [baoyu-url-to-markdown](baoyu-url-to-markdown.md) (`youtube-channel`): lưu trang web thành `.md`, tải ảnh về máy
   - [ui-ux-pro-max](ui-ux-pro-max.md) (`personal-workspace`): thiết kế chính, quy chuẩn màu/font/bố cục và trải nghiệm
   - [frontend-design](frontend-design.md) (`personal-workspace`): hướng thẩm mỹ và trau chuốt giao diện
   - [vercel-react-best-practices](vercel-react-best-practices.md) (`personal-workspace`): viết và tối ưu frontend React/Next.js
   - [web-design-guidelines](web-design-guidelines.md) (`personal-workspace`): review tương tác và accessibility
   - [prisma-client-api](prisma-client-api.md) (`personal-workspace`): viết truy vấn database bằng Prisma
   - [prisma-orm-setup](prisma-orm-setup.md) (`personal-workspace`): cài Prisma, nối PostgreSQL
   - [prisma-cli](prisma-cli.md) (`personal-workspace`): chạy migrate, generate, seed bằng Prisma CLI
   - [shadcn](shadcn.md) (`personal-workspace`): xây UI bằng các component shadcn/ui
   - [graphify](graphify.md) (`personal-workspace`): tra cứu quan hệ code/tài liệu; CLI chạy trong môi trường Python riêng
   - [archify](archify.md) (`personal-workspace`): vẽ sơ đồ HTML tương tác, có runtime và kiểm tra riêng
   - [paperclip](paperclip.md) (`personal-workspace`): skill phối hợp tác vụ; kèm ứng dụng quản lý agent cài ngoài repo
2. **Plugin** (khai báo trong `.claude/settings.json`): Claude Code tự hỏi cài khi mở repo trên máy mới (cần trust thư mục). Plugin chỉ có trong Claude Code, Antigravity không dùng được.

## Plugin

| Plugin | Dùng khi | Tài liệu |
|---|---|---|
| `superpowers` | Làm tính năng, sửa lỗi theo quy trình: thiết kế → kế hoạch → test → code → kiểm tra → review | [superpowers.md](superpowers.md) |
| `ponytail` | Muốn code ít, gọn; review hoặc audit code | [ponytail.md](ponytail.md) |
| `claude-code-setup` | Thiết lập Claude Code cho một repo | [claude-code-setup.md](claude-code-setup.md) |

Code của plugin không nằm trong repo. Claude Code tải về `~/.claude/plugins/cache/<marketplace>/<plugin>/<phiên-bản>/skills/` khi cài.

Thường không cần gọi tên skill: mô tả việc cần làm, Claude tự chọn skill. Muốn gọi trực tiếp thì gõ `/<tên-skill>`, ví dụ `/grilling`.

## Thêm skill mới

- Skill rời: tạo thư mục `.claude/skills/<tên>/SKILL.md` (có frontmatter `name`, `description`), rồi thêm một file giải thích vào thư mục này và một dòng vào danh sách trên.
- Plugin: thêm marketplace vào `extraKnownMarketplaces` và plugin vào `enabledPlugins` trong `.claude/settings.json`, rồi viết một file giải thích vào thư mục này.

Skill trong `.claude/skills/` là bản copy. Bản gốc trên máy cập nhật thì repo không tự cập nhật theo.

Mười một skill web/API/database/graph/agent cài ngày 2026-11-08 có nguồn, commit và phạm vi trong [web-skills-sources.json](web-skills-sources.json). Các bản copy giữ tài liệu/script/dữ liệu cần thiết và license đi kèm; không cài global hoặc thay đổi cấu hình plugin. Graphify có CLI riêng trong dự án; Paperclip cùng dữ liệu chạy ngoài repo. Xem hướng dẫn từng công cụ để cài lại.
