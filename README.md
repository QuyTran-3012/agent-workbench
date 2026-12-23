# Claude-storage

Repo cá nhân dùng để tự học, làm web app và lưu bộ cấu hình Claude dùng chung cho các dự án khác.

## Các dự án (10)

| # | Dự án | File | Nội dung |
|---|-------|------|----------|
| 1 | Học AI Engineer | [ai-engineer-study-plan.md](ai-engineer-roadmap/ai-engineer-study-plan.md) | 8 phần, từ Python cơ bản đến đưa sản phẩm AI lên production |
| 2 | Xây kênh YouTube | [youtube-channel-plan.md](youtube-channel/youtube-channel-plan.md) | Từ chọn chủ đề đến đăng đều và đọc số liệu |
| 3 | Update CV + tìm việc | [cv-job-search-plan.md](cv-job-search/cv-job-search-plan.md) | Viết lại CV, làm hồ sơ online, nộp đơn, phỏng vấn |
| 4 | Học tiếng Anh cho người mất gốc | [english-from-scratch-study-plan.md](english-learning/english-from-scratch-study-plan.md) | Từ phát âm đến giao tiếp và đọc tài liệu (A2–B1) |
| 5 | Học dùng Claude | [learn-claude-study-plan.md](claude-ai-learning/learn-claude-study-plan.md) | Từ Claude.ai, Claude Code đến skills, MCP, hooks và Agent SDK |
| 6 | Personal Workspace | [build-roadmap.md](personal-workspace/build-roadmap.md) | Website cá nhân: Hôm nay, lộ trình, Tasks, YouTube Studio, kho prompt; PostgreSQL, Docker Compose (CI/CD chưa có) |
| 7 | Học System Design | [system-design-study-plan.md](system-design-learning/system-design-study-plan.md) | System Design cho Senior Full-stack: 11 phần, 20 tuần, từ web end-to-end, API, dữ liệu, vận hành đến ra quyết định và phỏng vấn; kèm [lộ trình Design System 16 tuần](system-design-learning/design-system-senior-frontend-roadmap.md) cho Senior Frontend |
| 8 | Demo Labs | [context.md](demo-labs/context.md) | Nơi thử tool, thư viện, app nhỏ; mỗi thí nghiệm một thư mục có kết luận dùng/bỏ |
| 9 | Nhà Thầu Miền Tây | [project-plan.md](mekong-contractors/project-plan.md) | Web responsive kết nối chủ nhà và nhà thầu; nghiệp vụ, tính năng, đề xuất thiết kế hệ thống, bảo mật và dự toán |
| 10 | GoFind AI Assistant | [implementation-plan.md](gofind-ai-assistant/docs/implementation-plan.md) | Bài thực hành Fullstack: trợ lý AI tìm nhà thuê; đã có thiết kế và kế hoạch 16 task, chưa viết code |

Mỗi dự án học chia thành nhiều phần, mỗi phần có checklist `- [ ]`. Làm xong việc nào thì đánh dấu `- [x]`.

## Khác

- [AegisFlow](aegisflow/README.md): thiết kế, đề xuất RAG và giao diện review hệ thống điều phối phát triển phần mềm.

- `docs/skills/`: giải thích các skill Claude dùng trong repo này
- `docs/setup/new-machine-setup.md`: các bước dựng lại repo trên máy mới (SSH, tác giả commit, plugin, memory, MCP)
- `docs/harness-enforcement.md`: những việc Claude bị chặn hẳn (permissions, hook chặn commit secret)
- `docs/setup/wsl/`: kế hoạch dùng WSL để phát triển và cài nhiều tài khoản agy (chưa triển khai)
- `docs/superpowers/`: spec và plan đã duyệt (auth của Personal Workspace, pipeline Muse của YouTube Studio)
- `tools/`: công cụ dòng lệnh cho repo (`delegate-tasks.mjs` lấy và báo cáo ticket từ app Tasks cục bộ)
- `tg-bot/`: bot Telegram báo tiến độ phiên làm việc (đang tắt)
- `.delegate/`: cấu hình và lịch sử giao việc cho Codex/Antigravity
- `.claude/`: skill và cấu hình Claude dùng chung cho các dự án khác
- `.specify/`: cấu hình spec-kit (skill `speckit-*`)
- `docs/delegate-tasks-tool.md`: cách agent nhận và báo cáo ticket `TASK-…` qua `tools/delegate-tasks.mjs`
- `docs/repo-audit/`: bản rà soát repo cũ (2026-11-14), chỉ để tham khảo
- `.github/`: workflow đẩy bản lọc công khai sang mirror `agent-workbench` (danh sách được public trong `.github/public-mirror/sync.sh`)
