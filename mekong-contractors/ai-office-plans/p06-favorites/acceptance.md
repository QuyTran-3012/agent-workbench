# Nghiệm thu P06 · Yêu thích

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P06-A · Favorites API

List/PUT/DELETE riêng từng customer; unique theo cặp, idempotent và đúng quyền sau thay đổi visibility.

Chờ nguyên văn §3: **P02-A, P03-B**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p06_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p06-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p06-a.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Với P06-A, chỉ chạy lệnh `db:migrate` ở trên khi thực sự thêm model/field; baseline đã đủ thì không tạo migration rỗng. Các lệnh generate/status/integration vẫn bắt buộc.

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P06-B · Nút lưu và danh sách yêu thích

G02/C02 lưu/bỏ/xem lại, yêu cầu login đúng lúc, kiểm contractor không còn khả dụng.

Chờ nguyên văn §3: **P02-C, P03-C, P06-A**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Guest → login đúng đích → lưu/xem/bỏ; đổi customer để kiểm cách ly.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p06-b.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p06-b.spec.ts
```
