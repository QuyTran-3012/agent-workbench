Khi một API nhận file lớn, chỗ nào giữ byte, chỗ nào làm chậm nguồn và chỗ nào nên chạy tác vụ CPU? Bài này giúp bạn trả lời bằng cách theo dõi một chunk từ lúc được đọc đến lúc ghi xong. Với kinh nghiệm đóng gói ứng dụng Node.js trong CV, đây là phần kiến thức bổ trợ để giải thích hành vi của ứng dụng khi xử lý dữ liệu lớn.

## objectives

- Phân biệt số byte của `Buffer` với độ dài chuỗi và dự đoán khi nào hai buffer chia sẻ bộ nhớ.
- Chọn được `Readable`, `Writable`, `Duplex` hoặc `Transform` theo chiều dữ liệu.
- Viết được vòng ghi tôn trọng `write()` và `drain`, rồi giải thích cách `pipeline()` kết thúc cả chuỗi.
- Chọn `Worker` hoặc child process dựa vào loại tác vụ, chi phí truyền dữ liệu và ranh giới cách ly.
- Tái hiện được lỗi cắt ký tự UTF-8, phình hàng đợi ghi và mất quyền truy cập buffer sau transfer.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| buffer | /ˈbʌfɚ/ | vùng đệm | `Buffer` biểu diễn một dãy byte và kế thừa `Uint8Array` |
| chunk | /tʃʌŋk/ | khối dữ liệu | Đơn vị stream giao cho consumer trong một lần đọc |
| encoding | /ɪnˈkoʊdɪŋ/ | cách mã hóa | Quy tắc chuyển giữa chuỗi và byte, chẳng hạn UTF-8 |
| readable stream | /ˈridəbəl strim/ | luồng đọc | Nguồn cung cấp byte hoặc object từng phần |
| writable stream | /ˈraɪtəbəl strim/ | luồng ghi | Đích nhận byte hoặc object từng phần |
| duplex | /ˈduplɛks/ | hai chiều | Stream có cả phía đọc lẫn phía ghi |
| transform | /trænsˈfɔrm/ | biến đổi | Duplex có đầu ra được tạo từ dữ liệu ghi vào |
| backpressure | /ˈbækˌprɛʃɚ/ | tín hiệu giảm tốc | Đích báo cho nguồn chờ vì dữ liệu đang dồn lại |
| high water mark | /ˌhaɪ ˈwɔtɚ ˌmɑrk/ | ngưỡng đệm | Ngưỡng stream dùng để quyết định khi nào cần giảm tốc |
| drain | /dreɪn/ | xả hàng đợi | Sự kiện writable báo có thể tiếp tục ghi sau khi đã yêu cầu chờ |
| worker thread | /ˈwɝkɚ θrɛd/ | luồng worker | Luồng chạy JavaScript riêng trong cùng process Node.js |
| child process | /ˌtʃaɪld ˈprɑsɛs/ | tiến trình con | Tiến trình OS riêng, có thể chạy executable ngoài Node.js |

## fundamentals

### WHAT: Byte, luồng dữ liệu và nơi chạy tác vụ

