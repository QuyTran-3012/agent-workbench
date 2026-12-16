Khi một endpoint đọc file chậm, điều gì đang chờ trong libuv và điều gì đang chiếm luồng chạy JavaScript? Bài này nối các khái niệm bất đồng bộ ở bài 1.3 với cách Node.js thực thi callback, đánh thức event loop và chia sẻ thread pool. Đây là phần kiến thức bổ trợ để giải thích hành vi runtime khi phỏng vấn về ứng dụng Node.js trong CV.

## objectives

- Chỉ ra vai trò của V8, các binding của Node, libuv và hệ điều hành trong một lần đọc file hoặc nhận dữ liệu mạng.
- Dự đoán thứ tự của next tick, microtask, timer và immediate khi biết chúng được đặt lịch ở đâu.
- Phân loại được API nào dùng thread pool và vì sao tăng pool có thể không giảm độ trễ.
- Chọn phép đo phân biệt JavaScript chiếm loop, pool bận và dịch vụ bên ngoài phản hồi chậm.
- Sửa một chuỗi công việc làm I/O thiếu lượt chạy và kiểm chứng lại bằng thứ tự callback.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| runtime | /ˈrʌnˌtaɪm/ | môi trường chạy | Node cung cấp API và tích hợp engine với hệ điều hành |
| JavaScript engine | /ˈdʒɑvəˌskrɪpt ˈɛndʒən/ | bộ thực thi JavaScript | V8 thực thi mã và quản lý bộ nhớ JavaScript |
| bytecode | /ˈbaɪtˌkoʊd/ | mã byte | Dạng lệnh Ignition có thể diễn giải |
| event loop | /ɪˈvɛnt ˌlup/ | vòng lặp sự kiện | Điều phối I/O và các callback theo lượt |
| phase | /feɪz/ | pha | Nhóm bước xử lý có vị trí xác định trong loop |
| poll | /poʊl/ | thăm dò I/O | Chờ hoặc lấy sự kiện I/O từ hệ điều hành |
| thread pool | /ˈθrɛd ˌpul/ | nhóm luồng dùng chung | Thực thi một số công việc native ngoài luồng JavaScript |
| microtask | /ˈmaɪkroʊˌtæsk/ | tác vụ vi mô | Hàng đợi V8 dùng cho Promise reaction và `queueMicrotask` |
| threshold | /ˈθrɛʃˌhoʊld/ | ngưỡng | Delay của timer là thời gian chờ tối thiểu trước khi đủ điều kiện |
| starvation | /stɑrˈveɪʃən/ | thiếu lượt chạy | Một nhóm công việc liên tục giữ quyền xử lý khiến nhóm khác phải chờ |
| saturation | /ˌsætʃəˈreɪʃən/ | bão hòa | Hết slot đang phục vụ, công việc mới phải xếp hàng |

## fundamentals

### WHAT: Một lượt đọc file đi qua những thành phần nào

