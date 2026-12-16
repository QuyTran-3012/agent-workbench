Khi một màn hình đã đóng mà dữ liệu của nó vẫn còn trong heap, object nào đang giữ nó? Khi API chậm dần theo kích thước lô, cần tìm memory leak hay tìm đoạn code tạo quá nhiều bản sao? Bài này luyện cách chứng minh nguyên nhân bằng retaining path, vòng đời tài nguyên và số lượt công việc.

## objectives

- Vẽ được đường tham chiếu mạnh từ root tới object còn sống và xác định cạnh cần cắt.
- Phân biệt được unreachable object, allocation churn và leak có baseline tăng qua nhiều chu kỳ.
- Giải thích được giới hạn của `WeakMap`, `WeakRef` và `FinalizationRegistry` trong cleanup.
- Đọc được retainer, shallow size và retained size để chọn object cần điều tra.
- Tách được JavaScript heap, bộ nhớ nhị phân và CPU cost khi chọn phép đo trên browser hoặc Node.js.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| allocation | /ˌæləˈkeɪʃən/ | cấp phát | Runtime dành chỗ cho dữ liệu hoặc object mới |
| heap | /hip/ | vùng nhớ động | Phần bộ nhớ chứa object do engine quản lý |
| garbage collection | /ˈɡɑrbɪdʒ kəˈlɛkʃən/ | thu gom bộ nhớ | Engine xác định phần bộ nhớ có thể tái sử dụng |
| reachability | /ˌritʃəˈbɪləti/ | khả năng truy cập qua tham chiếu | Mô hình truy vết cạnh để giải thích object còn sống |
| garbage collector root | /ˈɡɑrbɪdʒ kəˈlɛktɚ rut/ | gốc truy vết | Nơi collector bắt đầu tìm các object còn giữ được |
| retainer | /rɪˈteɪnɚ/ | đối tượng giữ tham chiếu | Node có cạnh dẫn tới object đang được điều tra |
| retained size | /rɪˈteɪnd saɪz/ | kích thước được giữ | Bộ nhớ trong mô hình snapshot sẽ có thể thu hồi nếu bỏ node cùng các node chỉ sống nhờ nó |
| memory leak | /ˈmɛməri lik/ | rò rỉ bộ nhớ | Dữ liệu tồn tại quá vòng đời mong muốn và tiếp tục chiếm tài nguyên |
| weak reference | /wik ˈrɛfərəns/ | tham chiếu yếu | Liên kết không tự giữ target sống như tham chiếu mạnh |
| finalizer | /ˈfaɪnəˌlaɪzɚ/ | hàm dọn sau thu gom | Callback có thể được host chạy sau khi target không còn sống |
| allocation churn | /ˌæləˈkeɪʃən tʃɝn/ | cấp phát và thu gom liên tục | Nhiều object ngắn hạn tạo áp lực CPU và collector |

## fundamentals

### WHAT: Vòng đời của object và vòng đời của tài nguyên

Khi code tạo object, engine quản lý việc cấp phát và thu hồi phần nhớ tương ứng. Chương trình quản lý các đường dùng object: binding, property, phần dữ liệu callback truy cập và cấu trúc như `Map`. Mô hình collector bắt đầu từ các root, chẳng hạn stack đang hoạt động, dữ liệu module/global và cấu trúc host đang giữ callback. Nếu còn một đường mạnh từ root, cắt riêng một cạnh khác chưa đủ. Khi không còn đường mạnh hữu hiệu, object có thể được thu hồi vào một lượt do engine quyết định. Xem bài 1.2 về binding trong closure và bài 1.4 về alias của object.

### WHY: Giá trị cao, cấp phát nhiều và giữ sai vòng đời là ba tín hiệu khác nhau

Mở một màn hình lớn có thể tăng heap vì màn hình thực sự dùng dữ liệu. Tăng rồi giảm về mức tương đương sau khi đóng chỉ cho biết tổng heap đang dùng đã giảm. Muốn biết object nào còn sống, cần so heap snapshot. Nếu baseline sau các chu kỳ tương đương tăng đều, tìm đường giữ object đã hết vòng đời. Nếu baseline ổn định mà CPU profile cho thấy thời gian lặp lại ở cấp phát và GC, điều tra churn. Tài nguyên như timer, socket và subscription cần cleanup theo hợp đồng API ngay khi chủ sở hữu hoàn tất.

### HOW: Đo theo cùng workload, rồi lần ngược từ đối tượng còn sống

Warm up ứng dụng, lấy baseline, lặp cùng thao tác mở và đóng, đợi công việc phụ hoàn tất, rồi so snapshot ở cùng trạng thái. Tìm instance còn dư theo nhóm và lần **Retainers** về root. Shallow size là kích thước trực tiếp mà công cụ báo cho node. Retained size ước lượng phần mà node chi phối trong đồ thị snapshot. Một object nhỏ giữ bảng dữ liệu lớn có thể có retained size cao. Nếu bảng còn một đường sống độc lập, số retained size của object nhỏ giảm tương ứng. Heap snapshot có thể chặn runtime và tốn thêm bộ nhớ trong lúc chụp. [Chrome DevTools, Heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots), [Node.js, Heap snapshot](https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot)

### Khi nào dùng, khi nào không

