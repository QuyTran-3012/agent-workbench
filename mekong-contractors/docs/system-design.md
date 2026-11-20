# System Design — Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20 · **Đồng bộ Business Flow đã chốt; chưa triển khai, benchmark hoặc cam kết SLA**.

Skill chính: [senior-architect](../.claude/skills/senior-architect/SKILL.md); dùng thêm quy tắc PostgreSQL của repo cho thiết kế dữ liệu. Nguồn: [Business Flow](business-flow.md), FR-001–FR-023; ranh giới: [Software Architecture](software-architecture.md). D-01–D-03 là phần chi tiết chưa được quyết định đủ trong nguồn, được giữ nguyên trạng thái.

## 1. Quyền và phạm vi

- Khách vãng lai xem nội dung công khai, phần tiến độ được xuất bản và gửi comment không login.
- Customer account đăng nhập để xác thực **từng công trình/ngôi nhà** và quản lý danh sách yêu thích của mình. Không mở quyền chọn báo giá, cập nhật tiến độ hoặc xác nhận hoàn thành.
- Contractor account chỉ login sau Admin approval; mọi thao tác còn kiểm approved/active và ownership/assignment hiện tại.
- Admin quản lý nhu cầu/báo giá nội bộ và ghi nhận kết quả trao đổi bên ngoài theo BF-05; không giả danh khách xác thực.
- Bài nhà thầu tối đa **10 ảnh + 2 video mỗi bài**; comment tối đa **5 ảnh + 1 video mỗi lần gửi**. Số lượng độc lập theo loại, không phải tổng file bất kỳ.

Không có native app, chat, e-sign, thanh toán, escrow, vật liệu hoặc rating sao mặc định. Comment, phản hồi xác thực, Admin approval và nghiệm thu thi công là những đối tượng/hành động khác nhau.

## 2. Ước lượng và mục tiêu đề xuất

Các con số dưới đây là giả định lập kế hoạch, chưa phải dữ liệu thị trường hoặc kết quả đo.

| Đầu vào | Giá trị giả định |
|---|---:|
| MAU / DAU | 2.000 / 500 |
| Request nghiệp vụ/người/ngày | 40 |
| Phiên đồng thời kiểm thử | 50 |
| Bài nhà thầu mới/tháng | 200 |
| Comment mới/tháng | 500 |

500 × 40 = 20.000 request/ngày ≈ 0,23 request/giây trung bình; giả định đỉnh 10 lần ≈2,3 request/giây, chưa gồm tải media và polling. Đặt mục tiêu thử 20 request/giây với 50 phiên, ghi rõ cấu hình/dataset khi có code; không suy ra máy chủ đủ tải chỉ từ phép tính này.

Ví dụ storage: một bài trung bình 4 ảnh ×1,5 MB và 0,5 video ×60 MB → 36 MB; 200 bài →7,2 GB/tháng. Một comment trung bình 2 ảnh ×1,5 MB và 0,2 video ×30 MB →9 MB; 500 comment →4,5 GB/tháng. Tổng khoảng 11,7 GB, cộng derivative giả định 30% →15,21 GB/tháng, chưa tính file riêng, versioning, backup và bandwidth. Đây không phải giới hạn byte/thời lượng được duyệt. Cần thay bằng dữ liệu pilot trước báo giá storage/worker/CDN.

| Mục tiêu nội bộ | Điều kiện kiểm chứng |
|---|---|
| API đọc p95≤700ms, ghi thường p95≤1,5s | Đo khi có implementation; loại upload/transcode/dịch vụ ngoài |
| Web responsive | Kiểm 360–1440 CSS px và reflow/zoom; không giả định chỉ dùng điện thoại |
| Availability mục tiêu99,5%/tháng | Chưa HA/SLA bồi thường; cần ngân sách/topology tương ứng |
| DB RPO≤1 giờ, RTO≤8 giờ trong giờ hỗ trợ | Chỉ áp dụng nếu PITR và restore drill thực tế đáp ứng |
| File backup RPO đề xuất≤24 giờ | Độc lập DB PITR; đối chiếu asset khi restore |

## 3. Thành phần và vùng tin cậy

