# Nghiệm thu P09 · Trạng thái bài và chia sẻ công khai

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P09-A · Public DTO trạng thái bài và URL chia sẻ

Kết quả §3: Public DTO đọc trạng thái/revision/username/share URL từ P04/P07, invalidation ISR; không model/schema/Project/timeline/completion mới.

Public read contract cho trạng thái bài và share URL D-03, mở rộng DTO từ P03-B bằng dữ liệu P04/P07 và invalidation ISR. Không thêm model/field, Project, timeline hoặc completion; không tự viết lại state machine xác thực. publicPostUrl dùng đúng URL bài đã có, chỉ username hiện hành, ẩn bài/file trả unavailable.

Chờ: P03-B, P04-B, P07-A.

```bash
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p09-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p09-a.test.ts
npm --prefix mekong-contractors/app run test:integration
```

## P09-B · Trạng thái trên thẻ bài công khai

Kết quả §3: Thẻ bài G00/G02 hiện trạng thái D-03, không status filter/timeline vì nguồn không yêu cầu; public theme G00.

Gắn trạng thái D-03 vào các thẻ bài công khai hiện có ở G00/G02, đọc DTO P09-A và giữ theme G00. Không status timeline/filter vì nguồn chưa yêu cầu; không tổng hợp badge từ bài thành xác thực contractor. Không thêm điều khiển trạng thái (đã thuộc P04).

Chờ: P03-A, P03-C, P09-A.

Browser QA / E2E: Guest thấy status đúng trên thẻ bài G00/G02 sau đổi status/accept/withdraw/edit; không filter hoặc timeline ngoài scope.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p09-b.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p09-b.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p09-b.spec.ts --grep "axe serious-critical"
```

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p09-b.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.

## P09-C · G04 trạng thái và chia sẻ trên trang bài

Kết quả §3: G04 định nghĩa lại là vùng trạng thái/share trên cùng URL G03, guest read-only, copy URL không token/email; bố cục mới đã duyệt (UI-01, 2026-11-27), hidden/unavailable an toàn.

G04 định nghĩa lại là vùng trạng thái/share trên cùng trang URL G03; copy/link mở cùng publicPostUrl từ P04-B, không thêm URL share hoặc route /progress. Guest xem read-only, hidden/unavailable an toàn, không lộ email/token/private asset. G04 đã duyệt (UI-01, 2026-11-27); không lấy wireframe timeline cũ làm scope.

Chờ: P03-C, P07-C, P09-A.

Browser QA / E2E: Guest mở cùng URL bài/share read-only, copy URL đúng và không token; hidden/unavailable an toàn; G04 đã duyệt (UI-01, 2026-11-27), so ảnh và liệt kê mọi độ lệch.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p09-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p09-c.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p09-c.spec.ts --grep "axe serious-critical"
```


DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p09-c.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.
