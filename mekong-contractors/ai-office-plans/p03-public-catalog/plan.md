# P03 · Trang chủ và danh mục công khai

B → C; A đi riêng.

- TASK-301 · P03-A · Trang chủ thương hiệu · frontend-implementation
- TASK-302 · P03-B · Public read API và projection · backend-feature
- TASK-303 · P03-C · Danh sách, profile và trang bài · frontend-implementation

## Prerequisite và ownership

- P03-A · Chờ: P01-C, duyệt G00.
- P03-B · Chờ: P02-B cho profile, P04-B cho bài.
- P03-C · Chờ: P01-C, P03-B.

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P03-A = TASK-301, P03-B = TASK-302, P03-C = TASK-303. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

## DS v0.5 public

P03-A nhận PublicHeader/PublicNav, PublicButton/manager contact, ProjectCard và hero/section/service/contact band vì G00 cần trước. P03-C nhận ContractorCard/profile, post card/gallery/VideoPlayer, phone/Zalo contractor và empty/error list vì G01–G03 cần trước. A/C không ghi cùng file; C dùng shell API baseline P01, không symbol mới riêng A. P09-B gắn state vào các card sau khi P03-A/C merge, không tạo lại public components.

Wireframes đã duyệt (UI-01, 2026-11-27), gồm G04 theo D-03, là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch. A01/C02/C04 và editor T03 đầy đủ chưa có khung riêng, so theo chữ UI/UX + Design System.

## Điểm còn mở

- DS-01: token/brand và kiểm render cho các màn FE của plan.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.
