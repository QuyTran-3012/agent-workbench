# Nghiệm thu P09 · Tiến độ và hoàn thành

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P09-A · Tiến độ nội bộ và public projection

Project/mốc, cập nhật và yêu cầu hoàn thành; projection chỉ gồm trường và đối tượng xem đã duyệt. Kiểm không rò rỉ giá, địa chỉ riêng và file private.

Chờ nguyên văn §3: **P08-A, D-03 cho phần public**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p09_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p09-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p09-a.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P09-B · Màn tiến độ nội bộ

T06/A04 cập nhật, đề nghị hoàn thành và quản lý xuất bản đúng vai trò; thao tác được kiểm ở server.

Chờ nguyên văn §3: **P01-C, P09-A phần nội bộ**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Cập nhật/đề nghị hoàn thành và kiểm quyền xuất bản Admin.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p09-b.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p09-b.spec.ts
```

## P09-C · Màn tiến độ cho khách

G04 hiển thị phần được phép theo policy, read-only và có trạng thái không khả dụng.

Chờ nguyên văn §3: **P09-A phần public, D-03**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Khách xem read-only; kiểm không lộ trường riêng và đường dẫn không khả dụng.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p09-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p09-c.spec.ts
```
