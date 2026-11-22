> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 8. FRONTEND PERFORMANCE ENGINEERING

## Lý thuyết trọng tâm
**Loading, rendering, interaction, runtime efficiency** là bốn khía cạnh performance. Browser main thread xử lý JS, style, layout, paint/composite. Long tasks làm input chậm.

**Core Web Vitals** (ngưỡng Good, thường xét p75 dữ liệu thực tế):
- **LCP ≤ 2.5s:** phần tử nội dung lớn nhất đủ điều kiện được hiển thị.
- **INP ≤ 200ms:** độ phản hồi tương tác.
- **CLS ≤ 0.1:** dịch chuyển bố cục bất ngờ.

**Bundle optimization:** code splitting (`React.lazy`/dynamic import), tree shaking, dependency audit, bundle analysis. **Network:** TTFB, compression, CDN, preload/fetchpriority có chọn lọc, responsive images, cache headers. **Rendering:** tránh unnecessary React renders, giảm DOM nodes, virtualization, tránh layout thrashing. **Profiling:** Chrome Performance, React Profiler, Lighthouse, field RUM; so sánh trước/sau.

```tsx
const VideoEditor = React.lazy(() => import("./pages/VideoEditor"));
```
```http
Cache-Control: public, max-age=31536000, immutable
```
Cache header trên chỉ phù hợp với static asset có versioned/content-hashed URL.

## Production cases
### Case 1 — React Flow SSE flood
- **Triệu chứng:** 100 workers gửi progress liên tục khiến FPS giảm.
- **Nguyên nhân:** Mỗi event làm clone mọi node và commit React state.
- **Debug:** Event count/sec, Profiler, main-thread timeline.
- **Sửa:** Buffer/coalesce trạng thái có thể gộp theo agentId, selective updates, giữ references.
- **Trade-off:** Buffer dài tăng độ trễ UI; event audit không được drop.

### Case 2 — Search input lag
- **Nguyên nhân:** Filter và render hàng nghìn items khi gõ.
- **Sửa:** `useDeferredValue`, memoization khi có ích, virtualization, server-side search hoặc worker.
- **Trade-off:** Deferred UI có thể tạm thời hiển thị kết quả cũ.

### Case 3 — Memory leak EventSource
```tsx
useEffect(() => {
  const source = new EventSource("/api/events");
  source.onmessage = event => console.log(event.data);
  return () => source.close();
}, []);
```
- **Debug:** Memory snapshots, connections trong Network.
- **Trade-off:** Cần reconnect/resync nếu component remount.

### Case 4 — CLS từ banner
- **Triệu chứng:** Nội dung bị đẩy xuống sau khi ảnh tải.
- **Sửa:** Cung cấp `width`/`height` hoặc `aspect-ratio` để reserve space.

### Case 5 — Layout thrashing
- **Triệu chứng:** Animation/scroll jank.
- **Sửa:** Batch DOM reads trước writes; tránh forced synchronous layouts.

### Case 6 — Bundle quá lớn
- **Triệu chứng:** LCP/TBT xấu trên mobile yếu.
- **Sửa:** Route-level splitting, lazy load editor, audit large dependencies.
- **Trade-off:** Quá nhiều chunks tăng network overhead.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Performance** | /pɚˈfɔːr.məns/ | Hiệu năng |
| **Optimization** | /ˌɑːp.tə.məˈzeɪ.ʃən/ | Tối ưu hóa |
| **Latency** | /ˈleɪ.tən.si/ | Độ trễ |
| **Throughput** | /ˈθruː.pʊt/ | Thông lượng |
| **Rendering** | /ˈren.dɚ.ɪŋ/ | Kết xuất |
| **Profiling** | /ˈproʊ.faɪ.lɪŋ/ | Phân tích hiệu năng |
| **Bottleneck** | /ˈbɑː.təl.nek/ | Điểm nghẽn |
| **Caching** | /ˈkæʃ.ɪŋ/ | Lưu đệm |
| **Virtualization** | /ˌvɝː.tʃu.ə.ləˈzeɪ.ʃən/ | Ảo hóa |
| **Bundle** | /ˈbʌn.dəl/ | Gói mã |
| **Debounce** | /diːˈbaʊns/ | Trì hoãn đến khi ngừng kích hoạt |
| **Measurement** | /ˈmeʒ.ɚ.mənt/ | Sự đo lường |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “Virtualization is more efficient than rendering thousands of rows.”

**Dịch:** Virtualization hiệu quả hơn render hàng nghìn dòng.

**Ngữ pháp:** Comparative. **Cấu trúc:** `Subject + be + more + adjective + than + noun/V-ing`.


---

<a id="bài-9"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — LCP chậm
- **Tín hiệu:** LCP chậm.
- **Giả thuyết nguyên nhân:** Hero resource tải muộn.
- **Cách điều tra:** Web Vitals trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Preload/prioritize đúng asset.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — INP cao
- **Tín hiệu:** INP cao.
- **Giả thuyết nguyên nhân:** Long task lúc interaction.
- **Cách điều tra:** Performance timeline; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Split heavy work.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — CLS cao
- **Tín hiệu:** CLS cao.
- **Giả thuyết nguyên nhân:** Dynamic content thiếu space.
- **Cách điều tra:** Layout shift regions; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Reserve dimensions.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Bundle tăng
- **Tín hiệu:** Bundle tăng.
- **Giả thuyết nguyên nhân:** Dependency lớn.
- **Cách điều tra:** Bundle analyzer; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Tree-shake/code split.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Image decode block
- **Tín hiệu:** Image decode block.
- **Giả thuyết nguyên nhân:** Ảnh quá lớn.
- **Cách điều tra:** Network and trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Resize/modern formats.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Third-party bloat
- **Tín hiệu:** Third-party bloat.
- **Giả thuyết nguyên nhân:** Scripts bên ngoài.
- **Cách điều tra:** Coverage; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Audit vendors.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Virtualized list giật
- **Tín hiệu:** Virtualized list giật.
- **Giả thuyết nguyên nhân:** Overscan sai.
- **Cách điều tra:** Scroll profiling; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Tune windowing.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Cache stampede
- **Tín hiệu:** Cache stampede.
- **Giả thuyết nguyên nhân:** Nhiều request cùng key.
- **Cách điều tra:** Request counts; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Deduplicate/cache.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Web worker overhead
- **Tín hiệu:** Web worker overhead.
- **Giả thuyết nguyên nhân:** Payload copy lớn.
- **Cách điều tra:** Message timings; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Transferables.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Memory leak long session
- **Tín hiệu:** Memory leak long session.
- **Giả thuyết nguyên nhân:** Retained subscriptions.
- **Cách điều tra:** Heap comparison; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cleanup and bound buffers.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 08; viết một minimal reproduction và lưu bước tái hiện.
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
