ETL lấy dữ liệu từ web, PDF hoặc feed rồi đưa về một định dạng mà hệ thống đích có thể dùng. Bài này giúp bạn trả lời vì sao một batch có thể vừa báo hoàn tất vừa mất dòng, và làm sao chạy lại mà không nhân đôi dữ liệu. CV ghi bạn đã làm màn hình cấu hình schema trích xuất và mở rộng dịch vụ NestJS ETL cho PIM. Các ví dụ dưới đây dùng dữ liệu giả định để luyện cơ chế của pipeline.

## objectives

- Tách nhiệm vụ Extract, Transform, Validate và Load cho một batch giá sản phẩm.
- Xác định dữ liệu thô và metadata cần giữ ở staging để có thể kiểm lỗi và chạy lại.
- Viết phép chuẩn hóa mã hàng, giá và version mà không biến giá trị thiếu thành dữ liệu hợp lệ.
- Chọn khóa upsert ổn định, xử lý khi batch chạy lại hoặc phiên bản cũ tới muộn.
- Đặt checkpoint đúng ranh giới commit và tách lỗi cần retry khỏi dòng cần quarantine.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| extraction | /ɪkˈstrækʃən/ | trích xuất | Đọc dữ liệu từ nguồn và giữ dấu vết vị trí của dữ liệu thô |
| transformation | /ˌtrænsfɚˈmeɪʃən/ | biến đổi | Ánh xạ dữ liệu thô sang hợp đồng chuẩn của hệ thống |
| loading | /ˈloʊdɪŋ/ | nạp dữ liệu | Ghi dòng đã kiểm vào đích theo khóa và chính sách cập nhật |
| validation | /ˌvælɪˈdeɪʃən/ | kiểm tra hợp lệ | Kiểm cấu trúc, kiểu và ràng buộc nghiệp vụ |
| staging | /ˈsteɪdʒɪŋ/ | vùng tập kết | Giữ dữ liệu thô hoặc trung gian để xử lý, đối chiếu và chạy lại |
| schema drift | /ˈskimə ˌdrɪft/ | nguồn thay đổi cấu trúc | Selector, cột, trường hoặc định dạng đổi so với hợp đồng đã duyệt |
| lineage | /ˈlɪniɪdʒ/ | dấu vết nguồn gốc | Đường liên kết từ dòng đích về nguồn và phiên bản quy tắc đã xử lý |
| idempotency | /ˌaɪdɛmˈpoʊtənsi/ | tính lũy đẳng | Áp lại cùng thao tác cho kết quả nghiệp vụ như áp một lần |
| upsert | /ˈʌpˌsɝt/ | chèn hoặc cập nhật | Ghi theo một khóa xác định để tạo hoặc cập nhật dòng tương ứng |
| checkpoint | /ˈtʃɛkˌpɔɪnt/ | mốc tiếp tục | Vị trí đã xử lý bền vững để worker biết bắt đầu lại ở đâu |
| quarantine | /ˈkwɔrənˌtin/ | vùng cách ly | Giữ dòng lỗi, lý do và thông tin để sửa rồi xử lý lại |

## fundamentals

### WHAT: Mỗi dòng qua pipeline phải có kết quả xác định

Extract đọc dữ liệu và lưu dấu vết. Với web, nguồn có thể là HTML để chạy selector hoặc JSON để đọc theo đường dẫn field. Với PDF, parser có thể trả các ô nhận diện theo trang và tọa độ. Schema trích xuất chỉ rõ trường đích lấy từ vị trí nào và trường nào bắt buộc. Staging giữ payload hoặc tham chiếu tới bản bất biến, cùng vị trí dòng, phiên bản schema và batch ID. Khi parser đổi, có thể tái xử lý đúng đầu vào đã đọc.

Transform ánh xạ schema nguồn sang mô hình đích. Ví dụ, giữ `sourceId` và `revision` của feed, chuẩn hóa mã hàng thành `sku`, rồi đổi giá USD sang `priceCents`. Validation kiểm trường bắt buộc, kiểu dữ liệu và luật nghiệp vụ như giá không âm hoặc đơn vị tiền tệ được hỗ trợ. Load ghi các dòng đạt yêu cầu vào đích và lưu kết quả của các dòng bị từ chối theo chính sách.

### WHY: Một lượt nhập có thể chạy lại ở bất kỳ ranh giới nào

Worker có thể mất kết nối ngay sau commit. Nếu cùng batch được đọc lại và đích mỗi lần tạo một ID ngẫu nhiên, dòng nghiệp vụ có thể bị nhân đôi. Nếu lấy giá mới cộng vào giá hiện tại, cùng khóa vẫn bị áp thay đổi hai lần. Với feed ghi giá tuyệt đối, dùng khóa duy nhất `(sourceId, sku)` và upsert gán giá theo phiên bản. Nếu revision cũ tới muộn, kiểm tính mới ngay ở thao tác ghi. Dùng ID sự kiện riêng với dữ liệu dạng delta, nơi cần cộng đúng một lần.

### HOW: Tách kết quả xử lý khỏi thời điểm đọc nguồn

Sau khi đọc một lô, kiểm cấu trúc đầu vào. Chuẩn hóa bằng quy tắc rõ ràng như locale, tiền tệ và cách đọc ô trống. Validate sớm phần cấu trúc để bắt schema drift, validate sau transform để kiểm kiểu và luật của mô hình đích. Nếu chỉ một dòng sai dữ liệu, ghi dòng đó vào quarantine kèm stage ID và mã lỗi. Nếu nguồn bị lỗi hệ thống hoặc phần lớn dòng trượt cùng một cấu trúc, dừng và điều tra trước khi công nhận batch là đã xử lý.

Chỉ nâng checkpoint của consumer khi đến hết mốc đó mọi dòng đã được ghi, đã cách ly bền vững hoặc đã được xác nhận có thể bỏ qua theo chính sách, chẳng hạn revision cũ hơn bản đã lưu. Khi đích, bảng quarantine và checkpoint nằm cùng database, đặt chúng trong cùng transaction nếu hợp đồng yêu cầu mốc phản ánh chính xác kết quả của batch. Nếu đích nằm ngoài transaction, chờ nhận xác nhận đáng tin cậy rồi mới lưu mốc, và thiết kế thao tác ghi để chịu được lần chạy lại khi worker dừng giữa hai bước. Chi tiết transaction xem bài 5.3, retry và background job xem bài 4.7.

### Khi nào dùng, khi nào không

