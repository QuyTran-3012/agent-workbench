> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 3. BROWSER INTERNALS

## Lý thuyết trọng tâm
**Browser architecture:** browser process, renderer process, networking, GPU; chi tiết phụ thuộc trình duyệt. **DOM** biểu diễn tài liệu; **CSSOM** mô hình styles; render tree và layout quyết định hình học; paint tạo lệnh vẽ; compositing kết hợp layers.

**Critical rendering path:** HTML parse → DOM; CSS parse → CSSOM; tính style → layout → paint → composite. JavaScript và CSS có thể trì hoãn hiển thị tùy vị trí/tải và dependencies.

**Event propagation:** capture → target → bubble. **Event delegation** đặt listener ở ancestor và dùng `event.target.closest(...)` để xử lý nhiều children.

**Reflow/layout** tính hình học; **repaint** cập nhật pixels; transform/opacity có thể tránh layout và thường thích hợp cho animation. Browser không đảm bảo mọi transform đều hoàn toàn miễn phí.

**Storage:** cookies được gửi theo chính sách domain/path/SameSite; localStorage là synchronous và không tự bảo vệ khỏi XSS; IndexedDB hỗ trợ dữ liệu cấu trúc lớn, async.

## Production cases
### Case 1 — Layout thrashing
- **Triệu chứng:** Cuộn bảng hoặc kéo node bị giật.
- **Nguyên nhân:** Ghi style rồi đọc geometry xen kẽ.
```js
// Không tốt: repeated write → read
elements.forEach(el => { el.style.width = "300px"; console.log(el.offsetWidth); });
// Tốt hơn: batch reads rồi writes
const widths = elements.map(el => el.offsetWidth);
elements.forEach(el => { el.style.width = "300px"; });
```
- **Debug:** Chrome DevTools Performance → forced reflow/layout.
- **Trade-off:** Batch reads cần cân nhắc khi dữ liệu phải cập nhật phụ thuộc lẫn nhau.

### Case 2 — Listener bị đăng ký lặp
- **Triệu chứng:** Một click gọi callback nhiều lần sau khi chuyển trang.
- **Nguyên nhân:** Thiếu `removeEventListener`/cleanup.
- **Sửa:** Register/unregister đúng lifecycle; event delegation khi phù hợp.

### Case 3 — Long task chặn input
- **Triệu chứng:** Người dùng gõ chậm dù network nhanh.
- **Nguyên nhân:** Main thread xử lý tính toán nặng.
- **Sửa:** Profile; giảm JS; virtualization; worker; chia nhỏ work.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Renderer** | /ˈren.dɚ.ɚ/ | Bộ kết xuất |
| **Layout** | /ˈleɪ.aʊt/ | Bố cục |
| **Paint** | /peɪnt/ | Vẽ |
| **Composite** | /kəmˈpɑː.zɪt/ | Ghép lớp |
| **Propagation** | /ˌprɑː.pəˈɡeɪ.ʃən/ | Lan truyền |
| **Delegation** | /ˌdel.əˈɡeɪ.ʃən/ | Ủy quyền |
| **Viewport** | /ˈvjuː.pɔːrt/ | Vùng nhìn |
| **Main thread** | /meɪn θred/ | Luồng chính |
| **Reflow** | /ˌriːˈfloʊ/ | Tính lại bố cục |
| **Storage** | /ˈstɔː.rɪdʒ/ | Lưu trữ |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “The browser calculates layout before painting.”

**Dịch:** Trình duyệt tính layout trước khi paint.

**Ngữ pháp:** Present Simple. **Cấu trúc:** `Subject + Verb(s/es) + Object + before + V-ing`.


---

<a id="bài-4"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Forced synchronous layout
- **Tín hiệu:** Forced synchronous layout.
- **Giả thuyết nguyên nhân:** Đọc layout sau DOM write.
- **Cách điều tra:** Performance recording; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Batch reads/writes.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Layout shift từ ảnh
- **Tín hiệu:** Layout shift từ ảnh.
- **Giả thuyết nguyên nhân:** Thiếu dimensions.
- **Cách điều tra:** CLS trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Set aspect ratio.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Main thread bị chặn
- **Tín hiệu:** Main thread bị chặn.
- **Giả thuyết nguyên nhân:** Long synchronous task.
- **Cách điều tra:** Long tasks trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Chunk work hoặc worker.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Detached DOM retained
- **Tín hiệu:** Detached DOM retained.
- **Giả thuyết nguyên nhân:** Listeners giữ nodes.
- **Cách điều tra:** Heap snapshot; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cleanup references.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Cache cũ hiển thị app lỗi
- **Tín hiệu:** Cache cũ hiển thị app lỗi.
- **Giả thuyết nguyên nhân:** Asset cache mismatch.
- **Cách điều tra:** Network cache headers; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Versioned assets.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Storage quota exceeded
- **Tín hiệu:** Storage quota exceeded.
- **Giả thuyết nguyên nhân:** IndexedDB tăng không giới hạn.
- **Cách điều tra:** Storage estimate; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Quota handling.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Too many DOM nodes
- **Tín hiệu:** Too many DOM nodes.
- **Giả thuyết nguyên nhân:** Render list không virtualization.
- **Cách điều tra:** Elements count; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Virtualize list.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Paint quá đắt
- **Tín hiệu:** Paint quá đắt.
- **Giả thuyết nguyên nhân:** Shadow/blur diện rộng.
- **Cách điều tra:** Paint profiler; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Giảm repaint area.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Compositing layer explosion
- **Tín hiệu:** Compositing layer explosion.
- **Giả thuyết nguyên nhân:** will-change lạm dụng.
- **Cách điều tra:** Layers panel; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Giới hạn promoted layers.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Third-party script block
- **Tín hiệu:** Third-party script block.
- **Giả thuyết nguyên nhân:** Script đồng bộ ngoài kiểm soát.
- **Cách điều tra:** Performance trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Async/defer và budget.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 03; viết một minimal reproduction và lưu bước tái hiện.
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
