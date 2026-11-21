# Nhà Thầu Miền Tây — định nghĩa sản phẩm, kiến trúc và dự toán

> Bản lịch sử trước khi chốt Business Flow. Không dùng để xác định quyền, UI hoặc dự toán hiện hành. Xem [hồ sơ hiện hành](../README.md).

**Hồ sơ duyệt mới:** [docs/README.md](../README.md). Bốn tài liệu trong đó tách rõ Architecture, System Design, UI/UX và Design System cho phạm vi web hiện tại. File này giữ vai trò tổng hợp tham khảo cũ; các quy tắc chi tiết còn là đề xuất, không tự coi là yêu cầu đã được duyệt.

Ngày: 2026-11-18. Trạng thái: đề xuất để trao đổi và chốt phạm vi với khách hàng; chưa triển khai, chưa phải đặc tả đã nghiệm thu. Tiền trong tài liệu là VND, chưa gồm thuế. Dự toán nhân công là mô hình tính của người thực hiện, không phải khảo sát giá thị trường.

Tổ chức vào thư mục dự án ngày 2026-11-20. Xem [nghiệp vụ chính và tóm tắt tính năng](../../business-features.md) để đọc phạm vi đã chốt và [kế hoạch dự án](../../project-plan.md) để theo dõi các phần còn cần hoàn thiện. Nội dung và số liệu nguồn bên dưới giữ mốc kiểm tra ban đầu.

Phạm vi nền tảng cập nhật ngày 2026-11-20: web responsive cho khách hàng, nhà thầu và Admin. Dự toán và lịch triển khai của phương án nền tảng cũ không còn áp dụng, cần tính lại.

## 1. Kết luận đề xuất

Xây website responsive kết nối chủ nhà và nhà thầu, có khu vực Admin, dùng trên trình duyệt điện thoại và máy tính. MVP tập trung tạo và xử lý nhu cầu thật, báo giá có cấu trúc, ghi nhận lựa chọn nhà thầu và tiến độ cơ bản. Theo phạm vi người dùng đã chốt: liên hệ qua số điện thoại hoặc link Zalo; không ký hợp đồng điện tử, không thanh toán trong ứng dụng. Bỏ qua giữ tiền và giao dịch vật liệu trong lần định nghĩa này, không tự lập giai đoạn hay báo giá bổ sung cho các phần đó.

Đề xuất Next.js, React và TypeScript cho web khách hàng, nhà thầu và Admin; PostgreSQL + Prisma cho dữ liệu, Better Auth cho đăng nhập, pg-boss cho tác vụ nền và object storage riêng tư. Dùng một backend chia module nghiệp vụ. Các khu vực dùng chung nền component và design token, kiểm quyền riêng theo nghiệp vụ. Phiên bản thư viện cần kiểm chứng trước khởi tạo.

Không có cơ sở cam kết “bảo mật tuyệt đối”. Hợp đồng cần quy định kiểm soát cụ thể, bằng chứng kiểm thử, giới hạn vận hành và bên chịu trách nhiệm. Dùng OWASP ASVS cho web/API làm khung đối chiếu, chưa tuyên bố đạt chuẩn khi chưa đánh giá.

**Chưa chốt giá và thời gian cho phương án web responsive.** Cần ước lượng lại sau khi rõ màn hình, quy tắc nghiệp vụ và tiêu chí nghiệm thu. Hạ tầng dự trù 2–5 triệu/tháng; bảo trì kỹ thuật tùy chọn 5–10 triệu/tháng. Chi phí nhân viên vận hành marketplace và thu hút người dùng tính riêng.

## 2. Giả định và những quyết định còn mở

| Nội dung | Baseline để ước lượng |
|---|---|
| Nền tảng | Web responsive cho khách hàng, nhà thầu và Admin, dùng trên trình duyệt điện thoại và máy tính |
| Tài khoản | Email/mật khẩu, xác minh email và phục hồi mật khẩu; số điện thoại là thông tin liên hệ. SMS OTP là hạng mục bổ sung nếu bắt buộc |
| Vai trò | Chủ nhà, nhà thầu, nhân viên Admin. Nhà cung cấp chưa có luồng giao dịch trong MVP |
| Nhà thầu | Công ty, đội thợ hoặc cá nhân, tối đa một chủ quản trị hồ sơ trong MVP; chuẩn bị mô hình thành viên cho tương lai |
| Địa bàn | Pilot theo khu vực khách hàng xác nhận tại An Giang và Đồng Tháp; nạp danh mục hành chính hiện hành và bí danh lịch sử trước phát hành, không hardcode cấp huyện |
| Quy mô thiết kế ban đầu | 100 nhà thầu, tối đa 2.000 người dùng hoạt động/tháng, 500 nhu cầu/tháng, 50 phiên đồng thời; đây là đầu vào kiểm thử, chưa phải năng lực đã đo |
| File | 100 GB ảnh/tài liệu trong dự toán hạ tầng; không chứa video, DWG/BIM hay xem CAD |
| Giao tiếp — đã chốt | Có số điện thoại hoặc link Zalo để liên hệ |
| Báo giá | Nhập dòng hạng mục, khối lượng, đơn vị, đơn giá, thuế nếu áp dụng, ghi chú và hiệu lực; không tự bóc khối lượng bản vẽ |
| Hợp đồng — đã chốt | Không ký hợp đồng điện tử trong app; bước ký kết giữa hai bên thực hiện ngoài ứng dụng. Không mặc định thêm tính năng tải hợp đồng và xác nhận hai bên |
| Thanh toán — đã chốt | Không thanh toán trong ứng dụng |
| Bản địa hóa | Tiếng Việt, VND, hiển thị giờ Việt Nam; dữ liệu thời gian lưu UTC |
| Thiết kế | Số màn hình sẽ chốt theo UI flow web của ba nhóm người dùng; trạng thái và hành vi responsive là một phần nghiệm thu |

Các giả định về đăng nhập và số người cùng quản lý một nhà thầu cần được khách hàng xác nhận trước khi ký giá cố định. Các mục đã chốt ở trên không còn là câu hỏi mở. Nếu đổi phạm vi, cập nhật dự toán.

