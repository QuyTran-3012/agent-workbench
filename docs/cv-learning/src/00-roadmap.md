# Lộ trình tổng

Lộ trình đi qua sáu nhóm kỹ năng trong CV. Ba tuần đầu dành cho sáu kỹ năng mới, từ thiết kế giao diện đến đo hiệu năng tải trang. Các tuần sau dùng một dự án danh mục để ôn kỹ năng đã dùng và chuẩn bị cho buổi phỏng vấn thử cuối lộ trình.

## Tổng quan skill

Bảng dưới mô tả từng kỹ năng và một việc cụ thể có thể dùng để ôn.

**Frontend**

| Tên | Là gì | Giải quyết việc gì | Ví dụ |
| --- | --- | --- | --- |
| TypeScript | Đây là JavaScript có hệ thống kiểu. | Kiểm tra cách dùng dữ liệu trước khi chạy. | Dùng kiểu riêng cho trạng thái đang tải, lỗi và có dữ liệu. |
| JavaScript | Đây là ngôn ngữ lập trình của trình duyệt. | Xử lý tương tác và công việc bất đồng bộ. | Dùng `AbortController` để hủy yêu cầu tìm kiếm cũ. |
| React | Đây là thư viện dựng giao diện theo component, tức đơn vị giao diện tái sử dụng. | Cập nhật giao diện theo dữ liệu đầu vào và trạng thái. | Tính danh sách đã lọc khi bộ lọc đổi. |
| Next.js | Đây là framework xây ứng dụng React. | Tổ chức tuyến đường, lấy dữ liệu và dựng trang trên máy chủ hoặc trình duyệt. | Đọc đơn hàng trên máy chủ để dựng trang chi tiết. |
| Vue 3 | Đây là framework giao diện có hệ phản ứng theo dữ liệu. | Đồng bộ giao diện với giá trị thay đổi. | Dùng `computed` để tính tổng giỏ hàng. |
| Vuex | Đây là thư viện quản lý trạng thái chung của Vue. | Phối hợp dữ liệu giữa các màn hình. | Đọc số món trong giỏ từ cả trang sản phẩm và thanh điều hướng. |
| Vuetify | Đây là thư viện component cho Vue. | Dùng chung quy ước về giao diện và tương tác. | Dùng bảng có phân trang từ máy chủ cho danh sách đơn. |
| Angular | Đây là framework xây ứng dụng web. | Tổ chức giao diện, dịch vụ và các tuyến đường trong một ứng dụng. | Dùng signal, tức giá trị mà Angular theo dõi, để cập nhật bộ lọc trên màn hình. |
| HTML | Đây là ngôn ngữ đánh dấu nội dung web. | Mô tả cấu trúc và ngữ nghĩa để trình duyệt hiểu giao diện. | Gắn `label` vào ô nhập email trong form đăng ký. |
| CSS/SCSS | CSS định kiểu giao diện, còn SCSS là cú pháp Sass biên dịch sang CSS. | Điều khiển bố cục và dùng chung quy tắc giao diện. | Dùng CSS Grid để bảng thẻ tự đổi số cột theo chiều rộng. |
| React Server Components (mới) | Đây là các component React chạy trên máy chủ khi dựng kết quả. | Đọc dữ liệu gần nguồn và giảm mã gửi đến trình duyệt. | Dựng danh sách sách trên máy chủ và để nút lưu chạy ở trình duyệt. |
| Redux Toolkit (mới) | Đây là bộ công cụ chuẩn để viết logic Redux. | Tổ chức cách đọc và cập nhật trạng thái dùng chung. | Giữ bộ lọc đơn hàng đồng bộ giữa thanh lọc và bảng. |

**Engineering Practices**

