«Hàm này đọc biến ở đâu, giữ trạng thái nào và nhận `this` nào khi được truyền đi?» Ba câu hỏi xuất hiện cùng lúc khi debug callback trên UI hoặc tách một method ở backend. Với kinh nghiệm làm frontend và backend trong CV, bạn có thể giải thích cả vị trí khai báo của hàm lẫn cách caller gọi hàm đó.

## objectives

- Vẽ được chuỗi môi trường của một hàm lồng và chỉ đúng binding được đọc khi caller có biến trùng tên.
- Dự đoán được khi nào hai closure thấy cùng một lần cập nhật và khi nào hai lượt gọi factory có trạng thái độc lập.
- Sửa được lỗi callback trong vòng lặp bằng cách tạo binding riêng cho từng lượt.
- Xác định được `this` khi gọi qua property, gọi rời method, gọi bằng `call/apply/bind` và dùng `new`.
- Phân biệt được lúc cần giá trị mới nhất, lúc cần snapshot và lúc phải giữ nguyên danh tính callback để cleanup.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| scope | /skoʊp/ | phạm vi | Vùng code nơi một tên có thể phân giải đến binding tương ứng |
| lexical scope | /ˈlɛksɪkəl skoʊp/ | phạm vi từ vựng | Xác định chuỗi phạm vi bao quanh theo cấu trúc mã nguồn |
| lexical environment | /ˈlɛksɪkəl ɪnˈvaɪrənmənt/ | môi trường từ vựng | Cách mô tả các binding hiện tại và đường nối tới môi trường ngoài |
| environment record | /ɪnˈvaɪrənmənt ˈrɛkɚd/ | bản ghi môi trường | Kiểu nội bộ của đặc tả quản lý binding và liên kết `[[OuterEnv]]` |
| scope chain | /ˈskoʊp ˌtʃeɪn/ | chuỗi phạm vi | Đường tra tên từ môi trường hiện tại ra các môi trường ngoài |
| shadowing | /ˈʃædoʊɪŋ/ | che khuất tên | Tên trong phạm vi gần hơn chặn đường tra cùng tên ở ngoài |
| closure | /ˈkloʊʒɚ/ | bao đóng | Hàm cùng liên kết tới môi trường nơi nó được tạo |
| capture | /ˈkæptʃɚ/ | giữ liên kết tới biến ngoài | Cho phép hàm truy cập binding từ môi trường bao quanh |
| receiver | /rɪˈsivɚ/ | đối tượng nhận lời gọi | Giá trị dùng làm `thisArgument` trong lời gọi qua property thông thường |
| call site | /ˈkɔl ˌsaɪt/ | vị trí gọi | Biểu thức gọi quyết định receiver trong lời gọi hàm thông thường |
| bound function | /ˈbaʊnd ˌfʌŋkʃən/ | hàm đã bind | Function object mới giữ target, giá trị `this` và đối số đã bind |
| constructor | /kənˈstrʌktɚ/ | hàm khởi tạo | Đối tượng có hành vi `[[Construct]]` để dùng với `new` |

## fundamentals

### WHAT: Tách ba câu hỏi khi đọc một hàm

Scope cho biết tên thuộc vùng nào của code. Khi chạy, môi trường tương ứng chứa các binding. Một block, một lời gọi hàm hay một module có thể có môi trường riêng. `let` và `const` có phạm vi block, `var` trong hàm thuộc phạm vi `var` của hàm đó. `import` đưa tên vào phạm vi module. Với trạng thái binding trước dòng khai báo, xem bài 1.1.

Closure là hàm cùng liên kết tới môi trường lúc tạo. Một hàm có thể dùng tên ở môi trường ngoài ngay trong lúc hàm bao vẫn đang chạy, hoặc ở lần gọi sau khi hàm bao đã trả về. Khi đó phép đọc lấy giá trị hiện thời của binding đã chọn. Nếu muốn snapshot, lưu giá trị vào một binding riêng tại thời điểm chụp. Với giá trị object, hãy xác định cần giữ reference hay cần bản sao, xem bài 1.4.

`this` của ordinary function theo lời gọi và chế độ của callee. Với `account.label()`, `account` là receiver. Với `const label = account.label; label()`, biểu thức gọi chỉ còn identifier `label`, nên hàm strict thông thường nhận `undefined`. Arrow không có binding `this` riêng và tra `this` theo môi trường bao quanh.

### WHY: Đoán sai nguồn dữ liệu thường vẫn chạy

Khi một callback giữ cấu hình cũ, kết quả có thể vẫn hợp lệ về kiểu dữ liệu. Hãy hỏi callback đang đọc binding có thể cập nhật hay một giá trị đã tính từ trước. Khi truyền một method cho API khác, hãy xem API đó sẽ gọi callback bằng receiver nào, kể cả khi callback từng được lấy từ một object.

### HOW: Vẽ chuỗi tra tên rồi đọc lại biểu thức gọi

Bắt đầu từ môi trường của code đang chạy. Nếu không có tên đó, lần theo `[[OuterEnv]]`. Dừng khi record có binding. Một hàm tạo ở module scope nhìn thấy tên từ module scope dù caller có biến cùng tên. Còn với `this`, trước hết xác định loại hàm, sau đó xem callee được gọi bằng property, hàm rời, `call/apply`, hàm đã `bind`, hay bằng `new`. Nếu là arrow, tìm môi trường lexical có binding `this`.

### Khi nào dùng, khi nào không

- Dùng closure để giữ trạng thái riêng theo một factory call, ví dụ số thứ tự của từng phiên nhập liệu. Nếu caller cần chia sẻ trạng thái qua nhiều nơi, biểu diễn nơi lưu và luồng cập nhật đủ rõ để debug.
- Dùng arrow cho callback cần `this` của method bao quanh. Dùng method thông thường nếu API cần nhận receiver của từng lời gọi.
- Truyền input tường minh cho logic dùng ở nhiều nơi. Khi API chỉ nhận callback còn method cần receiver, dùng `bind` hoặc wrapper. Nếu phải hủy đăng ký sau đó, lưu callback đã đăng ký.

### Hiểu lầm thường gặp

