# Kế hoạch các mục menu Personal Workspace

Ngày lập: 2026-11-09. Trạng thái: đề xuất để bàn và theo dõi, chưa triển khai.

**Cập nhật triển khai 2026-11-11:** đã nghiệm thu bản đầu Công việc (ticket cá nhân, danh sách, chi tiết, Kanban) và Hôm nay (ticket cần chú ý, video gần đây, job Studio), theo job `.delegate/tasks/2026-11-11-today-tickets/`. Phần Lịch, liên kết bài học/video với ticket và các nguồn học/lịch chưa hoạt động vẫn để sau. Không coi các mục bao gồm cả Lịch bên dưới là hoàn thành chỉ vì đã nối Hôm nay.

Mục tiêu: giải thích từng mục menu đang có, xác định phần đã có kế hoạch và bổ sung công việc còn thiếu. Danh sách đối chiếu từ `app/src/lib/nav.ts`, tên tiếng Việt từ `app/src/lib/i18n.ts` và chức năng từ các route hiện tại. Menu hiển thị khác nhau theo quyền tài khoản.

Không viết lại các kế hoạch hiện có hoặc tự tick tiến độ trong `build-roadmap.md`. Các phần bổ sung dưới đây làm rõ phạm vi của roadmap; `design-system.md` và `design-architecture.md` vẫn là nguồn thiết kế chuẩn.

## 1. Toàn bộ menu hiện có

| Mục menu | Đường dẫn | Dùng để làm gì | Hiện trạng | Xử lý trong file này |
|---|---|---|---|---|
| Hôm nay | `/` | Tổng hợp việc học, sản xuất video và công việc cần chú ý trong ngày | Mới có trang placeholder; mọi tài khoản đăng nhập đều được vào | Bổ sung kế hoạch nghiệp vụ; bỏ qua phần minh họa 3D đã có kế hoạch |
| AI Engineer | `/ai-engineer` | Học theo lộ trình, ghi tiến độ, bài tập, ghi chú và buổi học | Placeholder; admin hoặc user được bật module | Bỏ qua: đã có roadmap giai đoạn 5–6 và 8 |
| YouTube Studio | `/youtube` | Quản lý kênh, ý tưởng, video, kịch bản và quy trình dựng/xem video | Placeholder; admin hoặc user được bật module | Bỏ qua: đang có hai kế hoạch Studio riêng và roadmap giai đoạn 4, 6–8 |
| AI Studio | `/ai-studio` | Làm việc với code bằng AI, xem diff, kiểm tra và preview trong môi trường riêng | Placeholder; admin hoặc user được bật module | Bỏ qua: đã có roadmap giai đoạn 9–10 |
| Lịch | `/calendar` | Xem và sắp xếp lịch học, hạn công việc, mốc sản xuất video | Placeholder; admin hoặc user được bật module | Bổ sung kế hoạch màn hình lịch dùng chung |
| Tài nguyên | `/resources` | Tìm và quản lý tài liệu, liên kết, file dùng trong học tập và làm video | Placeholder; admin hoặc user được bật module | Bổ sung kế hoạch thư viện dùng chung; không lặp phần pipeline video |
| Cài đặt | `/settings` → `/settings/account` | Quản lý tài khoản cá nhân | Đã có đổi tên, mật khẩu, ảnh đại diện; đổi theme/ngôn ngữ qua nút chung | Bỏ qua chức năng đã làm; chưa đề xuất thêm menu con |
| Quản lý người dùng | `/user-management` | Admin quản lý trạng thái tài khoản và quyền module | Đã có danh sách, phân trang, bật/tắt module, khóa/mở khóa, đặt mật khẩu | Bỏ qua: đã có spec auth và triển khai; chỉ admin truy cập |
| Sơ đồ tri thức | `/knowledge-graph` | Xem quan hệ giữa code và tài liệu của dự án bằng Graphify | Đã có trang nhúng graph và thông báo khi chưa có graph; chỉ admin truy cập | Bỏ qua: đã có chức năng xem; chưa thêm tự quét hoặc cập nhật graph |

Đăng xuất là nút ở chân sidebar, không phải một trang menu. Tài khoản của tôi là menu con hiện có trong Cài đặt. Theme và ngôn ngữ là nút điều khiển chung.

