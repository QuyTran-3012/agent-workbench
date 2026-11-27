# P06 · Yêu thích

A → B.

- TASK-601 · P06-A · Favorites API · backend-feature
- TASK-602 · P06-B · Nút lưu và danh sách yêu thích · frontend-implementation

## Prerequisite và ownership

- P06-A · Chờ: P02-A, P03-B.
- P06-B · Chờ: P02-C, P03-C, P06-A.

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P06-A = TASK-601, P06-B = TASK-602. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

## Điểm còn mở

- DS-01: token/brand và kiểm render cho các màn FE của plan.
- UI-01: wireframe chưa duyệt; phần FE tương ứng cần duyệt hình/cách so chữ; G04 trạng thái/share phải duyệt lại.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.
