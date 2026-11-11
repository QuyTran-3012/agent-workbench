# Danh sách việc còn lại trong repo — 2026-11-11

Đích nhập: http://localhost:3010/tasks. Đây là danh sách ứng viên đã rà soát tài liệu, code Tasks, báo cáo và lịch sử Git; chưa đối chiếu ticket đang có trên web và chưa tạo ticket. Phải kiểm tra lại trạng thái ở thời điểm nhập vì repo đang có nhiều phiên làm việc và thay đổi chưa commit.

## Cách nhập

- Mỗi dòng bảng là một ticket; các bước nhỏ trong cùng đầu ra đưa vào checklist. Không biến từng dòng checklist học tập thành ticket riêng.
- `Cần làm` dùng `to_do`; `Dự định` dùng `backlog`. Đây là phân loại đề xuất, không khẳng định người dùng đã duyệt triển khai. Chưa gán hạn hoặc người thực hiện.
- Nhãn: tên project và `repo-audit-2026-11-11`; thêm `needs-confirmation` nếu cần quyết định, `proposed` nếu là đề xuất. Dùng loại task/improvement phù hợp khả năng hiện có.
- Description phải có mã Rxx, nguồn tương đối + mục, trạng thái bằng chứng, đầu ra/tiêu chí nghiệm thu và phụ thuộc. Các đường dẫn bên dưới tính từ gốc repo.
- Không thực thi công việc trong ticket trong đợt nhập này. Không bật scheduler, crawl, gọi AI trả phí, render hoặc đăng video.

## Danh sách nhập

