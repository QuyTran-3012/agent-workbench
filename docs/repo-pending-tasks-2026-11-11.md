# Danh sách việc trong repo — Cập nhật 2026-11-12 (Rà soát toàn diện)

> **Bản chụp cũ (2026-11-12):** danh sách việc đã thay đổi từ đó. Đối chiếu với plan hiện hành trước khi dùng.

Đích nhập: http://localhost:3010/tasks. Đây là danh sách đã rà soát toàn bộ tài liệu, kế hoạch, mã nguồn, báo cáo phân công (.delegate) và lịch sử Git tính đến ngày 2026-11-12. Danh sách được phân loại thành 4 nhóm rõ rệt theo yêu cầu: **Đang tiến hành**, **Đã hoàn thành (Done)**, **Ưu tiên cao (High)**, và toàn bộ phần còn lại được gom vào **Backlog**.

## Nguyên tắc phân loại & Quy ước nhập

- **Đang tiến hành (`in_progress` / `in_review`)**: Công việc đang có tiến trình chạy thật, có báo cáo phân công (`.delegate`) hoặc đang trong vòng review/sửa lỗi kỹ thuật.
- **Đã hoàn thành (`done`)**: Công việc đã có bằng chứng nghiệm thu thực tế (đối soát DB/file, dump backup hợp lệ, test pass).
- **Ưu tiên cao (`to_do` / high)**: Công việc cần làm ngay, là blocker kỹ thuật hoặc bước kế tiếp trực tiếp của luồng đang chạy.
- **Backlog (`backlog`)**: Toàn bộ các công việc dự định, medium, low, ý tưởng dài hạn và các lộ trình học tập/nghiên cứu chưa bắt đầu hoặc chưa phải ưu tiên cao.
- **Nhãn**: Tên project (`personal-workspace`, `youtube-channel`, `ai-engineer-roadmap`, `cv-job-search`, `english-learning`, `claude-ai-learning`, `repo-tooling`) + `repo-audit-2026-11-12`; thêm `needs-confirmation` nếu cần quyết định từ người dùng, `proposed` nếu là đề xuất.
- **Quy tắc thực thi**: Không thực thi tự ý ngoài phạm vi brief; không bật scheduler ngầm, crawl tự do, gọi API trả phí, render hay đăng video công khai.

---

## 1. Việc đang tiến hành (In Progress / In Review)

| Mã | Nhóm | Tiêu đề ticket | Phân loại / Trạng thái | Nguồn và bằng chứng / Đầu ra cần giữ trong mô tả |
|---|---|---|---|---|
| R02 | personal-workspace | Hoàn tất import legacy bốn nguồn và nghiệm thu trên web | Cần làm / In Review (Đang sửa P1) | `.delegate/tasks/2026-11-11-prompt-crawl-management/import-live-report.md`, `import-live-review.md`. Đã nhập 16.151 prompt text và 7.749 media file. Đang xử lý blocker P1: tách MIME hint để phục hồi 1.171 ảnh hợp lệ bị từ chối sai (`INVALID_MAGIC_BYTES`) và đối soát 20 locator thiếu. Sau khi sửa và retry mới hoàn tất nghiệm thu media. |
| R06-T1 | personal-workspace | Sửa 3 điểm review CLI JSON-lines động cơ Muse (`cli.py`) | Cần làm / In Review (Đang sửa review) | `.delegate/tasks/2026-11-11-youtube-studio-muse-python-migration-remaining/plan.md`, `T1.report.md`. Antigravity đã nộp báo cáo T1. Orchestrator review ngày 2026-11-11 yêu cầu sửa 3 điểm trước khi duyệt: (1) bảo đảm cancel dừng `generate` thật (thread affinity), (2) kiểm `isabs` cho `outPath`, (3) bắt lỗi validate kiểu số ở startup JSON. |

---

## 2. Việc đã hoàn thành (Done)

