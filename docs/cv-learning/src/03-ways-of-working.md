# Ways of Working

Ôn Agile/Scrum qua cách nhóm đặt mục tiêu, giao một phần sản phẩm và điều chỉnh theo phản hồi. Tiếp theo dùng Estimation để dự báo công sức và Technical Feasibility Analysis để kiểm chứng giả định kỹ thuật có thể làm đổi dự báo. Kết thúc bằng Mentoring, tức hướng dẫn đồng nghiệp tiến tới làm việc độc lập, rồi luyện kể một tình huống có quyết định và bằng chứng cho mỗi thực hành.

## Agile/Scrum

### Là gì

Agile là tập hợp giá trị và nguyên tắc phát triển phần mềm do các tác giả Agile Manifesto công bố. Scrum là một framework, tức khung làm việc, để nhóm giải quyết vấn đề phức tạp bằng cách làm minh bạch công việc, kiểm tra kết quả và điều chỉnh. Ví dụ theo Scrum Guide tháng 11/2020 của Ken Schwaber và Jeff Sutherland.

Tài liệu chính thức: https://scrumguides.org/scrum-guide.html

### Dùng để làm gì

Dùng Scrum khi nhóm có thể xây phần sản phẩm dùng được, lấy phản hồi và điều chỉnh theo nhịp Sprint, tức chu kỳ cố định tối đa một tháng. Khi công việc đến liên tục và khó gắn với mục tiêu chung theo chu kỳ, cân nhắc Kanban, cách quản lý luồng bằng cách giới hạn số việc đang làm.

### Kiến thức cần học

- [ ] **Trách nhiệm và mục tiêu sản phẩm.** Product Owner chịu trách nhiệm tối đa hóa giá trị và quản lý Product Backlog, danh sách có thứ tự các việc của sản phẩm. Developers tạo phần sản phẩm dùng được và điều chỉnh kế hoạch. Scrum Master giúp nhóm áp dụng Scrum và nâng cao hiệu quả.
- [ ] **Sprint Goal và Sprint Backlog.** Sprint Goal nêu kết quả chung nhóm muốn đạt, giúp quyết định đổi phạm vi khi phát hiện việc mới. Sprint Backlog gồm mục tiêu đó, các việc được chọn và kế hoạch của Developers để hoàn thành.
- [ ] **Acceptance criteria và Definition of Done.** Acceptance criteria là điều kiện chấp nhận của một việc cụ thể. Definition of Done là chuẩn chất lượng dùng chung mà phần sản phẩm mới phải đạt để trở thành Increment, tức phần tăng thêm dùng được.
- [ ] **Kiểm tra và điều chỉnh.** Daily Scrum giúp Developers xem tiến độ về mục tiêu và đổi kế hoạch. Sprint Review dùng kết quả thực tế để trao đổi với người liên quan. Retrospective xem lại cách làm và chọn cải tiến cho nhóm.
- [ ] **Ứng phó với thay đổi giữa Sprint.** Khi cần, Developers và Product Owner thương lượng lại phạm vi mà vẫn giữ Sprint Goal. Nếu mục tiêu mất ý nghĩa, Product Owner có quyền hủy Sprint.

### Code ví dụ

Mẫu user story, tức mô tả nhu cầu theo góc nhìn người dùng, dùng cùng Scrum Guide 2020.

```markdown
**Sprint Goal** Người đọc tìm lại được các sách đã lưu.
**User story** Là người đọc, tôi muốn mở danh sách đã lưu để chọn sách xem tiếp.
**Acceptance criteria**
- Sách đã lưu vẫn hiển thị sau khi tải lại.
- Danh sách trống hiển thị hướng dẫn lưu cuốn sách đầu tiên.
**Definition of Done của nhóm**
- Thay đổi đã được duyệt và các bài kiểm thử liên quan đã đạt.
```
**Giải thích code:**

- `Sprint Goal` nêu kết quả cần bảo vệ nếu phải bớt phạm vi.
- `Acceptance criteria` cho người duyệt hai hành vi cụ thể để kiểm tra.
- `Definition of Done` là chuẩn chung của nhóm. User story là cách trình bày mục backlog mà nhóm có thể chọn.

