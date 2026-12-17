# Skill của project

Tài liệu giải thích các skill dùng trong repo này, chia thư mục theo nơi đặt skill: `shared/` (skill dùng chung ở `.claude/skills/`), `personal-workspace/`, `youtube-channel/`, `cv-job-search/`, `mekong-contractors/`, `gofind-ai-assistant/` (skill riêng của dự án) và `plugins/`. Có 2 nguồn:

1. **Skill trong repo** (`.claude/skills/`): code nằm ngay trong repo, clone về là có. Mỗi skill có một file giải thích riêng:
   - [find-skills](shared/find-skills.md): tìm và cài thêm skill
   - [grilling](shared/grilling.md): hỏi vặn để kiểm tra một kế hoạch hoặc ý tưởng
   - [humanizer](shared/humanizer.md): sửa văn bản bớt giọng AI
   - [agy-delegate](shared/agy-delegate.md): giao việc code cho Antigravity, rồi review và tự commit
   - [codex-delegate](shared/codex-delegate.md): giao việc code cho Codex, rồi review và tự commit
   - [delegate-setup](shared/delegate-setup.md): chia lane, loại việc nào giao cho agent nào với model nào
   - [delegate-plan](shared/delegate-plan.md): lên file plan giao việc, đồng bộ qua tool riêng nếu repo cấu hình, chờ duyệt rồi giao và thu báo cáo
   - [delegate-handoff](shared/delegate-handoff.md): in prompt giao một task đã duyệt cho Antigravity Desktop (Codex và Antigravity CLI dùng codex-delegate / agy-delegate)
   - [delegate-quota](shared/delegate-quota.md): xem quota còn lại của Codex và agy trước khi giao nhiều việc
   - [notebooklm](shared/notebooklm.md): làm việc với NotebookLM, mỗi dự án một notebook
   - [markitdown](shared/markitdown.md): đổi PDF, Word, Excel... sang Markdown cho AI đọc đỡ tốn token
   - [api-design-principles](shared/api-design-principles.md): thiết kế và review API, dùng chung cho các dự án
   - [supabase-postgres-best-practices](shared/supabase-postgres-best-practices.md): thiết kế và tối ưu PostgreSQL, dùng chung cả database tự quản lý
   - [last30days](shared/last30days.md): nghiên cứu xu hướng và thảo luận 30 ngày gần đây trên Reddit, X, YouTube, HN, web
   - [prompt-master](shared/prompt-master.md): viết và tối ưu prompt cho từng công cụ AI
   - [headroom](shared/headroom.md): nén log, JSON, tool output trước khi app gửi cho LLM để bớt token
   - [spec-kit](shared/spec-kit.md) (`speckit-*`, 9 skill): quy trình spec → plan → tasks → code của GitHub, chỉ chạy khi gọi tên
   Antigravity và Codex cũng dùng chung các skill này qua symlink `.agents/skills` → `.claude/skills`, và đọc quy tắc trong `AGENTS.md`.

   Skill riêng của một project nằm trong `<project>/.claude/skills/`, chỉ có tác dụng khi làm việc trong thư mục đó:
   - [remotion](youtube-channel/remotion.md) (`youtube-channel`): dựng video bằng React, xuất MP4
   - [watch-video](youtube-channel/watch-video.md) (`youtube-channel`): xem và phân tích video (chép lời, khung hình, tóm tắt có mốc thời gian)
   - [hyperframes](youtube-channel/hyperframes.md) (`youtube-channel`): dựng video bằng HTML, xuất MP4
   - [baoyu-url-to-markdown](youtube-channel/baoyu-url-to-markdown.md) (`youtube-channel`): lưu trang web thành `.md`, tải ảnh về máy
   - [ui-ux-pro-max](personal-workspace/ui-ux-pro-max.md) (`personal-workspace`): thiết kế chính, quy chuẩn màu/font/bố cục và trải nghiệm
   - [frontend-design](personal-workspace/frontend-design.md) (`personal-workspace`): hướng thẩm mỹ và trau chuốt giao diện
   - [vercel-react-best-practices](personal-workspace/vercel-react-best-practices.md) (`personal-workspace`): viết và tối ưu frontend React/Next.js
   - [web-design-guidelines](personal-workspace/web-design-guidelines.md) (`personal-workspace`): review tương tác và accessibility
   - [prisma-client-api](personal-workspace/prisma-client-api.md) (`personal-workspace`): viết truy vấn database bằng Prisma
   - [prisma-orm-setup](personal-workspace/prisma-orm-setup.md) (`personal-workspace`): cài Prisma, nối PostgreSQL
   - [prisma-cli](personal-workspace/prisma-cli.md) (`personal-workspace`): chạy migrate, generate, seed bằng Prisma CLI
   - [shadcn](personal-workspace/shadcn.md) (`personal-workspace`): xây UI bằng các component shadcn/ui
   - [ai-office-vendor-skills](personal-workspace/ai-office-vendor-skills.md) (`personal-workspace`, AI Office): tổng quan 9 skill vendor, nguồn, hash và vai trò dùng
   - [spec-driven-development](personal-workspace/spec-driven-development.md) (`personal-workspace`, AI Office): viết spec (mục tiêu, phạm vi, tiêu chí) trước khi code
   - [documentation-and-adrs](personal-workspace/documentation-and-adrs.md) (`personal-workspace`, AI Office): ghi quyết định kiến trúc (ADR) và phát hiện tài liệu lệch khỏi code
   - [codebase-design](personal-workspace/codebase-design.md) (`personal-workspace`, AI Office): từ vựng thiết kế module sâu: giao diện nhỏ, ruột lớn, chọn chỗ đặt seam
   - [incremental-implementation](personal-workspace/incremental-implementation.md) (`personal-workspace`, AI Office): làm từng lát mỏng, kiểm từng lát
   - [test-driven-development](personal-workspace/test-driven-development.md) (`personal-workspace`, AI Office): viết test lỗi trước, rồi sửa code (đỏ, xanh, refactor)
   - [code-review-and-quality](personal-workspace/code-review-and-quality.md) (`personal-workspace`, AI Office): review nhiều trục và cổng chất lượng trước khi merge
   - [debugging-and-error-recovery](personal-workspace/debugging-and-error-recovery.md) (`personal-workspace`, AI Office): gỡ lỗi có hệ thống: tìm nguyên nhân gốc, sửa tối thiểu
   - [security-and-hardening](personal-workspace/security-and-hardening.md) (`personal-workspace`, AI Office): checklist bảo mật: OWASP Top Ten, đầu vào, phiên đăng nhập, phụ thuộc
   - [shipping-and-launch](personal-workspace/shipping-and-launch.md) (`personal-workspace`, AI Office): checklist trước khi phát hành: giám sát, rollout theo giai đoạn, rollback
   - [graphify](personal-workspace/graphify.md) (`personal-workspace`): tra cứu quan hệ code/tài liệu; CLI chạy trong môi trường Python riêng
   - [archify](personal-workspace/archify.md) (`personal-workspace`): vẽ sơ đồ HTML tương tác, có runtime và kiểm tra riêng
   - [paperclip](personal-workspace/paperclip.md) (`personal-workspace`): skill phối hợp tác vụ; kèm ứng dụng quản lý agent cài ngoài repo
   - [playwright-cli](personal-workspace/playwright-cli.md) (`personal-workspace`): điều khiển trình duyệt bằng lệnh để thử app, chụp màn hình, viết test Playwright
   - [chrome-devtools-cli](personal-workspace/chrome-devtools-cli.md) (`personal-workspace`): dùng Chrome DevTools từ terminal: trace hiệu năng, Lighthouse, heap snapshot
   - [a11y-debugging](personal-workspace/a11y-debugging.md) (`personal-workspace`): kiểm accessibility trên trang đang chạy (focus, tương phản, nhãn, vùng bấm)
   - [debug-optimize-lcp](personal-workspace/debug-optimize-lcp.md) (`personal-workspace`): tìm vì sao trang tải chậm (LCP) và sửa đúng chỗ nghẽn
   - [memory-leak-debugging](personal-workspace/memory-leak-debugging.md) (`personal-workspace`): tìm rò bộ nhớ bằng so sánh heap snapshot
   - [chrome-devtools-troubleshooting](personal-workspace/chrome-devtools-troubleshooting.md) (`personal-workspace`): sửa lỗi khi chính `chrome-devtools` không chạy hoặc không kết nối được
   - [architecture-patterns](mekong-contractors/architecture-patterns.md) (`mekong-contractors`): ranh giới module, phân lớp và phụ thuộc phần mềm
   - [senior-architect](mekong-contractors/senior-architect.md) (`mekong-contractors`): System Design, tải, quyết định công nghệ và vận hành
   - [ui-ux-pro-max](mekong-contractors/ui-ux-pro-max.md) (`mekong-contractors`): luồng UX, màn hình và wireframe responsive; bản riêng sao chép từ personal-workspace
   - [design-system-patterns](mekong-contractors/design-system-patterns.md) (`mekong-contractors`): token ba tầng, component và quy tắc design system
   - [codebase-design](gofind-ai-assistant/codebase-design.md) (`gofind-ai-assistant`): ranh giới module và interface nhỏ cho `src/lib`; bản chép trong repo
   - [senior-architect](gofind-ai-assistant/senior-architect.md) (`gofind-ai-assistant`): đánh đổi, điểm nghẽn và đường nâng cấp; bản chép trong repo
   - [ui-ux-pro-max](gofind-ai-assistant/ui-ux-pro-max.md) (`gofind-ai-assistant`): quy tắc UX cho chat, thẻ và form; bản chép trong repo
   - [design-system-patterns](gofind-ai-assistant/design-system-patterns.md) (`gofind-ai-assistant`): token ba tầng bằng biến CSS; bản chép trong repo
   - [documentation-and-adrs](gofind-ai-assistant/documentation-and-adrs.md) (`gofind-ai-assistant`): ghi quyết định trong `DECISIONS.md`; bản chép trong repo
   - [web-design-guidelines](gofind-ai-assistant/web-design-guidelines.md) (`gofind-ai-assistant`): rà giao diện theo quy tắc web của Vercel; bản chép trong repo
   - [tech-resume-optimizer](cv-job-search/tech-resume-optimizer.md) (`cv-job-search`): viết và tối ưu CV cho vị trí kỹ thuật
   - [linkedin-profile-optimizer](cv-job-search/linkedin-profile-optimizer.md) (`cv-job-search`): cập nhật hồ sơ LinkedIn (headline, About, kinh nghiệm, kỹ năng)
   - [resume-ats-optimizer](cv-job-search/resume-ats-optimizer.md) (`cv-job-search`): kiểm tra CV qua vòng lọc ATS, đối chiếu từ khóa
   - [resume-tailor](cv-job-search/resume-tailor.md) (`cv-job-search`): chỉnh CV theo từng tin tuyển dụng
   - [job-description-analyzer](cv-job-search/job-description-analyzer.md) (`cv-job-search`): phân tích tin tuyển dụng, tính điểm khớp và điểm thiếu
