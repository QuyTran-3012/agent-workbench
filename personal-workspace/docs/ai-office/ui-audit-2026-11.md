# Soi UI và performance trang AI Office (2026-11-23)

Phạm vi: `/ai-office` (Mission Control, tab Overview) trên dev server `localhost:3010`, tài khoản admin đã đăng nhập sẵn trong trình duyệt của app. Soi ở 1024px, 1440px và 375px, theme sáng. Dùng trình duyệt trong app + JS đo trực tiếp, chưa cài `playwright-cli` / `chrome-devtools` (cần phiên đăng nhập, mà mật khẩu seed nằm trong `.env` mà agent không được đọc). Chưa soi các trang Work, Releases, Audit, Settings, task detail, theme tối và 768px.

Số đo là của **dev server** (Turbopack), không phải bản build: dùng để so trước/sau, không dùng làm số tuyệt đối.

## Lỗi và chỗ chưa tốt

| # | Chỗ | Mức | Mô tả | Hướng sửa | Xử lý trong |
|---|---|---|---|---|---|
| 1 | Canvas | cao | Mới tải trang, khung canvas **trống hơn 1 giây** (chỉ có tên hai lane) rồi node mới hiện | Cho canvas chiều cao và nền cố định, hiện khung xương (skeleton) cho tới khi ReactFlow đo xong | T2 |
| 2 | Canvas | cao | Tên lane (`PLANNING`, `EXECUTION`) là `Panel` với khoảng cách cố định; ở 1440px nhãn `EXECUTION` đè lên mép hàng node Planning | Vẽ tên lane thành node nhãn trong sơ đồ (đã có trong plan) | T2 |
| 3 | Canvas | cao | Lane Planning hiện 7 node của luồng cũ (UX research, Wireframe, Design system), node Wireframe đang `Failed`; luồng này không còn nằm trong workflow nào | Vẽ theo danh sách stage thật (đã có trong plan); run cũ giữ cách vẽ cũ | T1 + T2 |
| 4 | Canvas | trung bình | Node nhỏ, chữ trong node (CLI, role, token) rất nhỏ ở 1440px; 7 node trên một hàng | Với lane có nhiều node, cho node rộng hơn, hoặc xuống hàng; chữ tối thiểu 11px | T2 |
| 5 | Chọn context | trung bình | Ô chọn hiện UUID rút gọn (`dd8f3acc…`) và UUID đầy đủ, không có tên yêu cầu/task | Hiện `key · tiêu đề` (dữ liệu `tasks` trong state đã có `key`, `title`) | T2 |
| 6 | Danh sách handoff | thấp | Mục `Implementation → Implementation: Rejected` trông như lỗi; danh sách handoff dài nằm dưới canvas, không gom | Gom vào panel chi tiết; ghi rõ "lần sửa lại" cho vòng sửa | Để sau |
| 7 | Console | thấp | `React Flow: ... hiding the attribution` mỗi lần tải | Bỏ `proOptions.hideAttribution` hoặc chấp nhận cảnh báo (chỉ lúc dev) | Để sau |
| 8 | Chỉ số đầu trang | thấp | Ô "Stages 14" đếm cả node idle của luồng cũ, dễ hiểu nhầm | Đếm theo stage thật của context | Để sau |

## Số đo (1024px, dev server)

| Chỉ số | Giá trị |
|---|---|
| TTFB | 441 ms |
| DOMContentLoaded | 643 ms |
| load | 889 ms |
| First paint / FCP | 2132 ms |
| LCP | 2180 ms, phần tử là đoạn mô tả `p.text-sm.text-muted-foreground` |
| Số request | 31 |
| Số DOM node | 634 |

LCP chủ yếu là thời gian chờ render phía client (FCP 2.1 giây trong khi tải xong ở 0.9 giây), không phải mạng: cần đo lại trên bản `build` để biết có thật không.

## Accessibility (kiểm bằng DOM, chưa chạy Lighthouse)

- Có đúng 1 `h1`; 0 ảnh thiếu `alt`; 0 nút không có tên; 0 ô nhập không có nhãn.
- 0 phần tử chữ nhỏ hơn 11px, 0 mục bấm nhỏ hơn 24px (ở 1024px).
- Chưa kiểm: contrast thật, thứ tự focus bằng bàn phím, theme tối.

## Mobile (375px)

- Không tràn ngang (`scrollWidth` = `clientWidth` = 375).
- ReactFlow bị ẩn dưới `md`; chỉ có danh sách thẻ stage. Danh sách này dùng `MISSION_STAGES` cố định 14 stage nên cũng hiện cả stage cũ (xem #3).

## Chưa làm

- Lighthouse, trace performance, heap snapshot (cần `chrome-devtools` CLI, chưa cài).
- Các trang khác của AI Office, theme tối, 768px.