- Dùng `WeakMap` cho metadata gắn với danh tính object khi vòng đời metadata theo key và không cần liệt kê key. Dùng `Map` có chính sách xóa hoặc giới hạn khi cần tra bằng ID chuỗi, thống kê số mục hoặc điều khiển eviction.
- `WeakRef` có thể phù hợp cho tối ưu tùy chọn có đường tái tạo giá trị. `FinalizationRegistry` có callback dọn dẹp theo cơ hội. Thời điểm thu gom, kết quả `deref()` ở lượt sau và việc callback cuối cùng có chạy hay không đều thiếu cam kết để làm hợp đồng nghiệp vụ.
- Khi tối ưu tốc độ, đo workload đại diện và xác định công việc tăng theo đầu vào trước. Một phép đếm bản sao có thể kiểm chứng cơ chế. Đo CPU, thời gian và tần suất GC trên runtime mục tiêu để xác nhận tác động.

### Hiểu lầm thường gặp

- Hai object tham chiếu lẫn nhau vẫn đủ điều kiện thu hồi nếu cả nhóm mất đường từ root.
- `null` chỉ cắt một cạnh đang gán. Dữ liệu có thể còn được giữ qua cache, callback hoặc các view vùng nhớ khác.
- Heap JS và RSS đo phạm vi khác nhau. RSS có thể cao vì vùng nhớ native, allocator giữ trang hoặc fragmentation. So thêm `heapUsed`, `external` và `arrayBuffers` khi chạy Node.js.

## internals

Giả sử module giữ một `Map` index phiên, trong đó một phiên đã đóng vẫn trỏ tới dữ liệu của nó.

| Bước | Mô hình truy vết | Dấu hiệu kiểm chứng |
|---|---|---|
| 1. Chọn root | Collector bắt đầu từ các điểm truy cập còn sống | Module hoặc host giữ registry đang dùng |
| 2. Theo cạnh mạnh | Root dẫn tới `Map`, entry dẫn tới phiên, phiên dẫn tới payload | Retainers cho thấy registry trong đường tới một phiên đã đóng |
| 3. Cắt quyền sở hữu | Ứng dụng xóa entry của phiên khi đóng | `Map.has(id)` đổi sang `false` ngay, kiểm được bằng test |
| 4. Xét đường khác | Nếu còn subscription giữ phiên, nó vẫn có đường sống | Snapshot chỉ ra retainer thứ hai cần xử lý |
| 5. Thu hồi | Khi đối tượng đủ điều kiện, engine có thể tái dùng chỗ của nó | So baseline sau nhiều chu kỳ, tránh chờ một callback GC cụ thể |

