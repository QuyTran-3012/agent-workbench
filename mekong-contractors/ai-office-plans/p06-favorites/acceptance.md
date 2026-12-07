# Nghiệm thu P06 · Yêu thích

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P06-A · Favorites API

Favorites riêng từng customer, unique/idempotent PUT/DELETE và visibility hiện hành; identity từ session. Favorite baseline đã đủ thì không đổi model hoặc tạo migration rỗng. Không coi favorite là quote/contract/verification.

Chờ: P02-A, P03-B.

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

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

## P06-B · Nút lưu và danh sách yêu thích

G02/C02 guest → auth đúng target → lưu chủ động → xem/bỏ, đổi customer kiểm cách ly và unavailable khi contractor bị ẩn. Không dùng status verified của bài làm favorite toàn contractor.

Chờ: P02-C, P03-C, P06-A.

Browser QA / E2E: Guest → login đúng target → lưu/xem/bỏ; đổi customer kiểm isolation; contractor ẩn unavailable.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p06-b.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p06-b.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p06-b.spec.ts --grep "axe serious-critical"
```


DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p06-b.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.
