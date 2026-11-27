# Nguồn thiết kế P07 · Xác thực email một khách mỗi bài

[Danh sách nguồn hình và theme §3](../../ai-office-plan.md#nguồn-hình-cho-task-ui) · [UI/UX §3/§10](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất) · [Design System v0.5](../../docs/design-system.md). Đường dẫn dưới là repo-relative trong worktree, không snapshot và không gắn PNG vào stageContext. Implementation mở ảnh trước dựng màn.

## Theme bắt buộc

Trang công khai **G00–G04 theo G00**: xanh rừng, CTA hổ phách, nền sáng/cream, Georgia cho heading và public header/nav như concept. Panel Public trong wireframe có nút teal: chỉ lấy bố cục/thành phần, chuyển màu theo G00. Customer/contractor/Admin dùng palette **teal/neutral** của Design System. Nhãn nghiệp vụ dùng màu trạng thái kèm chữ, không gộp ba loại nhãn.

## P07-B · Màn mời email và phản hồi xác thực

- `mekong-contractors/docs/diagrams/ui-wireframes.png` — panel Customer C04: revision và Xác nhận / Không xác nhận; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T04/C03/C04, §5–6, §10.
- `mekong-contractors/docs/diagrams/design-system-board.png` — VerificationResponsePanel; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §6.
- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — T04 gửi đề nghị và C03 danh sách; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T04/C03, §10.

Kịch bản cần kiểm: Nhà thầu mời một email cho bài đã xong; Mailpit nhận link; customer email verified đúng người accept/decline/withdraw, token14ngày/resend/hết hạn; edit rồi cùng khách reverify. Thử cả decline và withdraw → contractor mời B → A/token cũ bị từ chối → B accept, public chỉ username B, vẫn một record/postId và event/audit giữ cả hai khách.

## P07-C · Nhãn xác thực và username công khai

- `mekong-contractors/docs/diagrams/design-system-board.png` — ba nhãn Admin duyệt nhà thầu / Xuất bản nội dung / Khách xác nhận công trình; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G03/T02, §6, §8.
- `mekong-contractors/docs/diagrams/ui-wireframes.png` — panel Public G03 vị trí trạng thái theo bài/revision; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 G03, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes-customer-contractor.png` — T02 trạng thái từng bài; đối chiếu [ui-ux.md](../../docs/ui-ux.md) §3 T02, §10.

Kịch bản cần kiểm: So revision/username G03/T02 trước/sau accept, decline/withdraw/edit; không email/token hoặc badge toàn contractor.

## Browser QA và giới hạn nguồn

Bật Browser QA cho từng task FE khi chuẩn bị thực thi. Dùng appDir `mekong-contractors/app`, URL môi trường test của worktree và fixture đăng nhập thật. Chụp desktop khoảng **1440px** và mobile khoảng **390px**; đặt ảnh chụp cạnh đúng ảnh/panel nguồn. Ghi **từng** chỗ lệch: bố cục, thứ tự khối, màu, kiểu chữ, nhãn, trạng thái và lý do. Đây là so bằng mắt, không pixel diff vì logo/ảnh trong bản vẽ tạm. Lệch không được giải thích thì QA không đạt. Kiểm thêm console/network và keyboard/focus nếu liên quan; lưu report và ảnh/trace ở artifact runtime, không thêm vào bộ nguồn import.

Hình `ui-wireframes-public.png`, `ui-wireframes-customer-contractor.png`, `ui-wireframes-admin.png` mới ngày 2026-11-27 còn chờ duyệt; board v0.5 là nguồn component, DS-01 chưa tự đóng. UI-01 đã chọn vẽ nhưng còn duyệt hình mới; A03/G04 chỉ có chữ. Với màn thiếu hình, kiểm theo UI/UX và Design System, report phải nêu giới hạn so hình và đưa screenshot cho reviewer trước Approve task kế tiếp; không tự vẽ hay coi placeholder D-01–D-03 là quyết định. Cổng cụ thể từng màn nằm requirements.md.

Lưu ý nguồn có dòng cũ ở Design System §8 gọi board là v0.3/chỉ teal; bộ này dùng trạng thái mới hơn tại ai-office-plan.md §3 và docs/README: board đã vẽ lại v0.5 ngày 2026-11-27. Quy tắc theme bằng chữ vẫn là chuẩn, ảnh mới chưa tự được duyệt.

## Khác biệt so với hình cũ

Thêm EmailInviteField, ResendAction/WithdrawAction và token-state feedback (đề xuất). One email/verifier,14ngày/single-use; chỉ username public, không email. Edit gỡ verified và reverify cùng customer. DS tên ProjectVerificationBadge ở nguồn là badge bài, không module Project thi công. Bản vẽ chưa phản ánh đầy đủ quyết định 2026-11-27: UI-01 duyệt phần bố cục/control mới; report QA liệt kê lệch theo quyết định, không dựng premoderation/Project từ hình cũ. Thủ tục tranh chấp Admin chưa được chốt; không thay luật token/verified email bằng placeholder.

## Thay người xác thực sau từ chối hoặc rút lại — D-01 (2026-11-27)

Sau decline hoặc withdraw, contractor được mời email B thay khách cũ trên cùng record unique postId: thay invitedEmail/verifier hiện hành trong transaction, cấp token mới và vô hiệu token cũ, state về invited, bài giữ/trở về Đã xong chưa xác thực. VerificationEvent/audit giữ lịch sử cả khách cũ và B, không xóa; token cũ và khách cũ không còn quyền thao tác. Khi đang verified không đổi email; edit sau verified vẫn reverify cùng customer, không dùng edit để đổi người.
