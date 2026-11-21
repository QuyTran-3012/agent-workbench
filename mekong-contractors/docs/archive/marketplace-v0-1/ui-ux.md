# UI/UX — Nhà Thầu Miền Tây

> Bản lưu v0.1, đã được thay bằng [hồ sơ hiện hành](../../README.md). Không dùng bản này làm phân quyền hoặc scope triển khai mới.

Phiên bản 0.1 · 2026-11-20 · **Luồng và wireframe để duyệt, chưa phải giao diện đã lập trình**.

Skill chính: [ui-ux-pro-max](../../../.claude/skills/ui-ux-pro-max/SKILL.md). Đầu vào theo thứ tự: [Software Architecture](software-architecture.md) → [System Design](system-design.md). Component và màu chính thức của bản đề xuất được tổng hợp sau trong [Design System](design-system.md).

## 1. Đối tượng và công việc cần hoàn thành

| Nhóm | Công việc chính | Trở ngại cần thiết kế xử lý |
|---|---|---|
| Chủ nhà | Đăng đúng nhu cầu, hiểu báo giá, chọn được nhà thầu, biết tiến độ | Không rành thuật ngữ, form dài, khó phân biệt phạm vi báo giá |
| Nhà thầu | Thấy cơ hội phù hợp, phản hồi, báo giá, cập nhật việc | Dùng điện thoại ngoài hiện trường, mạng không ổn định, ít thời gian nhập liệu |
| Admin | Biết hồ sơ nào cần xử lý và lý do, điều phối, giải quyết khiếu nại | Quá nhiều dữ liệu, dễ duyệt nhầm, khó truy lịch sử |

Không gán tuổi, thu nhập hoặc hành vi nghiên cứu người dùng khi chưa phỏng vấn. Các bối cảnh trên là giả thuyết thiết kế cần kiểm qua pilot.

Nguyên tắc: mỗi màn hình một hành động chính; thông tin thật trước số liệu trang trí; không làm chủ nhà tưởng đã ký hợp đồng hoặc thanh toán khi chọn báo giá; không tạo cảm giác “đã xác minh” đồng nghĩa bảo đảm chất lượng.

## 2. Information architecture và điều hướng

```mermaid
flowchart TB
    PUB[Website công khai] --> SEARCH[Tìm nhà thầu và hồ sơ công khai]
    PUB --> AUTH[Đăng ký / đăng nhập / khôi phục]
    AUTH --> CU[Không gian khách hàng]
    AUTH --> CO[Không gian nhà thầu]
    AUTH --> AD[Admin theo quyền]
    CU --> R[Nhu cầu và báo giá]
    CU --> P[Công trình và đánh giá]
    CO --> O[Cơ hội được mời]
    CO --> CP[Công trình thi công]
    CO --> PR[Hồ sơ và xác minh]
    AD --> V[Hàng đợi duyệt]
    AD --> MATCH[Điều phối nhu cầu]
    AD --> CASE[Khiếu nại và lịch sử]
```

| Không gian | Điều hướng chính | Hành động nổi bật |
|---|---|---|
| Công khai | Tìm nhà thầu, Cách hoạt động, Đăng nhập | Đăng nhu cầu |
| Khách hàng | Nhu cầu, Nhà thầu, Công trình, Thông báo, Tài khoản | Đăng nhu cầu |
| Nhà thầu | Cơ hội, Công trình, Hồ sơ, Thông báo, Tài khoản | Hoàn thiện hồ sơ hoặc xử lý cơ hội |
| Admin | Tổng quan, Duyệt hồ sơ, Nhu cầu/điều phối, Công trình, Khiếu nại; quyền/audit theo role | Xử lý hồ sơ đang xem |

Máy tính có sidebar theo không gian; điện thoại có tối đa 5 mục điều hướng và nội dung một cột. Admin điện thoại dùng menu drawer và hàng đợi dạng card; ưu tiên tác vụ chính, không nhồi toàn bộ bảng nhiều cột.

