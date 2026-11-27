# UI/UX — Nhà Thầu Miền Tây

Phiên bản 0.4 · 2026-11-23 · **Đã chọn phong cách trang chủ; chi tiết bố cục và tương tác tiếp tục được hoàn thiện.**

Skill chính: [ui-ux-pro-max](../.claude/skills/ui-ux-pro-max/SKILL.md). Nguồn chuẩn: [Business Flow](business-flow.md), BF-01–BF-09 và FR-001–FR-023. Các bản vẽ trong tài liệu là bản tĩnh để duyệt. Kịch bản tương tác hiện có được mô tả trong [demo](../demo/README.md).

## 1. Đối tượng và nguyên tắc

| Nhóm | Công việc cần làm | Điều không được suy ra |
|---|---|---|
| Khách vãng lai | Xem/tìm hiểu nhà thầu, bài và tiến độ công khai; comment không login | Không ép đăng ký chỉ để xem hoặc comment |
| Khách đăng nhập | Trả lời đề nghị xác thực từng công trình, lưu/xem/bỏ yêu thích | Không được tự chọn báo giá, sửa/duyệt tiến độ hoặc nghiệm thu |
| Nhà thầu đã duyệt | Sửa hồ sơ, bài 10 ảnh/2 video, đề nghị xác thực, nhận việc/báo giá/tiến độ | Không tự duyệt account hoặc giả khách xác nhận bài mình |
| Admin | Duyệt nhà thầu, nội dung và quản lý nhu cầu/báo giá/tiến độ nội bộ | Không thực hiện phản hồi thay khách |

Mỗi màn hình một hành động chính. Tên nhà thầu, bài, revision và nội dung cần xác nhận phải rõ. Phân biệt “Được Admin duyệt”, “Nội dung được xuất bản” và “Công trình được khách xác nhận”. Xác nhận công trình không phải nút nghiệm thu hoặc bảo lãnh chất lượng.

## 2. Information architecture

