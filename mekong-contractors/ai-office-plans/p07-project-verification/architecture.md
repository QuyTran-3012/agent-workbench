# Kiến trúc P07 · Xác thực email một khách mỗi bài

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Presentation → application use case/policy → domain; infrastructure triển khai port storage/email/persistence. Domain không import Next/Prisma; transaction ngắn giữ mutation/audit/outbox cùng commit, email sau commit.

## Module, data model và API

Đề xuất giữ tên VerificationRequest baseline nhưng postId @unique; invitedEmail, verifiedCustomerId, tokenHash/tokenVersion, expiresAt/consumedAt, revisionId, state/version; điều kiện đổi người theo state decline/withdraw, không theo cờ từng xác thực. Một record/post cho toàn vòng đời; token rotate trên cùng record, giữ customer khi edit; sau decline/withdraw hoặc Admin gỡ xác thực có thể thay invitedEmail/verifier trên record đó. Lịch sử append-only bằng VerificationEvent (đề xuất) hoặc audit, không nhiều verifier đồng thời. Public username lấy User.username. Kiểm duplicate records baseline trước unique: conflict thì fail/báo, không tự chọn/xóa người. Hai accept khác key chỉ một write thành công; same-key replay không tạo acceptance mới.

### P07-A · Xác thực email một khách mỗi bài

D-01: owner bài đã xong gửi link xác thực tới đúng một email; tài khoản customer active có email verified bằng invitedEmail mới accept/decline/withdraw. Unique postId trên một verification record trong transaction; một active invite/post, token hash một lần hạn 14 ngày, resend void link cũ, chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không thêm người. Sửa bài verified hạ về Đã xong chưa xác thực và chính customer đó reverify bằng token mới cùng record, giữ lịch sử. Public chỉ username, không email/token. Email qua provider abstraction P02-A, Mailpit dev, gửi sau commit qua outbox/worker concurrency 1. Test hai accept độc lập đồng thời chỉ một thành công, sai email, token hết hạn/void/đã dùng, edit rồi cùng khách reverify; chống contractor tự-confirm.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/customer-verification/`
- `mekong-contractors/app/src/app/api/v1/contractor/posts/[id]/verification-requests/`
- `mekong-contractors/app/src/app/api/v1/customer/verifications/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/verification-status/`
- `mekong-contractors/app/worker/verification-email/`
- `mekong-contractors/app/worker/main.ts`

### P07-B · Màn mời email và phản hồi xác thực

T04 nhập một email cho bài đã xong, gửi/resend/vô hiệu link trước, đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; C03/C04 login/email verified match, accept/decline/withdraw và reverify cùng khách. Hiển thị hạn 14 ngày, sai email/hết hạn/đã dùng/void, không auto accept sau login. Verification link riêng không dùng làm share URL công khai.

### P07-C · Nhãn xác thực và username công khai

G03/T02 nhãn verification theo cùng revision và chỉ public username; tách account approval/publication/D-03. Decline/withdraw/edit gỡ verified hiện hành, Đã xác thực chỉ bởi customer. Sửa cùng G03 nên sau P05-C đã merge; không gộp phần share/status trình bày của P09.

## Quyền và lỗi

Identity lấy từ session; contractor active/approved/owner; customer D-01 phải email verified match, admin đúng chức trách không trả lời thay khách. API `/api/v1` theo inventory System Design; path mới như reports/withdrawals và tên field/model là đề xuất, không coi đã có code. Public DTO chỉ dữ liệu public còn visibility, không email/token/PII private; private file đi route kiểm quyền, không alias cả /data/media qua Caddy. 401/403/404/409/422/429 có payload an toàn; replay vẫn kiểm quyền hiện hành.

## Chi tiết kỹ thuật cần reviewer xem

Edit sau verified giữ nguyên verifier ID/email và unique record, chỉ rotate token reverify cho cùng customer. Sau decline hoặc withdraw, contractor được mời email B thay khách cũ trên cùng record unique postId: thay invitedEmail/verifier hiện hành trong transaction, cấp token mới và vô hiệu token cũ, state về invited, bài giữ/trở về Đã xong chưa xác thực. VerificationEvent/audit giữ lịch sử cả khách cũ và B, không xóa; token cũ và khách cũ không còn quyền thao tác. Khi đang verified không đổi email; edit sau verified vẫn reverify cùng customer, không dùng edit để đổi người. Khi thay lời mời, response/withdraw/replay kiểm identity, email và tokenVersion hiện hành, không lấy quyền từ sự kiện lịch sử. Giữ thứ tự khóa post → verification và cập nhật record + event/audit trong cùng transaction, unique postId không đổi. Không tự chọn người khi migration phát hiện duplicate postId.

## Schema, migration và kiểm chứng

Schema chain active: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Chờ task schema trước COMPLETED và merge vào `mekong-contractors`; không song song shared schema. P03/P09 không đổi schema; P08 hoãn, P10 chỉ kiểm drift. Task có schema delta sở hữu schema.prisma + prisma/migrations/, chỉ tạo đúng một migration qua `npm --prefix mekong-contractors/app run db:migrate -- --name pNN_x`, rồi db:generate/db:status/test:integration và dùng typed client. Không sửa/đổi tên/xóa migration cũ hay migration_lock.toml, không reset/drop/accept-data-loss; không delta bỏ migration.

Test DB dùng loadWorktreeTestEnv/createTestPrismaClient và chỉ mekong_contractors_test, thiếu/sai thì fail trước kết nối, không fallback dev. Test DB riêng tên pNN-x.test.ts chạy script test; test:integration của P01 chỉ cố định tests/db/integration.test.ts. Thao tác DB khi task chạy phải dump theo rule, tài liệu này không thực hiện DB.

## Ownership Tranh chấp xác thực đã duyệt 2026-11-27

TASK-502 thêm reason/report validation. TASK-701 sở hữu Admin-only API `POST /api/v1/admin/verifications/{id}/revocations` (path đề xuất), transaction state/event/outbox và email cho hai bên. TASK-503 sở hữu G03 report option cùng A04 reason/Gỡ xác thực trong các file Admin đã cho phép; TASK-703 chỉ nhãn public/T02, không sửa Admin files. TASK-503 chờ TASK-701 merge, ghi cross-plan trong description vì JSON chỉ reference key nội bộ. TASK-701 không chờ TASK-503; chuỗi `P05-B → P06-A (nếu schema) → P07-A → P05-C → P07-C` không có vòng. A04 không screen/route mới; nút Gỡ xác thực mới chưa nằm trong frame, so theo chữ UI/UX + Design System.

D-01 đã duyệt 2026-11-27: thêm POST /api/v1/admin/verifications/{id}/revocations (path đề xuất), Admin-only trên server, reason bắt buộc và đối chiếu report hiện hành. Transaction khóa post → verification: verification hiện hành thành revoked, vô hiệu token, bài finished_unverified, ghi VerificationEvent/audit và outbox email cho contractor cùng verifier; chụp recipient trước khi sửa state để re-invite không đổi người nhận thông báo cũ. Email qua abstraction P02-A sau commit. Invalidate ISR, gỡ username/badge hiện hành; giữ unique postId/lịch sử. Sau revoke contractor mời email khác hoặc cùng khách bằng token mới trên record cũ. Non-admin/reason rỗng bị từ chối; Admin không được set verified. Retry idempotent không tạo thêm event hoặc thêm hai email nữa; liên hệ hai bên ngoài app qua email/phone, không chat/SLA.