Nếu một tài khoản có hai vai trò theo P-06, cho chọn không gian bằng bộ chuyển có nhãn; không cần đăng xuất. Không hiển thị mục Admin cho người không có quyền, và truy cập trực tiếp URL vẫn phải bị server chặn.

## 3. Inventory màn hình

Tên route là đề xuất tiếng Anh để phát triển sau, chưa tạo route/code.

| ID | Màn hình/route đề xuất | Thông tin và hành động chính |
|---|---|---|
| G01 | /contractors | Tìm theo địa bàn/dịch vụ, số kết quả, bộ lọc, danh sách phân trang |
| G02 | /contractors/{id} | Hồ sơ đã duyệt, dịch vụ, vùng phục vụ, portfolio, đánh giá có nguồn, contact theo visibility |
| G03 | /sign-in, /sign-up, /forgot-password | Form có label, giải thích email xác minh và khôi phục |
| C01 | /customer/requests | Nháp, chờ duyệt, đang kết nối, đã chọn; CTA đăng nhu cầu |
| C02 | /customer/requests/new | Form bốn bước và lưu nháp |
| C03 | /customer/requests/{id} | Tóm tắt, trạng thái, lý do bổ sung, báo giá, lịch sử |
| C04 | /customer/requests/{id}/quotations | So sánh báo giá đã gửi và còn hiệu lực; mở đầy đủ điều khoản |
| C05 | /customer/projects/{id} | Nhà thầu đã chọn, mốc, ảnh tiến độ, đề nghị hoàn thành |
| C06 | /customer/projects/{id}/review | Điểm và nhận xét sau hoàn thành; một review theo P-05 |
| T01 | /contractor/profile | Hồ sơ nháp, tài liệu xác minh, preview phần công khai, gửi duyệt |
| T02 | /contractor/opportunities | Lời mời của mình, loại việc, địa bàn, thời hạn và trạng thái |
| T03 | /contractor/opportunities/{id} | Thông tin được cấp quyền, nhận/từ chối; yêu cầu chủ nhà cho liên hệ theo P-02 |
| T04 | /contractor/quotations/{id}/edit | Dòng hạng mục, tổng tính tự động, phạm vi/loại trừ, hiệu lực và preview |
| T05 | /contractor/projects/{id} | Mốc thi công, ảnh, ghi chú; gửi đề nghị hoàn thành |
| S01 | /notifications | Thông báo theo người nhận; mở tài nguyên kiểm quyền lại |
| S02 | /account | Thông tin, mật khẩu, phiên, yêu cầu xóa và chuyển không gian |
| S03 | /complaints/new và /complaints/{id} | Mô tả, bằng chứng, mục tiêu nhu cầu/công trình, trạng thái xử lý |
| A01 | /admin | Việc chờ xử lý, tuổi hồ sơ, nhu cầu thiếu phản hồi; số liệu có định nghĩa |
| A02 | /admin/verifications/{id} | Checklist, tài liệu riêng tư, lý do và quyết định duyệt/bổ sung/từ chối |
| A03 | /admin/requests/{id} | Duyệt nhu cầu, lịch sử, chọn nhà thầu phù hợp và mời |
| A04 | /admin/complaints/{id} | Người phụ trách, bằng chứng, lịch sử, kết luận có lý do |
| A05 | /admin/users, /admin/audit | Khóa tài khoản và audit; cấp quyền chỉ System Admin |

Đây là mẫu màn hình theo tác vụ, không phải cam kết số lượng màn hình để báo giá. Danh sách và chi tiết có thể dùng chung template nhưng phải nghiệm thu hành vi.

## 4. Luồng 1 — Đăng nhu cầu đến nhận báo giá

