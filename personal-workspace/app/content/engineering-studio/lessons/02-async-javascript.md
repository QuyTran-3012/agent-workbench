> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 2. ASYNC JAVASCRIPT

## Lý thuyết trọng tâm
**Synchronous code** chạy trên call stack. Async work thường được browser/host quản lý; callback vào **task queue** hoặc **microtask queue** khi đủ điều kiện. Sau khi call stack trống, event loop thực hiện microtask checkpoint theo quy tắc host, rồi mới chuyển sang task khác.

**Promise states:** pending, fulfilled, rejected. `.then`, `.catch`, `.finally` đăng ký reactions; `async` function luôn trả Promise; `await` tạm ngừng phần còn lại của async function chứ không chặn toàn bộ main thread.

```js
console.log("A");
setTimeout(() => console.log("D"), 0);
Promise.resolve().then(() => console.log("C"));
console.log("B");
// A, B, C, D (trong browser thông thường)
```

**Concurrency ≠ parallelism:** concurrency là xử lý nhiều công việc xen kẽ/chồng lấp tiến độ; parallelism là thực thi cùng thời điểm trên nhiều đơn vị tính toán.

**Promise.all** fail-fast khi một Promise reject, nhưng không tự hủy các công việc khác. **Promise.allSettled** chờ toàn bộ settled. **AbortController** truyền signal để hủy fetch và một số APIs hỗ trợ signal.

## Production cases
### Case 1 — Search race condition
- **Triệu chứng:** Search `react` nhưng hiện kết quả từ request `rea`.
- **Nguyên nhân:** Request cũ hoàn thành sau request mới.
- **Sửa:** Abort request cũ; chỉ commit kết quả request hiện hành.
```tsx
useEffect(() => {
  const controller = new AbortController();
  fetch(`/api/search?q=${encodeURIComponent(query)}`, {signal: controller.signal})
    .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then(data => { if (!controller.signal.aborted) setResults(data); })
    .catch(e => { if (!controller.signal.aborted) console.error(e); });
  return () => controller.abort();
}, [query]);
```
- **Trade-off:** Abort không đảm bảo backend đã ngừng xử lý.

### Case 2 — `Promise.all` làm toàn bộ dashboard báo lỗi
- **Triệu chứng:** Một widget API lỗi khiến toàn trang mất dữ liệu.
- **Nguyên nhân:** `Promise.all` reject khi một request fail.
- **Sửa:** `Promise.allSettled` cho widgets độc lập; fallback theo từng phần.
- **Trade-off:** UI phải biểu diễn trạng thái partial success.

### Case 3 — Microtask starvation
- **Triệu chứng:** UI không paint dù không có loop đồng bộ rõ ràng.
- **Nguyên nhân:** Chuỗi microtasks tự tạo liên tục.
- **Sửa:** Giới hạn work, yield sang task mới khi phù hợp, đưa CPU-heavy work sang worker.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Asynchronous** | /eɪˈsɪŋ.krə.nəs/ | Bất đồng bộ |
| **Promise** | /ˈprɑː.mɪs/ | Lời hứa (đối tượng Promise) |
| **Microtask** | /ˈmaɪ.kroʊ.tæsk/ | Vi tác vụ |
| **Event loop** | /ɪˈvent luːp/ | Vòng lặp sự kiện |
| **Concurrency** | /kənˈkɝː.ən.si/ | Tính đồng thời |
| **Parallelism** | /ˈper.ə.lel.ɪ.zəm/ | Tính song song |
| **Rejection** | /rɪˈdʒek.ʃən/ | Sự từ chối |
| **Cancellation** | /ˌkæn.səˈleɪ.ʃən/ | Sự hủy bỏ |
| **Race condition** | /reɪs kənˈdɪʃ.ən/ | Điều kiện tranh chấp |
| **Callback** | /ˈkɔːl.bæk/ | Hàm gọi lại |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “If a request is aborted, its result should not update the UI.”

**Dịch:** Nếu request bị hủy, kết quả không nên cập nhật UI.

**Ngữ pháp:** Conditional + modal. **Cấu trúc:** `If + Present Simple, Subject + should + base verb`.


---

<a id="bài-3"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Request cũ ghi đè request mới
- **Tín hiệu:** Request cũ ghi đè request mới.
- **Giả thuyết nguyên nhân:** Out-of-order completion.
- **Cách điều tra:** Network waterfall; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Abort hoặc request identity.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Unhandled rejection
- **Tín hiệu:** Unhandled rejection.
- **Giả thuyết nguyên nhân:** Promise không được catch.
- **Cách điều tra:** unhandledrejection listener; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Catch tại boundary.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Promise.all fail-fast làm mất partial data
- **Tín hiệu:** Promise.all fail-fast làm mất partial data.
- **Giả thuyết nguyên nhân:** Sai combinator.
- **Cách điều tra:** Test một request lỗi; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** allSettled nếu cần partial success.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Retry storm
- **Tín hiệu:** Retry storm.
- **Giả thuyết nguyên nhân:** Retries đồng bộ không jitter.
- **Cách điều tra:** RPS và logs; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Backoff + jitter + limit.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Timeout không cancel request
- **Tín hiệu:** Timeout không cancel request.
- **Giả thuyết nguyên nhân:** Promise.race chỉ đổi kết quả.
- **Cách điều tra:** Network tab; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** AbortController.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Double submit
- **Tín hiệu:** Double submit.
- **Giả thuyết nguyên nhân:** Button không khóa trong flight.
- **Cách điều tra:** Trace requests; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Idempotency key + UI pending.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Infinite microtasks
- **Tín hiệu:** Infinite microtasks.
- **Giả thuyết nguyên nhân:** Microtask chain starvation.
- **Cách điều tra:** Performance timeline; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Yield hợp lý.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Semaphore leak
- **Tín hiệu:** Semaphore leak.
- **Giả thuyết nguyên nhân:** Không release trong finally.
- **Cách điều tra:** Concurrency gauge; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** try/finally.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Polling overlap
- **Tín hiệu:** Polling overlap.
- **Giả thuyết nguyên nhân:** Interval không chờ request trước.
- **Cách điều tra:** Request timeline; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Recursive timeout hoặc single flight.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Async loop không await
- **Tín hiệu:** Async loop không await.
- **Giả thuyết nguyên nhân:** forEach(async) không chờ.
- **Cách điều tra:** Trace completion order; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** for...of hoặc Promise.all có giới hạn.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 02; viết một minimal reproduction và lưu bước tái hiện.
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
