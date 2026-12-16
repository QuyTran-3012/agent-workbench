Khi được hỏi về Attainia và Kardsys, bạn cần nêu rõ mình đã làm phần nào ở mỗi dự án và giải thích được các quy tắc phía sau màn hình. Bài này luyện trả lời về quyền theo phòng ban và dự án, vòng đời requisition, catalog và kiểm tra thanh toán, với các thiết kế tham khảo để xử lý câu hỏi mở rộng.

## objectives

- Giới thiệu được domain, vai trò ghi trong CV và phạm vi công việc của từng dự án.
- Giải thích được quyền theo role, department và project khi áp vào một thao tác cụ thể.
- Vẽ được các chuyển trạng thái hợp lệ cho một requisition, kể cả khi thay workflow hoặc hủy.
- Phân biệt được SKU filter, mẫu mặt hàng, liên kết sản phẩm và dòng hàng đã thêm vào dự án.
- Kiểm tra được số tiền theo đơn vị nhỏ nhất và xử lý được phản hồi báo phí về sai thứ tự trên Angular.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| department | /dɪˈpɑrtmənt/ | phòng ban | Một phạm vi áp dụng cho chính sách truy cập |
| requisition | /ˌrɛkwəˈzɪʃən/ | phiếu yêu cầu | Yêu cầu mua sắm đi qua quy trình xét duyệt |
| approval | /əˈpruvəl/ | phê duyệt | Thao tác nghiệp vụ của người có quyền ở bước hiện tại |
| workflow substitution | /ˈwɝkˌfloʊ ˌsʌbstəˈtuʃən/ | thay quy trình | Chọn hoặc chuyển sang quy trình xử lý khác theo chính sách |
| archive | /ˈɑrkaɪv/ | lưu trữ | Đưa mục ra khỏi tập đang xử lý mà vẫn giữ bản ghi |
| stock keeping unit | /ˈstɑk ˌkipɪŋ ˌjunɪt/ | mã SKU | Mã nhận diện một mặt hàng hoặc biến thể trong phạm vi catalog |
| template | /ˈtɛmplət/ | mẫu | Giá trị hoặc cấu trúc dùng làm điểm khởi tạo |
| invoice | /ˈɪnvɔɪs/ | hóa đơn | Bản ghi số tiền và thông tin thanh toán, lập hóa đơn |
| minor unit | /ˈmaɪnɚ ˌjunɪt/ | đơn vị tiền nhỏ nhất | Đơn vị biểu diễn số tiền bằng số nguyên, ví dụ cent với USD |
| beneficiary | /ˌbɛnəˈfɪʃiˌɛri/ | người thụ hưởng | Đối tượng nhận tiền trong giao dịch chuyển tiền |
| quote | /kwoʊt/ | báo giá giao dịch | Bản phí hoặc tỷ giá có thể gắn với đầu vào và thời hạn cụ thể |

## fundamentals

### WHAT: Hai dự án, hai nhóm nghiệp vụ

| Dự án | Bối cảnh và thời gian | Stack xác nhận | Vai trò và team |
|---|---|---|---|
| Attainia | Nền tảng lập kế hoạch thiết bị y tế, 04/2021 đến 01/2023 | Vue, Vuex, REST API | CV ghi chức danh chung Frontend Developer tại TPS Software, chưa ghi vai trò riêng. Team gồm 6 frontend, 8 backend, 4 QC, 1 BA. |
| Kardsys | Nền tảng mobile money cho người dùng tại Mỹ, 10/2020 đến 04/2021 | Angular | CV chưa ghi vai trò riêng và chưa ghi cơ cấu team. |

Ở Attainia, phần việc trong CV gồm xây tính năng Vue và Vuex để thiết lập vai trò, giới hạn theo phòng ban và quản lý quyền theo dự án. Phần catalog gồm lọc SKU, mẫu mặt hàng, liên kết sản phẩm và thêm mặt hàng vào dự án. Ứng viên xây màn hình requisition và invoice, gồm payment validation, thông tin giao hàng, thông tin lập hóa đơn và trường nhà cung cấp. Phần mở rộng REST API cho approval workflow gồm kiểm tra điều kiện sửa và xóa, thay thế workflow, hủy và lưu trữ requisition.

Ở Kardsys, phần việc là xây các luồng Angular cho thanh toán nội địa và quốc tế, cùng các luồng nạp tiền qua bank transfer, debit card và payroll deposit. Khi kể phiên bản Vue hay Angular đã dùng, hãy chuẩn bị dữ kiện thực tế. Phần mô tả công việc Attainia ghi Vue và Vuex.

### WHY: Quy tắc của màn hình phải khớp với hành động nghiệp vụ

Một reviewer có thể xem phiếu nhưng chỉ được duyệt khi là người được giao ở bước hiện tại. Một SKU xuất hiện trong kết quả tìm kiếm hôm nay có thể đổi thông tin ngày mai trong khi phiếu cũ vẫn cần mở đúng bối cảnh. Một biểu mẫu thanh toán hợp lệ tại client có thể thất bại phía server vì hạn mức hoặc báo giá đã hết hiệu lực. Các câu hỏi kiểu này kiểm tra bạn hiểu dữ liệu phía sau UI và thời điểm quy tắc có hiệu lực.

### HOW: Thiết kế tham khảo cho từng phạm vi

- **Attainia.** Xét quyền thao tác theo role cùng điều kiện department và project. Giả định cả ba điều kiện đều phải thỏa, trừ khi policy quy định quyền vượt phạm vi rõ ràng. Vuex giữ dữ liệu dùng chung như tập quyền để dựng UI, còn API ra quyết định tại thời điểm ghi. Catalog giữ danh tính của sản phẩm và quan hệ giữa chúng. Dòng trong dự án giữ `productId` cùng các trường snapshot nếu nghiệp vụ cần bảo toàn nội dung đã chọn.
- **Kardsys.** Biểu mẫu Angular chia theo loại thanh toán hoặc nạp tiền. Chọn loại nghiệp vụ trước khi dựng payload để chỉ gửi trường thuộc luồng đó. Nếu có bước báo phí hoặc tỷ giá trong thiết kế tham khảo, xác nhận dựa trên báo giá của đúng đầu vào và kiểm lại ở server. CV ghi các luồng Angular, còn hợp đồng xử lý tiền phía server cần xác nhận riêng nếu được hỏi.

### Khi nào dùng, khi nào không

