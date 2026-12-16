Bạn chọn một hàm, một interface hay một pattern dựa vào dấu hiệu nào trong code? Bài này dùng TypeScript để phân tích tác động của việc thay một implementation, trừu tượng hóa một quy tắc và thêm một dependency. Các ví dụ đủ nhỏ để tự chạy và đủ cụ thể để trả lời follow-up trong cả frontend lẫn backend.

## objectives

- Giải thích từng chữ trong SOLID bằng một thay đổi nhìn thấy được ở caller hoặc test.
- Phân biệt một quy tắc bị lặp với hai đoạn code giống nhau do tình cờ.
- Chọn được giữa nhánh trực tiếp, Strategy và Factory từ yêu cầu hiện tại.
- Viết được Adapter và Decorator bằng kiểu hàm hoặc interface hẹp trong TypeScript.
- Phát hiện implementation đúng chữ ký nhưng vi phạm hành vi mà caller dựa vào.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| responsibility | /rɪˌspɑnsəˈbɪləti/ | trách nhiệm | Nhóm quyết định cùng chủ thể yêu cầu thay đổi |
| extension | /ɪkˈstɛnʃən/ | mở rộng | Thêm hành vi tại một điểm biến thiên đã xác định |
| substitution | /ˌsʌbstəˈtuʃən/ | thay thế | Đổi implementation trong khi caller vẫn dựa được vào hợp đồng |
| invariant | /ɪnˈvɛriənt/ | điều kiện bất biến | Điều kiện phải đúng tại các điểm hợp đồng quy định |
| segregation | /ˌsɛɡrəˈɡeɪʃən/ | tách theo nhu cầu | Giữ hợp đồng của caller đủ hẹp cho phần nó sử dụng |
| inversion | /ɪnˈvɝʒən/ | đảo chiều | Đặt abstraction làm dependency của logic và implementation chi tiết |
| abstraction | /æbˈstrækʃən/ | trừu tượng | Hợp đồng giữ lại những thuộc tính cần để sử dụng hành vi |
| strategy | /ˈstrætədʒi/ | chiến lược | Một cách thực hiện được thay qua cùng hợp đồng |
| adapter | /əˈdæptɚ/ | bộ chuyển đổi | Làm cho một API sẵn có phù hợp với API bên gọi mong đợi |
| decorator | /ˈdɛkəˌreɪtɚ/ | bộ bọc thêm hành vi | Bọc một implementation và giữ hợp đồng gọi của nó |
| factory | /ˈfæktəri/ | hàm tạo | Tập trung quyết định chọn và khởi tạo implementation |
| precondition | /ˌprikənˈdɪʃən/ | tiền điều kiện | Ràng buộc đầu vào hoặc trạng thái trước khi gọi |

## fundamentals

### WHAT: Đọc SOLID từ phía caller

| Nguyên tắc | Câu hỏi khi review | Ví dụ cụ thể |
|---|---|---|
| SRP, Single Responsibility Principle | Những ai có lý do khác nhau để yêu cầu sửa phần này? | Quy định tính phí và định dạng email có hai vòng thay đổi riêng. Tách hàm tính phí để sửa biểu mẫu email không đụng logic tính. |
| OCP, Open/Closed Principle | Có thể thêm hành vi nào mà vẫn giữ nguyên code dùng hành vi đó? | Thêm cách tính phí theo gói hợp đồng mà không sửa luồng tính tổng. Nơi chọn chính sách vẫn cần biết gói mới. |
| LSP, Liskov Substitution Principle | Đổi implementation thì lời hứa nào phải giữ? | Hàm đọc chấp nhận mọi ID hợp lệ và trả `null` khi thiếu bản ghi. Bản thay thế đòi tiền tố mới cho ID hoặc ném khi bản ghi thiếu sẽ phá vỡ cam kết. |
| ISP, Interface Segregation Principle | Caller cần dùng bao nhiêu hành vi của hợp đồng? | Báo cáo chỉ đọc `list`. Một nguồn read-only có thể triển khai hợp đồng ấy mà không cần giả lập `delete`. |
| DIP, Dependency Inversion Principle | Hợp đồng ổn định do nhu cầu của logic hay do API chi tiết quyết định? | Chức năng định giá phụ thuộc vào hàm đọc tỷ giá theo cặp tiền. File biết chi tiết SDK hiện thực hợp đồng đó, nơi khởi tạo truyền vào. |

SRP hỏi về lý do thay đổi. Một hàm nhiều bước vẫn có thể giữ một trách nhiệm. Với LSP, ngoài chữ ký cần xét tiền điều kiện, hậu điều kiện, invariant và các hành vi lỗi đã cam kết. Một implementation thay thế phải chấp nhận mọi đầu vào hợp lệ theo hợp đồng và giữ các đảm bảo mà caller dùng.

### WHY: Chi phí thật nằm ở những gì phải sửa đồng thời