V8 phân tích và thực thi JavaScript. Ignition diễn giải bytecode, còn các tầng JIT có thể biên dịch mã đang chạy dựa trên thông tin thu được lúc thực thi. V8 cũng quản lý heap và garbage collection. Node cung cấp API như `fs.readFile` và các binding native để nối lời gọi JS với công việc bên dưới. Với file thông thường, libuv thường giao các thao tác filesystem bất đồng bộ cho pool rồi chuyển hoàn thành về loop đã gửi yêu cầu. Callback JavaScript chạy trên luồng của loop đó. [V8, Maglev](https://v8.dev/blog/maglev), [libuv, Design overview](https://docs.libuv.org/en/v1.x/design.html)

### WHY: Cùng là chờ nhưng nghẽn ở ba chỗ khác nhau

Một phép parse JSON lớn giữ luồng JS đang chạy. Trong lúc đó, callback của cả socket và file có thể đã sẵn mà chưa được gọi. Một lô `pbkdf2` bất đồng bộ có thể chiếm hết pool, kéo theo việc đọc file bị chờ dù loop vẫn trả lời nhanh cho socket đã kết nối. Nếu chỉ endpoint gọi một upstream bị chậm, kiểm tra riêng các mốc DNS, kết nối và nhận byte đầu. Ba kiểu chờ này cần biện pháp khác nhau.

### HOW: Phân loại theo API cụ thể

Async filesystem thường dùng pool. `fs.watch` dùng cơ chế theo dõi của hệ điều hành khi được hỗ trợ. Trên Linux, một số thao tác file có thể đi qua `io_uring` tùy phiên bản, cấu hình và kernel. Từ libuv 1.49.0, mặc định quay lại dùng pool. Các API như `crypto.pbkdf2`, `crypto.scrypt`, `crypto.randomBytes` có callback, zlib bất đồng bộ và `dns.lookup` cũng dùng pool. `dns.lookup` gọi cơ chế phân giải của hệ điều hành qua `getaddrinfo`. `dns.resolve*` thực hiện truy vấn DNS qua mạng và có thể cho kết quả khác khi hệ điều hành có cấu hình như file hosts. Đọc và ghi socket TCP/UDP dùng thông báo I/O từ kernel, chẳng hạn epoll trên Linux hay IOCP trên Windows. Một lần mở kết nối bằng hostname vẫn có thể cần bước lookup dùng pool. [Node.js, CLI](https://nodejs.org/docs/latest-v22.x/api/cli.html#uv_threadpool_sizesize), [Node.js, DNS implementation considerations](https://nodejs.org/docs/latest-v22.x/api/dns.html#implementation-considerations), [libuv, Design overview](https://docs.libuv.org/en/v1.x/design.html), [libuv, File system operations](https://docs.libuv.org/en/v1.x/fs.html)

### Khi nào dùng, khi nào không

Dùng API bất đồng bộ trong đường xử lý request. Một script khởi tạo chạy trước khi nhận traffic có thể dùng thao tác đồng bộ nhỏ nếu thứ tự và lỗi dễ kiểm soát. Với tác vụ JS chạy lâu, chia lát và nhường loop qua `setImmediate` nếu việc chia lát khả thi. Khi cần chạy CPU song song, xem bài 4.2. Khi pool bận, thử giới hạn số job gửi vào trước khi đổi `UV_THREADPOOL_SIZE`. Mỗi mức cần được đo cùng CPU, bộ nhớ và thời gian chờ của các API dùng chung pool.

### Hiểu lầm thường gặp

- `async` đổi giao diện trả kết quả thành Promise. Code đồng bộ trong thân vẫn chạy tại nơi gọi.
- Một process Node có thể có các luồng của V8 và libuv. Trong một môi trường JS thông thường, callback JS chạy lần lượt trên luồng của môi trường đó.
- Timer chỉ đủ điều kiện sau ngưỡng delay. Callback dài, I/O và lịch của hệ điều hành đều ảnh hưởng lúc callback thực sự chạy.

## internals

Đọc bảng như một vòng quay trong trạng thái loop đang chạy, bắt đầu ở nơi thuận tiện để thấy vị trí của `check`. Từ libuv 1.45.0 (có trong Node.js từ 20.3.0), trong mỗi vòng timers được xử lý sau poll. libuv vẫn có lượt chạy timer tương thích trước khi vào vòng lặp với chế độ `UV_RUN_DEFAULT`. [Node.js, The Node.js Event Loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick), [Node.js 20.3.0](https://nodejs.org/en/blog/release/v20.3.0), [libuv, `uv_run`](https://github.com/libuv/libuv/blob/v1.45.0/src/unix/core.c#L388-L438)

| Bước | Công việc | Dấu hiệu |
|---|---|---|
| Pending callbacks | Một số callback I/O được hoãn sang vòng kế tiếp, ví dụ một số lỗi kết nối TCP tùy hệ điều hành | Không đồng nghĩa với toàn bộ I/O đang chờ |
| Idle, prepare | Handle nội bộ được xử lý trước khi poll | Ứng dụng thông thường không đặt lịch vào đây |
| Poll | Tính thời gian có thể chờ, lấy và xử lý sự kiện I/O | Nếu có immediate chờ, loop có thể tiến sang check mà không ngủ đợi I/O |
| Check | Chạy callback của `setImmediate` | Immediate đặt từ bên trong immediate được xử lý ở lượt sau |
| Close callbacks | Chạy callback đóng cho một số handle | Sự kiện `close` ở API cấp JS không nhất thiết phát trực tiếp từ pha này |
| Timers | Chạy timer đã đạt ngưỡng thời gian | `setTimeout(fn, 0)` được Node đưa về delay 1 ms |

Node có hàng `process.nextTick` riêng. Ở checkpoint thông thường sau khi callback native gọi vào JS trả quyền điều khiển, Node tháo hàng next tick rồi chạy hàng microtask của V8. Các Promise reaction và `queueMicrotask` cùng dùng hàng V8. Nếu một microtask thêm next tick mới, tick đó chờ lần tháo hàng tiếp theo, sau nhóm microtask đang được xử lý. Top-level ESM đã chạy trong quá trình xử lý microtask, nên các microtask do thân module xếp vào có thể chạy trước next tick của chính thân module. Hai hàng này nằm ngoài các pha libuv. [Node.js, Process](https://nodejs.org/docs/latest-v22.x/api/process.html#when-to-use-queuemicrotask-vs-processnexttick)

Pool mặc định có bốn luồng và dùng chung giữa các loop trong cùng process. Đặt `UV_THREADPOOL_SIZE` từ môi trường trước khi khởi động Node nếu cần thay đổi. Khoảng thời gian từ lúc gửi `readFile` tới callback gồm xếp hàng, các bước I/O của API và lúc loop có thể chạy callback. Một mốc đo từ JS bao cả ba phần, nên một phép đo chậm chưa xác định được thủ phạm. [libuv, Thread pool work scheduling](https://docs.libuv.org/en/v1.x/threadpool.html)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ pha giúp trả lời câu hỏi đặt lịch. Sơ đồ dễ gây nhầm nếu vẽ next tick giữa hai pha cố định hoặc đặt mọi callback hoàn thành vào một hàng duy nhất. ECMAScript mô tả Promise jobs. Node và V8 quyết định lúc xử lý các hàng trên runtime này. V8 có các tầng biên dịch gồm Sparkplug, Maglev và TurboFan tùy phiên bản, cấu hình và mã đang chạy. Không thể suy ra tầng đang chạy chỉ từ cách viết hàm. [V8, Maglev](https://v8.dev/blog/maglev)

## workflow

```seq
title: Hai đường hoàn thành I/O trong Node.js
actors: JavaScript | Node và libuv | Pool | Kernel
JavaScript -> Node và libuv: Gửi yêu cầu đọc file
Node và libuv -> Pool: Xếp thao tác filesystem
Kernel --> Node và libuv: Báo socket đã kết nối có dữ liệu
Node và libuv --> JavaScript: Gọi callback socket
Pool --> Node và libuv: Báo thao tác file hoàn tất
Node và libuv --> JavaScript: Gọi callback file khi đã sẵn sàng
```

Đọc hai đường độc lập, vì thứ tự hoàn thành trong hình chỉ là một lần chạy khả dĩ. Khi loop đang chạy JS, cả hai đường đều phải chờ JS trả quyền điều khiển trước khi gọi callback. Trong simulator **Thread Pool**, gửi nhiều job hơn số slot, rồi xem job nào đang chạy và job nào còn chờ. Thử đặt nhiều task `crypto` (dài), thêm vài task `dns` (ngắn) rồi đổi số thread. Dùng kết quả để giải thích cảnh chờ chung. Simulator không mô phỏng thời gian của hệ điều hành hay thứ tự hoàn tất thực tế.

## code

### Ví dụ 1: Ba lời gọi đặt lịch tại top-level ESM

Chạy file `.mjs` để nhận biết ngữ cảnh mà câu hỏi phỏng vấn thường bỏ qua.

```js run
import { nextTick } from "node:process";

Promise.resolve().then(() => console.log("promise"));
queueMicrotask(() => console.log("microtask"));
nextTick(() => console.log("tick"));
console.log("module");
```
```output
module
promise
microtask
tick
```

Thân module in trước. Nó đã chạy trong quá trình V8 xử lý microtask. Hai microtask được thêm theo thứ tự trong code và chạy trước khi Node tiếp tục xử lý next tick. Nếu đổi import sang `const { nextTick } = require("node:process")` và chạy trực tiếp file `.cjs`, thứ tự là `module`, `tick`, `promise`, `microtask`.

**Lỗi thường gặp** Thuộc một dòng «tick luôn trước Promise» rồi áp cho top-level ESM hoặc cho tick được thêm từ bên trong một microtask.

**Ứng dụng production** Khi đổi định dạng module của thư viện, kiểm các test khởi tạo đang dựa vào thứ tự callback. Dùng hợp đồng sẵn sàng tường minh nếu caller cần đợi bước khởi tạo.

### Ví dụ 2: Đặt timer và immediate trong callback đọc file

Đưa phép thử vào một callback I/O để loại tình huống ngưỡng timer đã trôi qua trước khi bắt đầu loop.

```js run
import { readFile } from "node:fs";

readFile(new URL(import.meta.url), (error) => {
  if (error) throw error;
  setTimeout(() => console.log("timer"), 0);
  setImmediate(() => console.log("check"));
  queueMicrotask(() => console.log("microtask"));
  process.nextTick(() => console.log("tick"));
  console.log("file");
});
```
```output
file
tick
microtask
check
timer
```

Callback đọc file đặt lịch rồi in `file`. Khi callback trả về, Node chạy tick và microtask. Immediate được xử lý ở check sau I/O. Timer do chính callback vừa đặt chạy về sau. Đặt cặp timer và immediate ở top-level sẽ là phép thử khác, vì thời gian trước khi loop chạy có thể thay đổi.

**Lỗi thường gặp** Dùng timer 0 để đồng bộ với một thao tác I/O đã khởi động. Hãy đợi tín hiệu hoàn thành của thao tác đó.

**Ứng dụng production** Khi cần nhường lượt giữa các lô xử lý ngắn, immediate tạo ranh giới loop có thể kiểm tra trong một fixture.

### Ví dụ 3: Timer có cần giữ process sống không

Kiểm tra trạng thái reference trực tiếp để tránh phép thử dựa vào thời điểm process tự thoát.

```js run
const refresh = setTimeout(() => console.log("refresh"), 60_000);
console.log(refresh.hasRef());
refresh.unref();
console.log(refresh.hasRef());
refresh.ref();
console.log(refresh.hasRef());
clearTimeout(refresh);
```
```output
true
false
true
```

Timer mặc định giữ loop sống. `unref` bỏ yêu cầu đó nhưng giữ lịch chạy nếu loop còn sống nhờ công việc khác. `ref` đặt lại yêu cầu. Cleanup cuối cùng hủy timer, nên fixture không đợi một phút.

**Lỗi thường gặp** Gọi `unref` để hủy timer. Dùng `clearTimeout` nếu muốn hủy.

**Ứng dụng production** Timer làm mới cache tùy chọn có thể tự nhường quyền quyết định lúc thoát cho công việc chính. Với lần flush bắt buộc, theo dõi hoàn thành trong đường shutdown.

## comparison

| Cách xử lý | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Xếp microtask | Tiếp tục sớm trong checkpoint hiện tại | Chuỗi tự xếp có thể làm I/O thiếu lượt chạy | Chuẩn hóa callback ngắn thành bất đồng bộ |
| Chia lát qua `setImmediate` | Cho loop cơ hội xử lý I/O giữa các lát | CPU vẫn chạy trên luồng JS, thêm chi phí đặt lịch | Lô nhỏ chia được theo cursor |
| Native API bất đồng bộ dùng pool | Đưa phần việc native ra khỏi luồng JS | Cạnh tranh slot với file, DNS và API native khác | Đọc file hoặc dẫn xuất khóa bằng API async |
| I/O socket bất đồng bộ | Theo dõi nhiều kết nối mà không cần một thread pool worker mỗi socket | Callback xử lý dữ liệu vẫn có thể giữ luồng JS | HTTP và TCP, quản lý giới hạn kết nối ở lớp ứng dụng |

## questions

### Q: Node.js có đơn luồng không?
> type: fundamental | difficulty: junior | priority: P1 | skills: nodejs | project: -

**Ngắn:** JavaScript của một môi trường Node thường chạy trên một luồng. Process vẫn có các luồng của V8 và libuv. Ví dụ đọc file async thường dùng pool, rồi callback về luồng JavaScript của bên đã gọi.

**Sâu:** Mỗi Worker do ứng dụng tạo có môi trường JS và loop riêng, nhưng pool native của libuv dùng chung trong process. **Bẫy follow-up.** Một luồng JS vẫn có race về thứ tự logic khi hai request xen nhau qua điểm `await`. Thực thi từng callback lần lượt không khóa trọn cả request.

### Q: V8 và libuv khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: nodejs | project: -

**Ngắn:** V8 chạy JavaScript và quản lý heap. libuv điều phối event loop, I/O và thread pool. Node ghép chúng lại để các API như đọc file có thể báo kết quả về cho code JavaScript.

**Sâu:** Khi `readFile` hoàn tất, callback chạy qua tầng tích hợp của Node vào V8. Nếu callback tự parse một payload rất lớn, phần parse tiếp tục giữ luồng JS. **Bẫy follow-up.** Có JIT giúp tối ưu một số mã chạy nóng, nhưng JIT không tự chuyển logic của endpoint sang worker.

### Q: Event loop của Node.js có những phase nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: nodejs | project: -

**Ngắn:** Tôi nhớ các pha qua tác dụng. Poll lấy I/O, check chạy immediate, timers chạy timer đủ ngưỡng. Còn pending callbacks, idle và prepare, cùng close callbacks xử lý các nhóm công việc riêng của loop.

**Sâu:** Trong mỗi vòng của libuv từ 1.45.0, timers ở sau poll. Đường vào loop mặc định vẫn có bước timer tương thích trước vòng đầu. **Bẫy follow-up.** `process.nextTick` được xử lý ở checkpoint của Node, nên thêm một pha next tick vào sơ đồ sẽ dự đoán sai lúc nó chạy.

### Q: process.nextTick khác Promise.then thế nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: nodejs | project: -

**Ngắn:** `nextTick` vào hàng của Node. `.then` trên Promise đã resolve xếp reaction vào hàng microtask của V8. Sau một callback I/O thông thường, tick chờ sẵn chạy trước. Ở top-level ESM tôi sẽ hỏi lại ngữ cảnh trước khi đoán.

**Sâu:** Thân ESM đã được đánh giá trong quá trình xử lý microtask. Khi thân xếp thêm microtask, chúng có thể được tháo trước khi Node trở lại hàng next tick. **Bẫy follow-up.** Một microtask đang chạy thêm next tick không làm Node ngắt giữa chừng để chạy tick đó ngay.

### Q: setImmediate khác setTimeout 0 thế nào?
> type: fundamental | difficulty: middle | priority: P1 | skills: nodejs | project: -

**Ngắn:** Immediate chạy ở check. Timer 0 có ngưỡng 1 ms trong Node. Nếu đặt cả hai trong callback đọc file, immediate chạy trước. Nếu đề chỉ nói đặt ở top-level, tôi sẽ hỏi thêm ngữ cảnh.

**Sâu:** Với callback I/O, luồng quay từ poll tới check để chạy immediate trước timer vừa đặt. Ở top-level, thời gian trước khi loop vào pha liên quan có thể khác giữa các lần chạy. **Bẫy follow-up.** Cả hai chịu ảnh hưởng của callback dài đang chạy, nên timer 1 ms không phải cam kết gọi ở mốc 1 ms.

### Q: API nào dùng thread pool của Node.js?
> type: practical | difficulty: middle | priority: P1 | skills: nodejs | project: -

**Ngắn:** Tôi sẽ kể theo API cụ thể. `pbkdf2` async, zlib async và `dns.lookup` dùng pool. Đọc file async thường cũng dùng pool. Với socket đã kết nối, loop nhận thông báo I/O từ kernel.

**Sâu:** Với kết nối theo hostname, cần tách bước phân giải tên theo cấu hình OS khỏi đọc hoặc ghi socket. `dns.resolve*` truy vấn máy chủ DNS qua mạng. **Bẫy follow-up.** Đổi `lookup` sang `resolve4` để tránh pool có thể bỏ qua mapping của file hosts và thay kết quả của ứng dụng.

### Q: Health check qua socket vẫn nhanh nhưng đọc file chậm, bạn sẽ đo gì?
> type: production | difficulty: senior | priority: P1 | skills: nodejs | project: -

**Ngắn:** Tôi sẽ đo độ trễ loop và thời gian hoàn thành đọc file khi bật, rồi khi tắt, tải crypto. Nếu loop vẫn khỏe mà file và lookup cùng chậm theo tải crypto, tôi ưu tiên kiểm tra hàng chờ pool.

**Sâu:** Dùng một file cục bộ cố định, lấy probe loop trong cùng process và thay đổi một nguồn tải mỗi lần. Kiểm tra thêm disk vì thời gian hoàn thành `readFile` gồm cả thao tác thiết bị. **Bẫy follow-up.** Event loop utilization thấp không đo được có bao nhiêu job native đang đợi trong pool.

### Q: Vì sao await Promise.resolve() trong một vòng CPU dài vẫn làm socket chờ?
> type: follow-up | difficulty: middle | priority: P1 | skills: nodejs | project: -

**Ngắn:** Continuation của `await` vào hàng microtask. Nếu mỗi continuation lại tạo continuation kế tiếp, runtime có thể tiếp tục tháo hàng đó rất lâu. Tôi sẽ đo lại sau khi nhường lượt cho event loop bằng immediate giữa các lô.

**Sâu:** Giới hạn kích cỡ lô để mỗi lát đồng bộ ngắn, sau đó mới dùng immediate để loop có cơ hội chạy I/O. Tổng lượng tính toán vẫn dùng CPU của process. **Bẫy follow-up.** Chuyển sang `queueMicrotask` giữ cùng vấn đề, vì vẫn nối công việc vào hàng microtask.

### Q: Tăng UV_THREADPOOL_SIZE có làm API luôn nhanh hơn không?
> type: production | difficulty: middle | priority: P1 | skills: nodejs | project: -

**Ngắn:** Tôi chỉ thử tăng sau khi có dấu hiệu job đợi slot của pool. Nếu máy đã hết CPU hoặc disk đã bão hòa, thêm worker có thể làm các job tranh tài nguyên nhiều hơn. Tôi sẽ đo cả latency của việc chính lẫn việc dùng chung pool.

**Sâu:** Đặt biến trước khi chạy từng process thử nghiệm, giữ tải và tài nguyên cố định, so nhiều mức đồng thời. Giới hạn job dài ngay trước lúc submit cũng giúp giữ chỗ cho tác vụ ngắn. **Bẫy follow-up.** Gán biến môi trường từ code sau khi pool đã được khởi tạo không đổi kích thước pool đang chạy.

### Q: Tại sao một Promise đang pending vẫn có thể để Node thoát?
> type: follow-up | difficulty: middle | priority: P1 | skills: nodejs | project: -

**Ngắn:** Tôi sẽ tìm thứ thực sự giữ loop sống, ví dụ socket đã mở hoặc timer còn reference. Một Promise đang chờ tự nó không tạo ra công việc native để giữ process sống.

**Sâu:** Timer được `unref` vẫn có thể gọi callback nếu công việc khác giữ loop sống. Nếu không còn công việc giữ loop sống, callback có thể chẳng chạy. **Bẫy follow-up.** Top-level `await` không bao giờ settle là trường hợp Node có thể thoát với mã 13. Hãy phân biệt nó với Promise pending thường bị bỏ quên. [Node.js, Top-level await](https://nodejs.org/docs/latest-v22.x/api/esm.html#top-level-await)

## cases

### Case: Lô xử lý giữ hết lượt của callback kiểm tra
> group: performance | tech: nodejs | priority: P1 | project: -

#### Scenario
Case minh họa: Một tác vụ chia mảng thành ba lát xử lý. Cùng lượt có một callback kiểm tra đã được xếp ở pha check.

#### Symptom
Callback kiểm tra chỉ thấy công việc khi đã chạy đủ ba lát. Nó cần có cơ hội chạy sau lát đầu.

#### Root Cause
Mỗi lát thêm next tick mới vào hàng Node đang tháo. Node xử lý hết chuỗi trước khi đến callback check.

#### Reproduction
Chạy mỗi block trên Node.js. Số sau `probe` là số lát đã chạy ở lúc callback kiểm tra được gọi.

#### Debugging
Ghi cursor và thứ tự lúc đặt lịch. So vị trí probe với các lần tăng cursor thay vì đo thời gian bằng đồng hồ.

#### Tools
Node.js và dấu mốc theo thứ tự trong callback. Khi điều tra tải thật, xem thêm `monitorEventLoopDelay` từ `node:perf_hooks`.

#### Solution
Đặt lát tiếp theo bằng `setImmediate`. Probe đã đăng ký trước nên chạy được trước lát thứ hai.

#### Code Before
```js run
let processed = 0;
function chunk() {
  processed++;
  if (processed < 3) process.nextTick(chunk);
}
setImmediate(() => console.log("probe", processed));
chunk();
```
```output
probe 3
```

#### Code After
```js run
let processed = 0;
function chunk() {
  processed++;
  if (processed < 3) setImmediate(chunk);
}
setImmediate(() => console.log("probe", processed));
chunk();
```
```output
probe 1
```

#### Trade-off
Việc chia lượt giảm khoảng giữ loop liên tục nhưng tăng chi phí lập lịch. Mỗi lát vẫn cần có giới hạn dựa trên lượng CPU tiêu thụ.

#### Prevention
Kiểm tra thứ tự nhường lượt bằng một immediate đã đăng ký trước. Theo dõi thêm độ trễ loop dưới tải cho lô kích thước thực tế.

#### Interview Answer
Tôi sẽ xem lát tiếp theo được đặt lịch ở đâu. Ở đây mỗi lát nối thêm một tick nên callback kiểm tra phải đợi hết lô. Đổi điểm đặt lịch sang immediate cho probe chạy sau lát đầu, rồi tôi đo lại với kích thước lô thật.

### Case: Khởi động client trước khi callback đọc cấu hình hoàn tất
> group: reliability | tech: nodejs | priority: P1 | project: -

#### Scenario
Case minh họa: Công cụ đọc cấu hình bằng API file async, sau đó dùng next tick để in trạng thái sẵn sàng.

#### Symptom
Trạng thái ra `ready false` dù file tồn tại và đọc thành công.

#### Root Cause
Ở đây tick được xếp ngay trong lượt gọi khởi động. Nó chạy trước khi callback đọc file được gọi. Nó không liên kết với yêu cầu I/O.

#### Reproduction
Lưu từng block làm file riêng rồi chạy. `import.meta.url` trỏ tới chính file đang chạy nên có sẵn input.

#### Debugging
Đặt hai dấu mốc tại callback đọc file và lúc công bố sẵn sàng. Kiểm thứ tự và đường đi của lỗi đọc.

#### Tools
Node.js, log theo giai đoạn và breakpoint ở cả hai callback.

#### Solution
Công bố sẵn sàng sau khi callback đọc thành công và đã cập nhật trạng thái.

#### Code Before
```js run
import { readFile } from "node:fs";

let loaded = false;
const announce = () => console.log("ready", loaded);
readFile(new URL(import.meta.url), (error) => {
  if (error) throw error;
  loaded = true;
});
process.nextTick(announce);
```
```output
ready false
```

#### Code After
```js run
import { readFile } from "node:fs";

let loaded = false;
const announce = () => console.log("ready", loaded);
readFile(new URL(import.meta.url), (error) => {
  if (error) throw error;
  loaded = true;
  announce();
});
```
```output
ready true
```

#### Trade-off
Khởi động phụ thuộc vào file nên việc công bố sẵn sàng phải đợi file. Nếu cấu hình tùy chọn, đưa fallback vào hợp đồng khởi động và kiểm riêng nhánh đó.

#### Prevention
Kiểm rằng bản tin sẵn sàng chỉ xuất hiện sau bước tải. Thêm trường hợp file vắng mặt để xác nhận lỗi được báo qua đường khởi động.

#### Interview Answer
Tôi sẽ nối trạng thái ready với lúc I/O thực sự hoàn thành. Next tick chỉ dời lời gọi trong lượt hiện tại. Khi file chưa đọc xong, tick vẫn chạy. Đưa thông báo vào nhánh thành công sẽ phản ánh đúng trạng thái.

### Case: Đọc manifest phải chờ cả lô dẫn xuất khóa
> group: performance | tech: nodejs | priority: P1 | project: -

#### Scenario
Case minh họa: Một tác vụ bảo trì cùng process với API nộp cả lô phép tính PBKDF2 vào pool. API thỉnh thoảng cần đọc manifest.

#### Symptom
Với pool thử nghiệm một slot, manifest xếp sau ba công việc trước khi được phục vụ. Hệ thống cần để job đọc ngắn có cơ hội chen giữa các lượt gửi công việc bảo trì.

#### Root Cause
Thao tác gửi trong `map` bắt đầu tất cả job ngay. `Promise.all` chỉ chờ kết quả của các job đã gửi. Fixture một slot bên dưới mô hình hóa thứ tự phục vụ FIFO để thấy tác động của thời điểm submit.

#### Reproduction
Chạy từng block để so thứ tự lấy job. Trên Node thực tế, dùng process thử nghiệm với `UV_THREADPOOL_SIZE=1`, thay `submit` bằng wrapper của `pbkdf2` và `readFile`, đo từ lúc gọi đọc đến callback. Lặp lại nhiều lần trên file cục bộ và dùng manifest nhỏ cố định. Không lấy thứ tự tuyệt đối trong fixture làm cam kết của libuv.

#### Debugging
Log số phép dẫn xuất đã gửi và thời gian manifest chờ. Chạy probe độ trễ loop song song để phân biệt hàng chờ native với JS chiếm luồng.

#### Tools
Node.js, `performance.now()` cho lần đo và `node:perf_hooks` cho tình trạng loop.

#### Solution
Chờ từng job bảo trì xong trước khi nộp job kế tiếp trong fixture. Trong dịch vụ, chọn giới hạn phù hợp với tải và kích thước pool.

#### Code Before
```js run
let tail = Promise.resolve();
function submit(label) {
  tail = tail.then(() => console.log(label));
  return tail;
}
async function maintenance() {
  await Promise.all(["key1", "key2", "key3"].map(submit));
}
const batch = maintenance();
await submit("manifest");
await batch;
```
```output
key1
key2
key3
manifest
```

#### Code After
```js run
let tail = Promise.resolve();
function submit(label) {
  tail = tail.then(() => console.log(label));
  return tail;
}
async function maintenance() {
  for (const label of ["key1", "key2", "key3"]) await submit(label);
}
const batch = maintenance();
await submit("manifest");
await batch;
```
```output
key1
manifest
key2
key3
```

#### Trade-off
Xử lý tuần tự có thể giảm throughput bảo trì khi máy và pool còn rảnh. Hạn mức trên từng lô cũng cần đi cùng hạn mức tổng nếu nhiều lô chạy đồng thời.

#### Prevention
Test giới hạn số job đang chờ hoặc đang chạy tại điểm submit. Trong phép đo tích hợp, chạy đồng thời thao tác file ngắn và lô dài để lộ cạnh tranh pool.

#### Interview Answer
Tôi sẽ xem job nào đã được nộp trước lúc manifest vào hàng. Nếu cả lô crypto vào cùng lúc thì đổi cách chờ ở cuối không cứu được manifest. Tôi giới hạn ngay lúc gửi và đo lại độ trễ đọc file trong cùng process.

### Case: CLI kết thúc trước thông báo hoàn tất đã đặt lịch
> group: reliability | tech: nodejs | priority: P1 | project: -

#### Scenario
Case minh họa: CLI lên lịch phát thông báo cuối cùng sau một khoảng nghỉ ngắn. Một lần chỉnh code áp dụng `unref` giống timer bảo trì tùy chọn.

#### Symptom
Khi chạy độc lập, CLI có thể chỉ in `scheduled false` rồi thoát. Khi chạy cạnh một công việc giữ loop sống, thông báo cuối có thể vẫn xuất hiện.

#### Root Cause
Timer đã bỏ reference nên process được phép thoát trước khi timer chạy. Đường xử lý thông báo là công việc bắt buộc của CLI.

#### Reproduction
Chạy block trước sửa dưới dạng `.mjs` trong process độc lập. Đọc giá trị `hasRef` làm phép kiểm ổn định cho nguyên nhân, vì stdout và môi trường chạy có thể ảnh hưởng thời điểm thoát.

#### Debugging
Kiểm tra `hasRef()` ngay sau khi lập lịch. Đối chiếu trường hợp chỉ còn timer này và trường hợp có handle khác giữ loop sống.

#### Tools
Node.js, `Timeout.hasRef()` và log theo bước shutdown.

#### Solution
Giữ reference mặc định của timer bắt buộc để loop chờ tới callback.

#### Code Before
```js
const done = setTimeout(() => console.log("complete"), 50);
done.unref();
console.log("scheduled", done.hasRef());
```

#### Code After
```js run
const done = setTimeout(() => console.log("complete"), 50);
console.log("scheduled", done.hasRef());
```
```output
scheduled true
complete
```

#### Trade-off
Timer có reference kéo dài tuổi thọ process. Nếu delay chỉ để minh họa và công việc đã có đủ dữ liệu, gọi bước hoàn tất ngay sẽ đơn giản hơn.

#### Prevention
Chạy bài kiểm tra shutdown trong process riêng và kiểm cả output cuối. Phân biệt phần bảo trì tùy chọn với phần CLI cam kết hoàn tất.

#### Interview Answer
Tôi sẽ kiểm tra `hasRef` trên timer và chạy thử CLI riêng. Timer này là bước cuối mà CLI cam kết thực hiện nên tôi giữ reference, rồi kiểm output đến dòng complete.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Node.js | Technical Skills + Experience | DNA Explorer | Đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose. | Có minh chứng dự án | Dùng việc đóng gói làm bối cảnh. Kiến thức bổ trợ phỏng vấn về lịch chạy callback và cách kiểm tra bão hòa pool. |

## english

### EN: What does V8 do inside Node.js?

**VI:** V8 làm gì trong Node.js?

**Answer:** V8 runs JavaScript code. It also manages the JavaScript heap and collects memory that the program can no longer reach.

**Answer VI:** V8 chạy mã JavaScript. Nó cũng quản lý heap JavaScript và thu hồi bộ nhớ mà chương trình không còn truy cập tới.

**Vocabulary:** heap /hip/ vùng heap; reach /ritʃ/ truy cập tới

**Grammar:** `That the program can no longer reach` mô tả phần bộ nhớ đang nói tới.

### EN: Where does an asynchronous file read do its native work?

**VI:** Phần công việc native của một lần đọc file async chạy ở đâu?

**Answer:** The file operations can run in the libuv thread pool. The JavaScript callback runs on the thread that owns the event loop for the request.

**Answer VI:** Các thao tác file có thể chạy trong thread pool của libuv. Callback JavaScript chạy trên luồng sở hữu event loop của bên gửi yêu cầu.

**Vocabulary:** owns /oʊnz/ sở hữu; thread /θrɛd/ luồng

**Grammar:** `Can + động từ nguyên mẫu` diễn tả khả năng.

### EN: Which phase runs an immediate callback?

**VI:** Pha nào chạy callback immediate?

**Answer:** The check phase runs it. When I schedule it in a file-read callback, it runs before a zero-delay timer scheduled in that same callback.

**Answer VI:** Pha check chạy callback đó. Khi đặt lịch trong callback đọc file, immediate chạy trước timer delay 0 được đặt trong cùng callback.

**Vocabulary:** check /tʃɛk/ pha check; schedule /ˈskɛdʒul/ đặt lịch

**Grammar:** `Before + cụm danh từ` đánh dấu thứ tự hai sự kiện.

### EN: Why can a long next-tick chain delay I/O?

**VI:** Vì sao chuỗi next tick dài có thể làm I/O chậm?

**Answer:** Each callback adds another callback to the same queue. Node keeps draining that queue, so ready I/O has to wait for its turn.

**Answer VI:** Mỗi callback thêm một callback khác vào cùng hàng đợi. Node tiếp tục tháo hàng đó nên I/O đã sẵn sàng vẫn phải chờ lượt.

**Vocabulary:** drain /dreɪn/ xử lý đến khi hết; turn /tɝn/ lượt

**Grammar:** `Has to + động từ` diễn tả điều phải xảy ra.

### EN: Can opening a TCP connection involve the thread pool?

**VI:** Mở một kết nối TCP có thể liên quan tới thread pool không?

**Answer:** It can involve the pool during hostname lookup. Once the socket is connected, the event loop handles notifications from the operating system.

**Answer VI:** Kết nối có thể cần pool trong bước phân giải hostname. Khi socket đã kết nối, event loop xử lý thông báo từ hệ điều hành.

**Vocabulary:** hostname /ˈhoʊstˌneɪm/ tên máy; notification /ˌnoʊtəfəˈkeɪʃən/ thông báo

**Grammar:** `Once + mệnh đề` đánh dấu mốc chuyển sang bước tiếp theo.

### EN: How would you check if a background job slows file reads?

**VI:** Bạn kiểm tra thế nào nếu nghi job nền làm chậm việc đọc file?

**Answer:** I would run the same file read with and without the background job. I would also measure event loop delay and use a CPU profile to check whether JavaScript is keeping the loop busy.

**Answer VI:** Tôi sẽ chạy cùng phép đọc file khi có và khi không có job nền. Tôi cũng đo độ trễ event loop và dùng CPU profile để kiểm tra JavaScript có đang giữ luồng của loop hay không.

**Vocabulary:** background /ˈbækˌɡraʊnd/ chạy nền; measure /ˈmɛʒɚ/ đo

**Grammar:** `To check whether` nêu điều cần kiểm tra bằng phép đo.

## quick-review

### Key concepts

- V8 chạy JS và quản lý heap. Node cung cấp API cùng native binding. libuv quản lý loop, I/O và pool.
- Pool mặc định bốn luồng, dùng chung trong process. Socket I/O dựa vào kernel. Bước phân giải hostname có thể đi qua pool.

### Mechanisms

- Sau poll có check, close và timers trong mỗi vòng từ libuv 1.45.0. Nhớ ngoại lệ timer ở đường vào loop mặc định.
- Tick và microtask nằm ngoài pha libuv. So ngữ cảnh callback I/O với top-level ESM trước khi dự đoán.
- Đặt immediate từ một callback I/O giúp phân biệt nó với timer từ cùng callback.

### Common mistakes

- Dùng `await Promise.resolve()` hoặc next tick để nhường lượt cho socket.
- Dựa vào timer để biết lúc thao tác file xong. Dựa vào `unref` để hủy lịch.
- Cho rằng tất cả DNS, crypto hoặc mọi I/O đều cùng dùng một đường thực thi.

### Production solutions

- Đo cả delay loop lẫn thời gian hoàn thành I/O. Thử từng nguồn tải riêng để tìm quan hệ với phần công việc bị chậm.
- Giới hạn lô crypto trước submit. Chia công việc JS thành lát đủ ngắn hoặc đưa phần CPU ra Worker khi cần chạy song song.
- Giữ reference cho timer bắt buộc và hủy timer ở đường cleanup khi phù hợp.

### Interview keywords

- V8 isolate, Ignition, libuv, poll, check, timer threshold, next tick queue, `UV_THREADPOOL_SIZE`.

### Câu hỏi đào sâu

- Với một request HTTP theo hostname, hãy tách DNS, socket và parse phản hồi. Mỗi đoạn chờ tài nguyên nào?
- Nếu tick đặt lịch một Promise reaction và reaction lại đặt tick, lúc nào loop có cơ hội quay về poll?
