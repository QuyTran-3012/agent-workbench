Vì sao `.then()` thường chạy trước callback của `setTimeout(fn, 0)`? Vì sao `await` đã có kết quả vẫn đổi thứ tự log? Với kinh nghiệm làm cả giao diện lẫn API, bạn sẽ gặp cùng một câu hỏi ở hai phía: đoạn nào chạy ngay, đoạn nào được xếp lịch và ai còn chờ kết quả?

## objectives

- Dự đoán được thứ tự log có code đồng bộ, timer, Promise reaction và `queueMicrotask`.
- Giải thích được một lượt `await` trên native Promise đã fulfilled và đường đi riêng của thenable.
- Phân biệt được checkpoint của browser với hàng đợi `process.nextTick` của Node.js.
- Chọn được xử lý tuần tự, đồng thời hoặc giới hạn concurrency theo phụ thuộc giữa các tác vụ.
- Tái hiện được lỗi kết quả cũ ghi đè kết quả mới mà không dựa vào độ trễ mạng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| event loop | /ɪˈvɛnt lup/ | vòng lặp sự kiện | Host điều phối lượt thực thi, checkpoint và cơ hội render trong browser |
| task queue | /tæsk kju/ | hàng đợi tác vụ | Nơi HTML event loop chọn task đủ điều kiện chạy |
| microtask | /ˈmaɪkroʊˌtæsk/ | vi tác vụ | Công việc chạy khi host thực hiện microtask checkpoint |
| checkpoint | /ˈtʃɛkˌpɔɪnt/ | điểm kiểm tra | Điểm host xử lý hết hàng microtask, kể cả mục được thêm trong lúc xử lý |
| executor | /ɪɡˈzɛkjətɚ/ | hàm thực thi khởi tạo | Hàm constructor `Promise` gọi ngay với `resolve` và `reject` |
| reaction | /riˈækʃən/ | phản ứng | Bản ghi handler và Promise kết quả mà đặc tả dùng cho `.then()` |
| fulfill | /fʊlˈfɪl/ | hoàn tất với giá trị | Chuyển Promise sang trạng thái thành công |
| rejection | /rɪˈdʒɛkʃən/ | kết quả từ chối | Trạng thái thất bại có lý do đi kèm |
| thenable | /ˈðɛnəbəl/ | giá trị có phương thức `then` | Object có `then` gọi được và có thể được Promise tiếp nhận |
| continuation | /kənˌtɪnjuˈeɪʃən/ | phần thực thi tiếp | Đoạn async function tiếp tục sau `await` |
| starvation | /stɑrˈveɪʃən/ | trì hoãn do bị chiếm lượt | Task khác hoặc cơ hội render phải chờ công việc liên tục được bổ sung |

## fundamentals

### WHAT: Phân biệt task, microtask và trạng thái Promise

