Khi một thao tác đổi giao diện, trình duyệt phải tính lại những gì trước khi bạn thấy pixel mới? Bài này nối DOM và CSSOM với layout, paint và composite, rồi dùng trace để tìm chi phí thật của một thao tác. Đây là cách giải thích vì sao cùng một thay đổi trên UI có thể chạy mượt ở màn hình nhỏ nhưng giật với dữ liệu lớn.

## objectives

- Lần được đường từ HTML và CSS tới frame đầu tiên và frame sau một lần đổi style.
- Chỉ ra bước nào tạo hình học, bước nào ghi lệnh vẽ và bước nào ghép nội dung đã raster.
- Dự đoán được khi nào phép đọc hình học có thể buộc browser cập nhật layout đồng bộ.
- Kiểm chứng layer promotion và tìm forced layout bằng Chrome DevTools.
- Sửa được một vòng lặp đọc ghi xen kẽ mà vẫn giữ đúng hợp đồng đo.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| rendering | /ˈrɛndərɪŋ/ | dựng hình | Đưa trạng thái tài liệu thành hình ảnh trình bày trên màn hình |
| document object model | /ˈdɑkjəmənt ˈɑbdʒɛkt ˈmɑdəl/ | mô hình đối tượng tài liệu | Cây node có thể truy vấn và thay đổi qua API |
| computed style | /kəmˈpjutɪd staɪl/ | kiểu đã tính | Giá trị CSS sau khi giải quyết cascade và các phép tính đến mức computed value |
| layout | /ˈleɪˌaʊt/ | tính bố cục | Xác định kích thước và vị trí của các hộp hoặc fragment |
| paint | /peɪnt/ | ghi lệnh vẽ | Xác định thứ tự và nội dung cần vẽ |
| rasterization | /ˌræstərəˈzeɪʃən/ | raster hóa | Chuyển lệnh vẽ thành pixel |
| compositing | /kəmˈpɑzɪtɪŋ/ | ghép lớp | Ghép nội dung và hiệu ứng thành frame để trình bày |
| invalidation | /ɪnˌvæləˈdeɪʃən/ | đánh dấu cần tính lại | Xác định phần kết quả cũ cần cập nhật sau một thay đổi |
| layer promotion | /ˈleɪɚ prəˈmoʊʃən/ | đưa lên lớp compositing | Quyết định của engine có thể cho phép tái sử dụng nội dung đã raster |
| layout thrashing | /ˈleɪˌaʊt ˈθræʃɪŋ/ | tính lại layout liên tục | Ghi làm mất hiệu lực hình học rồi đọc hình học nhiều lần liên tiếp |

## fundamentals

### WHAT: Từ dữ liệu tài liệu tới pixel

HTML parser xây DOM từ luồng token. Trình duyệt nạp và phân tích CSS thành các rule có cấu trúc. CSSOM định nghĩa API và mô hình thao tác stylesheet, rule và giá trị CSS. Engine áp dụng cascade, inheritance và các quy tắc tính giá trị cho phần tử. Hình học đến từ layout, khi browser giải quyết những ràng buộc như kích thước khối chứa, nội dung xuống dòng, flex hoặc grid. Hộp sinh ra từ CSS có thể khác cây DOM. Một phần tử `display: none` không tạo hộp cho chính nó và hậu duệ, còn pseudo-element có thể tạo hộp dù bạn không tìm được nó bằng `querySelector`.

### WHY: Mỗi lần thay đổi có đường đi khác nhau

Nếu văn bản xuống thêm một dòng, hàng có thể cao lên và đẩy các hàng bên dưới. Đổi `background-color` thường giữ hình học nhưng làm vùng tương ứng cần được vẽ lại. Một animation `transform` có thể chạy chỉ ở bước composite nếu engine đưa nội dung lên layer phù hợp và dùng lại được pixel đã raster. Kiểm tra trace và Layers trên trang thật để biết layer promotion có xảy ra và còn bước nào phải chạy.

### HOW: Xem lần ghi nào làm dữ liệu cũ mất hiệu lực