```mermaid
flowchart LR
    A[Danh sách nhu cầu] --> B[Loại việc và địa bàn]
    B --> C[Mô tả, quy mô, ngân sách]
    C --> D[Ảnh và bản vẽ]
    D --> E[Xem lại và lựa chọn chia sẻ liên hệ]
    E --> F[Gửi duyệt]
    F --> G{Kết quả Admin}
    G -->|Bổ sung| B
    G -->|Duyệt| H[Đang kết nối]
    H --> I[Báo giá đã gửi]
```

- Cho xem nhà thầu trước đăng nhập; tạo nhu cầu cần tài khoản. Khi bị yêu cầu đăng nhập, giữ đường quay lại an toàn; không đặt PII trong URL.
- Bước 1: loại công việc và địa bàn bằng danh mục hiện hành. Không hardcode cấp huyện; label theo dữ liệu danh mục. Chọn địa bàn phục vụ trước, địa chỉ chính xác thuộc dữ liệu riêng.
- Bước 2: mô tả và quy mô nếu biết; ngân sách là dự kiến, có lựa chọn “Chưa xác định”. Không buộc người dùng biết đơn giá hoặc thuật ngữ kỹ thuật.
- Bước 3: upload là tùy chọn theo nhu cầu; hiện định dạng, giới hạn, tiến trình và trạng thái “Đang kiểm tra”. Cho xóa/thử lại từng file; không coi upload thành công là file đã được duyệt.
- Bước 4: xem lại; giải thích ai có thể xem dữ liệu và contact. Checkbox đồng ý chia sẻ không được chọn sẵn (P-02). Không bật chia sẻ bằng điều khoản ẩn.
- Lưu nháp phía server là đề xuất; hiển thị “Đang lưu / Đã lưu lúc … / Chưa lưu được”. Chưa triển khai offline sync hoặc cam kết giữ file khi người dùng xóa dữ liệu trình duyệt.
- Sau gửi: hiển thị trạng thái chờ duyệt và việc người dùng có thể làm tiếp. Không đặt thời gian phản hồi đảm bảo khi chưa có cam kết vận hành.

## 5. Luồng 2 — Nhà thầu và báo giá

Hồ sơ → gửi xác minh → được duyệt → nhận lời mời → xem thông tin được cấp → nhận hoặc từ chối → liên hệ/khảo sát ngoài website → soạn báo giá → xem lại → gửi.

Nhà thầu bị đình chỉ phải thấy lý do và đường hỗ trợ, không hiện CTA nhận việc. Lời mời hết hạn hiện lịch sử nhưng không cho gửi báo giá mới. Nhà thầu không nhìn thấy giá của đối thủ.

Form báo giá: tên hạng mục, đơn vị, khối lượng, đơn giá; tổng server tính; hiệu lực, thời gian dự kiến, bao gồm/không bao gồm và ghi chú. Có thông báo “Đây là báo giá, không phải hợp đồng hoặc yêu cầu thanh toán”. Trước gửi hiển thị tổng và nội dung đóng băng. Sau gửi, nút “Tạo phiên bản mới” thay “Sửa báo giá đã gửi”.

## 6. Luồng 3 — So sánh và lựa chọn nhà thầu

```mermaid
flowchart LR
    L[Báo giá của nhu cầu] --> C[So sánh cùng tiêu chí]
    C --> D[Xem đầy đủ báo giá và phiên bản]
    D --> E[Xác nhận lựa chọn]
    E --> V{Server kiểm hiệu lực và phiên bản}
    V -->|Hợp lệ| P[Công trình chờ khởi công]
    V -->|Đã đổi/hết hạn| R[Thông báo xung đột và tải bản mới]
    R --> C
```

Desktop so sánh tối đa ba báo giá cùng lúc theo tổng, phạm vi, hiệu lực, thời gian và thuế được khai báo. Điện thoại dùng các card có cùng thứ tự trường; không ép bảng rộng khiến phải kéo ngang toàn trang.

