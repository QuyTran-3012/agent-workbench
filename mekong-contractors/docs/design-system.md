# Design System — Nhà Thầu Miền Tây

Phiên bản 0.4 · 2026-11-23 · **Đã chọn định hướng hình ảnh cho trang chủ; token và component chi tiết là đề xuất.**

Skill chính: [design-system-patterns](../.claude/skills/design-system-patterns/SKILL.md). Nguồn nghiệp vụ: [Business Flow](business-flow.md); màn hình và luồng: [UI/UX](ui-ux.md). Tài liệu này là nguồn chuẩn token/component duy nhất, không sinh MASTER.md trùng nội dung.

## 1. Nguyên tắc và theme

Một website responsive cho public, customer, contractor và Admin. Giao diện sáng, dễ đọc, hạn chế trang trí và dùng ảnh thật có quyền sử dụng. Customer auth chỉ xuất hiện khi verify/favorite hoặc tự mở tài khoản; không đặt login gate lên nội dung công khai/comment.

Trang chủ và các trang công khai dùng phong cách website ngành xây dựng theo [phối cảnh trang chủ đã chọn](diagrams/brand-homepage-concept.png). Xanh đậm dùng cho thanh điều hướng và tiêu đề, nền sáng giữ nội dung dễ đọc, vàng hổ phách dành cho hành động chính trên banner. Ảnh kiến trúc và công trình là điểm nhấn. Khu vực quản lý dùng bảng màu teal và trung tính ở mục 3. Logo trong phối cảnh là mẫu minh họa.

### Giao diện công khai

- **Đầu trang.** Nền trắng, tên thương hiệu bên trái, liên hệ người quản lý bên phải và thanh điều hướng xanh đậm bên dưới. Điện thoại dùng menu thu gọn và giữ lối vào liên hệ ở đầu trang.
- **Banner trang chủ.** Chữ trắng trên nền xanh đậm, nút khám phá nhà thầu màu hổ phách và ảnh kiến trúc lớn. Desktop chia hai cột. Điện thoại xếp tiêu đề và nút trước ảnh.
- **Khối nội dung.** Dịch vụ dùng biểu tượng nét và tên rõ ràng. Thẻ công trình ưu tiên ảnh, tiêu đề và tên nhà thầu hoặc địa bàn khi có dữ liệu công khai. Desktop dùng lưới, điện thoại xếp dọc.
- **Chữ và ảnh.** Tiêu đề quảng bá có thể dùng Georgia hoặc serif hỗ trợ tiếng Việt. Nội dung, điều hướng và nút dùng sans-serif. Ảnh minh họa trong phối cảnh được thay bằng ảnh có quyền sử dụng khi xuất bản.

| Token công khai đề xuất | Màu | Áp dụng |
|---|---|---|
| public-brand-surface / public-brand-on-surface | #063C2A / #FFFFFF | Điều hướng và banner |
| public-accent-background / public-accent-text | #F5AB3D / #142219 | Nút chính trên banner |
| public-editorial-surface / public-editorial-heading | #F7F3EA / #063C2A | Khối giới thiệu và liên hệ |

Các token công khai áp dụng theo vai trò nêu trên. Màu trạng thái và nhãn nghiệp vụ dùng quy tắc chung ở mục 3 và mục 5.

## 2. Token ba tầng

```mermaid
flowchart LR
    P[Primitive: màu, font, spacing] --> S[Semantic: surface, text, action, status]
    S --> C[Component: button, field, badge, media, verification]
    C --> UI[Public, customer, contractor và Admin]
```

Ví dụ: `teal-700` → `action-primary-background` → `button-primary-background`. Dùng lowercase kebab-case. Màn hình không tự đặt hex, component token chỉ thêm khi có nhu cầu tái sử dụng; tránh token cho mọi giá trị dùng một lần.

## 3. Palette và tương phản

| Semantic | Giá trị | Cách dùng |
|---|---|---|
| surface-page / surface-default | #F8FAFC / #FFFFFF | Nền trang và card |
| text-primary / text-secondary | #0F172A / #475569 | Chữ chính/phụ |
| border-subtle / border-control | #CBD5E1 / #64748B | Phân tách trang trí / điều khiển rõ |
| action-primary-background / text | #0F766E / #FFFFFF | CTA chính |
| action-primary-hover / focus-ring | #115E59 / #0F766E | Hover và focus có offset |
| surface-selected | #F0FDFA | Mục đang chọn, không tự có nghĩa được xác thực |
| status-success-background / text | #F0FDF4 / #15803D | Thành công, đi cùng nhãn |
| status-warning-background / text | #FFFBEB / #92400E | Chờ xử lý/cần chú ý |
| status-danger-background / text | #FEF2F2 / #B91C1C | Lỗi/ẩn/từ chối theo ngữ cảnh |

