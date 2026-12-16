Thêm một dấu `...` đã đủ để một bản nháp sửa dữ liệu độc lập chưa? Vì sao instance gọi được method dù phép kiểm property riêng trả `false`? Bài này giúp bạn theo đúng danh tính object, đường tra property và hợp đồng copy khi chuyển dữ liệu giữa UI, API và worker.

## objectives

- Dự đoán được kết quả khi gán lại tham số object, sửa property và so danh tính bằng `===`.
- Vẽ được prototype chain và xác định owner của một property hoặc method kế thừa.
- Phân biệt được `Constructor.prototype`, `[[Prototype]]` của instance và tác dụng của `extends`.
- Chọn được cách copy khi cần giữ nhánh dùng chung, kiểu dữ liệu đặc biệt hoặc quan hệ vòng.
- Tái hiện được lỗi mutation qua alias và lỗi mất phương thức sau structured clone.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| reference | /ˈrɛfərəns/ | tham chiếu | Cách nói về việc nhiều nơi có thể giữ cùng một object |
| identity | /aɪˈdɛntəti/ | danh tính | Căn cứ để so hai giá trị object bằng `===` |
| alias | /ˈeɪliəs/ | tên cùng trỏ | Binding hoặc property giữ cùng object với một đường truy cập khác |
| prototype | /ˈproʊtəˌtaɪp/ | đối tượng nguyên mẫu | Object tiếp theo khi tra property chưa thấy trên object hiện tại |
| inheritance | /ɪnˈhɛrətəns/ | kế thừa | Tra property từ prototype và dùng lại hành vi qua chuỗi |
| own property | /oʊn ˈprɑpɚti/ | thuộc tính riêng | Property được định nghĩa trực tiếp trên object được xét |
| descriptor | /dɪˈskrɪptɚ/ | mô tả thuộc tính | Thuộc tính như enumerable, writable hoặc cặp getter và setter |
| shallow copy | /ˈʃæloʊ ˈkɑpi/ | sao chép nông | Tạo lớp ngoài mới và dùng lại các giá trị object ở sâu hơn |
| deep copy | /dip ˈkɑpi/ | sao chép sâu | Dựng lại dữ liệu lồng theo hợp đồng copy đã chọn |
| transferable | /trænsˈfɝəbəl/ | có thể chuyển giao | Tài nguyên có thể chuyển quyền sử dụng, ví dụ `ArrayBuffer` |
| detach | /dɪˈtætʃ/ | tách tài nguyên | Làm `ArrayBuffer` nguồn mất vùng byte truy cập được sau transfer |

## fundamentals

### WHAT: Object có danh tính, còn property có nơi định nghĩa

Gán `const b = a` khi `a` chứa object làm `b` giữ cùng giá trị object. Khi gọi `fn(a)`, tham số nhận giá trị object đó. Gán lại tham số chỉ đổi binding cục bộ. Ghi property qua tham số có thể đổi object mà caller cũng đang dùng. ECMAScript dùng `Reference Record` để mô tả các thao tác như đọc và ghi tên hoặc property. Khi giải thích «hai biến giữ cùng object», từ reference chỉ quan hệ chia sẻ danh tính.

Object thông thường có `[[Prototype]]` trỏ đến một object khác hoặc `null`. Tra property bắt đầu ở object nhận, sau đó đi dọc prototype chain tới khi thấy descriptor hoặc tới cuối. `Object.hasOwn(obj, key)` chỉ kiểm property trực tiếp, còn `key in obj` xét cả chuỗi. Với getter kế thừa, `this` thường vẫn là receiver ban đầu của phép đọc. Xem bài 1.2 để phân tích `this` khi gọi một method.

### WHY: Copy sai có thể làm hỏng cả dữ liệu lẫn hành vi

Copy lớp ngoài cho hai object có danh tính khác nhau. Nếu cả hai cùng giữ một object lồng, thao tác ghi trong bản nháp vẫn sửa dữ liệu gốc. Copy sâu mù quáng có rủi ro khác. Dữ liệu có thể chứa instance, accessor hoặc tài nguyên cần dùng ở hai nơi. Trước khi chọn API, xác định cần giữ dữ liệu, hành vi và quyền sở hữu nào.

### HOW: Xác định cạnh dùng chung trước khi copy