```mermaid
flowchart TB
    B[Browser: public hoặc session theo vai trò] --> E[HTTPS edge và rate limit]
    E --> W[Next.js: web, API, service và policy]
    W --> DB[(PostgreSQL)]
    W --> Q[Private storage và quarantine]
    B -->|Upload intent có hạn| Q
    DB --> J[Worker và outbox]
    J --> Q
    J --> EMAIL[Email giao dịch nếu được cấu hình]
    W --> CDN[Public derivative được xuất bản]
    W --> OBS[Log và metrics]
    J --> OBS
```

Browser không được tin cậy; user ID, role, approved, số lượng file và trạng thái phản hồi do server kiểm. DB không mở cổng internet; runtime không dùng superuser. Public endpoint chỉ trả DTO công khai. Customer/contractor/Admin data không vào shared cache; request detail riêng không được công khai chỉ vì biết ID.

## 4. Mô hình dữ liệu logic

```mermaid
erDiagram
    USER ||--o{ CONTRACTOR_MEMBER : manages
    CONTRACTOR ||--o{ CONTRACTOR_MEMBER : has
    CONTRACTOR ||--o{ SHOWCASE_POST : owns
    SHOWCASE_POST ||--|{ POST_REVISION : versions
    POST_REVISION ||--o{ POST_MEDIA : contains
    SHOWCASE_POST ||--o{ COMMENT : receives
    COMMENT ||--o{ COMMENT_MEDIA : contains
    POST_REVISION ||--o{ VERIFICATION_REQUEST : targets
    USER ||--o{ VERIFICATION_REQUEST : assigned_customer
    VERIFICATION_REQUEST ||--o| VERIFICATION_RESPONSE : receives
    USER ||--o{ FAVORITE : saves
    CONTRACTOR ||--o{ FAVORITE : saved
    CONSTRUCTION_REQUEST ||--o{ QUOTATION : receives
    CONSTRUCTION_REQUEST ||--o| AWARD : records
    AWARD ||--|| PROJECT : creates
    PROJECT ||--o{ PROGRESS_UPDATE : tracks
    PROJECT ||--o{ PUBLIC_PROGRESS : publishes
```

ERD là quan hệ cốt lõi, không thay schema triển khai. User gồm customer, contractor hoặc Admin; chưa mở mô hình nhiều vai trò cùng tài khoản. ContractorMember chuẩn bị quan hệ owner, không tự thêm UI nhiều nhân viên. Comment.user_id nullable để giữ quyền comment không login. Người nhận đề nghị xác thực có thể được gán sau khi đăng ký và kiểm điều kiện, nhưng phản hồi hợp lệ luôn cần customer_user_id.

| Nhóm/bảng | Trường/ràng buộc thiết kế |
|---|---|
| User/auth | ID, role do server cấp, trạng thái khóa; session/account/recovery theo Better Auth; đăng ký khách không tạo approved contractor |
| ContractorApproval | Contractor, pending/approved/rejected/suspended, reviewer, lý do, approved_at; kích hoạt credential không thay quyết định duyệt |
| Contractor / Member / Catalog | Thông tin công khai, owner; địa bàn/dịch vụ theo danh mục có nguồn; giấy tờ không nằm public DTO |
| ShowcasePost / PostRevision | Contractor, current_published_revision_id; revision giữ title, detail, content version, trạng thái xuất bản; không sửa đè nội dung đã được xác thực |
| PostMedia / Asset | Revision và asset FK, ảnh/video, thứ tự; tối đa 10 ảnh/2 video, gồm slot còn giữ chỗ trong draft; originals/derivatives tách trạng thái |
| Comment / CommentMedia | Post, user nullable, nội dung, tên hiển thị theo policy, moderation_status, submission hash; mỗi lần gửi tối đa 5 ảnh/1 video |
| VerificationRequest | Post + revision, requester contractor, target customer nullable tới khi gán hợp lệ, pending/confirmed/declined/expired/revoked/needs_reconfirmation, expiry và version |
| VerificationResponse | Request unique, customer_user_id, answer, responded_at, revision đã xem; chỉ đúng customer được quyền theo D-01 trả lời; audit không sửa đè |
| Favorite | customer_user_id + contractor_id unique, created_at; danh sách riêng; xóa/lưu lặp idempotent |
| ConstructionRequest / Invitation | Admin phụ trách, customer contact riêng không bắt buộc user account, mô tả, địa bàn/dịch vụ, state/version; lời mời unique request–contractor |
| Quotation / Item | Invitation, version_no unique, hiệu lực, phạm vi/loại trừ và chi tiết tiền; submitted bất biến; nhà thầu không xem giá đối thủ |
| Award / Project | Unique request_id của lựa chọn đang được ghi nhận; project.award_id unique; Admin ghi nhận quyết định đã thống nhất ngoài website, có lý do/nguồn |
| ProgressUpdate / PublicProgress | Nhật ký riêng khác projection công khai; public projection allowlist nội dung, media đã duyệt, version và published_at; không có giá/địa chỉ riêng |
| UploadTicket / Intent | Context guest draft hoặc actor account, parent, loại slot, hạn, max bytes, token hash và consumed; không cho tái dùng ở parent khác |
| Notification / Audit / Outbox | Recipient account, event ID và trạng thái; audit actor và tài nguyên; outbox dedupe/lease; không tạo inbox tài khoản cho khách vãng lai |

