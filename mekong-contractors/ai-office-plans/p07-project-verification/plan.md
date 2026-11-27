# P07 · Xác thực email một khách mỗi bài

A → B và C; C sau P05-C vì cùng G03.

- TASK-701 · P07-A · Xác thực email một khách mỗi bài · backend-feature
- TASK-702 · P07-B · Màn mời email và phản hồi xác thực · frontend-implementation
- TASK-703 · P07-C · Nhãn xác thực và username công khai · frontend-implementation

## Prerequisite và ownership

- P07-A · Chờ: P02-A, P04-A; schema tuần tự sau P06-A nếu sửa schema, nếu không sau P05-B.
- P07-B · Chờ: P02-C, P04-C, P07-A.
- P07-C · Chờ: P03-C, P04-C, P07-A, P05-C (cùng file G03).

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P07-A = TASK-701, P07-B = TASK-702, P07-C = TASK-703. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

P07-B/C không ghi cùng file. P07-C và P05-C cùng G03 nên sau P05-C merge; P09-C tiếp tục cùng G03 chỉ sau P07-C. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm còn mở

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.

## Ownership Tranh chấp xác thực đã duyệt 2026-11-27

TASK-502 thêm reason/report validation. TASK-701 sở hữu Admin-only API `POST /api/v1/admin/verifications/{id}/revocations` (path đề xuất), transaction state/event/outbox và email cho hai bên. TASK-503 sở hữu G03 report option cùng A04 reason/Gỡ xác thực trong các file Admin đã cho phép; TASK-703 chỉ nhãn public/T02, không sửa Admin files. TASK-503 chờ TASK-701 merge, ghi cross-plan trong description vì JSON chỉ reference key nội bộ. TASK-701 không chờ TASK-503; chuỗi `P05-B → P06-A (nếu schema) → P07-A → P05-C → P07-C` không có vòng. A04 không screen/route mới; nút Gỡ xác thực mới chưa nằm trong frame, so theo chữ UI/UX + Design System.

D-01 đã duyệt 2026-11-27: thêm POST /api/v1/admin/verifications/{id}/revocations (path đề xuất), Admin-only trên server, reason bắt buộc và đối chiếu report hiện hành. Transaction khóa post → verification: verification hiện hành thành revoked, vô hiệu token, bài finished_unverified, ghi VerificationEvent/audit và outbox email cho contractor cùng verifier; chụp recipient trước khi sửa state để re-invite không đổi người nhận thông báo cũ. Email qua abstraction P02-A sau commit. Invalidate ISR, gỡ username/badge hiện hành; giữ unique postId/lịch sử. Sau revoke contractor mời email khác hoặc cùng khách bằng token mới trên record cũ. Non-admin/reason rỗng bị từ chối; Admin không được set verified. Retry idempotent không tạo thêm event hoặc thêm hai email nữa; liên hệ hai bên ngoài app qua email/phone, không chat/SLA.
