# Design Architecture — Personal Workspace

> Bản đề xuất v0.1, ngày 2026-11-08. Kiến trúc mục tiêu theo [roadmap](build-roadmap.md); phần đã chạy ghi ở các dòng cập nhật bên dưới. Giao diện theo [design-system.md](design-system.md).

**Cập nhật triển khai auth (2026-11-08):** đã có Better Auth 1.7.18 + Prisma7.10.1 trên PostgreSQL local. Theo [spec đã duyệt](../docs/superpowers/specs/2026-11-08-personal-workspace-auth-database-design.md), đăng ký email/mật khẩu mở công khai, user chỉ có Hôm nay/Cài đặt mặc định; một admin bật/tắt module. Workspace/Membership trong kiến trúc mục tiêu bên dưới chưa triển khai. Chưa có Docker/CI/CD/production trong phần auth này.

## 1. Mục tiêu và ranh giới

Cập nhật Tasks 2026-11-11: Description giữ prompt thực thi, `assignedAgent` là slug nullable độc lập với chủ sở hữu. Agent dùng tool repo để đọc theo mã ticket, claim bằng expectedVersion trong transaction rồi nộp báo cáo cho review. Tên agent chỉ định tuyến; API vẫn xác thực session và cô lập theo owner. Không có worker tự thực thi ticket hoặc tự mở IDE.

Cập nhật API token Tasks: session trình duyệt phát hành/thu hồi token; database lưu hash SHA-256, quyền planner/executor, agent và hạn dùng. API bearer kiểm user/module/owner hiện tại; executor chỉ thao tác task đúng assignment và không được Done/đổi prompt/giao lại. Điều kiện assignment được kiểm dưới khóa transaction khi ghi. Tool lưu token local bằng Windows DPAPI ngoài Git hoặc đọc biến môi trường; không tự tìm cookie trình duyệt.

Một ứng dụng phục vụ ba module: YouTube, AI Engineer và AI Studio. Bản đầu đạt mốc B: học theo lộ trình, quản lý video và tạo ý tưởng từ bài học; thêm xử lý nền và AI ở các mốc sau.

Ưu tiên một người dùng chính, có nhiều kênh. Chuẩn bị ranh giới workspace, chưa triển khai mọi chức năng cộng tác. Không tự upload, đăng, lên lịch đăng hoặc bình luận YouTube.

## 2. Quyết định kiến trúc ban đầu

| Quyết định | Lý do | Khi xem xét lại |
|---|---|---|
| Một ứng dụng Next.js chia module | Triển khai và sửa tính năng gọn, giữ ranh giới nghiệp vụ | Khi một module cần tài nguyên hoặc vòng đời triển khai riêng |
| PostgreSQL + Prisma | Dữ liệu quan hệ và transaction | Khi đo được giới hạn thực tế |
| Kho file S3-compatible | File lớn có vòng đời khác bản ghi nghiệp vụ | Chốt nhà cung cấp theo dung lượng/chi phí |
| Docker Compose trên một VPS | Phù hợp mốc đầu, dễ tái lập | Khi cần khả năng chịu lỗi hoặc nhiều máy |
| GitHub Actions + GHCR | Kiểm tra và phân phối image theo commit | Khi hạ tầng hoặc quyền repo thay đổi |
| Worker video tách tiến trình | Không giữ request web trong thời gian render | Bổ sung từ giai đoạn 7 |
| Chạy code AI trên hạ tầng cô lập riêng | Không cấp quyền máy chủ thật cho code sinh ra | Chọn giải pháp ở giai đoạn 10 |

Các quyết định là baseline đề xuất. Chưa khóa phiên bản framework, thư viện đăng nhập, VPS, storage hoặc nhà cung cấp AI.

## 3. Sơ đồ thành phần mục tiêu

Nhãn “sau” là thành phần chưa cần ở mốc B.

```mermaid
flowchart LR
    U[Trình duyệt] --> P[Reverse proxy HTTPS]
    P --> W[Next.js: UI và API]
    W --> DB[(PostgreSQL)]
    W --> F[Kho file riêng tư]
    W -. mục tiêu .-> Q[PostgreSQL / pg-boss]
    Q --> V[Worker video]
    V --> F
    W -. sau .-> AI[Cổng gọi model AI]
    W -. sau .-> O[Điều phối AI Studio]
    O --> S[Môi trường code cô lập]
    S --> R[Diff, kiểm thử và preview]
    R --> A[Người dùng duyệt]
    A --> G[Git / pull request]
    G --> CI[CI/CD]
    CI --> W
```

