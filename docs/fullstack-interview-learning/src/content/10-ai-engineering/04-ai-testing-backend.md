Khi agent chuyển test case của QC thành Jest hoặc viết backend, bạn kiểm thế nào để code và test không cùng hiểu sai yêu cầu? Bài này theo một quy tắc từ case nghiệp vụ tới assertion, rồi đọc diff backend qua các đường thành công và thất bại. CV ghi việc viết skill sinh test case theo định dạng QC, chuyển thành Jest, nghiên cứu thiết kế backend và review diff do agent tạo.

## objectives

- Chuyển được các bước QC thành arrange, act và assert với một expected result độc lập.
- Chọn được tầng test dựa trên hành vi cần quan sát ở hàm, adapter hoặc kho dữ liệu.
- Nhận ra được assertion tự tính đáp án, ca test bỏ qua kết quả bất đồng bộ và fixture thiếu biên.
- Review được một diff backend về API contract, dữ liệu hiện có và đường lỗi.
- Đề xuất được phép kiểm thất bại trước sửa và thành công sau sửa, kèm lý do thất bại.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| test oracle | /ˈtɛst ˌɔrəkəl/ | nguồn xác định đáp án | Căn cứ độc lập để đánh giá hành vi quan sát được |
| precondition | /ˌprikənˈdɪʃən/ | điều kiện trước | Trạng thái phải có trước khi thực hiện bước kiểm |
| assertion | /əˈsɝʃən/ | phép khẳng định | So kết quả quan sát với kỳ vọng |
| regression | /rɪˈɡrɛʃən/ | lỗi hồi quy | Hành vi đã đúng bị hỏng sau thay đổi |
| boundary value | /ˈbaʊndəri ˌvælju/ | giá trị biên | Giá trị ở hoặc gần chỗ quy tắc đổi kết quả |
| parameterized test | /pəˈræməˌtəˌraɪzd ˈtɛst/ | test theo bộ tham số | Chạy cùng logic kiểm trên nhiều dòng dữ liệu |
| integration test | /ˌɪntəˈɡreɪʃən ˈtɛst/ | test tích hợp | Kiểm hành vi khi nhiều thành phần thực sự nối với nhau |
| code review | /ˈkoʊd rɪˌvju/ | rà soát mã | Đối chiếu thay đổi với yêu cầu, caller và rủi ro |
| partial update | /ˈpɑrʃəl ˈʌpˌdeɪt/ | cập nhật một phần | Chỉ đổi các trường được chỉ định theo hợp đồng |
| invariant | /ɪnˈvɛriənt/ | bất biến | Điều kiện phải được giữ qua các đường thực thi |

## fundamentals

### WHAT: Sinh case và viết test là hai phép biến đổi

Từ yêu cầu nghiệp vụ, tạo các case có mã, điều kiện trước, dữ liệu, thao tác và kết quả mong đợi. Sau khi chốt ý nghĩa từng case, mới chuyển các trường đó sang mã Jest. Chẳng hạn, «phí bằng 0 khi tổng đơn từ 100 trở lên» cho ba đầu vào 99, 100 và 101. Đáp án đến từ quy tắc đã được xác nhận. Đọc implementation để tìm điểm gọi và thiết lập fixture.

### WHY: Code và test có thể cùng sai

Nếu agent sinh cả implementation và test từ một giả định sai, hai phần vẫn có thể khớp. Ví dụ, code dùng `total > 100` và test chỉ thử 99, 101. Suite xanh dù đơn 100 tính phí sai. Tương tự, khi tạo expected bằng chính helper đang test, lỗi sẽ xuất hiện đồng thời ở cả actual và expected. Một oracle độc lập và phép thử phá một điều kiện cụ thể giúp reviewer biết assertion thực sự bắt được lỗi.

### HOW: Giao nghiên cứu backend trước khi giao bản vá

Yêu cầu agent đọc tài liệu thư viện và phiên bản đang dùng, caller, schema dữ liệu và các ca thật có thể chia sẻ. Chốt interface giữa module, hợp đồng API, nghĩa của field vắng mặt và cách xử lý lỗi. Nhắc rõ việc nào cần nguyên tử và dữ liệu cũ nào vẫn phải đọc được. Sau đó giao từng phần có điểm kiểm, chẳng hạn thay adapter cập nhật ghi chú mà giữ field vắng mặt. Phần thiết kế module và API xem bài 4.6. Bài này tập trung vào bằng chứng để nhận diff.

Khi review, bắt đầu từ input đi qua validation, service, persistence rồi tới response. Chọn tầng test ở nơi quan sát được lỗi. Unit test xác nhận quy tắc tính phí. Test đường request xác nhận validation và cách ánh xạ lỗi. Test với storage thật trong môi trường test xác nhận hành vi phụ thuộc persistence. Xem bài 9.1 về chiến lược unit, integration và mock. Gate của bài 10.3 đảm bảo các phép kiểm có bằng chứng trên bản dùng để duyệt.