## 3. Business flow và quy tắc

```mermaid
flowchart TD
    A[Chủ nhà đăng ký và xác minh email] --> B[Tạo nhu cầu nháp]
    B --> C[Gửi duyệt]
    C --> D{Admin kiểm tra}
    D -->|Thiếu thông tin| E[Yêu cầu bổ sung]
    E --> B
    D -->|Vi phạm| F[Từ chối và ghi lý do]
    D -->|Hợp lệ| G[Mở nhu cầu]
    G --> H[Lọc khu vực, dịch vụ, xác minh, khả năng nhận việc]
    H --> I[Admin mời tối đa 5 nhà thầu mỗi đợt]
    I --> J{Nhà thầu phản hồi}
    J -->|Không nhận hoặc hết hạn| K[Mời thay thế trong giới hạn]
    K --> I
    J -->|Nhận| L[Chủ nhà đồng ý chia sẻ liên hệ, hẹn khảo sát]
    L --> M[Nhà thầu gửi báo giá phiên bản]
    M --> N{Chủ nhà lựa chọn}
    N -->|Đàm phán| M
    N -->|Chấp nhận| O[Tạo lựa chọn duy nhất và công trình]
    N -->|Chưa phù hợp| G
    O --> P[Hai bên ký kết ngoài app, ghi nhận khởi công]
    P --> Q[Nhà thầu cập nhật mốc và hình ảnh]
    Q --> R{Chủ nhà xác nhận hoàn thành}
    R -->|Chưa đạt| Q
    R -->|Đạt| S[Hoàn thành và đánh giá]
    G --> T[Chủ nhà hủy hoặc nhu cầu hết hạn]
    Q --> U[Báo sự cố, tạm dừng hoặc tranh chấp]
```

- Chọn nhà thầu theo địa bàn phục vụ, loại việc, tình trạng xác minh và năng lực nhận việc; Admin quyết định ở pilot. Chưa cần AI matching.
- Nhu cầu chỉ công khai thông tin khái quát và địa bàn. Số điện thoại, địa chỉ chính xác và bản vẽ không nằm trong API tìm kiếm công khai.
- Chỉ nhà thầu đã được duyệt và được mời mới xem hồ sơ riêng của nhu cầu trong phạm vi được cấp. Chủ nhà phải đồng ý trước khi chia sẻ liên hệ.
- Nhà thầu không thấy giá của đối thủ; Admin xem khi có quyền nghiệp vụ và lưu vết truy cập nhạy cảm.
- Báo giá đã gửi là bản bất biến. Chỉnh sửa tạo phiên bản mới; chủ nhà chọn đúng phiên bản còn hiệu lực.
- Một nhu cầu chỉ có một lựa chọn đang có hiệu lực. Chấp nhận báo giá, khóa cạnh tranh và tạo công trình cùng một transaction. Hai yêu cầu đồng thời chỉ một yêu cầu thành công; yêu cầu còn lại nhận lỗi xung đột.
- Nhà thầu đề nghị hoàn thành, chủ nhà xác nhận. Không tự coi ảnh tiến độ là bằng chứng nghiệm thu kỹ thuật.
- Chỉ người đã tham gia công trình hoàn thành mới đánh giá; một đánh giá/chủ nhà/công trình, có cơ chế báo cáo vi phạm.
- Không có nhà thầu phản hồi: Admin nhận cảnh báo và liên hệ thủ công; không hiển thị báo giá hoặc tiến độ giả.
- Hủy lựa chọn nhà thầu cần lưu lịch sử, không tái mở yêu cầu tự động.

### Trạng thái nghiệp vụ

| Đối tượng | Trạng thái chính |
|---|---|
| Xác minh nhà thầu | draft → submitted → approved / changes_requested / rejected; có suspended |
| Nhu cầu | draft → pending_review → open → awarded / expired / cancelled; có changes_requested và rejected |
| Lời mời | invited → accepted / declined / expired / revoked |
| Báo giá | draft → submitted → accepted / rejected / expired / superseded / withdrawn |
| Công trình | pending_start → active → completion_requested → completed; có paused / cancelled |
| Khiếu nại | open → triaged → investigating → resolved → closed |

Tranh chấp là hồ sơ riêng, có thể ảnh hưởng công trình nhưng không làm mất trạng thái tiến độ. Mỗi chuyển trạng thái ghi người thực hiện, thời điểm và lý do. Server quyết định trạng thái khởi tạo; client không được gửi trạng thái kết thúc để bỏ qua quy trình.

## 4. Phạm vi use case và UI flow

| Actor | Use case trong MVP | Điều kiện quan trọng |
|---|---|---|
| Khách vãng lai | Xem và lọc hồ sơ nhà thầu đã công khai | Không thấy giấy tờ hoặc thông tin chủ nhà |
| Chủ nhà | Đăng/sửa nháp, gửi duyệt, nhận báo giá, chọn thầu, quản lý công trình, đánh giá, khiếu nại | Chỉ dữ liệu thuộc mình; chọn thầu cần xác thực còn hiệu lực |
| Nhà thầu | Nộp xác minh, hồ sơ năng lực, nhận/từ chối lời mời, gửi báo giá, cập nhật mốc | Được duyệt và có quan hệ với nhu cầu/công trình |
| Admin vận hành | Duyệt hồ sơ/nhu cầu, mời nhà thầu, tiếp nhận khiếu nại, quản lý danh mục | Không mặc nhiên có quyền cấp quyền quản trị |
| Admin hệ thống | Phân quyền Admin, khóa tài khoản, cấu hình, đọc audit | MFA; thao tác nhạy cảm yêu cầu xác thực lại |

Các quan hệ use case: gửi nhu cầu bao gồm kiểm tra hợp lệ; gửi báo giá bao gồm kiểm quyền lời mời; chấp nhận báo giá bao gồm kiểm hiệu lực và tạo công trình; đánh giá bao gồm kiểm công trình hoàn thành. Khiếu nại là luồng phát sinh từ nhu cầu hoặc công trình. Sơ đồ actor/use case chính thức là đầu ra của giai đoạn discovery.