DRY (Don't Repeat Yourself) muốn một quy tắc có một nguồn dễ kiểm chứng. Nếu preview và submit đều phải áp dụng cùng quy định dung lượng, thay đổi ngưỡng phải đi qua cùng quy tắc. Hai ngưỡng tình cờ cùng là 10 có thể khác chủ sở hữu, ví dụ chiết khấu và số lần thử. Gộp sớm sẽ buộc chính sách này chuyển động theo chính sách kia.

KISS (Keep It Simple) ưu tiên cách biểu diễn ít bước suy luận trong phạm vi bài toán. Hai nhánh rõ tên thường đủ nếu cùng một nơi sở hữu chúng. YAGNI (You Aren't Gonna Need It) đặt câu hỏi riêng về thời điểm đầu tư. Đợi đến khi có dạng mở rộng cụ thể trước khi xây registry plugin. Giữ test và code dễ thay đổi vẫn có ích ngay hôm nay. [Martin Fowler, Yagni](https://martinfowler.com/bliki/Yagni.html)

### HOW: Chọn pattern theo điểm biến thiên

Strategy cho phép đổi cách thực hiện. Factory tập trung việc chọn và tạo implementation khi việc khởi tạo đáng được gom. Adapter đổi hợp đồng để nối với code sẵn có. Decorator bọc thêm việc như ghi nhận lời gọi, với cùng hợp đồng quan sát từ caller. Tên pattern nói lên mục đích. Hàm, object literal hoặc class đều có thể biểu diễn các vai trò đó.

### Khi nào dùng, khi nào không

- Dùng nhánh hoặc hàm thuần cho quy tắc ngắn, có ít biến thể và test đủ gọn. Khi nhiều caller có cùng quy tắc, đưa nó về một hàm có tên nghiệp vụ.
- Tách Strategy khi luồng chung đứng yên và chính sách thực hiện phải thay độc lập. Nếu phải truyền object context chứa mọi thứ để mỗi strategy tự mò trường cần dùng, hãy xem lại hợp đồng.
- Thêm Adapter khi một hợp đồng bên ngoài khác với nhu cầu hiện tại. Giữ chuyển đổi thật sự có ý nghĩa. Cân nhắc bỏ wrapper chỉ lặp lại nguyên chữ ký và cách báo lỗi của thư viện.

### Hiểu lầm thường gặp

- DIP mô tả hướng phụ thuộc quanh abstraction. Dependency injection là kỹ thuật cung cấp dependency. Truyền `VendorSdk` vào constructor vẫn khiến use case biết kiểu cụ thể đó nếu nó gọi API riêng của SDK.
- Interface TypeScript kiểm khả năng gán theo cấu trúc. Cùng chữ ký vẫn có thể sai về đơn vị, lỗi, thứ tự gọi và việc ghi dữ liệu. Generic và narrowing xem bài 1.6.
- OCP nhắm tới một dạng thay đổi có căn cứ. Khi hợp đồng nghiệp vụ đổi, cập nhật abstraction và caller công khai là việc hợp lệ.

## internals

Giả sử một luồng đóng gói luôn chuẩn hóa số kiện rồi chọn cách báo phí theo hợp đồng vận chuyển. Hãy lần từ lựa chọn ở cấu hình đến lời gọi thật.

| Bước | Ai làm | Điều cần kiểm |
|---|---|---|
| 1. Đọc cấu hình | Nơi khởi tạo chương trình | Chuỗi đầu vào đã được kiểm thuộc danh sách hỗ trợ |
| 2. Lắp implementation | Factory hoặc nơi khởi tạo | Chọn hàm phù hợp và truyền input cố định như biểu phí |
| 3. Gọi hợp đồng | Luồng tính tổng | Truyền số kiện hợp lệ. Kiểu hàm mô tả input, tài liệu và test mô tả miền giá trị |
| 4. Thực thi | Strategy đã được chọn | Trả phí bằng cùng đơn vị và giữ quy ước về lỗi |
| 5. Dùng kết quả | Luồng tính tổng | Cộng phí vào subtotal theo hợp đồng, không cần hỏi danh tính strategy |

Khi có thêm một strategy, test có thể chạy chung bộ đầu vào hợp lệ qua mọi implementation. Với một hợp đồng phân loại kết quả như `found` và `missing`, test cả hai nhánh ở mỗi implementation. Decorator cũng phải qua những kỳ vọng này. Nếu decorator bắt lỗi rồi trả giá trị mặc định, caller sẽ quan sát một thay đổi về hợp đồng. Khi thêm logging, xác định cả lỗi từ chính logger sẽ ảnh hưởng thế nào đến thao tác chính.

Trong TypeScript, assignment có thể hợp lệ nếu các thành viên cần dùng khớp theo hệ thống kiểu cấu trúc. Với kiểu `(parcels: number) => number`, compiler kiểm được đối số và kết quả ở chỗ gọi. Cả số cent lẫn số dollar đều có thể có kiểu `number`. Kiểu `Promise<Item | null>` mô tả giá trị khi promise hoàn thành thành công. Promise vẫn có thể reject. Nếu hợp đồng đảm bảo trả `null` khi vắng bản ghi, cần giữ điều đó khi chuyển từ lưu trữ cục bộ sang gọi dịch vụ mạng. [TypeScript Handbook, Type Compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html)

### Mô hình đơn giản hóa và implementation thực tế

Trong sơ đồ, mỗi hộp đại diện cho một vai trò. Runtime trong các ví dụ chỉ tạo object và gọi hàm đã nhận. Type alias và interface được xóa khi phát mã JavaScript, nên input bên ngoài vẫn cần kiểm lúc chạy. Strategy và Factory là lựa chọn thiết kế. Ví dụ factory dùng một hàm tạo trực tiếp. Factory Method theo GoF đặt việc tạo sản phẩm vào một method có thể được lớp con thay thế. Decorator theo nghĩa pattern trong bài là một wrapper, còn cú pháp `@decorator` của TypeScript có quy tắc riêng. Bài 4.3 trình bày cách NestJS quản lý dependency injection khi có container. [GoF, ví dụ về factory method](https://www.informit.com/articles/article.aspx?p=1398599)

## workflow

```flow
title: Chọn cách sửa khi xuất hiện một biến thể mới
Xác định quy tắc | Ghi lại phần kết quả mà caller đang dựa vào, kể cả lỗi và đơn vị.
Liệt kê biến thể | Ghi các cách thực hiện đã có và yêu cầu thật sự sắp thêm.
Viết test hợp đồng | Dùng cùng bộ trường hợp biên cho các implementation cần thay thế nhau.
Chọn cách triển khai | Giữ nhánh trực tiếp nếu dễ hiểu hoặc tách Strategy khi mỗi cách thay độc lập.
Gắn ở nơi khởi tạo | Chọn implementation từ cấu hình đã kiểm và truyền vào caller.
Thử thêm một cách | So những file phải sửa và số bước cần theo để giải thích kết quả.
```

Đọc từ trên xuống khi review một yêu cầu mới. Bước cuối xác nhận điểm biến thiên vừa chọn có thực sự giảm chỗ cần đổi. Nếu phải mở nhiều helper chỉ để tìm nhánh đang dùng, ghi rõ nơi chọn implementation hoặc quay về cách biểu diễn trực tiếp hơn.

## code

### Ví dụ 1: Strategy đổi cách tính phí, giữ luồng tính tổng

Hai gói thật sự có biểu phí khác nhau. Mọi giá trị tiền trong ví dụ là cent và số kiện là số nguyên dương.

```ts run
type Quote = (parcels: number) => number;

const standard: Quote = parcels => 300 + parcels * 80;
const prepaid: Quote = parcels => parcels * 50;

function totalCents(itemsCents: number, parcels: number, quote: Quote) {
  return itemsCents + quote(parcels);
}

console.log(totalCents(2000, 2, standard));
console.log(totalCents(2000, 2, prepaid));
```
```output
2460
2100
```

Caller chọn chính sách rồi truyền hàm. `totalCents` lấy kết quả cùng đơn vị và cộng với giá hàng. Thêm chính sách thứ ba có thể giữ nguyên `totalCents` khi miền input và kết quả vẫn đáp ứng hợp đồng.

**Lỗi thường gặp** Để một strategy nhận số kiện và strategy khác hiểu cùng tham số là khối lượng. Hãy đặt tên đơn vị và kiểm hợp đồng trước khi gắn implementation.

**Ứng dụng production** Tách các công thức đang thay đổi độc lập. Đặt test cho biểu phí và test luồng tổng riêng để thấy phần nào sai.

### Ví dụ 2: Adapter giữ quy ước vắng dữ liệu của bên đọc

Một chức năng tra nhãn quy ước dùng `null` khi thiếu kết quả. Nguồn cũ trả mã trạng thái. Fixture chỉ có hai kết quả hợp lệ.

```ts run
type LegacyReply =
  | { status: 200; text: string }
  | { status: 404 };
type FindLabel = (id: string) => Promise<string | null>;

function adaptLabels(fetchLegacy: (id: string) => Promise<LegacyReply>): FindLabel {
  return async id => {
    const response = await fetchLegacy(id);
    return response.status === 404 ? null : response.text;
  };
}

const findLabel = adaptLabels(async id =>
  id === "A7" ? { status: 200, text: "Packing" } : { status: 404 }
);
for (const id of ["A7", "B2"]) {
  console.log(id, (await findLabel(id)) ?? "No label");
}
```
```output
A7 Packing
B2 No label
```

Adapter đợi kết quả của nguồn cũ. Nhánh `404` trả `null`. Ở nhánh `200`, discriminant `status` cho phép đọc `text`. Nếu nguồn reject do sự cố, `await` tiếp tục truyền lỗi.

**Lỗi thường gặp** Bắt mọi lỗi rồi trả `null`. Caller mất cách phân biệt bản ghi vắng mặt với nguồn đang gặp sự cố.

**Ứng dụng production** Chuyển lỗi vắng mặt theo hợp đồng của use case. Khi nối với HTTP thật, kiểm payload runtime và xử lý rõ nhóm lỗi còn lại.

### Ví dụ 3: Decorator đếm số lần thử mà vẫn truyền lỗi

Một công cụ muốn đếm số lần gọi gửi phiếu, kể cả lần thất bại. Hàm ghi nhận trong fixture là một phép tăng đồng bộ và không ném.

```ts run
type Send = (id: string) => Promise<string>;

function countAttempts(send: Send, recordAttempt: () => void): Send {
  return async id => {
    recordAttempt();
    return send(id);
  };
}

let attempts = 0;
const send: Send = async id => {
  if (!id) throw new Error("Missing id");
  return "Sent " + id;
};
const sendTracked = countAttempts(send, () => { attempts++; });

console.log(await sendTracked("A7"));
try {
  await sendTracked("");
} catch (error) {
  if (error instanceof Error) console.log(error.message);
}
console.log("attempts:", attempts);
```
```output
Sent A7
Missing id
attempts: 2
```

Wrapper đếm trước, rồi chuyển đúng ID vào hàm gốc. Kết quả thành công đi qua wrapper. Promise bị reject ở hàm gốc cũng làm promise của wrapper bị reject. Hợp đồng giữ kết quả và lỗi nhưng có thêm hoạt động ghi nhận đã được thiết kế.

**Lỗi thường gặp** Dùng cùng tên metric cho số lần thử và số lần thành công. Nếu muốn đếm thành công, phải đợi `send` hoàn tất và định nghĩa riêng cách xử lý lỗi ghi metric.

**Ứng dụng production** Thêm quan sát quanh một API ổn định. Kiểm xem thứ tự bọc có đếm cả cache hit hay chỉ những lần gọi thực.

### Ví dụ 4: Factory lắp formatter từ lựa chọn đã biết kiểu

Hàm tạo tập trung việc chọn dấu phân cách cho hai dạng dòng của công cụ nội bộ. Tên và giá trị ở đây là dữ liệu fixture không chứa ký tự phân cách.

```ts run
type Format = "pipe" | "tab";
type FormatRow = (id: string, quantity: number) => string;

function makeFormatter(format: Format): FormatRow {
  const separator = format === "pipe" ? "|" : "\t";
  return (id, quantity) => [id, quantity].join(separator);
}

console.log(makeFormatter("pipe")("A7", 3));
console.log(JSON.stringify(makeFormatter("tab")("A7", 3)));
```
```output
A7|3
"A7\t3"
```

Mỗi lần tạo giữ dấu phân cách của lựa chọn đó. Lúc format, caller dùng cùng chữ ký. Factory ở đây chỉ là hàm tạo formatter. Nếu dữ liệu thật được phép chứa dấu phân cách hoặc xuống dòng, định dạng phải có quy tắc mã hóa tương ứng.

**Lỗi thường gặp** Dùng `as Format` để ép một giá trị từ cấu hình. Chuỗi sai vẫn lọt đến nhánh mặc định. Kiểm giá trị ngoài hệ thống kiểu trước khi truyền vào factory.

**Ứng dụng production** Giữ một hàm dựng object hoặc closure khi nhiều caller cùng cần chính sách khởi tạo. Với một call site đơn giản, truyền trực tiếp cấu hình cũng đủ.

## comparison

| Cách xử lý | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Nhánh trực tiếp | Thấy mọi quyết định trong một chỗ | Phình ra khi mỗi công thức có nhiều điều kiện và thay đổi riêng | Hai quy tắc ngắn thuộc cùng luồng |
| Strategy | Cùng test hợp đồng cho nhiều cách thực hiện | Phải tra thêm nơi gắn implementation | Biểu phí, xếp hạng hoặc xử lý theo hợp đồng độc lập |
| Factory | Tập trung chọn và lắp dependency | Có thể che mất một lựa chọn vốn rõ tại caller | Cách khởi tạo cần cấu hình và được dùng lại |
| Adapter | Giữ caller ổn định khi hợp đồng nguồn khác | Phải duy trì chuyển đổi, kể cả semantics lỗi | Tích hợp SDK cũ hoặc đổi nhà cung cấp |
| Decorator | Thêm hành vi quanh thao tác với cùng chữ ký | Thứ tự wrapper và lỗi phụ có thể đổi hành vi | Ghi nhận, đo đếm hoặc bổ sung chính sách đã có hợp đồng rõ |

## questions

### Q: SOLID là gì?
> type: fundamental | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** SOLID là năm nguyên tắc giúp kiểm tra thiết kế khi code cần thay đổi. Tôi hỏi phần này có mấy lý do phải sửa, có thay được implementation không, và caller đang bị buộc biết bao nhiêu chi tiết. Các câu đó dẫn tới cách tách cụ thể.

**Sâu:** SRP nhìn lý do thay đổi, OCP nhìn điểm mở rộng, LSP nhìn khả năng thay thế, ISP nhìn nhu cầu của từng caller và DIP nhìn hướng phụ thuộc. **Bẫy follow-up.** Có interface và class chưa chứng minh nguyên tắc nào được đáp ứng. Hãy chỉ ra một thay đổi sẽ đi qua những phần nào.

### Q: DRY là gì?
> type: fundamental | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Tôi hiểu DRY là cùng một quy tắc nên có một nơi định nghĩa. Nếu cả trang nhập và bước ghi đều dùng cùng giới hạn, tôi muốn đổi giới hạn đúng một chỗ. Hai dòng hiện giống nhau vẫn có thể thuộc hai quy tắc riêng.

**Sâu:** Kiểm chủ sở hữu và điều kiện bắt buộc đổi cùng nhau. Nếu chính sách phát triển độc lập, giữ hai hàm có tên theo mục đích giúp mỗi bên đổi an toàn. **Bẫy follow-up.** Validate ở UI và backend phục vụ hai vai trò. UI phản hồi sớm, backend vẫn phải thực thi hợp đồng khi request đến.

### Q: KISS là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Tôi chọn cách dễ giải thích và dễ sửa trong phạm vi hiện tại. Nếu bài toán chỉ có hai trường hợp tính giá và mỗi công thức đều ngắn, tôi giữ hai nhánh rõ ràng rồi viết test. Người đọc sẽ thấy mỗi công thức được dùng khi nào.

**Sâu:** Đo độ dễ hiểu qua số quyết định mà người đọc phải lần theo. Một hàm trực tiếp có thể đơn giản hơn chuỗi registry, factory và proxy. **Bẫy follow-up.** Code ít dòng nhưng nhét nhiều điều kiện vào một biểu thức có thể khó kiểm hơn.

### Q: YAGNI là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Tôi chưa xây khả năng mở rộng chỉ vì nghĩ sau này sẽ cần. Nếu yêu cầu mới chỉ có một cách xuất dữ liệu, tôi làm cách đó và viết test cho hợp đồng. Khi có biến thể thật, tôi sẽ thấy điểm nào đáng tách.

**Sâu:** Một abstraction cho nhu cầu đoán trước tạo chi phí viết, đọc, test và bảo trì ngay bây giờ. Khi có dữ kiện về thay đổi sắp tới, cân đối với chi phí sửa sau. **Bẫy follow-up.** Đặt một biên kiểm thử cho I/O đang gây lỗi là nhu cầu hiện tại, dù mới có một implementation.

### Q: Strategy pattern là gì?
> type: mechanism | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Strategy để bên gọi dùng một hợp đồng và thay được cách thực hiện. Ví dụ luồng tổng tiền nhận một hàm tính phí, còn nơi khởi tạo chọn biểu phí. Thay công thức không bắt tôi sửa bước cộng tổng.

**Sâu:** Chốt miền hợp lệ, đơn vị đầu ra và lỗi trước khi tách. Một interface hẹp hoặc type hàm là đủ trong TypeScript. **Bẫy follow-up.** Một nhánh chọn strategy ở lúc khởi tạo vẫn hợp lệ. Giá trị nằm ở việc tách chọn chính sách khỏi thực thi luồng chung.

### Q: Dependency inversion và dependency injection khác gì nhau?
> type: mechanism | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Inversion trả lời logic nghiệp vụ dựa vào hợp đồng nào. Injection trả lời implementation đó được đưa vào theo cách nào. Tôi có thể truyền một hàm qua tham số và dùng hợp đồng hẹp của nghiệp vụ mà không cần container.

**Sâu:** Nếu use case nhận SDK cụ thể rồi gọi API riêng của SDK, nó có injection nhưng vẫn phụ thuộc chi tiết. Khi use case chỉ biết hợp đồng đọc giá, adapter thực thi hợp đồng và được truyền vào từ ngoài. **Bẫy follow-up.** Một interface sao y SDK vẫn có thể mang tất cả chi tiết của SDK vào use case.

### Q: Vì sao hai lớp cùng implement một interface vẫn có thể vi phạm LSP?
> type: follow-up | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Compiler kiểm được chữ ký, còn caller dựa vào cả hành vi. Nếu tôi thay kho đọc theo ID và bản mới ném lỗi khi không tìm thấy, caller đang chờ `null` sẽ chạy sai. Tôi sẽ dùng chung test hợp đồng cho cả hai bản.

**Sâu:** Bản thay thế cần giữ miền input mà caller được phép dùng và các đảm bảo về output, lỗi hoặc thay đổi trạng thái. **Bẫy follow-up.** Nếu hợp đồng cho phép ném khi hệ thống lưu trữ lỗi, việc đó có thể phù hợp. Hãy xác định điều kiện chính xác thay vì cấm mọi lỗi.

### Q: Áp dụng ISP thế nào cho service chỉ đọc dữ liệu?
> type: practical | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Tôi để service báo cáo nhận đúng thao tác đọc nó cần. Nguồn chỉ đọc có thể triển khai contract đó trực tiếp. Test cũng chỉ phải mock một thao tác, thay vì tạo cả API ghi rồi để trống.

**Sâu:** Nhiều caller cần cùng một tập đọc có thể dùng một contract chung. Một implementation đầy đủ có thể đáp ứng cả contract đọc và ghi theo cấu trúc. **Bẫy follow-up.** Chia mỗi method thành interface riêng trong mọi trường hợp gây nhiều tên mà không tăng khả năng sử dụng.

### Q: Một class vừa tính giá vừa định dạng email có nhất thiết phải tách không?
> type: practical | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Tôi xem ai yêu cầu sửa hai phần đó và chúng có đổi độc lập không. Nếu đội nghiệp vụ đổi biểu giá còn đội vận hành đổi nội dung email, tôi tách phép tính thành phần ổn định để email lấy kết quả và hiển thị.

**Sâu:** Tách theo lý do thay đổi, có thể chỉ cần hai hàm và một caller. Nếu cả hai luôn do một quy tắc sở hữu, chia thêm layer chưa chắc có lợi. **Bẫy follow-up.** Đếm method hoặc số dòng không trả lời được câu hỏi về trách nhiệm.

### Q: Decorator ghi log có thể làm sai hành vi của thao tác gốc thế nào?
> type: production | difficulty: senior | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Nếu logger ném trước lời gọi, thao tác gốc chưa chạy. Nếu lỗi log xảy ra sau khi đã ghi xong, caller có thể tưởng thao tác thất bại. Tôi sẽ kiểm rõ việc ghi log là bắt buộc hay chỉ để quan sát rồi xử lý hai loại lỗi theo hợp đồng.

**Sâu:** Với log quan sát, có thể cô lập lỗi của sink. Với audit bắt buộc, thiết kế phải định nghĩa đảm bảo khi ghi tài nguyên chính thành công và audit thất bại. **Bẫy follow-up.** Nuốt toàn bộ lỗi ở wrapper dễ nuốt luôn lỗi nghiệp vụ mà caller cần nhận.

### Q: Dấu hiệu nào cho thấy một abstraction đang quá tay?
> type: production | difficulty: middle | priority: P2 | skills: design-patterns | project: -

**Ngắn:** Tôi để ý lúc một thay đổi nhỏ buộc thêm cờ mới và sửa nhiều wrapper. Nếu mỗi caller đều cung cấp dữ liệu giả chỉ để qua interface chung, tôi xem lại liệu mình đang gộp những hành vi thay đổi vì lý do khác nhau.

**Sâu:** Đọc lại hai call site và diễn giải từng option bằng quy tắc nghiệp vụ. Nếu option chỉ chọn một trong hai quy trình riêng, hai hàm có tên rõ có thể dễ kiểm hơn. **Bẫy follow-up.** Interface có một implementation vẫn hữu ích nếu đang cô lập I/O thật sự khó kiểm thử.

## cases

### Case: Hàng đợi thay implementation và xử lý phiếu mới trước
> group: data-consistency | tech: design-patterns, typescript | priority: P2 | project: -

#### Scenario
Case minh họa: Một worker dùng hàng đợi FIFO để xử lý yêu cầu theo thứ tự tiếp nhận. Một implementation mới dùng mảng để thử nghiệm trong bộ nhớ.

#### Symptom
Sau khi thêm A rồi B, worker chạy B trước. Interface vẫn được type checker chấp nhận.

#### Root Cause
`take` hứa trả phần tử được đưa vào sớm nhất còn trong hàng. Implementation dùng `pop` để lấy phần tử cuối, làm sai hợp đồng thứ tự.

#### Reproduction
Chạy hai block TypeScript qua checker hoặc biên dịch từng block bằng TypeScript rồi chạy trên Node.js. Thêm hai phần tử và đọc lần lượt ba lần.

#### Debugging
Log thứ tự tại `push` và `take`. So thứ tự với cam kết FIFO. Thử một phần tử sẽ không phân biệt được hai implementation.

#### Tools
TypeScript để kiểm chữ ký và test hợp đồng với hai phần tử để kiểm thứ tự.

#### Solution
Đọc đầu mảng bằng `shift`. Giữ quy ước trả `undefined` khi rỗng.

#### Code Before
```ts run
interface TicketQueue {
  push(id: string): void;
  take(): string | undefined;
}

const pending: string[] = [];
const queue: TicketQueue = {
  push: id => { pending.push(id); },
  take: () => pending.pop(),
};

queue.push("A");
queue.push("B");
console.log(queue.take(), queue.take(), queue.take());
```
```output
B A undefined
```

#### Code After
```ts run
interface TicketQueue {
  push(id: string): void;
  take(): string | undefined;
}

const pending: string[] = [];
const queue: TicketQueue = {
  push: id => { pending.push(id); },
  take: () => pending.shift(),
};

queue.push("A");
queue.push("B");
console.log(queue.take(), queue.take(), queue.take());
```
```output
A B undefined
```

#### Trade-off
`shift` thể hiện FIFO rõ cho fixture nhỏ. Với hàng đợi lớn, có thể cần cấu trúc deque hoặc head index có thu hồi mảng để tránh chi phí dịch phần tử.

#### Prevention
Chạy cùng test hợp đồng với mọi implementation. Kiểm cả FIFO qua nhiều phần tử và hành vi lúc rỗng.

#### Interview Answer
Tôi sẽ thêm A rồi B vì một phiếu luôn cho cùng kết quả. Nếu B ra trước, tôi xem cách hàm lấy phần tử. Bản này biến queue thành stack dù kiểu đúng. Tôi đổi cách lấy và chạy lại test FIFO chung.

### Case: Preview chặn tệp mà bước gửi cho phép
> group: reliability | tech: design-patterns, typescript | priority: P2 | project: -

#### Scenario
Case minh họa: Cùng một luồng nhập có preview và gửi. Hợp đồng của luồng cho phép tối đa 12 MiB tính theo số byte. Bước gửi đã đổi ngưỡng, preview vẫn giữ phép tính cũ.

#### Symptom
Tệp 11 MiB được báo quá lớn ở preview, nhưng đường gửi riêng xác nhận hợp lệ.

#### Root Cause
Cùng quy tắc nghiệp vụ có hai nguồn định nghĩa. Preview giữ 10 MiB còn hàm kiểm chung dùng 12 MiB.

#### Reproduction
Dùng cùng kích thước 11 MiB cho hai nhánh. Chạy lại hai block, sau đó thử `MAX_BYTES` và `MAX_BYTES + 1` để kiểm biên bao gồm.

#### Debugging
Trace giá trị byte và giới hạn tại cả hai điểm kiểm. Xác nhận hai nhánh thuộc cùng hợp đồng luồng trước khi gộp.

#### Tools
Unit test với fixture số byte và tìm các call site kiểm dung lượng theo tên handler.

#### Solution
Cho preview gọi cùng `acceptsUpload` với bước gửi. Hợp đồng máy chủ vẫn phải được thực thi khi tải lên thật.

#### Code Before
```ts run
const MiB = 1024 * 1024;
const MAX_BYTES = 12 * MiB;
const acceptsUpload = (bytes: number) => bytes <= MAX_BYTES;

const canPreview = (bytes: number) => bytes <= 10 * MiB;
const canSubmit = (bytes: number) => acceptsUpload(bytes);
console.log(canPreview(11 * MiB), canSubmit(11 * MiB));
```
```output
false true
```

#### Code After
```ts run
const MiB = 1024 * 1024;
const MAX_BYTES = 12 * MiB;
const acceptsUpload = (bytes: number) => bytes <= MAX_BYTES;

const canPreview = (bytes: number) => acceptsUpload(bytes);
const canSubmit = (bytes: number) => acceptsUpload(bytes);
console.log(canPreview(11 * MiB), canSubmit(11 * MiB));
```
```output
true true
```

#### Trade-off
Dùng chung quy tắc hợp lý khi preview phản ánh đúng ngưỡng gửi. Nếu preview sau này cần giới hạn thấp hơn do chi phí bộ nhớ, đó là chính sách riêng cần có tên và thông báo riêng.

#### Prevention
Kiểm cả hai đường với fixture ở đúng ngưỡng và ngay trên ngưỡng. Ghi rõ đơn vị byte trong hợp đồng.

#### Interview Answer
Tôi sẽ so hai con số đang được dùng với yêu cầu của luồng. Ở đây preview và submit phải áp dụng cùng ngưỡng nhưng một bên giữ số cũ. Tôi cho cả hai đọc từ cùng quy tắc rồi thử lại quanh điểm 12 MiB.

### Case: Registry chạy nhánh mặc định sau khi tên tác vụ lệch
> group: reliability | tech: design-patterns, typescript | priority: P2 | project: -

#### Scenario
Case minh họa: Một tác vụ xuất văn bản có duy nhất chức năng chuẩn hóa mã hàng. Code đã dựng registry để chuẩn bị cho plugin chưa có yêu cầu.

#### Symptom
Xuất mã có khoảng trắng ở hai đầu vẫn thành công, nhưng đầu ra giữ khoảng trắng.

#### Root Cause
Caller dùng khóa động `"normalize-code"`, trong khi hàm được đăng ký tên `normalizeCode`. Nhánh fallback trả nguyên giá trị nên lỗi chọn hàm không lộ ra. Cả registry và chế độ fallback được dựng cho nhu cầu dự kiến.

#### Reproduction
Giữ nguyên chuỗi đầu vào ở hai block. Dùng `JSON.stringify` để thấy khoảng trắng ở đầu và cuối.

#### Debugging
Dừng trước phép tra registry. So khóa cần tìm với tên đã đăng ký rồi kiểm nhánh fallback có làm đúng ý nghĩa của export không.

#### Tools
Breakpoint tại phép tra và test đầu ra với dữ liệu có khoảng trắng. TypeScript type cho khóa hữu hạn hữu ích nếu thật sự giữ registry.

#### Solution
Gọi trực tiếp `normalizeCode`. Loại phần chọn theo chuỗi và fallback vì chỉ có một hành vi.

#### Code Before
```ts run
const normalizeCode = (value: string) => value.trim();

const transforms: Record<string, ((value: string) => string) | undefined> = {
  normalizeCode,
};
const transform = transforms["normalize-code"] ?? (value => value);

console.log(JSON.stringify(transform(" A7 ")));
```
```output
" A7 "
```

#### Code After
```ts run
const normalizeCode = (value: string) => value.trim();

console.log(JSON.stringify(normalizeCode(" A7 ")));
```
```output
"A7"
```

#### Trade-off
Lời gọi trực tiếp khiến ý định rõ ngay tại call site. Nếu sau này cần dispatch động thật, phải thiết kế hợp đồng cho khóa, xác thực khóa bên ngoài và chọn cách báo lỗi khi khóa vắng mặt.

#### Prevention
Ghi test cho hành vi chuẩn hóa thay vì chỉ kiểm thao tác có chạy. Khi đề xuất registry, dùng các biến thể có thật để chứng minh giá trị của nó.

#### Interview Answer
Tôi sẽ xem hàm thực tế có được gọi không. Khóa ở đây bị lệch, fallback giữ dữ liệu gốc và làm lỗi trông như thành công. Vì hiện tại chỉ có một phép chuẩn hóa, tôi gọi nó trực tiếp và giữ test cho chuỗi có khoảng trắng.

### Case: Quy tắc khóa phiếu đọc đồng hồ khác với phiên mô phỏng
> group: testing | tech: design-patterns, typescript | priority: P2 | project: -

#### Scenario
Case minh họa: Công cụ xem lại quyết định cần kiểm thời hạn phiếu theo thời điểm mô phỏng. Luồng hiện tại dùng hàm đọc giờ của tiến trình thay vì giờ của phiên xem lại.

#### Symptom
Phiếu hết hạn tại phút 100 bị đánh dấu hết hạn trong phiên mô phỏng phút 90. Kiểm tra tại phút 100 phải vẫn xem là hết hạn.

#### Root Cause
Caller đã truyền đúng nguồn thời gian qua `readClock`, nhưng hàm bỏ qua đối số đó và đọc `processClock` trực tiếp. Fixture dùng một đồng hồ tiến trình giả cố định tại phút 120 để tái hiện ổn định.

#### Reproduction
Với cùng thời hạn 100, chạy trước sửa và sau sửa để so phiên phút 90. Bản sau giữ cả kết quả đúng ở chế độ hiện tại và đúng tại biên phút 100.

#### Debugging
Đặt breakpoint tại phép so sánh và quan sát nguồn của hai giá trị thời gian. So với đồng hồ của phiên mô phỏng.

#### Tools
Unit test với clock giả. Khi tìm lỗi trong app, xem điểm khởi tạo nào truyền dữ liệu của phiên xem lại.

#### Solution
Dùng đúng `readClock` đã được truyền. Caller chọn đồng hồ hiện tại hoặc đồng hồ của phiên mô phỏng. Giữ phép so sánh `>=`.

#### Code Before
```ts run
const processClock = () => 120;
const replayClock = () => 90;

function expired(deadline: number, readClock: () => number) {
  return processClock() >= deadline;
}

console.log(expired(100, replayClock));
console.log(expired(100, processClock));
console.log(expired(100, () => 100));
```
```output
true
true
true
```

#### Code After
```ts run
const processClock = () => 120;
const replayClock = () => 90;

function expired(deadline: number, readClock: () => number) {
  return readClock() >= deadline;
}

console.log(expired(100, replayClock));
console.log(expired(100, processClock));
console.log(expired(100, () => 100));
```
```output
false
true
true
```

#### Trade-off
Hợp đồng hàm hỗ trợ phiên mô phỏng khi mỗi caller truyền đúng nguồn giờ. Nếu cả luồng dùng một snapshot duy nhất, truyền trực tiếp số phút đã đọc cũng đủ và tránh chênh giữa các lần đọc.

#### Prevention
Test ngay trước và tại thời điểm hết hạn. Test hai nguồn giờ cho cùng một deadline để bắt code lén dùng một nguồn cố định.

#### Interview Answer
Tôi sẽ xem phép so sánh thật sự đọc đồng hồ nào. Phiên này đã có nguồn giờ riêng nhưng quy tắc vẫn đọc giờ tiến trình. Tôi dùng đúng dependency được truyền vào và kiểm luôn phút sát biên.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Design Patterns | Technical Skills | - | CV liệt kê Design Patterns trong Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn. Giải thích pattern qua ví dụ TypeScript giả định, dùng test hợp đồng và trade-off để chứng minh lựa chọn. |

## english

### EN: How do you check whether two implementations can replace each other?

**VI:** Bạn kiểm tra hai implementation có thay thế nhau được như thế nào?

**Answer:** I run the same contract tests on both. I check the result, the errors, and what happens at the limits of the input.

**Answer VI:** Tôi chạy cùng bộ test hợp đồng cho cả hai. Tôi kiểm kết quả, lỗi và hành vi tại các giá trị biên của đầu vào.

**Vocabulary:** replace /rɪˈpleɪs/ thay thế, limit /ˈlɪmət/ giới hạn

**Grammar:** `Whether` giới thiệu câu hỏi gián tiếp về khả năng thay thế.

### EN: When would you keep two similar functions separate?

**VI:** Khi nào bạn giữ riêng hai hàm có vẻ giống nhau?

**Answer:** I keep them separate when different rules control them. They may look the same today and still change for different reasons.

**Answer VI:** Tôi giữ riêng khi chúng thuộc hai quy tắc khác nhau. Hôm nay chúng có thể giống nhau và vẫn thay đổi vì các lý do riêng.

**Vocabulary:** separate /ˈsɛpərət/ riêng biệt, reason /ˈrizən/ lý do

**Grammar:** `May + động từ nguyên mẫu` diễn tả khả năng.

### EN: What does a Strategy change in a price calculation?

**VI:** Strategy thay đổi phần nào trong phép tính giá?

**Answer:** A Strategy changes how we calculate one part of the price. The rest of the calculation can use the same steps.

**Answer VI:** Strategy đổi cách tính một phần của giá. Phần còn lại của phép tính có thể dùng các bước cũ.

**Vocabulary:** calculate /ˈkælkjəˌleɪt/ tính toán, rest /rɛst/ phần còn lại

**Grammar:** `How we calculate` nêu cách thực hiện việc tính.

### EN: Why would you pass a clock to a function?

**VI:** Vì sao bạn truyền đồng hồ vào một hàm?

**Answer:** I can choose the time source at the call site. In a test, I can pass a clock that always returns the same time.

**Answer VI:** Tôi có thể chọn nguồn thời gian ở nơi gọi. Trong test, tôi có thể truyền đồng hồ luôn trả cùng một thời điểm.

**Vocabulary:** clock /klɑk/ đồng hồ, source /sɔrs/ nguồn

**Grammar:** `That always returns` bổ nghĩa cho `a clock`.

### EN: How can a wrapper count failures?

**VI:** Wrapper có thể đếm thất bại như thế nào?

**Answer:** It can catch an error, add one to the count, and throw the error again. The caller still receives the failure.

**Answer VI:** Nó có thể bắt lỗi, tăng bộ đếm thêm một rồi ném lại lỗi. Caller vẫn nhận thất bại đó.

**Vocabulary:** wrapper /ˈræpɚ/ bộ bọc, failure /ˈfeɪljɚ/ thất bại

**Grammar:** Các động từ `catch`, `add` và `throw` cùng đi sau `can`.

### EN: What would make you add a factory?

**VI:** Khi nào bạn sẽ thêm factory?

**Answer:** I would add one if several callers need the same setup. It gives them one place to choose and create the right object.

**Answer VI:** Tôi sẽ thêm factory nếu nhiều caller cần cùng cách khởi tạo. Họ có một nơi để chọn và tạo đúng object.

**Vocabulary:** setup /ˈsɛtˌʌp/ cách thiết lập, create /kriˈeɪt/ tạo

**Grammar:** `If` đặt điều kiện cho lựa chọn diễn đạt bằng `would`.

## quick-review

### Key concepts

- SOLID hướng việc chia trách nhiệm, mở rộng, thay thế, thiết kế hợp đồng cho caller và đặt hướng phụ thuộc.
- DRY giữ một nguồn cho cùng quy tắc. KISS giảm số bước cần hiểu. YAGNI trì hoãn khả năng hiện chưa có nhu cầu.

### Mechanisms

- Strategy truyền cách thực hiện vào luồng có hợp đồng ổn định. Factory chọn và tạo giá trị dùng ở lúc chạy.
- Adapter chuyển giữa hai hợp đồng. Decorator bọc thêm hành vi và vẫn để caller gọi theo hợp đồng ban đầu.
- TypeScript kiểm cấu trúc. Test hợp đồng kiểm miền hợp lệ, đơn vị, lỗi, thứ tự và tác dụng phụ mà caller dựa vào.

### Common mistakes

- Tách interface cho mọi class nhưng hợp đồng vẫn sao chép một SDK quá rộng.
- Gộp hai quy tắc chỉ vì đang có cùng giá trị, rồi thêm cờ để tháo từng khác biệt.
- Thêm dispatch động cho một đường chạy duy nhất và dùng fallback im lặng khi khóa sai.

### Production solutions

- Đặt fixture có ít nhất hai giá trị khi kiểm thứ tự. Chạy cùng bộ contract test cho bản thay thế.
- Inject nguồn thời gian hoặc I/O từ nơi khởi tạo để tái hiện được tình huống khó kiểm.
- Thử nhu cầu thay đổi thật qua refactor nhỏ. Đếm số call site phải hiểu lựa chọn mới và kiểm lại đường lỗi.

### Interview keywords

- Behavioral substitutability, precondition, postcondition, structural typing, dependency injection, Strategy, Adapter, Decorator.

### Câu hỏi đào sâu

- Một wrapper đo đếm bị lỗi sau thao tác ghi thành công. Caller cần nhận kết quả nào để tránh xử lý nhầm lần ghi đó?
- Nếu một strategy mới cần thêm trọng lượng trong khi hai strategy cũ chỉ cần số kiện, kiểu input chung có còn diễn tả đúng quy tắc không?
