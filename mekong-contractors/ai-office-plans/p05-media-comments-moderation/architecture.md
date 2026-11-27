# Kiến trúc P05 · Media, bình luận và hậu kiểm

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Presentation → application use case/policy → domain; infrastructure triển khai port storage/email/persistence. Domain không import Next/Prisma; transaction ngắn giữ mutation/audit/outbox cùng commit, email sau commit.

## Module, data model và API

Đề xuất Asset(storageKey,parentType,parentId,contractorId,type,sizeBytes,state,deletedAt,cleanupAfter), UploadIntent/Ticket(slot/byte reserve,hash,expiry), MediaUsage/account rate counters; PostMedia/CommentMedia tham chiếu asset. Comment.userId nullable, submissionHash, visibility published/hidden, Report(target,reason,status) và AuditLog. Không moderation pending queue; uploading/validating/usable/rejected chỉ là validation file. Storage adapter chỉ đọc/ghi local volume, không object bucket/transcode.

### P05-A · Storage, upload stream và vòng đời media

Asset pipeline stream vào storage put/get local /data/media, real content-type/codec/size/duration validation, slot/byte reservation nguyên tử và private read kiểm quyền. Browser-only ảnh 1920 px webp/jpg~80% bỏ EXIF/GPS và poster; mp4 H.264≤ 30 giây≤ 25 MB, không ffmpeg/sharp server/MinIO/transcode. Quota 500 MB/contractor, tổng 10 GB, warning 80%/block 100%, 30 file/giờ/account; guest không ép login. Job pg-boss concurrency 1 giữ deleted media 30 ngày, dọn incomplete 24 h; lỗi upload giữ phần nhập. Không queue duyệt nội dung; processing chỉ validation kỹ thuật.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/assets/`
- `mekong-contractors/app/src/app/api/v1/assets/`
- `mekong-contractors/app/src/app/api/v1/guest-upload-intents/`
- `mekong-contractors/app/worker/outbox/`
- `mekong-contractors/app/src/server/storage/`
- `mekong-contractors/app/worker/main.ts`
- `mekong-contractors/app/worker/lifecycle/`

### P05-B · Guest comment, report và hậu kiểm API

Guest draft/ticket/comment không login, quota 5/1 mỗi submission và media tách gallery; comment hợp lệ hiện ngay. Thêm public report bài/comment và Admin report list/hide có lý do/audit; không pre-approval queue, không tự biến comment thành xác minh. Kiểm hidden-post race, submit replay và private file read; hạch toán qua asset service đã bàn giao.

Ownership đề xuất:

- `mekong-contractors/app/src/modules/guest-contribution/`
- `mekong-contractors/app/src/modules/moderation/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/comments/`
- `mekong-contractors/app/src/app/api/v1/posts/[id]/comment-drafts/`
- `mekong-contractors/app/src/app/api/v1/admin/post-decisions/`
- `mekong-contractors/app/src/app/api/v1/admin/comment-decisions/`
- `mekong-contractors/app/src/app/api/v1/reports/`
- `mekong-contractors/app/src/app/api/v1/admin/reports/`

### P05-C · Bình luận công khai và Admin xử lý báo cáo

G03 guest form/comment list/report, quota 5/1 và browser xử lý media theo MEDIA-01, lỗi giữ draft; A02 danh sách báo cáo rồi Admin ẩn bài/comment. Gửi hợp lệ hiện ngay, file validating không giả usable; không màn chờ Admin duyệt trước. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

## Quyền và lỗi

Identity lấy từ session; contractor active/approved/owner; customer D-01 phải email verified match, admin đúng chức trách không trả lời thay khách. API `/api/v1` theo inventory System Design; path mới như reports/withdrawals và tên field/model là đề xuất, không coi đã có code. Public DTO chỉ dữ liệu public còn visibility, không email/token/PII private; private file đi route kiểm quyền, không alias cả /data/media qua Caddy. 401/403/404/409/422/429 có payload an toàn; replay vẫn kiểm quyền hiện hành.

## Chi tiết kỹ thuật cần reviewer xem

Media comment đề xuất tính quota cho contractor chủ bài; quota byte tính cả bytes vật lý còn giữ trong retention đến purge, reservation hoàn trả khi hủy/hết hạn. Guest không account thì không áp 30/account giả định hoặc ép login: vẫn ticket scope 5/1 và quota parent/tổng. Tên storage paths và parser thư viện thuần JS là triển khai, không server ffmpeg/sharp.

## Schema, migration và kiểm chứng

Schema chain active: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Chờ task schema trước COMPLETED và merge vào `mekong-contractors`; không song song shared schema. P03/P09 không đổi schema; P08 hoãn, P10 chỉ kiểm drift. Task có schema delta sở hữu schema.prisma + prisma/migrations/, chỉ tạo đúng một migration qua `npm --prefix mekong-contractors/app run db:migrate -- --name pNN_x`, rồi db:generate/db:status/test:integration và dùng typed client. Không sửa/đổi tên/xóa migration cũ hay migration_lock.toml, không reset/drop/accept-data-loss; không delta bỏ migration.

Test DB dùng loadWorktreeTestEnv/createTestPrismaClient và chỉ mekong_contractors_test, thiếu/sai thì fail trước kết nối, không fallback dev. Test DB riêng tên pNN-x.test.ts chạy script test; test:integration của P01 chỉ cố định tests/db/integration.test.ts. Thao tác DB khi task chạy phải dump theo rule, tài liệu này không thực hiện DB.

## Ownership Tranh chấp xác thực đã duyệt 2026-11-27

TASK-502 thêm reason/report validation. TASK-701 sở hữu Admin-only API `POST /api/v1/admin/verifications/{id}/revocations` (path đề xuất), transaction state/event/outbox và email cho hai bên. TASK-503 sở hữu G03 report option cùng A04 reason/Gỡ xác thực trong các file Admin đã cho phép; TASK-703 chỉ nhãn public/T02, không sửa Admin files. TASK-503 chờ TASK-701 merge, ghi cross-plan trong description vì JSON chỉ reference key nội bộ. TASK-701 không chờ TASK-503; chuỗi `P05-B → P06-A (nếu schema) → P07-A → P05-C → P07-C` không có vòng. A04 không screen/route mới; nút Gỡ xác thực mới chưa nằm trong frame, so theo chữ UI/UX + Design System.
