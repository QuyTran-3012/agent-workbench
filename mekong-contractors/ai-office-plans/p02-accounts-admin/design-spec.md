# Nguồn thiết kế P02 · Tài khoản, nhà thầu và Admin

[Bảng nguồn hình §3](../../ai-office-plan.md#nguồn-hình-cho-task-ui) · [UI/UX §3/§10/§11](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) · [Design System](../../docs/design-system.md) · [D-01/D-03](../../docs/README.md#quyết-định-còn-mở). Các wireframe vẽ lại đã duyệt (UI-01, 2026-11-27); đọc nhãn khung trong SVG cùng tên để xác định vùng.

## Theme bắt buộc

Public G00–G04 theo G00: forest/amber/cream, nền sáng, heading Georgia và public header/nav như concept. Khu customer/contractor/Admin dùng teal/neutral của Design System. Hình public mới đã theo G00; không lấy teal của component quản lý áp vào public. Admin approval tài khoản khác trạng thái bài D-03: Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực.

## P02-C · Màn tài khoản khách

Màn/phần tham chiếu: C01, C05.

- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — khung C01 form sign-in/sign-up/forgot-password, lỗi/feedback và C05 thông tin/bảo mật/phiên; desktop/mobile; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 C01/C05, §5, §10–11.
- `mekong-contractors/docs/diagrams/design-system-board.png` — form/feedback/focus quản lý, nguồn component bổ trợ; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §11.

Browser QA so với: So form, lỗi/phiên và return target nội bộ; theme teal/neutral.

## P02-D · Màn nhà thầu và Admin access

Màn/phần tham chiếu: T01, A01, A05.

- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — T01 hồ sơ/public preview, approval/pending/suspended, desktop/mobile; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T01, §8, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes-admin.png` — A05 quyền và nhật ký, không xác thực thay khách; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 A05, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes.png` — khối ADMIN: duyệt tài khoản nhà thầu trước login; chỉ tổng quan, không có khung A01 riêng; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 A01, §8, §10.

Browser QA so với: So T01/A05 theo hình mới; A01 theo chữ UI/UX và tổng quan, báo thiếu khung riêng.

## Browser QA và bằng chứng

Implementation mở ảnh/panel nguồn trước khi dựng màn. Dùng appDir `mekong-contractors/app`, browser test/fixture có phiên thật. Chụp desktop khoảng **1440 px** và mobile khoảng **390 px**, đặt ảnh chụp cạnh đúng khung nguồn; liệt kê **mọi độ lệch** về bố cục, thứ tự khối, màu, kiểu chữ, nhãn và trạng thái, giải thích từng lệch. So bằng mắt, không pixel diff vì ảnh/logo minh họa; lệch không giải thích thì Browser QA không đạt. Kiểm loading/empty/error, keyboard/focus/reflow và console/network khi liên quan; lưu report/screenshot/trace trong artifact runtime, không thêm PNG vào stageContext.

Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh, Browser QA vẫn liệt kê mọi độ lệch; DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt. Với màn chỉ có tham chiếu khái quát hoặc không có khung riêng, bám UI/UX + Design System và nêu rõ giới hạn so hình, reviewer xem screenshot trước Approve việc tiếp theo. Không suy ra thêm route/module/phạm vi từ ảnh; tasks.json và ownership giữ nguyên. Dữ liệu trong hình là mẫu, không đưa email/token/private identity vào public.

## DS-01 đã duyệt 2026-11-27 — mức kiểm theo task

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.
