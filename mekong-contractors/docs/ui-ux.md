# UI/UX — Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20 · **Đồng bộ nghiệp vụ đã chốt; bố cục và giải pháp tương tác để duyệt**.

Skill chính: [ui-ux-pro-max](../.claude/skills/ui-ux-pro-max/SKILL.md). Nguồn chuẩn: [Business Flow](business-flow.md), BF-01–BF-09 và FR-001–FR-023. Wireframe tĩnh, chưa có trang web hoặc prototype tương tác.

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
    PUB[Website công khai] --> LIST[Danh sách nhà thầu]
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
