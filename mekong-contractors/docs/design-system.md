# Design System — Nhà Thầu Miền Tây

Phiên bản 0.5 · 2026-11-27 · **DS-01 đã duyệt 2026-11-27: giữ tokens v0.5; mức kiểm theo từng task FE ở §10.**

Skill chính: [design-system-patterns](../.claude/skills/design-system-patterns/SKILL.md). Nguồn nghiệp vụ: [Business Flow](business-flow.md); màn hình và luồng: [UI/UX](ui-ux.md). Tài liệu này là nguồn chuẩn token/component duy nhất, không sinh MASTER.md trùng nội dung.

## 1. Nguyên tắc và theme

Một website responsive cho public, customer, contractor và Admin. Giao diện sáng, dễ đọc, hạn chế trang trí và dùng ảnh thật có quyền sử dụng. Customer auth chỉ xuất hiện khi verify/favorite hoặc tự mở tài khoản; không đặt login gate lên nội dung công khai/comment.

Trang chủ và các trang công khai dùng phong cách website ngành xây dựng theo [phối cảnh trang chủ đã chọn](diagrams/brand-homepage-concept.png). Xanh đậm dùng cho thanh điều hướng và tiêu đề, nền sáng giữ nội dung dễ đọc, vàng hổ phách dành cho hành động chính trên banner. Ảnh kiến trúc và công trình là điểm nhấn. Khu vực quản lý dùng bảng màu teal và trung tính ở mục 3. Logo trong phối cảnh là mẫu minh họa.

### Giao diện công khai

- **Đầu trang.** Nền trắng, tên **Nhà Thầu Miền Tây** bằng serif xanh forest bên trái; bên phải là “Liên hệ người quản lý”, nút **Gọi điện** viền forest và **Mở Zalo** nền forest, chữ trắng. Chỉ hiện từng nút khi có số điện thoại công khai hoặc link Zalo chính thức tương ứng.
- **Điều hướng.** Thanh forest, các mục căn giữa trên desktop. Default chữ trắng; hover gạch dưới chữ; active có gạch chân amber, tăng weight và `aria-current`; focus-visible có ring trắng tách khỏi phần gạch chân. Điện thoại dùng menu thu gọn, lối vào liên hệ vẫn ở đầu trang và dùng được khi menu đóng.
- **Banner trang chủ.** Nền forest có cạnh chéo tiếp giáp ảnh bên phải, tiêu đề serif lớn màu trắng và nút amber **Khám phá nhà thầu** dẫn đến `/contractors`. Desktop chia hai cột; điện thoại xếp tiêu đề, mô tả và nút trước ảnh, bỏ cạnh chéo nếu gây cắt nội dung. Chữ nằm trên nền đặc, không đè lên ảnh.
- **Tiêu đề section.** Serif forest căn giữa trên nền sáng, hai bên có đường kẻ mảnh forest; đường kẻ là trang trí. Điện thoại cho tiêu đề xuống dòng, rút ngắn hoặc bỏ đường kẻ khi thiếu chỗ.
- **Khối dịch vụ.** Ba mục **Xây nhà**, **Cải tạo**, **Hoàn thiện**, mỗi mục có line-icon forest và tên rõ ràng; desktop xếp ngang với vạch chia dọc, điện thoại xếp dọc với vạch chia ngang. Mỗi mục dẫn đến danh sách nhà thầu với bộ lọc tương ứng; không dùng icon thay nhãn.
- **Thẻ công trình.** Ảnh trước, caption serif forest bên dưới; thêm tên nhà thầu hoặc địa bàn khi có dữ liệu công khai. Desktop ba thẻ một hàng, điện thoại một cột. Thẻ mở bài công trình đã xuất bản; không ép chiều cao caption.
- **Dải cuối trang.** Nền cream; khối “Về Nhà Thầu Miền Tây” có thanh amber trang trí bên trái và khối liên hệ người quản lý dùng lại **Gọi điện** viền forest / **Mở Zalo** nền forest. Desktop hai khối cạnh nhau, điện thoại xếp giới thiệu trước liên hệ.
- **Chữ và ảnh.** Tên thương hiệu, tiêu đề quảng bá/section và caption công trình dùng Georgia/serif; nội dung, điều hướng và nút dùng sans-serif theo mục 4. Ảnh minh họa trong phối cảnh được thay bằng ảnh có quyền sử dụng khi xuất bản.

| Token công khai đề xuất | Màu | Áp dụng |
|---|---|---|
| public-brand-surface / public-brand-on-surface | #063C2A / #FFFFFF | Điều hướng và banner |
| public-accent-background / public-accent-text | #F5AB3D / #142219 | Nút chính trên banner |
| public-editorial-surface / public-editorial-heading | #F7F3EA / #063C2A | Khối giới thiệu và liên hệ |