UI chủ nhà: Khám phá → Hồ sơ nhà thầu; Nhu cầu → Tạo theo bước → Chờ duyệt → Danh sách báo giá → So sánh → Xác nhận lựa chọn → Công trình → Mốc tiến độ → Xác nhận hoàn thành → Đánh giá.

UI nhà thầu: Onboarding → Hồ sơ và xác minh → Chờ duyệt → Cơ hội được mời → Chi tiết đã cấp quyền → Nhận lời → Khảo sát → Soạn báo giá → Công trình → Đăng cập nhật.

UI Admin: Tổng quan → Hàng đợi duyệt → Chi tiết và lịch sử → Duyệt/trả bổ sung; Nhu cầu mở → Danh sách phù hợp → Mời → Theo dõi phản hồi; Khiếu nại → Phân công → Bằng chứng → Kết luận có lý do.

Một tài khoản có thể vừa là chủ nhà vừa là nhà thầu; chuyển không gian làm việc rõ ràng. Không dùng một trường role duy nhất để mô tả toàn bộ quan hệ nghiệp vụ.

## 5. Design system

Hướng thiết kế: rõ ràng, dễ đọc ngoài công trường, ưu tiên ảnh công trình thật và thông tin đã kiểm chứng. Kết quả design-system tổng quát của skill nghiêng về landing page nên không áp dụng hero/carousel vào ứng dụng; dùng kết quả tìm UX mobile cho kích thước chạm và form.

### Token đề xuất

| Token | Giá trị ban đầu | Cách dùng |
|---|---|---|
| primary / on-primary | #0F766E / #FFFFFF | Hành động chính |
| background / surface | #F8FAFC / #FFFFFF | Nền và bề mặt |
| text / muted-text | #0F172A / #475569 | Chữ chính/phụ |
| accent | #C2410C | Điểm nhấn hạn chế, không lẫn với cảnh báo |
| success / warning / error | #15803D / #92400E / #B91C1C | Luôn đi cùng chữ hoặc icon |
| border / control-border | #CBD5E1 / #64748B | Tách viền trang trí và ranh giới input |
| spacing | 4, 8, 12, 16, 24, 32, 48 | Một thang chung |
| radius | 8 cho input/button, 12 cho card | Không đổi theo từng màn hình |

- Font Be Vietnam Pro hoặc system font hỗ trợ đủ dấu; nội dung web khoảng 16px, tiêu đề 20–28px, hỗ trợ zoom trình duyệt. Kiểm tra giấy phép và font thực tế trước phát hành.
- Đề xuất vùng chạm khoảng 44–48 CSS px cho thao tác chính trên điện thoại, khoảng cách nút 8px; hỗ trợ bàn phím và focus rõ ràng trên máy tính; màu chữ thường cần tương phản tối thiểu 4,5:1. Kiểm tra cặp token thực tế khi có màn hình, chưa coi bảng màu là QA hoàn tất.
- Chủ nhà: tối đa 5 tab Nhu cầu, Nhà thầu, Công trình, Thông báo, Tài khoản. Nhà thầu thay Nhu cầu bằng Cơ hội.
- Bộ component: button, form field, bộ chọn địa bàn/dịch vụ, contractor card, verification badge, quote item, quote comparison, upload tile, timeline, filter, empty/error/offline states, confirmation sheet.
- Badge ghi “Đã kiểm tra hồ sơ” kèm nội dung và ngày kiểm tra; tránh hàm ý bảo lãnh chất lượng thi công.
- Form đăng nhu cầu chia bước: loại việc/địa bàn → quy mô/ngân sách dự kiến → ảnh/tài liệu → xem lại và đồng ý chia sẻ. Cho lưu nháp.
- So sánh báo giá thể hiện phạm vi bao gồm/không bao gồm, đơn vị, hiệu lực, thuế và thời gian; không chỉ sắp xếp theo tổng tiền thấp nhất.
- Mỗi màn hình có trạng thái loading, rỗng, lỗi, thiếu quyền; màn hình mạng có thêm offline/stale/retry. Giữ dữ liệu khi gửi thất bại.
- Lưu nháp và cache danh sách đã xem trên máy. Chấp nhận báo giá, duyệt hồ sơ và xác nhận hoàn thành bắt buộc online; chưa hứa đồng bộ offline toàn bộ nghiệp vụ.
- Web khách hàng, nhà thầu và Admin dùng chung nền component shadcn/Tailwind theo đề xuất. Dùng chung token; bố cục điều chỉnh theo vai trò và kích thước màn hình.

Đầu ra thiết kế cần nghiệm thu: token, thư viện component/biến thể, prototype ba luồng chính, nội dung tiếng Việt, màn hình lỗi và quyền, file nguồn bàn giao. MVP ưu tiên theme sáng; dark mode đầy đủ nằm ngoài giá nền.

## 6. System design

```mermaid
flowchart LR
    M[Trình duyệt khách hàng và nhà thầu] --> E[HTTPS và edge rate limit]
    A[Trình duyệt Admin] --> E
    E --> B[Next.js: Admin và REST API]
    B --> AUTH[Better Auth và policy nghiệp vụ]
    B --> DB[(PostgreSQL)]
    B --> S[Object storage private và quarantine]
    M -->|Upload URL có hạn| S
    DB --> O[Transactional outbox]
    O --> W[Worker và pg-boss]
    W --> DB
    W --> S
    W --> MAIL[Email provider]
    B --> OBS[Log, metrics, error tracking]
    W --> OBS
```

### Module và ranh giới

Identity; Contractor/Verification; Location/ServiceCatalog; ConstructionRequest; Matching/Invitation; Quotation; Project/Progress; Asset; Notification; Complaint; Admin/Audit. Module chỉ đổi dữ liệu qua service sở hữu nghiệp vụ. API và UI Admin gọi chung service và policy, tránh hai bộ logic khác nhau.