| Tên | Là gì | Giải quyết việc gì | Ví dụ |
| --- | --- | --- | --- |
| Frontend Architecture | Đây là cách tổ chức module và chiều phụ thuộc của frontend. | Giữ thay đổi trong một phạm vi dễ kiểm tra. | Đặt logic thanh toán trong module thanh toán, dùng thư viện chung cho nút bấm. |
| Component-based Design | Đây là cách thiết kế giao diện từ các phần có trách nhiệm rõ. | Tái sử dụng hành vi và giảm phụ thuộc giữa các phần. | Tách bộ phân trang để nhận số trang và phát sự kiện khi người dùng đổi trang. |
| Design Patterns | Đây là các mẫu giải quyết vấn đề thiết kế lặp lại. | Giữ ổn định cách gọi khi cách thực hiện cần thay đổi. | Dùng Adapter, tức lớp chuyển đổi, để hai thư viện biểu đồ nhận cùng dữ liệu nghiệp vụ. |
| Monorepo (pnpm workspaces) | Đây là cách đặt nhiều package trong một kho Git và quản lý chúng bằng pnpm. | Khai báo phụ thuộc nội bộ và phối hợp thay đổi giữa các package. | Cập nhật thư viện UI và ứng dụng dùng thư viện trong cùng một pull request. |
| amCharts 5 | Đây là thư viện JavaScript để dựng biểu đồ tương tác. | Trình bày dữ liệu nhiều chuỗi, mốc thời gian hoặc thang đo. | Vẽ doanh thu theo tháng với hai chuỗi dữ liệu. |
| ApexCharts | Đây là thư viện biểu đồ JavaScript. | Hiển thị và cập nhật biểu đồ trong giao diện. | Đổi dữ liệu của biểu đồ cột khi người dùng chọn quý khác. |
| E2E Testing | Đây là kiểm thử một hành trình hoàn chỉnh qua nhiều lớp ứng dụng. | Phát hiện lỗi ở điểm giao giữa giao diện, dịch vụ và dữ liệu. | Tạo đơn rồi tải lại trang để kiểm tra đơn vẫn xuất hiện. |
| Code Review | Đây là thực hành đánh giá thay đổi mã trước khi tích hợp. | Phát hiện lỗi và làm rõ quyết định thiết kế. | Yêu cầu bài kiểm thử cho đường dẫn bộ lọc cũ trước khi duyệt. |
| Storybook (mới) | Đây là công cụ dựng và tài liệu hóa component theo từng trạng thái. | Cho phép kiểm tra component độc lập với ứng dụng. | Viết một story, tức tình huống dựng mẫu, cho hộp thoại báo lỗi. |
| Design Tokens (mới) | Đây là các giá trị thiết kế có tên dùng chung. | Giữ màu sắc, chữ và khoảng cách nhất quán giữa các giao diện. | Dùng `color.text.error` cho thông báo lỗi ở chế độ sáng và tối. |
| Lighthouse (mới) | Đây là công cụ kiểm tra chất lượng trang web tự động. | Tìm vấn đề về tải trang hoặc khả năng tiếp cận trong điều kiện đo. | So điểm và chỉ số tải của cùng trang trước và sau khi tối ưu ảnh. |
| Code Splitting (mới) | Đây là kỹ thuật tách mã thành các phần tải riêng. | Giảm lượng JavaScript cần tải ban đầu. | Chỉ tải thư viện biểu đồ khi người dùng mở báo cáo. |

**Ways of Working**

| Tên | Là gì | Giải quyết việc gì | Ví dụ |
| --- | --- | --- | --- |
| Agile/Scrum | Agile là tập nguyên tắc, còn Scrum là khung làm việc theo chu kỳ ngắn. | Giúp nhóm kiểm tra kết quả và điều chỉnh theo phản hồi. | Đổi phạm vi bộ lọc để giữ mục tiêu của Sprint, tức chu kỳ làm việc. |
| Estimation | Đây là thực hành dự báo quy mô hoặc công sức. | Giúp nhóm chọn phạm vi và lên kế hoạch với giả định rõ. | Ước lượng bộ lọc theo khoảng ngày công và ghi phần chờ API riêng. |
| Technical Feasibility Analysis | Đây là cách kiểm chứng một phương án có đáp ứng yêu cầu kỹ thuật. | Giảm rủi ro trước khi chọn cách triển khai. | Đo thử tìm sách trên dữ liệu giả trước khi chọn giải pháp lưu chỉ mục. |
| Mentoring | Đây là thực hành hướng dẫn đồng nghiệp phát triển năng lực. | Giúp người học tiến tới tự xử lý một nhóm công việc. | Cùng đọc một lỗi mẫu rồi để người học tự sửa lỗi tương tự. |

