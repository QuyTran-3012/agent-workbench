# Nghiệm thu P07 · Xác thực công trình

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P07-A · Verification request/response API

Đúng customer/revision và điều kiện eligibility, xác nhận/từ chối có lịch sử. Kiểm replay, người sai và revision thay đổi.

Chờ nguyên văn §3: **P02-A, P04-A, D-01**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p07_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p07-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p07-a.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Chỉ tạo đúng một thư mục migration mới bằng lệnh trên khi có schema delta; tuyệt đối không sửa, đổi tên hoặc xóa bất kỳ thư mục migration đã tồn tại hay `migration_lock.toml`. Không có schema delta thì bỏ qua migration, không tạo migration rỗng.

## P07-B · Màn gửi, nhận và trả lời xác thực

T04 và C03/C04 hiển thị đúng đối tượng, revision và lịch sử. Kiểm login có ngữ cảnh, confirm/decline.

Chờ nguyên văn §3: **P02-C, P04-C, P07-A**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Nhà thầu gửi đúng revision; đúng customer xác nhận/từ chối.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p07-b.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p07-b.spec.ts
```

## P07-C · Hiển thị trạng thái xác thực

G03/T02 có trạng thái theo policy đã duyệt, tách nhãn verification khỏi duyệt tài khoản và publication, giữ riêng danh tính người xác nhận theo policy.

Chờ nguyên văn §3: **P03-C, P04-C, P07-A; xếp sau P05-C nếu sửa cùng file G03**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: So trạng thái G03/T02 với revision, kiểm nhãn và danh tính public.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p07-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p07-c.spec.ts
```