Một deployment web/API, một worker riêng, một PostgreSQL ban đầu. Không cần Kubernetes, microservices, Elasticsearch hoặc Redis để hoàn thành pilot. pg-boss đã có triển khai trong personal-workspace; hạ tầng queue tái sử dụng được sau khi tách cấu hình nghiệp vụ Studio.

### Luồng file

API kiểm quyền và quota → cấp URL upload có hạn vào quarantine → client upload → API finalize kiểm object thực tế → worker kiểm định dạng/kích thước, quét mã độc và tạo thumbnail → đánh dấu usable. Chỉ file usable xuất hiện cho người được quyền. File lỗi/xác định nguy hiểm bị chặn và dọn theo lịch.

Tách portfolio công khai sau kiểm duyệt khỏi bản vẽ, chứng từ và giấy tờ xác minh riêng tư. URL tải file riêng tư chỉ cấp sau kiểm quyền, hết hạn khoảng 5 phút; không cho public cache. Xóa EXIF vị trí khỏi ảnh hiển thị công khai. Pilot chỉ nhận JPEG/PNG/WebP và PDF trong giới hạn, không nhận file thực thi hoặc CAD.

### Giao dịch và thông báo

Lưu thay đổi nghiệp vụ và outbox event cùng transaction. Worker đẩy event sang queue bằng event ID ổn định; retry có backoff và deduplication. Danh sách thông báo trong website lấy trạng thái từ database. Cách cập nhật khi trang đang mở sẽ chốt lúc thiết kế kỹ thuật. Khi mở liên kết thông báo, server kiểm lại quyền. Chưa mặc định thêm browser push.

Email là kênh bổ sung đề xuất, cần chốt loại sự kiện được gửi. Tác vụ lỗi cuối cùng vào hàng đợi xử lý lại có cảnh báo. Không coi gửi email thành công là người nhận đã đọc.

### Chỉ tiêu vận hành đề xuất

| Chỉ tiêu | Mục tiêu pilot và cách xác nhận |
|---|---|
| API | p95 dưới 700ms cho đọc thông thường, dưới 1,5s cho ghi thông thường ở tải đã nêu; loại upload và dịch vụ bên ngoài; đo từ load test và production |
| Tính sẵn sàng | Mục tiêu nội bộ 99,5%/tháng; chưa là SLA bồi thường. Một máy app vẫn có điểm lỗi đơn |
| Backup | PostgreSQL managed có PITR đủ để nhắm RPO ≤1 giờ, retention mục tiêu 14 ngày; xác nhận gói nhà cung cấp trước ký |
| Khôi phục | Mục tiêu RTO ≤8 giờ trong giờ hỗ trợ; diễn tập restore trên môi trường tách biệt trước pilot |
| File | Lifecycle/versioning và bản sao phù hợp mức mất dữ liệu khách chấp nhận; đối chiếu DB–file khi restore |
| Scale | Theo dõi p95, CPU/RAM, pool DB, queue lag; tăng tài nguyên và tách DB trước, thêm replica app sau khi đã có rate limit dùng chung |

Nếu dùng PostgreSQL tự quản chỉ backup hằng ngày thì RPO thực tế có thể đến 24 giờ; không gán mục tiêu một giờ cho phương án đó. HA nhiều máy và hỗ trợ 24/7 cần dự toán riêng.

## 7. Dữ liệu và ERD mức logic

```mermaid
erDiagram
    USER ||--o{ CONTRACTOR_MEMBER : joins
    CONTRACTOR ||--o{ CONTRACTOR_MEMBER : has
    CONTRACTOR ||--o{ VERIFICATION_CASE : submits
    CONTRACTOR ||--o{ SERVICE_AREA : serves
    LOCATION ||--o{ SERVICE_AREA : covers
    CONTRACTOR ||--o{ CONTRACTOR_SERVICE : offers
    SERVICE_CATEGORY ||--o{ CONTRACTOR_SERVICE : categorizes
    USER ||--o{ CONSTRUCTION_REQUEST : owns
    LOCATION ||--o{ CONSTRUCTION_REQUEST : locates
    SERVICE_CATEGORY ||--o{ CONSTRUCTION_REQUEST : classifies
    CONSTRUCTION_REQUEST ||--o{ INVITATION : has
    CONTRACTOR ||--o{ INVITATION : receives
    INVITATION ||--o{ QUOTATION : has_versions
    QUOTATION ||--|{ QUOTATION_ITEM : contains
    CONSTRUCTION_REQUEST ||--o| AWARD : selects
    QUOTATION ||--o| AWARD : chosen
    AWARD ||--|| PROJECT : creates
    PROJECT ||--o{ MILESTONE : tracks
    MILESTONE ||--o{ PROGRESS_UPDATE : receives
    PROJECT ||--o{ REVIEW : receives
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ COMPLAINT : opens
    USER ||--o{ ASSET : uploads
```

| Nhóm/bảng | Trường và ràng buộc cần có |
|---|---|
| users và auth tables | ID, danh tính, trạng thái khóa; session/account/verification theo thư viện auth; không tự viết cơ chế hash mật khẩu |
| contractors, contractor_members | Loại hình, tên công khai, mô tả, trạng thái; unique(contractor_id,user_id), quyền thành viên; MVP chỉ mở chức năng owner |
| locations | ID nội bộ ổn định, mã nguồn, loại cấp, parent nullable, valid_from/to, aliases; tách danh mục với chuỗi địa chỉ nhập tự do |
| service_areas, contractor_services | Unique cặp contractor–location và contractor–category |
| verification_cases | Tình trạng, reviewer, lý do, ngày duyệt/hết hạn, liên kết giấy tờ private |
| construction_requests | owner_id, location_id, category_id, budget_min/max, mô tả, trạng thái, version, expires_at; địa chỉ/liên hệ riêng được kiểm quyền |
| invitations | request_id, contractor_id, status, expires_at; unique(request_id,contractor_id) |
| quotations, quotation_items | invitation_id, version_no, trạng thái, hiệu lực, tổng tiền snapshot, điều khoản; unique(invitation_id,version_no); item có quantity, unit, unit_price |
| awards, projects | Unique request_id và quotation_id trên award; project có award_id unique; hoàn tác bằng quy trình bù có audit |
| milestones, progress_updates | project_id, thứ tự, nội dung, người cập nhật, version; xác nhận là thao tác riêng của chủ nhà |
| assets và bảng liên kết cụ thể | owner_id, object_key unique, mime, bytes, scan_status, visibility; request_assets, verification_assets, progress_assets có foreign key thật |
| reviews | project_id, author_id, rating 1–5, nội dung, moderation; unique(project_id,author_id) |
| notifications | recipient_id, event_id, read_at; giới hạn quyền truy cập theo người nhận |
| complaints, audit_logs, outbox_events | Quan hệ người/công trình/nhu cầu rõ ràng; audit append-only ở tầng ứng dụng, export bản sao chống sửa theo quyền vận hành |

