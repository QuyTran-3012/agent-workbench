# P09 · Trạng thái bài và chia sẻ công khai

A → B và C; C sau P07-C vì cùng G03.

- TASK-901 · P09-A · Public DTO trạng thái bài và URL chia sẻ · backend-feature
- TASK-902 · P09-B · Trạng thái trên thẻ bài công khai · frontend-implementation
- TASK-903 · P09-C · G04 trạng thái và chia sẻ trên trang bài · frontend-implementation

## Prerequisite và ownership

- P09-A · Chờ: P03-B, P04-B, P07-A.
- P09-B · Chờ: P03-A, P03-C, P09-A.
- P09-C · Chờ: P03-C, P07-C, P09-A.

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P09-A = TASK-901, P09-B = TASK-902, P09-C = TASK-903. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

## G04 và phạm vi mới

P09-A chỉ mở rộng DTO P03-B bằng houseStatus/username/share URL P04/P07. B gắn status trên thẻ bài G00/G02, C gắn vùng status/share G04 trên chính URL G03; không route /progress, private Project, timeline, completion hoặc status filter. Nguồn chưa yêu cầu timeline/filter nên không tự bổ sung. G04 đã duyệt (UI-01, 2026-11-27); so vùng G04/variants trong ui-wireframes-post-status.png và ghi mọi độ lệch.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

## Điểm còn mở

- DS-01: token/brand và kiểm render cho các màn FE của plan.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.

G04 khi bài verified dùng vùng badge/username P07-C đã có (prerequisite merge), không render thêm nhãn xác thực hoặc username trùng. P09 chỉ bổ sung state chưa verified và vùng share; thẻ bài P09-B có nhãn trạng thái riêng vì P07-C không sở hữu thẻ bài.