Tỷ lệ tính cho cặp màu đặc theo relative luminance, không phải kết quả audit toàn màn hình:

| Foreground | Background | Tỷ lệ |
|---|---|---:|
| #FFFFFF | #0F766E | 5,47:1 |
| #0F172A | #FFFFFF | 17,85:1 |
| #475569 | #FFFFFF | 7,58:1 |
| #15803D | #F0FDF4 | 4,79:1 |
| #92400E | #FFFBEB | 6,84:1 |
| #B91C1C | #FEF2F2 | 5,91:1 |
| #64748B | #FFFFFF | 4,76:1 |

Nhắm [WCAG 2.2 AA](https://www.w3.org/WAI/WCAG22/quickref/); kiểm lại opacity, ảnh nền, focus và rendered UI khi có sản phẩm. Không dùng màu đơn độc để truyền trạng thái hoặc giảm opacity làm label không đọc được.

## 4. Typography, spacing và layout

System font hỗ trợ tiếng Việt; nếu chọn Be Vietnam Pro phải kiểm license/font metrics trước thay. Nội dung16/24px, section20/28px, page28/36px (mobile có thể24/32), table14/20px, caption12/18px không dùng cho quyết định quan trọng. Weight400/600/700 theo cấp; số tiền tabular và đủ độ chính xác ở màn Admin báo giá.

| Nhóm token | Quy chuẩn đề xuất |
|---|---|
| spacing | 4,8,12,16,24,32,48px |
| radius | Control8px; card/dialog12px |
| touch target | CTA thường cao44px trở lên; tăng theo phóng chữ |
| content/padding | Max1280px; mobile16px, desktop24–32px |
| sidebar | Khoảng240px khi đủ rộng |
| focus | Ring2px + offset, không bị lớp sticky che |
| motion | Phản hồi150–200ms, reduced motion; không autoplay video |

Đây là lựa chọn thiết kế, không tuyên bố44px là ngưỡng bắt buộc AA. Không cố định chiều cao card có text dài; cho zoom/reflow và label nhiều dòng.

## 5. Ba loại nhãn phải tách biệt

| Component | Nhãn phù hợp | Không được suy ra |
|---|---|---|
| ContractorApprovalBadge | “Nhà thầu được Admin duyệt” | Không nói mọi ngôi nhà được khách xác nhận |
| PublicationStatus | “Đã xuất bản” / “Chờ duyệt nội dung” | Không chứng minh nguồn gốc thi công hoặc chất lượng |
| ProjectVerificationBadge | “Công trình được khách xác nhận” khi kết quả hiện hành hợp lệ | Không phải nghiệm thu, rating, bảo lãnh toàn nhà thầu hoặc giấy chứng nhận Admin |

Xác nhận gắn bài/revision cụ thể, không lan sang bài khác. Pending/declined/expired/revoked không dùng appearance đã xác nhận. Nội dung mới xuất bản cần nhãn “Cần xác nhận lại” khi policy yêu cầu. Công khai danh tính người xác nhận theo D-01, không tự hiển thị email/số điện thoại.

## 6. Component cơ bản

| Component | Variant/state | Hành vi |
|---|---|---|
| Button | primary/secondary/ghost/destructive; normal/focus/loading/disabled | Một CTA chính/vùng; loading có label; chống gửi lặp |
| FormField | label/helper/error/required/optional/read-only | Giữ input khi lỗi, error summary + inline error |
| Card/List/Table | contractor/post/comment/request/quote | Dữ liệu thật, filter/paging khi cần; mobile không cuộn ngang toàn trang |
| Dialog | trả lời xác thực, hủy hoặc thao tác có hệ quả | Có tên, mô tả, cancel, keyboard và trả focus; không auto đồng ý sau login |
| Banner/Toast | error/warning/success | Toast chỉ bổ sung; lỗi quan trọng có vị trí bền vững |
| Skeleton/EmptyState | loading/rỗng/no-result/không khả dụng | Không giả số bài, sao, số xác nhận hoặc số thuê thầu |
| AuthForm | sign-up/sign-in/reset | Không chặn paste/password manager; quay về target nội bộ an toàn |

## 7. Component nghiệp vụ theo Business Flow

| Component | Hợp đồng dữ liệu/hiển thị | Quyền và giới hạn |
|---|---|---|
| ContractorPublicProfile | Thông tin công khai, điện thoại/Zalo, các bài của mình | Public đọc, không lộ giấy tờ/giá/địa chỉ chủ nhà |
| ShowcasePostEditor | Title/detail, ảnh0/10, video0/2; draft/processing/ready/error | Contractor approved + owner; không cần tải đủ trần |
| ShowcasePostDetail | Current public revision, gallery, video, comment | Không trộn comment media vào gallery bài |
| GuestCommentForm | Text; ảnh0/5, video0/1 cho mỗi lần gửi | Không login gate; giữ draft khi lỗi, kiểm limit server |
| CommentCard | Nội dung và media; tên theo policy | Không tự gắn nhãn chủ nhà xác minh hoặc rating sao |
| MediaQuotaCounter | Hai bộ đếm ảnh/video riêng | Bài10/2, comment5/1; nói rõ loại vượt trần bằng chữ |
| VideoPlayer | Poster, controls, loading/processing/rejected/unavailable | Click-to-play; caption/transcript phù hợp; không lộ original private |
| VerificationRequestCard | Nhà thầu, bài, revision, người nhận đúng quyền, trạng thái và hạn nếu có | Customer login + eligibility; contractor chỉ quản lý đề nghị của mình |
| VerificationResponsePanel | Nội dung đang được xác nhận, xác nhận/từ chối, cảnh báo hiệu lực | Không tick sẵn, không phản hồi thay khách; không chuyển Project completed |
| FavoriteButton | “Lưu yêu thích” / “Đã lưu yêu thích”, loading/error | Public xem được nút; hành động cần customer login; một cặp chỉ một mục |
| FavoritesList | Danh sách tài khoản hiện tại, bỏ lưu, không khả dụng | Private; không thể truyền customer ID khác để đọc/sửa |
| PublicProgressTimeline | Nội dung/mốc/media được phép xuất bản | Khách chỉ xem; không có nút nghiệm thu hoặc link private file |
| InternalQuotePanel | Phiên bản, hạng mục, tổng, phạm vi/hiệu lực | Admin hoặc contractor đúng quan hệ; không đặt trong Customer |
| AdminDecisionPanel | Duyệt account, moderation, nội bộ công việc tách tác vụ | Có lý do/audit; không coi Admin action là customer confirmation |

Byte/duration/codec chưa chốt: không ghi con số giả vào upload helper. PDF nếu dùng cho bản vẽ riêng không tự trở thành loại media của post/comment.

## 8. Bản vẽ tham chiếu

![Bảng component đồng bộ](diagrams/design-system-board.png)

[Mở SVG](diagrams/design-system-board.svg). Có ba nhãn khác nghĩa, quota10/2 và5/1, favorite states và verification panel. Hình tĩnh, không phải component đã code.

## 9. Kiểm hành vi và trạng thái

| Ca | Điều kiện thiết kế/kiểm sau code |
|---|---|
| Bấm verify/favorite chưa login | Đi qua auth, quay về đúng target; không tự thực hiện cả hai hành động |
| Mở public profile/comment | Không bắt login, dù khách chưa từng tạo tài khoản |
| Verification request sai người/hết hạn | Không có hành động phản hồi hợp lệ; thông báo an toàn |
| Revision đã thay đổi | Nhãn/CTA yêu cầu xác nhận lại theo policy; không giữ dấu confirmed cho nội dung mới |
| Favorite retry/lưu trùng | Chỉ một mục, state cuối theo server; bỏ lưu của mình không ảnh hưởng tài khoản khác |
| Upload vượt slot hoặc lỗi | Thông báo chính xác theo loại, giữ text; không sửa quota bài vì comment mới |
| Keyboard/zoom | Focus rõ, dialog có focus management, label không cắt, trạng thái được thông báo phù hợp |
| Responsive/video | Một cột ở mobile, controls dùng được; không autoplay, không tải toàn bộ video danh sách mặc định |

## 10. Governance và phạm vi duyệt

Thay token/component ghi lý do, màn hình ảnh hưởng và kiểm tương phản; không sửa hex cục bộ để chữa lỗi chung. Khi triển khai ánh xạ token một lần vào theme, xây component theo luồng thật, không tự tạo UI package hoặc pipeline Figma.

Business Flow đã chốt; palette, bố cục, cách eligibility D-01 xuất hiện trên UI và các state là thiết kế đề xuất. D-02/D-03 giữ đúng phạm vi nội bộ/read-only. Chưa có kết quả accessibility audit, usability test hoặc thư viện component chạy thật.