**Backend & Data**

| Tên | Là gì | Giải quyết việc gì | Ví dụ |
| --- | --- | --- | --- |
| Node.js | Đây là môi trường chạy JavaScript ngoài trình duyệt. | Xử lý yêu cầu web và công việc đọc ghi dữ liệu. | Gửi tệp CSV theo từng phần thay vì đọc hết vào bộ nhớ. |
| NestJS | Đây là framework Node.js để xây backend theo module. | Tách điểm nhận yêu cầu, logic nghiệp vụ và lớp dữ liệu. | Để controller nhận yêu cầu tạo đơn và service áp dụng quy tắc đặt hàng. |
| REST APIs | Đây là API tổ chức tương tác quanh tài nguyên, thường dùng HTTP. | Cung cấp hợp đồng nhất quán để các hệ thống đọc và thay đổi tài nguyên. | Dùng `GET /orders/123` để đọc một đơn hàng. |
| PostgreSQL | Đây là hệ quản trị cơ sở dữ liệu quan hệ. | Lưu dữ liệu có ràng buộc và cập nhật nhất quán bằng giao dịch. | Lưu đơn hàng và các dòng chi tiết trong cùng một giao dịch. |
| Elasticsearch | Đây là công cụ tìm kiếm và phân tích dữ liệu theo chỉ mục. | Tìm văn bản và tổng hợp trên tập dữ liệu đã lập chỉ mục. | Tìm sản phẩm theo tên rồi đếm kết quả theo danh mục. |
| OpenSearch | Đây là bộ công cụ mã nguồn mở cho tìm kiếm và phân tích. | Xây truy vấn văn bản và lọc theo thuộc tính. | Tìm sách theo tiêu đề và lọc theo năm xuất bản. |

**AI-assisted Development**

| Tên | Là gì | Giải quyết việc gì | Ví dụ |
| --- | --- | --- | --- |
| Claude Code | Đây là trợ lý lập trình của Anthropic có thể thao tác trong kho mã. | Hỗ trợ đọc, sửa và kiểm chứng thay đổi trong phạm vi được cấp quyền. | Giao sửa một lỗi bộ lọc và đối chiếu diff, tức phần mã đã đổi. |
| Codex | Đây là trợ lý lập trình của OpenAI có thể làm việc với mã nguồn và công cụ. | Hỗ trợ thực hiện thay đổi và thu bằng chứng kiểm tra. | Giao sửa một bài kiểm thử rồi xem lại lệnh và kết quả. |
| Agent Skills | Đây là các gói hướng dẫn mà agent có thể nạp khi cần. | Tái sử dụng quy trình với đầu vào và đầu ra rõ ràng. | Đóng gói các bước kiểm tra một tài liệu trước khi bàn giao. |
| Multi-agent Workflows | Đây là cách phối hợp nhiều agent trên các phần việc. | Xử lý công việc độc lập song song và hợp nhất kết quả. | Giao hai màn hình độc lập cho hai agent rồi kiểm tra điểm dùng chung. |

**Testing & DevOps**

