# UI/UX — Nhà Thầu Miền Tây

Phiên bản 0.4 · 2026-11-23 · **Đã chọn phong cách trang chủ; chi tiết bố cục và tương tác tiếp tục được hoàn thiện.**

Skill chính: [ui-ux-pro-max](../.claude/skills/ui-ux-pro-max/SKILL.md). Nguồn chuẩn: [Business Flow](business-flow.md), BF-01–BF-09 và FR-001–FR-023. Các bản vẽ trong tài liệu là bản tĩnh để duyệt. Kịch bản tương tác hiện có được mô tả trong [demo](../demo/README.md).

## 1. Đối tượng và nguyên tắc

| Nhóm | Công việc cần làm | Điều không được suy ra |
|---|---|---|
| Khách vãng lai | Xem/tìm hiểu nhà thầu, bài và trạng thái công khai; comment không login | Không ép đăng ký chỉ để xem hoặc comment |
| Khách đăng nhập | Trả lời đề nghị xác thực từng công trình, lưu/xem/bỏ yêu thích | Không được tự chọn báo giá, sửa/duyệt tiến độ hoặc nghiệm thu |
| Nhà thầu đã duyệt | Sửa hồ sơ, bài 10 ảnh/2 video, đề nghị xác thực email, tự đặt hai trạng thái bài và chia sẻ URL | Không tự duyệt account hoặc giả khách xác nhận bài mình |
| Admin | Duyệt nhà thầu; nhận báo cáo rồi ẩn bài/comment | Không thực hiện phản hồi thay khách |

Mỗi màn hình một hành động chính. Tên nhà thầu, bài, revision và nội dung cần xác nhận phải rõ. Phân biệt “Được Admin duyệt”, “Nội dung được xuất bản” và “Công trình được khách xác nhận”. Xác nhận công trình không phải nút nghiệm thu hoặc bảo lãnh chất lượng.

## 2. Information architecture

```mermaid
flowchart TB
    PUB[Trang chủ giới thiệu thương hiệu] --> LIST[Danh sách nhà thầu]
    LIST --> PROFILE[Profile nhà thầu và bài đã đăng]
    PROFILE --> POST[Bài công trình và comment]
    PUB --> PROGRESS[Trạng thái bài và cùng URL chia sẻ]
    PROFILE --> FAVORITE[Muốn lưu yêu thích]
    POST --> VERIFY[Muốn phản hồi xác thực]
    FAVORITE --> AUTH[Đăng ký hoặc đăng nhập khách]
    VERIFY --> AUTH
    AUTH --> CUSTOMER[Đúng tác vụ khách đã chọn]
    LOGIN[Đăng nhập quản lý] --> CONTRACTOR[Nhà thầu đã duyệt]
    LOGIN --> ADMIN[Admin theo quyền]
```

Desktop dùng header public; khu vực quản lý dùng sidebar. Điện thoại một cột, menu gọn, tối đa 5 mục cấp chính. Không đưa toàn bộ nghiệp vụ nội bộ vào điều hướng khách.

| Không gian | Điều hướng |
|---|---|
| Public | Nhà thầu, công trình công khai, hướng dẫn; Đăng nhập chỉ là lựa chọn |
| Customer | Yêu thích, đề nghị xác thực của tôi, tài khoản; link về trang công khai |
| Contractor | Bài công trình, hồ sơ, xác thực đã gửi và trạng thái bài; nhóm mục khi cần để không quá5 mục mobile |
| Admin | Duyệt nhà thầu, báo cáo nội dung/comment, quyền/audit theo chức trách |

Chưa có yêu cầu UI chuyển nhiều vai trò cùng tài khoản. Đăng ký khách không có lựa chọn tự cấp role nhà thầu/Admin. Màn hình contractor pending phải giải thích chưa được duyệt, không dẫn vào editor quản lý.

## 3. Inventory màn hình và route đề xuất

