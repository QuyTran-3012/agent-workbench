> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 7. REACT DEEP INTERNALS

## Lý thuyết trọng tâm
**React Fiber** là kiến trúc reconciliation cho phép React tổ chức work theo đơn vị. **Render phase** tính UI dự kiến; **commit phase** áp dụng thay đổi cần thiết. React render lại không đồng nghĩa DOM luôn thay đổi.

**Identity:** component type, vị trí trong tree và `key` ảnh hưởng state preservation. `key` phải ổn định theo dữ liệu, tránh dùng index khi reorder có state.

**Hooks:** gọi ở top-level và cùng thứ tự giữa renders. `useState` cho snapshot của mỗi render; functional updates dùng state mới nhất trong update queue. **Batching** gom updates trong các tình huống React hỗ trợ.

**Effects:** đồng bộ với external systems; cleanup subscriptions, timers, observers, network. **Stale closure** xảy ra khi callback giữ values của render cũ. **Memoization:** `React.memo`, `useMemo`, `useCallback` chỉ có ích khi giải quyết bottleneck đo được.

**Concurrent rendering** có thể bắt đầu, tạm dừng hoặc bỏ một render; không thực hiện side effects trong render. **Suspense** xử lý một số trường hợp chờ async resources được tích hợp; **Error Boundaries** bắt render errors trong phạm vi hỗ trợ, không bắt mọi async/event error.

## 20 React Production Cases — Bảng tra cứu
| # | Triệu chứng | Root cause | Cách debug / hướng sửa |
|---|---|---|---|
| 1 | Re-render không cần thiết | Props reference mới | React Profiler, stable references |
| 2 | `useEffect` gọi API lặp | Dependencies/remount/StrictMode | Trace effect, đúng lifecycle |
| 3 | Search hiển thị kết quả sai | Request race | Abort + request identity |
| 4 | `setState` không tăng như kỳ vọng | Snapshot/batching | Functional update |
| 5 | Timer đọc giá trị cũ | Stale closure | Dependencies/ref/functional state |
| 6 | List mất state khi reorder | Unstable `key` | Stable IDs |
| 7 | RAM tăng, events lặp | Thiếu cleanup | Heap snapshot, unsubscribe |
| 8 | Context đổi làm nhiều component render | Context scope rộng | Split contexts/selectors |
| 9 | `React.memo` không có tác dụng | Object/function props mới | Profile, stabilize props |
| 10 | Dashboard 10k rows lag | DOM quá lớn | Virtualization |
| 11 | React Flow lag realtime | Mọi nodes bị clone | Selective immutable update |
| 12 | Input lag khi filter | Sync expensive work | Deferred UI, worker, virtualization |
| 13 | Modal reset state | Remount/identity/key | Kiểm tra component tree |
| 14 | Hydration mismatch | Server/client output khác | Deterministic render, client-only effects |
| 15 | Response cũ ghi đè mới | Async race | Abort/request sequence |
| 16 | Infinite rendering loop | State update trong render/effect cycle | React DevTools, dependencies |
| 17 | SSE flood UI | Quá nhiều state commits | Coalesce droppable events |
| 18 | Component nặng chặn main thread | Long tasks | Performance profiler, worker |
| 19 | Lạm dụng memoization | Optimization không đo | Benchmark, remove unnecessary memo |
| 20 | Side effect trong render bị chạy lại | Concurrent rendering semantics | Pure render, move to effect/event |

### Case chuyên sâu — React Flow cập nhật mọi node
```tsx
// Sai: tạo object mới cho tất cả nodes
setNodes(nodes => nodes.map(node => ({...node, data: {...node.data}})));

// Tốt hơn: giữ reference của node không thay đổi
setNodes(nodes => nodes.map(node => {
  if (node.id !== update.id) return node;
  if (node.data.status === update.status) return node;
  return {...node, data: {...node.data, status: update.status}};
}));
```
- **Debug:** React Profiler, Chrome Performance, đếm event rate.
- **Trade-off:** Coalescing progress statuses giảm commits nhưng không được bỏ audit/transaction events.

