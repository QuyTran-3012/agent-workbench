Với một biểu đồ chuỗi thời gian lớn, bạn giữ đúng ý nghĩa dữ liệu và duy trì tương tác mượt bằng cách nào? Bài này đi từ hợp đồng timestamp và forecast band tới grouping của amCharts 5, cập nhật series của ApexCharts và quản lý vòng đời chart. CV ghi nhận dashboard amCharts với forecast band và thiết lập theo cặp tiền. Các bài thực hành mở rộng từ bối cảnh đó bằng dữ liệu minh họa.

## objectives

- Vẽ được series thời gian và forecast band theo đúng đơn vị timestamp, khoảng trống và cặp tiền.
- Chọn được giữa lọc viewport, gom bucket trên server, nhóm dữ liệu trong chart và lấy mẫu theo hình dạng.
- Dùng được amCharts 5 `DateAxis`, `series.data.setAll()` và `root.dispose()` đúng vòng đời.
- Dùng được ApexCharts `updateSeries()` để thay series hiện có và biết lúc nào cần `updateOptions()`.
- Tái hiện được lỗi mất đỉnh, lỗi tạo hai root và lỗi response muộn ghi đè thiết lập.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| time series | /ˈtaɪm ˌsɪriz/ | chuỗi thời gian | Các quan sát được gắn vào mốc thời gian |
| timestamp | /ˈtaɪmˌstæmp/ | dấu thời gian | Giá trị thời gian tuyệt đối, ví dụ epoch milliseconds |
| forecast band | /ˈfɔrˌkæst bænd/ | dải dự báo | Vùng kẹp giữa hai biên có định nghĩa nghiệp vụ |
| aggregation | /ˌæɡrəˈɡeɪʃən/ | tổng hợp | Tính giá trị đại diện cho nhiều điểm trong một khoảng |
| bucket | /ˈbʌkɪt/ | nhóm điểm | Tập điểm cùng cửa sổ thời gian hoặc miền lấy mẫu |
| downsampling | /ˈdaʊnˌsæmplɪŋ/ | giảm mật độ mẫu | Giảm số điểm đưa lên đồ thị theo quy tắc cụ thể |
| outlier | /ˈaʊtˌlaɪɚ/ | giá trị bất thường | Quan sát tách xa phần lớn điểm lân cận |
| viewport | /ˈvjuˌpɔrt/ | vùng đang xem | Phần miền dữ liệu đang hiển thị ở mức zoom hiện tại |
| tooltip | /ˈtulˌtɪp/ | nhãn nổi | Hiện giá trị, khoảng thời gian hoặc chi tiết của điểm được trỏ |
| dispose | /dɪˈspoʊz/ | giải phóng | Kết thúc vòng đời instance và tài nguyên thuộc về nó |
| resolution | /ˌrɛzəˈluʃən/ | độ phân giải | Mức chi tiết của dữ liệu theo bước thời gian hoặc số điểm |

## fundamentals

### WHAT: Hợp đồng dữ liệu đứng trước lựa chọn thư viện

Line chart hợp với xu hướng theo thời gian, column chart hợp với tổng hoặc số đếm theo từng khoảng rời, còn range area biểu diễn biên trên và dưới. Một forecast band phải có mốc, đơn vị, hai biên và ý nghĩa rõ ràng. Chỉ gọi nó là khoảng tin cậy hoặc khoảng dự báo xác suất khi nguồn có định nghĩa đó. Đổi cặp tiền có thể đổi cả đơn vị, precision và miền giá trị. Đặt tên series và tooltip theo đúng đơn vị đang hiện.

Với time series, chuẩn hóa timestamp và sắp xếp tăng dần trước khi gắn vào DateAxis của amCharts 5. Quy định bản ghi trùng mốc được giữ, thay hay gom theo nguồn. Ngày giờ hiển thị có thể theo múi giờ của người dùng. Bucket nghiệp vụ theo ngày giao dịch cần tính theo múi giờ đã thống nhất với server. Khi thiếu mốc hoặc biên, giữ khoảng trống hoặc thể hiện rõ chính sách nội suy. Giá trị 0 là một quan sát khác với dữ liệu thiếu.

### WHY: Điểm dư vừa tốn chi phí vừa có thể giấu thông tin

