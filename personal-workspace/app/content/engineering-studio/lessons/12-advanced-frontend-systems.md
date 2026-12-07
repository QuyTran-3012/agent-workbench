> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 12. ADVANCED FRONTEND SYSTEMS

## 1. Lý thuyết cốt lõi

**Realtime transports:** Polling đơn giản khi dữ liệu thay đổi ít; SSE phù hợp server → client streaming, EventSource có reconnect; WebSocket phù hợp hai chiều liên tục. Mọi transport đều cần authentication, resource management, event ordering và recovery strategy.

**Backpressure:** Khi events đến nhanh hơn UI có thể xử lý, cần coalescing progress snapshots theo job, batching render, bounded buffers và kiểm soát tốc độ phát events phía server. Không được coalesce các nghiệp vụ audit/giao dịch cần xử lý từng event. **Versioning:** Chỉ áp dụng event mới hơn theo version có thẩm quyền. **Replay/resync:** SSE event IDs và Last-Event-ID chỉ hữu ích nếu backend hỗ trợ durable history; nếu không, refetch snapshot.

**Large data:** Server-side filtering và keyset/cursor pagination giảm network payload; virtualization giảm DOM nodes; hai phương pháp giải quyết hai vấn đề khác nhau. Sort order phải ổn định (ví dụ `created_at, id`) và có index phù hợp. Search lớn dùng backend query/index, debounce và AbortSignal.

**Web Workers:** Chuyển CPU-heavy computation như graph layout ra ngoài main thread. Có chi phí structured cloning/transfer và cần chống stale worker results. **Offline-first:** IndexedDB drafts, pending mutation queue, retry/idempotency keys, version checks và conflict resolution. Service Worker phục vụ caching/network capabilities; không giống Web Worker.

**Rendering:** CSR, SSR, SSG, ISR, streaming SSR và React Server Components có trade-offs khác nhau. Hydration yêu cầu server HTML và initial client render nhất quán. **Microfrontends:** Chỉ nên xem xét khi team ownership/independent deployments đủ lớn để biện minh chi phí governance, runtime integration và shared dependencies.

**Scalability:** Bao gồm data, rendering, team và operational scalability. Observability cần frontend errors, RUM/Web Vitals, API latency, reconnect rates và privacy controls.

## 2. Code thực hành

```ts
type Progress = { jobId: string; version: number; progress: number };
const pending = new Map<string, Progress>();
function enqueue(event: Progress) {
  const old = pending.get(event.jobId);
  if (!old || event.version > old.version) pending.set(event.jobId, event);
}
function flush(updateJobs: (events: Progress[]) => void) {
  const batch = [...pending.values()];
  pending.clear();
  if (batch.length) updateJobs(batch);
}
// Scheduler gọi flush theo nhịp UI phù hợp; không bỏ critical transitions.
```

```sql
-- Keyset pagination: descending created_at, id
SELECT id, title, created_at FROM tasks
WHERE created_at < $1 OR (created_at = $1 AND id < $2)
ORDER BY created_at DESC, id DESC
LIMIT 50;
-- Cần index và cùng filter/sort criteria giữa các trang.
```

```ts
// graph-layout.worker.ts
self.onmessage = async (event: MessageEvent<{ requestId: number; nodes: unknown[] }>) => {
  const { requestId, nodes } = event.data;
  const positions = computeLayout(nodes); // hàm thuật toán do ứng dụng cung cấp
  self.postMessage({ requestId, positions });
};
// Client chỉ áp dụng response trùng requestId hiện tại.
```

## 3. 15 Production Cases

| # | Sự cố | Nguyên nhân | Giải pháp |
|---|---|---|---|
| 1 | Completed nhưng UI running | Mất event | Replay/snapshot |
| 2 | Bảng 100k rows treo | DOM quá lớn | Virtualization |
| 3 | Graph layout chặn UI | CPU trên main thread | Web Worker |
| 4 | Offline sync ghi đè | Không version check | Optimistic concurrency |
| 5 | Hydration mismatch | Server/client output khác | Deterministic render |
| 6 | Microfrontend trắng trang | Remote failure | Fallback/compatibility |
| 7 | Dashboard lag không rõ nguyên nhân | Thiếu telemetry | RUM/profiling |
| 8 | Events sai thứ tự | Không versioning | Versioned reducer |
| 9 | Memory tăng mãi | Unbounded history | Bounded buffers |
| 10 | Search 5 triệu records chậm | Client filtering | Server indexes/search |
| 11 | Pagination trùng records | Dataset thay đổi | Stable cursor ordering |
| 12 | SSE flood React | Render từng event | Coalescing/selective update |
| 13 | Client cũ sau deploy lỗi | Cache/version mismatch | Asset compatibility |
| 14 | Offline queue gửi trùng | Retry không idempotent | Idempotency keys |
| 15 | 100 clients gây tải lớn | Polling dày | SSE/adaptive polling |

**Case chuyên sâu — 2.000 events/s:** Với 1.000 jobs × 2 updates/s, không cập nhật toàn bộ React Flow cho từng event. Backend chỉ phát các updates cần thiết; frontend coalesce progress theo job, kiểm soát frame budget, tách business events khỏi display-only progress.