## 2. Những phần đã có kế hoạch — không lập lại

| Phần | Tài liệu tiếp tục sử dụng |
|---|---|
| AI Engineer: nhập lộ trình, tiến độ, bài tập, liên kết ý tưởng video và AI hỗ trợ | [build-roadmap.md](../../build-roadmap.md), giai đoạn 5, 6 và 8; nội dung học nguồn ở [ai-engineer-study-plan.md](../../../ai-engineer-roadmap/ai-engineer-study-plan.md) |
| YouTube: kênh, ý tưởng, video, kịch bản, sản xuất và tác vụ nền | [build-roadmap.md](../../build-roadmap.md), giai đoạn 4, 6 và 7 |
| YouTube Studio: cấu hình pipeline, xử lý tại nhà, lưu trữ | [youtube-studio-platform-plan.md](../youtube-studio/youtube-studio-platform-plan.md) |
| YouTube Studio: xem bản dựng và video đầu ra | [youtube-studio-platform-plan.md](../youtube-studio/youtube-studio-platform-plan.md) mục 11 |
| AI Studio: đọc code, đề xuất diff, chạy kiểm tra và preview | [build-roadmap.md](../../build-roadmap.md), giai đoạn 9–10 |
| Auth, Cài đặt tài khoản và Quản lý người dùng | [Spec auth/database](../../../docs/superpowers/specs/2026-11-08-personal-workspace-auth-database-design.md) |

Các tài liệu trên có trạng thái phê duyệt riêng. Việc dẫn lại ở đây không có nghĩa đã duyệt hoặc đã hoàn thành. Roadmap đã nhắc Hôm nay, Lịch và kho tài nguyên; phần dưới chỉ cụ thể hóa trải nghiệm còn thiếu, không tạo luồng nghiệp vụ cạnh tranh với kế hoạch cũ.

## 3. Hôm nay — biết cần làm gì và tiếp tục ở đâu

### Mục đích và nội dung

Trang đầu sau đăng nhập giúp người dùng tiếp tục công việc mà không cần mở từng module.

| Khu vực | Nội dung đề xuất | Thao tác chính |
|---|---|---|
| Học hôm nay | Buổi học dự kiến, mục đang học và phần cần ôn | Mở đúng bài học hoặc buổi học |
| Công việc video | Việc đến hạn, quá hạn và video đang làm | Mở chi tiết video hoặc công việc |
| Lịch trong ngày | Các mục có giờ và các mục cả ngày | Mở chi tiết hoặc sang Lịch |
| Tác vụ xử lý | Job đang chờ/chạy/lỗi, khi module đã hỗ trợ | Xem tiến độ và kết quả tại module nguồn |

Không có dữ liệu thì hiển thị lời hướng dẫn và liên kết phù hợp, không dùng số liệu mẫu như dữ liệu thật. User chưa được bật module vẫn dùng được Hôm nay, nhưng chỉ thấy nội dung thuộc quyền của mình; không hiện số lượng hoặc tên nội dung bị chặn.

### Công việc cần làm

- [ ] Chốt khái niệm “hôm nay” theo múi giờ hiển thị; phân biệt mục cả ngày và mục có giờ.
- [ ] Chốt các nhóm ưu tiên: quá hạn, đến hạn hôm nay, đang làm; giới hạn số dòng và có liên kết xem thêm.
- [ ] Tổng hợp từ dữ liệu nguồn của các module đã triển khai; không tạo bản sao tiến độ riêng tại dashboard.
- [ ] Mở đúng chi tiết nguồn khi bấm vào một mục; thao tác hoàn thành tuân theo quy tắc của module nguồn.
- [ ] Phân biệt chưa có dữ liệu, chưa có quyền, đang tải và lỗi tải từng khu vực.
- [ ] Bổ sung phần job khi tác vụ nền đã hoạt động; chưa đưa vào bản đầu nếu chưa có nguồn thật.

**Nghiệm thu:** dữ liệu đến hạn xuất hiện đúng ngày, mở được mục nguồn; thay đổi ở module nguồn phản ánh trên dashboard sau tải lại; user không thấy nội dung ngoài quyền. Phần 3D theo kế hoạch riêng.

