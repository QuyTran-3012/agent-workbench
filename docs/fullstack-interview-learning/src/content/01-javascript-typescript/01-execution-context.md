Khi JavaScript gặp một lệnh gọi hoặc đọc một tên trước dòng khai báo, nó đã chuẩn bị gì và còn phải chạy gì? Bài này giúp bạn dự đoán kết quả từ trạng thái binding và lần ngược call stack khi có lỗi. Với kinh nghiệm frontend và phần việc backend ghi trong CV, bạn có thể dùng cùng cách phân tích để giải thích lỗi khởi tạo trên UI và lỗi đồng bộ trong một API.

## objectives

- Vẽ được stack cho ba lời gọi đồng bộ, kể cả khi hàm trong cùng ném lỗi và hàm ngoài bắt lỗi.
- Dự đoán được kết quả đọc sớm của `var`, `let`, `const`, `class` và function declaration.
- Phân biệt được binding chưa khởi tạo, binding có giá trị `undefined` và tên không tìm thấy.
- Xác định được lúc lỗi phát sinh trong default parameter, nhánh `switch` và module ESM.
- Dùng breakpoint hoặc stack trace để kiểm chứng thứ tự khởi tạo và nguyên nhân đệ quy.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| execution context | /ˌɛksəˈkjuʃən ˈkɑntɛkst/ | ngữ cảnh thực thi | Trạng thái trừu tượng đặc tả dùng để theo dõi việc chạy code |
| call stack | /ˈkɔl ˌstæk/ | ngăn xếp lời gọi | Mô hình theo dõi các lời gọi đang hoạt động |
| stack frame | /ˈstæk ˌfreɪm/ | khung ngăn xếp | Mục hiển thị cho một lời gọi trong debugger, hoặc khung thực thi tùy ngữ cảnh |
| binding | /ˈbaɪndɪŋ/ | liên kết tên | Mục gắn identifier với trạng thái và giá trị trong môi trường |
| declaration | /ˌdɛkləˈreɪʃən/ | khai báo | Cú pháp đưa tên vào phạm vi tương ứng |
| instantiation | /ɪnˌstænʃiˈeɪʃən/ | thiết lập khai báo | Bước tạo và, tùy loại khai báo, khởi tạo các binding |
| initialization | /ɪˌnɪʃələˈzeɪʃən/ | khởi tạo | Chuyển binding sang trạng thái có thể đọc |
| hoisting | /ˈhɔɪstɪŋ/ | hoisting | Cách gọi thông dụng cho hành vi truy cập tên trước vị trí khai báo |
| temporal dead zone | /ˈtɛmpərəl ˈdɛd ˌzoʊn/ | vùng chết tạm thời | Khoảng thực thi khi binding lexical đã tồn tại nhưng chưa khởi tạo |
| stack unwinding | /ˈstæk ʌnˌwaɪndɪŋ/ | tháo ngăn xếp | Quay về các lời gọi bên ngoài khi lỗi truyền ra |
| abrupt completion | /əˈbrʌpt kəmˈpliʃən/ | kết thúc đột ngột | Trạng thái điều khiển của `throw`, `return`, `break` hoặc `continue` trong đặc tả |
| recursion | /rɪˈkɝʒən/ | đệ quy | Hàm gọi lại chính nó, trực tiếp hoặc qua hàm khác |

## fundamentals

### WHAT: Theo dõi lượt chạy và trạng thái của tên

Execution context là cơ chế của ECMAScript để mô tả trạng thái thực thi. Khi gọi một hàm JavaScript thông thường, lời gọi có context riêng. Một block `{ ... }` có thể thay đổi môi trường lexical của context đang chạy. Cách tìm tên qua các môi trường được giải thích ở bài 1.2.

Với chuỗi gọi đồng bộ thông thường, context gọi tạm dừng và context được gọi lên đỉnh execution context stack. Khi lời gọi kết thúc, context gọi tiếp tục xử lý kết quả hoặc lỗi. Trong debugger, Call Stack cho biết đường gọi tại điểm dừng.

### WHY: Cùng một dòng đọc sớm có thể lộ lỗi theo ba cách

- Đọc `var` cục bộ mới trước phép gán thường nhận `undefined`. Code có thể đi tiếp với giá trị mặc định và tạo kết quả sai mà không ném lỗi.
- Đọc `let`, `const` hoặc `class` trước khi binding được khởi tạo ném `ReferenceError`. Nếu initializer gọi một hàm, lỗi có thể nằm bên trong hàm đó trong khi dòng khai báo vẫn đang chạy.
- Function declaration thông thường đã có giá trị hàm khi phần thân tương ứng bắt đầu chạy. Gọi sớm có thể hợp lệ, nhưng các binding mà hàm đọc vẫn có thời điểm khởi tạo riêng.

### HOW: Xác định loại khai báo, rồi theo từng phép đánh giá

Ở đầu lượt đánh giá script, lời gọi hàm hoặc block, đặc tả có các bước thiết lập tương ứng. Trong thân hàm thông thường, function declaration ở cấp thân đã được khởi tạo bằng function object. Một `var` cục bộ mới, không trùng tên tham số hay hàm, đã được khởi tạo bằng `undefined`. Initializer của `var` chạy khi đến câu khai báo. `let` có thể được khởi tạo thành `undefined` nếu không có initializer. Với `let` hoặc `const` có initializer, phải đánh giá vế phải xong mới khởi tạo binding.

Tên lexical ở gần hơn có thể che tên bên ngoài ngay từ lúc vào phạm vi. Nếu lần đọc chọn binding bên trong đang ở TDZ, thao tác đó ném lỗi tại chỗ. Trong một block, function declaration của code strict có phạm vi block và sẵn sàng khi các câu lệnh của block bắt đầu chạy.

### Khi nào dùng, khi nào không

- Dùng function declaration khi muốn đặt hàm hỗ trợ dưới luồng chính mà vẫn gọi được từ trên. Nếu hàm phụ thuộc vào cấu hình, đặt lời gọi sau khi cấu hình đã sẵn sàng hoặc truyền cấu hình vào.
- Dùng `const` cho binding không cần gán lại và `let` cho binding cần cập nhật. Đặt khởi tạo trước lần đọc đầu tiên, nhất là lúc dựng config, đăng ký handler hoặc khởi động module.
- Dùng đệ quy khi đầu vào có độ sâu giới hạn và quan hệ cha con giúp code dễ đọc. Với độ sâu đến từ dữ liệu bên ngoài, kiểm tra giới hạn hoặc cân nhắc stack tường minh.