| Tên | Là gì | Giải quyết việc gì | Ví dụ |
| --- | --- | --- | --- |
| Playwright | Đây là công cụ điều khiển và kiểm thử qua trình duyệt. | Tái hiện thao tác người dùng và xác nhận kết quả giao diện. | Mở danh mục, dùng bàn phím chọn bộ lọc rồi kiểm tra bảng. |
| Jest | Đây là framework kiểm thử cho JavaScript và TypeScript. | Kiểm tra logic và cô lập phụ thuộc trong bài test. | Kiểm tra hàm tính phí giao hàng ở ngưỡng miễn phí. |
| Docker | Đây là bộ công cụ đóng gói và chạy ứng dụng trong container, tức môi trường tiến trình cô lập. | Dựng lại cùng môi trường trên máy và khi kiểm tra tự động. | Chạy app cùng PostgreSQL bằng Docker Compose. |
| Git | Đây là hệ quản lý phiên bản phân tán. | Theo dõi lịch sử, hợp nhất thay đổi và khôi phục phiên bản. | Dùng `git bisect` để tìm commit đầu tiên gây lỗi. |
| CI/CD | Đây là thực hành tích hợp và phân phối hoặc triển khai thay đổi bằng quy trình tự động. | Lặp lại các bước kiểm tra, đóng gói và phát hành. | Chạy test tự động trước khi đưa bản đã đóng gói lên môi trường thử. |
| SonarQube | Đây là nền tảng phân tích tĩnh, tức đọc mã mà không chạy ứng dụng. | Theo dõi vấn đề chất lượng và áp dụng điều kiện tích hợp. | Chặn thay đổi có độ bao phủ kiểm thử trên phần mã mới dưới ngưỡng của nhóm. |

## Cách dùng tài liệu

Với kỹ năng đánh dấu `(mới)`, đọc theo thứ tự trong từng mục, làm bài trên dự án thử rồi tự trả lời ba câu hỏi trước khi xem gợi ý. Với kỹ năng đã dùng, bắt đầu bằng một quyết định hoặc lỗi từng gặp, tự giải thích cơ chế và đánh đổi rồi đọc phần còn thiếu. Dùng dữ liệu giả và ghi đầu ra hoặc câu hỏi còn vướng vào bảng theo dõi.

## Thứ tự học

**Tuần 1 — Giao diện dùng chung**

Mục tiêu là tách quyết định thiết kế khỏi từng component và kiểm tra từng trạng thái riêng. Học Design Tokens và Storybook. Ôn xen kẽ CSS/SCSS, TypeScript và Component-based Design.

- [ ] Khai báo token cho màu nền, khoảng cách và màu chữ. Tách giá trị thô khỏi tên theo mục đích sử dụng.
- [ ] Nối token vào component và đổi giữa hai theme, tức hai bộ giá trị giao diện, bằng cùng một tập tên token.
- [ ] Viết story cho trạng thái đang chờ, lỗi và hoàn tất. Thử thứ tự focus, tức thứ tự nhận tương tác khi di chuyển bằng bàn phím.

Bài thực hành là form đăng ký nhận bản tin có hai theme và story cho từng trạng thái.

**Tuần 2 — Ranh giới server, client và trạng thái**

Mục tiêu là chọn nơi đọc dữ liệu, nơi dựng giao diện và nơi đặt trạng thái tương tác. Học React Server Components và Redux Toolkit. Ôn xen kẽ React, Next.js và TypeScript.

- [ ] Dựng trang Next.js có React Server Component đọc dữ liệu giả và Client Component xử lý nút bấm trong trình duyệt.
- [ ] Tạo một slice, tức phần trạng thái và logic cập nhật của một tính năng, bằng Redux Toolkit. Đặt bộ lọc dùng chung trong store, tức kho trạng thái, và giữ nội dung đang gõ trong component.
- [ ] Lần theo dữ liệu qua ranh giới máy chủ và trình duyệt. Kiểm tra một thay đổi bộ lọc dùng chung có giữ được nội dung đang gõ.

Bài thực hành là trang danh mục có danh sách do máy chủ dựng và bộ lọc dùng chung giữa thanh công cụ và bảng.

**Tuần 3 — Đo tải trang và chia code**

