Bài này luyện cách trình bày phần React và NestJS bạn đã làm ở PIM, từ cấu hình trích xuất đến luồng xử lý dữ liệu sản phẩm. Khi interviewer yêu cầu vẽ pipeline, hãy chỉ rõ đâu là lần thử schema, đâu là thao tác cập nhật catalog và dữ liệu nào nối kết quả với nguồn gốc.

## objectives

- Giới thiệu đúng domain, quy mô team và vai trò của mình ở PIM.
- Mô tả một extraction schema có phiên bản, trường bắt buộc và cách kiểm tra số kết quả.
- Thiết kế lần chạy thử không cập nhật catalog, với liên kết từ dữ liệu trích tới trang PDF.
- Giải thích cách chọn sản phẩm hiện hữu và giữ ID chuẩn khi ghi dữ liệu.
- Phân tích một batch ghi lỗi giữa chừng và điều kiện để chạy lại an toàn.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| catalog | /ˈkætəˌlɔɡ/ | danh mục sản phẩm | Bộ bản ghi sản phẩm người dùng tìm và cập nhật |
| extraction | /ɪkˈstrækʃən/ | trích xuất | Lấy giá trị từ tài liệu hoặc trang web theo quy tắc |
| selector | /səˈlɛktɚ/ | bộ chọn | Xác định phần tử DOM để đọc trường |
| schema | /ˈskimə/ | lược đồ | Mô tả trường, quy tắc lấy và tiêu chí kiểm |
| provenance | /ˈprɑvənəns/ | thông tin nguồn gốc | Gắn kết quả với tài liệu, phiên bản và vị trí nguồn |
| preview | /ˈpriˌvju/ | bản xem thử | Kết quả kiểm tra cấu hình trước khi áp dụng |
| normalization | /ˌnɔrmələˈzeɪʃən/ | chuẩn hóa | Chuyển dữ liệu nguồn về biểu diễn có hợp đồng rõ |
| reconciliation | /ˌrɛkənsɪliˈeɪʃən/ | đối soát | So dòng trích xuất với sản phẩm đã có |
| idempotency | /ˌaɪdəmˈpoʊtənsi/ | tính lũy đẳng | Lặp lại cùng thao tác có hiệu lực dự kiến như khi thực hiện một lần |
| checkpoint | /ˈtʃɛkˌpɔɪnt/ | mốc xử lý | Đánh dấu phần dữ liệu đã hoàn tất để tiếp tục |

## fundamentals

### WHAT: PIM và phần việc theo CV

| Mục | Dữ kiện |
|---|---|
| Dự án và domain | Nền tảng quản lý thông tin sản phẩm tại Nhật Bản, từ tháng 10/2024 đến tháng 3/2025 |
| Vai trò | Frontend developer, backend developer và reviewer |
| Team | 4 frontend, 5 backend, 2 QC |
| Stack có căn cứ | React cho các màn hình, NestJS cho ETL services |
| Frontend | Làm màn hình React cấu hình web extraction schema và thử trích dữ liệu từ PDF và web, có PDF viewer nhúng và tìm kiếm sản phẩm |
| Backend | Mở rộng NestJS ETL services phục vụ luồng dữ liệu sản phẩm |

Trong domain này, một bản ghi sản phẩm có thể nhận dữ liệu từ tài liệu hoặc web. Phần khó khi thiết kế là biết trường nào lấy được, giá trị nào đáng tin và bản ghi gốc nào sẽ được cập nhật. Tên trường, quy tắc chuẩn hóa và công nghệ lưu trữ thực tế cần [điền chi tiết thực tế].

### WHY: Xem đúng nguồn trước khi cập nhật catalog

Một selector trả về text hợp lệ về hình thức vẫn có thể đọc nhầm giá của sản phẩm khác. Màn hình test nên chỉ ra selector khớp bao nhiêu phần tử, giá trị thô là gì, đã biến đổi thành gì và vị trí nào trong nguồn tạo ra kết quả. PDF viewer hỗ trợ mở đúng tài liệu và đúng trang để kiểm. Với PIM, trọng tâm trả lời là kiểm quy tắc và chọn sản phẩm cần đối soát. Luồng sửa trực tiếp bảng báo giá của Smart Hub xem bài 11.1.

### HOW: Thiết kế tham chiếu từ schema đến cập nhật