### Luồng chạy

```flow
Sprint Planning :: Nhóm thống nhất vì sao Sprint có giá trị, chọn việc và lập kế hoạch.
Phát triển và Daily Scrum :: Developers tạo Increment và kiểm tra tiến độ về Sprint Goal mỗi ngày làm việc.
Sprint Review :: Nhóm và người liên quan xem kết quả rồi điều chỉnh định hướng công việc.
Sprint Retrospective :: Nhóm chọn cải tiến về chất lượng và hiệu quả cho các Sprint sau.
```

Nhóm có thể giao Increment trước Sprint Review khi đã đạt Definition of Done. Daily Scrum có thể dẫn tới một phiên trao đổi riêng về việc đang tắc.

### Lỗi hay gặp

- Đặt Sprint Goal là danh sách đầu việc. Viết một kết quả người dùng hoặc sản phẩm có thể quan sát.
- Biến Daily Scrum thành lần báo cáo cho quản lý. Dùng thời gian này để Developers thống nhất kế hoạch trong ngày.
- Đếm việc dở dang là Increment. Chỉ tính phần dùng được và đã đạt Definition of Done.
- Sprint Review chỉ trình chiếu. Cho người liên quan xem hoặc dùng phần sản phẩm thật và ghi điều cần thay đổi trong backlog.

### Tự kiểm tra

1. Giữa Sprint phát hiện bộ lọc nâng cao lớn hơn dự tính. Bạn xử lý thế nào?  
   Gợi ý: Trao đổi với Product Owner để đổi phạm vi, giữ hành vi tối thiểu đáp ứng Sprint Goal.
2. Một tính năng đạt acceptance criteria nhưng bài kiểm thử bắt buộc chưa đạt. Có tính vào Increment được không?  
   Gợi ý: Chỉ tính vào Increment khi thỏa Definition of Done.
3. Sprint Review và Retrospective tạo ra quyết định nào?  
   Gợi ý: Review giúp điều chỉnh hướng công việc sản phẩm. Retrospective giúp điều chỉnh cách nhóm làm việc.

## Estimation

### Là gì

Estimation là thực hành dự báo quy mô hoặc công sức từ thông tin hiện có. Scrum Guide 2020 giao việc xác định quy mô cho Developers sẽ thực hiện công việc. Planning Poker là kỹ thuật mà Mike Cohn mô tả để nhóm đưa ra ước lượng độc lập rồi thảo luận về chênh lệch. Mẫu minh họa dùng khoảng ngày công, một đơn vị nhóm có thể chọn.

Tài liệu chính thức: https://www.mountaingoatsoftware.com/agile/story-points/planning-poker

### Dùng để làm gì

Dùng ước lượng để chọn phạm vi, đặt thứ tự và trao đổi rủi ro trước khi dự báo mốc giao. Khi công việc lặp lại và có lịch sử đủ tương đồng, cân nhắc dự báo bằng thời gian hoàn thành của các việc trước. Nếu còn giả định có thể làm thay đổi cả phương án, hãy giới hạn thời gian tìm hiểu giả định đó rồi cập nhật dự báo.

### Kiến thức cần học

- [ ] **Làm rõ đầu ra và phạm vi.** Chốt tiêu chí chấp nhận, phần tái sử dụng và phần cần kiểm thử. Mô tả phần được hoãn để người nhận hiểu khoảng ước lượng đang bao gồm gì.
- [ ] **Tách phần việc và phụ thuộc.** Tính cả tích hợp, xử lý lỗi, review và kiểm thử. Ghi riêng thời gian chờ API hoặc môi trường vì chúng kéo dài lịch giao dù nhóm có thể làm việc khác.
- [ ] **Chọn đơn vị theo quyết định.** Ngày công diễn tả công sức theo ngày làm việc của một người. Story points là thang tương đối của một nhóm để so quy mô với một việc đã biết. Dự báo ngày giao cần xét thêm số người có mặt, việc song song và phụ thuộc.
- [ ] **Dùng chênh lệch để lộ giả định.** Trong Planning Poker, mỗi người chọn ước lượng trước khi cùng lật. Hỏi người ước lượng cao và thấp đang hình dung phạm vi hoặc rủi ro nào rồi ước lượng lại khi có thêm thông tin.
- [ ] **Cập nhật dự báo khi giả định đổi.** Gửi khoảng ước lượng kèm giả định, mốc kiểm tra và điều có thể làm khoảng thay đổi. Đối chiếu với kết quả thực tế để hiệu chỉnh các việc sau.