| ID | Màn hình/route | Mục đích và quyền |
|---|---|---|
| G00 | / | Trang chủ giới thiệu Nhà Thầu Miền Tây, có liên hệ người quản lý và đường dẫn đến nhà thầu, bài công trình công khai; không yêu cầu đăng nhập |
| G01 | /contractors | Public list, lọc địa bàn/dịch vụ, trạng thái rỗng |
| G02 | /contractors/{id} | Profile, liên hệ điện thoại/Zalo, các bài; nút yêu thích chỉ cần login khi thực hiện |
| G03 | /contractors/{id}/posts/{postId} | Title/detail, gallery bài, video, comment và form khách5 ảnh/1 video |
| G04 | Cùng /contractors/{id}/posts/{postId}, vùng trạng thái/chia sẻ | Định nghĩa lại theo D-03: ai cũng xem Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực, copy URL bài; **đã duyệt (UI-01, 2026-11-27)**; không timeline/Project hoặc URL public thứ hai |
| C01 | /sign-in, /sign-up, /forgot-password | Customer auth khi khách chọn verify/favorite; cho password manager và paste |
| C02 | /customer/favorites | Danh sách riêng, bỏ lưu, quay lại profile; contractor bị ẩn hiện không khả dụng |
| C03 | /customer/verifications | Đề nghị của mình, trạng thái, công trình và nhà thầu |
| C04 | /customer/verifications/{id} | Email đã xác minh trùng email mời, đúng revision, link một lần/14 ngày; accept/decline/withdraw và lịch sử |
| C05 | /customer/account | Thông tin, bảo mật/phiên; không cấp quyền quản trị/thi công |
| T01 | /contractor/profile | Sửa thông tin mình, preview public, trạng thái Admin approval |
| T02 | /contractor/posts | Bài mình, trạng thái xuất bản tách D-03; contractor chỉ đặt hai trạng thái đầu, share URL bài |
| T03 | /contractor/posts/new, /contractor/posts/{id}/edit | Title/detail, quota 10/2, browser resize/poster, hai trạng thái contractor; sửa bài verified trả Đã xong chưa xác thực |
| T04 | /contractor/posts/{id}/verification-requests | Một email cho bài đã xong; resend vô hiệu link cũ; chỉ đổi email trước xác thực; reverify cùng khách |
| T05 | /contractor/opportunities, /contractor/quotations/{id} | Hoãn D-02; không triển khai hoặc mở navigation trong đợt này |
| T06 | /contractor/projects/{id} (route cũ không triển khai) | Bỏ luồng Project/tiến độ riêng theo D-03; điều khiển trạng thái bài nằm T02/T03 |
| A01 | /admin/contractors | Duyệt/từ chối/đình chỉ và trạng thái kích hoạt tài khoản |
| A02 | /admin/posts, /admin/comments | Báo cáo có reason Tranh chấp xác thực; mở A04 chi tiết, ẩn/hiện lại nội dung như cũ; thủ tục gỡ đã duyệt 2026-11-27, không pre-approval |
| A03 | /admin/requests/{id} (hoãn) | Hoãn D-02 2026-11-27, ngoài đợt; A03 không có khung riêng, vẫn hoãn; năm wireframe hiện hành **đã duyệt (UI-01, 2026-11-27)** |
| A04 | Chi tiết báo cáo thuộc A02, không route riêng | Tranh chấp xác thực đã duyệt 2026-11-27: thêm Gỡ xác thực với reason bắt buộc; trạng thái về Đã xong chưa xác thực, event/email hai bên; không xác thực thay khách. Nút mới chưa có trong A04 frame đã duyệt, so theo chữ UI/UX + Design System |
| A05 | /admin/audit, /admin/access | Quyền và lịch sử; không ghi lời xác nhận thay khách |

Route là đề xuất, chưa tạo file/code. Các trạng thái đăng nhập không thay đổi quyền public. G04 dùng chính URL G03, không thêm route /progress hoặc quyền đọc Project. T05/T06/A03 hoãn hoặc ngoài scope; A04 là chi tiết báo cáo thuộc A02, không Project riêng.