Các token công khai áp dụng cho G00–G04 theo vai trò nêu trên, dùng lại tên `--public-*` trong `app/src/app/globals.css`; tài liệu này không thay đổi code. Dùng `public-brand-on-surface` cho nền trắng; `public-editorial-heading` cho chữ/icon/viền forest trên nền trắng hoặc cream; `public-accent-text` cho nội dung trên hai nền sáng. Không cần token màu mới. Màu trạng thái và nhãn nghiệp vụ dùng quy tắc chung ở mục 3 và mục 5; teal chỉ dành cho khu vực quản lý.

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
| action-primary-background / text | #0F766E / #FFFFFF | CTA chính khu vực quản lý |
| action-primary-hover / focus-ring | #115E59 / #0F766E | Hover và focus có offset trong khu vực quản lý |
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

### Tương phản công khai

Các cặp dưới đây được tính lại bằng script ngắn: đổi mỗi kênh sRGB về 0–1; với `c <= 0.04045` dùng `c / 12.92`, còn lại dùng `((c + 0.055) / 1.055) ** 2.4`; lấy `L = 0.2126R + 0.7152G + 0.0722B`, rồi `(L_sáng + 0.05) / (L_tối + 0.05)`. Làm tròn hai chữ số, tính trên màu đặc, không giảm opacity ở các state.

| Foreground | Background | Tỷ lệ | Áp dụng |
|---|---|---:|---|
| #FFFFFF | #063C2A | 12,44:1 | Chữ nav/hero, nút forest; focus trắng trên forest |
| #142219 | #F5AB3D | 8,47:1 | Chữ nút amber |
| #063C2A | #F7F3EA | 11,24:1 | Heading, icon, viền và focus forest trên cream |
| #F5AB3D | #063C2A | 6,39:1 | Gạch chân active trên nav; nền nút amber so với hero |
| #063C2A | #FFFFFF | 12,44:1 | Thương hiệu, heading, caption, icon, viền và focus trên trắng |
| #142219 | #FFFFFF | 16,50:1 | Nội dung trên trắng |
| #142219 | #F7F3EA | 14,90:1 | Nội dung trên cream |
| #F5AB3D | #FFFFFF | 1,95:1 | Chỉ trang trí, không dùng cho chữ hoặc dấu hiệu điều khiển duy nhất |
| #F5AB3D | #F7F3EA | 1,76:1 | Thanh trang trí khối giới thiệu; không truyền trạng thái |
| #0F766E | #063C2A | 2,27:1 | Không đạt; cấm đặt teal trên forest, kể cả focus ring |

Trên trắng/cream dùng focus forest; trên forest dùng focus trắng, có offset để ring nằm trên nền chứa. Nút amber chỉ dùng trên forest; nút forest và outlined dùng trên trắng/cream. Giữ màu đặc khi hover/pressed/loading/disabled, phân biệt bằng gạch dưới, viền, icon và chữ; disabled không nhận thao tác. Không dùng amber làm chữ trên nền sáng. Đường kẻ trang trí không thay cho tên section hoặc nhãn trạng thái.

