Khi Lighthouse cho điểm cao nhưng người dùng vẫn báo trang chậm, bạn sẽ tin số nào và mở trace ở đâu? Bài này giải thích LCP, INP, CLS và cách đi từ tín hiệu ngoài thực tế tới một nguyên nhân đo được. Các bài tập giữ cố định đầu vào để phân biệt tải tài nguyên, chờ main thread và dịch chuyển nội dung.

## objectives

- Nêu đúng ba Core Web Vitals, cách đọc p75 và ngưỡng tốt của từng chỉ số.
- Phân biệt Lighthouse navigation, trace tương tác và dữ liệu field từ CrUX hoặc RUM.
- Tách được bốn pha LCP ảnh và ba pha của một tương tác chậm.
- Tính thử phần blocking của long task và điểm CLS theo session window.
- Lần từ một metric trên báo cáo tới đoạn code hoặc request cần kiểm chứng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| audit | /ˈɔdɪt/ | phép kiểm | Kiểm một điều kiện hoặc vấn đề hiệu năng trong lần chạy |
| field data | /fild ˈdeɪtə/ | dữ liệu thực tế | Số đo từ lượt truy cập trên thiết bị và mạng thật |
| lab data | /læb ˈdeɪtə/ | dữ liệu thử nghiệm | Số đo dưới điều kiện thử có thể kiểm soát |
| percentile | /pɚˈsɛntaɪl/ | phân vị | Vị trí trong phân bố kết quả, chẳng hạn p75 |
| candidate | /ˈkændəˌdeɪt/ | phần tử ứng viên | Nội dung đủ điều kiện có thể trở thành LCP ở thời điểm đó |
| input delay | /ˈɪnˌpʊt dɪˈleɪ/ | độ trễ trước xử lý | Khoảng từ input tới lúc callback bắt đầu xử lý |
| presentation delay | /ˌprɛzənˈteɪʃən dɪˈleɪ/ | độ trễ hiển thị | Khoảng từ khi xử lý event xong đến cơ hội trình bày frame tương ứng |
| blocking time | /ˈblɑkɪŋ taɪm/ | thời gian chặn | Phần thời gian vượt 50 ms của long task trong cửa sổ TBT |
| layout shift | /ˈleɪˌaʊt ʃɪft/ | dịch chuyển bố cục | Hộp nhìn thấy đổi vị trí giữa các frame theo quy tắc Layout Instability |
| profiling | /ˈproʊˌfaɪlɪŋ/ | đo và phân tích hiệu năng | Dùng trace xác định pha, thao tác và hàm gây chi phí |

## fundamentals

### WHAT: Đọc đúng phạm vi của mỗi chỉ số