| Mã | Nhóm | Tiêu đề ticket | Phân loại / Trạng thái | Nguồn và bằng chứng nghiệm thu |
|---|---|---|---|---|
| R01 | personal-workspace | Backup và pilot import kho prompt thật | Đã xong / Done | `.delegate/tasks/2026-11-11-prompt-crawl-management/import-live-report.md`. Đã hoàn tất 20:35 ngày 2026-11-11: backup DB dump `database.dump` (SHA-256 xác minh), pilot 77 prompts và 134 media assets, idempotency drill 100% đạt, Subagent B kiểm toán Web QA endpoint `/resources/prompts` và `/api/prompts/media/[id]` đạt yêu cầu. |
| M-T01 | personal-workspace | Xây dựng động cơ Python Muse (`automation/muse/`) | Đã xong / Done | `docs/superpowers/plans/2026-11-11-youtube-studio-muse-python-migration.md`, commit `bd63935`. Task 1 hoàn tất qua subagent-driven development, bao gồm `run_login` hỗ trợ mở Chrome đăng nhập và đóng context sạch sẽ. |
| T-TOK | personal-workspace | Quản lý API token Tasks và cơ chế claim atomic cho agent | Đã xong / Done | `docs/delegate-tasks-tool.md`, commits `c1a6b06`, `95371fe`. Hoàn tất trang giao diện `/settings/api-tokens`, hỗ trợ quyền planner/executor, lưu DPAPI ngoài Git, cập nhật tool `tools/delegate-tasks.mjs`. |
| S-OPT | cv-job-search | Cài đặt các skill tối ưu hóa CV và hồ sơ LinkedIn | Đã xong / Done | `cv-job-search/skill-proposals.md`, commit `667739d`. Đã cài `tech-resume-optimizer` và `linkedin-profile-optimizer` vào `.claude/skills/`. |

---

## 3. Việc ưu tiên cao (High Priority / Cần làm ngay)

| Mã | Nhóm | Tiêu đề ticket | Phân loại / Trạng thái | Nguồn và đầu ra cần giữ trong mô tả |
|---|---|---|---|---|
| R06-T2 | personal-workspace | Xây dựng cầu Node↔Python (`python-bridge.ts`) và dọn driver cũ | Cần làm / High | `.delegate/tasks/2026-11-11-youtube-studio-muse-python-migration-remaining/T2.brief.md`. Tạo `personal-workspace/app/src/modules/studio/muse/python-bridge.ts`, `python-bridge.test.ts`; xóa `driver.ts`, `driver.test.ts`, `driver.browser.test.ts`, `page-scripts.ts`; dọn bỏ `playwright-core` nếu không còn dùng. Phụ thuộc R06-T1 duyệt xong. |
| R06-T3 | personal-workspace | Đổi import ở nơi gọi (`clips-job.ts`, `login-job.ts`) | Cần làm / High | `.delegate/tasks/2026-11-11-youtube-studio-muse-python-migration-remaining/T3.brief.md`. Cập nhật callers sang `pythonMuse`, giữ nguyên logic nghiệp vụ và chạy pass toàn bộ test suite. Phụ thuộc R06-T2 hoàn tất. |
| R06 | personal-workspace | Kiểm chứng Muse thật từ web, gồm chế độ ẩn và retry | Cần làm / High | `personal-workspace/context.md` đoạn hiện trạng; `docs/superpowers/plans/2026-11-10-youtube-studio-muse-part-2-muse.md` Task 9; `docs/superpowers/plans/2026-11-11-youtube-studio-muse-python-migration.md` Task 5. Chạy thật trên máy người dùng sau khi xong chuỗi migration Python T1–T3. |
| R24 | youtube-channel | Xác nhận lại cơ cấu Khóa Lỗ Ban Mẫu 28 | Cần làm / High (needs-confirmation) | `youtube-channel/remotion/pipeline/3d-blender/roadmap.md` mục 2. Người dùng báo sai kiểu khóa so với ảnh thật; cần chốt ảnh/cơ cấu trước khi sửa lại `params.json`, `design.md`, `model.py`, `check.py`, `animate.py`. Gắn nhãn `needs-confirmation`. |

---

## 4. Backlog (Dự định / Chờ xử lý)

Toàn bộ các công việc cấp Medium, Low, kế hoạch mở rộng tính năng và lộ trình học tập được chuyển vào Backlog theo đúng chỉ đạo.

