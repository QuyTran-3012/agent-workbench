# Skill của project

Tài liệu giải thích các skill Claude Code dùng trong repo này. Có 2 nguồn:

1. **Skill trong repo** (`.claude/skills/`): code nằm ngay trong repo, clone về là có. Mỗi skill có một file giải thích riêng:
   - [find-skills](find-skills.md): tìm và cài thêm skill
   - [grilling](grilling.md): hỏi vặn để kiểm tra một kế hoạch hoặc ý tưởng
   - [humanizer](humanizer.md): sửa văn bản bớt giọng AI
   - [agy-delegate](agy-delegate.md): giao việc code cho Antigravity, rồi review và tự commit
   - [codex-delegate](codex-delegate.md): giao việc code cho Codex, rồi review và tự commit
   - [delegate-setup](delegate-setup.md): chia lane, loại việc nào giao cho agent nào với model nào
   - [notebooklm](notebooklm.md): làm việc với NotebookLM, mỗi dự án một notebook
   Antigravity cũng dùng chung các skill này qua symlink `.agents/skills` → `.claude/skills`, và đọc quy tắc trong `AGENTS.md`.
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