## 4. Lịch — một nơi xem các mốc học và làm nội dung

### Mục đích và nội dung

Bản đầu đề xuất có chế độ tháng và danh sách sắp tới. Người dùng lọc theo học tập, video và sự kiện cá nhân; mỗi mục thể hiện loại, ngày/giờ và liên kết nguồn nếu có.

| Loại lịch | Ví dụ | Nơi quản lý nội dung gốc |
|---|---|---|
| Học tập | Buổi học hoặc mốc ôn tập | AI Engineer |
| Video | Hạn viết kịch bản, dựng, ngày dự kiến đăng | YouTube Studio |
| Cá nhân | Khoảng thời gian tự dành cho công việc | Lịch |

Ngày dự kiến đăng chỉ là mốc nội bộ, không đặt lịch đăng trên YouTube. Khi chưa tích hợp module nguồn, chỉ triển khai sự kiện cá nhân và trạng thái trống cho các loại còn lại.

### Công việc cần làm

- [ ] Chốt trường cần nhập: tiêu đề, ngày bắt đầu/kết thúc, cả ngày hay có giờ, ghi chú; chưa thiết kế schema trong bước lập kế hoạch này.
- [ ] Tạo/sửa/xóa sự kiện cá nhân, xác nhận trước khi xóa và phản hồi kết quả lưu.
- [ ] Hiển thị sự kiện nhiều ngày, nhiều mục cùng ngày; xử lý thứ tự và phần danh sách vượt giới hạn ô lịch.
- [ ] Thêm điều hướng tháng trước/sau, về hôm nay, bộ lọc loại và danh sách phù hợp mobile.
- [ ] Liên kết mốc từ module nguồn khi có dữ liệu; bản đầu sửa mốc tại nguồn, tránh hai nơi chỉnh lệch nhau.
- [ ] Kiểm tra quyền cả khi tải lịch và khi mở liên kết nguồn; bỏ các mục của module vừa bị thu hồi quyền.
- [ ] Đồng bộ cách xác định ngày với Hôm nay; kiểm tra mục cả ngày không lệch ngày vì chuyển múi giờ.

**Nghiệm thu:** lưu rồi tải lại vẫn có sự kiện; ngày/giờ nhất quán giữa Lịch và Hôm nay; mở đúng nguồn; dùng được trên mobile và bằng bàn phím.

**Để sau:** lịch tuần dạng kéo thả, sự kiện lặp, nhắc việc qua email/push, tích hợp Google Calendar. Các phần này chưa thuộc bản đầu.

## 5. Tài nguyên — thư viện dùng chung, có nguồn và quyền rõ ràng

### Mục đích và nội dung

Một nơi tìm tài liệu học, liên kết tham khảo và tài nguyên sản xuất. Module nguồn vẫn quản lý việc sử dụng tài nguyên trong từng bài học/video; thư viện giúp tìm lại và tái sử dụng.

| Loại | Thông tin cần thấy | Thao tác |
|---|---|---|
| Liên kết | Tiêu đề, URL, mô tả, nhãn | Thêm, sửa, tìm kiếm và mở nguồn |
| Tài liệu | Tên, loại, dung lượng, nguồn | Xem thông tin và tải khi có quyền |
| Ảnh, âm thanh, video | Tên, loại, dung lượng, mục liên quan | Xem trước định dạng được hỗ trợ và mở mục sử dụng |

Tách phạm vi thư viện web với kho local/worker đang bàn trong kế hoạch YouTube Studio. Việc có menu Tài nguyên không đồng nghĩa trình duyệt được duyệt toàn bộ ổ đĩa máy chủ.

### Công việc cần làm