Trong browser, timer callback là một ví dụ về công việc chạy trong task. HTML mô tả các task source và cho mỗi event loop có một hoặc nhiều task queue. Host chọn queue có task chạy được, rồi chọn task chạy được cũ nhất trong queue đó. `queueMicrotask` đưa callback vào hàng microtask. Promise reaction từ `.then()` và phần tiếp tục của `await` đi qua Promise Jobs của ECMAScript, được browser đưa vào hàng microtask. Call stack đồng bộ xem bài 1.1. [HTML, Event loops](https://html.spec.whatwg.org/multipage/webappapis.html#event-loops)

Promise có ba trạng thái `pending`, `fulfilled` và `rejected`. `Settled` gồm hai trạng thái sau. `resolve(otherPromise)` có thể khóa kết quả theo `otherPromise` trong khi Promise bên ngoài vẫn pending. Executor của `new Promise(...)` chạy ngay. `.then()` đăng ký reaction và trả về một Promise mới. Khi handler chạy, giá trị trả về sẽ resolve Promise mới, còn lỗi ném ra sẽ reject Promise mới.

### WHY: Thứ tự bắt đầu và thứ tự hoàn thành là hai dữ kiện riêng

Một handler bấm nút có thể khởi động I/O rồi trả quyền điều khiển. Kết quả được xử lý sau, khi Promise settles và reaction được chạy. Giữa hai lần `await`, thao tác mới có thể thay dữ liệu đang hiển thị. Khi debug, ghi cả ID của thao tác và thời điểm bắt đầu, kết thúc, ghi state. Một log theo thứ tự hoàn thành chưa cho biết kết quả nào có quyền ghi vào UI.

### HOW: Chạy đoạn đồng bộ trước rồi theo lịch của host

Khi một callback từ host trở về và việc dọn dẹp sau chạy script thấy JavaScript execution context stack đã rỗng, browser thực hiện microtask checkpoint. Có thêm checkpoint trong vòng xử lý event loop sau task. Vì vậy checkpoint có thể nằm giữa hai callback do browser gọi trong cùng task. Lời gọi hàm lồng trong JavaScript vẫn nằm trên một stack đang chạy. Khi tự gọi `dispatchEvent()` từ JavaScript, caller vẫn trên stack lúc từng listener trả về. Ở checkpoint, host tiếp tục lấy microtask cho đến khi hàng rỗng, kể cả microtask vừa được thêm. Browser cân nhắc render ở cơ hội phù hợp. [HTML, Clean up after running script](https://html.spec.whatwg.org/multipage/webappapis.html#clean-up-after-running-script), [HTML, Perform a microtask checkpoint](https://html.spec.whatwg.org/multipage/webappapis.html#perform-a-microtask-checkpoint)

### Khi nào dùng, khi nào không

- Dùng `await` nối các bước có phụ thuộc dữ liệu. Khi các lời gọi độc lập, khởi động cùng lượt và gom kết quả theo hợp đồng lỗi cần dùng.
- Dùng `queueMicrotask` để hoãn một bước nhẹ đến sau đoạn đồng bộ hiện tại. Nếu cần nhường chỗ cho input, timer hay render, chia việc qua các task thích hợp hoặc đưa việc CPU nặng sang worker.
- Dùng `AbortController` với API hỗ trợ hủy. Kiểm tra quyền ghi kết quả riêng nếu callback có thể đã qua bước hủy hoặc nguồn dữ liệu không hỗ trợ hủy.

### Hiểu lầm thường gặp

- `setTimeout(fn, 0)` đặt ngưỡng chờ. Callback còn cần được host chọn chạy sau khi đủ điều kiện.
- `Promise.all` gom kết quả của các công việc được cung cấp. Việc gọi hàm trong biểu thức đối số thường là chỗ bắt đầu tác vụ.
- `await` dừng phần thực thi của async function hiện tại. Code đồng bộ phía trước lần `await` vẫn chiếm lượt đang chạy.

## internals

Xét async function gọi `await p` với `p = Promise.resolve("ready")`, một native Promise đã fulfilled, tạo bằng chính constructor `%Promise%` của realm đang chạy. Caller xếp thêm `queueMicrotask` ngay sau khi gọi hàm.

| Bước | Cơ chế đặc tả hoặc host | Hệ quả quan sát |
|---|---|---|
| 1. Gọi hàm async | Hàm có Promise kết quả riêng và chạy thân đến `await` | Code trước `await` in log trong lượt hiện tại |
| 2. Chuẩn hóa toán hạng | `Await` dùng `PromiseResolve(%Promise%, p)` và dùng lại `p` khi constructor khớp | Trường hợp này không có job tiếp nhận thenable |
| 3. Đăng ký phần tiếp tục | `PerformPromiseThen` gặp Promise đã fulfilled và enqueue reaction job | Job tiếp tục đã được xếp trước microtask mà caller sắp tạo |
| 4. Tạm dừng | Context của hàm async được treo và caller chạy tiếp | Caller có thể in log và xếp thêm `queueMicrotask` |
| 5. Chạy checkpoint | Reaction tiếp tục hàm async, rồi đến microtask của caller | Phần sau `await` chạy sau code đồng bộ và trước microtask xếp sau nó |

Với native Promise cùng constructor đang pending, reaction chờ Promise settle. Sau khi settle, phần tiếp tục vẫn chạy qua một lượt microtask của chính nó. Một lượt ở đây là một job trong hàng, không phải một vòng event loop hay một checkpoint mới. Với object thenable thông thường, resolve đọc property `then` trong lượt hiện tại. Nếu `then` gọi được, một job riêng gọi nó để tiếp nhận kết quả, rồi reaction mới chạy sau khi Promise bọc được settle. Promise từ realm khác hoặc subclass có constructor khác cũng có thể đi qua đường bọc. [ECMAScript, Await](https://tc39.es/ecma262/multipage/control-abstraction-objects.html#await), [ECMAScript, PromiseResolve](https://tc39.es/ecma262/multipage/control-abstraction-objects.html#sec-promise-resolve)

Khi đọc một chuỗi `.then(a).then(b)`, đánh dấu Promise trung gian. `b` chỉ sẵn lịch khi Promise trung gian settle. Nếu `a` trả Promise pending, chuỗi phải chờ kết quả của Promise đó. Nếu `a` khởi động tác vụ rồi bỏ qua `return`, Promise trung gian fulfilled với `undefined` và `b` có thể chạy trước tác vụ vừa khởi động.

### Mô hình đơn giản hóa và implementation thực tế

Hai hàng «task → checkpoint microtask» đủ để giải đa số bài log browser. Với Node.js 22, libuv có các phase như poll và check. Node xử lý hàng `process.nextTick` riêng, rồi xử lý microtask ở điểm Node lấy lại quyền điều khiển sau callback. `process.nextTick` là API riêng của Node.js. Ở đầu file CommonJS, next tick đã xếp thường chạy trước Promise reaction cùng được xếp ở đó. Top-level ESM đang được đánh giá trong luồng microtask, nên Promise reaction và `queueMicrotask` được xếp ở đó có thể chạy trước `process.nextTick`. Xem bài 4.1 cho phase và I/O của Node. [Node.js 22, `queueMicrotask` và `process.nextTick`](https://nodejs.org/docs/latest-v22.x/api/process.html#when-to-use-queuemicrotask-vs-processnexttick)

## workflow

```flow
title: Lần thứ tự log của timer và Promise
Chạy script | Chạy executor và các lệnh log đồng bộ trong script.
Ghi lịch | Đánh dấu timer đang chờ. Xếp reaction đã sẵn sàng vào cột microtask.
Rời callback | Khi stack rỗng tại điểm checkpoint, lấy microtask đầu hàng.
Rút hết microtask | Ghi các microtask mới vào cuối hàng cho đến khi hàng rỗng.
Chọn lượt kế | Sau ngưỡng chờ, host xếp task của timer. Khi task được chọn, chạy callback rồi xét checkpoint tiếp.
```

Đọc từ trên xuống. Giữ một cột log và hai cột lịch. Với Promise pending, ghi handler cạnh Promise và chỉ chuyển sang hàng microtask khi nó settle. Nếu đang xét callback lồng, đánh dấu còn caller nào trên stack trước khi rút hàng.

Trong simulator `event-loop`, thử một đoạn có log đồng bộ, timer, `.then()` và microtask tạo thêm microtask. Simulator đưa timer 0 ms thẳng vào hàng task để minh họa thứ tự. Trước khi bước tiếp, đoán mục kế tiếp và kiểm xem mục mới nằm ở cuối hàng nào. Dùng ví dụ 2 dưới đây khi cần tách riêng hành vi của `await` và thenable.

## code

### Ví dụ 1: Reaction thêm việc trong checkpoint

Một callback Promise xếp thêm microtask sau khi timer đã được đặt lịch.

```js run
console.log("start");
setTimeout(() => console.log("timer"), 0);
new Promise((resolve) => {
  console.log("executor");
  resolve();
}).then(() => {
  console.log("reaction");
  queueMicrotask(() => console.log("nested"));
});
queueMicrotask(() => console.log("queued"));
console.log("end");
```
```output
start
executor
end
reaction
queued
nested
timer
```

Executor chạy ngay. `.then()` gặp Promise đã fulfilled nên xếp reaction trước `queued`. Khi reaction chạy, `queued` đang ở đầu phần hàng còn lại. `nested` vào sau nó. Timer được gọi sau cả ba microtask.

**Lỗi thường gặp** Đưa executor vào hàng microtask khi tính output hoặc xếp `nested` chen trước `queued`.

**Ứng dụng production** Khi một cập nhật xuất hiện trước timer dùng để kiểm tra trạng thái, ghi rõ đoạn cập nhật được xếp từ Promise hay từ timer.

### Ví dụ 2: Await trên native Promise và trên thenable

Hai async function có cùng thân và đều nhận kết quả ngay khi cơ chế giải quyết Promise gọi tới nguồn.

```js run
async function read(label, value) {
  console.log(label, "enter");
  console.log(label, await value);
}

read("native", Promise.resolve("ready"));
read("thenable", {
  then(resolve) {
    console.log("call then");
    resolve("ready");
  },
});
queueMicrotask(() => console.log("marker"));
console.log("sync end");
```
```output
native enter
thenable enter
sync end
native ready
call then
marker
thenable ready
```

`native` xếp trực tiếp reaction tiếp tục. `thenable` xếp job gọi `then`. Khi job đó gọi `resolve`, reaction tiếp tục được thêm sau `marker`, vốn đã có trong hàng.

**Lỗi thường gặp** Suy thứ tự từ việc cả hai cùng trả chuỗi `ready`. Cần xét thủ tục chuẩn hóa toán hạng.

**Ứng dụng production** Khi đổi adapter từ native Promise sang object có `then`, kiểm các cam kết về thứ tự ở API. Kiểm kết quả cuối bằng việc chờ Promise mà API trả, thay vì đếm số microtask.

### Ví dụ 3: Hàng microtask được rút giữa hai callback timer

Timer thứ hai được đăng ký trong timer đầu tiên để thứ tự hai callback không dựa vào timer có cùng deadline.

```js run
setTimeout(() => {
  console.log("timer A");
  setTimeout(() => console.log("timer B"), 0);
  queueMicrotask(() => console.log("after A"));
  console.log("A returns");
}, 0);
```
```output
timer A
A returns
after A
timer B
```

`queueMicrotask` chờ timer A trả về. Host xử lý nó trước khi gọi timer B. Trường hợp hai listener được gọi đồng bộ bởi cùng một `dispatchEvent()` từ JavaScript có stack khác, như phần fundamentals mô tả.

**Lỗi thường gặp** Chờ đến khi mọi callback timer xong mới rút microtask, hoặc tưởng microtask chen ngang phần còn lại của timer A.

**Ứng dụng production** Kiểm thứ tự cập nhật gộp qua callback bằng một marker bên trong callback. Cách đó tách hành vi của scheduler khỏi độ trễ timer đo được trên máy.

## comparison

| Cách phối hợp | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `await` lần lượt | Thấy rõ bước nào cần kết quả bước trước, tải đồng thời thấp | Công việc độc lập phải chờ nhau, lỗi sớm bỏ qua các bước sau | Lấy metadata trước khi tải dữ liệu theo key |
| `Promise.all` | Giữ thứ tự kết quả theo input, Promise tổng reject ngay khi nhận rejection đầu | Công việc đã chạy vẫn có thể tiếp tục, tải tăng nếu khởi động cả lô | Các truy vấn độc lập và mọi kết quả đều bắt buộc |
| `Promise.allSettled` | Giữ kết quả thành công và thất bại theo vị trí input | Chờ cả mục chậm nhất, caller phải xử lý từng trạng thái | Import lô cần báo cáo từng bản ghi |
| Giới hạn concurrency | Chặn số tác vụ đang chạy theo sức chứa đã chọn | Cần hàng chờ, chính sách lỗi và cách hủy phù hợp | Khối lượng đầu vào lớn hoặc upstream có quota |

| Cách xếp lịch | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `queueMicrotask` | Đặt callback sau stack hiện tại, trước task tiếp khi có checkpoint | Chuỗi dài có thể trì hoãn render và input | Gom một cập nhật nhẹ |
| Task qua timer | Cho host cơ hội xử lý công việc khác giữa các lượt | Có ngưỡng chờ và có thể chạy muộn | Chia đợt công việc đồng bộ không gấp |

## questions

### Q: Event loop là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Event loop là cách host điều phối công việc khi JavaScript đang chạy và khi nó trả quyền điều khiển. Trên browser, tôi sẽ vẽ task và microtask riêng. Timer chạy trong task, còn phần tiếp theo của Promise chạy ở checkpoint microtask.

**Sâu:** HTML có nhiều task source và có thể có nhiều task queue. Host chọn task đủ điều kiện, xử lý microtask ở các checkpoint, rồi cân nhắc cập nhật render khi có cơ hội. **Bẫy follow-up.** Một callback có thể chạy cả đoạn đồng bộ dài trước khi host lấy lại quyền điều khiển.

### Q: Task và microtask khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Callback timer đợi một task được chọn. Một Promise reaction đã sẵn sàng chờ checkpoint microtask. Tại checkpoint, host xử lý hết hàng microtask, gồm cả việc mới được thêm, trước khi tiếp tục chọn task.

**Sâu:** Với callback do host gọi, stack rỗng sau callback là điều kiện quan trọng ở bước dọn dẹp script. Một task có thể chứa hơn một callback. **Bẫy follow-up.** Nếu gọi hai hàm đồng bộ từ một hàm khác, stack của caller còn đó nên không có checkpoint xen giữa chỉ vì hàm thứ nhất trả về.

### Q: Promise là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Promise đại diện cho kết quả có thể chưa sẵn sàng. Nó bắt đầu pending rồi có thể fulfilled với giá trị hoặc rejected với lý do. Tôi dùng `.then()` hoặc `await` để nối phần xử lý kết quả.

**Sâu:** Executor chạy ngay khi tạo Promise. `resolve` có thể khóa kết quả theo một Promise khác. Promise ngoài có thể vẫn pending dù nguồn đã settle, vì việc tiếp nhận kết quả đi qua các Promise job. **Bẫy follow-up.** Lần `reject` gọi sau lần `resolve` đầu tiên không giành lại kết quả.

### Q: Async và await hoạt động thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Gọi hàm async cho tôi một Promise và chạy thân hàm ngay đến lần `await` đầu. Phần sau `await` được tiếp tục qua reaction khi kết quả sẵn sàng. Kể cả Promise đã fulfilled, đoạn đó vẫn chạy sau code đồng bộ hiện tại.

**Sâu:** `Await` chuẩn hóa giá trị qua `%Promise%`, rồi thiết lập reaction để đưa giá trị vào biểu thức hoặc ném lý do reject tại điểm `await`. Native Promise cùng constructor đã fulfilled xếp một job tiếp tục. **Bẫy follow-up.** Thenable có thể cần thêm job để gọi `then` trước.

### Q: Promise.all và Promise.allSettled khác nhau thế nào?
> type: practical | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Tôi lấy `all` khi cần đủ kết quả mới đi tiếp. Một mục reject thì Promise tổng reject. Tôi lấy `allSettled` khi cần kết quả từng mục, kể cả mục lỗi, chẳng hạn để báo trạng thái một lô.

**Sâu:** Cả hai trả kết quả dạng mảng theo thứ tự input ở đường fulfilled. `allSettled` gói kết quả mỗi mục bằng `status` và `value` hoặc `reason`. **Bẫy follow-up.** `all` reject sớm không tự hủy I/O đã được gọi trước đó.

### Q: `setTimeout(fn, 0)` có đợi đúng 0 mili giây không?
> type: mechanism | difficulty: junior | priority: P0 | skills: javascript | project: -

**Ngắn:** Số `0` là yêu cầu hẹn giờ, còn thời điểm callback chạy phụ thuộc vào host. Callback phải chờ hết đoạn đang chạy, qua các checkpoint cần thiết và đến lượt task tương ứng.

**Sâu:** HTML còn áp giới hạn tối thiểu cho các timer lồng đủ sâu và host có thể trì hoãn thêm. Luồng chính bận làm ngưỡng chờ đã qua từ lâu trước khi callback chạy. **Bẫy follow-up.** `setTimeout(fn, 0)` chuyển độ trễ cho scheduler và gọi `fn` khi đến lượt. Muốn truyền đối số cho `fn`, đặt chúng sau đối số độ trễ. [HTML, Timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timers)

### Q: Promise truyền lỗi thế nào khi handler trong then ném exception?
> type: mechanism | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Promise do `.then()` trả về sẽ reject bằng lỗi handler ném. Tôi đặt `catch` trên chuỗi kết quả để bắt lỗi ở bước đó. `try/catch` quanh chỗ đăng ký handler chỉ bắt lỗi đồng bộ ở chỗ đăng ký.

**Sâu:** Với `p.then(onSuccess, onFailure)`, `onFailure` xử lý rejection từ `p`. Nếu `onSuccess` tự ném, Promise kết quả mới reject. `p.then(onSuccess).catch(onFailure)` đặt handler lỗi ở đúng Promise đó. **Bẫy follow-up.** Một `catch` trả giá trị bình thường sẽ cho chuỗi sau đi tiếp ở trạng thái fulfilled.

### Q: Khi nào cần giới hạn số tác vụ async đang chạy?
> type: production | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Nếu số phần tử do người dùng quyết định, tôi sẽ đặt giới hạn số request đang chạy. Như vậy một lô lớn vẫn tiến đều, trong khi connection, bộ nhớ và quota có mức tải dễ kiểm soát hơn.

**Sâu:** Với đầu vào nhỏ cố định, có thể khởi động cùng lúc. Với đầu vào lớn, lấy mục mới khi một slot xong và đo tài nguyên để chọn mức phù hợp. **Bẫy follow-up.** Giới hạn số request cùng lúc khác với giới hạn số request mỗi giây. Request rất nhanh vẫn có thể vượt rate limit.

### Q: Vì sao `await Promise.resolve()` trong vòng lặp vẫn làm UI đứng?
> type: production | difficulty: middle | priority: P0 | skills: javascript | project: -

**Ngắn:** Mỗi `await` đó chỉ đưa phần sau vào hàng microtask. Nếu vòng lặp cứ xếp tiếp, host vẫn ở trong checkpoint nên input và render còn phải chờ. Tôi sẽ chia thành từng đợt qua task hoặc dùng worker cho phần tính toán nặng.

**Sâu:** Đo trên Performance trace, nhìn đoạn thời gian giữa các cơ hội xử lý input và kiểm tra công việc chạy liên tục trong checkpoint. **Bẫy follow-up.** Việc chia task cải thiện cơ hội phản hồi nhưng phụ thuộc lịch host. Worker còn có chi phí đưa dữ liệu qua ranh giới.

### Q: `process.nextTick` có luôn chạy trước `queueMicrotask` không?
> type: follow-up | difficulty: senior | priority: P0 | skills: javascript | project: -

**Ngắn:** Tôi cần biết đoạn code đang chạy ở đâu. Trong callback thông thường của Node, hàng next tick được xử lý trước hàng microtask ở điểm Node lấy lại quyền điều khiển. Top-level ESM đang chạy trong luồng microtask nên có thể thấy thứ tự đảo lại.

**Sâu:** Node 22 xử lý `process.nextTick` bằng hàng riêng. Khi đang rút microtask, một `nextTick` tạo từ microtask không ngắt giữa hàng đang chạy. **Bẫy follow-up.** Đề hỏi browser thì không có API `process.nextTick` của Node. [Node.js 22, lịch `nextTick` và microtask](https://nodejs.org/docs/latest-v22.x/api/process.html#when-to-use-queuemicrotask-vs-processnexttick)

## cases

### Case: Kết quả tìm kiếm cũ ghi đè truy vấn mới
> group: race-condition | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Mỗi lần đổi bộ lọc, UI tải kết quả mới. Hai request đang chờ cùng lúc và UI cần hiển thị truy vấn mới nhất.

#### Symptom
Kết quả `AB` hiện trước. Sau đó `A` trả về và thay nội dung, dù trường lọc vẫn là `AB`.

#### Root Cause
Mỗi lần gọi `search` ghi `visible` ngay khi request của nó resolve. Quyền ghi đang phụ thuộc hoàn toàn vào thứ tự hoàn thành.

#### Reproduction
Chạy từng block như file `.mjs` riêng. Gọi `A` rồi `AB`, chủ động resolve `AB` trước. Hai bản dùng cùng fixture và thứ tự trả kết quả.

#### Debugging
Log mã truy vấn lúc bắt đầu và lúc ghi state. So `id` của lần hoàn thành với `latest` ngay sau `await`.

#### Tools
Node.js cho fixture Promise điều khiển được. Network panel dùng để đối chiếu thứ tự response khi đo trên browser.

#### Solution
Chỉ ghi state nếu ID của lần gọi vẫn bằng ID mới nhất của ô tìm kiếm.

#### Code Before
```js run
const pending = new Map();
let visible;
let latest = 0;

async function search(query) {
  const id = ++latest;
  const result = await new Promise((resolve) => pending.set(query, resolve));
  visible = result;
}

const old = search("A");
const recent = search("AB");
pending.get("AB")("AB");
await recent;
console.log(visible);
pending.get("A")("A");
await old;
console.log(visible);
```
```output
AB
A
```

#### Code After
```js run
const pending = new Map();
let visible;
let latest = 0;

async function search(query) {
  const id = ++latest;
  const result = await new Promise((resolve) => pending.set(query, resolve));
  if (id === latest) visible = result;
}

const old = search("A");
const recent = search("AB");
pending.get("AB")("AB");
await recent;
console.log(visible);
pending.get("A")("A");
await old;
console.log(visible);
```
```output
AB
AB
```

#### Trade-off
Request cũ vẫn tiêu tốn tài nguyên. Hủy được thì hủy thêm. Cùng quy tắc ID cần áp dụng cho lỗi và cờ loading nếu các giá trị ấy cũng thuộc truy vấn hiện hành.

#### Prevention
Trong test đặt thứ tự trả về bằng deferred Promise. Thử cả đường request cũ lỗi sau khi request mới đã thành công.

#### Interview Answer
Tôi sẽ đảo thứ tự response trong test để xem lỗi có lặp lại không. Ở đây request trả sau giành quyền ghi state dù người dùng đã đổi truy vấn. Tôi sẽ gắn ID theo lần gọi và chỉ ghi kết quả của ID đang hiện hành.

### Case: Hàng đợi export báo xong khi upload còn pending
> group: reliability | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Một hàm dựng file, khởi động upload rồi trả Promise cho lớp điều phối cập nhật trạng thái.

#### Symptom
Sau khi caller chờ `exportFile()`, cờ `uploaded` vẫn là `false`. Chỉ khi chờ thêm chính tác vụ upload thì cờ mới là `true`.

#### Root Cause
Handler đầu gọi `upload()` rồi rơi khỏi thân hàm. Promise chuỗi fulfilled với `undefined` trong khi upload chờ `permission`.

#### Reproduction
Chạy từng file `.mjs`. Timer của fixture cấp quyền upload ở lượt sau. Đọc cờ ngay sau khi chờ `exportFile()` và sau khi chờ `uploadDone`.

#### Debugging
Dừng ở dòng cuối handler và xem giá trị nó trả. Đặt marker lúc quyền upload được cấp và lúc caller nhận kết quả.

#### Tools
Node debugger với async stack và output checkpoint trong fixture.

#### Solution
Trả Promise `upload()` từ handler để người gọi chờ đúng ranh giới hoàn thành.

#### Code Before
```js run
let uploaded = false;
let uploadDone;
const permission = new Promise((resolve) => setTimeout(resolve, 0));

function upload() {
  uploadDone = permission.then(() => { uploaded = true; });
  return uploadDone;
}

function exportFile() {
  return Promise.resolve("file").then(() => {
    upload();
  });
}

await exportFile();
console.log("export finished:", uploaded);
await uploadDone;
console.log("upload finished:", uploaded);
```
```output
export finished: false
upload finished: true
```

#### Code After
```js run
let uploaded = false;
let uploadDone;
const permission = new Promise((resolve) => setTimeout(resolve, 0));

function upload() {
  uploadDone = permission.then(() => { uploaded = true; });
  return uploadDone;
}

function exportFile() {
  return Promise.resolve("file").then(() => {
    return upload();
  });
}

await exportFile();
console.log("export finished:", uploaded);
await uploadDone;
console.log("upload finished:", uploaded);
```
```output
export finished: true
upload finished: true
```

#### Trade-off
Lời gọi chờ upload lâu hơn là đúng với hợp đồng báo đã xuất xong. Nếu sản phẩm chỉ hứa đã nhận job, trả ID job và đưa lỗi upload vào trạng thái job.

#### Prevention
Test caller chưa nhận kết quả khi upload bị giữ pending. Thêm đường upload reject để xác nhận lỗi đến lớp điều phối.

#### Interview Answer
Tôi sẽ kiểm tra Promise nào mà caller đang chờ. Callback ở đây khởi động upload rồi kết thúc ngay, nên chuỗi báo xong sớm. Trả Promise upload giúp cả trạng thái hoàn thành lẫn lỗi đi qua đúng đường.

### Case: Hai tài nguyên độc lập bị tải nối tiếp
> group: performance | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Màn hình cần hai tài nguyên độc lập. Hàm tổng hợp chỉ dùng kết quả sau khi có cả hai.

#### Symptom
Log `end regions` xuất hiện trước `start tags`. Khi request vùng bị chậm, request tag chưa được gửi.

#### Root Cause
`await load("regions")` dừng hàm trước khi biểu thức gọi `load("tags")` được đánh giá.

#### Reproduction
Chạy từng block như `.mjs`. `await` bên trong fixture tạo điểm chờ ổn định. So thứ tự log `start` và `end`.

#### Debugging
Đánh dấu nơi gọi fetch và nơi chờ. Xác nhận request tag không đọc kết quả vùng và thao tác tổng hợp vẫn cần cả hai.

#### Tools
Network waterfall trên UI, log theo tên request và fixture Promise trên Node.js.

#### Solution
Gọi hai hàm trong cùng biểu thức và `await Promise.all` cho kết quả tổng hợp.

#### Code Before
```js run
async function load(name) {
  console.log("start", name);
  await Promise.resolve();
  console.log("end", name);
  return name;
}

const values = [await load("regions"), await load("tags")];
console.log(values.join(","));
```
```output
start regions
end regions
start tags
end tags
regions,tags
```

#### Code After
```js run
async function load(name) {
  console.log("start", name);
  await Promise.resolve();
  console.log("end", name);
  return name;
}

const values = await Promise.all([load("regions"), load("tags")]);
console.log(values.join(","));
```
```output
start regions
start tags
end regions
end tags
regions,tags
```

#### Trade-off
Hai request cùng tồn tại và có thể tăng tải tức thời. Nếu lỗi ở request đầu phải ngăn side effect request sau, thứ tự tuần tự có ý nghĩa nghiệp vụ.

#### Prevention
Kiểm tra hai request đã được gọi trước khi resolve request đầu. Ghi rõ cả hai là dữ liệu bắt buộc để dùng chính sách lỗi của `all`.

#### Interview Answer
Tôi sẽ nhìn thời điểm gửi request trước. Nếu request thứ hai chỉ bắt đầu sau khi cái đầu trả về và hai đầu vào độc lập, tôi cho chúng bắt đầu cùng lượt. Sau đó tôi chờ cả hai để giữ hợp đồng của màn hình.

### Case: Fallback của bộ đọc cấu hình không bắt được lỗi từ kho từ xa
> group: reliability | tech: javascript | priority: P0 | project: -

#### Scenario
Case minh họa: Hàm async đọc cấu hình và có fallback cục bộ khi nguồn từ xa reject.

#### Symptom
Caller nhận lỗi `offline` và nhánh fallback không chạy.

#### Root Cause
`return readRemote()` hoàn tất đường `try` bằng giá trị Promise. Promise trả về của hàm async tiếp nhận rejection sau đó. Rejection chưa được ném trong `try`.

#### Reproduction
Chạy hai block dưới dạng `.mjs`. Nguồn từ xa giả lập cùng một Promise rejection. Bản sau phải in giá trị fallback ở caller.

#### Debugging
Đặt breakpoint ở `catch` cục bộ và `catch` của caller. Kiểm tra lỗi có được chuyển thành exception ở bên trong `try` hay không.

#### Tools
Node debugger và fixture `Promise.reject` cố định cho đường lỗi.

#### Solution
`return await readRemote()` để rejection xuất hiện như lỗi tại biểu thức `await` bên trong `try`.

#### Code Before
```js run
function readRemote() {
  return Promise.reject(new Error("offline"));
}

async function readSettings() {
  try {
    return readRemote();
  } catch {
    return "local";
  }
}

try {
  console.log(await readSettings());
} catch (error) {
  console.log(error.message);
}
```
```output
offline
```

#### Code After
```js run
function readRemote() {
  return Promise.reject(new Error("offline"));
}

async function readSettings() {
  try {
    return await readRemote();
  } catch {
    return "local";
  }
}

try {
  console.log(await readSettings());
} catch (error) {
  console.log(error.message);
}
```
```output
local
```

#### Trade-off
Fallback rộng có thể che lỗi lập trình hoặc lỗi cấu hình. Với dịch vụ thật, xác định lỗi nào được dùng fallback và lỗi nào cần truyền tiếp.

#### Prevention
Test cả trường hợp hàm đọc ném đồng bộ và trường hợp trả Promise rejected. Xác nhận đường thành công vẫn trả cấu hình từ xa.

#### Interview Answer
Tôi sẽ xem lỗi được ném ở đâu. Khi trả thẳng Promise, khối `try` đã xong lúc rejection truyền đến caller. Tôi dùng `await` ngay trong `try` để fallback có cơ hội xử lý rejection đó.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| JavaScript | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc phong cách JavaScript/TypeScript. | Có minh chứng dự án | Dẫn chứng cho việc viết quy tắc. Kiến thức bổ trợ phỏng vấn về cách review đường truyền lỗi, Promise bị bỏ quên và quyền ghi kết quả async. |

## english

### EN: When does a Promise executor run?

**VI:** Executor của Promise chạy khi nào?

**Answer:** It runs when we create the Promise. A handler passed to `then` runs later in a microtask.

**Answer VI:** Nó chạy lúc tạo Promise. Handler truyền cho `then` chạy sau trong một microtask.

**Vocabulary:** executor /ɪɡˈzɛkjətɚ/ hàm thực thi khởi tạo, later /ˈleɪtɚ/ sau đó

**Grammar:** `When we create the Promise` nêu thời điểm của động từ `runs`.

### EN: Does await continue right away if the Promise is fulfilled?

**VI:** `await` có tiếp tục ngay nếu Promise đã fulfilled không?

**Answer:** No. The code after `await` runs in a microtask. The code that called the async function can continue first.

**Answer VI:** Không. Code sau `await` chạy trong microtask. Code gọi hàm async có thể tiếp tục trước.

**Vocabulary:** fulfilled /fʊlˈfɪld/ đã hoàn tất thành công, continue /kənˈtɪnju/ tiếp tục

**Grammar:** `That called the async function` bổ nghĩa cho `the code`.

### EN: Why can a long microtask chain delay rendering?

**VI:** Vì sao chuỗi microtask dài có thể làm render chậm?

**Answer:** The browser keeps running microtasks until the queue is empty. If each one adds more work, rendering has to wait.

**Answer VI:** Browser tiếp tục chạy microtask đến khi hàng rỗng. Nếu mỗi microtask đều thêm công việc, render phải chờ.

**Vocabulary:** empty /ˈɛmpti/ rỗng, rendering /ˈrɛndərɪŋ/ kết xuất giao diện

**Grammar:** `Until` xác định thời điểm kết thúc của `keeps running`.

### EN: What happens to other requests when Promise.all rejects?

**VI:** Các request khác ra sao khi `Promise.all` reject?

**Answer:** The combined Promise rejects. Requests that already started can still finish. I would cancel them separately if the API supports it.

**Answer VI:** Promise tổng reject. Request đã chạy vẫn có thể hoàn thành. Tôi sẽ hủy chúng riêng nếu API hỗ trợ.

**Vocabulary:** combined /kəmˈbaɪnd/ đã gom, cancel /ˈkænsəl/ hủy

**Grammar:** `Can still + động từ` diễn tả một khả năng còn tồn tại dù có sự kiện khác.

### EN: How would you stop an old response from replacing a new result?

**VI:** Bạn ngăn response cũ thay kết quả mới thế nào?

**Answer:** I would give each request an ID. Before I update the screen, I would check that the ID still belongs to the latest request.

**Answer VI:** Tôi sẽ cấp một ID cho mỗi request. Trước khi cập nhật màn hình, tôi sẽ kiểm tra ID còn thuộc request mới nhất hay không.

**Vocabulary:** response /rɪˈspɑns/ phản hồi, latest /ˈleɪtəst/ mới nhất

**Grammar:** `Before I update the screen` đặt bước kiểm tra trước bước ghi UI.

### EN: Why would you use return await inside this try block?

**VI:** Vì sao bạn dùng `return await` trong khối `try` này?

**Answer:** I want the local `catch` to handle a rejection. With `await`, the rejection becomes an error at that point inside the `try` block.

**Answer VI:** Tôi muốn `catch` tại chỗ xử lý rejection. Khi có `await`, rejection thành lỗi ngay tại điểm đó trong `try`.

**Vocabulary:** handle /ˈhændəl/ xử lý, rejection /rɪˈdʒɛkʃən/ trạng thái từ chối

**Grammar:** `Want + danh từ + to + động từ` nêu điều người nói muốn đối tượng thực hiện.

## quick-review

### Key concepts

- Task thuộc lịch host. Promise reaction là job được host tích hợp vào lịch microtask. Executor của constructor Promise chạy ngay.
- Promise có ba trạng thái. Resolve theo Promise khác có thể khóa kết quả khi trạng thái còn pending.

### Mechanisms

- Ở checkpoint, lấy microtask đầu hàng, chạy và lặp tới khi rỗng. Một callback host trả về với stack rỗng có thể kích hoạt checkpoint ngay trong một task.
- `await` native Promise cùng constructor đã fulfilled xếp một job tiếp tục. Thenable thông thường cần job gọi `then` trước khi reaction có thể chạy.
- Node có hàng next tick riêng. Khi đọc ví dụ, đánh dấu vị trí đang chạy, nhất là top-level ESM.

### Common mistakes

- Coi timer `0` là lời hẹn đúng thời điểm hoặc dùng `await Promise.resolve()` để chờ render.
- Quên `return` khi handler khởi động công việc con, hoặc đặt `catch` trên nhầm Promise.

### Production solutions

- Dùng ID để kiểm quyền ghi state. Kiểm thứ tự ngược bằng Promise điều khiển được, bao gồm cả đường lỗi và loading.
- Chạy đồng thời công việc độc lập khi tải cho phép. Chọn cách gom theo hợp đồng lỗi, đặt giới hạn nếu kích thước lô biến động.

### Interview keywords

- Task source, microtask checkpoint, Promise reaction, thenable assimilation, rejection propagation, concurrency limit.

### Câu hỏi đào sâu

- Khi `.then()` trả một Promise từ realm khác, cần xét điểm nào trước khi nói reaction tiếp theo được xếp?
- Nếu listener được gọi khi một caller JavaScript còn trên stack, điều kiện checkpoint khác ra sao so với click thực do browser phân phối?