- Hàm được gọi từ một scope khác vẫn giữ đường nối tới phạm vi lúc định nghĩa. Call stack chỉ cho biết đường gọi.
- Một object literal không tự tạo scope cho các property. Viết arrow làm property cũng không tạo `this` của object literal.
- Hai lần `bind` tạo hai function object. Cùng target và cùng receiver vẫn cho hai callback có danh tính khác nhau.
- Chuyện callback thuộc render nào trong React xem bài 2.2. Khi cần phân tích object còn được giữ bao lâu trong heap, xem bài 1.5.

## internals

Tên `LexicalEnvironment` là thành phần của execution context. Trong đặc tả hiện hành, nó trỏ tới Environment Record. Record có `[[OuterEnv]]` trỏ ra record ngoài hoặc `null`. Mô hình «môi trường = các binding cục bộ + đường nối ra ngoài» đủ để lần các ví dụ trong bài. Tùy loại record, các binding có hành vi khác nhau. Chẳng hạn Module Environment Record hỗ trợ import gián tiếp tới binding của module xuất.

Với `function makeReader(prefix) { return () => prefix; }`, giả sử `const read = makeReader("APAC");`, cơ chế đọc `read()` đi qua các bước sau.

| Bước | Thao tác đặc tả | Kết quả quan sát |
|---|---|---|
| 1. Vào factory | Lời gọi tạo Function Environment Record và khởi tạo tham số | `prefix` nhận giá trị `"APAC"` của lượt gọi này |
| 2. Tạo arrow | Hàm mới lấy môi trường đang chạy làm `[[Environment]]` | Arrow gắn với môi trường của lượt gọi factory |
| 3. Trả arrow | Factory rời execution context stack, caller giữ function object | Caller có thể gọi `read` về sau |
| 4. Gọi `read()` | Môi trường cho lời gọi mới nối ra `read.[[Environment]]` theo mô hình | Biến cùng tên ở caller không vào chuỗi này |
| 5. Đọc `prefix` | `ResolveBinding` tra record hiện tại rồi lần `[[OuterEnv]]` | Binding của factory trả `"APAC"` |

Với `obj.format()`, phép truy cập property trước lời gọi cho đặc tả biết cả giá trị hàm và base của reference. `EvaluateCall` lấy receiver từ reference đó. Nếu hàm strict được gọi trực tiếp qua một biến cục bộ, receiver ban đầu là `undefined` và `OrdinaryCallBindThis` giữ nguyên. Nếu hàm non-strict thông thường nhận `undefined` hoặc `null`, đặc tả dùng global this của realm của hàm. Primitive khác được bọc thành object. Với arrow, `OrdinaryCallBindThis` bỏ qua bước bind và `ResolveThisBinding` đi ra môi trường có `this`.