## 4. Luồng công khai — BF-03 và BF-04

Khách mở danh sách → profile nhà thầu → bài công trình → xem ảnh/video/comment → nhập comment → đính kèm ảnh0/5 và video0/1 → gửi. Không có bước login bắt buộc trong luồng này.

Gallery bài tối đa 10 ảnh/2 video, tách khỏi media của bình luận. Video click-to-play, có controls/poster, không autoplay. Form comment không mặc định bắt email/điện thoại/OTP; tên hiển thị tùy chọn theo policy. Bài/comment hợp lệ hiển thị ngay; chỉ file còn processing chưa hiện như usable. Có nút báo cáo; Admin ẩn sau report, không hàng chờ duyệt trước.

Bấm thêm ảnh thứ6 hoặc video thứ2 trong một comment cần thông báo giới hạn, vẫn giữ text/media hợp lệ. Khi gửi lần mới, bộ đếm riêng được reset; rate limit khác với quota mỗi lần. Retry cùng lần gửi không tạo trùng; khi nhận lỗi giữ nội dung để sửa/bỏ file.

## 5. Login có ngữ cảnh — BF-08 và BF-09

```mermaid
flowchart LR
    A[Khách chọn xác thực hoặc yêu thích] --> B{Đã đăng nhập đúng vai trò?}
    B -->|Chưa| C[Đăng ký hoặc đăng nhập khách]
    C --> D[Quay lại đúng công trình hoặc nhà thầu]
    B -->|Rồi| D
    D --> E[Hoàn tất đúng thao tác đã chọn]
```

Giữ target an toàn qua auth; chỉ quay lại route nội bộ được phép, không nhận URL redirect bất kỳ. Không tự xác nhận chỉ vì login xong. Yêu thích và xác thực không tự chạy cùng nhau. Hủy auth cho phép tiếp tục xem công khai.

Tài khoản khách đã có dùng lại cho nhiều công trình; không buộc đăng ký lại theo mỗi lời mời. Sai role không được lách sang chức năng nhà thầu/khách đặc quyền chỉ vì có cookie.

## 6. Xác thực công trình — BF-08

Contractor chọn bài đã đánh dấu xong → nhập một email khách → gửi link xác thực riêng (một lần, 14 ngày) → customer login/email verified trùng email mời → xem đúng bài/revision → accept hoặc decline; đã accept có thể withdraw. Mỗi bài đúng một verifier, public chỉ username; không hiển thị email/token trong URL chia sẻ hoặc tên thay bằng email.

T04 cho resend làm link cũ hết hiệu lực, chỉ đổi email trước xác thực. Đã xác thực không thêm người; khi contractor sửa bài verified, bài về Đã xong chưa xác thực và chính khách đó reverify. C04 phân biệt link hết hạn, đã dùng, bị void bởi resend, sai email/chưa verify email; không tự accept sau login. Khách nhận sai email không thấy dữ liệu invite riêng. Hủy auth vẫn tiếp tục xem bài public.

C03/C04 hiển thị lịch sử invite/decline/withdraw/reverify theo quyền. Nhãn Đã xác thực chỉ khi response hiện hành đúng revision; pending/declined/withdrawn không dùng nhãn verified. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA.

## 7. Yêu thích nhà thầu — BF-09

Tại profile có “Lưu yêu thích” / “Đã lưu yêu thích”. Khách chưa login đi qua C01 rồi về đúng contractor, hoàn tất thao tác lưu chủ động. Khách đã login có thể lưu, xem C02 và bỏ lưu. Một contractor chỉ xuất hiện một lần cho mỗi customer; thao tác lặp không nhân đôi.

Danh sách mặc định riêng. Customer A không xem/sửa danh sách B. Mục không còn public hiện “Không còn khả dụng”, không lộ hồ sơ bị ẩn. Không dùng yêu thích làm số thuê thầu, rating hoặc bằng chứng đã làm việc.