Nhắm [WCAG 2.2 AA](https://www.w3.org/WAI/WCAG22/quickref/); kiểm lại opacity, ảnh nền, focus và rendered UI khi có sản phẩm. Không dùng màu đơn độc để truyền trạng thái hoặc giảm opacity làm label không đọc được.

## 4. Typography, spacing và layout

Quy tắc hai họ chữ: trang công khai G00–G04 dùng `--font-serif-editorial` (`Georgia, "Times New Roman", serif`) cho tên thương hiệu, tiêu đề hero/quảng bá, tiêu đề section và caption công trình; body, nav, button, form và bộ đếm dùng `--font-sans-base` (`system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`). Khu vực quản lý giữ toàn bộ bằng system sans stack; nếu chọn Be Vietnam Pro phải kiểm license/font metrics trước thay. Kiểm dấu tiếng Việt với font fallback khi triển khai.

Thang sans đề xuất: nội dung16/24px, section20/28px, page28/36px (mobile có thể24/32), table14/20px, caption12/18px không dùng cho quyết định quan trọng. Weight400/600/700 theo cấp; số tiền tabular và đủ độ chính xác ở màn Admin báo giá.

| Chữ serif công khai | Desktop: size/line-height | Mobile khoảng390px: size/line-height | Weight và lý do |
|---|---|---|---|
| Hero title | 48/56px | 32/40px | 700; tạo điểm nhấn như concept, cho xuống dòng và không khóa chiều cao |
| Section title | 32/40px | 24/32px | 700; thấp hơn hero, chừa chỗ cho tiêu đề dài và đường kẻ hai bên |

Các cỡ serif là đề xuất cho bố cục concept, không phải số đo từ ảnh; kiểm lại với nội dung tiếng Việt, zoom và reflow trước duyệt. Caption công trình dùng serif20/28px đề xuất ở cả hai cỡ màn hình, không dùng cỡ caption12/18px cho tên công trình.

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

### Component công khai

Các tên dưới đây là hợp đồng thiết kế đề xuất cho G00–G04, không tuyên bố đã có component. Tên token bỏ tiền tố `--` để bảng gọn. State tương tác áp dụng cho phần tử bấm được; khối tĩnh không cần hover. Mọi liên kết/nút có focus-visible theo mục 3; loading có nhãn, giữ màu và chống thao tác lặp; disabled có chữ/icon giải thích, không chỉ đổi màu.

| Component | Variant | Surface / text và chi tiết token | State | Quy tắc mobile |
|---|---|---|---|---|
| PublicHeader | Brand + liên hệ người quản lý | Nền `public-brand-on-surface`, thương hiệu serif `public-editorial-heading`, nội dung `public-accent-text`; cặp nút outlined/forest filled | Default; liên kết thương hiệu hover gạch dưới, focus-visible forest; chỉ hiện nút có đích liên hệ chính thức | Cho cụm liên hệ xuống dòng; lối vào liên hệ ngoài menu thu gọn |
| PublicNav | Desktop bar / collapsed menu | `public-brand-surface` / `public-brand-on-surface`; gạch chân active `public-accent-background` | Default trắng; hover gạch dưới chữ; active amber underline + weight + `aria-current`; focus-visible trắng; menu có expanded/collapsed và nhãn | Nút menu mở/đóng, dùng bàn phím; các mục trong menu vẫn forest/trắng; liên hệ luôn tới được |
| HeroBanner | Photo right / stacked | `public-brand-surface` / `public-brand-on-surface`; CTA amber primary; cạnh chéo phía ảnh | Default; ảnh loading/error giữ nội dung và CTA, không thay bằng số liệu giả; CTA theo state nút | Tiêu đề, mô tả, CTA trước ảnh; có thể bỏ cạnh chéo, không cắt chữ |
| SectionHeading | Centred + hai đường kẻ | Nền `public-brand-on-surface` hoặc `public-editorial-surface`; serif và đường kẻ `public-editorial-heading` | Tĩnh; đường kẻ trang trí, không giả làm control | Xuống dòng; rút ngắn/bỏ đường kẻ khi thiếu chỗ |
| ServiceItem | Xây nhà / Cải tạo / Hoàn thiện | Nền `public-brand-on-surface`; line-icon, nhãn serif và divider `public-editorial-heading` | Default; hover gạch dưới nhãn; focus-visible forest; active filter có nhãn đang chọn khi áp dụng | Ba mục xếp dọc; divider ngang, vùng bấm theo mục 4 |
| ProjectCard | Image + caption | Nền `public-brand-on-surface`; caption serif `public-editorial-heading`, mô tả `public-accent-text` | Default; hover gạch dưới caption; focus-visible forest; loading/error ảnh có mô tả thay thế, không bịa công trình | Một cột thay lưới ba cột; ảnh trước caption, cho tên nhiều dòng |
| ContactBand | Giới thiệu + liên hệ | Nền `public-editorial-surface`; heading serif `public-editorial-heading`, body `public-accent-text`, thanh trái `public-accent-background`; cặp nút outlined/forest filled | Khối tĩnh; nút theo state bên dưới; không có đích liên hệ thì không dựng nút giả | Giới thiệu trước liên hệ; nút xuống dòng nếu thiếu chỗ |
| PublicButton | Amber primary trên nền tối | Nền `public-accent-background`, chữ `public-accent-text`, nền chứa `public-brand-surface` | Default; hover gạch dưới label; pressed viền trong cùng màu chữ; focus-visible trắng có offset; loading/disabled theo quy tắc chung | Cho label xuống dòng; giữ vùng bấm, không tràn ngang |
| PublicButton | Forest filled — Mở Zalo / CTA public | Nền `public-brand-surface`, chữ `public-brand-on-surface`; nền chứa trắng/cream | Default; hover gạch dưới label; pressed viền trong cùng màu chữ; focus-visible forest có offset; loading/disabled theo quy tắc chung | Giữ label đầy đủ; xếp dọc nếu không đủ chỗ cho cặp nút |
| PublicButton | Outlined — Gọi điện / hành động phụ | Nền trắng `public-brand-on-surface` hoặc cream `public-editorial-surface`; chữ/viền `public-editorial-heading` | Default; hover/pressed chuyển sang forest filled, thêm gạch dưới label; focus-visible forest có offset; loading/disabled giữ màu default và có nhãn | Giống forest filled; không dùng icon đơn độc thay chữ Gọi điện |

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

### Appearance khi xuất hiện trên G01–G04

Các component nghiệp vụ trên trang công khai kế thừa forest/amber/cream ở mục 1 và bảng Component công khai; không kế thừa CTA/focus teal của khu vực quản lý. Nền phần nội dung trắng hoặc cream, body `public-accent-text`, heading serif `public-editorial-heading`, control dùng sans. Trạng thái lỗi/cảnh báo/thành công vẫn dùng cặp status riêng ở mục 3 và nhãn bằng chữ; không đổi ý nghĩa ba loại nhãn ở mục 5.

| Component | Appearance công khai đề xuất |
|---|---|
| GuestCommentForm | Nền trắng trong vùng cream, heading serif forest; label/input/body sans `public-accent-text`, viền và focus forest; gửi bằng forest filled, đính kèm bằng outlined; bộ đếm vẫn sans và tách ảnh/video |
| FavoriteButton | Outlined forest khi “Lưu yêu thích”, forest filled khi “Đã lưu yêu thích”; chữ và icon phân biệt state, không tô teal; loading/error giữ nội dung và target |
| VerificationResponsePanel | Nếu xuất hiện trong ngữ cảnh công khai và đúng quyền: nền cream, heading serif forest, body sans; hành động xác nhận forest filled, từ chối outlined với nhãn rõ, cảnh báo dùng status riêng. Không tự đưa panel C04 lên trang công khai hay mở quyền phản hồi |
| CommentCard | Nền trắng, viền forest, tên/heading nếu có dùng serif forest; nội dung/media caption sans `public-accent-text`; trạng thái có chữ, không tự thêm badge xác minh |
| ShowcasePostDetail | Title/section serif forest trên trắng hoặc cream, nội dung sans `public-accent-text`; gallery trước comment, control forest/outlined; amber primary chỉ khi đặt trên vùng forest |
| ContractorPublicProfile | Tên/section serif forest, nội dung sans trên trắng/cream; liên hệ dùng đúng Gọi điện outlined / Mở Zalo forest filled, yêu thích theo variant trên; không dùng teal cho thẻ hoặc CTA |

MediaQuotaCounter giữ nguyên bài10/2, comment5/1 và trạng thái theo loại file; ba loại nhãn giữ nguyên nội dung và phạm vi chứng minh. Appearance không đổi quyền, điều kiện đăng nhập, revision hoặc các điểm chưa chốt D-01–D-03.

Byte/duration/codec chưa chốt: không ghi con số giả vào upload helper. PDF nếu dùng cho bản vẽ riêng không tự trở thành loại media của post/comment.

## 8. Bản vẽ tham chiếu

![Bảng component đồng bộ](diagrams/design-system-board.png)

[Mở SVG](diagrams/design-system-board.svg). Có ba nhãn khác nghĩa, quota10/2 và5/1, favorite states và verification panel. Hình tĩnh, không phải component đã code.

`design-system-board.png` và `design-system-board.svg` là bản v0.3, chỉ thể hiện theme teal, chưa thể hiện phong cách công khai forest/amber/cream. Nội dung chữ trong tài liệu này là nguồn chuẩn cho token/component công khai cho đến khi board được vẽ lại; không lấy màu/chữ của board để ghi đè quy tắc G00–G04.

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

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest green/amber CTA/Georgia headings, quản lý teal #0F766E + neutral. Mỗi task FE kiểm WCAG AA 4.5:1 chữ thường, 3:1 chữ lớn và viền/focus UI; @axe-core/playwright trong spec đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ, screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này. Wireframes đã duyệt (UI-01, 2026-11-27), G04 nằm trong bài theo D-03. A01/C02/C04 và editor T03 đầy đủ chưa có frame riêng, so theo chữ. D-02 hoãn; thủ tục Tranh chấp xác thực đã duyệt 2026-11-27 thêm đúng nút Gỡ xác thực tại A04 với reason, event/email hai bên; nút mới so theo chữ vì chưa có trong frame A04. Đây là mức kiểm chấp thuận, chưa phải kết quả test hoặc audit thực tế.