### Khi nào dùng, khi nào không

- Giao agent chuyển case đã duyệt thành bảng `test.each` khi mỗi dòng có đầu vào và kỳ vọng cụ thể.
- Giao agent đề xuất dữ liệu biên khi có rule nhưng chưa có test. Chốt case nào đúng với nghiệp vụ trước khi sinh assertion.
- Khi tính nguyên tử phụ thuộc database hoặc giao tác thật, dùng integration test phù hợp. Mock có thể kiểm lời gọi của service và lỗi đã giả lập.

### Hiểu lầm thường gặp

- Coverage cao cho biết code đã được thực thi theo phép đo của runner. Khả năng phát hiện lỗi còn phụ thuộc fixture và assertion.
- Có `expect` bên trong hàm async chưa đủ. Runner phải đợi kết quả qua promise được trả về hoặc `await`.
- Code review có thể bắt giả định sai về contract dù lint và test đều xanh. Ưu tiên caller bị ảnh hưởng và đường lỗi quan trọng.

## internals

Xét case từ QC về API phí giao hàng. Quy ước minh họa dùng tổng nguyên tính theo đơn vị tiền nhỏ nhất, phí `5` cho tổng dưới `100`.

| Bước | Dữ liệu vào | Kết quả và kiểm tra |
|---|---|---|
| 1. Đọc rule | Đơn từ 100 trở lên được miễn phí | Chốt `100` thuộc nhánh phí bằng 0 |
| 2. Chọn precondition | Giỏ hàng hợp lệ, tổng đã tính bằng số nguyên | Test phí nhận trực tiếp tổng, validation của request kiểm riêng |
| 3. Lập case | 99, 100, 101, mỗi đầu vào có ID riêng | Giá trị mong đợi lần lượt là 5, 0, 0 |
| 4. Sinh Jest | Mỗi dòng có action và expected riêng | `test.each` gọi hàm thật, assertion đọc kết quả trả về |
| 5. Kiểm sức bắt lỗi | Đổi tạm ngưỡng từ `>=` thành `>` trong bản thử | Ca 100 đỏ đúng vì phí 5 khác kỳ vọng 0 |
| 6. Review backend | Xem API dùng hàm và xử lý dữ liệu bất hợp lệ thế nào | Kiểm cả hành vi qua điểm vào trước khi nhận diff |

Các bước QC như «mở trang, nhấn Lưu, thấy thông báo thành công» đôi khi bao trùm nhiều thành phần. Nếu chuyển thành unit test service, cần ghi rõ assertion nào được kiểm ở service và phần UI nào còn cần test khác. Giữ ID case để reviewer nối về yêu cầu. Dùng fixture tách riêng cho từng test nếu có thao tác ghi. Tránh dùng dữ liệu từ một test để thiết lập kết quả của test khác.

Với backend, xem phần nào bị thay thế trong test. Ví dụ test gọi thẳng service bằng patch chỉ có `title`, nên có thể bỏ qua mapper HTTP đang chèn thêm `note: null`. Chốt nghĩa từng giá trị ở hợp đồng HTTP và kiểm patch được truyền tới kho lưu. JSON biểu diễn được `null` và cho phép bỏ hẳn trường. Dùng record đã có ghi chú để thấy rõ hai thao tác giữ nguyên và xóa.

### Mô hình đơn giản hóa và implementation thực tế

