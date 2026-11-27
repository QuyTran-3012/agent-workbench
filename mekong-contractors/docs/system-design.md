# System Design — Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20 · **Đồng bộ Business Flow đã chốt; chưa triển khai, benchmark hoặc cam kết SLA**.

Skill chính: [senior-architect](../.claude/skills/senior-architect/SKILL.md); dùng thêm quy tắc PostgreSQL của repo cho thiết kế dữ liệu. Nguồn: [Business Flow](business-flow.md), FR-001–FR-023; ranh giới: [Software Architecture](software-architecture.md). [Quyết định 2026-11-27](README.md#quyết-định-còn-mở): D-01 lõi xác thực/post-moderation, D-03, TECH-01 và MEDIA-01 đã chốt; D-02 hoãn. DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; chỉ D-02 hoãn; UI-01 đã duyệt 2026-11-27.

## 1. Quyền và phạm vi

- Khách vãng lai xem nội dung công khai, trạng thái bài D-03 và gửi comment không login.
- Customer account đăng nhập để xác thực **từng công trình/ngôi nhà** và quản lý danh sách yêu thích của mình. Không mở quyền chọn báo giá, cập nhật tiến độ hoặc xác nhận hoàn thành.
- Contractor account chỉ login sau Admin approval; mọi thao tác còn kiểm approved/active và ownership hiện tại.
- Admin duyệt nhà thầu, nhận report rồi ẩn bài/comment; không giả khách xác thực. Nhu cầu/quote/award hoãn theo D-02; không có Project riêng hoặc timeline trong đợt này.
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

MEDIA-01 thay ví dụ storage cũ: video ≤25 MB/≤30 giây, quota 500 MB/contractor và tổng 10 GB, phù hợp disk VPS 30–40 GB sau khi trừ OS/DB/image/log/backup. Chưa có số đo pilot; không coi mức giả định MAU/DAU là cam kết tải hoặc giá dịch vụ.

| Mục tiêu nội bộ | Điều kiện kiểm chứng |
|---|---|
| API đọc p95≤700ms, ghi thường p95≤1,5s | Đo khi có implementation; loại upload/dịch vụ ngoài; không server transcode trong đợt này |
| Web responsive | Kiểm 360–1440 CSS px và reflow/zoom; không giả định chỉ dùng điện thoại |
| Availability mục tiêu99,5%/tháng | Chưa HA/SLA bồi thường; cần ngân sách/topology tương ứng |
| Khôi phục DB | TECH-01 dùng pg_dump hằng ngày giữ 7; đo RPO/RTO qua restore drill, không giả định PITR/RPO một giờ |
| Khôi phục file | rsync media về dev cùng đợt backup; đối chiếu asset với dump khi restore |

## 3. Thành phần và vùng tin cậy

```mermaid
flowchart TB
    B[Browser: xử lý ảnh và poster] --> E[Caddy HTTPS]
    E --> W[Next.js: policy, login rate trong Postgres]
    W --> DB[(PostgreSQL riêng)]
    W --> S[Storage put/get: /data/media]
    DB --> J[pg-boss worker concurrency 1]
    J --> S
    J --> EMAIL[Provider email ngoài / Mailpit dev]
    E --> F[Chỉ file public còn visibility]
    W --> PRIVATE[Route kiểm quyền file private]
    W --> OBS[Log, metrics và 429 overload]
```

Compose web/PG/worker/Caddy trên VPS đã chốt; không direct upload vào bucket hay server transcode. Public file không được bỏ qua trạng thái ẩn: Caddy chỉ phục vụ vùng public đã được storage xuất bản hoặc uỷ quyền đọc qua server; không alias toàn `/data/media`.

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
    SHOWCASE_POST ||--o| VERIFICATION_REQUEST : one_record_per_post
    VERIFICATION_REQUEST ||--o{ VERIFICATION_EVENT : history
    USER ||--o{ VERIFICATION_REQUEST : invited_customer
    USER ||--o{ FAVORITE : saves
    CONTRACTOR ||--o{ FAVORITE : saved
```

ERD là mô hình logic đợt này. Không tạo Project/quote/award/timeline từ model legacy đã có trong baseline. Các tên field/model dưới là đề xuất ánh xạ Prisma; mỗi task đổi schema tạo migration + generate typed client ngay, không để drift tới P10.

| Nhóm/bảng | Trường/ràng buộc thiết kế |
|---|---|
| User/auth | Role server, ban/revoke, email/emailVerified, username công khai; session/account/reset theo Better Auth; username khác email, không fallback public email |
| Contractor / Member / Catalog | Owner, public profile/dịch vụ/địa bàn; pending/approved/rejected/suspended, reviewer/reason/time; giấy tờ không public |
| ShowcasePost / PostRevision | currentRevisionId/version, publication khác houseStatus; houseStatus đề xuất finishing/finished_unverified/verified tương ứng ba nhãn D-03. Contractor chỉ ghi hai giá trị đầu; verified do D-01. URL public bài dùng share, không có token |
| PostMedia / Asset | Revision/asset FK/type/order; slot + bytes reserved cùng tính quota; storageKey, contentType, sizeBytes, state, deletedAt, cleanupAfter; media comment tách riêng |
| Comment / CommentMedia / Report | userId nullable, submissionHash; nội dung hợp lệ hiện ngay; report target/reason, hidden reason/audit; không pending approval queue |
| VerificationRequest | Giữ tên baseline, thêm unique postId (không chỉ post/revision), invitedEmail, verifiedCustomerId, revisionId, tokenHash/tokenVersion, expiresAt, consumedAt, state/version. Một record duy nhất qua resend/reverify/thay email; chỉ thay invitedEmail/verifier sau decline/withdraw hoặc Admin gỡ xác thực hoặc trước lần xác thực đầu, không đổi khi đang verified; token mới/void token cũ, state invited, bài Đã xong chưa xác thực |
| VerificationEvent | Append-only VerificationEvent/audit cho invite/resend/accept/decline/withdraw/replace-invite/edit/reverify, actor/revision/time; giữ lịch sử cả verifier cũ và mới, không xóa và không biến unique postId thành nhiều record verification |
| Favorite | Unique customerId/contractorId đã có, private; upsert/delete idempotent |
| UploadTicket / Intent | Guest draft hoặc actor, parent/type, slot/bytes, hash/hạn/consumed; không chuyển file sang parent khác; upload dở dọn sau 24 giờ |
| RateLimit / MediaUsage | Đề xuất counter login IP/email trong PG, quota/rate media theo byte/account; tăng/giảm nguyên tử, không kiểm chỉ ở browser |
| Audit / Outbox | Mutation/audit/outbox cùng transaction, recipient riêng, dedupe/lease và retry; job không chứa token trong log |

Unique verification postId phải tạo bằng migration task P07-A, kiểm dữ liệu có sẵn: nếu nhiều record/post thì fail và báo để đối chiếu, không tự chọn người hoặc xóa lịch sử. Khóa theo thứ tự post → verification khi tạo/resend/accept/edit. Public response chỉ houseStatus, revision và username người xác thực hiện hành; không email/token/customer private ID.

FK/unique/CHECK và index theo truy vấn; index post(contractorId,publishedAt,id), comment(postId,visibility,createdAt,id), favorite(customerId,createdAt,id), unique verification(postId), lookup tokenHash và outbox(state,nextAttemptAt). Thời gian UTC/timestamptz; không thêm index tuỳ tiện. Đề xuất tên field không thay quyết định nghiệp vụ đã duyệt.

## 5. Đăng nhập và phân quyền

| Cửa vào | Điều kiện |
|---|---|
| Đăng ký khách | Tạo role customer, không tự nhận role contractor/Admin từ payload |
| Login nhà thầu | Contractor approved/active trước cấp quyền phiên; pending/rejected/suspended bị chặn |
| Login khách | Account customer hợp lệ; không cần Admin duyệt tư cách nhà thầu |
| Tạo/sửa bài | Session contractor + approved/active + ownership hiện tại |
| Bình luận public | Account là tùy chọn; target public, ticket/draft scope và quota hợp lệ |
| Phản hồi xác thực | Customer active, email đã xác minh trùng invitedEmail; đúng bài đã xong, revision và token hiện hành còn hạn/chưa dùng |
| Favorites | Session customer; customer ID lấy từ phiên, không từ form |
| Nhu cầu/báo giá/Project | Hoãn D-02 hoặc ngoài mô hình D-03 của đợt này; không có endpoint active |

Kiểm state/role/ban ở server trên từng thao tác, không chỉ sidebar. Admin MFA và cấp quyền tách riêng. Recovery/activation không được nâng pending contractor thành approved. Nếu có cookie hợp lệ của role không phù hợp, vẫn 403; thao tác cần login nhưng chưa có phiên trả401. [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## 6. Xác thực theo công trình và phiên bản

Theo D-01 đã chốt 2026-11-27: contractor approved/owner chọn bài đã xong và một email khách; link riêng dùng một lần, 14 ngày. Customer login với email đã xác minh trùng email được mời mới trả lời; link không cấp quyền cho email khác. Mỗi bài đúng một verifier, DB unique postId trên verification record, ghi trong transaction. Chỉ public username, không public email hoặc dữ liệu cá nhân khác. Bản sequence PNG/SVG cũ chỉ tham khảo, chưa phản ánh đầy đủ quyết định này; không sửa ảnh trong lượt đồng bộ.

```mermaid
sequenceDiagram
    actor T as Contractor owner
    actor C as Customer email đã xác minh
    participant W as Use case
    participant D as PostgreSQL
    participant M as Email provider
    T->>W: Bài đã xong + một email
    W->>D: Transaction post → verification, unique postId, token hash + hạn 14 ngày
    D-->>W: Commit invite/outbox
    W->>M: Gửi link sau commit (Mailpit dev)
    C->>W: Token + accept/decline + revision/version
    W->>D: Kiểm email, hạn, generation, chưa dùng; ghi một lần + audit
    D-->>W: Commit trạng thái / event
    W-->>C: Kết quả đúng bài; public username nếu verified
```

Resend cùng email rotate token và vô hiệu link trước, không tạo verifier mới. Đổi email được phép trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không được đổi. Sau decline/withdraw, contractor có thể mời email B: transaction khóa post → verification, thay invitedEmail/verifier trên cùng record unique postId, state invited, token mới/void token cũ, bài Đã xong chưa xác thực. VerificationEvent/audit giữ cả A và B, không xóa; A và token cũ không còn quyền thao tác dù phiên A còn hợp lệ. Mọi response/withdraw/replay kiểm actor/email và tokenVersion hiện hành, không lấy quyền từ event lịch sử. Khi contractor sửa bài đã xác thực, trong cùng transaction đưa houseStatus về Đã xong chưa xác thực và giữ cùng customer để xác thực lại. Token mới phục vụ reverify trên cùng record, không thêm người. Decline/withdraw có lịch sử; withdraw gỡ verified và username hiện hành. Dùng idempotency key cho retry cùng thao tác, vẫn kiểm quyền; hai accept độc lập đồng thời chỉ một thành công, bên còn lại conflict, không hai response hoặc hai verifier.

Public ISR/cache phải lấy trạng thái/username cùng revision, invalidation ngay khi sửa/accept/withdraw/ẩn. Signed cookie session cache không cho phép bỏ kiểm revoke/ban/email match trên mutation. Không coi email match là kiểm định quyền sở hữu ngôi nhà ngoài ý nghĩa D-01. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA.

## 7. Favorites và trạng thái bài công khai

Favorite upsert unique customer–contractor, DELETE chỉ của session; GET không ghi và không private shared cache. Nhà thầu không khả dụng chỉ hiện thông báo an toàn.

D-03: contractor đặt Đang hoàn thiện hoặc Đã xong chưa xác thực, server không chấp nhận contractor payload Đã xác thực. Customer xác thực theo D-01 tạo giá trị thứ ba. Mọi người xem trạng thái trên bài public; link chia sẻ là chính URL bài, không token và không yêu cầu tài khoản để xem. G04 được định nghĩa là vùng trạng thái/chia sẻ trên trang bài; cách trình bày đã duyệt (UI-01, 2026-11-27). Không thêm status timeline/filter khi baseline chưa yêu cầu.

D-02 hoãn nhu cầu/quote/award, không có Project riêng, nhật ký tiến độ hoặc endpoint nghiệm thu trong đợt này. Model legacy không phải API được mở và không tự xóa dữ liệu của chúng.

## 8. API inventory để lập OpenAPI sau này

Dưới /api/v1; endpoint minh họa, chưa phải schema API đã triển khai.

| Endpoint | Quyền/ý nghĩa |
|---|---|
| GET /contractors, /contractors/{id}, /contractors/{id}/posts | Public projection đã được xuất bản |
| GET /posts/{id}, /posts/{id}/comments | Bài/comment public; không trả identity bí mật của người xác nhận |
| POST /posts/{id}/comment-drafts; POST /guest-upload-intents; POST /posts/{id}/comments | Guest hoặc customer; scope/limit mỗi draft/comment |
| POST /contractor/posts; PATCH /contractor/posts/{id}; POST /contractor/posts/{id}/publications | Contractor đã duyệt, đúng owner, expectedVersion |
| POST /contractor/posts/{id}/verification-requests | Owner bài đã xong; một email hiện hành, invite/resend rotate token; đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực trên cùng record unique postId, không đổi khi verified; void token/quyền người cũ và giữ VerificationEvent |
| GET /customer/verifications; GET /customer/verifications/{id} | Customer đúng người nhận/được phép |
| POST /customer/verifications/{id}/responses; POST /customer/verifications/{id}/withdrawals | Customer email verified trùng email mời; accept/decline hoặc withdraw, revision/version và token scope; hai accept chỉ một lần ghi |
| GET /customer/favorites; PUT /customer/favorites/{contractorId}; DELETE /customer/favorites/{contractorId} | Chỉ danh sách customer hiện tại; PUT/DELETE idempotent |
| POST /admin/contractor-approvals; /admin/post-decisions; /admin/comment-decisions; POST /reports | Approval account riêng; report public rồi Admin ẩn bài/comment có lý do/audit, không premoderation |
| POST /admin/verifications/{id}/revocations | Tranh chấp xác thực đã duyệt 2026-11-27: Admin-only, reason bắt buộc, đối chiếu report/post; revoke/state/event/outbox cùng transaction; không set verified |
| POST /assets/upload-intents; PUT /assets/{id}/content; POST /assets/{id}/finalizations; GET /assets/{id}/download-url | Stream vào storage local, kiểm actor/ticket/parent/type/byte/slot; private file chỉ qua route kiểm quyền |
| GET /notifications; PATCH /notifications/{id} | Account đúng recipient |

Auth endpoints dùng giao thức Better Auth, không tự tạo hash mật khẩu. List mặc định20, trần100, cursor created_at/id; allowlist sort/filter. Lỗi:401 chưa login,403 thiếu quyền,404 che tài nguyên ngoài phạm vi,409 version/state conflict,422 input,429 rate. Payload lỗi có code/message/fieldErrors/requestId, không lộ SQL/token. Idempotency key gắn actor hoặc guest draft, operation và payload hash; cùng key khác nội dung409, replay vẫn kiểm quyền hiện tại.

## 9. Media và guest upload

| Parent | Ảnh tối đa | Video tối đa | Quyền |
|---|---:|---:|---|
| Revision bài | 10 | 2 | Owner contractor approved |
| Mỗi comment submission | 5 | 1 | Guest draft hoặc customer; không ép login |

MEDIA-01 đã chốt: browser resize ảnh cạnh dài 1920px, webp/jpg khoảng 80%, bỏ EXIF/GPS; poster video chụp ở browser. Video chỉ mp4 H.264 ≤30 giây/≤25 MB. Server không transcode, không ffmpeg/sharp server/MinIO. Kiểm metadata/content thật ở server (không tin MIME/độ dài do client gửi); file sai hoặc vượt chuẩn bị reject chứ không chuyển mã. Browser không xử lý được file thì giữ draft và báo lỗi, không upload original sai chuẩn để server sửa.

Upload stream qua route có scope actor/ticket vào volume `/data/media`, giới hạn bytes khi đọc, không buffer nguyên video trong RAM. Port storage put/get giấu local path; private read qua route kiểm quyền; Caddy chỉ phục vụ file được phép public, ẩn nội dung chặn file nguồn và purge public cache. Không path traversal/symlink escape hoặc cho client chọn storage key. Upload đang kiểm có thể processing, không có hàng chờ duyệt nội dung.

Quota 500 MB/contractor, tổng 10 GB; cảnh báo 80%, chặn 100%; 30 file/giờ/account. Kiểm nguyên tử cả slot đang giữ lẫn bytes, không lách bằng upload đồng thời. Guest không bị ép tạo account; quota 30/account chỉ dùng khi có account, guest vẫn bị ràng buộc ticket/parent 5/1 và quota tổng. Đề xuất kỹ thuật: hạch toán media comment cho contractor chủ bài; bytes vật lý đã xóa còn trong retention vẫn tính quota đến khi purge, reservation được thu hồi khi upload hủy/hết hạn. Hai chi tiết hạch toán này không được ghi thành quyết định người dùng đã chốt.

Giữ media đã xóa 30 ngày ở vùng không public; dọn upload dở sau 24 giờ, job nhẹ pg-boss concurrency 1 idempotent. Media comment tách gallery bài. Nội dung bài/comment hợp lệ hiện ngay, không chờ Admin duyệt; trạng thái file processing/rejected chỉ là kết quả validation kỹ thuật.

## 10. Threat model và kiểm thử cần có sau code

| Rủi ro | Thiết kế kiểm soát | Ca nghiệm thu |
|---|---|---|
| Bypass login approval | Server role/state gate trước cấp quyền và mọi mutation | Pending/suspended contractor gọi thẳng auth/API vẫn bị chặn |
| IDOR theo customer/contractor | Policy từng tài nguyên, DTO và no shared private cache | Customer A không trả lời request/xem favorites của B |
| Giả xác nhận | Request đúng customer/revision, policy D-01, audit, chống tự xác nhận | Đổi ID, mở link người khác, gửi response cũ sau publish mới |
| Favorite lộ/chồng | Owner lấy từ session, unique pair, idempotent | Hai tài khoản lưu/bỏ độc lập |
| Spam guest/media | Quota byte/tần suất nhiều tầng, ticket scoped, slot locking | Vượt10/2 hoặc5/1, tráo post/file, upload song song, replay |
| Lộ dữ liệu public | DTO bài chỉ status/revision/username hiện hành | Share URL không chứa token/email, không đọc file private hoặc bài/comment đã ẩn |
| XSS/CSRF/SSRF | Escape/sanitize theo nội dung, origin/CSRF, CORS allowlist, không fetch URL tùy ý | Comment độc hại, form khác miền, URL mạng riêng |
| Video/file độc | Kiểm content thật, stream giới hạn byte, parser giới hạn tài nguyên; không transcode | MIME giả, codec khác H.264, >30 giây/>25 MB, path traversal và upload lỗi vẫn không phát file sai |
| Lạm quyền Admin | MFA, least privilege, reason/audit, không impersonate customer | Operator không tự cấp role hoặc ghi response thay khách |

Đăng nhập/khôi phục/email verification theo auth stack; ban/revoke có hiệu lực với phiên đang mở. Không đưa session, invitation token hoặc PII vào analytics/log/URL công khai. Email verification bắt buộc khi trả lời D-01; email match không phải kiểm định chủ nhà ngoài baseline. Public chỉ username; không thu CCCD. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA.

## 11. Worker, vận hành và phục hồi

TECH-01 đã chốt: VPS 1–2 core, 2–4 GB RAM, disk 30–40 GB; Compose web (~768 MB), PG (~512 MB), worker (~256 MB) và Caddy. PG shared_buffers 256 MB, max_connections khoảng 30; Prisma pool 5–10 phải budget tổng web/worker và connection dành riêng, không mở nhiều worker pool vượt trần. pg-boss concurrency 1 cho email/lifecycle, không server xử lý video/ảnh.

Email qua provider abstraction cấu hình được (Resend/Brevo/SES là ví dụ), Mailpit dev. Nghiệp vụ/audit/outbox cùng transaction; enqueue sau commit, dedupe/lease/retry/backoff, dead-letter để người vận hành xử lý. Không log token, signed/private URL hay email bí mật; không gửi email trong transaction.

Đếm login trong PG: khoảng 10/phút/IP và 5/phút/email, kiểm hai chiều, vượt trả 429. Cache session cookie ký nhưng không giữ quyền đã revoke; ISR cho public với invalidation ở post/edit/verification/moderation. Overload trả 429, theo dõi pool/lock/queue lag/disk và lỗi. Không shared cache dữ liệu private.

Build/test/image trên máy dev, ship image bằng `docker save | ssh … docker load`, không `next build` trên VPS. Staging chạy ở dev, tách DB/volume/secret; không GitHub Actions/GHCR trong đợt này. Migration theo task schema đã merge; P10 kiểm status/drift rồi release gate riêng; rollback image chỉ khi schema tương thích, không reset/drop DB.

VPS swap 2 GB, Docker log rotation/limits, alert disk 80%. Backup pg_dump mỗi ngày giữ 7 bản và rsync media về máy dev. Restore drill môi trường riêng: tắt email/outbound/job, restore dump + media đúng cặp, đối chiếu post/revision/verification uniqueness/favorites/assets và outbox trước mở lại. Ghi RPO/RTO đo được; không tự tuyên bố PITR hoặc SLA. Test k6/autocannon khoảng 50 users trên staging dev: đọc public ISR, login có 429, upload giới hạn, accept race; lưu latency/error/RAM/pool/queue/disk, không dùng số user như cam kết throughput.

## 12. Trạng thái bàn giao thiết kế

Đã đồng bộ BF-01–BF-09 và FR-001–FR-023, không triển khai schema/API/test. D-01 lõi xác thực, D-03, TECH-01/MEDIA-01 đã chốt; D-02 hoãn. DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; chỉ D-02 hoãn; UI-01 đã duyệt 2026-11-27. Thiết kế chưa phải kết quả test, benchmark hoặc audit bảo mật. [Bảng truy vết và các điểm còn mở](README.md).

## Thực thi Tranh chấp xác thực đã duyệt 2026-11-27

Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA.

Đề xuất API nhận reportId để resolve đúng post phía server. Transaction theo khóa post → verification, kiểm verified/version hiện hành, cập nhật revoked/consumed token và houseStatus finished_unverified, ghi event/audit reason/actor/time và outbox hai recipient snapshot trước mutation. Không gọi provider trong transaction; retry idempotent không nhân đôi email/event. Invalidate ISR và gỡ public badge/username; report không tự thay visibility nếu Admin chưa dùng hành động ẩn riêng. Sau revoke lời mời mới/same customer dùng cùng record unique postId, token mới.

Tests: non-admin, reason thiếu/rỗng, status/event/hai email queued, không Admin set verified, token cũ bị từ chối và invite lại cùng/khác email thành công.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest green/amber CTA/Georgia headings, quản lý teal #0F766E + neutral. Mỗi task FE kiểm WCAG AA 4.5:1 chữ thường, 3:1 chữ lớn và viền/focus UI; @axe-core/playwright trong spec đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ, screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.
