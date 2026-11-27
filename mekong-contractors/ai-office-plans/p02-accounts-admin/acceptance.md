# Nghiệm thu P02 · Tài khoản, nhà thầu và Admin

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P02-A · Auth và kiểm quyền server

Customer sign-up/login/reset, role/ownership guards và kiểm trạng thái contractor trên quyền quản lý. Kiểm truy cập sai role và thu hồi quyền.

Chờ nguyên văn §3: **P01-B**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p02_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p02-a.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Với P02-A, chỉ chạy lệnh `db:migrate` ở trên khi thực sự thêm model/field; baseline đã đủ thì không tạo migration rỗng. Các lệnh generate/status/integration vẫn bắt buộc.

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P02-B · Duyệt nhà thầu, hồ sơ và audit API

Admin duyệt/từ chối/đình chỉ có audit, contractor tự sửa hồ sơ hợp lệ. Kiểm trạng thái chờ duyệt, khóa và khác owner.

Chờ nguyên văn §3: **P02-A**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p02_b
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-b.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p02-b.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P02-C · Màn tài khoản khách

C01/C05 có lỗi form, reset, session và quay về hành động verify/favorite đúng đích sau đăng nhập.

Chờ nguyên văn §3: **P01-C, P02-A**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Sign-up/login/reset với fixtures, kiểm quay về URL hợp lệ và lỗi form.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p02-c.spec.ts
```

## P02-D · Màn nhà thầu và Admin access

T01/A01/A05 dùng dữ liệu thật, có trạng thái quyết định và lý do. Admin/contractor nhìn thấy đúng thao tác.

Chờ nguyên văn §3: **P01-C, P02-B**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Admin duyệt/khóa, contractor thấy quyền tương ứng, role khác bị chặn.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-d.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p02-d.spec.ts
```