- [ ] Làm danh sách liên kết trước: thêm/sửa/xóa, tìm theo tiêu đề, lọc loại và nhãn, phân trang.
- [ ] Ghi nguồn, ghi chú sử dụng và giấy phép khi có; cảnh báo URL trùng để người dùng quyết định giữ hay dùng lại.
- [ ] Xác định ai sở hữu tài nguyên và ai được xem trước khi bổ sung file; không mặc định dùng chung giữa các tài khoản.
- [ ] Liên kết tài nguyên với bài học hoặc video khi module nguồn sẵn sàng; chỉ hiển thị liên kết mà người dùng có quyền mở.
- [ ] Sau khi chốt nơi lưu với kế hoạch Studio: bổ sung upload, giới hạn loại/dung lượng và thông báo lỗi rõ ràng.
- [ ] Bảo vệ cả tải file và preview bằng kiểm quyền phía server; không đưa đường dẫn ổ đĩa hoặc secret vào giao diện.
- [ ] Phân biệt gỡ liên kết khỏi một video/bài học với xóa tài nguyên; cảnh báo các nơi đang sử dụng trước khi xóa.
- [ ] Có trạng thái upload dở, file thiếu hoặc kho lưu trữ không truy cập được; không báo lưu thành công khi file chưa sẵn sàng.

**Nghiệm thu bản liên kết:** thêm, tìm, sửa và mở lại được tài nguyên sau tải trang; không đọc/sửa được tài nguyên ngoài quyền. **Nghiệm thu bản file:** upload, preview/tải có quyền và xử lý xóa không làm mất file đang dùng ngoài ý muốn.

**Để sau:** tự đọc nội dung file, OCR, embedding/tìm kiếm ngữ nghĩa và đồng bộ toàn bộ kho local. Những chức năng này cần nhu cầu và kế hoạch riêng.

## 6. Công việc — quản lý ticket kiểu Jira

Yêu cầu bổ sung ngày 2026-11-09: có một trang quản lý công việc bằng ticket. Tên menu đề xuất **Công việc / Tasks**, đường dẫn `/tasks`, chi tiết `/tasks/<ticket-key>`. Đây là trang mới trong kế hoạch, chưa có trong sidebar/code hiện tại. Đề xuất đặt sau Hôm nay.

### Mục đích và cách sử dụng

Ghi nhận việc cần làm, lỗi cần sửa và ý tưởng cải tiến thành các ticket có mã riêng, theo dõi từ lúc ghi nhận đến hoàn thành. Dùng cho việc cá nhân, phát triển website hoặc việc thuộc học tập/sản xuất video. Đây là chức năng nội bộ; chưa tích hợp tài khoản hoặc API Jira.

Luồng ví dụ: tạo ticket “Sửa lỗi preview video” → bổ sung mô tả và tiêu chí hoàn thành → đặt ưu tiên cao → chuyển sang Đang làm → Cần kiểm tra → Hoàn thành sau khi kiểm chứng.

| Màn hình | Nội dung | Thao tác chính |
|---|---|---|
| Danh sách ticket | Mã, tiêu đề, loại, trạng thái, ưu tiên, hạn, nhãn | Tạo, tìm kiếm, lọc, sắp xếp, mở chi tiết |
| Bảng Kanban | Các cột theo trạng thái, mỗi thẻ là một ticket | Chuyển trạng thái bằng kéo thả hoặc nút/menu |
| Chi tiết ticket | Mô tả, checklist nghiệm thu, thuộc tính, bình luận, lịch sử | Sửa nội dung, đổi trạng thái, ghi trao đổi, mở liên kết nguồn |

### Thông tin của một ticket

| Trường | Phạm vi bản đầu đề xuất |
|---|---|
| Mã ticket | Mã duy nhất, ổn định, ví dụ `TASK-001`; hệ thống cấp, không đổi khi sửa tiêu đề |
| Tiêu đề và mô tả | Tiêu đề bắt buộc; mô tả hỗ trợ đoạn văn, danh sách và liên kết |
| Loại | Công việc, Lỗi, Cải tiến |
| Trạng thái | Backlog → Cần làm → Đang làm → Cần kiểm tra → Hoàn thành; có thể đưa về bước trước để làm lại |
| Ưu tiên | Thấp, Trung bình, Cao, Khẩn cấp |
| Người tạo và sở hữu | Bản đầu ticket cá nhân thuộc người tạo; chưa có giao việc cho tài khoản khác |
| Hạn hoàn thành | Không bắt buộc; đánh dấu quá hạn khi chưa hoàn thành |
| Nhãn và nguồn liên quan | Nhãn tự đặt; liên kết bài học/video/dự án khi module nguồn có dữ liệu thật |
| Tiêu chí hoàn thành | Checklist để đối chiếu trước khi đóng ticket; trạng thái hoàn thành do người dùng xác nhận |
| Bình luận và lịch sử | Ghi chú trao đổi; ghi ai thay đổi trạng thái/ưu tiên và thời điểm |

