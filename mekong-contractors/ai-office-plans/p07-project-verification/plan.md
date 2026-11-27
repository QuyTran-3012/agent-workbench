# P07 · Xác thực công trình

A → B và C.

- TASK-701 · P07-A · Verification request/response API · backend-feature
- TASK-702 · P07-B · Màn gửi, nhận và trả lời xác thực · frontend-implementation
- TASK-703 · P07-C · Hiển thị trạng thái xác thực · frontend-implementation

## Prerequisite trên nhánh tích hợp

Trước Start từng task, mọi task khác plan được nêu dưới đây phải COMPLETED và code đã merge vào `mekong-contractors`; không chỉ có trạng thái hoàn tất trong AI Office.

- P07-A chờ đúng §3: **P02-A, P04-A, D-01**.
- P07-B chờ đúng §3: **P02-C, P04-C, P07-A**.
- P07-C chờ đúng §3: **P03-C, P04-C, P07-A; xếp sau P05-C nếu sửa cùng file G03**.

Mapping: P07-A = TASK-701, P07-B = TASK-702, P07-C = TASK-703. Mảng JSON giữ thứ tự A/B/C/D; không có dependency ép đổi key. Chỉ key cùng plan nằm trong dependencies.

## Chia file để triển khai

Tên module, file mới, fixture ID và path test ở tasks.json là **đề xuất**; đường dẫn nền thật là `src/app/`, `src/components/ui/`, `src/server/db.ts`, `prisma/schema.prisma`, `tests/db/` và `tests/e2e/`. FE không sửa use case/API/guard server; server component chỉ đọc contract đã có. Mỗi task sở hữu test và fixture riêng, đọc fixture P01 nhưng không sửa chung. Không sửa manifest hoặc root layout ngoài task được phép.

**Schema dùng chung:** task BE thay đổi model/field phải sửa `prisma/schema.prisma`, tạo đúng một migration mới khi có schema delta bằng `db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), chạy `db:generate` và dùng typed Prisma client ngay trong task; không để schema/migration lệch tới P10. Trước Start phải chờ task sửa schema trước đó COMPLETED và đã merge vào `mekong-contractors`; không chạy song song hai task sửa schema. Dependency nội bộ giữ nguyên; các cổng tuần tự hóa khác plan nằm trong description. Thứ tự: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A → P08-A → P09-A. P05-A đi trước P04-B đúng cột Chờ §3, không ép thứ tự số plan thành vòng phụ thuộc.

P07-B và P07-C không chung file. P07-C chọn sửa cùng file G03 với P05-C nên điều kiện §3 trở thành cổng cụ thể: P05-C đã merge trước khi P07-C Start. T02 được sửa sau P04-C như cột Chờ.

## Cổng quyết định

- D-01: P07-A eligibility/bằng chứng/gán khách, revision/tranh chấp và public identity chờ D-01; P07-B câu xác nhận/người nhận và P07-C nhãn hiện hành/danh tính public cùng chờ.
- MEDIA-01: P07-B phần đọc media revision chỉ dùng derivative từ P04/P05 đã đủ điều kiện; không chọn chuẩn evidence upload mới khi MEDIA-01 còn mở.
- TECH-01: P07-A chờ auth/persistence/notification adapter tương ứng từ nền; không tự chọn provider.
- DS-01: P07-B/C chờ panel/badge, token và mức kiểm render.
- UI-01: P07-B chờ duyệt hình T04/C03 mới; C04 dùng panel Customer; P07-C phần T02 chờ duyệt hình mới.


Task có quyền `mekong-contractors/app/prisma/migrations/` chỉ được tạo đúng một thư mục migration mới bằng `npm --prefix mekong-contractors/app run db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), để Prisma tự sinh tên thư mục. Tuyệt đối không sửa, đổi tên hoặc xóa thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, đặc biệt TASK-201/601; không tạo migration rỗng. Giữ thứ tự theo task và chờ merge schema đã nêu; không dùng reset/drop/--accept-data-loss, thiếu DB test/shadow riêng hoặc migration yêu cầu reset thì dừng phần DB.

Priority là lựa chọn lập kế hoạch: high cho BE/nền/kiểm release, medium cho FE; không thay thứ tự dependency. Các ID fixture và tên test đều là đề xuất kỹ thuật, phải thêm thật trong lượt task.
