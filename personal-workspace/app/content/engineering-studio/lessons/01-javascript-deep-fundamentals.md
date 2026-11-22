> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 1. JAVASCRIPT DEEP FUNDAMENTALS

## Lý thuyết trọng tâm
**Execution context** là môi trường thực thi code. Global execution context được tạo khi chương trình bắt đầu; function execution context được tạo mỗi lần gọi hàm. **Call stack** lưu các execution contexts theo LIFO. JavaScript chạy từng đoạn JS đồng bộ trên một call stack của agent đang xét.

**Lexical environment** xác định binding của biến theo vị trí viết code. **Scope chain** cho phép tra cứu biến từ scope hiện tại ra các outer scopes. **Hoisting** là cách các declarations được thiết lập trong giai đoạn khởi tạo: `var` có thể đọc `undefined` trước dòng gán; `let`/`const` nằm trong **Temporal Dead Zone** trước initialization; function declaration thường có thể gọi trước vị trí khai báo trong cùng scope.

```js
console.log(a); // undefined
var a = 1;
// console.log(b); // ReferenceError: TDZ
let b = 2;
function outer() {
  let count = 0;
  return () => ++count;
}
const next = outer();
console.log(next(), next()); // 1, 2
```

**Closure** giữ khả năng truy cập lexical bindings của outer function ngay cả khi outer đã return. Closure không có nghĩa toàn bộ outer stack frame bị giữ nguyên; thứ còn sống phụ thuộc references.

**`this` binding:** regular function phụ thuộc cách gọi; arrow function lấy `this` theo lexical environment. `call`, `apply`, `bind` có thể đặt `this` cho regular functions. **Prototype chain** phục vụ property lookup và chia sẻ methods; `class` trong JS xây trên cơ chế prototype.

**Memory:** stack quản lý execution frames; objects thường nằm ở heap. Garbage collection thu hồi objects không còn reachable. Không nên đồng nhất “RAM tăng” với “memory leak”.

## Production cases
### Case 1 — Event handler mất `this`
- **Triệu chứng:** `Cannot read properties of undefined` khi truyền method làm callback.
- **Nguyên nhân:** Tách method khỏi receiver làm mất implicit `this`.
- **Debug:** Inspect nơi method được truyền; đặt breakpoint ở callback.
- **Sửa:** `bind`, wrapper arrow hoặc dùng class field arrow nếu thích hợp.
```js
class Counter {
  count = 0;
  increment = () => ++this.count;
}
```
- **Trade-off:** Mỗi instance có arrow function riêng, tốn thêm memory so với method trên prototype.

### Case 2 — Closure giữ dữ liệu lớn
- **Triệu chứng:** Heap snapshot còn giữ mảng lớn sau khi đóng màn hình.
- **Nguyên nhân:** Listener/timer còn reference tới closure chứa dữ liệu.
- **Debug:** Chrome Memory → heap snapshots → retaining paths.
- **Sửa:** Cleanup listener/timer, bỏ references khi không còn cần.
- **Trade-off:** Cleanup sai thời điểm có thể làm mất event đang được sử dụng.

### Case 3 — TDZ / hoisting gây lỗi khởi tạo
- **Triệu chứng:** `ReferenceError` khi truy cập `let` trước initialization.
- **Nguyên nhân:** Nhầm hoisting với “có thể dùng trước khai báo”.
- **Sửa:** Khai báo trước khi dùng, hạn chế `var`, tránh init vòng.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Execution context** | /ˌek.səˈkjuː.ʃən ˈkɑːn.tekst/ | Ngữ cảnh thực thi |
| **Call stack** | /kɔːl stæk/ | Ngăn xếp lời gọi |
| **Scope** | /skoʊp/ | Phạm vi |
| **Closure** | /ˈkloʊ.ʒɚ/ | Bao đóng |
| **Hoisting** | /ˈhɔɪ.stɪŋ/ | Cơ chế thiết lập khai báo trước thực thi |
| **Prototype** | /ˈproʊ.tə.taɪp/ | Nguyên mẫu |
| **Binding** | /ˈbaɪn.dɪŋ/ | Liên kết biến |
| **Garbage collection** | /ˈɡɑːr.bɪdʒ kəˈlek.ʃən/ | Thu gom bộ nhớ |
| **Reference** | /ˈref.ɚ.əns/ | Tham chiếu |
| **Initialization** | /ɪˌnɪʃ.əl.əˈzeɪ.ʃən/ | Khởi tạo |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “A closure retains access to its lexical environment.”