Vẽ một node cho mỗi object. Đánh dấu đường sẽ sửa. Nếu chỉ cập nhật một nhánh trong state, copy mỗi lớp dọc đường đó, rồi dùng lại các nhánh giữ nguyên. Nếu cần snapshot độc lập của đồ thị dữ liệu, `structuredClone` hỗ trợ vòng, quan hệ chia sẻ trong đồ thị, `Date`, `Map`, `Set` và nhiều kiểu nhị phân. Khi host cho phép clone `SharedArrayBuffer`, hai object buffer vẫn chia sẻ cùng vùng byte. Với instance của class thường, thuật toán đọc các property riêng enumerable có key chuỗi. Một giá trị đọc được mà không clone được làm cả phép clone báo lỗi. Prototype tùy chỉnh, private fields và descriptor gốc không được dựng lại. Getter enumerable được đọc để lấy giá trị và kết quả thành data property. [HTML, StructuredSerializeInternal](https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializeinternal), [HTML, StructuredDeserialize](https://html.spec.whatwg.org/multipage/structured-data.html#structureddeserialize)

### Khi nào dùng, khi nào không

- Dùng `extends` khi subtype thực sự giữ hợp đồng hành vi của base class. Nếu chỉ muốn dùng chung một phép tính hoặc thay chính sách theo cấu hình, truyền dependency hoặc dùng composition.
- Dùng spread cho record đơn giản hoặc copy theo đường cập nhật. Với chuỗi object miền nghiệp vụ có phương thức, viết phép chuyển DTO và khôi phục qua constructor hay factory có kiểm dữ liệu.
- Dùng structured clone cho tập kiểu được host hỗ trợ. Function, `Proxy`, `WeakMap` và nhiều host object như DOM node có thể gây `DataCloneError`. Trong một đồ thị record, symbol-keyed properties bị bỏ qua và symbol làm giá trị sẽ báo lỗi.

### Hiểu lầm thường gặp

- `const` giữ binding khỏi bị gán lại. Object trong binding vẫn có thể đổi property.
- Property `C.prototype` của constructor và `Object.getPrototypeOf(C)` là hai quan hệ khác nhau. Với `class Child extends Parent`, constructor `Child` kế thừa static qua `Parent`, còn `Child.prototype` nối tới `Parent.prototype`.
- Chuyển `ArrayBuffer` bằng tùy chọn `transfer` làm buffer nguồn bị detach. Chỉ đưa tài nguyên vào danh sách transfer nếu phía gửi đã xong việc với nó. [HTML, StructuredSerializeWithTransfer](https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializewithtransfer)

## internals

Xét `const cfg = Object.create({ get label() { return this.code; } }); cfg.code = "JP";`. Phép đọc `cfg.label` đi qua các bước dưới đây, với ordinary object và không có `Proxy`.

| Bước | Cơ chế đặc tả | Kết quả quan sát |
|---|---|---|
| 1. Đọc từ instance | `[[Get]]` bắt đầu với key `label`, receiver là `cfg` | Property riêng `code` chưa liên quan tới phép tra `label` |
| 2. Kiểm property riêng | `[[GetOwnProperty]]` không tìm thấy descriptor | `Object.hasOwn(cfg, "label")` là `false` |
| 3. Lên prototype | `[[GetPrototypeOf]]` trả object cha, tiếp tục `[[Get]]` với receiver cũ | `"label" in cfg` là `true` |
| 4. Thấy descriptor | Descriptor là accessor có getter | Gọi getter với receiver `cfg` |
| 5. Chạy thân getter | `this.code` tra lại từ `cfg` | Kết quả là `JP` |

Ordinary property assignment cũng xét descriptor. Một inherited setter có thể nhận phép gán với receiver là object con. Nếu kế thừa data property writable, phép gán trên object con thông thường tạo hoặc cập nhật property riêng trên con. Khi descriptor cấm ghi hoặc accessor thiếu setter, phép gán có thể thất bại và ném `TypeError` ở strict mode. Class syntax cung cấp thêm các quy tắc như `super` và private fields. Các method instance thông thường nằm trên `C.prototype`. Với `new C()` cho constructor thông thường, prototype được chọn qua `newTarget.prototype` nếu là object. [ECMAScript, OrdinaryGet](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ordinaryget), [ECMAScript, OrdinarySetWithOwnDescriptor](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ordinarysetwithowndescriptor), [ECMAScript, GetPrototypeFromConstructor](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-getprototypefromconstructor)

Với structured clone, mô hình là bảng ánh xạ node nguồn sang bản ghi và bảng node đích khi dựng lại. Gặp một node đã xử lý thì dùng lại bản ghi cũ. Vì vậy vòng `a.self = a` thành vòng trên bản sao và hai cạnh dẫn cùng một object nguồn dẫn tới cùng một object đích. Với `Map`, cả key và value được xử lý theo đồ thị. Object key cũ từ phía nguồn không tra được mục của `Map` đã clone bằng chính danh tính cũ.

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ object và mũi tên đủ để suy luận alias và prototype. Đặc tả mô tả hành vi tra qua internal methods, không ấn định layout của object. V8 có thể dùng hidden class và tối ưu điểm đọc property. Thay prototype trong đường chạy nóng có thể buộc engine bỏ giả định tối ưu, nên cần đo ở runtime mục tiêu. Structured clone là thuật toán của host mô tả trong HTML, Node.js 22 cũng cung cấp API này. [V8, Fast properties](https://v8.dev/blog/fast-properties), [Node.js 22, `structuredClone`](https://nodejs.org/docs/latest-v22.x/api/globals.html#structuredclonevalue-options)

## workflow

```graph
title: Bản nháp copy lớp ngoài nhưng còn chung bộ lọc
row: saved[Thiết lập đã lưu] | draft[Bản nháp]
row: filter[Object bộ lọc]
saved -> filter: filters
draft -> filter: filters
```

Đọc cạnh từ từng object ngoài xuống `filters`. Hai cạnh gặp một node nên ghi `draft.filters.region` cũng làm lần đọc từ `saved` thấy giá trị mới. Sau bản sửa, vẽ riêng hai node `filters`. Ở nhánh khác không sửa, dùng chung danh tính vẫn hợp lệ nếu không nơi nào mutate.

Trong simulator `copy-lab`, thử sửa property lồng sau copy nông, rồi chọn `structuredClone(src)`. Thử với checkbox function đang bật để thấy lỗi, sau đó bỏ chọn để clone và sửa property lồng. Trước mỗi lần sửa, đoán cặp nào có `===` là `true` ở lớp ngoài và ở lớp trong. Dùng ví dụ 3 để thử thêm vòng và object key trong `Map`.

## code

### Ví dụ 1: Gán lại tham số sau khi sửa object

Theo dõi danh tính của object mà caller đang giữ và object thay thế trong hàm.

```js run
const item = { count: 1 };
const alias = item;

function update(value) {
  value.count++;
  value = { count: 99 };
  return value;
}

const replacement = update(item);
console.log(alias === item, item.count);
console.log(replacement === item, replacement.count);
```
```output
true 2
false 99
```

`value` nhận object caller đang có. Phép tăng thay property của object chung. Dòng gán sau chuyển binding `value` sang object mới và trả nó. Hai binding ở caller vẫn cùng thấy `count = 2`.

**Lỗi thường gặp** Diễn giải rằng gán lại tham số có thể làm biến `item` của caller trỏ tới object mới.

**Ứng dụng production** Khi helper cần tạo bản cập nhật, trả object mới và kiểm tra riêng việc đầu vào có bị mutate trước khi trả hay không.

### Ví dụ 2: Kế thừa ở cả constructor và instance

Một bộ dựng nhãn khai báo hành vi dùng chung ở class cha. Class con thêm tiền tố qua getter kế thừa.

```js run
class Label {
  static category() { return "label"; }
  get text() { return this.prefix + "-7"; }
}
class RegionLabel extends Label {
  prefix = "APAC";
}

const label = new RegionLabel();
console.log(Object.getPrototypeOf(label) === RegionLabel.prototype);
console.log(Object.getPrototypeOf(RegionLabel.prototype) === Label.prototype);
console.log(Object.getPrototypeOf(RegionLabel) === Label);
console.log(Object.hasOwn(label, "text"), "text" in label, label.text);
console.log(RegionLabel.category());
```
```output
true
true
true
false true APAC-7
label
```

Phép đọc `text` tìm getter trên `Label.prototype` và chạy với `this = label`. `prefix` được tạo riêng trên instance. Lời gọi static `category` dùng đường tra của constructor `RegionLabel` tới `Label`.

**Lỗi thường gặp** Tìm method static trên instance hoặc dùng `hasOwn` để kết luận method kế thừa không gọi được.

**Ứng dụng production** Khi debug object từ adapter, kiểm receiver và prototype riêng. Một field trùng tên có thể che implementation trên prototype.

### Ví dụ 3: Clone giữ quan hệ trong đồ thị và đọc getter

Snapshot có vòng, một object key và một giá trị dẫn xuất cần đóng băng tại thời điểm copy.

```js run
const key = { id: 7 };
const source = {
  key,
  index: new Map([[key, new Date("2024-01-01T00:00:00Z")]]),
  get label() { return "row-" + this.key.id; },
};
source.self = source;

const snapshot = structuredClone(source);
snapshot.key.id = 8;
console.log(snapshot.self === snapshot, snapshot.key === key);
console.log(snapshot.index.has(key), snapshot.index.get(snapshot.key).getUTCFullYear());
console.log(snapshot.label, Object.getOwnPropertyDescriptor(snapshot, "label").get);
```
```output
true false
false 2024
row-7 undefined
```

Bản sao có vòng riêng. Key trong `Map` trỏ đúng `snapshot.key` nhờ thuật toán giữ quan hệ đồ thị. Getter nguồn chạy trong lúc lấy dữ liệu nên nhãn snapshot giữ `row-7` sau khi ID trên bản sao đổi thành `8`.

**Lỗi thường gặp** Dùng key nguồn để truy vấn `Map` đã copy hoặc kỳ vọng getter vẫn được gọi sau mỗi lần đổi ID.

**Ứng dụng production** Khi snapshot chứa index theo object key, chuyển cả index và key trong cùng một đồ thị hoặc đổi key sang ID nghiệp vụ ổn định.

## comparison

| Cách copy | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Spread và copy theo nhánh | Giữ danh tính nhánh không đổi, chi phí theo nhánh được copy | Người viết phải copy đủ các lớp có mutation, mất descriptor gốc | Cập nhật một phần state dạng record |
| `Object.assign(target, source)` | Gộp property riêng enumerable vào target có sẵn | Mutate target, đọc getter nguồn và có thể gọi setter target | API chủ ý cập nhật target đã tạo |
| `structuredClone(value)` | Giữ vòng và quan hệ chia sẻ, hỗ trợ `Date`, `Map`, typed array | Đi qua đồ thị dữ liệu, giới hạn kiểu và hành vi của class | Snapshot dữ liệu thuần, giao tiếp với worker |
| Vòng JSON | Hợp hợp đồng wire chỉ gồm kiểu JSON | Mất hoặc đổi một số giá trị, lỗi với vòng và BigInt theo mặc định | Kiểm phép serialize qua ranh giới JSON thực tế |
| DTO và factory | Nêu field nào cần mang theo và tái lập invariant | Cần code chuyển đổi và tương thích schema | Object miền nghiệp vụ có phương thức hoặc private state |

## questions

### Q: JavaScript truyền object theo giá trị hay tham chiếu?
> type: fundamental | difficulty: junior | priority: P1 | skills: javascript | project: -

**Ngắn:** Hàm nhận giá trị object và cùng dùng object đó với caller. Sửa một property có thể thấy được từ caller. Nếu tôi gán object khác cho tham số, chỉ biến tham số đổi.

**Sâu:** Hai binding độc lập có thể chứa cùng giá trị object. Với `a === b`, hai object khác nhau vẫn cho `false` dù field giống nhau. **Bẫy follow-up.** `const a` khóa phép gán lại tên `a`, còn `a.child` vẫn có thể được thay hoặc mutate nếu property cho phép.

### Q: Prototype trong JavaScript là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: javascript | project: -

**Ngắn:** Tôi hình dung prototype là object kế tiếp trong đường tra property. Nếu instance chưa có property đó, JavaScript tìm trên prototype rồi tìm tiếp lên trên cho tới khi thấy hoặc đến cuối chuỗi.

**Sâu:** `Object.getPrototypeOf(obj)` cho prototype trực tiếp. `Object.create(null)` tạo object có chuỗi dừng ngay sau bản thân. **Bẫy follow-up.** Property riêng có giá trị `undefined` vẫn chặn việc tra tiếp lên prototype. Kiểm owner bằng `Object.hasOwn`.

### Q: Prototype inheritance hoạt động thế nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Instance tìm method qua prototype của nó. Nhiều instance có thể gọi cùng function object trên prototype, còn mỗi lần `instance.method()` truyền receiver riêng cho method đó.

**Sâu:** `extends` thiết lập hai chuỗi, constructor cho static lookup và prototype của instance cho lookup method. Class có thêm semantics riêng như private fields. **Bẫy follow-up.** Thay toàn bộ `Ctor.prototype` của constructor function có thể ảnh hưởng instance tạo sau, còn instance cũ giữ liên kết cũ.

### Q: Shallow copy và deep copy khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: javascript | project: -

**Ngắn:** Shallow copy tạo lớp ngoài mới và giữ object lồng chung với nguồn. Deep copy dựng lại dữ liệu ở sâu hơn theo hợp đồng mình chọn. Tôi sẽ hỏi có cần giữ vòng, `Date` hay instance hay không trước khi chọn công cụ.

**Sâu:** Với nguồn có hai property cùng trỏ một node, `structuredClone` tạo một node đích dùng chung cho hai property đó. Copy hai nhánh hoàn toàn độc lập có thể đổi quan hệ của đồ thị. **Bẫy follow-up.** Deep copy dữ liệu không tự tái tạo phương thức trên prototype người dùng định nghĩa.

### Q: Object spread khác `Object.assign` ở đâu?
> type: practical | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Cả hai lấy property riêng enumerable của nguồn và đọc giá trị ở đó. Spread đặt data property lên object literal mới. `Object.assign` ghi vào target bằng phép set, nên có thể kích hoạt setter trên target.

**Sâu:** Cả hai xét cả symbol key enumerable và đều có thể gọi getter nguồn. `Object.assign` có thể sửa xong vài property rồi ném nếu gặp property mục tiêu không ghi được. **Bẫy follow-up.** Cả hai đều giữ cùng object lồng với nguồn. [ECMAScript, `Object.assign`](https://tc39.es/ecma262/multipage/fundamental-objects.html#sec-object.assign), [ECMAScript, CopyDataProperties](https://tc39.es/ecma262/multipage/abstract-operations.html#sec-copydataproperties)

### Q: `structuredClone` có copy được mọi object không?
> type: mechanism | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Tôi dùng nó cho kiểu dữ liệu mà thuật toán hỗ trợ, như record, vòng tham chiếu, `Map` hay `Date`. Một function trong dữ liệu có thể làm clone lỗi. Với class tự định nghĩa, tôi phải tái tạo hành vi riêng nếu cần dùng method.

**Sâu:** Thuật toán tuần tự hóa và dựng lại theo kiểu được hỗ trợ. Với record thông thường, nó đọc property riêng enumerable có key chuỗi, không giữ descriptor hoặc prototype tùy chỉnh. **Bẫy follow-up.** Một getter có thể có side effect lúc clone lấy giá trị, dù class method trên prototype chỉ bị bỏ qua.

### Q: Khi nào `instanceof` trả false dù object được tạo bằng class cùng tên?
> type: follow-up | difficulty: senior | priority: P1 | skills: javascript | project: -

**Ngắn:** Với class thông thường, `instanceof` tìm đúng object `prototype` của class trong chuỗi prototype của giá trị. Hai class cùng tên ở hai realm hoặc hai bản module có thể có prototype khác danh tính.

**Sâu:** `Symbol.hasInstance` có thể tùy chỉnh phép kiểm. Với hàm tạo bằng `bind`, thuật toán mặc định chuyển phép kiểm sang hàm gốc. **Bẫy follow-up.** Một object được tạo bằng `Object.create(C.prototype)` có thể qua `instanceof C` dù constructor chưa chạy. Với mảng qua realm, dùng `Array.isArray`. [ECMAScript, OrdinaryHasInstance](https://tc39.es/ecma262/multipage/abstract-operations.html#sec-ordinaryhasinstance)

### Q: Vì sao sửa một ô mà UI lại bỏ qua nhánh đã đổi?
> type: production | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Nếu UI so danh tính `row`, tôi sẽ kiểm xem code có mutate hàng cũ rồi chỉ copy mảng ngoài không. Khi đó `row` vẫn là cùng object. Tôi sẽ tạo hàng mới cho đúng dòng đã sửa và giữ danh tính các dòng khác.

**Sâu:** Copy theo đường cập nhật giúp tầng dùng identity nhìn thấy đúng vị trí thay đổi, với điều kiện trạng thái trước đó còn nguyên. Với nhánh thay đổi, so `prev.rows[i] === next.rows[i]` để xác nhận. **Bẫy follow-up.** Tạo hàng mới sau khi mutate hàng cũ vẫn làm hỏng snapshot trước. Phân tích cơ chế render cụ thể ở bài 2.1.

### Q: Khi nào nên copy buffer, khi nào nên transfer?
> type: practical | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Tôi copy khi bên gửi và bên nhận cùng cần đọc byte sau khi gửi. Tôi transfer khi bên gửi đã xong với buffer và có thể chuyển quyền sử dụng cho bên nhận. Sau transfer, buffer cũ bị detach.

**Sâu:** Với `ArrayBuffer`, transfer chuyển quyền truy cập byte và có thể dùng lại vùng nhớ, tùy cách host chuyển tài nguyên. Các view còn giữ buffer nguồn cũng chịu ảnh hưởng detach. **Bẫy follow-up.** Với typed array, resource chuyển là `view.buffer`. Các view cùng vùng nhớ cần được xét cùng nhau.

### Q: Khi nào bạn chọn composition thay cho extends?
> type: production | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** Nếu tôi chỉ cần dùng lại cách format, tôi sẽ truyền formatter vào thay vì tạo một dòng class con. Tôi dùng `extends` khi class con thực sự giữ hợp đồng của class cha và caller có thể dùng chúng thay cho nhau.

**Sâu:** Composition để việc thay hành vi phụ thuộc một tham số hoặc property rõ ràng và dễ thử riêng. Kế thừa phù hợp nếu lifecycle, invariant và các điểm mở rộng của base được định nghĩa rõ. **Bẫy follow-up.** Khi truyền method làm collaborator, vẫn phải kiểm receiver lúc gọi, xem bài 1.2.

## cases

### Case: Hủy hộp thoại bộ lọc vẫn đổi thiết lập đã lưu
> group: state | tech: javascript | priority: P1 | project: -

#### Scenario
Case minh họa: Hộp thoại mở bản nháp của trang báo cáo. Người dùng có thể chỉnh region rồi bấm hủy.

#### Symptom
Trang đọc thiết lập đã lưu và thấy `EU` ngay sau khi hủy, dù ban đầu là `APAC`.

#### Root Cause
Spread chỉ copy record lớp ngoài. `draft.filters` và `saved.filters` cùng giữ một object.

#### Reproduction
Chạy từng block như file `.mjs`. Sửa region bản nháp rồi mô phỏng hủy bằng cách chỉ đọc lại `saved`.

#### Debugging
So `draft === saved` và `draft.filters === saved.filters` trước phép ghi. Đặt breakpoint tại lần đổi `region`.

#### Tools
Node.js để kiểm identity bằng `===` và breakpoint tại điểm sửa.

#### Solution
Tạo `filters` mới khi mở draft vì đó là nhánh hộp thoại được phép sửa.

#### Code Before
```js run
const saved = { filters: { region: "APAC" }, layout: { columns: 2 } };
const draft = { ...saved };
draft.filters.region = "EU";
console.log(draft.filters.region, saved.filters.region);
console.log(draft.layout === saved.layout);
```
```output
EU EU
true
```

#### Code After
```js run
const saved = { filters: { region: "APAC" }, layout: { columns: 2 } };
const draft = { ...saved, filters: { ...saved.filters } };
draft.filters.region = "EU";
console.log(draft.filters.region, saved.filters.region);
console.log(draft.layout === saved.layout);
```
```output
EU APAC
true
```

#### Trade-off
Bản sửa vừa đủ cho schema hiện tại. Nếu hộp thoại được phép sửa thêm object lồng, phải copy đủ đường ghi hoặc thiết kế draft có biên rõ hơn.

#### Prevention
Kiểm đường hủy trước đường lưu, gồm cả dữ liệu gốc và danh tính của nhánh mà UI có quyền sửa.

#### Interview Answer
Tôi sẽ so danh tính ở đúng nhánh `filters`. Hai object ngoài khác nhau nhưng vẫn giữ cùng bộ lọc. Copy thêm nhánh mà hộp thoại sửa giúp đóng bản nháp mà dữ liệu lưu vẫn giữ nguyên.

### Case: Xuất danh sách lấy nhầm cột kế thừa từ template
> group: data-consistency | tech: javascript | priority: P1 | project: -

#### Scenario
Case minh họa: Cấu hình export kế thừa các mặc định từ template. Chỉ tùy chọn do người dùng ghi riêng mới được gửi đi.

#### Symptom
Dữ liệu xuất có thêm `internalNote` dù cấu hình riêng chỉ có `sku`.

#### Root Cause
`for...in` duyệt cả enumerable string key kế thừa. `internalNote` là property của object template trên prototype chain.

#### Reproduction
Chạy hai bản độc lập. Tạo một template có `internalNote`, thêm `sku` vào object con rồi in danh sách key đã sắp xếp.

#### Debugging
So `"internalNote" in options` với `Object.hasOwn(options, "internalNote")`. Xem prototype để xác định owner.

#### Tools
Object inspector, `Object.getPrototypeOf` và kiểm danh sách kết quả bằng Node.js.

#### Solution
Duyệt `Object.keys(options)` để chỉ dùng enumerable string key riêng, đúng với hợp đồng export.

#### Code Before
```js run
const options = Object.create({ internalNote: true });
options.sku = true;

const fields = [];
for (const key in options) {
  if (options[key]) fields.push(key);
}
console.log(fields.sort().join(","));
```
```output
internalNote,sku
```

#### Code After
```js run
const options = Object.create({ internalNote: true });
options.sku = true;

const fields = [];
for (const key of Object.keys(options)) {
  if (options[key]) fields.push(key);
}
console.log(fields.sort().join(","));
```
```output
sku
```

#### Trade-off
Phép duyệt riêng bỏ luôn default kế thừa. Nếu export phải chứa cả default đã chọn, tính danh sách hiệu lực từ một tập field được hỗ trợ theo hợp đồng.

#### Prevention
Tạo fixture có property kế thừa enumerable và property riêng để test phân biệt hai trường hợp.

#### Interview Answer
Tôi sẽ kiểm field thừa thuộc object nào. `for...in` đi qua cả key kế thừa có thể liệt kê. Vì màn hình chỉ xuất tùy chọn đã lưu riêng, tôi dùng `Object.keys` và test với một template có default.

### Case: Khôi phục dòng hóa đơn từ snapshot làm mất method tính tổng
> group: reliability | tech: javascript | priority: P1 | project: -

#### Scenario
Case minh họa: Undo lưu dữ liệu dòng hóa đơn. Khi khôi phục, UI cần dùng tiếp method tính tổng của class.

#### Symptom
`quantity` và `unitPrice` vẫn có dữ liệu. Gọi `restored.total()` ném `TypeError`.

#### Root Cause
`structuredClone` tạo record dữ liệu cho instance, còn method của class nằm trên prototype tùy chỉnh. Gán record vào biến `restored` chưa tái lập instance.

#### Reproduction
Chạy mỗi block trên Node.js. Tạo một `Line`, clone, đọc số lượng và gọi `total()` trên đối tượng khôi phục.

#### Debugging
So `Object.getPrototypeOf(snapshot)` với `Line.prototype`. Kiểm xem hai field constructor cần đều có trong snapshot.

#### Tools
Node.js, `Object.getPrototypeOf` và breakpoint ở bước khôi phục undo.

#### Solution
Tạo instance qua constructor từ hai field đã lưu. Fixture dùng field số nội bộ đã hợp lệ.

#### Code Before
```js run
class Line {
  constructor(quantity, unitPrice) {
    this.quantity = quantity;
    this.unitPrice = unitPrice;
  }
  total() { return this.quantity * this.unitPrice; }
}

const snapshot = structuredClone(new Line(3, 7));
const restored = snapshot;
console.log("quantity:", restored.quantity);
try {
  console.log("total:", restored.total());
} catch (error) {
  console.log(error.name);
}
```
```output
quantity: 3
TypeError
```

#### Code After
```js run
class Line {
  constructor(quantity, unitPrice) {
    this.quantity = quantity;
    this.unitPrice = unitPrice;
  }
  total() { return this.quantity * this.unitPrice; }
}

const snapshot = structuredClone(new Line(3, 7));
const restored = new Line(snapshot.quantity, snapshot.unitPrice);
console.log("quantity:", restored.quantity);
try {
  console.log("total:", restored.total());
} catch (error) {
  console.log(error.name);
}
```
```output
quantity: 3
total: 21
```

#### Trade-off
Khôi phục qua constructor cần quy ước field rõ ràng. Với dữ liệu cũ hoặc từ ngoài, factory cần kiểm schema. Gắn prototype thủ công không tạo private state hay chạy invariant của constructor.

#### Prevention
Test vòng lưu và khôi phục qua chính API undo. Gọi method nghiệp vụ sau khi dựng lại, bên cạnh kiểm các field.

#### Interview Answer
Tôi sẽ kiểm prototype của bản khôi phục. Snapshot còn đủ dữ liệu để tính tổng, nhưng method nằm trên prototype của `Line`. Tôi đưa dữ liệu qua constructor để instance khôi phục lại đúng hành vi.

### Case: Mất byte xem trước sau khi chuyển buffer cho bộ phân tích
> group: state | tech: javascript | priority: P1 | project: -

#### Scenario
Case minh họa: Bộ phân tích nhận một bản dữ liệu nhị phân. UI vẫn cần dùng buffer gốc để hiện preview sau lần gửi.

#### Symptom
Bộ phân tích đọc được byte `65`, trong khi buffer phía gửi có `byteLength` bằng `0`.

#### Root Cause
Danh sách `transfer` chuyển `ArrayBuffer` sang phía nhận và detach buffer nguồn. Hai phía có yêu cầu sử dụng cùng lúc nhưng lệnh gửi áp dụng quyền sở hữu độc quyền.

#### Reproduction
Chạy từng block riêng. `structuredClone` với tùy chọn transfer tái hiện cơ chế chuyển buffer mà không cần worker thực.

#### Debugging
Đọc `byteLength` ngay trước và sau lệnh gửi. Kiểm tra các view mà preview tạo từ buffer nguồn.

#### Tools
Node.js với `structuredClone` và giá trị `byteLength` cố định.

#### Solution
Bỏ tùy chọn transfer tại điểm gửi để nhận một buffer copy và giữ buffer gốc đọc được.

#### Code Before
```js run
const buffer = new Uint8Array([65, 66]).buffer;
const parserInput = structuredClone(buffer, { transfer: [buffer] });
console.log("parser:", new Uint8Array(parserInput)[0]);
console.log("preview bytes:", buffer.byteLength);
```
```output
parser: 65
preview bytes: 0
```

#### Code After
```js run
const buffer = new Uint8Array([65, 66]).buffer;
const parserInput = structuredClone(buffer);
console.log("parser:", new Uint8Array(parserInput)[0]);
console.log("preview bytes:", buffer.byteLength);
```
```output
parser: 65
preview bytes: 2
```

#### Trade-off
Clone cần thêm chỗ cho byte của bản sao. Nếu preview chỉ cần một phần dữ liệu, tạo dữ liệu preview trước rồi transfer buffer lớn khi phía gửi đã dùng xong.

#### Prevention
Test parse và preview trong cùng chuỗi thao tác. Với API có transfer, ghi rõ caller có được dùng buffer sau lời gọi hay không.

#### Interview Answer
Tôi sẽ đo `byteLength` hai phía của lệnh gửi. Buffer gốc về `0` là dấu hiệu nó đã bị detach. Khi cả bộ phân tích lẫn preview còn cần byte, tôi chọn copy và tính đến phần bộ nhớ tăng thêm.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| JavaScript | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc phong cách JavaScript/TypeScript. | Có minh chứng dự án | Dẫn chứng cho việc viết quy tắc. Kiến thức bổ trợ phỏng vấn về review mutation, định nghĩa dữ liệu snapshot và lý giải property kế thừa. |

## english

### EN: Can assigning a new object to a parameter change the caller's variable?

**VI:** Gán object mới vào tham số có đổi biến của caller không?

**Answer:** No. The parameter is a local binding. It can change a property on the shared object, but a new assignment only changes that binding.

**Answer VI:** Không. Tham số là binding cục bộ. Nó có thể sửa property trên object chung, còn gán mới chỉ đổi binding đó.

**Vocabulary:** parameter /pəˈræmətɚ/ tham số, assignment /əˈsaɪnmənt/ phép gán

**Grammar:** Sau `can` dùng động từ nguyên mẫu như `change`.

### EN: Where does JavaScript look for an inherited method?

**VI:** JavaScript tìm method kế thừa ở đâu?

**Answer:** It starts on the object. If the object has no such property, it checks the prototype and follows the chain.

**Answer VI:** Nó bắt đầu từ object. Nếu object không có property đó, nó kiểm prototype và đi tiếp theo chuỗi.

**Vocabulary:** inherited /ɪnˈhɛrətɪd/ được kế thừa, chain /tʃeɪn/ chuỗi

**Grammar:** `If + hiện tại đơn` mô tả bước tra tiếp khi điều kiện đúng.

### EN: Why can a shallow copy still change the saved filters?

**VI:** Vì sao copy nông vẫn có thể làm đổi bộ lọc đã lưu?

**Answer:** The copy has a new outer object. Both outer objects still hold the same filters object, so a change inside it is visible from both sides.

**Answer VI:** Bản sao có object ngoài mới. Hai object ngoài vẫn giữ cùng object bộ lọc, nên cả hai phía đều đọc được thay đổi bên trong nó.

**Vocabulary:** shallow /ˈʃæloʊ/ nông, outer /ˈaʊtɚ/ bên ngoài

**Grammar:** `Both + danh từ số nhiều` nói về cả hai đối tượng.

### EN: Can a structured clone keep a cycle?

**VI:** Structured clone giữ được vòng tham chiếu không?

**Answer:** Yes. It keeps track of objects it has already seen. A link back to a source object becomes a link back to the matching object in the copy.

**Answer VI:** Có. Nó theo dõi object đã gặp. Một liên kết trở lại object nguồn trở thành liên kết trở lại object tương ứng trong bản sao.

**Vocabulary:** cycle /ˈsaɪkəl/ vòng, matching /ˈmætʃɪŋ/ tương ứng

**Grammar:** `It has already seen` dùng hiện tại hoàn thành cho những object đã gặp tới thời điểm đang xét.

### EN: How would you restore a class instance from saved data?

**VI:** Bạn sẽ khôi phục một class instance từ dữ liệu đã lưu như thế nào?

**Answer:** I would read the fields that the class needs. Then I would pass them to a constructor or factory so the new object has the right behavior.

**Answer VI:** Tôi sẽ đọc các field mà class cần. Sau đó tôi truyền chúng vào constructor hoặc factory để object mới có đúng hành vi.

**Vocabulary:** restore /rɪˈstɔr/ khôi phục, behavior /bɪˈheɪvjɚ/ hành vi

**Grammar:** `So + mệnh đề` diễn tả mục đích của việc truyền field vào constructor.

### EN: What happens to an ArrayBuffer after you transfer it?

**VI:** `ArrayBuffer` phía gửi ra sao sau khi transfer?

**Answer:** The original buffer becomes detached. The receiver can use the bytes, and the sender needs a copy if it still wants to read them.

**Answer VI:** Buffer gốc bị detach. Bên nhận dùng được byte. Bên gửi cần một bản sao nếu vẫn muốn đọc chúng.

**Vocabulary:** detached /dɪˈtætʃt/ đã bị tách, sender /ˈsɛndɚ/ bên gửi

**Grammar:** `After` trong câu hỏi đặt mốc thời gian sau hành động transfer.

## quick-review

### Key concepts

- Hai nơi giữ cùng giá trị object thì thấy cùng mutation vào object đó. Gán lại một binding tác động riêng binding ấy.
- Lookup property thông thường đi qua prototype nếu chưa thấy property riêng. `Object.hasOwn` và `in` trả lời hai câu hỏi khác nhau.

### Mechanisms

- Getter kế thừa nhận receiver của phép đọc. `extends` nối prototype của instance và nối constructor cho hai kiểu tra cứu khác nhau.
- Spread tạo data property. `Object.assign` dùng phép set trên target. Hai cách đều đọc getter nguồn và copy nông.
- Structured clone lưu ánh xạ của đồ thị để giữ cạnh vòng và cạnh chung. Transfer detach `ArrayBuffer` nguồn.

### Common mistakes

- Copy lớp ngoài rồi ghi vào nhánh vẫn dùng chung. Chỉ so identity của lớp ngoài sẽ bỏ sót lỗi.
- Clone class rồi gọi method, hoặc dùng object key gốc để tra `Map` đã clone.

### Production solutions

- Chỉ copy các lớp dọc đường cập nhật khi hợp đồng state cho phép chia sẻ nhánh giữ nguyên.
- Kiểm schema và tái tạo instance từ DTO nếu cần method hay invariant. Đặt quyền dùng buffer rõ ở điểm gửi.

### Interview keywords

- Object identity, own property, receiver, prototype chain, structural sharing, structured clone, transfer, detachment.

### Câu hỏi đào sâu

- Khi owner của một property thay từ instance sang prototype, phép đọc getter và phép ghi qua setter nhận receiver nào?
- Bạn sẽ viết phép kiểm nào để hai view cùng buffer vẫn trỏ tới vùng byte tương ứng sau khi clone một đồ thị?
