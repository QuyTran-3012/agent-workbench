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

## Điểm còn mở

- DS-01: token/brand và kiểm render cho các màn FE của plan.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.