- ID khó đoán không thay thế kiểm quyền. Thời gian dùng timestamptz; tiền VND dùng numeric(18,0), khối lượng numeric(12,3), không dùng float cho tính tiền. Serialize tiền dạng chuỗi ở JSON.
- FK/NOT NULL/CHECK và unique constraint bảo vệ toàn vẹn. Số tiền/khối lượng phải hợp lệ; server tự tính tổng, quy tắc làm tròn thống nhất.
- Index theo truy vấn: requests(owner_id,created_at,id), requests(status,location_id,category_id,created_at,id), invitations(contractor_id,status), notifications(recipient_id,read_at,created_at), và foreign key thường dùng. Đo EXPLAIN với dữ liệu giả trước bổ sung index.
- Phân trang cursor ổn định theo created_at/id; pool DB có ngân sách kết nối cho web, worker và migration. Không mở database trực tiếp cho trình duyệt.
- Database runtime không dùng superuser; migration dùng quyền tách riêng. Policy service bắt buộc cho mọi truy vấn theo owner/member. Có thể thêm RLS theo threat model sau khi thiết kế context theo transaction; không tuyên bố RLS đang tồn tại hoặc tự ngăn lỗi quyền khi chưa triển khai.

Đây là ERD logic và hợp đồng dữ liệu sơ bộ. DDL/Prisma schema, quy tắc xóa, retention theo từng loại dữ liệu và migration plan là đầu ra tiếp theo; chưa chạy SQL hay đổi database của repo.

## 8. API contract mức định nghĩa

REST JSON phiên bản /api/v1; auth dùng endpoint của Better Auth, không tạo giao thức đăng nhập riêng. OpenAPI là hợp đồng cho các khu vực web và bộ test sau khi chốt discovery.

| Endpoint đề xuất | Quyền và ý nghĩa |
|---|---|
| GET /locations, /service-categories | Danh mục công khai có cache |
| GET /contractors, /contractors/{id} | Chỉ projection công khai của hồ sơ đã duyệt |
| POST /contractors; PATCH /contractors/{id} | Tạo hồ sơ, chỉ owner sửa trường cho phép |
| POST /contractors/{id}/verification-submissions | Nộp hồ sơ xác minh, không tự chọn approved |
| POST /requests; GET /requests; GET /requests/{id} | Tạo nháp và đọc dữ liệu trong phạm vi của actor |
| PATCH /requests/{id}; POST /requests/{id}/submissions | Sửa có expectedVersion; gửi duyệt nháp hợp lệ |
| GET /invitations; POST /invitations/{id}/responses | Nhà thầu xem và phản hồi lời mời của mình |
| POST /invitations/{id}/quotations | Tạo phiên bản báo giá đúng nhà thầu |
| POST /quotations/{id}/submissions | Chốt snapshot và gửi báo giá |
| POST /requests/{id}/awards | Chủ nhà chọn quotationId; cần Idempotency-Key và expectedVersion |
| GET /projects/{id}; POST /projects/{id}/milestones | Chỉ thành viên đúng công trình, kiểm quyền ghi riêng |
| POST /milestones/{id}/updates | Nhà thầu thêm tiến độ |
| POST /projects/{id}/completion-requests | Nhà thầu đề nghị hoàn thành |
| POST /projects/{id}/completion-confirmations | Chủ nhà xác nhận |
| POST /projects/{id}/reviews; POST /complaints | Kiểm điều kiện và chống spam |
| POST /assets/upload-intents; POST /assets/{id}/finalizations | Cấp phép upload và kiểm object sau upload |
| GET /assets/{id}/download-url | Chỉ cấp URL có hạn sau policy check |
| GET /notifications; PATCH /notifications/{id} | Chỉ người nhận đọc/đánh dấu |
| POST /account-deletion-requests | Xác thực lại, xử lý xóa/ẩn danh theo policy |
| /admin/verification-decisions, /admin/request-decisions | Quyền duyệt cụ thể, ghi lý do và audit |
| /admin/matching-runs, /admin/complaints, /admin/metrics | Điều phối, xử lý khiếu nại, đo vận hành |

Các đường dẫn trên đều dưới /api/v1. Không dùng GET gây thay đổi dữ liệu. Quyền kiểm ở route và service; route không trả trường bí mật rồi trông chờ UI ẩn.

- Thành công 200/201/204; 401 chưa đăng nhập, 403 thiếu quyền, 404 đối tượng không có hoặc cần che tồn tại, 409 xung đột phiên bản/trạng thái, 422 dữ liệu sai, 429 vượt giới hạn.
- Lỗi thống nhất: code, message tiếng Việt an toàn, fieldErrors nếu có, requestId. Không trả SQL, stack trace hoặc token.
- Danh sách: items, nextCursor; limit mặc định 20, trần 100. Chỉ cho lọc/sort theo allowlist.
- Idempotency key gắn actor + endpoint + hash payload, lưu kết quả trong transaction; retry cùng nội dung trả kết quả cũ, đổi nội dung cùng key trả 409. Retention đề xuất 24 giờ, chốt khi đặc tả.
- expectedVersion chống ghi đè trên request, quote draft và milestone. Upload finalize kiểm size/MIME/hash thực tế, không chỉ tin khai báo client.
- Server Actions có thể dùng cho thao tác nội bộ web; Route Handlers phục vụ các API cần thiết. Cả hai gọi chung service và policy, tránh viết hai bộ nghiệp vụ.