### Công việc cần làm

- [ ] Thêm menu Công việc và route danh sách/chi tiết; đề xuất module có thể bật/tắt theo cơ chế hiện tại, user mới vẫn chỉ được Hôm nay/Cài đặt.
- [ ] Làm tạo/sửa ticket, cấp mã duy nhất, kiểm tra tiêu đề và lưu lại được sau tải trang.
- [ ] Làm danh sách có phân trang, tìm theo mã/tiêu đề, lọc loại/trạng thái/ưu tiên/nhãn và hạn; giữ bộ lọc khi quay lại từ chi tiết.
- [ ] Làm bảng Kanban dùng chung dữ liệu với danh sách; hỗ trợ bàn phím/mobile và phản hồi khi lưu chuyển trạng thái thất bại.
- [ ] Làm trang chi tiết có checklist, bình luận và lịch sử thay đổi; cảnh báo khi nội dung đã bị sửa ở phiên khác trước khi ghi đè.
- [ ] Cho lưu trữ ticket để ẩn khỏi danh sách mặc định và khôi phục; chưa cần xóa vĩnh viễn trong bản đầu.
- [ ] Kiểm quyền module và quyền sở hữu ở server cho danh sách, chi tiết, bình luận và mọi thao tác ghi; admin không mặc nhiên đọc ticket cá nhân của người khác.
- [ ] Hiển thị ticket đến hạn/quá hạn ở Hôm nay và hạn ticket ở Lịch khi các trang đó sẵn sàng; dùng một ticket gốc, mở chi tiết để sửa hạn/trạng thái.
- [ ] Liên kết ticket với bài học/video khi có nhu cầu; hoàn thành ticket không tự tick bài học hoặc đổi trạng thái sản xuất video.
- [ ] Bổ sung bộ lọc ticket cá nhân trong Lịch và khu vực Công việc trong Hôm nay; không lộ ticket nếu module bị tắt.

**Nghiệm thu:** tạo một ticket → tìm bằng mã → đổi trạng thái qua Kanban → ghi bình luận và checklist → hoàn thành → tải lại vẫn đúng nội dung/lịch sử. Danh sách và Kanban nhất quán; ticket quá hạn xuất hiện đúng trên Hôm nay/Lịch khi đã tích hợp; tài khoản khác không thể đọc hoặc sửa bằng URL trực tiếp.

**Để sau:** dự án nhiều thành viên, người được giao, Epic/subtask, sprint, story point, workflow tùy chỉnh, báo cáo tốc độ, thông báo và đồng bộ Jira/GitHub. Chốt quyền cộng tác trước khi mở giao việc cho người khác; chưa mở rộng Workspace/Membership trong bản đầu.

## 7. Thứ tự thực hiện đề xuất

| Thứ tự | Công việc | Phụ thuộc/đầu ra |
|---|---|---|
| 1 | Chốt phạm vi bốn phần bổ sung và quyền sở hữu dữ liệu | Bám mô hình quyền hiện tại; Workspace/Membership vẫn chưa triển khai |
| 2 | Ticket cá nhân (danh sách, chi tiết, Kanban), Lịch cá nhân và Tài nguyên dạng liên kết | Có chức năng dùng được mà chưa cần worker, AI hoặc kho file |
| 3 | Kết nối dữ liệu học/video theo các kế hoạch đã có | Mốc lịch và tài nguyên có nguồn thật |
| 4 | Hôm nay và Lịch tổng hợp ticket cùng những nguồn đã hoạt động | Không tạo số liệu giả hoặc quản lý tiến độ trùng |
| 5 | File/preview và trạng thái tác vụ nền | Chờ quyết định kho lưu trữ và worker trong kế hoạch Studio |

Khi triển khai, chia thành thay đổi nhỏ với tiêu chí nghiệm thu tương ứng; giữ tiếng Việt/Anh, theme sáng/tối, responsive và kiểm quyền ở server. Chỉ cập nhật tiến độ sau khi kiểm chứng chức năng thực tế. File này không cho phép tự triển khai, chạy pipeline hoặc phát sinh dịch vụ trả phí.
