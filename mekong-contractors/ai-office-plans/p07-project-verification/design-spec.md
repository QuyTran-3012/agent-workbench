# Nguồn thiết kế P07 · Xác thực email một khách mỗi bài

[Bảng nguồn hình §3](../../ai-office-plan.md#nguồn-hình-cho-task-ui) · [UI/UX §3/§10/§11](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) · [Design System](../../docs/design-system.md) · [D-01/D-03](../../docs/README.md#quyết-định-còn-mở). Các wireframe vẽ lại đã duyệt (UI-01, 2026-11-27); đọc nhãn khung trong SVG cùng tên để xác định vùng.

## Theme bắt buộc

Public G00–G04 theo G00: forest/amber/cream, nền sáng, heading Georgia và public header/nav như concept. Khu customer/contractor/Admin dùng teal/neutral của Design System. Hình public mới đã theo G00; không lấy teal của component quản lý áp vào public. Admin approval tài khoản khác trạng thái bài D-03: Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực.

## P07-B · Màn mời email và phản hồi xác thực

Màn/phần tham chiếu: T04, C03; C04 theo vùng phản hồi C03.

- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — T04 desktop/mobile: 01 Chưa mời → 02 Đã mời (14 ngày, Gửi lại, Đổi email) → 03 Đã xác thực (khóa đổi người) → 04 Khách từ chối/rút lại → Mời email khác; sau edit reverify cùng khách; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T04, §5–6, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — C03: Xác thực/Từ chối, Rút lại xác thực, người cũ chỉ xem lịch sử, sai email/email chưa xác minh và link hết hạn/void/đã dùng. Không có khung C04 riêng; dùng vùng phản hồi C03 cùng UI/UX cho C04; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 C03/C04, §5–6, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes.png` — chuỗi đăng bài → trạng thái → mời email → phản hồi → mời email khác và giữ lịch sử, chỉ tổng quan flow; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §5–6, §10.

Browser QA so với: So T04/C03 từng trạng thái; decline/withdraw→mời B→A/token cũ bị từ chối→B accept, giữ lịch sử. Edit chỉ cùng khách; C04 chưa có khung riêng.

## P07-C · Nhãn xác thực và username công khai

Màn/phần tham chiếu: Trạng thái G03/G04, T02.

- `mekong-contractors/docs/diagrams/ui-wireframes-post-status.png` — G04/variants desktop/mobile: Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực; Đã xác thực bởi @username; Sau khi sửa cần xác thực lại cùng khách; Bài bị ẩn → Bài không khả dụng; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G03/G04, §6, §9–10.
- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — T02 status control chỉ hai giá trị đầu, verified disabled/do khách; sau sửa và unavailable; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T02, §8, §10.

Browser QA so với: So ba trạng thái D-03/username đúng revision, không bộ ba nhãn cũ; contractor không tự đặt verified, không lộ email/token.

## Browser QA và bằng chứng

Implementation mở ảnh/panel nguồn trước khi dựng màn. Dùng appDir `mekong-contractors/app`, browser test/fixture có phiên thật. Chụp desktop khoảng **1440 px** và mobile khoảng **390 px**, đặt ảnh chụp cạnh đúng khung nguồn; liệt kê **mọi độ lệch** về bố cục, thứ tự khối, màu, kiểu chữ, nhãn và trạng thái, giải thích từng lệch. So bằng mắt, không pixel diff vì ảnh/logo minh họa; lệch không giải thích thì Browser QA không đạt. Kiểm loading/empty/error, keyboard/focus/reflow và console/network khi liên quan; lưu report/screenshot/trace trong artifact runtime, không thêm PNG vào stageContext.

Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh, Browser QA vẫn liệt kê mọi độ lệch; DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt. Với màn chỉ có tham chiếu khái quát hoặc không có khung riêng, bám UI/UX + Design System và nêu rõ giới hạn so hình, reviewer xem screenshot trước Approve việc tiếp theo. Không suy ra thêm route/module/phạm vi từ ảnh; tasks.json và ownership giữ nguyên. Dữ liệu trong hình là mẫu, không đưa email/token/private identity vào public.

D-01: sau decline/withdraw hoặc Admin gỡ xác thực mời B trên cùng record postId, token/actor cũ không được thao tác, lịch sử cả hai giữ nguyên; đang verified không đổi người. Edit sau verified reverify cùng customer. T04/C03 đã vẽ rõ các nhánh; không lấy riêng nút Đổi email để bỏ kiểm state/email verified. Public chỉ username hiện hành.

## Tranh chấp xác thực đã duyệt 2026-11-27

Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

TASK-503 sở hữu ReportForm option Tranh chấp xác thực và A04 reason/Gỡ xác thực, chờ API TASK-701 merge; TASK-703 không dựng nút Admin. Nút mới chưa có trong A04 frame đã duyệt, so theo chữ UI/UX + Design System và liệt kê lệch trong Browser QA.

## DS-01 đã duyệt 2026-11-27 — mức kiểm theo task

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.
