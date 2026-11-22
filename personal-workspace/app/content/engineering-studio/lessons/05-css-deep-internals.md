> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 5. CSS DEEP INTERNALS

## Lý thuyết trọng tâm
**Cascade:** browser quyết định declaration thắng dựa trên origin/importance, cascade layers, specificity, scoping proximity (khi áp dụng), source order. **Specificity** là độ ưu tiên selector, không phải thước đo chất lượng CSS.

**Box model:** content + padding + border + margin; `box-sizing: border-box` khiến width/height bao gồm padding và border.

**Formatting contexts:** block/inline, flex, grid. **Stacking context** tạo hệ quy chiếu xếp lớp; `z-index: 999999` không thể tự vượt khỏi ancestor stacking context.

**Flexbox** phù hợp bố cục một chiều; **Grid** phù hợp hai chiều. **Containing block**, positioning và overflow ảnh hưởng cách tính vị trí.

**Responsive:** media queries, container queries, fluid sizing (`min()`, `max()`, `clamp()`). **CSS containment** và `content-visibility` có thể giảm work trong tình huống phù hợp.

## Production cases
### Case 1 — Modal nằm dưới header dù z-index rất lớn
- **Nguyên nhân:** Modal nằm trong stacking context bị giới hạn.
- **Debug:** DevTools inspect ancestor có `transform`, `opacity`, `isolation`, positioning...
- **Sửa:** Portal tới phù hợp layer root; thiết kế z-index tokens.
- **Trade-off:** Portal ảnh hưởng event semantics/focus/scroll locking cần xử lý.

### Case 2 — Flex item tràn màn hình
- **Nguyên nhân:** Min-size mặc định làm child không co.
- **Sửa:** `min-width: 0` cho flex child thích hợp, `overflow` và text wrapping.
```css
.layout { display: flex; }
.content { flex: 1; min-width: 0; }
```

### Case 3 — Animation gây jank
- **Nguyên nhân:** Animate `top/left/width` làm layout/paint thường xuyên.
- **Sửa:** Ưu tiên `transform`/`opacity` khi đúng thiết kế, đo trên thiết bị thật.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Cascade** | /kæˈskeɪd/ | Quy tắc ưu tiên CSS |
| **Specificity** | /ˌspes.əˈfɪs.ə.ti/ | Độ đặc hiệu |
| **Stacking context** | /ˈstæk.ɪŋ ˈkɑːn.tekst/ | Ngữ cảnh xếp lớp |
| **Flexbox** | /ˈfleks.bɑːks/ | Bố cục flex |
| **Grid** | /ɡrɪd/ | Lưới |
| **Overflow** | /ˌoʊ.vɚˈfloʊ/ | Tràn |
| **Responsive** | /rɪˈspɑːn.sɪv/ | Thích ứng |
| **Containment** | /kənˈteɪn.mənt/ | Giới hạn ảnh hưởng |
| **Compositing** | /kəmˈpɑː.zɪ.tɪŋ/ | Ghép lớp |
| **Breakpoint** | /ˈbreɪk.pɔɪnt/ | Điểm ngắt |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “The modal is positioned inside a stacking context.”

**Dịch:** Modal được định vị trong một stacking context.

**Ngữ pháp:** Passive Voice. **Cấu trúc:** `Subject + be + past participle + prepositional phrase`.


---

<a id="bài-6"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Z-index không tác dụng
- **Tín hiệu:** Z-index không tác dụng.
- **Giả thuyết nguyên nhân:** Stacking context khác nhau.
- **Cách điều tra:** DevTools layers; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Sửa stacking hierarchy.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Grid overflow
- **Tín hiệu:** Grid overflow.
- **Giả thuyết nguyên nhân:** min-width auto.
- **Cách điều tra:** Computed sizes; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** minmax(0,1fr).
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Flex item không co
- **Tín hiệu:** Flex item không co.
- **Giả thuyết nguyên nhân:** min-width mặc định.
- **Cách điều tra:** Layout inspection; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** min-width:0.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — CLS do font swap
- **Tín hiệu:** CLS do font swap.
- **Giả thuyết nguyên nhân:** Metrics khác biệt.
- **Cách điều tra:** Web vitals trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Font loading strategy.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Sticky không hoạt động
- **Tín hiệu:** Sticky không hoạt động.
- **Giả thuyết nguyên nhân:** Ancestor overflow.
- **Cách điều tra:** Inspect ancestors; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Điều chỉnh scroll container.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Mobile viewport lỗi
- **Tín hiệu:** Mobile viewport lỗi.
- **Giả thuyết nguyên nhân:** vh không tính dynamic UI.
- **Cách điều tra:** Device emulation; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** dvh/svh phù hợp.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — CSS specificity war
- **Tín hiệu:** CSS specificity war.
- **Giả thuyết nguyên nhân:** Selector quá đặc hiệu.
- **Cách điều tra:** Computed styles; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cascade layers.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Reflow khi animation
- **Tín hiệu:** Reflow khi animation.
- **Giả thuyết nguyên nhân:** Animate layout properties.
- **Cách điều tra:** Performance trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Transform/opacity.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Dark mode contrast thấp
- **Tín hiệu:** Dark mode contrast thấp.
- **Giả thuyết nguyên nhân:** Tokens không kiểm thử.
- **Cách điều tra:** Contrast audit; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Semantic color tokens.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Container query sai scope
- **Tín hiệu:** Container query sai scope.
- **Giả thuyết nguyên nhân:** Thiếu container-type.
- **Cách điều tra:** Computed CSS; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Khai báo query container.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 05; viết một minimal reproduction và lưu bước tái hiện.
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
