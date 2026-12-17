# Agent Skills trong repo

Skill là một file hướng dẫn (`SKILL.md`) mà AI agent (Claude Code, Codex, Antigravity) đọc khi gặp đúng loại việc. Trang này liệt kê **70 skill** nằm trong repo `Claude-storage` và các project con, kèm các plugin của Claude Code. Đây là skill cho agent, khác với kỹ năng CV ở trang Đối chiếu kỹ năng CV.

Cách gọi: cứ mô tả việc cần làm, agent tự chọn skill. Muốn chỉ đích danh thì gõ `/<tên-skill>`. Skill dùng chung chạy được ở mọi thư mục của repo; skill của project chỉ dùng khi làm trong thư mục đó.

## Chọn nhanh theo việc

| Việc cần làm | Skill nên dùng |
|---|---|
| Thiết kế tính năng mới rồi mới code | `superpowers:brainstorming` → `writing-plans` → `executing-plans` |
| Sửa lỗi, test fail | `superpowers:systematic-debugging` |
| Review thay đổi trước khi commit | `ponytail-review` |
| Giao việc cho Codex hoặc Antigravity | `delegate-plan`, `codex-delegate`, `agy-delegate` |
| Thiết kế API, database | `api-design-principles`, `supabase-postgres-best-practices` |
| Làm giao diện | `ui-ux-pro-max`, `frontend-design`, `shadcn` |
| Viết CV, ứng tuyển | `job-description-analyzer`, `resume-tailor`, `resume-ats-optimizer` |
| Làm video | `hyperframes`, `remotion-best-practices` |

## Dùng chung: giao việc cho agent khác

Nằm ở `.claude/skills/`.

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `delegate-plan` | Chia yêu cầu thành task, chấm độ khó, đề xuất agent và model cho từng task, chờ duyệt rồi giao | "Lên plan giao việc", "việc nào giao con nào" |
| `delegate-setup` | Cấu hình lane (loại việc → agent, model) và tạo 3 worktree dùng chung | Thiết lập hoặc đổi cách phân việc |
| `delegate-quota` | Xem quota còn lại của Codex và agy | Trước khi giao nhiều việc, hoặc khi gặp lỗi 429 |
| `codex-delegate` | Giao việc code cho Codex CLI chạy nền, sau đó review diff và tự commit | "Cho Codex làm X" |
| `agy-delegate` | Như trên, dùng Antigravity CLI (`agy`) | "Cho agy làm X" |
| `delegate-handoff` | In prompt để dán vào Antigravity Desktop cho một task đã duyệt | Khi người làm là Antigravity bản desktop |

## Dùng chung: thiết kế, dữ liệu, LLM

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `api-design-principles` | Nguyên tắc thiết kế REST và GraphQL | Thiết kế hoặc review API |
| `supabase-postgres-best-practices` | Best practice PostgreSQL: schema, index, migration, RLS, query chậm | Trước khi viết hoặc đổi bất cứ thứ gì trong Postgres |
| `headroom` | Nén log, JSON, tool output trước khi app gửi cho LLM | App Python/TypeScript tốn quá nhiều input token |
| `prompt-master` | Viết và sửa prompt cho từng công cụ AI | Khi bạn yêu cầu viết hoặc cải thiện prompt |

## Dùng chung: tìm hiểu và tài liệu

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `find-skills` | Tìm và cài thêm skill | "Có skill nào làm X không?" |
| `grilling` | Hỏi vặn một kế hoạch cho đến khi hết chỗ ngầm giả định | "Grill tôi về kế hoạch này" |
| `humanizer` | Sửa văn bản cho bớt giọng AI, giữ nguyên ý | Trau chuốt README, blog, tài liệu |
| `markitdown` | Đổi PDF, Word, Excel, ảnh, audio sang Markdown | Trước khi cho AI đọc file, đỡ tốn token |
| `notebooklm` | Điều khiển NotebookLM: nguồn, hỏi đáp, tạo nội dung | Làm việc với notebook của dự án |
| `last30days` | Gom thảo luận 30 ngày gần đây trên Reddit, X, YouTube, HN, GitHub, web | Muốn biết người ta đang nói gì về một chủ đề |

## Dùng chung: spec-kit (9 skill)

Quy trình spec → plan → task → code của GitHub. Chỉ chạy khi gọi đúng tên, theo thứ tự dưới đây.