ID khó đoán không thay policy. Tiền VND dùng numeric chính xác, JSON dạng chuỗi; quantity dùng decimal, không float. Timestamp UTC/timestamptz, UI giờ Việt Nam. FK/unique/CHECK bảo vệ quan hệ; foreign key phục vụ join/xóa cần index phù hợp.

Index ban đầu: published posts(contractor_id,published_at,id); comments(post_id,status,created_at,id); favorites(customer_user_id,created_at,id) và unique customer–contractor; verification requests(target_customer_user_id,status,created_at) và post/revision; requests(managed_by_user_id,created_at,id); invitations(contractor_id,status); outbox(status,next_attempt_at). Chọn thêm index sau EXPLAIN, không index mọi cột.

## 5. Đăng nhập và phân quyền

| Cửa vào | Điều kiện |
|---|---|
| Đăng ký khách | Tạo role customer, không tự nhận role contractor/Admin từ payload |
| Login nhà thầu | Contractor approved/active trước cấp quyền phiên; pending/rejected/suspended bị chặn |
| Login khách | Account customer hợp lệ; không cần Admin duyệt tư cách nhà thầu |
| Tạo/sửa bài | Session contractor + approved/active + ownership hiện tại |
| Bình luận public | Account là tùy chọn; target public, ticket/draft scope và quota hợp lệ |
| Phản hồi xác thực | Session customer + account active + request đúng người được phép + revision/trạng thái còn hợp lệ |
| Favorites | Session customer; customer ID lấy từ phiên, không từ form |
| Nhu cầu/báo giá nội bộ | Admin theo quyền hoặc contractor đúng assignment; customer không được quyền từ việc favorite/verify |