```mermaid
flowchart TB
    PUB[Trang chủ giới thiệu thương hiệu] --> LIST[Danh sách nhà thầu]
    LIST --> PROFILE[Profile nhà thầu và bài đã đăng]
    PROFILE --> POST[Bài công trình và comment]
    PUB --> PROGRESS[Tiến độ được phép hiển thị]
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
| Contractor | Bài công trình, hồ sơ, xác thực đã gửi, nhu cầu/báo giá, tiến độ; nhóm mục khi cần để không quá5 mục mobile |
| Admin | Duyệt nhà thầu, nội dung/comment, nhu cầu/báo giá, thi công, quyền/audit theo chức trách |

Chưa có yêu cầu UI chuyển nhiều vai trò cùng tài khoản. Đăng ký khách không có lựa chọn tự cấp role nhà thầu/Admin. Màn hình contractor pending phải giải thích chưa được duyệt, không dẫn vào editor quản lý.

## 3. Inventory màn hình và route đề xuất

| ID | Màn hình/route | Mục đích và quyền |
|---|---|---|
| G00 | / | Trang chủ giới thiệu Nhà Thầu Miền Tây, có liên hệ người quản lý và đường dẫn đến nhà thầu, bài công trình công khai; không yêu cầu đăng nhập |
| G01 | /contractors | Public list, lọc địa bàn/dịch vụ, trạng thái rỗng |
| G02 | /contractors/{id} | Profile, liên hệ điện thoại/Zalo, các bài; nút yêu thích chỉ cần login khi thực hiện |
| G03 | /contractors/{id}/posts/{postId} | Title/detail, gallery bài, video, comment và form khách5 ảnh/1 video |
| G04 | /progress/{publicId} | Chỉ tiến độ được phép xuất bản theo D-03, không giá/private file |
| C01 | /sign-in, /sign-up, /forgot-password | Customer auth khi khách chọn verify/favorite; cho password manager và paste |
| C02 | /customer/favorites | Danh sách riêng, bỏ lưu, quay lại profile; contractor bị ẩn hiện không khả dụng |
| C03 | /customer/verifications | Đề nghị của mình, trạng thái, công trình và nhà thầu |
| C04 | /customer/verifications/{id} | Đúng người nhận và revision; xác nhận/từ chối, xem lịch sử không sửa đè |
| C05 | /customer/account | Thông tin, bảo mật/phiên; không cấp quyền quản trị/thi công |
| T01 | /contractor/profile | Sửa thông tin mình, preview public, trạng thái Admin approval |
| T02 | /contractor/posts | Danh sách bài của mình, nháp/xuất bản/ẩn và số xác nhận hợp lệ theo bài |
| T03 | /contractor/posts/new, /contractor/posts/{id}/edit | Title/detail; ảnh0/10, video0/2, lưu nháp/xem lại/gửi |
| T04 | /contractor/posts/{id}/verification-requests | Chọn revision và gửi đề nghị theo điều kiện D-01; không có tự-confirm |
| T05 | /contractor/opportunities, /contractor/quotations/{id} | Nhu cầu được phân phối, soạn/gửi báo giá có phiên bản |
| T06 | /contractor/projects/{id} | Cập nhật tiến độ công việc được giao, đề nghị hoàn thành cho Admin xử lý |
| A01 | /admin/contractors | Duyệt/từ chối/đình chỉ và trạng thái kích hoạt tài khoản |
| A02 | /admin/posts, /admin/comments | Kiểm duyệt theo policy D-01; ảnh/video có trạng thái xử lý |
| A03 | /admin/requests/{id} | Ghi nhu cầu, phân phối, xem báo giá và ghi nhận kết quả ngoài website theo D-02 |
| A04 | /admin/projects/{id} | Giám sát nội bộ, xuất bản phần tiến độ theo D-03 |
| A05 | /admin/audit, /admin/access | Quyền và lịch sử; không ghi lời xác nhận thay khách |

Route là đề xuất, chưa tạo file/code. Các trạng thái đăng nhập không thay đổi quyền public. Nếu chưa có policy D-03, không mở toàn bộ project để thay thế màn hình G04.

## 4. Luồng công khai — BF-03 và BF-04

Khách mở danh sách → profile nhà thầu → bài công trình → xem ảnh/video/comment → nhập comment → đính kèm ảnh0/5 và video0/1 → gửi. Không có bước login bắt buộc trong luồng này.

Gallery bài tối đa 10 ảnh/2 video, tách khỏi media của bình luận. Video click-to-play, có controls/poster, không autoplay. Form comment không mặc định bắt email/điện thoại/OTP; tên hiển thị tùy chọn theo policy. Gửi xong có trạng thái đã tiếp nhận/chờ duyệt nếu policy áp dụng; không báo đã công khai khi còn đang xử lý.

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

Nhà thầu chọn bài và revision → đề nghị đúng khách theo D-01 → khách mở → login nếu cần → xem tên nhà thầu, ngôi nhà, nội dung/revision được yêu cầu → chủ động xác nhận hoặc từ chối → nhận kết quả của đúng công trình.

Màn hình C04 phải có: nhận diện công trình, nhà thầu, nội dung đang xác nhận, revision/ngày, trạng thái lời mời và hai lựa chọn rõ. Đề xuất câu xác nhận được trình bày trước quyết định, chưa dùng một checkbox mơ hồ “Tôi đồng ý mọi điều khoản”. Nội dung chứng minh quan hệ, cách mời/gán người nhận và công khai tên khách chờ D-01.

| Tình huống | Phản hồi UX |
|---|---|
| Chờ phản hồi | “Đang chờ khách phản hồi”, không gắn nhãn đã xác nhận |
| Confirmed hợp lệ | “Công trình được khách xác nhận”, chỉ đúng revision; không nói toàn nhà thầu được bảo lãnh |
| Declined | “Khách không xác nhận”, cách công khai chi tiết theo policy |
| Expired/revoked | Không hiện nút trả lời; hướng dẫn liên hệ/gửi đề nghị mới |
| Bài đã xuất bản revision mới | Hiện revision yêu cầu cũ và cảnh báo cần đề nghị mới; không giữ nhãn xác nhận hiện hành cho nội dung khác |
| Không đúng khách hoặc chưa đáp ứng D-01 | Không nhận phản hồi; không dùng login làm bằng chứng chủ nhà |

Có xác nhận của một bài không làm các bài khác nhận badge. Không dùng nút xác nhận này để đánh dấu tiến độ hoàn thành hoặc chấp nhận báo giá.

## 7. Yêu thích nhà thầu — BF-09

Tại profile có “Lưu yêu thích” / “Đã lưu yêu thích”. Khách chưa login đi qua C01 rồi về đúng contractor, hoàn tất thao tác lưu chủ động. Khách đã login có thể lưu, xem C02 và bỏ lưu. Một contractor chỉ xuất hiện một lần cho mỗi customer; thao tác lặp không nhân đôi.

Danh sách mặc định riêng. Customer A không xem/sửa danh sách B. Mục không còn public hiện “Không còn khả dụng”, không lộ hồ sơ bị ẩn. Không dùng yêu thích làm số thuê thầu, rating hoặc bằng chứng đã làm việc.

## 8. Nhà thầu đăng bài và Admin approval — BF-01, BF-02, BF-07

Admin duyệt nhà thầu trước cấp quyền login. Cách nhận hồ sơ, bổ sung và kích hoạt cần hoàn thiện chi tiết, không ép nhà thầu chưa duyệt phải login để bổ sung. Chặn pending/suspended ở server, không chỉ ẩn nút.

Editor T03: Title/detail → ảnh0/10, video0/2 → xem lại → lưu/gửi theo policy. Không bắt tải đủ media. Thể hiện uploading/scanning/usable/rejected từng file, giữ văn bản khi lỗi. Ảnh/video trên bài là tư liệu nhà thầu, không đồng nhất media comment hoặc file bản vẽ riêng.

T04 hiển thị đề nghị và kết quả theo từng bài/revision. Nhà thầu không chọn mình làm khách tự xác nhận hoặc sửa câu trả lời khách. Sửa nháp không đổi revision đang public; khi xuất bản nội dung mới, thông báo về hiệu lực xác nhận cũ theo System Design.

Admin phân biệt duyệt contractor account, moderation nội dung và xử lý tranh chấp xác thực. Không đặt một nút “Duyệt tất cả” cho ba nghiệp vụ đó.

## 9. Nhu cầu/báo giá/tiến độ — BF-05 và BF-06

Giữ luồng nội bộ Admin tiếp nhận → nhà thầu được giao → gửi báo giá → Admin ghi nhận quyết định đã trao đổi bên ngoài (D-02). Quote comparison nếu cần thuộc Admin, không đặt trong khu vực Customer.

Contractor cập nhật tiến độ công việc mình nhận; Admin quản lý và xuất bản projection theo D-03. Khách chỉ xem phần được phép hiển thị, không có nút đăng nhu cầu/chọn quote/sửa mốc/nghiệm thu. Customer có account hoặc đã xác thực bài cũng không có thêm các nút này.

Trong public progress không hiện giá, địa chỉ riêng hoặc liên kết private file. Liên hệ qua điện thoại/Zalo không tự ghi nhận cuộc gọi/hợp đồng đã thành công.

## 10. Wireframe hiện hành

![Wireframe đồng bộ Business Flow](diagrams/ui-wireframes.png)

[Mở SVG](diagrams/ui-wireframes.svg). Gồm public post/comment, editor nhà thầu 10/2, customer verification/favorites và Admin. Dữ liệu là ví dụ; nút trong ảnh không tương tác. Không dùng wireframe v0.1 có màn khách chọn báo giá.

Bản vẽ bổ sung (2026-11-27, đề xuất chờ duyệt, nút trong ảnh không tương tác; khung D-01–D-03 là placeholder):

- [G01, G02 theo phong cách công khai](diagrams/ui-wireframes-public.png) · [SVG](diagrams/ui-wireframes-public.svg)
- [C01, C03, C05, T01, T02, T04, T05, T06](diagrams/ui-wireframes-customer-contractor.png) · [SVG](diagrams/ui-wireframes-customer-contractor.svg)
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

D-01 cần nội dung/điều kiện xác nhận và moderation; D-02 chi tiết vận hành nội bộ; D-03 cách xuất bản/tìm tiến độ. Byte/duration video và brand còn chờ lựa chọn. UI đã đồng bộ phạm vi, không tự kết luận mọi chi tiết đó được duyệt hoặc có code.