Không xem sơ đồ này là bằng chứng đã cài pg-boss, kết nối API hay triển khai sandbox. Worker video và môi trường chạy code tùy ý có mức tin cậy khác nhau, không dùng chung quyền.

## 4. Ranh giới module và cấu trúc code dự kiến

```text
src/
  app/                  route, layout và handler mỏng
  modules/
    workspace/          thành viên và quyền
    engineering-studio/ bài học, tiến độ, bài tập; đã gộp menu Roadmap cũ
    youtube/            kênh, ý tưởng, video, kịch bản
    content-links/      liên kết bài học với ý tưởng video
    assets/             metadata và cấp quyền file
    jobs/               hợp đồng tác vụ và trạng thái (sau)
    ai/                 adapter model, ngữ cảnh, chi phí (sau)
    studio/             đề xuất thay đổi code (sau)
  components/           UI dùng chung
  server/               database, phiên, logging và adapter hạ tầng
workers/                điểm chạy worker tin cậy (sau)
infra/                  Docker và cấu hình triển khai
tests/                  kiểm thử tích hợp và luồng chính
```

Đây là cấu trúc dự kiến trong thư mục dự án, chưa tạo code. Route/component không truy cập bảng của module khác tùy tiện. Nghiệp vụ đi qua service của module; module content-links điều phối việc nối học tập với YouTube. Thành phần chia sẻ chỉ chứa phần thực sự dùng chung.

## 5. Dữ liệu và quyền truy cập

- Tiến độ học trên web thuộc database; nội dung lộ trình nguồn vẫn thuộc file Markdown trong dự án học.
- Bộ nhập có định danh ổn định, xem trước và đối chiếu thay đổi; nhập lại không nhân đôi hoặc làm mất tiến độ.
- Khi tạo ý tưởng từ bài học, lưu liên kết và bản tóm tắt tại thời điểm tạo. Sửa ý tưởng không sửa tiến độ học.
- Bản kịch bản có lịch sử; cập nhật dùng phiên bản đầu vào để phát hiện ghi đè do mở nhiều tab.
- Đối tượng nghiệp vụ thuộc workspace. Mọi đọc/ghi phải xác thực phiên và quyền trên server, kể cả khi gọi trực tiếp handler.
- File riêng tư; URL truy cập có hạn và kiểm tra quyền ở bước cấp URL. Khóa object không phải bằng chứng được truy cập.
- Không lưu video lớn trong database. Không lưu secret dạng rõ trong dữ liệu người dùng hoặc log.

Danh sách thực thể dự kiến nằm trong roadmap. Chưa chốt cột, kiểu dữ liệu, index hay RLS trong tài liệu này; trước khi thiết kế schema/migration phải đọc skill PostgreSQL và đối chiếu phiên bản Prisma thực tế.

## 6. API và hợp đồng nghiệp vụ

Route có thể là Route Handler hoặc Server Action tùy luồng Next.js; cả hai dùng cùng service và kiểm tra quyền. REST handler cần thiết cho worker hoặc tích hợp ngoài, không tạo API công khai cho mọi component chỉ để đủ tầng.

| Nhóm thao tác dự kiến | Yêu cầu |
|---|---|
| Danh sách video/bài học | Lọc và phân trang có giới hạn; không trả toàn bộ tài nguyên |
| Lưu kịch bản/ghi chú | Validate phía server, kiểm tra phiên bản và xử lý xung đột |
| Tạo ý tưởng từ bài học | Có khóa chống gửi trùng; liên kết và ý tưởng lưu nhất quán |
| Cấp quyền upload/download | Kiểm tra workspace, loại/dung lượng và hạn truy cập |
| Tạo/hủy/thử lại tác vụ | Chỉ cho chuyển trạng thái hợp lệ, lưu lịch sử lần thử |

Lỗi trả mã ổn định và thông điệp tiếng Việt, có request ID khi cần hỗ trợ. Quy ước HTTP phân biệt chưa đăng nhập, không có quyền, không tìm thấy, dữ liệu không hợp lệ, xung đột và lỗi hệ thống. Không đưa stack trace/secret vào response.

## 7. Luồng xử lý quan trọng

### Học → ý tưởng video

Người dùng chọn bài học → xem nội dung sẽ dùng → chủ động tạo bản nháp → server kiểm tra quyền và chống trùng → lưu ý tưởng cùng liên kết → mở chi tiết ý tưởng. Hoàn thành bài học không tự tạo video.

### Xử lý video nền — giai đoạn 7

Web kiểm tra tham số và quyền → lưu tác vụ/hàng đợi với cơ chế đối soát khi ghi một bên thất bại → worker nhận loại tác vụ cho phép → tạo file tạm riêng → chạy công cụ → tải kết quả lên kho file → cập nhật trạng thái qua đường nội bộ có xác thực.