### Code ví dụ

Mẫu ước lượng theo phạm vi và giả định cho việc thêm bộ lọc.

```text
Phạm vi: Thêm bộ lọc trạng thái cho danh mục, giữ được khi tải lại.
Giao diện và trạng thái URL: 1–2 ngày công.
Tích hợp API: 1 ngày công nếu tham số lọc đã sẵn sàng.
Kiểm thử và sửa sau review: 1 ngày công.
Tổng công sức dự kiến: 3–4 ngày công theo giả định trên.
Ngày giao: Xác nhận sau khi biết lịch bàn giao API và lịch review.
Mốc cập nhật: Kiểm tra hợp đồng API trước khi nhận việc vào Sprint.
```
**Giải thích code:**

- Các dòng chi tiết cho thấy cả tích hợp và kiểm thử đã được tính.
- Khoảng `3–4 ngày công` biểu diễn công sức khi API hỗ trợ bộ lọc.
- `Mốc cập nhật` chỉ rõ khi nào cần đặt lại dự báo hoặc đổi phạm vi.

### Lỗi hay gặp

- Chốt một con số khi chưa rõ điều kiện chấp nhận. Ghi giả định hoặc tách một việc khảo sát có giới hạn thời gian.
- Dùng số điểm để so năng suất các nhóm. So với việc tham chiếu trong chính nhóm ước lượng.
- Chuyển thẳng ngày công thành ngày giao. Xem thêm năng lực nhóm, ngày chờ và lịch review.
- Giữ dự báo cũ sau khi phạm vi đổi. Cập nhật khoảng, lý do và lựa chọn để giữ mốc nếu có.

### Tự kiểm tra

1. Hai người đưa ước lượng rất khác nhau. Bạn hỏi gì trước?  
   Gợi ý: Hỏi từng người đang tính những phần việc, phụ thuộc và trường hợp lỗi nào.
2. Vì sao ba ngày công có thể giao sau hơn một tuần?  
   Gợi ý: Lịch làm việc, chờ API và lượt review có thể kéo dài thời gian theo lịch.
3. Khi nào nên ước lượng lại?  
   Gợi ý: Khi tiêu chí, công suất hoặc một giả định quan trọng về tích hợp thay đổi.

## Technical Feasibility Analysis

### Là gì

Technical Feasibility Analysis là thực hành kiểm tra một phương án kỹ thuật có đáp ứng yêu cầu và các giới hạn thực tế hay không. Mẫu dùng Architecture Decision Record (ADR), tức bản ghi quyết định kiến trúc, theo cách Michael Nygard mô tả vào năm 2011, kèm tiêu chí kiểm chứng trước khi chốt quyết định. Đây là thực hành độc lập với phiên bản phần mềm.

Tài liệu chính thức: https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions

### Dùng để làm gì

Dùng trước quyết định có chi phí đảo ngược cao hoặc có phụ thuộc chưa rõ, chẳng hạn thêm một hệ tìm kiếm. Với thay đổi nhỏ, dễ quay lui và có tiền lệ, ghi điều kiện chấp nhận trong PR thường đủ. Khi chưa có dữ liệu để đánh giá, dùng một technical spike, tức thử nghiệm có giới hạn thời gian, để thu bằng chứng cho quyết định.

### Kiến thức cần học

