# Nghiệm thu P04 · Bài công trình nhà thầu

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P04-A · CRUD bài và revision

Kết quả §3: Title/detail, revision/expectedVersion, approved/active/owner; field trạng thái D-03, chỉ hai giá trị contractor; sửa verified hạ Đã xong chưa xác thực và giữ khách cũ.

CRUD Title/detail, immutable revision/expectedVersion và approved/active/owner; bổ sung ShowcasePost.houseStatus D-03 (đề xuất enum finishing/finished_unverified/verified). Contractor chỉ đặt Đang hoàn thiện / Đã xong chưa xác thực, cấm payload tự đặt Đã xác thực. Khi lưu sửa bài đã verified phải hạ về Đã xong chưa xác thực trong cùng transaction và giữ identity khách, phối hợp cùng khóa post với P07; không chờ publish mới gỡ nhãn.

Chờ: P02-B.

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

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

## P04-B · Gắn media và trạng thái xuất bản

Kết quả §3: Gắn media đúng revision, quota 10/2 đồng thời; submit hợp lệ hiện ngay, Admin hide không bị owner vượt; canonical URL bài để share và ISR invalidation.

Gắn asset đúng revision, quota 10 ảnh/2 video kể cả reserve đồng thời. Submit hợp lệ hiện ngay, không premoderation; hide theo quyền không cho owner tự vượt Admin hide. Cấp canonical publicPostUrl làm URL share (khác token link), giữ phiên bản và invalidation ISR khi đổi trạng thái/nội dung. Kiểm media theo MEDIA-01 đã chốt.

Chờ: P04-A, P05-A.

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

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

## P04-C · Màn danh sách và editor

Kết quả §3: T02/T03 draft/preview/gửi, browser media xử lý MEDIA-01, hai lựa chọn trạng thái contractor, verified read-only, copy URL bài; lỗi giữ draft.

T02/T03 draft → preview → gửi hiện ngay, editor browser xử lý ảnh/poster qua module P05, quota 10/2, lỗi giữ draft. Thêm đúng hai lựa chọn trạng thái contractor, Đã xác thực read-only, copy publicPostUrl từ P04-B; link gửi xác thực email đi T04 sau P07-B. Cảnh báo sửa bài verified làm mất xác thực hiện hành.

Chờ: P01-C, P04-B.

Browser QA / E2E: Nháp → preview → gửi hiện ngay; quota 10/2, lỗi giữ draft, hai status control, copy URL không token; sửa bài verified gỡ nhãn ngay.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p04-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p04-c.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p04-c.spec.ts --grep "axe serious-critical"
```


DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p04-c.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.