React quản lý form và gọi API chạy schema. Mỗi trường có tên, selector trong một phạm vi dự kiến, số kết quả chấp nhận được, cờ bắt buộc và quy tắc chuẩn hóa đã định danh. Khi chạy thử, ghi lại revision của draft và phiên bản nguồn. UI hiển thị kết quả theo lần chạy và báo rõ nếu draft đã đổi. Trong NestJS, controller nhận yêu cầu, còn provider điều phối trích xuất và chuẩn hóa. Chỉ đường apply gọi loader. [NestJS Providers](https://docs.nestjs.com/providers)

### Khi nào dùng, khi nào không

- Với HTML đã có trường cần đọc, extractor tĩnh đủ để kiểm selector. Khi trường chỉ xuất hiện sau khi JavaScript chạy, dùng fixture của DOM sau render và xác định điều kiện biết trường đã sẵn sàng.
- Dùng tìm theo định danh có phạm vi khi có SKU hoặc mã nguồn đáng tin. Dùng tên và thuộc tính để gợi ý ứng viên khi mã thiếu hoặc người dùng chưa biết mã, sau đó cho người dùng xác nhận.
- Preview riêng phù hợp cho schema còn chỉnh nhiều. Chạy lại khi publish nếu nghiệp vụ cần bản nguồn mới nhất. Nếu cần tái lập đúng kết quả đã duyệt, áp dụng đúng snapshot và kiểm phiên bản trước khi ghi.

### Hiểu lầm thường gặp

- Một lượt test thành công chỉ xác nhận schema trên nguồn đã thử. Kiểm thêm trường hợp phần tử vắng mặt, kết quả nhiều hơn một và layout nguồn thay đổi.
- Viewer và extractor giải quyết hai việc. Viewer hiển thị trang, extractor lấy dữ liệu. PDF scan có thể cần OCR trong thiết kế tham chiếu, tùy khả năng của nguồn và dịch vụ.
- GET/POST của API chỉ là một phần hợp đồng. Với preview, kiểm cả việc ghi catalog, phát event và gọi thao tác load. Chi tiết pipeline và validation xem bài 5.6.

## internals

### Thiết kế tham chiếu: Hai đường chạy dùng chung quy tắc

| Bước | Dữ liệu và hành vi | Điểm kiểm |
|---|---|---|
| 1. Chụp input | Gắn `runId` với source ID, phiên bản nguồn và revision schema | Hai lần chạy từ hai revision phân biệt được |
| 2. Extract | Web đọc DOM trong phạm vi dòng sản phẩm. PDF trả trường và tham chiếu trang nếu extractor hỗ trợ | Báo số lần khớp và lưu giá trị thô |
| 3. Transform | Áp bộ chuẩn hóa theo cột, định dạng, đơn vị và locale đã khai báo | Tách lỗi thiếu trường khỏi lỗi giá trị bất hợp lệ |
| 4. Preview | Trả dữ liệu chuẩn hóa kèm lỗi từng trường và tham chiếu nguồn | Kết thúc đường preview ở đây |
| 5. Đối soát | Người dùng tìm và chọn sản phẩm nếu cần cập nhật một bản ghi hiện hữu | Dùng ID ổn định của sản phẩm, kiểm trong phạm vi catalog |
| 6. Load | Áp thay đổi có khóa idempotency hoặc cập nhật theo khóa nghiệp vụ | Chỉ tăng checkpoint sau khi phần tương ứng đã hoàn tất |

Selector web có phạm vi theo phần tử sản phẩm. Nếu mong đúng một giá, sử dụng kết quả đếm được và báo lỗi khi khớp 0 hoặc nhiều phần tử. Trong browser, `querySelector()` trả phần tử khớp đầu tiên hoặc `null`. Nó hữu ích khi contract cho phép lấy phần tử đầu tiên. `querySelectorAll()` trả static NodeList nên có thể kiểm số kết quả rồi lấy giá trị. [DOM Standard, ParentNode](https://dom.spec.whatwg.org/#interface-parentnode)

Trong một viewer có nhận vùng đánh dấu, tham chiếu nên đi kèm phiên bản PDF và số trang. Nếu vị trí ở hệ PDF, viewer cần biến đổi theo viewport gồm crop, scale và rotation theo dữ liệu trang. PDF.js là một ví dụ thư viện có viewport với phép biến đổi từ hệ PDF sang hệ canvas. Nếu viewer chỉ hỗ trợ nhảy trang, link tới trang là mức liên kết có thể kiểm. [PDF.js Examples](https://mozilla.github.io/pdf.js/examples/index.html)

### Mô hình đơn giản hóa và implementation thực tế

Ở đây, extractor là hàm cho đầu ra thô, bước ghi được mô phỏng bằng map, và PDF viewer nhận số trang nội bộ. DOM Standard quy định hành vi truy vấn DOM của browser. Cách thư viện HTML server-side xử lý CSS selector cần kiểm theo phiên bản cụ thể. Viewer, nền tảng lưu trữ, loại tác vụ ETL và định dạng schema thật của PIM là dữ kiện cần bổ sung từ phần việc có thể mô tả. Kết quả chạy lại ổn định của một map chỉ kiểm được logic khóa. Trong hệ thống thật, cần xác nhận tính nguyên tử, xử lý xung đột và side effect đi kèm.

## workflow

```flow
title: Thiết kế tham chiếu cho kiểm schema và áp dụng dữ liệu PIM
Chụp nguồn và draft | Gắn revision schema và phiên bản nguồn cho lượt chạy.
Trích dữ liệu | Chạy extractor web hoặc PDF và giữ vị trí nguồn.
Chuẩn hóa trường | Tách trường thiếu, dữ liệu sai và giá trị dùng được.
Trả preview | Hiện giá trị thô, giá trị chuẩn và liên kết tới nguồn.
Chọn sản phẩm | Xác nhận bản ghi catalog bằng ID trong bước áp dụng.
Ghi dữ liệu | Áp thay đổi đã duyệt và ghi mốc sau khi hoàn tất.
```

Đọc bốn bước đầu như một lượt test trên màn hình cấu hình. Hai bước cuối thuộc thao tác áp dụng tường minh. Nếu interviewer hỏi cách tái hiện lỗi, chọn một trường ở bước trích, chỉ vào nơi so giá trị thô với dữ liệu gốc rồi mô tả tiêu chí bước chuẩn hóa nhận hay loại nó.

## code

### Ví dụ 1: Dò selector trong đúng dòng sản phẩm

Một trang mẫu có giá hiển thị và giá trong đoạn thông tin phụ. Tester cần nhận thấy schema quá rộng trước khi chấp nhận một giá trị duy nhất. Lưu block thành file HTML và mở trong browser.

```html
<!doctype html>
<meta charset="utf-8">
<article id="product">
  <span class="price">1200</span>
  <aside><span class="price">980</span></aside>
</article>
<pre id="result"></pre>
<script>
  const product = document.querySelector("#product");
  const selectors = [".price", ":scope > .price"];
  document.querySelector("#result").textContent = selectors.map((selector) => {
    const matches = product.querySelectorAll(selector);
    const value = matches.length === 1 ? matches[0].textContent.trim() : "ambiguous";
    return selector + " " + matches.length + " " + value;
  }).join("\n");
</script>
```

Kết quả mong đợi gồm hai dòng `.price 2 ambiguous` và `:scope > .price 1 1200`. Selector đầu so với mọi descendant trong fixture. Selector thứ hai neo quan hệ con trực tiếp vào `product` nhờ `:scope`.

**Lỗi thường gặp** Lấy phần tử đầu tiên rồi cho test pass dù có hai ứng viên. Giá có thể sai ngay khi phía nguồn đổi thứ tự các khối.

**Ứng dụng production** Hiện số match trên giao diện test schema. Nếu schema hỗ trợ danh sách lặp, tách rõ selector của các dòng và selector của một trường trong từng dòng.

### Ví dụ 2: Tìm ứng viên trong catalog rồi xác nhận bằng mã

Hai sản phẩm có tên giống nhau. UI cần hiện đủ cả hai và đưa đúng ID vào lựa chọn sau khi người dùng xác nhận mã.

```js run
const products = [
  { id: "p-17", sku: "LMP-10", name: "Desk lamp" },
  { id: "p-41", sku: "LMP-20", name: "Desk lamp" },
];
const candidates = products.filter(({ name }) => name.toLowerCase().includes("lamp"));
const selected = candidates.find(({ sku }) => sku === "LMP-20");
console.log(candidates.map(({ sku }) => sku).join(", "));
console.log(selected?.id ?? "needs review");
```
```output
LMP-10, LMP-20
p-41
```

Lọc tên chỉ trả ứng viên. So SKU giả định duy nhất trong catalog để xác định lựa chọn của ví dụ. Khi ghi, contract dẫn tới `p-41` thay vì gửi tên hiển thị. Nếu SKU chỉ duy nhất theo nhà cung cấp, thêm phạm vi vào điều kiện xác nhận.

**Lỗi thường gặp** Lấy ứng viên đầu tiên hoặc viết đè khi dữ liệu từ hai nguồn cùng có mã nhưng phạm vi khác nhau.

**Ứng dụng production** Hiển thị mã và thuộc tính phân biệt cạnh tên. Kiểm trạng thái không có kết quả, nhiều kết quả và bản ghi vừa bị đổi từ lúc người dùng chọn.

### Ví dụ 3: So phiên bản schema hiện tại với kết quả test

Người dùng sửa draft sau khi bấm chạy thử. Kết quả cũ vẫn có thể được xem kèm revision đã kiểm. Giao diện chỉ nên hiện dấu hợp lệ khi cả revision của draft và revision của nguồn test vẫn khớp lần chạy.

```js run
function statusForDraft(current, run) {
  if (current.schemaRevision !== run.schemaRevision ||
      current.sourceRevision !== run.sourceRevision) return "run again";
  return run.invalidFields.length === 0 ? "valid" : "review fields";
}

const current = { schemaRevision: 4, sourceRevision: "source-v2" };
const run = { ...current, invalidFields: [] };
console.log(statusForDraft(current, run));
console.log(statusForDraft({ ...current, schemaRevision: 5 }, run));
console.log(statusForDraft({ ...current, sourceRevision: "source-v3" }, run));
console.log(statusForDraft(current, { ...run, invalidFields: ["title"] }));
```
```output
valid
run again
run again
review fields
```

So cả hai revision trước, rồi mới xét danh sách vi phạm. Khi schema chuyển lên revision 5 hoặc nguồn test đổi revision, kết quả cũ vẫn là lịch sử của lần chạy đó. UI có thể hiển thị lịch sử bên cạnh draft hiện tại và yêu cầu kiểm lại trước khi áp dụng.

**Lỗi thường gặp** Lưu một cờ `isValid` duy nhất rồi để cờ đó tồn tại qua các lần sửa selector hoặc đổi nguồn test.

**Ứng dụng production** Gắn kết quả với schema revision và source revision. Khi áp dụng, backend kiểm giá trị mà nó thực sự sẽ xử lý. Giữ lý do thất bại theo từng trường để người dùng sửa đúng chỗ.

## comparison

| Lựa chọn trong thiết kế tham chiếu | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Trích từ HTML đã nhận | Ít tài nguyên, fixture tĩnh dễ kiểm | Chỉ đọc được dữ liệu có trong HTML đó | Trường cần lấy đã có khi tải nguồn |
| Trích từ DOM sau khi browser render | Thấy dữ liệu được render phía client | Thêm thời gian, tài nguyên và điều kiện chờ | Nguồn phát hành dữ liệu cần thiết sau khi chạy JavaScript |
| Tìm chính xác theo mã có phạm vi | Có cơ sở nối vào bản ghi duy nhất nếu hợp đồng mã bảo đảm | Kết quả có thể rỗng khi mã vắng hoặc khác chuẩn | SKU chuẩn hoặc định danh nguồn ổn định |
| Gợi ý theo tên và thuộc tính | Hỗ trợ người dùng khi thiếu mã | Cần xác nhận với ứng viên giống nhau | Tìm kiếm hỗ trợ đối soát |
| Checkpoint theo batch đã xử lý xong | Metadata gọn, dễ tiếp tục từ đầu batch | Cần ghi idempotent nếu phải thử lại cả batch | Dữ liệu xử lý theo lô có khóa ổn định |
| Ghi trạng thái theo từng dòng | Nêu được chính xác dòng nào cần sửa hoặc thử lại | Tăng lượng trạng thái phải lưu và đối soát | Batch có thể hoàn tất một phần theo chính sách nghiệp vụ |

## questions

### Q: PIM là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react, etl | project: pim

**Ngắn:** PIM là hệ thống quản lý thông tin sản phẩm. Dự án PIM tôi tham gia phục vụ thị trường Nhật Bản. Tôi làm các màn React để cấu hình và thử trích dữ liệu từ web, PDF, rồi mở rộng NestJS ETL services cho luồng dữ liệu sản phẩm.

**Sâu:** Team gồm 4 frontend, 5 backend và 2 QC, vai trò của tôi là frontend developer, backend developer và reviewer. Có thể chọn một thao tác trên màn test rồi kể tiếp phần service mà bạn trực tiếp mở rộng. **Bẫy follow-up.** Nếu được hỏi mô hình lưu trữ hoặc sản phẩm phục vụ những phân hệ ngoài phần của bạn, trả lời theo phần đã xác nhận [điền chi tiết thực tế].

### Q: Web extraction là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: web-extraction | project: pim

**Ngắn:** Web extraction là lấy các trường cần thiết từ dữ liệu của một trang web. Với một danh sách sản phẩm có HTML rõ ràng, tôi có thể mô tả quy tắc chọn từng dòng rồi lấy tên, mã hoặc giá trong phạm vi dòng đó.

**Sâu:** Trong thiết kế tham chiếu, extractor có đầu vào là nguồn đã chụp và config có phiên bản. HTML có giá trị sẵn thì parse tĩnh. Nếu giá chỉ có sau lúc chạy JavaScript, thử trên nguồn được phép và kiểm bằng fixture phản ánh trạng thái sau render. **Bẫy follow-up.** Nếu đổi selector mà lỗi chỉ xuất hiện trên một nguồn, so DOM snapshot trước khi chỉnh hàm chuẩn hóa.

### Q: Extraction schema là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: web-extraction, react | project: pim

**Ngắn:** Đó là cấu hình cho biết cần lấy trường nào, tìm ở đâu và khi nào coi kết quả là hợp lệ. Chẳng hạn, với giá, tôi sẽ chỉ ra selector trong dòng sản phẩm, yêu cầu đúng một kết quả và ghi rõ cách đọc định dạng số.

**Sâu:** Thiết kế tham chiếu tách selector, số kết quả, kiểu đích và quy tắc chuẩn hóa. Lần test gắn với revision cụ thể để người dùng phân biệt dữ liệu đến từ config nào. **Bẫy follow-up.** Trường không bắt buộc vẫn cần báo khi selector khớp nhiều hơn số lượng đã khai báo. Bắt buộc và đơn trị là hai thuộc tính khác nhau.

### Q: Extract, transform và load khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: etl, nestjs | project: pim

**Ngắn:** ETL là extract, transform và load. Ví dụ, extract lấy giá thô từ nguồn, transform đọc nó theo định dạng nguồn rồi kiểm có dùng được không, load mới ghi giá chuẩn vào bản ghi sản phẩm đã xác định.

**Sâu:** Ở PIM, tôi mở rộng NestJS ETL services cho luồng dữ liệu sản phẩm. Trong thiết kế tham chiếu, giữ đầu ra từng bước đủ để xác định dòng sai ở extraction, normalize hay load. **Bẫy follow-up.** Một bản ghi có JSON hợp lệ vẫn có thể sai nghiệp vụ, ví dụ đơn vị hoặc mã tiền tệ không khớp với hợp đồng của nguồn. Xem bài 5.6.

### Q: Bạn tách test extraction khỏi cập nhật catalog thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: web-extraction, etl, nestjs | project: pim

**Ngắn:** Tôi sẽ cho preview dùng cùng bước extract và transform, rồi trả kết quả và lỗi theo trường. Thao tác apply gọi đường ghi riêng sau khi người dùng xác nhận nguồn, schema và bản ghi cần cập nhật.

**Sâu:** Trong thiết kế tham chiếu, service preview của NestJS gọi extractor và transformer. Apply kiểm revision và quyền tại ranh giới ghi rồi gọi loader. **Bẫy follow-up.** Nếu preview lưu kết quả chẩn đoán, theo dõi cụ thể các lời gọi ghi và event. Test preview cần xác nhận bản ghi catalog giữ nguyên.

### Q: Bạn nối kết quả trích xuất với trang PDF như thế nào?
> type: practical | difficulty: middle | priority: P0 | skills: pdf-extraction-ui, react | project: pim

**Ngắn:** Tôi đã làm màn hình có PDF viewer nhúng để thử extraction. Nếu thiết kế tham chiếu, tôi sẽ gắn mỗi kết quả với ID tài liệu, phiên bản và số trang. Khi người dùng chọn một dòng, viewer sẽ mở đúng tài liệu và nhảy tới trang đó.

**Sâu:** Chốt trang được đánh số từ 0 hay từ 1 tại mỗi boundary. Nếu còn cần highlight, phải đưa bbox qua viewport transform tại đúng rotation và zoom. **Bẫy follow-up.** Nhãn in trên trang, chẳng hạn `iii`, có thể khác số thứ tự trang của tài liệu. Giữ chỉ số trang chính xác cho navigation và dùng nhãn cho người xem.

**Khung STAR cho màn thử extraction.** **S** Nguồn mẫu và điều người dùng cần kiểm [điền chi tiết thực tế]. **T** Phần giao diện React tôi được giao [điền chi tiết thực tế]. **A** Một tương tác dùng viewer nhúng hoặc product search mà tôi triển khai [điền chi tiết thực tế]. **R** Kịch bản nghiệm thu và đầu ra đã quan sát được [điền chi tiết thực tế].

### Q: Bạn làm gì khi tìm sản phẩm theo tên ra nhiều bản ghi?
> type: practical | difficulty: middle | priority: P0 | skills: react, web-extraction | project: pim

**Ngắn:** Tôi sẽ hiện các bản ghi kèm mã và thuộc tính giúp phân biệt. Nếu có mã tin cậy trong đúng phạm vi catalog, tôi ưu tiên dùng mã để đối soát. Khi người dùng xác nhận, thao tác tiếp theo dùng ID sản phẩm đã chọn.

**Sâu:** Tách truy vấn dùng để tìm ứng viên và quyết định bản ghi đích. Nếu tên giống nhau hoặc thiếu mã, UI giữ trạng thái chờ xác nhận. Server kiểm lại ID và điều kiện cập nhật khi nhận yêu cầu. **Bẫy follow-up.** Cùng SKU có thể là hai bản ghi hợp lệ khi hệ thống định danh theo nhà cung cấp hoặc nguồn.

### Q: Trang nguồn đổi layout làm một trường biến mất, bạn tìm lỗi ở đâu?
> type: production | difficulty: middle | priority: P0 | skills: web-extraction, etl | project: pim

**Ngắn:** Tôi sẽ lấy cùng nguồn đã dùng khi chạy test, kiểm selector có còn match và xem giá trị thô. Nếu match bằng 0, tôi đánh dấu rõ trường thiếu. Nếu có text mà parse thất bại, tôi đi tiếp vào bước transform.

**Sâu:** Đối chiếu cùng revision schema trên fixture cũ và mới. Đếm match trong phạm vi dòng, kiểm trường rỗng và text không còn đúng đơn vị. Với trường bắt buộc, gửi lỗi vào kết quả test thay vì chọn mặc định có thể bị hiểu là giá thật. **Bẫy follow-up.** Nguồn có thể trả cùng layout nhưng dữ liệu thay đổi định dạng. Đây là lỗi khác với selector mất match.

### Q: Điều gì xảy ra nếu ETL load thành công một nửa rồi mất phản hồi?
> type: production | difficulty: senior | priority: P0 | skills: etl, nestjs | project: pim

**Ngắn:** Lúc đó caller có thể chưa biết dòng nào đã được ghi. Tôi sẽ dựa vào checkpoint đã xác nhận và khả năng ghi lặp theo khóa ổn định, rồi đối chiếu kết quả từng dòng trước khi đánh dấu batch hoàn tất.

**Sâu:** Nếu dữ liệu và checkpoint cùng dùng một kho có giao dịch, thiết kế tham chiếu có thể ghi cả hai trong cùng transaction. Nếu nơi đích báo kết quả theo item, xác nhận từng item và thử lại bằng khóa ổn định, hoặc chuyển lỗi vĩnh viễn sang luồng đối soát. **Bẫy follow-up.** Upsert theo ID giúp tránh tạo bản ghi trùng. Để replay an toàn còn cần kiểm phiên bản dữ liệu và chống lặp các side effect như gửi thông báo.

### Q: Nếu interviewer hỏi engine tìm kiếm và thư viện PDF của PIM thì trả lời sao?
> type: follow-up | difficulty: middle | priority: P1 | skills: pdf-extraction-ui, react | project: pim

**Ngắn:** Tôi sẽ nói phần tôi làm là màn React có viewer nhúng và tìm sản phẩm, rồi mô tả contract tôi sử dụng. Nếu tôi chưa xác nhận engine hoặc thư viện cụ thể, tôi sẽ nói rõ phần đó và giải thích cách mình kiểm integration.

**Sâu:** Tập nói «Tôi làm phần nhận và trình bày response trên màn hình. Về engine dưới API, tôi cần kiểm lại để trả lời chính xác». Nếu có quyền xác nhận trước buổi phỏng vấn, chuẩn bị tên package, version và ví dụ hành vi mà bạn đã kiểm [điền chi tiết thực tế]. **Bẫy follow-up.** Nêu một thư viện như PDF.js chỉ trong phần thiết kế tham chiếu hoặc khi đã kiểm đúng stack dự án.

### Q: Bạn kể việc mở rộng ETL ở PIM theo STAR thế nào?
> type: follow-up | difficulty: middle | priority: P0 | skills: etl, nestjs | project: pim

**Ngắn:** Tôi sẽ chọn một yêu cầu về luồng dữ liệu sản phẩm và nói rõ bước ETL nào tôi đã sửa. Tôi sẽ mô tả dữ liệu vào, thay đổi do tôi làm và phép kiểm đầu ra dùng để nghiệm thu.

**Sâu:** **S** Nguồn và vấn đề sản phẩm cần giải quyết [điền chi tiết thực tế]. **T** Phần service tôi được giao [điền chi tiết thực tế]. **A** Thay đổi trong NestJS và cách phối hợp review hoặc QC [điền chi tiết thực tế]. **R** Hành vi đã được xác nhận [điền chi tiết thực tế]. **Bẫy follow-up.** Nếu chưa có số đo, mô tả điều người dùng hoặc pipeline làm được sau thay đổi bằng một phép kiểm thực tế.

## cases

### Case: Trường giá bị thiếu lại hiện thành số 0
> group: data-consistency | tech: web-extraction, etl | priority: P0 | project: pim

#### Scenario
Case minh họa: Extractor dùng chuỗi rỗng cho ô nguồn bị thiếu. Trường giá là bắt buộc và giá `0` vẫn hợp lệ.

#### Symptom
Lần thử hiển thị `0` cho cả chuỗi rỗng lẫn chuỗi `"0"`.

#### Root Cause
`Number("")` trả `0`. Bước transform bỏ mất trạng thái thiếu trước khi kiểm giá trị.

#### Reproduction
Chạy từng block với chuỗi rỗng, `"0"` và `"1200"`. Quan sát phần tử đầu.

#### Debugging
Ghi lại text thô và kết quả ngay sau ép kiểu. So chuỗi rỗng với giá trị `"0"`.

#### Tools
Node.js, test transformer và màn preview có cột raw value.

#### Solution
Kiểm tra chuỗi rỗng sau khi trim trước khi gọi `Number`. Fixture chỉ dùng số nguyên dạng chữ số và chuỗi rỗng.

#### Code Before
```js run
function transformPrice(raw) {
  const value = Number(raw.trim());
  return Number.isFinite(value) ? value : "invalid";
}

for (const raw of ["", "0", "1200"]) console.log(transformPrice(raw));
```
```output
0
0
1200
```

#### Code After
```js run
function transformPrice(raw) {
  if (raw.trim() === "") return "missing";
  const value = Number(raw.trim());
  return Number.isFinite(value) ? value : "invalid";
}

for (const raw of ["", "0", "1200"]) console.log(transformPrice(raw));
```
```output
missing
0
1200
```

#### Trade-off
Guard giữ được trạng thái thiếu. Dữ liệu thật cần kiểm grammar số và đơn vị của nguồn vì `Number` chấp nhận thêm các biểu diễn như exponent.

#### Prevention
Kiểm chuỗi trống, khoảng trắng, số 0 và định dạng ngoài hợp đồng bằng fixture từng nguồn.

#### Interview Answer
Tôi sẽ nhìn giá trị thô trước transform. Với JavaScript, chuỗi rỗng ép thành 0, nên tôi kiểm thiếu trước khi ép kiểu và vẫn giữ 0 nếu nguồn thật sự cung cấp giá trị đó.

### Case: Chọn dòng trích xuất mở nhầm trang PDF kế trước
> group: rendering | tech: pdf-extraction-ui, react | priority: P0 | project: pim

#### Scenario
Case minh họa: Extractor đếm trang từ 0. Viewer dùng số trang bắt đầu từ 1. Hai trang trong fixture lần lượt chứa trang bìa và bảng sản phẩm.

#### Symptom
Kết quả từ bảng sản phẩm mở được PDF nhưng hiện trang bìa.

#### Root Cause
Adapter truyền chỉ số trang từ 0 thẳng vào hàm nhận số trang từ 1.

#### Reproduction
Chạy hai block với `sourcePageIndex = 1`. Trang mong đợi là `product table`.

#### Debugging
Log revision của tài liệu và page index trả về, rồi dừng tại tham số truyền cho viewer. Kiểm hợp đồng đánh số trang ở cả hai đầu.

#### Tools
Node.js cho fixture adapter và viewer log cho lệnh chuyển trang. Nếu viewer có page label, ghi cả label và page number khi debug.

#### Solution
Đổi từ chỉ số sang số trang đúng tại adapter của viewer.

#### Code Before
```js run
const pages = ["cover", "product table"];
const viewer = { open: (pageNumber) => pages[pageNumber - 1] };
const result = { sourcePageIndex: 1 };
console.log(viewer.open(result.sourcePageIndex));
```
```output
cover
```

#### Code After
```js run
const pages = ["cover", "product table"];
const viewer = { open: (pageNumber) => pages[pageNumber - 1] };
const result = { sourcePageIndex: 1 };
console.log(viewer.open(result.sourcePageIndex + 1));
```
```output
product table
```

#### Trade-off
Đổi ở một điểm giảm nguy cơ thêm 1 hai lần. Viewer adapter cần biết convention tài liệu và kiểm giới hạn số trang khi nhận dữ liệu thực.

#### Prevention
Test trang đầu, trang cuối và tài liệu có nhãn in khác thứ tự trang. Gọi biến `pageIndex` hoặc `pageNumber` theo đúng convention.

#### Interview Answer
Tôi sẽ kiểm hai đầu đang đếm trang từ đâu. Ví dụ này extractor đếm từ 0, viewer đếm từ 1. Tôi đổi ở adapter rồi kiểm lại cả trang đầu và trang cuối.

### Case: Chạy thử schema làm xuất hiện sản phẩm mới trong catalog
> group: process | tech: etl, nestjs | priority: P0 | project: pim

#### Scenario
Case minh họa: Preview và apply dùng chung hàm chuẩn hóa. Một thay đổi service gom bước ghi vào đường dùng chung.

#### Symptom
Preview hiển thị đúng tên sản phẩm, nhưng catalog đã có dòng mới trước khi người dùng áp dụng.

#### Root Cause
Loader được gọi vô điều kiện, dù mode là `preview`.

#### Reproduction
Tạo catalog rỗng, chạy thử rồi đếm bản ghi, sau đó mới áp dụng. Catalog cần có kích thước 0 rồi 1.

#### Debugging
Đặt spy hoặc breakpoint ở bước load, chạy riêng nút «Test» và kiểm mode của lời gọi.

#### Tools
Node.js cho fixture và mock hoặc spy trên loader trong test service NestJS.

#### Solution
Chỉ gọi load khi mode là `apply`. Trong thiết kế service lớn hơn, dùng entry point riêng và chia sẻ hàm transform.

#### Code Before
```js run
const catalog = new Map();

function run(mode, record) {
  const row = { ...record, name: record.name.trim() };
  catalog.set(row.id, row);
  return row;
}

const input = { id: "p-44", name: "  Floor lamp  " };
console.log(run("preview", input).name, catalog.size);
console.log(run("apply", input).name, catalog.size);
```
```output
Floor lamp 1
Floor lamp 1
```

#### Code After
```js run
const catalog = new Map();

function run(mode, record) {
  const row = { ...record, name: record.name.trim() };
  if (mode === "apply") catalog.set(row.id, row);
  return row;
}

const input = { id: "p-44", name: "  Floor lamp  " };
console.log(run("preview", input).name, catalog.size);
console.log(run("apply", input).name, catalog.size);
```
```output
Floor lamp 0
Floor lamp 1
```

#### Trade-off
Guard sửa đúng điểm ghi của fixture. Entry point riêng trong thiết kế thật giúp kiểm quyền apply và mở rộng đường preview độc lập, đổi lại cần hai contract gọi được kiểm thử.

#### Prevention
Assert preview trả giá trị chuẩn hóa và số bản ghi đích giữ nguyên. Kiểm cả event liên quan đến cập nhật catalog nếu pipeline phát event.

#### Interview Answer
Nếu catalog thay đổi ngay sau Test, tôi sẽ lần từ request preview tới loader. Tôi giữ chung phép chuẩn hóa và kiểm rằng chỉ đường apply được gọi tới phần ghi.

### Case: Tăng checkpoint khi batch còn một dòng lỗi tạm thời
> group: reliability | tech: etl, nestjs | priority: P0 | project: pim

#### Scenario
Case minh họa: Đích trả kết quả theo item. Dòng B tạm lỗi lượt đầu, còn A đã được ghi theo khóa ổn định.

#### Symptom
Lượt retry bỏ qua cả batch vì checkpoint đã nhảy qua B. Catalog chỉ có A.

#### Root Cause
Mã cập nhật checkpoint theo kích thước batch đã thử thay vì xác nhận hoàn tất tất cả item.

#### Reproduction
Chạy lượt đầu có một lỗi tạm thời, sau đó chạy lại với đích đã hồi phục. So checkpoint và dữ liệu từng lượt.

#### Debugging
Đối chiếu count ghi thành công, batch size và giá trị checkpoint sau response đầu. Kiểm xem retry bắt đầu từ offset nào.

#### Tools
Node.js và fixture đích giả lập lỗi theo item. Trong môi trường thử nghiệm, dùng log theo batch ID và offset.

#### Solution
Giữ checkpoint nếu kết quả ghi có item thất bại. Fixture ghi bằng `Set` theo ID nên retry A trước B vẫn giữ một A.

#### Code Before
```js run
const source = ["A", "B"];
const catalog = new Set();
let checkpoint = 0;

function run(failB) {
  const batch = source.slice(checkpoint);
  const results = batch.map((id) => {
    if (failB && id === "B") return { id, ok: false };
    catalog.add(id);
    return { id, ok: true };
  });
  checkpoint += results.length;
  console.log(checkpoint, [...catalog].join(","));
}

run(true);
run(false);
```
```output
2 A
2 A
```

#### Code After
```js run
const source = ["A", "B"];
const catalog = new Set();
let checkpoint = 0;

function run(failB) {
  const batch = source.slice(checkpoint);
  const results = batch.map((id) => {
    if (failB && id === "B") return { id, ok: false };
    catalog.add(id);
    return { id, ok: true };
  });
  if (results.every(({ ok }) => ok)) checkpoint += results.length;
  console.log(checkpoint, [...catalog].join(","));
}

run(true);
run(false);
```
```output
0 A
2 A,B
```

#### Trade-off
Retry cả batch tốn lượt ghi lại. Với API đích, cần đối chiếu kết quả với từng item đã gửi trước khi coi cả batch hoàn tất. Giới hạn retry và đưa lỗi vĩnh viễn vào luồng xử lý riêng.

#### Prevention
Tạo test hỏng ở giữa batch, tiếp tục sau khi phục hồi, rồi kiểm đủ ID và không có side effect bị nhân đôi.

#### Interview Answer
Tôi sẽ kiểm checkpoint có vượt qua dòng chưa được xác nhận hay không. Nếu có, lượt retry sẽ bỏ sót dòng đó. Tôi giữ mốc ở đầu batch, chạy lại với thao tác ghi lũy đẳng rồi mới cập nhật mốc.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| React | Technical Skills + Experience | PIM | Xây màn hình cấu hình và thử web/PDF extraction. | Có minh chứng dự án | Kể một thao tác từ draft tới kết quả test. |
| Web Extraction Schema | Experience | PIM | Làm UI cấu hình schema và thử trích xuất từ web. | Có minh chứng dự án | Chuẩn bị cấu hình thật đã lược dữ liệu nhạy cảm, dùng versioning như kiến thức bổ trợ phỏng vấn. |
| PDF Extraction UI, PDF Viewer | Experience | PIM | Làm màn test extraction với PDF viewer nhúng và product search. | Có minh chứng dự án | Mô tả cách dùng viewer nhúng và tìm kiếm sản phẩm trong luồng thực tế [điền chi tiết thực tế]. |
| ETL Services | Experience | PIM | Mở rộng service cho luồng dữ liệu sản phẩm. | Có minh chứng dự án | Kể bước biến đổi hoặc service thực sự sửa. |
| NestJS | Technical Skills + Experience | PIM | Mở rộng NestJS ETL services. | Có minh chứng dự án | Nêu ranh giới module hoặc provider mình đã sửa, nếu xác nhận được. |

## english

### EN: What did you work on in the PIM project?

**VI:** Bạn làm những phần nào ở dự án PIM?

**Answer:** I built React screens to set up web extraction rules. The screens also let users test extraction from web and PDF sources. I extended NestJS ETL services for product data.

**Answer VI:** Tôi xây màn hình React để cấu hình quy tắc trích xuất web. Các màn hình cũng cho phép người dùng thử trích xuất từ nguồn web và PDF. Tôi mở rộng NestJS ETL services cho dữ liệu sản phẩm.

**Vocabulary:** rule /rul/ quy tắc, extend /ɪkˈstɛnd/ mở rộng

**Grammar:** `Let users test` dùng động từ nguyên mẫu `test` sau tân ngữ `users`.

### EN: What can an extraction schema describe?

**VI:** Extraction schema có thể mô tả những gì?

**Answer:** It can describe which fields to read and where to find them. It can also say which fields are required.

**Answer VI:** Schema có thể mô tả trường nào cần đọc và tìm ở đâu. Nó cũng có thể ghi trường nào bắt buộc.

**Vocabulary:** field /fild/ trường, required /rɪˈkwaɪɚd/ bắt buộc

**Grammar:** `Which fields to read` là cụm nghi vấn gián tiếp sau `describe`.

### EN: How would you keep a test run from changing the catalog?

**VI:** Bạn sẽ giữ cho lần chạy thử không thay đổi catalog thế nào?

**Answer:** I would let the test run read and check the data, then return a preview. A separate apply action would write the approved values.

**Answer VI:** Tôi sẽ cho lần chạy thử đọc và kiểm dữ liệu rồi trả preview. Thao tác áp dụng riêng sẽ ghi những giá trị đã được duyệt.

**Vocabulary:** approve /əˈpruv/ duyệt, preview /ˈpriˌvju/ bản xem thử

**Grammar:** `Let + tân ngữ + động từ nguyên mẫu` trong `let the test run read`.

### EN: How would you show where a value came from in a PDF?

**VI:** Bạn sẽ chỉ ra một giá trị trong PDF đến từ đâu như thế nào?

**Answer:** I would keep the PDF version and page number with the value. When the user selects the value, the viewer can open that page.

**Answer VI:** Tôi sẽ giữ phiên bản PDF và số trang cạnh giá trị. Khi người dùng chọn giá trị, viewer có thể mở trang đó.

**Vocabulary:** version /ˈvɝʒən/ phiên bản, select /səˈlɛkt/ chọn

**Grammar:** `When the user selects` xác định lúc viewer mở trang.

### EN: What would you show if two products had the same name?

**VI:** Bạn sẽ hiện gì nếu hai sản phẩm có cùng tên?

**Answer:** I would show both products with their codes and other details. The user could then choose the correct product.

**Answer VI:** Tôi sẽ hiện cả hai sản phẩm cùng mã và các chi tiết khác. Sau đó người dùng có thể chọn đúng sản phẩm.

**Vocabulary:** code /koʊd/ mã, detail /ˈditeɪl/ chi tiết

**Grammar:** `If + quá khứ đơn` đi với `would` khi nói về tình huống giả định.

### EN: When should a batch checkpoint move forward?

**VI:** Khi nào nên tăng checkpoint của một batch?

**Answer:** I would move it when the batch is complete. If some items fail, I need a clear record of what to retry.

**Answer VI:** Tôi sẽ tăng mốc khi batch hoàn tất. Nếu một số dòng lỗi, tôi cần ghi rõ phần cần thử lại.

**Vocabulary:** checkpoint /ˈtʃɛkˌpɔɪnt/ mốc xử lý, retry /ˌriˈtraɪ/ thử lại

**Grammar:** `What to retry` chỉ phần dữ liệu mà hệ thống cần xử lý lại.

### EN: How would you debug a price that appears as zero in a preview?

**VI:** Bạn sẽ gỡ lỗi giá hiển thị bằng 0 trong preview thế nào?

**Answer:** I would first look at the raw value from the source. Then I would check if the conversion turned an empty value into zero.

**Answer VI:** Tôi sẽ xem giá trị thô từ nguồn trước. Sau đó tôi sẽ kiểm phép chuyển kiểu có biến giá trị trống thành số 0 hay không.

**Vocabulary:** raw /rɔ/ thô, conversion /kənˈvɝʒən/ phép chuyển đổi

**Grammar:** `Turn A into B` diễn tả việc chuyển A thành B.

## quick-review

### Key concepts

- PIM là nền tảng quản lý thông tin sản phẩm. CV ghi React cho cấu hình và test extraction, NestJS cho ETL services, vai trò frontend/backend kiêm reviewer.
- Viewer cho người dùng thấy nguồn. Schema cho extractor biết cần đọc gì. Product search hỗ trợ tìm bản ghi catalog.

### Mechanisms

- Giữ schema revision, source revision và lỗi từng trường đi cùng kết quả thử. Với selector đơn trị, kiểm số lần khớp.
- Đối soát theo mã có phạm vi khi hợp đồng cho phép. Khi người dùng xác nhận ứng viên, gửi ID ổn định tới thao tác ghi.

### Common mistakes

- Đọc trúng node đầu nhưng bỏ qua các node khác mà selector đã match.
- Cho transform biến chuỗi thiếu thành 0, hoặc cho viewer nhận index từ 0 như page number từ 1.
- Đánh dấu hết batch trước khi đích xác nhận từng phần cần ghi.

### Production solutions

- Cùng quy tắc extract và transform cho preview và apply. Kiểm quyền và phiên bản ở đường apply.
- Có fixture layout cũ và mới, PDF nhiều trang, dữ liệu trùng tên, batch lỗi một phần rồi thử lại.

### Interview keywords

- Extraction schema, match count, provenance, embedded viewer, catalog reconciliation, validation, checkpoint.

### Câu hỏi đào sâu

- Nếu xem đúng trang mà giá bị lệch cột, phép kiểm nào phân biệt lỗi extract với lỗi chuẩn hóa?
- Chuẩn bị các dữ kiện thật:
  - Một schema đã lược dữ liệu nhạy cảm, nguồn mẫu và trường hợp test mình từng xử lý [điền chi tiết thực tế].
  - Viewer, kiểu nguồn và cách kiểm kết quả trích xuất, cùng giới hạn mình quan sát được [điền chi tiết thực tế].
  - Điều kiện tìm sản phẩm, dữ liệu dùng để chọn kết quả và phần mình phụ trách trong contract [điền chi tiết thực tế].
  - Một thay đổi NestJS ETL cụ thể, boundary mình sửa, cách kiểm cùng QC và kết quả [điền chi tiết thực tế].

