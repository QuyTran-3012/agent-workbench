# Software Architecture — Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20 · **Đồng bộ Business Flow đã chốt; giải pháp kỹ thuật chờ duyệt**.

Skill chính: [architecture-patterns](../.claude/skills/architecture-patterns/SKILL.md). Nguồn nghiệp vụ: [business-flow.md](business-flow.md), BF-01–BF-09 và FR-001–FR-023. D-01–D-03 vẫn là chi tiết còn mở, không được tự coi đã giải quyết. Chưa có code ứng dụng.

## 1. Phạm vi và bốn trạng thái truy cập

| Trạng thái | Quyền |
|---|---|
| Khách vãng lai | Xem danh sách/profile/bài công khai và phần tiến độ được xuất bản; gửi comment không login, tối đa 5 ảnh + 1 video mỗi lần |
| Khách đăng nhập | Có thêm xác thực từng công trình/ngôi nhà và lưu/xem/bỏ nhà thầu yêu thích; không quản lý thi công hoặc chọn báo giá |
| Nhà thầu đã duyệt | Đăng nhập, sửa hồ sơ/bài của mình, tối đa 10 ảnh + 2 video mỗi bài; nhu cầu được giao, báo giá và tiến độ theo quan hệ |
| Admin | Duyệt nhà thầu, điều phối nghiệp vụ nội bộ và kiểm duyệt theo quyền; không giả làm khách xác thực công trình |

Nhà thầu chưa duyệt hoặc bị khóa không được dùng quyền đăng nhập nhà thầu. Khách đăng ký tài khoản không cần đi qua luồng Admin duyệt nhà thầu và không tự được cấp vai trò nhà thầu. Chưa thiết kế một tài khoản có nhiều vai trò; nếu mở rộng sau phải có quy tắc chống tự xác nhận rõ ràng.

Xem/chọn để cân nhắc hoặc liên hệ không đồng nghĩa chấp nhận báo giá. Xác thực khách không đồng nghĩa Admin duyệt tài khoản, duyệt nội dung hoặc nghiệm thu hoàn thành. Không có chat, ký điện tử, thanh toán, giữ tiền, vật liệu hoặc ứng dụng native.

## 2. A-01 — Kiến trúc tổng thể đề xuất

**Modular monolith:** một web/API Next.js chia module, một worker riêng, PostgreSQL và object storage riêng của dự án. Cùng codebase, không yêu cầu các module gọi HTTP qua lại.

![Kiến trúc hiện hành](diagrams/architecture-overview.png)

[Mở SVG](diagrams/architecture-overview.svg).

```mermaid
flowchart TB
    G[Khách vãng lai] --> PUBLIC[Web công khai và comment]
    C[Khách đăng nhập] --> CUSTOMER[Xác thực từng công trình và yêu thích]
    T[Nhà thầu đã duyệt] --> CONTRACTOR[Hồ sơ, bài, nhu cầu, báo giá, tiến độ]
    A[Admin] --> ADMIN[Duyệt, điều phối, kiểm duyệt]
    PUBLIC --> APP[Use case và policy theo tài nguyên]
    CUSTOMER --> APP
    CONTRACTOR --> APP
    ADMIN --> APP
    APP --> DB[(PostgreSQL)]
    APP --> STORAGE[Object storage]
    DB --> WORKER[Worker: media và thông báo]
```

| Phương án | Đánh đổi | Quyết định đề xuất |
|---|---|---|
| Logic nằm trong page/route | Nhanh lúc đầu, dễ lặp và thiếu kiểm quyền | Không chọn |
| Modular monolith + worker | Transaction gọn, ít hạ tầng; cần kiểm soát phụ thuộc | Chọn cho giai đoạn đầu |
| Microservices | Tách deploy nhưng thêm lỗi mạng, vận hành và nhất quán phân tán | Chỉ xem xét khi có nhu cầu đo được |

## 3. A-02 — Phân lớp và phụ thuộc

Presentation (page/form/action/handler) → Application (use case, policy, transaction) → Domain (trạng thái, bất biến). Infrastructure triển khai port của application: persistence, file, clock, email và queue.

Domain không import React, Next.js hoặc Prisma. Chỉ tạo port ở ranh giới cần thay thế/kiểm thử, không bắt mọi CRUD có nhiều lớp. Composition trên server nối adapter với use case. Page không tự quyết định actor, trạng thái duyệt, số lượng media hoặc kết quả xác thực.

Dùng chung use case cho Server Action và Route Handler. Phân biệt đọc công khai, customer session, contractor session đã approved và guest upload ticket. Ticket upload không phải tài khoản khách và không cấp quyền xác thực công trình.

## 4. A-03 — Module và quyền sở hữu dữ liệu

| Module | Dữ liệu/trách nhiệm | Luồng |
|---|---|---|
| Identity/Access | User, session, role; đăng ký khách; Admin grants; chặn contractor pending/suspended | BF-01, BF-08, BF-09 |
| Contractor | Hồ sơ, thành viên owner, trạng thái Admin duyệt, dịch vụ/địa bàn | BF-01, BF-03 |
| Showcase | Bài công trình, phiên bản title/detail/media, trạng thái xuất bản | BF-02 |
| Guest Contribution | Comment và media riêng của từng lần gửi, có hoặc không có customer account | BF-04 |
| Customer Verification | Đề nghị và phản hồi cho đúng bài công trình/phiên bản, customer được quyền trả lời | BF-08 |
| Favorites | Quan hệ riêng customer–contractor, lưu/bỏ idempotent | BF-09 |
| Internal Work | Admin tiếp nhận nhu cầu, lời mời, báo giá/phiên bản, ghi nhận lựa chọn ngoài website | BF-05, D-02 |
| Construction Progress | Hồ sơ thi công riêng, mốc/cập nhật; projection tiến độ được phép xuất bản | BF-06, D-03 |
| Asset | Upload intent/ticket, slot theo loại file, quarantine, derivative và quyền đọc | BF-02, BF-04 |
| Moderation/Audit | Duyệt/ẩn nội dung, khiếu nại, lịch sử; không giả khách phản hồi | BF-07, D-01 |
| Notification | Inbox theo tài khoản, sự kiện và email tùy chọn | Các luồng có tài khoản |