- [ ] **Biến yêu cầu thành phép kiểm tra.** Phân biệt điều bắt buộc với ưu tiên và chốt điều kiện đạt cùng người liên quan. Một ngưỡng độ trễ cần đi cùng tập dữ liệu, kiểu truy vấn và mức tải dùng để đo.
- [ ] **So sánh phương án trên cùng giả định.** Đưa cả phương án giữ hệ thống hiện tại vào so sánh khi nó có thể đáp ứng yêu cầu. Xem hợp đồng, chi phí triển khai và vận hành, độ nhất quán dữ liệu và cách quay lui.
- [ ] **Kiểm chứng rủi ro có thể đổi quyết định.** Chọn một giả định quan trọng cho mỗi thử nghiệm và đặt giới hạn thời gian. Dùng dữ liệu giả đại diện và ghi điều kiện đo để người khác lặp lại được.
- [ ] **Ghi quyết định và mức chắc chắn.** Tách kết quả quan sát khỏi giả định chưa kiểm chứng. Dùng ADR để ghi bối cảnh, quyết định, trạng thái và hệ quả, kể cả điều kiện phải xem xét lại.
- [ ] **Chuyển kết luận thành công việc.** Với phương án khả thi có điều kiện, ghi người xử lý phụ thuộc và mốc kiểm tra trước khi hứa thời hạn. Khi chưa đạt yêu cầu, nêu điều kiện cần đổi hoặc phạm vi khả thi hơn.

### Code ví dụ

Ghi chú khả thi theo cấu trúc ADR của Michael Nygard, với ngưỡng và dữ liệu giả cho bài tập.

```markdown
**Tiêu đề** Chọn cách tìm sách theo tiêu đề.
**Bối cảnh** Phải hỗ trợ tìm tiền tố trên 50.000 bản ghi giả.
**Tiêu chí** 95% truy vấn hoàn tất trong 250 ms với 10 người dùng đồng thời.
**Phương án** Chỉ mục PostgreSQL hoặc chỉ mục riêng bằng OpenSearch.
**Kiểm chứng** Dùng cùng dữ liệu và mẫu truy vấn; ghi độ trễ và công sức vận hành.
**Trạng thái** Đề xuất thử PostgreSQL trước, chưa chốt triển khai.
**Hệ quả** Nếu PostgreSQL đạt ngưỡng, có thể giữ một kho dữ liệu.
```
**Giải thích code:**

- `Bối cảnh` và `Tiêu chí` mô tả cụ thể hành vi, tải thử và ngưỡng đạt.
- `Kiểm chứng` giữ điều kiện giống nhau để so được hai phương án.
- `Trạng thái` ghi rõ mức cam kết hiện tại. Cập nhật quyết định và hệ quả sau khi có kết quả.

### Lỗi hay gặp

- Chọn công nghệ trước khi chốt yêu cầu. Viết tiêu chí và đưa ra ít nhất một cách thực hiện khác.
- Suy diễn từ bản thử chỉ có ít dữ liệu. Chạy thêm dữ liệu và mẫu tải đại diện cho giới hạn đang xét.
- Chỉ đo tốc độ lúc thuận lợi. Xem thêm chi phí đồng bộ khi nguồn dữ liệu gián đoạn và cách phục hồi.
- Để kết luận ở mức “có vẻ được”. Ghi điều kiện đạt, bằng chứng, điểm chưa biết và mốc quyết định.

### Tự kiểm tra

1. Bản thử nhanh trên máy cá nhân đủ để chốt phương án chưa?  
   Gợi ý: Cần đối chiếu dữ liệu, tải và môi trường với tiêu chí đã chốt trước.
2. Khi nào nên làm một spike thay vì thử nhiều tính năng?  
   Gợi ý: Khi một điểm chưa rõ có thể loại một phương án hoặc làm thay đổi đáng kể công sức.
3. Bạn ghi gì để người đến sau biết lúc nào cần mở lại ADR?  
   Gợi ý: Ghi giả định đã dùng, bằng chứng và ngưỡng hoặc thay đổi sẽ kích hoạt xem xét lại.

## Mentoring

### Là gì

Mentoring là thực hành phát triển năng lực qua một quan hệ hướng dẫn. Mentor là người hướng dẫn, còn mentee là người chủ động đặt mục tiêu và thực hành. Mẫu dùng cách tổ chức mentoring trong GitLab Handbook, gồm mục tiêu quan sát được và buổi 1:1, tức buổi trao đổi giữa hai người.