## 8. Nhà thầu đăng bài và Admin approval — BF-01, BF-02, BF-07

Admin duyệt nhà thầu trước cấp quyền login. Cách nhận hồ sơ, bổ sung và kích hoạt cần hoàn thiện chi tiết, không ép nhà thầu chưa duyệt phải login để bổ sung. Chặn pending/suspended ở server, không chỉ ẩn nút.

Editor T03: Title/detail → ảnh0/10, video0/2 → xem lại → lưu/gửi, nội dung hợp lệ hiện ngay. Không bắt tải đủ media. Thể hiện browser-processing/uploading/validating/usable/rejected từng file, giữ văn bản khi lỗi. Ảnh/video trên bài là tư liệu nhà thầu, không đồng nhất media comment hoặc file bản vẽ riêng.

T04 hiển thị đề nghị và kết quả theo từng bài/revision. Nhà thầu không tự-confirm hoặc sửa phản hồi khách. Khi lưu sửa bài đã xác thực, hạ trạng thái về Đã xong chưa xác thực và hiển thị thông báo cùng khách xác thực lại; không đợi một lần publish để giữ nhãn verified sai nội dung. Chỉ public username hiện hành.

Admin phân biệt duyệt contractor account, moderation nội dung và Tranh chấp xác thực đã duyệt 2026-11-27 với đúng một quyền mới Gỡ xác thực. Không đặt một nút “Duyệt tất cả” cho ba nghiệp vụ đó.

## 9. Trạng thái bài và chia sẻ — D-03; D-02 hoãn

T02/T03 chỉ có hai lựa chọn contractor: Đang hoàn thiện và Đã xong chưa xác thực. Đã xác thực là read-only do customer D-01 tạo, contractor không tự chọn. Trạng thái khác publication/Admin approval và ai cũng xem được khi bài public.

G04 định nghĩa lại là vùng trạng thái và chia sẻ trên cùng URL G03; bố cục **đã duyệt (UI-01, 2026-11-27)**. Nút copy/share chỉ dùng URL bài công khai, khác link token email xác thực. Link cũ của bài ẩn trả không khả dụng; không tạo timeline/filter trạng thái vì chưa có yêu cầu trong nguồn. Có thể hiện status trên thẻ bài đã có, không biến status thành thống kê contractor.

D-02 hoãn nhu cầu/quote/award, P08/A03 ngoài scope; A03 không có khung riêng, vẫn hoãn; năm wireframe hiện hành **đã duyệt (UI-01, 2026-11-27)**. T05/T06 và Project/tiến độ riêng không triển khai; A04 là trạng thái chi tiết báo cáo trong A02. Customer không accept quote, sửa mốc hoặc nghiệm thu.

MEDIA-01: browser resize 1920px webp/jpg khoảng 80%, bỏ EXIF/GPS; mp4 H.264 ≤30 giây/≤25 MB và browser poster. Hiển thị quota byte/account, warning 80%/block100%, lỗi giữ draft; không upload original sai chuẩn để chờ server transcode.

## 10. Wireframe hiện hành

![Wireframe đồng bộ Business Flow](diagrams/ui-wireframes.png)

[Mở SVG](diagrams/ui-wireframes.svg). Gồm public post/comment, editor nhà thầu 10/2, customer verification/favorites và Admin. Dữ liệu là ví dụ; nút trong ảnh không tương tác. Không dùng wireframe v0.1 có màn khách chọn báo giá.

Bản vẽ cập nhật 2026-11-27 theo D-01/D-03 đã chốt; đã duyệt (UI-01, 2026-11-27).

- [G03, G04 — bài công trình, trạng thái và chia sẻ](diagrams/ui-wireframes-post-status.png) · [SVG](diagrams/ui-wireframes-post-status.svg)
- [G01, G02 theo phong cách công khai](diagrams/ui-wireframes-public.png) · [SVG](diagrams/ui-wireframes-public.svg)
- [C01, C03, C05, T01, T02, T04](diagrams/ui-wireframes-customer-contractor.png) · [SVG](diagrams/ui-wireframes-customer-contractor.svg)
- [A02, A04, A05](diagrams/ui-wireframes-admin.png) · [SVG](diagrams/ui-wireframes-admin.svg)