- Dùng Vuex cho dữ liệu nhiều view phải dùng chung như quyền theo dự án hiện hành. Giữ giá trị nhập dở của một form ở form hoặc route nếu vòng đời chỉ ở đó. Xem bài 3.3.
- Dùng reactive forms khi tập trường và validator thay đổi theo luồng hoặc cần kiểm thử ở cấp form model. Điều kiện số dư, hạn mức và trạng thái giao dịch cần dữ liệu server tại thời điểm xử lý. Xem bài 3.4 và 4.7.
- Dùng snapshot cho thuộc tính cần giữ trên requisition hoặc invoice đã phát hành theo nghiệp vụ. Thuộc tính mô tả chỉ cần hiển thị thông tin mới có thể đọc từ catalog qua ID còn liên kết.

### Hiểu lầm thường gặp

- Role cho biết người dùng được thực hiện loại hành động nào. Chính sách có thể giới hạn quyền đó theo department, project hoặc bước duyệt hiện tại.
- Workflow definition là cấu hình các bước. Workflow instance là lượt duyệt phiếu cụ thể. Chuyển definition cho instance đang chạy cần quy tắc xử lý cả lượt duyệt đã có và người đang chờ duyệt.
- Hủy là một sự kiện nghiệp vụ. Archive là quyết định về vòng đời lưu trữ và hiển thị. Xóa cần chính sách dữ liệu riêng, nhất là khi phiếu đã có lịch sử hoặc tham chiếu.

## internals

### Thiết kế tham khảo: Điều kiện và chuyển trạng thái của requisition

| Bước | Trạng thái hoặc dữ liệu cần đọc | Cơ chế xử lý |
|---|---|---|
| 1. Tạo nháp | Project, nhà cung cấp, dòng hàng, thông tin giao hàng và lập hóa đơn | Có thể lưu dở theo hợp đồng nháp, với dữ liệu nguồn và snapshot đã chọn |
| 2. Gửi duyệt | `draft`, đủ trường bắt buộc, quyền gửi và definition đang áp dụng | Tạo instance theo một version của definition, xác định bước chờ duyệt |
| 3. Duyệt một bước | `pending`, đúng bước, người xử lý hợp lệ | Ghi quyết định và chuyển bước trong cùng transaction. Hoàn tất thì thành `approved` |
| 4. Thay workflow | Trạng thái cho phép thay, quyền thay và version workflow đích | Ví dụ chính sách cho thay ở `draft`, còn `pending` phải mở lại theo quy tắc có lưu vết |
| 5. Hủy hoặc lưu trữ | Quyền riêng cho từng hành động và trạng thái đủ điều kiện | Trong mô hình này, `pending` được hủy và `cancelled` có thể archive. Giữ lịch sử cho người có quyền xem |

API có thể tạo một tài nguyên quyết định bằng `POST /requisitions/{id}/decisions` với `stepId` và hành động. Server đọc requisition trong phạm vi người dùng, xác nhận bước vẫn đang mở, sau đó ghi quyết định và bước mới một cách nguyên tử. Khi người dùng đủ quyền song trạng thái đã đổi và quyết định không còn áp dụng, `409 Conflict` phù hợp với hợp đồng này. Với `If-Match` và precondition không thỏa, dùng semantics `412 Precondition Failed` theo RFC, có ngoại lệ khi server xác định được yêu cầu thay đổi đã thành công. [RFC 9110, HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html)

### Thiết kế tham khảo: Form thanh toán và nạp tiền

Một thiết kế có hai dạng kiểm tra. Form kiểm tra cấu trúc đầu vào, trường bắt buộc và định dạng số tiền. Backend kiểm tra loại giao dịch được phép, điều kiện theo tài khoản và tính hợp lệ của báo giá nếu có. Dùng mã tiền tệ và số tiền theo đơn vị nhỏ nhất đã quy định trong hợp đồng. Nếu đổi dữ liệu mà báo giá ràng buộc, chẳng hạn số tiền hoặc người nhận, cần lấy báo giá theo đầu vào mới. Trường hợp request xác nhận đã gửi nhưng mạng ngắt, UI có thể hiển thị «đang kiểm tra kết quả» và truy vấn giao dịch bằng ID nếu API hỗ trợ.

| Nhánh tham khảo trên Angular | Câu hỏi để xác định trường và trạng thái |
|---|---|
| Thanh toán nội địa | Cần định danh người nhận theo thông tin nào? Sau khi gửi, trạng thái nào xác nhận đã tiếp nhận? |
| Thanh toán quốc tế | Có thêm quốc gia đích và tiền tệ nhận không? Nếu có tỷ giá và phí, chúng gắn với đầu vào nào và hết hạn lúc nào? |
| Nạp qua bank transfer | UI cần hiển thị tham chiếu nhận tiền nào và trạng thái nào trong lúc chờ ghi nhận khoản nạp? |
| Nạp qua debit card | Form cần thông tin gì để chọn phương thức, và hiển thị kết quả xác nhận hoặc lỗi ở bước nào? |
| Payroll deposit | UI cần hướng dẫn thiết lập nguồn nạp và theo dõi trạng thái nào trước khi khoản tiền đầu tiên được ghi nhận? |

