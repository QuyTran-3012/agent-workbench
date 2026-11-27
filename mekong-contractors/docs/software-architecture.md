# Software Architecture — Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20 · **Đồng bộ quyết định 2026-11-27; TECH-01/MEDIA-01 đã chốt, DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; UI-01 đã duyệt 2026-11-27**.

Skill chính: [architecture-patterns](../.claude/skills/architecture-patterns/SKILL.md). Nguồn nghiệp vụ: [business-flow.md](business-flow.md), BF-01–BF-09 và FR-001–FR-023. Quyết định ngày 2026-11-27 tại [docs/README](README.md#quyết-định-còn-mở) thay chi tiết cũ: D-01/D-03/TECH-01/MEDIA-01 đã chốt, D-02 hoãn. Nền app đã được P01 bàn giao; tài liệu này không coi module nghiệp vụ đã triển khai.

## 1. Phạm vi và bốn trạng thái truy cập

| Trạng thái | Quyền |
|---|---|
| Khách vãng lai | Xem danh sách/profile/bài công khai và trạng thái bài công khai; gửi comment không login, tối đa 5 ảnh + 1 video mỗi lần |
| Khách đăng nhập | Có thêm xác thực từng công trình/ngôi nhà và lưu/xem/bỏ nhà thầu yêu thích; không quản lý thi công hoặc chọn báo giá |
| Nhà thầu đã duyệt | Đăng nhập, sửa hồ sơ/bài của mình, tối đa 10 ảnh + 2 video mỗi bài; tự đặt hai trạng thái bài, chia sẻ URL và gửi link xác thực email |
| Admin | Duyệt nhà thầu, nhận báo cáo và ẩn bài/comment theo quyền; không giả làm khách xác thực công trình |

Nhà thầu chưa duyệt hoặc bị khóa không được dùng quyền đăng nhập nhà thầu. Khách đăng ký tài khoản không cần đi qua luồng Admin duyệt nhà thầu và không tự được cấp vai trò nhà thầu. Chưa thiết kế một tài khoản có nhiều vai trò; nếu mở rộng sau phải có quy tắc chống tự xác nhận rõ ràng.

Xem/chọn để cân nhắc hoặc liên hệ không đồng nghĩa chấp nhận báo giá. Xác thực khách không đồng nghĩa Admin duyệt tài khoản, duyệt nội dung hoặc nghiệm thu hoàn thành. Không có chat, ký điện tử, thanh toán, giữ tiền, vật liệu hoặc ứng dụng native.

## 2. A-01 — Kiến trúc tổng thể đề xuất

**Modular monolith:** một web/API Next.js chia module, một worker nhẹ pg-boss concurrency 1, PostgreSQL và media volume riêng `/data/media` trên VPS. Cùng codebase, không yêu cầu các module gọi HTTP qua lại.

![Kiến trúc hiện hành](diagrams/architecture-overview.png)

[Mở SVG](diagrams/architecture-overview.svg).

```mermaid
flowchart TB
    G[Khách vãng lai] --> PUBLIC[Web công khai và comment]
    C[Khách đăng nhập] --> CUSTOMER[Xác thực từng công trình và yêu thích]
    T[Nhà thầu đã duyệt] --> CONTRACTOR[Hồ sơ, bài, trạng thái và xác thực email]
    A[Admin] --> ADMIN[Duyệt, điều phối, kiểm duyệt]
    PUBLIC --> APP[Use case và policy theo tài nguyên]
    CUSTOMER --> APP
    CONTRACTOR --> APP
    ADMIN --> APP
    APP --> DB[(PostgreSQL)]
    APP --> STORAGE[Storage put/get: volume /data/media]
    DB --> WORKER[Worker nhẹ: email và dọn media]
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
| Showcase | Bài/revision, trạng thái D-03 và URL public dùng chia sẻ; contractor chỉ đặt hai trạng thái đầu | BF-02, D-03 |
| Guest Contribution | Comment và media riêng của từng lần gửi, có hoặc không có customer account | BF-04 |
| Customer Verification | Một bản ghi unique postId, một email/người xác thực tại một thời điểm, token 14 ngày một lần; decline/withdraw cho thay email trên cùng record, lịch sử VerificationEvent giữ cả hai | BF-08, D-01 |
| Favorites | Quan hệ riêng customer–contractor, lưu/bỏ idempotent | BF-09 |
| Internal Work | Hoãn toàn bộ nhu cầu/quote/award; không triển khai module trong đợt này | D-02 |
| Trạng thái bài công khai | Read model từ Showcase, không Project riêng hoặc timeline; ai cũng xem | D-03 |
| Asset / Storage | Browser xử lý ảnh/poster; upload stream kiểm file; storage put/get local disk; quota/rate/retention và quyền private file | BF-02, BF-04, MEDIA-01 |
| Moderation/Audit | Bài/comment hiện ngay; report → Admin ẩn có lý do/audit; Tranh chấp xác thực đã duyệt 2026-11-27: report reason riêng, Admin gỡ, reason/event/email hai bên | BF-07, D-01 |
| Email | Port nhà cung cấp ngoài cấu hình được, Mailpit dev; auth và link xác thực gửi sau commit, retry/dedupe | BF-01, BF-08 |

ShowcasePost giữ nội dung và trạng thái Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực. Verification theo post/revision, không hồ sơ Contractor. Share URL là chính URL bài public; verification link chứa token riêng, không đưa token vào share URL. D-02 hoãn, không có Project/quote module mới; model legacy trong baseline Prisma không phải chức năng được mở.

## 5. A-04 — Các bất biến xuyên module

- Customer cần phiên active, role customer và email đã xác minh trùng email được contractor mời; chỉ bài contractor đánh dấu đã xong mới xác thực.
- Mỗi bài một bản ghi verification unique postId và một người xác thực; mọi tạo/resend/response/edit dùng transaction ngắn, cùng thứ tự khóa post → verification. Hai accept đồng thời chỉ một lần ghi thành công.
- Link một lần, 14 ngày, resend vô hiệu link cũ; đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực. Khi đang verified không đổi email; edit trả Đã xong chưa xác thực và cùng khách reverify. Sau decline/withdraw contractor có thể mời email khác: cập nhật cùng record unique postId về invited, token mới/void token cũ, bài Đã xong chưa xác thực; khách cũ không còn quyền thao tác, VerificationEvent/audit giữ cả hai lịch sử, chỉ public username hiện hành.
- Contractor active + approved + owner; không tự đặt Đã xác thực, không tự xác nhận. Admin không phản hồi thay khách. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA.
- Bài/comment hợp lệ hiện ngay, report → Admin ẩn; không hàng chờ duyệt trước. Validation file không phải premoderation.
- Favorites unique customer–contractor và riêng theo tài khoản; không phải hợp đồng/xác thực. Media bài 10/2, comment 5/1, kể cả slot đồng thời; không trộn media parent.
- Status/response/moderation thay đổi phải làm mới public ISR và chặn đọc file đã ẩn; private file qua route kiểm quyền, không Caddy public alias vào toàn volume.

Audit/outbox cùng transaction; email gửi sau commit qua provider port. Worker không transcode hoặc xử lý ảnh bằng sharp; browser làm ảnh/poster, server chỉ stream/kiểm và lifecycle nhẹ.

## 6. A-05 — Công nghệ và cách tận dụng workspace

| Thành phần theo TECH-01 đã chốt | Cấu hình đợt này |
|---|---|
| Next.js/React/Prisma | Nền P01 pin Next 16.4.6, React 19.3.1, Prisma 7.10.1; giữ DB/auth/storage riêng Mekong |
| Better Auth | Customer sign-up/login/email verified; contractor Admin gate; revoke/reset; role do server cấp |
| Postgres | Đếm login khoảng 10/phút/IP và 5/phút/email; signed cookie session cache nhưng vẫn kiểm revoke/ban; Prisma pool 5–10 |
| pg-boss | Một worker nhẹ concurrency 1, email/lifecycle media; retry/dedupe, không server transcode |
| Storage put/get | `/data/media` volume VPS; adapter local disk, có thể thay R2 sau mà không đổi use case; không MinIO |
| Caddy/web | HTTPS, public file có kiểm soát visibility; private file chỉ qua route server kiểm quyền; public pages ISR, overload 429 |
| Docker Compose | VPS 1–2 core/2–4 GB RAM/30–40 GB disk: web ~768 MB, PG ~512 MB, worker ~256 MB; PG shared_buffers 256 MB, max_connections ~30; Caddy |
| Email | Provider dịch vụ ngoài sau port cấu hình, Mailpit ở dev; không dùng VPS gửi SMTP trực tiếp tới người nhận |
| Build/ops | Build image trên máy dev, ship bằng docker save/ssh/docker load; không next build trên VPS; swap 2 GB, log limits, alert disk 80%; pg_dump mỗi ngày giữ 7 + rsync media về dev; staging dev và load test khoảng 50 users |
| UI | Component/token Design System; DS-01 đã duyệt 2026-11-27, áp mức kiểm theo task, không sao navigation workspace; wireframes đã duyệt (UI-01, 2026-11-27) |

Nguồn: [quyết định TECH-01/MEDIA-01](README.md#quyết-định-còn-mở). Không dùng chung DB, session, secret hoặc volume với Personal Workspace. Tên adapter/provider concrete là lựa chọn triển khai, không tự mua dịch vụ.

## 7. Cấu trúc dự kiến, chưa tạo

```text
app/                     web/API Mekong (nền P01 đã có)
  src/app/               public, customer, contractor, admin, api
  src/modules/           các module ở mục 4
  src/components/        component theo Design System
  src/server/            auth, persistence, composition, observability
  worker/                email, outbox và lifecycle media nhẹ
  prisma/                schema/migration sau khi chốt
  tests/                 unit, integration, E2E
```

Không tạo thư mục/code rỗng trong lần đồng bộ tài liệu này. Test use case bằng port/fake khi hợp lý; bất biến database và transaction cần integration test riêng khi triển khai.

## 8. Đánh đổi và tiêu chí rà thiết kế

Một VPS có điểm lỗi chung; budget RAM/disk đã chốt không phải SLA hay kết quả đo. Quota video, pool nhỏ, worker concurrency 1 và build ngoài VPS là ràng buộc đợt này; đo tải staging trước phát hành.

D-01 lõi email/link/revision, D-03 trạng thái/share URL, TECH-01 và MEDIA-01 đã chốt. DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; UI-01 đã duyệt 2026-11-27, gồm G04 theo trạng thái bài, không timeline. D-02 hoãn, không mở quote/Project từ model nền hoặc bản vẽ cũ.

Đọc tiếp [System Design](system-design.md) → [UI/UX](ui-ux.md) → [Design System](design-system.md). Truy vết FR/BF và trạng thái kiểm tra ở [docs/README.md](README.md).

## Mức kiểm DS-01 đã duyệt 2026-11-27

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest green/amber CTA/Georgia headings, quản lý teal #0F766E + neutral. Mỗi task FE kiểm WCAG AA 4.5:1 chữ thường, 3:1 chữ lớn và viền/focus UI; @axe-core/playwright trong spec đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ, screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Quyền revoke thuộc Customer Verification, Report reason/list thuộc Moderation; API Admin kiểm quyền rồi gọi use case, không để page tự sửa trạng thái. Token và quyền khách cũ bị vô hiệu, email sau commit, không thêm khả năng Admin accept thay khách.