Không tự gắn “tốt nhất” hoặc xếp mặc định chỉ theo rẻ nhất. Khi dữ liệu không cùng phạm vi, nhắc “Hai báo giá có phạm vi khác nhau, cần xem chi tiết”. Không giả định tổng thấp hơn nghĩa là tiết kiệm cho cùng công việc.

Dialog chọn nhà thầu nêu tên, tổng báo giá, số phiên bản, hiệu lực và hệ quả tạo công trình; CTA “Xác nhận chọn nhà thầu”. Nêu rõ hai bên tự thỏa thuận/ký kết/thanh toán bên ngoài. Không có CTA “Thanh toán”, “Ký ngay” hoặc lưu hợp đồng.

Nếu báo giá đã thay đổi trong lúc mở màn hình: giữ màn hình hiện tại có nhãn bản cũ, khóa xác nhận và tải dữ liệu mới. Nếu server đã chọn trước đó, dẫn về công trình hiện có thay vì cho bấm lại tạo mới.

## 7. Luồng 4 — Tiến độ, hoàn thành và khiếu nại

Nhà thầu tạo/cập nhật mốc → thêm ảnh và ghi chú → chủ nhà theo dõi → nhà thầu đề nghị hoàn thành → chủ nhà xác nhận hoặc yêu cầu tiếp tục → hoàn thành → đánh giá.

Tiến độ thể hiện mốc và ngày, không tự suy ra phần trăm từ số ảnh. Có thể hiển thị “3/5 mốc được xác nhận” nếu định nghĩa mốc đã chốt; không gọi đó là tỷ lệ khối lượng thi công.

Nút “Báo vấn đề” hiện theo quyền trong chi tiết nhu cầu/công trình, không trộn vào nút xóa. Khiếu nại có người tiếp nhận/trạng thái và lịch sử; website không tự phân xử trách nhiệm kỹ thuật bằng thuật toán.

## 8. Luồng Admin

Hàng đợi theo loại và tuổi hồ sơ → mở chi tiết → xem checklist/tài liệu/lịch sử → chọn duyệt/bổ sung/từ chối → nhập lý do khi cần → xác nhận → ghi audit.

Đặt nút “Yêu cầu bổ sung” và “Từ chối” khác nhau; không dùng một màu đỏ cho mọi trường hợp. Không bulk approve tài liệu nhạy cảm trong MVP. Admin không đọc được tất cả giấy tờ chỉ vì có quyền xem dashboard.

Điều phối nhu cầu: lọc nhà thầu theo địa bàn/dịch vụ/trạng thái; hiển thị người đã mời, không mời trùng; xem phản hồi và lời mời hết hạn. Nếu chưa có nhà thầu phù hợp, ghi nhận cần xử lý thủ công; không dựng danh sách giả.

## 9. Wireframe để duyệt

![Bản vẽ màn hình mẫu](diagrams/ui-wireframes.png)

[Mở bản vector](diagrams/ui-wireframes.svg). Ba màn hình minh họa: form nhu cầu trên điện thoại, so sánh báo giá trên máy tính, hàng đợi duyệt Admin. Tên và số tiền là dữ liệu minh họa, không phải nhà thầu hoặc báo giá thật. Bản vẽ tĩnh không có hành vi gửi form.

Wireframe công trình:

```text
Tên công trình                       [Báo vấn đề]
Nhà thầu đã chọn · Chờ khởi công / Đang thi công
Thông tin liên hệ theo quyền          [Gọi] [Zalo]
-------------------------------------------------
Mốc 1 · Nội dung · ngày dự kiến · trạng thái
  Cập nhật gần nhất + ảnh + người đăng
Mốc 2 · Nội dung · ngày dự kiến · trạng thái
-------------------------------------------------
Nhà thầu: [Thêm cập nhật] [Đề nghị hoàn thành]
Chủ nhà:  [Xác nhận hoàn thành] khi đủ điều kiện
```

## 10. Trạng thái giao diện và nội dung