- Dùng batch khi nguồn xuất file theo đợt hoặc người dùng có thể đợi tới lần nhập kế tiếp. Giới hạn kích thước batch để khởi động lại nhanh và giảm thời gian giữ tài nguyên.
- Dùng staging khi nguồn khó đọc lại đúng phiên bản, thao tác trích xuất tốn kém hoặc cần người duyệt dòng lỗi. Xác định thời gian giữ và quyền truy cập payload thô theo tính nhạy cảm của dữ liệu.
- Dùng cursor hoặc log vị trí bền vững do nguồn cấp nếu có. Khi phải đọc bằng mốc thời gian, xử lý trùng timestamp và thay đổi đến muộn, ví dụ với tuple sort, cửa sổ đọc chồng lấp và khóa chống trùng.

### Hiểu lầm thường gặp

- Validate DTO lúc nhận cấu hình import chỉ kiểm request đó. Dòng được parser đọc từ web hoặc PDF vẫn phải qua hợp đồng riêng. Trong NestJS, controller có thể nhận yêu cầu, provider điều phối batch và adapter đọc nguồn hoặc ghi đích. [NestJS, Providers](https://docs.nestjs.com/providers)
- Upsert bảo vệ khỏi trùng khóa, còn cách cập nhật quyết định có lũy đẳng hay không. `total = total + delta` cần chính sách chống áp lại sự kiện, kể cả khi chạy dưới upsert.
- Checkpoint tới cursor lớn nhất chỉ an toàn khi toàn đoạn trước đó đã xử lý. Với batch chạy song song, cần mốc riêng theo partition hoặc xác nhận đến đoạn liên tục đã xong.

## internals

Một batch mẫu có hai dòng của feed giá. `A7` hợp lệ. `B8` có ô giá rỗng dù giá là bắt buộc. Giả sử nguồn cho cursor tuần tự và database đích cũng lưu kết quả batch cùng mốc consumer.

| Bước | Trạng thái cần ghi hoặc tính | Dấu hiệu quan sát |
|---|---|---|
| 1. Extract | Đọc trang theo cursor, ghi payload staging kèm source ID và revision của schema | Có thể tra lại chính dòng `B8` đã đọc, kể cả khi nguồn về sau đổi |
| 2. Kiểm cấu trúc | So cột hoặc trường bắt buộc của trang. Dừng batch nếu cả schema không còn khớp | Có lỗi cấp batch cho schema drift thay vì hàng loạt giá mặc định |
| 3. Transform | Chuẩn hóa `A7`, phân tích giá theo quy ước nguồn và giữ thông tin vị trí dòng | Giá trị trước và sau có thể đối chiếu qua stage ID |
| 4. Validate | Chấp nhận `A7`, gắn mã lỗi `missing_price` cho `B8` | Mỗi stage ID có một kết quả phân loại tường minh |
| 5. Load | Trong transaction, upsert có điều kiện cho `A7`, ghi quarantine cho `B8`, cập nhật checkpoint rồi commit | Sau commit, có thể xác nhận cả hai kết quả cùng mốc. Nếu rollback, mốc cũ còn nguyên |
| 6. Resume hoặc sửa | Worker tiếp tục bản ghi sau cursor. Nếu người dùng sửa dòng cách ly, chạy lại dòng với bản sửa và lưu quan hệ tới stage ID gốc | Batch tiếp theo không bị kẹt bởi `B8`, vẫn tìm được bản ghi lỗi để sửa |

Khóa chống trùng phải bền qua các lần chạy. `batchId` khác nhau ở mỗi lần nhập nên không đại diện cho một sản phẩm. Có thể dùng `(sourceId, sku)` nếu mỗi nguồn có SKU ổn định, và thêm unique constraint tại đích để hai worker không cùng tạo hai dòng. Với PostgreSQL, `INSERT ... ON CONFLICT DO UPDATE` xử lý xung đột bằng unique constraint hoặc unique index phù hợp. Điều kiện cập nhật có thể xét version của dòng đích và của dữ liệu mới ngay trong câu lệnh. Một câu `ON CONFLICT DO UPDATE` không được tác động tới cùng một hàng đích hai lần. Nếu một batch có nhiều hàng cùng khóa, chọn bản ghi chuẩn trước hoặc nạp bằng các lệnh riêng có thứ tự rõ ràng. [PostgreSQL 17, INSERT](https://www.postgresql.org/docs/17/sql-insert.html)

Checkpoint chỉ biểu diễn tiến độ. Quarantine biểu diễn kết quả thất bại có thể xử lý lại. Hai thứ cần khóa và vòng đời riêng. Nếu ghi thất bại trước commit thì giữ mốc cũ, retry có giới hạn và cảnh báo khi vượt ngưỡng. Nếu mất xác nhận commit, đọc lại checkpoint bền vững trước khi quyết định đọc tiếp hay phát lại. Nếu lỗi do dữ liệu, giữ giá trị gốc ở staging được bảo vệ và lưu mã lỗi dễ đếm. Chỉ rõ liệu một bản ghi đã cách ly được tính là «đã xử lý» đối với batch, dù chưa có trong đích.

### Mô hình đơn giản hóa và implementation thực tế

Các block JS chạy trong một tiến trình, dùng mảng và `Map` để kiểm quy tắc. Chúng mô phỏng dòng dữ liệu và kết quả lỗi. Trong hệ thật, crash làm mất bộ nhớ, hai worker có thể cạnh tranh cùng khóa, còn acknowledgement có thể thất lạc sau khi đích đã ghi. Unique constraint, giao dịch hoặc cơ chế dedupe bền vững và cập nhật có điều kiện ở storage mới thực thi được các bất biến đó.

## workflow

```seq
title: Xử lý một lô dữ liệu có dòng hợp lệ và dòng lỗi
actors: Nguồn | Worker NestJS | Staging | Kho đích
Worker NestJS -> Nguồn: Đọc trang sau checkpoint đang có
Nguồn --> Worker NestJS: Trả dữ liệu thô và cursor cuối trang
Worker NestJS -> Staging: Ghi payload và phiên bản schema
Staging --> Worker NestJS: Trả stage ID của các dòng
note: Worker chuẩn hóa và validate từng dòng, giữ stage ID để đối chiếu
Worker NestJS -> Kho đích: Upsert dòng đạt, lưu dòng cách ly và cập nhật checkpoint trong giao dịch
Kho đích --> Worker NestJS: Xác nhận commit batch
```

Đọc từ trên xuống và đặt một điểm dừng ngay trước khi giao dịch commit. Nếu worker chết ở đó, lần thực thi sau vẫn thấy mốc cũ và có thể dùng staging để làm lại. Đặt điểm dừng lần nữa ngay sau commit, trước khi worker báo trạng thái hoàn tất. Lần sau phải đọc được checkpoint đã lưu. Nếu nguồn giao lại cùng batch, khóa và version ở kho đích giúp việc xử lý lại giữ nguyên trạng thái nghiệp vụ.

## code

### Ví dụ 1: Trích theo schema và giữ tọa độ của dòng

Giả sử parser đã tách bảng thành header và các ô. Cấu hình phiên bản 3 yêu cầu hai cột `Item code` và `Price (USD)`. Extract kiểm header trước khi biến một mảng ô thành record staging.

```js run
const schema = { version: 3, sku: "Item code", price: "Price (USD)" };
const page = {
  sourceId: "supplier-west",
  fileRevision: "prices-v14",
  pageNumber: 2,
  headers: ["Item code", "Price (USD)"],
  rows: [[" A7 ", "12.50"]],
};

function extract(input, spec) {
  const skuColumn = input.headers.indexOf(spec.sku);
  const priceColumn = input.headers.indexOf(spec.price);
  if (skuColumn < 0 || priceColumn < 0) throw new Error("schema_drift");
  return input.rows.map((cells, index) => ({
    ref: [input.sourceId, input.fileRevision, input.pageNumber, index + 1].join("/"),
    schemaVersion: spec.version,
    rawSku: cells[skuColumn],
    rawPrice: cells[priceColumn],
  }));
}

console.log(JSON.stringify(extract(page, schema)[0]));
try {
  extract({ ...page, headers: ["Item code", "New price"] }, schema);
} catch (error) {
  console.log(error.message);
}
```
```output
{"ref":"supplier-west/prices-v14/2/1","schemaVersion":3,"rawSku":" A7 ","rawPrice":"12.50"}
schema_drift
```

Extractor tra vị trí cột theo tên nên thứ tự có thể đổi. Khi thiếu tên cột bắt buộc, nó dừng cả trang. Payload ban đầu có thể được lưu bằng `fileRevision` và tọa độ để điều tra cấu trúc gốc.

**Lỗi thường gặp** Lấy `cells[1]` cho mọi phiên bản nguồn và chỉ phát hiện sai sau khi giá đã lên giao diện.

**Ứng dụng production** Lưu schema đã duyệt cùng tọa độ gốc. Kiểm header trùng hoặc layout phức tạp theo hợp đồng thực của parser trước khi dựa vào chỉ số cột.

### Ví dụ 2: Chuẩn hóa giá thành minor units sau khi kiểm định dạng

Hợp đồng đơn giản của nguồn là USD, giá không âm, dùng dấu chấm và tối đa hai chữ số thập phân. Hợp đồng ví dụ cho phép tối đa sáu chữ số phần nguyên để giá tính bằng cents nằm trong miền chính xác của `Number`.

```js run
function parseUsdCents(raw) {
  if (raw == null) return { error: "missing_price" };
  if (typeof raw !== "string") return { error: "bad_price_type" };
  if (raw.trim() === "") return { error: "missing_price" };
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(raw.trim());
  if (!match) return { error: "bad_price_format" };
  const [, dollars, fraction = ""] = match;
  return { cents: Number(dollars) * 100 + Number(fraction.padEnd(2, "0")) };
}

for (const raw of ["12.5", "0", " ", "12,50", "12.50 USD", 12.5]) {
  console.log(JSON.stringify(raw), JSON.stringify(parseUsdCents(raw)));
}
```
```output
"12.5" {"cents":1250}
"0" {"cents":0}
" " {"error":"missing_price"}
"12,50" {"error":"bad_price_format"}
"12.50 USD" {"error":"bad_price_format"}
12.5 {"error":"bad_price_type"}
```

Kiểm giá trị trống trước. Regex kiểm toàn chuỗi, rồi hàm chuyển từng phần chữ số sang số nguyên. Phép nhân và phép cộng đều dùng số nguyên trong giới hạn của fixture. Quy tắc locale và minor units phải theo loại tiền và nguồn thực.

**Lỗi thường gặp** Dùng `parseFloat` cho cả chuỗi có đơn vị hoặc dấu phẩy. Nó có thể chỉ đọc một đoạn đầu và vẫn trả một số.

**Ứng dụng production** Kiểm bảng theo từng nguồn gồm giá 0 hợp lệ, giá trống, dấu phân cách, precision vượt chuẩn và một giá trị sát giới hạn.

### Ví dụ 3: Bỏ qua bản feed tới muộn bằng revision của nguồn

Fixture xử lý một khóa hàng trong một tiến trình. Revision tăng theo từng SKU và hai dòng cùng revision phải có cùng payload theo hợp đồng nguồn.

```js run
const prices = new Map();
function load(row) {
  const key = JSON.stringify([row.sourceId, row.sku]);
  const current = prices.get(key);
  if (!current || row.revision > current.revision) prices.set(key, row);
  return prices.get(key).priceCents;
}

const newer = { sourceId: "west", sku: "A7", revision: 4, priceCents: 1250 };
console.log(load(newer));
console.log(load(newer));
console.log(load({ ...newer, revision: 3, priceCents: 990 }));
```
```output
1250
1250
1250
```

Lần đầu tạo dòng. Lần chạy lại cùng revision giữ giá cũ. Phiên bản 3 tới sau cũng bị bỏ qua. Hai payload khác nhau cùng revision là vi phạm hợp đồng cần ghi nhận riêng nếu nguồn có khả năng phát ra tình huống đó.

**Lỗi thường gặp** Đọc revision ở application rồi ghi vô điều kiện sau đó. Hai worker có thể đọc cùng trạng thái và ghi theo thứ tự ngược.

**Ứng dụng production** Dùng unique constraint và so revision ngay trong thao tác upsert tại đích. Nếu nguồn không có revision đáng tin, xác định thứ tự ở nơi tạo dữ liệu hoặc quy tắc giải quyết xung đột theo nghiệp vụ.

### Ví dụ 4: Đặt checkpoint trong cùng ranh giới xác nhận kết quả

Pseudocode dưới đây giả định đích, quarantine và checkpoint dùng chung một database. Staging bền vững đã có từ bước trước. Chạy một worker cho mỗi partition, hoặc khóa và kiểm mốc khi bắt đầu ghi.

```pseudo
committedCheckpoint = checkpoint.read(partition)
batch = staging.readAfter(partition, committedCheckpoint)
if batch.isEmpty(): return
outcomes = transformAndValidate(batch, batch.schemaVersion)

transaction:
  current = checkpoint.lockAndRead(partition)
  require current == committedCheckpoint
  for row in outcomes.accepted:
    target.upsertIfNewer(row.businessKey, row.revision, row.values)
  for row in outcomes.rejected:
    quarantine.upsert(row.stageId, row.ruleVersion, row.reason)
  checkpoint.write(partition, batch.lastCursor)
```

Kỳ vọng sau commit: mốc tăng đúng tới cuối batch, dòng hợp lệ đã ghi và dòng lỗi đã có lý do cách ly. Nếu ghi dòng lỗi thất bại, transaction rollback và giữ mốc cũ. Kiểm tra mốc dưới khóa giúp loại worker đã đọc một batch dựa trên trạng thái cũ. Hợp đồng `readAfter` phải trả đoạn liên tục và dùng đúng schema đã gắn cho batch.

**Lỗi thường gặp** Nâng checkpoint sau bước extract hoặc dùng chung một cursor cho nhiều partition độc lập.

**Ứng dụng production** Ghi log gọn với `sourceId`, `batchId`, `stageId`, phiên bản rule và mã lỗi. Đối soát số dòng đã nạp, bỏ qua do version cũ, cách ly và lỗi cần retry.

## comparison

| Quyết định | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Đọc rồi transform trực tiếp | Ít storage và ít bước khi retry | Nguồn thay đổi có thể khiến lần chạy sau đọc dữ liệu khác | Nguồn có snapshot bất biến và đọc lại rẻ |
| Giữ dữ liệu thô ở staging | Có thể replay và đối chiếu parser với đúng đầu vào | Tốn lưu trữ, cần retention và kiểm quyền truy cập | Web/PDF thay đổi, cần duyệt hoặc sửa lại dữ liệu |
| Dừng batch khi sai schema | Ngăn đẩy nhiều dòng sai từ cùng thay đổi nguồn | Chậm luồng nạp đến khi có bộ quy tắc mới | Cấu trúc bắt buộc đổi hoặc tỷ lệ lỗi vượt ngưỡng |
| Quarantine từng dòng | Batch còn lại vẫn tiếp tục, có thông tin sửa lại | Đích có thể thiếu một phần dữ liệu cho tới lúc xử lý dòng lỗi | Lỗi độc lập theo dòng, nghiệp vụ chấp nhận nhập từng phần |
| Upsert theo khóa và revision | Retry giữ nguyên trạng thái và bỏ bản cũ | Cần khóa ổn định, revision có thứ tự và xử lý conflict ở đích | Dòng nguồn mô tả trạng thái đầy đủ của một sản phẩm |

## questions

### Q: ETL là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: etl | project: -

**Ngắn:** ETL là Extract, Transform và Load. Tôi đọc dữ liệu từ nguồn, chuẩn hóa nó về mô hình chung, rồi nạp phần đủ điều kiện vào đích. Ví dụ với feed giá, tôi lấy mã và ô giá, đổi về cents, kiểm hợp lệ rồi ghi theo SKU của nguồn.

**Sâu:** Có thể kiểm cấu trúc sớm ở Extract và kiểm nghiệp vụ sau Transform. Load quyết định cách cập nhật trạng thái, đặc biệt khi dữ liệu tới lại. **Bẫy follow-up.** Extract thành công chỉ chứng minh đã đọc được nguồn. Khi cấu trúc đổi, dữ liệu tách ra vẫn có thể sai nghĩa hoặc thiếu cột.

### Q: ETL và ELT khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P1 | skills: etl | project: -

**Ngắn:** ETL transform trước khi nạp vào đích chính. ELT nạp dữ liệu thô vào nền tảng đích rồi transform ở đó. Tôi chọn theo nơi có năng lực xử lý, yêu cầu kiểm dữ liệu và cách bảo vệ dữ liệu thô.

**Sâu:** Một pipeline ETL có thể giữ staging trước khi transform. Tên gọi phụ thuộc ranh giới của đích phục vụ chính và nơi thực hiện biến đổi. **Bẫy follow-up.** Copy vào staging để replay chưa đủ kết luận pipeline là ELT. Hãy chỉ ra hệ nào lưu dữ liệu thô và hệ nào thực hiện biến đổi để phục vụ người dùng.

### Q: Staging dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: etl, web-extraction | project: -

**Ngắn:** Staging giữ dữ liệu đầu vào hoặc dữ liệu trung gian để tôi kiểm và chạy lại. Nếu web đã đổi layout, tôi vẫn có thể chạy parser mới trên đúng bản từng gây lỗi. Tôi sẽ gắn version nguồn, vị trí dòng và schema áp dụng.

**Sâu:** Với một bảng PDF, giữ tham chiếu tới tệp bất biến, số trang, dòng và phiên bản extractor. Nhờ đó có thể truy ngược khi người kiểm tra phát hiện cột lệch. **Bẫy follow-up.** Nếu staging chỉ lưu URL tới bản luôn thay đổi, bản chạy lại có thể đọc nội dung khác. Cần payload bất biến hoặc tham chiếu tới đúng revision.

### Q: Idempotency trong ETL là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: etl | project: -

**Ngắn:** Áp lại cùng batch hay cùng sự kiện thì trạng thái nghiệp vụ vẫn như khi chỉ áp một lần. Với feed giá, tôi ghi giá tuyệt đối theo khóa nguồn và SKU. Khi retry cùng revision, sản phẩm vẫn còn một dòng và giá giữ nguyên.

**Sâu:** Unique constraint chặn trùng dòng, còn version hoặc khóa sự kiện chặn áp trùng thay đổi. Nếu có gửi thông báo hoặc tạo bản ghi phụ, cũng phải kiểm lũy đẳng ở các side effect đó. **Bẫy follow-up.** Upsert tăng số lượng theo delta vẫn có thể đếm hai lần. Khi xử lý delta, cần ghi nhận ID sự kiện cùng giao dịch áp dụng.

### Q: Checkpoint là gì?
> type: mechanism | difficulty: junior | priority: P0 | skills: etl | project: -

**Ngắn:** Checkpoint đánh dấu pipeline đã xử lý xong đến đâu. Tôi chỉ lưu mốc mới khi các dòng tới mốc đó đã ghi vào đích, được lưu ở quarantine hoặc được xác nhận bỏ qua theo chính sách, ví dụ revision cũ hơn bản đã lưu. Nếu worker dừng giữa chừng, lần sau đọc tiếp từ mốc đã lưu.

**Sâu:** Khi checkpoint và kết quả cùng database, một transaction có thể gắn tiến độ với ghi đích. Nếu mốc ở hệ khác, lưu mốc sau khi đích xác nhận và chấp nhận replay an toàn qua idempotency. **Bẫy follow-up.** Với batch song song, mốc lớn nhất đã hoàn thành có thể vượt qua một đoạn chưa xử lý. Theo dõi đoạn liên tục hoặc một mốc riêng cho mỗi partition.

### Q: Validate dữ liệu ở bước nào của pipeline?
> type: practical | difficulty: middle | priority: P0 | skills: etl, web-extraction | project: -

**Ngắn:** Tôi kiểm cấu trúc nguồn lúc extract, như cột bắt buộc hoặc schema version. Sau transform tôi kiểm kiểu chuẩn và nghiệp vụ. Lớp đích vẫn giữ ràng buộc quan trọng như khóa duy nhất để bảo vệ lúc nhiều worker ghi cùng lúc.

**Sâu:** Trường `price` có thể tồn tại nhưng chuỗi rỗng, sai locale, hoặc cho kết quả âm trái nghiệp vụ. Mỗi lỗi nên có mã đủ cụ thể để biết nguồn sai hay quy tắc transform sai. **Bẫy follow-up.** Request khởi tạo job đã qua `ValidationPipe` vẫn chưa kiểm dữ liệu mà job sẽ đọc sau đó.

### Q: Dữ liệu nguồn đổi header thì bạn xử lý cả lô hay từng dòng?
> type: production | difficulty: middle | priority: P0 | skills: etl, web-extraction | project: -

**Ngắn:** Tôi xem thay đổi tác động tới cả schema hay chỉ một dòng. Nếu thiếu cột bắt buộc của cả trang, tôi dừng lô, giữ payload và báo lỗi schema. Nếu chỉ một dòng có giá sai định dạng, tôi có thể cách ly dòng đó và nạp phần còn lại theo chính sách.

**Sâu:** Đếm lỗi theo mã và theo nguồn. Lỗi tập trung vào cùng một cột sau khi cấu hình đổi là tín hiệu để xem staging và chạy thử lại trên mẫu. **Bẫy follow-up.** Lô toàn dòng lỗi vẫn có thể là sự cố parser. Trước khi nâng mốc, cần ngưỡng hoặc điều kiện rõ để phân biệt lỗi cấp dòng với trường hợp hệ thống đọc sai cả trang.

### Q: Nếu bản ghi cũ tới sau bản mới, một câu upsert có đủ không?
> type: follow-up | difficulty: middle | priority: P0 | skills: etl | project: -

**Ngắn:** Tôi sẽ kiểm upsert có điều kiện theo version nguồn hay chưa. Khóa ổn định giúp tìm đúng sản phẩm. Điều kiện version mới ngăn snapshot cũ tới muộn ghi đè giá đã duyệt.

**Sâu:** Đặt phép so version trong thao tác ghi ở đích để hai worker không chen giữa bước đọc và ghi. Làm rõ nguồn đảm bảo revision tăng theo bản ghi hay theo toàn feed. **Bẫy follow-up.** Hai payload khác nhau cùng revision là dấu hiệu nguồn vi phạm hợp đồng. Nếu chỉ bỏ qua bản sau, cần quan sát và có cách xử lý xung đột này.

### Q: Bạn đặt phần Extract, Transform và Load ở đâu trong NestJS?
> type: practical | difficulty: middle | priority: P1 | skills: nestjs, etl | project: -

**Ngắn:** Tôi để controller nhận yêu cầu và trả trạng thái phù hợp. Một provider điều phối các batch, adapter đọc nguồn và adapter ghi đích. Tôi giữ transform cùng validation nghiệp vụ có đầu vào, đầu ra rõ để chạy fixture riêng được.

**Sâu:** Dùng constructor injection để thay adapter khi test. Với tác vụ dài, đường thực thi batch có thể ở worker. Chia theo ranh giới chịu lỗi như đọc, xử lý và ghi, đồng thời giữ mốc xác nhận ở nơi có thể kiểm được commit. **Bẫy follow-up.** DI của NestJS giúp lắp ghép phụ thuộc. Tính nguyên tử của load vẫn do transaction hoặc giao thức ghi đảm bảo.

### Q: Bạn đã làm phần nào của ETL và trích xuất dữ liệu ở PIM?
> type: production | difficulty: middle | priority: P0 | skills: etl, web-extraction, nestjs | project: pim

**Ngắn:** Ở PIM, tôi làm màn hình React để cấu hình schema trích xuất web và thử trích xuất từ PDF và web. Tôi cũng mở rộng các dịch vụ ETL của NestJS để hỗ trợ luồng dữ liệu sản phẩm. Khi được hỏi sâu, tôi sẽ mô tả một thay đổi do mình trực tiếp thực hiện.

**Sâu:** Chuẩn bị một ví dụ thật gồm loại dữ liệu `[điền chi tiết thực tế]`, thay đổi ở service `[điền chi tiết thực tế]` và cách kiểm `[điền chi tiết thực tế]`. **Bẫy follow-up.** Nếu interviewer hỏi về staging, checkpoint hoặc chiến lược retry, chỉ gắn chúng với PIM khi có dữ kiện thật. Bạn vẫn có thể phân tích các lựa chọn đó dưới dạng câu hỏi thiết kế.

## cases

### Case: Ô giá trống thành giá bán bằng không
> group: data-consistency | tech: etl, web-extraction | priority: P0 | project: -

#### Scenario
Case minh họa: Feed của một nguồn dùng ô trống khi chưa gửi giá. Một ô `"0"` là giá hợp lệ trong hợp đồng của nguồn này.

#### Symptom
Trang preview hiện hai dòng giá 0. Người duyệt không phân biệt được giá thật bằng 0 với dữ liệu còn thiếu.

#### Root Cause
`Number(raw)` chuyển chuỗi toàn khoảng trắng thành 0. Kiểm `Number.isFinite` ở bước sau vẫn cho dòng đó qua.

#### Reproduction
Chạy mỗi block với `" "`, `"0"` và `"12"`. Fixture giả định các giá còn lại là chuỗi biểu diễn số nguyên không âm.

#### Debugging
So sánh giá trị staging và kết quả chuẩn hóa theo cùng ID. Dùng `JSON.stringify` để thấy ô trống hoặc có khoảng trắng.

#### Tools
Node.js, fixture của parser và dữ liệu staging đã giới hạn đúng các dòng cần xem.

#### Solution
Kiểm `raw.trim() === ""` trước khi chuyển số. Giữ điều kiện kiểm số hữu hạn sau bước chuyển như cũ.

#### Code Before
```js run
function parsePrice(raw) {
  const value = Number(raw);
  return Number.isFinite(value) ? String(value) : "invalid_price";
}
console.log([" ", "0", "12"].map(parsePrice).join(", "));
```
```output
0, 0, 12
```

#### Code After
```js run
function parsePrice(raw) {
  if (raw.trim() === "") return "missing_price";
  const value = Number(raw);
  return Number.isFinite(value) ? String(value) : "invalid_price";
}
console.log([" ", "0", "12"].map(parsePrice).join(", "));
```
```output
missing_price, 0, 12
```

#### Trade-off
Kiểm ô trống giữ được phân biệt giữa 0 và vắng giá. Với nguồn cho phép ghi đè giá thành rỗng, mô hình đích cần biểu diễn thao tác xóa giá tường minh, chẳng hạn một trạng thái riêng.

#### Prevention
Đưa ô rỗng, ô toàn khoảng trắng và chuỗi `"0"` vào test schema. Kiểm cả preview lẫn kết quả transform.

#### Interview Answer
Tôi sẽ so dòng nguồn với giá sau khi đổi kiểu. Ở đây `Number` biến khoảng trắng thành 0, nên phần kiểm số vẫn cho qua. Tôi kiểm ô trống trước, rồi thử cả giá 0 thật để giữ đúng nghiệp vụ.

### Case: Tồn kho snapshot bị cộng hai lần khi phát lại batch
> group: data-consistency | tech: etl | priority: P0 | project: -

#### Scenario
Case minh họa: Feed báo số lượng tồn hiện tại là 7. Worker ghi xong nhưng mất xác nhận, nên upstream phân phối lại cùng một dòng.

#### Symptom
Vẫn có đúng một dòng cho `supplier-4/A7`, nhưng tồn kho ở đích tăng từ 7 lên 14.

#### Root Cause
Load xử lý trường `quantity` như delta và cộng vào trạng thái đã có. Theo hợp đồng của feed, trường đó là snapshot số lượng tuyệt đối.

#### Reproduction
Chạy mỗi block JS với cùng dòng được giao hai lần. So số dòng đích và số lượng cuối sau mỗi lần load.

#### Debugging
Tra định nghĩa `quantity` trong schema, so giá trị transform với biểu thức update. Kiểm log xem hai lần xử lý có cùng fingerprint hay revision nguồn.

#### Tools
Node.js, fixture replay cùng dòng và trace theo khóa nghiệp vụ để đối soát số lượng.

#### Solution
Gán số lượng từ snapshot trong upsert theo cùng khóa. Nếu nguồn có revision, kiểm version trong lệnh ghi như ví dụ 3 để chống ghi cũ tới muộn.

#### Code Before
```js run
const stock = new Map();
const row = { key: "supplier-4/A7", quantity: 7 };
function load(item) {
  stock.set(item.key, (stock.get(item.key) ?? 0) + item.quantity);
  console.log(stock.size, stock.get(item.key));
}
load(row);
load(row);
```
```output
1 7
1 14
```

#### Code After
```js run
const stock = new Map();
const row = { key: "supplier-4/A7", quantity: 7 };
function load(item) {
  stock.set(item.key, item.quantity);
  console.log(stock.size, stock.get(item.key));
}
load(row);
load(row);
```
```output
1 7
1 7
```

#### Trade-off
Gán giá trị phù hợp với feed snapshot. Nếu nguồn gửi giao dịch tăng hoặc giảm kho, cần dedupe theo ID sự kiện và áp delta trong cùng giao dịch ghi dấu đã xử lý.

#### Prevention
Test phân phối lại mỗi batch và phát bản ghi cũ sau bản mới. Xác nhận số dòng và số lượng cuối, vì chỉ đếm dòng sẽ bỏ sót lỗi cộng lặp.

#### Interview Answer
Một dòng vẫn có thể sai dù unique key hoạt động. Tôi xem feed gửi số lượng hiện tại hay số lượng chênh lệch. Ví dụ này gửi số lượng hiện tại, nên upsert gán 7 và chạy lại vẫn là 7.

### Case: Resume bỏ qua cả lô sau lỗi ghi tạm thời
> group: reliability | tech: etl, nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Worker đọc cursor 41 và 42. Lần ghi đầu bị lỗi trước khi kho đích áp bất kỳ dòng nào. Lần thử sau đọc tiếp dựa trên checkpoint đã lưu.

#### Symptom
Batch đầu báo lỗi. Sau khi worker chạy lại, không có dòng nào trong đích dù checkpoint đã là 42.

#### Root Cause
Checkpoint được lưu trước load. Sau khi load thất bại, worker vẫn bắt đầu lần sau từ sau 42 nên bỏ qua cả hai dòng.

#### Reproduction
Chạy từng block. `failOnce` mô phỏng lần ghi đầu thất bại trước commit. Biến `checkpoint` và `Set` đại diện chỗ lưu bền giữa hai lần gọi worker trong fixture.

#### Debugging
So các sự kiện đọc lô, nâng checkpoint và commit theo cùng batch ID. Tái hiện bằng một lỗi tại adapter ngay trước commit.

#### Tools
Node.js, kiểm thử có chèn lỗi, log checkpoint và dữ liệu ghi thành công ở kho đích.

#### Solution
Chỉ cập nhật checkpoint sau khi load đã trả thành công. Với transaction chung, có thể ghi cả mốc và kết quả rồi commit cùng nhau. Fixture kiểm đường lỗi xảy ra trước khi commit.

#### Code Before
```js run
const source = [41, 42];
const loaded = new Set();
let checkpoint = 40;
let failOnce = true;

function load(rows) {
  if (failOnce) {
    failOnce = false;
    throw new Error("write_failed");
  }
  for (const row of rows) loaded.add(row);
}

function run() {
  const rows = source.filter((cursor) => cursor > checkpoint);
  if (!rows.length) return;
  checkpoint = rows.at(-1);
  load(rows);
}

try { run(); } catch (error) { console.log(error.message, checkpoint); }
run();
console.log(checkpoint, [...loaded].join(",") || "empty");
```
```output
write_failed 42
42 empty
```

#### Code After
```js run
const source = [41, 42];
const loaded = new Set();
let checkpoint = 40;
let failOnce = true;

function load(rows) {
  if (failOnce) {
    failOnce = false;
    throw new Error("write_failed");
  }
  for (const row of rows) loaded.add(row);
}

function run() {
  const rows = source.filter((cursor) => cursor > checkpoint);
  if (!rows.length) return;
  load(rows);
  checkpoint = rows.at(-1);
}

try { run(); } catch (error) { console.log(error.message, checkpoint); }
run();
console.log(checkpoint, [...loaded].join(",") || "empty");
```
```output
write_failed 40
42 41,42
```

#### Trade-off
Nếu hai bước ở hai hệ lưu trữ, worker có thể dừng sau commit của load nhưng trước lúc lưu mốc. Khi đó batch tới lại, nên đích cần upsert lũy đẳng hoặc dedupe sự kiện. Transaction chung giảm cửa sổ này khi thiết kế cho phép.

#### Prevention
Chèn lỗi cả trước commit và sau commit trước lúc lưu mốc. Kiểm rằng không mất dòng và không nhân đôi giá trị khi resume.

#### Interview Answer
Nếu lần chạy lại thấy batch rỗng, tôi sẽ kiểm mốc đã tăng lúc nào. Ví dụ này nâng mốc trước khi ghi, nên mất cả lô. Tôi gắn checkpoint với kết quả đã commit và thiết kế lần chạy lại an toàn.

### Case: Một mã tiền tệ chưa hỗ trợ chặn các dòng hợp lệ phía sau
> group: reliability | tech: etl | priority: P1 | project: -

#### Scenario
Case minh họa: Một feed có ba dòng. Dòng giữa có mã tiền tệ `XXX` ngoài tập hỗ trợ `USD`, `JPY`. Chính sách cho phép nạp từng phần và trả danh sách dòng cần duyệt.

#### Symptom
Worker gặp `B8` rồi ném lỗi, không tới được `C9`. Sau retry với cùng đầu vào, kết quả vẫn như cũ.

#### Root Cause
Load xử lý lỗi dữ liệu xác định theo từng dòng như lỗi phải hủy phần còn lại của cả batch. Retry không thay đổi mã tiền tệ trong staging.

#### Reproduction
Chạy hai block Node.js với cùng thứ tự ba dòng. Bản đầu dừng sau `A7`. Bản sau giữ `A7`, `C9` và ghi lý do cách ly cho `B8`.

#### Debugging
So số dòng đã đọc, đã ghi và đã cách ly. Kiểm mã lỗi để biết đây là dữ liệu sai hay lỗi giao tiếp tới kho đích.

#### Tools
Fixture loader, log mã validation theo stage ID và giao diện hoặc truy vấn xem các dòng quarantine.

#### Solution
Ghi `unsupported_currency` vào quarantine cùng tham chiếu dòng, rồi tiếp tục. Trong hệ thật, nếu ghi bản ghi cách ly thất bại thì báo lỗi của batch và giữ checkpoint.

#### Code Before
```js run
const rows = [["A7", "USD"], ["B8", "XXX"], ["C9", "JPY"]];
const supported = new Set(["USD", "JPY"]);
const loaded = [];
const quarantine = new Map();

try {
  for (const [stageId, currency] of rows) {
    if (!supported.has(currency)) {
      throw new Error("unsupported_currency");
    }
    loaded.push(stageId);
  }
} catch (error) {
  console.log(error.message);
}
console.log("loaded:", loaded.join(","));
console.log("quarantine:", JSON.stringify([...quarantine]));
```
```output
unsupported_currency
loaded: A7
quarantine: []
```

#### Code After
```js run
const rows = [["A7", "USD"], ["B8", "XXX"], ["C9", "JPY"]];
const supported = new Set(["USD", "JPY"]);
const loaded = [];
const quarantine = new Map();

try {
  for (const [stageId, currency] of rows) {
    if (!supported.has(currency)) {
      quarantine.set(stageId, "unsupported_currency");
      continue;
    }
    loaded.push(stageId);
  }
} catch (error) {
  console.log(error.message);
}
console.log("loaded:", loaded.join(","));
console.log("quarantine:", JSON.stringify([...quarantine]));
```
```output
loaded: A7,C9
quarantine: [["B8","unsupported_currency"]]
```

#### Trade-off
Nạp từng phần giảm tình trạng một dòng sai chặn cả batch nhưng tạo trạng thái đích chưa đủ. Nếu lô là một bộ giá cần áp nguyên vẹn, dừng và đưa lô về hàng chờ duyệt phù hợp hơn.

#### Prevention
Kiểm batch có lỗi ở giữa và khả năng xử lý lại chỉ dòng đã sửa. Giữ kết quả phân loại có thể đối soát cho mọi stage ID trước khi nâng checkpoint.

#### Interview Answer
Tôi sẽ hỏi batch được phép nhập từng phần không. Nếu được, tôi lưu dòng lỗi với tham chiếu và lý do, rồi cho dòng tốt chạy tiếp. Tôi chỉ xác nhận batch đã xử lý khi cả phần nạp và phần cách ly đã được lưu.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| ETL Services | Experience | PIM | Mở rộng các dịch vụ ETL NestJS để hỗ trợ luồng dữ liệu sản phẩm. | Có minh chứng dự án | Chuẩn bị một thay đổi thực tế có thể giải thích. Upsert, checkpoint và quarantine trong bài là kiến thức bổ trợ phỏng vấn. |
| Web Extraction Schema | Experience | PIM | Làm màn hình React cấu hình schema trích xuất web và thử trích xuất từ PDF và web. | Có minh chứng dự án | Trình bày đường đi từ cấu hình đến preview trong phạm vi công việc đã làm. |
| NestJS | Technical Skills + Experience | PIM | Mở rộng dịch vụ ETL bằng NestJS. | Có minh chứng dự án | Nối kinh nghiệm service với câu hỏi về ranh giới Extract, Transform và Load. Cấu trúc provider trong bài là kiến thức bổ trợ phỏng vấn. |

## english

### EN: What do you keep from the source before you transform a row?

**VI:** Bạn giữ gì từ nguồn trước khi transform một dòng?

**Answer:** I would keep the raw row, its location and the schema version. I would also keep the original file or page, or a reference to a fixed copy, so I could run the parser again on the same input.

**Answer VI:** Tôi sẽ giữ dòng thô, vị trí và phiên bản schema. Tôi cũng sẽ giữ tệp hoặc trang gốc, hoặc tham chiếu tới một bản cố định, để có thể chạy lại parser trên đúng đầu vào.

**Vocabulary:** raw /rɔ/ thô, location /loʊˈkeɪʃən/ vị trí

**Grammar:** `So I could + động từ nguyên mẫu` nêu mục đích của việc giữ bản gốc trong tình huống giả định.

### EN: Why would you check a price before converting it to a number?

**VI:** Vì sao bạn kiểm giá trước khi chuyển về dạng số?

**Answer:** A blank string can turn into zero in JavaScript. I check for a blank value first, because zero can be a valid price.

**Answer VI:** Chuỗi trống có thể biến thành 0 trong JavaScript. Tôi kiểm giá trị trống trước vì 0 có thể là giá hợp lệ.

**Vocabulary:** blank /blæŋk/ trống, convert /kənˈvɝt/ chuyển đổi

**Grammar:** `Before + V-ing` cho biết bước kiểm xảy ra trước khi đổi kiểu.

### EN: How do you protect the target when the same stock row arrives twice?

**VI:** Bạn bảo vệ dữ liệu đích thế nào khi cùng một dòng tồn kho đến hai lần?

**Answer:** I use a stable key for the row. If the feed sends the current stock count, I set the count from the snapshot. I check its revision as part of the write so an older snapshot cannot overwrite a newer one.

**Answer VI:** Tôi dùng khóa ổn định cho dòng. Nếu feed gửi số lượng tồn hiện tại, tôi gán số lượng từ snapshot. Tôi kiểm revision ngay trong thao tác ghi để bản cũ không ghi đè giá trị mới hơn.

**Vocabulary:** stable /ˈsteɪbəl/ ổn định, stock /stɑk/ hàng tồn kho

**Grammar:** `If + hiện tại đơn` nêu điều kiện nghiệp vụ của phép ghi.

### EN: When can a worker save the next checkpoint?

**VI:** Khi nào worker có thể lưu checkpoint kế tiếp?

**Answer:** The worker can save it once the result for every row in that range is durable, or save it in the same transaction. After a restart, the worker reads the last committed checkpoint.

**Answer VI:** Worker có thể lưu mốc khi kết quả của mọi dòng trong đoạn đó đã được lưu bền vững, hoặc lưu mốc trong cùng transaction. Sau khi khởi động lại, worker đọc checkpoint đã commit gần nhất.

**Vocabulary:** range /reɪndʒ/ đoạn, record /rɪˈkɔrd/ ghi lại

**Grammar:** `Every + danh từ số ít` trong `every row` nhấn mạnh từng dòng đều phải có kết quả.

### EN: What belongs in a quarantine record?

**VI:** Một bản ghi quarantine cần chứa gì?

**Answer:** I keep the reason for the error and a reference to the source row. I also keep the rule version so we can review the same case later.

**Answer VI:** Tôi giữ lý do lỗi và tham chiếu tới dòng nguồn. Tôi cũng giữ phiên bản rule để sau này kiểm lại đúng tình huống đó.

**Vocabulary:** reference /ˈrɛfɚəns/ tham chiếu, reason /ˈrizən/ lý do

**Grammar:** `So + chủ ngữ + can` nêu mục đích ở `so we can review`.

### EN: What did you work on in the PIM data workflow?

**VI:** Bạn đã làm gì trong luồng dữ liệu của PIM?

**Answer:** I built React screens to set up web extraction schemas and test extraction from PDF files and websites. I also extended NestJS ETL services for product data workflows.

**Answer VI:** Tôi làm màn hình React để cấu hình schema trích xuất web và thử trích xuất từ PDF và web. Tôi cũng mở rộng dịch vụ ETL NestJS cho luồng dữ liệu sản phẩm.

**Vocabulary:** built /bɪlt/ đã xây dựng, extended /ɪkˈstɛndɪd/ đã mở rộng

**Grammar:** `Built` và `extended` ở quá khứ đơn để kể việc đã làm.

## quick-review

### Key concepts

- Extract đọc và giữ nguồn gốc. Transform chuẩn hóa theo schema. Validate kiểm cấu trúc, kiểu và nghiệp vụ. Load nạp theo khóa và chính sách cập nhật.
- Staging giữ bản thô hoặc bản trung gian có thể đọc lại. Quarantine lưu kết quả lỗi, lý do và tham chiếu tới dữ liệu nguồn để sửa.

### Mechanisms

- Chọn unique key từ định danh bền vững của nguồn. Upsert snapshot theo giá trị tuyệt đối, chặn revision cũ ở đích. Với delta, dedupe theo ID sự kiện.
- Mỗi dòng trước mốc checkpoint phải có kết quả đã lưu. Nếu chung database, gom kết quả nạp, quarantine và checkpoint vào giao dịch. Nếu khác hệ, chuẩn bị xử lý replay sau khi đích đã ghi.
- So số dòng theo các nhóm accepted, stale, quarantined và retryable. Tách schema drift cấp batch khỏi lỗi dữ liệu riêng lẻ.

### Common mistakes

- Dùng ép kiểu thay cho validation, khiến ô trống thành 0 hoặc chỉ đọc một phần giá trị.
- Nâng mốc ngay sau extract hoặc lấy mốc lớn nhất của các worker dù còn lỗ hổng phía trước.
- Chạy lại lô làm cộng số lượng lần nữa hoặc làm bản ghi cũ thắng bản mới.

### Production solutions

- Gắn version schema và dấu vết nguồn cho từng batch. Chèn lỗi trước và sau commit để thử resume. Kiểm cả trạng thái đích và checkpoint.
- Đặt chính sách dừng khi lỗi cấp schema hoặc đích mất kết nối, và giữ đường xử lý lại dòng bị cách ly theo quy tắc đã duyệt.

### Interview keywords

- Staging, lineage, schema drift, idempotent upsert, source revision, checkpoint, quarantine, replay.

### Câu hỏi đào sâu

- Nếu hệ ghi đích xác nhận theo từng item, batch đã ghi 90 dòng, 10 dòng lỗi tạm thời, bạn lưu mốc và retry thế nào để không bỏ sót?
- Nếu hai worker cùng đọc một checkpoint, cơ chế nào tại kho đích đảm bảo dữ liệu mới thắng và mốc không đi lùi?