| Mã | Nhóm | Tiêu đề ticket | Phân loại / Ưu tiên gốc | Nguồn và ghi chú phạm vi |
|---|---|---|---|---|
| R03 | personal-workspace | Smoke test mạng thật giới hạn nhỏ cho bốn nguồn crawl | Dự định / Backlog (Medium) | `personal-workspace/docs/prompt-crawl/prompt-crawl-acceptance.md`, `personal-workspace/docs/prompt-crawl/prompt-crawl-runbook.md`. Chờ vận hành sau khi hoàn tất sửa media offline R02; cần quyền vận hành riêng. |
| R04 | personal-workspace | Bật lịch crawl sau nghiệm thu và theo dõi hai chu kỳ thật | Dự định / Backlog (Medium) | `.delegate/tasks/2026-11-11-prompt-crawl-management/execution-report.md` mục 5. Phụ thuộc R02, R03 và quyết định bật scheduler từ người dùng; theo dõi worker catch-up múi giờ Asia/Ho_Chi_Minh. |
| R05 | personal-workspace | Củng cố bốn điểm P2 của crawl worker và manifest | Dự định / Backlog (Low) | Execution report mục 5: slotDate cho cron tùy chỉnh; lease item khi media >60s; cancelling giữ lease/checkpoint; hash thêm ambiguous/packSlug/childKey/media sha256. |
| R07 | personal-workspace | Chốt và lập kế hoạch ghép, preview, render YouTube Studio phần 3 | Dự định / Backlog (Medium) | Plan Muse phần 2 mục ngoài phạm vi; `personal-workspace/docs/youtube-studio/youtube-studio-platform-plan.md` mục 11. Chốt demo/final và tiêu chí trước khi triển khai; không sao chép phần Muse đã có. |
| R08 | personal-workspace | Duyệt thiết kế agent học English dùng DeepSeek | Dự định / Backlog (Medium) | `personal-workspace/docs/plans/english-agent-plan.md` và `design-system.md` mục 10. Đề xuất chưa triển khai; chốt nghiệp vụ, đánh giá đầu vào, lưu tiến độ, quyền và chi phí. Thay thế hướng agent ghi chú chung cũ. |
| R09 | personal-workspace | Triển khai bản đầu English sau khi duyệt | Dự định / Backlog (Medium) | `personal-workspace/docs/plans/english-agent-plan.md`; phụ thuộc R08 được phê duyệt. |
| R10 | personal-workspace | Hoàn thiện Lịch cá nhân và tích hợp nguồn thật | Dự định / Backlog (Medium) | `personal-workspace/docs/plans/menu-development-plan.md` mục 4. Đối chiếu code hiện tại trước; chỉ làm phần lịch cá nhân tích hợp, không tạo lại Hôm nay/Tasks. |
| R11 | personal-workspace | Mở rộng Tài nguyên ngoài kho prompt đã triển khai | Dự định / Backlog (Low) | Menu plan mục 5; đối chiếu module resources hiện có, chỉ bổ sung liên kết/file/preview chưa có. |
| R12 | personal-workspace | Nhập lộ trình và theo dõi học AI Engineer trên app | Dự định / Backlog (Medium) | `personal-workspace/build-roadmap.md` giai đoạn 5. Nhập giữ cấu trúc, tiến độ do người dùng tự xác nhận. |
| R13 | personal-workspace | Kết nối bài học với ý tưởng và video YouTube | Dự định / Backlog (Low) | Build roadmap giai đoạn 6; phụ thuộc module học. Liên kết dữ liệu gốc, không tự đồng bộ trạng thái hoàn thành. |
| R14 | personal-workspace | Chốt máy chủ tại nhà và phương án triển khai production | Dự định / Backlog (Medium) | `personal-workspace/docs/youtube-studio/youtube-studio-platform-plan.md` mục 7–9 và build roadmap giai đoạn 3. Docker local đã có; còn phương án phần cứng/remote/backup/HTTPS/CI-CD. |
| R15 | personal-workspace | Đưa các pipeline Vietsub, Tin tức và Blender lên Studio | Dự định / Backlog (Low) | Platform plan mục 4, 8; chia checklist theo adapter/pipeline, giữ gate duyệt. |
| R16 | personal-workspace | Rà lại hướng AI Studio cũ trước khi giữ các mốc agent viết code | Dự định / Backlog (Low) | Build roadmap giai đoạn 9–10 so với `english-agent-plan.md` mục 1. Xác nhận nhu cầu trước khi triển khai. |
| R17 | personal-workspace | Lập kế hoạch số liệu và vận hành dài hạn | Dự định / Backlog (Low) | Build roadmap giai đoạn 11–12: số liệu, bảo mật, backup/restore, bảo trì theo nhu cầu. |
| R18 | youtube-channel | Hoàn thiện leaf-picnic sau khi thay c02 | Dự định / Backlog (Medium) | `youtube-channel/remotion/pipeline/ai-muse/roadmap.md` mục 2: render lại, xem hết, kiểm c02→c03 và macaron tím. |
| R19 | youtube-channel | Tạo và render bản tiếng Anh hide-and-seek-by-log | Dự định / Backlog (Medium) | Cùng roadmap mục 2; bản vi đã có, chỉ còn en và nghiệm thu. |
| R20 | youtube-channel | Sản xuất tasty-float từ kịch bản hiện có | Dự định / Backlog (Medium) | Cùng roadmap mục 2: clip → composition → render → xem duyệt. |
| R21 | youtube-channel | Sản xuất watermelon-cart từ kịch bản hiện có | Dự định / Backlog (Medium) | Cùng roadmap mục 2: clip → composition → render → xem duyệt. |
| R22 | youtube-channel | Thêm công cụ soát clip và continuity cho pipeline Muse lab | Dự định / Backlog (Medium) | AI Muse roadmap mục 3: bảng khung hình/chỗ nối và đưa `noi_tiep` vào prompt. |
| R23 | youtube-channel | Tạo composition AI dùng chung | Dự định / Backlog (Low) | AI Muse roadmap mục 3: danh sách clip, crossfade, phụ đề tùy chọn. |
| R25 | youtube-channel | Hoàn thiện và nghiệm thu video Khóa Lỗ Ban | Dự định / Backlog (Medium) | Phụ thuộc R24: sửa mô hình, kiểm vạch ráp, duyệt draft, chọn/bỏ SFX, render 1080x1920, ghép và kiểm loop cuối. |
| R26 | youtube-channel | Tái sử dụng và tự động hóa pipeline Blender | Dự định / Backlog (Low) | Blender roadmap mục 4: thư viện chung, một lệnh render, đối chiếu ảnh/render. |
| R27 | youtube-channel | Nghiệm thu Vietsub một video thật và một video dài | Dự định / Backlog (Medium) | `youtube-channel/remotion/pipeline/vietsub/roadmap.md`: xem hết đầu-cuối, đo Whisper và chất lượng bản dịch video ≥10 phút. |
| R28 | youtube-channel | Củng cố dịch dài và kiểm tra SRT | Dự định / Backlog (Medium) | Vietsub roadmap mục việc tiếp theo: chia khối, kiểm số câu/mốc giờ, retry giới hạn và bước duyệt. |
| R29 | youtube-channel | Bổ sung phụ đề song ngữ, Remotion captions và lồng tiếng offline | Dự định / Backlog (Low) | Vietsub roadmap mục việc tiếp theo; phụ thuộc chất lượng SRT. |
| R30 | youtube-channel | Hoàn tất chuẩn bị font và giọng offline | Dự định / Backlog (Low) | `youtube-channel/notes/offline-font-and-voice-remotion.md`: deps/model/font local, VieNeu uv sync, thử khi ngắt mạng, lưu cache ngoài Git. |
| R31 | youtube-channel | Chuẩn hóa composition và phụ đề tin tức | Dự định / Backlog (Low) | `youtube-channel/remotion/pipeline/news-review/roadmap.md`: thư viện ui.tsx dùng chung, WordBoundary nếu cần. |
| R32 | youtube-channel | Thiết kế bản đầu pipeline phân tích ảnh/video thành storyboard | Dự định / Backlog (Low) | `youtube-channel/notes/ai-pipeline-design.md`: phân tích/kịch bản/storyboard/prompt; cần duyệt phạm vi trước. |
| R33 | youtube-channel | Chọn hướng video theo chủ đề và stock cho TikTok | Dự định / Backlog (Low) | `youtube-channel/notes/video-production-ideas.md`: khảo sát/quyết định hướng đi. |
| R34 | ai-engineer-roadmap | Thực hiện lộ trình học AI Engineer theo từng phần | Dự định / Backlog (Medium) | `ai-engineer-roadmap/ai-engineer-study-plan.md`: 8 phần và ML tùy chọn; giữ 1 exercise project lớn dần. |
| R35 | english-learning | Bắt đầu và theo dõi lộ trình tiếng Anh từ nền tảng | Dự định / Backlog (Medium) | `english-learning/english-from-scratch-study-plan.md`: phát âm, từ vựng, ngữ pháp, nghe/nói, đọc/viết. |
| R36 | claude-ai-learning | Học Claude theo sáu phần và xác nhận phần đã biết | Dự định / Backlog (Medium) | `claude-ai-learning/learn-claude-study-plan.md`: Claude.ai, Code, skills, MCP, hooks/subagents, headless/SDK. |
| R37 | youtube-channel | Thực hiện kế hoạch xây kênh và lịch sản xuất | Dự định / Backlog (Medium) | `youtube-channel/youtube-channel-plan.md`: chọn hướng, thiết lập, video đầu, lịch đăng, số liệu. |
| R38 | cv-job-search | Bổ sung thông tin kinh nghiệm còn thiếu cho CV | Dự định / Backlog (Medium) | `cv-job-search/past-projects/open-questions.md`: câu 1 (công ty, chức danh, thời gian), câu 4 (số liệu), câu 5 (xác nhận suy luận) cần người dùng trả lời. (Các câu 2, 3, 6, 7, 8, 9, 10 đã xong). |
| R39 | cv-job-search | Hoàn thiện CV và kế hoạch ứng tuyển | Dự định / Backlog (Medium) | `cv-job-search/cv-job-search-plan.md`: vị trí mục tiêu, hoàn thiện CV, hồ sơ online, phỏng vấn; phụ thuộc R38. |
| R40 | repo-tooling | Đối chiếu kế hoạch WSL với môi trường đã cài | Dự định / Backlog (Low) | `docs/setup/wsl/development-plan.md`: xác minh phần còn thiếu về chạy web/render/tài nguyên trên WSL 2. |
| R41 | repo-tooling | Kiểm chứng cách ly nhiều tài khoản agy trong WSL | Dự định / Backlog (Low) | `docs/setup/wsl/multi-agy-accounts-plan.md`: kiểm chứng keyring/cấu hình cách ly trước khi mở rộng. |
| R42 | repo-tooling | Review các đề xuất skill chưa cài theo nhu cầu hiện tại | Dự định / Backlog (Low) | `ai-engineer-roadmap/skill-proposals.md`, `cv-job-search/skill-proposals.md`, `youtube-channel/notes/skill-proposals.md`. Review và chỉ cài khi người dùng đồng ý. |