### Case chuyên sâu — Stale closure
```tsx
useEffect(() => {
  const id = setInterval(() => {
    setProgress(p => p + 1);
  }, 1000);
  return () => clearInterval(id);
}, []);
```
Functional update tránh phụ thuộc vào giá trị `progress` bị capture ở render đầu.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Fiber** | /ˈfaɪ.bɚ/ | Đơn vị kiến trúc React Fiber |
| **Reconciliation** | /ˌrek.ənˌsɪl.iˈeɪ.ʃən/ | Đối chiếu UI |
| **Commit** | /kəˈmɪt/ | Áp dụng thay đổi |
| **Snapshot** | /ˈsnæp.ʃɑːt/ | Ảnh chụp trạng thái |
| **Batching** | /ˈbætʃ.ɪŋ/ | Gom cập nhật |
| **Stale closure** | /steɪl ˈkloʊ.ʒɚ/ | Closure giữ giá trị cũ |
| **Memoization** | /ˌmem.ə.əˈzeɪ.ʃən/ | Ghi nhớ kết quả tính |
| **Subscription** | /səbˈskrɪp.ʃən/ | Đăng ký theo dõi |
| **Hydration** | /haɪˈdreɪ.ʃən/ | Gắn React lên HTML SSR |
| **Concurrent** | /kənˈkɝː.ənt/ | Đồng thời |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “React may render a component without changing the DOM.”

**Dịch:** React có thể render component mà không thay đổi DOM.

**Ngữ pháp:** Modal + without. **Cấu trúc:** `Subject + may + verb + without + V-ing`.


---

<a id="bài-8"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Effect infinite loop
- **Tín hiệu:** Effect infinite loop.
- **Giả thuyết nguyên nhân:** Unstable dependency.
- **Cách điều tra:** React profiler; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Stabilize dependency/derive state.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Stale closure trong timer
- **Tín hiệu:** Stale closure trong timer.
- **Giả thuyết nguyên nhân:** Callback capture state cũ.
- **Cách điều tra:** Trace renders; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Functional update.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Key index làm mất state
- **Tín hiệu:** Key index làm mất state.
- **Giả thuyết nguyên nhân:** List reorder.
- **Cách điều tra:** Reorder test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Stable domain IDs.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Unnecessary rerenders
- **Tín hiệu:** Unnecessary rerenders.
- **Giả thuyết nguyên nhân:** Broad context subscription.
- **Cách điều tra:** React Profiler; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Split contexts/selectors.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Hydration mismatch
- **Tín hiệu:** Hydration mismatch.
- **Giả thuyết nguyên nhân:** Server/client output khác.
- **Cách điều tra:** Hydration warnings; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Deterministic render.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Effect double-run lộ bug
- **Tín hiệu:** Effect double-run lộ bug.
- **Giả thuyết nguyên nhân:** Cleanup không đối xứng.
- **Cách điều tra:** StrictMode test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Correct cleanup.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Expensive derived state
- **Tín hiệu:** Expensive derived state.
- **Giả thuyết nguyên nhân:** Recompute mỗi render.
- **Cách điều tra:** Profiler; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Memoize khi đáng giá.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Input lag
- **Tín hiệu:** Input lag.
- **Giả thuyết nguyên nhân:** Urgent/nonurgent work lẫn.
- **Cách điều tra:** Interaction trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Transition/deferred value.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Race after unmount
- **Tín hiệu:** Race after unmount.
- **Giả thuyết nguyên nhân:** Async response không còn relevant.
- **Cách điều tra:** Request trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Abort và guard.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Context value đổi identity
- **Tín hiệu:** Context value đổi identity.
- **Giả thuyết nguyên nhân:** Inline object recreated.
- **Cách điều tra:** Profiler; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Memoized provider value.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 07; viết một minimal reproduction và lưu bước tái hiện.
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