| Mã | Nhóm | Tiêu đề ticket | Phân loại / ưu tiên | Nguồn và đầu ra cần giữ trong mô tả |
|---|---|---|---|---|
| R01 | personal-workspace | Backup và pilot import kho prompt thật | Cần làm / high | `.delegate/tasks/2026-11-11-prompt-crawl-management/import-live.brief.md`: xác minh DB, backup hợp lệ, dry-run mới, pilot ≤20 prompt/nguồn và ≤500 MiB; qua gate mới import toàn bộ. Kiểm tra báo cáo mới trước khi tạo vì việc đã được giao. |
| R02 | personal-workspace | Hoàn tất import legacy bốn nguồn và nghiệm thu trên web | Cần làm / high | Cùng brief R01; phụ thuộc pilot đạt. Đối soát record/media, idempotency, quyền xem và phát media; giữ legacy chỉ đọc và scheduler tắt. Không coi dry-run 16.154 prompt là import thành công. |
| R03 | personal-workspace | Smoke test mạng thật giới hạn nhỏ cho bốn nguồn crawl | Dự định / medium | `prompt-crawl-acceptance.md`, `prompt-crawl-runbook.md` trong personal-workspace; phần còn chờ vận hành. Ghi kết quả mỗi nguồn và challenge đăng nhập nếu có; cần quyền vận hành riêng, không đi kèm import offline. |
| R04 | personal-workspace | Bật lịch crawl sau nghiệm thu và theo dõi hai chu kỳ thật | Dự định / medium | `.delegate/tasks/2026-11-11-prompt-crawl-management/execution-report.md` mục 5; phụ thuộc R02/R03 và quyết định bật lịch; kiểm một lần worker tắt/mở và catch-up, múi giờ Asia/Ho_Chi_Minh. |
| R05 | personal-workspace | Củng cố bốn điểm P2 của crawl worker và manifest | Dự định / low | Execution report mục 5: slotDate cho cron tùy chỉnh; lease item khi media >60s; cancelling giữ lease/checkpoint; hash thêm ambiguous/packSlug/childKey/media sha256. Kiểm code hiện tại trước, chỉ giữ phần chưa được sửa. |
| R06 | personal-workspace | Kiểm chứng Muse thật từ web, gồm chế độ ẩn và retry | Cần làm / high | `personal-workspace/context.md` đoạn hiện trạng; `docs/superpowers/plans/2026-11-10-youtube-studio-muse-part-2-muse.md` Task 9. Đã có code phần 1+2, còn thiếu bằng chứng chạy thật trên máy người dùng; không tạo ticket triển khai lại module. |
| R07 | personal-workspace | Chốt và lập kế hoạch ghép, preview, render YouTube Studio phần 3 | Dự định / medium | Plan Muse phần 2 mục ngoài phạm vi; `personal-workspace/youtube-studio-platform-plan.md` mục 11. Chốt demo/final và tiêu chí trước khi triển khai; không sao chép phần Muse đã có. |
| R08 | personal-workspace | Duyệt thiết kế agent học English dùng DeepSeek | Cần làm / medium | `personal-workspace/english-agent-plan.md` và `design-system.md` mục 10. Đề xuất chưa triển khai; chốt nghiệp vụ, đánh giá đầu vào, lưu tiến độ, quyền và chi phí. Thay thế hướng agent ghi chú chung cũ, không tạo hai sản phẩm trùng. |
| R09 | personal-workspace | Triển khai bản đầu English sau khi duyệt | Dự định / medium | `personal-workspace/english-agent-plan.md`; phụ thuộc R08. Checklist lấy các mốc và nghiệm thu trong nguồn, không suy ra đã cho phép thay menu/quyền/code. |
| R10 | personal-workspace | Hoàn thiện Lịch cá nhân và tích hợp nguồn thật | Dự định / medium | `personal-workspace/menu-development-plan.md` mục 4; kiểm route/code hiện tại trước. Chỉ còn phạm vi chưa làm, không tạo lại Tasks/Hôm nay. |
| R11 | personal-workspace | Mở rộng Tài nguyên ngoài kho prompt đã triển khai | Dự định / low | Menu plan mục 5; đối chiếu module resources hiện có. Chỉ ghi liên kết/file/preview và quyền chưa có, không lập lại kho prompt/crawl. |
| R12 | personal-workspace | Nhập lộ trình và theo dõi học AI Engineer trên app | Dự định / medium | `personal-workspace/build-roadmap.md` giai đoạn 5. Nhập giữ cấu trúc, tiến độ do người dùng xác nhận; theo quy tắc project nguồn. |
| R13 | personal-workspace | Kết nối bài học với ý tưởng và video YouTube | Dự định / low | Build roadmap giai đoạn 6; phụ thuộc module học. Liên kết dữ liệu gốc, không tự đồng bộ trạng thái hoàn thành học/video/ticket. |
| R14 | personal-workspace | Chốt máy chủ tại nhà và phương án triển khai production | Dự định / medium | `personal-workspace/youtube-studio-platform-plan.md` mục 7–9 và build roadmap giai đoạn 3. Docker local đã có; còn OS/phần cứng/truy cập từ xa/backup/HTTPS/CI-CD theo phương án được chọn. Không mặc định thuê VPS. |
| R15 | personal-workspace | Đưa các pipeline Vietsub, Tin tức và Blender lên Studio | Dự định / low | Platform plan mục 4, 8; chia checklist theo adapter/pipeline, giữ gate duyệt; không nhận các mục “sắp có” là đã dùng được. |
| R16 | personal-workspace | Rà lại hướng AI Studio cũ trước khi giữ các mốc agent viết code | Dự định / low | Build roadmap giai đoạn 9–10 so với english-agent-plan.md mục 1. Cần xác nhận hướng cũ còn cần không; chưa tạo ticket triển khai agent code khi chưa chốt. |
| R17 | personal-workspace | Lập kế hoạch số liệu và vận hành dài hạn | Dự định / low | Build roadmap giai đoạn 11–12: số liệu, bảo mật, backup/restore, bảo trì theo nhu cầu; loại phần đã có trong nghiệm thu hiện hành. |
| R18 | youtube-channel | Hoàn thiện leaf-picnic sau khi thay c02 | Cần làm / medium | `youtube-channel/remotion/pipeline/ai-muse/roadmap.md` mục 2: render lại, xem hết, kiểm c02→c03 và macaron tím; một ticket kèm ba mục checklist. |
| R19 | youtube-channel | Tạo và render bản tiếng Anh hide-and-seek-by-log | Cần làm / medium | Cùng roadmap mục 2; bản vi đã có, chỉ còn en và nghiệm thu. |
| R20 | youtube-channel | Sản xuất tasty-float từ kịch bản hiện có | Dự định / medium | Cùng roadmap mục 2: clip → composition → render → xem duyệt. Không tạo lại kịch bản/mẫu đã tick. |
| R21 | youtube-channel | Sản xuất watermelon-cart từ kịch bản hiện có | Dự định / medium | Cùng roadmap mục 2; clip/composition/render và xem duyệt, kịch bản/mẫu đã có. |
| R22 | youtube-channel | Thêm công cụ soát clip và continuity cho pipeline Muse lab | Dự định / medium | AI Muse roadmap mục 3: bảng khung hình/chỗ nối và đưa noi_tiep vào prompt. Phân biệt Python lab với driver Muse web, kiểm từng nơi trước khi đánh giá thiếu. |
| R23 | youtube-channel | Tạo composition AI dùng chung | Dự định / low | AI Muse roadmap mục 3: danh sách clip, crossfade, phụ đề tùy chọn thay copy composition từng video. Liên hệ R07 để tránh hai giải pháp trùng. |
| R24 | youtube-channel | Xác nhận lại cơ cấu Khóa Lỗ Ban Mẫu 28 | Cần làm / high | `youtube-channel/remotion/pipeline/3d-blender/roadmap.md` mục 2: người dùng báo sai kiểu khóa; cần chốt ảnh/cơ cấu trước khi sửa params/model/check/animate. Gắn needs-confirmation. |
| R25 | youtube-channel | Hoàn thiện và nghiệm thu video Khóa Lỗ Ban | Dự định / medium | Phụ thuộc R24: sửa mô hình, kiểm vạch ráp, duyệt draft, chọn/bỏ SFX, render 1080x1920, ghép và kiểm loop cuối. Không tự tải SFX hoặc upload. |
| R26 | youtube-channel | Tái sử dụng và tự động hóa pipeline Blender | Dự định / low | Blender roadmap mục 4: thư viện chung, một lệnh render, đối chiếu ảnh/render; chốt nguồn SFX nếu cần. Video 3D tiếp theo chỉ là đề xuất sau khi mẫu đầu đạt. |
| R27 | youtube-channel | Nghiệm thu Vietsub một video thật và một video dài | Cần làm / medium | `youtube-channel/remotion/pipeline/vietsub/roadmap.md` trạng thái: xem hết đầu-cuối, đo Whisper và chất lượng bản dịch video ≥10 phút. |
| R28 | youtube-channel | Củng cố dịch dài và kiểm tra SRT | Dự định / medium | Vietsub roadmap mục việc tiếp theo và `improvement-proposals.md`: chia khối, kiểm số câu/mốc giờ, retry giới hạn và bước duyệt. Kiểm lại code vì đề xuất có thể cũ. |
| R29 | youtube-channel | Bổ sung phụ đề song ngữ, Remotion captions và lồng tiếng offline | Dự định / low | Vietsub roadmap mục việc tiếp theo; checklist ba nhánh, phụ thuộc chất lượng SRT. Giữ thời gian thoại và giấy phép giọng. |
| R30 | youtube-channel | Hoàn tất chuẩn bị font và giọng offline | Dự định / low | `youtube-channel/notes/offline-font-and-voice-remotion.md` checklist: deps/model/font local, VieNeu chưa uv sync theo ghi chú, thử khi ngắt mạng, lưu cache ngoài Git và giữ license. Xác minh hiện trạng trước. |
| R31 | youtube-channel | Chuẩn hóa composition và phụ đề tin tức | Dự định / low | `youtube-channel/remotion/pipeline/news-review/roadmap.md` việc tiếp theo: thư viện ui.tsx dùng chung, WordBoundary nếu cần và thử nguồn báo khác. |
| R32 | youtube-channel | Thiết kế bản đầu pipeline phân tích ảnh/video thành storyboard | Dự định / low | `youtube-channel/notes/ai-pipeline-design.md` bản đầu chỉ phân tích/kịch bản/storyboard/prompt, chưa gọi API tạo video; cần duyệt phạm vi trước. |
| R33 | youtube-channel | Chọn hướng video theo chủ đề và stock cho TikTok | Dự định / low | `youtube-channel/notes/video-production-ideas.md` mục từ chủ đề đến TikTok: chưa có pipeline; đây là quyết định/khảo sát, không tự chọn công cụ trả phí. |
| R34 | ai-engineer-roadmap | Thực hiện lộ trình học AI Engineer theo từng phần | Dự định / medium | `ai-engineer-roadmap/ai-engineer-study-plan.md`: checklist theo 8 phần và ML tùy chọn; các ô chưa tick là tiến độ chưa xác nhận. Một ticket điều phối; chỉ tách từng phần nếu app không phù hợp checklist dài. Giữ một exercise project theo AGENTS.md. |
| R35 | english-learning | Bắt đầu và theo dõi lộ trình tiếng Anh từ nền tảng | Dự định / medium | `english-learning/english-from-scratch-study-plan.md`: phát âm, từ vựng, ngữ pháp, nghe/nói, đọc/viết, kiểm trình độ. Không tự đặt trình độ/hạn hoặc coi toàn bộ là việc làm ngay; phân biệt học cá nhân với xây app English R08/R09. |
| R36 | claude-ai-learning | Học Claude theo sáu phần và xác nhận phần đã biết | Dự định / medium | `claude-ai-learning/learn-claude-study-plan.md`: Claude.ai, Code, skills, MCP, hooks/subagents, headless/SDK. Repo đã có setup không chứng minh người dùng đã học xong; không tạo ticket cài lại. |
| R37 | youtube-channel | Thực hiện kế hoạch xây kênh và lịch sản xuất | Dự định / medium | `youtube-channel/youtube-channel-plan.md`: chọn hướng, thiết lập, video đầu, lịch đăng, số liệu, kiếm tiền khi đủ điều kiện. Gộp thành checklist, liên kết video cụ thể R18–R21 để tránh trùng. Không tự đăng/công khai. |
| R38 | cv-job-search | Bổ sung thông tin kinh nghiệm còn thiếu cho CV | Cần làm / medium | `cv-job-search/past-projects/open-questions.md`: chỉ các câu 1/4/5 chưa tick; cần người dùng xác nhận công ty/chức danh/thời gian, số liệu và hai suy luận. Không chép thông tin cá nhân vào ticket. |
| R39 | cv-job-search | Hoàn thiện CV và kế hoạch ứng tuyển | Dự định / medium | `cv-job-search/cv-job-search-plan.md`: vị trí mục tiêu, CV, hồ sơ online, theo dõi ứng tuyển, phỏng vấn, offer. Phụ thuộc R38 cho dữ kiện CV; không mặc định CV chưa tồn tại, không đưa dữ liệu CV riêng tư vào description. |
| R40 | repo-tooling | Đối chiếu kế hoạch WSL với môi trường đã cài | Dự định / low | `docs/setup/wsl/development-plan.md` cũ ghi chưa triển khai, nhưng personal-workspace/memory.md ghi Docker/WSL đã có. Chỉ ticket xác minh phần còn thiếu về chạy web/render/tài nguyên; không tạo lại việc cài WSL mặc định. |
| R41 | repo-tooling | Kiểm chứng cách ly nhiều tài khoản agy trong WSL | Dự định / low | `docs/setup/wsl/multi-agy-accounts-plan.md`: cần xác minh keyring/cấu hình, thử hai tài khoản và chứng minh cách ly trước khi mở rộng. Không cài hay đăng nhập trong đợt nhập Tasks. |
| R42 | repo-tooling | Review các đề xuất skill chưa cài theo nhu cầu hiện tại | Dự định / low | `ai-engineer-roadmap/skill-proposals.md`, `cv-job-search/skill-proposals.md`, `youtube-channel/notes/skill-proposals.md`; tech-resume-optimizer đã cài ngày 11/11, không tạo lại. Chỉ review/chọn, cài sau khi được đồng ý. |