Kiểm state/role/ban ở server trên từng thao tác, không chỉ sidebar. Admin MFA và cấp quyền tách riêng. Recovery/activation không được nâng pending contractor thành approved. Nếu có cookie hợp lệ của role không phù hợp, vẫn 403; thao tác cần login nhưng chưa có phiên trả401. [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## 6. Xác thực theo công trình và phiên bản

![Sequence xác thực công trình](diagrams/system-verification-sequence.png)

[Mở SVG](diagrams/system-verification-sequence.svg).

```mermaid
sequenceDiagram
    actor T as Nhà thầu đã duyệt
    actor C as Khách đăng nhập
    participant W as Use case
    participant D as PostgreSQL
    T->>W: Đề nghị xác thực bài và revision cụ thể
    W->>D: Lưu đề nghị; gán khách theo policy D-01
    C->>W: Mở đúng đề nghị sau đăng nhập
    W-->>C: Nội dung revision cần xác nhận
    C->>W: Xác nhận hoặc từ chối, expectedVersion, key
    W->>D: BEGIN; khóa post rồi request
    W->>D: Kiểm actor, eligibility, revision, trạng thái và hạn
    W->>D: Response + state + audit + outbox
    W->>D: COMMIT
    W-->>C: Kết quả của công trình đã chọn
```

Không coi mở link/đăng nhập là đồng ý. Link đề nghị không đủ cấp quyền phản hồi cho tài khoản bất kỳ. D-01 phải quyết định cách gán và chứng minh quan hệ; trước khi policy này được chọn/đáp ứng, không cấp nhãn xác nhận hợp lệ chỉ dựa vào user đã đăng ký. Không cho role contractor tự xác nhận bài mình như khách; tài khoản giả/cùng người qua nhiều account vẫn cần quy trình chống gian lận, không tuyên bố đã giải quyết.

Gửi response và xuất bản revision mới dùng cùng thứ tự khóa post → request liên quan; kiểm revision đang public dưới khóa. Customer xác nhận revision A không xác nhận B. Chỉ sửa nháp chưa xuất bản không làm thay đổi revision public; khi xuất bản B, giữ lịch sử A và gỡ tính hiện hành của xác nhận A, chuyển sang needs_reconfirmation theo policy đề xuất.

Pending/declined/expired/revoked không được tính như confirmed. Unique response/request và key scoped actor+operation chống retry. Aggregate nhãn công khai chỉ tính confirmed hợp lệ của revision hiện hành, không tổng cộng mọi yêu cầu gửi đi. Một nhà thầu có nhiều bài; kết quả không lan sang bài khác.

Public DTO chứa revision ID; nội dung và nhãn xác nhận phải lấy từ cùng revision. Cache public phân biệt theo revision và được invalidation khi publication/response/moderation thay đổi; không ghép nội dung revision mới với badge từ cache revision cũ. Gỡ nội dung/thu hồi quyền phải chặn đọc nguồn ngay và purge các derivative/cache liên quan theo quy trình vận hành.

## 7. Favorites, nội bộ báo giá và tiến độ

Favorite: lưu upsert theo unique customer–contractor, xóa chỉ mục của customer hiện tại; GET không làm thay đổi dữ liệu. Danh sách không public cache. Nếu contractor bị ẩn, mục lưu có thể hiện không khả dụng mà không lộ thông tin bị ẩn; policy cần chốt giao diện.

BF-05 vẫn giữ: Admin tiếp nhận nhu cầu, mời đúng nhà thầu, nhà thầu gửi báo giá, Admin ghi nhận lựa chọn đã trao đổi ngoài hệ thống (D-02). Transaction ghi nhận lựa chọn: khóa request rồi quote, kiểm version/trạng thái/hiệu lực/contractor, tạo award và project cùng audit/outbox. Unique award(request_id) chặn chọn trùng. Customer không có endpoint accept quote hoặc completion confirmation.

Trạng thái Project đề xuất: pending_start → active → completion_requested → completed, có paused/cancelled. Nhà thầu đề nghị; Admin ghi nhận kết quả trao đổi bên ngoài theo policy D-02, không thêm nút nghiệm thu cho khách. Xác thực khách về một bài công trình không chuyển Project sang completed.

D-03: PublicProgress là projection được phép xuất bản. Chưa chốt đường khách tìm đúng công trình/phạm vi người xem; thiết kế luôn deny phần riêng cho khách không có quyền. Không tạo public GET /projects/{id} trả nguyên Project. Mọi liên kết bài–tiến độ cần mapping và quyết định xuất bản rõ, không suy ra bằng tên/ảnh.

## 8. API inventory để lập OpenAPI sau này

Dưới /api/v1; endpoint minh họa, chưa phải schema API đã triển khai.

| Endpoint | Quyền/ý nghĩa |
|---|---|
| GET /contractors, /contractors/{id}, /contractors/{id}/posts | Public projection đã được xuất bản |
| GET /posts/{id}, /posts/{id}/comments | Bài/comment public; không trả identity bí mật của người xác nhận |
| GET /public-progress/{publicId} | Chỉ projection cho khách theo D-03; không đọc hồ sơ riêng |
| POST /posts/{id}/comment-drafts; POST /guest-upload-intents; POST /posts/{id}/comments | Guest hoặc customer; scope/limit mỗi draft/comment |
| POST /contractor/posts; PATCH /contractor/posts/{id}; POST /contractor/posts/{id}/publications | Contractor đã duyệt, đúng owner, expectedVersion |
| POST /contractor/posts/{id}/verification-requests | Đúng owner, revision, người nhận theo D-01 |
| GET /customer/verifications; GET /customer/verifications/{id} | Customer đúng người nhận/được phép |
| POST /customer/verifications/{id}/responses | Customer đúng quyền; xác nhận/từ chối; key/version; chưa login401 |
| GET /customer/favorites; PUT /customer/favorites/{contractorId}; DELETE /customer/favorites/{contractorId} | Chỉ danh sách customer hiện tại; PUT/DELETE idempotent |
| POST /admin/contractor-approvals; /admin/post-decisions; /admin/comment-decisions | Admin theo hành động; lý do/audit |
| POST /admin/requests; /admin/invitations; /admin/requests/{id}/awards | Nội bộ Admin; ghi nhận thỏa thuận theo D-02 |
| GET /contractor/invitations; POST /invitations/{id}/quotations; POST /quotations/{id}/submissions | Nhà thầu đúng assignment và approved |
| POST /projects/{id}/progress-updates; POST /projects/{id}/completion-requests | Contractor đúng công việc; thao tác Admin tách theo quyền |
| POST /assets/upload-intents; POST /assets/{id}/finalizations; GET /assets/{id}/download-url | Kiểm parent, actor/ticket, loại/size/slot và visibility |
| GET /notifications; PATCH /notifications/{id} | Account đúng recipient |

Auth endpoints dùng giao thức Better Auth, không tự tạo hash mật khẩu. List mặc định20, trần100, cursor created_at/id; allowlist sort/filter. Lỗi:401 chưa login,403 thiếu quyền,404 che tài nguyên ngoài phạm vi,409 version/state conflict,422 input,429 rate. Payload lỗi có code/message/fieldErrors/requestId, không lộ SQL/token. Idempotency key gắn actor hoặc guest draft, operation và payload hash; cùng key khác nội dung409, replay vẫn kiểm quyền hiện tại.

## 9. Media và guest upload

| Parent | Trần ảnh | Trần video | Quyền |
|---|---:|---:|---|
| Revision bài nhà thầu | 10 | 2 | Owner contractor đã duyệt |
| Một comment submission | 5 | 1 | Guest draft hoặc customer account; không ép login |

Trần áp dụng cả slot đang giữ và media đang gắn dưới khóa parent/draft; không lách bằng nhiều tab, upload song song hoặc sửa payload. Finalize không nhận key tùy ý hoặc chuyển file của parent khác. Thay/xóa media release slot đúng một lần. Gallery bài và media comment độc lập.

Ticket guest ngắn hạn gắn post/draft, token chỉ lưu hash; không cấp quyền xem hồ sơ riêng. Intent cấp URL vào quarantine → kiểm object thực tế → quét/tạo thumbnail/video derivative → usable hoặc rejected. Scanner lỗi thì giữ pending, không fail-open. Chỉ file đủ điều kiện mới được phát theo policy xuất bản. [OWASP file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

Chưa chốt byte/thời lượng/codec, quota tổng hoặc rate cụ thể; phải chốt trước bật upload production. Ảnh/video là loại cho bài/comment; PDF nếu còn dùng chỉ cho bản vẽ riêng của nhu cầu, không tự cho PDF vào gallery/comment. Chặn file thực thi/HTML/SVG không nằm allowlist. Transcode chạy tiến trình cô lập, ít quyền, timeout, giới hạn CPU/RAM/pixel/duration và không cấp network/secret không cần thiết.

Public derivative có thể CDN cache; original/quarantine, giấy tờ và bản vẽ private. Xóa EXIF vị trí khỏi ảnh công khai. Khi gỡ nội dung, purge derivative/cache; không hứa thu hồi bản đã được tải về. URL riêng có hạn hoặc authenticated gateway cho file nhạy cảm; không log signed URL. Ticket bỏ dở và file mồ côi được dọn theo lifecycle.

## 10. Threat model và kiểm thử cần có sau code

| Rủi ro | Thiết kế kiểm soát | Ca nghiệm thu |
|---|---|---|
| Bypass login approval | Server role/state gate trước cấp quyền và mọi mutation | Pending/suspended contractor gọi thẳng auth/API vẫn bị chặn |
| IDOR theo customer/contractor | Policy từng tài nguyên, DTO và no shared private cache | Customer A không trả lời request/xem favorites của B |
| Giả xác nhận | Request đúng customer/revision, policy D-01, audit, chống tự xác nhận | Đổi ID, mở link người khác, gửi response cũ sau publish mới |
| Favorite lộ/chồng | Owner lấy từ session, unique pair, idempotent | Hai tài khoản lưu/bỏ độc lập |
| Spam guest/media | Quota byte/tần suất nhiều tầng, ticket scoped, slot locking | Vượt10/2 hoặc5/1, tráo post/file, upload song song, replay |
| Lộ dữ liệu tiến độ | Public projection allowlist riêng | Biết publicId không đọc được quote/contact/private asset |
| XSS/CSRF/SSRF | Escape/sanitize theo nội dung, origin/CSRF, CORS allowlist, không fetch URL tùy ý | Comment độc hại, form khác miền, URL mạng riêng |
| Video/file độc | Quarantine, verify content, resource limits và worker isolation | MIME giả, quá giới hạn, scanner lỗi, job parser timeout |
| Lạm quyền Admin | MFA, least privilege, reason/audit, không impersonate customer | Operator không tự cấp role hoặc ghi response thay khách |

Đăng nhập/khôi phục/email verification theo auth stack; ban/revoke có hiệu lực với phiên đang mở. Không đưa session, invitation token hoặc PII vào analytics/log/URL công khai. Email verification nếu chọn chỉ chứng minh khả năng truy cập email, không chứng minh chủ ngôi nhà. Retention/evidence/consent hiển thị danh tính người xác nhận cần chốt D-01, chưa mặc định thu CCCD.

## 11. Worker, vận hành và phục hồi

Lưu nghiệp vụ + audit + outbox cùng transaction. Dispatcher có lease, enqueue event ID ổn định; crash có thể delivery lặp, consumer phải dedupe. Inbox unique(event_id,recipient,type). Email có ledger/idempotency provider nếu có, không hứa exactly-once khi provider nhận rồi timeout. Retry/backoff giới hạn, dead-letter có người xử lý; không gọi email/transcode trong transaction.

Dev/test/staging/prod tách DB/bucket/secret. Test không fallback DB dev. Đề xuất container web/worker, PostgreSQL managed và storage, chưa HA. Budget pool để thử: web10 + worker5 + dispatcher2 + dự phòng5 =22 kết nối, phải kiểm provider trước áp dụng; worker concurrency khởi đầu2, tăng theo số đo. Migration role tách runtime; queue migration chạy lúc release bằng quyền phù hợp.

CI tương lai: lint/typecheck → unit/integration → E2E → build/scan → staging → phát hành có gate. Expand/contract schema, rollback image chỉ khi schema tương thích; không reset DB để chữa lỗi. Theo dõi latency/error/rate-limit, pool/lock wait, queue lag, media bytes/egress, tuổi backup và lỗi xác thực theo revision.

Restore drill: môi trường riêng, tắt outbound email/job, restore DB và file, đối chiếu asset, xác nhận revision/response/favorites/award không sai quan hệ, xử lý outbox rồi ghi RPO/RTO đo được. PITR DB không làm file backup tự cùng thời điểm.

Mở rộng theo profile/EXPLAIN: tối ưu query/cache public, tách máy worker, tăng tài nguyên; chỉ thêm web replica sau khi state/rate-limit/cache phù hợp. Chưa cần microservices, Redis hay Kubernetes chỉ để đáp ứng con số giả định.

## 12. Trạng thái bàn giao thiết kế

Đã đồng bộ BF-01–BF-09 và FR-001–FR-023, không triển khai schema/API/test. Cần chọn chi tiết D-01–D-03, media budgets/retention và phiên bản package trước plan/code. Công nghệ và SLO vẫn là đề xuất, không có báo giá mới hoặc bằng chứng đạt bảo mật. [Bảng truy vết và các điểm còn mở](README.md).
