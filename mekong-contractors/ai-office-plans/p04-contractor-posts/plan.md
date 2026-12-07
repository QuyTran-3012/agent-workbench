# P04 · Bài công trình nhà thầu

A → B → C (B còn chờ P05-A).

- TASK-401 · P04-A · CRUD bài và revision · backend-feature
- TASK-402 · P04-B · Gắn media và trạng thái xuất bản · backend-feature
- TASK-403 · P04-C · Màn danh sách và editor · frontend-implementation

## Prerequisite và ownership

- P04-A · Chờ: P02-B.
- P04-B · Chờ: P04-A, P05-A.
- P04-C · Chờ: P01-C, P04-B.

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P04-A = TASK-401, P04-B = TASK-402, P04-C = TASK-403. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

## D-03 đặt tại P04

P04-A thêm model/state machine và hai giá trị contractor; P04-B tính canonical publicPostUrl, P04-C control/copy URL. P07-A là tác vụ duy nhất tạo verified qua phản hồi customer, P04-A edit hạ trạng thái ngay. P09 chỉ projection và trình bày, không thêm field/state control/share identifier lần hai.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm còn mở

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.