Mục tiêu là dùng số đo để giải thích tác động của việc tải mã theo nhu cầu. Học Lighthouse và Code Splitting. Ôn xen kẽ JavaScript, Next.js và amCharts 5 hoặc ApexCharts.

- [ ] Chạy Lighthouse nhiều lần trên bản dựng phát hành với cùng điều kiện và lưu số đo ban đầu.
- [ ] Tách biểu đồ phụ theo tuyến đường hoặc thao tác mở. Kiểm tra thời điểm trình duyệt tải chunk, tức phần JavaScript được tách.
- [ ] Đo lại thời gian mở trang và mở biểu đồ khi bộ nhớ đệm chưa có dữ liệu. Ghi chỉ số cải thiện và thao tác phải chờ thêm.

Bài thực hành là trang danh mục mở biểu đồ theo yêu cầu, kèm báo cáo số đo trước và sau.

**Tuần 4 — Ôn Frontend**

Mục tiêu là giải thích hành vi giao diện qua cơ chế dựng trang, vòng đời trạng thái và các chuẩn web.

- [ ] So cách React, Vue 3 và Angular cập nhật một bộ lọc. Với React trong Next.js, chỉ ra phần nào dựng trên máy chủ và phần nào phản ứng với người dùng.
- [ ] Dùng TypeScript để diễn đạt trạng thái tải và lỗi. Lần theo JavaScript khi hai yêu cầu tìm kiếm hoàn tất ngược thứ tự.
- [ ] Đối chiếu trạng thái riêng với dữ liệu chung trong Vuex. Kiểm tra HTML và CSS/SCSS khi đặt bộ lọc vào bảng Vuetify và dùng bàn phím.

Bài thực hành là màn hình kết quả tìm kiếm có bảng, bộ lọc và ghi chú về cách tái hiện lỗi dữ liệu cũ ở từng framework.

**Tuần 5 — Ôn Engineering Practices**

Mục tiêu là giải thích ranh giới của một tính năng qua thiết kế, kiểm thử và review.

- [ ] Vẽ chiều phụ thuộc của app và package UI trong Monorepo (pnpm workspaces). Nêu hợp đồng component và chọn một Design Pattern khi tích hợp biểu đồ.
- [ ] Đối chiếu cách cập nhật và hủy biểu đồ amCharts 5 và ApexCharts sau khi người dùng đổi trang.
- [ ] Chọn một hành trình E2E, đặt các biến thể quy tắc ở tầng thấp hơn và viết ghi chú Code Review có bước xác minh.

Bài thực hành là dashboard danh mục có biểu đồ, kịch bản E2E và một pull request thử, tức yêu cầu tích hợp thay đổi.

**Tuần 6 — Ôn Ways of Working**

Mục tiêu là chuẩn bị bốn câu chuyện phỏng vấn có bối cảnh, quyết định và kết quả có thể giải thích.

- [ ] Chuẩn bị câu chuyện Agile/Scrum về một lần đổi phạm vi để giữ mục tiêu Sprint.
- [ ] Chuẩn bị câu chuyện Estimation về khoảng dự báo và điều làm nhóm phải cập nhật dự báo.
- [ ] Chuẩn bị câu chuyện Technical Feasibility Analysis về cách kiểm chứng giả định trước khi chọn phương án.
- [ ] Chuẩn bị câu chuyện Mentoring có mục tiêu và bằng chứng người học tự làm được việc.

Bài thực hành là buổi phỏng vấn thử cho dự án danh mục. Dùng một story có tiêu chí chấp nhận, bảng ước lượng, ghi chú khả thi và kế hoạch 1:1 để minh họa từng quyết định.

**Tuần 7 — Ôn Backend & Data**

Mục tiêu là lần theo yêu cầu từ HTTP đến kho dữ liệu và giải thích cách hệ thống xử lý lỗi.

