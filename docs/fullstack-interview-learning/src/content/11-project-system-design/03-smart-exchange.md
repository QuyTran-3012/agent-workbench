Smart Exchange là ví dụ trong CV về frontend tài chính, tích hợp cổng đăng nhập và kiểm thử end to end. Bài này giúp bạn trình bày phần mình đã làm với Vue 3, TypeScript và amCharts, rồi giải thích cách một thiết kế tham chiếu giữ đúng cặp tiền, phiên đăng nhập và dữ liệu test.

## objectives

- Giới thiệu chính xác domain, vai trò và phạm vi công việc frontend.
- Mô tả contract dữ liệu và vòng đời của chart hiển thị forecast band.
- Thiết kế khóa lưu cấu hình sao cho chiều cặp tiền và phạm vi người dùng được bảo toàn.
- Phân biệt trạng thái logout cục bộ, logout toàn cổng và reset TOTP.
- Mô tả một kịch bản quản lý tổ chức thành viên kiểm được bằng Playwright.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| foreign exchange | /ˈfɔrən ɪksˈtʃeɪndʒ/ | ngoại hối | Giao dịch và tỷ giá giữa các đồng tiền |
| currency pair | /ˈkɝənsi pɛr/ | cặp tiền tệ | Cặp có chiều base/quote với giá theo đơn vị quote trên một base |
| forecast band | /ˈfɔrˌkæst bænd/ | dải dự báo | Vùng giữa hai biên tại các mốc thời gian |
| timestamp | /ˈtaɪmˌstæmp/ | mốc thời gian | Giá trị có hợp đồng đơn vị và cách diễn giải rõ |
| session | /ˈsɛʃən/ | phiên | Trạng thái xác thực có vòng đời tại cổng hoặc ứng dụng |
| single sign-on | /ˈsɪŋɡəl ˈsaɪn ˌɑn/ | đăng nhập một lần | Cơ chế dùng lần xác thực chung để vào các ứng dụng đã tích hợp |
| enrollment | /ɪnˈroʊlmənt/ | ghi danh | Thiết lập yếu tố xác thực mới và xác nhận trước khi kích hoạt |
| time step | /ˈtaɪm ˌstɛp/ | bước thời gian | Khoảng thời gian dùng để suy ra bộ đếm cho TOTP |
| assertion | /əˈsɝʃən/ | điều kiện kiểm thử | Điều kiện mà test yêu cầu hệ thống thỏa mãn |
| isolation | /ˌaɪsəˈleɪʃən/ | cô lập | Tách trạng thái browser và kiểm soát dữ liệu dùng giữa các test |

## fundamentals

### WHAT: Smart Exchange và phần việc theo CV

| Mục | Dữ kiện |
|---|---|
| Dự án và domain | SaaS quản lý rủi ro ngoại hối cho các công ty và ngân hàng Nhật Bản, từ tháng 1/2023 đến hiện tại theo CV |
| Vai trò | Frontend developer và reviewer |
| Team | 4 frontend, 5 backend, 2 QC |
| Stack có căn cứ | Vue 3, TypeScript, amCharts 5 và Playwright, có tích hợp cổng SSO |
| Nền tảng frontend | Thiết lập cấu trúc dự án frontend ban đầu. Đề xuất và triển khai kiến trúc frontend, gồm quyết định kỹ thuật và thư viện |
| Dashboard | Phát triển dashboard amCharts có AI-vote forecast bands và lưu cấu hình theo từng cặp tiền |
| Tích hợp và kiểm thử | Tích hợp cổng SSO, gồm quản lý mật khẩu, coordinated logout và TOTP reset. Viết Playwright E2E cho quản lý tổ chức thành viên |

### WHY: Biểu đồ có thể hợp lệ về hình thức nhưng sai dữ liệu

`USD/JPY` thể hiện số JPY trên một USD. Đổi chiều cặp tạo đại lượng khác với đơn vị khác. Chart và cấu hình cần giữ đúng chiều cặp. Dải dự báo cần có nhãn và thời điểm để người xem phân biệt dữ liệu quan sát với đầu ra dự báo. «AI-vote forecast band» là phần CV mô tả. Cách tính vote, biên và ý nghĩa xác suất của dải cần xác nhận với nguồn dữ liệu trước khi mô tả trong phỏng vấn.

### HOW: Thiết kế tham chiếu cho chart, phiên và dữ liệu kiểm thử