`bind` tạo bound function lưu target, receiver và các đối số đầu. Khi gọi, nó chuyển tiếp receiver đã lưu và ghép các đối số. Nếu target hỗ trợ `[[Construct]]`, bound function cũng hỗ trợ `new`. Khi đó nó chuyển tiếp đối số đã bind sang thao tác construct và bỏ qua receiver đã bind. [ECMAScript, EvaluateCall](https://tc39.es/ecma262/multipage/ecmascript-language-expressions.html#sec-evaluatecall), [ECMAScript, OrdinaryCallBindThis](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ordinarycallbindthis), [ECMAScript, Bound Function Exotic Objects](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-bound-function-exotic-objects)

### Mô hình đơn giản hóa và implementation thực tế

Trong sơ đồ học, vẽ một hộp cho mỗi môi trường có liên quan, rồi nối arrow với hộp nơi nó được tạo. ECMAScript yêu cầu hành vi của việc đọc và ghi binding. Environment Record không phải object JavaScript mà ứng dụng có thể duyệt. Engine được tự chọn cách lưu và tối ưu, miễn giữ nguyên hành vi quan sát được. Bảng Scope trong debugger là cách engine trình bày biến tại điểm dừng. [ECMAScript, Environment Records](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html#sec-environment-records), [ECMAScript, Arrow Function Definitions](https://tc39.es/ecma262/multipage/ecmascript-language-functions-and-classes.html#sec-arrow-function-definitions)

## workflow

```graph
title: Đường tra prefix của callback do factory tạo
row: reader[Callback đọc prefix]
row: factory[Môi trường factory]
row: module[Môi trường module] | caller[Môi trường caller]
reader -> factory: đi ra qua môi trường lúc tạo
factory -> module: tìm tiếp nếu chưa có tên
```

Đọc từ callback theo mũi tên. Khi factory có `prefix`, phép tra dừng ở đó. Caller nằm riêng vì hoạt động gọi callback và chuỗi tra tên là hai quan hệ khác nhau.

- **Scope Chain.** Tìm `x` từ `inner()` bằng **Step Lookup**. Lặp lại từ `helper()` và đoán vì sao lần này nhận `"global-x"` dù helper được gọi trong inner.
- **Closure Counter.** Hai counter bắt đầu ở `0`. Bấm **+1** trên counter thứ nhất và đoán số của counter còn lại. Ở phần vòng lặp, bấm **Chạy tất cả fns[0..2]()** với cả hai chế độ. Chế độ `let` chạy đúng `for (let ...)`, mỗi vòng lặp có một binding riêng.
- **This Call Site.** Chọn **Normal function** ở strict mode và so `fn()` với `obj.fn()`. Chuyển sang **Bound** rồi so `fn.call(customObj)` với `new fn()`. Dùng ví dụ 3 để kiểm chứng arrow. Mẫu arrow là property của object literal ra `undefined`: object literal không cấp `this`, và ở cấp ESM `this` bên ngoài là `undefined`.

## code

### Ví dụ 1: Tên prefix của caller trùng với tên trong factory

Chọn prefix cho một formatter dùng ở hai nơi. Caller tình cờ có biến cùng tên.

```js run
const prefix = "module";

function makeLabel(prefix) {
  return (code) => prefix + "-" + code;
}

function render(label) {
  const prefix = "caller";
  console.log(prefix, label("A7"));
}

render(makeLabel("inventory"));
console.log(makeLabel(prefix)("B2"));
```
```output
caller inventory-A7
module-B2
```

`render` đọc `prefix` của chính nó khi tính đối số đầu của `console.log`. Arrow được tạo trong `makeLabel` đọc tham số của lượt gọi factory đã tạo ra nó. Lượt gọi factory thứ hai nhận `"module"` vì biểu thức đối số được đánh giá ở cấp module.

**Lỗi thường gặp** Vẽ scope chain của arrow chạy qua frame `render` chỉ vì `render` nằm ngay dưới nó trong call stack.

**Ứng dụng production** Khi một formatter luôn dùng prefix cũ, tìm nơi tạo formatter và giá trị nó nhận ở thời điểm đó.

### Ví dụ 2: Hai thao tác chung bộ đếm, hai factory call độc lập

Một phiên nhập liệu cần thao tác tăng và đọc số lượng. Hai phiên phải bắt đầu riêng.

```js run
function makeCounter() {
  let count = 0;
  return {
    next: () => ++count,
    read: () => count,
  };
}

const first = makeCounter();
const second = makeCounter();
console.log(first.next(), first.read(), second.read());
console.log(second.next(), first.next(), second.read());
```
```output
1 1 0
1 2 1
```

Hai arrow của `first` tra cùng binding `count` của lượt gọi đầu. `next` ghi vào binding, `read` đọc kết quả đang có. `second` có binding khác do factory chạy lần nữa. `console.log` nhận đối số từ trái sang phải, nên thao tác `next` đã xong trước lần đọc đứng sau nó.

**Lỗi thường gặp** Chuyển `count` lên module scope để «dùng chung» hai thao tác. Khi đó các phiên cũng chia sẻ biến đó.

**Ứng dụng production** Tạo bộ đếm riêng cho từng phiên upload và kiểm thử hai phiên chạy xen kẽ.

### Ví dụ 3: Arrow làm property và arrow được tạo bên trong method

Hai arrow nhìn giống nhau nhưng nằm ở hai nơi có môi trường bao quanh khác nhau. Chạy block dưới dạng ESM.

```js run
const invoice = {
  prefix: "INV",
  readAtModule: () => this?.prefix,
  makeReader() {
    return () => this.prefix;
  },
};

const read = invoice.makeReader();
console.log(invoice.readAtModule());
console.log(read.call({ prefix: "OTHER" }));
invoice.prefix = "DRAFT";
console.log(read());
```
```output
undefined
INV
DRAFT
```

`readAtModule` đọc `this` cấp module, giá trị là `undefined`. `invoice.makeReader()` đưa `invoice` vào `this` của method, và arrow bên trong dùng binding đó. `call` không thay binding lexical của arrow. Arrow đọc property lúc được gọi nên thấy giá trị `"DRAFT"` sau khi object đổi.

**Lỗi thường gặp** Đổi method thành arrow trong object literal để sửa mất `this`. Phải kiểm tra môi trường lexical nơi arrow được tạo.

**Ứng dụng production** Trả arrow từ method nếu callback cần tiếp tục dùng instance đã nhận lời gọi tạo callback. Nếu caller cần chọn instance, truyền instance vào hàm hoặc dùng method thông thường.

### Ví dụ 4: Cùng formatter nhưng receiver và đối số đến từ các chỗ khác nhau

Xem lời gọi nào giữ object gốc và thao tác nào tạo một callable mới.

```js run
const profile = {
  prefix: "profile",
  format(kind, id) {
    return this.prefix + ":" + kind + "-" + id;
  },
};

const alternate = { prefix: "alt" };
const format = profile.format;
const formatRow = format.bind(profile, "row");

console.log(profile.format("row", 7));
console.log(format.call(alternate, "row", 7));
console.log(format.apply(alternate, ["row", 7]));
console.log(formatRow.call(alternate, 7));
```
```output
profile:row-7
alt:row-7
alt:row-7
profile:row-7
```

Lời gọi đầu lấy receiver từ property reference. `call` nhận receiver và từng đối số, `apply` nhận receiver và một object dạng mảng ở đối số thứ hai trong ví dụ. `bind` tạo hàm mới nhận phần đối số còn lại. `call(alternate, 7)` gọi hàm mới nhưng nó chuyển tiếp receiver đã lưu là `profile`.

**Lỗi thường gặp** Cố đổi receiver của bound function bằng `call` hoặc tạo lại `bind` ở bước cleanup.

**Ứng dụng production** Với adapter cần cùng một receiver trong suốt vòng đời, bind một lần tại nơi tạo adapter rồi tái sử dụng.

### Ví dụ 5: Bound constructor giữ đối số và tạo instance mới

Một constructor thông thường nhận prefix cố định khi dùng qua bound function.

```js run
function Record(prefix, id) {
  this.key = prefix + "-" + id;
}

const receiver = { key: "untouched" };
const Order = Record.bind(receiver, "order");
const order = new Order(7);

console.log(order.key, receiver.key);
console.log(order instanceof Record);
```
```output
order-7 untouched
true
```

`Record` có `[[Construct]]` nên `Order` dùng được với `new`. Lần construct trực tiếp qua bound function chuyển đối số `"order"` và `7` sang `Record`. `this` trong constructor là instance mới. Với constructor này, instance kế thừa từ `Record.prototype`.

**Lỗi thường gặp** Cho rằng bound receiver cũng nhận ghi property khi dùng `new`. Arrow vẫn không construct được sau khi `bind`.

**Ứng dụng production** Khi API nhận cả factory và constructor, làm rõ hợp đồng gọi. Một factory tường minh như `id => new Record("order", id)` dễ đọc nếu caller chỉ cần tạo instance.

## comparison

| Cách truyền thao tác | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Method gọi qua `obj.run()` | Receiver hiện rõ tại nơi gọi | Tách method khỏi object có thể mất receiver | Lời gọi trực tiếp trên instance |
| Wrapper `value => obj.run(value)` | Receiver và hợp đồng đối số hiện rõ | Mỗi lần tạo wrapper có danh tính mới | Chuyển chữ ký của callback sang chữ ký method |
| `obj.run.bind(obj)` một lần | Cố định receiver và có thể đặt đối số đầu | Giữ function object đích của thời điểm bind, cần lưu bound function để gỡ | Callback cần receiver ổn định |
| Hàm nhận `config` tường minh | Phụ thuộc thấy ngay ở chữ ký, dễ thay input trong test | Caller phải cung cấp dữ liệu ở mọi lần gọi | Logic dùng được từ nhiều kênh gọi khác nhau |

| Cách đọc cấu hình trong callback | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Đọc binding tại thời điểm gọi | Thấy giá trị mới khi callback chạy | Kết quả có thể thay đổi sau khi đăng ký | Tác vụ cần thiết lập mới nhất |
| Tính giá trị trước rồi capture | Cố định dữ kiện của thời điểm tạo đối với giá trị primitive | Giá trị dẫn xuất có thể cũ khi dữ liệu nguồn đổi | Giữ dữ kiện tại lúc bắt đầu một thao tác |

## questions

### Q: Closure là gì và bạn dùng nó khi nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Closure là một hàm đi cùng môi trường lexical nơi nó được tạo. Hàm vẫn đọc được biến ở scope bên ngoài khi chạy về sau. Ví dụ, khi cần nhiều mức giảm giá, có thể tạo hàm tính giá với `makeDiscount(0.1)` để hàm đó dùng mức 10% mỗi khi nhận một giá mới.

**Sâu:** `makeDiscount(rate)` có thể trả về `price => price * (1 - rate)`. Mỗi lần gọi `makeDiscount` tạo binding `rate` riêng, nên hai hàm có thể dùng hai mức giảm khác nhau. **Bẫy follow-up.** Nếu binding giữ một object cấu hình và code sửa property của object đó, lần gọi sau sẽ đọc property mới.

### Q: Lexical scope là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Lexical scope nghĩa là phạm vi tra biến được xác định theo vị trí của đoạn code trong mã nguồn. JavaScript tìm tên trong scope hiện tại rồi đi ra các scope bao quanh. Ví dụ, nếu bên ngoài block có `currency` là `"USD"` và bên trong block khai báo `currency` là `"VND"`, câu log trong block sẽ in `"VND"` sau khi biến đó được khởi tạo.

**Sâu:** Hai khai báo cùng tên trong hai scope tạo hai binding riêng. Tên ở scope trong che tên ở scope ngoài trong suốt block. **Bẫy follow-up.** Nếu log `currency` ngay đầu block trước khai báo `let currency`, phép đọc gặp TDZ của binding bên trong. Xem bài 1.1.

### Q: this trong JavaScript được xác định thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Với hàm thông thường, `this` phụ thuộc vào cách gọi hàm. Ví dụ, khi gọi `cart.total()`, `this` bên trong method là `cart`. Arrow function dùng `this` từ scope bao quanh nó, nên một arrow tạo bên trong `cart.total()` có thể dùng cùng `this` của lần gọi đó.

**Sâu:** Lời gọi method lấy receiver từ property reference. `call`, `apply` hoặc `bind` cho phép chỉ định `this` cho hàm thông thường, còn `new` với constructor hàm thông thường tạo object dùng làm `this`. **Bẫy follow-up.** Nếu `total` là method strict, `(cart.total)()` vẫn giữ receiver `cart`. Với `(0, cart.total)()`, toán tử dấu phẩy lấy giá trị hàm ra khỏi property reference, nên `this` là `undefined`.

### Q: call, apply và bind khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** `call` và `apply` gọi hàm ngay với `this` được chỉ định. Ví dụ, `format.call(cart, "VND")` truyền từng đối số, còn `format.apply(cart, ["VND"])` truyền qua một mảng. `format.bind(cart, "VND")` trả về một hàm mới đã giữ `this` và đối số đầu để gọi sau.

**Sâu:** `bind` có thể giữ sẵn một phần danh sách đối số. Khi gọi hàm đã bind, các đối số mới được nối sau các đối số đã giữ. **Bẫy follow-up.** `apply` đọc `length` và các chỉ số từ object dạng mảng. Nếu đối số nằm trong một `Set`, có thể đổi sang mảng bằng `Array.from` trước khi truyền vào.

### Q: Vì sao formatter vẫn dùng prefix của factory khi hàm render có prefix trùng tên?
> type: fundamental | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Formatter được tạo trong factory nên nó tra tên về môi trường của lần gọi factory đó. Hàm render gọi formatter nhưng biến `prefix` của render không nằm trong chuỗi tra của formatter.

**Sâu:** Function object giữ `[[Environment]]`. Môi trường của lời gọi formatter nối ra record đó. Khi tra `prefix`, phép tra dừng tại binding gần nhất chứa tên. **Bẫy follow-up.** Nếu render truyền `prefix` làm đối số và formatter khai báo tham số nhận nó, formatter đọc tham số của chính nó.

### Q: Một block chứa let làm đổi LexicalEnvironment hay đẩy thêm execution context?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Với block thông thường, context đang chạy vẫn là context cũ. Khi vào block, JavaScript trỏ `LexicalEnvironment` tới record mới. Khi ra block, nó khôi phục record trước đó.

**Sâu:** Record mới có `[[OuterEnv]]` trỏ về môi trường bao quanh. Nếu một callback được tạo trong block và còn được giữ sau khi block kết thúc, callback vẫn có thể tra binding của block. **Bẫy follow-up.** Ra khỏi block làm tên không còn truy cập trực tiếp từ code bên ngoài. Đường tra của callback đã tạo trong block vẫn tồn tại.

### Q: Khi nào obj.prefix và tên prefix trần đi theo hai đường tra khác nhau?
> type: fundamental | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Trong `obj.prefix`, JavaScript tra tên `obj` rồi đọc property `prefix` trên giá trị nhận được. Còn `prefix` đứng riêng được tra theo scope chain. Một property trùng tên không tự trở thành biến cục bộ.

**Sâu:** Method `format() { return prefix; }` dùng identifier trần. Đổi thân thành `return this.prefix` thì trước hết nó phân giải `this` rồi truy cập property trên receiver. **Bẫy follow-up.** Đặt method vào object có property `prefix` thôi vẫn chưa đủ để identifier trần đọc được property đó.

### Q: Khi read và increment thoát khỏi cùng một factory call, vì sao read thấy số vừa tăng?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Hai callback dùng chung binding `count` của lần gọi đó. `increment` ghi giá trị mới vào binding và `read` lấy giá trị hiện tại. Gọi factory lần nữa mới tạo một `count` riêng.

**Sâu:** `return { read, increment }` trả về các function object đã gắn cùng vùng lexical có `count`. Nếu trả thêm `initialCount: count`, property đó nhận giá trị số ở thời điểm dựng object. **Bẫy follow-up.** So `initialCount` với `read()` sau một lần tăng để phân biệt snapshot với lần đọc binding.

### Q: Vì sao hàm tạo nhãn theo request vẫn có thể dùng nhầm prefix của request khác?
> type: production | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Tôi sẽ xem `prefix` được khai báo trong factory hay ở cấp module. Nếu mỗi request ghi chung vào một biến cấp module, formatter của request đầu có thể đọc giá trị mà request sau vừa ghi. Tôi sẽ truyền `prefix` vào từng lượt tạo formatter.

**Sâu:** Có thể tái hiện đồng bộ. Tạo formatter A với prefix A, tạo formatter B với prefix B, rồi mới gọi formatter A. Nếu factory gán vào biến chung trước khi trả mỗi callback, A đọc prefix B. Sửa bằng `function makeFormatter(prefix) { return id => prefix + id; }` để mỗi lượt có tham số riêng. **Bẫy follow-up.** Hai tham số riêng vẫn có thể trỏ cùng một object cấu hình. Nếu cần cô lập giá trị prefix, truyền chuỗi prefix vào từng lượt tạo.

### Q: Vì sao đặt let ở ngoài vòng for vẫn làm mọi callback thấy cùng một index?
> type: follow-up | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** `let i; for (i = 0; …)` chỉ khai báo một binding `i` để mọi callback cùng đọc. Nếu tôi viết `for (let i = 0; …)`, mỗi lượt có binding từ đầu vòng riêng, nên callback giữ đúng index của lượt tạo nó.

**Sâu:** Với `for` ba biểu thức và `let` ở initializer, `CreatePerIterationEnvironment` tạo binding cho lượt kế, sao giá trị từ lượt cũ rồi biểu thức cập nhật chạy với môi trường mới. **Bẫy follow-up.** `for (const row of rows)` cũng có binding lexical mới mỗi lượt. Với `for (row of rows)` và `row` khai báo bên ngoài, các lần gán đổi cùng một binding. [ECMAScript, CreatePerIterationEnvironment](https://tc39.es/ecma262/multipage/ecmascript-language-statements-and-declarations.html#sec-createperiterationenvironment)

### Q: Điều gì xảy ra với this khi tách service.run bằng destructuring rồi gọi run()?
> type: practical | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Destructuring lấy giá trị hàm. Nếu method được định nghĩa trong ESM, gọi rời bằng `run()` sẽ cho `this` là `undefined`. Tôi sẽ gọi qua `service.run()` hoặc tạo callback giữ receiver cần dùng.

**Sâu:** So `service.run()` và `const { run } = service; run()`. Trường hợp đầu giữ property reference cho phép lấy receiver. Trường hợp sau tạo binding mới chứa giá trị hàm, rồi gọi qua binding đó. **Bẫy follow-up.** `other.run = service.run; other.run()` đưa `other` vào `this` nếu method là hàm thông thường chưa bind.

### Q: Vì sao arrow khai báo ngay trong object literal không lấy object đó làm this?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Object literal không tạo binding `this`. Arrow tra `this` ở môi trường lexical bao quanh. Nếu object nằm ngay ở cấp ESM, `this` nó đọc là `undefined` dù tôi gọi arrow qua property.

**Sâu:** Dùng `{ run() { return this.id; } }` nếu cần receiver của lời gọi. Nếu method `makeRun()` trả arrow đọc `this.id`, arrow đó dùng `this` của lần gọi `makeRun`. **Bẫy follow-up.** `obj.makeRun.call(other)` khiến arrow được tạo dùng `this` từ lượt method có receiver `other`.

### Q: Nếu adapter đã bind receiver và đối số đầu, gọi bind lần nữa có tác dụng gì?
> type: follow-up | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Lần bind sau tạo một hàm mới và có thể chèn thêm đối số. Receiver của hàm đích vẫn đến từ lần bind đầu. Nếu tôi chỉ muốn đổi receiver của một lần gọi, tôi sẽ dùng `call` hoặc `apply` trên hàm gốc.

**Sâu:** Với `f.bind(a, 1).bind(b, 2)(3)`, lớp ngoài gọi lớp trong với `b` và các đối số `2, 3`. Lớp trong dùng receiver `a` đã lưu và chuyển `1, 2, 3` tới `f`. **Bẫy follow-up.** Khác biệt giữa `call` và `apply` nằm ở cách truyền danh sách đối số. Cả hai nhận receiver cho lời gọi đó.

### Q: Khi new được gọi trên bound constructor, đối tượng nào nhận các phép ghi this?
> type: mechanism | difficulty: senior | priority: P1 | skills: javascript | project: -

**Ngắn:** Với constructor hàm thông thường, `new` khởi tạo instance mới. Đối số đã bind vẫn được chuyển tiếp, còn receiver bind sẵn bị bỏ qua. Tôi sẽ kiểm tra target thực sự dùng được với `new` trước.

**Sâu:** Bound function chỉ có `[[Construct]]` nếu target có. Đường construct ghép bound arguments với đối số lúc gọi và chuyển sang target. **Bẫy follow-up.** Nếu constructor hàm thông thường trả một object tường minh, object đó là kết quả của biểu thức `new` dù phép ghi `this` đã xảy ra trên instance được cấp ban đầu.

### Q: Vì sao method gọi rời có thể đọc được global this ở legacy script nhưng lỗi sau khi chuyển sang ESM?
> type: production | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Với lời gọi rời của hàm thông thường, giá trị `this` ban đầu là `undefined`. Hàm non-strict thay nó bằng global this. Hàm được định nghĩa trong ESM chạy strict và giữ `undefined`, nên đọc property trên đó ném lỗi.

**Sâu:** Chế độ của callee quyết định bước bind, kể cả khi caller và callee nằm ở hai file khác chế độ. Dùng receiver tường minh hoặc truyền dữ liệu mà hàm cần. **Bẫy follow-up.** `read.call(7)` đưa số `7` nguyên dạng vào hàm strict, còn hàm non-strict thông thường nhận object bọc số.

## cases

### Case: Các nút chọn dòng đều dùng index sau lần lặp cuối
> group: state | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Màn hình dựng trước một callback chọn dòng cho mỗi hàng. Callback chỉ chạy sau khi danh sách nút đã được tạo.

#### Symptom
Bấm vào dòng nào cũng không có mã hàng. Với hai dòng, cả hai callback đều đọc index `2`.

#### Root Cause
`var i` khai báo một binding cho cả lần gọi `makeActions`. Mỗi arrow đọc đúng binding đó lúc chạy. Khi vòng lặp kết thúc, `i` đã bằng `rows.length`.

#### Reproduction
Chạy từng block độc lập. Tạo hai action trước, sau đó gọi action cho từng dòng. Bản trước sửa trả `missing` hai lần.

#### Debugging
Đặt breakpoint trong callback. Quan sát `i` ở lần gọi action thứ nhất và thứ hai sau khi `makeActions` trả về. So với chỉ số hợp lệ của mảng.

#### Tools
Node.js hoặc DevTools, breakpoint trong callback và bảng Scope.

#### Solution
Dùng `let i` ngay trong phần khai báo ở đầu vòng `for`. Callback giữ binding của lượt lặp đã tạo ra nó.

#### Code Before
```js run
function makeActions(rows) {
  const actions = [];
  for (var i = 0; i < rows.length; i++) {
    actions.push(() => rows[i]?.id ?? "missing");
  }
  return actions;
}

const [first, second] = makeActions([{ id: "A7" }, { id: "B2" }]);
console.log(first(), second());
```
```output
missing missing
```

#### Code After
```js run
function makeActions(rows) {
  const actions = [];
  for (let i = 0; i < rows.length; i++) {
    actions.push(() => rows[i]?.id ?? "missing");
  }
  return actions;
}

const [first, second] = makeActions([{ id: "A7" }, { id: "B2" }]);
console.log(first(), second());
```
```output
A7 B2
```

#### Trade-off
Binding theo lượt sửa việc chọn sai index. Nếu danh sách còn có thể đổi thứ tự sau khi tạo callback, cần quyết định callback giữ index hiện tại hay giữ ID ổn định của dòng.

#### Prevention
Kiểm thử ít nhất hai action sau khi hoàn tất vòng lặp. Kiểm tra mã dòng nhận được ở từng action.

#### Interview Answer
Nếu bấm hai dòng đều ra cùng một kết quả, tôi sẽ xem index lúc callback chạy. Ở đây các callback cùng đọc một `var` đã tăng đến cuối. Đổi khai báo ở đầu vòng lặp sang `let` cho mỗi callback một binding đúng với lượt tạo nó.

### Case: Xuất mã hàng qua Array.map làm mất receiver của formatter
> group: reliability | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Tác vụ xuất danh sách đổi từ gọi formatter trực tiếp sang `Array.prototype.map` để xử lý nhiều mã hàng.

#### Symptom
Gọi `formatter.label("A7")` chạy được. Lần chạy cả danh sách ném `TypeError` khi method đọc `this.currency`.

#### Root Cause
Tham số đầu truyền cho `map` chỉ là giá trị hàm. `map` truyền `thisArg` khi gọi callback. Trong bản lỗi, đối số đó bị bỏ trống và method strict nhận `undefined`.

#### Reproduction
Chạy từng bản như file `.mjs` riêng. Giữ nguyên formatter và hai mã đầu vào. Bản trước sửa phải báo tên lỗi, bản sau sửa phải in cả hai nhãn.

#### Debugging
Dừng trong method `label` và xem `this`. So lúc gọi trực tiếp qua object với lúc `map` gọi callback.

#### Tools
Node debugger, breakpoint ở lần đọc `this.currency` và Call Stack để xác định đường gọi qua `map`.

#### Solution
Truyền `formatter` làm đối số thứ hai của `map` để nó dùng đúng receiver khi gọi callback. Giữ nguyên method và dữ liệu.

#### Code Before
```js run
const formatter = {
  currency: "USD",
  label(id) {
    return this.currency + " " + id;
  },
};
const ids = ["A7", "B2"];

try {
  console.log(ids.map(formatter.label).join(" | "));
} catch (error) {
  console.log(error.name);
}
```
```output
TypeError
```

#### Code After
```js run
const formatter = {
  currency: "USD",
  label(id) {
    return this.currency + " " + id;
  },
};
const ids = ["A7", "B2"];

try {
  console.log(ids.map(formatter.label, formatter).join(" | "));
} catch (error) {
  console.log(error.name);
}
```
```output
USD A7 | USD B2
```

#### Trade-off
`thisArg` ngắn gọn khi API có hỗ trợ. Nếu method cũng nhận đối số tùy chọn ở vị trí thứ hai, `map` sẽ truyền index vào đó. Wrapper `id => formatter.label(id)` hữu ích khi cần kiểm soát cả receiver lẫn đối số.

#### Prevention
Khi review một method được truyền dưới dạng callback, kiểm tra receiver và chữ ký mà API thực sự dùng. Test qua đường gọi danh sách.

#### Interview Answer
Gọi trực tiếp thì `formatter` là receiver. Truyền method cho `map` thì `map` quyết định cách gọi. Trong ví dụ này, tôi truyền `formatter` làm `thisArg` và chạy lại cả danh sách để kiểm format.

### Case: Nhãn tiền tệ giữ USD sau khi màn hình đã chọn JPY
> group: state | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: UI đăng ký một getter để hiển thị nhãn theo thiết lập hiện tại. Người dùng có thể đổi tiền tệ sau lúc đăng ký.

#### Symptom
Thiết lập đọc trực tiếp là `JPY`. Getter vẫn hiển thị `Currency USD`.

#### Root Cause
Getter đọc `initialLabel`, chuỗi đã tính trước lúc đổi tiền tệ. Muốn thấy giá trị mới, getter phải đọc `currency` khi được gọi.

#### Reproduction
Chạy từng block như một module riêng. Tạo getter, gán `JPY`, rồi gọi chính getter đó. So giá trị được chọn với nhãn hiển thị.

#### Debugging
Dừng ngay trong getter sau khi đổi thiết lập. Kiểm tra tên thực sự được đọc và vị trí phép ghép chuỗi trong bản trước sửa.

#### Tools
Node debugger với breakpoint trong getter. Có thể log song song thiết lập hiện tại và nhãn trả về.

#### Solution
Chuyển phép ghép chuỗi vào getter. Giữ nguyên thời điểm đổi cấu hình và danh tính getter.

#### Code Before
```js run
let currency = "USD";
const initialLabel = "Currency " + currency;
const getLabel = () => initialLabel;

currency = "JPY";
console.log(currency, getLabel());
```
```output
JPY Currency USD
```

#### Code After
```js run
let currency = "USD";
const getLabel = () => "Currency " + currency;

currency = "JPY";
console.log(currency, getLabel());
```
```output
JPY Currency JPY
```

#### Trade-off
Đọc lúc gọi giữ nhãn theo thiết lập hiện tại và tính lại chuỗi mỗi lần. Nếu nghiệp vụ cần ghi nhãn của thời điểm tạo giao dịch, snapshot như bản đầu phù hợp hơn.

#### Prevention
Ghi rõ hợp đồng getter cần cấu hình mới nhất hay snapshot. Test thay đổi nguồn sau khi đăng ký callback.

#### Interview Answer
Tôi sẽ đổi thiết lập rồi gọi lại chính getter cũ. Trong ví dụ này, nó đang giữ chuỗi đã tính, nên UI vẫn hiện USD. Vì hợp đồng là hiển thị thiết lập mới nhất, tôi đưa phép tính vào getter rồi kiểm lại sau khi chọn JPY.

### Case: Listener refresh vẫn chạy sau cleanup vì bind tạo hai callback
> group: reliability | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Một view đăng ký listener refresh trên một `EventTarget` sống lâu hơn view. Khi gỡ view, cleanup gọi `removeEventListener`.

#### Symptom
Một event refresh phát sau cleanup vẫn tăng số lần cập nhật của view từ `1` lên `2`.

#### Root Cause
Callback đăng ký là kết quả của một lần `bind`. Cleanup tạo callback khác bằng lần `bind` thứ hai. Cùng method và receiver nhưng hai function object có danh tính khác nhau, nên không khớp listener cần gỡ.

#### Reproduction
Chạy từng block trên Node.js 22, hoặc chạy trong browser có `EventTarget`. Phát một event trước cleanup và một event sau cleanup. Bản sau sửa vẫn chạy event đầu và bỏ event thứ hai.

#### Debugging
So callback đưa vào cleanup với callback đã lưu bằng `===`. Đặt breakpoint trong `refresh` và phát event lần hai để xác nhận listener cũ còn hoạt động.

#### Tools
Node.js 22, breakpoint trong listener và bộ đếm trong fixture dùng `EventTarget`. Ví dụ dùng chế độ capture mặc định của cả hai lệnh.

#### Solution
Truyền đúng biến `handler` đã dùng lúc đăng ký. Để gỡ listener, giữ đúng event type, callback và giá trị capture. [DOM Standard, removeEventListener](https://dom.spec.whatwg.org/#dom-eventtarget-removeeventlistener), [Node.js, EventTarget](https://nodejs.org/docs/latest-v22.x/api/events.html#eventtargetremoveeventlistenertype-listener-options)

#### Code Before
```js run
const bus = new EventTarget();
const view = {
  updates: 0,
  refresh() {
    this.updates++;
  },
};
const handler = view.refresh.bind(view);

bus.addEventListener("refresh", handler);
bus.dispatchEvent(new Event("refresh"));
console.log("before cleanup:", view.updates);
bus.removeEventListener("refresh", view.refresh.bind(view));
bus.dispatchEvent(new Event("refresh"));
console.log("after cleanup:", view.updates);
```
```output
before cleanup: 1
after cleanup: 2
```

#### Code After
```js run
const bus = new EventTarget();
const view = {
  updates: 0,
  refresh() {
    this.updates++;
  },
};
const handler = view.refresh.bind(view);

bus.addEventListener("refresh", handler);
bus.dispatchEvent(new Event("refresh"));
console.log("before cleanup:", view.updates);
bus.removeEventListener("refresh", handler);
bus.dispatchEvent(new Event("refresh"));
console.log("after cleanup:", view.updates);
```
```output
before cleanup: 1
after cleanup: 1
```

#### Trade-off
Cần giữ reference của handler suốt thời gian đăng ký. Nếu nhiều caller cần cleanup, hàm đăng ký có thể trả một hàm `dispose` giữ reference đó để caller chỉ cần gọi khi gỡ view.

#### Prevention
Kiểm thử cả hai event trước và sau cleanup. Với nhiều lần mount và unmount, kiểm tra event chỉ gọi đúng listener còn hoạt động.

#### Interview Answer
Tôi sẽ so hai callback bằng `===`. Hai lần bind tạo hai hàm khác nhau, nên cleanup không gỡ được listener cũ. Tôi lưu một bound callback để dùng ở cả hai chỗ rồi phát sự kiện sau cleanup để kiểm tra.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| JavaScript | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc phong cách JavaScript/TypeScript. | Có minh chứng dự án | Dẫn chứng khi nói về viết rule. Kiến thức bổ trợ phỏng vấn về kiểm tra scope, receiver và danh tính callback trong review. |

## english

### EN: What is a closure?

**VI:** Closure là gì?

**Answer:** A closure is a function together with the scope where it was created. It can use variables from that scope even after the outer function returns. For example, a discount function can keep using the rate it was given.

**Answer VI:** Closure là một hàm đi cùng scope nơi nó được tạo. Hàm có thể dùng các biến từ scope đó kể cả khi hàm bên ngoài đã trả về. Ví dụ, hàm tính giảm giá có thể tiếp tục dùng mức giảm đã nhận.

**Vocabulary:** closure /ˈkloʊʒɚ/ bao đóng, rate /reɪt/ tỷ lệ

**Grammar:** `Even after + mệnh đề` nhấn mạnh hành vi vẫn tiếp diễn sau một sự kiện.

### EN: How is this decided in JavaScript?

**VI:** `this` trong JavaScript được xác định thế nào?

**Answer:** For a regular function, `this` depends on how you call it. In `cart.total()`, `this` is `cart`. An arrow function uses `this` from its outer scope.

**Answer VI:** Với hàm thông thường, `this` phụ thuộc vào cách bạn gọi hàm. Trong `cart.total()`, `this` là `cart`. Arrow function dùng `this` từ scope bao quanh.

**Vocabulary:** depend on /dɪˈpɛnd ɑn/ phụ thuộc vào, outer /ˈaʊtɚ/ bên ngoài

**Grammar:** `How + chủ ngữ + động từ` trong `how you call it` diễn tả cách gọi hàm.

### EN: Why does a label callback read the prefix from its factory?

**VI:** Vì sao callback tạo nhãn đọc prefix từ factory?

**Answer:** The factory creates the callback. The callback can read the factory's binding, even when another function calls it later.

**Answer VI:** Factory tạo callback. Callback có thể đọc binding của factory kể cả khi sau đó được một hàm khác gọi.

**Vocabulary:** factory /ˈfæktəri/ hàm tạo, prefix /ˈpriˌfɪks/ tiền tố

**Grammar:** `'s` trong `the factory's binding` chỉ binding của factory.

### EN: Do two calls to a counter factory share the same count?

**VI:** Hai lần gọi factory tạo bộ đếm có chia sẻ cùng một biến đếm không?

**Answer:** Each call creates its own count. Two callbacks from the same call can read and update that count.

**Answer VI:** Mỗi lượt gọi tạo biến đếm riêng. Hai callback từ cùng một lượt có thể đọc và cập nhật biến đếm đó.

**Vocabulary:** counter /ˈkaʊntɚ/ bộ đếm, update /ʌpˈdeɪt/ cập nhật

**Grammar:** `Each + danh từ số ít` dùng với động từ số ít, như `each call creates`.

### EN: What does this mean inside an arrow returned by a method?

**VI:** `this` trong arrow do một method trả về có nghĩa gì?

**Answer:** The arrow uses the `this` binding from the method call that created it. Calling the arrow later with another object does not change that binding.

**Answer VI:** Arrow dùng binding `this` của lần gọi method đã tạo ra nó. Gọi arrow về sau qua một object khác vẫn giữ binding đó.

**Vocabulary:** arrow /ˈæroʊ/ hàm mũi tên, method /ˈmɛθəd/ phương thức

**Grammar:** `That created it` bổ nghĩa cho `the method call`.

### EN: How would you fix a detached formatter in Array.map?

**VI:** Bạn sẽ sửa formatter bị tách khỏi receiver trong `Array.map` như thế nào?

**Answer:** I would pass the formatter object as the second argument to `map`. Then `map` can use that object as `this` when it calls the method.

**Answer VI:** Tôi sẽ truyền object formatter làm đối số thứ hai của `map`. Khi gọi method, `map` có thể dùng object đó làm `this`.

**Vocabulary:** detached /dɪˈtætʃt/ bị tách ra, argument /ˈɑrɡjəmənt/ đối số

**Grammar:** `As + danh từ` trong `as the second argument` diễn tả vai trò của object.

### EN: Why should cleanup reuse the listener function from registration?

**VI:** Vì sao bước cleanup cần dùng lại listener lúc đăng ký?

**Answer:** The event target needs the same listener function to remove it. Each call to `bind` creates a new function, so I would save the first one and reuse it.

**Answer VI:** Event target cần đúng hàm listener để gỡ. Mỗi lần gọi `bind` tạo hàm mới, nên tôi sẽ lưu hàm đầu tiên và dùng lại nó.

**Vocabulary:** listener /ˈlɪsənɚ/ hàm lắng nghe, remove /rɪˈmuv/ gỡ bỏ

**Grammar:** `To remove it` là cụm chỉ mục đích.

## quick-review

### Key concepts

- Scope xác định phạm vi tên. Scope chain đi từ Environment Record hiện tại ra ngoài theo `[[OuterEnv]]`.
- Closure giữ đường truy cập tới binding lúc tạo. Đọc một giá trị dẫn xuất đã tính trước cho kết quả khác với tính lại từ binding lúc gọi.

### Mechanisms

- Ordinary function tạo môi trường lời gọi nối với `[[Environment]]` của nó.
- Gọi `obj.method()` lấy receiver từ property reference. Gọi hàm qua biến cục bộ làm mất reference đó.
- Arrow tìm binding `this` trong môi trường lexical. `new` trên bound constructor chuyển đối số đã bind và bỏ qua receiver đã bind.

### Common mistakes

- Tìm biến theo caller trên stack, hoặc nghĩ property cùng tên được đưa vào scope của method.
- Khai báo `let i` bên ngoài rồi kỳ vọng mỗi lượt `for` tự có binding mới.
- Gọi `bind` lần nữa khi gỡ listener và vô tình tạo callback có danh tính khác.

### Production solutions

- Kiểm tra hai factory instance xen kẽ để phát hiện trạng thái bị chia sẻ.
- Với callback, kiểm chữ ký và receiver ở nơi API gọi. Lưu function object nếu cần cleanup.
- Với dữ liệu có thể đổi, xác nhận hợp đồng về thời điểm đọc. Test cập nhật nguồn sau khi tạo callback.

### Interview keywords

- `[[OuterEnv]]`, `[[Environment]]`, shadowing, live binding, receiver, lexical `this`, function identity.

### Câu hỏi đào sâu

- Nếu callback giữ một object đã đổi property, kết quả mới đến từ binding được gán lại hay từ property thay đổi trên cùng object?
- Nếu caller gọi module strict từ một classic script non-strict, callee nhận receiver nào khi gọi rời và vì sao?
