# P03 · Trang chủ và danh mục công khai

B → C; A đi riêng.

- TASK-301 · P03-A · Trang chủ thương hiệu · frontend-implementation
- TASK-302 · P03-B · Public read API và projection · backend-feature
- TASK-303 · P03-C · Danh sách, profile và trang bài · frontend-implementation

## Prerequisite và ownership

- P03-A · Chờ: P01-C, P02-A (axe dependency), duyệt G00.
- P03-B · Chờ: P02-B cho profile, P04-B cho bài.
- P03-C · Chờ: P01-C, P03-B.

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P03-A = TASK-301, P03-B = TASK-302, P03-C = TASK-303. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

## DS v0.5 public

P03-A nhận PublicHeader/PublicNav, PublicButton/manager contact, ProjectCard và hero/section/service/contact band vì G00 cần trước. P03-C nhận ContractorCard/profile, post card/gallery/VideoPlayer, phone/Zalo contractor và empty/error list vì G01–G03 cần trước. A/C không ghi cùng file; C dùng shell API baseline P01, không symbol mới riêng A. P09-B gắn state vào các card sau khi P03-A/C merge, không tạo lại public components.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm còn mở

Không còn gate quyết định mở cho plan này; D-02 chỉ là phạm vi hoãn, không phải phần việc được tự Start.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.

P03-A chờ TASK-201 đã merge để có @axe-core/playwright; đây là prerequisite công cụ test, không tuần tự hóa P03-A với P03-B/C hoặc mở lại DS-01 đã duyệt 2026-11-27.
