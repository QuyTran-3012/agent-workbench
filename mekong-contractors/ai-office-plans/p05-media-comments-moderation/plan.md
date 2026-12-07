# P05 · Media, bình luận và hậu kiểm

A → B → C (B tuần tự schema sau P04-B).

- TASK-501 · P05-A · Storage, upload stream và vòng đời media · backend-feature
- TASK-502 · P05-B · Guest comment, report và hậu kiểm API · backend-feature
- TASK-503 · P05-C · Bình luận công khai và Admin xử lý báo cáo · frontend-implementation

## Prerequisite và ownership

- P05-A · Chờ: P01-B; schema tuần tự sau P04-A.
- P05-B · Chờ: P04-A, P05-A; schema tuần tự sau P04-B.
- P05-C · Chờ: P03-C, P05-B, P07-A (API gỡ xác thực).

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P05-A = TASK-501, P05-B = TASK-502, P05-C = TASK-503. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

P05-A sở hữu browser media-processing helper không UI màn hình nên giữ backend-feature; Verification có Playwright helper spec thật. P04-C/P05-C dùng helper sau merge. Package/worker main có thể cùng được P02-A/P05-A/P07-A sửa nhưng đã tuần tự schema; chỉ task được allowlist mới ghi.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm còn mở

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.

## Ownership Tranh chấp xác thực đã duyệt 2026-11-27

TASK-502 thêm reason/report validation. TASK-701 sở hữu Admin-only API `POST /api/v1/admin/verifications/{id}/revocations` (path đề xuất), transaction state/event/outbox và email cho hai bên. TASK-503 sở hữu G03 report option cùng A04 reason/Gỡ xác thực trong các file Admin đã cho phép; TASK-703 chỉ nhãn public/T02, không sửa Admin files. TASK-503 chờ TASK-701 merge, ghi cross-plan trong description vì JSON chỉ reference key nội bộ. TASK-701 không chờ TASK-503; chuỗi `P05-B → P06-A (nếu schema) → P07-A → P05-C → P07-C` không có vòng. A04 không screen/route mới; nút Gỡ xác thực mới chưa nằm trong frame, so theo chữ UI/UX + Design System.
