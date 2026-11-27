# Nguồn thiết kế P05 · Media, bình luận và hậu kiểm

[Bảng nguồn hình §3](../../ai-office-plan.md#nguồn-hình-cho-task-ui) · [UI/UX §3/§10/§11](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) · [Design System](../../docs/design-system.md) · [D-01/D-03](../../docs/README.md#quyết-định-còn-mở). Các wireframe vẽ lại đã duyệt (UI-01, 2026-11-27); đọc nhãn khung trong SVG cùng tên để xác định vùng.

## Theme bắt buộc

Public G00–G04 theo G00: forest/amber/cream, nền sáng, heading Georgia và public header/nav như concept. Khu customer/contractor/Admin dùng teal/neutral của Design System. Hình public mới đã theo G00; không lấy teal của component quản lý áp vào public. Admin approval tài khoản khác trạng thái bài D-03: Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực.

## P05-C · Bình luận công khai và Admin xử lý báo cáo

Màn/phần tham chiếu: G03 bình luận, A02/A04 báo cáo.

- `mekong-contractors/docs/diagrams/ui-wireframes-post-status.png` — vùng Bình luận G03 desktop/mobile: hiện ngay, Báo cáo, Ảnh 0/5 · Video 0/1, media tách gallery; H.264 ≤ 30 giây/25 MB; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G03, §4, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes-admin.png` — A02 report list; A04 chi tiết thuộc A02, không route riêng: ẩn/hiện lại bài hoặc comment, lý do bắt buộc/audit, verified chỉ đọc; Tranh chấp: chưa chốt quy trình; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 A02/A04, §8, §10.
- `mekong-contractors/docs/diagrams/design-system-board.png` — GuestCommentForm/MediaQuotaCounter, component bổ trợ; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §4, §11.

Browser QA so với: Guest 5/1 hiện ngay/Báo cáo; A02→A04 ẩn/hiện lại đúng đối tượng có lý do; không pre-approval hoặc xác thực thay khách.

## Browser QA và bằng chứng

Implementation mở ảnh/panel nguồn trước khi dựng màn. Dùng appDir `mekong-contractors/app`, browser test/fixture có phiên thật. Chụp desktop khoảng **1440 px** và mobile khoảng **390 px**, đặt ảnh chụp cạnh đúng khung nguồn; liệt kê **mọi độ lệch** về bố cục, thứ tự khối, màu, kiểu chữ, nhãn và trạng thái, giải thích từng lệch. So bằng mắt, không pixel diff vì ảnh/logo minh họa; lệch không giải thích thì Browser QA không đạt. Kiểm loading/empty/error, keyboard/focus/reflow và console/network khi liên quan; lưu report/screenshot/trace trong artifact runtime, không thêm PNG vào stageContext.

Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh, Browser QA vẫn liệt kê mọi độ lệch; DS-01 còn token/kiểm render. Với màn chỉ có tham chiếu khái quát hoặc không có khung riêng, bám UI/UX + Design System và nêu rõ giới hạn so hình, reviewer xem screenshot trước Approve việc tiếp theo. Không suy ra thêm route/module/phạm vi từ ảnh; tasks.json và ownership giữ nguyên. Dữ liệu trong hình là mẫu, không đưa email/token/private identity vào public.

A04 trong hình là trạng thái chi tiết report thuộc A02, không route Project hoặc route riêng. Ẩn/hiện lại bài/comment có lý do/audit, không xác thực thay khách. Tranh chấp vẫn chưa chốt quy trình, không lấy hình làm quyết định xử lý tranh chấp.
