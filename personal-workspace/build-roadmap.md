# Lộ trình xây dựng Personal Workspace

> Ngày lập: 2026-11-08. Trạng thái: đang triển khai (2026-11-10: đã có auth/database local, Docker Compose, YouTube Studio phần 1). Bảng theo dõi ở mục 17 do người dùng điền.
>
> Mục tiêu: xây một website phục vụ học AI Engineer, sản xuất nội dung YouTube và dùng AI để phát triển website ngay trong hệ thống. Có database, Docker, CI/CD và đường mở rộng rõ ràng.
>
> Cách dùng: làm theo thứ tự, hoàn thành tiêu chí nghiệm thu rồi mới tick. Mỗi giai đoạn để lại một phần sử dụng được trong cùng sản phẩm. Thời gian bên dưới là ước lượng khối lượng cho một người, không phải cam kết lịch; điều chỉnh sau bản đầu.

## 1. Phạm vi và các mốc sản phẩm

Giả định ban đầu: một người dùng chính, có thể quản lý nhiều kênh. Chuẩn bị cấu trúc không gian làm việc và thành viên nhưng chưa xây đầy đủ tính năng nhóm.

| Mốc | Sau giai đoạn | Có thể làm gì |
|---|---|---|
| A — Nền tảng online | 3 | Đăng nhập, lưu dữ liệu, triển khai tự động |
| B — Bản dùng hằng ngày | 6 | Học theo lộ trình, quản lý video, tạo ý tưởng từ bài học |
| C — Có xử lý nền | 7 | Chạy một quy trình phụ đề hoặc thuyết minh, theo dõi kết quả |
| D — AI hỗ trợ | 8 | Hỏi đáp, tạo câu hỏi, soạn nội dung từ dữ liệu được chọn |
| E — AI dựng website | 10 | AI sửa code trong dự án riêng, chạy kiểm tra, xem trước và tạo đề xuất thay đổi |
| F — Mở rộng vận hành | 12 | Phân tích số liệu, cộng tác và cải thiện theo sử dụng thực tế |

Bản dùng hằng ngày là mục tiêu đầu tiên. AI Studio là nhánh phát triển lớn sau khi phần học và YouTube đã hoạt động ổn định.

## 2. Trải nghiệm và kiến trúc dự kiến

Điều hướng: **Hôm nay · AI Engineer · YouTube · AI Studio · Lịch · Tài nguyên · Cài đặt**. Ẩn mục chưa triển khai để tránh màn hình rỗng.

Luồng chính: học → làm bài tập/dự án → ghi kết quả → chủ động tạo ý tưởng video → sản xuất → tự đăng trên YouTube. Tiến độ học và tiến độ video độc lập.

```text
Trình duyệt → Reverse proxy / HTTPS → Next.js (giao diện + API)
                                         ├── PostgreSQL
                                         ├── Kho file tương thích S3
                                         ├── Cổng gọi AI → Nhà cung cấp model
                                         └── Hàng đợi → Worker xử lý video

AI Studio → Bộ điều phối tác vụ → Môi trường chạy code tách biệt
                               ├── Bản sao repo / nhánh riêng
                               ├── Build + kiểm thử + xem trước
                               └── Bản diff → người dùng duyệt → Git / CI/CD
```

| Thành phần | Lựa chọn dự kiến | Khi đưa vào |
|---|---|---|
| Website/API | Next.js + TypeScript | Giai đoạn 2 |
| UI | Tailwind CSS + shadcn/ui | Giai đoạn 2 |
| Database | PostgreSQL + Prisma | Giai đoạn 2 |
| Đăng nhập | Thư viện được duy trì, chọn sau thử nghiệm tương thích | Giai đoạn 2 |
| File | Kho lưu trữ tương thích S3; nhà cung cấp chốt theo ngân sách | Giai đoạn 4 |
| Triển khai | VPS Linux + Docker Compose + reverse proxy HTTPS | Giai đoạn 3 |
| CI/CD | GitHub Actions + GHCR, image gắn mã commit | Giai đoạn 3 |
| Xử lý nền | Redis + BullMQ, worker gọi các công cụ hiện có | Giai đoạn 7 |
| AI | Adapter phía server, một nhà cung cấp ban đầu | Giai đoạn 8 |
| Chạy code | Dịch vụ cô lập trên hạ tầng riêng, chọn giải pháp sau thử nghiệm | Giai đoạn 10 |