- [ ] Lần theo một yêu cầu qua Node.js và NestJS. Ghi mã trạng thái và hợp đồng dữ liệu của REST API khi thành công và khi lỗi.
- [ ] Đọc kế hoạch truy vấn PostgreSQL và giải thích cách giao dịch giữ dữ liệu nhất quán khi ghi thất bại.
- [ ] So Elasticsearch và OpenSearch trên cùng truy vấn mẫu. Mô tả cách cập nhật lại chỉ mục sau khi hệ thống tìm kiếm bỏ lỡ một thay đổi.

Bài thực hành là API tra sách có phân trang, kho PostgreSQL và một bản thử đồng bộ sang công cụ tìm kiếm.

**Tuần 8 — Ôn AI-assisted Development**

Mục tiêu là xác định quyền, đầu ra và bằng chứng cần xem khi giao việc cho agent.

- [ ] Dùng Claude Code và Codex trên hai lượt sửa cùng một lỗi thử. So phần diff và bằng chứng kiểm tra cả hai tạo ra.
- [ ] Viết một Agent Skill cho một quy trình lặp lại và xem agent áp dụng đúng phạm vi đến đâu.
- [ ] Chia hai việc độc lập thành một Multi-agent Workflow. Ghi điểm bàn giao, tệp được phép sửa và phép kiểm sau hợp nhất.

Bài thực hành là một lượt xử lý lỗi danh mục trên kho mã thử với nhật ký quyết định và ghi chú review.

**Tuần 9 — Ôn Testing & DevOps**

Mục tiêu là lần theo một thay đổi từ Git đến bản phát hành và xác định bước phát hiện lỗi.

- [ ] Dùng Jest cho quy tắc lọc và Playwright cho một hành trình qua trình duyệt.
- [ ] Dựng app và PostgreSQL bằng Docker. Kiểm tra cách dữ liệu được giữ khi tạo lại container và cách đọc log khi app mất kết nối.
- [ ] Vẽ các bước CI/CD từ thay đổi Git đến phát hành. Đặt kiểm tra SonarQube vào bước phù hợp và nêu bằng chứng cần giữ khi một bước lỗi.

Bài thực hành là một lượt phát hành thử cho dự án danh mục, kèm một lần kiểm tra thất bại có chủ đích và cách lần dấu để sửa.

**Tuần 10 — Tổng ôn phỏng vấn**

Mục tiêu là trình bày một quyết định ở mức senior, từ vấn đề đến đánh đổi và cách xác minh.

- [ ] Trình bày trong ba phút một quyết định frontend, một quyết định backend hoặc dữ liệu và một quyết định phát hành.
- [ ] Trả lời câu hỏi đào sâu về một lỗi đã gặp, cách khoanh vùng và lý do chọn phương án xử lý.
- [ ] Kể lại một tình huống Ways of Working và một tình huống review thay đổi do agent tạo. Chỉ rõ vai trò của mình và kết quả quan sát được.
- [ ] Ghi những câu chưa trả lời được vào bảng theo dõi và dùng ví dụ thử để kiểm lại.

Bài thực hành là buổi phỏng vấn thử về dự án danh mục. Dùng sơ đồ module, kết quả kiểm thử và ghi chú quyết định làm bằng chứng.

## Ôn lại skill đã dùng