2. **Plugin** (khai báo trong `.claude/settings.json`): Claude Code tự hỏi cài khi mở repo trên máy mới (cần trust thư mục). Plugin chỉ có trong Claude Code, Antigravity không dùng được.

## Plugin

| Plugin | Dùng khi | Tài liệu |
|---|---|---|
| `superpowers` | Làm tính năng, sửa lỗi theo quy trình: thiết kế → kế hoạch → test → code → kiểm tra → review | [superpowers.md](plugins/superpowers.md) |
| `ponytail` | Muốn code ít, gọn; review hoặc audit code | [ponytail.md](plugins/ponytail.md) |
| `claude-code-setup` | Thiết lập Claude Code cho một repo | [claude-code-setup.md](plugins/claude-code-setup.md) |
| `vercel` | Deploy lên Vercel, tìm lỗi deploy, cấu hình project Vercel | [vercel.md](plugins/vercel.md) |

Code của plugin không nằm trong repo. Claude Code tải về `~/.claude/plugins/cache/<marketplace>/<plugin>/<phiên-bản>/skills/` khi cài.

Thường không cần gọi tên skill: mô tả việc cần làm, Claude tự chọn skill. Muốn gọi trực tiếp thì gõ `/<tên-skill>`, ví dụ `/grilling`.

## Thêm skill mới

- Skill rời: tạo thư mục `.claude/skills/<tên>/SKILL.md` (có frontmatter `name`, `description`), rồi thêm một file giải thích vào `shared/` (skill riêng dự án thì vào `<tên-dự-án>/`) và một dòng vào danh sách trên.
- Plugin: thêm marketplace vào `extraKnownMarketplaces` và plugin vào `enabledPlugins` trong `.claude/settings.json`, rồi viết một file giải thích vào `plugins/`.

Skill trong `.claude/skills/` là bản copy. Bản gốc trên máy cập nhật thì repo không tự cập nhật theo.

Hai mươi hai skill cài từ nguồn ngoài (13 skill web/API/database/graph/agent cài ngày 2026-11-08, 9 skill vendor của AI Office cài ngày 2026-11-19) có nguồn, commit và phạm vi trong [web-skills-sources.json](web-skills-sources.json). Các bản copy giữ tài liệu/script/dữ liệu cần thiết và license đi kèm; không cài global hoặc thay đổi cấu hình plugin. Graphify có CLI riêng trong dự án; Paperclip cùng dữ liệu chạy ngoài repo. Xem hướng dẫn từng công cụ để cài lại.