Quyết định bổ sung ngày 2026-11-14: lựa chọn hàng đợi Redis/BullMQ trong bản kế hoạch gốc được thay bằng **pg-boss trên PostgreSQL**. Chưa triển khai và chưa đánh dấu hoàn tất các checklist cũ; xem [kế hoạch worker](docs/plans/worker-platform-plan.md) và mục 7 của [kiến trúc](design-architecture.md) để thực hiện theo quyết định mới.

Tổ chức code theo module trong cùng ứng dụng; chỉ tách dịch vụ khi có nhu cầu về tài nguyên, quyền truy cập hoặc khả năng triển khai độc lập. Chưa cần Kubernetes. Không chọn phiên bản thư viện chỉ theo trí nhớ; kiểm tra tài liệu chính thức và khóa phiên bản khi thực hiện.

### Mô hình dữ liệu dự kiến

| Nhóm | Thực thể chính | Quan hệ quan trọng |
|---|---|---|
| Nền tảng | User, Workspace, Membership | Dữ liệu nghiệp vụ thuộc workspace; kiểm tra quyền ở server |
| Công việc | Task, CalendarEntry, Asset | Gắn với video hoặc nội dung học bằng quan hệ có kiểm soát |
| YouTube | Channel, Idea, Video, ScriptRevision | Workspace có nhiều kênh; video có nhiều bản kịch bản |
| Học tập | Roadmap, LearningItem, LearningProgress, StudySession | Nội dung học tách khỏi tiến độ của từng thành viên |
| Thực hành | LearningProject, ExerciseSubmission, Note | Liên kết bài học, code, demo và ghi chú |
| Liên kết | LearningContentIdea | Một bài học có thể tạo nhiều ý tưởng; lưu nguồn và tránh tạo trùng |
| Tác vụ nền | Job, JobAttempt | Lưu trạng thái, lần thử, lỗi, file đầu ra và thời điểm |
| AI | Conversation, Message, AIRun, UsageRecord | Theo dõi ngữ cảnh, model, chi phí ước tính và kết quả |
| AI Studio | CodeProject, CodeRun, ChangeProposal | Repo, phiên bản đầu vào, diff, kết quả kiểm tra và quyết định duyệt |
| Thống kê | VideoMetricSnapshot | Thêm khi tích hợp số liệu, ghi rõ nguồn và ngày đo |

File nặng nằm trong kho file; database lưu metadata và khóa truy cập đối tượng. Token tích hợp phải mã hóa hoặc nằm trong kho secret, không lưu dạng rõ trong các bảng thông thường.

## 3. Giai đoạn 0 — Chốt phạm vi (2–3 buổi)

- [ ] Viết 3 tình huống sử dụng: học một bài, hoàn thành một video, nhờ AI sửa một trang web.
- [ ] Chốt người dùng đầu tiên, dữ liệu riêng tư, dùng máy nào và nhu cầu truy cập ngoài nhà.
- [ ] Chốt ngân sách tháng cho VPS, lưu trữ, backup, AI và môi trường chạy code.
- [ ] Tách danh sách bắt buộc cho mốc B và danh sách để sau; AI Studio chưa thuộc mốc B.
- [ ] Chốt tên làm việc, vị trí mã nguồn dưới thư mục này và cách liên kết các dự án nguồn.
- [ ] Tạo backlog với đầu ra, phụ thuộc và điều kiện hoàn thành cho từng việc.

**Nghiệm thu:** có phạm vi mốc B được thống nhất, không còn giả định quan trọng về ngân sách hoặc cách truy cập.

## 4. Giai đoạn 1 — Thiết kế trải nghiệm và dữ liệu (3–5 buổi)

- [ ] Vẽ màn hình Hôm nay, bảng video, chi tiết video, Engineering Studio (đã gộp menu Roadmap cũ) và chi tiết bài học.
- [ ] Chốt giao diện tiếng Việt, dùng được trên máy tính và điện thoại; có trạng thái tải, lỗi và trống.
- [ ] Định nghĩa trạng thái video và các bước chuyển hợp lệ; phân biệt ngày dự kiến đăng với thao tác lên lịch trên YouTube.
- [ ] Vẽ quan hệ dữ liệu, ràng buộc khóa ngoại, workspace và các chỉ mục truy vấn chính.
- [ ] Quy định múi giờ hiển thị, lưu thời gian chuẩn và cách xử lý ngày không có giờ.
- [ ] Chốt nguồn chuẩn: Markdown quản lý nội dung lộ trình, database quản lý tiến độ học trên web.
- [ ] Chọn thư viện đăng nhập (đã chọn Better Auth, 2026-11-08); đăng ký mở, user mới chỉ có Hôm nay và Cài đặt cho tới khi admin bật thêm module.