### Hiểu lầm thường gặp

- Hoisting mô tả hành vi quan sát được. Đặc tả đạt hành vi đó qua các thuật toán thiết lập binding và đánh giá code theo thứ tự.
- `typeof missing` trả `"undefined"` khi tên thực sự không phân giải được. `typeof value` ném `ReferenceError` nếu tên phân giải được vào một binding trong TDZ.
- Stack trace trả lời «đã đi qua các lời gọi nào?». Vị trí khai báo trong mã nguồn mới cho biết nên tìm tên ở đâu. Xem bài 1.2 để theo chuỗi môi trường và bài 1.3 để phân tích lịch chạy bất đồng bộ.

## internals

Với `function format(input) { return "[" + normalize(input) + "]"; }` và lời gọi `format(row)`, lần theo trình tự sau. Giả sử `row` đã khởi tạo và cả hai hàm là hàm JavaScript thông thường.

| Bước | Cơ chế đặc tả | Hệ quả quan sát được |
|---|---|---|
| 1. Chuẩn bị lời gọi | Đánh giá biểu thức callee và lấy giá trị của các đối số | Nếu đọc `row` trong TDZ, `format` chưa được gọi |
| 2. Vào `format` | `PrepareForOrdinaryCall` đẩy context của callee lên stack | Lời gọi bên ngoài chờ `format` |
| 3. Thiết lập thân hàm | `FunctionDeclarationInstantiation` xử lý tham số và khai báo cục bộ | Default parameter có thể ném lỗi trước câu đầu của thân hàm |
| 4. Gọi `normalize` | Lời gọi tạo một context khác và chạy thân hàm tương ứng | Có thể chọn từng lời gọi đang hoạt động trong debugger |
| 5. Kết thúc `normalize` | Gỡ context của callee và chuyển kết quả hoặc lỗi về `format` | `format` trả giá trị, bắt lỗi hoặc để lỗi truyền ra |

Hai thành phần của context thực thi mã ECMAScript là `LexicalEnvironment` và `VariableEnvironment`. Chúng trỏ tới Environment Record. Tra tên bắt đầu từ môi trường lexical hiện tại. Khi vào block thông thường, đặc tả lưu môi trường lexical cũ, thiết lập môi trường block và khôi phục môi trường cũ khi rời block, kể cả khi có `throw`. `var` trong block vẫn thuộc phạm vi `var` bao quanh. Chi tiết về môi trường nối tới đâu xem bài 1.2.

Ở cấp script, `GlobalDeclarationInstantiation` chuẩn bị khai báo trước khi đánh giá thân script. Module ESM có môi trường module riêng. Trong quá trình liên kết, `InitializeEnvironment` thiết lập các binding của module, gồm cả liên kết tới export ở module khác. Khi đánh giá module, initializer của `const` mới chạy. Vì vậy, import đã phân giải thành công vẫn có thể đọc trúng export chưa khởi tạo. [ECMAScript, Scripts and Modules](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html)

### Mô hình đơn giản hóa và implementation thực tế

