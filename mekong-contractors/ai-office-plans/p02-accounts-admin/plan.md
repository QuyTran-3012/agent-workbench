# P02 · Tài khoản, nhà thầu và Admin

A → B → D; A → C.

- TASK-201 · P02-A · Auth và kiểm quyền server · backend-feature
- TASK-202 · P02-B · Duyệt nhà thầu, hồ sơ và audit API · backend-feature
- TASK-203 · P02-C · Màn tài khoản khách · frontend-implementation
- TASK-204 · P02-D · Màn nhà thầu và Admin access · frontend-implementation

## Prerequisite trên nhánh tích hợp

Trước Start từng task, mọi task khác plan được nêu dưới đây phải COMPLETED và code đã merge vào `mekong-contractors`; không chỉ có trạng thái hoàn tất trong AI Office.

- P02-A chờ đúng §3: **P01-B**.
- P02-B chờ đúng §3: **P02-A**.
- P02-C chờ đúng §3: **P01-C, P02-A**.
- P02-D chờ đúng §3: **P01-C, P02-B**.

Mapping: P02-A = TASK-201, P02-B = TASK-202, P02-C = TASK-203, P02-D = TASK-204. Mảng JSON giữ thứ tự A/B/C/D; không có dependency ép đổi key. Chỉ key cùng plan nằm trong dependencies.

## Chia file để triển khai

Tên module, file mới, fixture ID và path test ở tasks.json là **đề xuất**; đường dẫn nền thật là `src/app/`, `src/components/ui/`, `src/server/db.ts`, `prisma/schema.prisma`, `tests/db/` và `tests/e2e/`. FE không sửa use case/API/guard server; server component chỉ đọc contract đã có. Mỗi task sở hữu test và fixture riêng, đọc fixture P01 nhưng không sửa chung. Không sửa manifest hoặc root layout ngoài task được phép.

**Schema dùng chung:** task BE thay đổi model/field phải sửa `prisma/schema.prisma`, tạo đúng một migration mới khi có schema delta bằng `db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), chạy `db:generate` và dùng typed Prisma client ngay trong task; không để schema/migration lệch tới P10. Trước Start phải chờ task sửa schema trước đó COMPLETED và đã merge vào `mekong-contractors`; không chạy song song hai task sửa schema. Dependency nội bộ giữ nguyên; các cổng tuần tự hóa khác plan nằm trong description. Thứ tự: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A → P08-A → P09-A. P05-A đi trước P04-B đúng cột Chờ §3, không ép thứ tự số plan thành vòng phụ thuộc.

## Cổng quyết định

- TECH-01: P02-A chờ lựa chọn auth/version và tương thích adapter; P02-B chờ phần persistence/auth còn liên quan. P01 có nền Next.js/Prisma không đồng nghĩa toàn bộ TECH-01 đã chốt.
- DS-01: P02-C/D chờ tokens, palette và tiêu chí kiểm giao diện render tương ứng.
- UI-01: P02-C/D chờ duyệt hình C01/C05/T01/A05 mới; A01 đối chiếu panel Admin hiện có.


Task có quyền `mekong-contractors/app/prisma/migrations/` chỉ được tạo đúng một thư mục migration mới bằng `npm --prefix mekong-contractors/app run db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), để Prisma tự sinh tên thư mục. Tuyệt đối không sửa, đổi tên hoặc xóa thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, đặc biệt TASK-201/601; không tạo migration rỗng. Giữ thứ tự theo task và chờ merge schema đã nêu; không dùng reset/drop/--accept-data-loss, thiếu DB test/shadow riêng hoặc migration yêu cầu reset thì dừng phần DB.

Priority là lựa chọn lập kế hoạch: high cho BE/nền/kiểm release, medium cho FE; không thay thứ tự dependency. Các ID fixture và tên test đều là đề xuất kỹ thuật, phải thêm thật trong lượt task.

P02-A chỉ dùng quyền schema/migration nếu auth adapter cần bổ sung model/field so với baseline; không tạo migration rỗng. P02-B vẫn chờ P02-A theo dependencies.