**Case chuyên sâu — offline conflicts:** User A sửa vị trí node offline trong khi User B xóa node. Khi A sync, server từ chối stale version; UI cần cho phép resolve hoặc reload, không dùng Last Write Wins vô điều kiện.

## 4. Từ vựng liên quan lý thuyết (IPA Mỹ)

| Từ | IPA Mỹ | Nghĩa / ngữ cảnh |
|---|---|---|
| Scalability | /ˌskeɪ.ləˈbɪl.ə.ti/ | Khả năng mở rộng |
| Throughput | /ˈθruː.pʊt/ | Thông lượng |
| Latency | /ˈleɪ.tən.si/ | Độ trễ |
| Backpressure | /ˈbækˌpreʃ.ɚ/ | Áp lực ngược |
| Coalescing | /ˌkoʊ.əˈles.ɪŋ/ | Gộp cập nhật |
| Deduplication | /diːˌduː.pləˈkeɪ.ʃən/ | Loại trùng |
| Consistency | /kənˈsɪs.tən.si/ | Tính nhất quán |
| Idempotency | /ˌaɪ.demˈpoʊ.tən.si/ | Tính an toàn khi lặp |
| Pagination | /ˌpædʒ.əˈneɪ.ʃən/ | Phân trang |
| Virtualization | /ˌvɝː.tʃu.ə.ləˈzeɪ.ʃən/ | Ảo hóa UI |
| Hydration | /haɪˈdreɪ.ʃən/ | Hydration React |
| Reconciliation | /ˌrek.ənˌsɪl.iˈeɪ.ʃən/ | Đối chiếu đồng bộ |
| Persistence | /pɚˈsɪs.təns/ | Lưu bền vững |
| Concurrency | /kənˈkɝː.ən.si/ | Đồng thời |
| Resilience | /rɪˈzɪl.jəns/ | Khả năng phục hồi |
| Observability | /əbˌzɝː.vəˈbɪl.ə.ti/ | Khả năng quan sát |
| Recovery | /rɪˈkʌv.ɚ.i/ | Khôi phục |
| Conflict | /ˈkɑːn.flɪkt/ | Xung đột |
| Bottleneck | /ˈbɑː.təl.nek/ | Điểm nghẽn |

## 5. Cấu trúc câu tiếng Anh

- **Present Simple:** `The frontend processes realtime events.`
- **Passive:** `Outdated events are ignored by the reducer.`
- **Conditional:** `If the connection fails, the client will reconnect.`
- **Comparative:** `Cursor pagination is often more efficient than large-offset pagination.`
- **Present Perfect:** `We have reduced unnecessary renders.`
- **Modal:** `The backend must validate state transitions.`
- **Reason:** `We chose SSE because the dashboard primarily receives updates.`

## 6. Tự kiểm tra

1. Khi nào SSE tốt hơn WebSocket? Khi nào polling đủ?
2. Backpressure khác UI batching như thế nào?
3. Pagination và virtualization giải quyết hai loại bottleneck gì?
4. Vì sao EventSource reconnect không tự bảo đảm event replay?
5. Cách tránh stale Web Worker result ghi đè layout mới?

---

<a id="bài-13"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — SSE disconnect silent
- **Tín hiệu:** SSE disconnect silent.
- **Giả thuyết nguyên nhân:** Proxy buffering/timeouts.
- **Cách điều tra:** Network stream; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Disable buffering + heartbeat.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Out-of-order events
- **Tín hiệu:** Out-of-order events.
- **Giả thuyết nguyên nhân:** No version ordering.
- **Cách điều tra:** Replay event IDs; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Monotonic version checks.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Missing events after reconnect
- **Tín hiệu:** Missing events after reconnect.
- **Giả thuyết nguyên nhân:** No replay/snapshot.
- **Cách điều tra:** Disconnect test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Resync strategy.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — WebSocket leak
- **Tín hiệu:** WebSocket leak.
- **Giả thuyết nguyên nhân:** Connections not cleaned.
- **Cách điều tra:** Connection count; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Lifecycle cleanup.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Offline stale writes
- **Tín hiệu:** Offline stale writes.
- **Giả thuyết nguyên nhân:** No conflict handling.
- **Cách điều tra:** Offline simulation; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Version conflict UX.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — IndexedDB migration failure
- **Tín hiệu:** IndexedDB migration failure.
- **Giả thuyết nguyên nhân:** Schema mismatch.
- **Cách điều tra:** Upgrade test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Versioned migrations.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Worker message bottleneck
- **Tín hiệu:** Worker message bottleneck.
- **Giả thuyết nguyên nhân:** Serialization overhead.
- **Cách điều tra:** Profile postMessage; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Transferables.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Huge list freezes
- **Tín hiệu:** Huge list freezes.
- **Giả thuyết nguyên nhân:** DOM overload.
- **Cách điều tra:** Profiler; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Virtualization.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — SSR hydration mismatch
- **Tín hiệu:** SSR hydration mismatch.
- **Giả thuyết nguyên nhân:** Non-deterministic render.
- **Cách điều tra:** Server/client diff; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Stable initial output.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Polling overlap
- **Tín hiệu:** Polling overlap.
- **Giả thuyết nguyên nhân:** Requests stack up.
- **Cách điều tra:** Network waterfall; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Single-flight polling.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 12; viết một minimal reproduction và lưu bước tái hiện.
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