### Trang chủ giới thiệu thương hiệu (G00)

Phối cảnh dưới đây là tham chiếu chính cho phong cách trang chủ và các trang công khai. Màu, chữ và cách dùng ảnh được mô tả trong [Design System](design-system.md#1-nguyên-tắc-và-theme).

Trang `/` là màn hình đầu tiên khi khách vào website. Header hiển thị thương hiệu **Nhà Thầu Miền Tây** và cụm liên hệ người quản lý. Thanh điều hướng công khai gồm Trang chủ, Nhà thầu, Dịch vụ, Công trình và Liên hệ. Trên điện thoại, thu gọn điều hướng vào menu và giữ lối vào phần liên hệ ở đầu trang. Logo và ảnh công trình trong bản phối cảnh là minh họa.

- **Banner đầu trang.** Tiêu đề chính theo đặc tả SEO bên dưới, mô tả ngắn và nút **Khám phá nhà thầu** dẫn đến `/contractors`. Máy tính đặt ảnh bên phải. Điện thoại đặt ảnh dưới nút.
- **Về Nhà Thầu Miền Tây và liên hệ người quản lý.** Sau phần công trình đã chia sẻ, một đoạn tóm tắt giới thiệu nơi xem hồ sơ nhà thầu và công trình tại Đồng bằng sông Cửu Long. Khách cần hỏi về dịch vụ hoặc cách tìm nhà thầu có thể bấm **Gọi điện** hoặc **Mở Zalo** để liên hệ người quản lý website. Mỗi nút chỉ hiển thị khi có số điện thoại công khai hoặc link Zalo chính thức tương ứng. Bản vẽ minh họa vị trí cả hai nút; thông tin liên hệ chính thức chưa được cung cấp.
- **Tìm theo dịch vụ.** Các ô Xây nhà, Cải tạo và Hoàn thiện dẫn tới danh sách nhà thầu với bộ lọc tương ứng. Tên nhóm là nội dung mẫu để duyệt.
- **Công trình đã chia sẻ.** Mỗi thẻ mở một bài công trình đã xuất bản. Hình và tên công trình trong bản vẽ là dữ liệu minh họa. Trên điện thoại, các thẻ xếp dọc.

![Phối cảnh trang chủ Nhà Thầu Miền Tây trên máy tính](diagrams/brand-homepage-concept.png)

[Bản phác bố cục trước đó trên máy tính và điện thoại](diagrams/brand-homepage.png).

#### Nội dung tìm kiếm và SEO trang chủ

| Thành phần | Đề xuất |
|---|---|
| Tiêu đề trang (`title`) | Tìm nhà thầu xây dựng tại Miền Tây · Nhà Thầu Miền Tây |
| Mô tả (`meta description`) | Tìm nhà thầu xây dựng tại Đồng bằng sông Cửu Long. Xem hồ sơ, dịch vụ xây nhà, cải tạo, hoàn thiện và công trình đã chia sẻ theo khu vực. |
| Tiêu đề chính (`H1`) | Tìm nhà thầu xây dựng tại Miền Tây |
| Giới thiệu dưới banner | Nhà Thầu Miền Tây giới thiệu nhà thầu xây dựng tại Đồng bằng sông Cửu Long. Bạn có thể tìm theo khu vực và dịch vụ, xem hồ sơ cùng công trình đã chia sẻ, rồi liên hệ nhà thầu qua điện thoại hoặc Zalo. |
| Đề mục (`H2`) | Về Nhà Thầu Miền Tây, Tìm nhà thầu theo dịch vụ, Tìm nhà thầu theo khu vực, Công trình đã chia sẻ. Mục khu vực xuất hiện khi có hồ sơ công khai và đường dẫn tương ứng. |

Khi triển khai, trang chủ `/` trả về HTML công khai có tiêu đề, phần giới thiệu và các liên kết `<a href>` tới danh sách, hồ sơ và bài công trình đã xuất bản. Nhãn liên kết mô tả đích đến. Dùng URL chính thức của `/` làm canonical và đưa các URL công khai đủ điều kiện vào sitemap. Sau khi xuất bản, kiểm tra URL trang chủ bằng Google Search Console. [Hướng dẫn SEO của Google](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)

Bản vẽ phía trên minh họa bố cục; bảng này là nội dung đề xuất cho bản triển khai.

## 11. Trạng thái chung và accessibility

| Tình huống | Cách xử lý |
|---|---|
| Loading/rỗng | Skeleton đúng bố cục hoặc nội dung rỗng thật, không giả số xác nhận/yêu thích |
| Input/media sai | Error summary + inline error; giữ input; mô tả loại/giới hạn rõ |
| Offline/timeout | Không báo đã gửi/lưu trước server xác nhận; retry có giới hạn, giữ ngữ cảnh |
| 401/403/404 | Phân biệt cần login với không có quyền; không lộ dữ liệu tài khoản khác |
| 409 | Dữ liệu/revision đã đổi; hiển thị bản cũ an toàn và yêu cầu tải đúng bản mới |
| 429 | Thông báo tạm chờ/thử lại theo chính sách, không coi thiếu login là lý do nếu quota guest bị chặn |

Responsive đề xuất:360–767px một cột; 768–1023px thu gọn; từ 1024px sidebar khoảng 240px và nội dung tối đa 1280px. Test reflow320px/zoom, keyboard, focus không bị sticky UI che, form label luôn hiện, password manager/paste không bị chặn, video controls và caption/transcript phù hợp. Mục tiêu [WCAG 2.2 AA](https://www.w3.org/WAI/WCAG22/quickref/), chưa là kết quả audit.

## 12. Áp dụng skill và điểm còn mở

Giữ hướng flat/directory đã chọn trong lượt đầu. Truy vấn bổ sung `authentication return context` trả hướng accessible authentication (hữu ích) cùng kết quả z-index không liên quan (bỏ); `confirmation informed consent` trả phản hồi thành công và confirmation dialog. Luồng return đúng target, eligibility và revision là quyết định thiết kế của dự án, không gán cho kết quả skill. Chưa nghiên cứu người dùng thật.

D-01/D-03/TECH-01/MEDIA-01 đã chốt 2026-11-27; D-02 hoãn. DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; chỉ D-02 còn hoãn; UI-01 đã duyệt 2026-11-27 cho năm wireframe, gồm G04 trạng thái/share URL. A03 vẫn hoãn, không có khung riêng; A01/C02/C04 và editor T03 đầy đủ so theo chữ UI/UX + Design System. Không suy ra quyết định mới từ PNG cũ; chưa có bằng chứng triển khai/QA các màn này.

## Tranh chấp xác thực đã duyệt 2026-11-27 — tương tác bổ sung

G03 Báo cáo → reason Tranh chấp xác thực → Admin A02/A04 xem báo cáo/liên hệ hai bên ngoài app → nhập lý do → Gỡ xác thực. Sau server xác nhận: bài Đã xong chưa xác thực, badge/username verified gỡ, audit và email contractor/verifier được queue; contractor có thể mời email khác hoặc cùng khách. Admin không có nút Xác thực thay khách. Không màn mới/chat/SLA. Nút Gỡ xác thực chưa nằm trong A04 PNG đã duyệt: so theo chữ và liệt kê khác biệt trong Browser QA, không sửa hình hoặc mở lại UI-01.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest green/amber CTA/Georgia headings, quản lý teal #0F766E + neutral. Mỗi task FE kiểm WCAG AA 4.5:1 chữ thường, 3:1 chữ lớn và viền/focus UI; @axe-core/playwright trong spec đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ, screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.
