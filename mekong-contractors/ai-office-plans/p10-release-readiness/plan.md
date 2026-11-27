# P10 · Sẵn sàng phát hành

A → B → duyệt release.

- TASK-1001 · P10-A · CI, staging và vận hành · backend-feature
- TASK-1002 · P10-B · Luồng tích hợp giữa các vai trò · backend-feature

## Prerequisite trên nhánh tích hợp

Trước Start từng task, mọi task khác plan được nêu dưới đây phải COMPLETED và code đã merge vào `mekong-contractors`; không chỉ có trạng thái hoàn tất trong AI Office.

- P10-A chờ đúng §3: **P01-D và các lát trong đợt release**.
- P10-B chờ đúng §3: **P10-A và các lát trong đợt release**.

Mapping: P10-A = TASK-1001, P10-B = TASK-1002. Mảng JSON giữ thứ tự A/B/C/D; không có dependency ép đổi key. Chỉ key cùng plan nằm trong dependencies.

## Chia file để triển khai

Tên module, file mới, fixture ID và path test ở tasks.json là **đề xuất**; đường dẫn nền thật là `src/app/`, `src/components/ui/`, `src/server/db.ts`, `prisma/schema.prisma`, `tests/db/` và `tests/e2e/`. FE không sửa use case/API/guard server; server component chỉ đọc contract đã có. Mỗi task sở hữu test và fixture riêng, đọc fixture P01 nhưng không sửa chung. Không sửa manifest hoặc root layout ngoài task được phép.

**Schema dùng chung:** task BE thay đổi model/field phải sửa `prisma/schema.prisma`, tạo đúng một migration mới khi có schema delta bằng `db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), chạy `db:generate` và dùng typed Prisma client ngay trong task; không để schema/migration lệch tới P10. Trước Start phải chờ task sửa schema trước đó COMPLETED và đã merge vào `mekong-contractors`; không chạy song song hai task sửa schema. Dependency nội bộ giữ nguyên; các cổng tuần tự hóa khác plan nằm trong description. Thứ tự: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A → P08-A → P09-A. P05-A đi trước P04-B đúng cột Chờ §3, không ép thứ tự số plan thành vòng phụ thuộc.

## Tập lát release và phạm vi CI

Các lát release chưa được nguồn chốt: orchestrator liệt kê task đã chọn và xác nhận đã merge trước Start P10-A/B. Nếu release toàn bộ P02–P09 thì tất cả TASK-201–204, 301–303, 401–403, 501–503, 601–602, 701–703, 801–803, 901–903 đều là prerequisite ngoài plan; nếu release ít lát hơn chỉ chạy BF/FR đã chọn cùng dependency của chúng. Không tự bỏ một lát khỏi release để báo pass. P01-D là TASK-103; P01-C là TASK-104.

CI entrypoints, staging manifests mẫu không credential và runbook nằm trong app/scripts/release, app/ops và app/docs/operations. Không cấp quyền `.github/` hoặc compose cấp project vì task chỉ được sửa app; nối entrypoint vào CI bên ngoài app là phần tích hợp orchestrator cần bố trí riêng, không tuyên bố đã bật pipeline hosting từ bộ file app. P10-A chỉ kiểm `db:status` và `prisma migrate diff --exit-code` của release đã merge, có drift/lỗi thì fail; không sửa schema.prisma, prisma.config.ts hoặc migration.

## Cổng quyết định

- D-01: P10-B chỉ đưa lát publication/moderation/verification vào release khi D-01 tương ứng đã đóng; không cho test tự chọn policy.
- D-02: P10-B lát nhu cầu/quote/hoàn thành chờ D-02 và P08/P09 liên quan.
- D-03: P10-B lát public progress chờ D-03 và P09-A public/P09-C.
- MEDIA-01: P10-A backup/lifecycle/budget media và P10-B media E2E chờ chính sách media của lát release.
- TECH-01: P10-A CI/staging/provider/topology/backup chờ TECH-01 tương ứng.
- DS-01: P10-B đối chiếu UI của lát release cần DS-01 tương ứng; không tạo component ở P10.
- UI-01: P10-B các màn mới trong release cần hình/cách QA tương ứng được xử lý; A03/G04 còn thiếu hình đầy đủ.


Task có quyền `mekong-contractors/app/prisma/migrations/` chỉ được tạo đúng một thư mục migration mới bằng `npm --prefix mekong-contractors/app run db:migrate -- --name <plan>_<letter>` (ví dụ `p02_a`), để Prisma tự sinh tên thư mục. Tuyệt đối không sửa, đổi tên hoặc xóa thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, đặc biệt TASK-201/601; không tạo migration rỗng. Giữ thứ tự theo task và chờ merge schema đã nêu; không dùng reset/drop/--accept-data-loss, thiếu DB test/shadow riêng hoặc migration yêu cầu reset thì dừng phần DB.

Priority là lựa chọn lập kế hoạch: high cho BE/nền/kiểm release, medium cho FE; không thay thứ tự dependency. Các ID fixture và tên test đều là đề xuất kỹ thuật, phải thêm thật trong lượt task.