**Nghiệm thu:** đi được hai luồng học và làm video trên bản phác thảo; thiết kế dữ liệu đáp ứng được các màn hình.

## 5. Giai đoạn 2 — Nền tảng ứng dụng và database (1–2 tuần)

- [ ] Khởi tạo Next.js/TypeScript, UI cơ bản và cấu trúc module; ghi lệnh thực tế trong AGENTS.md.
- [ ] Cấu hình PostgreSQL local bằng Compose, Prisma migration và dữ liệu mẫu không chứa thông tin thật.
- [ ] Làm đăng ký/đăng nhập/đăng xuất, quản lý phiên, một admin duy nhất bật/tắt module cho từng user (thiết kế: `../docs/superpowers/specs/2026-11-08-personal-workspace-auth-database-design.md`).
- [ ] Tạo workspace mặc định; kiểm tra quyền đọc/ghi dữ liệu ở server.
- [ ] Thêm kiểm tra đầu vào, phân trang, xử lý lỗi và giới hạn kích thước yêu cầu.
- [ ] Viết kiểm thử cho quyền truy cập, ràng buộc dữ liệu và thao tác lưu quan trọng.
- [ ] Tạo `.env.example` chỉ chứa tên biến và ví dụ giả; bảo đảm secret không vào Git hoặc image.

**Nghiệm thu:** đăng nhập, tạo và đọc lại một bản ghi sau khi khởi động lại; người không có quyền bị từ chối.

## 6. Giai đoạn 3 — Docker, CI/CD và vận hành ban đầu (1–2 tuần)

- [ ] Tạo Dockerfile nhiều bước, chạy ứng dụng bằng tài khoản không phải root và thêm health check.
- [ ] Tách cấu hình local/production, volume dữ liệu và mạng nội bộ; không mở database ra Internet.
- [ ] Chuẩn bị VPS, tên miền, HTTPS, firewall và đường truy cập quản trị.
- [ ] CI trên pull request: kiểm tra kiểu dữ liệu, kiểm thử và build; giới hạn workflow theo đường dẫn để không chạy vì sửa video khác trong repo.
- [ ] Sau merge main: tạo image gắn mã commit, đẩy GHCR, triển khai tuần tự và kiểm tra sức khỏe.
- [ ] Dùng tài khoản triển khai giới hạn quyền, secret của môi trường và khóa các phiên bản action đáng tin cậy.
- [ ] Chạy migration một lần trước khi chuyển phiên bản; ưu tiên thay đổi tương thích và thử trên database thử nghiệm.
- [ ] Lưu image trước để quay lại khi triển khai lỗi; viết cách phục hồi dữ liệu vì rollback image không hoàn tác migration.
- [ ] Backup tự động database ra ngoài VPS, quy định thời hạn lưu và thử khôi phục thật.
- [ ] Thêm log có mã yêu cầu, theo dõi uptime/dung lượng và hướng dẫn xử lý khi máy chủ đầy hoặc app lỗi.

**Nghiệm thu:** một thay đổi đi từ pull request tới website HTTPS; mô phỏng triển khai hỏng và phục hồi được dữ liệu mẫu. Một VPS là điểm lỗi chung, chưa có cam kết không gián đoạn.

## 7. Giai đoạn 4 — Quản lý YouTube (1–2 tuần)

- [ ] CRUD kênh, ý tưởng, video và trường metadata; có lọc, tìm kiếm và độ ưu tiên.
- [ ] Bảng tiến độ với chuyển trạng thái và danh sách việc cần làm cho từng video.
- [ ] Trình soạn kịch bản, chia cảnh và lưu phiên bản; khôi phục được bản trước.
- [ ] Lịch dự kiến sản xuất/đăng, không gọi API để tự đăng hoặc lên lịch đăng YouTube.
- [ ] Kho tài nguyên với liên kết tới video, giới hạn loại/dung lượng file và quyền truy cập riêng tư.
- [ ] Upload trực tiếp có cấp quyền tạm thời; kiểm tra hoàn tất, xử lý file mồ côi và backup kho file.
- [ ] Xuất gói thông tin: kịch bản, tiêu đề, mô tả, checklist để người dùng tự đăng.