| Skill | Để làm gì |
|---|---|
| `speckit-constitution` | Đặt nguyên tắc chung của dự án (chạy một lần) |
| `speckit-specify` | Viết spec từ mô tả tính năng: làm gì, vì sao |
| `speckit-clarify` | Hỏi lại chỗ mơ hồ trong spec (tùy chọn) |
| `speckit-plan` | Lập plan kỹ thuật theo stack và ràng buộc |
| `speckit-checklist` | Tạo checklist kiểm độ đầy đủ của yêu cầu (tùy chọn) |
| `speckit-tasks` | Chia plan thành task theo thứ tự phụ thuộc |
| `speckit-analyze` | Kiểm tra spec, plan, task có khớp nhau (tùy chọn, không sửa file) |
| `speckit-implement` | Code theo danh sách task |
| `speckit-converge` | So code với spec, thêm task cho phần còn thiếu |

## Project cv-job-search (5 skill)

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `job-description-analyzer` | Phân tích tin tuyển dụng, tính điểm khớp, chỉ chỗ thiếu, lên chiến lược ứng tuyển | Vừa thấy một tin đáng nộp |
| `resume-tailor` | Chỉnh CV theo một tin cụ thể, không bịa thêm | Trước khi nộp |
| `resume-ats-optimizer` | Kiểm CV qua vòng lọc ATS và đối chiếu từ khóa | CV nộp mà không được phản hồi |
| `tech-resume-optimizer` | Tối ưu CV cho vị trí kỹ thuật và PM | Viết lại CV kỹ thuật |
| `linkedin-profile-optimizer` | Sửa hồ sơ LinkedIn để dễ được tìm thấy | Cập nhật headline, About, kinh nghiệm |

## Project personal-workspace: giao diện và frontend

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `ui-ux-pro-max` | Dữ liệu thiết kế: style, bảng màu, font, hướng dẫn UX | Thiết kế, dựng hoặc review giao diện |
| `frontend-design` | Chọn hướng thẩm mỹ để UI không giống mẫu mặc định | Làm UI mới hoặc làm lại UI cũ |
| `shadcn` | Thêm, sửa, ghép component shadcn/ui | Project có `components.json` |
| `vercel-react-best-practices` | Luật hiệu năng React/Next.js của Vercel | Viết, review, refactor React/Next.js |
| `web-design-guidelines` | Review UI theo Web Interface Guidelines | "Review UI", "kiểm accessibility" |

## Project personal-workspace: database (Prisma)

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `prisma-orm-setup` | Cài Prisma, nối database, sửa lỗi kết nối | App mới hoặc kết nối hỏng |
| `prisma-cli` | Lệnh `init`, `generate`, `migrate`, `studio` của Prisma 7 | Chạy migration, sinh client |
| `prisma-client-api` | Query, filter, transaction của Prisma Client | Viết truy vấn database |

## Project personal-workspace: trình duyệt và gỡ lỗi

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `playwright-cli` | Điều khiển trình duyệt bằng lệnh, chụp màn hình, viết test | Thử app, viết test E2E |
| `chrome-devtools-cli` | Dùng Chrome DevTools từ terminal | Trace hiệu năng, Lighthouse, heap snapshot |
| `chrome-devtools-troubleshooting` | Sửa lỗi khi chính DevTools MCP không kết nối được | Mở trang hoặc khởi tạo server thất bại |
| `a11y-debugging` | Kiểm accessibility trên trang đang chạy | Focus, tương phản, nhãn ARIA, vùng bấm |
| `debug-optimize-lcp` | Tìm vì sao nội dung chính hiện chậm (LCP) và sửa | Trang tải chậm, Core Web Vitals |
| `memory-leak-debugging` | Tìm rò bộ nhớ JavaScript/Node.js bằng heap snapshot | RAM tăng dần, lỗi OOM |

## Project personal-workspace: công cụ khác

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `graphify` | Dựng đồ thị tri thức từ code và tài liệu để hỏi quan hệ giữa các phần | Câu hỏi về kiến trúc, file nào liên quan file nào |
| `archify` | Vẽ sơ đồ kiến trúc, sequence, ERD… thành HTML tương tác | Cần sơ đồ để giải thích hệ thống |
| `paperclip` | Làm việc với task do Paperclip quản lý: đọc, cập nhật, bàn giao | Chạy agent trong Paperclip |

## AI Office (11 skill vendor)

Nằm ở `personal-workspace/ai-office/config/skills/vendor/`, do ứng dụng AI Office đưa cho các agent theo vai trò.

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `spec-driven-development` | Viết spec trước khi code | Tính năng mới, yêu cầu còn mơ hồ |
| `superpowers-writing-plans` | Viết plan triển khai từng bước | Đã có spec, việc nhiều bước |
| `codebase-design` | Thiết kế module sâu: interface nhỏ, xử lý bên trong nhiều | Thiết kế hoặc cải thiện ranh giới module |
| `incremental-implementation` | Làm từng lát mỏng, kiểm từng lát | Thay đổi chạm nhiều file |
| `test-driven-development` | Viết test fail trước rồi mới sửa code | Thêm logic hoặc sửa lỗi |
| `debugging-and-error-recovery` | Tìm nguyên nhân gốc rồi sửa tối thiểu | Test fail, build hỏng, lỗi lạ |
| `code-review-and-quality` | Review nhiều trục chất lượng | Trước khi merge |
| `ponytail-review` | Review: logic, an toàn, chịu tải, test, code thừa | Xem lại một diff hoặc PR |
| `security-and-hardening` | Chống lỗ hổng: input, đăng nhập, phiên, dependency | Code nhận dữ liệu không tin cậy |
| `documentation-and-adrs` | Ghi quyết định kiến trúc (ADR), phát hiện tài liệu lệch code | Đổi API, chọn thiết kế |
| `shipping-and-launch` | Checklist phát hành: giám sát, rollout, rollback | Trước khi lên production |