Tài liệu chính thức: https://handbook.gitlab.com/handbook/people-group/learning-and-development/mentor/

### Dùng để làm gì

Dùng mentoring khi đồng nghiệp cần nhiều lượt thực hành và phản hồi để tự làm một nhóm công việc. Với câu hỏi tra cứu một lần, gửi tài liệu hoặc giải đáp trực tiếp thường đủ. Khi sự cố đang diễn ra cần xử lý ngay, một buổi làm cùng hoặc hướng dẫn thao tác cụ thể phù hợp hơn. Có thể dùng tình huống đó làm bài học sau khi hệ thống ổn định.

### Kiến thức cần học

- [ ] **Chốt mục tiêu do người học dẫn dắt.** Hỏi họ muốn tự làm được việc gì và đang vướng ở bước nào. Chuyển mong muốn chung thành một đầu ra kiểm tra được trong thời gian đã thống nhất.
- [ ] **Chọn bài tập vừa sức.** Giao một thay đổi nhỏ có tiêu chí rõ. Có thể làm mẫu lượt đầu, để người học thao tác và giải thích ở lượt sau, rồi giao một trường hợp tương tự để họ tự xử lý.
- [ ] **Phản hồi vào hành vi.** Dùng tình huống đã quan sát, nêu tác động và hỏi người học chọn bước thử tiếp theo. Chọn một vài điểm ưu tiên để họ có thể áp dụng ngay.
- [ ] **Theo dõi khả năng làm độc lập.** Trong 1:1, để người học nêu điều đã thử và điểm còn vướng. Dùng PR hoặc lời giải thích để so với mục tiêu, rồi giảm hỗ trợ khi họ đã tự xử lý được.
- [ ] **Thống nhất ranh giới và bảo mật.** Nói rõ cách liên hệ, việc nào cần người quản lý hỗ trợ và điều gì có thể chia sẻ. Đưa bài học chung vào tài liệu nhóm khi hai bên đồng ý.

### Code ví dụ

Mẫu kế hoạch 1:1 cho người mới vào nhóm dựa trên GitLab Handbook.

```markdown
**Mục tiêu sau hai tuần** Tự sửa một lỗi và mở PR có test hồi quy.
**Buổi đầu** Người học nêu điều còn vướng khi lần từ giao diện đến API.
**Bài tập** Cùng lần một lỗi mẫu, sau đó người học tự làm một lỗi tương tự.
**Bằng chứng** PR có cách tái hiện, lời giải thích nguyên nhân và test hồi quy.
**Buổi sau** Người học chọn chỗ cần phản hồi và đề xuất bước tiếp theo.
```
**Giải thích code:**

- `Mục tiêu` mô tả một hành vi có thể quan sát và thời hạn để xem lại.
- `Bài tập` giảm dần mức hỗ trợ qua hai tình huống tương đương.
- `Bằng chứng` và `Buổi sau` cho hai bên cơ sở điều chỉnh việc học.

### Lỗi hay gặp

- Làm thay phần khó trong mọi bài tập. Để người học thao tác và chỉ gợi ý ở điểm đang tắc.
- Đặt mục tiêu như “nắm frontend”. Chọn một hành vi có thể kiểm tra được trong thời gian đã định.
- Dồn nhiều góp ý chung chung. Chọn một tình huống cụ thể và thống nhất một bước thực hành.
- Đánh giá tiến bộ qua số buổi gặp. Xem người học đã tự giải quyết được tình huống tương tự hay chưa.

### Tự kiểm tra

1. Bạn thấy người học lặp lại một lỗi đã góp ý. Bạn làm gì?  
   Gợi ý: Hỏi họ giải thích cách ra quyết định, rồi chọn một bài ngắn để thực hành đúng bước còn vướng.
2. Làm sao biết đã có thể giảm hỗ trợ?  
   Gợi ý: Người học tự hoàn thành một việc tương tự, giải thích lựa chọn và biết lúc nào cần hỏi.
3. Bạn kể kết quả mentoring trong phỏng vấn thế nào?  
   Gợi ý: Nêu mục tiêu ban đầu, cách giảm dần hỗ trợ và đầu ra chứng minh khả năng làm độc lập.
