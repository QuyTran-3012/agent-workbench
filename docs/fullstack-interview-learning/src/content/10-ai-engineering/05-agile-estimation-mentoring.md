Bạn sẽ ước lượng một thay đổi full stack thế nào khi phần UI đã rõ nhưng khả năng hỗ trợ của backend còn bỏ ngỏ? Bài này dùng Agile, Scrum, story points và feasibility spike để giải thích cách đưa ra dự báo có căn cứ. Phần mentoring luyện cách giúp đồng đội tự lần được đường đi của một thay đổi, dựa trên kinh nghiệm ước lượng và đào tạo được ghi trong CV.

## objectives

- Giải thích được Agile, Scrum và vai trò của Sprint Goal cùng Definition of Done.
- Ước lượng tương đối một lát full stack bằng story đã biết và chỉ ra giả định làm thay đổi estimate.
- Phân biệt được kích thước công việc, năng lực của team và dự báo thời gian giao hàng.
- Thiết kế được một feasibility spike có câu hỏi, giới hạn thời gian, mẫu thử và tiêu chí quyết định.
- Mô tả được một buổi mentoring có mục tiêu cụ thể và cách kiểm người học tự làm được.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| agile | /ˈædʒəl/ | linh hoạt | Cách tiếp cận coi trọng phản hồi và khả năng điều chỉnh công việc |
| Scrum | /skrʌm/ | khung Scrum | Khung làm việc nhằm tạo giá trị qua các Sprint |
| Sprint Goal | /ˈsprɪnt ˌɡoʊl/ | mục tiêu Sprint | Mục tiêu chung giúp Developers điều chỉnh kế hoạch trong Sprint |
| story point | /ˈstɔri ˌpɔɪnt/ | điểm tương đối | Đơn vị nội bộ để so kích thước giữa các hạng mục |
| estimate | /ˈɛstəmət/ | ước lượng | Đánh giá độ lớn dựa trên dữ kiện và giả định hiện có |
| forecast | /ˈfɔrˌkæst/ | dự báo | Nhận định về khả năng hoàn thành trong một khoảng thời gian |
| feasibility | /ˌfizəˈbɪləti/ | tính khả thi | Mức đáp ứng ràng buộc kỹ thuật và vận hành của một phương án |
| spike | /spaɪk/ | việc thăm dò kỹ thuật | Thử nghiệm giới hạn thời gian nhằm trả lời một ẩn số |
| timebox | /ˈtaɪmˌbɑks/ | giới hạn thời gian | Khoảng tối đa dành cho hoạt động đã định |
| mentoring | /ˈmɛntərɪŋ/ | hướng dẫn phát triển năng lực | Giúp người học hình thành cách tự giải quyết công việc |
| Definition of Done | /ˌdɛfəˈnɪʃən əv ˈdʌn/ | định nghĩa hoàn tất | Mô tả trạng thái của Increment đáp ứng tiêu chuẩn chất lượng |

## fundamentals

### WHAT: Phản hồi, khung làm việc và ước lượng

