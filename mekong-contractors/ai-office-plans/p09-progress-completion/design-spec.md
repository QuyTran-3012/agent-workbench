# Nguồn thiết kế P09 · Trạng thái bài và chia sẻ công khai

Nguồn: [UI/UX §3/§9/§10](../../docs/ui-ux.md#3-inventory-màn-hình-và-route-đề-xuất), [D-03 đã chốt](../../docs/README.md#quyết-định-còn-mở), [Design System](../../docs/design-system.md).

## Theme

G00–G04 theo G00: forest/amber/cream, heading Georgia, public header/nav; không lấy teal của panel Public wireframe. Khu quản lý dùng teal/neutral; P09 không dựng khu quản lý.

## P09-B · Trạng thái trên thẻ bài công khai

- `mekong-contractors/docs/diagrams/brand-homepage-concept.png`: G00 khối thẻ công trình và theme desktop; `brand-homepage.png` cùng thư mục: cột mobile xếp thẻ dọc; UI/UX §3 G00, §10.
- `mekong-contractors/docs/diagrams/ui-wireframes-public.png`: khung G02 phần bài nhà thầu; UI/UX §3 G02/§10; status mới theo chữ D-03, chưa có hình được duyệt.
- `mekong-contractors/docs/diagrams/design-system-board.png`: badge/status/component; không dùng nhãn Project/timeline hoặc pre-approval cũ làm nghiệp vụ.

## P09-C · G04 trạng thái và chia sẻ trên trang bài

- `mekong-contractors/docs/diagrams/ui-wireframes.png`: panel Public G03 chỉ để tham khảo vị trí bài/gallery; không có G04 mới phù hợp.
- `mekong-contractors/docs/diagrams/brand-homepage-concept.png`: header/nav/màu/chữ public; UI/UX §3 G04 và §9 định nghĩa lại.
- G04 dùng cùng URL bài, vùng ba trạng thái và copy URL chia sẻ; không route /progress, không timeline/Project. **UI-01 chờ duyệt định nghĩa/bố cục G04**; không sửa PNG hoặc tự coi panel Admin cũ là thiết kế G04 đã duyệt.

## Browser QA

Implementation mở ảnh trước dựng màn. Chụp ~1440px/~390px trên guest fixture thật, đặt cạnh nguồn; liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/state và lý do, lệch không giải thích thì fail. So bằng mắt, không pixel diff; với G04 so theo chữ và báo rõ thiếu hình, reviewer xem screenshot trước Approve việc tiếp theo. Kiểm status sau edit/accept/withdraw đồng bộ revision, share URL không token/email, bài ẩn unavailable, loading/empty/error/keyboard/focus. DS-01/UI-01 vẫn gate; quyết định D-03 đã chốt.
