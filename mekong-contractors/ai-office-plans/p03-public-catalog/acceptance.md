# Nghiệm thu P03 · Trang chủ và danh mục công khai

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P03-A · Trang chủ thương hiệu

G00 hero/copy/metadata/menu/public links và ISR; chỉ nút liên hệ chính thức. Hoàn thiện DS v0.5 public header/nav, PublicButton, manager contact, ProjectCard, HeroBanner/SectionHeading/ServiceItem/ContactBand ở lần đầu G00 cần. Không thêm timeline hoặc dữ liệu quote/Project.

Chờ: P01-C, P02-A (axe dependency), duyệt G00.

Browser QA / E2E: Desktop/mobile G00, menu/CTA/liên hệ/metadata; đối chiếu desktop concept và mobile sketch.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p03-a.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p03-a.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p03-a.spec.ts --grep "axe serious-critical"
```

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p03-a.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.

## P03-B · Public read API và projection

Public contractor/post DTO filter địa bàn/dịch vụ và cursor; chỉ bài public còn khả dụng, không nháp/ẩn/email/token/private file. Publication D-01 là hiện ngay sau submit hợp lệ, không premoderation. D-03 đọc field P04 đã có; public username được P07/P09 bổ sung sau, không phụ thuộc ngầm P07 để hoàn tất P03. Không tự dựng aggregate xác thực/status filter; cache ISR có invalidation.

Chờ: P02-B cho profile, P04-B cho bài.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p03-b.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p03-b.test.ts
npm --prefix mekong-contractors/app run test:integration
```

## P03-C · Danh sách, profile và trang bài

G01/G02/G03 guest list/profile/bài, gallery 10/2 tách media comment, phone/Zalo và trạng thái empty/error. DS v0.5 ContractorCard/profile, post card/gallery, VideoPlayer, public empty/error; dành slot riêng cho P05 comments/reports, P06 favorite, P07 verification và P09 status/share. Không đợi duyệt nội dung trước khi public.

Chờ: P01-C, P03-B.

Browser QA / E2E: Guest filter địa bàn/dịch vụ → profile → bài/gallery, empty/error, phone/Zalo, header/nav theo G00.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p03-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p03-c.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p03-c.spec.ts --grep "axe serious-critical"
```


DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p03-c.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.
