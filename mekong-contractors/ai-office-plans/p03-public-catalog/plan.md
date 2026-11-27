# P03 · Trang chủ và danh mục công khai

B → C; A đi riêng.

- TASK-301 · P03-A · Trang chủ thương hiệu · frontend-implementation
- TASK-302 · P03-B · Public read API và projection · backend-feature
- TASK-303 · P03-C · Danh sách, profile và trang bài · frontend-implementation

## Prerequisite trên nhánh tích hợp

Trước Start từng task, mọi task khác plan được nêu dưới đây phải COMPLETED và code đã merge vào `mekong-contractors`; không chỉ có trạng thái hoàn tất trong AI Office.

- P03-A chờ đúng §3: **P01-C, duyệt G00**.
- P03-B chờ đúng §3: **P02-B cho profile, P04-B cho bài**.
- P03-C chờ đúng §3: **P01-C, P03-B**.

Mapping: P03-A = TASK-301, P03-B = TASK-302, P03-C = TASK-303. Mảng JSON giữ thứ tự A/B/C/D; không có dependency ép đổi key. Chỉ key cùng plan nằm trong dependencies.

## Chia file để triển khai

Tên module, file mới, fixture ID và path test ở tasks.json là **đề xuất**; đường dẫn nền thật là `src/app/`, `src/components/ui/`, `src/server/db.ts`, `prisma/schema.prisma`, `tests/db/` và `tests/e2e/`. FE không sửa use case/API/guard server; server component chỉ đọc contract đã có. Mỗi task sở hữu test và fixture riêng, đọc fixture P01 nhưng không sửa chung. Không sửa manifest hoặc root layout ngoài task được phép.

**Schema dùng chung:** task BE thay đổi model/field phải sửa `prisma/schema.prisma`, tạo đúng một migration mới khi có schema delta bằng `db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), chạy `db:generate` và dùng typed Prisma client ngay trong task; không để schema/migration lệch tới P10. Trước Start phải chờ task sửa schema trước đó COMPLETED và đã merge vào `mekong-contractors`; không chạy song song hai task sửa schema. Dependency nội bộ giữ nguyên; các cổng tuần tự hóa khác plan nằm trong description. Thứ tự: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A → P08-A → P09-A. P05-A đi trước P04-B đúng cột Chờ §3, không ép thứ tự số plan thành vòng phụ thuộc.

## DS v0.5 công khai

P03-A nhận PublicHeader/PublicNav G00 (hoàn thiện `src/components/ui/site-shell.tsx` đã có), PublicButton/liên hệ người quản lý, ProjectCard cùng hero/section/service/contact band vì G00 dùng đầu tiên. P03-C nhận ContractorCard, profile, post detail/gallery, VideoPlayer, nút phone/Zalo nhà thầu và empty/error public lists vì G01–G03 dùng đầu tiên. Hai task không cùng ghi component; C dùng API shell baseline P01 đã tồn tại, không dựa symbol mới của A, nên giữ đúng cột Chờ không thêm A → C. Contact người quản lý và nhà thầu tách file theo nguồn dữ liệu; giao diện cùng DS. Giữ export ManagementShell ổn định khi A cập nhật shell, không sửa theme quản lý. Root layout/globals.css giữ token hiện có.

## Cổng quyết định

- D-01: P03-B/C chờ policy publication từ P04-B cho bài đủ điều kiện; nhãn/danh tính verification do P07 sở hữu, không tự suy ra.
- MEDIA-01: P03-B/C chờ pipeline derivative đủ điều kiện từ P04-B/P05-A; không tự chọn chuẩn media hoặc cho xem original.
- TECH-01: P03-B chờ adapter/provider đọc public và cache có liên quan chưa chốt.
- DS-01: P03-A/C chờ brand/token và mức kiểm render của public components v0.5.
- UI-01: P03-C chờ duyệt hình G01/G02 mới; P03-A chờ duyệt G00 chi tiết/assets/copy theo cột Chờ.


Task có quyền `mekong-contractors/app/prisma/migrations/` chỉ được tạo đúng một thư mục migration mới bằng `npm --prefix mekong-contractors/app run db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), để Prisma tự sinh tên thư mục. Tuyệt đối không sửa, đổi tên hoặc xóa thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, đặc biệt TASK-201/601; không tạo migration rỗng. Giữ thứ tự theo task và chờ merge schema đã nêu; không dùng reset/drop/--accept-data-loss, thiếu DB test/shadow riêng hoặc migration yêu cầu reset thì dừng phần DB.

Priority là lựa chọn lập kế hoạch: high cho BE/nền/kiểm release, medium cho FE; không thay thứ tự dependency. Các ID fixture và tên test đều là đề xuất kỹ thuật, phải thêm thật trong lượt task.
