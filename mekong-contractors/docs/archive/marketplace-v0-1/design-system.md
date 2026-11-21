# Design System — Nhà Thầu Miền Tây

> Bản lưu v0.1, đã được thay bằng [hồ sơ hiện hành](../../README.md). Không dùng bản này làm phân quyền hoặc scope triển khai mới.

Phiên bản 0.1 · 2026-11-20 · **Bộ quy chuẩn đề xuất, chờ duyệt**.

Skill chính: [design-system-patterns](../../../.claude/skills/design-system-patterns/SKILL.md). Thứ tự thiết kế: [Architecture](software-architecture.md) → [System Design](system-design.md) → [UI/UX](ui-ux.md) → tài liệu này. Chỉ mô tả token và component; chưa tạo CSS, React component hoặc thư viện ứng dụng.

## 1. Hướng giao diện và phạm vi

Web dùng ở điện thoại và máy tính; phong cách rõ, ít lớp trang trí, dễ đọc ngoài công trường. Nội dung và trạng thái công việc là trọng tâm. Dùng ảnh portfolio thật khi có quyền; bản vẽ duyệt chỉ có placeholder và dữ liệu minh họa.

Đề xuất theme sáng cho MVP. Chuẩn bị token có tên theo ý nghĩa để mở rộng sau, nhưng không thêm dark mode/multi-brand hoặc đồng bộ Figma tự động vào phạm vi. Chưa có logo/brand guideline được khách cung cấp, nên palette và kiểu chữ dưới đây cần duyệt.

## 2. Kiến trúc token ba tầng

```mermaid
flowchart LR
    P[Primitive: màu, khoảng cách, font, radius] --> S[Semantic: text, surface, action, status]
    S --> C[Component: button, input, badge, card]
    C --> UI[Màn hình khách hàng, nhà thầu, Admin]
```

Ví dụ quan hệ, không phải code triển khai: `teal-700 (#0F766E)` → `action-primary-background` → `button-primary-background`. Màn hình dùng component/semantic token, không tự đặt màu hex. Primitive chỉ đổi có kiểm tra tác động lên toàn bộ token phụ thuộc.

Tên token dùng lowercase kebab-case. Component token chỉ tạo khi thật sự cần biến thể, không tạo token cho mọi thuộc tính một lần xuất hiện. Tài liệu này là nguồn chuẩn giao diện của dự án; không sinh thêm MASTER.md cạnh tranh.

## 3. Primitive và semantic màu

| Primitive | Giá trị | Semantic sử dụng |
|---|---|---|
| white | #FFFFFF | surface-default; action-primary-text |
| slate-50 | #F8FAFC | surface-page |
| slate-100 | #F1F5F9 | surface-muted |
| slate-300 | #CBD5E1 | border-subtle |
| slate-500 | #64748B | border-control |
| slate-600 | #475569 | text-secondary |
| slate-900 | #0F172A | text-primary |
| teal-50 | #F0FDFA | surface-selected |
| teal-700 | #0F766E | action-primary-background, focus-ring |
| teal-800 | #115E59 | action-primary-hover |
| green-50 / green-700 | #F0FDF4 / #15803D | status-success-background / text |
| amber-50 / amber-800 | #FFFBEB / #92400E | status-warning-background / text |
| red-50 / red-700 | #FEF2F2 / #B91C1C | status-danger-background / text |

Trạng thái dùng nhãn và icon bên cạnh màu. Không dùng teal đồng thời để nói “đang chọn” và “đã hoàn thành” mà thiếu chữ. Border-subtle chỉ phân tách trang trí; input cần border-control hoặc dấu hiệu tương đương rõ ràng.

### Kiểm tương phản token

Đã tính bằng công thức relative luminance sRGB, làm tròn hai chữ số, ngày 2026-11-20. Đây là kiểm cặp màu đặc, chưa thay kiểm giao diện rendered, ảnh nền hoặc opacity.

| Chữ/viền | Nền | Tỷ lệ |
|---|---|---:|
| #FFFFFF | #0F766E | 5,47:1 |
| #0F172A | #FFFFFF | 17,85:1 |
| #475569 | #FFFFFF | 7,58:1 |
| #15803D | #F0FDF4 | 4,79:1 |
| #92400E | #FFFBEB | 6,84:1 |
| #B91C1C | #FEF2F2 | 5,91:1 |
| #64748B | #FFFFFF | 4,76:1 |

