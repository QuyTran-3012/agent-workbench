# Nghiệm thu P02 · Tài khoản, nhà thầu và Admin

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P02-A · Auth và kiểm quyền server

Nối auth customer/contractor/Admin, email verified và username khác email; provider email abstraction có Mailpit dev, reset/revoke và signed cookie session cache. Login rate counter PG khoảng 10/phút/IP và 5/phút/email, vượt trả 429, mutation vẫn kiểm revoke/ban/role. Đề xuất model LoginRateLimit và User.username nếu baseline chưa có; không tự đổi stack P01. Email auth hạ tầng ở server/email dùng lại cho P07.

Chờ: P01-B.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p02_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p02-a.test.ts
npm --prefix mekong-contractors/app run test:integration
npm --prefix mekong-contractors/app run test -- tests/db/p02-login-rate-limit.test.ts
```

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

## P02-B · Duyệt nhà thầu, hồ sơ và audit API

Admin duyệt/từ chối/đình chỉ contractor có lý do/audit; owner sửa hồ sơ, API Admin access/audit riêng. Approval account không đồng nghĩa premoderation bài/comment; C05 dùng auth protocol P02-A.

Chờ: P02-A.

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

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

## P02-C · Màn tài khoản khách

C01/C05 sign-up/login/reset/session/email verification/username, giữ return target nội bộ; không tự accept sau login. Hiển thị 429 login và hướng dẫn xác minh email, không public email thay username.

Chờ: P01-C, P02-A.

Browser QA / E2E: Sign-up/login/reset/email verification, username, lỗi form/429 và return URL nội bộ đúng target.

Chụp ~1440px/~390px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 giữ gate theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p02-c.spec.ts
```

## P02-D · Màn nhà thầu và Admin access

T01/A01/A05 dùng dữ liệu thật và đúng quyền; approval/khóa account riêng với report rồi ẩn nội dung. Không đưa navigation quote/Project của đợt hoãn vào quản lý.

Chờ: P01-C, P02-B.

Browser QA / E2E: Admin duyệt/khóa; contractor pending/suspended bị chặn, đúng role nhìn đúng thao tác.

Chụp ~1440px/~390px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 giữ gate theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-d.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p02-d.spec.ts
```