Tác vụ cần timeout, heartbeat, hủy tiến trình con, retry giới hạn và chống tạo kết quả trùng. Nếu worker trên máy cá nhân tắt thì tác vụ chờ hoặc được phục hồi. Chốt transaction chung hoặc transactional outbox và đối soát trước khi triển khai để tránh bản ghi đã lưu nhưng không được đưa vào hàng đợi.

Chốt ngày 2026-11-14, chưa triển khai: dùng pg-boss trên PostgreSQL làm bộ máy hàng đợi chung, chuyển Studio theo từng luồng, bắt đầu từ AI. Bốn queue Studio chạy ở bốn tiến trình riêng: Muse login/check tối đa 1 job, Muse clips 3 job, render 2 job, AI sinh/check kịch bản 3 job. Giới hạn tính toàn hệ thống dù có nhiều worker. Crawler giữ tiến trình, lease/checkpoint và scheduler riêng trong đợt đầu; sửa lỗi hiện có rồi đánh giá chuyển đổi riêng, không chạy hai bộ máy nhận cùng job.

pg-boss quản lý phân phối và retry; dữ liệu nghiệp vụ vẫn ở các bảng ứng dụng. Ghi kết quả phải kiểm tra quyền của lần chạy, chống tác dụng phụ trùng khi retry. Login/check và clips dùng chung khóa tài khoản Muse; chỉ một job sử dụng tài khoản tại một thời điểm. Giới hạn render bên trong từng job và tổng connection pool để bảo vệ tài nguyên dùng chung. Tách tiến trình không bảo đảm cách ly CPU/RAM/đĩa hoặc lỗi PostgreSQL. Kế hoạch triển khai và nghiệm thu: [worker-platform-plan.md](docs/plans/worker-platform-plan.md).

### Video triết lý (YouTube Studio)

Ý tưởng → job `philo_script` (queue `studio-ai`, structured output, kiểm trích dẫn) → người dùng sửa cảnh, tải ảnh và nhạc → job `philo_tts` (queue `studio-tts`, concurrency 1) gọi CIT VieNeu ở `127.0.0.1:8001` lấy audio và cue → snapshot `pipeline: "philosophy"` → render `muse_demo_render` (queue `studio-render`) bằng composition `PhilosophyVertical` 1080×1920, rồi `verifyRenderedMp4`. Audio cũ được phát hiện bằng `audioTextHash` (engine, giọng, tốc độ, lời đọc). Spec: `../docs/superpowers/specs/2026-11-15-studio-philosophy-pipeline-design.md`. Chưa có logo và tick.wav (chưa rõ giấy phép).

Danh sách giọng Studio (đã triển khai 2026-11-17): catalog CIT/ElevenLabs dùng chung; khả năng xuất hiện khi chọn giọng thuộc từng user qua `StudioVoicePreference.enabledVoiceIds` và `enabledVoiceEngines`. Settings đọc toàn bộ catalog để cấu hình; New/Detail chỉ đọc giọng bật ở cả hai cấp. Server kiểm tra khi đổi giọng mới; cấu hình giọng/audio của video hiện có không bị thay khi ẩn nguồn hoặc giọng. Toggle lưu riêng, không bị thao tác lưu mặc định/yêu thích ghi đè.

### AI Studio — giai đoạn 9–10

Chọn repo/file được phép → AI tạo đề xuất từ commit cụ thể → chạy trong môi trường riêng nếu cần → lưu diff và kết quả kiểm tra → người dùng xem preview/duyệt → tạo thay đổi Git → pipeline triển khai có kiểm soát.

Môi trường code không được gắn Docker socket, thư mục máy chủ, credential Git thật hoặc database production. Preview ở origin riêng, có hạn truy cập và không chia sẻ cookie của ứng dụng. Kiểm soát mạng, CPU/RAM/đĩa, thời gian, tiến trình và dọn môi trường sau khi chạy.

## 8. Docker, CI/CD và phục hồi

