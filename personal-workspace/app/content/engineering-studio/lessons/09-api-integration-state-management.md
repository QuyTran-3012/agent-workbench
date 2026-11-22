> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 9. API INTEGRATION & STATE MANAGEMENT

## Lý thuyết trọng tâm
Phân loại state:
- **Local UI state:** modal, input → `useState`.
- **Shared client state:** selected agent/sidebar → Context, Zustand, Redux Toolkit.
- **Server state:** jobs/tasks từ backend → TanStack Query/RTK Query.
- **URL state:** search/filter/page → search params.
- **Form state:** draft/validation → React Hook Form hoặc local state.
- **Realtime state:** SSE/WebSocket events; xác định source of truth và cách reconcile.

**REST API client:** kiểm tra `response.ok` vì fetch không reject chỉ vì HTTP 404/500; validate response runtime. **TanStack Query:** query keys chứa tất cả params làm đổi dữ liệu; `staleTime` điều khiển freshness; `gcTime` áp dụng cho inactive cache; mutations cần invalidate/update cache; optimistic updates cần rollback an toàn.

```tsx
useQuery({
  queryKey: ["jobs", {page, status}],
  queryFn: () => fetchJobs({page, status}),
  staleTime: 30_000
});
```

**Zustand selectors:** subscribe phần state cần thiết; tránh `useStore()` toàn bộ khi không cần. **Redux Toolkit:** quy ước state/reducers/middleware rõ; RTK Query là lựa chọn thay TanStack Query trong nhiều kiến trúc.

**SSE:** kết nối có thể đứt; cần reconnect và replay qua event IDs hoặc refetch snapshot. Server là nguồn sự thật cho job status; không đánh đồng animation state với business state.

## 12 Production Cases
| # | Case | Root cause | Giải pháp |
|---|---|---|---|
| 1 | Search trả dữ liệu cũ | Request race | Abort/request identity |
| 2 | API bị gọi nhiều lần | Query lifecycle/retry/remount | Cache config, inspect dependencies |
| 3 | UI cũ sau mutation | Cache stale | Invalidate/update |
| 4 | Optimistic rollback sai | Concurrent mutations | Versioning/reconciliation |
| 5 | Dashboard render hàng loạt | Subscribe rộng | Selectors/split state |
| 6 | Refresh mất filters | Chỉ lưu local state | URL search params |
| 7 | SSE reconnect mất events | Thiếu replay/resync | Last-Event-ID/refetch |
| 8 | Nhiều refresh-token calls | Concurrent 401 | Single-flight refresh |
| 9 | Infinite refetch | Sai lifecycle/query keys | Stable keys, fix logic |
| 10 | Data giữa tabs không nhất quán | Cache độc lập | Cross-tab sync/refetch |
| 11 | Form mất draft khi navigate | State ownership | Persist draft đúng scope |
| 12 | API schema đổi làm crash | Không runtime validate | Schema validation/contract tests |

### Case chuyên sâu — Optimistic update
- **Triệu chứng:** User thấy task completed ngay, server từ chối nhưng UI vẫn completed.
- **Sửa:** `onMutate` snapshot, `onError` rollback, `onSettled` invalidate.
- **Trade-off:** Snapshot rollback đơn giản có thể ghi đè mutation đồng thời; cần concurrency design.

### Case chuyên sâu — Single-flight refresh
```ts
let refreshPromise: Promise<string> | null = null;
function getNewAccessToken() {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {refreshPromise = null;});
  }
  return refreshPromise;
}
```
- **Trade-off:** Handle refresh failures, retry limit và tránh infinite 401 loop.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **State** | /steɪt/ | Trạng thái |
| **Mutation** | /mjuːˈteɪ.ʃən/ | Thao tác thay đổi dữ liệu |
| **Cache** | /kæʃ/ | Bộ nhớ đệm |
| **Invalidation** | /ɪnˌvæl.əˈdeɪ.ʃən/ | Làm mất hiệu lực |
| **Optimistic** | /ˌɑːp.təˈmɪs.tɪk/ | Lạc quan |
| **Consistency** | /kənˈsɪs.tən.si/ | Tính nhất quán |
| **Subscription** | /səbˈskrɪp.ʃən/ | Đăng ký theo dõi |
| **Concurrency** | /kənˈkɝː.ən.si/ | Tính đồng thời |
| **Rollback** | /ˈroʊl.bæk/ | Hoàn tác |
| **Refetch** | /ˌriːˈfetʃ/ | Tải lại dữ liệu |
| **Stale** | /steɪl/ | Không còn mới |
| **Persistence** | /pɚˈsɪs.təns/ | Lưu giữ dữ liệu |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “The cache is invalidated after the mutation succeeds.”

**Dịch:** Cache được invalidate sau khi mutation thành công.

**Ngữ pháp:** Passive + time clause. **Cấu trúc:** `Subject + be + V3 + after + Subject + Verb`.


---

<a id="bài-10"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Stale cache
- **Tín hiệu:** Stale cache.
- **Giả thuyết nguyên nhân:** Invalidation thiếu.
- **Cách điều tra:** Query devtools; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Key taxonomy + invalidation.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Optimistic rollback sai
- **Tín hiệu:** Optimistic rollback sai.
- **Giả thuyết nguyên nhân:** Snapshot không đúng.
- **Cách điều tra:** Failure injection; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Rollback context.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Pagination duplicates
- **Tín hiệu:** Pagination duplicates.
- **Giả thuyết nguyên nhân:** Offset khi data mutate.
- **Cách điều tra:** Scroll test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cursor pagination.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Search request race
- **Tín hiệu:** Search request race.
- **Giả thuyết nguyên nhân:** Out-of-order responses.
- **Cách điều tra:** Network timing; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Query key by search.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Auth refresh storm
- **Tín hiệu:** Auth refresh storm.
- **Giả thuyết nguyên nhân:** Parallel 401 refresh.
- **Cách điều tra:** Request logs; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Single-flight refresh.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Realtime cache divergence
- **Tín hiệu:** Realtime cache divergence.
- **Giả thuyết nguyên nhân:** Event không update lists.
- **Cách điều tra:** Compare views; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Reconcile + invalidate.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Retry POST tạo duplicates
- **Tín hiệu:** Retry POST tạo duplicates.
- **Giả thuyết nguyên nhân:** Non-idempotent mutation.
- **Cách điều tra:** Replay requests; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Idempotency key.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Infinite loading
- **Tín hiệu:** Infinite loading.
- **Giả thuyết nguyên nhân:** Error state bị bỏ qua.
- **Cách điều tra:** Mock errors; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Explicit loading/error states.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Cache tenant leakage
- **Tín hiệu:** Cache tenant leakage.
- **Giả thuyết nguyên nhân:** Query key thiếu tenant.
- **Cách điều tra:** Switch account test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Tenant-aware keys.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Offline mutation conflict
- **Tín hiệu:** Offline mutation conflict.
- **Giả thuyết nguyên nhân:** Write khi stale.
- **Cách điều tra:** Reconnect simulation; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Conflict UX.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 09; viết một minimal reproduction và lưu bước tái hiện.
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
