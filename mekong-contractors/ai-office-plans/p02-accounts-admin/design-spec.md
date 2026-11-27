# Nguồn thiết kế P02 · Tài khoản, nhà thầu và Admin

[Danh sách nguồn hình và theme §3](../../ai-office-plan.md#nguồn-hình-cho-task-ui) · [UI/UX §3/§10](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) · [Design System v0.5](../../docs/design-system.md). Đường dẫn dưới là repo-relative trong worktree, không snapshot và không gắn PNG vào stageContext. Implementation mở ảnh trước dựng màn.

## Theme bắt buộc

Trang công khai **G00–G04 theo G00**: xanh rừng, CTA hổ phách, nền sáng/cream, Georgia cho heading và public header/nav như concept. Panel Public trong wireframe có nút teal: chỉ lấy bố cục/thành phần, chuyển màu theo G00. Customer/contractor/Admin dùng palette **teal/neutral** của Design System. Nhãn nghiệp vụ dùng màu trạng thái kèm chữ, không gộp ba loại nhãn.

## P02-C · Màn tài khoản khách

- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — khung C01 và C05; form auth, lỗi và session; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 C01/C05, §5, §10, §11.
- `mekong-contractors/docs/diagrams/design-system-board.png` — form/feedback của Design System; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 C01/C05, §11.

Kịch bản cần kiểm: Sign-up/login/reset/email verification, username, lỗi form/429 và return URL nội bộ đúng target.

## P02-D · Màn nhà thầu và Admin access

- `mekong-contractors/docs/diagrams/ui-wireframes.png` — panel Admin: Quyền nhà thầu, chờ duyệt, Xem và duyệt hồ sơ (A01); đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T01/A01/A05, §8, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — T01 hồ sơ nhà thầu; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T01, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes-admin.png` — A05 access/audit; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 A05, §10.
- `mekong-contractors/docs/diagrams/design-system-board.png` — nhãn Admin duyệt nhà thầu; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 A01, §8.

Kịch bản cần kiểm: Admin duyệt/khóa; contractor pending/suspended bị chặn, đúng role nhìn đúng thao tác.

## Browser QA và giới hạn nguồn

Bật Browser QA cho từng task FE khi chuẩn bị thực thi. Dùng appDir `mekong-contractors/app`, URL môi trường test của worktree và fixture đăng nhập thật. Chụp desktop khoảng **1440px** và mobile khoảng **390px**; đặt ảnh chụp cạnh đúng ảnh/panel nguồn. Ghi **từng** chỗ lệch: bố cục, thứ tự khối, màu, kiểu chữ, nhãn, trạng thái và lý do. Đây là so bằng mắt, không pixel diff vì logo/ảnh trong bản vẽ tạm. Lệch không được giải thích thì QA không đạt. Kiểm thêm console/network và keyboard/focus nếu liên quan; lưu report và ảnh/trace ở artifact runtime, không thêm vào bộ nguồn import.

Hình `ui-wireframes-public.png`, `ui-wireframes-customer-contractor.png`, `ui-wireframes-admin.png` mới ngày 2026-11-27 còn chờ duyệt; board v0.5 là nguồn component, DS-01 chưa tự đóng. UI-01 đã chọn vẽ nhưng còn duyệt hình mới; A03/G04 chỉ có chữ. Với màn thiếu hình, kiểm theo UI/UX và Design System, report phải nêu giới hạn so hình và đưa screenshot cho reviewer trước Approve task kế tiếp; không tự vẽ hay coi placeholder D-01–D-03 là quyết định. Cổng cụ thể từng màn nằm requirements.md.

Lưu ý nguồn có dòng cũ ở Design System §8 gọi board là v0.3/chỉ teal; bộ này dùng trạng thái mới hơn tại ai-office-plan.md §3 và docs/README: board đã vẽ lại v0.5 ngày 2026-11-27. Quy tắc theme bằng chữ vẫn là chuẩn, ảnh mới chưa tự được duyệt.