Mục tiêu WCAG AA: chữ thường ít nhất 4,5:1, chữ lớn 3:1; các dấu hiệu điều khiển thiết yếu cần đáp ứng tương phản phù hợp. Nút disabled vẫn cần dễ hiểu, không chỉ giảm opacity tới mức không đọc được. Nguồn đối chiếu: [W3C quick reference](https://www.w3.org/WAI/WCAG22/quickref/).

## 4. Typography

Đề xuất dùng system font hỗ trợ tiếng Việt (Segoe UI trên Windows, system-ui/sans-serif theo trình duyệt), tránh phụ thuộc tải font ngoài cho bản đầu. Nếu khách chọn Be Vietnam Pro, tự phục vụ file có giấy phép và kiểm font metrics trước thay. Không mix nhiều font để tạo cảm giác thương hiệu khi chưa có brief.

| Token | Size / line-height | Weight | Dùng cho |
|---|---|---:|---|
| type-page-title | 28 / 36 px | 700 | Tiêu đề desktop; điện thoại có thể 24 / 32 |
| type-section-title | 20 / 28 px | 600 | Tiêu đề vùng |
| type-body | 16 / 24 px | 400 | Nội dung và form |
| type-body-strong | 16 / 24 px | 600 | Giá trị/nhấn mạnh |
| type-table | 14 / 20 px | 400 | Bảng Admin, không áp cho toàn form điện thoại |
| type-caption | 12 / 18 px | 400 | Chú thích phụ, không dùng cho quyết định quan trọng |

Tiền và số liệu dùng tabular numerals. Hiển thị `750.000.000 ₫` hoặc cách định dạng VND thống nhất theo locale; không rút gọn làm mất độ chính xác ở màn hình chọn thầu. Giờ Việt Nam có ngày/giờ rõ khi quan trọng; deadline không chỉ ghi “còn ít phút”.

Cho phép zoom và phóng chữ, label nhiều dòng không bị cắt. Không đặt uppercase cho cả đoạn tiếng Việt. Tiêu đề và thứ tự heading có ý nghĩa, không chọn cấp heading chỉ để lấy size.

## 5. Spacing, kích thước và layout

| Nhóm token | Đề xuất |
|---|---|
| spacing | 4, 8, 12, 16, 24, 32, 48 px |
| radius-control / card / dialog | 8 / 12 / 12 px |
| control-height | 44px mặc định; tăng khi chữ/phóng to cần thêm chỗ |
| page-padding | 16px điện thoại, 24–32px máy tính |
| content-max-width | 1280px; form đọc dễ có thể giới hạn khoảng 720px |
| sidebar-width | Khoảng 240px trên desktop |
| border-width | 1px thường, focus-ring 2px kèm offset |
| elevation | Shadow nhẹ cho popover/dialog; card thường dùng surface và border |

Không đặt chiều cao cố định cho card chứa mô tả dài. Grid responsive theo nội dung; một cột trên màn hẹp, không ép tỷ lệ desktop xuống điện thoại. Bảng nhiều cột có vùng cuộn riêng được gắn nhãn khi cần, trang không cuộn ngang toàn cục.

## 6. Component cơ bản và hợp đồng tương tác

| Component | Biến thể/trạng thái | Quy tắc |
|---|---|---|
| Button | primary, secondary, ghost, destructive; normal/hover/focus/loading/disabled | Một primary mỗi vùng quyết định; loading có chữ, chống gửi lặp |
| FormField | text, textarea, number, select; required/optional/invalid/read-only | Label luôn hiện, helper và lỗi gắn trường; không dùng placeholder thay label |
| LocationPicker | tìm địa bàn, chọn từ danh mục | Giữ giá trị bằng ID; hiển thị label theo cấp dữ liệu, không tự thêm bản đồ |
| ServicePicker | chọn loại việc | Tên phổ thông, giải thích nếu có thuật ngữ |
| Card | contractor, request, project | Một đối tượng chính; tiêu đề/link rõ; tránh toàn card nhiều nút lồng link |
| Table/List | sort, filter, cursor paging, empty/error | Header có nghĩa; giữ filter khi quay lại; mobile chuyển card khi phù hợp |
| Badge | neutral, warning, success, danger | Nhãn trạng thái nghiệp vụ tiếng Việt, không chỉ chấm màu |
| Dialog | chọn thầu, hủy, xác nhận hoàn thành | Tóm tắt hệ quả, cancel rõ, focus trap/return, hành động nhạy cảm kiểm server |
| Toast/Banner | success, warning, error | Toast chỉ bổ sung; lỗi form/quan trọng có vị trí bền vững |
| Tabs/Navigation | selected, unavailable, count | Phân biệt tab nội dung với liên kết đổi trang; keyboard theo component |
| Skeleton/EmptyState | loading, chưa có dữ liệu, không kết quả | Giữ cấu trúc, không giả số liệu; CTA phù hợp điều kiện |

Đề xuất shadcn làm nền triển khai về sau, nhưng không mặc định component có sẵn là đã đạt accessibility cho cách ghép thực tế.

## 7. Component nghiệp vụ

| Component | Nội dung tối thiểu | Ràng buộc |
|---|---|---|
| ContractorCard | Tên, dịch vụ, địa bàn, ảnh, trạng thái kiểm hồ sơ, review nếu có | Không giả sao hoặc số công trình; không lộ giấy tờ |
| VerificationBadge | “Đã kiểm tra hồ sơ”, ngày và phạm vi kiểm tra | Có giải thích không bảo lãnh chất lượng thi công |
| RequestStatus | Nháp/chờ duyệt/cần bổ sung/đang kết nối/đã chọn/hủy/hết hạn | Phản ánh trạng thái server; có hướng xử lý tiếp |
| QuoteEditor | Dòng hạng mục, tổng, phạm vi/loại trừ, hiệu lực | Server tính tiền; giữ draft khi lỗi; submitted không sửa đè |
| QuoteComparison | Cùng thứ tự tiêu chí, nhãn phiên bản và hiệu lực | Không ngầm so sánh tổng khi phạm vi khác; không đặt “tốt nhất” tự động |
| ContactActions | Gọi điện và mở link Zalo | Chỉ hiện dữ liệu được cấp; mở ngoài website, không giả hội thoại |
| AssetUpload | Preview, size/type, progress, scanning/usable/rejected | File quarantined chưa xem như nội dung usable; retry/xóa từng file |
| MilestoneTimeline | Nội dung, ngày, người cập nhật, trạng thái, ảnh | Không suy % khối lượng từ số ảnh/mốc |
| ReviewForm | Rating 1–5, nhận xét, điều kiện gửi | Chỉ công trình hoàn thành theo P-05; có label cho lựa chọn sao |
| AdminDecisionPanel | Checklist, lý do, hành động, lịch sử | Duyệt/bổ sung/từ chối tách rõ; không tự cấp quyền qua field payload |

## 8. Bản vẽ tham chiếu

![Bảng token và component mẫu](diagrams/design-system-board.png)

[Mở bản vector](diagrams/design-system-board.svg). Đây là bảng minh họa tĩnh cho palette, chữ, nút, trường nhập, badge và card. Không phải thư viện UI đã triển khai. Các state phải được kiểm lại khi có HTML/component thật.

## 9. Trạng thái và accessibility của component

| Thành phần | Tiêu chí thiết kế/kiểm sau khi triển khai |
|---|---|
| Focus | Ring rõ, có offset, không bị header/footer che; thứ tự tab theo nội dung |
| Form lỗi | Inline error + error summary có link/focus sau submit lỗi; giữ dữ liệu |
| Dialog | Có tên, mô tả hệ quả, đóng/quay lại rõ; keyboard và screen reader dùng được |
| Chọn ngày/địa bàn | Không bắt buộc kéo chuột, có thao tác bàn phím phù hợp |
| Ảnh | Alt text hữu ích khi ảnh mang thông tin; ảnh trang trí không đọc lặp |
| Status | Có chữ/icon, live announcement cho thay đổi cần chú ý, tránh đọc lặp mỗi polling |
| Animation | 150–200ms khi phản hồi thao tác; tôn trọng reduced motion; không autoplay carousel |
| Mạng yếu | Không báo đã lưu trước xác nhận, retry rõ, không xóa draft khi lỗi |

Chỉ tiêu design không có nghĩa đã pass WCAG. Kiểm bàn phím, trình đọc màn hình, zoom/reflow và tương phản rendered là công việc sau code.

## 10. Governance và bàn giao

Mỗi component khi triển khai cần tên, mục đích, anatomy, variant/size/state, ví dụ nên/không nên dùng và hành vi keyboard. Thay token phải ghi lý do, màn hình ảnh hưởng và bằng chứng kiểm tương phản; không sửa cục bộ màu một trang để giải quyết vấn đề chung.

Phiên bản đề xuất: thay giá trị token nhỏ có tương thích là patch; thêm variant có tương thích là minor; đổi tên/ý nghĩa token hoặc hành vi component gây phá vỡ là major. Đây là quy ước quản lý tài liệu/component tương lai, chưa thiết lập pipeline phát hành package.

Khi bắt đầu code, ánh xạ token sang theme ứng dụng một lần, tạo các component cần cho luồng đầu tiên. Không xây toàn bộ thư viện hay tự động đồng bộ Figma trước khi có nhu cầu và file thiết kế nguồn.

## 11. Phần cần duyệt

Palette teal và neutral; system font tiếng Việt; theme sáng; độ rộng/nút chạm; component so sánh báo giá và badge xác minh. Sau phản hồi, sửa tài liệu nguồn và đồng bộ wireframe trước khi lập trình.