## 9. Kế hoạch bảo mật có thể nghiệm thu

| Rủi ro | Kiểm soát cần triển khai | Bằng chứng trước pilot |
|---|---|---|
| Chiếm tài khoản | Xác minh email, reset dùng token một lần/hết hạn, thu hồi phiên sau đổi mật khẩu/khóa; MFA bắt buộc Admin | Test token hết hạn/tái sử dụng, ban có hiệu lực, MFA và recovery |
| Đọc dữ liệu chéo | RBAC cho chức năng + kiểm owner/member/invitation trên từng tài nguyên và file | Ma trận 2 chủ nhà × 2 nhà thầu × Admin, gồm truy cập trực tiếp ID của người khác |
| Lộ phiên trình duyệt | Cookie HttpOnly/Secure, không log session, không đưa session vào URL hoặc localStorage | Kiểm logout/revoke, cookie production và dữ liệu log |
| Giả request web | Cookie HttpOnly/Secure/SameSite phù hợp, CSRF theo auth stack, CORS allowlist, CSP | Test origin giả, form ngoài miền và header production |
| Spam/OTP/email abuse | Giới hạn theo IP và account/device; edge và bộ đếm dùng chung; quota nhu cầu/báo giá/file | Load/abuse test và kiểm đa instance; không dựa vào memory rate limit đơn lẻ |
| Sửa giá, nhảy trạng thái | Validate allowlist, server tính tổng, transaction, unique constraint, expectedVersion | Gửi total giả, role giả, approved giả; hai thao tác chọn thầu đồng thời |
| File độc/lộ bản vẽ | Quarantine, allowlist, quét mã độc, private bucket, URL ngắn hạn, giới hạn quota | Test sai chữ ký file, file quá lớn, URL hết hạn, asset của user khác |
| Lạm quyền Admin | Tách quyền vận hành và cấp quyền; MFA, xác thực lại khi export/đổi quyền; audit | Test operator không tự nâng quyền; log đủ ai/làm gì/khi nào/lý do |
| Rò secret hoặc PII | Secret manager/env do deploy cấp, mã hóa lưu trữ nhà cung cấp, log có redaction | Secret scan source/image/log, xác nhận không có production secret trong bundle gửi xuống trình duyệt |
| SQLi/XSS/SSRF | Prisma parameterization, không render HTML tùy ý, không fetch URL do người dùng tùy ý | Test payload và rà raw SQL, rich content, URL fetch |
| Mất dữ liệu | Backup độc lập, PITR nếu mua, restore drill; bucket lifecycle phù hợp | Biên bản restore DB/file và số đo RPO/RTO thực tế |
| Supply chain | Lockfile, dependency/image scan, quyền CI tối thiểu, build ký và quản lý khóa | Báo cáo scan, phân loại finding, xác minh bản phát hành và rollback |
| Gian lận marketplace | Duyệt thủ công, scope badge rõ, hạn chế lộ contact, report/block, lưu lịch sử | Test nhà thầu bị đình chỉ không nhận lead; xử lý report và khiếu nại |

Mục tiêu nghiệm thu: không còn finding Critical/High chưa xử lý trong phạm vi đánh giá; finding thấp hơn có owner và thời hạn. Điều này không chứng minh hệ thống không còn lỗ hổng. Lập checklist ASVS theo yêu cầu áp dụng, test nội bộ thuộc giá MVP; pentest độc lập và chứng nhận không nằm trong giá nền.

Các hạng mục phát hành web: domain, HTTPS, cấu hình production, chính sách riêng tư, consent theo mục đích, thời hạn giữ giấy tờ và dữ liệu, quy trình yêu cầu xóa, tài khoản Admin cấp theo người và kế hoạch rollback.

Trước go-live, khách hàng cần bên phụ trách pháp lý xác định nghĩa vụ bảo vệ dữ liệu, thương mại điện tử, việc lưu/chuyển dữ liệu và trách nhiệm khi kết nối thi công theo mô hình thực tế. Tài liệu này chưa phải kết luận tuân thủ pháp luật. Chưa mặc định thu ảnh CCCD nếu chưa xác định nhu cầu và quy trình bảo vệ.

## 10. Tận dụng personal-workspace dựa trên hiện trạng

Đã đọc package.json, auth/session, quyền module, Docker Compose, queue client/worker và code asset. Đây là đối chiếu source, không phải kết quả build hay audit bảo mật toàn repo. Working tree đang có thay đổi của công việc khác; không sửa chúng.

| Công nghệ/phần hiện có | Bằng chứng trong personal-workspace | Cách tận dụng và việc còn thiếu |
|---|---|---|
| Next.js/React/TypeScript | app/package.json: Next 16.4.6, React 19.3.1 | Kinh nghiệm, cấu trúc module, web responsive và Admin/API |
| PostgreSQL/Prisma | Prisma/client/adapter 7.10.1; pg 8.23.1 | Pattern transaction, migration và test; database dự án mới tách riêng hoàn toàn |
| Better Auth | app/src/server/auth.ts: 1.7.18, email/password, admin plugin | Tận dụng integration và kiểm phiên, bổ sung verify/reset email, MFA và policy nghiệp vụ |
| Kiểm phiên server | app/src/server/session.ts đọc lại trạng thái user/banned | Giữ nguyên nguyên tắc thu hồi quyền tức thời; thay redirect HTML bằng response phù hợp API |
| Quyền module | app/src/modules/access/modules.ts và admin-guard | Học pattern kiểm server; không copy mô hình một admin/bật module thành quyền công trình |
| Queue đã có code | app/src/server/job-queue/client.ts; worker/studio-tts.ts; pg-boss 12.38.2 | Tách client/lifecycle/retry, thay registry/payload bằng thông báo và xử lý file; không bê pipeline Studio |
| Validate/test/UI web | zod, Vitest, shadcn, Tailwind trong package.json | Dùng cho web ba nhóm người dùng và backend; kiểm thử responsive và trình duyệt |
| Asset local | app/src/modules/studio/assets.ts dùng fs và sniffImage | Tận dụng ý tưởng MIME/size; cần object storage, quarantine và quyền file theo nghiệp vụ |
| Docker Compose | app/docker-compose.yml có web và Postgres | Tham khảo đóng gói; chưa phải cấu hình production có TLS, worker, backup, CI/CD |
| Design tokens | design-system.md | Tận dụng cách tổ chức token/trạng thái; thiết kế lại navigation và density cho marketplace |