| Tình huống | Phản hồi giao diện |
|---|---|
| Loading | Skeleton đúng bố cục, giữ vị trí, không giả số báo giá |
| Chưa có nhu cầu | “Bạn chưa đăng nhu cầu xây dựng” + CTA đăng nhu cầu |
| Chưa có báo giá | “Chưa có báo giá được gửi” + trạng thái đang kết nối; không tự hứa giờ có báo giá |
| Không có kết quả tìm kiếm | Giữ bộ lọc, cho xóa lọc; không thay bằng danh sách quảng cáo không liên quan |
| Sai trường | Lỗi cạnh trường và tóm tắt đầu form có link; giữ input đã nhập |
| Mất mạng | Banner và retry; chỉ nói đã lưu khi server xác nhận; khóa thao tác chọn thầu khi offline |
| 409 xung đột | Giải thích dữ liệu đã đổi, giữ phần nháp và đề nghị tải phiên bản mới |
| 403/404 | Thông báo an toàn, không lộ thông tin người sở hữu tài nguyên |
| File bị chặn | “File chưa sử dụng được” + lý do an toàn và nút thay file |
| Lỗi hệ thống | Thông báo ngắn, retry khi phù hợp, mã tham chiếu; không lộ stack trace |

## 11. Responsive và accessibility

| Kích thước thiết kế | Hành vi |
|---|---|
| 360–767 CSS px | Một cột, form theo bước, card thay bảng, điều hướng tối đa 5 mục |
| 768–1023 CSS px | Nội dung chính + vùng phụ khi đủ chỗ; bộ lọc thu gọn |
| Từ 1024 CSS px | Sidebar khoảng 240px; nội dung tối đa 1280px; so sánh theo cột |

Các mốc là lựa chọn thiết kế, không gắn cứng theo loại thiết bị. Kiểm thêm reflow tại 320 CSS px và zoom để tránh cắt nội dung.

Mục tiêu WCAG 2.2 AA: label luôn hiện, keyboard/focus rõ, thứ tự đọc hợp lý, lỗi gắn trường, trạng thái không truyền bằng màu đơn độc. Thiết kế nút chính cao 44px trở lên để dễ chạm; đây là lựa chọn sản phẩm, không tuyên bố 44px là ngưỡng bắt buộc AA. Focus không bị sticky header/footer che; dialog giữ focus và trả về nút mở. [W3C quick reference](https://www.w3.org/WAI/WCAG22/quickref/).

## 12. Cách áp dụng skill và kiểm chứng sau này

Đã chạy truy vấn `home services marketplace accessible --design-system`; kết quả Flat Design phù hợp về tính rõ ràng nhưng gợi ý hero/logo carousel không phù hợp khu vực nghiệp vụ. Truy vấn thu hẹp `service directory forms --domain product` cho Directory/Listing Site, phù hợp bộ lọc/danh sách nhưng không đưa bản đồ vào phạm vi. Giữ hướng flat và thông tin kiểm chứng, bỏ phần landing page và chọn palette ở bước Design System.

Truy vấn `error summary validation --domain ux` xác nhận tóm tắt lỗi có focus/link cùng inline error; `focus not obscured --domain ux` phân biệt yêu cầu minimum AA và enhanced AAA. Không coi kết quả tìm skill là đã có usability test.

Sau khi có prototype/implementation: mời người đại diện ba nhóm thực hiện đăng nhu cầu, tìm nhà thầu, gửi/chọn báo giá, cập nhật tiến độ và duyệt hồ sơ. Ghi completion, lỗi và chỗ cần trợ giúp. Chưa tổ chức test người dùng trong lượt này.

## 13. Mục anh cần duyệt

Điều hướng theo ba không gian; form nhu cầu bốn bước; cách hiển thị liên hệ P-02; so sánh báo giá theo phạm vi; xác nhận chọn thầu và hoàn thành; độ chi tiết của Admin. Wireframe là bản đầu để góp ý, không tự coi màu và bố cục đã được khách hàng phê duyệt.
