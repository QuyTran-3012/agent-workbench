# P06 · Yêu thích

A → B.

- TASK-601 · P06-A · Favorites API · backend-feature
- TASK-602 · P06-B · Nút lưu và danh sách yêu thích · frontend-implementation

## Prerequisite trên nhánh tích hợp

Trước Start từng task, mọi task khác plan được nêu dưới đây phải COMPLETED và code đã merge vào `mekong-contractors`; không chỉ có trạng thái hoàn tất trong AI Office.

- P06-A chờ đúng §3: **P02-A, P03-B**.
- P06-B chờ đúng §3: **P02-C, P03-C, P06-A**.

Mapping: P06-A = TASK-601, P06-B = TASK-602. Mảng JSON giữ thứ tự A/B/C/D; không có dependency ép đổi key. Chỉ key cùng plan nằm trong dependencies.

## Chia file để triển khai

Tên module, file mới, fixture ID và path test ở tasks.json là **đề xuất**; đường dẫn nền thật là `src/app/`, `src/components/ui/`, `src/server/db.ts`, `prisma/schema.prisma`, `tests/db/` và `tests/e2e/`. FE không sửa use case/API/guard server; server component chỉ đọc contract đã có. Mỗi task sở hữu test và fixture riêng, đọc fixture P01 nhưng không sửa chung. Không sửa manifest hoặc root layout ngoài task được phép.

**Schema dùng chung:** task BE thay đổi model/field phải sửa `prisma/schema.prisma`, tạo đúng một migration mới khi có schema delta bằng `db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), chạy `db:generate` và dùng typed Prisma client ngay trong task; không để schema/migration lệch tới P10. Trước Start phải chờ task sửa schema trước đó COMPLETED và đã merge vào `mekong-contractors`; không chạy song song hai task sửa schema. Dependency nội bộ giữ nguyên; các cổng tuần tự hóa khác plan nằm trong description. Thứ tự: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A → P08-A → P09-A. P05-A đi trước P04-B đúng cột Chờ §3, không ép thứ tự số plan thành vòng phụ thuộc.

## Cổng quyết định

- TECH-01: P06-A sử dụng auth/persistence của P02-A; phần tương ứng TECH-01 chưa đóng phải chờ, không chọn stack mới.
- DS-01: P06-B chờ FavoriteButton/FavoritesList và trạng thái render.
- UI-01: P06-B phần nút G02 chờ duyệt hình G02 mới; C02 dùng panel Customer hiện có.


Task có quyền `mekong-contractors/app/prisma/migrations/` chỉ được tạo đúng một thư mục migration mới bằng `npm --prefix mekong-contractors/app run db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), để Prisma tự sinh tên thư mục. Tuyệt đối không sửa, đổi tên hoặc xóa thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, đặc biệt TASK-201/601; không tạo migration rỗng. Giữ thứ tự theo task và chờ merge schema đã nêu; không dùng reset/drop/--accept-data-loss, thiếu DB test/shadow riêng hoặc migration yêu cầu reset thì dừng phần DB.

Priority là lựa chọn lập kế hoạch: high cho BE/nền/kiểm release, medium cho FE; không thay thứ tự dependency. Các ID fixture và tên test đều là đề xuất kỹ thuật, phải thêm thật trong lượt task.

P06-A dùng Favorite baseline đã có unique customer–contractor nên không mặc định cần delta; quyền schema/migration chỉ dùng nếu phát hiện cần thêm model/field trong phạm vi task.