Trong Angular, reactive forms biểu diễn trạng thái và validator bằng form model. Một yêu cầu preview dùng `HttpClient` được thực hiện khi subscribe. `switchMap` giúp UI chuyển sang kết quả của đầu vào mới và bỏ đăng ký yêu cầu preview cũ. Việc unsubscribe phía client không bảo đảm một thao tác ghi đã đến server bị đảo ngược. Với thao tác xác nhận, phải xem lifecycle giao dịch và hợp đồng thử lại trên server. [Angular, Reactive Forms](https://angular.dev/guide/forms/reactive-forms), [Angular, Making Requests](https://angular.dev/guide/http/making-requests)

### Mô hình đơn giản hóa và implementation thực tế

Các trạng thái và endpoint trong bài là thiết kế tham khảo. Những hàm JavaScript bên dưới thử từng quy tắc độc lập, còn tính nguyên tử của API cần transaction hoặc một phép ghi có điều kiện trong kho dữ liệu thực. Vuex hỗ trợ action bất đồng bộ và mutation đồng bộ để cập nhật state. Store có thể giữ quyền hiển thị và dữ liệu gần nhất mà client biết. Khi backend cho phép ghi dựa trên quyền và bước duyệt hiện tại, UI cập nhật theo kết quả do server trả. [Vuex, Actions](https://vuex.vuejs.org/guide/actions.html), [Vuex, Mutations](https://vuex.vuejs.org/guide/mutations.html)

## workflow

```seq
title: Thiết kế tham khảo cho quyết định duyệt
actors: Reviewer | Vue UI | REST API | DB
Reviewer -> Vue UI: Chọn Duyệt ở bước đang thấy
Vue UI -> REST API: Gửi mã requisition và mã bước
REST API -> DB: Đọc phạm vi, trạng thái và bước hiện tại
REST API -> DB: Ghi quyết định và chuyển bước trong transaction
DB --> REST API: Trạng thái đã commit
REST API --> Vue UI: Trả phiếu đã cập nhật
Vue UI --> Reviewer: Hiển thị bước tiếp theo
```

Lần theo một lần bấm duyệt từ UI đến transaction. Nếu bước đổi trước lúc ghi, server chạy nhánh xung đột. UI nạp lại phiếu để người duyệt biết trạng thái mới trước khi quyết định tiếp. Áp cùng cách đọc cho nút hủy: xác định hành động, phạm vi, trạng thái nguồn và ảnh hưởng tới lịch sử.

### STAR và dữ kiện cần chuẩn bị

- **Attainia, luồng duyệt.** S: phiếu và quy tắc đang cần thay đổi `[điền chi tiết thực tế]`. T: phần màn hình hoặc API mình phụ trách `[điền chi tiết thực tế]`. A: kể phần mở rộng đã làm, ví dụ kiểm điều kiện sửa hoặc hủy, cùng một lựa chọn và cách QC kiểm `[điền chi tiết thực tế]`. R: kết quả quan sát được `[điền chi tiết thực tế]`.
- **Kardsys, một luồng nạp hoặc thanh toán.** S: người dùng cần thực hiện luồng `[điền chi tiết thực tế]`. T: phần Angular mình nhận `[điền chi tiết thực tế]`. A: mô tả các bước UI, điều kiện nhập và cách xử lý kết quả API thực tế `[điền chi tiết thực tế]`. R: cách kiểm và kết quả có thể xác nhận `[điền chi tiết thực tế]`.
- **Attainia cần chuẩn bị.** Ví dụ một role và project scope, quy tắc department, nghĩa thật của workflow substitution, trạng thái nào được sửa/xóa/hủy/archive, quan hệ sản phẩm đã làm, một validation có ví dụ hợp lệ và không hợp lệ, phiên bản Vue/Vuex.
- **Kardsys cần chuẩn bị.** Một đường đi cụ thể cho chuyển nội địa, chuyển quốc tế hoặc nạp tiền, trường nào thay đổi theo phương thức, lỗi API từng xử lý ở UI, cách xác nhận kết quả, phiên bản Angular, vai trò và team nếu có thể xác nhận.
- **Nếu được hỏi về xử lý tiền phía sau API.** Khi không biết, có thể nói «Phần tôi phụ trách là luồng Angular. Tôi có thể mô tả dữ liệu gửi và trạng thái tôi xử lý ở màn hình `[điền chi tiết thực tế]`. Với cách hạch toán hoặc đối soát phía server, tôi cần xem lại thiết kế.»

## code

### Ví dụ 1: Template tạo dòng hàng, liên kết làm gợi ý

Trong catalog tham khảo, mẫu đề xuất số lượng ban đầu. Liên kết `recommendedAccessories` giúp gợi ý mặt hàng đi kèm để người dùng tự chọn.

```js run
const catalog = [
  { id: "chair", sku: "MED-CHAIR", defaultQty: 2, recommendedAccessories: ["pad"] },
  { id: "pad", sku: "MED-PAD", defaultQty: 1, recommendedAccessories: [] },
];
const selected = catalog.find((item) => item.sku === "MED-CHAIR");
const suggestions = catalog.filter((item) => selected.recommendedAccessories.includes(item.id));
const projectLine = { productId: selected.id, quantity: selected.defaultQty };

console.log(projectLine.productId, projectLine.quantity);
console.log("suggest:", suggestions.map((item) => item.sku).join(","));
```
```output
chair 2
suggest: MED-PAD
```

Tìm đúng SKU trong fixture nhỏ, dùng mẫu của item để tạo dòng dự án rồi trả riêng gợi ý phụ kiện. Trong API thật, tra sản phẩm trong phạm vi catalog hợp lệ trước khi tạo dòng và xử lý SKU không tìm thấy. ID của quan hệ gợi ý khác với danh sách dòng thực sự được lưu.

**Lỗi thường gặp** Tạo luôn dòng cho mọi phụ kiện gợi ý, làm thay đổi số lượng hoặc chi phí mà người dùng chưa xác nhận.

**Ứng dụng production** Xác định rõ kiểu liên kết: gợi ý có thể bỏ, phụ kiện bắt buộc cần validate và có thể có quy tắc số lượng riêng.

### Ví dụ 2: Chuẩn hóa amount USD để kiểm tra hạn mức

Ví dụ giới hạn đầu vào ở số dương USD có tối đa hai chữ số thập phân. Phần server và client cần thống nhất cách parse và giới hạn số chữ số. Giả định hạn mức là `3000` cent cho fixture.

```js run
function toUsdCents(raw) {
  if (typeof raw !== "string" || !/^\d{1,9}(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return cents > 0n ? cents : null;
}

for (const raw of ["19.90", "30.00", "30.01", "0.001", "0"]) {
  const cents = toUsdCents(raw);
  const result = cents === null ? "invalid" : cents > 3000n ? "over limit" : cents.toString();
  console.log(raw, result);
}
```
```output
19.90 1990
30.00 3000
30.01 over limit
0.001 invalid
0 invalid
```

Regex định hình chuỗi, phép tách giữ phần nguyên và phần lẻ. `BigInt` chuyển sang đơn vị nhỏ nhất trước khi so hạn mức. Ví dụ chỉ nhận input chuỗi đã chuẩn hóa. Qua JSON, gửi số nguyên dưới dạng chuỗi nếu hợp đồng dùng kiểu này, vì `JSON.stringify` mặc định không serialize được `BigInt`. Chọn số chữ số thập phân theo tiền tệ và hợp đồng xử lý.

**Lỗi thường gặp** Parse số thập phân thành `Number` rồi nhân `100`, đưa sai số nhị phân vào kiểm tra hạn mức.

**Ứng dụng production** Tách chuỗi hiển thị theo locale khỏi giá trị gửi lên API. Kiểm thử ở đúng hạn mức, vượt một đơn vị và có số chữ số thập phân không hợp lệ.

### Ví dụ 3: Angular kiểm tra trường theo loại giao dịch

Đặt đoạn dưới vào một module TypeScript trong app Angular dùng `@angular/forms` với typed forms (Angular 14 trở lên). Import module từ app và xem ba giá trị trong console. Phép thử chạy trên form model, nên có thể thực hiện trước khi nối template và backend.

```ts
import { FormControl, FormGroup, Validators } from '@angular/forms';

const form = new FormGroup({
  amount: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  destinationCountry: new FormControl('', { nonNullable: true }),
});

function setPaymentType(type: 'domestic' | 'international') {
  const country = form.controls.destinationCountry;
  country.setValidators(type === 'international' ? [Validators.required] : []);
  country.updateValueAndValidity();
}

form.controls.amount.setValue('19.90');
setPaymentType('domestic');
console.log(form.valid);
setPaymentType('international');
console.log(form.valid);
form.controls.destinationCountry.setValue('JP');
console.log(form.valid);
```

Kết quả lần lượt là `true`, `false`, `true`. Sau khi sửa validator, `updateValueAndValidity()` tính lại lỗi của control và cập nhật trạng thái form cha. Ví dụ chỉ kiểm trường bắt buộc. Trình tự thật có thể thêm chuẩn hóa số tiền và validator theo loại giao dịch. [Angular, AbstractControl](https://angular.dev/api/forms/AbstractControl)

**Lỗi thường gặp** Gỡ trường khỏi màn hình mà để validator required cũ, khiến form tiếp tục không hợp lệ. Hoặc thấy form `VALID` rồi gửi mọi trường còn giữ trong model.

**Ứng dụng production** Dựng payload theo loại giao dịch và khai báo trường của từng loại. Sau khi đổi loại, kiểm lại cả `form.valid` lẫn dữ liệu chuẩn bị gửi.

## comparison

| Quyết định trong thiết kế tham khảo | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Giữ ID catalog và đọc thuộc tính hiện tại | Luôn phản ánh mô tả mới, bớt sao chép | Mở phiếu cũ có thể thấy thuộc tính khác lúc chọn | Trường mô tả được phép thay theo catalog |
| Giữ ID kèm snapshot trường nghiệp vụ | Đọc lại đúng dữ kiện lúc tạo hoặc phát hành | Cần xác định thời điểm chụp và làm rõ trường nào đọc trực tiếp | Dòng phiếu, tên và đơn giá cần tái hiện theo chính sách |
| Ghim workflow definition version khi gửi duyệt | Bước chờ ổn định và giải thích được quyết định cũ | Cần lưu nhiều version, quy tắc đổi khi phiếu đang chạy | Quy trình thay đổi nhưng lịch sử phải nhất quán |
| Tạo lại instance khi chính sách yêu cầu chuyển workflow | Áp ngay luồng mới với ranh giới bắt đầu rõ | Có thể cần duyệt lại, người dùng phải thấy lý do | Trường hợp chuyển quy trình có chủ đích và có lưu vết |

## questions

### Q: Bạn đã làm gì ở Attainia?
> type: fundamental | difficulty: middle | priority: P1 | skills: vuex, product-catalog, rest-api | project: attainia

**Ngắn:** Ở Attainia, tôi làm phần Vue và Vuex cho quản lý người dùng và quyền. Tôi cũng làm các tính năng catalog như lọc SKU và thêm mặt hàng vào dự án, xây màn hình requisition và invoice, rồi mở rộng REST API cho một số thao tác trong luồng duyệt.

**Sâu:** Chọn một thao tác đã làm như kiểm tra điều kiện xóa hoặc lưu trữ phiếu, rồi giải thích dữ liệu vào, điều kiện xét và kết quả trả cho UI `[điền chi tiết thực tế]`. **Bẫy follow-up.** Hỏi «ai là owner của cả kiến trúc?» cần trả lời theo phạm vi bạn trực tiếp nắm.

### Q: Bạn đã làm gì ở Kardsys?
> type: fundamental | difficulty: middle | priority: P1 | skills: angular, payment-flow | project: kardsys

**Ngắn:** Tôi xây các luồng Angular cho thanh toán nội địa và quốc tế ở Kardsys. Tôi cũng làm các luồng nạp tiền qua bank transfer, debit card và payroll deposit. Tôi có thể chọn một luồng để đi qua các bước trên UI và phần tích hợp tôi phụ trách.

**Sâu:** Chuẩn bị một ví dụ thực tế từ màn hình nhập dữ liệu đến trạng thái cuối, thêm contract và cách hiển thị lỗi nếu nhớ rõ `[điền chi tiết thực tế]`. **Bẫy follow-up.** Nếu câu hỏi chuyển sang nhà cung cấp hoặc cơ chế settlement, chỉ nêu dữ kiện đã xác nhận.

### Q: Khi nào nên đưa state vào Vuex?
> type: fundamental | difficulty: junior | priority: P1 | skills: vuex, vue3 | project: -

**Ngắn:** Tôi dùng Vuex khi nhiều màn hình cần cùng một trạng thái và phải thấy thay đổi nhất quán. Ví dụ, danh sách và trang chi tiết đều cần bộ quyền của dự án đang mở. Giá trị đang nhập trong một form độc lập có thể giữ ở form.

**Sâu:** Action có thể chờ gọi API. Mutation là bước cập nhật đồng bộ. Nếu kết quả gắn với một project, lưu nó theo project ID hoặc kiểm project còn hiện hành trước khi áp dụng. **Bẫy follow-up.** Màn hình có quyền hiển thị từ store vẫn cần backend xác nhận lại khi gửi yêu cầu sửa.

### Q: Reactive forms trong Angular là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: angular | project: -

**Ngắn:** Reactive forms cho tôi định nghĩa control và nhóm control trong code, cùng các validator. Template liên kết với form model đó. Ví dụ, khi chuyển sang thanh toán quốc tế, tôi có thể đặt quốc gia đích thành bắt buộc và kiểm trực tiếp trạng thái của form.

**Sâu:** Dùng `FormControl` cho một trường và `FormGroup` cho tập trường liên quan. Khi đổi validator bằng `setValidators`, gọi `updateValueAndValidity()` để tính lại trạng thái. **Bẫy follow-up.** `value` của `FormGroup` đang enabled chỉ chứa giá trị của các control con đang enabled. `getRawValue()` lấy cả giá trị của các control con bị disabled. Chọn payload theo nghiệp vụ.

### Q: SKU là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: product-catalog | project: -

**Ngắn:** SKU là mã một mặt hàng hoặc biến thể trong catalog, ví dụ hai kích thước của cùng thiết bị có SKU riêng. Tôi dùng SKU để tìm hoặc lọc mặt hàng. Khi lưu tham chiếu, tôi hỏi mã nào ổn định và SKU duy nhất trong phạm vi nào.

**Sâu:** Có thể giữ ID nội bộ làm định danh và tra SKU theo catalog hoặc vendor tùy quy tắc. Khi thêm sản phẩm vào dự án, cần quy định trường sẽ snapshot và trường sẽ theo dữ liệu catalog hiện tại. **Bẫy follow-up.** Hai catalog có thể dùng cùng một chuỗi SKU nếu quy ước xác định tính duy nhất theo từng catalog.

### Q: Role đủ nhưng người dùng thuộc phòng ban khác thì có cho sửa phiếu không?
> type: practical | difficulty: middle | priority: P1 | skills: rbac, approval-workflow | project: attainia

**Ngắn:** Tôi sẽ hỏi lại chính sách ưu tiên. Trong thiết kế tham khảo mà cả ba điều kiện đều bắt buộc, tôi chỉ cho sửa khi role có quyền, department hợp lệ và người dùng có quyền ở dự án của phiếu. Ngoại lệ cho quản trị viên cần được định nghĩa rõ.

**Sâu:** Xét phạm vi từ chính phiếu và áp quy tắc cho cả danh sách lẫn đường sửa. Chuẩn bị policy thực tế để nói cụ thể `[điền chi tiết thực tế]`. **Bẫy follow-up.** Nếu department chỉ là thuộc tính dùng để xem báo cáo ở một luồng khác, không tự mang điều kiện đó sang nghiệp vụ này.

### Q: Khi thay workflow, các bước đã duyệt xử lý thế nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: approval-workflow, rest-api | project: attainia

**Ngắn:** Tôi sẽ hỏi việc thay quy trình có áp dụng cho phiếu đang duyệt không. Trong thiết kế tham khảo, phiếu đang duyệt giữ version cũ. Nếu cần chuyển ngay, tôi coi đó là một thao tác có quyền và lưu lại quy trình cũ, rồi xác định bước bắt đầu ở quy trình mới.

**Sâu:** Không thể ghép bước cũ và mới theo thứ tự mảng, vì cùng vị trí có thể khác người duyệt hoặc điều kiện. Cần quy tắc chuyển rõ hoặc yêu cầu duyệt lại. **Bẫy follow-up.** Nếu dự án thật dùng thuật ngữ substitution cho một thao tác cụ thể khác với việc migrate instance, mô tả đúng định nghĩa thật `[điền chi tiết thực tế]`.

### Q: Người duyệt bấm nút sau khi phiếu đã bị hủy thì API trả gì?
> type: production | difficulty: middle | priority: P1 | skills: approval-workflow, rest-api | project: -

**Ngắn:** Nếu người dùng có quyền và server thấy phiếu đã hủy, tôi trả `409` theo hợp đồng của endpoint duyệt. UI tải lại phiếu để hiển thị trạng thái mới. Điều kiện phiếu còn chờ duyệt phải được kiểm ngay ở đường ghi quyết định.

**Sâu:** Trong thiết kế tham khảo, transaction ghi bước duyệt và lịch sử cùng nhau, chỉ khi trạng thái và mã bước vẫn khớp. Nếu API phát hiện phiếu đã hủy ở bước kiểm tra thông thường, `409` có ưu tiên trước khi xét `If-Match`. Khi đến bước xét `If-Match`, ETag không khớp thường dẫn tới `412`. **Bẫy follow-up.** Nếu không có quyền xem phiếu, API áp chính sách che dữ liệu trước khi tiết lộ trạng thái. [RFC 9110, When to Evaluate](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.2.1)

### Q: Payment validation nên làm ở frontend hay backend?
> type: practical | difficulty: middle | priority: P1 | skills: payment-flow, angular | project: -

**Ngắn:** Tôi dùng cả hai. Form kiểm định dạng số tiền và các trường bắt buộc để phản hồi sớm. Server kiểm lại dữ liệu và những điều kiện có thể đổi như hạn mức hoặc báo giá khi xử lý yêu cầu. UI hiển thị kết quả server trả.

**Sâu:** Số tiền cần đi cùng mã tiền tệ và biểu diễn chính xác theo hợp đồng. Mỗi loại giao dịch có tập trường và quy tắc riêng. **Bẫy follow-up.** Màn hình invoice của Attainia có payment validation trong CV. Kardsys có các luồng thanh toán và nạp tiền Angular. Khi kể kinh nghiệm, nêu dữ kiện cụ thể của từng dự án.

### Q: Hủy request báo phí trên Angular có hủy được chuyển tiền không?
> type: follow-up | difficulty: middle | priority: P1 | skills: angular, payment-flow | project: -

**Ngắn:** Với báo phí, tôi có thể bỏ request cũ để UI chỉ dùng kết quả của đầu vào mới. Với lệnh chuyển tiền đã gửi, tôi sẽ tra kết quả bằng mã giao dịch nếu API hỗ trợ. Tắt subscription ở trình duyệt không đảo ngược thao tác server đã làm.

**Sâu:** Preview có thể dùng `switchMap` cho request mới nhất. Xác nhận giao dịch cần hợp đồng riêng cho gửi lại, trạng thái đang xử lý và đối soát kết quả. **Bẫy follow-up.** Disable nút tránh bấm lặp trong một màn hình, nhưng không bao phủ reload, hai tab hoặc lỗi mạng sau khi server nhận lệnh.

## cases

### Case: Điều kiện OR cho phép sửa phiếu ngoài phạm vi phòng ban
> group: auth | tech: rbac, rest-api | priority: P1 | project: attainia

#### Scenario
Case minh họa: Một chính sách yêu cầu quyền sửa, cùng phòng ban và có quyền ở đúng project. Phiếu P7 thuộc Billing.

#### Symptom
Phép kiểm trả về `true` cho người có role editor và quyền project P7, dù phòng ban của họ là Logistics.

#### Root Cause
Predicate dùng `OR` giữa điều kiện department và project. Chỉ cần chuỗi project khớp đã đủ qua, trong khi policy yêu cầu cả hai.

#### Reproduction
Chạy riêng từng block. Giữ role và quyền project giống nhau, rồi so hai người khác department.

#### Debugging
Viết bảng đúng/sai riêng cho `canEdit`, department và project. Dừng trên dòng đánh giá policy và đối chiếu tổ hợp `true`, `false`, `true`.

#### Tools
Test predicate ở Node.js, bảng policy đã xác nhận với BA và fixture hai phòng ban.

#### Solution
Dùng điều kiện đồng thời cho policy giả định. Viết nhánh có tên và test riêng nếu có ngoại lệ vượt phòng ban.

#### Code Before
```js run
const requisition = { department: "Billing", projectId: "P7" };
const editor = { canEdit: true, department: "Logistics", projectIds: ["P7"] };

function allowed(user, requisition) {
  const sameDept = user.department === requisition.department;
  const inProject = user.projectIds.includes(requisition.projectId);
  return user.canEdit && (sameDept || inProject);
}

console.log(allowed(editor, requisition), allowed({ ...editor, department: "Billing" }, requisition));
```
```output
true true
```

#### Code After
```js run
const requisition = { department: "Billing", projectId: "P7" };
const editor = { canEdit: true, department: "Logistics", projectIds: ["P7"] };

function allowed(user, requisition) {
  const sameDept = user.department === requisition.department;
  const inProject = user.projectIds.includes(requisition.projectId);
  return user.canEdit && (sameDept && inProject);
}

console.log(allowed(editor, requisition), allowed({ ...editor, department: "Billing" }, requisition));
```
```output
false true
```

#### Trade-off
Siết đúng rule có thể làm lộ các vai trò liên phòng ban được cấp thiếu dữ liệu. Cần thống nhất cách biểu diễn ngoại lệ và nguồn cấp quyền trước khi áp rule lên các vai trò đó.

#### Prevention
Kiểm đủ tổ hợp thiếu một điều kiện riêng và tổ hợp đủ cả ba. Dùng cùng policy ở lớp xử lý yêu cầu ghi và kiểm riêng quyền hiển thị của danh sách.

#### Interview Answer
Tôi sẽ đối chiếu bảng quyền trước. Trong policy này, role, phòng ban và project đều bắt buộc. Code đang cho qua khi chỉ khớp project, nên tôi sửa toán tử rồi kiểm lại cả người khác phòng ban và người đủ ba điều kiện.

### Case: Lệnh duyệt từ tab cũ ghi đè trạng thái đã hủy
> group: race-condition | tech: approval-workflow, rest-api | priority: P1 | project: attainia

#### Scenario
Case minh họa: Một reviewer mở phiếu đang chờ duyệt. Trước lúc reviewer xác nhận, người có quyền đã hủy phiếu.

#### Symptom
Sau khi reviewer bấm duyệt ở tab cũ, phiếu trở thành `approved` dù trước đó đã `cancelled`.

#### Root Cause
Hàm ghi dựa vào trạng thái mà UI gửi từ bản đã mở để cho phép chuyển bước, rồi áp lên trạng thái hiện hành khác với trạng thái đó.

#### Reproduction
Chạy mỗi block độc lập. Phép thử mô phỏng thứ tự hủy trước, yêu cầu duyệt từ tab cũ đến sau. Các điều kiện quyền và bước được giả định hợp lệ để cô lập kiểm tra trạng thái.

#### Debugging
So trạng thái trong payload với trạng thái đã ghi tại thời điểm xử lý. Xem có quyết định duyệt nào được chấp nhận sau sự kiện hủy hay không.

#### Tools
Test transition với fixture tuần tự, log trạng thái nguồn/đích và test tích hợp ghi đồng thời ở tầng lưu trữ.

#### Solution
Dùng trạng thái hiện hành trong guard. Trong DB phải giữ phép kiểm và ghi nguyên tử, ví dụ điều kiện trạng thái trong cùng phép ghi hoặc khóa dòng trong transaction.

#### Code Before
```js run
const record = { status: "cancelled" };
const command = { displayedStatus: "pending" };

function approve(record, command) {
  if (command.displayedStatus !== "pending") return "conflict";
  record.status = "approved";
  return "saved";
}

console.log(approve(record, command), record.status);
```
```output
saved approved
```

#### Code After
```js run
const record = { status: "cancelled" };
const command = { displayedStatus: "pending" };

function approve(record, command) {
  if (record.status !== "pending") return "conflict";
  record.status = "approved";
  return "saved";
}

console.log(approve(record, command), record.status);
```
```output
conflict cancelled
```

#### Trade-off
Duyệt dựa trên trạng thái hiện hành có thể buộc người dùng tải lại và xác nhận lại. Nếu quy trình có thể quay từ `pending` về `pending` ở một bước mới, cần kiểm thêm ID bước hoặc version.

#### Prevention
Kiểm thử chuỗi mở phiếu, hủy qua luồng khác, duyệt từ dữ liệu cũ và xác nhận không ghi quyết định duyệt. Đánh giá thêm xung đột khi hai giao dịch chạy chồng.

#### Interview Answer
Tôi sẽ xem server lấy trạng thái cho phép duyệt từ đâu. Tab cũ vẫn thấy `pending`, còn phiếu đã hủy. Tôi kiểm trạng thái và mã bước trực tiếp tại phép ghi, rồi trả xung đột để UI tải lại phiếu.

### Case: Phiếu đã phát hành đổi đơn giá khi catalog được sửa
> group: data-consistency | tech: product-catalog, payment-flow | priority: P1 | project: attainia

#### Scenario
Case minh họa: Theo quy tắc của bài, phiếu đã phát hành phải hiển thị đơn giá tại thời điểm phát hành. Catalog cập nhật đơn giá từ `500` lên `700` đơn vị nhỏ nhất sau đó.

#### Symptom
Mở lại dòng phiếu có số lượng hai cho tổng `1400` thay vì `1000`, dù phép nhân số lượng đúng.

#### Root Cause
Hàm đọc phiếu tính tổng từ giá catalog hiện tại. Dòng phiếu đã có giá snapshot, nhưng hàm không dùng giá đó.

#### Reproduction
Chạy từng block. Giữ dòng phiếu giá `500` và thay giá catalog trước khi mở lại phiếu.

#### Debugging
Đối chiếu ba giá trị: giá lúc phát hành, giá đang có ở catalog và biến được nhân trong hàm tính tổng.

#### Tools
Fixture catalog và invoice, debugger trên hàm tính tổng, test đọc lại phiếu đã phát hành.

#### Solution
Đọc `unitPriceMinor` từ dòng phiếu. Giá lấy tại thời điểm phát hành phải được chốt từ nguồn tin cậy cùng giao dịch tạo hoặc phát hành phiếu.

#### Code Before
```js run
const catalog = { chair: { unitPriceMinor: 500 } };
const line = { productId: "chair", quantity: 2, unitPriceMinor: 500 };

catalog.chair.unitPriceMinor = 700;
const total = line.quantity * catalog[line.productId].unitPriceMinor;
console.log(total);
```
```output
1400
```

#### Code After
```js run
const catalog = { chair: { unitPriceMinor: 500 } };
const line = { productId: "chair", quantity: 2, unitPriceMinor: 500 };

catalog.chair.unitPriceMinor = 700;
const total = line.quantity * line.unitPriceMinor;
console.log(total);
```
```output
1000
```

#### Trade-off
Snapshot giúp tái hiện phiếu cũ, nhưng draft có thể cần nút làm mới giá theo nghiệp vụ. Ví dụ dùng số nguyên nhỏ, tổng thực tế cần giới hạn kiểu số hoặc dùng số nguyên đủ lớn.

#### Prevention
Tạo phiếu từ catalog, đổi đơn giá và mở lại phiếu. Xác nhận trạng thái draft và issued áp đúng quy tắc cập nhật đã thống nhất.

#### Interview Answer
Tôi sẽ so giá được lưu trên dòng phiếu với giá catalog lúc mở lại. Trong ví dụ này, tổng bị đổi vì code nhân theo giá mới. Tôi dùng giá chốt trên dòng đã phát hành và kiểm lại sau khi chỉnh catalog.

### Case: Báo phí đến muộn ghi đè mức phí của số tiền mới
> group: race-condition | tech: angular, payment-flow | priority: P1 | project: kardsys

#### Scenario
Case minh họa: Màn hình xem trước phí gửi yêu cầu cho số tiền A, rồi người dùng đổi sang B. Yêu cầu B trả về trước A.

#### Symptom
Số tiền vẫn là B nhưng báo phí cuối cùng trên màn hình mang giá trị của A.

#### Root Cause
Mọi response đều ghi vào cùng state bất kể nó thuộc lần nhập nào.

#### Reproduction
Chạy riêng hai block. Fixture giữ hai hàm nhận response và gọi B trước A, nên kết quả không phụ thuộc timer. Bản sau còn thử trường hợp người dùng xóa số tiền trước khi một response khác về.

#### Debugging
So request ID với đầu vào và thứ tự response. Kiểm tra nơi callback ghi `visibleFee`, kể cả đường lỗi và loading khi triển khai thật.

#### Tools
Network timeline, test với hai response điều khiển được, debugger tại điểm nhận kết quả.

#### Solution
Đổi số thứ tự và xóa phí hiển thị ngay khi đầu vào đổi, kể cả khi chưa gửi request mới. Chỉ áp dụng response khớp lượt nhập hiện tại. Với Angular, có thể dùng `switchMap` cho preview nếu luồng bên ngoài phát cả lần đầu vào không hợp lệ, để hủy subscription cũ ngay khi cần.

#### Code Before
```js run
let requestId = 0;
let visibleFee;

function requestPreview() {
  const id = ++requestId;
  return (fee) => {
    visibleFee = fee;
  };
}

const fromA = requestPreview();
const fromB = requestPreview();
fromB(250);
fromA(100);
console.log(visibleFee);
```
```output
100
```

#### Code After
```js run
let inputVersion = 0;
let visibleFee;

function changeAmount(valid) {
  const version = ++inputVersion;
  visibleFee = undefined;
  if (!valid) return;
  return (fee) => {
    if (version === inputVersion) visibleFee = fee;
  };
}

const fromA = changeAmount(true);
const fromB = changeAmount(true);
fromB(250);
fromA(100);
console.log(visibleFee);

const pending = changeAmount(true);
changeAmount(false);
pending(300);
console.log(visibleFee ?? "no quote");
```
```output
250
no quote
```

#### Trade-off
Kiểm ID bỏ qua kết quả cũ nhưng không dừng công việc ở server. `switchMap` có thể hủy subscription cho preview, song cần chính sách riêng cho xác nhận thanh toán. Khi đầu vào đổi, UI cũng cần coi phí đang hiển thị là cũ trong lúc chờ mức phí mới.

#### Prevention
Kiểm hai thứ tự response và đường lỗi của yêu cầu cũ. Đảm bảo nút xác nhận chỉ dùng báo giá thuộc đầu vào hiện hành nếu API có hợp đồng báo giá.

#### Interview Answer
Tôi sẽ nhìn thứ tự gửi và nhận hai request. Response của A về sau và ghi đè phí cho B. Tôi ràng buộc kết quả preview với lượt nhập gần nhất, rồi tách bước xác nhận thành một luồng có kiểm tra hiệu lực phía server.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Vue 3 | Technical Skills + Experience | Smart Exchange | Smart Exchange ghi rõ Vue 3. Attainia ghi Vue và Vuex, chưa có phiên bản. | Có minh chứng dự án | Kể phần việc Vue ở Attainia, chuẩn bị phiên bản thực tế trước khi nêu. |
| Vuex | Technical Skills + Experience | Attainia | Tính năng quản lý người dùng, role, department và quyền theo dự án dùng Vue và Vuex. | Có minh chứng dự án | Kể dữ liệu chia sẻ giữa các màn hình. Store phân quyền tham khảo là kiến thức bổ trợ phỏng vấn. |
| Angular | Technical Skills + Experience | Kardsys | Luồng thanh toán nội địa, quốc tế và nạp tiền theo ba phương thức. | Có minh chứng dự án | Chọn một form có dữ kiện thực tế. Reactive forms trong ví dụ là kiến thức bổ trợ phỏng vấn. |
| Role, Department, Project-level Permission | Experience | Attainia | Thiết lập vai trò, giới hạn phòng ban, quyền theo dự án. | Có minh chứng dự án | Mô tả điều kiện nghiệp vụ thật, chuẩn bị ví dụ cho người có quyền và thiếu quyền. |
| Approval Workflow, Requisition | Experience | Attainia | Màn hình requisition và mở rộng API: điều kiện sửa/xóa, thay workflow, hủy hoặc archive. | Có minh chứng dự án | Kể một chuyển trạng thái và phép kiểm. State machine trong bài là kiến thức bổ trợ phỏng vấn. |
| Product Catalog | Experience | Attainia | Lọc SKU, mẫu mặt hàng, liên kết sản phẩm và thêm item vào dự án. | Có minh chứng dự án | Minh họa một luồng từ tra SKU đến xác nhận thêm. |
| Payment Validation, Payment Flows | Experience | Attainia, Kardsys | Attainia có payment validation trong phần requisition/invoice. Kardsys có luồng thanh toán và nạp tiền Angular. | Có minh chứng dự án | Kể đúng dữ kiện từng dự án. Minor unit và báo giá trong ví dụ là kiến thức bổ trợ phỏng vấn. |
| REST APIs | Technical Skills + Experience | Attainia | Mở rộng REST API cho approval workflow. | Có minh chứng dự án | Trình bày endpoint từng làm nếu nhớ rõ. Contract minh họa là kiến thức bổ trợ phỏng vấn. |

## english

### EN: What did you build for Attainia's catalog?

**VI:** Bạn đã làm gì cho catalog của Attainia?

**Answer:** I worked on SKU filters, item templates, and product links. I also built features for adding items to projects.

**Answer VI:** Tôi làm bộ lọc SKU, mẫu mặt hàng và liên kết sản phẩm. Tôi cũng xây tính năng thêm mặt hàng vào dự án.

**Vocabulary:** template /ˈtɛmplət/ mẫu, item /ˈaɪtəm/ mặt hàng

**Grammar:** `For + V-ing` trong `features for adding` diễn tả mục đích của tính năng.

### EN: Which payment and funding flows did you build in Angular?

**VI:** Bạn xây những luồng thanh toán và nạp tiền nào bằng Angular?

**Answer:** I built flows for domestic and international payments. I also built account funding flows for bank transfers, debit cards, and payroll deposits.

**Answer VI:** Tôi xây các luồng thanh toán nội địa và quốc tế. Tôi cũng xây luồng nạp tiền qua chuyển khoản ngân hàng, thẻ ghi nợ và khoản nạp qua bảng lương.

**Vocabulary:** domestic /dəˈmɛstɪk/ nội địa, funding /ˈfʌndɪŋ/ nạp tiền

**Grammar:** `Also` đứng trước động từ chính để thêm một ý.

### EN: How would you handle a request to approve a cancelled requisition?

**VI:** Bạn xử lý yêu cầu duyệt một phiếu đã hủy thế nào?

**Answer:** I would check the user's permissions and the current state on the server. If the user has approval rights and the requisition is already cancelled, I would return a conflict and let the user reload the page.

**Answer VI:** Tôi sẽ kiểm tra quyền của người dùng và trạng thái hiện hành ở server. Nếu người dùng có quyền duyệt và phiếu đã hủy, tôi báo xung đột và cho người dùng tải lại trang.

**Vocabulary:** approve /əˈpruv/ duyệt, current /ˈkɝənt/ hiện tại

**Grammar:** `Let + tân ngữ + động từ nguyên mẫu` trong `let the user reload` diễn tả việc cho phép người dùng làm gì.

### EN: Why might you keep the original price on an invoice line?

**VI:** Vì sao bạn có thể giữ giá gốc trên dòng hóa đơn?

**Answer:** The catalog price can change later. A saved unit price lets the invoice show the price per item that it showed when it was issued.

**Answer VI:** Giá catalog có thể đổi sau đó. Đơn giá đã lưu cho phép hóa đơn hiển thị đúng giá mỗi mặt hàng lúc phát hành.

**Vocabulary:** original /əˈrɪdʒənəl/ ban đầu, issue /ˈɪʃu/ phát hành

**Grammar:** `Was issued` là quá khứ đơn bị động, tập trung vào hóa đơn được phát hành.

### EN: What should a payment form validate before submission?

**VI:** Form thanh toán nên kiểm tra gì trước khi gửi?

**Answer:** It should check the amount format and the required fields. The server then checks the payment rules using the latest data.

**Answer VI:** Form nên kiểm tra định dạng số tiền và các trường bắt buộc. Server sau đó kiểm tra quy tắc thanh toán bằng dữ liệu mới nhất.

**Vocabulary:** amount /əˈmaʊnt/ số tiền, required /rɪˈkwaɪɚd/ bắt buộc

**Grammar:** `Should + động từ nguyên mẫu` diễn tả việc nên làm.

### EN: How do you keep an old fee quote from replacing the new one?

**VI:** Bạn ngăn báo phí cũ ghi đè báo phí mới thế nào?

**Answer:** I would clear the old fee when the input changes. I would show a new fee only if its response matches the current input.

**Answer VI:** Tôi sẽ xóa phí cũ khi đầu vào thay đổi. Tôi chỉ hiển thị phí mới nếu phản hồi khớp với đầu vào hiện tại.

**Vocabulary:** match /mætʃ/ đối chiếu, fee /fi/ phí

**Grammar:** `Only if + mệnh đề` nêu điều kiện bắt buộc để hiển thị phí mới.

## quick-review

### Key concepts

- Attainia: Vue và Vuex cho quyền, catalog theo SKU, requisition và invoice, REST API cho validation và thao tác phê duyệt. Kardsys: Angular cho thanh toán nội địa, quốc tế và nạp tiền qua bank transfer, debit card, payroll deposit.
- Trong thiết kế tham khảo, role, department và project cùng góp phần xác định quyền. Workflow definition, lượt duyệt và trạng thái hiện tại trả lời những câu hỏi khác nhau.

### Mechanisms

- Đọc quyền trên tài nguyên thực tế, kiểm trạng thái và bước hiện hành, ghi quyết định kèm bước mới, trả dữ liệu đã commit.
- Catalog định danh bằng ID và SKU theo phạm vi đã chọn. Template khởi tạo dòng, liên kết gợi ý sản phẩm, snapshot giữ giá trị cần tái hiện.
- Reactive forms tính hợp lệ từ các control và validator. Khi phụ thuộc loại thanh toán, đổi validator rồi tính lại validity và dựng payload theo loại.

### Common mistakes

- Dùng `OR` cho hai phạm vi cùng bắt buộc. Cho phép chuyển trạng thái theo dữ liệu cũ từ màn hình.
- Dùng giá catalog mới khi mở bản đã phát hành. Dùng phép tính số thực cho đơn vị tiền nhỏ nhất mà bỏ qua sai số và giới hạn kiểu số.
- Kể phần mở rộng REST API của Attainia như kinh nghiệm backend Kardsys. Biến ví dụ Vue 3, reactive forms hoặc báo giá thành chi tiết thật của dự án.

### Production solutions

- Giữ workflow version hoặc định nghĩa một thao tác chuyển rõ ràng. Lưu quyết định cũ và nêu quy tắc duyệt lại.
- Preview chỉ áp kết quả còn khớp đầu vào. Khi xác nhận chưa rõ kết quả, kiểm trạng thái giao dịch trước khi cho người dùng thực hiện tiếp theo hợp đồng API.

### Interview keywords

- `department scope`, `workflow version`, `state transition`, `SKU`, `snapshot`, `minor unit`, `reactive form`, `quote`.

### Câu hỏi đào sâu

- Nếu project vừa đổi department trong lúc người dùng đang mở phiếu, nguồn dữ liệu nào quyết định họ còn sửa được hay không?
- Nếu một liên kết sản phẩm là phụ kiện bắt buộc, việc xóa phụ kiện ở draft và ở phiếu đã phát hành có cần cùng quy tắc không?
