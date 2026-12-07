# P02 · Tài khoản, nhà thầu và Admin

A → B → D; A → C.

- TASK-201 · P02-A · Auth và kiểm quyền server · backend-feature
- TASK-202 · P02-B · Duyệt nhà thầu, hồ sơ và audit API · backend-feature
- TASK-203 · P02-C · Màn tài khoản khách · frontend-implementation
- TASK-204 · P02-D · Màn nhà thầu và Admin access · frontend-implementation

## Prerequisite và ownership

- P02-A · Chờ: P01-B.
- P02-B · Chờ: P02-A.
- P02-C · Chờ: P01-C, P02-A.
- P02-D · Chờ: P01-C, P02-B.

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P02-A = TASK-201, P02-B = TASK-202, P02-C = TASK-203, P02-D = TASK-204. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm còn mở

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.

Dependency kiểm FE: TASK-201 (BE, owner package.json/lock sớm nhất) thêm @axe-core/playwright devDependency; không FE task nào được sửa manifest. Các FE active cần dependency này trên nhánh tích hợp trước Start.