Những điểm phải thay khi đưa ra internet: auth hiện tin cậy origin HTTP trong LAN; rate limit lưu memory; Compose có mật khẩu local mặc định; quyền chỉ user/admin theo ứng dụng cá nhân. Chưa có bằng chứng trong các file đã kiểm cho thông báo nghiệp vụ, xác minh nhà thầu hoặc quy trình vận hành marketplace.

Không sao chép code chưa kiểm tra sang production. Giữ ghi công/giấy phép dependency, rà quyền sử dụng code trước hợp đồng bàn giao độc quyền. Tái sử dụng nền kỹ thuật không đồng nghĩa tái sử dụng dữ liệu, tài khoản, secret hay hạ tầng của workspace.

### Tận dụng skill cho web

Các skill phù hợp từ personal-workspace: ui-ux-pro-max cho UX/design system; frontend-design và shadcn cho giao diện web; vercel-react-best-practices cho React/Next.js; prisma-orm-setup, prisma-cli và prisma-client-api cho ORM. Skill dùng chung api-design-principles và supabase-postgres-best-practices phụ trách API và PostgreSQL. Đọc SKILL.md tương ứng khi thực hiện từng công việc.

## 11. Admin Dashboard và KPI

| Khu vực | Thông tin và thao tác |
|---|---|
| Tổng quan | Nhà thầu đã duyệt, nhu cầu đang mở, tỷ lệ phản hồi, lead quá hạn, báo giá và lựa chọn |
| Hồ sơ chờ duyệt | Checklist hồ sơ, tài liệu riêng tư, yêu cầu bổ sung, lý do duyệt/từ chối |
| Điều phối nhu cầu | Địa bàn, dịch vụ, ứng viên, lịch sử lời mời, số phản hồi và người phụ trách |
| Công trình | Trạng thái, mốc chậm, đề nghị hoàn thành, khiếu nại liên quan |
| Nội dung và tài khoản | Khóa, ẩn, report, lịch sử và thông báo lý do; không xóa audit theo UI |
| Khiếu nại | Phân công, trao đổi nội bộ, file bằng chứng, SLA nội bộ và kết luận |
| Vận hành | Queue lỗi, email lỗi, quota file, sức khỏe dịch vụ, backup gần nhất |
| Phân quyền và audit | Chỉ quản trị đủ quyền; export dữ liệu theo allowlist và có audit |

Ứng dụng không xử lý thanh toán. Dashboard trong phạm vi này tập trung vào hoạt động kết nối và công trình, không tự thêm billing hoặc đối soát giao dịch.

Định nghĩa đo: tỷ lệ phản hồi = lời mời có phản hồi hợp lệ trong 48 giờ / lời mời đã đủ cửa sổ đo; tỷ lệ kết nối = nhu cầu đã chọn nhà thầu / nhu cầu mở trong cùng cohort, đo sau 30 ngày. Tách kết nối đã chọn và công trình hoàn thành. Đo median thời gian đến phản hồi/báo giá đầu tiên, tỷ lệ lời mời bị từ chối, khiếu nại và tỷ lệ bổ sung hồ sơ.

Với xây nhà, mua lặp lại trong thời gian ngắn có thể ít; ưu tiên tỷ lệ giới thiệu, nhu cầu được giải quyết và nhà thầu quay lại nhận việc. Event analytics không chứa địa chỉ chính xác, giấy tờ hoặc nội dung bản vẽ.

## 12. Kế hoạch phát triển và nghiệm thu

Thời gian cần ước lượng lại cho phương án web responsive. Thứ tự triển khai đề xuất:

| Bước | Đầu ra/gate |
|---|---|
| Chốt nghiệp vụ | Flow, trạng thái, quyền, phạm vi và tiêu chí nghiệm thu |
| Thiết kế | Design system, prototype responsive, ERD, API, system design và bảo mật |
| Kiểm chứng nền tảng | Đăng nhập web, API có kiểm quyền, upload riêng tư, thông báo trong website |
| Xây từng luồng hoàn chỉnh | Hồ sơ và duyệt; nhu cầu và kết nối; báo giá và chọn thầu; tiến độ và đánh giá; Admin và khiếu nại |
| QA và pilot | UAT, responsive và trình duyệt, mạng chậm, load test, security review, restore và hướng dẫn vận hành |
| Phát hành | Deploy website, kiểm cấu hình và quyền, bàn giao, theo dõi sự cố và rollback |

Gate trước pilot: ba luồng chủ nhà–nhà thầu–Admin chạy hết; không đọc chéo dữ liệu/file; chọn đồng thời chỉ tạo một công trình; retry không gửi trùng nghiệp vụ; khôi phục backup được; quyền Admin/MFA hoạt động; không còn finding bảo mật nghiêm trọng trong phạm vi kiểm; nội dung và hỗ trợ đã có người phụ trách.

Tám đầu ra đặc tả: business flowchart có ngoại lệ; use case/actor và quyền; ERD + data dictionary; OpenAPI và error contract; UI flow + prototype responsive; Admin scope; backlog và kế hoạch nghiệm thu; dự toán xây dựng/vận hành và giả định doanh thu. Tài liệu này chưa thay thế toàn bộ đặc tả chi tiết.

## 13. Dự toán xây dựng cần cập nhật

Dự toán trước khi đổi nền tảng không còn áp dụng. Chưa có báo giá hoặc lịch triển khai mới cho phạm vi web responsive. Không chỉ trừ một dòng chi phí nền tảng cũ vì giao diện khách hàng và nhà thầu vẫn cần xây trên web.

