# Software Architecture — Nhà Thầu Miền Tây

> Bản lưu v0.1, đã được thay bằng [hồ sơ hiện hành](../../README.md). Không dùng bản này làm phân quyền hoặc scope triển khai mới.

Phiên bản 0.1 · 2026-11-20 · **Bản thiết kế đề xuất, chờ duyệt**.

Skill chính: [architecture-patterns](../../../.claude/skills/architecture-patterns/SKILL.md). Tài liệu này xác định trách nhiệm, ranh giới và phụ thuộc phần mềm; [system-design.md](system-design.md) mô tả cách các phần chạy cùng nhau.

## 1. Phạm vi và trạng thái

Yêu cầu đã chốt trong [business-features.md](../../../business-features.md): web responsive cho khách hàng, nhà thầu và Admin; hồ sơ nhà thầu, nhu cầu xây dựng, kết nối, báo giá, công trình cơ bản, đánh giá, thông báo và quản trị/khiếu nại. Liên hệ bằng số điện thoại hoặc link Zalo. Ký kết và thanh toán diễn ra ngoài website. Không thiết kế chat, ký điện tử, thanh toán, giữ tiền hoặc giao dịch vật liệu.

Chưa có code, database hoặc hạ tầng dự án. Những quyết định A-01 đến A-07 dưới đây đều là đề xuất kỹ thuật. Quy tắc nghiệp vụ P-01 đến P-06 ở [mục cần duyệt](README.md#quyết-định-cần-duyệt) là giả định để hoàn thành bản thiết kế, chưa phải yêu cầu được khách hàng xác nhận.

## 2. Bối cảnh hệ thống

![Bản vẽ kiến trúc phần mềm](diagrams/architecture-overview.png)

[Mở bản vector](diagrams/architecture-overview.svg). Hình thể hiện trách nhiệm phần mềm, không phải các dịch vụ đã triển khai.

```mermaid
flowchart LR
    C[Khách hàng] --> W[Website Nhà Thầu Miền Tây]
    T[Nhà thầu] --> W
    A[Admin] --> W
    W --> M[Nhà cung cấp email]
    W --> F[Kho file riêng tư và ảnh công khai đã duyệt]
    C -. tự liên hệ .-> Z[Điện thoại hoặc Zalo]
    T -. tự liên hệ .-> Z
```

Điện thoại/Zalo là liên kết ra ngoài do người dùng chủ động mở. Website không đọc hội thoại, không nhận webhook Zalo và không ghi nhận cuộc gọi thành công chỉ từ thao tác bấm nút.

## 3. A-01 — Kiểu kiến trúc

**Đề xuất modular monolith:** một ứng dụng Next.js cho web và API, các module nghiệp vụ tách rõ; worker riêng cho tác vụ nền; một PostgreSQL riêng của dự án. Cùng mã nguồn và hợp đồng nghiệp vụ, hai loại tiến trình triển khai.

| Phương án | Ưu điểm | Đánh đổi | Kết luận đề xuất |
|---|---|---|---|
| Một app nhưng logic nằm trong route/component | Khởi tạo nhanh | Quyền và trạng thái dễ bị lặp hoặc bỏ sót | Không chọn |
| Modular monolith, worker riêng | Giao dịch dữ liệu gọn, ít hạ tầng, ranh giới kiểm thử rõ | Cần giữ kỷ luật phụ thuộc; web vẫn deploy chung | **Chọn cho MVP** |
| Microservices | Tách vòng đời và tài nguyên | Thêm network failure, vận hành và nhất quán phân tán | Chỉ xét lại khi có nhu cầu đã đo |

Không cần event sourcing, service mesh hoặc một database cho mỗi module ở giai đoạn này. Audit nghiệp vụ không đồng nghĩa phải dùng event sourcing.

## 4. A-02 — Phân lớp trong module

```mermaid
flowchart TB
    UI[Presentation: page, form, Route Handler, Server Action] --> UC[Application: use case và policy]
    UC --> D[Domain: trạng thái và bất biến]
    UC --> PORT[Port: persistence, file, clock, email]
    AD[Adapter: Prisma, object storage, email] --> PORT
    BOOT[Composition root trên server] --> UC
    BOOT --> AD
```

- Presentation nhận input, gọi use case và ánh xạ kết quả. Không tự quyết định trạng thái hay cập nhật bảng nghiệp vụ.
- Application kiểm actor, quyền tài nguyên, phiên bản và điều phối transaction. Hợp đồng trả dữ liệu đã lọc theo người nhận.
- Domain chứa quy tắc trạng thái, tiền, hiệu lực báo giá và điều kiện hoàn thành. Không phụ thuộc React/Next.js, Prisma hoặc HTTP.
- Adapter triển khai các cổng hạ tầng. Không bắt buộc tạo interface cho mọi hàm; chỉ đặt cổng ở nơi cần cô lập database hoặc dịch vụ ngoài.
- Composition root khởi tạo và nối phụ thuộc; domain không import adapter. Kiểm thử use case có thể thay cổng bằng fake; transaction thật cần integration test riêng.

Không sao chép framework Python trong ví dụ của skill. Chỉ áp dụng nguyên tắc phân lớp vào TypeScript.

## 5. A-03 — Module và sở hữu dữ liệu

| Module | Trách nhiệm và dữ liệu sở hữu | Giao diện nghiệp vụ chính |
|---|---|---|
| Identity/Access | User, session do thư viện auth quản lý; quyền Admin; trạng thái khóa | Lấy actor hiện tại, kiểm account state, cấp/thu hồi quyền có audit |
| Contractor | Hồ sơ, thành viên, dịch vụ, địa bàn, portfolio, hồ sơ xác minh | Sửa hồ sơ, nộp duyệt, duyệt/đình chỉ, public projection |
| Catalog | Danh mục địa bàn, loại dịch vụ và bí danh | Tra cứu danh mục có phiên bản, kiểm mã hợp lệ |
| Construction Request | Nhu cầu, thông tin riêng, lịch sử trạng thái | Tạo nháp, gửi duyệt, sửa bổ sung, mở/hủy/hết hạn |
| Matching | Lời mời nhà thầu và quyền tiếp cận nhu cầu | Tạo lời mời, nhận/từ chối/thu hồi, kiểm quan hệ |
| Quotation | Báo giá, phiên bản, dòng hạng mục và điều khoản | Soạn, gửi, rút; trả báo giá đúng actor |
| Project/Award | Lựa chọn nhà thầu, công trình, mốc, tiến độ và đánh giá | Chọn báo giá, bắt đầu, cập nhật mốc, xác nhận hoàn thành |
| Asset | Object metadata, phân loại công khai/riêng tư, kiểm tra upload, liên kết file | Upload intent, finalize, cấp quyền tải, dọn file mồ côi |
| Notification | Inbox, tùy chọn nhận email, trạng thái phát sự kiện | Tạo thông báo, đánh dấu đọc, điều phối email |
| Complaint/Audit | Hồ sơ khiếu nại, người xử lý, kết quả, audit append-only | Tiếp nhận, phân công, kết luận, tra cứu lịch sử theo quyền |

Admin là khu vực giao diện và tập use case có quyền riêng; không phải một module được phép tùy ý ghi mọi bảng. Duyệt hồ sơ gọi Contractor; duyệt nhu cầu gọi Construction Request.

Một user có thể vừa là khách hàng vừa sở hữu hồ sơ nhà thầu theo P-06. Quyền phải dựa vào quan hệ với từng tài nguyên; quyền Admin không cấp cho người đăng ký từ client. Không cho nhà thầu tự gửi báo giá cho nhu cầu của chính mình.

## 6. Quy tắc phụ thuộc giữa module

```mermaid
flowchart LR
    I[Identity/Access] --> R[Construction Request]
    I --> C[Contractor]
    CAT[Catalog] --> R
    CAT --> C
    R --> MATCH[Matching]
    C --> MATCH
    MATCH --> Q[Quotation]
    R --> AW[Use case chọn thầu]
    Q --> AW
    AW --> P[Project/Award]
    AW --> OUT[Outbox]
    OUT --> N[Notification]
```

Mũi tên biểu diễn nguồn dữ liệu/điều kiện nghiệp vụ, không bắt buộc là import trực tiếp. Chỉ gọi hợp đồng công khai của module khác; không import model Prisma rồi sửa bảng module khác từ UI.

Use case chọn thầu điều phối kiểm nhu cầu, báo giá và tạo award/project trong **một transaction**. Transaction context được truyền qua cổng persistence rõ ràng. Không tạo project bằng event bất đồng bộ sau khi đã xác nhận chọn thầu vì có thể để lại lựa chọn không có công trình.

Email, thumbnail và các thao tác không quyết định kết quả chọn thầu xử lý sau commit. Thất bại email không hoàn tác award.

## 7. A-04 — Hợp đồng web và backend

Đề xuất Next.js App Router, React và TypeScript; giao diện responsive dùng nền shadcn/Tailwind. Page và Server Component đọc qua use case trên server. Form có thể dùng Server Action; Route Handler phục vụ thao tác cần hợp đồng HTTP. Hai cửa vào dùng chung policy và nghiệp vụ.

Không ép page phía server tự gọi HTTP vào chính ứng dụng. Không trả nguyên model database xuống trình duyệt. Tách public contractor projection khỏi hồ sơ xác minh, địa chỉ riêng và dữ liệu chủ nhà. Theo hướng dẫn [Next.js về an toàn dữ liệu](https://nextjs.org/docs/app/guides/data-security), kiểm tra quyền và giới hạn dữ liệu ở phía server, bao gồm điểm vào mutation.

## 8. A-05 — Công nghệ và phần tận dụng

| Thành phần | Đề xuất | Điều kiện trước lập trình |
|---|---|---|
| Web/API | Next.js + React + TypeScript | Chốt phiên bản được hỗ trợ và bộ test build |
| Đăng nhập | Better Auth | Kiểm email verification/reset, MFA Admin, session revoke |
| ORM | Prisma | Ưu tiên bộ tương thích Better Auth; không tự dùng major mới |
| Dữ liệu | PostgreSQL | Database dev/test/prod riêng, migration role riêng |
| Job nền | pg-boss + worker | Xác minh enqueue trong transaction hoặc dùng transactional outbox |
| File | S3-compatible object storage | Private access, lifecycle, URL có hạn, quarantine và vùng lưu trữ |
| Giao diện | shadcn/Tailwind theo design system | Không bê navigation, module cá nhân hoặc toàn bộ theme workspace |

Tài liệu [Better Auth Prisma adapter](https://better-auth.com/docs/adapters/prisma) kiểm ngày 2026-11-20 ghi Prisma 8 chưa được adapter hỗ trợ; hướng dẫn hiện dùng Prisma 7. Chỉ chốt **major tương thích đề xuất**, chưa pin patch hoặc cài package ứng dụng.

Đối chiếu đã có trong `../project-definition.md`: workspace có auth, kiểm phiên server, Prisma, worker/queue và UI web. Đây là nguồn pattern; không dùng chung database, session, secret hoặc bucket. Chưa kiểm lại source workspace trong lần viết này; không coi nội dung cũ là bằng chứng production-ready.

## 9. A-06 — Cấu trúc dự kiến, chưa tạo code

```text
mekong-contractors/
  docs/                     tài liệu thiết kế đang duyệt
  app/                      dự kiến, chưa tạo
    src/app/                trang công khai, customer, contractor, admin, api
    src/modules/<module>/   application, domain, ports, adapters theo nhu cầu
    src/components/         component dùng chung
    src/server/             composition, auth, db, logging
    worker/                 tiến trình job nền
    prisma/                 schema và migration
    tests/                  integration và end-to-end
```

Một module nhỏ không phải có đủ mọi thư mục rỗng. Không xây framework nội bộ hoặc abstraction không phục vụ ca sử dụng thật.

## 10. A-07 — Tiêu chí kiến trúc và bảo mật

| Chất lượng | Quyết định cấu trúc | Bằng chứng khi triển khai |
|---|---|---|
| Không đọc chéo dữ liệu | Policy và DTO theo actor ở service | Test hai chủ nhà/hai nhà thầu, gọi URL trực tiếp |
| Chọn thầu duy nhất | Một use case, transaction và constraint | Test hai request đồng thời |
| Khả năng thay storage/email | Adapter sau port tối thiểu | Fake adapter và integration kiểm hợp đồng |
| Đổi giao diện không đổi nghiệp vụ | Domain/application tách khỏi component | Test use case không khởi động trình duyệt |
| Không lộ secret | Server-only infrastructure, quyền runtime tối thiểu | Kiểm bundle, log và secret scan |
| Dễ vận hành | Worker tách tiến trình, log gắn request/event ID | Theo dõi job lỗi, rollback và restore |

## 11. Rủi ro, đánh đổi và phần cần duyệt

- Dùng cùng codebase giúp giảm vận hành nhưng deploy web lỗi có thể ảnh hưởng cả ba nhóm người dùng. Cần staging và rollback.
- PostgreSQL giữ cả nghiệp vụ và job nền, có thể cạnh tranh tài nguyên; hạn chế pool/concurrency và theo dõi queue lag trước tách hạ tầng.
- Giữ domain thuần có chi phí mapping; áp dụng cho báo giá/chọn thầu/trạng thái, không biến CRUD danh mục thành nhiều lớp không cần thiết.
- Admin điều phối lời mời giúp kiểm soát pilot nhưng cần nhân sự; chưa thiết kế thuật toán tự phân phối hay AI.
- Cần anh duyệt A-01 modular monolith; A-04 Next.js chung cho web/API; A-05 bộ công nghệ; và các P-01–P-06. Việc duyệt tài liệu không đồng nghĩa cho phép deploy.

Đọc tiếp theo thứ tự: [System Design](system-design.md) → [UI/UX](ui-ux.md) → [Design System](design-system.md).