LCP đo thời điểm nội dung lớn nhất đủ điều kiện trong viewport được vẽ, tính từ lúc bắt đầu điều hướng. Ứng viên có thể là khối chữ hoặc ảnh, và có thể đổi khi nội dung lớn hơn xuất hiện. Việc báo ứng viên mới dừng sau tương tác đủ điều kiện như click, nhấn phím hoặc cuộn. INP đánh giá độ trễ của click, tap và thao tác bàn phím trong vòng đời lượt xem trang. CLS lấy tổng điểm của cụm dịch chuyển bất ngờ có điểm cao nhất. INP chính thức thay FID ngày 12/3/2024. FID đo độ trễ trước xử lý của tương tác đủ điều kiện đầu tiên. INP xét thêm thời gian xử lý và chờ frame, trên nhiều tương tác. [Largest Contentful Paint](https://web.dev/articles/lcp), [Interaction to Next Paint](https://web.dev/articles/inp), [Thông báo thay FID](https://web.dev/blog/inp-cwv-march-12)

| Metric | Tốt tại p75 | Kém tại p75 | Câu hỏi đầu tiên |
|---|---|---|---|
| LCP | ≤ 2,5 giây | > 4 giây | Phần tử nào là ứng viên cuối, thời gian mất ở pha nào? |
| INP | ≤ 200 ms | > 500 ms | Tương tác nào chậm và nằm ở input, xử lý hay trình bày? |
| CLS | ≤ 0,1 | > 0,25 | Khối nào đổi vị trí và khối nào gây dịch chuyển? |

Đọc p75 theo các lượt xem có số đo hợp lệ, thường tách mobile và desktop. Với INP, trước hết tính INP cho từng lượt có tương tác đủ điều kiện, sau đó mới lấy p75 giữa các lượt. Một lượt không tương tác có thể không có giá trị INP.

### WHY: Điểm lab và trải nghiệm thực tế có thể lệch

Lighthouse navigation audit chạy một kịch bản tải có điều kiện đo cụ thể. Nó cho LCP, CLS quan sát được lúc đo và TBT để chẩn đoán main thread. Lighthouse navigation không đo INP. TBT là chỉ dấu lab để tìm nguy cơ chặn xử lý, không quy đổi ra INP. Trace có thao tác thật trong DevTools có thể đo độ trễ tương tác ở local. Field gồm phân bố thiết bị, mạng, cache và hành vi thật. CrUX lấy dữ liệu Chrome đủ điều kiện, thường báo cửa sổ 28 ngày và có thể thiếu dữ liệu ở URL ít lượt truy cập. RUM do ứng dụng thu có thể gắn metric với route và phiên bản đã triển khai. [Web Vitals, các công cụ đo](https://web.dev/articles/vitals#measure_web_vitals), [CrUX methodology](https://developer.chrome.com/docs/crux/methodology)

### HOW: Chọn trace theo giả thuyết

Nếu ảnh LCP bắt đầu tải muộn, mở Network và xem initiator, thời điểm request và priority. Nếu ảnh đã tải xong sớm, tìm việc ảnh bị ẩn, độ trễ giải mã hoặc main thread bận trước lúc hiện. Nếu INP chậm, record đúng thao tác và xem track Interactions cùng Main. Nếu CLS cao, mở cụm Layout Shifts, lần vùng bị đẩy rồi tìm phần tử thêm vào hoặc đổi cỡ phía trước nó. Cơ chế layout và paint xem bài 7.1.

### Khi nào dùng, khi nào không

- Dùng Lighthouse để tái hiện và kiểm regression tải trang, giữ điều kiện test giống nhau và chạy lại vài lần.
- Dùng Performance trace để tìm đường gọi và thời điểm công việc chạy. Dùng CrUX hoặc RUM để xác nhận ảnh hưởng tới nhóm người dùng sau triển khai.

### Hiểu lầm thường gặp

- Lighthouse score là điểm tổng hợp có trọng số của bài đo. Ngưỡng Core Web Vitals áp dụng cho từng metric. Khi điểm tổng đổi, xem metric thành phần nào thay đổi.
- Một shift xảy ra ngay sau input phù hợp có thể bị loại qua `hadRecentInput` trong cửa sổ 500 ms. Cuộn và di chuột không cho miễn trừ này, và phản hồi đến muộn vẫn có thể đẩy nội dung vào cụm CLS. [Layout Instability API](https://wicg.github.io/layout-instability/)

## internals

Với một ảnh LCP cần tải qua mạng, hãy căn các mốc trên cùng trục thời gian. Phân rã dưới đây là mô hình chẩn đoán của Chrome/web.dev.

| Pha | Từ đâu đến đâu | Việc cần kiểm |
|---|---|---|
| TTFB | Bắt đầu điều hướng tới byte phản hồi đầu tiên của tài liệu | Redirect, kết nối, tiến độ xử lý ở server |
| Resource load delay | Từ TTFB tới lúc bắt đầu tải tài nguyên LCP | Browser đã thấy URL qua HTML chưa, có chờ CSS/JS hay delay do priority không |
| Resource load duration | Từ bắt đầu tới kết thúc tải tài nguyên | Kích thước biến thể ảnh, đường truyền, cache |
| Element render delay | Từ lúc tài nguyên tải xong tới khi phần tử được render | Ảnh còn ẩn, CSS, decode, công việc main thread trước paint |

Khi ứng viên là khối chữ không có resource LCP riêng, tập trung TTFB và khoảng trước khi khối chữ được render. Khi tài nguyên được preload trước cả khi có byte HTML, các mốc có thể chồng lên nhau. Dùng breakdown của công cụ với cùng một quy ước, tránh tự cộng trùng phần thời gian. [Optimize LCP](https://web.dev/articles/optimize-lcp)

Với Event Timing, `processingStart - startTime` là input delay của entry. `processingEnd - processingStart` là thời gian xử lý event. Phần còn lại của `duration` xấp xỉ presentation delay của entry vì duration được lượng tử hóa theo mốc 8 ms. Khi phân tích ba pha của thao tác, xét các entry thuộc cùng frame để tránh tính thời gian xử lý của event kế tiếp vào presentation delay. Một thao tác có thể sinh nhiều event cùng `interactionId`. Giá trị độ trễ của thao tác lấy duration lớn nhất trong nhóm. Với ít hơn 50 tương tác, INP thường lấy tương tác chậm nhất. Với mỗi 50 tương tác, bỏ qua một tương tác chậm nhất khi chọn giá trị đại diện. Đây là bước trong từng lượt xem, trước khi tính phân vị giữa các lượt. [Interaction to Next Paint](https://web.dev/articles/inp), [Event Timing](https://w3c.github.io/event-timing/), [Optimize INP](https://web.dev/articles/optimize-inp)

CLS tính điểm mỗi shift bằng impact fraction nhân distance fraction. Impact fraction là phần diện tích viewport nằm trong hợp các vùng nhìn thấy trước và sau của các phần tử dịch chuyển. Distance fraction lấy độ dịch chuyển tuyệt đối lớn nhất theo một trong hai trục, chia cho cạnh dài hơn của viewport và giới hạn ở 1. Các shift trong cùng cửa sổ cách shift liền trước dưới 1 giây và cách shift đầu tiên dưới 5 giây. Giữ điểm của cửa sổ cao nhất. [Cumulative Layout Shift](https://web.dev/articles/cls), [Layout Instability API, Layout Shift Value](https://wicg.github.io/layout-instability/#sec-layout-shift-value)

### Mô hình đơn giản hóa và implementation thực tế

Các ví dụ số bên dưới đưa sẵn mốc và điểm thành phần để học phép tính. Dữ liệu thật còn phụ thuộc quy tắc chọn LCP, sự kiện đủ điều kiện, visibility, vòng đời trang và hỗ trợ API của browser. Lighthouse dùng trace và chế độ throttling cụ thể. Thư viện `web-vitals` xử lý nhiều chi tiết vòng đời khi thu RUM từ trình duyệt có API phù hợp. Dữ liệu JavaScript ở top frame cũng có thể thiếu các tín hiệu trong iframe mà browser thấy. [Chrome, TBT trong Lighthouse](https://developer.chrome.com/docs/lighthouse/performance/lighthouse-total-blocking-time), [GoogleChrome/web-vitals](https://github.com/GoogleChrome/web-vitals)

## workflow

```flow
title: Từ p75 xấu tới một thay đổi kiểm được
Chọn nhóm truy cập | Chọn route và nhóm thiết bị có field p75 tăng.
Tái hiện đúng luồng | Dùng build production với dữ liệu và bước thao tác tương tự.
Đọc trace | Chọn ứng viên LCP, tương tác chậm hoặc cụm layout shift.
Sửa một nguyên nhân | Đổi đúng một yếu tố rồi ghi lại cùng kịch bản.
Xác minh sau phát hành | So field p75 của cùng nhóm qua cửa sổ đủ dữ liệu.
```

Đọc từ trên xuống. Field cho biết chọn luồng nào. Trace dùng để kiểm tra giả thuyết trong điều kiện bạn kiểm soát được. Với biến động lab, giữ cùng chế độ CPU, mạng, viewport, cache và dữ liệu. Trong Main, dùng Bottom-up để tìm hàm chiếm nhiều self time rồi dùng Call tree để xem hàm được gọi từ đường nào. Một flame chart rộng cho biết thời lượng, còn root cause có thể nằm ở lần gọi từ parent.

## code

### Ví dụ 1: Phân rã một LCP ảnh do fixture cung cấp

Tất cả giá trị là mili giây tính từ đầu điều hướng, theo thứ tự và không chồng nhau.

```js run
const milestones = {
  responseStart: 450,
  imageStart: 1200,
  imageEnd: 1600,
  lcp: 2800,
};

console.log("TTFB:", milestones.responseStart);
console.log("load delay:", milestones.imageStart - milestones.responseStart);
console.log("load duration:", milestones.imageEnd - milestones.imageStart);
console.log("render delay:", milestones.lcp - milestones.imageEnd);
```
```output
TTFB: 450
load delay: 750
load duration: 400
render delay: 1200
```

Tách bốn khoảng liền nhau. Ảnh tải mất 400 ms, còn ảnh đã tải xong mà vẫn chờ 1.200 ms. Trace cần cho biết khoảng chờ đó nằm ở điều kiện hiện ảnh hay công việc dựng frame.

**Lỗi thường gặp** Chỉ giảm dung lượng ảnh. Nếu UI vẫn giữ ảnh ẩn tới một mốc cố định thì phần tiết kiệm có thể chuyển sang render delay.

**Ứng dụng production** Đo lại mốc request và mốc hiện ảnh sau từng thay đổi để thấy pha nào thực sự giảm.

### Ví dụ 2: Tính TBT cho ba task nằm trọn trong cửa sổ đo

Giả sử tất cả task được tính đã nằm sau FCP và trước TTI trong lượt Lighthouse.

```js run
const tasks = [30, 70, 120];
const blocking = tasks.map((duration) => Math.max(0, duration - 50));
console.log(blocking.join(" "));
console.log(blocking.reduce((sum, part) => sum + part, 0));
```
```output
0 20 70
90
```

Task 30 ms không đóng góp. Hai task còn lại đóng góp phần vượt mốc 50 ms, tổng 90 ms. Ví dụ bỏ qua xử lý task giao cắt biên cửa sổ đo.

**Lỗi thường gặp** Cộng toàn bộ 190 ms của hai long task. TBT cộng phần vượt 50 ms được tính trong cửa sổ.

**Ứng dụng production** Nếu navigation có TBT cao, chọn task dài rồi xem nó bắt đầu từ parse script, đánh giá module hay công việc khởi tạo app.

### Ví dụ 3: Xem các event có cùng interactionId

Mở HTML trong Chrome, bấm nút thật một lần và xem console. Vòng chờ chỉ dùng để tạo handler nặng có chủ đích.

```html
<!doctype html>
<meta charset="utf-8">
<button id="apply">Áp dụng</button>
<script>
  document.querySelector("#apply").onclick = (event) => {
    const until = performance.now() + 90;
    while (performance.now() < until) {}
    event.currentTarget.textContent = "Đã áp dụng";
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.interactionId) continue;
      console.log(entry.interactionId, entry.name, entry.duration);
    }
  }).observe({ type: "event", durationThreshold: 16, buffered: true });
</script>
```

Console sẽ có entry `click` với một ID và duration phụ thuộc lần chạy. Nếu có thêm entry của cùng thao tác, xem ID chung và lấy duration lớn nhất khi phân tích nhóm. Ngưỡng observer lọc entry ngắn. Ví dụ là probe cục bộ, dùng `web-vitals` khi muốn thu INP theo vòng đời.

**Lỗi thường gặp** Gọi `button.click()` để giả lập tương tác thực rồi đợi Event Timing giống hệt thao tác chuột từ người dùng.

**Ứng dụng production** Dùng ID và thời điểm để nối các event trong một trace khi một click có nhiều callback.

## comparison

| Công cụ | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Lighthouse navigation | Lặp lại được phép tải và cho audit gợi ý nguyên nhân | Chỉ quan sát kịch bản đo. TBT có thể thấp dù một tương tác muộn rất chậm | So build mới với build cũ khi khởi động |
| DevTools Performance | Xem network, main thread, tương tác và layout shift trên cùng timeline | Ghi một số lượt cục bộ, kết quả tùy môi trường và cách thao tác | Xác định handler hoặc request cần sửa |
| CrUX | Cho p75 trên dữ liệu người dùng đủ điều kiện | Cửa sổ gộp dài, có thể chỉ có số của origin hoặc thiếu dữ liệu | Theo dõi tình trạng ngoài thực tế và tách mobile/desktop |
| RUM ứng dụng | Gắn dữ liệu với route, phiên bản hoặc nhóm thao tác | Cần lấy mẫu, kiểm coverage và giới hạn dữ liệu thu | Tìm luồng gây INP cao trong một ứng dụng nhiều màn hình |

## questions

### Q: Core Web Vitals là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: lighthouse | project: -

**Ngắn:** Đó là ba chỉ số về tải nội dung, phản hồi tương tác và ổn định bố cục. Mốc tốt tại p75 là LCP tối đa 2,5 giây, INP tối đa 200 mili giây và CLS tối đa 0,1.

**Sâu:** Tôi đọc phân vị theo nhóm thiết bị và tìm route có vấn đề. Một trung bình chung của mọi lượt có thể che nhóm mobile chậm. **Bẫy follow-up.** INP của một lượt có nhiều thao tác đã qua bước chọn tương tác đại diện, khác với p75 của các lượt.

### Q: LCP là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: lighthouse | project: -

**Ngắn:** LCP cho biết nội dung lớn nhất đủ điều kiện trong viewport xuất hiện khi nào, tính từ đầu điều hướng. Tôi sẽ mở trace xem phần tử nào được chọn cuối cùng trước khi tìm cách sửa.

**Sâu:** Trình duyệt có thể ghi ứng viên mới khi phần tử đủ điều kiện lớn hơn được vẽ. Khi xét diện tích, trình duyệt dùng kích thước và vị trí trong viewport lúc phần tử được vẽ lần đầu. Việc đổi kích thước hoặc vị trí của phần tử đã vẽ không tự sinh ứng viên mới. **Bẫy follow-up.** FCP chỉ cần nội dung đầu tiên đủ điều kiện, nên dòng chữ nhỏ có thể hiện rất sớm trong khi ảnh chính làm LCP vẫn trễ.

### Q: INP là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: lighthouse | project: -

**Ngắn:** INP đo phản hồi của click, chạm và thao tác phím, từ input đến cơ hội hiện frame tiếp theo. Nó xem các tương tác trong suốt lượt sử dụng và thay FID từ tháng 3 năm 2024.

**Sâu:** Một số event của cùng cử chỉ có chung interaction ID. Độ trễ thao tác lấy entry dài nhất. Với lượt dài, quy tắc bỏ một giá trị cao nhất cho mỗi 50 thao tác giảm ảnh hưởng của một lần giật cá biệt. **Bẫy follow-up.** INP có thể kết thúc khi spinner hiện, dù tác vụ mạng còn chạy.

### Q: CLS là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: lighthouse | project: -

**Ngắn:** CLS đo mức dịch chuyển bất ngờ của nội dung đang nhìn thấy. Nó lấy tổng của cụm dịch chuyển có điểm cao nhất. Nếu CLS cao, tôi sẽ tìm các vùng chưa chừa chỗ cho nội dung đến sau.

**Sâu:** Mỗi shift xét phần viewport bị ảnh hưởng và quãng dịch chuyển. Dịch chuyển sau tải đầu vẫn có thể đóng góp khi nằm trong vòng đời đo. **Bẫy follow-up.** Dòng dịch chuyển được highlight có thể là nạn nhân. Banner vừa chèn ở phía trên mới là thứ cần sửa.

### Q: Lighthouse có đo được INP không?
> type: practical | difficulty: middle | priority: P1 | skills: lighthouse | project: -

**Ngắn:** Lighthouse navigation không đo INP. Nó cho TBT để tìm chỗ main thread bị chặn trong lúc tải. Muốn điều tra INP, tôi sẽ lấy tín hiệu field rồi ghi trace với đúng click hoặc thao tác bàn phím.

**Sâu:** Hai bản có cùng TBT vẫn có thể xử lý khác nhau khi người dùng mở dialog sau tải. TBT cộng phần vượt 50 ms của task trong cửa sổ đo, không cần input. **Bẫy follow-up.** DevTools đo độ trễ của tương tác local trong trace. Một vài lần đo local chưa đại diện cho phân bố p75 của field.

### Q: Ảnh LCP đã tải xong mà trang vẫn chưa hiện, bạn xem gì?
> type: production | difficulty: middle | priority: P1 | skills: lighthouse | project: -

**Ngắn:** Tôi sẽ xem khoảng từ cuối request đến mốc LCP. Nếu app còn giữ ảnh ẩn hoặc main thread đang bận, tôi mở trace Main và đối chiếu với lúc ảnh bắt đầu hiện.

**Sâu:** So Network với screenshots và điểm cập nhật DOM trong trace. Thử bỏ riêng điều kiện hiển thị để kiểm giả thuyết. **Bẫy follow-up.** Giảm bytes ảnh vẫn có thể hữu ích cho mạng, nhưng nếu phần tử chỉ được hiện sau một tín hiệu cố định, LCP có thể đứng yên.

### Q: Click bắt đầu muộn nhưng handler chạy nhanh, bottleneck ở đâu?
> type: mechanism | difficulty: middle | priority: P1 | skills: lighthouse | project: -

**Ngắn:** Tôi sẽ kiểm input delay. Click có thể đến đúng lúc main thread đang chạy một task khác, nên handler phải chờ. Tôi sẽ lần ngược trace trước điểm handler bắt đầu.

**Sâu:** So `startTime` với `processingStart` trên entry và xem task chặn ngay trước đó. Thử giảm hoặc chia task chặn rồi record lại. **Bẫy follow-up.** Nếu handler bắt đầu sớm nhưng paint muộn, cần tìm phần xử lý và presentation delay, ví dụ layout lớn sau callback.

### Q: Vì sao CLS field tăng khi Lighthouse vẫn cho 0?
> type: production | difficulty: middle | priority: P1 | skills: lighthouse | project: -

**Ngắn:** Tôi sẽ tìm luồng xảy ra sau thời điểm Lighthouse kết thúc, ví dụ người dùng cuộn tới widget tải muộn. Nếu field chỉ có số ở origin, tôi kiểm lại route trước khi kết luận trang này gây tăng.

**Sâu:** Lab có thể thiếu banner theo tài khoản, mạng chậm hoặc nội dung được chèn muộn. Record thao tác và chờ đúng thời điểm trong tab Performance. **Bẫy follow-up.** Việc nạp widget do cuộn vẫn có thể tính CLS vì cuộn không kích hoạt loại trừ recent input như click đủ điều kiện.

### Q: Hai lượt chạy Lighthouse lệch điểm, bạn so thế nào?
> type: practical | difficulty: middle | priority: P1 | skills: lighthouse | project: -

**Ngắn:** Tôi giữ cùng build và dữ liệu, cùng Chrome, cấu hình throttling và trạng thái cache. Sau đó chạy vài lần, so metric thành phần và mở một trace xấu để tìm lý do.

**Sâu:** Loại bớt nhiễu từ extension, tab nền và server đang warm up. Nếu thay build, giữ nguyên kịch bản và ghi một kết quả đại diện như median của các lượt lab. **Bẫy follow-up.** Median của các lượt lab phục vụ việc so build, còn ngưỡng tốt CWV dùng p75 của field theo thiết bị.

### Q: Làm spinner hiện nhanh hơn có thể cải thiện INP mà tác vụ vẫn lâu không?
> type: follow-up | difficulty: senior | priority: P1 | skills: lighthouse | project: -

**Ngắn:** Có. Nếu browser trình bày được spinner sớm, lần bấm có phản hồi nhìn thấy sớm hơn. Tôi vẫn đo riêng thời gian xong việc để biết người dùng phải chờ kết quả bao lâu.

**Sâu:** Đặt text hoặc spinner rồi chạy ngay một việc đồng bộ dài trong cùng task có thể làm cả hai cập nhật chỉ hiện chung ở frame sau. Tách công việc hoặc đưa tính toán phù hợp sang worker giúp main thread có cơ hội trình bày. **Bẫy follow-up.** Đưa công việc vào microtask cũng có thể giữ main thread bận trước lượt render.

## cases

### Case: Tiêu đề chính bị giữ ẩn tới khi phần bổ trợ sẵn sàng
> group: performance | tech: lighthouse | priority: P1 | project: -

#### Scenario
Case minh họa: Trang kết quả cần hiện tiêu đề ngay. Một lớp khởi tạo dùng cùng mốc sẵn sàng cho cả tiêu đề tĩnh và thông báo bổ trợ.

#### Symptom
Trang hiện dòng trạng thái nhỏ trước. Heading lớn xuất hiện sau khoảng 1,5 giây và trở thành ứng viên LCP trên fixture nếu không có input sớm.

#### Root Cause
Heading có thuộc tính `hidden`, nên nó chưa thể được render dù HTML đã đến. Timer mô phỏng phần bổ trợ sẵn sàng và chỉ khi đó mới bỏ ẩn heading.

#### Reproduction
Mở mỗi HTML trong tab Chrome đang hiển thị. Ghi trace Performance khi reload, chờ qua mốc thông báo sẵn sàng và không tương tác. So mốc heading hiện trên screenshots với marker LCP.

#### Debugging
Xem phần tử LCP, xác nhận tiêu đề có trong response ban đầu và tìm thao tác đổi `hidden`. So thời gian hiện tiêu đề với mark `extras-ready`.

#### Tools
Chrome DevTools Performance, screenshots, Elements và Lighthouse navigation để kiểm lại lúc tải.

#### Solution
Bỏ riêng trạng thái ẩn ban đầu khỏi nội dung tĩnh. Giữ thời điểm báo phần bổ trợ sẵn sàng.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<h1 hidden id="title" style="font-size:56px">Bảng kết quả hôm nay</h1>
<small id="status">Đang tải dữ liệu bổ trợ</small>
<script>
  setTimeout(() => {
    document.querySelector("#title").hidden = false;
    document.querySelector("#status").textContent = "Dữ liệu bổ trợ đã sẵn sàng";
    performance.mark("extras-ready");
  }, 1500);
</script>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<h1 id="title" style="font-size:56px">Bảng kết quả hôm nay</h1>
<small id="status">Đang tải dữ liệu bổ trợ</small>
<script>
  setTimeout(() => {
    document.querySelector("#title").hidden = false;
    document.querySelector("#status").textContent = "Dữ liệu bổ trợ đã sẵn sàng";
    performance.mark("extras-ready");
  }, 1500);
</script>
```

#### Trade-off
Có thể hiện tiêu đề tĩnh sớm. Nếu tiêu đề phụ thuộc dữ liệu đến sau, cần chỗ giữ bố cục ổn định và trạng thái tải đúng với dữ liệu thật.

#### Prevention
Thử điều kiện dữ liệu đến chậm và kiểm nội dung tĩnh hiện từ frame đầu có thể.

#### Interview Answer
Nếu heading đã có trong HTML nhưng LCP vẫn trễ, tôi sẽ xem lúc nào nó hết bị ẩn. Ở đây nó chờ một tác vụ không liên quan. Tôi cho heading hiện trước và đo lại mốc xuất hiện, giữ nguyên luồng tải bổ trợ.

### Case: Tác vụ tính báo cáo giữ main thread sau lần bấm
> group: performance | tech: lighthouse | priority: P1 | project: -

#### Scenario
Case minh họa: Người dùng bấm tính báo cáo, trang đổi trạng thái ngay rồi chạy một phép tính CPU thuần.

#### Symptom
Nhãn «Đang tính» bị thay bằng kết quả trong cùng task nên không xuất hiện ở frame nào. Trace cho thấy click mất nhiều thời gian trong script.

#### Root Cause
Đoạn tính chạy đồng bộ trên main thread ngay sau lần ghi trạng thái. Browser không có cơ hội trình bày frame trong lúc task đó đang chạy.

#### Reproduction
Lưu hai file JS dùng chung như ở phần Solution. Phục vụ cả thư mục thử bằng `python -m http.server 8000` rồi mở từng HTML qua localhost. Bấm một lần, record Performance trên cùng mức CPU throttle. So phần xử lý trên Main và xác nhận kết quả cuối giống nhau.

#### Debugging
Mở call stack của click và tìm `calculate`. Sau sửa kiểm công việc chuyển sang worker track và UI có cơ hội hiện trạng thái chờ.

#### Tools
DevTools Performance, Interactions và Main. Với bản worker, mở thêm worker track.

#### Solution
Đặt phép tính dùng chung trong `report-math.js`. Bản trước gọi trực tiếp và bản sau chạy cùng hàm trong dedicated worker.

```js
export function calculate() {
  let result = 0;
  for (let i = 0; i < 60000000; i++) result += Math.sqrt(i);
  return Math.round(result);
}
```

Đặt phần chuyển tiếp thông điệp của worker trong `report-worker.js`.

```js
import { calculate } from "./report-math.js";

self.onmessage = () => self.postMessage(calculate());
```

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<button id="run">Tính báo cáo</button>
<output id="status"></output>
<script type="module">
  import { calculate } from "./report-math.js";

  const button = document.querySelector("#run");
  const result = document.querySelector("#status");
  function showResult(value) {
    result.textContent = value;
    button.disabled = false;
  }
  button.onclick = () => {
    button.disabled = true;
    result.textContent = "Đang tính…";
    showResult(calculate());
  };
</script>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<button id="run">Tính báo cáo</button>
<output id="status"></output>
<script type="module">
  const button = document.querySelector("#run");
  const result = document.querySelector("#status");
  function showResult(value) {
    result.textContent = value;
    button.disabled = false;
  }
  const worker = new Worker("./report-worker.js", { type: "module" });
  worker.onmessage = (event) => showResult(event.data);
  worker.onerror = () => {
    worker.terminate();
    result.textContent = "Không tính được báo cáo. Hãy tải lại trang để thử lại.";
    button.disabled = true;
  };
  button.onclick = () => {
    button.disabled = true;
    result.textContent = "Đang tính…";
    worker.postMessage(null);
  };
</script>
```

#### Trade-off
Worker thêm chi phí khởi tạo và truyền dữ liệu. Với đầu vào lớn, cần đo structured clone hoặc dùng buffer chuyển quyền sở hữu nếu phù hợp. Worker có thể giúp phản hồi sớm dù tổng thời gian hoàn tất không giảm.

#### Prevention
Đo cả thời gian phản hồi nút lẫn thời gian ra số liệu. Khi ghép vào view có vòng đời riêng, xử lý lỗi và dừng worker khi view bị gỡ.

#### Interview Answer
Tôi sẽ xem click đang chờ trước handler hay bị kẹt bên trong. Ở đây phép tính nằm trong handler và giữ main thread. Tôi chuyển đúng phép tính sang worker, rồi so tương tác và kết quả cuối trên cùng đầu vào.

### Case: Widget tải muộn đẩy nút tiếp tục xuống dưới
> group: rendering | tech: lighthouse | priority: P1 | project: -

#### Scenario
Case minh họa: Trang đăng ký có widget phụ nằm phía trên nút tiếp tục. Widget chỉ có nội dung sau khi nhận dữ liệu.

#### Symptom
Đang nhìn nút thì nút tụt xuống 96 px. Trace có Layout Shift sau lần render đầu.

#### Root Cause
Slot widget ban đầu cao 0. Khi thêm nội dung cao 96 px vào normal flow, nút phía sau đổi vị trí giữa hai frame.

#### Reproduction
Mở từng block trên viewport đủ thấy cả nút và widget, không click trước khi widget hiện. Record reload khoảng hai giây. So vị trí nút và track Layout Shifts.

#### Debugging
Chọn shift và xem phần tử bị tác động. Kiểm chiều cao slot trước và sau khi timer chạy để tìm nguyên nhân ở phía trên nút.

#### Tools
DevTools Performance, Layout Shifts và Elements.

#### Solution
Dành trước chiều cao theo hợp đồng kích thước widget của fixture. Widget vẫn dùng cùng thời điểm và nội dung.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<div id="slot"></div>
<button>Tiếp tục</button>
<script>
  setTimeout(() => {
    document.querySelector("#slot").innerHTML =
      '<div style="height:96px;background:#eef">Giờ hỗ trợ</div>';
  }, 1200);
</script>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<div id="slot" style="min-height:96px"></div>
<button>Tiếp tục</button>
<script>
  setTimeout(() => {
    document.querySelector("#slot").innerHTML =
      '<div style="height:96px;background:#eef">Giờ hỗ trợ</div>';
  }, 1200);
</script>
```

#### Trade-off
Giữ slot khiến trang có khoảng chờ trước khi nội dung đến. Nếu chiều cao tùy breakpoint, tính trước kích thước theo từng breakpoint. Việc thu gọn slot muộn khi request lỗi cũng có thể gây shift.

#### Prevention
Thử cả request chậm và lỗi. Xem tọa độ nút trước và sau khi widget kết thúc trong mỗi viewport hỗ trợ.

#### Interview Answer
Tôi xem phần tử bị đẩy rồi tìm thứ vừa chiếm thêm chỗ trước nó. Slot này biết trước chiều cao widget, nên tôi dành sẵn chỗ và xác nhận nút giữ nguyên vị trí cả khi dữ liệu đến chậm.

### Case: Báo cáo CLS cộng nhầm các cụm dịch chuyển cách xa nhau
> group: performance | tech: lighthouse | priority: P1 | project: -

#### Scenario
Case minh họa: Một màn hình nội bộ tự tổng hợp các entry layout shift đã lọc recent input. Dữ liệu tái hiện gồm bốn entry theo thứ tự thời gian.

#### Symptom
Báo cáo ghi `0.18` dù cụm xấu nhất chỉ có điểm `0.11`.

#### Root Cause
Bộ tổng hợp cộng mọi shift trong vòng đời. Khoảng cách từ mốc 900 ms đến 2500 ms vượt điều kiện của một session window.

#### Reproduction
Chạy hai block trên Node. Cụm đầu có điểm `0.03 + 0.04`, cụm sau có điểm `0.06 + 0.05`. So tổng cả lượt với điểm lấy theo cụm.

#### Debugging
In start và last timestamp của mỗi cụm. Kiểm hai biên 1 giây giữa các entry và 5 giây từ entry đầu của cụm.

#### Tools
Node.js và trace Layout Shifts để đối chiếu timestamp của fixture khi chuyển sang trình duyệt.

#### Solution
Reset cửa sổ khi entry cách entry trước ít nhất 1.000 ms hoặc cách entry đầu của cụm ít nhất 5.000 ms. Giữ điểm cực đại để trả về.

#### Code Before
```js run
const shifts = [[300, 0.03], [900, 0.04], [2500, 0.06], [2800, 0.05]];

function score(shifts) {
  return shifts.reduce((sum, [, value]) => sum + value, 0);
}

console.log(score(shifts).toFixed(2));
```
```output
0.18
```

#### Code After
```js run
const shifts = [[300, 0.03], [900, 0.04], [2500, 0.06], [2800, 0.05]];

function score(shifts) {
  let start = -Infinity;
  let last = -Infinity;
  let sum = 0;
  let largest = 0;
  for (const [time, value] of shifts) {
    if (time - last >= 1000 || time - start >= 5000) {
      start = time;
      sum = 0;
    }
    last = time;
    sum += value;
    largest = Math.max(largest, sum);
  }
  return largest;
}

console.log(score(shifts).toFixed(2));
```
```output
0.11
```

#### Trade-off
Tổng tích lũy vẫn có thể được giữ như chỉ số nội bộ riêng nếu muốn theo dõi nhiều lần giật rải rác. Để báo CLS, dùng phép đo chuẩn và xử lý đầy đủ vòng đời, chẳng hạn qua `web-vitals`.

#### Prevention
Kiểm một cụm, hai cụm cách xa, các entry sát biên và trường hợp có recent input ở bước lọc.

#### Interview Answer
Tôi sẽ kiểm cách báo cáo gom các entry. Hai cụm này cách nhau quá một giây nên CLS lấy cụm xấu hơn. Tôi so mốc trong trace với phép tính và dùng bộ thu chuẩn khi triển khai.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Lighthouse | Technical Skills | - | CV liệt kê Lighthouse trong Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về tái hiện một lần tải, đọc trace và xác nhận tác động bằng field data. |

## english

### EN: What is a good LCP at the 75th percentile?

**VI:** LCP tốt ở phân vị 75 là bao nhiêu?

**Answer:** A good LCP is 2.5 seconds or less at the 75th percentile. I would look at mobile and desktop results separately.

**Answer VI:** LCP tốt là 2,5 giây trở xuống tại p75. Tôi sẽ xem riêng kết quả mobile và desktop.

**Vocabulary:** percentile /pɚˈsɛntaɪl/ phân vị, separately /ˈsɛpərətli/ riêng rẽ

**Grammar:** `Or less` theo sau một số để diễn tả giới hạn tối đa.

### EN: Where would you look for slow interactions after page load?

**VI:** Bạn sẽ tìm tương tác chậm sau khi tải trang ở đâu?

**Answer:** I would check field data to find the slow flow. Then I would repeat the action in a DevTools trace.

**Answer VI:** Tôi sẽ xem dữ liệu thực tế để tìm luồng chậm. Sau đó tôi tái hiện thao tác trong trace DevTools.

**Vocabulary:** flow /floʊ/ luồng thao tác, repeat /rɪˈpit/ lặp lại

**Grammar:** `To find` nêu mục đích của việc xem dữ liệu.

### EN: Why can a fast handler still have a slow interaction?

**VI:** Vì sao handler chạy nhanh mà tương tác vẫn chậm?

**Answer:** The input can wait behind another task. The browser may also need time to show the next frame.

**Answer VI:** Input có thể phải chờ một task khác. Trình duyệt cũng có thể cần thêm thời gian để hiện frame tiếp theo.

**Vocabulary:** handler /ˈhændlər/ hàm xử lý, wait /weɪt/ chờ

**Grammar:** `May` diễn tả khả năng có thể xảy ra.

### EN: How do you keep a late widget from moving a button?

**VI:** Làm sao để widget đến muộn không đẩy một nút lệch vị trí?

**Answer:** I would reserve space for the widget. When the content arrives, it fills the space and the button stays in place.

**Answer VI:** Tôi sẽ chừa chỗ cho widget. Khi nội dung đến, nó lấp chỗ đó và nút giữ nguyên vị trí.

**Vocabulary:** reserve /rɪˈzɝv/ chừa, arrive /əˈraɪv/ đến

**Grammar:** `When + hiện tại đơn` mô tả lúc bước kế tiếp diễn ra.

### EN: What does Total Blocking Time add up?

**VI:** Total Blocking Time cộng những phần nào?

**Answer:** It adds the part of each long task above 50 milliseconds in the test window. These tasks can keep the main thread busy.

**Answer VI:** Nó cộng phần vượt 50 mili giây của từng long task trong cửa sổ đo. Những task này có thể giữ main thread bận.

**Vocabulary:** above /əˈbʌv/ vượt, window /ˈwɪndoʊ/ cửa sổ đo

**Grammar:** `Each` đi với danh từ số ít như `each long task`.

### EN: Can an image finish downloading before it becomes the LCP element?

**VI:** Ảnh có thể tải xong trước khi trở thành phần tử LCP không?

**Answer:** Yes. The image can wait for CSS or JavaScript before the browser shows it. I would compare the end of the request with the LCP time.

**Answer VI:** Có. Ảnh có thể chờ CSS hoặc JavaScript trước khi trình duyệt hiện nó. Tôi sẽ so thời điểm request kết thúc với mốc LCP.

**Vocabulary:** finish /ˈfɪnɪʃ/ hoàn tất, request /rɪˈkwɛst/ yêu cầu

**Grammar:** Sau `before` có thể dùng một mệnh đề như `before the browser shows it`.

## quick-review

### Key concepts

- Mốc tốt tại p75 là LCP ≤ 2,5 giây, INP ≤ 200 ms và CLS ≤ 0,1. Tách nhóm mobile và desktop.
- INP thay FID từ tháng 3/2024. Lighthouse navigation dùng TBT để chẩn đoán main thread lúc tải.

### Mechanisms

- LCP ảnh gồm TTFB, resource load delay, resource load duration và element render delay trong breakdown thông thường.
- Tách input delay, processing và presentation delay. Nhóm event có cùng interaction ID khi phân tích một thao tác.
- CLS giữ tổng lớn nhất trong một cụm. Các điểm liền nhau cách dưới 1 giây và cửa sổ có giới hạn 5 giây.

### Common mistakes

- Đọc một lần đo Lighthouse rồi suy ra p75 trên người dùng thật.
- Tìm cách giảm handler khi phần chậm nằm ở task trước handler hoặc lượt trình bày frame.
- Sửa phần tử bị đẩy trong trace CLS khi nguyên nhân là khối mới chèn ở phía trước.

### Production solutions

- Giữ kịch bản lab, nguồn dữ liệu và trạng thái cache ổn định khi so hai build.
- Lần mốc theo trace để chọn thay đổi. Sau triển khai, đọc lại field theo cùng nhóm và khoảng thời gian có đủ mẫu.
- Với hành động dài, xác nhận cả phản hồi nhìn thấy lẫn lúc kết quả hoàn tất.

### Interview keywords

- Lab, field, p75, LCP candidate, TTFB, TBT, interaction ID, input delay, presentation delay, session window.

### Câu hỏi đào sâu

- Nếu ảnh tải nhanh hơn mà LCP đứng yên, bốn pha thay đổi ra sao khi app vẫn chờ mới cho hiện?
- Nếu RUM có ít lượt đo INP hơn LCP, kiểm điều kiện tương tác và coverage thế nào trước khi so p75?