ShowcasePost là bài một ngôi nhà đã xây; Project là hồ sơ thi công nội bộ. Verification gắn **ShowcasePost revision**, không gắn toàn hồ sơ Contractor hoặc đồng nghĩa Project completed. PublicProgress là dữ liệu được chọn xuất bản, không trả nguyên Project. Liên kết bài–Project nếu có phải được gán rõ và cho phép xuất bản, không tự đoán từ tên/ảnh.

## 5. A-04 — Các bất biến xuyên module

- Customer đăng nhập được xác thực nếu có quyền với đề nghị cụ thể; đăng nhập không tự chứng minh quan hệ chủ nhà (D-01).
- Quyền contractor yêu cầu account active + contractor approved + ownership/assignment hiện tại. Quyền customer không vượt qua điều kiện này.
- Một lần xác nhận gắn đúng bài và revision; nội dung mới xuất bản không kế thừa dấu xác nhận của revision cũ.
- Pending/declined/expired không hiển thị như confirmed. Nhà thầu không tự xác nhận bài của mình như khách độc lập.
- Favorite unique theo customer–contractor; không được chuyển thành hợp đồng hoặc xác thực. Danh sách riêng theo tài khoản.
- Bài tối đa 10 ảnh + 2 video; comment tối đa 5 ảnh + 1 video **mỗi lần gửi**. Slot đang giữ và media đã gắn cùng được tính khi kiểm giới hạn.
- Comment media không nhập gallery bài. Media upload và danh tính khách là hai khái niệm tách biệt.
- Khách, kể cả đã xác thực công trình, không có quyền đọc báo giá nội bộ, sửa tiến độ hoặc nghiệm thu qua website.

Gửi/phản hồi xác thực, xuất bản revision, sửa quyền và gắn media đi qua use case giữ transaction ngắn. Email và xử lý video chạy sau commit; outbox dùng để không mất sự kiện. Không lấy kết quả email làm điều kiện một phản hồi có được ghi nhận hay không.

## 6. A-05 — Công nghệ và cách tận dụng workspace

| Thành phần đề xuất | Điều kiện trước triển khai |
|---|---|
| Next.js/React/TypeScript | Pin phiên bản tương thích sau kiểm chứng; dùng chung UI/server, không đặt secret trong client |
| Better Auth | Customer sign-up; login contractor có Admin gate; revoke, reset, MFA Admin; role do server gán |
| PostgreSQL/Prisma | Database riêng dev/test/prod; transaction/constraint; major tương thích auth |
| pg-boss + worker | Queue cho media/email; dedupe/outbox và quyền migration riêng |
| S3-compatible storage | Private originals/quarantine, public derivatives theo policy, lifecycle/quota |
| shadcn/Tailwind | Nền component theo Design System, không sao chép navigation cá nhân của workspace |

[Better Auth Prisma adapter](https://better-auth.com/docs/adapters/prisma), đối chiếu 2026-11-20, đang hướng dẫn Prisma 7 và ghi Prisma 8 chưa được hỗ trợ. Chưa cài hoặc khóa patch ứng dụng.

Nguồn đối chiếu workspace đã ghi trước ở tài liệu lưu; chỉ tận dụng pattern auth, service, queue và token. Không dùng chung DB, session, secret, bucket hoặc module AI. Lượt đồng bộ này không audit lại source workspace hoặc nâng cấp dependency của nó.

## 7. Cấu trúc dự kiến, chưa tạo

```text
app/                     web/API tương lai
  src/app/               public, customer, contractor, admin, api
  src/modules/           các module ở mục 4
  src/components/        component theo Design System
  src/server/            auth, persistence, composition, observability
  worker/                media, outbox và notification
  prisma/                schema/migration sau khi chốt
  tests/                 unit, integration, E2E
```

Không tạo thư mục/code rỗng trong lần đồng bộ tài liệu này. Test use case bằng port/fake khi hợp lý; bất biến database và transaction cần integration test riêng khi triển khai.

## 8. Đánh đổi và tiêu chí rà thiết kế

Dùng một app giúp triển khai gọn nhưng có điểm lỗi chung. PostgreSQL vừa lưu nghiệp vụ vừa làm queue cần giới hạn pool/concurrency. Video có chi phí lớn hơn ảnh, chưa thể giữ ước lượng storage cũ khi chưa chốt dung lượng/thời lượng.

D-01 quyết định ai được xác nhận và hiệu lực kết quả; thiết kế giữ được request/revision/customer riêng để không mặc định ai đăng ký cũng xác nhận được. D-02 quyết định chi tiết Admin ghi nhận nhu cầu/báo giá. D-03 quyết định phạm vi/đường xem tiến độ. Các chi tiết này được nêu là còn mở trong Business Flow, không hỏi duyệt lại toàn bộ nghiệp vụ đã chốt.

Đọc tiếp [System Design](system-design.md) → [UI/UX](ui-ux.md) → [Design System](design-system.md). Truy vết FR/BF và trạng thái kiểm tra ở [docs/README.md](README.md).
