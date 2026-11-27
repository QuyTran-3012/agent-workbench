# Nghiệm thu P04 · Bài công trình nhà thầu

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P04-A · CRUD bài và revision

Title/detail, nháp, revision/expectedVersion và kiểm approved/active/owner. Kiểm stale write và sửa bài khác owner.

Chờ nguyên văn §3: **P02-B**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p04_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p04-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p04-a.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P04-B · Gắn media và trạng thái xuất bản

Giữ giới hạn 10 ảnh/2 video đúng revision khi gửi đồng thời, xuất bản/ẩn theo policy. Public read chỉ lấy phần đủ điều kiện.

Chờ nguyên văn §3: **P04-A, P05-A, D-01**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p04_b
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p04-b.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p04-b.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P04-C · Màn danh sách và editor

T02/T03 có nháp, preview, publish/hide, quota 10/2 và lỗi upload giữ phần nhập hợp lệ.

Chờ nguyên văn §3: **P01-C, P04-B**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Nháp → xem trước → gửi; quota 10/2, lỗi giữ draft.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p04-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p04-c.spec.ts
```
