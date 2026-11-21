# System Design — Nhà Thầu Miền Tây

> Bản lưu v0.1, đã được thay bằng [hồ sơ hiện hành](../../README.md). Không dùng bản này làm phân quyền hoặc scope triển khai mới.

Phiên bản 0.1 · 2026-11-20 · **Đề xuất để duyệt, chưa triển khai hoặc đo tải**.

Skill chính: [senior-architect](../../../.claude/skills/senior-architect/SKILL.md), áp dụng workflow requirements → capacity → high-level design → deep dive → bottleneck. Dữ liệu đối chiếu thêm quy tắc PostgreSQL dùng chung. Kiến trúc đầu vào: [software-architecture.md](software-architecture.md). Các giả định P-01–P-06 được tập trung tại [trang duyệt](README.md#quyết-định-cần-duyệt).

## 1. Yêu cầu và giới hạn

Hỗ trợ toàn bộ 10 nghiệp vụ trong [business-features.md](../../../business-features.md), trên web khách hàng, nhà thầu và Admin. Liên hệ qua số điện thoại/link Zalo. Công trình chỉ quản lý mốc và tiến độ cơ bản; xác nhận hoàn thành trên website không thay thế nghiệm thu kỹ thuật hay pháp lý.

Không có native app, thanh toán, hợp đồng điện tử, chat, escrow, giao dịch vật liệu hoặc AI matching. Thông báo trong website là phạm vi hiện tại; email giao dịch là kênh đề xuất. Browser push không mặc định nằm trong bản này.

## 2. Ước lượng tải và mục tiêu phi chức năng

Các con số dưới đây là **đầu vào lập kế hoạch**, không phải dự báo thị trường hay benchmark.

| Đầu vào pilot | Giả định |
|---|---:|
| Người dùng hoạt động/tháng | 2.000 |
| Người dùng hoạt động/ngày | 500 |
| Request nghiệp vụ/người/ngày | 40 |
| Nhu cầu mới/tháng | 500 |
| Nhà thầu pilot | 100 |
| Phiên đồng thời để kiểm thử | 50 |
| Ảnh/nhu cầu, dung lượng trung bình sau tối ưu | 8 ảnh × 1,5 MB |

Tính tải: 500 × 40 = 20.000 request/ngày ≈ 0,23 request/giây trung bình. Giả sử đỉnh gấp 10 → khoảng 2,3 request/giây; chưa gồm tải file/CDN và polling. Nếu 50 phiên đang mở cùng đọc thông báo mỗi 60 giây thì thêm khoảng 0,83 request/giây. Chỉ polling khi trang hiển thị, có jitter/backoff để tránh dồn request.

Khối lượng ảnh nhu cầu: 500 × 8 × 1,5 MB ≈ 6 GB/tháng; thumbnail cộng khoảng 30% → 7,8 GB/tháng, chưa gồm portfolio, giấy tờ, backup/versioning. Mốc 100 GB chỉ là ngân sách storage để cảnh báo, không phải dung lượng đủ mãi mãi. Hạn chế upload và đặt lifecycle.

| Chỉ tiêu đề xuất | Cách nghiệm thu khi có sản phẩm |
|---|---|
| API đọc p95 ≤700ms, ghi thông thường p95 ≤1,5s | Load test 50 phiên, đỉnh kiểm thử 20 request/giây; loại upload và dịch vụ ngoài; ghi cấu hình máy/dataset |
| Tính sẵn sàng nội bộ 99,5%/tháng | Health check và đo request thành công; chưa là SLA bồi thường |
| Web thao tác được ở 360–1440 CSS px | Kiểm trình duyệt điện thoại/máy tính và zoom; danh sách cụ thể chốt trước code |
| DB RPO mục tiêu ≤1 giờ, RTO ≤8 giờ trong giờ hỗ trợ | Chỉ cam kết nếu mua và cấu hình PITR phù hợp, diễn tập restore đạt |
| File backup RPO đề xuất ≤24 giờ | Độc lập với DB PITR; đối chiếu asset khi phục hồi, nêu rõ file mới có thể cần tải lại |
| Tác vụ thông báo trong website | Event đã commit được xử lý mục tiêu dưới 60 giây khi hệ thống bình thường; đo queue lag và retry |

Ở mức tải 10 lần, tính lại pool, worker và file bandwidth trước mở rộng. Không suy ra số máy từ một ngưỡng request/giây chung cho mọi ứng dụng.

## 3. High-level design và vùng tin cậy

```mermaid
flowchart TB
    B[Trình duyệt: khách hàng, nhà thầu, Admin] --> E[HTTPS edge / reverse proxy]
    E --> W[Next.js: page, action, API và policy]
    W --> DB[(PostgreSQL: nghiệp vụ, outbox, job)]
    W --> ST[Object storage private / quarantine]
    B -->|URL upload được cấp phép| ST
    DB --> WK[Worker pg-boss]
    WK --> ST
    WK --> EM[Email provider]
    W --> OBS[Log, metrics, error tracking]
    WK --> OBS
    DB --> BK[Backup DB + PITR]
    ST --> FB[Backup file / lifecycle]
```

Trình duyệt là vùng không tin cậy. Web/API và worker ở private network tới DB; DB không mở cổng internet. Bucket không tự public chỉ vì object có tên khó đoán. CDN chỉ cache static asset và ảnh portfolio được duyệt; dữ liệu theo user không dùng shared cache.

## 4. Mô hình dữ liệu logic

```mermaid
erDiagram
    USER ||--o{ CONTRACTOR_MEMBER : belongs
    CONTRACTOR ||--o{ CONTRACTOR_MEMBER : has
    CONTRACTOR ||--o{ VERIFICATION_CASE : submits
    USER ||--o{ CONSTRUCTION_REQUEST : owns
    CONSTRUCTION_REQUEST ||--o{ INVITATION : has
    CONTRACTOR ||--o{ INVITATION : receives
    INVITATION ||--o{ QUOTATION : versions
    QUOTATION ||--|{ QUOTATION_ITEM : contains
    CONSTRUCTION_REQUEST ||--o| AWARD : selects
    QUOTATION ||--o| AWARD : accepted
    AWARD ||--|| PROJECT : creates
    PROJECT ||--o{ MILESTONE : tracks
    MILESTONE ||--o{ PROGRESS_UPDATE : records
    PROJECT ||--o| REVIEW : receives
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ ASSET : uploads
    PROJECT ||--o{ COMPLAINT : concerns
```

ERD biểu diễn các quan hệ cốt lõi, không phải toàn bộ foreign key; danh mục, file link và auth tables được mô tả dưới đây. Complaint có thể gắn nhu cầu hoặc công trình, có constraint đúng một đối tượng mục tiêu. Review hiện đề xuất một đánh giá của chủ nhà/công trình (P-05).

| Bảng/nhóm | Trường chính và ràng buộc |
|---|---|
| User và auth tables | ID, email unique chuẩn hóa, trạng thái; schema session/account/token theo phiên bản Better Auth đã chốt; Admin grants do server quản lý |
| Contractor / Member | Loại hình, tên, trạng thái duyệt; unique(contractor_id,user_id); MVP mở chức năng cho owner, chưa UI nhiều nhân viên |
| VerificationCase | Contractor, trạng thái, reviewer, lý do, submitted_at/reviewed_at; giấy tờ chỉ qua private asset link |
| Location / ServiceCategory | ID ổn định, mã nguồn/loại cấp, thời hạn, parent nullable và bí danh; category có active flag |
| ServiceArea / ContractorService | Unique cặp contractor–location và contractor–category |
| ConstructionRequest | Owner, category/location, mô tả, budget_min/max, status, version, expiry; contact/address chính xác tách khỏi public projection |
| Invitation | Request + contractor unique, trạng thái, hạn; không mời khi nhà thầu bị đình chỉ |
| ContactGrant / consent | Request + contractor unique, người cấp, thời điểm, phiên bản nội dung đồng ý, scope và revoked_at; lưu lịch sử thay đổi để kiểm quyền liên hệ/file theo P-02 |
| Quotation / Item | Invitation, version_no unique trong invitation, trạng thái, hiệu lực, phạm vi/loại trừ; item có thứ tự, tên, đơn vị, quantity, unit_price và line_total |
| Award / Project | Award.request_id unique, quotation_id unique; Project.award_id unique; trạng thái khởi tạo pending_start |
| Milestone / ProgressUpdate | Project, thứ tự, nội dung, tác giả, mốc dự kiến nếu có; version cho sửa có cạnh tranh; cập nhật và xác nhận là hai hành động riêng |
| Asset / bảng link | Owner, object_key unique, actual_mime, bytes, sha256, scan_status, visibility; request_assets/verification_assets/progress_assets dùng FK thật |
| Review | Project unique trong phạm vi một review chủ nhà, author, rating CHECK 1–5, nội dung, trạng thái moderation |
| Complaint | Reporter, request_id hoặc project_id, category, mô tả, assignee, status, resolution; quyền xem theo quan hệ và nhiệm vụ Admin |
| Notification | Recipient, event_id, type, target_id, read_at; unique(event_id,recipient_id,type) chống trùng inbox |
| Audit / Outbox / Idempotency | Actor, action, resource, timestamp, reason; outbox event ID và trạng thái; key scoped theo actor+operation với request hash |

ID dùng UUID hoặc định danh tương đương khó đoán; không dựa vào ID để cấp quyền. Timestamp dùng timestamptz/UTC, UI hiển thị giờ Việt Nam. Tiền VND numeric(18,0), quantity numeric(12,3), không dùng float tính tiền. JSON truyền tiền dạng chuỗi. Server tính tổng từng dòng và tổng báo giá, không tin total từ client.

P-03 đề xuất thuế là trường có chỉ dẫn rõ “đã gồm/chưa gồm/không khai báo”, không tự suy ra nghĩa vụ thuế từ loại nhà thầu. Cách phân bổ thuế và làm tròn cần chốt cùng mẫu báo giá trước code.

Index khởi đầu: request(owner_id,created_at,id), request(status,location_id,category_id,created_at,id); invitation(contractor_id,status,created_at); quote(invitation_id,version_no); notification(recipient_id,read_at,created_at,id); outbox(status,next_attempt_at). Thêm index FK phục vụ join/xóa; đo query plan với dữ liệu giả, không index mọi cột.

## 5. Trạng thái và tính nhất quán

| Đối tượng | Chuyển trạng thái đề xuất |
|---|---|
| Hồ sơ xác minh | draft → submitted → approved / changes_requested / rejected; có suspended sau duyệt |
| Nhu cầu | draft → pending_review → open → awarded; nhánh changes_requested/rejected/cancelled/expired |
| Lời mời | invited → accepted / declined / expired / revoked |
| Báo giá | draft → submitted → accepted / rejected / withdrawn / expired / superseded |
| Công trình | pending_start → active → completion_requested → completed; có paused/cancelled |
| Khiếu nại | open → triaged → investigating → resolved → closed |

Client không chọn trạng thái khởi tạo. Mỗi chuyển cần actor, precondition, expectedVersion và audit. Submitted quote bất biến; sửa tạo draft phiên bản mới. Khi gửi bản mới, bản trước chuyển superseded trong transaction; bản cũ không tự hồi sinh khi bản mới bị rút.

Theo P-02, đồng ý chia sẻ phải nêu phạm vi cho nhà thầu đã duyệt, được mời và nhận lời. Server lưu consent và cấp ContactGrant đúng đối tượng; lời mời đơn độc không đủ để đọc contact/file riêng. Khi rút đồng ý hoặc thu hồi quan hệ, chặn lần đọc/cấp URL tiếp theo và ghi audit. Không hứa xóa được số điện thoại hoặc file mà bên nhận đã lưu trước đó.

Award là quyết định chọn thầu; không phải hợp đồng hay chứng từ thanh toán. Hủy sau chọn thầu lưu lịch sử, không tự mở lại nhu cầu. Cách thay nhà thầu sau khi chọn là quyết định còn mở, không xóa award cũ để lách unique constraint.

### Sequence chọn thầu

![Luồng chọn nhà thầu](diagrams/system-award-sequence.png)

[Mở bản vector](diagrams/system-award-sequence.svg).

```mermaid
sequenceDiagram
    actor C as Chủ nhà
    participant W as Web/use case
    participant D as PostgreSQL
    participant J as Worker
    C->>W: Chọn quotationId, expectedVersion, idempotencyKey
    W->>W: Kiểm session và account state
    W->>D: BEGIN; lấy/claim idempotency key
    W->>D: Khóa nhu cầu, sau đó báo giá
    W->>D: Kiểm owner, status, version, hiệu lực, nhà thầu
    W->>D: Tạo Award + Project; cập nhật trạng thái
    W->>D: Audit + outbox + kết quả idempotency
    W->>D: COMMIT
    W-->>C: Công trình pending_start
    J->>D: Claim outbox/job sau commit
    J->>D: Tạo inbox notification có dedupe
```

Mọi thao tác có thể làm mất hiệu lực việc chọn (rút/gửi lại báo giá, hủy nhu cầu, chọn thầu) khóa theo cùng thứ tự request → quote; kiểm lại điều kiện dưới khóa. Unique award(request_id) là lớp chặn cuối. Không giữ transaction trong lúc gọi email/storage. Request cạnh tranh nhận 409 hoặc kết quả cũ nếu đúng idempotency key. Dùng retry giới hạn cho deadlock với cùng key, không tự lặp vô hạn. Tham khảo cơ chế [row-level locking của PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html).

Idempotency: key cùng actor/operation và payload hash trả cùng kết quả đã lưu; đổi payload trả 409. Retention đề xuất 24 giờ. Sau khi key hết hạn, unique award vẫn ngăn tạo trùng. Cần tái kiểm quyền hiện tại trước trả kết quả cũ cho tài khoản đã bị khóa.

## 6. API mức hợp đồng

Các endpoint dưới /api/v1; auth theo giao thức Better Auth. Đây là inventory để duyệt, chưa phải OpenAPI đầy đủ. GET luôn chỉ đọc. Body validate allowlist, size limit và quyền phía server.

| Nhóm | Endpoint mẫu | Quyền |
|---|---|---|
| Danh mục/công khai | GET /locations, /service-categories, /contractors, /contractors/{id} | Chỉ dữ liệu công khai đã duyệt |
| Hồ sơ | POST /contractors; PATCH /contractors/{id}; POST /contractors/{id}/verification-submissions | Owner; status do server quyết định |
| Nhu cầu | POST /requests; GET /requests; PATCH /requests/{id}; POST /requests/{id}/submissions | Chủ nhu cầu; nhà thầu chỉ đọc khi có quan hệ hợp lệ |
| Kết nối | GET /invitations; POST /invitations/{id}/responses | Đúng nhà thầu và còn hiệu lực |
| Báo giá | POST /invitations/{id}/quotations; PATCH /quotations/{id}; POST /quotations/{id}/submissions | Draft của nhà thầu đúng lời mời; chủ nhà chỉ xem báo giá đã gửi |
| Chọn thầu | POST /requests/{id}/awards | Chủ nhu cầu; key/version bắt buộc |
| Công trình | GET /projects/{id}; POST /projects/{id}/milestones; POST /milestones/{id}/updates | Đúng quan hệ, phân biệt quyền nhà thầu/chủ nhà |
| Hoàn thành | POST /projects/{id}/completion-requests và /completion-confirmations | Nhà thầu đề nghị, chủ nhà xác nhận |
| Đánh giá/khiếu nại | POST /projects/{id}/reviews; POST /complaints | Điều kiện công trình và người tham gia |
| File | POST /assets/upload-intents; POST /assets/{id}/finalizations; GET /assets/{id}/download-url | Kiểm tài nguyên chứa file, không chỉ owner file |
| Thông báo | GET /notifications; PATCH /notifications/{id} | Đúng recipient |
| Admin | POST /admin/verification-decisions, /admin/request-decisions, /admin/invitations | Quyền theo hành động, lý do và audit |

Phân trang cursor theo created_at/id, limit mặc định 20, trần 100. Lỗi trả code, message an toàn, fieldErrors khi phù hợp, requestId. HTTP: 401 chưa xác thực; 403 thiếu quyền chức năng; 404 để che tài nguyên ngoài phạm vi; 409 xung đột; 422 input sai; 429 vượt giới hạn. Không trả SQL, token hoặc stack trace.

## 7. Upload và quyền file

```mermaid
flowchart LR
    A[Actor có quyền và quota] --> B[Upload intent: private key + hạn]
    B --> C[Browser upload vào quarantine]
    C --> D[Finalize: kiểm object thực tế]
    D --> E[Worker quét và tạo thumbnail]
    E --> F{Hợp lệ?}
    F -->|Có| G[usable; liên kết vào tài nguyên]
    F -->|Không| H[rejected; chặn tải và dọn]
    G --> I[Kiểm policy trước mỗi lần cấp quyền đọc]
```

Đề xuất giới hạn: ảnh 10 MB/file, PDF 20 MB/file, tối đa 10 file/nhu cầu, quota/account và quota tổng. Đây là P-04, chưa là yêu cầu đã chốt. Chặn SVG/HTML/executable và CAD trong MVP; sniff định dạng, kiểm số pixel, quét mã độc. Nếu scanner hỏng, giữ quarantined; không fail-open.

Intent gắn user, tài nguyên, object key do server tạo, size tối đa và expiry. Finalize kiểm ownership, object HEAD/hash/type, kích thước thực tế và dùng được một lần; không nhận object key tùy ý từ client. Không overwrite key của file đã usable. Intent bỏ dở và file mồ côi được dọn sau thời hạn cấu hình.

Ảnh portfolio công khai sau duyệt có derivative đã xóa EXIF vị trí. Bản vẽ và giấy tờ luôn private. URL tải thường có hạn khoảng 5 phút; URL đã cấp không thu hồi tức thì được, nên giấy tờ xác minh nhạy cảm nên đọc qua authenticated gateway hoặc thời hạn ngắn hơn đã đánh giá. Không đưa signed URL vào log hoặc analytics. Mọi link file kiểm lại quyền tài nguyên, kể cả người upload đã rời quan hệ.

## 8. Job nền, thông báo và lỗi dịch vụ ngoài

Ghi nghiệp vụ và outbox trong cùng transaction. Dispatcher claim event có lease; enqueue pg-boss bằng event ID ổn định; chỉ mark dispatched sau xác nhận enqueue. Crash giữa enqueue và đánh dấu có thể tạo delivery lặp, vì vậy consumer phải idempotent. Không tuyên bố exactly-once cho toàn pipeline.

Inbox unique(event_id,recipient,type) ngăn thông báo trùng. Email dùng delivery ledger và idempotency của provider nếu có; nếu provider nhận rồi timeout, có thể gửi trùng khi retry, cần chấp nhận/giảm rủi ro theo hợp đồng provider. Không để sự cố email làm thất bại thao tác báo giá.

Retry có exponential backoff và giới hạn; hết lượt vào dead-letter, Admin kỹ thuật xử lý lại có audit. Worker có timeout, heartbeat và lease recovery. Job chỉ mang ID, không nhét giấy tờ hoặc đầy đủ PII vào payload.

## 9. Ma trận quyền và threat model

| Tài nguyên/hành động | Chủ nhà | Nhà thầu | Admin |
|---|---|---|---|
| Hồ sơ công khai đã duyệt | Xem | Xem | Duyệt/ẩn theo quyền |
| Giấy tờ xác minh | Không | Owner hồ sơ mình | Reviewer được phân quyền |
| Nhu cầu riêng và bản vẽ | Owner | Theo lời mời và quyền truy cập P-02 | Nhân sự xử lý được cấp quyền |
| Liên hệ chủ nhà | Owner | Sau đồng ý chia sẻ theo P-02 | Chỉ khi cần xử lý nghiệp vụ |
| Báo giá | Đã gửi cho nhu cầu mình | Báo giá của mình | Người được cấp quyền hỗ trợ/kiểm duyệt |
| Tiến độ | Đọc/xác nhận công trình mình | Cập nhật công trình nhận thi công | Đọc/xử lý theo nhiệm vụ |
| Cấp quyền Admin | Không | Không | System Admin, MFA và audit |

| Mối đe dọa | Kiểm soát thiết kế | Test cần có sau khi code |
|---|---|---|
| IDOR/BOLA, lộ dữ liệu chéo | Policy tài nguyên, DTO theo actor, no shared cache cho dữ liệu riêng | Đổi mọi ID request/quote/file bằng ID user khác |
| Chiếm phiên/CSRF | Cookie HttpOnly/Secure/SameSite phù hợp; kiểm origin/CSRF bằng auth stack; revoke session, MFA Admin | Logout, khóa user, reset token hết hạn/tái dùng, origin ngoài miền |
| Nhảy trạng thái/lạm quyền | Server allowlist, version, transaction, Admin grant tách riêng | Gửi approved/role/owner_id/total giả |
| Spam/cạn tài nguyên | Edge và shared rate-limit theo IP/account, quota file, limit truy vấn | Nhiều process cùng giới hạn; file quá lớn và request dồn |
| File độc/XSS/SSRF | Quarantine, không render HTML tùy ý, không fetch URL người dùng tự nhập | Sai MIME, script trong file, private network URL |
| Nội gián Admin | Quyền theo nhiệm vụ, lý do, audit export và access nhạy cảm | Operator không tự cấp quyền hoặc export toàn bộ |
| Lộ secret/supply chain | Runtime quyền tối thiểu, secret ngoài git, lockfile, scan và image theo digest | Kiểm bundle/log/image và dependency findings |

ASVS là khung yêu cầu để lập checklist kiểm chứng, không phải giấy chứng nhận đạt bảo mật. Chỉ phát hành sau xử lý finding Critical/High trong phạm vi đánh giá; finding khác có owner/hạn. [OWASP ASVS](https://asvs.owasp.org/).

Giấy tờ xác minh chỉ thu khi đã quyết định cần gì và retention bao lâu; chưa mặc định thu CCCD. Đề xuất account deletion request kèm tái xác thực, ẩn danh dữ liệu cần giữ có căn cứ, và thời hạn xử lý cần được bên vận hành/pháp lý duyệt. Không tự coi soft delete là đã xóa dữ liệu.

## 10. Triển khai và vận hành đề xuất

Dev, test, staging, production có DB/bucket/secret riêng. Test không được fallback vào DB dev; chưa tạo các môi trường trong lượt này.

Baseline một máy web/worker có container riêng, PostgreSQL managed và object storage; chưa HA. DB runtime không superuser, migration role riêng; pg-boss DDL/migration chạy lúc release bằng quyền phù hợp, worker runtime không tự giữ quyền DDL không cần thiết.

Ngân sách pool ban đầu để thử: web 10 + worker 5 + dispatcher 2 + vận hành/migration dự phòng 5 = 22 kết nối, phải kiểm max_connections và reserve provider. Worker concurrency bắt đầu thấp (2), tăng dựa số đo. Không mua máy từ các con số này khi chưa benchmark.

CI tương lai: lint/typecheck → unit/integration → E2E chính → build/scan → staging → gate phát hành. Migration theo expand/contract, không đổi/xóa cột đang dùng cùng lúc deploy chưa đồng bộ. Rollback image chỉ an toàn khi schema tương thích; destructive migration cần backup và kế hoạch forward-fix riêng.

Theo dõi p95/error rate, tỷ lệ 401/403/429, pool saturation, slow queries, lock wait, queue lag/dead-letter, tuổi backup và dung lượng bucket. Log requestId/eventId và mã lỗi; che email/điện thoại/token/URL có chữ ký. Cảnh báo có người nhận và runbook, không chỉ dashboard.

Restore drill: tạo môi trường riêng → khôi phục DB tới mốc → kiểm asset và file thiếu → dừng job/email outbound → kiểm các bất biến award/project → xử lý outbox phù hợp → ghi số đo mất dữ liệu và thời gian. DB PITR không bảo đảm file được phục hồi cùng thời điểm.

## 11. Mở rộng khi có bằng chứng

| Tín hiệu | Hướng xử lý trước | Khi xét tách thêm |
|---|---|---|
| p95 tăng do query | EXPLAIN, index, giảm overfetch, pool | Read replica khi đo rõ read bottleneck và chấp nhận độ trễ |
| Job chiếm CPU/DB | Giảm concurrency, tách máy worker | Queue backend riêng khi PostgreSQL thực sự bị ảnh hưởng |
| Web CPU/RAM cao | Profile, tăng tài nguyên, CDN ảnh công khai | Nhiều web replica sau shared session/rate-limit và chiến lược cache |
| Một máy không đáp ứng availability | Duyệt ngân sách và nâng topology | Nhiều instance, health routing, failover có diễn tập |

## 12. Điều kiện hoàn tất thiết kế và nghiệm thu sau này

Để duyệt thiết kế: chốt P-01–P-06, dữ liệu xác minh/retention, mức mất dữ liệu chấp nhận và ngân sách hạ tầng. Để nghiệm thu implementation: test quyền chéo, cạnh tranh chọn thầu, quote version, upload fail-closed, outbox retry, responsive, restore và bảo mật. Bản tài liệu hiện tại chưa thay thế các bài kiểm thử đó hoặc OpenAPI/schema triển khai.