**Dịch:** Closure giữ quyền truy cập môi trường từ vựng.

**Ngữ pháp:** Present Simple. **Cấu trúc:** `Subject + Verb(s/es) + Object`.


---

<a id="bài-2"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Closure giữ reference sau unmount
- **Tín hiệu:** Closure giữ reference sau unmount.
- **Giả thuyết nguyên nhân:** Listener chưa remove.
- **Cách điều tra:** Heap snapshot và retaining path; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cleanup listener và kiểm tra lifecycle.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Prototype bị sửa ngoài ý muốn
- **Tín hiệu:** Prototype bị sửa ngoài ý muốn.
- **Giả thuyết nguyên nhân:** Mutate shared prototype.
- **Cách điều tra:** Trace property lookup; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Đóng băng contract, tránh prototype pollution.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — this mất receiver
- **Tín hiệu:** this mất receiver.
- **Giả thuyết nguyên nhân:** Callback truyền method trần.
- **Cách điều tra:** Breakpoint tại callback; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Bind receiver hoặc dùng wrapper.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — TDZ trong vòng import
- **Tín hiệu:** TDZ trong vòng import.
- **Giả thuyết nguyên nhân:** Cyclic module initialization.
- **Cách điều tra:** Trace import graph; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Tách module phụ thuộc vòng.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Map tăng mãi
- **Tín hiệu:** Map tăng mãi.
- **Giả thuyết nguyên nhân:** Cache không eviction.
- **Cách điều tra:** Heap allocation timeline; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** TTL hoặc bounded cache.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — JSON stringify vòng
- **Tín hiệu:** JSON stringify vòng.
- **Giả thuyết nguyên nhân:** Object có circular references.
- **Cách điều tra:** Inspect object graph; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Dùng serialization strategy.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Shallow copy làm mutate nested state
- **Tín hiệu:** Shallow copy làm mutate nested state.
- **Giả thuyết nguyên nhân:** Spread chỉ copy tầng đầu.
- **Cách điều tra:** Compare object identities; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Immutable update đúng tầng.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Equality NaN gây filter sai
- **Tín hiệu:** Equality NaN gây filter sai.
- **Giả thuyết nguyên nhân:** NaN !== NaN.
- **Cách điều tra:** Reproduce bằng Number.isNaN; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Kiểm tra NaN tường minh.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — BigInt lẫn Number gây TypeError
- **Tín hiệu:** BigInt lẫn Number gây TypeError.
- **Giả thuyết nguyên nhân:** Mixed numeric types.
- **Cách điều tra:** Inspect operands; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Chuẩn hóa numeric domain.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Micro-optimization gây regression
- **Tín hiệu:** Micro-optimization gây regression.
- **Giả thuyết nguyên nhân:** Benchmark thiếu dữ liệu thực.
- **Cách điều tra:** Profiler và benchmark A/B; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Tối ưu sau khi đo.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 01; viết một minimal reproduction và lưu bước tái hiện.
2. Thu thập logs, metrics hoặc profiler trace phù hợp; ghi giả thuyết và bằng chứng.
3. Đưa ra hai phương án sửa, giải thích vì sao chọn một phương án.
4. Viết regression test và production checklist cho lỗi đã chọn.

## Kiểm tra tự đánh giá
1. Giải thích cơ chế nền tảng bằng sơ đồ hoặc ví dụ.
2. Nêu ba dấu hiệu cho thấy vấn đề là bug logic, không phải vấn đề hạ tầng.
3. Mô tả quy trình tái hiện → quan sát → giả thuyết → thử nghiệm → xác nhận.
4. Trình bày một trade-off bằng tiếng Anh sử dụng “Although ... , ...”.
5. Trình bày root cause bằng tiếng Anh sử dụng “The issue occurred because ...”.

**Lưu ý chất lượng:** Đây là bản mở rộng thực hành của nội dung tổng hợp đã có. Những lab cases là kịch bản hướng dẫn; chưa có đủ 10 bài phân tích dài với code riêng cho từng case, và phần quiz cần tiếp tục phát triển.