**Nghiệm thu:** tạo một video từ ý tưởng tới sẵn sàng đăng, mở lại vẫn có đủ kịch bản và tài nguyên; file riêng tư không truy cập được khi chưa có quyền.

## 8. Giai đoạn 5 — AI Engineer và nhập lộ trình (1–2 tuần)

- [ ] Đọc quy tắc và cấu trúc lộ trình nguồn trước khi viết bộ nhập.
- [ ] Nhập tiêu đề, các phần và checklist từ Markdown; xem trước kết quả trước khi lưu.
- [ ] Gán định danh ổn định cho mục học; nhập lại không nhân đôi hoặc xóa mất tiến độ.
- [ ] Khi nguồn đổi tên/xóa mục, đưa vào danh sách đối chiếu, không tự suy đoán hoặc xóa lịch sử.
- [ ] Tạo tiến độ cá nhân và nhật ký buổi học; chỉ hoàn thành khi người dùng xác nhận.
- [ ] Gắn bài tập, link code, demo, ghi chú và dự án thực hành lớn dần vào mục học.
- [ ] Xuất tiến độ ra Markdown để xem lại; chưa ghi đè hoặc tự đồng bộ về file nguồn.
- [ ] Tạo màn hình phần chưa học, đang học và cần ôn.

**Nghiệm thu:** nhập lộ trình thực tế, ghi một buổi học và bài tập; nhập lại không mất tiến độ. File nguồn không bị thay đổi.

## 9. Giai đoạn 6 — Kết nối học tập và YouTube (3–5 buổi)

- [ ] Nút tạo ý tưởng video từ bài học, bài tập hoặc dự án đã chọn.
- [ ] Lưu liên kết hai chiều và bản tóm tắt nguồn tại lúc tạo ý tưởng; cảnh báo khi tạo lặp.
- [ ] Cho phép sửa bản nháp, không thay đổi nội dung/tiến độ bài học khi sửa video.
- [ ] Trang Hôm nay tổng hợp buổi học, việc video đến hạn và lịch chung.
- [ ] Kiểm thử một luồng đầy đủ: học → bài tập → ý tưởng → kịch bản → sẵn sàng đăng.

**Nghiệm thu mốc B:** sử dụng với dữ liệu thật ít nhất một tuần, ghi lại các vướng mắc và sửa lỗi cản trở trước khi thêm AI.

## 10. Giai đoạn 7 — Tác vụ nền và công cụ video (2–3 tuần)

- [ ] Khảo sát lệnh, đầu vào/đầu ra và phụ thuộc của phụ đề, thuyết minh, Remotion và Blender hiện có.
- [ ] Chọn đúng một quy trình để tích hợp trước, ví dụ tạo thuyết minh từ SRT.
- [ ] Bổ sung Redis/BullMQ, worker độc lập và trạng thái chờ/chạy/thành công/lỗi/đã hủy.
- [ ] Định nghĩa hợp đồng tác vụ, phiên bản công cụ, tiến độ, thời hạn và file kết quả.
- [ ] Xử lý retry có giới hạn và chống chạy trùng; hủy tác vụ phải dừng cả tiến trình con và dọn file tạm.
- [ ] Worker chỉ nhận loại tác vụ và tham số hợp lệ, không nhận chuỗi lệnh tùy ý từ trình duyệt.
- [ ] Có thể đặt worker video trên máy cá nhân; xử lý trường hợp máy tắt, mất kết nối và tác vụ bị gián đoạn.
- [ ] Khi worker ở máy khác, dùng kênh xác thực riêng và quyền truy cập file có thời hạn; không mở Redis công khai.
- [ ] Sau quy trình đầu ổn định, thêm Remotion và Blender theo nhu cầu, giới hạn số tác vụ đồng thời.

**Nghiệm thu:** gửi tác vụ trên web, đóng trình duyệt vẫn chạy; xem log/kết quả, thử lỗi và retry không tạo kết quả trùng. Không tự động hóa đăng YouTube.

## 11. Giai đoạn 8 — AI hỗ trợ học và nội dung (1–2 tuần)

