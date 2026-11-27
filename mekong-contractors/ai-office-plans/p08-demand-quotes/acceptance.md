# Nghiệm thu P08 · Nhu cầu và báo giá nội bộ

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P08-A · Nhu cầu, mời thầu và báo giá API

Admin giao nhu cầu, nhà thầu đúng assignment gửi quote có phiên bản. Admin ghi nhận kết quả ngoài website; kiểm truy cập từ customer.

Chờ nguyên văn §3: **P02-B, D-02**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p08_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p08-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p08-a.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P08-B · Màn Admin nhu cầu/báo giá

A03 nhập nhu cầu, phân phối, xem giá nội bộ và ghi nhận kết quả theo D-02.

Chờ nguyên văn §3: **P02-D, P08-A**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Admin ghi nhu cầu, phân phối, xem quote và ghi kết quả.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p08-b.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p08-b.spec.ts
```

## P08-C · Màn cơ hội/báo giá nhà thầu

T05 xem cơ hội được giao, soạn/gửi quote và hiển thị phiên bản, lỗi và quyền đúng role.

Chờ nguyên văn §3: **P02-D, P08-A**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Nhà thầu mở cơ hội được giao, gửi quote và xem lỗi ngoài assignment.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p08-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p08-c.spec.ts
```
