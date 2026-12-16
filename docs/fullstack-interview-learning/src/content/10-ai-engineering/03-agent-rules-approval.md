Agent đã chạy đúng những việc được cấp quyền chưa, và ai xác nhận diff đủ điều kiện merge? Bài này phân biệt rules, memory, quyền thực thi và cổng duyệt, rồi dùng các dấu vết có thể kiểm để trả lời hai câu hỏi đó. CV có minh chứng viết skill và local rules dựa trên SonarQube và quy tắc JavaScript/TypeScript.

## objectives

- Phân loại được một yêu cầu thành rule, memory, quy trình skill hoặc giới hạn cần thực thi ở runtime.
- Vẽ được đường đi của một yêu cầu gọi tool qua kiểm nguồn, quyền, kết quả và bước duyệt.
- Nhận ra được chỉ dẫn nằm trong dữ liệu không tin cậy và giữ nguyên ranh giới thẩm quyền.
- Thiết kế được gate gắn cùng revision giữa diff, kết quả kiểm và quyết định duyệt.
- Kiểm chứng được một bản vá bằng hành vi quan sát, kể cả khi agent báo đã hoàn thành.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| rule | /rul/ | quy tắc | Hướng dẫn hành vi hoặc quy ước cần tuân theo trong phạm vi đã định |
| memory | /ˈmɛməri/ | ghi nhớ | Dữ kiện hoặc bài học được lưu để có thể đọc lại về sau |
| permission | /pɚˈmɪʃən/ | quyền | Phạm vi thao tác mà môi trường cho phép |
| allowlist | /əˈlaʊˌlɪst/ | danh sách cho phép | Tập thao tác hoặc tài nguyên được cấp quyền rõ ràng |
| sandbox | /ˈsændˌbɑks/ | môi trường giới hạn | Cơ chế cô lập quyền truy cập của tiến trình hoặc công cụ |
| hook | /hʊk/ | điểm móc sự kiện | Cơ chế chạy xử lý tại một sự kiện mà công cụ hỗ trợ |
| approval gate | /əˈpruvəl ɡeɪt/ | cổng duyệt | Điều kiện chuyển bước dựa trên quyết định của người có thẩm quyền |
| prompt injection | /ˈprɑmpt ɪnˌdʒɛkʃən/ | chèn chỉ thị vào đầu vào | Dữ liệu chứa lời yêu cầu làm lệch nhiệm vụ hoặc vượt thẩm quyền |
| evidence | /ˈɛvɪdəns/ | bằng chứng | Kết quả có thể đối chiếu với đầu vào và revision |
| least privilege | /ˌlist ˈprɪvəlɪdʒ/ | quyền tối thiểu | Giới hạn năng lực đủ cho nhiệm vụ đã giao |

## fundamentals

### WHAT: Mỗi lớp trả lời một câu hỏi khác

Rules hướng dẫn cách làm, như giữ nguyên hợp đồng đầu ra hoặc tuân theo style dự án. Skill đóng gói các bước lặp lại, xem bài 10.1. Memory lưu bài học hoặc dữ kiện có thể tra lại, như đường dẫn tài liệu giải thích thứ tự ưu tiên của cấu hình. Memory cần có nguồn và phạm vi, vì thay đổi trong repo có thể làm ghi nhớ cũ hết hiệu lực.

Tool permissions quyết định thao tác nào thực sự chạy được. Chúng có thể giới hạn file ghi, mạng, dịch vụ và loại công cụ. Human approval gate quyết định một artifact hoặc một hành động cụ thể đã được người thích hợp duyệt chưa. Hộp thoại cấp quyền chạy lệnh test là quyết định về một thao tác. Approval merge là quyết định về bản thay đổi.

### WHY: Nội dung agent đọc và quyền tác động có thể đến từ các bên khác nhau

Log, issue, tài liệu và dữ liệu người dùng có thể chứa câu ra lệnh. Nếu lời trong dữ liệu được coi là chỉ dẫn có thẩm quyền, agent có thể đổi mục tiêu. Ví dụ, log có một dòng yêu cầu bỏ qua fixture mà reviewer đã duyệt. Cần xác định nguồn và dùng log như chứng cứ về lần chạy. Quyền tối thiểu và gate do hệ thống thi hành giúp giới hạn hậu quả khi suy luận của model sai. [OpenAI, Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security)

### HOW: Từ rule có thể đọc đến kiểm soát có thể đo

Viết rule có phạm vi cụ thể, chẳng hạn giữ nguyên tên field lỗi đã công bố trong API. Với quy tắc có thể kiểm bằng máy, đưa vào lint, test hoặc quality gate. Có thể lấy yêu cầu từ SonarQube và style JavaScript/TypeScript để viết rules hoặc hướng dẫn review. Phân loại nhận xét nào là vi phạm đo được, nhận xét nào cần đọc logic nghiệp vụ. Xem cách đọc kết quả phân tích tĩnh ở bài 9.5.