`Buffer` biểu diễn byte. `Buffer.from(text, 'utf8')` mã hóa chuỗi, còn `buf.toString('utf8')` giải mã. Một ký tự UTF-8 có thể chiếm nhiều byte và vắt qua hai chunk. `buf.subarray()` tạo view trên cùng vùng nhớ. `Buffer.from(buf)` sao chép byte của view đó. Với `Buffer.from(arrayBuffer)`, vùng nhớ được chia sẻ, nên cần phân biệt hai overload khi review. [Node.js, Buffer](https://nodejs.org/docs/latest-v22.x/api/buffer.html)

`Readable` phát hoặc cung cấp từng chunk, `Writable` nhận chunk, `Duplex` có cả hai phía và `Transform` sinh đầu ra từ đầu vào. Socket TCP là một duplex với hai chiều độc lập. Gzip là transform và có thể gom nhiều chunk đầu vào trước khi có output. Kích thước chunk và ranh giới dòng hay record có thể khác nhau. [Node.js, Streams](https://nodejs.org/docs/latest-v22.x/api/stream.html#types-of-streams)

### WHY: Tốc độ của khâu chậm nhất quyết định lượng dữ liệu tích lại

Nếu nguồn đọc nhanh hơn đích ghi, các chunk chờ sẽ giữ bộ nhớ. Khi writable đang hoạt động bình thường, `write()` trả `false` để yêu cầu giảm tốc. Chunk vừa truyền đã được writable nhận, nên nguồn chờ `'drain'` rồi gửi **chunk kế tiếp**. `highWaterMark` là ngưỡng điều tiết, thường tính theo byte cho luồng byte và theo số phần tử với object mode. Readable đã gọi `setEncoding()` đếm theo đơn vị mã UTF-16. Writable giữ nguyên chuỗi với `decodeStrings: false` cũng đếm độ dài chuỗi theo đơn vị mã UTF-16. Một chunk lớn hoặc producer tiếp tục ghi sau `false` vẫn có thể đẩy lượng đệm qua ngưỡng. [Node.js, Buffering](https://nodejs.org/docs/latest-v22.x/api/stream.html#buffering), [Node.js, `writable.write()`](https://nodejs.org/docs/latest-v22.x/api/stream.html#writablewritechunk-encoding-callback)

### HOW: Điều tiết dữ liệu, rồi chọn nơi thực thi

Dùng `await pipeline(...)` từ `node:stream/promises` khi một tác vụ sở hữu các stream của cả chuỗi. Cả `pipe()` và `pipeline()` điều tiết backpressure. `pipe()` trả về đích để nối tiếp, còn `pipeline()` phối hợp hoàn tất, truyền lỗi và hủy các stream còn hoạt động khi chuỗi lỗi. Có thể truyền `AbortSignal`; với async generator tự chờ I/O, hãy chuyển signal vào thao tác đang chờ. [Node.js, Streams Promises API](https://nodejs.org/docs/latest-v22.x/api/stream.html#streams-promises-api)

Streaming giảm lượng dữ liệu giữ cùng lúc. Nếu transform vẫn chạy một phép tính JavaScript nặng trên mỗi chunk, phần CPU đó vẫn giữ main thread. `Worker` chạy JavaScript ở luồng riêng, nhận dữ liệu theo structured clone, transfer hoặc chia sẻ `SharedArrayBuffer`. `spawn()` khởi động executable riêng và cho đọc `stdout`/`stderr` theo luồng. Bài 4.1 giải thích đường I/O và libuv thread pool. [Node.js, Worker Threads](https://nodejs.org/docs/latest-v22.x/api/worker_threads.html), [Node.js, Child Process](https://nodejs.org/docs/latest-v22.x/api/child_process.html)

### Khi nào dùng, khi nào không

- Dùng Buffer nguyên khối khi payload nhỏ, có giới hạn rõ và thuật toán cần toàn bộ byte. Dùng stream khi có thể xử lý dần hoặc kích thước file lớn hơn ngân sách bộ nhớ của mỗi request.
- Dùng worker pool có hàng đợi giới hạn khi JavaScript ngốn CPU và cần phục vụ nhiều tác vụ. Tính cả chi phí xếp hàng, clone và thời gian khởi động worker trước khi đổi kiến trúc.
- Dùng `spawn()` để gọi công cụ ngoài hoặc cần xử lý output dần. `execFile()` tiện với executable và output nhỏ có giới hạn. `fork()` tạo tiến trình Node.js riêng kèm kênh IPC.

### Hiểu lầm thường gặp

- `'drain'` cho phép ghi tiếp. `'finish'` phát sau khi gọi `end()` và writable đã xử lý hết dữ liệu ghi vào. Cần giao kèo riêng nếu nghiệp vụ đòi dữ liệu bền vững trên đĩa.
- `allocUnsafe()` có thể chứa byte cũ. Phải ghi kín vùng sẽ đọc hoặc trả ra. `Buffer.alloc()` khởi tạo bằng zero khi cần buffer sạch.
- `async` hoặc việc chia CPU thành stream chunk không tự chuyển đoạn JavaScript sang worker.

## internals

Xét chuỗi `createReadStream → gzip → createWriteStream`. Cả phía đọc lẫn phía ghi của transform đều có bộ đệm riêng. Theo dõi một chunk giúp tìm được tầng giữ dữ liệu khi đích chậm.

| Bước | Cơ chế | Dấu hiệu quan sát được |
|---|---|---|
| 1. Kéo dữ liệu | Readable yêu cầu dữ liệu từ nguồn qua `_read()` khi cần | `readableLength` cho biết lượng dữ liệu đang đệm phía đọc |
| 2. Đưa vào gzip | Writable phía vào của transform nhận chunk rồi xử lý qua `_transform()` | Khi callback của lượt biến đổi chưa hoàn tất, lượt kế vẫn chờ |
| 3. Đưa ra file | Chunk đã nén được ghi vào writable của file | `writableLength` tăng khi có dữ liệu được giữ để ghi |
| 4. Điều tiết | Nếu `write()` của đích trả `false`, liên kết `pipe` tạm dừng phía đọc ở ngay trước nó | Nếu đích chậm kéo dài, áp lực lan ngược qua các bộ đệm của transform tới nguồn |
| 5. Tiếp tục | Sau `'drain'`, liên kết tiếp tục đưa dữ liệu tới đích | Chunk đã được nhận trước đó chỉ xuất hiện một lần |
| 6. Kết thúc | Transform có cơ hội flush, writable kết thúc sau khi xử lý dữ liệu | Promise của `pipeline()` resolve khi chuỗi hoàn tất hoặc reject khi lỗi |

Với custom writable, chỉ gọi callback `_write` khi khâu ghi đại diện đã hoàn thành hoặc báo lỗi. Nếu callback chạy sớm trong khi dữ liệu thật đang xếp vào hàng đợi riêng, backpressure của stream đo nhầm chỗ. Với custom readable, `push()` trả `false` là tín hiệu dừng cấp thêm và chờ `_read()` sau đó. Trong object mode, một object vài byte và một object giữ hàng megabyte đều tính một phần tử. Khi đo bộ nhớ, tính cả các buffer bên ngoài V8 heap và các tác vụ đang thực thi. [Node.js, Stream implementers](https://nodejs.org/docs/latest-v22.x/api/stream.html#api-for-stream-implementers), [Node.js, `process.memoryUsage()`](https://nodejs.org/docs/latest-v22.x/api/process.html#processmemoryusage)

`postMessage()` clone dữ liệu theo mặc định. Khi chuyển một `ArrayBuffer` phù hợp qua transfer list, phía gửi mất quyền truy cập backing store và các view cùng backing store bị detach. Một số backing store của Node, chẳng hạn pool nội bộ của `Buffer`, được đánh dấu không thể transfer. Với Node.js 22, đưa một đối tượng đã được đánh dấu vào transfer list có thể ném `DataCloneError`. Nếu muốn chia sẻ dữ liệu đang thay đổi qua `SharedArrayBuffer`, thiết kế phạm vi ghi và đồng bộ bằng `Atomics` khi cần. [Node.js 22, Transferring TypedArrays and Buffers](https://nodejs.org/docs/latest-v22.x/api/worker_threads.html#considerations-when-transferring-typedarrays-and-buffers), [Node.js 22, `markAsUntransferable`](https://nodejs.org/docs/latest-v22.x/api/worker_threads.html#workermarkasuntransferableobject)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ «nguồn dừng khi đích đầy» mô tả tín hiệu giữa hai stream liền nhau. Trong Node.js 22, từng phía của mỗi stream tự đệm và tác vụ I/O đã gửi có thể còn đang chạy. `highWaterMark` cũng có giá trị mặc định phụ thuộc loại stream và phiên bản. Để chẩn đoán, đọc `writableHighWaterMark`, `readableHighWaterMark` và cấu hình của chính instance. Worker dùng V8 isolate riêng nhưng cùng process. Child process có PID, không gian địa chỉ và vòng đời cấp OS riêng. [Node.js 22, Streams](https://nodejs.org/docs/latest-v22.x/api/stream.html), [Node.js 22, Worker Threads](https://nodejs.org/docs/latest-v22.x/api/worker_threads.html)

## workflow

```flow
title: Theo dõi một chunk khi đích ghi chậm
Đọc chunk | Readable lấy thêm dữ liệu khi phía đọc có nhu cầu.
Biến đổi | Transform nhận chunk và phát đầu ra khi đã xử lý đủ input.
Đích báo chờ | Writable nhận chunk hiện tại và trả false từ write.
Tạm dừng nguồn | Khâu gửi dừng trước chunk kế tiếp trong lúc đích xử lý hàng đợi.
Đích phát drain | Khâu gửi tiếp tục lấy và ghi chunk kế tiếp.
Kết thúc chuỗi | Pipeline đợi hoàn tất hoặc trả lỗi để caller xử lý tài nguyên.
```

Đọc từ trên xuống và đánh dấu chunk nào đã được đích nhận. Ở simulator **Backpressure**, cho phía sản xuất chạy nhanh hơn phía tiêu thụ. So lượng dữ liệu chờ qua vài bước giữa chế độ có và bỏ qua backpressure. Sau đó giảm tốc phía sản xuất để xem lúc nào hai cách cho kết quả giống nhau. Dùng case ghi file bên dưới để đối chiếu ngưỡng trong mô hình với `writableLength` trên Node.js.

## code

### Ví dụ 1: View dùng chung byte và bản sao byte

Lấy hai byte đầu để sửa header của một bản ghi nhị phân. Dự đoán thay đổi nào nhìn thấy từ buffer gốc.

```js run
import { Buffer } from 'node:buffer';

const packet = Buffer.from([1, 2, 3]);
const view = packet.subarray(0, 2);
const copy = Buffer.from(view);
view[0] = 9;
copy[1] = 8;
console.log(packet.toString('hex'), copy.toString('hex'));
console.log(Buffer.byteLength('đ', 'utf8'), 'đ'.length);
```
```output
090203 0108
2 1
```

`view[0]` ghi vào byte của packet. `copy` giữ bản sao hai byte ở thời điểm tạo nên lần ghi vào `copy[1]` chỉ đổi bản sao. Hai Buffer nhỏ có thể nằm ở các đoạn khác nhau của cùng pool `ArrayBuffer`. `đ` có một đơn vị mã UTF-16 và hai byte UTF-8.

**Lỗi thường gặp** Truyền toàn bộ `view.buffer` cho API nhị phân dù view chỉ đại diện vùng từ `byteOffset` đến `byteOffset + byteLength`.

**Ứng dụng production** Dùng view cho parser đọc ngay. Sao chép phần cần giữ nếu buffer gốc sẽ được tái sử dụng hoặc view nhỏ làm giữ vùng cấp phát lớn.

### Ví dụ 2: Pipeline đổi chữ theo từng chunk và đợi đích hoàn tất

Nguồn hữu hạn đưa hai token ASCII qua một transform vào đích thu kết quả.

```js run
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const upper = new Transform({
  transform(chunk, encoding, done) {
    done(null, chunk.toString('ascii').toUpperCase());
  },
});
const received = [];
const sink = new Writable({
  write(chunk, encoding, done) {
    received.push(chunk.toString('ascii'));
    done();
  },
});
await pipeline(Readable.from(['ab', 'cd'], { objectMode: false }), upper, sink);
console.log(received.join(' '), sink.writableFinished);
```
```output
AB CD true
```

Transform trả từng đầu ra qua callback. Writable dùng callback để báo đã nhận xong từng phần. Khi promise resolve, có thể đọc cả hai kết quả và trạng thái hoàn tất của đích.

**Lỗi thường gặp** Dùng cùng cách giải mã từng chunk cho UTF-8 tùy ý. Case giải mã bên dưới tái hiện ký tự bị cắt.

**Ứng dụng production** Nối nguồn file, transform và đích lưu bằng `pipeline()`. Nếu cần công bố file chỉ khi tác vụ thành công, ghi vào đường dẫn tạm rồi chuyển sang tên chính sau khi hoàn tất, và dọn đường dẫn tạm khi lỗi.

### Ví dụ 3: Gửi tác vụ JavaScript sang một worker

Worker nhỏ bên dưới minh họa đường truyền dữ liệu và kết quả. Dùng URL dữ liệu để toàn bộ ví dụ chạy trong một file ESM.

```js run
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';

const source = `
  import { parentPort, workerData } from 'node:worker_threads';
  const total = workerData.reduce((sum, value) => sum + value ** 2, 0);
  parentPort.postMessage(total);
`;
const url = new URL('data:text/javascript,' + encodeURIComponent(source));
const worker = new Worker(url, { workerData: [2, 3, 4] });
const exit = once(worker, 'exit');
const result = once(worker, 'message');
const [[total], [code]] = await Promise.all([result, exit]);
console.log(total, code);
```
```output
29 0
```

`workerData` được clone khi tạo worker. Worker tính tổng bình phương, gửi `29` và thoát khi công việc đã hết. `once` đợi message hoặc exit và reject nếu có sự kiện `'error'` trong lúc chờ. Với worker tùy ý, quản lý thêm trường hợp worker thoát mà chưa gửi kết quả và giới hạn thời gian chờ.

**Lỗi thường gặp** Tạo worker cho mỗi lần tính vài phần tử. Chi phí khởi động và clone có thể lớn hơn phép tính.

**Ứng dụng production** Tái sử dụng pool cho tác vụ CPU đủ lớn. Gắn ID cho mỗi job và giải phóng slot khi nhận kết quả, lỗi hoặc exit sớm.

### Ví dụ 4: Stream output từ executable riêng

Dùng chính executable Node đang chạy để minh họa `spawn()`. Parent đọc hết `stdout` và đợi stdio đóng.

```js run
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const child = spawn(process.execPath, ['-e', 'console.log("ready")'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
const closed = once(child, 'close');
const output = async () => {
  let text = '';
  for await (const chunk of child.stdout.setEncoding('utf8')) text += chunk;
  return text.trim();
};
const [[code, signal], text] = await Promise.all([closed, output()]);
if (code !== 0) throw new Error(`Child failed: ${code ?? signal}`);
console.log(text, code);
```
```output
ready 0
```

Parent đọc đúng pipe của `stdout`. `stderr` dùng chung đích với parent nên không tạo pipe riêng cần đọc. Handler `'close'` chạy sau khi process kết thúc và các stream stdio của child đã đóng. Đoạn gom chuỗi phù hợp với output ngắn cố định trong ví dụ.

**Lỗi thường gặp** Chỉ đọc `stdout` khi cả `stdout` lẫn `stderr` đều cấu hình `pipe`. Nếu child ghi đầy pipe chưa được đọc, nó có thể kẹt ở thao tác ghi. [Node.js, Child Process](https://nodejs.org/docs/latest-v22.x/api/child_process.html#child-process)

**Ứng dụng production** Với output lớn, nối `stdout` vào đích xử lý dần và tiêu thụ `stderr` đồng thời hoặc chuyển nó đến đích log thích hợp. Kiểm tra mã thoát trước khi đánh dấu tác vụ hoàn tất.

## comparison

| Cách xử lý | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `readFile()` rồi xử lý Buffer | Dễ truy cập bất kỳ byte nào | Giữ dữ liệu cả file trong bộ nhớ, chi phí nhân theo số file cùng xử lý | File nhỏ có giới hạn và cần truy cập ngẫu nhiên |
| `readable.pipe(writable)` | Nối nhanh và có backpressure | Caller chịu trách nhiệm lỗi nguồn, cleanup và tín hiệu hoàn tất của cả chuỗi | Từng stream có chủ sở hữu và chính sách cleanup riêng |
| `await pipeline(...)` | Một điểm chờ kết quả hoặc lỗi, hỗ trợ abort | Có thể destroy đích hoặc nguồn còn mở, kể cả socket; cần kiểm tra vòng đời tài nguyên dùng chung | Tác vụ sở hữu chuỗi xử lý file từ đầu đến cuối |

| Nơi chạy việc | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Main thread với I/O async | Ít chi phí truyền dữ liệu giữa luồng | JavaScript đồng bộ nặng làm request khác chờ | Gọi I/O có API bất đồng bộ, xử lý kết quả ngắn |
| Worker pool | Chạy JavaScript CPU song song và tái dùng worker | Phải giới hạn hàng đợi, truyền dữ liệu và xử lý job lỗi | Tính toán lặp lại và đủ nặng để bù chi phí điều phối |
| Child process | Chạy executable riêng, cách ly bộ nhớ theo process | Tốn tài nguyên khởi động và cần quản lý stdio, exit, timeout | CLI ngoài Node.js hoặc tác vụ cần ranh giới process |

## questions

### Q: Buffer là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: nodejs | project: -

**Ngắn:** Buffer là dãy byte trong Node.js. Tôi dùng nó khi làm việc với file, socket hoặc dữ liệu nhị phân, rồi mới chọn encoding khi cần đổi các byte đó thành chuỗi.

**Sâu:** `Buffer` kế thừa `Uint8Array`. Một view có `byteOffset` và `byteLength`, và backing store có thể lớn hơn view. `Buffer.from(text, 'utf8')` cho byte của chuỗi. **Bẫy follow-up.** `text.length` đếm đơn vị mã UTF-16, nên giá trị này có thể khác `Buffer.byteLength(text, 'utf8')`.

### Q: Stream là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: nodejs | project: -

**Ngắn:** Stream là giao diện để đọc hoặc ghi dữ liệu từng phần. Tôi dùng nó khi có thể xử lý dần đầu vào, ví dụ vừa đọc file vừa nén rồi ghi ra đích.

**Sâu:** Readable cung cấp dữ liệu, writable nhận dữ liệu, duplex có cả hai phía và transform tạo đầu ra từ đầu vào. Chế độ byte và object có cách tính ngưỡng đệm khác nhau. **Bẫy follow-up.** Một `Transform` có thể gom nhiều chunk, tạo nhiều output hoặc chưa phát gì ở một lượt xử lý.

### Q: Backpressure là gì?
> type: fundamental | difficulty: middle | priority: P2 | skills: nodejs | project: -

**Ngắn:** Backpressure là lúc khâu nhận yêu cầu khâu gửi chậm lại. Khi writable đang hoạt động bình thường mà `write()` trả `false`, tôi chờ `'drain'` rồi mới gửi chunk tiếp theo.

**Sâu:** Giá trị `false` trong đường ghi bình thường cho biết đệm đã chạm ngưỡng. Chunk hiện tại đã vào stream. Với producer tự viết, cần theo dõi cả lỗi và việc đích đóng trong lúc chờ. **Bẫy follow-up.** Gửi lại chunk vừa trả `false` làm dữ liệu bị lặp nếu lần ghi đầu thành công.

### Q: pipe và pipeline khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P2 | skills: nodejs | project: -

**Ngắn:** Cả hai đều điều tiết luồng. Khi một tác vụ sở hữu cả chuỗi, tôi dùng `await pipeline()` để có một chỗ nhận lỗi và chờ hoàn tất. Với `pipe()` tôi tự quản lý các phần đó.

**Sâu:** `pipe()` trả đích để nối tiếp và thường gọi `end()` của đích khi nguồn kết thúc. Lỗi nguồn không tự đóng đích. `pipeline()` phối hợp vòng đời các stream và destroy các phần còn hoạt động khi lỗi. **Bẫy follow-up.** Nếu nối thẳng HTTP response, socket có thể bị đóng trước khi handler kịp gửi body lỗi. [Node.js, `stream.pipeline()`](https://nodejs.org/docs/latest-v22.x/api/stream.html#streampipelinestreams-callback)

### Q: Worker thread khác child process thế nào?
> type: fundamental | difficulty: middle | priority: P2 | skills: nodejs | project: -

**Ngắn:** Worker chạy JavaScript ở luồng và isolate riêng trong cùng process. Child process có PID riêng và có thể chạy chương trình bất kỳ. Tôi chọn theo tác vụ cần chạy và mức cách ly cần có.

**Sâu:** Với worker có thể clone, chuyển quyền vùng nhớ hoặc chia sẻ `SharedArrayBuffer`. Child process trao đổi qua stdio hoặc IPC được cấu hình. **Bẫy follow-up.** Worker giúp tách CPU JavaScript ra khỏi main thread, còn một sự cố cấp process vẫn ảnh hưởng tất cả worker trong process đó.

### Q: Tại sao highWaterMark 16 KiB vẫn thấy writableLength vượt 16 KiB?
> type: mechanism | difficulty: middle | priority: P2 | skills: nodejs | project: -

**Ngắn:** `highWaterMark` là ngưỡng phát tín hiệu chờ. Nếu một chunk lớn được nhận, hoặc caller cứ ghi sau khi nhận `false`, đệm có thể vượt ngưỡng.

**Sâu:** Tôi sẽ xem kích thước chunk lớn nhất và log kết quả từng `write()`. Trong một chuỗi còn có đệm ở các stream khác, ngoài dữ liệu đang xử lý. **Bẫy follow-up.** Với object mode, giới hạn mười phần tử có thể chứa mười object rất lớn. Cần giới hạn kích thước từng object nếu có ngân sách byte.

### Q: Một dòng UTF-8 bị lỗi đúng chỗ nối hai chunk, bạn kiểm tra gì?
> type: practical | difficulty: middle | priority: P2 | skills: nodejs | project: -

**Ngắn:** Tôi kiểm tra xem code có gọi `toString('utf8')` riêng trên từng chunk không. Nếu cắt giữa một ký tự, tôi dùng decoder có trạng thái để nhận đủ byte rồi mới giải mã.

**Sâu:** Tái hiện bằng cách chia chuỗi `café` giữa hai byte cuối. `StringDecoder.write()` giữ chuỗi byte chưa đủ và `end()` xử lý phần còn lại khi hết dữ liệu. **Bẫy follow-up.** Giải mã đúng ký tự vẫn có thể trả hai mảnh của cùng một dòng. Parser dòng cần giữ phần chưa có ký tự phân cách. [Node.js, String Decoder](https://nodejs.org/docs/latest-v22.x/api/string_decoder.html)

### Q: Khi nào một worker pool có thể làm đuôi latency dài hơn?
> type: production | difficulty: senior | priority: P2 | skills: nodejs | project: -

**Ngắn:** Khi tốc độ job đến cao hơn tốc độ xử lý, job nằm chờ trong hàng đợi. Tôi đo riêng thời gian chờ và thời gian chạy, rồi xem lại giới hạn hàng đợi, kích thước job và số worker.

**Sâu:** Một job lớn có thể chiếm slot lâu. Nếu tạo quá nhiều worker, chúng còn cạnh tranh CPU với main thread. Clone đầu vào lớn cũng tăng chi phí của caller. **Bẫy follow-up.** Main loop ít lag hơn vẫn có thể đi cùng thời gian xử lý request dài hơn vì request đang đợi worker rảnh.

### Q: Vì sao gửi một ArrayBuffer qua transfer list làm view khác cũng mất dữ liệu?
> type: follow-up | difficulty: senior | priority: P2 | skills: nodejs | project: -

**Ngắn:** Transfer chuyển quyền sở hữu backing store. Mọi view ở phía gửi trỏ vào cùng `ArrayBuffer` đều bị detach. Nếu còn cần đọc, tôi sẽ clone hoặc chuẩn bị một bản sao riêng để transfer.

**Sâu:** Với một `ArrayBuffer` tự cấp phát, có thể thấy `byteLength` về `0` ở phía gửi ngay sau `postMessage`. Kiểm tra mọi alias trước khi quyết định transfer. **Bẫy follow-up.** Buffer lấy từ pool nội bộ có quy tắc riêng. Muốn transfer tường minh, cấp một `ArrayBuffer` riêng vừa đủ cho dữ liệu.

### Q: Vì sao công cụ con chạy xong với input nhỏ nhưng treo khi ghi nhiều log?
> type: production | difficulty: middle | priority: P2 | skills: nodejs | project: -

**Ngắn:** Tôi xem `stdout` và `stderr` có đều được đọc không. Nếu một pipe đầy, chương trình con có thể kẹt ở lần ghi tiếp theo và parent cứ đợi nó thoát.

**Sâu:** Dùng một fixture ghi nhiều byte vào `stderr` và giữ `stdout` bình thường. Kiểm lại cách khai báo `stdio`, chuyển `stderr` sang đích log hoặc đọc đồng thời với `stdout`. **Bẫy follow-up.** Nếu dùng `execFile()` và đã đọc ngầm cả hai bên, lỗi có thể đến từ `maxBuffer`; khi cần đọc dần, chuyển sang `spawn()`.

## cases

### Case: Tên sản phẩm hỏng dấu tại ranh giới byte UTF-8
> group: data-consistency | tech: nodejs | priority: P2 | project: -

#### Scenario
Case minh họa: Trình nhập ghép text từ một file UTF-8 mà nguồn có thể chia chunk ở bất kỳ byte nào.

#### Symptom
Tên `café` thành `caf��` nếu nguồn chia ngay giữa hai byte của `é`.

#### Root Cause
`Buffer.toString()` giải mã mỗi chunk độc lập. Một lần thấy byte mở đầu còn thiếu và lần kia thấy byte nối đứng lẻ.

#### Reproduction
Chạy từng block trên Node.js 22. Fixture cắt sau byte thứ tư, giữa `c3` và `a9` trong UTF-8.

#### Debugging
In `chunk.toString('hex')` ở ranh giới đọc và so với hex của toàn bộ giá trị để xác nhận nguồn vẫn đủ byte.

#### Tools
Node.js `Buffer`, `StringDecoder` và fixture cắt chuỗi theo vị trí byte.

#### Solution
Dùng cùng một `StringDecoder` cho cả nguồn và gọi `end()` đúng lúc hết luồng.

#### Code Before
```js run
const bytes = Buffer.from('café');
const chunks = [bytes.subarray(0, 4), bytes.subarray(4)];
const text = chunks.map(chunk => chunk.toString('utf8')).join('');
console.log(text);
```
```output
caf��
```

#### Code After
```js run
import { StringDecoder } from 'node:string_decoder';

const bytes = Buffer.from('café');
const chunks = [bytes.subarray(0, 4), bytes.subarray(4)];
const decoder = new StringDecoder('utf8');
const text = chunks.map(chunk => decoder.write(chunk)).join('') + decoder.end();
console.log(text);
```
```output
café
```

#### Trade-off
Decoder thêm trạng thái giữa các lượt đọc và thay byte UTF-8 lỗi bằng ký tự thay thế. Nếu hợp đồng yêu cầu từ chối file lỗi, dùng decoder streaming với chế độ `fatal` và test dữ liệu dở ở cuối luồng.

#### Prevention
Thử cắt đầu vào ở từng byte của ký tự nhiều byte, kể cả một ký tự bốn byte và phần cuối bị thiếu.

#### Interview Answer
Tôi sẽ xem hai chunk ở dạng hex. Nếu byte vẫn đủ mà ký tự bị hỏng, khả năng cao code đang giải mã riêng từng mảnh. Tôi giữ một decoder cho cả file rồi test lại đúng vị trí cắt.

### Case: Luồng xuất dữ liệu dồn nhiều bản ghi vào đệm ghi
> group: memory | tech: nodejs | priority: P2 | project: -

#### Scenario
Case minh họa: Producer xuất dữ liệu nhanh hơn đích ghi. Đích cần hoàn thành mỗi lần ghi bất đồng bộ mới nhận lượt tiếp theo.

#### Symptom
Mức `writableLength` cao nhất của fixture là `3` dù ngưỡng ghi là một byte.

#### Root Cause
Vòng lặp vẫn gửi chunk tiếp theo dù `write()` trả `false`, khiến các chunk chờ chất vào đệm của writable.

#### Reproduction
Chạy hai block trên Node.js 22. Giữ ba chunk một byte và dùng `setImmediate` để callback ghi chạy sau vòng đồng bộ.

#### Debugging
Ghi lại kết quả của `write()` cùng `writableLength` ngay sau mỗi lượt. Xác nhận đích đã đi vào trạng thái cần drain ở lượt đầu.

#### Tools
`writableLength`, `writableNeedDrain` và một `Writable` kiểm soát được tốc độ trong test.

#### Solution
Sau khi đo đệm, chờ `'drain'` nếu lượt ghi vừa rồi báo cần dừng. Fixture chỉ có đường ghi thành công.

#### Code Before
```js run
import { once } from 'node:events';
import { Writable } from 'node:stream';

const sink = new Writable({
  highWaterMark: 1,
  write(chunk, encoding, done) { setImmediate(done); },
});
let peak = 0;
for (const chunk of ['a', 'b', 'c']) {
  const ready = sink.write(chunk);
  peak = Math.max(peak, sink.writableLength);
}
const finished = once(sink, 'finish');
sink.end();
await finished;
console.log(peak);
```
```output
3
```

#### Code After
```js run
import { once } from 'node:events';
import { Writable } from 'node:stream';

const sink = new Writable({
  highWaterMark: 1,
  write(chunk, encoding, done) { setImmediate(done); },
});
let peak = 0;
for (const chunk of ['a', 'b', 'c']) {
  const ready = sink.write(chunk);
  peak = Math.max(peak, sink.writableLength);
  if (!ready) await once(sink, 'drain');
}
const finished = once(sink, 'finish');
sink.end();
await finished;
console.log(peak);
```
```output
1
```

#### Trade-off
Đợi drain giảm mức đệm và có thể làm producer chờ thường xuyên nếu ngưỡng quá nhỏ. Với đích có thể lỗi hoặc đóng giữa chừng, `pipeline()` xử lý vòng đời đầy đủ hơn so với vòng lặp demo.

#### Prevention
Test với đích ghi chậm, kiểm tra chunk đến đủ và đúng thứ tự, rồi thêm đường đích báo lỗi trong lúc producer đang chờ.

#### Interview Answer
Tôi sẽ log kết quả của `write()` và độ dài đệm. Nếu đệm tăng sau nhiều lượt trả `false`, producer đang bỏ qua tín hiệu. Tôi cho nó đợi trước chunk kế tiếp rồi chạy lại với cùng đích ghi chậm.

### Case: Bản xem trước mất byte sau khi gửi dữ liệu đi tính toán
> group: state | tech: nodejs | priority: P2 | project: -

#### Scenario
Case minh họa: Parent gửi dãy byte cho tác vụ tính toán, sau đó vẫn cần đọc dãy gốc để dựng bản xem trước.

#### Symptom
Bên nhận thấy byte đầu `7`, còn view phía gửi có chiều dài `0` ngay sau khi gửi.

#### Root Cause
Transfer list chứa backing store của chính view vẫn được dùng để xem trước. `postMessage` chuyển quyền và detach vùng nhớ phía gửi.

#### Reproduction
Chạy hai block. `MessageChannel` dùng cùng cơ chế clone và transfer của `postMessage` nhưng chạy trong một process mà không cần mở worker riêng.

#### Debugging
Đo `bytes.buffer.byteLength` trước và sau lời gọi. Kiểm tra transfer list và tìm mọi view cùng backing store.

#### Tools
`MessageChannel`, `Uint8Array` và debugger đặt breakpoint sau `postMessage`.

#### Solution
Bỏ backing store khỏi transfer list để gửi bản clone. Parent giữ quyền đọc view ban đầu.

#### Code Before
```js run
import { once } from 'node:events';
import { MessageChannel } from 'node:worker_threads';

const { port1, port2 } = new MessageChannel();
const bytes = new Uint8Array([7, 2]);
const received = once(port2, 'message');
port1.postMessage(bytes, [bytes.buffer]);
const [copy] = await received;
console.log(bytes.byteLength, copy[0]);
port1.close();
port2.close();
```
```output
0 7
```

#### Code After
```js run
import { once } from 'node:events';
import { MessageChannel } from 'node:worker_threads';

const { port1, port2 } = new MessageChannel();
const bytes = new Uint8Array([7, 2]);
const received = once(port2, 'message');
port1.postMessage(bytes);
const [copy] = await received;
console.log(bytes.byteLength, copy[0]);
port1.close();
port2.close();
```
```output
2 7
```

#### Trade-off
Clone giữ cả hai bản dữ liệu và tốn thêm bộ nhớ khi payload lớn. Nếu bản xem trước chỉ cần một phần nhỏ, có thể giữ riêng phần đó rồi transfer dãy lớn.

#### Prevention
Ghi rõ quyền sở hữu trong giao kèo của API gửi job. Kiểm tra bên gửi còn đọc được vùng nhớ nếu có bước sử dụng tiếp.

#### Interview Answer
Tôi sẽ đo `byteLength` ngay sau `postMessage`. Nếu nó về không và có transfer list, bên gửi đã chuyển quyền vùng nhớ. Trường hợp vẫn cần dựng preview, tôi giữ bản gốc và gửi bản clone.

### Case: Kết quả nhị phân của CLI bị giải mã thành text
> group: reliability | tech: nodejs | priority: P2 | project: -

#### Scenario
Case minh họa: Một CLI trả một cờ nhị phân qua `stdout`. Parent dùng `execFile()` để nhận output nhỏ rồi đối chiếu từng byte.

#### Symptom
CLI trả `ff00`, parent đọc lại được `efbfbd00`. Mã thoát của CLI vẫn là `0`.

#### Root Cause
`execFile()` mặc định giải mã output bằng UTF-8. Byte `ff` đơn lẻ thành `U+FFFD`, rồi khi tạo Buffer từ chuỗi, ký tự đó được mã hóa thành `efbfbd`.

#### Reproduction
Chạy từng block trên Node.js 22. Child ghi hai byte cố định vào `stdout`. Parent luôn in hex từ giá trị trả về.

#### Debugging
Kiểm tra `Buffer.isBuffer(stdout)` và so output hex với byte mà child ghi trực tiếp.

#### Tools
`node:child_process`, `promisify` và hex dump từ `Buffer`.

#### Solution
Đặt `encoding: 'buffer'` để `stdout` trả byte nguyên dạng.

#### Code Before
```js run
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const command = 'process.stdout.write(Buffer.from([255, 0]))';
const { stdout } = await promisify(execFile)(process.execPath, ['-e', command]);
console.log(Buffer.from(stdout).toString('hex'));
```
```output
efbfbd00
```

#### Code After
```js run
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const command = 'process.stdout.write(Buffer.from([255, 0]))';
const { stdout } = await promisify(execFile)(process.execPath, ['-e', command], { encoding: 'buffer' });
console.log(Buffer.from(stdout).toString('hex'));
```
```output
ff00
```

#### Trade-off
Chế độ buffer giữ nguyên byte. `execFile()` vẫn gom output và áp `maxBuffer`. Nếu output lớn hoặc kích thước khó đoán, đọc dần qua `spawn()`.

#### Prevention
Đưa ít nhất một byte bất hợp lệ với UTF-8 vào fixture nhị phân. So byte đầu ra với giá trị gốc, đồng thời kiểm tra mã thoát.

#### Interview Answer
Tôi tách lỗi mã thoát khỏi lỗi chuyển kiểu output. Ở đây child chạy thành công, nhưng parent đã giải mã byte thành text. Tôi chọn `encoding: 'buffer'` rồi kiểm lại hex của payload.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Node.js | Technical Skills + Experience | DNA Explorer | Đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose. | Có minh chứng dự án | Dẫn chứng cho việc đóng gói ứng dụng Node.js. Kiến thức bổ trợ phỏng vấn về stream, backpressure, worker và tiến trình con. |

## english

### EN: What does a Node.js Buffer hold?

**VI:** Buffer của Node.js giữ dữ liệu gì?

**Answer:** It holds bytes. I choose an encoding when I convert those bytes into a string.

**Answer VI:** Nó giữ byte. Tôi chọn encoding khi chuyển các byte đó thành chuỗi.

**Vocabulary:** byte /baɪt/ byte, convert /kənˈvɝt/ chuyển đổi

**Grammar:** `Convert A into B` diễn tả việc chuyển A thành B.

### EN: What do you do when write returns false?

**VI:** Bạn làm gì khi `write()` trả về `false`?

**Answer:** If the stream is still open and healthy, I wait for `drain` before sending the next chunk. If it closes or fails while I wait, I stop writing.

**Answer VI:** Nếu stream vẫn mở và hoạt động bình thường, tôi chờ `drain` trước khi gửi chunk kế tiếp. Nếu stream đóng hoặc lỗi trong lúc chờ, tôi dừng ghi.

**Vocabulary:** wait /weɪt/ chờ, next /nɛkst/ kế tiếp

**Grammar:** `Before + V-ing` nêu hành động phải chờ bước trước hoàn tất.

### EN: Why use a streaming decoder for UTF-8 input?

**VI:** Vì sao nên dùng decoder streaming cho đầu vào UTF-8?

**Answer:** A character can cross a chunk boundary. The decoder keeps unfinished bytes until the next chunk arrives.

**Answer VI:** Một ký tự có thể nằm trên hai chunk. Decoder giữ các byte chưa đủ cho tới khi chunk sau tới.

**Vocabulary:** character /ˈkærəktɚ/ ký tự, boundary /ˈbaʊndəri/ ranh giới

**Grammar:** `Until + mệnh đề hiện tại đơn` xác định điểm kết thúc của việc chờ.

### EN: When would you move work to a worker thread?

**VI:** Khi nào bạn chuyển công việc sang worker thread?

**Answer:** I would use a worker for heavy JavaScript calculations. The main thread can keep handling other requests while the worker runs.

**Answer VI:** Tôi sẽ dùng worker cho phép tính JavaScript nặng. Main thread vẫn có thể xử lý request khác trong lúc worker chạy.

**Vocabulary:** calculation /ˌkælkjəˈleɪʃən/ phép tính, thread /θrɛd/ luồng

**Grammar:** `While + mệnh đề` diễn tả hai hoạt động cùng diễn ra.

### EN: Why would you wait for a child process to close?

**VI:** Vì sao bạn chờ sự kiện `close` của child process?

**Answer:** I want to know when the process has ended and its output streams are closed. I also check the exit code before I use the result.

**Answer VI:** Tôi muốn biết khi nào process đã kết thúc và các luồng output đã đóng. Tôi cũng kiểm tra mã thoát trước khi dùng kết quả.

**Vocabulary:** exit code /ˈɛɡzɪt ˌkoʊd/ mã thoát, output /ˈaʊtˌpʊt/ đầu ra

**Grammar:** `Has ended` ở hiện tại hoàn thành nhấn mạnh việc kết thúc đã xảy ra.

### EN: What happens to the sender's view after a buffer transfer?

**VI:** Điều gì xảy ra với view phía gửi sau khi transfer buffer?

**Answer:** The sender loses access to the transferred memory. If the sender still needs the bytes, I send a copy.

**Answer VI:** Bên gửi mất quyền truy cập vùng nhớ đã transfer. Nếu bên gửi vẫn cần các byte đó, tôi gửi một bản sao.

**Vocabulary:** sender /ˈsɛndɚ/ bên gửi, access /ˈæksɛs/ quyền truy cập

**Grammar:** `Still` đứng trước động từ chính để nhấn mạnh nhu cầu còn tiếp diễn.

## quick-review

### Key concepts

- `Buffer` lưu byte. `subarray()` tạo view dùng chung bộ nhớ. `Buffer.from(buffer)` sao chép phần byte trong view.
- Readable cung cấp dữ liệu, writable nhận, duplex có hai chiều, transform tạo đầu ra từ đầu vào.
- Worker chạy JavaScript ở một isolate khác trong cùng process. Child process có vòng đời và bộ nhớ riêng ở cấp hệ điều hành.

### Mechanisms

- `write() === false` nghĩa là chunk hiện tại đã được tiếp nhận trên đường ghi bình thường. Dừng trước lượt ghi tiếp theo rồi đợi `'drain'`.
- Hai phía của transform có đệm riêng. Khi đích chậm, tín hiệu cần chờ lan ngược qua các liên kết.
- `pipeline()` điều phối lỗi và hoàn tất cả chuỗi. Transfer vùng nhớ phù hợp làm detach mọi view tương ứng ở phía gửi.

### Common mistakes

- Đếm byte bằng `string.length`, hoặc giải mã từng chunk UTF-8 một cách độc lập.
- Xem `highWaterMark` là mức trần bộ nhớ của cả tác vụ và bỏ qua kích thước mỗi chunk.
- Đợi child thoát trước khi tiêu thụ hai luồng stdio đã đặt thành `pipe`.

### Production solutions

- Tái hiện nghẽn bằng writable chậm rồi đo `writableLength` và số chunk được xử lý trước khi sửa.
- Giới hạn số job chờ của worker pool và đo riêng thời gian xếp hàng, thời gian chạy và chi phí truyền dữ liệu.
- Với executable xuất nhị phân, chọn kiểu Buffer cho kết quả nhỏ và dùng stream cho output lớn.

### Interview keywords

- Backing store, byte offset, object mode, high water mark, drain, pipeline, structured clone, transfer list, child stdio.

### Câu hỏi đào sâu

- Nếu pipeline đã ghi một phần file rồi transform báo lỗi, caller biết lúc nào được phép công bố file và dọn bản tạm bằng cách nào?
- Nếu worker xử lý nhanh nhưng parent chậm khi gửi input lớn, bạn đo bằng cách nào để phân biệt thời gian clone với thời gian đợi slot?
