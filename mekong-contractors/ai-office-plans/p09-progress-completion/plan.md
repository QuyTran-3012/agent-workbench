# P09 · Tiến độ và hoàn thành

A → B và C.

- TASK-901 · P09-A · Tiến độ nội bộ và public projection · backend-feature
- TASK-902 · P09-B · Màn tiến độ nội bộ · frontend-implementation
- TASK-903 · P09-C · Màn tiến độ cho khách · frontend-implementation

## Prerequisite trên nhánh tích hợp

Trước Start từng task, mọi task khác plan được nêu dưới đây phải COMPLETED và code đã merge vào `mekong-contractors`; không chỉ có trạng thái hoàn tất trong AI Office.

- P09-A chờ đúng §3: **P08-A, D-03 cho phần public**.
- P09-B chờ đúng §3: **P01-C, P09-A phần nội bộ**.
- P09-C chờ đúng §3: **P09-A phần public, D-03**.

Mapping: P09-A = TASK-901, P09-B = TASK-902, P09-C = TASK-903. Mảng JSON giữ thứ tự A/B/C/D; không có dependency ép đổi key. Chỉ key cùng plan nằm trong dependencies.

## Chia file để triển khai

Tên module, file mới, fixture ID và path test ở tasks.json là **đề xuất**; đường dẫn nền thật là `src/app/`, `src/components/ui/`, `src/server/db.ts`, `prisma/schema.prisma`, `tests/db/` và `tests/e2e/`. FE không sửa use case/API/guard server; server component chỉ đọc contract đã có. Mỗi task sở hữu test và fixture riêng, đọc fixture P01 nhưng không sửa chung. Không sửa manifest hoặc root layout ngoài task được phép.

**Schema dùng chung:** task BE thay đổi model/field phải sửa `prisma/schema.prisma`, tạo đúng một migration mới khi có schema delta bằng `db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), chạy `db:generate` và dùng typed Prisma client ngay trong task; không để schema/migration lệch tới P10. Trước Start phải chờ task sửa schema trước đó COMPLETED và đã merge vào `mekong-contractors`; không chạy song song hai task sửa schema. Dependency nội bộ giữ nguyên; các cổng tuần tự hóa khác plan nằm trong description. Thứ tự: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A → P08-A → P09-A. P05-A đi trước P04-B đúng cột Chờ §3, không ép thứ tự số plan thành vòng phụ thuộc.

Giữ P09-A nguyên một task. Có thể triển khai nội bộ trước, nhưng không đánh hoàn tất khi projection còn chờ D-03. JSON không thể biểu diễn dependency theo phần nên P09-B phụ thuộc toàn TASK-901; đây là thứ tự bảo thủ của bộ nguồn này, không tự tách task. P09-C cũng chờ TASK-901 và D-03.

## Cổng quyết định

- D-02: P09-A/B phần Admin ghi nhận hoàn thành ngoài website chờ quy trình D-02 từ P08; nhà thầu chỉ đề nghị.
- D-03: P09-A phần projection và quyền xuất bản A04 ở P09-B chờ trường/người xem/đường tìm; P09-C toàn bộ public progress chờ D-03. Nội bộ P09-A không bị suy thành public.
- MEDIA-01: P09-A/B/C phần media projection chỉ dùng asset đã được duyệt qua pipeline; chờ cấu hình media liên quan nếu chưa đóng.
- TECH-01: P09-A chờ adapter/topology persistence và public cache tương ứng.
- DS-01: P09-B/C chờ timeline/form/badge, tokens và kiểm render.
- UI-01: P09-B chờ duyệt hình T06/A04 mới; P09-C G04 chỉ có chữ, cần chốt cách kiểm/vẽ bổ sung.


Task có quyền `mekong-contractors/app/prisma/migrations/` chỉ được tạo đúng một thư mục migration mới bằng `npm --prefix mekong-contractors/app run db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), để Prisma tự sinh tên thư mục. Tuyệt đối không sửa, đổi tên hoặc xóa thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, đặc biệt TASK-201/601; không tạo migration rỗng. Giữ thứ tự theo task và chờ merge schema đã nêu; không dùng reset/drop/--accept-data-loss, thiếu DB test/shadow riêng hoặc migration yêu cầu reset thì dừng phần DB.

Priority là lựa chọn lập kế hoạch: high cho BE/nền/kiểm release, medium cho FE; không thay thứ tự dependency. Các ID fixture và tên test đều là đề xuất kỹ thuật, phải thêm thật trong lượt task.