- Local dùng Compose cho PostgreSQL; production dùng image bất biến gắn commit, proxy HTTPS và volume bền vững.
- Pull request chạy kiểm tra kiểu, kiểm thử và build. Workflow lọc đường dẫn để sửa tài liệu/video ngoài app không gây build vô ích.
- Khi triển khai: lấy image → migration một lần có khóa/điều phối → cập nhật app → health check → ghi nhận phiên bản.
- Thay đổi database theo hướng tương thích; quay lại image không tự hoàn tác migration. Với migration phá hủy cần kế hoạch riêng trước khi chạy.
- Backup database và kho file ra ngoài VPS, thử khôi phục trên môi trường thử nghiệm. Chốt tần suất/retention và thời gian phục hồi trước khi dùng dữ liệu quan trọng.
- Log theo request/job ID, không ghi nội dung riêng tư mặc định; theo dõi uptime, dung lượng, lỗi và chi phí.
- Một VPS là điểm lỗi chung. Chưa đặt mục tiêu uptime hoặc không gián đoạn khi chưa có yêu cầu và ngân sách.

## 9. Archify và Graphify có vai trò gì?

| Công cụ | Vai trò đề xuất | Không dùng làm nguồn chuẩn |
|---|---|---|
| UI UX Pro Max | Tra cứu và đề xuất hệ thống UI trong design-system.md | Kết quả tra cứu chưa đối chiếu sản phẩm |
| Archify | Tạo HTML/SVG tương tác minh họa kiến trúc/luồng đã mô tả | Không thay các quyết định, lý do và ranh giới trong tài liệu này |
| Graphify | Lập bản đồ code/tài liệu, tìm quan hệ, đối chiếu thiết kế với triển khai | Không coi mọi cạnh suy luận là sự thật hoặc graph là kiến trúc mong muốn |

**Archify:** phù hợp để bổ sung sơ đồ architecture, sequence và dataflow sau khi có nội dung ổn định. Skill có quy trình render/validate; không phải công cụ thiết kế UI dashboard hay tự quyết định kiến trúc backend. Đã cài bản 3.2.0 riêng dự án và qua doctor. Ngày 2026-11-08 đã tạo sơ đồ kiến trúc mục tiêu (mục 3) và cây màn hình (theo design-system.md) trong `.archify/`; đây là bản dẫn xuất, không phải nguồn chuẩn.

**Graphify:** cài riêng tại `.claude/skills/graphify/`; công cụ chạy trong `.tools/graphify/.venv/`, không cài global. Graph chỉ quét phạm vi dự án được chọn, loại trừ skill vendored, môi trường cài đặt, secret và file sinh tự động. Phân biệt quan hệ trích xuất với quan hệ suy luận, ghi phiên bản/thời điểm tạo graph. Cài đặt không đồng nghĩa tự quét toàn repo hoặc gửi tài liệu cho model.

Nguồn đã kiểm tra ngày 2026-11-08: [Archify](https://github.com/tt-a1i/archify), [Graphify](https://github.com/graphify-labs/graphify). Chi tiết cài đặt và biến thể agent xem [tài liệu Graphify](../docs/skills/personal-workspace/graphify.md).

## 10. Điểm chưa chốt và kiểm chứng

| Cần chốt | Mốc |
|---|---|
| Ngân sách, tên miền, VPS, storage và yêu cầu phục hồi | Trước triển khai production |
| Phiên bản runtime/framework, thư viện đăng nhập | Khi khởi tạo code |
| Schema, migration, index và chính sách xóa dữ liệu | Trước tính năng lưu dữ liệu tương ứng |
| Worker video đặt ở đâu và giao thức kết nối | Giai đoạn 7 |
| Model AI, dữ liệu được gửi và hạn mức chi phí | Giai đoạn 8 |
| Nhà cung cấp/cơ chế sandbox, preview origin và quyền Git | Trước giai đoạn 10 |

Kiểm thử trọng tâm: cách ly workspace, nhập lộ trình nhiều lần, lưu đồng thời, chuyển trạng thái video, retry/hủy job, backup/restore và giới hạn sandbox. Graphify chỉ hỗ trợ tìm hiểu, không thay thế kiểm thử hoặc đọc nguồn khi cần xác minh.

## 11. Lịch sử quyết định

| Ngày | Quyết định | Trạng thái |
|---|---|---|
| 2026-11-08 | Hai file Markdown là nguồn thiết kế chính; sơ đồ/graph là tài liệu dẫn xuất | Baseline đề xuất |
| 2026-11-08 | Một ứng dụng chia module, worker video và sandbox thêm sau | Theo roadmap, chưa triển khai |
| 2026-11-08 | Graphify và Archify cài riêng dự án; Paperclip chạy ngoài repo với database riêng | Công cụ hỗ trợ đã cài, chưa tích hợp vào ứng dụng |
| 2026-11-14 | Chọn pg-boss/PostgreSQL; bốn tiến trình Studio có giới hạn toàn hệ thống 1/3/2/3; crawler độc lập, giữ cơ chế hiện có trong đợt đầu | Đã chốt hướng, chưa triển khai |