## Project mekong-contractors (4 skill)

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `senior-architect` | Quyết định kiến trúc có lý do: monolith hay microservices, chọn database, giới hạn tải | "Có nên tách không", "có chịu nổi tải không", viết ADR |
| `architecture-patterns` | Clean Architecture, Hexagonal, DDD | Chia lớp, chia bounded context, gỡ phụ thuộc vòng |
| `design-system-patterns` | Design token, theme, thư viện component | Dựng nền design system |
| `ui-ux-pro-max` | Luồng UX và wireframe responsive (bản sao riêng của project) | Thiết kế màn hình |

## Project youtube-channel (8 skill)

| Skill | Để làm gì | Dùng khi |
|---|---|---|
| `hyperframes` | Dựng và render video từ HTML | Đọc đầu tiên khi làm video bằng HyperFrames |
| `hyperframes-cli` | Lệnh scaffold, kiểm, preview, render, publish | Chạy hoặc sửa lỗi render HyperFrames |
| `remotion-best-practices` | Cổng vào chung của các skill Remotion | Làm video bằng React |
| `remotion-create` | Tạo video Remotion mới | Bắt đầu một composition |
| `remotion-captions` | Chép lời, hiển thị và tạo hiệu ứng phụ đề | Video cần caption |
| `remotion-render` | Xuất video Remotion | Render ra file |
| `watch-video` | Lấy nội dung từ video: chép lời, khung hình, tóm tắt | Phân tích video YouTube hoặc file MP4 |
| `baoyu-url-to-markdown` | Lưu trang web thành `.md` bằng Chrome | Lấy nguồn để viết kịch bản |

## Plugin của Claude Code

Plugin cài ngoài repo và chỉ có trong Claude Code. `superpowers`, `ponytail`, `claude-code-setup` khai báo trong `.claude/settings.json`; `vercel` cài ở phạm vi user.

| Skill | Để làm gì |
|---|---|
| `superpowers:brainstorming` | Hỏi rõ mục đích và chốt thiết kế trước khi làm cái mới |
| `superpowers:writing-plans` | Viết kế hoạch triển khai từ spec |
| `superpowers:executing-plans` | Tự làm kế hoạch ngay trong phiên |
| `superpowers:subagent-driven-development` | Mỗi task một subagent, có review |
| `superpowers:dispatching-parallel-agents` | Chạy các việc độc lập song song |
| `superpowers:test-driven-development` | Viết test trước khi code |
| `superpowers:systematic-debugging` | Tìm nguyên nhân gốc trước khi sửa |
| `superpowers:using-git-worktrees` | Tách worktree riêng để làm tính năng |
| `superpowers:verification-before-completion` | Chạy lệnh kiểm trước khi báo "xong" |
| `superpowers:requesting-code-review` | Nhờ review trước khi merge |
| `superpowers:receiving-code-review` | Kiểm chứng góp ý review trước khi làm theo |
| `superpowers:finishing-a-development-branch` | Chọn merge, PR hay giữ nhánh |
| `superpowers:using-superpowers` | Tự chạy đầu phiên để tìm skill phù hợp |
| `superpowers:writing-skills` | Viết và kiểm thử skill |
| `superpowers:diagnosing-superpowers` | Tìm vì sao một phiên chạy tệ |
| `ponytail` | Chế độ viết ít code nhất mà vẫn giải quyết trọn việc |
| `ponytail-review` | Review một thay đổi, chỉ báo cáo |
| `ponytail-audit` | Kiểm toàn repo: lỗi, bảo mật, code thừa |
| `ponytail-debt` | Liệt kê các chỗ cố ý làm tắt (`shortcut:`) |
| `ponytail-gain` | Xem số liệu tiết kiệm của ponytail |
| `ponytail-help` | Bảng tra nhanh lệnh ponytail |
| `claude-automation-recommender` | Gợi ý hook, skill, MCP, subagent cho một repo |
| `vercel:*` | Deploy, biến môi trường, domain, storage, AI SDK trên Vercel |
