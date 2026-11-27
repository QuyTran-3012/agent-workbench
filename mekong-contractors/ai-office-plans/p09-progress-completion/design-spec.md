# Nguồn thiết kế P09 · Trạng thái bài và chia sẻ công khai

[Bảng nguồn hình §3](../../ai-office-plan.md#nguồn-hình-cho-task-ui) · [UI/UX §3/§10/§11](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) · [Design System](../../docs/design-system.md) · [D-01/D-03](../../docs/README.md#quyết-định-còn-mở). Các wireframe vẽ lại đã duyệt (UI-01, 2026-11-27); đọc nhãn khung trong SVG cùng tên để xác định vùng.

## Theme bắt buộc

Public G00–G04 theo G00: forest/amber/cream, nền sáng, heading Georgia và public header/nav như concept. Khu customer/contractor/Admin dùng teal/neutral của Design System. Hình public mới đã theo G00; không lấy teal của component quản lý áp vào public. Admin approval tài khoản khác trạng thái bài D-03: Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực.

## P09-B · Trạng thái trên thẻ bài công khai

Màn/phần tham chiếu: Badge trên thẻ bài public, tham chiếu G01/G02.

- `mekong-contractors/docs/diagrams/ui-wireframes-public.png` — G01 layout danh sách/thẻ nhà thầu; G02 thẻ bài có status badge D-03 và Đã xác thực bởi @username, desktop 1440/mobile 390. G01 chỉ có ContractorApprovalBadge, không tự suy ra mọi bài/nhà thầu được khách xác thực; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G01/G02, §9–10.
- `mekong-contractors/docs/diagrams/brand-homepage-concept.png` — G00 bố cục thẻ bài desktop; badge mới theo mẫu G02, không giả concept đã có badge mới; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G00/G02, §10.
- `mekong-contractors/docs/diagrams/brand-homepage.png` — cột mobile G00 xếp thẻ dọc, badge mới tham chiếu G02; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G00/G02, §10.

Browser QA so với: So badge/username thẻ bài theo G02; G01 chỉ layout/approval riêng, không aggregate verified contractor. Giữ G00 và phạm vi/routes tasks.json.

## P09-C · G04 trạng thái và chia sẻ trên trang bài

Màn/phần tham chiếu: G04 trong G03, cùng URL bài.

- `mekong-contractors/docs/diagrams/ui-wireframes-post-status.png` — G04 desktop 1440/mobile 390: status badge, Đã xác thực bởi @username, Sao chép liên kết/Đã sao chép, public URL khác email link; variants Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực / Sau khi sửa / Bài bị ẩn; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G03/G04, §9–10.
- `mekong-contractors/docs/diagrams/brand-homepage-concept.png` — chuẩn G00 theme/header/nav public; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G00/G03/G04, §10.

Browser QA so với: So trực tiếp G04/cả năm variants, copy feedback/URL không token và Bài không khả dụng; đã có hình G04 mới, đã duyệt (UI-01, 2026-11-27), Browser QA vẫn liệt kê mọi độ lệch.

## Browser QA và bằng chứng

Implementation mở ảnh/panel nguồn trước khi dựng màn. Dùng appDir `mekong-contractors/app`, browser test/fixture có phiên thật. Chụp desktop khoảng **1440 px** và mobile khoảng **390 px**, đặt ảnh chụp cạnh đúng khung nguồn; liệt kê **mọi độ lệch** về bố cục, thứ tự khối, màu, kiểu chữ, nhãn và trạng thái, giải thích từng lệch. So bằng mắt, không pixel diff vì ảnh/logo minh họa; lệch không giải thích thì Browser QA không đạt. Kiểm loading/empty/error, keyboard/focus/reflow và console/network khi liên quan; lưu report/screenshot/trace trong artifact runtime, không thêm PNG vào stageContext.

Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh, Browser QA vẫn liệt kê mọi độ lệch; DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt. Với màn chỉ có tham chiếu khái quát hoặc không có khung riêng, bám UI/UX + Design System và nêu rõ giới hạn so hình, reviewer xem screenshot trước Approve việc tiếp theo. Không suy ra thêm route/module/phạm vi từ ảnh; tasks.json và ownership giữ nguyên. Dữ liệu trong hình là mẫu, không đưa email/token/private identity vào public.

G04 dùng chính URL G03, không /progress hoặc link public thứ hai; URL share khác link email xác thực. Khi verified tái dùng badge/username P07-C, không render trùng. G04 đã có khung/variants để so trực tiếp, wireframe đã duyệt (UI-01, 2026-11-27); Browser QA vẫn liệt kê mọi độ lệch.

## DS-01 đã duyệt 2026-11-27 — mức kiểm theo task

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.