- **Dashboard và chart.** Một view hoặc composable nhận dữ liệu theo cặp và khoảng thời gian. Adapter kiểm runtime trước khi trả kiểu TypeScript nội bộ. Chart component dựng instance amCharts khi host DOM đã mount, cập nhật series bằng dữ liệu chuẩn và hủy root khi rời view. Có thể dùng một biến cục bộ cho instance, hoặc `shallowRef` khi cần theo dõi việc thay instance. [Vue Lifecycle Hooks](https://vuejs.org/api/composition-api-lifecycle.html), [Vue shallowRef](https://vuejs.org/api/reactivity-advanced.html#shallowref)
- **Cổng và ứng dụng.** Xác định app quản lý phiên gì, thao tác nào chuyển sang cổng, khi nào cần xác thực lại và phản hồi nào đủ để báo thành công. Đặt quản lý mật khẩu và TOTP reset ở màn portal hoặc đường chuyển tiếp tương ứng với hợp đồng của cổng.
- **Trình duyệt và test data.** Playwright browser context tách cookie và Web Storage. Các test vẫn có thể cùng gọi một backend. Fixture cho việc sửa tổ chức cần ID và dữ liệu riêng để chạy song song an toàn. Xem bài 9.2 về locator và auto-waiting. [Playwright Isolation](https://playwright.dev/docs/browser-contexts)

### Khi nào dùng, khi nào không

- Giữ instance chart khi chỉ đổi dữ liệu của series. Tạo lại khi cấu hình chart có thay đổi cần thay toàn bộ cấu trúc, và gọi dispose với instance cũ trước khi tạo lại trên cùng host.
- Khóa theo cặp tiền phù hợp với cấu hình như series hiển thị theo từng cặp. Nếu cùng một cặp có nhiều dashboard riêng, thêm định danh dashboard khi thiết lập phải độc lập.
- Dùng E2E để kiểm luồng thành viên, gồm kết quả phía người dùng sau lưu. Dùng test nhỏ hơn cho hàm chuẩn hóa timestamp, kiểm dữ liệu band và chọn khóa cấu hình.

### Hiểu lầm thường gặp

- TypeScript chỉ kiểm ở thời điểm phát triển. Response mạng vẫn cần runtime validation trước khi đưa timestamp hoặc biên vào chart.
- Auto-waiting của Playwright kiểm điều kiện của thao tác, chẳng hạn nút có thể bấm. Kết quả lưu thành công cần assertion riêng trên UI hoặc trạng thái đã truy xuất.
- Cổng xác nhận yêu cầu logout và tất cả ứng dụng đã chấm dứt phiên là hai trạng thái cần phân biệt theo hợp đồng logout. Chi tiết giao thức xem bài 8.2.

## internals

### Thiết kế tham chiếu: Chu kỳ dữ liệu của dashboard

| Bước | Ranh giới | Điều cần kiểm |
|---|---|---|
| 1. Chọn cặp | View dùng ID cặp có chiều base/quote và khoảng thời gian | Tiêu đề, truy vấn và cấu hình đang nói cùng một cặp |
| 2. Nạp cấu hình | Đọc theo người dùng, dashboard và cặp nếu ba phạm vi đều cần độc lập | Quay lại cặp cũ lấy đúng cấu hình đã lưu |
| 3. Chuẩn hóa nguồn | Kiểm cặp, timestamp, đơn vị và các biên hữu hạn theo hợp đồng | `low <= high`, xử lý dữ liệu thiếu theo quy tắc đã định |
| 4. Đưa lên chart | Sắp tăng theo thời gian, cấp timestamp ms cho DateAxis và trường high/low cho series | Nhãn trục, tooltip và biên dùng đúng mốc |
| 5. Cập nhật hoặc dọn | Cập nhật data của series khi đổi dữ liệu, dispose root khi rời view | Mount lại trên host cũ có đúng một root |

amCharts 5 dùng trường số cho trục ngày. Với `LineSeries`, đặt `valueYField` và `openValueYField` khi tạo series để phần fill trải từ một biên tới biên còn lại. Cách lấy mẫu, xử lý khoảng trống và ý nghĩa của tooltip phụ thuộc vào contract. Chẳng hạn một ngày thiếu điểm có thể cần hiện khoảng đứt nếu nối qua ngày đó khiến người dùng tưởng đã có dự báo. Xem bài 7.4 về tối ưu dữ liệu chart. [amCharts 5 DateAxis](https://docs.amcharts.com/v5/charts/xy-chart/axes/date-axis/), [amCharts 5 Line series](https://www.amcharts.com/docs/v5/charts/xy-chart/series/line-series/)

**Thiết kế tham chiếu cho SSO và TOTP.** Giả sử cổng dùng OpenID Connect với phiên tại OpenID Provider và phiên riêng tại mỗi Relying Party. RP-initiated logout có đường yêu cầu logout tại provider. Nếu dùng Back-Channel Logout, provider gửi thông báo trực tiếp đến các RP có hỗ trợ. Sau khi xác nhận Logout Token hợp lệ, mỗi RP xóa trạng thái phiên đúng phạm vi. TOTP theo RFC 6238 dựa trên secret chia sẻ và bước thời gian, mặc định 30 giây. Reset là quy trình quản lý yếu tố xác thực. Một thiết kế có thể yêu cầu xác thực lại hoặc một phương án khôi phục đã duyệt, tạo enrollment chờ xác nhận, kích hoạt yếu tố mới khi kiểm mã đầu thành công và vô hiệu hóa yếu tố cũ lúc chuyển. Chính sách giữ hoặc kết thúc các phiên sau reset phụ thuộc hệ thống. [OpenID Connect RP-Initiated Logout](https://openid.net/specs/openid-connect-rpinitiated-1_0.html), [OpenID Connect Back-Channel Logout](https://openid.net/specs/openid-connect-backchannel-1_0.html), [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238.html)

### Mô hình đơn giản hóa và implementation thực tế

Browser, ứng dụng và cổng là các bên trong một thiết kế tham chiếu. Vue 3 và amCharts 5 là implementation với API được dẫn nguồn. OIDC logout và TOTP có tài liệu giao thức riêng. CV xác nhận phần frontend tích hợp, chưa cho biết giao thức, IdP, cách sinh forecast band, backend tài chính hoặc nơi lưu thiết lập của Smart Exchange. Các ví dụ dùng mốc và cặp tiền giả định. Chúng kiểm kiểu dữ liệu, ranh giới quyền sở hữu và trạng thái giao diện ở quy mô fixture.

## workflow

```seq
title: Thiết kế tham chiếu cho dashboard khi đổi cặp tiền
actors: Vue View | Settings API | Market API | amCharts
Vue View -> Settings API: Đọc cấu hình theo người dùng và cặp
Vue View -> Market API: Đọc dữ liệu theo cặp và khoảng thời gian
Settings API --> Vue View: Trả cấu hình của cặp được yêu cầu
Market API --> Vue View: Trả thời điểm và hai biên dự báo
note: Vue View kiểm dữ liệu thuộc lựa chọn hiện tại rồi chuẩn hóa
Vue View -> amCharts: Cập nhật series và tùy chọn hiển thị
amCharts --> Vue View: Vẽ dải và chú giải
```

Đọc hai request đầu như các nhánh có thể hoàn tất theo thứ tự khác nhau. View gắn dữ liệu với cặp và khoảng thời gian của request. Nếu người dùng đổi A → B → A, hai request cho A có thể cùng khóa, nên view còn kiểm lượt tải hiện hành để response cũ không ghi đè lượt mới. Header, chart và thiết lập chỉ nên mô tả cùng một lựa chọn đã được nạp.

## code

### Ví dụ 1: Chuyển dữ liệu vào chart theo thứ tự X tăng dần

Fixture kiểm các điểm dự báo của tháng 1/2024 theo contract millisecond. UI có thể dùng danh sách điểm bị loại để báo dữ liệu chưa hoàn chỉnh, chẳng hạn khi biên trên nhỏ hơn biên dưới.

```js run
const payload = [
  { atMs: 1704153600000, low: 140, high: 146 },
  { atMs: 1704067200000, low: 138, high: 145 },
  { atMs: 1704240000000, low: 149, high: 142 },
];
const start = Date.UTC(2024, 0, 1);
const end = Date.UTC(2024, 1, 1);
const valid = (row) => Number.isSafeInteger(row.atMs) && start <= row.atMs && row.atMs < end &&
  Number.isFinite(row.low) && Number.isFinite(row.high) && row.low <= row.high;

const points = payload.filter(valid).sort((a, b) => a.atMs - b.atMs);
const rejected = payload.filter((row) => !valid(row));
console.log(points.map((row) => new Date(row.atMs).toISOString().slice(0, 10)).join(" "));
console.log("rejected:", rejected.length);
```
```output
2024-01-01 2024-01-02
rejected: 1
```

Giữ các điểm trong khoảng yêu cầu có hai biên hợp lệ, rồi sắp theo thời gian. Giới hạn ngày cũng bắt được giá trị tính bằng giây vô tình đưa vào trường millisecond. Ứng dụng cần chính sách riêng khi cùng timestamp có nhiều revision hoặc khi thiếu dữ liệu một ngày.

**Lỗi thường gặp** Đổi chỗ `low` và `high` khi thấy dữ liệu đảo mà không biết lỗi nằm ở adapter hay upstream.

**Ứng dụng production** Trả lỗi theo timestamp và cặp để tái hiện. Giữ tên đơn vị ở type nội bộ, đồng thời validate input ở runtime.

### Ví dụ 2: Gắn và hủy chart trong component Vue 3

Dùng block này làm `App.vue` trong app Vue 3 đã cài `@amcharts/amcharts5`. Đây là fixture tĩnh. Chart hiện dải giữa hai biên tại hai ngày. Khi unmount component, root được dispose.

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import * as am5 from "@amcharts/amcharts5";
import * as am5xy from "@amcharts/amcharts5/xy";

const host = ref<HTMLDivElement | null>(null);
let root: am5.Root | undefined;

onMounted(() => {
  if (!host.value) return;
  const chartRoot = am5.Root.new(host.value);
  root = chartRoot;
  const chart = chartRoot.container.children.push(am5xy.XYChart.new(chartRoot, {}));
  const xAxis = chart.xAxes.push(am5xy.DateAxis.new(chartRoot, {
    baseInterval: { timeUnit: "day", count: 1 },
    renderer: am5xy.AxisRendererX.new(chartRoot, {}),
  }));
  const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(chartRoot, {
    renderer: am5xy.AxisRendererY.new(chartRoot, {}),
  }));
  const band = chart.series.push(am5xy.LineSeries.new(chartRoot, {
    xAxis, yAxis, valueXField: "atMs", valueYField: "high", openValueYField: "low",
  }));
  band.fills.template.setAll({ visible: true, fillOpacity: 0.3 });
  band.data.setAll([
    { atMs: Date.UTC(2024, 0, 1), low: 138, high: 145 },
    { atMs: Date.UTC(2024, 0, 2), low: 140, high: 146 },
  ]);
});

onUnmounted(() => root?.dispose());
</script>

<template>
  <div ref="host" style="width: 100%; height: 300px" />
</template>
```

Mount tạo host DOM, root sở hữu chart và series, series nhận dữ liệu hai biên. Biến `root` giữ tham chiếu của instance, không cần tham gia render. Khi thêm dữ liệu động, giữ tham chiếu tới series và gọi `series.data.setAll` sau khi dữ liệu đã qua parser. Axis labels ở ví dụ dùng định dạng mặc định của chart. [amCharts 5 Root element](https://docs.amcharts.com/v5/getting-started/root-element/)

**Lỗi thường gặp** Tạo lại root trong mỗi lần nhận dữ liệu. Điều đó làm mất tương tác hiện có và cần dọn root cũ trước khi dùng lại host.

**Ứng dụng production** Để adapter quản lý chart lifecycle, còn view quản lý cặp, thông báo lỗi và hành vi tải dữ liệu.

### Ví dụ 3: Playwright chờ thông báo lưu thành công

Chạy block trong file `member-organization.spec.ts` của một project đã cài `@playwright/test` và browser. Đây là fixture độc lập có thay đổi UI bất đồng bộ để thử cách assertion chờ trạng thái sau khi bấm. Khi chạy đúng, test pass.

```ts
import { test, expect } from "@playwright/test";

test("shows the saved organization name", async ({ page }) => {
  await page.setContent(`
    <label>Organization name <input value="Sample A"></label>
    <button type="button">Save</button>
    <p role="status">Ready</p>
    <script>
      document.querySelector("button").onclick = () => {
        const value = document.querySelector("input").value;
        setTimeout(() => {
          document.querySelector("[role=status]").textContent = "Saved: " + value;
        }, 50);
      };
    </script>
  `);

  await page.getByRole("textbox", { name: "Organization name" }).fill("Sample B");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved: Sample B");
});
```

Fixture giữ tên lúc bấm rồi đổi nội dung thông báo sau 50 ms. Test xác nhận banner hiển thị đúng tên trong fixture; bước này không có request lưu. `click` chờ nút sẵn sàng, `toHaveText` thử lại assertion cho đến khi trạng thái đúng hoặc hết timeout. Trong E2E thật, thêm đọc lại bản ghi sau reload nếu cần xác nhận persistence. [Playwright Auto-waiting and Assertions](https://playwright.dev/docs/actionability)

**Lỗi thường gặp** Xong `click` rồi đọc text đúng một lần. Browser có thể đã gửi yêu cầu nhưng UI chưa nhận xong kết quả.

**Ứng dụng production** Tạo bản ghi tổ chức riêng cho mỗi test. Dùng vai trò và accessible name trong locator khi chúng diễn tả đúng thao tác của người dùng.

## comparison

| Lựa chọn trong thiết kế tham chiếu | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Cập nhật dữ liệu vào series hiện có | Giữ instance và giảm phần khởi tạo | Phải xác định trạng thái zoom có cần reset theo cặp | Thay dữ liệu với cùng cấu trúc trục và series |
| Dựng lại chart khi đổi cấu trúc | Cấu hình mới bắt đầu nhất quán | Cần dispose đúng lúc, có thể mất zoom và tooltip | Đổi loại chart hoặc cấu trúc trục |
| Lưu cấu hình trên trình duyệt theo user và cặp | Đọc nhanh, phù hợp tùy chọn cục bộ | Khó đồng bộ giữa thiết bị, cần version hóa format | Tùy chọn hiển thị chỉ cần trên trình duyệt hiện tại |
| Lưu cấu hình qua API theo user và cặp | Khôi phục trên nhiều thiết bị | Thêm request, chính sách xử lý xung đột và lỗi lưu | Tùy chọn cần theo tài khoản |
| Thông báo logout qua browser | Dùng đường tương tác sẵn của người dùng | Phụ thuộc vào điều kiện browser và cách tích hợp từng RP | Cổng và các RP hỗ trợ cơ chế front-channel tương ứng |
| Thông báo logout trực tiếp tới RP | Có thể xóa phiên khi RP không mở tab | Hai phía phải hỗ trợ giao thức và vận hành endpoint | Kiến trúc có back-channel logout được các bên hỗ trợ |

## questions

### Q: Smart Exchange giải quyết bài toán gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: frontend-architecture, vue3 | project: smart-exchange

**Ngắn:** Smart Exchange là SaaS quản lý rủi ro ngoại hối cho công ty và ngân hàng Nhật Bản. Tôi làm frontend và review. Tôi thiết lập cấu trúc frontend ban đầu rồi phát triển các phần như dashboard, tích hợp SSO và test quản lý tổ chức thành viên.

**Sâu:** Team có 4 frontend, 5 backend và 2 QC. Lấy một ví dụ dashboard để nói người dùng chọn cặp, thấy dải dự báo và có thiết lập được nhớ theo cặp. **Bẫy follow-up.** Nếu interviewer hỏi kỹ thuật phòng hộ hay tính biên forecast, nói phần dữ liệu bạn đưa lên UI và phạm vi hiểu biết nghiệp vụ có thể xác nhận [điền chi tiết thực tế].

### Q: Vì sao dùng Vue 3 với TypeScript?
> type: fundamental | difficulty: middle | priority: P0 | skills: vue3, typescript | project: smart-exchange

**Ngắn:** Tôi đã dùng Vue 3 và TypeScript ở Smart Exchange. Khi giải thích một thiết kế như vậy, tôi sẽ dùng Vue để tổ chức view và logic phản ứng theo cặp tiền, còn TypeScript làm rõ kiểu dữ liệu mà API adapter, cấu hình và chart trao đổi.

**Sâu:** Trong thiết kế tham chiếu, composable điều phối dữ liệu và chart component nhận mảng điểm đã chuẩn hóa. TypeScript giúp buộc consumer dùng đúng trường như `atMs`, nhưng parser runtime cần kiểm response. **Bẫy follow-up.** Lý do thực tế của quyết định Vue và TypeScript còn tùy ràng buộc lúc đó. Chuẩn bị điều bạn trực tiếp đề xuất [điền chi tiết thực tế].

### Q: SSO hoạt động thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: sso | project: smart-exchange

**Ngắn:** Khi app cần xác thực, nó chuyển người dùng sang cổng đăng nhập. Nếu phiên ở cổng còn hiệu lực và chính sách cho phép, người dùng có thể quay về app mà không nhập lại mật khẩu. Ở Smart Exchange, tôi làm phần tích hợp cổng trên frontend.

**Sâu:** Trong thiết kế tham chiếu OIDC, cổng xác thực người dùng, app nhận thông tin định danh theo giao thức rồi quản lý phiên của app. Việc app nào dùng được còn phụ thuộc quyền và phiên của app đó. **Bẫy follow-up.** Nếu được hỏi dùng OIDC, SAML hay nhà cung cấp nào, trả lời theo contract thật mà bạn đã làm việc cùng [điền chi tiết thực tế].

### Q: TOTP khác HOTP thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: totp, sso | project: smart-exchange

**Ngắn:** HOTP dùng bộ đếm sự kiện. TOTP dùng cùng phép tính HOTP với bộ đếm suy ra từ thời gian, nên thiết bị và hệ xác minh phải đồng thuận về bước thời gian. Hai cách đều dùng secret chia sẻ với phía xác minh.

**Sâu:** RFC 6238 dùng thời gian để suy ra bộ đếm cho HOTP. Phía xác minh chọn cửa sổ chấp nhận phù hợp với độ lệch thời gian và chính sách bảo mật, đồng thời từ chối dùng lại OTP đã xác minh thành công. **Bẫy follow-up.** Sang bước thời gian mới, bộ đếm đổi và thiết bị tính lại mã. Reset là thay hoặc ghi danh lại yếu tố theo luồng quản lý tài khoản.

### Q: Playwright dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: playwright | project: smart-exchange

**Ngắn:** Playwright giúp tôi chạy thao tác trên browser như người dùng thật. Ở Smart Exchange, tôi viết E2E cho quản lý tổ chức thành viên. Với một test lưu, tôi sẽ bấm qua UI và kiểm kết quả người dùng thực sự thấy.

**Sâu:** Locator tìm phần tử và action chờ điều kiện tương tác phù hợp. Assertion web-first thử lại điều kiện kết quả. **Bẫy follow-up.** Browser context mới giúp tách cookie hoặc local storage, nhưng test vẫn có thể đụng cùng bản ghi trên server. Chuẩn bị fixture và cleanup phù hợp.

### Q: Bạn vẽ forecast band bằng amCharts 5 như thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: amcharts5, chart-settings | project: smart-exchange

**Ngắn:** Trong thiết kế tham chiếu, mỗi điểm có thời gian, biên trên và biên dưới. Tôi đưa thời gian vào DateAxis rồi dùng hai trường Y của series để tô phần giữa hai biên. Tooltip hiển thị cặp, mốc thời gian và giá trị theo cùng đơn vị.

**Sâu:** Với amCharts 5, tạo `LineSeries` cùng `valueYField` và `openValueYField`, bật fill, cấp dữ liệu có trật tự thời gian. Tách forecast khỏi dữ liệu quan sát bằng nhãn và cách trình bày. **Bẫy follow-up.** Khi nguồn thiếu một mốc, xác nhận có được nối qua khoảng trống theo yêu cầu nghiệp vụ hay không. Nếu interviewer hỏi ý nghĩa thống kê của dải, hãy yêu cầu định nghĩa biên của chính nguồn dự báo.

### Q: Bạn lưu thiết lập riêng cho mỗi cặp tiền thế nào?
> type: practical | difficulty: middle | priority: P0 | skills: chart-settings, frontend-architecture | project: smart-exchange

**Ngắn:** Tôi đã làm phần lưu cấu hình theo cặp ở Smart Exchange. Trong thiết kế tham chiếu, tôi sẽ dùng ID cặp theo đúng chiều, rồi thêm user và dashboard nếu các phạm vi đó cần độc lập. Quay lại cặp cũ thì đọc đúng cấu hình của cặp đó.

**Sâu:** Định nghĩa schema cấu hình có version và mặc định khi chưa có dữ liệu. Khi đọc hoặc ghi bất đồng bộ, gắn thao tác với khóa lấy lúc bắt đầu. **Bẫy follow-up.** Nếu user đổi cặp khi request cũ đang về, response phải đi vào cache của khóa cũ hoặc bị bỏ, tùy thiết kế, để chart hiện tại không bị đổi cấu hình. Nếu hai lượt đọc có cùng khóa, dùng thứ tự lượt tải hoặc version dữ liệu để tránh ghi đè bằng response cũ.

### Q: Coordinated logout có một ứng dụng báo timeout thì UI nói gì?
> type: production | difficulty: middle | priority: P0 | skills: sso | project: smart-exchange

**Ngắn:** Tôi sẽ phân biệt ứng dụng hiện tại đã kết thúc phiên với trạng thái ở các ứng dụng khác. Nếu hệ thống chưa xác nhận được toàn bộ, UI chỉ nên nói điều đã biết và hướng dẫn xử lý phần chưa xác nhận theo contract của cổng.

**Sâu:** Trong thiết kế tham chiếu, local logout có thể hoàn tất trước. Trạng thái logout ở cổng và các RP cần lấy từ cơ chế mà hệ thống thực sự cung cấp. Mô hình có kết quả theo app dùng được khi cổng có thông tin đó. **Bẫy follow-up.** Nếu callback chỉ báo người dùng đã quay lại app, xem đặc tả và contract trước khi diễn giải callback đó thành trạng thái của các phiên khác.

### Q: Người dùng mất điện thoại, bạn tích hợp luồng reset TOTP ra sao?
> type: practical | difficulty: middle | priority: P0 | skills: totp, sso | project: smart-exchange

**Ngắn:** Tôi sẽ theo luồng khôi phục đã được đội xác thực phê duyệt. UI cần phân biệt chờ xác minh danh tính, đang đăng ký thiết bị mới và đã hoàn tất. Tôi hiển thị thành công khi dịch vụ xác nhận yếu tố mới được kích hoạt.

**Sâu:** Thiết kế tham chiếu có bước xác minh khôi phục tại cổng, sau đó người dùng enroll yếu tố mới và trình mã đầu tiên để xác nhận. Việc vô hiệu hóa yếu tố cũ và xử lý các phiên thuộc phía xác thực. **Bẫy follow-up.** Nếu dịch vụ đổi mật khẩu và reset TOTP cho kết quả khác nhau, mỗi luồng cần phản hồi xác nhận riêng. CV ghi phần tích hợp portal, còn chính sách cụ thể cần xác nhận.

### Q: Vì sao test sửa tổ chức thành viên pass khi chạy riêng nhưng fail khi chạy song song?
> type: production | difficulty: middle | priority: P0 | skills: playwright | project: smart-exchange

**Ngắn:** Tôi sẽ kiểm hai test có đang sửa chung một tổ chức hay không. Mỗi browser context có cookie riêng, nhưng hai test vẫn có thể ghi cùng một ID trên backend. Tôi sẽ tạo dữ liệu riêng và dùng assertion chờ kết quả sau lưu.

**Sâu:** So trace và log theo ID bản ghi. Nếu test B đổi tên sau khi test A lưu, lỗi sẽ lộ khi A đọc lại dù A không có vấn đề ở thao tác bấm. **Bẫy follow-up.** Nếu hai test sửa những bản ghi riêng mà vẫn fail, kiểm dữ liệu global dùng trong tìm kiếm, thứ tự kết quả và điều kiện cleanup.

**Khung STAR cho E2E quản lý tổ chức thành viên.** **S** Tác vụ hoặc quy tắc quản lý tổ chức cần bảo vệ [điền chi tiết thực tế]. **T** Tôi viết test E2E Playwright cho luồng này. **A** Dữ liệu setup, thao tác browser và assertion tôi thực sự viết [điền chi tiết thực tế]. **R** Hành vi test đã xác nhận [điền chi tiết thực tế].

### Q: Bạn kể quyết định frontend ban đầu ở Smart Exchange theo STAR thế nào?
> type: follow-up | difficulty: middle | priority: P0 | skills: frontend-architecture, vue3 | project: smart-exchange

**Ngắn:** Tôi sẽ chọn một quyết định trong cấu trúc frontend ban đầu mà tôi trực tiếp tham gia. Tôi muốn nói rõ vấn đề lúc đó, lựa chọn của tôi và một kết quả có thể kiểm bằng cách dùng hoặc bảo trì một feature cụ thể.

**Sâu:** **S** Yêu cầu và ràng buộc frontend ban đầu [điền chi tiết thực tế]. **T** Phạm vi tôi phụ trách trong cấu trúc hoặc quyết định thư viện [điền chi tiết thực tế]. **A** So các lựa chọn thực sự cân nhắc và nêu cách triển khai [điền chi tiết thực tế]. **R** Hành vi hoặc kết quả có thể xác nhận [điền chi tiết thực tế]. **Bẫy follow-up.** Khi interviewer chuyển sang kiến trúc backend hoặc giao thức phía cổng, hãy nêu phần bạn biết từ integration và xin nói tiếp bằng thiết kế tham chiếu nếu họ muốn.

## cases

### Case: Trục thời gian đưa dự báo tháng 1/2024 về năm 1970
> group: rendering | tech: amcharts5, typescript | priority: P0 | project: smart-exchange

#### Scenario
Case minh họa: Một API trả Unix time dạng giây, còn chart adapter cung cấp timestamp millisecond cho trục ngày.

#### Symptom
Tooltip hiển thị một ngày của năm 1970 dù bản ghi là đầu năm 2024.

#### Root Cause
Adapter chép trực tiếp số giây vào trường mong đợi millisecond. Kiểu TypeScript `number` chấp nhận cả hai đơn vị.

#### Reproduction
Chạy hai block với `1704067200` giây và in ngày UTC. Bản sau phải ra `2024-01-01`.

#### Debugging
So payload API với dữ liệu sau adapter. Dùng UTC để cô lập lỗi đơn vị khỏi khác biệt timezone.

#### Tools
Node.js cho adapter, Network panel để kiểm payload, tooltip hoặc dữ liệu series để kiểm điểm sau khi ánh xạ.

#### Solution
Đổi giây sang millisecond tại adapter. Truyền giá trị đã đổi tới series.

#### Code Before
```js run
const apiPoint = { atSeconds: 1704067200, low: 138, high: 145 };
const point = { atMs: apiPoint.atSeconds, low: apiPoint.low, high: apiPoint.high };
console.log(new Date(point.atMs).toISOString().slice(0, 10));
```
```output
1970-01-20
```

#### Code After
```js run
const apiPoint = { atSeconds: 1704067200, low: 138, high: 145 };
const point = { atMs: apiPoint.atSeconds * 1000, low: apiPoint.low, high: apiPoint.high };
console.log(new Date(point.atMs).toISOString().slice(0, 10));
```
```output
2024-01-01
```

#### Trade-off
Một adapter duy nhất làm phép đổi dễ test. Dịch vụ cần khai báo rõ đơn vị. Suy luận đơn vị bằng số chữ số khó bảo trì khi dữ liệu lịch sử hoặc fixture khác phạm vi.

#### Prevention
Kiểm mốc UTC đã biết, giá trị bất hợp lệ và giới hạn khoảng ngày theo contract của dashboard.

#### Interview Answer
Tôi sẽ kiểm số timestamp ở API và điểm đưa vào series. Trong ví dụ này API trả giây, trục đọc millisecond nên ngày rơi về 1970. Tôi chuẩn hóa tại adapter rồi kiểm một mốc UTC đã biết.

### Case: Cặp tiền đảo chiều vô tình dùng chung cấu hình
> group: state | tech: chart-settings, vue3 | priority: P0 | project: smart-exchange

#### Scenario
Case minh họa: Dashboard hỗ trợ cả `USD/JPY` và `JPY/USD`. Hai cặp cần ghi nhớ khoảng thời gian độc lập.

#### Symptom
Lưu “1 day” cho `JPY/USD` ghi đè “1 month” đã lưu cho `USD/JPY`.

#### Root Cause
Hàm khóa sắp xếp tên hai đồng tiền trước khi nối. Chiều base/quote bị mất.

#### Reproduction
Lưu cấu hình cho hai chiều rồi đọc theo cả hai khóa. Bản đúng trả hai khoảng khác nhau.

#### Debugging
In ID cặp và khóa phát sinh ở cả hai đường đọc/ghi, trước và sau khi lưu.

#### Tools
Node.js với map fixture. Trong browser có thể xem payload API hoặc khóa Web Storage tùy nơi lưu.

#### Solution
Giữ thứ tự base rồi quote trong khóa. Trong sản phẩm ưu tiên ID cặp chuẩn từ nguồn dữ liệu nếu đã có.

#### Code Before
```js run
const settings = new Map();
const key = (base, quote) => [base, quote].sort().join("/");
settings.set(key("USD", "JPY"), "1 month");
settings.set(key("JPY", "USD"), "1 day");
console.log(settings.get(key("USD", "JPY")), settings.get(key("JPY", "USD")));
```
```output
1 day 1 day
```

#### Code After
```js run
const settings = new Map();
const key = (base, quote) => [base, quote].join("/");
settings.set(key("USD", "JPY"), "1 month");
settings.set(key("JPY", "USD"), "1 day");
console.log(settings.get(key("USD", "JPY")), settings.get(key("JPY", "USD")));
```
```output
1 month 1 day
```

#### Trade-off
Khóa theo chiều bảo toàn cấu hình độc lập. Nếu cần đổi cấu trúc khóa đã lưu, lập cách đọc dữ liệu cũ. Một giá trị từng ghi đè cho hai chiều cần quy tắc nghiệp vụ khi phục hồi.

#### Prevention
Dùng test có hai chiều trong cùng phiên và tải lại. Xác nhận cả tiêu đề, khóa lưu và dữ liệu chart cùng một cặp.

#### Interview Answer
Tôi sẽ kiểm khóa sinh ra cho hai chiều. Khi sắp xếp hai đồng tiền, hai cặp tạo cùng một khóa. Tôi giữ thứ tự base và quote rồi thử lưu hai khoảng khác nhau.

### Case: Dashboard báo đăng xuất toàn bộ khi cổng vẫn đang xử lý
> group: auth | tech: sso, vue3 | priority: P0 | project: smart-exchange

#### Scenario
Case minh họa: Một contract giả định báo phiên cục bộ đã kết thúc và cổng đang xử lý coordinated logout.

#### Symptom
UI hiện “Signed out everywhere” dù trạng thái phối hợp vẫn là `pending`.

#### Root Cause
View lấy cờ thành công ở app hiện tại như kết quả chung của toàn bộ quy trình.

#### Reproduction
Chạy từng block với ba kịch bản trả từ service giả: cục bộ chưa xong, cục bộ xong nhưng cổng đang xử lý và xác nhận toàn bộ hoàn tất.

#### Debugging
So message hiển thị với từng trạng thái trong hợp đồng của cổng. Xác định ai chịu trách nhiệm cung cấp trạng thái hoàn tất.

#### Tools
Node.js cho logic hiển thị và stub phản hồi trong test frontend. Khi cần log để đối chiếu, dùng mã thao tác và trạng thái do cổng báo.

#### Solution
Chỉ báo hoàn tất toàn bộ khi cả local status và trạng thái phối hợp đã được xác nhận.

#### Code Before
```js run
function message(status) {
  if (!status.localDone) return "Signing out";
  return "Signed out everywhere";
}

for (const status of [
  { localDone: false, coordination: "pending" },
  { localDone: true, coordination: "pending" },
  { localDone: true, coordination: "complete" },
]) console.log(message(status));
```
```output
Signing out
Signed out everywhere
Signed out everywhere
```

#### Code After
```js run
function message(status) {
  if (!status.localDone) return "Signing out";
  if (status.coordination === "complete") return "Signed out everywhere";
  return "Signed out here. Checking other apps.";
}

for (const status of [
  { localDone: false, coordination: "pending" },
  { localDone: true, coordination: "pending" },
  { localDone: true, coordination: "complete" },
]) console.log(message(status));
```
```output
Signing out
Signed out here. Checking other apps.
Signed out everywhere
```

#### Trade-off
UI diễn đạt chính xác hơn nhưng cần trạng thái mà backend thực sự cung cấp. Nếu cổng chỉ báo cục bộ, thông báo chỉ nên xác nhận phần cục bộ. Thiết kế thật cần thêm xử lý timeout hoặc thất bại theo contract.

#### Prevention
Kiểm màn hình với phản hồi thành công toàn bộ và phản hồi đang xử lý. Kiểm thêm luồng lỗi nếu contract có trạng thái tương ứng.

#### Interview Answer
Tôi sẽ đọc trạng thái mà cổng trả về trước khi chọn thông báo. Nếu chỉ xác nhận app này đã logout, tôi sẽ báo đúng phạm vi đó. Khi cổng xác nhận phần phối hợp xong, UI mới hiển thị kết quả toàn bộ.

### Case: Hai Playwright worker giẫm lên tên tổ chức của nhau
> group: testing | tech: playwright | priority: P0 | project: smart-exchange

#### Scenario
Case minh họa: Hai test sửa tên tổ chức qua browser context khác nhau. Fixture cấp cùng ID tổ chức cho cả hai.

#### Symptom
Sau khi test B lưu, test A đọc lại thấy tên do B đặt. Chạy A độc lập thì pass.

#### Root Cause
Context chỉ cô lập trạng thái browser. Cả hai test vẫn cập nhật một bản ghi trong cùng backend test.

#### Reproduction
Chạy fixture Node theo thứ tự A lưu, B lưu, A đọc. Lịch này mô phỏng một thứ tự xảy ra khi hai worker chạy song song.

#### Debugging
So ID tương ứng trong request lưu và request đọc lại của hai test. Xác nhận lỗi do cùng bản ghi trước khi tăng timeout.

#### Tools
Node.js để cố định thứ tự. Playwright Trace Viewer để đối chiếu thao tác và request. Dùng log ID của fixture kiểm thử khi truy dấu.

#### Solution
Cấp bản ghi riêng cho mỗi test. Trong fixture nhỏ, mỗi test có ID khác theo tên.

#### Code Before
```js run
const organizations = new Map();
const fixtureId = () => "shared-org";
const idA = fixtureId("test-a");
const idB = fixtureId("test-b");

organizations.set(idA, "Finance A");
organizations.set(idB, "Finance B");
console.log(organizations.get(idA) === "Finance A", organizations.get(idB));
```
```output
false Finance B
```

#### Code After
```js run
const organizations = new Map();
const fixtureId = (testId) => testId + "-org";
const idA = fixtureId("test-a");
const idB = fixtureId("test-b");

organizations.set(idA, "Finance A");
organizations.set(idB, "Finance B");
console.log(organizations.get(idA) === "Finance A", organizations.get(idB));
```
```output
true Finance B
```

#### Trade-off
Tạo dữ liệu riêng tăng chi phí chuẩn bị và dọn. Test chạy đồng thời qua nhiều job cần ID riêng giữa cả các lượt chạy hoặc backend test tách biệt.

#### Prevention
Chạy các kịch bản ghi với ít nhất hai worker và kiểm lại sau reload. Cleanup theo ID bản ghi của chính fixture.

#### Interview Answer
Tôi sẽ so ID tổ chức trong trace của hai worker. Hai cookie riêng vẫn có thể gọi API sửa cùng một ID. Tôi cấp dữ liệu riêng rồi kiểm cả trạng thái sau lưu lẫn kết quả sau reload.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Vue 3 | Technical Skills + Experience | Smart Exchange | Phát triển frontend Vue 3. | Có minh chứng dự án | Kể ranh giới giữa view dashboard và logic dữ liệu mình đã làm. |
| TypeScript | Technical Skills + Experience | Smart Exchange | Phát triển frontend bằng Vue 3 và TypeScript. | Có minh chứng dự án | Nêu một contract hoặc kiểu dữ liệu đã dùng nếu nhớ chính xác. |
| amCharts 5 | Technical Skills + Experience | Smart Exchange | Xây dashboard amCharts có forecast bands và thiết lập theo cặp. | Có minh chứng dự án | Giải thích data flow và tương tác của người dùng. |
| SSO, Password Management, Coordinated Logout | Experience | Smart Exchange | Tích hợp cổng SSO, gồm quản lý mật khẩu và coordinated logout. | Có minh chứng dự án | Mô tả từ thao tác ở app đến phản hồi cổng mà UI cần xử lý. |
| TOTP Reset | Experience | Smart Exchange | Tích hợp TOTP reset qua cổng. | Có minh chứng dự án | Trình bày phần frontend, dùng RFC như kiến thức bổ trợ phỏng vấn. |
| Playwright | Technical Skills + Experience | Smart Exchange | Viết E2E quản lý tổ chức thành viên. | Có minh chứng dự án | Nêu một test thật, dữ liệu setup và assertion. |
| Frontend Architecture | Technical Skills + Experience | Smart Exchange | Đề xuất và triển khai cấu trúc frontend, gồm quyết định kỹ thuật và thư viện. | Có minh chứng dự án | Kể một quyết định đã tham gia với trade-off thật. |
| Forecast bands, saved settings per currency pair | Experience | Smart Exchange | Dashboard AI-vote forecast bands và cấu hình lưu theo cặp tiền. | Có minh chứng dự án | Chuẩn bị định nghĩa band, thao tác cấu hình và cách quan sát kết quả. |

## english

### EN: What is your role on Smart Exchange?

**VI:** Vai trò của bạn ở Smart Exchange là gì?

**Answer:** I work as a frontend developer and reviewer. I set up the initial frontend structure and worked on dashboards, SSO integration, and end-to-end tests.

**Answer VI:** Tôi là frontend developer và reviewer. Tôi thiết lập cấu trúc frontend ban đầu và làm dashboard, tích hợp SSO và test end to end.

**Vocabulary:** initial /ɪˈnɪʃəl/ ban đầu, structure /ˈstrʌktʃɚ/ cấu trúc

**Grammar:** Dùng hiện tại đơn với `I work` để nói vai trò hiện tại và quá khứ đơn với `I set up` để kể việc đã làm.

### EN: How would you draw a forecast band on a chart?

**VI:** Bạn sẽ vẽ dải dự báo trên biểu đồ thế nào?

**Answer:** I would use a lower value and an upper value for each time point. The chart would fill the area between the two values over time.

**Answer VI:** Tôi sẽ dùng biên dưới và biên trên cho mỗi mốc thời gian. Biểu đồ sẽ tô vùng giữa hai biên theo thời gian.

**Vocabulary:** lower /ˈloʊɚ/ thấp hơn, upper /ˈʌpɚ/ phía trên

**Grammar:** `Between` trong `between the two values` chỉ vị trí nằm giữa hai biên.

### EN: Why would you save chart settings for each currency pair?

**VI:** Vì sao bạn lưu thiết lập chart cho từng cặp tiền?

**Answer:** Users may want a different view for each pair. When they return to a pair, the dashboard can load the settings for that pair.

**Answer VI:** Người dùng có thể muốn chế độ xem khác nhau cho mỗi cặp. Khi quay lại một cặp, dashboard có thể nạp đúng cấu hình của cặp đó.

**Vocabulary:** currency /ˈkɝənsi/ tiền tệ, setting /ˈsɛtɪŋ/ thiết lập

**Grammar:** `May + động từ nguyên mẫu` diễn tả một khả năng.

### EN: What did you integrate with the sign-on portal?

**VI:** Bạn đã tích hợp những phần nào với cổng đăng nhập?

**Answer:** I integrated the single sign-on portal. My work included password management, coordinated logout, and TOTP reset.

**Answer VI:** Tôi tích hợp cổng đăng nhập một lần. Công việc gồm quản lý mật khẩu, đăng xuất phối hợp và reset TOTP.

**Vocabulary:** password /ˈpæsˌwɝd/ mật khẩu, logout /ˈlɔɡˌaʊt/ đăng xuất

**Grammar:** `Included + danh sách` dùng để nêu các phần việc trong quá khứ.

### EN: When would you show a successful TOTP reset?

**VI:** Khi nào bạn sẽ hiển thị reset TOTP thành công?

**Answer:** I would show success after the service confirms the new factor is active. Before that, I would show the current step.

**Answer VI:** Tôi sẽ báo thành công sau khi dịch vụ xác nhận yếu tố mới đã được kích hoạt. Trước đó, tôi sẽ hiện bước hiện tại.

**Vocabulary:** confirm /kənˈfɝm/ xác nhận, factor /ˈfæktɚ/ yếu tố

**Grammar:** `After + mệnh đề` đặt điều kiện thời điểm cho thông báo thành công.

### EN: How would you test an organization update in Playwright?

**VI:** Bạn sẽ test việc cập nhật tổ chức bằng Playwright thế nào?

**Answer:** I would give the test its own organization. Then I would edit it in the browser and check that the new value is still there after a reload.

**Answer VI:** Tôi sẽ cấp cho test một tổ chức riêng. Sau đó tôi sửa trên trình duyệt và kiểm giá trị mới vẫn còn sau khi tải lại.

**Vocabulary:** organization /ˌɔrɡənəˈzeɪʃən/ tổ chức, reload /ˌriˈloʊd/ tải lại

**Grammar:** `Its own + danh từ` nhấn mạnh dữ liệu của riêng test đó.

### EN: What would you check if a chart showed dates from 1970?

**VI:** Bạn sẽ kiểm gì nếu chart hiện ngày của năm 1970?

**Answer:** I would check the time unit in the API response. If the API sends seconds and the chart expects milliseconds, I would convert the value in the adapter.

**Answer VI:** Tôi sẽ kiểm đơn vị thời gian trong response API. Nếu API gửi giây còn chart mong đợi millisecond, tôi sẽ đổi giá trị ở adapter.

**Vocabulary:** unit /ˈjunɪt/ đơn vị, millisecond /ˈmɪləˌsɛkənd/ mili giây

**Grammar:** Trong giả định nêu cách xử lý, `I would check` giới thiệu hành động. Mệnh đề `If the API sends ...` chỉ điều kiện cụ thể cần xác minh.

## quick-review

### Key concepts

- Smart Exchange là SaaS quản lý rủi ro ngoại hối. Phần việc có căn cứ là cấu trúc frontend, dashboard, portal SSO và Playwright E2E quản lý tổ chức thành viên.
- Mỗi cặp tiền có chiều base/quote. Forecast band có hai biên theo thời gian. Nêu ý nghĩa xác suất chỉ khi nguồn xác nhận.

### Mechanisms

- Vue mount host trước khi tạo amCharts root. Adapter chuẩn hóa timestamp và biên. Dispose khi component rời vòng đời.
- Phân biệt phiên app và phiên cổng. Đọc trạng thái của cả luồng trước khi báo coordinated logout hoặc TOTP reset đã hoàn tất.

### Common mistakes

- Đưa Unix seconds vào DateAxis nhận millisecond, sắp xếp hai đồng tiền khi tạo khóa theo cặp.
- Cho rằng Playwright click xong đồng nghĩa dữ liệu đã lưu, hoặc context riêng sẽ tự tạo dữ liệu server riêng.

### Production solutions

- Kiểm đổi cặp hai chiều, giữ đúng nhãn, biên và cấu hình. Kiểm lần mount lại để xác nhận chart được dọn.
- Làm fixture E2E theo test và kiểm cả trạng thái sau reload. Tách mô tả giao thức tham chiếu khỏi contract SSO thực tế khi trình bày.

### Interview keywords

- Currency pair, forecast band, DateAxis, Vue lifecycle, coordinated logout, TOTP enrollment, web-first assertion.

### Câu hỏi đào sâu

- Nếu người dùng tải lại dashboard đúng lúc vừa đổi cặp và lưu cấu hình, điều kiện nào để hai lần ghi không giẫm nhau?
- Chuẩn bị các dữ kiện thật:
  - Một quyết định Vue 3/TypeScript hoặc cấu trúc frontend ban đầu mà bạn trực tiếp đề xuất [điền chi tiết thực tế].
  - Đơn vị dữ liệu, cách diễn giải AI-vote forecast band, thiết lập được lưu và nơi lưu thực tế [điền chi tiết thực tế].
  - Contract portal, thao tác password management, phạm vi coordinated logout và các trạng thái TOTP reset đã tích hợp [điền chi tiết thực tế].
  - Một kịch bản Playwright cho tổ chức thành viên, dữ liệu khởi tạo, assertion và cách xử lý lỗi đã gặp [điền chi tiết thực tế].

