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

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm còn mở

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.

G04 khi bài verified dùng vùng badge/username P07-C đã có (prerequisite merge), không render thêm nhãn xác thực hoặc username trùng. P09 chỉ bổ sung state chưa verified và vùng share; thẻ bài P09-B có nhãn trạng thái riêng vì P07-C không sở hữu thẻ bài.