`WeakMap` xử lý cặp key và value theo liveness của key. Giữ `WeakMap` sống không tự giữ một key sống. Nếu key còn sống, metadata liên quan có thể được lấy. Việc value trỏ ngược tới key trong chính entry không đủ để cứu key. Một tham chiếu mạnh độc lập tới value vẫn có thể giữ key sống qua cạnh ngược đó. `WeakRef.deref()` trả target (object hoặc symbol không đăng ký) nếu còn truy cập được, hoặc `undefined` nếu đã bị xóa. Khi trả target, engine giữ nó trong danh sách kept objects cho tới khi host gọi `ClearKeptObjects`. `FinalizationRegistry` giữ mạnh held value. Held value trỏ ngược gián tiếp tới target có thể làm target tiếp tục sống. Ghi mã định danh nhỏ làm held value nếu cần thông báo tùy chọn. [ECMAScript, Managing memory](https://tc39.es/ecma262/multipage/managing-memory.html), [HTML, Microtask checkpoint](https://html.spec.whatwg.org/multipage/webappapis.html#perform-a-microtask-checkpoint)

Trong Node.js 22, `process.memoryUsage()` báo `heapUsed` và `heapTotal` của V8, `external` cho bộ nhớ C++ gắn với object JS và `arrayBuffers` cho bộ nhớ `ArrayBuffer`/`SharedArrayBuffer`, gồm Node `Buffer`. `arrayBuffers` đã nằm trong `external`. RSS đo bộ nhớ resident của cả tiến trình. So các mẫu lúc workload tương đương. Nếu chỉ đo heap, một view nhỏ giữ backing buffer lớn có thể khó phát hiện. [Node.js 22, `process.memoryUsage()`](https://nodejs.org/docs/latest-v22.x/api/process.html#processmemoryusage)

### Mô hình đơn giản hóa và implementation thực tế

Vẽ mark rồi thu hồi để giải thích reachability. ECMAScript quy định hành vi có thể quan sát của tham chiếu yếu, không quy định engine phải thu ở thời điểm nào. V8 dùng collector phân thế hệ, hướng công việc thu gom thường xuyên vào vùng object trẻ. Marking có thể chia nhỏ hoặc chạy concurrent với JavaScript, và một số bước cần dừng thực thi để phối hợp. Compact vùng nhớ là lựa chọn của collector. `global.gc()` khi bật `--expose-gc` giúp thử nghiệm trên V8, còn phép kiểm chức năng nên dựa vào cạnh đã cắt hoặc tài nguyên đã đóng. [V8, Orinoco garbage collector](https://v8.dev/blog/trash-talk)

## workflow

```flow
title: Điều tra heap tăng sau mỗi vòng mở và đóng preview
Chuẩn bị baseline | Warm up và lấy mẫu ở lúc chưa có preview đang mở.
Lặp đúng thao tác | Mở rồi đóng cùng preview nhiều lần với kích thước tương đương.
So snapshot | Tìm loại instance còn dư sau khi công việc liên quan đã kết thúc.
Đọc retainers | Lần ngược từ instance còn dư tới owner sống lâu hơn.
Cắt cạnh giữ | Đặt cleanup ở đường kết thúc vòng đời và chạy lại cùng chu kỳ.
```

Đọc từng bước như điều kiện để chuyển sang bước kế. Nếu snapshot không cho thấy instance còn dư mà ứng dụng vẫn chậm, chuyển sang CPU profile hoặc allocation sampling. Nếu RSS tăng mà `heapUsed` ổn, xem `external` và `arrayBuffers` trước khi kết luận về heap leak.

Trong simulator `gc-reachability`, chọn một node có đường từ root. Tháo một cạnh rồi dự đoán node còn tới được qua đường nào khác. Thử một nhóm tạo vòng và bỏ mọi cạnh từ root vào nhóm. Mô phỏng dùng để kiểm đồ thị, còn ví dụ chạy bên dưới kiểm vòng đời qua trạng thái registry quan sát được.

## code

### Ví dụ 1: Hai owner cùng giữ một phiên

Mô phỏng một phiên đang xuất hiện ở cả danh sách mở và hàng kiểm tra. Xóa khỏi danh sách mở mới cắt một đường.

```js run
const session = { id: "P7", rows: ["a", "b"] };
const opened = new Map([[session.id, session]]);
const queued = new Map([[session.id, session]]);

opened.delete("P7");
console.log(opened.has("P7"), queued.get("P7").rows.length);
queued.delete("P7");
console.log(opened.size, queued.size);
```
```output
false 2
0 0
```

`opened.delete` chỉ bỏ một entry. Phần in đầu truy cập payload qua `queued`. Khi hàng kiểm tra bỏ entry, hai registry đều thôi giữ phiên. Biến `session` vẫn xuất hiện trong fixture, nên output kiểm hai đường giữ cụ thể thay vì suy ra engine đã thu object.

**Lỗi thường gặp** Kiểm `opened.size` rồi kết luận không còn owner nào khác.

**Ứng dụng production** Liệt kê owner theo vòng đời nghiệp vụ và kiểm cả đường hủy, lỗi lẫn thành công cho từng owner.

### Ví dụ 2: Metadata gắn theo identity bằng WeakMap

Hai record có cùng ID nhưng metadata cần tách theo instance đang được hiển thị.

```js run
const layouts = new WeakMap();
const first = { id: "P7" };
const second = { id: "P7" };

layouts.set(first, { width: 320 });
layouts.set(second, { width: 480 });
console.log(layouts.get(first).width, layouts.get(second).width);
layouts.delete(first);
console.log(layouts.has(first), layouts.has(second));
```
```output
320 480
false true
```

Mỗi entry theo identity của key. `delete` bỏ metadata cho key cụ thể, dùng được khi code còn giữ key và muốn xóa ngay. Weak key cho phép metadata theo vòng đời key khi không còn owner mạnh. Kết quả demo dựa vào `delete`, nên không cần chờ collector.

**Lỗi thường gặp** Chọn `WeakMap` cho cache ID chuỗi hoặc mong duyệt mọi key đã sống để đếm số mục.

**Ứng dụng production** Dùng cho metadata hiển thị của object đã có owner khác. Nếu metadata đại diện cho subscription cần đóng, vẫn lưu handle và cleanup theo vòng đời.

### Ví dụ 3: Bớt lượt tra tuyến tính bằng index theo ID

Danh sách ID yêu cầu lặp nhiều lần. Đếm lượt `find` kiểm predicate để xác định phần công việc có thể tránh.

```js run
const rows = [{ id: "A" }, { id: "B" }, { id: "C" }];
const requested = ["C", "B", "C"];
let checks = 0;

const scanned = requested.map((id) => rows.find((row) => {
  checks++;
  return row.id === id;
}));
const index = new Map(rows.map((row) => [row.id, row]));
const indexed = requested.map((id) => index.get(id));

console.log(scanned.map((row) => row.id).join(""), checks);
console.log(indexed.map((row) => row.id).join(""), index.size, requested.length);
```
```output
CBC 8
CBC 3 3
```

Ba lần quét kiểm `3 + 2 + 3` hàng. Bản index tạo ba entry và thực hiện ba lượt lookup. Số in ra là lượt thao tác ở cấp ứng dụng. ECMAScript yêu cầu `Map` có thời gian truy cập trung bình dưới tuyến tính theo số phần tử, còn thuật toán cụ thể do implementation chọn. Fixture dùng ID duy nhất. Với ID trùng, `find` lấy mục đầu trong khi cách dựng `Map` này giữ mục cuối. [ECMAScript, Map Objects](https://tc39.es/ecma262/multipage/keyed-collections.html#sec-map-objects)

**Lỗi thường gặp** So thời gian một lần chạy nhỏ rồi bỏ qua chi phí dựng index và bộ nhớ giữ entry.

**Ứng dụng production** Nếu tra nhiều lần trên cùng snapshot, dựng index một lần theo vòng đời snapshot và profile với phân bố ID đại diện.

## comparison

| Cách đo | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Heap snapshot và retainers | Thấy object còn sống và đường giữ | Tốn tài nguyên lúc chụp, chỉ phản ánh một thời điểm | Tìm phiên đã đóng còn trong registry |
| Allocation sampling | Cho biết nơi cấp phát nhiều theo mẫu | Có thể bỏ qua điểm cấp phát ít, chưa kết luận được ai giữ object | Heap dao động mạnh và nghi có churn |
| CPU profile hoặc Performance trace | Chỉ ra điểm nóng và lượt input hoặc render bị trì hoãn | Cần workload đại diện, thời gian có thể đổi khi profiler bật | Nghi vòng lặp, serialize hoặc xử lý đồng bộ tốn CPU |
| `process.memoryUsage()` | Theo dõi được heap, RSS và buffer qua chuỗi thời gian | Chỉ là số tổng hợp, chưa chỉ đường giữ | Phân loại tăng heap JS với tăng bộ nhớ bên ngoài heap |

## questions

### Q: Garbage collection là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: javascript | project: -

**Ngắn:** Garbage collection là việc engine tìm phần bộ nhớ có thể tái sử dụng. Tôi thường giải thích bằng đường từ root đến object. Nếu chương trình vẫn có đường mạnh tới object, collector phải giữ nó theo mô hình đó.

**Sâu:** Collector có thể đánh dấu những object còn sống và xử lý phần còn lại theo chiến lược vùng nhớ. Một nhóm có vòng vẫn có thể bị thu hồi khi mất đường từ root. **Bẫy follow-up.** Thời điểm object đủ điều kiện và thời điểm byte được thu hồi có thể cách nhau.

### Q: Memory leak trong JavaScript là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: javascript | project: -

**Ngắn:** Tôi gọi là leak khi dữ liệu đã hết vòng đời sử dụng mà vẫn chiếm bộ nhớ vì còn owner giữ. Ví dụ phiên đã đóng nhưng entry vẫn nằm trong `Map` toàn module. Tôi sẽ lần theo retainer để tìm owner đó.

**Sâu:** So snapshot ở cùng trạng thái nghiệp vụ sau nhiều chu kỳ. Một peak đơn lẻ có thể là dữ liệu hữu ích hoặc object ngắn hạn. **Bẫy follow-up.** Cache giữ dữ liệu là chủ ý, nhưng nếu không có giới hạn và tăng theo đầu vào thì vẫn là vấn đề cần một chính sách vòng đời.

### Q: Map và WeakMap khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P2 | skills: javascript | project: -

**Ngắn:** `Map` giữ key và value mạnh, có `size` và có thể duyệt. Tôi dùng `WeakMap` khi metadata sống theo object key và chỉ cần đọc bằng chính key đó. Khi key đủ điều kiện thu hồi, entry không tự giữ key sống.

**Sâu:** `WeakMap` nhận object và symbol không đăng ký theo đặc tả hiện hành. Không có `size` hoặc vòng duyệt key phụ thuộc thời điểm GC. **Bẫy follow-up.** Nếu chỗ khác giữ mạnh value có cạnh ngược về key, key vẫn có thể sống qua đường độc lập đó. [ECMAScript, WeakMap Objects](https://tc39.es/ecma262/multipage/keyed-collections.html#sec-weakmap-objects)

### Q: WeakRef và FinalizationRegistry dùng để làm gì?
> type: mechanism | difficulty: middle | priority: P2 | skills: javascript | project: -

**Ngắn:** `WeakRef` cho cơ hội lấy lại object nếu nó còn sống. `FinalizationRegistry` có thể thông báo sau khi target đã được thu gom. Tôi chỉ dùng cho tối ưu tùy chọn, còn việc đóng tài nguyên cần API cleanup rõ ràng.

**Sâu:** `deref()` thành công giữ target trong danh sách kept objects cho tới mốc mà host dọn danh sách này. Trong browser, HTML đặt mốc đó ở cuối microtask checkpoint. Callback finalization có thể chạy muộn hoặc không chạy. **Bẫy follow-up.** Buộc GC trong thử nghiệm không làm callback này thành cơ chế xác định thứ tự cho bài test.

### Q: Bạn tìm memory leak trong Chrome DevTools thế nào?
> type: practical | difficulty: middle | priority: P2 | skills: javascript | project: -

**Ngắn:** Tôi chụp một snapshot sau warm-up, lặp thao tác mở và đóng, rồi chụp lại ở trạng thái đã đóng. Tôi tìm các instance còn dư và xem Retainers để biết ai còn giữ chúng.

**Sâu:** So số lượng instance và retained size, kiểm đường từ instance về listener, cache, closure hoặc root khác. Xác minh lại với cùng chu kỳ sau sửa. **Bẫy follow-up.** Console và debugger có thể giữ object đã inspect. Tránh lưu các mẫu nghi ngờ vào biến debug lâu sống trong lần đo.

### Q: Shallow size và retained size khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P2 | skills: javascript | project: -

**Ngắn:** Shallow size là phần bộ nhớ trực tiếp của object theo công cụ. Retained size cho biết nếu object biến mất, bao nhiêu bộ nhớ có thể được giải phóng cùng nó. Tôi dùng retained size để tìm owner nhỏ mà giữ nhiều dữ liệu.

**Sâu:** Nếu object A chi phối đường từ root đến B, việc mất A có thể làm B cùng mất khả năng truy cập. Nếu có đường khác tới B, B không thuộc phần chỉ A giữ. **Bẫy follow-up.** Kích thước công cụ hiển thị tùy mô hình và cách biểu diễn native backing storage.

### Q: Vì sao heapUsed ổn định nhưng RSS của Node vẫn tăng?
> type: production | difficulty: senior | priority: P2 | skills: javascript | project: -

**Ngắn:** `heapUsed` chỉ đo phần heap V8 đang dùng, còn RSS rộng hơn. Tôi sẽ xem `external` và `arrayBuffers`, rồi so cùng workload để biết có phải buffer tăng hay đang giữ trang bộ nhớ native.

**Sâu:** Nếu `arrayBuffers` tăng cùng lúc với số lô nhị phân, lần theo view và backing buffer. Nếu các số V8 ổn, xem allocator, native module hoặc nguồn khác của RSS. **Bẫy follow-up.** `arrayBuffers` là một phần của `external`, cộng chúng lại sẽ tính lặp.

### Q: Khi nào một closure thực sự gây giữ bộ nhớ lâu?
> type: follow-up | difficulty: middle | priority: P2 | skills: javascript | project: -

**Ngắn:** Khi hàm còn được một owner lâu sống giữ và nó vẫn có đường tới dữ liệu đã hết vòng đời. Tôi sẽ xem callback đó nằm trong timer hay subscription nào và nó thật sự đọc biến nào.

**Sâu:** Đồ thị cần cả cạnh từ root đến callback và cạnh tiếp theo tới dữ liệu. Closure ngắn hạn có thể được thu hồi cùng owner của nó. **Bẫy follow-up.** Engine có thể tối ưu biến cục bộ không dùng. Xác nhận bằng retaining path thay vì giả định cả stack frame còn nguyên.

### Q: Làm sao phân biệt allocation churn với rò bộ nhớ?
> type: practical | difficulty: senior | priority: P2 | skills: javascript | project: -

**Ngắn:** Tôi nhìn baseline sau từng chu kỳ giống nhau và xem nơi cấp phát. Nếu baseline về gần mức cũ nhưng CPU mất nhiều thời gian vào cấp phát và GC, tôi tìm churn. Nếu số instance còn dư cứ tăng, tôi tìm đường giữ.

**Sâu:** Allocation sampling tìm nơi cấp phát. Heap snapshot tìm object còn sống. Có thể dùng cả hai cho cùng workload để kiểm xem một điểm nóng tạo object ngắn hạn hay nuôi một tập giữ lâu. **Bẫy follow-up.** Một dịch vụ có thể gặp cả churn và leak cùng lúc.

### Q: Tối ưu một vòng xử lý danh sách chậm nên bắt đầu từ đâu?
> type: production | difficulty: middle | priority: P2 | skills: javascript | project: -

**Ngắn:** Tôi profile với input đủ giống lúc chậm rồi kiểm xem số lượt làm việc tăng thế nào theo kích thước. Nếu vòng lặp lặp lại một phép quét hoặc copy cả kết quả, tôi sửa thuật toán trước rồi đo lại cả CPU lẫn bộ nhớ.

**Sâu:** Đếm số phần tử thăm hoặc copy giúp kiểm cơ chế. Đo so sánh trên cùng phiên bản runtime và phân bố input, sau warm-up phù hợp. **Bẫy follow-up.** Thêm index có thể tăng memory và công cập nhật; khi chỉ tra một lần, chi phí dựng index có thể không đáng.

## cases

### Case: Các lượt import thất bại tích tụ trong registry đang chạy
> group: memory | tech: javascript | priority: P2 | project: -

#### Scenario
Case minh họa: Registry chỉ phục vụ việc xem import nào đang chạy. Bản ghi chứa payload để hiển thị tiến độ.

#### Symptom
Sau hai lỗi nhập, `active.size` bằng `2`. `active` được giữ suốt đời tiến trình, nên cả hai payload còn đường sống.

#### Root Cause
Xóa entry nằm sau `await validate()`. Với Promise rejected, code rời hàm trước khi đến dòng xóa.

#### Reproduction
Chạy hai bản dưới dạng `.mjs`. Mỗi lần nhập dùng ID riêng và validator trả rejection. Đọc số mục còn lại khi cả hai lần gọi đã kết thúc.

#### Debugging
Dừng ở nơi thêm và xóa entry. Xem Retainers theo đường từ object payload đến `Map` của module trong bản thật.

#### Tools
Node debugger và `active.size` làm phép kiểm xác định. Dùng heap snapshot khi cần chứng minh retaining path trong ứng dụng.

#### Solution
Đưa `delete` vào `finally` để cả kết quả thành công và thất bại đều kết thúc quyền sở hữu của registry.

#### Code Before
```js run
const active = new Map();
const validate = () => Promise.reject(new Error("invalid file"));

async function importFile(id, payload) {
  active.set(id, payload);
  await validate(payload);
  active.delete(id);
}

for (const id of ["A", "B"]) {
  try {
    await importFile(id, new Uint8Array(32));
  } catch (error) {
    console.log(error.message);
  }
}
console.log("active:", active.size);
```
```output
invalid file
invalid file
active: 2
```

#### Code After
```js run
const active = new Map();
const validate = () => Promise.reject(new Error("invalid file"));

async function importFile(id, payload) {
  active.set(id, payload);
  try {
    await validate(payload);
  } finally {
    active.delete(id);
  }
}

for (const id of ["A", "B"]) {
  try {
    await importFile(id, new Uint8Array(32));
  } catch (error) {
    console.log(error.message);
  }
}
console.log("active:", active.size);
```
```output
invalid file
invalid file
active: 0
```

#### Trade-off
Registry hết giữ payload khi tác vụ kết thúc. Nếu cần lịch sử lỗi, lưu bản ghi nhỏ có giới hạn. Nếu ID có thể trùng giữa hai phiên đồng thời, dùng token theo lần chạy để một phiên không xóa nhầm mục của phiên kia.

#### Prevention
Test `active.size` sau thành công, thất bại và hủy. Kiểm riêng case hai lần gọi đồng thời theo hợp đồng ID.

#### Interview Answer
Tôi sẽ lần payload về registry rồi kiểm đường thoát khi validator lỗi. Ở đây xóa mục chỉ chạy khi validate thành công. Tôi đưa việc xóa vào `finally` và kiểm registry rỗng sau cả đường lỗi.

### Case: Job polling đã đóng vẫn giữ callback và payload
> group: memory | tech: javascript | priority: P2 | project: -

#### Scenario
Case minh họa: Mỗi phiên giám sát giữ một payload trong callback polling. Hàm đóng phiên cần dừng polling và bỏ handle.

#### Symptom
Sau `close()`, handle đã bị xóa khỏi registry của ứng dụng nhưng scheduler vẫn có một callback hoạt động.

#### Root Cause
Ứng dụng xóa handle trong `Map` của mình. Scheduler có registry callback riêng nên vẫn giữ callback đọc `payload`.

#### Reproduction
Chạy mỗi block riêng. Scheduler giả lập bằng `Map` để đếm callback mà không phụ thuộc timer chạy lúc nào. Bản lỗi còn một callback sau khi đóng.

#### Debugging
Kiểm hai nơi giữ handle và nơi đăng ký callback. Với timer thật, lần từ callback về timer trong snapshot và kiểm `clearInterval` chạy ở đường đóng.

#### Tools
Fixture scheduler, heap snapshot và công cụ theo dõi callback timer của runtime.

#### Solution
Hủy đăng ký trong scheduler trước khi quên handle. Với timer thật, gọi `clearInterval(handle)` ở vị trí tương ứng.

#### Code Before
```js run
const scheduled = new Map();
const handles = new Map();

function open(id, payload) {
  const handle = Symbol(id);
  scheduled.set(handle, () => payload.rows.length);
  handles.set(id, handle);
}
function close(id) {
  handles.delete(id);
}

open("P7", { rows: ["a", "b"] });
close("P7");
console.log(handles.size, scheduled.size);
```
```output
0 1
```

#### Code After
```js run
const scheduled = new Map();
const handles = new Map();

function open(id, payload) {
  const handle = Symbol(id);
  scheduled.set(handle, () => payload.rows.length);
  handles.set(id, handle);
}
function close(id) {
  scheduled.delete(handles.get(id));
  handles.delete(id);
}

open("P7", { rows: ["a", "b"] });
close("P7");
console.log(handles.size, scheduled.size);
```
```output
0 0
```

#### Trade-off
Hủy đăng ký chặn các lần gọi sau. Một lượt polling async đã bắt đầu còn cần tín hiệu hủy hoặc kiểm quyền ghi khi trả về, xem bài 1.3.

#### Prevention
Kiểm scheduler cùng registry của ứng dụng sau nhiều vòng mở và đóng. Với timer Node, `unref()` là kiểm soát việc giữ tiến trình sống, còn cleanup cần `clearInterval`.

#### Interview Answer
Tôi sẽ xem callback có còn trong scheduler sau khi xóa handle hay không. Ở đây ứng dụng quên ID nhưng scheduler vẫn giữ callback và payload. Tôi hủy đăng ký trước rồi mới bỏ handle.

### Case: Header hai byte giữ lại backing buffer của cả tệp
> group: memory | tech: javascript | priority: P2 | project: -

#### Scenario
Case minh họa: Sau mỗi lần đọc tệp, một cache giữ header để hiển thị thông tin tóm tắt. Tệp gốc không còn dùng sau khi parse.

#### Symptom
Cache báo mỗi header dài `2` byte, còn `header.buffer.byteLength` vẫn bằng kích thước fixture gốc là `1024`.

#### Root Cause
`Uint8Array.prototype.subarray` trả view trên cùng backing `ArrayBuffer`. Cache giữ view nên vùng byte gốc vẫn cần tồn tại.

#### Reproduction
Chạy mỗi block độc lập. Đọc `header.byteLength` và `header.buffer.byteLength`. So byte đầu để bảo đảm nội dung vẫn đúng.

#### Debugging
Kiểm `view.buffer === source.buffer` trước khi đưa view vào cache. Khi dữ liệu đến từ tệp thật, theo `arrayBuffers` qua nhiều vòng parse.

#### Tools
Node.js, `ArrayBuffer.byteLength` và `process.memoryUsage().arrayBuffers` cho phép đo trên workload thật.

#### Solution
Dùng `slice` trên `Uint8Array` thông thường để copy đúng hai byte cần giữ.

#### Code Before
```js run
const cache = new Map();
function saveHeader(bytes) {
  cache.set("file-A", bytes.subarray(0, 2));
}

const input = new Uint8Array(1024);
input[0] = 65;
saveHeader(input);
const header = cache.get("file-A");
console.log(header[0], header.byteLength, header.buffer.byteLength);
```
```output
65 2 1024
```

#### Code After
```js run
const cache = new Map();
function saveHeader(bytes) {
  cache.set("file-A", bytes.slice(0, 2));
}

const input = new Uint8Array(1024);
input[0] = 65;
saveHeader(input);
const header = cache.get("file-A");
console.log(header[0], header.byteLength, header.buffer.byteLength);
```
```output
65 2 2
```

#### Trade-off
Copy thêm hai byte để cache không giữ cả tệp. View hợp lý khi consumer ngắn hạn và backing buffer vốn còn cần. Node `Buffer.slice()` có semantics view, nên đừng áp dụng sửa này nguyên xi cho `Buffer`.

#### Prevention
Test nội dung header và xác nhận nó dùng backing buffer mới có đúng hai byte. Nếu nhận cả `Buffer` và `Uint8Array`, có thể dùng `new Uint8Array(bytes.subarray(0, 2))` để copy vùng chọn vào một `Uint8Array` độc lập cho cả hai kiểu. [Node.js 22, Buffer và TypedArray](https://nodejs.org/docs/latest-v22.x/api/buffer.html#buffers-and-typedarrays)

#### Interview Answer
Tôi sẽ xem header là bản sao hay view. `subarray` dùng lại backing buffer, nên hai byte đang giữ cả tệp. Tôi copy đúng vùng cần giữ rồi kiểm kích thước buffer của header.

### Case: Dựng lô kết quả càng lớn càng tốn CPU vì copy prefix
> group: performance | tech: javascript | priority: P2 | project: -

#### Scenario
Case minh họa: Hàm export chỉ công bố mảng kết quả sau khi xử lý toàn bộ. Accumulator được tạo lại bằng spread ở từng dòng.

#### Symptom
Kết quả đúng, nhưng CPU profile tập trung ở bước dựng accumulator. Với bốn dòng, harness đếm sáu phần tử cũ phải chép sang các mảng mới.

#### Root Cause
Bước i copy lại toàn bộ prefix dài i. Tổng số phần tử cũ được chép là `0 + 1 + ... + (n - 1)`, tăng bậc hai.

#### Reproduction
Chạy từng block riêng và đối chiếu nội dung kết quả cùng số phần tử cũ được copy. Sau đó có thể tăng số dòng trong benchmark và đo cùng một Node version.

#### Debugging
Kiểm nơi accumulator được công bố và xem có caller nào cần các phiên bản trung gian. Dùng profile để phân biệt copy kết quả với thời gian parse.

#### Tools
Đếm lượt copy trong harness. Dùng CPU profile Node hoặc Performance trace cho workload ngoài ví dụ.

#### Solution
Thêm phần tử vào mảng cục bộ chưa được chia sẻ. Dòng đếm chỉ ghi chi phí copy prefix của thuật toán hiện tại.

#### Code Before
```js run
let copied = 0;
let result = [];
for (const row of ["a", "b", "c", "d"]) {
  copied += result.length;
  result = [...result, row.toUpperCase()];
}
console.log(result.join(""), copied);
```
```output
ABCD 6
```

#### Code After
```js run
let copied = 0;
let result = [];
for (const row of ["a", "b", "c", "d"]) {
  result.push(row.toUpperCase());
}
console.log(result.join(""), copied);
```
```output
ABCD 0
```

#### Trade-off
Mutation hợp lệ vì chỉ có một owner trong lúc dựng. Nếu consumer cần snapshot ở mỗi bước thì phải chọn cách công bố riêng. Mảng vẫn có thể phải mở rộng vùng chứa bên trong engine. Bộ đếm đo copy do thuật toán yêu cầu tường minh.

#### Prevention
Review thao tác copy toàn bộ accumulator trong vòng lặp lớn. Xác nhận đầu ra giữ thứ tự và dữ liệu khi đổi cách dựng mảng.

#### Interview Answer
Tôi sẽ đếm phần việc tăng theo số dòng. Ở đây mỗi lượt lại copy tất cả kết quả đã có. Vì mảng chưa được chia sẻ, tôi dùng `push` trên mảng cục bộ rồi profile lại với lô đại diện.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| JavaScript | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc phong cách JavaScript/TypeScript. | Có minh chứng dự án | Dẫn chứng cho việc viết quy tắc. Kiến thức bổ trợ phỏng vấn về vòng đời tài nguyên, cách tìm retaining path và cách xác minh điểm nóng bằng profile. |

## english

### EN: When can the garbage collector reclaim an object?

**VI:** Khi nào collector có thể thu hồi một object?

**Answer:** It can reclaim the object when there is no strong path that keeps it alive. The engine decides when to collect it.

**Answer VI:** Collector có thể thu hồi object khi không có đường mạnh giữ nó sống. Engine quyết định lúc thu hồi.

**Vocabulary:** reclaim /rɪˈkleɪm/ thu hồi, strong /strɔŋ/ mạnh

**Grammar:** `There is no + danh từ` diễn tả việc không còn đường giữ.

### EN: What would you check after closing a view several times?

**VI:** Bạn sẽ kiểm tra gì sau khi đóng view nhiều lần?

**Answer:** I would compare heap snapshots taken after the same steps. Then I would look for old view objects and check what still holds them.

**Answer VI:** Tôi sẽ so các snapshot chụp sau cùng quy trình. Sau đó tôi tìm object của view cũ và kiểm tra nơi còn giữ chúng.

**Vocabulary:** snapshot /ˈsnæpˌʃɑt/ ảnh chụp trạng thái, hold /hoʊld/ giữ

**Grammar:** `Taken after the same steps` là cụm rút gọn bổ nghĩa cho `heap snapshots`.

### EN: Can you use a finalizer to close a socket on time?

**VI:** Có thể dùng finalizer để đóng socket đúng lúc không?

**Answer:** I would close the socket explicitly. A finalizer may run much later, and it may never run.

**Answer VI:** Tôi sẽ đóng socket tường minh. Finalizer có thể chạy rất muộn và cũng có thể không chạy.

**Vocabulary:** explicitly /ɪkˈsplɪsətli/ một cách tường minh, socket /ˈsɑkət/ socket

**Grammar:** `May + động từ nguyên mẫu` diễn tả khả năng chưa chắc xảy ra.

### EN: Why can a small typed array view keep a large file in memory?

**VI:** Vì sao view typed array nhỏ có thể giữ tệp lớn trong bộ nhớ?

**Answer:** The view still uses the original buffer. If I only need the header, I can copy those bytes into a new buffer.

**Answer VI:** View vẫn dùng buffer gốc. Nếu tôi chỉ cần header, tôi có thể copy các byte đó vào buffer mới.

**Vocabulary:** original /əˈrɪdʒənəl/ gốc, buffer /ˈbʌfɚ/ bộ đệm

**Grammar:** `Those bytes` trỏ tới nhóm byte của header vừa nêu.

### EN: What does a rising memory baseline suggest?

**VI:** Mức bộ nhớ nền tăng dần gợi ý điều gì?

**Answer:** It suggests that some objects may stay alive after the work ends. I would confirm it by repeating the same test and checking the paths to those objects.

**Answer VI:** Nó gợi ý một số object có thể còn sống sau khi công việc kết thúc. Tôi sẽ lặp cùng phép thử và kiểm các đường dẫn tới chúng.

**Vocabulary:** baseline /ˈbeɪsˌlaɪn/ mức nền, confirm /kənˈfɝm/ xác nhận

**Grammar:** `By + động từ dạng -ing` diễn tả phương pháp xác nhận.

### EN: How would you check if repeated copying is the slow part?

**VI:** Bạn kiểm tra copy lặp lại có phải phần làm chậm thế nào?

**Answer:** I would profile the workload and count how many items the loop copies. Then I would change the loop and measure the same input again.

**Answer VI:** Tôi sẽ profile workload và đếm số mục vòng lặp copy. Sau đó tôi sửa vòng lặp và đo lại với cùng đầu vào.

**Vocabulary:** repeated /rɪˈpitɪd/ lặp lại, measure /ˈmɛʒɚ/ đo

**Grammar:** `How many items the loop copies` là câu hỏi gián tiếp, dùng thứ tự chủ ngữ rồi động từ.

## quick-review

### Key concepts

- File, socket, timer và subscription có vòng đời cần quản lý tường minh. GC định thời điểm thu bộ nhớ theo engine.
- Reachability là cách giải thích vì sao object còn sống. Một đường mạnh từ root đủ để giữ nó, kể cả khi owner dự kiến đã đóng.

### Mechanisms

- Truy từ root qua entry, property và callback. Cắt một cạnh rồi kiểm xem còn đường khác hay không.
- WeakMap gắn metadata theo liveness của key. `WeakRef` và finalizer chỉ dùng cho hành vi có thể thiếu hoặc đến muộn.
- V8 phân thế hệ và có thể thu gom từng phần, song song hoặc concurrent. Đặc tả không cam kết thời điểm quan sát được của GC.

### Common mistakes

- Kết luận leak từ một peak hoặc chỉ nhìn RSS. Cần baseline tương đương và retainer để xác định loại dữ liệu đang giữ.
- Dùng `subarray` cho dữ liệu nhỏ cần sống lâu rồi vô tình giữ backing buffer lớn.

### Production solutions

- Chụp snapshot sau warm-up và sau nhiều chu kỳ tương đương. CPU profile và allocation sampling giúp xác nhận phần chi phí cấp phát.
- Test cleanup bằng số mục còn giữ, handle đã hủy hoặc quyền sở hữu đã được bỏ. Đo trước và sau khi đổi thuật toán copy.

### Interview keywords

- Reachability, GC root, retaining path, retained size, generational GC, weak reference, allocation churn, RSS.

### Câu hỏi đào sâu

- Nếu xóa entry cache mà retained size của payload vẫn lớn, còn đường nào từ root có thể giải thích kết quả?
- Nếu profile cho thấy GC bận nhưng snapshot ổn định, bạn chọn phép đo nào để tìm nơi cấp phát nhiều nhất?