Một chart rộng 800 CSS pixel có ít cột hình ảnh hơn nhiều so với một chuỗi 100.000 điểm. Gửi mọi điểm làm tăng payload, parse, dữ liệu chart giữ trong bộ nhớ và chi phí vẽ hoặc hit test. Giảm điểm kiểu lấy mỗi điểm thứ n rất rẻ nhưng có thể bỏ đỉnh nằm giữa hai mốc. Min-max giữ điểm nhỏ nhất và lớn nhất của mỗi bucket. LTTB chọn một điểm trong bucket theo diện tích tam giác với điểm đã chọn trước đó và trung bình của bucket sau, nhằm giữ hình dạng thường thấy. Nó có thể bỏ một cực trị. [Sveinn Steinarsson, LTTB](https://github.com/sveinn-steinarsson/flot-downsample)

### HOW: Chọn độ phân giải, giữ thông tin quan trọng và cập nhật instance

Với miền dài, API có thể trả các bucket theo khoảng nhìn thấy. Khi zoom gần, lấy độ phân giải cao hơn. Nếu dữ liệu thô đã nằm ở client trong giới hạn chấp nhận được, amCharts 5 có thể nhóm theo `DateAxis` bằng `groupData: true`. `baseInterval` mô tả granularity của dữ liệu, `groupCount` đặt ngưỡng số khoảng trong miền đang xem, `groupIntervals` chọn khoảng được phép gom, và series quyết định công thức như `valueYGrouped: "average"`. Mặc định cho trường giá trị Y thông thường là `"close"` khi nhóm. Dùng `groupDataDisabled` khi series cụ thể cần giữ chi tiết. [amCharts 5, Date axis](https://docs.amcharts.com/v5/charts/xy-chart/axes/date-axis/)

Khi chỉ đổi dữ liệu của chart đã mount, dùng API cập nhật series. amCharts 5 có `series.data.setAll(rows)`. ApexCharts dùng `updateSeries(newSeries, animate)`, thay mảng series và trả Promise. Nếu thay cả options và series, ApexCharts khuyến nghị `updateOptions({ ..., series })`. Khi gỡ chart, gọi `root.dispose()` với amCharts hoặc `chart.destroy()` với ApexCharts. [amCharts 5, Root element](https://docs.amcharts.com/v5/getting-started/root-element/), [ApexCharts, Methods](https://apexcharts.com/docs/methods/)

### Khi nào dùng, khi nào không

- Dùng client grouping khi đã có dữ liệu thô và muốn zoom linh hoạt. Nếu lô điểm làm tải đầu nặng, cân nhắc API có `from`, `to` và độ phân giải phù hợp.
- Dùng min/max theo bucket khi cực trị quan trọng. Với OHLC, giữ open đầu tiên, high cao nhất, low thấp nhất và close cuối cùng trong bucket theo thứ tự thời gian.
- Nếu nghiệp vụ dùng trung bình, xác định cần trung bình theo mẫu hay theo thời gian. Mẫu không đều có thể làm hai phép tính cho kết quả rất khác nhau.

### Hiểu lầm thường gặp

- Grouping trong chart diễn ra sau khi client có dữ liệu. Bật grouping chưa giảm được payload hoặc phí parse ban đầu.
- Dải gộp `min(lower)…max(upper)` là envelope của bucket. Tooltip phải ghi rõ khoảng thời gian của bucket và ý nghĩa hai biên.
- `updateSeries()` sửa dữ liệu hiển thị, còn cancellation và thứ tự response thuộc về app. Khi cần phân tích paint hoặc layout lúc kéo chart, xem bài 7.1.

## internals

| Bước | Việc xảy ra | Bất biến cần kiểm |
|---|---|---|
| 1. Chọn miền | UI xác định cặp tiền, thời gian và độ phân giải | Request key có cả pair, range và resolution nếu cache dữ liệu |
| 2. Chuẩn hóa | Parse và sắp xếp timestamp, xử lý trùng và thiếu dữ liệu | Trục nhận epoch theo đúng đơn vị, biên dưới ≤ biên trên |
| 3. Gom hoặc lấy mẫu | Chọn bucket theo thời gian hoặc chọn đại diện theo mật độ | Cực trị và khoảng trống giữ theo hợp đồng nghiệp vụ |
| 4. Cập nhật chart | Series nhận bộ điểm mới rồi thư viện cập nhật scale, đường vẽ và hit test | Legend, tooltip, viewport và series còn cùng một ngữ cảnh |
| 5. Tương tác và cleanup | Pan/zoom gửi yêu cầu mới, lifecycle gỡ listener và instance | Chỉ response hợp lệ mới được commit. Gỡ view thì giải phóng chart và việc app tự đăng ký |

Khi zoom amCharts, DateAxis có thể chọn lại khoảng grouping theo số khoảng trong miền hiện tại. Ví dụ mỗi record là một phút. Khung vài giờ có thể dùng phút, còn khung dài chuyển qua khoảng lớn hơn nếu bật grouping và danh sách interval cho phép. Series line có thể lấy giá trị cuối của bucket để biểu diễn mốc đóng. Forecast band có thể gộp hai biên riêng nếu hợp đồng là envelope. Việc gom lại có chi phí CPU, nhất là khi chart có nhiều series hoặc dữ liệu được đẩy liên tục. [amCharts 5, Date axis và data grouping](https://docs.amcharts.com/v5/charts/xy-chart/axes/date-axis/#dynamic-data-item-grouping)

Khi điểm đến theo luồng, đặt giới hạn cho cửa sổ dữ liệu và batch cập nhật theo nhịp phù hợp với nghiệp vụ. Nếu chỉ cần cập nhật vài lần một giây, gom các sự kiện trước khi đẩy vào chart thay vì yêu cầu redraw sau mỗi tick. Quan sát cả JSON parse, chuẩn hóa, cập nhật series, animation và cost của hover. Một chart có ít điểm vẫn có thể chậm nếu tooltip format hàng loạt mỗi lần rê chuột hoặc parent liên tục đổi kích thước container.

### Mô hình đơn giản hóa và implementation thực tế

Ví dụ lấy mẫu dưới đây dùng bucket theo số điểm để thấy điểm nào được giữ. Với mẫu cách nhau không đều, bucket theo thời gian hoặc theo cột pixel trong viewport có thể phù hợp hơn. Grouping của amCharts 5 là implementation riêng theo trục thời gian, khác với thuật toán LTTB. ApexCharts core cung cấp API đổi series; ví dụ truyền dữ liệu đã chuẩn hóa vào đó. Mức zoom được giữ thế nào phụ thuộc tùy chọn, phiên bản và loại lần cập nhật. Lưu lại miền cần giữ nếu đó là hợp đồng sản phẩm và kiểm trên bản thư viện cài thật.

## workflow

```flow
title: Giữ đúng dữ liệu khi pan hoặc đổi cặp tiền
Chốt ngữ nghĩa | Xác định đơn vị, ý nghĩa forecast band và cách hiện điểm thiếu.
Chọn độ phân giải | Dựa trên miền thời gian và chiều rộng vùng vẽ để đặt ngân sách điểm.
Nạp và kiểm dữ liệu | Chuẩn hóa mốc thời gian và chỉ nhận kết quả của yêu cầu còn hiệu lực.
Cập nhật chart | Thay dữ liệu ở instance hiện tại và giữ đúng cặp tiền trên tooltip.
Đo lại | So fidelity, thời gian tải, chi phí vẽ và heap sau nhiều lượt mount/unmount.
```

Đọc sơ đồ theo một lần đổi cặp tiền. Khi trace chậm, xác định trước thời gian mất ở fetch, chuẩn hóa, grouping hay redraw. Trong simulator **Downsampling chuỗi thời gian**, đặt 10.000 điểm và đích 300. So **Every-nth**, **Min-max theo bucket** và **LTTB** trên cùng dữ liệu. Đổi đích về 50 rồi xem điểm bất thường nào còn được giữ. Vòng xanh hay đỏ chỉ cho biết điểm gốc có trong tập vẽ. Dùng cả hình đường và số điểm để chọn phương án.

## code

### Ví dụ 1: Giữ hai cực trị của mỗi bucket theo đúng thứ tự

Fixture chia tám điểm đã sắp xếp thành hai bucket đều theo số phần tử. Các row có tọa độ thời gian là chỉ số của fixture.

```js run
const points = [4, 7, 1, 5, 3, -4, 2, 8].map((y, x) => ({ x, y }));

function keepExtrema(points, bucketSize) {
  const selected = [];
  for (let start = 0; start < points.length; start += bucketSize) {
    const end = Math.min(start + bucketSize, points.length);
    let low = start;
    let high = start;
    for (let index = start + 1; index < end; index++) {
      if (points[index].y < points[low].y) low = index;
      if (points[index].y > points[high].y) high = index;
    }
    selected.push(points[Math.min(low, high)]);
    if (low !== high) selected.push(points[Math.max(low, high)]);
  }
  return selected;
}

console.log(keepExtrema(points, 4).map(({ x, y }) => x + ":" + y).join(" "));
```
```output
1:7 2:1 5:-4 7:8
```

Mỗi bucket được duyệt một lượt. Sau khi tìm hai cực trị, chọn theo index tăng dần để đường không quay ngược thời gian. Với bucket có toàn giá trị bằng nhau, ví dụ lấy một điểm đầu tiên.

**Lỗi thường gặp** Luôn nối min trước max, làm đường đi ngược trong bucket có đỉnh xảy ra trước đáy.

**Ứng dụng production** Giữ thêm điểm biên nếu cần nối đầu cuối và xử lý từng đoạn có dữ liệu để khoảng trống không bị nối liền. `bucketSize` của hàm giả định số nguyên dương.

### Ví dụ 2: Dải hai biên trên DateAxis với amCharts 5

Trong các ví dụ amCharts, lưu bản phân phối cùng phiên bản amCharts 5 của `index.js` và `xy.js` cạnh HTML. Mã sau dùng global `am5` và `am5xy` do hai file đó cung cấp. Dữ liệu là các ngày UTC đã sắp theo thời gian. [amCharts 5, cài đặt và nạp thư viện](https://docs.amcharts.com/v5/getting-started/)

```html
<!doctype html>
<meta charset="utf-8">
<div id="band" style="height:300px"></div>
<script src="./index.js"></script>
<script src="./xy.js"></script>
<script>
  const root = am5.Root.new("band");
  root.utc = true;
  const chart = root.container.children.push(am5xy.XYChart.new(root, {}));
  const x = chart.xAxes.push(am5xy.DateAxis.new(root, {
    baseInterval: { timeUnit: "day", count: 1 },
    groupData: true,
    groupCount: 60,
    renderer: am5xy.AxisRendererX.new(root, {}),
  }));
  const y = chart.yAxes.push(am5xy.ValueAxis.new(root, {
    renderer: am5xy.AxisRendererY.new(root, {}),
  }));
  const band = chart.series.push(am5xy.LineSeries.new(root, {
    xAxis: x, yAxis: y,
    valueXField: "date",
    openValueYField: "lower",
    valueYField: "upper",
    openValueYGrouped: "low",
    valueYGrouped: "high",
  }));
  band.fills.template.setAll({ visible: true, fillOpacity: 0.25 });
  band.data.setAll([
    { date: Date.UTC(2026, 0, 1), lower: 96, upper: 101 },
    { date: Date.UTC(2026, 0, 2), lower: 98, upper: 104 },
    { date: Date.UTC(2026, 0, 3), lower: 97, upper: 106 },
  ]);
</script>
```

Trang hiện dải giữa `lower` và `upper`. Tập ba ngày nhỏ hơn ngưỡng, nên giữ ba mốc gốc ở zoom mặc định. Khi dữ liệu lớn và grouping xảy ra, các field grouped ở ví dụ cho envelope của bucket.

**Lỗi thường gặp** Đặt biên dưới thành zero baseline, làm vùng tô biểu diễn một lượng khác hẳn độ rộng dải.

**Ứng dụng production** Thêm nhãn đơn vị và giải thích cách gom khi zoom xa. Phần cập nhật view chỉ thay series data, còn cleanup của view phải giải phóng root.

### Ví dụ 3: Cập nhật line series của ApexCharts

Đặt bản phân phối `apexcharts.min.js` cạnh HTML. Dữ liệu biểu diễn cặp tọa độ `[epochMs, value]`. Bấm «Nạp mốc mới» sau khi chart hiện.

```html
<!doctype html>
<meta charset="utf-8">
<button id="refresh" disabled>Nạp mốc mới</button>
<div id="chart"></div>
<script src="./apexcharts.min.js"></script>
<script>
  const name = "Giá tham chiếu";
  const first = Date.UTC(2026, 0, 1);
  const day = 86400000;
  const chart = new ApexCharts(document.querySelector("#chart"), {
    chart: { type: "line", height: 260, animations: { enabled: false } },
    xaxis: { type: "datetime" },
    series: [{ name, data: [[first, 100], [first + day, 103]] }],
  });
  const button = document.querySelector("#refresh");
  chart.render().then(() => { button.disabled = false; });
  button.onclick = async () => {
    await chart.updateSeries(
      [{ name, data: [[first, 100], [first + day, 103], [first + 2 * day, 102]] }],
      false,
    );
  };
</script>
```

Chart hiện hai điểm ban đầu. Sau khi bấm, series có thêm một mốc thông qua việc thay toàn bộ mảng series. `false` tắt animation của lượt cập nhật và `await` chờ Promise trả về.

**Lỗi thường gặp** Chỉ truyền series vừa đổi trong khi còn cần giữ các series cũ. `updateSeries()` thay cả mảng.

**Ứng dụng production** Tạo mảng đầu vào riêng cho mỗi lượt cập nhật. Nếu cần đổi formatter hoặc x-axis cùng dữ liệu, gộp một lần gọi `updateOptions` theo hợp đồng của API. [ApexCharts, Methods](https://apexcharts.com/docs/methods/)

## comparison

| Cách xử lý | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Every-nth | Dễ chạy, chọn rất nhanh nếu đã có mảng | Có thể bỏ đỉnh và tạo hình dạng sai ở tín hiệu tuần hoàn | Preview đơn giản đã chấp nhận mất chi tiết |
| Min-max theo bucket | Giữ cực trị và mốc thật của chúng | Có tới hai điểm mỗi bucket, cần giữ thứ tự thời gian | Chuỗi quan sát cần thấy bất thường |
| LTTB | Thường tạo đường dễ đọc với số điểm đích cố định | Cực trị không được đảm bảo, chi phí vẫn quét dữ liệu đầu vào | Biểu đồ xu hướng xem tổng quan |
| Aggregation ở server | Giảm response và dữ liệu client cần giữ | Phải định nghĩa bucket, late arrival và dữ liệu đi kèm tooltip | Lịch sử dài hoặc nhiều series |
| amCharts 5 DateAxis grouping | Đổi granularity theo zoom, khai báo quy tắc theo field | Dữ liệu gốc vẫn tới client và grouping tiêu tốn CPU | Dataset vừa, cần xem tổng quan và zoom chi tiết |

## questions

### Q: Downsampling là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: data-visualization | project: -

**Ngắn:** Là giảm số điểm để vẽ hoặc truyền nhẹ hơn. Tôi chọn cách giảm theo thông tin phải giữ. Nếu người dùng cần thấy đỉnh bất thường, tôi sẽ giữ cực trị theo từng bucket.

**Sâu:** Downsampling có thể chọn điểm gốc, còn aggregation có thể sinh giá trị mới như trung bình. Cách chọn chi phối ý nghĩa tooltip. **Bẫy follow-up.** Chọn mỗi điểm thứ n có thể bỏ hết đỉnh nếu các đỉnh luôn rơi vào chỉ số bị bỏ.

### Q: Forecast band là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: chart-settings, data-visualization | project: -

**Ngắn:** Đó là dải giữa hai biên dự báo theo thời gian. Tôi sẽ hỏi nguồn định nghĩa hai biên thế nào rồi ghi ý nghĩa đó ở legend hoặc tooltip.

**Sâu:** Chuẩn hóa timestamp và ghép biên theo cùng mốc. Khi thiếu một biên, hiện khoảng trống nếu chưa có quy tắc nội suy. **Bẫy follow-up.** Một dải giữa min và max của các dự báo không tự mang ý nghĩa khoảng tin cậy 95%.

### Q: amCharts 5 data grouping hoạt động thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: amcharts5 | project: -

**Ngắn:** Tôi bật `groupData` trên DateAxis và khai báo `baseInterval` theo dữ liệu. Khi nhìn miền rộng, trục có thể chọn bucket lớn hơn. Series quyết định lấy giá trị nào từ bucket đó.

**Sâu:** `groupCount` áp theo số khoảng trong miền trục, `groupIntervals` cho các độ phân giải lựa chọn, và `groupInterval` có thể ép một độ phân giải được cấu hình. **Bẫy follow-up.** Nếu dữ liệu phút đã tải hết về client, grouping vẫn phải làm việc trên tập đó. Muốn giảm byte mạng cần thay dữ liệu API.

### Q: Cập nhật dữ liệu trong ApexCharts thế nào?
> type: practical | difficulty: junior | priority: P2 | skills: apexcharts | project: -

**Ngắn:** Với instance đã render, tôi gọi `updateSeries(newSeries, false)` nếu muốn thay dữ liệu và tắt animation của lần cập nhật. Nếu đổi cả series và option trục, tôi gộp vào `updateOptions`.

**Sâu:** Cung cấp mảng đầy đủ các series cần giữ, chờ Promise nếu có việc phải tiếp tục sau redraw. Giữ giới hạn cửa sổ nếu chuỗi tăng liên tục. **Bẫy follow-up.** `appendSeries` thêm một series, còn `appendData` thêm data theo series đã có. Hai thao tác có hợp đồng khác nhau.

### Q: Khi unmount amCharts 5, cần dispose gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: amcharts5 | project: -

**Ngắn:** Tôi gọi `root.dispose()` ở cleanup của view đã tạo root. Root giải phóng chart con của nó. Timer, listener hoặc request do app tự tạo cũng cần cleanup theo vòng đời app.

**Sâu:** Khi host DOM còn dùng lại, root hiện tại phải được dispose trước khi tạo root mới trên cùng host. Giữ reference root thuộc đúng view để cleanup đúng đối tượng. **Bẫy follow-up.** Xóa phần tử canvas hoặc chỉ dispose chart con vẫn có thể để root cũ đăng ký với container.

### Q: Có 200.000 giá trị và cần zoom tới từng phút, bạn thiết kế ra sao?
> type: production | difficulty: middle | priority: P2 | skills: data-visualization | project: -

**Ngắn:** Tôi cho API nhận miền thời gian và độ phân giải. Khi xem xa lấy bucket gộp. Khi zoom gần lấy điểm chi tiết của vùng đang nhìn, rồi kiểm cả tải mạng và thời gian redraw.

**Sâu:** Đặt giới hạn điểm theo số series và viewport. Request có thể mang pair, `from`, `to` và resolution. Hủy fetch cũ nếu có thể, đồng thời chặn response hết hiệu lực khi commit. **Bẫy follow-up.** Không suy ngược giá trị phút từ bucket tổng hợp. Muốn tooltip chi tiết cần request hoặc dữ liệu gốc đã sẵn.

### Q: Vì sao trung bình theo bucket làm mất đỉnh cảnh báo?
> type: mechanism | difficulty: middle | priority: P2 | skills: data-visualization | project: -

**Ngắn:** Một giá trị rất cao bị chia đều qua nhiều mẫu bình thường nên đường trung bình có thể vẫn dưới ngưỡng. Nếu đỉnh là tín hiệu nghiệp vụ, tôi sẽ giữ max hoặc min-max và ghi rõ cách đọc.

**Sâu:** Chọn cùng một bucket để so dữ liệu thô, điểm vẽ và kết quả cảnh báo. Xử lý cảnh báo trên dữ liệu có granularity phù hợp. **Bẫy follow-up.** LTTB giữ hình dạng theo diện tích tam giác và vẫn có thể bỏ một đỉnh; dùng nó với ngưỡng cảnh báo cần kiểm riêng.

### Q: Làm sao lưu thiết lập theo từng cặp tiền?
> type: practical | difficulty: middle | priority: P0 | skills: chart-settings | project: smart-exchange

**Ngắn:** CV có phần tôi làm dashboard amCharts với thiết lập theo từng cặp tiền. Nếu thiết kế cách lưu cho tình huống này, tôi sẽ dùng ID cặp tiền làm khóa và áp thiết lập sau khi chắc nó thuộc lựa chọn hiện tại.

**Sâu:** Chọn khóa ổn định và chuẩn hóa, giữ rõ thứ tự base/quote. Lưu thêm phiên bản cấu trúc settings để đọc được bản cũ, và kiểm đơn vị trục trước khi khôi phục miền giá. **Bẫy follow-up.** So pair hiện tại chưa đủ khi người dùng đổi A → B → A. Một response A rất cũ vẫn có thể tới sau lượt A mới.

### Q: Hover chart giật dù thời gian tải dữ liệu đã giảm, bạn đo ở đâu?
> type: production | difficulty: middle | priority: P2 | skills: data-visualization, amcharts5, apexcharts | project: -

**Ngắn:** Tôi record riêng thao tác hover trên cùng viewport. Tôi kiểm chi phí tooltip, tìm điểm gần nhất, re-render và paint, rồi thử tắt từng phần để định vị chỗ nặng nhất.

**Sâu:** Loại marker từng điểm hoặc tái dùng formatter khi trace cho thấy đúng chi phí đó. So lại với cùng số series và cùng tốc độ thao tác. **Bẫy follow-up.** Một chart vẽ bằng Canvas vẫn có thể chậm vì việc tìm điểm, tính label và dựng frame vẫn tốn CPU.

### Q: Dải thu hẹp sau khi zoom xa có phải do thư viện vẽ sai không?
> type: follow-up | difficulty: senior | priority: P0 | skills: amcharts5, chart-settings | project: -

**Ngắn:** Tôi lấy một bucket và kiểm hai biên đang được tính thế nào. Nếu grouping lấy sát cuối bucket hoặc dùng trung bình, dải có thể hẹp hơn envelope. Tôi đối chiếu với định nghĩa nghiệp vụ trước khi đổi cấu hình.

**Sâu:** Envelope có thể lấy min của lower và max của upper. Hai cực trị có thể xảy ra ở hai timestamp khác nhau, vì vậy tooltip phải nói rõ đây là dải của cả bucket. **Bẫy follow-up.** Nếu cần cặp biên cùng một forecast tại một thời điểm, dùng cùng mốc hoặc công thức được nghiệp vụ chọn.

## cases

### Case: Mở lại panel amCharts gặp lỗi vì root cũ còn trên host
> group: memory | tech: amcharts5 | priority: P0 | project: -

#### Scenario
Case minh họa: Panel demo giữ container trong DOM để mở lại. Khi đóng, code chỉ dispose chart con rồi bỏ reference trong view.

#### Symptom
Lần bấm «Dựng lại» đầu tiên báo lỗi vì đó là lần tạo root thứ hai trên cùng DOM node.

#### Root Cause
Root vẫn tồn tại dù chart con đã dispose. Container còn được root cũ dùng.

#### Reproduction
Mở từng block với `index.js` và `xy.js` amCharts 5 như ví dụ 2. Bấm «Dựng lại» đúng một lần. Bản sửa tạo lại chart mà không có lỗi lúc tạo root.

#### Debugging
Kiểm `am5.registry.rootElements` trước và sau cleanup. Tìm root có `dom.id === "panel"` và xác nhận root cũ đã được gỡ trước khi tạo root mới.

#### Tools
Browser Console và DevTools Memory nếu kiểm nhiều lần dựng/gỡ.

#### Solution
Dispose root đã tạo. Root sẽ dispose chart con cùng cây tài nguyên của nó.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<button id="reopen">Dựng lại</button>
<div id="panel" style="height:200px"></div>
<script src="./index.js"></script>
<script src="./xy.js"></script>
<script>
  function mount() {
    const root = am5.Root.new("panel");
    const chart = root.container.children.push(am5xy.XYChart.new(root, {}));
    chart.children.push(am5.Label.new(root, { text: "Panel đang mở" }));
    return () => chart.dispose();
  }
  let unmount = mount();
  document.querySelector("#reopen").onclick = () => {
    unmount();
    unmount = mount();
  };
</script>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<button id="reopen">Dựng lại</button>
<div id="panel" style="height:200px"></div>
<script src="./index.js"></script>
<script src="./xy.js"></script>
<script>
  function mount() {
    const root = am5.Root.new("panel");
    const chart = root.container.children.push(am5xy.XYChart.new(root, {}));
    chart.children.push(am5.Label.new(root, { text: "Panel đang mở" }));
    return () => root.dispose();
  }
  let unmount = mount();
  document.querySelector("#reopen").onclick = () => {
    unmount();
    unmount = mount();
  };
</script>
```

#### Trade-off
Dispose root phù hợp lúc panel kết thúc vòng đời. Nếu chỉ cập nhật cặp tiền trên cùng chart, cập nhật series tránh chi phí dựng lại. Kiểm riêng việc giữ zoom nếu sản phẩm yêu cầu. Nếu view vẫn giữ root để mở lại nhanh thì cần giới hạn vòng đời và tài nguyên giữ lại.

#### Prevention
Kiểm nút mở/đóng nhiều lần và so số root theo host. Dọn cả đăng ký do app sở hữu trong cleanup tương ứng.

#### Interview Answer
Nếu mở lần hai lỗi trên cùng container, tôi kiểm root cũ còn đó không. Trong ví dụ này cleanup gỡ chart con. Tôi đổi sang dispose root rồi thử mở đóng lại nhiều lượt.

### Case: Điểm vượt ngưỡng biến mất khi lấy mỗi điểm thứ ba
> group: data-consistency | tech: data-visualization | priority: P2 | project: -

#### Scenario
Case minh họa: Một đường giám sát cần giữ đỉnh mỗi khoảng. Fixture đọc chín mẫu đều nhau và có một đỉnh tại giây thứ tư.

#### Symptom
Tooltip tổng quan và đường vẽ không còn cho thấy điểm vượt mốc 100. Dữ liệu gốc có giá trị 120.

#### Root Cause
Every-nth lấy index 0, 3 và 6. Đỉnh nằm ở index 4 nên mất khỏi tập vẽ.

#### Reproduction
Chạy từng block Node. Input đã sắp xếp, không có giá trị thiếu. Giữ đúng ba bucket, mỗi bucket ba điểm. So cả mốc và giá trị của tập đầu ra.

#### Debugging
In các điểm gốc thuộc bucket thứ hai và index được chọn. Kiểm yêu cầu ở đây là giữ peak cao nhất trong từng bucket, kể cả khi nó ở giữa.

#### Tools
Node.js, Console và simulator downsampling để kiểm trực quan trên tập lớn hơn.

#### Solution
Với hợp đồng chỉ giữ peak cao, chọn bản ghi có y lớn nhất trong mỗi bucket. Dùng timestamp gốc của peak.

#### Code Before
```js run
const readings = [40, 41, 42, 39, 120, 45, 44, 40, 43]
  .map((value, second) => ({ value, second }));
const points = readings.filter((_, index) => index % 3 === 0);
console.log(points.map((row) => row.second + ":" + row.value).join(" "));
```
```output
0:40 3:39 6:44
```

#### Code After
```js run
const readings = [40, 41, 42, 39, 120, 45, 44, 40, 43]
  .map((value, second) => ({ value, second }));
const points = [];
for (let start = 0; start < readings.length; start += 3) {
  const bucket = readings.slice(start, start + 3);
  points.push(bucket.reduce((peak, row) => row.value > peak.value ? row : peak));
}
console.log(points.map((row) => row.second + ":" + row.value).join(" "));
```
```output
2:42 4:120 6:44
```

#### Trade-off
Chọn max giữ đỉnh và thiên về giá trị cao. Nếu cả đáy và đỉnh đều quan trọng, giữ hai cực trị có thứ tự và đặt lại ngân sách điểm. Nếu cần tần suất vượt ngưỡng, trả thêm số mẫu vượt từ dữ liệu gốc.

#### Prevention
Đưa một đỉnh ở vị trí không trùng bước lấy mẫu vào fixture. Kiểm cả timestamp và giá trị đi vào tooltip.

#### Interview Answer
Tôi sẽ nhìn các index được lấy quanh đỉnh. Ở đây lấy mỗi điểm thứ ba bỏ đúng vị trí có 120. Vì màn hình cần giữ peak, tôi chọn max theo bucket và giữ mốc thật của điểm đó.

### Case: ApexCharts nhận dữ liệu mới nhưng controller chỉ sửa cấu hình ban đầu
> group: state | tech: apexcharts | priority: P2 | project: -

#### Scenario
Case minh họa: Một màn hình nhận tập dữ liệu mới sau khi chart đã render. Controller thay property trên object cấu hình giữ ở app.

#### Symptom
Controller đã nhận series mới. Chart vẫn hiện series ban đầu và không cập nhật sau click.

#### Root Cause
Gán `options.series` sang mảng mới không gọi cơ chế cập nhật chart. Instance đang hiển thị dữ liệu đã nhận lúc khởi tạo.

#### Reproduction
Đặt file `apexcharts.min.js` cạnh mỗi HTML. Mở trang, chờ nút sẵn rồi bấm. Dữ liệu đổi từ 20, 23 sang 30, 35 ở bản sửa.

#### Debugging
Đặt breakpoint trong click handler. Xem thao tác đang gọi API của instance hay chỉ đổi property trên object cũ của app.

#### Tools
DevTools Sources, Console và tooltip của chart.

#### Solution
Gọi `updateSeries()` trên instance hiện tại bằng mảng mới, chờ hoàn tất lần cập nhật.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<button id="next" disabled>Dữ liệu mới</button>
<div id="chart"></div>
<script src="./apexcharts.min.js"></script>
<script>
  const options = {
    chart: { type: "line", height: 240, animations: { enabled: false } },
    series: [{ name: "Giá", data: [20, 23] }],
  };
  const chart = new ApexCharts(document.querySelector("#chart"), options);
  const next = document.querySelector("#next");
  chart.render().then(() => { next.disabled = false; });
  next.onclick = async () => {
    const series = [{ name: "Giá", data: [30, 35] }];
    options.series = series;
  };
</script>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<button id="next" disabled>Dữ liệu mới</button>
<div id="chart"></div>
<script src="./apexcharts.min.js"></script>
<script>
  const options = {
    chart: { type: "line", height: 240, animations: { enabled: false } },
    series: [{ name: "Giá", data: [20, 23] }],
  };
  const chart = new ApexCharts(document.querySelector("#chart"), options);
  const next = document.querySelector("#next");
  chart.render().then(() => { next.disabled = false; });
  next.onclick = async () => {
    const series = [{ name: "Giá", data: [30, 35] }];
    await chart.updateSeries(series, false);
  };
</script>
```

#### Trade-off
Đổi series vẫn có thể tính lại scale hoặc redraw. Với dữ liệu streaming, batch lần cập nhật, giữ cửa sổ giới hạn và đo. Nếu app còn cần cấu hình mới cho mục đích khác, lưu nó trong state riêng theo hợp đồng của app.

#### Prevention
Kiểm giá trị tooltip sau một lần update. Với wrapper framework, làm rõ chart do props quản lý hay do imperative API quản lý để tránh ghi đè lẫn nhau.

#### Interview Answer
Nếu dữ liệu app đã đổi mà đường vẫn cũ, tôi sẽ xem nó có đi qua API của chart không. Ở đây controller chỉ thay object lúc khởi tạo. Tôi dùng updateSeries rồi kiểm giá trị trên chính chart đang hiển thị.

### Case: Thiết lập cặp A lần đầu ghi đè thiết lập cặp A mới hơn
> group: race-condition | tech: chart-settings, data-visualization | priority: P0 | project: -

#### Scenario
Case minh họa: Người dùng đổi EUR/USD → USD/JPY → EUR/USD. Mỗi lựa chọn bắt đầu một lần đọc cấu hình. Fixture chủ động trả lần đọc mới trước lần đọc cũ của EUR/USD.

#### Symptom
Màn hình trở lại thiết lập range `7d` dù phiên EUR/USD mới nhất đã nhận `30d`. Tiêu đề và dữ liệu đều ghi EUR/USD, làm kiểm pair đơn thuần không phát hiện lỗi.

#### Root Cause
Commit chỉ so ID cặp tiền. Sau khi quay lại cùng pair, response cũ vẫn vượt qua điều kiện so ID.

#### Reproduction
Chạy từng block Node. Các hàm trả về mô phỏng response hoàn tất và cho phép cố định thứ tự. Gọi EUR/USD mới xong trước, tiếp theo USD/JPY cũ rồi EUR/USD cũ.

#### Debugging
Ghi ID lựa chọn và số lượt request ở thời điểm bắt đầu và nhận kết quả. Xem lượt nào ghi vào thiết lập sau cùng.

#### Tools
Node.js cho fixture cố định, Min/Max latency trong mock request hoặc DevTools Network để đối chiếu ứng dụng thật.

#### Solution
Gán generation tăng dần theo mỗi intent chọn pair. Kiểm generation ngay trước lúc ghi range. Pair check của fixture vẫn ghi rõ ngữ cảnh cần khớp.

#### Code Before
```js run
let selectedPair;
let range;

function select(pair) {
  selectedPair = pair;
  return (loadedRange) => {
    if (selectedPair === pair) range = loadedRange;
  };
}

const old = select("EUR/USD");
const other = select("USD/JPY");
const latest = select("EUR/USD");
latest("30d");
other("14d");
old("7d");
console.log(selectedPair, range);
```
```output
EUR/USD 7d
```

#### Code After
```js run
let selectedPair;
let range;
let generation = 0;

function select(pair) {
  selectedPair = pair;
  const current = ++generation;
  return (loadedRange) => {
    if (selectedPair === pair && current === generation) range = loadedRange;
  };
}

const old = select("EUR/USD");
const other = select("USD/JPY");
const latest = select("EUR/USD");
latest("30d");
other("14d");
old("7d");
console.log(selectedPair, range);
```
```output
EUR/USD 30d
```

#### Trade-off
Guard giữ UI theo intent mới nhất nhưng request cũ vẫn có thể tiêu tốn mạng. Kết hợp AbortController nếu nguồn hỗ trợ. Nếu muốn tận dụng response cũ làm cache, áp quy tắc version riêng trước khi ghi vào cache.

#### Prevention
Thử A → B và A → B → A với thứ tự hoàn tất đảo chiều. Chỉ phiên hiện tại được đổi settings đang hiển thị.

#### Interview Answer
Tôi sẽ tái hiện A, B, rồi A lần nữa để thấy lỗi mà so pair không bắt được. Tôi gắn số lượt ở lúc chọn và kiểm ngay trước khi áp cấu hình. Kết quả mới phải đứng vững khi lượt A đầu trả về muộn.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Data Visualization | Technical Skills + Experience | Smart Exchange | Dashboard amCharts với các dải dự báo AI-vote. | Có minh chứng dự án | Mô tả dải đúng theo nguồn dự báo. Lấy mẫu và hợp đồng bucket là kiến thức bổ trợ phỏng vấn. |
| amCharts 5 | Technical Skills + Experience | Smart Exchange | Dashboard amCharts với forecast band và thiết lập lưu theo cặp tiền. | Có minh chứng dự án | Nêu phần dashboard đã làm. Giải thích grouping, dispose và profiling qua tình huống minh họa nếu CV không ghi chi tiết. |
| ApexCharts | Technical Skills | - | Có trong danh sách kỹ năng. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về `updateSeries`, cập nhật option và `destroy`. |
| Forecast bands, saved settings per currency pair | Experience | Smart Exchange | Dải dự báo từ AI vote và thiết lập lưu theo cặp tiền. | Có minh chứng dự án | Dùng đúng dữ kiện CV. Bổ sung chi tiết thực tế của ứng viên khi được hỏi về cách lưu hoặc cách tạo dải. |

## english

### EN: What does a forecast band show?

**VI:** Forecast band thể hiện điều gì?

**Answer:** It shows a lower and an upper value over time. I would explain how the data source defines these two values.

**Answer VI:** Nó hiện một biên dưới và một biên trên theo thời gian. Tôi sẽ giải thích nguồn dữ liệu định nghĩa hai giá trị đó thế nào.

**Vocabulary:** lower /ˈloʊɚ/ thấp hơn, upper /ˈʌpɚ/ cao hơn

**Grammar:** `Over time` diễn tả sự thay đổi trong một khoảng thời gian.

### EN: When would you keep the minimum and maximum in each bucket?

**VI:** Khi nào bạn giữ min và max trong mỗi bucket?

**Answer:** I would keep them when high and low points matter. I would keep their original times so the line stays in order.

**Answer VI:** Tôi sẽ giữ chúng khi các đỉnh và đáy quan trọng. Tôi giữ timestamp gốc để đường vẽ đúng thứ tự.

**Vocabulary:** minimum /ˈmɪnəməm/ giá trị nhỏ nhất, maximum /ˈmæksəməm/ giá trị lớn nhất

**Grammar:** `So + mệnh đề` diễn tả hệ quả mong muốn.

### EN: How can a chart show more detail after zooming in?

**VI:** Chart có thể hiện chi tiết hơn sau khi zoom gần như thế nào?

**Answer:** When the user zooms in, the app can request data for a smaller time range. The server can send finer points for that range.

**Answer VI:** Khi người dùng zoom gần, ứng dụng có thể yêu cầu dữ liệu trong khoảng thời gian nhỏ hơn. Server có thể trả các điểm có độ phân giải cao hơn cho vùng đó.

**Vocabulary:** range /reɪndʒ/ khoảng, finer /ˈfaɪnɚ/ chi tiết hơn

**Grammar:** `Smaller` là dạng so sánh hơn của `small`.

### EN: What happens when you dispose an amCharts root?

**VI:** Điều gì xảy ra khi dispose root của amCharts?

**Answer:** It releases the root and its child charts. I would call it when the view is removed.

**Answer VI:** Nó giải phóng root và các chart con. Tôi sẽ gọi lúc view được gỡ.

**Vocabulary:** release /rɪˈlis/ giải phóng, removed /rɪˈmuvd/ bị gỡ

**Grammar:** `Is removed` là hiện tại đơn ở thể bị động.

### EN: Why would you update a series on an existing chart?

**VI:** Vì sao bạn cập nhật series trên chart hiện hữu?

**Answer:** The app can show new data with the same chart instance. It can avoid the work of creating a new chart each time.

**Answer VI:** Ứng dụng có thể hiện dữ liệu mới qua cùng instance. Nó tránh việc dựng lại một chart mỗi lần.

**Vocabulary:** existing /ɪɡˈzɪstɪŋ/ hiện hữu, instance /ˈɪnstəns/ thể hiện đang chạy

**Grammar:** Sau `avoid` có thể dùng động từ đuôi `-ing`, như `avoid creating`.

### EN: How do you protect chart settings from a late response?

**VI:** Bạn bảo vệ thiết lập chart khỏi response về muộn như thế nào?

**Answer:** I would give each request a version. Before I apply the settings, I would check that the version is still current.

**Answer VI:** Tôi sẽ gán một phiên bản cho mỗi request. Trước khi áp thiết lập, tôi sẽ kiểm đó còn là phiên bản hiện tại.

**Vocabulary:** version /ˈvɝʒən/ phiên bản, apply /əˈplaɪ/ áp dụng

**Grammar:** `Before I apply` nêu điều phải kiểm trước một hành động.

## quick-review

### Key concepts

- Chọn line, column hoặc band theo ý nghĩa đại lượng. Hợp đồng series có đơn vị, mốc thời gian, quy tắc missing value và chính sách gom.
- Chọn mức chi tiết theo viewport. Min/max giữ cực trị, LTTB ưu tiên hình dạng, aggregation sinh đại diện có ý nghĩa nghiệp vụ.

### Mechanisms

- amCharts 5 `groupData` nhóm theo DateAxis. `baseInterval`, `groupCount` và field grouped quyết định đầu vào, độ phân giải và phép tính.
- Cập nhật series qua API của instance. Khi gỡ view, giải phóng amCharts root hoặc destroy ApexCharts, đồng thời dọn việc app sở hữu.

### Common mistakes

- Gửi toàn bộ lịch sử rồi kỳ vọng client grouping giảm thời gian mạng.
- Đọc giá trị envelope của bucket như thể hai biên xảy ra cùng timestamp.
- Gán settings chỉ theo pair và để một lần chọn cũ ghi đè lần chọn mới cùng pair.

### Production solutions

- Test khoảng trống, điểm trùng, thứ tự tăng dần, đỉnh giữa bucket, tooltip và zoom sâu trên bộ dữ liệu có thể lặp lại.
- Đo riêng fetch, parse, update và tương tác. Nếu dùng worker cho biến đổi dữ liệu, đo thêm chi phí truyền dữ liệu.
- Kiểm teardown sau nhiều vòng và kiểm completion theo thứ tự đảo trong luồng đổi pair hoặc miền thời gian.

### Interview keywords

- DateAxis, baseInterval, groupData, min-max, LTTB, forecast envelope, `root.dispose()`, `updateSeries()`, viewport, stale response.

### Câu hỏi đào sâu

- Nếu có hai biên được tạo từ nhiều mô hình, bạn có thể tổng hợp thành dải của tuần theo những hợp đồng nào?
- Nếu dataset nhỏ mà cursor vẫn giật, track nào giúp phân biệt bước format tooltip với raster và compositing?
