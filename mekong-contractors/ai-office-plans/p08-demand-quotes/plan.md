> Hoãn theo D-02 (2026-11-27): không import plan này trong đợt này.

# P08 · Nhu cầu và báo giá nội bộ (hoãn)

Hoãn, không thực thi.

- TASK-801 · P08-A · Nhu cầu, mời thầu và báo giá API · backend-feature
- TASK-802 · P08-B · Màn Admin nhu cầu/báo giá · frontend-implementation
- TASK-803 · P08-C · Màn cơ hội/báo giá nhà thầu · frontend-implementation

## Prerequisite và ownership

- P08-A · Chờ: Hoãn D-02; không Start trong đợt này.
- P08-B · Chờ: Hoãn D-02; không Start trong đợt này.
- P08-C · Chờ: Hoãn D-02; không Start trong đợt này.

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P08-A = TASK-801, P08-B = TASK-802, P08-C = TASK-803. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

## Điểm còn mở

- Hoãn D-02 là loại khỏi phạm vi đợt này, không phải điều kiện để tự Start. DS-01 cho thiết kế tương lai chưa duyệt. Bộ wireframes hiện hành đã duyệt (UI-01, 2026-11-27); P08 vẫn hoãn và A03 không có khung riêng.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.