Có thể ghi «chuẩn bị tên → chạy lệnh» khi phân tích một thân hàm nhỏ. Với chương trình lớn hơn, bước chuẩn bị có thể diễn ra lúc vào từng block, từng lời gọi hoặc khi liên kết module. Execution context và completion record là khái niệm đặc tả. V8 có bytecode, nhiều tầng biên dịch và có thể inline lời gọi khi tối ưu. Stack trace do V8 hiển thị phục vụ chẩn đoán, có thể rút gọn theo giới hạn số frame. [ECMAScript, Execution Contexts](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-execution-contexts), [ECMAScript, OrdinaryCall](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ecmascript-function-objects-call-thisargument-argumentslist), [V8, Maglev](https://v8.dev/blog/maglev), [V8, Stack trace API](https://v8.dev/docs/stack-trace-api)

## workflow

```flow
title: Lần đường truyền lỗi trong chuỗi gọi đồng bộ
Vào submit | Hàm submit chạy và đặt điểm bắt lỗi quanh lời gọi buildPayload.
Vào buildPayload | Hàm buildPayload tạm dừng tại lời gọi validateRow.
Vào validateRow | Hàm validateRow ném lỗi vì thiếu mã dòng dữ liệu.
Rời validateRow | Hàm buildPayload nhận lỗi, bỏ qua phần còn lại và truyền lỗi lên.
Vào catch của submit | Hàm submit tiếp tục ở catch và xử lý lỗi từ buildPayload.
```

Đọc sơ đồ từ trên xuống. Ngay trước `throw`, vẽ `submit → buildPayload → validateRow` từ đáy lên đỉnh. Tại `catch`, chỉ còn `submit` trong ba hàm đó. Một khối `finally` trên đường truyền sẽ chạy trước khi lỗi đi tiếp.

Trong simulator Call Stack, chọn **Nested Calls + Hoisting/TDZ**. Bấm **Step** cho đến khi vào `greet`, rồi so `msg` đã có `undefined` với `tag` còn trong TDZ khi mới vào `format`. Trước khi `format` trả về, đoán frame nào rời stack và frame nào tiếp tục. Với **Throw / Catch Unwinding**, so stack ngay trước `check` ném lỗi với lúc `main` vào `catch`. Chế độ **Recursion** dùng giới hạn mô phỏng năm frame gồm cả frame Global. Với Node.js thật, dùng ví dụ 1 để đối chiếu đường truyền lỗi và case đếm dòng để thử tràn stack.

## code

### Ví dụ 1: Từ dòng validate đến điểm catch của UI

Đoán dòng nào được in khi một tầng trung gian gọi hàm validate và truyền lỗi lên.

```js run
function validateRow(row) {
  if (!row.code) throw new Error("missing row code");
}

function buildPayload(row) {
  validateRow(row);
  console.log("payload built");
  return { code: row.code };
}

function submit(row) {
  try {
    buildPayload(row);
  } catch (error) {
    console.log("submit:", error.message);
  }
  console.log("submit finished");
}

submit({ code: "" });
```
```output
submit: missing row code
submit finished
```

`submit` gọi `buildPayload`, rồi `buildPayload` gọi `validateRow`. `throw` dừng phần thân của `validateRow`. `buildPayload` bỏ qua lệnh log còn lại và truyền lỗi tiếp. `submit` chạy `catch` rồi đi tiếp sau khối `try/catch`.

**Lỗi thường gặp** Đặt breakpoint sau `validateRow()` rồi đợi nó dừng trên đường lỗi. Đặt breakpoint ở `throw` hoặc `catch` để kiểm tra đường điều khiển đó.

**Ứng dụng production** Khi UI chỉ báo «không lưu được», dừng tại lỗi gốc để xem dòng dữ liệu mà hàm validate đã nhận.

### Ví dụ 2: Đọc tên trước dòng khai báo với năm loại khai báo

Chạy các phép đọc trong cùng một thân hàm. Mỗi lần đọc có thể được bắt riêng để cả phép thử chạy hết.

```js run
function inspect() {
  console.log("var:", retries);
  console.log("function:", formatCode("A7"));

  for (const [label, read] of [
    ["let", () => region],
    ["const", () => threshold],
    ["class", () => Encoder],
  ]) {
    try {
      console.log(label, read());
    } catch (error) {
      console.log(label + ":", error.name);
    }
  }

  var retries = 2;
  let region = "APAC";
  const threshold = 5;
  class Encoder {}

  function formatCode(code) {
    return "row-" + code;
  }

  console.log("ready:", retries, region, threshold, Encoder.name);
}

inspect();
```
```output
var: undefined
function: row-A7
let: ReferenceError
const: ReferenceError
class: ReferenceError
ready: 2 APAC 5 Encoder
```

Khi `inspect` bắt đầu chạy thân, `retries` đã có `undefined` và `formatCode` đã có giá trị hàm. Tạo các arrow trong mảng chưa đọc ba tên lexical. Mỗi lần gọi `read()` mới đọc tên tương ứng, lúc đó cả ba vẫn chưa được khởi tạo. Dòng cuối chạy sau các khai báo và đọc được giá trị đã thiết lập.

**Lỗi thường gặp** Thử `console.log(x)` một lần rồi kết luận mọi kiểu khai báo đều cho `undefined`.

**Ứng dụng production** Khi chuyển từ `var` sang `const`, kiểm tra chỗ đọc sớm từng vô tình đi tiếp nhờ fallback.

### Ví dụ 3: `typeof` trước khai báo và `typeof` của tên vắng mặt

Một probe kiểm tra biến tùy chọn cần phân biệt tên vắng mặt với tên đã được khai báo bên trong block.

```js run
const region = "global";

{
  console.log("missing:", typeof absentRegion);
  try {
    console.log(typeof region);
  } catch (error) {
    console.log("inner:", error.name);
  }
  let region;
  console.log("initialized:", typeof region, region === undefined);
}

console.log("outer:", region);
```
```output
missing: undefined
inner: ReferenceError
initialized: undefined true
outer: global
```

`absentRegion` không có binding nên `typeof` trả chuỗi `"undefined"`. `region` bên trong đã che tên bên ngoài trước lần đọc. Đến `let region;`, binding bên trong mới được khởi tạo thành `undefined`. Ra khỏi block, lần đọc `region` lại chọn tên bên ngoài.

**Lỗi thường gặp** Thêm `typeof` quanh mọi tên để chữa `ReferenceError`. Guard đó vẫn ném lỗi với binding trong TDZ.

**Ứng dụng production** Khi feature có cấu hình tùy chọn, truyền config đã khởi tạo hoặc đọc một property tường minh trên object cấu hình đã có giá trị.

### Ví dụ 4: Default parameter đọc tham số bên phải

Lời gọi có thể thất bại trước dòng đầu của thân hàm, ngay cả khi tham số ở bên phải đã có đối số tương ứng.

```js run
function range(start = end, end = 10) {
  console.log("body:", start, end);
}

try {
  range(undefined, 25);
} catch (error) {
  console.log(error.name);
}
range(5, 25);
```
```output
ReferenceError
body: 5 25
```

Đối số `undefined` kích hoạt default cho `start`. Tại thời điểm đánh giá `end` trong initializer đó, binding của tham số `end` chưa được khởi tạo. Lần gọi sau bỏ qua default của `start`, khởi tạo cả hai tham số theo thứ tự rồi vào thân hàm.

**Lỗi thường gặp** Thấy `25` ở call site và cho rằng binding `end` đã nhận giá trị trước khi đánh giá default của `start`.

**Ứng dụng production** Nếu default cần đọc tham số bên phải, có thể tính giá trị thực trong thân hàm. Nếu đổi thứ tự tham số của API đã công bố, rà lại mọi caller.

## comparison

| Cách khai báo trong thân hàm thông thường | Khi bắt đầu chạy thân | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|---|
| `function helper() {}` ở cấp thân | Giá trị hàm đã sẵn | Đặt phần phụ trợ sau luồng chính | Gọi sớm vẫn có thể đọc dependency chưa sẵn sàng | Hàm hỗ trợ đặt tên rõ trong cùng phạm vi |
| `var retries = 2` với tên cục bộ mới | `undefined`, phép gán chạy sau | Giữ nguyên hành vi khi bảo trì mã cũ | Đọc sớm có thể dùng nhầm fallback và phạm vi rộng hơn block | Bảo trì mã cũ cần giữ semantics |
| `let retries = 2` hoặc `const retries = 2` | Binding chưa khởi tạo | Phạm vi block, báo lỗi khi đọc quá sớm | Cần sắp thứ tự phụ thuộc trước lần đọc | Biến cục bộ và cấu hình, dùng `let` khi cần gán lại |
| `class Encoder {}` | Binding chưa khởi tạo | Khai báo kiểu đối tượng có tên rõ ràng | Lần tạo instance phải sau khi class đã sẵn sàng | Kiểu có constructor và method |

## questions

### Q: Hoisting là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Hoisting mô tả việc JavaScript thiết lập các binding trước khi chạy các câu lệnh trong scope. Ví dụ, trong một hàm, nếu log `score` trước dòng `var score = 10`, log sẽ in `undefined`. Giá trị `10` chỉ được gán khi chạy tới dòng đó.

**Sâu:** Với tên cục bộ mới, `var` bắt đầu bằng `undefined`, còn function declaration ở cấp thân hàm đã có function object. `let` và `const` cũng có binding từ đầu block, nhưng phải chờ khởi tạo mới đọc được. **Bẫy follow-up.** Dòng `var score` xuất hiện lại sau khi `score` đã có giá trị sẽ giữ nguyên giá trị nếu dòng đó không có initializer.

### Q: TDZ là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** TDZ là khoảng thời gian từ khi vào scope đến khi binding `let` hoặc `const` được khởi tạo. Nếu log `taxRate` trong block trước dòng `let taxRate = 0.1`, JavaScript ném `ReferenceError`. Sau khi dòng khai báo chạy xong, có thể đọc `taxRate` bình thường.

**Sâu:** Phép tra tên có thể tìm thấy binding trong TDZ. Lỗi xảy ra ở bước lấy giá trị vì binding chưa được khởi tạo. **Bẫy follow-up.** Với `let taxRate` không có initializer, JavaScript khởi tạo binding thành `undefined` khi chạy tới câu khai báo, và TDZ kết thúc ở đó.

### Q: var, let và const khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Trong một hàm, `var` có scope của hàm, còn `let` và `const` có scope của block. `let` cho phép gán lại, còn `const` chỉ nhận giá trị khi khởi tạo. Ví dụ, trong block `if`, `let retries = 0` có thể tăng lên, còn `const limit = 3` giữ giá trị đó trong suốt block. Nếu khai báo `retries` bằng `var` trong block đó, bên ngoài block vẫn thấy tên này.

**Sâu:** Với tên cục bộ mới, đọc `var` trước câu khai báo cho `undefined`, còn đọc `let` hoặc `const` trước lúc khởi tạo ném `ReferenceError`. **Bẫy follow-up.** `const options = { retries: 0 }` vẫn cho phép cập nhật `options.retries` vì phép cập nhật thay đổi property của object.

### Q: Execution context và call stack là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Execution context là trạng thái JavaScript dùng để theo dõi phần code đang chạy, gồm môi trường để tra biến. Call stack xếp các context theo thứ tự gọi, với context đang chạy ở trên cùng. Ví dụ, khi `total()` gọi `tax()`, context của `tax()` nằm trên đỉnh cho đến khi hàm trả kết quả về cho `total()`.

**Sâu:** Stack cho biết lời gọi nào cần tiếp tục khi lời gọi hiện tại kết thúc. Context lưu trạng thái của từng lần thực thi, gồm vị trí tiếp tục và môi trường dùng để phân giải tên. **Bẫy follow-up.** Trong đệ quy thông thường, nhiều lần gọi cùng một hàm có thể cùng nằm trên stack, mỗi lần có tham số và biến cục bộ riêng.

### Q: Khi handler đồng bộ gọi hàm dựng payload, execution context của handler thay đổi thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Context của handler tạm dừng ở lời gọi. Hàm dựng payload có context riêng và chạy trên đỉnh stack. Khi hàm đó kết thúc, handler tiếp tục với giá trị trả về, hoặc nhận lỗi tại lời gọi.

**Sâu:** Với ordinary call, đặc tả chuẩn bị context và môi trường cho callee, rồi đánh giá thân hàm. Khi nhận kết quả từ thân hàm, nó gỡ context của callee và khôi phục context của caller. **Bẫy follow-up.** Một block `if` trong handler có thể thêm môi trường lexical mà vẫn dùng context hiện tại.

### Q: Vì sao breakpoint trong catch của submit không thấy frame validateRow?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Đến lúc vào `catch`, lỗi đã truyền ra khỏi `validateRow`, nên frame đó đã rời stack. Tôi sẽ bật dừng ở lỗi đã được bắt để xem đường gọi ngay lúc `throw`, khi frame validate vẫn còn.

**Sâu:** Nếu helper ở giữa không bắt lỗi, completion dạng `throw` đi qua helper rồi tới `catch` của caller. Debugger ở `catch` cho biết stack hiện tại. Trong V8, `error.stack` trên cùng đối tượng lỗi có thể cho xem thông tin thu thập khi tạo đối tượng. **Bẫy follow-up.** Một `Error` tạo sẵn rồi ném ở nơi khác có thể mang trace từ nơi nó được tạo.

### Q: Nếu helper tạo mã dòng dùng const chứa arrow, nó còn gọi sớm được như function declaration không?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Với function declaration ở cấp thân hàm, tôi có thể gọi trước dòng khai báo vì binding đã chứa function object. Nếu viết `const makeCode = () => "A7"`, lời gọi sớm sẽ ném `ReferenceError` ngay khi đọc `makeCode`.

**Sâu:** Giá trị arrow chỉ được tạo khi initializer của `const` chạy. Khi đổi sang `var makeCode = () => "A7"`, trong trường hợp tên cục bộ mới, thao tác đọc sớm lại thành công và lấy `undefined`. Lời gọi tiếp theo mới ném `TypeError` vì giá trị không callable. **Bẫy follow-up.** Hỏi trình tự cụ thể từ lấy giá trị của tên đến kiểm tra khả năng gọi.

### Q: Khi fallback kiểm tra region bằng typeof, trường hợp nào vẫn ném ReferenceError?
> type: practical | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Nếu `region` trỏ vào một binding lexical chưa khởi tạo, `typeof region` vẫn ném lỗi. Trường hợp tôi có thể dùng làm guard là tên không phân giải được, khi đó `typeof` trả chuỗi `"undefined"`.

**Sâu:** Engine phân giải identifier trước. Với tên không phân giải được, `typeof` có nhánh đặc biệt trả chuỗi. Với tên đã phân giải, nó cần lấy giá trị, và bước đó thất bại với binding trong TDZ. **Bẫy follow-up.** Trên web có ngoại lệ tương thích cho `document.all`, nơi `typeof` trả `"undefined"` dù giá trị là một object đặc biệt. [HTML Standard, HTMLAllCollection](https://html.spec.whatwg.org/multipage/common-dom-interfaces.html#the-htmlallcollection-interface)

### Q: Vì sao const policy = buildPolicy() có thể lỗi khi buildPolicy đọc policy?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Lúc đó JavaScript còn đang tính vế phải. `buildPolicy()` chạy trước khi kết quả được dùng để khởi tạo `policy`. Nếu hàm đọc lại đúng binding đó, nó gặp TDZ dù debugger đang đứng ở dòng khai báo.

**Sâu:** Tách phụ thuộc để `buildPolicy` nhận input đã sẵn sàng, chẳng hạn truyền cấu hình mặc định vào hàm. Nếu nó chỉ trả về một callback có nhắc đến `policy`, tạo callback có thể hợp lệ vì lần đọc nằm trong thân callback. **Bẫy follow-up.** Nếu callback được gọi ngay trong initializer thì phép đọc vẫn lỗi.

### Q: Trong module strict, helper khai báo bằng function bên trong if dùng được ở đâu?
> type: follow-up | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Khi vào block `if`, function declaration trong block đã sẵn cho các lệnh ở đó. Ra khỏi block thì tên đó không còn trong phạm vi. Tôi sẽ khai báo ở phạm vi hàm cha nếu cả hai nhánh đều cần gọi.

**Sâu:** Block tạo môi trường lexical và thiết lập function declaration trước khi đánh giá danh sách lệnh trong block. Với classic script không strict ở web, Annex B có quy tắc tương thích cho một số function declaration trong block. **Bẫy follow-up.** Khi kết quả khác giữa file cũ và ESM, hãy xác nhận code chạy theo mode nào trước. [ECMAScript, Block-Level Function Declarations Web Legacy Compatibility Semantics](https://tc39.es/ecma262/multipage/additional-ecmascript-features-for-web-browsers.html#sec-block-level-function-declarations-web-legacy-compatibility-semantics)

### Q: Vì sao thay var limit bằng let limit trong thân hàm nhận tham số limit có thể làm module không nạp được?
> type: production | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** `var limit` có thể dùng chung tên với tham số `limit` trong một hàm có danh sách tham số đơn giản. Đổi thành `let limit` ở cấp thân hàm tạo xung đột tên. Parser báo `SyntaxError` trước khi module chạy, dù chưa ai gọi hàm.

**Sâu:** `function parse(limit) { var limit; return limit; }` trả đối số đã nhận. Bản có `let limit` ở đúng vị trí đó vi phạm quy tắc early error. Khi review, tôi sẽ xóa khai báo thừa hoặc đặt tên mới nếu cần một giá trị dẫn xuất. **Bẫy follow-up.** Một `let limit` trong block con riêng có thể hợp lệ và tạo một binding che tham số. Lần đọc sớm trong block con vẫn gặp TDZ.

### Q: Khi hai module ESM import lẫn nhau, vì sao đọc const export ở cấp module có thể thất bại?
> type: production | difficulty: senior | priority: P1 | skills: javascript | project: -

**Ngắn:** Import đã trỏ đúng sang binding bên kia, nhưng binding có thể vẫn đang chờ initializer. Tôi sẽ tìm lần đọc ở cấp module và tách dữ liệu dùng chung ra chỗ không phụ thuộc ngược.

**Sâu:** Giả sử `a.mjs` là entry point, import `b.mjs` và có `export const prefix = "A"`. Nếu `b.mjs` import `prefix` rồi đọc nó ngay ở cấp module, lần đọc có thể đi trước khi thân của `a.mjs` khởi tạo `prefix`. **Bẫy follow-up.** Chu trình vẫn có thể chạy nếu lần đọc xảy ra muộn, sau khi export đã khởi tạo. Hãy trace lần đọc đầu tiên trước khi sửa đồ thị import.

### Q: Khi gọi build(readConfig()), nếu readConfig ném lỗi thì stack có frame build không?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Chưa có frame của lần gọi `build` đó. JavaScript lấy callee rồi đánh giá các đối số. Nếu `readConfig()` ném lỗi trong bước đánh giá đối số, lời gọi `build` chưa bắt đầu.

**Sâu:** Đặt breakpoint ở dòng đầu của `build` và ở chỗ ném trong `readConfig`. Lần chạy lỗi chỉ dừng ở `readConfig`. **Bẫy follow-up.** Nếu `build` là callee đọc từ một binding đang ở TDZ, phép đọc callee thất bại trước cả lúc chạy `readConfig()`.

### Q: Nếu khai báo cache ở đầu file, có luôn đọc được bằng globalThis.cache không?
> type: follow-up | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Còn tùy file chạy kiểu gì. Trong classic script của browser, `var` khai báo một tên global mới có thể tạo property trên global object, còn top-level `let` và `const` tạo binding lexical. Trong ESM, các khai báo cấp module có môi trường module riêng.

**Sâu:** Global Environment Record của script kết hợp phần dựa trên object và phần declarative. Với Node.js CommonJS, host bọc file trong hàm nên `var` ở đầu file thuộc phạm vi hàm bọc. **Bẫy follow-up.** DevTools console có thể áp dụng quy tắc riêng cho các lần nhập, nên hãy thử bằng file classic script, `.mjs` hoặc `.cjs` tương ứng. [Node.js, The module wrapper](https://nodejs.org/docs/latest-v22.x/api/modules.html#the-module-wrapper)

### Q: Vì sao log stack của Node.js chỉ hiện vài frame dù hàm duyệt cây gọi rất sâu?
> type: practical | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** V8 giới hạn số frame ghi vào stack trace. Tôi dùng trace để tìm mẫu lời gọi lặp lại, rồi tái hiện trên input nhỏ và xem độ sâu hoặc tham số ở breakpoint. Số dòng log không đo giới hạn stack của runtime.

**Sâu:** Khi cần thêm ngữ cảnh trong bản tái hiện trên V8, có thể điều chỉnh `Error.stackTraceLimit` trước lúc lỗi được tạo. Kiểm tra cả logger vì nó cũng có thể cắt chuỗi trước khi ghi. **Bẫy follow-up.** Tăng `Error.stackTraceLimit` thay lượng thông tin thu thập cho trace, không tăng số lời gọi mà engine có thể thực thi. [V8, Stack trace API](https://v8.dev/docs/stack-trace-api)

## cases

### Case: API dựng trang dùng page size mặc định dù cấu hình đã nạp
> group: state | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Khi khởi động, API truyền cấu hình đã nạp vào hàm dựng thông số phân trang. Hàm tính page size trước khi lấy giá trị từ object cấu hình.

#### Symptom
Page size trả ra là `25` dù cấu hình giả định đặt `50`.

#### Root Cause
`configuredSize` là binding `var` cục bộ mới. Lần đọc đầu tiên xảy ra khi giá trị còn là `undefined`. Toán tử `??` dùng `25` và giá trị gán vào `pageSize` không tự cập nhật.

#### Reproduction
Chạy từng block như file `.mjs` riêng trên Node.js 22. Giữ giá trị cấu hình là `50` và so output trước và sau khi dời phép gán.

#### Debugging
Đặt breakpoint ở dòng tính `pageSize`. Quan sát `configuredSize` ở thời điểm đó, rồi Step Over qua dòng gán cấu hình và kiểm tra `pageSize`.

#### Tools
Node.js và debugger hỗ trợ breakpoint cùng bảng Scope. Có thể kiểm tra nhanh bằng output cố định bên dưới.

#### Solution
Đưa câu gán cấu hình lên trước lần dựng thông số trang. Giữ nguyên chính sách fallback.

#### Code Before
```js run
function buildPage(settings) {
  const pageSize = configuredSize ?? 25;
  var configuredSize = settings.pageSize;
  return { pageSize };
}

console.log(buildPage({ pageSize: 50 }).pageSize);
```
```output
25
```

#### Code After
```js run
function buildPage(settings) {
  var configuredSize = settings.pageSize;
  const pageSize = configuredSize ?? 25;
  return { pageSize };
}

console.log(buildPage({ pageSize: 50 }).pageSize);
```
```output
50
```

#### Trade-off
Đổi thứ tự hai lệnh giữ nguyên fallback và sửa lần đọc sớm. Nếu `configuredSize` chỉ được dùng ở đây, có thể đọc thẳng `settings.pageSize ?? 25` để bỏ biến trung gian. Nếu lấy config qua một lời gọi có side effect, cần kiểm tra thứ tự chạy khi dời nó.

#### Prevention
Kiểm thử đường khởi tạo với một cấu hình khác mặc định và một cấu hình vắng mặt. Review điểm đọc cấu hình đầu tiên.

#### Interview Answer
Nếu API ra đúng giá trị fallback nhưng sai cấu hình, tôi sẽ dừng ở dòng tính page size. Trong ví dụ này, `var` đã có binding và giá trị vẫn là `undefined`, nên `??` đi vào mặc định. Tôi sẽ dời phép gán lên trước rồi thử lại với giá trị `50`.

### Case: Preview lỗi khi nhánh import thêm hạn mức riêng
> group: reliability | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Một công cụ nhập dữ liệu dùng hạn mức cao hơn khi import. Chế độ preview chỉ lấy số dòng theo hạn mức mặc định.

#### Symptom
Import vẫn trả `100`. Preview ném `ReferenceError` thay vì trả `10`.

#### Root Cause
Khai báo `const limit` trực tiếp dưới nhãn import thuộc toàn bộ `CaseBlock`. Khi chọn preview, binding đó che tên bên ngoài và chưa được khởi tạo.

#### Reproduction
Chạy từng block độc lập. Gọi cả import lẫn preview theo thứ tự trong ví dụ. Mỗi lượt gọi có môi trường riêng nên lần import trước đó không khởi tạo hộ lần preview.

#### Debugging
Bật dừng ở lỗi đã được bắt và xem phép đọc `limit` trong preview. Kiểm lại phạm vi của `const limit` bằng vị trí cặp dấu ngoặc quanh nhánh import.

#### Tools
Node.js, debugger và lint rule `no-case-declarations` cho mã có dùng ESLint.

#### Solution
Bọc riêng thân nhánh import trong `{ ... }`. Lần đọc ở preview sẽ tìm thấy `limit` bên ngoài.

#### Code Before
```js run
const limit = 10;

function getLimit(mode) {
  switch (mode) {
    case "import":
      const limit = 100;
      return limit;
    case "preview":
      return limit;
  }
}

for (const mode of ["import", "preview"]) {
  try {
    console.log(mode, getLimit(mode));
  } catch (error) {
    console.log(mode, error.name);
  }
}
```
```output
import 100
preview ReferenceError
```

#### Code After
```js run
const limit = 10;

function getLimit(mode) {
  switch (mode) {
    case "import": {
      const limit = 100;
      return limit;
    }
    case "preview":
      return limit;
  }
}

for (const mode of ["import", "preview"]) {
  try {
    console.log(mode, getLimit(mode));
  } catch (error) {
    console.log(mode, error.name);
  }
}
```
```output
import 100
preview 10
```

#### Trade-off
Block riêng giữ phạm vi nhỏ. Nếu hai nhánh chủ ý chia sẻ một giá trị qua fall-through, đưa dữ liệu dùng chung ra phạm vi thích hợp và khởi tạo rõ ràng.

#### Prevention
Kiểm thử độc lập từng nhánh và bật rule cho khai báo lexical trong `case` nếu dự án dùng ESLint.

#### Interview Answer
Nếu lỗi chỉ xảy ra ở preview, tôi sẽ thử gọi thẳng nhánh đó. Trong ví dụ này, `const` bên import chiếm tên trong cả `switch` nhưng preview không chạy dòng khởi tạo. Bọc nhánh import trong block riêng giữ được cả hai hạn mức.

### Case: Tác vụ đếm dòng tràn stack ngay với tệp một dòng
> group: reliability | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Một tác vụ đếm dòng bằng hàm đệ quy có điều kiện dừng khi cursor đến cuối mảng.

#### Symptom
Mảng rỗng trả `0`. Mảng chỉ có một dòng đã ném `RangeError` trên Node.js.

#### Root Cause
Lần gọi tiếp tục truyền nguyên `cursor`. Với mảng một dòng, `cursor` luôn bằng `0` nên nhánh trả về ở cuối mảng không bao giờ chạy.

#### Reproduction
Chạy trên Node.js 22. Bản trước sửa in kết quả của mảng rỗng rồi in tên lỗi với mảng một phần tử. Bản sau sửa in `0` và `1`.

#### Debugging
Đặt breakpoint ở lời gọi đệ quy. So `cursor` của hai frame liên tiếp trước khi stack đầy. Cả hai cùng bằng `0`.

#### Tools
Node debugger, bảng Call Stack và Scope. Dùng tên lỗi làm output kiểm tra để tránh phụ thuộc định dạng stack trace.

#### Solution
Truyền `cursor + 1` vào lần gọi kế tiếp để mỗi bước tiêu thụ một dòng.

#### Code Before
```js run
function countRows(rows, cursor = 0) {
  if (cursor === rows.length) return 0;
  return 1 + countRows(rows, cursor);
}

for (const rows of [[], ["A7"]]) {
  try {
    console.log(countRows(rows));
  } catch (error) {
    console.log(error.name);
  }
}
```
```output
0
RangeError
```

#### Code After
```js run
function countRows(rows, cursor = 0) {
  if (cursor === rows.length) return 0;
  return 1 + countRows(rows, cursor + 1);
}

for (const rows of [[], ["A7"]]) {
  try {
    console.log(countRows(rows));
  } catch (error) {
    console.log(error.name);
  }
}
```
```output
0
1
```

#### Trade-off
Bản sửa đảm bảo tiến tới điều kiện dừng từ cursor mặc định. Mảng lớn vẫn có thể làm đầy stack trước khi đến cuối. Trong sản phẩm, nếu chỉ cần đếm số phần tử theo hợp đồng này thì dùng `rows.length`.

#### Prevention
Kiểm thử mảng rỗng, một phần tử và vài phần tử. Với hàm duyệt sâu hơn, kiểm tra giới hạn đầu vào và điều kiện tiến qua mỗi bước.

#### Interview Answer
Với input chỉ một dòng mà đã tràn stack, tôi sẽ so cursor ở hai lần gọi trước. Ở đây cursor đứng yên nên điều kiện dừng không thể đạt. Tôi sửa bước chuyển rồi kiểm lại đầu vào nhỏ. Nếu tác vụ thật chỉ cần số phần tử, tôi sẽ đọc trực tiếp `length`.

### Case: Hàm lưu báo thành công vì finally nuốt lỗi kiểm tra
> group: reliability | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Hàm lưu giữ một cờ trong lúc chạy kiểm tra đồng bộ. Một lần chỉnh helper thêm `return` vào `finally` sau dòng hạ cờ.

#### Symptom
Dữ liệu sai vẫn đi vào nhánh báo `saved`. Cờ được hạ như dự kiến nên kiểm tra cờ riêng không phát hiện lỗi.

#### Root Cause
Khối `try` đang truyền completion dạng `throw`. `finally` chạy trước khi rời hàm và lệnh `return` ở đó thay completion đang chờ bằng kết quả trả về `undefined`.

#### Reproduction
Chạy từng block độc lập. So kết quả báo lưu và giá trị cờ sau khi truyền mã rỗng. Bản sau sửa phải giữ cả thông báo lỗi lẫn việc hạ cờ.

#### Debugging
Dừng ở `throw` để xác nhận lỗi tồn tại. Step qua `finally` rồi dừng ở caller để xem đường chạy đi đến lệnh log nào.

#### Tools
Node.js và breakpoint ở `throw`, `finally`, `catch` của caller. Nếu dùng ESLint, rule `no-unsafe-finally` bắt trực tiếp mẫu `return` này.

#### Solution
Xóa riêng `return` trong `finally`. Dòng hạ cờ vẫn chạy, rồi lỗi tiếp tục truyền về caller.

#### Code Before
```js run
let saving = false;

function save(code) {
  saving = true;
  try {
    if (!code) throw new Error("missing code");
  } finally {
    saving = false;
    return;
  }
}

try {
  save("");
  console.log("saved");
} catch (error) {
  console.log("failed:", error.message);
}
console.log("saving:", saving);
```
```output
saved
saving: false
```

#### Code After
```js run
let saving = false;

function save(code) {
  saving = true;
  try {
    if (!code) throw new Error("missing code");
  } finally {
    saving = false;
  }
}

try {
  save("");
  console.log("saved");
} catch (error) {
  console.log("failed:", error.message);
}
console.log("saving:", saving);
```
```output
failed: missing code
saving: false
```

#### Trade-off
Nếu cleanup cũng có thể ném lỗi, lỗi cleanup có thể thay lỗi đang truyền. Khi đó cần quyết định cách báo lỗi chính và lỗi cleanup để giữ được thông tin chẩn đoán.

#### Prevention
Viết phép kiểm cho đường thất bại. Xác nhận caller nhận lỗi và tài nguyên hoặc cờ vẫn được giải phóng.

#### Interview Answer
Nếu dữ liệu sai vẫn báo lưu thành công, tôi sẽ kiểm tra lỗi đi tới caller hay bị đổi trên đường ra. Ở đây `return` trong `finally` chặn lỗi đang truyền. Tôi bỏ `return` rồi kiểm tra cả thông báo lỗi lẫn trạng thái cờ.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| JavaScript | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc phong cách JavaScript/TypeScript. | Có minh chứng dự án | Dẫn chứng cho việc viết rule. Kiến thức bổ trợ phỏng vấn về thứ tự khởi tạo, phân tích stack và review code. |

## english

### EN: What is hoisting in JavaScript?

**VI:** Hoisting trong JavaScript là gì?

**Answer:** JavaScript sets up names before the code in their scope runs. For example, a function declaration lets you call the function before that line runs. If you read a new local `var` before its declaration, you get `undefined`.

**Answer VI:** JavaScript thiết lập các tên trước khi code trong scope của chúng chạy. Ví dụ, với function declaration, bạn có thể gọi hàm trước khi luồng thực thi đến dòng khai báo. Nếu đọc một biến `var` cục bộ mới trước dòng khai báo, bạn nhận được `undefined`.

**Vocabulary:** scope /skoʊp/ phạm vi, declaration /ˌdɛkləˈreɪʃən/ khai báo

**Grammar:** `Let + tân ngữ + động từ nguyên mẫu` trong `lets you call` diễn tả điều được phép làm.

### EN: How are let, const, and var different?

**VI:** `let`, `const` và `var` khác nhau thế nào?

**Answer:** Inside a function, `var` belongs to the function scope. `let` and `const` belong to the block where you declare them. You can assign a new value to a `let` variable. A `const` variable keeps its initial value.

**Answer VI:** Trong một hàm, `var` thuộc scope của hàm. `let` và `const` thuộc block nơi bạn khai báo chúng. Bạn có thể gán giá trị mới cho biến `let`. Biến `const` giữ giá trị ban đầu.

**Vocabulary:** declare /dɪˈklɛr/ khai báo, assign /əˈsaɪn/ gán

**Grammar:** `Where you declare them` bổ nghĩa cho `the block`.

### EN: What happens to the caller while a synchronous helper runs?

**VI:** Caller đang làm gì trong khi helper đồng bộ chạy?

**Answer:** The caller pauses at the call. The helper runs with its own context. When the helper returns, the caller can use the result.

**Answer VI:** Caller tạm dừng tại lời gọi. Helper chạy với context riêng. Khi helper trả về, caller có thể dùng kết quả.

**Vocabulary:** caller /ˈkɔlɚ/ bên gọi, pause /pɔz/ tạm dừng

**Grammar:** `When + hiện tại đơn` nêu thời điểm caller tiếp tục.

### EN: Why can an early var read return undefined?

**VI:** Vì sao đọc `var` sớm có thể trả về `undefined`?

**Answer:** A new local `var` binding starts with `undefined`. Its initializer runs when execution reaches the declaration.

**Answer VI:** Binding `var` cục bộ mới bắt đầu với giá trị `undefined`. Initializer chạy khi luồng thực thi đến câu khai báo.

**Vocabulary:** local /ˈloʊkəl/ cục bộ, initializer /ɪˈnɪʃəˌlaɪzɚ/ biểu thức khởi tạo

**Grammar:** `Its` chỉ initializer thuộc binding vừa được nhắc đến.

### EN: Why can typeof throw when it reads a name inside a block?

**VI:** Vì sao `typeof` có thể ném lỗi khi đọc một tên trong block?

**Answer:** The name can belong to a binding in the block. If that binding is still in the temporal dead zone, `typeof` throws a `ReferenceError`.

**Answer VI:** Tên đó có thể thuộc binding trong block. Nếu binding vẫn ở TDZ, `typeof` ném `ReferenceError`.

**Vocabulary:** belong /bɪˈlɔŋ/ thuộc về, throw /θroʊ/ ném lỗi

**Grammar:** `If + hiện tại đơn` diễn tả điều kiện và hệ quả theo quy tắc của ngôn ngữ.

### EN: Can an error in a default parameter stop the function body from running?

**VI:** Lỗi trong default parameter có thể khiến thân hàm chưa chạy không?

**Answer:** Yes. JavaScript prepares the parameters before the body runs. If a default expression throws, the call ends with an error.

**Answer VI:** Có. JavaScript thiết lập các tham số trước khi thân hàm chạy. Nếu biểu thức default ném lỗi, lời gọi kết thúc bằng lỗi.

**Vocabulary:** parameter /pəˈræmətɚ/ tham số, expression /ɪkˈsprɛʃən/ biểu thức

**Grammar:** `Before + chủ ngữ + động từ` diễn tả thứ tự của hai bước.

### EN: How would you debug a stack overflow on a one-row input?

**VI:** Bạn sẽ gỡ lỗi stack overflow thế nào nếu đầu vào chỉ có một dòng?

**Answer:** I would compare the cursor in two calls. If it stays the same, I would check why the call cannot reach the base case.

**Answer VI:** Tôi sẽ so cursor trong hai lời gọi. Nếu nó giữ nguyên, tôi sẽ kiểm tra vì sao lời gọi không thể đến điều kiện dừng.

**Vocabulary:** cursor /ˈkɝsɚ/ vị trí duyệt, base case /ˈbeɪs ˌkeɪs/ trường hợp dừng đệ quy

**Grammar:** `I would + động từ nguyên mẫu` diễn tả hành động trong tình huống giả định.

## quick-review

### Key concepts

- Execution context mô tả một lượt thực thi. Với chuỗi gọi đồng bộ, context trên đỉnh stack đang chạy.
- Khi tra tên, có ba kết quả cần phân biệt. Tên không có binding, tên trỏ vào binding chưa khởi tạo, hoặc tên trỏ vào binding đã có giá trị.

### Mechanisms

- Đọc callee → đánh giá đối số → vào callee → chuẩn bị tham số và khai báo → chạy thân.
- Vào block, tạo môi trường lexical rồi khôi phục môi trường cũ khi rời block.
- `throw` đi qua các caller. `finally` có thể thay kết quả đang truyền nếu chính nó `return` hoặc `throw`.

### Common mistakes

- Đánh đồng `undefined` của `var` với trạng thái TDZ của `let`, `const` và `class`.
- Cho rằng tên đã import luôn đọc được ngay trong quá trình đánh giá một chu trình ESM.
- Đếm frame trong một chuỗi `error.stack` rồi xem đó là giới hạn độ sâu của engine.

### Production solutions

- Kiểm tra cấu hình khác mặc định để bắt lỗi fallback do đọc trước lúc gán.
- Cô lập khai báo chỉ dùng trong một nhánh `switch` bằng block riêng.
- Với lỗi đệ quy, thử input tối thiểu và kiểm tra mỗi bước tiến về điều kiện dừng.

### Interview keywords

- `FunctionDeclarationInstantiation`, initialized binding, TDZ, abrupt completion, stack unwinding.

### Câu hỏi đào sâu

- Lỗi xuất hiện khi lấy callee, khi tính đối số, khi chuẩn bị default parameter hay khi chạy thân hàm? Breakpoint nào phân biệt được bốn điểm đó?
- Nếu chuyển một lần đọc export từ cấp module vào hàm, ai gọi hàm trước và lúc đó binding đã khởi tạo chưa?