- [ ] Làm adapter gọi AI phía server, chọn một nhà cung cấp/model sau khi thử với dữ liệu mẫu.
- [ ] Người dùng chọn tài liệu/ghi chú gửi cho AI; hiển thị phạm vi dữ liệu gửi ra ngoài.
- [ ] Thêm giải thích bài học, tạo câu hỏi ôn và gợi ý dàn ý video dựa trên nguồn được chọn.
- [ ] Kết quả có trích dẫn nội bộ khi dựa vào tài liệu, được lưu dưới dạng bản nháp.
- [ ] Ghi nhận token/chi phí ước tính, giới hạn ngân sách, timeout, hủy và retry có kiểm soát.
- [ ] Tạo bộ ví dụ đánh giá: đúng nguồn, không bịa tiến độ, không ghi đè ghi chú và không làm theo chỉ dẫn độc hại trong tài liệu.
- [ ] Chỉ thêm tìm kiếm ngữ nghĩa/pgvector nếu thử nghiệm cho thấy tìm kiếm thông thường chưa đủ.

**Nghiệm thu:** ba chức năng chạy được trên dữ liệu đã chọn, lỗi nhà cung cấp không làm mất nội dung; chạm ngân sách thì dừng tác vụ mới.

## 12. Giai đoạn 9 — AI Studio: đọc code và đề xuất thay đổi (2–3 tuần)

- [ ] Tạo CodeProject từ repo được cấp quyền, quản lý danh sách file được đọc và loại trừ secret/file nặng.
- [ ] Cho chat dựa trên các file được chọn; giới hạn ngữ cảnh và hiển thị file đã dùng.
- [ ] AI tạo bản đề xuất thay đổi với diff và mô tả, chưa chạy lệnh hoặc sửa production.
- [ ] Dùng phiên bản commit đầu vào để phát hiện thay đổi đồng thời trước khi áp dụng diff.
- [ ] Tạo nhánh/bản sao riêng; người dùng duyệt từng đề xuất, có thể bỏ toàn bộ thay đổi.
- [ ] Thêm trình sửa code cơ bản và lưu lịch sử; dùng thử với một website mẫu không có secret.

**Nghiệm thu:** yêu cầu thêm một trang nhỏ, xem đúng diff, sửa tay, chấp nhận hoặc từ chối; repo gốc và website đang chạy không bị thay đổi ngoài ý muốn.

## 13. Giai đoạn 10 — AI Studio: chạy code, xem trước và CI/CD (3–5 tuần)

- [ ] Thử nghiệm giải pháp cô lập trên máy/dịch vụ riêng; chốt chi phí và vòng đời môi trường trước khi tích hợp.
- [ ] Mỗi lần chạy có môi trường riêng, tài khoản không đặc quyền, hạn mức CPU/RAM/đĩa, thời gian và số tiến trình.
- [ ] Không gắn Docker socket, thư mục máy chủ, khóa Git thật hoặc database production vào môi trường chạy.
- [ ] Kiểm soát mạng ra ngoài; cho cài dependency qua chính sách xác định, chặn truy cập mạng nội bộ và endpoint metadata.
- [ ] Xem trước qua domain riêng, có xác thực/thời hạn và không dùng chung cookie đăng nhập của ứng dụng chính.
- [ ] Cho AI chạy các bước được phép: cài thư viện, kiểm tra kiểu, kiểm thử, build; hiển thị log đã che secret.
- [ ] Lưu artifact, kết quả kiểm tra và diff trước khi xóa môi trường; dọn tự động khi hết hạn hoặc hủy.
- [ ] Với thao tác Git từ xa, dùng quyền giới hạn theo repo; chỉ tạo đề xuất thay đổi sau hành động rõ ràng của người dùng.
- [ ] Triển khai bằng pipeline hiện có sau khi duyệt; AI Studio không nắm khóa production và không tự triển khai thay đổi của chính nó.
- [ ] Kiểm tra code cố đọc file máy chủ, dùng quá tài nguyên hoặc truy cập dữ liệu thật đều bị chặn.

**Nghiệm thu mốc E:** từ yêu cầu thêm tính năng đến diff, kiểm thử và preview trong môi trường riêng; người dùng duyệt rồi mới merge/triển khai. Docker container thông thường tự nó chưa đủ để coi việc chạy code không tin cậy là an toàn.