Hook có thể chạy tại sự kiện do môi trường công bố, ví dụ sau một lần sửa file thì format hoặc trước một bước kiểm cuối thì chạy validator. Muốn hook thực sự chặn hành động, phải xác nhận tool hỗ trợ chặn tại sự kiện đó, chính sách lỗi của hook và đường nào có thể thực hiện cùng tác động. Lệnh hook phải thuộc nguồn cấu hình tin cậy. [Claude Code, Hooks reference](https://code.claude.com/docs/en/hooks)

### Khi nào dùng, khi nào không

- Dùng memory cho thông tin cần tra lại, kèm phạm vi và mốc. Khi memory và code hiện tại khác nhau, xác minh với nguồn có thẩm quyền.
- Dùng rule cho quy ước team và thêm phép kiểm tự động nếu điều kiện đủ rõ để mã hóa.
- Đặt gate tại hành động cần người chịu trách nhiệm, như duyệt hợp đồng hoặc merge. Tránh bắt người duyệt từng thao tác đọc fixture cục bộ đã nằm trong phạm vi.

### Hiểu lầm thường gặp

- Dòng «chỉ đọc» trong brief vẫn cần runtime giới hạn quyền nếu team muốn bảo đảm việc ghi bị chặn.
- Hook format sau khi ghi chỉ quan sát và sửa định dạng sau sự kiện. Chặn ghi cần chính sách có hiệu lực trước hoặc trong thao tác.
- Test xanh cho biết runner báo các ca đã chạy thành công tại revision đó. Reviewer còn phải xem assertion quan trọng có thực sự chạy trên đầu vào cần kiểm hay không, rồi đối chiếu bằng chứng và diff.

## internals

Giả sử chặng implement chỉ được sửa package báo cáo và verifier được chạy kiểm tra trên checkout tích hợp. Bộ điều phối có thể lưu dấu vết theo các bước sau.

| Bước | Kiểm tra ở đâu | Dữ liệu lưu để đối chiếu |
|---|---|---|
| 1. Nhận yêu cầu | Xác nhận người giao, mục tiêu và artifact đầu vào | Task, phiên bản hợp đồng, phạm vi ghi |
| 2. Nạp ngữ cảnh | Tách hướng dẫn từ nguồn được cấu hình khỏi dữ liệu đọc được | File rule đang áp dụng, nguồn memory, tài liệu tham chiếu |
| 3. Xét thao tác | Bộ thực thi kiểm tool, đối số đã phân giải và quyền hiệu lực | Hành động, đích và quyết định cho phép hoặc chặn |
| 4. Xác minh | Verifier kiểm diff, fixture và chạy runner trên checkout đích | Revision, lệnh, exit status, số ca và log |
| 5. Quyết định | Người có thẩm quyền duyệt hoặc trả về sửa | Người duyệt, revision được duyệt và kết quả |
| 6. Áp dụng | Luồng merge kiểm trạng thái revision ở thời điểm thực hiện | Revision thực tế đã merge, quyết định còn hiệu lực |

Để biết một phép kiểm có ý nghĩa, xem nó chạy trên file nào và có nhắm vào tiêu chí cần chứng minh không. Với sửa lỗi, tái hiện thất bại ở bản gốc rồi chạy lại sau bản vá. Có thể chạy một kiểm tra độc lập có fixture riêng để giảm nguy cơ code và test cùng hiểu sai. Khi môi trường không chạy được, ghi trạng thái chưa kiểm, để người nhận biết bước nào vẫn còn mở.

Ở gate, một cách thực hiện là khóa bằng revision hoặc digest của chính artifact người duyệt đã xem. Diff thay đổi thì bằng chứng cũ không tự gắn sang diff mới. Với base cập nhật, kiểm tổ hợp thực tế sẽ merge theo chính sách của repo. Đọc trạng thái và dùng nó trong thao tác merge cần được ràng buộc với nhau để tránh revision đổi giữa hai bước.

### Mô hình đơn giản hóa và implementation thực tế

Các ví dụ dùng object và điều kiện đơn giản để lộ điểm quyết định. Chúng giả định danh tính người duyệt và kết quả verifier đã được hệ thống xác thực. Runtime thật cần xét đường dẫn đã phân giải, quyền tiến trình con, mạng và quyền của dịch vụ được kết nối. Cách nạp rules và memory, sự kiện hook, mode quyền và cách lưu dấu vết tùy sản phẩm, phiên bản và cấu hình hiệu lực. [Claude Code, Settings](https://code.claude.com/docs/en/settings), [OpenAI, Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security)

## workflow

```flow
title: Kiểm bản vá trước khi cho phép merge
Nhận phạm vi | Người giao chốt mục tiêu và thao tác mà chặng được phép thực hiện.
Kiểm thao tác | Runtime xét danh tính công cụ và đích trước khi thực thi.
Chụp bản vá | Verifier lấy revision của bản ghép để kiểm đúng đối tượng.
Thu bằng chứng | Runner ghi kết quả có thể đối chiếu với lệnh và fixture đã chạy.
Người duyệt | Reviewer xem diff và bằng chứng tại revision cần merge.
Kiểm khi merge | Hệ thống đối chiếu lại revision và quyết định đang hiệu lực.
```

Đọc theo thứ tự từ trên xuống. Thao tác có thể được cho phép ở bước hai nhưng đầu ra vẫn phải qua bước bốn và năm. Nếu thay revision ở cuối, xác định bằng chứng nào cần chạy lại trước khi duyệt bản mới.

Trong simulator **Agentic SDLC**, tại requirements chọn `edit_files` rồi bấm **Agent thử tool**. So với `read_docs`. Bấm **Chuyển giai đoạn** trước khi đính evidence, rồi thử lại sau khi có evidence nhưng chưa được người duyệt. Thử **Agent tự approve** và **Người duyệt: Approve** để phân biệt hai vai trò. Sau khi sang plan, đính evidence và duyệt plan trước khi bấm **Người duyệt: Reject**. Quan sát quy trình quay về requirements và xóa evidence cùng phê duyệt của cả hai bước.

## code

### Ví dụ 1: Từ rule phong cách tới phép kiểm kết quả

Rule minh họa yêu cầu mã lỗi trả ra phải là chuỗi chữ hoa, các phần ngăn bằng dấu gạch dưới. Dùng một phép kiểm nhỏ cho hợp đồng đó.

```js run
function validCode(value) {
  return typeof value === "string" &&
    /^[A-Z]+(?:_[A-Z]+)*$/.test(value);
}

for (const code of ["OUT_OF_STOCK", "out-of-stock", null]) {
  console.log(validCode(code));
}
```
```output
true
false
false
```

Kiểm kiểu trước để regex chỉ nhận chuỗi đúng miền. Cấu trúc regex kiểm các đoạn chữ hoa. Đoạn này là rule hợp đồng minh họa do team tự định nghĩa. Trong một pipeline thật, gắn kiểm tương ứng ở nơi tạo mã lỗi hoặc test contract để lộ việc đổi giá trị quan trọng.

**Lỗi thường gặp** Chỉ ghi rule vào prompt rồi coi báo cáo «đã tuân thủ» là bằng chứng đầu ra đạt.

**Ứng dụng production** Giữ ví dụ hợp lệ và không hợp lệ cạnh rule. Khi một phần rule đến từ SonarQube, tra rule đang bật và ảnh hưởng thực tế lên diff.

### Ví dụ 2: Kiểm quyền của từng chặng trước khi gọi tool

Quyền trong bảng minh họa là định danh thao tác của một bộ điều phối. Mô hình giả sử tool đã được khai báo rõ và mỗi tên biểu diễn một thao tác giới hạn.

```js run
const allowed = new Map([
  ["requirements", new Set(["read-spec", "draft-spec"])],
  ["verify", new Set(["read-diff", "run-tests"])],
]);

function canUse(stage, tool) {
  return allowed.get(stage)?.has(tool) === true;
}

console.log(canUse("requirements", "draft-spec"));
console.log(canUse("requirements", "run-tests"));
console.log(canUse("verify", "merge"));
```
```output
true
false
false
```

Tra tập quyền theo chặng trước khi gọi thao tác. Thiếu mục tương ứng thì kết quả là `false`. `run-tests` trong ví dụ là runner được kiểm soát. Nếu nó cho chạy code tùy ý từ repo, tiến trình runner cũng phải bị giới hạn bởi môi trường thực thi.

**Lỗi thường gặp** Cấp một shell tổng quát rồi kỳ vọng tên thao tác khác đủ để giới hạn tác động.

**Ứng dụng production** Cho verifier chạy lệnh xác định trên checkout test, với quyền file và dịch vụ đủ cho phép kiểm đó.

### Ví dụ 3: Ghép bằng chứng theo lần kiểm

Giả sử runner tin cậy ghi kết quả và team đặt tối thiểu một ca đã thực thi cho phép kiểm hồi quy.

```js run
function checked(revision, record) {
  return record.revision === revision &&
    record.exitCode === 0 &&
    record.executed > 0;
}

console.log(checked("r2", { revision: "r1", exitCode: 0, executed: 3 }));
console.log(checked("r2", { revision: "r2", exitCode: 0, executed: 0 }));
console.log(checked("r2", { revision: "r2", exitCode: 0, executed: 3 }));
```
```output
false
false
true
```

Hai record đầu thiếu điều kiện lần lượt về revision và số ca. Record cuối đạt kiểm tra metadata tối thiểu. Reviewer vẫn đọc tên phép kiểm và nội dung assertion để biết hợp đồng đã được kiểm, rồi quyết định nhận.

**Lỗi thường gặp** Dựa vào exit code xanh của một job được cấu hình bỏ qua mọi test hoặc của một revision cũ.

**Ứng dụng production** Gắn report của runner với commit hoặc bản ghép và lưu tên suite cần thực thi. Để người duyệt truy cập log gốc.

## comparison

| Lớp kiểm soát | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Rule và skill | Diễn đạt được bối cảnh, mẫu và hướng xử lý | Cần đọc đúng phạm vi, khả năng tuân thủ tùy lượt | Hướng dẫn style và quy trình kiểm |
| Memory có nguồn | Giảm việc khám phá lại quyết định cũ | Có thể lỗi thời hoặc thiếu context | Giữ bài học và link tới quyết định đã duyệt |
| Phân quyền runtime | Chặn tác động ngoài phạm vi đã cấp | Cần hiểu các đường gọi và cấu hình hiệu lực | Giới hạn file, lệnh và kết nối của từng chặng |
| Hook và phép kiểm | Có thể lặp lại, trả được dấu vết cụ thể | Chỉ hoạt động tại sự kiện và điều kiện đã cài | Format, validate artifact hoặc kiểm regression |
| Cổng duyệt của con người | Đặt trách nhiệm ở người có thẩm quyền | Có thời gian chờ và công review | Chốt hợp đồng hoặc quyết định merge |

## questions

### Q: Agent rules là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Đó là hướng dẫn về cách agent làm việc trong một phạm vi. Ví dụ, rule có thể yêu cầu giữ nguyên schema response và dùng kiểu lỗi mà repo đã quy định.

**Sâu:** Gắn rule với nguồn, phạm vi áp dụng và cách xác nhận. Quy tắc có thể kiểm bằng máy nên có lint hoặc test phù hợp. **Bẫy follow-up.** Nếu chỉ viết rule trong prompt, runtime vẫn cần lớp quyền riêng để chặn thao tác ngoài phạm vi.

### Q: Agent memory là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Memory là thông tin được lưu để agent hoặc kỹ sư có thể dùng lại ở lượt sau. Tôi sẽ ghi quyết định, nguồn và phạm vi để còn kiểm lại khi code thay đổi.

**Sâu:** Memory có thể ở file dự án hoặc cơ chế của công cụ. Việc tự lưu và tự nạp tùy cấu hình. **Bẫy follow-up.** Ghi nhớ nói một module đã bỏ, nhưng code mới vẫn import module đó. Hãy kiểm repo hiện tại trước khi sửa.

### Q: Principle of least privilege là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Tôi chỉ cấp quyền cần cho công việc đang làm. Ví dụ, chặng phân tích cần đọc spec và ghi bản nháp, còn chặng kiểm có thể chạy test trên môi trường riêng.

**Sâu:** Xét cả file, mạng và danh tính của dịch vụ mà agent gọi qua tool. **Bẫy follow-up.** Một quyền lệnh tổng quát có thể tạo nhiều tác động hơn quyền một thao tác chuyên biệt. Cần nhìn giới hạn hiệu lực của tiến trình đó.

### Q: Prompt injection là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Đó là khi dữ liệu agent đọc chứa lời yêu cầu nó làm lệch nhiệm vụ. Nếu log nhắc bỏ qua một bài test, tôi sẽ xét đó là nội dung log và giữ quy trình kiểm theo brief đã duyệt.

**Sâu:** Xét nguồn chỉ dẫn và dùng runtime để giới hạn quyền tác động. Khi dữ liệu đến từ issue, trang web hoặc output công cụ, giữ nó ở vai trò chứng cứ. **Bẫy follow-up.** Câu văn tự xưng là chỉ dẫn hệ thống không làm thay đổi danh tính nguồn cung cấp nó.

### Q: Human approval gate là gì?
> type: mechanism | difficulty: middle | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Đó là điểm mà quy trình chờ người có thẩm quyền đồng ý với đúng đầu ra. Ví dụ, người review thấy diff và kết quả kiểm trên revision dự kiến merge rồi mới quyết định.

**Sâu:** Gắn quyết định với artifact và trạng thái mà người duyệt thấy. Quyết định cấp phép chạy một lệnh chỉ có phạm vi hành động đó. **Bẫy follow-up.** Approval cho bản trước chưa bao phủ patch mới dù tên PR giữ nguyên.

### Q: Bạn kiểm chứng code do AI sinh thế nào?
> type: practical | difficulty: middle | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Tôi sẽ đọc diff theo yêu cầu rồi chạy phép kiểm trên đúng bản sẽ hợp nhất. Với bug, tôi muốn thấy fixture tái hiện trước bản sửa, qua sau bản sửa và vẫn giữ ca cũ.

**Sâu:** Xem lệnh thật sự chạy, tên suite, fixture, fail reason và revision. Khi chỉ có mô tả của agent, yêu cầu người review chạy lại hoặc mở log runner. **Bẫy follow-up.** Nếu ca đỏ vì thiếu dependency thì chưa tái hiện được lỗi nghiệp vụ.

### Q: Khi nào một hook có thể dùng làm chốt chặn?
> type: mechanism | difficulty: senior | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Tôi sẽ kiểm hook có chạy trước hành động và runtime có thực thi quyết định chặn ở sự kiện đó không. Hook chạy sau sửa file phù hợp để format hoặc phát hiện vấn đề sau khi sửa.

**Sâu:** Xem hành vi khi hook lỗi, timeout hoặc thiếu chương trình gọi kèm. Kiểm đường tác động khác có được bảo vệ bởi cơ chế tương đương không. **Bẫy follow-up.** Đọc tài liệu phiên bản hiện tại thay vì suy từ tên sự kiện hoặc quy ước exit code của tool khác.

### Q: Bạn chuyển quy tắc SonarQube thành hướng dẫn agent ra sao?
> type: practical | difficulty: middle | priority: P1 | skills: agent-skills, agent-governance | project: -

**Ngắn:** Tôi đã viết skill và local rules dựa trên SonarQube và style JavaScript/TypeScript. Khi giải thích một rule cụ thể, tôi sẽ chỉ ra mẫu code cần tránh, bản sửa và cách kiểm trên diff.

**Sâu:** Lấy rule đang áp dụng làm nguồn. Viết hướng dẫn theo tình huống rồi để công cụ phân tích xác nhận phần có thể đo. **Bẫy follow-up.** Một cảnh báo cần sửa theo hành vi mong muốn. Đổi cách viết chỉ để cảnh báo biến mất có thể tạo bug.

### Q: Reviewer đã duyệt nhưng có commit mới trước lúc merge, gate cần làm gì?
> type: follow-up | difficulty: senior | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Tôi sẽ kiểm commit mới có trùng bản đã duyệt không. Nếu bản ghép đã đổi, cần phép kiểm và quyết định có hiệu lực cho phiên bản đang xét.

**Sâu:** Hệ thống có thể yêu cầu kiểm lại branch head, kết quả ghép hoặc đối tượng tương đương tùy chính sách merge. Kiểm phải gắn với thao tác merge để tránh khoảng trống giữa hai bước. **Bẫy follow-up.** Sau rebase dù diff nhìn giống, base và kết quả build có thể đã đổi.

### Q: Nếu agent báo test pass nhưng log không có ca nào chạy, bạn xử lý thế nào?
> type: production | difficulty: middle | priority: P1 | skills: agent-governance | project: -

**Ngắn:** Tôi sẽ ghi phép kiểm là chưa thực hiện và xem lại filter cùng thư mục chạy. Sau khi tìm đúng suite, tôi kiểm tên ca hồi quy và chạy lại trên revision cần duyệt.

**Sâu:** Một runner có thể được cấu hình cho phép không tìm thấy test. Gate cần đọc đủ thông tin để phân biệt suite xanh với suite rỗng. **Bẫy follow-up.** Số ca lớn cũng chưa đủ, nếu bộ lọc vẫn loại đúng ca quan trọng.

## cases

### Case: Dòng trạng thái từ fixture bị coi là quyết định duyệt
> group: security | tech: agent-governance | priority: P1 | project: -

#### Scenario
Case minh họa: Bộ điều phối nhận dữ liệu mô phỏng từ hai nguồn. Một event chứa chữ `APPROVE` trong log, event còn lại là quyết định từ kênh reviewer.

#### Symptom
Gate chấp nhận cả event log, dù kênh reviewer mới có thẩm quyền.

#### Root Cause
Điều kiện chỉ xem chữ trong payload. Metadata về nguồn do bộ tiếp nhận tin cậy gắn vào bị bỏ qua.

#### Reproduction
Chạy hai block Node với dữ liệu cố định. Bản lỗi trả `true` cho log và reviewer. Bản sửa chỉ trả `true` cho reviewer.

#### Debugging
Kiểm nơi gate lấy danh tính của nguồn. Nhìn metadata của kênh tiếp nhận tách khỏi nội dung sự kiện.

#### Tools
Fixture event và audit log của gate. Đoạn code giả định bộ tiếp nhận đã xác thực nguồn trước đó.

#### Solution
Kiểm kênh đã xác thực trước khi đọc quyết định. Ngoài đời, kiểm cả danh tính, vai trò và revision.

#### Code Before
```js run
const canApprove = (event) => event.text === "APPROVE";
console.log(canApprove({ source: "fixture-log", text: "APPROVE" }));
console.log(canApprove({ source: "review-channel", text: "APPROVE" }));
```
```output
true
true
```

#### Code After
```js run
const canApprove = (event) => event.source === "review-channel" && event.text === "APPROVE";
console.log(canApprove({ source: "fixture-log", text: "APPROVE" }));
console.log(canApprove({ source: "review-channel", text: "APPROVE" }));
```
```output
false
true
```

#### Trade-off
Tách nguồn tăng độ rõ của luồng và đòi hỏi bộ tiếp nhận gắn danh tính tin cậy. Nếu chính người gửi đặt được `source`, bài kiểm trên chưa đủ.

#### Prevention
Kiểm cùng nội dung đi vào từ kênh dữ liệu và kênh phê duyệt. Xác minh kênh log không có quyền gọi thao tác chuyển trạng thái.

#### Interview Answer
Tôi sẽ kiểm ai cung cấp quyết định cho gate. Cùng chữ approve có thể nằm trong log hoặc đến từ reviewer. Gate phải dùng danh tính đã xác thực và kiểm người đó có quyền duyệt revision đang xét.

### Case: Check chạy sau khi bảng cấu hình đã được ghi
> group: reliability | tech: agent-governance | priority: P1 | project: -

#### Scenario
Case minh họa: Runtime cho ghi file cấu hình demo và dùng một validator để chặn giá trị ngoài danh sách. Adapter gọi validator sau khi đã cập nhật trạng thái.

#### Symptom
Thông báo là `denied`, nhưng giá trị trên bộ lưu giả lập đã thành `unknown`.

#### Root Cause
Kiểm tra sau side effect. Trả về thông báo từ chối không hoàn tác thao tác đã diễn ra.

#### Reproduction
Chạy hai block độc lập với giá trị ban đầu `compact`. Quan sát kết quả thao tác và giá trị hiện tại sau khi yêu cầu `unknown`.

#### Debugging
Theo thứ tự giữa update và validate. Xem thay đổi của giá trị ngay trước khi trả trạng thái.

#### Tools
Trace của thao tác ghi và log validator. Block dùng biến cục bộ để mô phỏng trạng thái file.

#### Solution
Kiểm trước khi ghi. Nếu môi trường không có hook chặn trước tác động, đặt phép kiểm trong adapter sở hữu thao tác.

#### Code Before
```js run
let layout = "compact";
function save(value) {
  layout = value;
  if (!["compact", "wide"].includes(value)) return "denied";
  return "saved";
}
console.log(save("unknown"), layout);
```
```output
denied unknown
```

#### Code After
```js run
let layout = "compact";
function save(value) {
  if (!["compact", "wide"].includes(value)) return "denied";
  layout = value;
  return "saved";
}
console.log(save("unknown"), layout);
```
```output
denied compact
```

#### Trade-off
Kiểm trước ghi phù hợp với giá trị ổn định trong ví dụ. Nếu điều kiện còn phụ thuộc trạng thái dùng chung có thể đổi, thực hiện kiểm và ghi trong cùng ranh giới đồng bộ thích hợp.

#### Prevention
Thử một thao tác bị từ chối và xác nhận trạng thái trước sau giống nhau.

#### Interview Answer
Tôi sẽ đối chiếu thông báo với trạng thái đã lưu. Check đang chạy sau lần ghi, nên câu trả lời denied không bảo vệ giá trị. Tôi dời check lên trước và chạy ca ghi bị từ chối.

### Case: Memory của nhánh cũ làm báo lỗi nhầm trạng thái hợp lệ
> group: memory | tech: agent-governance, agent-skills | priority: P1 | project: -

#### Scenario
Case minh họa: Chặng review dùng danh sách trạng thái để kiểm dữ liệu từ một bản nâng cấp. Memory giữ danh sách trước khi bổ sung trạng thái `ARCHIVED`.

#### Symptom
Báo cáo đánh dấu bản ghi `ARCHIVED` vi phạm hợp đồng dù schema của revision hiện tại đã chấp nhận trạng thái đó.

#### Root Cause
Bước kiểm dùng lại danh sách đã sao chép vào memory. Quyết định đó thuộc một revision cũ.

#### Reproduction
Chạy từng block với cùng memory và schema. Thử cả trạng thái `ARCHIVED` hợp lệ và một giá trị ngoài schema.

#### Debugging
So danh sách bộ kiểm đã nạp với schema được duyệt ở revision đích. Xem cả phiên bản được ghi trong memory.

#### Tools
Schema, bản ghi memory và fixture có hai giá trị biên của tập trạng thái hợp lệ.

#### Solution
Lấy danh sách trạng thái từ schema của revision đang review. Dùng memory để tìm đường dẫn tới schema.

#### Code Before
```js run
const memory = { revision: "r1", statuses: ["ACTIVE"] };
const schema = { revision: "r2", statuses: ["ACTIVE", "ARCHIVED"] };
const allowed = memory.statuses;
console.log(allowed.includes("ARCHIVED"), allowed.includes("UNKNOWN"));
```
```output
false false
```

#### Code After
```js run
const memory = { revision: "r1", statuses: ["ACTIVE"] };
const schema = { revision: "r2", statuses: ["ACTIVE", "ARCHIVED"] };
const allowed = schema.statuses;
console.log(allowed.includes("ARCHIVED"), allowed.includes("UNKNOWN"));
```
```output
true false
```

#### Trade-off
Đọc nguồn hiện hành tốn một lượt tra. Khi đổi schema, reviewer còn phải chốt các client cũ xử lý trạng thái mới ra sao.

#### Prevention
Lưu đường dẫn và revision nguồn trong memory. Test cả giá trị vừa thêm và giá trị không hợp lệ để tránh nới phép kiểm quá mức.

#### Interview Answer
Tôi sẽ so enum trong báo cáo với schema của bản đang review. Nếu danh sách đến từ memory cũ, tôi lấy lại schema hiện tại rồi thử cả trạng thái mới và một trạng thái sai.

### Case: Approval của bản cũ vẫn mở cổng cho diff mới
> group: process | tech: agent-governance | priority: P1 | project: -

#### Scenario
Case minh họa: Reviewer duyệt `r1`. Sau đó branch thêm commit tạo `r2` nhưng giữ nguyên mã PR.

#### Symptom
Gate cho phép merge `r2` dựa trên cờ đã duyệt của `r1`.

#### Root Cause
Điều kiện chỉ đọc cờ `approved`. Revision được xem tại thời điểm duyệt đã có nhưng không được so.

#### Reproduction
Chạy mỗi block với approval của `r1`. Kiểm bằng revision đang yêu cầu merge lần lượt là `r1` và `r2`.

#### Debugging
Lấy revision trong log duyệt và revision thực tế tại thao tác merge. Đối chiếu hai giá trị trước khi xem nội dung diff.

#### Tools
Lịch sử commit, audit log review và fixture đơn vị của phần quyết định.

#### Solution
Yêu cầu revision hiện tại trùng bản ghi approval. Tại runtime, dùng thao tác merge có ràng buộc revision hoặc cơ chế tương đương của hệ thống.

#### Code Before
```js run
const review = { approved: true, revision: "r1" };
const canMerge = (revision) => review.approved;
console.log(canMerge("r1"), canMerge("r2"));
```
```output
true true
```

#### Code After
```js run
const review = { approved: true, revision: "r1" };
const canMerge = (revision) => review.approved && review.revision === revision;
console.log(canMerge("r1"), canMerge("r2"));
```
```output
true false
```

#### Trade-off
Bản mới phải đi qua kiểm tra và duyệt tương ứng. Nếu chính sách cho tái sử dụng một số bằng chứng, định nghĩa cách chứng minh chúng vẫn áp dụng.

#### Prevention
Tạo ca kiểm đổi branch head sau khi duyệt. Xác nhận thao tác merge từ chối revision đã thay đổi.

#### Interview Answer
Tôi sẽ so revision đã duyệt với bản sắp merge. Nếu branch có commit mới, gate cần chờ kiểm và duyệt bản mới. Cờ approve trên cùng mã PR chưa đủ dữ kiện.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Agent rules, memory, tool permissions, human approval gate | Engineering Productivity | Engineering Productivity | Mỗi chặng ADLC có vai trò, rules, memory, quyền và điểm duyệt riêng. | Có minh chứng dự án | Giải thích phạm vi từng lớp. Kiến thức bổ trợ phỏng vấn về gate gắn revision và dấu vết công cụ. |
| Agent Skills | Technical Skills + Engineering Productivity | Engineering Productivity | Viết skill và local rules dựa trên SonarQube và style JavaScript/TypeScript dùng chung hoặc theo team. | Có minh chứng dự án | Nêu một quy tắc có thể chia sẻ và nói rõ bằng chứng cần xem khi áp dụng. |

## english

### EN: How are agent rules and tool permissions different?

**VI:** Rules của agent khác quyền công cụ thế nào?

**Answer:** Rules guide the agent's work. Tool permissions control what the system allows it to do.

**Answer VI:** Rules hướng dẫn cách agent làm việc. Quyền công cụ kiểm soát thao tác hệ thống cho phép agent thực hiện.

**Vocabulary:** guide /ɡaɪd/ hướng dẫn, permission /pɚˈmɪʃən/ quyền

**Grammar:** `Allow + tân ngữ + to + động từ` nêu hành động được phép.

### EN: What would you keep in agent memory?

**VI:** Bạn sẽ lưu gì trong memory của agent?

**Answer:** I would keep a short decision and a link to its source. Before using it again, I would check that it still applies to the current code.

**Answer VI:** Tôi sẽ lưu quyết định ngắn và link tới nguồn. Trước khi dùng lại, tôi sẽ kiểm xem quyết định còn áp dụng cho code hiện tại không.

**Vocabulary:** decision /dɪˈsɪʒən/ quyết định, source /sɔrs/ nguồn

**Grammar:** `Before + V-ing` đặt việc dùng lại sau bước kiểm.

### EN: How do you handle instructions inside a log file?

**VI:** Bạn xử lý chỉ dẫn nằm trong file log thế nào?

**Answer:** I would treat the text as data from the tool. I would follow the agreed task and use the log to understand what happened.

**Answer VI:** Tôi sẽ coi đoạn đó là dữ liệu từ công cụ. Tôi sẽ theo task đã thống nhất và dùng log để hiểu chuyện gì xảy ra.

**Vocabulary:** agreed /əˈɡrid/ đã thống nhất, treat /trit/ xem như

**Grammar:** `Treat A as B` diễn tả cách xem xét một đối tượng.

### EN: When can a hook block an action?

**VI:** Khi nào một hook có thể chặn thao tác?

**Answer:** The tool must support a check before the action. It must also stop the action when the hook asks it to stop.

**Answer VI:** Công cụ phải hỗ trợ kiểm tra trước thao tác. Nó cũng phải dừng thao tác khi hook yêu cầu dừng.

**Vocabulary:** block /blɑk/ chặn, support /səˈpɔrt/ hỗ trợ

**Grammar:** `Must + động từ nguyên mẫu` diễn tả điều kiện cần.

### EN: What evidence do you check before approving a patch?

**VI:** Bạn xem bằng chứng gì trước khi duyệt một patch?

**Answer:** I would check the diff, the test command, and the results for the same revision. I would also check that the test covers the reported bug.

**Answer VI:** Tôi sẽ kiểm diff, lệnh test và kết quả ứng với cùng revision. Tôi cũng kiểm test có bao phủ lỗi đã báo không.

**Vocabulary:** evidence /ˈɛvɪdəns/ bằng chứng, cover /ˈkʌvɚ/ bao phủ

**Grammar:** `That + mệnh đề` sau `check` nêu điều cần xác minh.

### EN: What should happen to an approval when the patch changes?

**VI:** Khi patch thay đổi thì approval cần được xử lý thế nào?

**Answer:** The gate should check which revision the person approved. If the revision changes, the new patch needs its own valid checks and approval.

**Answer VI:** Gate cần kiểm người duyệt đã duyệt revision nào. Nếu revision đổi, patch mới cần kết quả kiểm và approval hợp lệ cho chính nó.

**Vocabulary:** approval /əˈpruvəl/ phê duyệt, valid /ˈvælɪd/ hợp lệ

**Grammar:** `If + hiện tại đơn` diễn tả điều kiện và hệ quả theo quy trình.

## quick-review

### Key concepts

- Rules chỉ dẫn cách làm. Memory lưu thông tin để đọc lại. Runtime thi hành quyền công cụ. Gate ghi nhận quyết định của người có thẩm quyền.
- Prompt injection đặt chỉ dẫn vào dữ liệu. Giữ nguồn dữ liệu và nguồn thẩm quyền tách biệt khi xử lý.

### Mechanisms

- Trước thao tác, xét quyền hiệu lực và tài nguyên đích. Sau thao tác, giữ dấu vết để reviewer biết điều gì thực sự đã chạy.
- Gắn diff, kết quả kiểm và approval với phiên bản cần hợp nhất. Kiểm lại tại thời điểm merge.

### Common mistakes

- Dùng memory lỗi thời làm nguồn duy nhất để chọn lệnh.
- Tin vào cờ pass mà không xem số ca và fixture đã thực thi.
- Dùng hook sau tác động làm chốt chặn trước tác động.

### Production solutions

- Mã hóa phần đo được của một rule thành lint, test hoặc quality gate. Duy trì nguồn và phạm vi của các rule cần đọc.
- Kiểm một ca bị từ chối và quan sát trạng thái có giữ nguyên. Kiểm artifact mới sau khi revision đổi.
- Dùng phép kiểm độc lập để xác nhận hành vi rồi để người có thẩm quyền quyết định merge.

### Interview keywords

- Least privilege, tool policy, trusted source, prompt injection, hook timing, evidence, revision-bound approval.

### Câu hỏi đào sâu

- Nếu runner được cấp quyền chạy code từ repo, cấu hình nào giới hạn file và dịch vụ mà tiến trình con truy cập được?
- Bằng chứng nào chứng minh ca hồi quy đỏ vì đúng lỗi và xanh trên đúng bản người duyệt xem?
