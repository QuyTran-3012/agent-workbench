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

P07-B/C không ghi cùng file. P07-C và P05-C cùng G03 nên sau P05-C merge; P09-C tiếp tục cùng G03 chỉ sau P07-C. Lõi xác thực đã chốt, thủ tục tranh chấp Admin không được tự triển khai.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

## Điểm còn mở

- DS-01: token/brand và kiểm render cho các màn FE của plan.
- Tranh chấp xác thực Admin (phần còn mở của D-01): giữ riêng phần thủ tục Admin, không tự chốt quy trình; các quy tắc email/token/uniqueness/post-moderation đã chốt vẫn triển khai.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.