Browser thường gom các lần ghi style và xử lý đầu việc còn thiếu ở cơ hội cập nhật rendering. Khi script ghi `style.width` rồi đọc `offsetWidth`, giá trị trả về phải phản ánh hình học hiện tại. Browser có thể phải cập nhật style và layout ngay trong lần đọc. Lặp cặp thao tác đó cho từng hàng dễ trả chi phí đồng bộ nhiều lần. Nếu chỉ cần hình học từ trạng thái cũ, đọc hết số đo rồi ghi. Nếu cần hình học mới, gom mọi lần ghi rồi đọc theo một đợt. [CSSOM View, offsetWidth](https://drafts.csswg.org/cssom-view/#dom-htmlelement-offsetwidth), [Chrome, tránh layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)

### Khi nào dùng, khi nào không

- Dùng CSS cho chuyển động đơn giản và chỉ chọn `transform` khi cần đổi vị trí nhìn thấy của hộp. Dùng layout khi vị trí mới phải đẩy các hộp xung quanh.
- Dùng `requestAnimationFrame` để gom cập nhật hình ảnh theo nhịp render. Tránh giữ callback lâu và sắp lại thứ tự các lần đọc ghi bên trong callback nếu trace có forced layout.
- Chỉ thử `will-change` trên vùng đo được là có lợi. Lớp và tile có chi phí bộ nhớ, raster và chuẩn bị. Tác động của hint tùy engine.

### Hiểu lầm thường gặp

- DOM mutation có thể phát sinh trong một task, nhưng thời điểm trình bày frame còn theo cơ hội render của browser. Cơ chế task và microtask xem bài 1.3.
- `opacity: 0` làm nội dung trong suốt. Phần tử vẫn có thể chiếm chỗ, bắt pointer và nhận focus nếu có thể focus.
- CSS tải qua `link rel="stylesheet"` áp dụng cho môi trường hiện tại có thể chặn lần render đầu. Classic script parser-inserted có thể chờ stylesheet đang chặn script. Tiến độ HTML parser và tiến độ render là hai thứ cần quan sát riêng.

## internals

Xét một thẻ với ảnh và dòng mô tả. Lần đầu cần dựng nội dung mới. Ở frame kế tiếp, một sự kiện chỉ cập nhật màu nền của thẻ.

| Bước | Dữ liệu browser dùng | Sản phẩm hoặc việc làm lại |
|---|---|---|
| 1. Đọc tài liệu | HTML tokens, stylesheet đã phân tích | DOM và rule CSS có thể dùng để tính style |
| 2. Resolve style | Selector matching, cascade, inheritance, giá trị mặc định | Giá trị style cần thiết cho từng phần tử bị ảnh hưởng |
| 3. Layout | Style, kích thước khối chứa, intrinsic size của ảnh và chữ | Hình học hộp hoặc fragment. Đổi màu nền thuần túy thường dùng lại hình học |
| 4. Paint | Hình học, thứ tự vẽ, clip, background, chữ | Lệnh vẽ cho phần nội dung thay đổi |
| 5. Raster và composite | Lệnh vẽ, tile đã có, layer và thuộc tính hiệu ứng | Raster nội dung cần thiết rồi dùng lại hoặc ghép các phần thích hợp cho frame |

Ở Chromium, main thread của renderer chạy JavaScript giao diện và nhiều công đoạn như style, layout, paint. Pipeline RenderingNG còn có pre-paint, commit và các bước phía compositor. Sau commit, compositor có thể tiếp tục một số animation đủ điều kiện hoặc cuộn trên dữ liệu đã có. Với cập nhật phụ thuộc layout mới hay JavaScript trên main thread, compositor vẫn cần kết quả từ main thread. Raster có thể thực hiện trên worker và dùng GPU hoặc CPU tùy cấu hình. [Chromium, RenderingNG architecture](https://developer.chrome.com/docs/chromium/renderingng-architecture)

`requestAnimationFrame` đăng ký callback cho một cơ hội cập nhật rendering. Nhiều callback có thể chạy trước khi nội dung mới được trình bày. Việc gọi `getBoundingClientRect()` sau thao tác ghi trong callback vẫn có thể buộc cập nhật hình học ngay. Các lần cập nhật cũng có thể giảm nhịp khi tab nền. Với màn hình 60 Hz, khoảng giữa hai nhịp là xấp xỉ 16,7 ms. Script chỉ dùng được phần thời gian còn lại sau công việc khác của frame. [HTML Standard, update the rendering](https://html.spec.whatwg.org/multipage/webappapis.html#update-the-rendering)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ DOM/CSSOM → Style → Layout → Paint → Raster → Composite là cách lần dữ liệu khi debug. HTML mô tả các bước cập nhật rendering có thể quan sát, CSS và CSSOM View quy định cách trình bày và kết quả API. Phân lớp, phạm vi invalidation, bộ đệm raster và việc chia luồng là lựa chọn của engine. Paint trong trace cũng có thể chỉ ghi lệnh vẽ. So cả track main thread và compositor để thấy phần việc thực tế. [CSSOM](https://drafts.csswg.org/cssom/), [Chromium, RenderingNG architecture](https://developer.chrome.com/docs/chromium/renderingng-architecture)

## workflow

```flow
title: Tìm bước chậm khi thay kích thước hàng
Ghi style | Một thao tác đặt width mới cho các hàng trong danh sách.
Đọc hình học | Đọc offsetWidth ngay sau lần ghi nếu cần số đo mới.
Cập nhật đồng bộ | Browser có thể cập nhật style và layout trước khi trả số đo.
Hoàn tất frame | Browser xử lý phần vẽ và ghép còn cần thiết khi có cơ hội render.
Đối chiếu trace | Xem đường gọi vào Layout để biết layout do lần đọc hay do frame bình thường.
```

Đọc theo thứ tự xảy ra. Nhánh đọc hình học là nơi một lần ghi tưởng như rẻ có thể phát sinh chi phí ngay trong handler. Trong simulator **Browser Render Pipeline và Layout Thrashing**, ghi `width`, đọc `offsetWidth` rồi kết thúc frame. So cột forced layout của hai vòng lặp khi tăng N. Chọn `transform` và bật tắt tùy chọn layer riêng để xem giả thiết nào làm mô hình bỏ Paint. Dùng DevTools để kiểm tra giả thiết đó trên DOM thật.

## code

### Ví dụ 1: Đọc hình học ngắt việc gom thay đổi

Mô hình JS bên dưới đếm lần xử lý layout khi cả hai thao tác ghi được phép gom. Nó chỉ mô phỏng cờ layout, không đo trình duyệt.

```js run
function countLayouts(steps) {
  let dirty = false;
  let layouts = 0;

  for (const step of steps) {
    if (step === "write") dirty = true;
    if (step === "read" && dirty) {
      layouts++;
      dirty = false;
    }
  }
  return layouts;
}

console.log(countLayouts(["write", "read", "write", "read"]));
console.log(countLayouts(["write", "write", "read", "read"]));
```
```output
2
1
```

Mỗi lần ghi làm số đo cũ mất hiệu lực trong mô hình. Lần đọc đầu cập nhật hình học rồi xóa cờ. Lần đọc tiếp theo dùng lại kết quả nếu giữa hai lần không có thay đổi.

**Lỗi thường gặp** Suy số lần browser layout chính xác từ mô hình. Phạm vi ảnh hưởng và khả năng dùng lại kết quả cần trace thật.

**Ứng dụng production** Khi đo các cột cùng đổi cỡ, tách đợt ghi cỡ mới khỏi đợt đọc tất cả mép cột.

### Ví dụ 2: Phân biệt kích thước layout và hộp sau transform

Lưu thành HTML rồi mở trong Chrome. Đo một hộp có chiều rộng layout 120 CSS pixel, với transform phóng đôi theo trục ngang.

```html
<!doctype html>
<meta charset="utf-8">
<div id="badge" style="width:120px;height:24px;transform:scaleX(2)"></div>
<script>
  const badge = document.querySelector("#badge");
  console.log(badge.offsetWidth, badge.getBoundingClientRect().width);
</script>
```

Console in `120 240`. `offsetWidth` ở đây cho chiều rộng layout theo CSS pixel, bỏ qua transform. `getBoundingClientRect()` cho hộp bao theo trục tọa độ viewport sau transform. Với phép xoay, hai cạnh của hộp bao còn phụ thuộc góc xoay.

**Lỗi thường gặp** Dùng `offsetWidth` để tính vùng nhìn thấy sau khi zoom bằng CSS transform.

**Ứng dụng production** Dùng rect nếu cần neo popover theo cạnh hộp bao sau transform. Hộp bao có thể gồm cả phần bị clip hoặc nằm ngoài viewport. Đọc tọa độ trong cùng hệ quy chiếu với popover.

### Ví dụ 3: Tách đổi style và thời điểm xem frame

Mở file HTML, record Performance, bấm nút và xem callback trên track Main.

```html
<!doctype html>
<meta charset="utf-8">
<button id="apply">Đổi màu</button>
<p id="status" style="background:gold">Đang chờ</p>
<script>
  document.querySelector("#apply").onclick = () => {
    requestAnimationFrame(() => {
      document.querySelector("#status").style.backgroundColor = "lime";
      performance.mark("color-written");
    });
  };
</script>
```

Dòng trạng thái đổi sang xanh. Mark `color-written` xuất hiện khi script đã ghi style. Đối chiếu mốc đó với Paint hoặc frame kế trong trace. Đổi nền ở ví dụ này không yêu cầu hộp đổi cỡ.

**Lỗi thường gặp** Dùng thời điểm gọi `performance.mark` làm bằng chứng rằng pixel đã lên màn hình.

**Ứng dụng production** Đặt mark ở lúc app commit thay đổi để tìm nhanh đoạn trace tương ứng với thao tác của người dùng.

## comparison

| Thay đổi | Ưu điểm | Chi phí hoặc giới hạn | Khi dùng |
|---|---|---|---|
| `width`, `height` | Bố cục và hàng xóm phản ánh kích thước mới | Có thể lan layout tới vùng phụ thuộc, cộng thêm chi phí vẽ | Mở vùng nội dung cần đẩy phần sau xuống |
| `background-color` | Phản hồi màu mà giữ nguyên hình học | Vẫn có thể cần ghi lệnh vẽ và raster vùng bị đổi | Đánh dấu một thẻ đã chọn |
| `transform`, `opacity` | Có thể tái sử dụng nội dung layer đã raster | Đường composite-only tùy layer promotion, engine và nội dung. Transform có thể đổi containing block | Di chuyển lớp giao diện hoặc fade |
| Gom đợt đọc và ghi | Giảm việc cập nhật đồng bộ lặp lại | Cần phân biệt số đo trước và sau thay đổi | Đo hàng loạt phần tử để căn cột |

## questions

### Q: DOM là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: html | project: -

**Ngắn:** DOM là mô hình đối tượng của tài liệu. Qua API DOM, mình có thể tìm node hoặc đổi nội dung một hàng. Browser dùng trạng thái của cây này cùng các quy tắc CSS để dựng hình.

**Sâu:** Parser có thể chèn các phần tử ngầm định nên cây DOM thực tế có thể khác cấu trúc bạn hình dung khi đọc HTML nguồn. CSS còn sinh hộp theo quy tắc riêng. **Bẫy follow-up.** Một node có mặt trong DOM nhưng `display: none` thì không có hộp layout.

### Q: CSSOM là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: css-scss | project: -

**Ngắn:** CSSOM là mô hình và API cho phần CSS của tài liệu. Qua đó tôi có thể xem stylesheet và các rule. Browser còn phải áp dụng cascade cùng inheritance để biết style của từng phần tử.

**Sâu:** `element.style` truy cập khai báo inline. `getComputedStyle(element)` trả resolved values, có property trả used value tùy quy định CSSOM. **Bẫy follow-up.** Thấy chiều rộng trả về theo pixel qua API này chưa đủ để kết luận mọi computed value trong đặc tả đều là một kích thước đã qua layout.

### Q: Layout là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: css-scss | project: -

**Ngắn:** Layout là bước tính hình học. Chẳng hạn browser cần biết ô rộng bao nhiêu, văn bản xuống bao nhiêu dòng và phần tử kế bên bắt đầu ở đâu. Đổi nội dung hoặc kích thước có thể buộc tính lại phần liên quan.

**Sâu:** Box của một phần tử có thể tạo nhiều fragment khi nội dung bị tách qua nhiều dòng hoặc cột. Chi phí layout phụ thuộc vào vùng có hình học bị ảnh hưởng. **Bẫy follow-up.** Một lần ghi style có thể chỉ đánh dấu thay đổi, rồi layout chạy ở lần đọc cần hình học hoặc ở cơ hội render sau.

### Q: Paint và composite khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P2 | skills: css-scss | project: -

**Ngắn:** Paint xác định vẽ gì và theo thứ tự nào. Raster chuyển lệnh đó thành pixel. Composite dùng các phần nội dung đã có cùng thông tin clip, opacity hay transform để ghép frame.

**Sâu:** Một lớp đã raster có thể được di chuyển bằng cách cập nhật thuộc tính phía compositor. Phần tử vẫn có thể cần raster tile mới nếu trước đó tile chưa sẵn. **Bẫy follow-up.** Một stacking context trong CSS quy định thứ tự xếp chồng, còn compositing layer do engine quyết định.

### Q: Layout thrashing là gì?
> type: fundamental | difficulty: middle | priority: P2 | skills: javascript, css-scss | project: -

**Ngắn:** Đó là khi code liên tục làm layout cũ mất hiệu lực rồi đòi đọc hình học mới ngay. Với một danh sách, ghi chiều rộng và đọc `offsetWidth` ở từng lượt có thể làm layout lặp ngay trong handler.

**Sâu:** Đọc liên tiếp khi hình học còn hợp lệ có thể dùng lại kết quả. Tôi sẽ lần từ sự kiện Layout lên call stack để tìm phép ghi trước lần đọc. **Bẫy follow-up.** Nếu phải đo sau cập nhật, gom ghi trước rồi mới gom đọc. Đọc trước mọi lần ghi sẽ đổi ý nghĩa phép đo.

### Q: Khi kéo thanh bên, có thể thay width bằng scaleX ngay không?
> type: practical | difficulty: middle | priority: P2 | skills: css-scss | project: -

**Ngắn:** Tôi sẽ hỏi phần nội dung bên cạnh có phải đổi bề rộng theo thanh bên không. Nếu có, `scaleX` chỉ đổi hình nhìn thấy và có thể làm chữ méo, nên tôi vẫn cần áp dụng thay đổi bố cục.

**Sâu:** Nếu chỉ cần preview trong lúc kéo, có thể di chuyển một đường chỉ dẫn rồi đổi `width` khi thả. Chi phí là layout thật phản hồi muộn hơn. **Bẫy follow-up.** Nếu người dùng cần nhìn văn bản xuống dòng ngay lúc kéo, preview bằng đường chỉ dẫn không giữ trải nghiệm đó.

### Q: Vì sao đặt vòng đọc ghi vào requestAnimationFrame vẫn có forced layout?
> type: follow-up | difficulty: middle | priority: P2 | skills: javascript | project: -

**Ngắn:** Callback chỉ đưa code vào một thời điểm thuận tiện trước lần cập nhật hình ảnh. Nếu code ghi rồi đọc hình học ngay trong callback, browser vẫn phải trả số đo mới. Tôi vẫn cần gom lượt đọc ghi.

**Sâu:** Hai callback khác nhau trong cùng một cơ hội render cũng có thể làm lẫn thứ tự nếu callback đầu ghi và callback sau đọc. **Bẫy follow-up.** Đưa công việc qua một lần `await Promise.resolve()` chỉ lên microtask, không tạo bảo đảm rằng browser đã trình bày frame ở giữa.

### Q: Vì sao transform làm hộp fixed cuộn theo một container?
> type: mechanism | difficulty: middle | priority: P2 | skills: css-scss | project: -

**Ngắn:** Tôi sẽ kiểm tra tổ tiên có `transform` khác `none` không. Transform có thể tạo containing block cho phần tử fixed bên trong, nên hệ tọa độ của hộp có thể theo tổ tiên đó khi cuộn.

**Sâu:** Tìm tổ tiên gần nhất thiết lập containing block. Nếu hộp cần neo viewport, đưa nó ra khỏi vùng biến đổi hoặc bỏ transform khi có thể. **Bẫy follow-up.** Tăng `z-index` thay thứ tự xếp chồng trong phạm vi phù hợp, không đổi containing block. [CSS Transforms, transform rendering model](https://drafts.csswg.org/css-transforms-1/#transform-rendering)

### Q: Một danh sách chỉ đổi màu nhưng cuộn chậm, bạn kiểm tra gì?
> type: production | difficulty: middle | priority: P2 | skills: css-scss, javascript | project: -

**Ngắn:** Tôi record đúng thao tác cuộn rồi bật Paint flashing để xem vùng nào vẽ lại. Tôi cũng xem Main và Raster để phân biệt handler cuộn đang bận với chi phí raster của một vùng lớn.

**Sâu:** Giữ nguyên tốc độ cuộn và thử tắt riêng hiệu ứng nghi ngờ như bóng lớn trong Styles. So trace cùng vùng viewport. **Bẫy follow-up.** Paint flashing cho thấy nơi được vẽ lại. Mức độ nhấp nháy không cho biết riêng phần đó mất bao nhiêu thời gian.

### Q: Có nên thêm will-change cho mọi dòng có hiệu ứng hover không?
> type: practical | difficulty: middle | priority: P2 | skills: css-scss | project: -

**Ngắn:** Tôi chỉ thử ở vùng có vấn đề đo được. Browser có thể chuẩn bị layer sớm, nhưng nhiều layer và tile làm tăng bộ nhớ. Tôi sẽ so trace hover và xem Layers trước khi giữ hint đó.

**Sâu:** Hint có thể ảnh hưởng stacking context và engine được quyền giới hạn tối ưu. Nếu hiệu ứng chỉ tồn tại ở một vùng nhỏ, ưu tiên giảm số phần tử cần hint. **Bẫy follow-up.** Có layer riêng vẫn có thể phải raster lại khi nội dung lớp thay đổi. [CSS Will Change](https://drafts.csswg.org/css-will-change-1/)

## cases

### Case: Đo cột mới ngay trong từng lượt ghi chiều rộng
> group: performance | tech: javascript, css-scss | priority: P2 | project: -

#### Scenario
Case minh họa: Màn hình chỉnh danh sách áp dụng chiều rộng mới cho các hàng rồi đo lại để căn đường chỉ dẫn.

#### Symptom
Với nhiều hàng, một lần bấm có nhiều Layout lồng trong cùng handler. Số đo trả về vẫn đúng.

#### Root Cause
Mỗi lần đặt `width` có thể làm hình học mất hiệu lực. Phép đọc `offsetWidth` ngay sau đó đòi kết quả đồng bộ trước khi vòng lặp tiếp tục.

#### Reproduction
Mở từng block như một file HTML. Record lần bấm đầu ở mỗi bản, cùng viewport. Console phải in `220 220` ở cả hai. So các Layout lồng trong handler.

#### Debugging
Mở các sự kiện Layout và xem stack của lần đọc. Xác nhận bản sửa giữ cùng kích thước và giảm các lần tính xen kẽ.

#### Tools
Chrome DevTools Performance, Forced reflow insight nếu có và bảng Computed.

#### Solution
Gom mọi ghi width trước khi đọc kết quả. Fixture có các hàng block độc lập theo chiều rộng nên mọi số đo vẫn mang cùng ý nghĩa.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<button id="resize">Đổi chiều rộng</button>
<main id="rows"></main>
<script>
  const rows = document.querySelector("#rows");
  rows.innerHTML = "<div style='width:100px'>Hàng</div>".repeat(500);
  document.querySelector("#resize").onclick = () => {
    const widths = Array.from(rows.children, (row) => {
      row.style.width = "220px";
      return row.offsetWidth;
    });
    console.log(widths[0], widths.at(-1));
  };
</script>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<button id="resize">Đổi chiều rộng</button>
<main id="rows"></main>
<script>
  const rows = document.querySelector("#rows");
  rows.innerHTML = "<div style='width:100px'>Hàng</div>".repeat(500);
  document.querySelector("#resize").onclick = () => {
    for (const row of rows.children) row.style.width = "220px";
    const widths = Array.from(rows.children, (row) => row.offsetWidth);
    console.log(widths[0], widths.at(-1));
  };
</script>
```

#### Trade-off
Lần đọc đầu sau đợt ghi vẫn có thể buộc layout. Nếu mỗi giá trị đầu vào phụ thuộc vào số đo của lần ghi ngay trước, cần thiết kế lại phép tính trước khi gom.

#### Prevention
Giữ fixture có đủ hàng và record cùng thao tác sau mỗi thay đổi quan trọng trong luồng đo.

#### Interview Answer
Nếu trace có Layout lặp trong cùng một handler, tôi lần tới chỗ đọc kích thước. Ở đây mỗi lượt đo vừa theo sau một lần ghi width. Tôi gom ghi trước, đo sau rồi kiểm cả trace lẫn số đo đầu ra.

### Case: Script đầu trang tìm nút khi parser chưa tới phần thân
> group: rendering | tech: html, javascript | priority: P2 | project: -

#### Scenario
Case minh họa: Trang chuyển script gắn handler từ cuối body lên head để quản lý các file JS ở một chỗ.

#### Symptom
Console in `TypeError` khi script được tải và nút không đổi nhãn khi bấm.

#### Root Cause
Classic script ngoài do parser gặp trong HTML, thiếu cả `async` và `defer`, chặn parser ở vị trí thẻ script. Nút phía sau chưa được đưa vào DOM. Script đọc `null` rồi gọi method trên đó.

#### Reproduction
Lưu phần JS dùng chung dưới tên `settings.js`. Lưu từng bản HTML cùng thư mục, mở và bấm nút. Bản sau đổi nhãn thành «Đã mở».

#### Debugging
Dừng ở dòng `querySelector` rồi kiểm `document.readyState` và sự có mặt của nút. Dùng Network để phân biệt lỗi thứ tự với lỗi tải file.

#### Tools
DevTools Sources, Console và Network.

#### Solution
Thêm `defer` vào thẻ tải classic script ngoài để script chạy sau khi parser hoàn tất tài liệu. Đặt nội dung sau vào `settings.js`.

```js
const button = document.querySelector("#settings");
button.addEventListener("click", () => {
  button.textContent = "Đã mở";
});
```

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<script src="./settings.js"></script>
<button id="settings">Mở thiết lập</button>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<script defer src="./settings.js"></script>
<button id="settings">Mở thiết lập</button>
```

#### Trade-off
Browser có thể tải file song song với parse, nhưng handler vẫn chỉ sẵn sau khi script thực thi. Nếu nút có thể xuất hiện sớm trên HTML dài, tính đến khoảng nút đã thấy mà chưa được gắn hành vi.

#### Prevention
Kiểm đường bấm sau khi nạp trang và kiểm lỗi console. Giữ rõ yêu cầu thứ tự nếu có nhiều script phụ thuộc nhau.

#### Interview Answer
Nếu lỗi xuất hiện sau khi chuyển script lên head, tôi sẽ xem nút đã vào DOM lúc selector chạy chưa. Với script ngoài này tôi thêm defer, rồi tải lại và bấm nút để kiểm.

### Case: Lớp phủ trong suốt vẫn chặn nút xác nhận
> group: rendering | tech: html, css-scss | priority: P2 | project: -

#### Scenario
Case minh họa: Một lớp phủ trang trí giữ trong DOM sau fade out để lần mở tiếp theo dùng lại.

#### Symptom
Thấy nút xác nhận nhưng bấm không đổi nhãn. Lớp phủ rỗng đang đứng trên nút trong thứ tự hit test.

#### Root Cause
`opacity: 0` không loại lớp phủ khỏi hit testing. Hộp `position: absolute` vẫn bao trọn nút và nhận pointer theo mặc định.

#### Reproduction
Mở từng bản rồi bấm giữa nút. Bản sau đổi nhãn thành «Đã xác nhận».

#### Debugging
Kiểm điểm giữa nút bằng `document.elementFromPoint(x, y)` với tọa độ viewport. Thử đổi riêng `pointer-events` của lớp phủ trong Styles.

#### Tools
Chrome DevTools Elements, Console và bảng Styles.

#### Solution
Đặt `pointer-events: none` cho lớp trang trí khi nó không cần nhận pointer. Fixture đã ở trạng thái đóng, lớp phủ rỗng và không có phần tử focusable.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<div style="position:relative;display:inline-block">
  <button onclick="this.textContent='Đã xác nhận'">Xác nhận</button>
  <div style="position:absolute;inset:0;opacity:0" aria-hidden="true"></div>
</div>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<div style="position:relative;display:inline-block">
  <button onclick="this.textContent='Đã xác nhận'">Xác nhận</button>
  <div style="position:absolute;inset:0;opacity:0;pointer-events:none" aria-hidden="true"></div>
</div>
```

#### Trade-off
Với lớp trang trí, cho pointer đi qua là đủ. Nếu overlay chứa điều khiển, cần giải quyết thêm focus theo bàn phím và trạng thái đóng, ví dụ chuyển focus rồi dùng `inert` khi nội dung ngừng tương tác. Xem bài 6.6.

#### Prevention
Kiểm hit target sau khi kết thúc hiệu ứng đóng, kể cả khi overlay còn tồn tại trong DOM.

#### Interview Answer
Nếu nút còn thấy mà không bấm được, tôi kiểm xem element nào nhận pointer. Trong ví dụ này, overlay chỉ trong suốt về mặt hình ảnh. Tôi tắt pointer events ở trạng thái đóng và bấm lại nút bên dưới.

### Case: Chuỗi mã dài đẩy thanh thao tác ra ngoài card
> group: rendering | tech: html, css-scss | priority: P2 | project: -

#### Scenario
Case minh họa: Một flex row có mã giao dịch một dòng và nút «Xem». Thiết kế cần rút gọn mã bằng dấu ba chấm.

#### Symptom
Với mã dài không có khoảng trắng, nút tràn khỏi card 200 px dù phần tử con bên trong có `text-overflow: ellipsis`.

#### Root Cause
Flex item bao quanh dòng mã có automatic minimum size theo nội dung trong fixture này. Hộp cha giữ đủ chỗ cho chuỗi nên dòng bên trong không bị giới hạn chiều rộng và ellipsis chưa xuất hiện. [CSS Flexbox, automatic minimum size](https://drafts.csswg.org/css-flexbox/#min-size-auto)

#### Reproduction
Mở hai block trong browser ở cùng zoom. Bản lỗi đẩy nút ra ngoài viền. Bản sửa giữ nút bên trong và cắt ngắn chuỗi nhìn thấy.

#### Debugging
Xem width của flex item trong Layout. Thêm tạm `min-width: 0` vào đúng flex item cha của dòng mã rồi kiểm nút.

#### Tools
Flex overlay, Computed và Styles trong DevTools.

#### Solution
Cho flex item chứa mã co nhỏ hơn kích thước tối thiểu theo nội dung. Giữ ellipsis ở phần tử trực tiếp chứa text.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<div style="display:flex;width:200px;border:1px solid;gap:8px">
  <div style="flex:1">
    <div style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">
      TRANSFER20260227EURSINGAPORE00017
    </div>
  </div>
  <button style="flex:none">Xem</button>
</div>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<div style="display:flex;width:200px;border:1px solid;gap:8px">
  <div style="flex:1;min-width:0">
    <div style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">
      TRANSFER20260227EURSINGAPORE00017
    </div>
  </div>
  <button style="flex:none">Xem</button>
</div>
```

#### Trade-off
Rút gọn giữ bảng cân đối và che bớt mã. Khi người dùng cần đối chiếu toàn bộ, cung cấp mã đầy đủ ở chi tiết hoặc chức năng sao chép.

#### Prevention
Thử nhiều mã không có dấu ngắt và viewport hẹp. Xác nhận nút vẫn ở trong card và mã đầy đủ còn dùng được.

#### Interview Answer
Tôi kiểm kích thước của flex item trước. Ở đây phần chứa mã giữ minimum size theo nội dung nên ellipsis ở div con chưa có chỗ giới hạn. Đặt min-width bằng 0 đúng ở flex item để nó co được.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| HTML | Technical Skills | - | Có tên trong danh sách kỹ năng. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về parser, DOM và thời điểm script chạy. |
| CSS/SCSS | Technical Skills | - | Có tên trong danh sách kỹ năng. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về kích thước hộp, paint và compositing. |
| JavaScript | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc JavaScript/TypeScript. | Có minh chứng dự án | Dẫn chứng cho việc viết rule. Phân tích forced layout là kiến thức bổ trợ phỏng vấn. |

## english

### EN: How does the browser build the DOM?

**VI:** Trình duyệt xây DOM như thế nào?

**Answer:** The browser reads HTML and builds a tree of nodes. JavaScript can read and change those nodes.

**Answer VI:** Trình duyệt đọc HTML và xây một cây node. JavaScript có thể đọc và sửa các node đó.

**Vocabulary:** tree /tri/ cây, node /noʊd/ nút

**Grammar:** `Can` đi với động từ nguyên mẫu, như `can read`.

### EN: What does the layout step calculate?

**VI:** Bước layout tính những gì?

**Answer:** It calculates the size and position of boxes. A change in text can move other boxes when it makes a line wrap.

**Answer VI:** Nó tính kích thước và vị trí của các hộp. Văn bản thay đổi có thể đẩy các hộp khác nếu dòng chữ phải xuống hàng.

**Vocabulary:** size /saɪz/ kích thước, wrap /ræp/ xuống dòng

**Grammar:** `When` nối sự thay đổi với thời điểm nó có tác động.

### EN: What does rasterization produce?

**VI:** Rasterization tạo ra gì?

**Answer:** It turns drawing commands into pixels. The browser can reuse those pixels in later frames.

**Answer VI:** Nó chuyển lệnh vẽ thành pixel. Trình duyệt có thể dùng lại các pixel đó trong các frame sau.

**Vocabulary:** drawing /ˈdrɔɪŋ/ thao tác vẽ, pixel /ˈpɪksəl/ điểm ảnh

**Grammar:** `Turn A into B` diễn tả chuyển A thành B.

### EN: When can a transform avoid another paint?

**VI:** Khi nào một transform có thể tránh thêm một lượt paint?

**Answer:** It can happen when the browser can reuse the content of a layer. I would check the layers and record the animation.

**Answer VI:** Điều đó có thể xảy ra khi trình duyệt dùng lại được nội dung của một layer. Tôi sẽ kiểm tra layer và ghi trace animation.

**Vocabulary:** reuse /riˈjuz/ dùng lại, layer /ˈleɪɚ/ lớp

**Grammar:** `Would + động từ nguyên mẫu` nêu việc sẽ làm trong một tình huống giả định.

### EN: How would you find a forced layout in a click handler?

**VI:** Bạn tìm forced layout trong handler bấm nút như thế nào?

**Answer:** I would record the click in DevTools. Then I would open the layout event and look at the call stack.

**Answer VI:** Tôi sẽ ghi lại lần bấm trong DevTools. Sau đó tôi mở sự kiện layout và xem call stack.

**Vocabulary:** forced /fɔrst/ bị buộc chạy, stack /stæk/ ngăn xếp

**Grammar:** `Then` đưa bước sau vào một chuỗi thao tác.

### EN: Why can a transparent overlay block a button?

**VI:** Vì sao một lớp phủ trong suốt có thể chặn nút?

**Answer:** The overlay still has a box over the button. The browser can send the pointer event to that box.

**Answer VI:** Lớp phủ vẫn có hộp nằm phía trên nút. Trình duyệt có thể gửi sự kiện pointer tới hộp đó.

**Vocabulary:** transparent /trænˈspærənt/ trong suốt, pointer /ˈpɔɪntɚ/ con trỏ

**Grammar:** Trong `to that box`, `to` chỉ đích nhận sự kiện.

## quick-review

### Key concepts

- DOM lưu cấu trúc tài liệu. CSSOM mô tả phần CSS và API thao tác. Cascade và inheritance góp phần tạo style dùng để xác định hộp.
- Layout tính hình học. Paint ghi việc cần vẽ. Raster tạo pixel. Composite ghép nội dung và hiệu ứng cho frame.

### Mechanisms

- Ghi thay đổi có thể đánh dấu vùng cần tính lại. Phép đọc hình học khi kết quả đã cũ có thể buộc xử lý ngay trong JavaScript.
- Chuyển động dùng `transform` hoặc `opacity` có thể tránh layout và paint ở các frame sau khi layer phù hợp đã được tạo và nội dung còn tái sử dụng được.

### Common mistakes

- Dùng thời gian chạy handler làm thời gian tới pixel mới. Những phần còn lại của frame có thể chạy sau đó.
- Đổi animation sang transform rồi coi vấn đề đã hết dù trace vẫn có paint hoặc raster đáng kể.
- Cho rằng phần tử trong suốt đã rời hit testing hoặc quên automatic minimum size khi chẩn đoán flex overflow.

### Production solutions

- Ghi trace đúng thao tác, giữ viewport và dữ liệu cố định, tìm stack dẫn tới forced layout.
- Gom đọc và ghi theo ý nghĩa của số đo. Nếu cần đúng kích thước sau cập nhật, hãy ghi đủ trước khi đo.
- Kiểm lại vùng Paint flashing, Layers, hình ảnh và hành vi click sau mỗi thay đổi.

### Interview keywords

- CSSOM, box, fragment, invalidation, forced layout, raster, layer promotion, compositing.

### Câu hỏi đào sâu

- Khi chuyển một tooltip từ `left` sang `transform`, phần tử fixed bên trong có hệ tọa độ nào?
- Vì sao một lần đọc rect trong callback thứ hai có thể flush lần ghi của callback thứ nhất?