| Nhóm | Bài ôn ở mức senior |
| --- | --- |
| Frontend | Giải thích một lỗi trạng thái trong React, Vue 3 hoặc Angular và cách quan sát điểm dựng lại. Dùng TypeScript, JavaScript, HTML và CSS/SCSS để sửa một trường hợp lỗi. Đối chiếu đường dữ liệu qua Next.js với trạng thái Vuex và bảng Vuetify. |
| Engineering Practices | Vẽ chiều phụ thuộc của Frontend Architecture và pnpm workspaces. Giải thích thiết kế component và mẫu thiết kế cho một biểu đồ amCharts 5 hoặc ApexCharts, rồi đề xuất kịch bản E2E và góp ý Code Review theo rủi ro. |
| Ways of Working | Kể một lần giữ mục tiêu Sprint, một lần cập nhật ước lượng, một lần kiểm chứng phương án và một lần đồng nghiệp tự hoàn thành việc sau mentoring. Nêu lựa chọn và bằng chứng trong từng câu chuyện. |
| Backend & Data | Lần theo một yêu cầu Node.js/NestJS qua hợp đồng REST, giao dịch PostgreSQL và bước đồng bộ chỉ mục. Dùng cùng bộ truy vấn để giải thích khi nào chọn Elasticsearch hoặc OpenSearch. |
| AI-assisted Development | Đối chiếu Claude Code và Codex theo quyền, thay đổi và bằng chứng. Giải thích khi nào đưa một quy trình vào Agent Skills và khi nào Multi-agent Workflows đáng chi phí bàn giao. |
| Testing & DevOps | Chọn lỗi nào nên bắt bằng Jest hoặc Playwright. Tái hiện lỗi trong Docker, lần lịch sử qua Git và chỉ ra điều kiện CI/CD hoặc SonarQube phát hiện lỗi trước khi phát hành. |

## Bảng theo dõi

| Skill | Nhóm | Mới hay đã dùng | Trạng thái | Ghi chú |
| --- | --- | --- | --- | --- |
| TypeScript | Frontend | Đã dùng | | |
| JavaScript | Frontend | Đã dùng | | |
| React | Frontend | Đã dùng | | |
| Next.js | Frontend | Đã dùng | | |
| Vue 3 | Frontend | Đã dùng | | |
| Vuex | Frontend | Đã dùng | | |
| Vuetify | Frontend | Đã dùng | | |
| Angular | Frontend | Đã dùng | | |
| HTML | Frontend | Đã dùng | | |
| CSS/SCSS | Frontend | Đã dùng | | |
| React Server Components | Frontend | Mới | | |
| Redux Toolkit | Frontend | Mới | | |
| Frontend Architecture | Engineering Practices | Đã dùng | | |
| Component-based Design | Engineering Practices | Đã dùng | | |
| Design Patterns | Engineering Practices | Đã dùng | | |
| Monorepo (pnpm workspaces) | Engineering Practices | Đã dùng | | |
| amCharts 5 | Engineering Practices | Đã dùng | | |
| ApexCharts | Engineering Practices | Đã dùng | | |
| E2E Testing | Engineering Practices | Đã dùng | | |
| Code Review | Engineering Practices | Đã dùng | | |
| Storybook | Engineering Practices | Mới | | |
| Design Tokens | Engineering Practices | Mới | | |
| Lighthouse | Engineering Practices | Mới | | |
| Code Splitting | Engineering Practices | Mới | | |
| Agile/Scrum | Ways of Working | Đã dùng | | |
| Estimation | Ways of Working | Đã dùng | | |
| Technical Feasibility Analysis | Ways of Working | Đã dùng | | |
| Mentoring | Ways of Working | Đã dùng | | |
| Node.js | Backend & Data | Đã dùng | | |
| NestJS | Backend & Data | Đã dùng | | |
| REST APIs | Backend & Data | Đã dùng | | |
| PostgreSQL | Backend & Data | Đã dùng | | |
| Elasticsearch | Backend & Data | Đã dùng | | |
| OpenSearch | Backend & Data | Đã dùng | | |
| Claude Code | AI-assisted Development | Đã dùng | | |
| Codex | AI-assisted Development | Đã dùng | | |
| Agent Skills | AI-assisted Development | Đã dùng | | |
| Multi-agent Workflows | AI-assisted Development | Đã dùng | | |
| Playwright | Testing & DevOps | Đã dùng | | |
| Jest | Testing & DevOps | Đã dùng | | |
| Docker | Testing & DevOps | Đã dùng | | |
| Git | Testing & DevOps | Đã dùng | | |
| CI/CD | Testing & DevOps | Đã dùng | | |
| SonarQube | Testing & DevOps | Đã dùng | | |