Agile đề cao giao phần mềm chạy được, trao đổi với người dùng hoặc stakeholder và điều chỉnh theo điều học được. Scrum là một khung làm việc cụ thể dựa trên minh bạch, kiểm tra và thích nghi. Scrum Guide 2020 mô tả ba trách nhiệm trong Scrum Team là Product Owner, Scrum Master và Developers. Trong Sprint, team hướng tới Sprint Goal và tạo Increment có thể sử dụng, đáp ứng Definition of Done. Story points là một kỹ thuật sizing có thể dùng với Scrum theo thỏa thuận team. [Agile Manifesto](https://agilemanifesto.org/), [Scrum Guide 2020](https://scrumguides.org/scrum-guide.html)

### WHY: Thời gian, độ lớn và độ chắc chắn trả lời các việc khác nhau

Một hạng mục đổi tên label và một hạng mục thêm bộ lọc từ UI qua API có thể nhìn giống nhau trên mockup. Bộ lọc còn phải xác định hợp đồng truy vấn, tổng số và trường hợp người dùng đổi lọc ở trang cuối. Story points so độ lớn tương đối trong cùng team, có thể phản ánh lượng việc, độ phức tạp và bất định theo thỏa thuận. Khi có nghỉ phép hoặc phụ thuộc đối tác, dự báo giao hàng thay đổi. Không quy đổi điểm sang giờ bằng một hệ số cố định.

### HOW: Ước lượng lát việc, thử ẩn số và hướng dẫn theo bằng chứng

Làm rõ ai dùng tính năng, kết quả cần thấy và phạm vi hoàn tất. Đối chiếu với một hạng mục đã làm có lát tương tự, gồm cả test và review. Nếu hai người đưa điểm rất xa nhau, hỏi mỗi người đang giả định về schema, dữ liệu cũ hoặc phụ thuộc nào. Nếu một ẩn số có thể đảo phương án, như input là PDF scan hay PDF có lớp text, làm feasibility spike. Đặt câu hỏi có thể trả lời, chọn bộ mẫu đại diện, giới hạn thời gian rồi ghi bằng chứng và phương án tiếp theo.

Khi mentoring, chọn kỹ năng cụ thể, chẳng hạn tự tìm endpoint được gọi khi bấm Lưu. Làm mẫu một đường trace, rồi để người học tự làm ca gần giống và giải thích lý do. Xác nhận bằng một quan sát trực tiếp như họ chỉ đúng handler, request body và test nên thêm. Khi kể kinh nghiệm thật, CV xác nhận đào tạo thành viên mới và estimate bằng story points. Ví dụ cụ thể trong bài đều là tình huống luyện tập.

### Khi nào dùng, khi nào không

- Dùng sizing tương đối để thảo luận độ lớn và chia các lát có thể giao. Khi cần dự báo một mốc, xét lịch team, lịch sử và phụ thuộc.
- Dùng spike nếu một phép thử nhỏ có thể thay đổi quyết định. Khi đầu việc đã quen, dùng acceptance criteria và đối chiếu story tham chiếu.
- Dùng hướng dẫn có thực hành với kỹ năng sẽ lặp lại. Khi đang xử lý sự cố gấp, có thể giải quyết việc khẩn rồi hẹn phiên luyện riêng.

### Hiểu lầm thường gặp

- Sprint Review kiểm tra kết quả Sprint và điều chỉnh hướng đi với stakeholder. Increment đáp ứng Definition of Done có thể được giao trước khi Sprint kết thúc. [Scrum Guide 2020](https://scrumguides.org/scrum-guide.html)
- Daily Scrum là sự kiện để Developers kiểm tiến độ hướng tới Sprint Goal và điều chỉnh kế hoạch. Cách tổ chức cụ thể thuộc Developers.
- Điểm của một team phụ thuộc thang đo nội bộ. So trực tiếp giữa các team hoặc dùng điểm để chấm cá nhân dễ làm lệch hành vi ước lượng.

## internals

Scrum Guide 2020 gắn Product Backlog với Product Goal, Sprint Backlog với Sprint Goal và Increment với Definition of Done. Product Owner chịu trách nhiệm tối đa hóa giá trị và quản lý Product Backlog hiệu quả. Các Developers sẽ thực hiện hạng mục chịu trách nhiệm ước lượng kích thước của nó. Scrum Master chịu trách nhiệm thiết lập Scrum và hỗ trợ hiệu quả của Scrum Team. Sprint có độ dài cố định tối đa một tháng, chứa Sprint Planning, Daily Scrum, Sprint Review và Sprint Retrospective. Khi phát hiện thêm thông tin, Developers có thể làm rõ và thương lượng phạm vi với Product Owner trong khi giữ Sprint Goal. [Scrum Guide 2020](https://scrumguides.org/scrum-guide.html)

Giả sử team cần cho người dùng tải danh sách theo bộ lọc hiện tại. So với một lát hiển thị đã làm, luồng mới có thêm giới hạn về số dòng và quyền xem dữ liệu.

| Bước | Câu hỏi cần chốt | Đầu ra quan sát được |
|---|---|---|
| 1. Hiểu giá trị | Người dùng cần tải tất cả kết quả lọc hay trang đang xem? | Ví dụ kỳ vọng cùng bộ lọc có nhiều trang |
| 2. Đọc đường đi | UI gửi gì, API trả gì, dữ liệu cũ và quyền ảnh hưởng ra sao? | Danh sách ràng buộc và lớp bị tác động |
| 3. Chọn lát | Có thể giao một luồng hoàn chỉnh với giới hạn rõ trước không? | Lát tải file có đầu vào, đầu ra và test đi kèm |
| 4. Đo ẩn số | Thư viện có đọc đúng mẫu dữ liệu lớn nhất được phép không? | Spike có corpus, tiêu chí và timebox |
| 5. So độ lớn | Lát này khác hạng mục tham chiếu ở điểm nào? | Điểm hoặc khoảng ước lượng và các giả định |
| 6. Dự báo | Team có thời gian và phụ thuộc nào trong kỳ tới? | Phạm vi dự kiến, điều kiện và điều cần cập nhật |

Nếu team dùng velocity, một cách là nhìn số điểm hoàn thành ở một số Sprint tương tự để có tín hiệu về khả năng thực hiện trong kỳ tới. Đọc cả độ dao động, năng lực thực tế và các việc chưa từng gặp. Với phụ thuộc có lịch cụ thể, ghi rõ điều kiện mở khóa. Ví dụ, endpoint đối tác đến sau tuần tới khiến một việc nhỏ vẫn chưa thể hoàn thành đúng mốc.

Một spike cần trả câu hỏi có thể quyết định. Nếu hết timebox mà mẫu PDF scan chưa chạy đúng, ghi phần đã kiểm, phần còn thiếu và hệ quả đối với phạm vi. Kết quả mẫu thử hỗ trợ lựa chọn hướng làm. Việc triển khai đầy đủ còn cần đi qua thiết kế tích hợp, test và tiêu chuẩn hoàn tất của team.

### Mô hình đơn giản hóa và implementation thực tế

Các bảng sizing và bài tập dưới đây dùng quy ước của một team giả định. Scrum Guide quy định khung và trách nhiệm, còn team có thể chọn cách sizing và dự báo. Spike là kỹ thuật thăm dò, có thể được theo dõi trong backlog khi thích hợp. Cách phản hồi trong mentoring tùy mức tự chủ của người học và kỹ năng cần rèn.

## workflow

```flow
title: Ước lượng và làm rõ một lát full stack
Chốt kết quả | Xác định khách hàng cần tải toàn bộ tập lọc hay trang hiện tại.
Vẽ đường xử lý | Nối UI, API, quyền và dữ liệu để thấy phần việc phải giao.
Tách ẩn số | Chọn một giả định kỹ thuật có thể làm thay đổi phương án.
Thử trong timebox | Chạy spike trên mẫu đại diện và ghi bằng chứng.
So với lát đã biết | So độ lớn và viết điều kiện khiến estimate phải đổi.
Cập nhật kế hoạch | Dùng kích thước cùng năng lực, phụ thuộc và Sprint Goal để dự báo.
```

Đọc từ trên xuống. Sau bước spike, nếu tiêu chí không đạt thì thu hẹp phạm vi, thử phương án khác hoặc giữ ẩn số trong dự báo. Khi mentoring về cách ước lượng, để người học tự làm bước vẽ đường xử lý cho một ticket tương tự, rồi cùng xem chỗ họ bỏ sót caller hoặc dữ liệu cũ.

## code

### Ví dụ 1: So một lát tải dữ liệu với story tham chiếu

Mẫu điền bằng văn bản. Các điểm là ví dụ thảo luận của một team giả định.

```text
Tham chiếu: lọc trạng thái từ UI qua API, 3 điểm.
Lát mới: tải kết quả theo bộ lọc trạng thái đang dùng.
Mục tiêu: file tải ra chứa đúng các dòng mà người dùng có quyền thấy.
Tái sử dụng: validation truy vấn và biểu thức lọc của danh sách.
Phần thêm: endpoint tải file, giới hạn số dòng, kiểm tiêu đề cột.
Giả định: bộ lọc hiện tại có thể tái sử dụng cho toàn bộ tập kết quả.
So tương đối: 5 điểm nếu giả định đúng, mang thảo luận lại nếu cần truy vấn riêng.
```

Đọc story đã biết để hiểu thang đo của team. Xác định khác biệt về công việc và rủi ro rồi so tương đối. Đầu ra kỳ vọng là một estimate có điều kiện và một câu hỏi về khả năng tái sử dụng truy vấn, để team kiểm trước khi dự báo.

**Lỗi thường gặp** Chỉ nhìn UI có thêm một nút và bỏ sót hợp đồng dữ liệu cùng quyền truy cập ở API.

**Ứng dụng production** Ghi giả định vào ticket để dễ đánh giá lại nếu truy vấn cần đi qua đường khác.

### Ví dụ 2: Chấm kết quả spike dựa trên nhóm mẫu

Giả sử phạm vi cần nhận cả tài liệu có text lẫn bản scan. Dành tối đa hai giờ để thử hướng trích bảng đang cân nhắc trên hai nhóm đầu vào. Probe dưới đây dùng kết quả giả định để quyết định có đưa phương án sang bước thử nội dung chi tiết hay cần xem lại hướng xử lý scan.

```js run
const samples = [
  { id: "T1", kind: "text", expected: 3, extracted: 3 },
  { id: "S1", kind: "scan", expected: 2, extracted: 0 },
];

for (const sample of samples) {
  console.log(sample.id, sample.kind, sample.extracted === sample.expected ? "pass" : "fail");
}

console.log(samples.every((s) => s.extracted === s.expected)
  ? "continue-prototype"
  : "review-input-scope");
```
```output
T1 text pass
S1 scan fail
review-input-scope
```

Mỗi mẫu lưu kỳ vọng độc lập. Kiểm cả nhóm input nằm trong phạm vi. Việc chấm số dòng ở đây chỉ là một probe nhỏ. Spike thật còn cần kiểm nội dung từng dòng, giới hạn file và điều kiện thực thi. Sau timebox, quyết định giữ cả scan với phương án bổ sung hay giao phần text trước.

**Lỗi thường gặp** Tuyên bố tất cả tài liệu dùng được sau khi chỉ thử một file có lớp text.

**Ứng dụng production** Giữ bảng mẫu và lý do chọn từng nhóm, để người khác có thể lặp lại phép thử trước khi đổi estimate.

### Ví dụ 3: Bài tập mentoring kiểm cách tự lần đường đi

Cho người học một adapter báo cáo nhỏ. Mục tiêu là giải thích bộ lọc nằm ở đâu rồi tự tìm điều kiện khiến dòng chưa duyệt không xuất hiện. Mentor chỉ đường tìm ở ca đầu và quan sát ca thứ hai.

```js run
const rows = [
  { id: "A1", status: "approved" },
  { id: "B2", status: "draft" },
];

function listRows(status) {
  return rows.filter((row) => row.status === status);
}

console.log(listRows("approved").map((row) => row.id).join(", "));
console.log(listRows("draft").map((row) => row.id).join(", "));
```
```output
A1
B2
```

Ở ca đầu, mentor làm mẫu lần từ đối số `approved` tới điều kiện của `filter`. Ở ca sau, để người học dự đoán đầu ra với `draft` và giải thích bằng chính điều kiện đó. Trong repo thật, thêm bước tự đặt breakpoint ở handler hoặc xem request, rồi chỉ ra chỗ chuyển status sang truy vấn.

**Lỗi thường gặp** Mentor tự chạy luôn ca thứ hai và coi cái gật đầu là bằng chứng người học làm được.

**Ứng dụng production** Kết thúc bằng một ca thực hành có đầu ra cụ thể. Dùng lỗi quan sát được để chọn nội dung cho lần trao đổi sau.

## comparison

| Cách làm | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Story points theo story tham chiếu | Lộ khác biệt về độ lớn và giả định giữa các hạng mục | Phụ thuộc thang đo team, không cho ngày giao trực tiếp | So lát đã đủ rõ trong một backlog |
| Dự báo theo năng lực và lịch sử | Tính được ngày nghỉ, phụ thuộc và độ dao động | Dữ liệu cũ có thể kém phù hợp khi team hoặc công việc đổi | Chọn phạm vi dự kiến cho kỳ giao |
| Feasibility spike | Giảm một ẩn số có thể làm đổi phương án | Tốn thời gian, kết luận có giới hạn theo corpus và phạm vi thử | Thư viện, dữ liệu hoặc tích hợp còn bất định |
| Pairing rồi thực hành độc lập | Thấy được bước người học tự giải thích và tự kiểm | Cần thời gian của cả hai và bài tập vừa sức | Onboarding luồng xuyên UI, API và dữ liệu |

## questions

### Q: Agile là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: agile-scrum | project: -

**Ngắn:** Agile là cách phát triển theo vòng phản hồi ngắn. Team giao phần mềm chạy được, lấy phản hồi rồi điều chỉnh ưu tiên hoặc cách làm khi học thêm về nhu cầu.

**Sâu:** Kế hoạch và tài liệu vẫn có vai trò nếu giúp team giao giá trị. Ví dụ, khi bản demo bộ lọc cho thấy khách hàng cần tải cả tập kết quả, dùng dữ kiện đó để đổi backlog. **Bẫy follow-up.** Thích nghi không có nghĩa là thay mục tiêu mỗi ngày mà không xét hệ quả.

### Q: Scrum là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: agile-scrum | project: -

**Ngắn:** Scrum là một khung làm việc theo Sprint. Team dùng mục tiêu Sprint để tập trung, tạo Increment dùng được, rồi kiểm kết quả và điều chỉnh cách làm.

**Sâu:** Scrum Guide 2020 mô tả accountabilities, events, artifacts và commitments. Sprint Review xem kết quả và bước tiếp theo. Retrospective xem cách làm và chất lượng. **Bẫy follow-up.** Một Increment có thể giao trước Sprint Review nếu đạt tiêu chuẩn và thích hợp để giao.

### Q: Story point là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: estimation | project: -

**Ngắn:** Story point là đơn vị team dùng để so kích thước tương đối của công việc. Tôi sẽ so một story mới với story đã biết, rồi nói phần nào lớn hơn và vì sao.

**Sâu:** Team có thể xét khối lượng, độ phức tạp và điều chưa rõ. Dự báo thời gian dùng thêm năng lực và lịch sử. **Bẫy follow-up.** Story 5 điểm không mặc định là 5 giờ, cũng không có cùng ý nghĩa ở hai team.

### Q: Bạn estimate một story như thế nào?
> type: fundamental | difficulty: middle | priority: P2 | skills: estimation | project: -

**Ngắn:** Tôi làm rõ đầu ra và tiêu chuẩn hoàn tất trước. Sau đó tôi lần qua UI, API và dữ liệu, rồi so công việc với một story team đã làm và ghi điều kiện của estimate.

**Sâu:** Nếu có nhánh phát sinh đáng kể, nêu điều kiện và sizing lại khi có dữ kiện. **Bẫy follow-up.** Nếu hai estimate chênh nhau vì một bên tính migration còn bên kia chưa tính, chốt phạm vi trước khi chọn điểm.

### Q: Spike kỹ thuật là gì?
> type: fundamental | difficulty: middle | priority: P2 | skills: feasibility | project: -

**Ngắn:** Spike là một phép thăm dò có giới hạn thời gian để trả lời một câu hỏi kỹ thuật. Ví dụ, tôi sẽ thử một thư viện trên PDF text và scan trước khi chốt có hỗ trợ cả hai không.

**Sâu:** Chọn mẫu, tiêu chí và quyết định trước khi thử. Ghi dữ kiện, điều chưa rõ và bước tiếp theo. **Bẫy follow-up.** Demo chạy một lần chưa chứng minh phương án đáp ứng mọi ràng buộc của production.

### Q: Ai estimate và ai quyết định thứ tự backlog trong Scrum?
> type: mechanism | difficulty: middle | priority: P2 | skills: agile-scrum, estimation | project: -

**Ngắn:** Developers sẽ làm việc nên họ chịu trách nhiệm sizing. Product Owner chịu trách nhiệm sắp thứ tự Product Backlog và giúp làm rõ giá trị, ràng buộc và các đánh đổi.

**Sâu:** Product Owner có thể giao một số công việc quản lý backlog nhưng vẫn chịu trách nhiệm. Sizing phản ánh độ lớn, còn thứ tự còn xét giá trị và thời điểm. **Bẫy follow-up.** Việc có điểm nhỏ chưa chắc nên làm trước việc có giá trị lớn hơn. [Scrum Guide 2020](https://scrumguides.org/scrum-guide.html)

### Q: Bạn làm gì khi phát hiện story lớn hơn dự kiến giữa Sprint?
> type: production | difficulty: middle | priority: P2 | skills: agile-scrum, estimation | project: -

**Ngắn:** Tôi sẽ nêu dữ kiện mới và tác động lên Sprint Goal. Sau đó tôi trao đổi với Product Owner để xem có thể điều chỉnh phạm vi mà vẫn đạt mục tiêu hay không.

**Sâu:** Tách phần đã rõ và phần cần thêm quyết định. Giữ Definition of Done cho phần Increment giao được. **Bẫy follow-up.** Giảm phạm vi có thể hợp lý. Bỏ bước kiểm chất lượng khỏi phần đã giao sẽ làm thay đổi nghĩa «xong».

### Q: Bạn hướng dẫn thành viên mới thế nào?
> type: practical | difficulty: middle | priority: P2 | skills: mentoring | project: -

**Ngắn:** Tôi có tham gia đào tạo thành viên mới. Nếu hướng dẫn một luồng lưu dữ liệu, tôi sẽ làm mẫu cách lần từ UI tới API, rồi để người học tự lần một luồng gần giống và giải thích lại.

**Sâu:** Chọn mục tiêu đủ nhỏ, như xác định body và handler đúng. Hỏi họ dựa vào quan sát nào và phản hồi ở bước đang vướng. **Bẫy follow-up.** Khi kể một kết quả thật, chỉ bổ sung dữ kiện có thể xác nhận, kể cả khi kết quả chỉ là một quan sát định tính.

### Q: Hai team đều dự báo 20 điểm, có suy ra năng lực giống nhau không?
> type: follow-up | difficulty: middle | priority: P2 | skills: estimation | project: -

**Ngắn:** Tôi sẽ xem điểm trong thang đo riêng của từng team. Với mốc giao hàng, tôi nhìn năng lực kỳ tới, phần việc có thể giao và lịch sử công việc tương tự.

**Sâu:** Team có thể định nghĩa story tham chiếu và cách tính phần đã hoàn thành khác nhau. Thay thành viên hoặc loại công việc cũng ảnh hưởng dữ liệu lịch sử. **Bẫy follow-up.** Dùng điểm làm chỉ tiêu dễ khuyến khích tăng giá trị điểm mà phần mềm giao được không đổi.

### Q: Spike hết giờ mà một nhóm mẫu chưa được kiểm, bạn báo gì?
> type: production | difficulty: middle | priority: P2 | skills: feasibility | project: -

**Ngắn:** Tôi báo nhóm nào đã kiểm, nhóm nào còn thiếu và quyết định nào chưa có đủ cơ sở. Nếu phải giao sớm, tôi nêu phần phạm vi đã chứng minh và điều kiện để mở rộng.

**Sâu:** Ghi cấu hình, bộ mẫu và lý do dừng để người khác tái hiện. Mở một quyết định tiếp theo nếu giá trị của thông tin còn thiếu xứng thời gian thử thêm. **Bẫy follow-up.** Kết quả chưa kiểm khác với kết quả đã thử và fail. Hai trạng thái dẫn tới bước tiếp theo khác nhau.

## cases

### Case: Dự báo Sprint có lịch nghỉ vẫn dùng năng lực của kỳ trước
> group: process | tech: estimation, agile-scrum | priority: P2 | project: -

#### Scenario
Case minh họa: Bảng kế hoạch có khoảng dự báo riêng cho Sprint đủ người và Sprint có lịch nghỉ. Phép kiểm scope vẫn lấy cố định khoảng của kỳ đủ người.

#### Symptom
Cả hai kỳ được báo đủ khả năng làm scope 8 điểm. Với kỳ có lịch nghỉ, ngay cả đầu trên của khoảng dự báo cũng chỉ là 6 điểm.

#### Root Cause
Công thức lấy khoảng mặc định thay vì khoảng gắn với Sprint đang xét. Dữ kiện đã điều chỉnh theo năng lực kỳ tới không được dùng.

#### Reproduction
Chạy hai block. So cùng scope trên hai kỳ. Khoảng dự báo dùng điểm tương đối, là số giả định mà team đã đánh giá từ lịch sử và tình hình từng kỳ.

#### Debugging
Xem công thức và đối chiếu lịch làm việc, khối lượng đã hoàn thành, điều kiện khác nhau giữa hai kỳ.

#### Tools
Bảng kế hoạch, lịch team và lịch sử Sprint có cùng loại công việc.

#### Solution
Chọn khoảng dự báo theo Sprint đang tính. Giữ nguyên kích thước tương đối của backlog.

#### Code Before
```js run
const backlogPoints = 8;
const ranges = { normal: [8, 10], withLeave: [4, 6] };
function forecast(sprint) {
  const [low, high] = ranges.normal;
  if (backlogPoints > high) return "adjust scope";
  if (backlogPoints <= low) return "fits lower bound";
  return "at risk";
}
console.log(forecast("normal"), forecast("withLeave"));
```
```output
fits lower bound fits lower bound
```

#### Code After
```js run
const backlogPoints = 8;
const ranges = { normal: [8, 10], withLeave: [4, 6] };
function forecast(sprint) {
  const [low, high] = ranges[sprint];
  if (backlogPoints > high) return "adjust scope";
  if (backlogPoints <= low) return "fits lower bound";
  return "at risk";
}
console.log(forecast("normal"), forecast("withLeave"));
```
```output
fits lower bound adjust scope
```

#### Trade-off
Khoảng dự báo diễn tả bất định và cần cập nhật khi có thông tin. Dữ liệu ít hoặc work mix đổi làm khoảng có độ tin cậy thấp hơn.

#### Prevention
Khi review forecast, hỏi dữ liệu lịch sử và giả định năng lực nào đứng sau mỗi khoảng.

#### Interview Answer
Tôi sẽ giữ ước lượng tương đối của story và cập nhật dự báo theo năng lực kỳ tới. Nếu lịch nghỉ ảnh hưởng khả năng hoàn thành, tôi sẽ thảo luận điều chỉnh phạm vi và ghi rủi ro còn lại.

### Case: Estimate nút tải file bỏ sót đường kiểm quyền ở API
> group: process | tech: estimation, feasibility | priority: P2 | project: -

#### Scenario
Case minh họa: UI đã hiển thị danh sách lọc. Khi trao đổi, người dùng yêu cầu tải toàn bộ kết quả họ có quyền xem, nhưng brief chỉ ghi thêm nút tải và nhận file. Estimate ban đầu dựa trên nút và thao tác tải blob.

#### Symptom
Phát hiện chưa có endpoint cho toàn bộ tập lọc khi UI hoàn tất. Endpoint danh sách hiện tại chỉ trả từng trang.

#### Root Cause
Brief bỏ acceptance criterion về dữ liệu tải và quyền truy cập. Người estimate so với một thay đổi chỉ ở UI.

#### Reproduction
Đọc hai brief dưới đây và vẽ đường đáp ứng yêu cầu. Với bản đầu, cách làm dễ chọn là tải trang đang mở. So với tình huống người dùng có kết quả hợp lệ ở nhiều trang.

#### Debugging
Trace từ UI qua endpoint đang có. Hỏi nơi chọn phạm vi dòng, nơi áp dụng quyền và bộ test cho người dùng có quyền khác nhau.

#### Tools
Brief ticket, API contract và một fixture danh sách lọc nhiều trang.

#### Solution
Thêm tiêu chí về tập dữ liệu và quyền vào cùng lát công việc trước khi estimate lại.

#### Code Before
```text
Khi người dùng bấm Tải, trình duyệt nhận một file danh sách.
```

#### Code After
```text
Khi người dùng bấm Tải, trình duyệt nhận một file danh sách.
File chứa toàn bộ kết quả của bộ lọc mà người dùng có quyền xem, kể cả các trang chưa mở.
```

#### Trade-off
Brief đầy đủ có thể làm hạng mục lớn hơn. Nếu cần giao một lát nhỏ, chỉ tải trang hiện tại khi yêu cầu đã chốt theo phạm vi đó.

#### Prevention
Trước lúc chọn story tham chiếu, yêu cầu ví dụ đầu ra đi xuyên từ thao tác UI đến dữ liệu có quyền truy cập.

#### Interview Answer
Tôi sẽ kiểm nút tải thực sự cần dữ liệu nào. Nếu chỉ có API phân trang mà khách cần toàn bộ tập lọc, tôi sẽ tính phần truy xuất đủ dữ liệu và kiểm quyền. Cách lấy dữ liệu qua API hiện có hay endpoint tải riêng còn phụ thuộc giới hạn và hợp đồng của luồng tải.

### Case: Spike tính ca hết thời gian là ca đạt
> group: process | tech: feasibility | priority: P2 | project: -

#### Scenario
Case minh họa: Team thử một phương án tạo bản xem trước cho tệp 1 MB và 20 MB. Một tiêu chí khả thi là mỗi mẫu phải tạo được bản xem trước trong thời hạn của phép thử. Mẫu lớn hết thời gian mà chưa có kết quả.

#### Symptom
Báo cáo kết luận đạt dù phép thử tệp lớn vẫn ở trạng thái `timeout`.

#### Root Cause
Phép tổng hợp coi mọi trạng thái khác `failed` là bằng chứng đạt. Nó gộp trường hợp hết thời gian với trường hợp đã có kết quả phù hợp.

#### Reproduction
Chạy từng block với cùng kết quả cho hai kích thước. Bản sau phải báo chưa đủ bằng chứng đạt cả khi mẫu lớn hết thời gian lẫn khi không có bản ghi kết quả nào.

#### Debugging
So từng trạng thái trong log runner với điều kiện dùng để kết luận. Với bản ghi hết thời gian, tìm lần quan sát cuối cùng và xác định đã có đầu ra để chấm chưa.

#### Tools
Bộ mẫu giả lập theo kích thước, giới hạn chạy từng mẫu và log runner.

#### Solution
Chỉ kết luận đạt khi mỗi mẫu bắt buộc có kết quả `passed`. Giữ timeout trong báo cáo để người phụ trách quyết định có cần thử phương án khác hoặc thu hẹp phạm vi.

#### Code Before
```js run
const samples = [
  { sizeMb: 1, status: "passed" },
  { sizeMb: 20, status: "timeout" },
];
console.log(samples.every((sample) => sample.status !== "failed") ? "pass" : "needs evidence");
```
```output
pass
```

#### Code After
```js run
const samples = [
  { sizeMb: 1, status: "passed" },
  { sizeMb: 20, status: "timeout" },
];
const requiredSizes = [1, 20];
function assess(results) {
  const passed = requiredSizes.every((sizeMb) =>
    results.some((sample) => sample.sizeMb === sizeMb && sample.status === "passed")
  );
  return passed ? "pass" : "needs evidence";
}
console.log(assess(samples));
console.log(assess([]));
```
```output
needs evidence
needs evidence
```

#### Trade-off
Điều kiện chặt giúp tránh nhận phương án quá sớm. Nếu giới hạn chỉ nhằm giữ timebox của spike, timeout cho biết chưa có kết quả. Nếu đó cũng là deadline bắt buộc của sản phẩm trong điều kiện thử đại diện, mẫu đã vi phạm tiêu chí thời gian.

#### Prevention
Kiểm các nhánh đã đạt, thất bại, chưa chạy và hết thời gian. Xác nhận danh sách mẫu bắt buộc có đủ kết quả trước khi dùng `every`.

#### Interview Answer
Tôi sẽ hỏi deadline đó là giới hạn của Spike hay yêu cầu của sản phẩm. Ở cả hai trường hợp, timeout không đủ để báo pass. Tôi ghi riêng mẫu 20 MB rồi chốt có thu hẹp phạm vi hay cần thử hướng khác.

### Case: Buổi onboarding kết thúc khi mentor vẫn tự làm toàn bộ trace
> group: process | tech: mentoring | priority: P2 | project: -

#### Scenario
Case minh họa: Một buổi onboarding về luồng lưu dữ liệu kết thúc sau khi mentor demo. Bài tập tiếp theo yêu cầu xác định API được gọi khi đổi bộ lọc.

#### Symptom
Lúc làm bài tập, người học dừng ở component và chưa chỉ ra cách tìm request trong môi trường test.

#### Root Cause
Điều kiện kết thúc chỉ ghi mentor đã demo. Người học chưa thực hành đường tương tự để lộ điểm vướng.

#### Reproduction
Dùng hai mô tả buổi học dưới. Demo ca đầu rồi giao ca khác, để người học tự mở công cụ theo dõi request và giải thích kết quả.

#### Debugging
Hỏi họ đang tìm từ điểm nào và dựa vào dấu hiệu nào. Xác định bước thiếu là nhận biết handler hay quan sát request thực tế.

#### Tools
Checkout test, DevTools Network, debugger và bài tập ngắn có đầu ra mong đợi.

#### Solution
Giữ phần demo. Thêm một lượt thực hành do người học điều khiển, với tiêu chí đầu ra rõ.

#### Code Before
```text
Mentor demo từ nút Lưu đến request và handler.
Kết thúc khi mentor đã demo xong.
```

#### Code After
```text
Mentor demo từ nút Lưu đến request và handler.
Kết thúc khi người học tự tìm request đổi bộ lọc và chỉ đúng handler cùng dữ liệu gửi.
```

#### Trade-off
Thực hành mất thêm thời gian nhưng giúp quan sát chỗ cần hỗ trợ. Nếu ca quá khó, giảm phạm vi còn một thao tác và một endpoint.

#### Prevention
Đặt một tiêu chí có thể quan sát cho mỗi buổi. Dùng nhiệm vụ gần giống để kiểm khả năng chuyển cách làm sang tình huống khác.

#### Interview Answer
Nếu hướng dẫn đường gọi từ UI, tôi sẽ làm mẫu một lần rồi để người học tự trace một request khác. Tôi xem họ tìm đúng handler và dữ liệu chưa, rồi phản hồi ở bước họ đang kẹt.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Agile/Scrum | Technical Skills | — | Có trong Technical Skills. CV không ghi nghi thức Scrum cụ thể theo dự án. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về Scrum Guide, roles và events. |
| Estimation | Technical Skills + Experience | — | Estimate công việc bằng story points tại TPS Software, không gắn dự án cụ thể. | Có minh chứng dự án | Kể cách ước lượng tương đối. Chỉ điền ví dụ thực tế khi nhớ rõ phạm vi và giả định. |
| Technical Feasibility Analysis | Technical Skills | — | Có trong Technical Skills, không gắn dự án cụ thể. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về spike, corpus và tiêu chí quyết định. |
| Mentoring | Technical Skills + Experience | — | Đào tạo thành viên mới tại TPS Software, không gắn dự án cụ thể. | Có minh chứng dự án | Nêu cách hướng dẫn và xác nhận hiểu bài. Chuẩn bị chi tiết thật nếu muốn kể một buổi cụ thể. |

## english

### EN: What is a story point?

**VI:** Story point là gì?

**Answer:** A story point helps a team compare the size of work items. I would compare a new item with one the team already knows.

**Answer VI:** Story point giúp team so kích thước các hạng mục. Tôi sẽ so một mục mới với mục team đã biết.

**Vocabulary:** size /saɪz/ kích thước, compare /kəmˈpɛr/ so sánh

**Grammar:** `Help + tân ngữ + động từ nguyên mẫu` diễn tả hỗ trợ làm một việc.

### EN: What is the purpose of a Sprint Goal?

**VI:** Sprint Goal dùng để làm gì?

**Answer:** It gives the team one goal for the Sprint. The team can use it when it needs to adjust the plan.

**Answer VI:** Nó cho team một mục tiêu cho Sprint. Team có thể dùng mục tiêu đó khi cần điều chỉnh kế hoạch.

**Vocabulary:** purpose /ˈpɝpəs/ mục đích, adjust /əˈdʒʌst/ điều chỉnh

**Grammar:** `Give + người nhận + vật` trong `gives the team one goal` diễn tả điều team nhận được.

### EN: How would you estimate work across the UI and API?

**VI:** Bạn sẽ ước lượng việc trải qua cả UI và API thế nào?

**Answer:** I would first agree on what the user should see. Then I would check the UI, API, and data changes before comparing the task with a known story.

**Answer VI:** Tôi sẽ thống nhất trước người dùng cần thấy gì. Sau đó tôi sẽ kiểm các thay đổi ở UI, API và dữ liệu trước khi so với một story đã biết.

**Vocabulary:** estimate /ˈɛstəˌmeɪt/ ước lượng, agree /əˈɡri/ thống nhất

**Grammar:** `Before + V-ing` nối hai bước theo thứ tự.

### EN: What should a technical spike deliver?

**VI:** Một spike kỹ thuật cần giao đầu ra gì?

**Answer:** It should answer a clear question in a short time. I would share the samples, the results, and what the team can decide from them.

**Answer VI:** Nó cần trả lời một câu hỏi rõ trong thời gian ngắn. Tôi sẽ chia sẻ mẫu, kết quả và điều team có thể quyết định dựa trên chúng.

**Vocabulary:** sample /ˈsæmpəl/ mẫu, decide /dɪˈsaɪd/ quyết định

**Grammar:** `Should + động từ nguyên mẫu` diễn tả kỳ vọng.

### EN: How do you explain a change to a delivery forecast?

**VI:** Bạn giải thích thế nào khi dự báo giao hàng thay đổi?

**Answer:** I would explain what we learned and how it affects the plan. For example, a missing API may delay an otherwise small task.

**Answer VI:** Tôi sẽ giải thích điều team vừa biết và điều đó ảnh hưởng kế hoạch thế nào. Ví dụ, thiếu API có thể làm chậm một task vốn nhỏ.

**Vocabulary:** forecast /ˈfɔrˌkæst/ dự báo, delay /dɪˈleɪ/ trì hoãn

**Grammar:** `May + động từ` chỉ hệ quả có khả năng xảy ra.

### EN: How would you check that a new team member can trace a request?

**VI:** Bạn kiểm thành viên mới đã tự lần được một request như thế nào?

**Answer:** I would show one example and give them a similar task. I would ask them to find the request and explain which handler receives it.

**Answer VI:** Tôi sẽ làm mẫu một ví dụ rồi giao cho họ bài tương tự. Tôi sẽ yêu cầu họ tìm request và giải thích handler nào nhận request đó.

**Vocabulary:** trace /treɪs/ lần theo, similar /ˈsɪmələr/ tương tự

**Grammar:** `Ask + người + to + động từ` nêu hành động được yêu cầu.

## quick-review

### Key concepts

- Agile dùng phản hồi để điều chỉnh. Scrum có Sprint Goal, Increment và tiêu chuẩn hoàn tất để kiểm tiến độ và chất lượng.
- Story points so độ lớn tương đối trong một team. Dự báo còn dựa vào năng lực, lịch sử và phụ thuộc của kỳ giao.

### Mechanisms

- Từ kết quả người dùng cần thấy, lần qua UI, API, dữ liệu và phần kiểm. Dùng story tham chiếu để so khác biệt.
- Spike chốt câu hỏi, timebox, corpus và tiêu chí trước khi chạy. Ghi đủ cả bằng chứng và phần chưa biết.

### Common mistakes

- Quy đổi điểm thành giờ bằng một hệ số cố định rồi bỏ qua năng lực của kỳ tới.
- Đếm nút mới trên UI và bỏ sót hành vi dữ liệu cùng quyền tại API.
- Vội kết luận sau khi thử mẫu thuận lợi hoặc mentor đã demo xong.

### Production solutions

- Ghi giả định kèm estimate. Khi phát hiện ẩn số giữa Sprint, thảo luận phạm vi với Product Owner dựa trên Sprint Goal.
- Dùng mẫu đại diện theo nhóm rủi ro và xác định phần nào đã được kiểm trước khi chọn phương án.
- Khi mentoring, làm mẫu một ca và để người học tự giải thích một ca khác có đầu ra quan sát được.

### Interview keywords

- Scrum accountabilities, Sprint Goal, Definition of Done, relative sizing, delivery forecast, timeboxed spike, mentoring.

### Câu hỏi đào sâu

- Nếu scope kỹ thuật và điểm không đổi nhưng người review API nghỉ, cập nhật dự báo thế nào?
- Liệu một spike chỉ đủ kiểm tài liệu text có thể giúp chốt một lát sản phẩm hẹp hơn? Bạn cần bằng chứng gì?