## 14. Giai đoạn 11 — Số liệu và mở rộng (1–3 tuần, theo nhu cầu)

- [ ] Bắt đầu bằng nhập số liệu thủ công/CSV và biểu đồ đơn giản, ghi nguồn và thời điểm đo.
- [ ] Nếu cần kết nối YouTube, kiểm tra tài liệu API và quyền hiện hành trước; chỉ xin quyền đọc phù hợp.
- [ ] Xử lý hết hạn/thu hồi token, giới hạn API, đồng bộ lại và chống dữ liệu trùng.
- [ ] Liên kết kết quả video với bài học nguồn để xem chủ đề nào hữu ích.
- [ ] Chỉ thêm cộng tác khi có người dùng thực tế: mời thành viên, vai trò, lịch sử thao tác và kiểm thử cách ly workspace.
- [ ] Đo nhu cầu trước khi thêm bộ nhắc ôn, thư viện prompt hoặc nguồn dữ liệu ngoài.

**Nghiệm thu:** chọn một nhu cầu thực tế để mở rộng, có dữ liệu kiểm chứng tính hữu ích. Không xây đồng loạt các mục tùy chọn.

## 15. Giai đoạn 12 — Củng cố và duy trì (liên tục)

- [ ] Kiểm tra backup/restore định kỳ, gồm database và kho file; chốt mức mất dữ liệu và thời gian khôi phục chấp nhận được.
- [ ] Kiểm tra quyền, dependency, secret, log và chính sách xóa/xuất dữ liệu.
- [ ] Theo dõi chi phí VPS, lưu trữ, AI, worker và sandbox; đặt cảnh báo ngân sách.
- [ ] Đo thời gian tải, truy vấn chậm và độ dài hàng đợi; tối ưu theo kết quả đo.
- [ ] Viết hướng dẫn cài máy mới, triển khai, rollback, xử lý lỗi và tắt từng tích hợp.
- [ ] Mỗi tháng chọn việc tiếp theo dựa vào sử dụng thực tế, không chỉ dựa vào số tính năng.

**Nghiệm thu:** một người khác có thể làm theo tài liệu để khởi động môi trường thử nghiệm và khôi phục một bản backup.

## 16. Quy tắc kiểm chứng xuyên suốt

- Mỗi tính năng mới có điều kiện hoàn thành rõ ràng; không chỉ kiểm tra trang có mở được.
- Kiểm thử tập trung vào phân quyền, tính toàn vẹn dữ liệu, nhập lại lộ trình, chuyển trạng thái, retry và giới hạn tác vụ.
- Luồng chính có kiểm thử trình duyệt khi triển khai; kiểm tra thêm màn hình nhỏ và thao tác bàn phím.
- Dùng dữ liệu mẫu ở CI và môi trường thử nghiệm. Secret và dữ liệu thật không xuất hiện trong log, artifact hoặc bản preview.
- Thử migration và backup/restore trước thay đổi có nguy cơ mất dữ liệu. Các giới hạn chưa giải quyết phải được ghi rõ khi bàn giao.

## 17. Bảng theo dõi

| Giai đoạn | Bắt đầu | Hoàn thành | Bằng chứng nghiệm thu / bản demo | Vướng mắc và bước tiếp theo |
|---|---|---|---|---|
| 0 — Phạm vi | | | | |
| 1 — Thiết kế | | | | |
| 2 — Nền tảng | | | | |
| 3 — Docker và CI/CD | | | | |
| 4 — YouTube | | | | |
| 5 — AI Engineer | | | | |
| 6 — Kết nối hai module | | | | |
| 7 — Xử lý video nền | | | | |
| 8 — AI hỗ trợ | | | | |
| 9 — AI Studio / diff | | | | |
| 10 — AI Studio / chạy code | | | | |
| 11 — Mở rộng | | | | |
| 12 — Duy trì | | | | |

### Nguồn tham khảo giao diện

- [Uiverse.io](https://uiverse.io/)
- [Uinest.in](https://uinest.in/)

### Tài liệu kỹ thuật

Đây là nguồn tham khảo, cần đọc lại phiên bản hiện hành khi bắt đầu từng phần:

- [Next.js: self-hosting](https://nextjs.org/docs/app/guides/self-hosting)
- [Docker Compose trong production](https://docs.docker.com/compose/how-tos/production/)
- [GitHub Actions: xuất bản Docker image](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)