Ví dụ chức năng thuần và storage trong bộ nhớ tách riêng từng điều kiện cần kiểm. Runtime Jest thật quản lý lifecycle, mock và trạng thái bất đồng bộ của test. Đoạn dùng Jest chạy trong project test đã cấu hình module phù hợp. Một phép kiểm cần database hoặc HTTP thật phải chạy cùng adapter và cấu hình test tương ứng. [Jest, API](https://jestjs.io/docs/api), [Jest, Expect](https://jestjs.io/docs/expect)

## workflow

```flow
title: Từ yêu cầu QC tới review bản vá backend
Chốt yêu cầu | Xác nhận quy tắc tính phí và nghĩa chính xác của giá trị biên.
Ghi case QC | Gắn ID cho fixture, thao tác và expected result từ yêu cầu.
Sinh Jest | Chuyển mỗi case thành test gọi đúng tầng và đọc được kết quả.
Kiểm ca đỏ | Chạy trên bản lỗi để thấy mismatch đúng với tình huống QC.
Kiểm ca xanh | Chạy trên bản sửa và thử lại các hành vi cũ liên quan.
Review diff | Kiểm đường gọi công khai và dữ liệu ghi trước quyết định merge.
```

Đọc từ trên xuống. Nếu ca đỏ báo `module not found`, hãy làm cho phép kiểm chạy được trước khi kết luận đã tái hiện. Nếu ca 100 đỏ đúng vì phí sai, reviewer có bằng chứng để tập trung vào ngưỡng. Khi review bản ghép, kiểm cả nơi API gọi hàm và quy tắc cho đầu vào không hợp lệ.

## code

### Ví dụ 1: Chuyển bảng QC thành Jest

Đặt đoạn sau trong `fee.test.cjs` ở một project có Jest hỗ trợ test CommonJS và cấu hình nhận file đó. Chạy bằng runner Jest của project. Các trường expected lấy từ tiêu chí đã duyệt. Hàm được đặt cùng file để ví dụ tự đủ, còn test dự án sẽ import code cần kiểm.

```js
const { expect, test } = require("@jest/globals");

function shippingFee(total) {
  return total >= 100 ? 0 : 5;
}

test.each([
  ["QC-01", 99, 5],
  ["QC-02", 100, 0],
  ["QC-03", 101, 0],
])("%s: total %i has fee %i", (_id, total, expected) => {
  expect(shippingFee(total)).toBe(expected);
});
```

Kết quả mong đợi là ba test pass. Mỗi hàng tạo một test với mã dễ đối chiếu, gọi hàm trên một tổng cụ thể và so phí. Khi thử `>` trong bản tái hiện lỗi, QC-02 sẽ fail.

**Lỗi thường gặp** Viết expected bằng cùng biểu thức đã sao chép từ hàm tính phí.

**Ứng dụng production** Giữ ID khi chuyển case QC sang mã và review mọi thay đổi kỳ vọng dựa trên thay đổi nghiệp vụ.

### Ví dụ 2: Kiểm một thay đổi sai có chủ đích trên ngưỡng

Mô phỏng việc kiểm chất lượng bộ case bằng một thay đổi nhỏ đối với điều kiện qua biên. Chạy Node để quan sát ca nào phát hiện sai lệch.

```js run
const fixtures = [
  { id: "QC-01", total: 99, expected: 5 },
  { id: "QC-02", total: 100, expected: 0 },
  { id: "QC-03", total: 101, expected: 0 },
];
const candidate = (total) => total > 100 ? 0 : 5;

for (const { id, total, expected } of fixtures) {
  const actual = candidate(total);
  if (actual !== expected) console.log(id, "expected", expected, "actual", actual);
}
```
```output
QC-02 expected 0 actual 5
```

99 và 101 cho cùng kết quả ở cả hai điều kiện. 100 phân biệt được `>=` với `>`. Giữ phép thử sai có chủ đích trong bản tái hiện riêng. Khi đổi code sản phẩm thật, test chạy với implementation đã sửa.

**Lỗi thường gặp** Chọn lại fixture trong lúc đổi code, rồi mất trường hợp tách được hai hành vi.

**Ứng dụng production** Với thay đổi quan trọng, thử một đột biến nhỏ hoặc chạy lại test trên bản gốc để xem phép kiểm có phát hiện sai khác.

### Ví dụ 3: Đi qua cả đường lỗi của adapter

Service trả API response từ kết quả lưu. Chỉ báo thành công khi adapter hoàn tất. Mẫu không giả định mọi lỗi storage đều được ánh xạ cùng mã trong hệ thống thật.

```js run
async function saveNote(store, input) {
  const row = await store.save(input);
  return { status: 200, id: row.id };
}

const working = { save: async (row) => row };
const failing = { save: async () => { throw new Error("write failed"); } };
const input = { id: "R1", note: "updated" };

console.log(JSON.stringify(await saveNote(working, input)));
try {
  await saveNote(failing, input);
} catch (error) {
  console.log("failure:", error.message);
}
```
```output
{"status":200,"id":"R1"}
failure: write failed
```

Ca đầu xác nhận thành công sau khi `store.save` resolve. Ca hai gây lỗi tại ranh giới phụ thuộc và quan sát promise reject. Nếu handler thật có middleware ánh xạ lỗi, chạy thêm test request để quan sát status mà client nhận.

**Lỗi thường gặp** Mock luôn resolve rồi coi toàn bộ behavior của endpoint đã được kiểm.

**Ứng dụng production** Kiểm cả lỗi từ dependency và trạng thái còn lại sau lỗi. Với kho dữ liệu thật, dùng fixture test tách khỏi dữ liệu production.

## comparison

| Cách kiểm bản vá | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Jest unit theo bảng case QC | Đọc dễ, chạy nhanh, xác định hàng nào sai | Chỉ kiểm điểm gọi trong test | Giá trị biên và quy tắc tính toán |
| Test qua HTTP hoặc adapter | Kiểm validation, mapping và kiểu dữ liệu qua điểm vào thật | Cần thêm fixture và môi trường phù hợp | API contract, lỗi từ dependency và request cũ |
| Test tích hợp persistence | Thấy trạng thái dữ liệu sau tác động thật | Cần cô lập dữ liệu, setup và cleanup | Hợp đồng cập nhật một phần, constraints và transaction |
| Review diff theo luồng nghiệp vụ | Tìm giả định sai và chỗ test còn thiếu | Cần hiểu caller và dẫn chứng bổ sung | Bản vá agent đổi nhiều tầng hoặc có side effect |

## questions

### Q: Test case tốt gồm những gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: ai-testing | project: -

**Ngắn:** Tôi cần điều kiện trước, input, thao tác và kết quả quan sát được. Ví dụ, tổng đơn đúng 100 là input, tính phí là thao tác và phí bằng 0 là kỳ vọng.

**Sâu:** Gắn mã case với nguồn yêu cầu. Nếu kết quả phụ thuộc ngày hoặc trạng thái lưu, cố định điều kiện đó. **Bẫy follow-up.** «Hiển thị đúng» quá mơ hồ. Cần nói giá trị nào, ở đâu và trong trạng thái nào.

### Q: Test oracle là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: ai-testing, jest | project: -

**Ngắn:** Oracle là căn cứ để biết kết quả nào đúng. Khi kiểm phí giao hàng, tôi lấy expected từ quy tắc đã duyệt hoặc ví dụ được xác nhận trong spec.

**Sâu:** Một oracle có thể là đáp án cố định hoặc một bất biến độc lập, như trường không được gửi vẫn giữ giá trị sau update. **Bẫy follow-up.** Nếu expected gọi lại hàm đang test, test có thể pass dù chính hàm đó sai.

### Q: Jest dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: jest | project: -

**Ngắn:** Jest chạy test JavaScript và cho mình viết assertion, mô phỏng dependency và đọc kết quả. Tôi có thể dùng một bảng trong `test.each` để mỗi test case QC thành một lần kiểm dễ tìm.

**Sâu:** Khả năng chạy TypeScript, browser-like environment hoặc các kiểu module phụ thuộc cấu hình. **Bẫy follow-up.** Khi Jest báo một test pass, kiểm xem phần async đã được chờ và assertion đã chạy đúng đường chưa.

### Q: Bạn nhìn gì khi code review?
> type: fundamental | difficulty: middle | priority: P1 | skills: code-review | project: -

**Ngắn:** Tôi đọc yêu cầu rồi lần từ điểm vào qua phần thay đổi. Tôi xem hành vi với dữ liệu cũ, đường lỗi và mức bao phủ của test trước khi dành thời gian cho style.

**Sâu:** Với backend, xem contract, validate và persistence có chung giả định không. Nêu nhận xét ở dòng liên quan với cách tái hiện. **Bẫy follow-up.** Một diff nhỏ đổi hành vi mặc định có thể ảnh hưởng nhiều caller.

### Q: Bạn chuyển test case của QC sang Jest như thế nào?
> type: practical | difficulty: middle | priority: P1 | skills: ai-testing, jest | project: -

**Ngắn:** Tôi đã viết skill tạo test case theo định dạng QC và chuyển chúng thành Jest. Khi giải thích cách chuyển, tôi sẽ nối precondition với setup, action với lời gọi, rồi expected với assertion.

**Sâu:** Giữ mã case để so lại nguồn. Nếu một bước thao tác UI chuyển thành unit test, nêu chính xác logic nào được kiểm ở tầng đó. **Bẫy follow-up.** Thay một bước UI bằng gọi service làm thay đổi phạm vi bằng chứng.

### Q: Làm sao biết test do agent sinh bắt đúng lỗi?
> type: mechanism | difficulty: middle | priority: P1 | skills: ai-testing, jest | project: -

**Ngắn:** Tôi sẽ chạy cùng fixture trên code lỗi và code sửa. Tôi muốn ca đầu fail vì sai hành vi cần kiểm, rồi pass khi chỉ thay đúng chỗ gây lỗi.

**Sâu:** Có thể đưa lỗi nhỏ có chủ đích vào bản thử cô lập, ví dụ đổi dấu so sánh ở ngưỡng. Đọc message assertion để biết test bắt được đúng chênh lệch. **Bẫy follow-up.** Một lỗi import có thể làm ca đỏ trước cả khi vào mã cần kiểm.

### Q: Khi nào bạn dùng mock cho một backend test?
> type: practical | difficulty: middle | priority: P1 | skills: ai-backend, jest | project: -

**Ngắn:** Tôi sẽ mock dependency khi muốn ép một nhánh của service, chẳng hạn lưu thất bại, và kiểm cách service phản ứng. Nếu yêu cầu liên quan cách database ghi thật, tôi sẽ thêm test tích hợp.

**Sâu:** Đặt mock tại ranh giới phụ thuộc. Để phần logic cần chứng minh tiếp tục chạy và kiểm trạng thái hoặc kết quả ý nghĩa với caller. **Bẫy follow-up.** Mock trả thành công theo lập trình chưa chứng minh rollback hoặc constraint thật hoạt động.

### Q: Bạn giao agent viết backend khi chưa quen thư viện thế nào?
> type: production | difficulty: middle | priority: P1 | skills: ai-backend | project: -

**Ngắn:** Tôi sẽ nghiên cứu thư viện và tình huống production trước, rồi chốt đường đi qua module, API và dữ liệu. Khi giao phần code, tôi đưa hợp đồng và các ca cần kiểm, sau đó đọc diff.

**Sâu:** Đây là điểm liên hệ với mục Engineering Productivity. Với ví dụ mới, chọn một luồng nhỏ và kiểm cả hành vi thành công lẫn lỗi. **Bẫy follow-up.** Một API thư viện có trong tài liệu phiên bản khác có thể chưa dùng được trong project. Đối chiếu phiên bản repo.

### Q: API PATCH nhận field thiếu và field null, reviewer cần kiểm gì?
> type: follow-up | difficulty: middle | priority: P1 | skills: ai-backend, code-review | project: -

**Ngắn:** Tôi sẽ đọc hợp đồng để biết khi nào giữ giá trị cũ và khi nào xóa. Nếu field thiếu nghĩa là giữ, còn null nghĩa là xóa, test cần hai ca riêng trên một record đang có dữ liệu.

**Sâu:** Lần từ request qua validation và mapping đến storage. Một fallback như `input.note ?? old.note` gộp null với vắng mặt. **Bẫy follow-up.** Với media type hoặc endpoint khác, nghĩa có thể khác. Kiểm contract cụ thể.

### Q: Test async bị quên await có thể xanh như thế nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: jest, code-review | project: -

**Ngắn:** Nếu hàm test trả về trước khi promise assertion hoàn tất, runner có thể ghi xong test quá sớm. Tôi sẽ return chuỗi assertion hoặc await kết quả.

**Sâu:** Một lỗi đến sau còn có thể xuất hiện dưới dạng unhandled rejection hoặc bị gán sai test tùy môi trường. Giữ chuỗi promise trong vòng đời của test. **Bẫy follow-up.** Đánh dấu hàm test `async` tự nó vẫn có thể trả quá sớm nếu promise bên trong không được chờ.

## cases

### Case: Bộ kiểm số lượng chấp nhận chuỗi có ký tự thừa
> group: testing | tech: ai-testing, jest, ai-backend | priority: P1 | project: -

#### Scenario
Case minh họa: Adapter đọc số lượng từ tệp nhập liệu. Hợp đồng yêu cầu chuỗi chữ số thập phân biểu diễn số nguyên trong khoảng 1 đến 20. Các fixture ban đầu gồm chuỗi hợp lệ và chuỗi hoàn toàn là chữ.

#### Symptom
Chuỗi `"2x"` đi qua validation và trở thành số `2`.

#### Root Cause
`parseInt` đọc tiền tố số hợp lệ và dừng khi gặp ký tự ngoài hệ cơ số. Phép kiểm khoảng sau đó chỉ thấy giá trị 2. Fixture toàn chữ cho `NaN`, nên không lộ việc bỏ qua hậu tố.

#### Reproduction
Chạy từng block với `"2"`, `"2x"`, `"xx"`, `"21"` và số `2`. Bản sửa phải từ chối hậu tố và giá trị sai kiểu, đồng thời vẫn nhận chuỗi hợp lệ.

#### Debugging
Dừng ngay sau phép parse. So chuỗi đầu vào với số đã parse để biết lúc nào chữ `x` biến mất.

#### Tools
Node cho ca tái hiện, hợp đồng file nhập và test theo từng hàng dữ liệu.

#### Solution
Kiểm kiểu chuỗi trước khi dùng regex, vì `RegExp.test` có thể ép đầu vào thành chuỗi. Kiểm toàn bộ chuỗi là chữ số rồi giữ phép kiểm khoảng sau khi parse.

#### Code Before
```js run
function quantity(raw) {
  const value = Number.parseInt(raw, 10);
  return value >= 1 && value <= 20 ? value : "invalid";
}
console.log(["2", "2x", "xx", "21", 2].map(quantity).join(", "));
```
```output
2, 2, invalid, invalid, 2
```

#### Code After
```js run
function quantity(raw) {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return "invalid";
  const value = Number.parseInt(raw, 10);
  return value >= 1 && value <= 20 ? value : "invalid";
}
console.log(["2", "2x", "xx", "21", 2].map(quantity).join(", "));
```
```output
2, invalid, invalid, invalid, invalid
```

#### Trade-off
Kiểm chuỗi trước giúp làm rõ định dạng được hỗ trợ. Nếu hợp đồng cho phép khoảng trắng ở hai đầu, chốt bước trim tường minh và kiểm riêng hành vi đó.

#### Prevention
Giữ nhóm ca toàn chữ, toàn số, vừa số vừa chữ và số ngoài khoảng. So hợp đồng định dạng ở adapter với các fixture trước khi review code.

#### Interview Answer
Tôi sẽ in cả input lẫn kết quả parse. Nếu `2x` thành 2 thì kiểm khoảng vẫn cho qua. Tôi kiểm toàn chuỗi trước rồi chạy lại cả ca hợp lệ, sai định dạng và vượt giới hạn.

### Case: Expected checksum lấy từ hàm đang bị kiểm
> group: testing | tech: ai-testing, jest | priority: P1 | project: -

#### Scenario
Case minh họa: Quy tắc đã duyệt tính checksum bằng tổng hai số. Agent sinh phép kiểm nhưng dùng cùng hàm cho cả actual lẫn expected.

#### Symptom
Hàm trả 2 khi input là 3 và 1, trong khi probe báo pass.

#### Root Cause
Tính expected bằng cùng phép trừ sai. Assertion chỉ xác nhận hai lời gọi đồng nhất.

#### Reproduction
Chạy hai block với cùng implementation lỗi. Bản sau sửa oracle phải báo fail, vì lúc này mục tiêu là sửa bộ kiểm trước.

#### Debugging
Lần ngược nguồn của expected. Xác nhận kết quả đúng với bảng ví dụ đã duyệt.

#### Tools
Bảng case QC và phép so dùng Node. Trong Jest, phép so tương đương dùng `toBe(expected)`.

#### Solution
Dùng expected cố định từ case. Sau khi có ca đỏ đúng nguyên nhân, mới sửa hàm tính checksum.

#### Code Before
```js run
const checksum = (a, b) => a - b;
const actual = checksum(3, 1);
const expected = checksum(3, 1);
console.log(actual === expected ? "pass" : "fail");
```
```output
pass
```

#### Code After
```js run
const checksum = (a, b) => a - b;
const actual = checksum(3, 1);
const expected = 4;
console.log(actual === expected ? "pass" : "fail");
```
```output
fail
```

#### Trade-off
Đáp án tường minh giúp kiểm quyết định ở từng case. Nếu hợp đồng đổi, cập nhật fixtures sau khi người phụ trách xác nhận kết quả mới.

#### Prevention
Review nguồn của từng expected. Chạy lại phép kiểm trên bản lỗi để chứng minh fixture phân biệt được hành vi.

#### Interview Answer
Tôi sẽ xem expected đến từ đâu. Nếu nó gọi cùng hàm, hai phía có thể cùng sai. Tôi lấy đáp án từ case đã duyệt để test bắt được lỗi, rồi mới sửa implementation.

### Case: Test kết thúc trước assertion của tác vụ lưu
> group: testing | tech: jest, code-review | priority: P1 | project: -

#### Scenario
Case minh họa: Một test gọi hàm kiểm kết quả lưu bất đồng bộ, nhưng callback test bỏ quên promise trả về.

#### Symptom
Runner mô phỏng ghi `test finished` trước khi assertion được quan sát.

#### Root Cause
Callback trả `undefined`. Runner chỉ đợi được kết quả callback thực sự trả.

#### Reproduction
Chạy từng block. Fixture dùng một promise được mở sau khi runner gọi callback. So thứ tự hai dòng log.

#### Debugging
Kiểm kiểu giá trị trả về của callback và thời điểm promise resolve. Trong Jest thật, tìm `return` hoặc `await` tại nơi gọi assertion async.

#### Tools
Probe thứ tự microtask bằng Node. Đối chiếu cách báo hoàn thành test async của Jest. [Jest, Testing asynchronous code](https://jestjs.io/docs/asynchronous)

#### Solution
Return promise của `verify` để runner chờ xong. Trong test async có thể dùng `await verify()`.

#### Code Before
```js run
let finishSave;
const save = new Promise((resolve) => { finishSave = resolve; });
const verify = () => save.then((status) => {
  if (status !== "saved") throw new Error("save failed");
  console.log("assertion checked");
});
const testBody = () => { verify(); };
const execution = Promise.resolve(testBody()).then(() => console.log("test finished"));
await Promise.resolve();
finishSave("saved");
await execution;
```
```output
test finished
assertion checked
```

#### Code After
```js run
let finishSave;
const save = new Promise((resolve) => { finishSave = resolve; });
const verify = () => save.then((status) => {
  if (status !== "saved") throw new Error("save failed");
  console.log("assertion checked");
});
const testBody = () => { return verify(); };
const execution = Promise.resolve(testBody()).then(() => console.log("test finished"));
await Promise.resolve();
finishSave("saved");
await execution;
```
```output
assertion checked
test finished
```

#### Trade-off
Chờ promise làm lộ thao tác bị treo, thường biểu hiện qua timeout của runner. Fixture cần tự thiết lập đầu vào để không chờ tài nguyên ngoài không xác định.

#### Prevention
Rà các assert async trong review. Khi phù hợp, dùng cơ chế lint bắt promise bị bỏ quên.

#### Interview Answer
Tôi sẽ kiểm callback có return hoặc await promise cần xác minh không. Nếu runner hoàn thành trước assertion thì kết quả xanh không nói được phép kiểm async đã qua.

### Case: PATCH quên ghi chú vẫn xóa ghi chú đã lưu
> group: data-consistency | tech: ai-backend, code-review | priority: P1 | project: -

#### Scenario
Case minh họa: Endpoint nhận tiêu đề bắt buộc và field `note` tùy chọn. Khi `note` vắng mặt, hợp đồng yêu cầu giữ nguyên ghi chú. Client gửi request chỉ đổi tiêu đề.

#### Symptom
Tiêu đề đổi đúng nhưng `note` chuyển từ `"keep"` thành `null`.

#### Root Cause
Adapter dựng patch mặc định trường vắng mặt thành `null`. Storage xem `null` là lệnh xóa.

#### Reproduction
Chạy từng block với bản ghi có ghi chú. Thử body đổi tiêu đề, rồi body gửi `note: null` tường minh.

#### Debugging
Kiểm DTO sau parse và log patch ghi trong fixture. Xác nhận `note` vắng trước mapping nhưng xuất hiện sau mapping.

#### Tools
Fixture Node mô phỏng update và test tích hợp với storage test riêng.

#### Solution
Chỉ đưa `note` vào patch khi body thật sự có field đó. Giữ hợp đồng xóa bằng giá trị `null`.

#### Code Before
```js run
const row = { title: "Draft", note: "keep" };
function apply(body) {
  const patch = { title: body.title };
  patch.note = body.note ?? null;
  return { ...row, ...patch };
}
console.log(JSON.stringify(apply({ title: "Ready" })));
console.log(JSON.stringify(apply({ title: "Ready", note: null })));
```
```output
{"title":"Ready","note":null}
{"title":"Ready","note":null}
```

#### Code After
```js run
const row = { title: "Draft", note: "keep" };
function apply(body) {
  const patch = { title: body.title };
  if (Object.hasOwn(body, "note")) patch.note = body.note;
  return { ...row, ...patch };
}
console.log(JSON.stringify(apply({ title: "Ready" })));
console.log(JSON.stringify(apply({ title: "Ready", note: null })));
```
```output
{"title":"Ready","note":"keep"}
{"title":"Ready","note":null}
```

#### Trade-off
Mapping rõ field giữ được nghĩa của partial update. Với nhiều field, dùng một schema có thể biểu diễn rõ vắng mặt, null và giá trị hợp lệ thay vì nhân bản tùy tiện.

#### Prevention
Test qua handler bằng JSON thiếu field, JSON gửi null và JSON gửi chuỗi. Kiểm dữ liệu sau ghi, không chỉ status.

#### Interview Answer
Tôi sẽ đặt một record có ghi chú rồi gửi request chỉ đổi tiêu đề. Nếu note biến thành null ở lúc dựng patch, tôi sẽ sửa để field vắng mặt đi qua mà không phát sinh lệnh ghi.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| AI-generated Test Cases | Engineering Productivity | Engineering Productivity | Viết skill sinh test case theo định dạng chuẩn của QC và chuyển sang test tự động. | Có minh chứng dự án | Mô tả nguồn case và quy trình chuyển. Chuẩn bị ví dụ thật có thể chia sẻ. |
| AI-assisted Backend Development | Engineering Productivity | Engineering Productivity | Nghiên cứu thư viện, tình huống production và thiết kế module, API, database để định nghĩa skill viết backend và review code. | Có minh chứng dự án | Nêu cách chốt yêu cầu trước khi giao và kiểm đầu ra. |
| Jest | Technical Skills + Engineering Productivity | Engineering Productivity | Chuyển các case theo định dạng QC thành test Jest. | Có minh chứng dự án | Kiến thức bổ trợ phỏng vấn về test theo bảng, ca biên và assertion async. |
| Code Review | Technical Skills + Experience | Smart Hub, Engineering Productivity | Review frontend ở Smart Hub, giao code cho agent và xem từng diff. CV cũng ghi review và merge PR. | Có minh chứng dự án | Giải thích điểm kiểm khi nhận diff. Dùng case minh họa cho phần lỗi giả định. |

## english

### EN: How do you turn a QC case into a Jest test?

**VI:** Bạn chuyển case QC thành test Jest thế nào?

**Answer:** I would use the setup and input from the case. Then I would call the code and compare the result with the expected value.

**Answer VI:** Tôi sẽ dùng điều kiện chuẩn bị và đầu vào từ case. Sau đó tôi gọi code và so kết quả với giá trị mong đợi.

**Vocabulary:** setup /ˈsɛtˌʌp/ bước chuẩn bị, expected /ɪkˈspɛktɪd/ mong đợi

**Grammar:** `Then` đứng đầu câu để nối bước tiếp theo.

### EN: Where should a test get its expected result?

**VI:** Test nên lấy kết quả mong đợi từ đâu?

**Answer:** I would take it from an agreed requirement or an approved example. That gives me a result I can check against the code.

**Answer VI:** Tôi sẽ lấy nó từ yêu cầu đã thống nhất hoặc ví dụ đã duyệt. Nhờ đó tôi có kết quả để đối chiếu với code.

**Vocabulary:** requirement /rɪˈkwaɪrmənt/ yêu cầu, against /əˈɡɛnst/ đối chiếu với

**Grammar:** `Its` trong câu hỏi chỉ kết quả thuộc bài test đang nói đến.

### EN: Why do you test the exact boundary value?

**VI:** Vì sao bạn thử giá trị đúng tại biên?

**Answer:** Two rules can give the same result on either side of a limit. The value at the limit can show which rule the code uses.

**Answer VI:** Hai quy tắc có thể cho cùng kết quả ở hai phía của ngưỡng. Giá trị tại ngưỡng có thể cho biết code đang dùng quy tắc nào.

**Vocabulary:** exact /ɪɡˈzækt/ chính xác, limit /ˈlɪmət/ ngưỡng

**Grammar:** `Which rule the code uses` là câu hỏi gián tiếp theo sau `show`.

### EN: How do you make Jest wait for an async assertion?

**VI:** Làm thế nào để Jest chờ một assertion bất đồng bộ?

**Answer:** I would return the promise from the test or await it in an async test. Then the runner can wait for the assertion to finish.

**Answer VI:** Tôi sẽ return promise từ test hoặc await nó trong một test async. Khi đó runner có thể chờ đến khi assertion hoàn tất.

**Vocabulary:** promise /ˈprɑmɪs/ promise, assertion /əˈsɝʃən/ phép khẳng định

**Grammar:** `Wait for + danh từ + to + động từ` diễn tả chờ sự kiện hoàn tất.

### EN: What would you check in a partial update?

**VI:** Bạn kiểm gì ở một cập nhật một phần?

**Answer:** I would check what happens when a field is missing and when it is null. I would read the saved record after each request.

**Answer VI:** Tôi sẽ kiểm chuyện gì xảy ra khi thiếu trường và khi trường là null. Tôi sẽ đọc bản ghi đã lưu sau mỗi request.

**Vocabulary:** missing /ˈmɪsɪŋ/ vắng mặt, record /ˈrɛkɚd/ bản ghi

**Grammar:** `After each request` nêu thời điểm lặp lại việc đọc.

### EN: What do you review before accepting an AI-generated backend change?

**VI:** Bạn review gì trước khi nhận thay đổi backend do agent sinh?

**Answer:** I would follow the request from the API to the data store. I would check the error paths and read the tests for the main requirements.

**Answer VI:** Tôi sẽ lần request từ API tới kho dữ liệu. Tôi kiểm các đường lỗi và đọc test cho các yêu cầu chính.

**Vocabulary:** accept /əkˈsɛpt/ chấp nhận, path /pæθ/ đường đi

**Grammar:** `From A to B` diễn tả phạm vi của luồng đang xem.

## quick-review

### Key concepts

- Case QC giữ precondition, thao tác và expected. Test biến chúng thành setup, lời gọi và assertion ở một tầng xác định.
- Oracle lấy từ yêu cầu hoặc bất biến độc lập. Code dùng oracle để so sau khi chạy, và một lần so đạt chỉ nói về ca đã thực hiện.

### Mechanisms

- Dùng case ID để nối từng test với nguồn. Thử tại ngưỡng và hai phía khi quy tắc đổi nhánh.
- Với async, return promise hoặc await để runner chờ. Kiểm đường lỗi, dữ liệu ghi và kết quả caller quan sát.

### Common mistakes

- Sinh code và expected từ một giả định chung rồi chỉ kiểm chúng khớp nhau.
- Test helper mà bỏ qua mapping ở adapter đang phục vụ request.
- Dùng mock làm bằng chứng cho hành vi riêng của persistence.

### Production solutions

- Chạy đỏ trên bản tái hiện và đọc đúng nguyên nhân. Chạy xanh trên bản sửa, giữ ca cũ để kiểm hồi quy.
- Review input, validation, service, persistence và response theo cùng contract.
- Dùng bản ghi có giá trị đã lưu trong fixture test khi kiểm field thiếu so với null.

### Interview keywords

- QC case ID, oracle, boundary value, test.each, async assertion, integration, partial update.

### Câu hỏi đào sâu

- Nếu toàn bộ assertion cùng được sinh từ implementation, bạn sẽ lấy ví dụ độc lập ở đâu để xác minh oracle?
- Nếu test service kiểm mock đúng nhưng API vẫn xóa note, điểm nào trong mapping có thể sinh thêm field?