Cần ước lượng lại theo các nhóm: BA và đặc tả; design system/prototype responsive; nền backend/auth/quyền/file; API nghiệp vụ; giao diện web khách hàng và nhà thầu; Admin; DevOps và bảo mật; QA responsive/trình duyệt/UAT; điều phối và bàn giao. Sau đó mới áp đơn giá ngày công, dự phòng và biên lợi nhuận để tính giá bán.

Giữ phạm vi đã chốt: không chat, ký điện tử, thanh toán trong ứng dụng, giữ tiền hoặc giao dịch vật liệu. Chưa tự thêm gói tính năng bổ sung.

Khách hàng sở hữu tài khoản cloud và domain; quyền với code mới và thư viện/code có trước cần ghi trong hợp đồng. Chưa phát hành hay mua dịch vụ trong bước định nghĩa này.

## 14. Dự toán vận hành và năm đầu

Budget planning cho tải pilot, chưa phải báo giá mua tài nguyên. Có thể chọn nhà cung cấp tại Việt Nam hoặc khu vực gần sau khi đo latency và xem xét yêu cầu dữ liệu. Không mặc định một nhà cung cấp nước ngoài đáp ứng yêu cầu lưu trữ.

| Hạng mục | Dự trù triệu/tháng |
|---|---:|
| Máy app/API + worker và staging nhỏ | 0,8–1,8 |
| PostgreSQL managed và backup/PITR phù hợp | 0,6–1,5 |
| Object storage 100 GB, request, thumbnail và backup file | 0,1–0,5 |
| Email, log/monitoring và domain phân bổ | 0,3–0,7 |
| **Tổng hạ tầng ước lượng** | **1,8–4,5** |

Làm tròn quỹ hạ tầng **2–5 triệu/tháng**. Free tier không dùng làm nền cam kết chi phí. Ví dụ tham chiếu: R2 Standard niêm yết $0,015/GB-tháng và tính thêm request, nên riêng 100 GB khoảng $1,50 trước free allowance/thuế [S4]; managed database DigitalOcean có mức khởi điểm khoảng $15/tháng nhưng không đồng nghĩa gói đó đáp ứng PITR/HA yêu cầu [S6]. Không quy đổi USD theo tỷ giá giả thành báo giá cố định.

| Chi phí ngoài hạ tầng | Dự trù |
|---|---:|
| Bảo trì kỹ thuật tùy chọn, trần giờ/phạm vi ghi hợp đồng | 5–10 triệu/tháng |
| Nhân viên duyệt/điều phối/hỗ trợ pilot | 8–15 triệu/tháng, là ngân sách giả định cần kiểm bằng tuyển dụng thực tế |
| Thu hút người dùng/pilot địa bàn | 5–15 triệu/tháng, cần thử kênh và đo CAC |
| Pháp lý, pentest độc lập, SMS, hỗ trợ hiện trường | Chưa tính, lấy báo giá theo scope |

Tổng ngân sách năm đầu cần tính lại sau khi có dự toán xây dựng web. Các khoảng vận hành ở trên chỉ là tham khảo ban đầu, cần rà theo hạ tầng thực tế. Không đồng thời tính bảo trì và bảo hành cho cùng công việc sửa lỗi được bảo hành.

## 15. Doanh thu và cách kiểm chứng

Giai đoạn đầu không thu chủ nhà, chưa vội khóa nhà thầu bằng gói trả phí. Bắt đầu nhỏ: có khoảng 20–30 nhà thầu đã kiểm tra hồ sơ và sẵn sàng nhận việc ở nhóm địa bàn/dịch vụ cụ thể rồi mới mở nhu cầu; 100 nhà thầu là mục tiêu phát triển tiếp, không phải điều kiện phải chờ đủ để thử.

Phỏng vấn chủ nhà và nhà thầu; vận hành thử thủ công một số nhu cầu thật trước viết đủ tính năng. Đo có người gửi nhu cầu, có nhà thầu phản hồi và có chủ nhà đồng ý chọn. Lượt truy cập website không chứng minh mô hình hoạt động.

Đề xuất thử giá, chưa phải mức đã được thị trường chấp nhận: gói nhà thầu 299.000/tháng; ưu tiên hiển thị có nhãn quảng bá và không làm sai kết quả xác minh. Phí lead chỉ thử khi có định nghĩa lead hợp lệ, hoàn phí lead sai/trùng, consent chia sẻ thông tin và khả năng đo chất lượng.

Ví dụ, chỉ 30% của 100 nhà thầu trả 299.000 → doanh thu 8,97 triệu/tháng. Với chi phí cố định giả định 25 triệu/tháng và phần còn lại sau biến phí bằng 90% doanh thu, cần ceil(25.000.000 / (299.000 × 90%)) = **93 nhà thầu trả phí**, chưa tính thuế và chi phí tăng khi mở rộng. Vì vậy 100 nhà thầu đăng ký chưa đủ chứng minh hòa vốn.

Nếu chỉ 30% trả phí, cần khoảng 310 nhà thầu đủ điều kiện để tạo 93 tài khoản trả phí theo giả định đó. Dùng pilot để đo conversion và churn thật trước dự báo doanh thu hoặc hoàn vốn cho khách hàng. Chi phí phát triển app và chi phí kinh doanh của chủ nền tảng là hai khoản riêng.

## 16. Nguồn kiểm chứng và giới hạn

Kiểm tra nguồn ngày 2026-11-18; giá/chính sách cần xác nhận lại lúc ký hợp đồng và phát hành.

- [S4 — Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/).
- [S6 — DigitalOcean managed databases pricing](https://www.digitalocean.com/pricing/managed-databases).
- [S9 — OWASP ASVS](https://asvs.owasp.org/): khung yêu cầu bảo mật web/API.

Source trong repo: personal-workspace/AGENTS.md, context.md, memory.md, design-system.md, design-architecture.md và các file hiện trạng liệt kê ở mục 10. Không chạy test/build vì chưa sửa code. Chưa benchmark, spike web/auth/upload, kiểm tra pháp lý, pentest hoặc xác minh unit economics với người dùng thật.