---

## 5. Đã loại hoặc phải tránh tạo trùng

- **Auth, Database & Quản trị**: Báo cáo `docs/superpowers/plans/2026-11-08-personal-workspace-auth-progress.md` xác nhận hoàn thành (1 admin duy nhất, Better Auth, Prisma 7).
- **Tasks UI & Hôm nay**: `.delegate/tasks/2026-11-11-today-tickets/plan.md` xác nhận xong, commit `3b270b8`, `01adcef`.
- **Crawl prompt T1–T8 kỹ thuật**: Đã hoàn thành nghiệm thu kỹ thuật; hiện chỉ còn sửa P1 MIME/locator offline trong R02 và vận hành mạng R03/R04.
- **Docker Compose**: Môi trường local web + PostgreSQL 17 đã hoạt động ổn định; Paperclip đã tắt theo yêu cầu.
- **Agent DeepSeek ghi chú chung cũ**: Đã thay bằng đề xuất agent học English (`english-agent-plan.md`), không tạo ticket trùng.

---

## 6. Giới hạn kiểm tra

Rà soát tập trung vào tài liệu kế hoạch/roadmap, ghi chú ý tưởng, thư mục phân công `.delegate/` và các bằng chứng/commit hoàn thành trên nhánh `main`. Không đọc dữ liệu cá nhân hay secret; không tự ý bật worker, crawl mạng ngoài hay kích hoạt scheduler.