## Đã loại hoặc phải tránh tạo trùng

- Auth/database, quyền module, admin UI: báo cáo `docs/superpowers/plans/2026-11-08-personal-workspace-auth-progress.md` xác nhận đã hoàn thành.
- Tasks List/Detail/Kanban và Hôm nay: `.delegate/tasks/2026-11-11-today-tickets/plan.md` xác nhận xong, commit `3b270b8`; commit `01adcef` đóng kế hoạch. Menu plan cũ còn checkbox trống không phải bằng chứng thiếu tính năng.
- Crawl prompt T1–T8 phần kỹ thuật: có acceptance/execution report và code mới; chỉ giữ thiếu vận hành và P2 chưa sửa. Review report cũ phải đọc cùng import-live.brief.md và commit `97d6757` để không mở lại năm blocker đã sửa.
- YouTube Studio phần 1+2 đã có code; giữ kiểm chứng thật và phần 3. Không coi mọi dòng của spec/plan cũ là TODO.
- Docker Compose local đã có. Không khởi động lại Paperclip (đã tắt theo yêu cầu).
- Agent DeepSeek ghi chú chung đã được thay hướng bằng English; không nhập thành hai dự án.
- Không tạo ticket “Commit” riêng chỉ vì roadmap pipeline còn checkbox Commit; trạng thái Git và quyền commit phải xét theo từng công việc.
- Graphify/Archify cập nhật khi cần tra cứu là hoạt động theo nhu cầu, không tự biến thành việc ưu tiên.

## Giới hạn kiểm tra

Rà soát tập trung tài liệu kế hoạch/roadmap, ghi chú ý tưởng, .delegate và các nguồn xác nhận hoàn thành; không kiểm thử toàn bộ tính năng, không đọc secret/PDF/DOCX, không xác nhận tiến độ học cá nhân. Các mục dài hạn là dự định có nguồn, không phải lịch đã cam kết. Khi nhập phải đọc thêm nguồn, đối chiếu web và bỏ các dòng đã được hoàn thành trong phiên khác.
