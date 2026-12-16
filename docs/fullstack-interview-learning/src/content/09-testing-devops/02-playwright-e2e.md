Khi một test Playwright đỏ trên CI nhưng xanh ở máy cá nhân, bạn cần phân biệt phần tử chưa thao tác được, kết quả chưa xuất hiện và dữ liệu bị test khác sửa. Bài này tập trung vào các dấu hiệu dùng để phân biệt ba nguyên nhân đó. CV ghi việc viết Playwright E2E cho quản lý tổ chức thành viên ở Smart Exchange. Bạn có thể kể phạm vi công việc đó rồi dùng các fixture trong bài để giải thích cơ chế.

## objectives

- Chọn được một hành trình cần E2E và xác định điểm kiểm kết quả cuối của hành trình.
- Viết locator theo role và accessible name, rồi thu hẹp đúng phạm vi khi có nhiều phần tử trùng tên.
- Phân biệt thời điểm click đủ điều kiện với thời điểm assertion về kết quả có thể pass.
- Tạo context từ `storageState` và giải thích vì sao test dùng cùng tài khoản vẫn có thể đụng dữ liệu.
- Đọc trace để tìm lỗi locator, lỗi chờ sự kiện và lỗi từ response của ứng dụng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| end-to-end test | /ˌɛnd tə ˈɛnd tɛst/ | kiểm thử đầu cuối | Kiểm một hành trình qua các thành phần thật trong phạm vi đã chọn |
| locator | /ˈloʊˌkeɪtɚ/ | bộ định vị | Truy vấn có thể phân giải lại phần tử tại lúc thao tác |
| accessible name | /əkˈsɛsəbəl neɪm/ | tên truy cập | Tên phần tử trong mô hình accessibility, dùng cùng role |
| strictness | /ˈstrɪktnəs/ | yêu cầu khớp duy nhất | Thao tác cần một đích sẽ báo lỗi khi locator khớp nhiều |
| actionability | /ˌækʃənəˈbɪləti/ | điều kiện thao tác | Tập kiểm tra áp dụng cho từng loại action |
| assertion | /əˈsɝʃən/ | phép xác nhận | Matcher kiểu web-first kiểm lại cho đến khi đạt hoặc hết hạn |
| browser context | /ˈbraʊzɚ ˈkɑntɛkst/ | ngữ cảnh trình duyệt | Phiên cô lập cookie và storage giữa các context |
| storage state | /ˈstɔrɪdʒ steɪt/ | snapshot trạng thái lưu | Dữ liệu có thể nạp vào context mới để tái sử dụng phiên |
| flaky test | /ˈfleɪki tɛst/ | test lúc qua lúc lỗi | Cùng phiên bản có kết quả thay đổi theo điều kiện chạy |
| trace | /treɪs/ | vết thực thi | Dữ liệu theo dõi action, snapshot và request để debug sau khi chạy |

## fundamentals

### WHAT: Một hành trình, hai loại chờ

E2E kiểm một đường đi mà người dùng thực hiện qua browser và các lớp ứng dụng có mặt trong môi trường test. Ví dụ, mở danh sách thành viên, thêm một người vào tổ chức và kiểm người đó xuất hiện sau khi tải lại. Bước reload xác nhận thay đổi còn quan sát được qua lần tải lại. Nếu intercept mọi request, hãy nói rõ phạm vi của test đã thu hẹp tới hành vi browser và contract giả đã dựng. So sánh E2E với unit/integration xem bài 9.1.

Playwright dùng locator để mô tả đích, chẳng hạn button có accessible name «Lưu». Action `click` chờ đích đủ điều kiện thao tác. Web-first assertion như `await expect(status).toHaveText("Đã lưu")` chờ biểu hiện trạng thái sau thao tác. Hai điều kiện có thể cách nhau một request và một lần render.

### WHY: Chờ đúng điều kiện để giữ thông tin khi lỗi

Nếu click thành công mà trạng thái không chuyển, trace của click đã làm xong việc. Đọc network và snapshot sau click để biết server trả lỗi, UI render nhầm trạng thái, hay locator status đang trỏ sai khu vực. Một khoảng sleep cố định vừa cộng thời gian khi app nhanh, vừa có thể hết trước lúc app hoàn tất. Matcher trên locator có thể báo giá trị gần nhất cùng trạng thái mong đợi, giúp khoanh lỗi tốt hơn.

### HOW: Viết theo điểm người dùng nhìn thấy

Bắt đầu bằng role và accessible name. Trên bảng có hai nút «Sửa», tìm row theo ô chứa mã thành viên rồi tìm button trong row. Locator phân giải lại tại mỗi thao tác, hữu ích khi framework thay node trong lần render. Nếu UI thiếu nhãn ổn định và nó thuộc hợp đồng test, thống nhất `data-testid` thay vì CSS theo thứ tự layout. Các thao tác nhiều phần tử như `count()` có ý nghĩa riêng. Một click cần xác định đúng một đích.

Dựng dữ liệu test có danh tính riêng. Có thể đăng nhập trong setup project rồi dùng `storageState` cho context mới. Cookie và local storage được nạp theo phạm vi tương ứng. Với Playwright 1.51 trở lên, bật `indexedDB: true` khi chụp state nếu xác thực lưu ở IndexedDB. `sessionStorage` cần cơ chế riêng. Giữ file state ngoài git và artifact công khai vì nó có thể chứa dữ liệu dùng để mạo danh tài khoản test. [Playwright, Authentication](https://playwright.dev/docs/auth), [Playwright, BrowserContext.storageState](https://playwright.dev/docs/api/class-browsercontext#browser-context-storage-state)

### Khi nào dùng, khi nào không

- Dùng E2E cho kết quả cần phối hợp trình duyệt, session, API và dữ liệu lưu. Ưu tiên một số luồng quan trọng rồi đưa tổ hợp nghiệp vụ xuống unit hoặc integration.
- Dùng web-first assertion cho trạng thái DOM có thể đến muộn. Khi mục tiêu là kiểm API trả đúng hợp đồng, dùng request hoặc integration test chuyên cho API.
- Chia sẻ state đăng nhập chỉ khi tài khoản và dữ liệu server phù hợp với mức cô lập. Nếu test thay đổi trạng thái theo tài khoản, cấp tài khoản riêng theo worker hoặc fixture riêng theo test.

### Hiểu lầm thường gặp

- `isVisible()` trả kết quả tại thời điểm gọi. Bọc nó bằng `expect(...).toBe(true)` vẫn là assertion một lần trên boolean.
- Strictness violation cho biết locator khớp nhiều đích lúc thao tác. Chọn `.first()` chỉ hợp lý khi vị trí đầu tiên thật sự là yêu cầu.
- Retry có thể phân loại test flaky và thu thêm trace. Một lượt retry pass vẫn cần tìm điều kiện thay đổi giữa hai lượt.

## internals

Xét `await row.getByRole("button", { name: "Lưu" }).click()` rồi kiểm một vùng có role `status`. Các bước dưới đây mô tả Playwright Test và thư viện Playwright, còn ý nghĩa role và accessible name dựa trên semantic của tài liệu.

| Bước | Điều Playwright kiểm hoặc thực hiện | Tín hiệu khi sai |
|---|---|---|
| 1. Phân giải đích | Tìm phần tử theo locator hiện tại trong phạm vi row | Không thấy đích có thể chờ tới timeout. Khớp nhiều đích có thể báo strictness violation |
| 2. Kiểm click | Đích cần visible, stable, nhận được pointer event và enabled | Overlay có thể chặn hit target dù nút nhìn thấy |
| 3. Thực hiện action | Cuộn vào vùng nhìn nếu cần và phát tương tác chuột lên vị trí đích | Log action cho biết action kẹt ở điều kiện nào hoặc đã gửi click |
| 4. Ứng dụng xử lý | Handler có thể gửi request, cập nhật state rồi render | Network và snapshot cho biết phần xảy ra sau thao tác |
| 5. Kiểm kết quả | Matcher trên locator truy vấn lại và so điều kiện đến khi đạt hoặc hết assertion timeout | Failure log cho biết matcher, giá trị nhận và thời gian đã chờ |

Visible theo actionability có thể đúng với phần tử có `opacity: 0` nếu nó có hộp bao khác rỗng và không bị `visibility: hidden`. Stable là giữ cùng bounding box qua ít nhất hai animation frame liên tiếp. Receives Events liên quan đến hit target tại điểm thao tác dự kiến. `force` bỏ qua một số kiểm tra không thiết yếu cho action, ví dụ check nhận pointer event khi click. Overlay còn hiện thì event thật vẫn có thể trúng overlay. Các action có ma trận kiểm tra khác nhau, như `fill` cần editable và `click` cần stable. [Playwright, Auto-waiting](https://playwright.dev/docs/actionability)

Timeout của assertion web-first mặc định là 5 giây trong Playwright Test và cấu hình riêng với timeout test. Action cũng có thể có timeout riêng. Deadline của test vẫn giới hạn test đang chạy. Nếu matcher đợi status sai tên, tăng timeout chỉ kéo dài lỗi. Nếu UI có bước xử lý lâu theo hợp đồng, chọn timeout của matcher ứng với bước đó và đọc trace để biết runtime thực tế bị chậm ở đâu. [Playwright, Assertions](https://playwright.dev/docs/test-assertions), [Playwright, Timeouts](https://playwright.dev/docs/test-timeouts)

### Mô hình đơn giản hóa và implementation thực tế

Mô hình «locator tìm → action chờ → assertion chờ» đủ để đọc test. Trên trình duyệt thật, DOM có thể thay node hoặc overlay có thể xuất hiện lại. Kết quả phụ thuộc loại action, timeout và trạng thái DOM tại các lần thử. Simulator tách thời điểm mỗi điều kiện bật lên và dùng lịch thử cố định để dễ quan sát. Hãy dựa vào log action và trace của bản Playwright đang chạy để debug thời điểm thực tế.

## workflow

```flow
title: Lần ngược một test lưu thành viên
Dựng dữ liệu | Tạo thành viên có mã riêng và context theo phiên cần thử.
Chọn đúng đích | Thu hẹp locator vào row chứa mã thành viên.
Thực hiện lưu | Đọc action log nếu click kẹt vì overlay hoặc nút bị disabled.
Đợi kết quả | Kiểm status hoặc bản ghi người dùng thấy sau thao tác.
Mở trace | Đối chiếu snapshot, action và network tại bước lỗi đầu tiên.
```

Đọc sơ đồ từ trên xuống khi viết test. Khi debug, bắt đầu từ bước đỏ rồi đi ngược đến tín hiệu đầu tiên không đúng. Với **Playwright auto-wait so với waitForTimeout**, cho `enabled` đến sau mốc sleep và trước timeout của click, rồi so click thường với click ép. Tiếp theo đặt `receives events` thành không bao giờ đạt. Quan sát nút có thể đã visible nhưng vẫn bị che. Tên và thời điểm trong simulator là dữ liệu minh họa. Trong test thật, dùng action thông thường và đợi điều kiện quan sát được.

## code

Các block Playwright có thể lưu thành từng file `.spec.js` trong project CommonJS đã cài `@playwright/test` và Chromium qua `npx playwright install chromium`. Chạy bằng `npx playwright test <file> --workers=1`. Fixture dùng `setContent` hoặc route nội bộ để tập cơ chế mà không cần một app đang chạy.

### Ví dụ 1: Chọn một nút theo đúng hàng

Hai hàng có cùng tên nút. Đích cần gắn với mã thành viên.

```js
const { test, expect } = require("@playwright/test");

test("opens the selected member", async ({ page }) => {
  await page.setContent(`
    <table>
      <tr><td>M-417</td><td><button data-id="M-417">Sửa</button></td></tr>
      <tr><td>M-931</td><td><button data-id="M-931">Sửa</button></td></tr>
    </table>
    <p role="status"></p>
    <script>
      document.addEventListener("click", (e) => {
        if (e.target.dataset.id) {
          document.querySelector("[role=status]").textContent = e.target.dataset.id;
        }
      });
    </script>
  `);
  const member = page.getByRole("row").filter({
    has: page.getByRole("cell", { name: "M-931", exact: true }),
  });
  await member.getByRole("button", { name: "Sửa", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("M-931");
});
```

Test pass. `filter` chọn row có cell theo đúng mã rồi locator con tìm button trong row. Status xác nhận lựa chọn. Nếu đổi vị trí hai row, điều kiện lựa chọn vẫn gắn với mã thành viên.

**Lỗi thường gặp** Dùng locator toàn trang rồi thêm `.nth(1)` dù thứ tự hàng có thể đổi.

**Ứng dụng production** Scope thao tác ở dialog đang mở hoặc ở bản ghi chứa mã nghiệp vụ ổn định.

### Ví dụ 2: Locator đọc lại khi node đã bị thay

Giữ locator trước lúc app thay node. Dòng kiểm sau phải đọc node đang tồn tại.

```js
const { test, expect } = require("@playwright/test");

test("reads the replacement status", async ({ page }) => {
  await page.setContent('<p role="status">Đang xử lý</p>');
  const status = page.getByRole("status");
  await expect(status).toHaveText("Đang xử lý");
  await page.evaluate(() => {
    const previous = document.querySelector("[role=status]");
    const next = document.createElement("p");
    next.setAttribute("role", "status");
    next.textContent = "Đã lưu";
    previous.replaceWith(next);
  });
  await expect(status).toHaveText("Đã lưu");
});
```

Test pass. Matcher đầu đọc node ban đầu. Lệnh evaluate thay node để tạo fixture. Matcher sau phân giải cùng locator và đọc node mới.

**Lỗi thường gặp** Dùng một reference đến node cũ rồi kỳ vọng nó theo phiên bản DOM do framework dựng lại.

**Ứng dụng production** Giữ locator theo ý nghĩa, nhất là với status đổi từ skeleton sang kết quả hoặc dialog được render lại.

### Ví dụ 3: Mô phỏng điều kiện click và điều kiện lưu

Mô hình JavaScript thuần dùng các mốc giả định để thấy hai bước đủ điều kiện ở hai thời điểm. Đây là bài tập timeline, không chạy trình duyệt.

```js run
const events = [
  [0, "visible"],
  [30, "enabled"],
  [90, "receivesEvents"],
  [160, "saved"],
];
const requirements = ["visible", "enabled", "receivesEvents"];
const observed = new Set();
let clicked = false;

for (const [time, event] of events) {
  observed.add(event);
  if (!clicked && requirements.every((item) => observed.has(item))) {
    clicked = true;
    console.log("click", time);
  }
  if (clicked && observed.has("saved")) console.log("assertion", time);
}
```
```output
click 90
assertion 160
```

Đến 30, nút hiện và enabled. Mốc 90 mới đủ ba điều kiện trong fixture. Kết quả lưu đến ở mốc 160. Mô hình bỏ bước stable và giả sử mọi điều kiện đã đạt sẽ giữ nguyên. Trong Playwright, dùng matcher web-first để đợi mốc kết quả.

**Lỗi thường gặp** Cho rằng await click đã đợi mỗi request mà handler khởi động.

**Ứng dụng production** Kiểm trạng thái thực tế sau mutation. Nếu cần theo dõi response chính xác, đăng ký đợi response trước action và vẫn kiểm UI khi UI là hợp đồng.

### Ví dụ 4: Bật trace để đọc lại lỗi

Giữ lần chạy có lỗi khi đang điều tra. Trong project có spec cần chạy, dùng lệnh sau.

```bash
npx playwright test member.spec.js --trace on --workers=1 --reporter=html
npx playwright show-report
```

Khi có lỗi, mở trace từ HTML report được tạo bởi `--reporter=html`, hoặc dùng `npx playwright show-trace <đường dẫn trace.zip>` với file mà runner tạo. Kết quả mong đợi là timeline cho phép chọn action lỗi, xem DOM snapshot và đối chiếu request. Trong cấu hình thường trực, `trace: "on-first-retry"` thu ở lần retry đầu khi có retry. Nếu cần giữ lần lỗi ban đầu, chọn chế độ retention phù hợp như `retain-on-failure`. [Playwright, Trace viewer](https://playwright.dev/docs/trace-viewer)

**Lỗi thường gặp** Mở trace của retry đã pass rồi suy ra lần chạy đầu có cùng DOM và dữ liệu.

**Ứng dụng production** Giữ trace nội bộ theo chính sách lưu artifact vì trace có thể ghi dữ liệu từ UI và network của môi trường test.

## comparison

| Cách định vị | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Role + accessible name | Gắn cùng ý nghĩa người dùng và công cụ hỗ trợ thấy | Nhãn trùng cần thêm scope, bản địa hóa có thể đổi tên | Button, dialog, textbox, table row |
| `getByTestId` | Ổn định qua thay đổi copy và CSS | Cần thêm hợp đồng test id, tự nó không kiểm semantics | Đích đặc thù thiếu nhãn ổn định |
| CSS theo cấu trúc | Có thể chạm tới markup của widget khó sửa | Dễ gãy khi thêm wrapper hoặc đổi layout | Tình huống cần selector kỹ thuật và phạm vi đã rõ |

| Cách đợi | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Locator action | Tự đợi điều kiện thao tác của action | Hoàn tất action chưa xác nhận kết quả nghiệp vụ | Click, fill, thao tác chọn |
| Web-first assertion | Đọc lại trạng thái tới khi đạt và báo giá trị thực tế | Cần chọn điểm quan sát đúng và timeout phù hợp | Status, URL, nội dung, số phần tử |
| Event waiter | Đồng bộ với response hoặc sự kiện cụ thể | Phải đăng ký trước, predicate cần phân biệt request tương tự | Chẩn đoán request bắt đầu đúng lúc hoặc đánh giá response |

## questions

### Q: E2E test là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: e2e-testing | project: -

**Ngắn:** E2E test đi qua một hành trình như người dùng thực hiện rồi kiểm kết quả quan sát được. Ví dụ, tôi thêm một thành viên qua giao diện, tải lại danh sách và kiểm đúng thành viên đó còn ở đó.

**Sâu:** Chọn các lớp chạy thật theo mục tiêu, gồm browser, API, quyền truy cập và dữ liệu nếu việc lưu là trọng tâm. Stub hệ thống thứ ba vẫn hợp lý khi test contract ở ranh giới khác. Bẫy follow-up là gọi một test UI với toàn bộ API giả là bằng chứng backend đã lưu.

### Q: Locator là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: playwright | project: -

**Ngắn:** Locator mô tả cách tìm một phần tử hoặc nhóm phần tử. Playwright phân giải nó khi thao tác. Tôi thường bắt đầu bằng role và accessible name, rồi thu hẹp vào dialog hoặc hàng cần thao tác.

**Sâu:** Locator giữ biểu thức tìm kiếm và có thể kết hợp locator con. Khi UI render lại, lần thao tác tiếp theo có thể dùng node mới phù hợp cùng biểu thức. Bẫy follow-up: locator không đảm bảo luôn khớp một node. Tính duy nhất phụ thuộc DOM tại thời điểm action.

### Q: Auto-waiting là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: playwright | project: -

**Ngắn:** Auto-waiting là Playwright tự đợi đích đủ điều kiện trước khi làm action. Với click, nó kiểm nút nhìn thấy, ổn định, có thể nhận event và đang bật. Kết quả lưu thì tôi kiểm ở assertion sau click.

**Sâu:** Hành động có ma trận kiểm tra riêng. Overlay có thể vô hiệu hit target trong khi visible vẫn đạt. Bẫy follow-up: `force: true` bỏ qua một số check của Playwright, còn trình duyệt vẫn phân phối event theo đích thực sự dưới con trỏ.

### Q: Flaky test là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: e2e-testing, playwright | project: -

**Ngắn:** Flaky là cùng code mà lúc pass lúc fail. Tôi sẽ chạy lặp để thu bằng chứng rồi xem có lệch thời điểm, dữ liệu dùng chung hay lỗi thật của app. Retry giúp bắt dấu vết, còn cách sửa tùy theo nguyên nhân.

**Sâu:** So lần lỗi với lần pass ở cùng bước. Nếu cả hai click thành công nhưng lần lỗi nhận 409, điều tra fixture hoặc dữ liệu xung đột. Bẫy follow-up: khi sản phẩm có race condition, test có thể đang phát hiện bug thật chứ không chỉ tự gây nhiễu.

### Q: Vì sao expect(await locator.isVisible()).toBe(true) dễ đỏ?
> type: mechanism | difficulty: middle | priority: P0 | skills: playwright | project: -

**Ngắn:** Lệnh `isVisible` đọc một lần rồi trả boolean. Nếu UI sắp hiện ở lần render kế tiếp, boolean đã được lấy vẫn là false. Tôi dùng `await expect(locator).toBeVisible()` để matcher đọc lại locator.

**Sâu:** Matcher web-first thử lại trong timeout của assertion. Nếu app có thể hiện banner thoáng qua rồi lỗi, cần chọn điểm kết thúc nghiệp vụ bền hơn. Bẫy follow-up: thêm `await` bên ngoài expect boolean không biến boolean thành locator được truy vấn lại.

### Q: Locator khớp hai nút giống nhau thì bạn sửa thế nào?
> type: practical | difficulty: middle | priority: P0 | skills: playwright | project: -

**Ngắn:** Tôi tìm container gắn với đối tượng người dùng chọn, ví dụ row có mã thành viên, rồi tìm nút bên trong. Nếu yêu cầu là hàng có mã M-931, tôi dùng mã đó. Thứ tự hàng chỉ đáng dùng khi nó là chính yêu cầu.

**Sâu:** Xem snapshot lúc action để phát hiện nút thứ hai trong dialog khác hoặc row khác. Dùng tên exact khi tên chung dễ khớp thêm. Bẫy follow-up: `count()` có thể đọc số phần tử khớp, trong khi click trên cùng locator có thể báo strictness violation.

### Q: storageState lưu những gì?
> type: mechanism | difficulty: middle | priority: P0 | skills: playwright | project: -

**Ngắn:** Nó lưu cookie và local storage để nạp lại vào context mới. Nếu app dùng IndexedDB cho đăng nhập, tôi bật tùy chọn chụp IndexedDB trên bản Playwright hỗ trợ. Tôi giữ snapshot như dữ liệu nhạy cảm.

**Sâu:** Với `browser.newContext({ storageState })`, mỗi context có trạng thái browser riêng được khởi tạo từ cùng snapshot. Session phía server vẫn có thể cùng tài khoản và hết hạn. Bẫy follow-up: sessionStorage không tự được chụp bằng `storageState`, và phục hồi cookie chưa chắc server còn chấp nhận.

### Q: Bạn đọc Trace Viewer từ đâu khi thao tác lưu bị timeout?
> type: production | difficulty: middle | priority: P0 | skills: playwright | project: -

**Ngắn:** Tôi chọn action đỏ đầu tiên và đọc action log. Nếu click đã xong, tôi xem network và snapshot ở assertion kế tiếp để biết request có lỗi hay UI đã nhận response nhưng chưa cập nhật.

**Sâu:** Chú ý trace đến từ lần chạy đầu hay retry và giữ đúng artifact của worker. Đối chiếu tên đích, route, status code rồi mới điều chỉnh test. Bẫy follow-up: HTTP 200 cho biết request thành công theo hợp đồng của endpoint. Để biết dữ liệu đã lưu, kiểm nội dung phản hồi theo hợp đồng hoặc đọc lại bản ghi. Một thông báo UI cho biết điều người dùng thấy.

### Q: Hai worker có context riêng, vì sao vẫn giẫm dữ liệu nhau?
> type: production | difficulty: middle | priority: P0 | skills: playwright, e2e-testing | project: -

**Ngắn:** Context chỉ cô lập dữ liệu browser. Nếu cả hai đăng nhập cùng tài khoản rồi sửa cùng bản ghi, server vẫn thấy hai thao tác trên một đối tượng. Tôi cấp fixture hoặc tài khoản riêng tùy phạm vi dữ liệu bị đổi.

**Sâu:** Nếu test đặt lại một tùy chọn toàn tài khoản, chỉ tách ID bản ghi chưa đủ. Cấp tài khoản theo worker, reset trước test và chọn cleanup chịu được thất bại giữa chừng. Bẫy follow-up: chạy serial có thể làm lỗi biến mất, nhưng vẫn để test dựa vào dữ liệu cũ giữa các lượt.

### Q: Khi nào cần đăng ký page.waitForResponse trước click?
> type: follow-up | difficulty: middle | priority: P0 | skills: playwright | project: -

**Ngắn:** Khi click có thể phát request ngay, tôi tạo Promise đợi response trước click rồi await sau đó. Nếu đăng ký muộn, response nhanh có thể đã đi qua. Tôi lọc đúng method và đường dẫn để tránh bắt nhầm request.

**Sâu:** Có thể dùng waiter cùng action trong `Promise.all` với waiter đứng trước. Nếu API tự retry hoặc route bị dùng chung, lọc thêm dữ liệu nhận dạng thao tác. Bẫy follow-up: đợi response chỉ đồng bộ theo network. Sau đó vẫn cần assertion về DOM nếu mục tiêu là kết quả người dùng thấy.

## cases

### Case: Nút sửa trùng tên sau khi danh sách thêm hàng thứ hai
> group: testing | tech: playwright | priority: P0 | project: -

#### Scenario
Case minh họa: Trang có hai thành viên, mỗi hàng có nút «Sửa».

#### Symptom
Click báo strictness violation ngay khi locator nhìn thấy cả hai nút.

#### Root Cause
Locator tìm theo tên trên toàn trang, trong khi hành vi muốn sửa đúng hàng của Minh.

#### Reproduction
Lưu mỗi bản thành một spec và chạy. Bản trước đỏ tại click. Bản sau đặt status thành `Minh`.

#### Debugging
Đọc danh sách phần tử khớp trong lỗi rồi xem node cha của từng button trong snapshot.

#### Tools
Playwright Inspector, Trace Viewer và locator `getByRole`.

#### Solution
Tìm hàng có ô tên Minh, sau đó định vị button trong phạm vi hàng.

#### Code Before
```js
const { test, expect } = require("@playwright/test");
test("edits Minh", async ({ page }) => {
  await page.setContent(`
    <table>
      <tr><td>An</td><td><button data-member="An">Sửa</button></td></tr>
      <tr><td>Minh</td><td><button data-member="Minh">Sửa</button></td></tr>
    </table>
    <p role="status"></p>
    <script>
      document.querySelector("table").onclick = (e) => {
        document.querySelector("[role=status]").textContent = e.target.dataset.member;
      };
    </script>
  `);
  const scope = page;
  await scope.getByRole("button", { name: "Sửa", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Minh");
});
```

#### Code After
```js
const { test, expect } = require("@playwright/test");
test("edits Minh", async ({ page }) => {
  await page.setContent(`
    <table>
      <tr><td>An</td><td><button data-member="An">Sửa</button></td></tr>
      <tr><td>Minh</td><td><button data-member="Minh">Sửa</button></td></tr>
    </table>
    <p role="status"></p>
    <script>
      document.querySelector("table").onclick = (e) => {
        document.querySelector("[role=status]").textContent = e.target.dataset.member;
      };
    </script>
  `);
  const scope = page.getByRole("row").filter({
    has: page.getByRole("cell", { name: "Minh", exact: true }),
  });
  await scope.getByRole("button", { name: "Sửa", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Minh");
});
```

#### Trade-off
Scope bằng tên đủ cho fixture. Với dữ liệu thật có tên trùng, chọn mã thành viên hoặc kết hợp trường theo hợp đồng.

#### Prevention
Trong fixture của bảng, tạo ít nhất hai hàng có cùng action. Kiểm kết quả theo danh tính hàng được chọn.

#### Interview Answer
Tôi sẽ đọc các match trong trace rồi tìm hàng đúng theo danh tính thành viên. Sau click tôi kiểm giao diện mở đúng dữ liệu của hàng đó.

### Case: Banner xác nhận đến sau phép đọc DOM một lần
> group: testing | tech: playwright | priority: P0 | project: -

#### Scenario
Case minh họa: Click gửi yêu cầu lưu. Fixture dùng độ trễ 1200 ms để đại diện cho xử lý bất đồng bộ trước khi hiển thị banner.

#### Symptom
Click hoàn tất, nhưng `isVisible()` thường nhận false trước khi banner xuất hiện.

#### Root Cause
Assertion boolean chụp trạng thái một lần ngay sau click.

#### Reproduction
Chạy từng bản với assertion timeout mặc định. Trên lần chạy thông thường, bản trước đỏ tại boolean và bản sau đợi banner xuất hiện. Nếu driver bị tạm dừng qua mốc 1200 ms, bản trước có thể xanh.

#### Debugging
Xem thời điểm click hoàn tất và trạng thái banner trong snapshot trước lỗi. Sau khi lỗi, banner có thể xuất hiện đúng như handler đã lên lịch.

#### Tools
Trace Viewer và matcher `toBeVisible`.

#### Solution
Để Playwright kiểm lại locator trong thời gian đợi assertion.

#### Code Before
```js
const { test, expect } = require("@playwright/test");
test("shows the save confirmation", async ({ page }) => {
  await page.setContent(`
    <button onclick="setTimeout(() => document.querySelector('p').hidden = false, 1200)">
      Lưu
    </button>
    <p role="status" hidden>Đã lưu</p>
  `);
  await page.getByRole("button", { name: "Lưu" }).click();
  const status = page.getByRole("status");
  expect(await status.isVisible()).toBe(true);
});
```

#### Code After
```js
const { test, expect } = require("@playwright/test");
test("shows the save confirmation", async ({ page }) => {
  await page.setContent(`
    <button onclick="setTimeout(() => document.querySelector('p').hidden = false, 1200)">
      Lưu
    </button>
    <p role="status" hidden>Đã lưu</p>
  `);
  await page.getByRole("button", { name: "Lưu" }).click();
  const status = page.getByRole("status");
  await expect(status).toBeVisible();
});
```

#### Trade-off
Matcher đợi giúp hấp thụ độ trễ hợp lệ. Nếu cần phân biệt banner thành công với banner lỗi dùng cùng role, kiểm cả nội dung.

#### Prevention
Với luồng async, thêm một fixture phản hồi chậm và kiểm kết quả qua locator matcher.

#### Interview Answer
Tôi sẽ so thời điểm click và lúc banner hiện. Assertion đang đọc quá sớm, nên tôi đợi banner bằng matcher rồi giữ timeout đủ cho luồng được thiết kế.

### Case: Listener mở quá muộn nên bỏ qua popup báo cáo
> group: testing | tech: playwright | priority: P0 | project: -

#### Scenario
Case minh họa: Một nút mở cửa sổ mới. Fixture có listener chẩn đoán ghi nhận chính lần mở đó.

#### Symptom
Listener chẩn đoán nhận popup, nhưng waiter của test hết hạn.

#### Root Cause
Waiter được cài sau khi event đã phát. Event emitter không phát lại popup cũ cho waiter mới.

#### Reproduction
Chạy hai spec riêng. `seen` bảo đảm event đã xảy ra trước khi waiter muộn bắt đầu, giúp tái hiện ổn định. Bản sau cài waiter trước click.

#### Debugging
Đọc thứ tự action và event. Log số page trong context hoặc ghi nhận event ở listener đã cài trước.

#### Tools
`page.waitForEvent`, listener `once` và Trace Viewer.

#### Solution
Tạo Promise đợi popup trước click. Giữ listener chẩn đoán trong fixture để so cùng một lần phát.

#### Code Before
```js
const { test, expect } = require("@playwright/test");
test("opens the report popup", async ({ page }) => {
  await page.setContent(`<button onclick="window.open('about:blank')">Mở báo cáo</button>`);
  const seen = new Promise((resolve) => page.once("popup", resolve));
  await page.getByRole("button", { name: "Mở báo cáo" }).click();
  await seen;
  const popupPromise = page.waitForEvent("popup", { timeout: 1000 });
  expect(await popupPromise).toBe(await seen);
});
```

#### Code After
```js
const { test, expect } = require("@playwright/test");
test("opens the report popup", async ({ page }) => {
  await page.setContent(`<button onclick="window.open('about:blank')">Mở báo cáo</button>`);
  const seen = new Promise((resolve) => page.once("popup", resolve));
  const popupPromise = page.waitForEvent("popup", { timeout: 1000 });
  await page.getByRole("button", { name: "Mở báo cáo" }).click();
  await seen;
  expect(await popupPromise).toBe(await seen);
});
```

#### Trade-off
Chờ popup kiểm đúng hành vi mở cửa sổ, nhưng trang đích còn cần assertion riêng nếu URL hoặc nội dung là yêu cầu.

#### Prevention
Đặt event waiter ngay trên dòng action kích hoạt. Giới hạn scope hoặc predicate khi trang có nhiều thao tác tương tự.

#### Interview Answer
Tôi sẽ đặt waiter trước click rồi kiểm cửa sổ nhận được. Listener chẩn đoán cho thấy popup đã mở, nên kéo dài timeout của waiter cũ vẫn không lấy lại được event.

### Case: Context mới mở trang thành viên nhưng thiếu cookie
> group: auth | tech: playwright | priority: P0 | project: -

#### Scenario
Case minh họa: Setup đã tạo cookie phiên `HttpOnly`. Test tạo context riêng và dùng route giả để hiển thị trang theo header `Cookie` của request.

#### Symptom
Trang hiển thị yêu cầu đăng nhập dù setup có snapshot chứa cookie phiên.

#### Root Cause
Test tạo context trống, bỏ qua snapshot. Cookie của context đã đăng nhập không tự chuyển sang context mới.

#### Reproduction
Chạy mỗi block trong một spec. URL được route fulfill nội bộ. Bản trước đỏ với heading «Đăng nhập», bản sau thấy «Thành viên».

#### Debugging
So cookie theo đúng origin ở hai context bằng `context.cookies(url)`. Chỉ log tên và thuộc tính cần thiết, giữ kín giá trị.

#### Tools
BrowserContext, storage snapshot và Trace Viewer.

#### Solution
Truyền state lúc tạo context mới. Fixture giữ snapshot trong bộ nhớ để chạy độc lập.

#### Code Before
```js
const { test, expect } = require("@playwright/test");
test("opens members with a saved session", async ({ browser, context }) => {
  const url = "http://portal.test/members";
  await context.addCookies([{ name: "sid", value: "fixture", url, httpOnly: true }]);
  const state = await context.storageState();
  const session = await browser.newContext();
  try {
    const page = await session.newPage();
    await page.route(url, async (route) => {
      const { cookie = "" } = await route.request().allHeaders();
      const signedIn = cookie.split(";").some((entry) => entry.trim() === "sid=fixture");
      await route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: `<h1>${signedIn ? "Thành viên" : "Đăng nhập"}</h1>`,
      });
    });
    await page.goto(url);
    await expect(page.getByRole("heading")).toHaveText("Thành viên");
  } finally {
    await session.close();
  }
});
```

#### Code After
```js
const { test, expect } = require("@playwright/test");
test("opens members with a saved session", async ({ browser, context }) => {
  const url = "http://portal.test/members";
  await context.addCookies([{ name: "sid", value: "fixture", url, httpOnly: true }]);
  const state = await context.storageState();
  const session = await browser.newContext({ storageState: state });
  try {
    const page = await session.newPage();
    await page.route(url, async (route) => {
      const { cookie = "" } = await route.request().allHeaders();
      const signedIn = cookie.split(";").some((entry) => entry.trim() === "sid=fixture");
      await route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: `<h1>${signedIn ? "Thành viên" : "Đăng nhập"}</h1>`,
      });
    });
    await page.goto(url);
    await expect(page.getByRole("heading")).toHaveText("Thành viên");
  } finally {
    await session.close();
  }
});
```

#### Trade-off
Tái sử dụng snapshot giảm số lần login, nhưng cần tạo lại state khi phiên hết hạn. Fixture kiểm `Cookie` từ request trong route handler và giả lập phản hồi của server. App thật còn cần kiểm tra phiên tại server.

#### Prevention
Khai báo state ở fixture hoặc cấu hình project. Giữ một bước kiểm điểm nhận dạng người dùng trước khi test sửa dữ liệu.

#### Interview Answer
Tôi sẽ kiểm cookie ở context đang mở trang. Nếu context mới chưa nạp state, tôi truyền snapshot vào lúc tạo rồi kiểm trang nhận đúng phiên. Sau đó mới debug thời hạn phiên phía server nếu còn lỗi.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Playwright | Technical Skills + Experience | Smart Exchange | Viết test Playwright end-to-end cho quản lý tổ chức thành viên. | Có minh chứng dự án | Mở bằng phạm vi có trong CV rồi mô tả locator và assertion từ một test thực tế có thể trình bày. |
| E2E Testing | Technical Skills + Experience | Smart Exchange | Viết Playwright E2E cho luồng quản lý tổ chức thành viên. | Có minh chứng dự án | Giải thích một điểm kiểm cuối theo hành vi đã test. Trace và state trong bài là kiến thức bổ trợ phỏng vấn. |

## english

### EN: What does an end-to-end test cover?

**VI:** E2E test bao phủ điều gì?

**Answer:** It covers a user journey through the parts of the system under test. For example, I can add a member in the browser and check that the member is still there after a reload.

**Answer VI:** Nó bao phủ một hành trình người dùng qua các phần hệ thống đang được test. Ví dụ, tôi có thể thêm một thành viên trong trình duyệt và kiểm thành viên đó vẫn còn sau khi tải lại.

**Vocabulary:** journey /ˈdʒɝni/ hành trình, reload /ˌriˈloʊd/ tải lại

**Grammar:** `After + danh từ` trong `after a reload` chỉ thời điểm kiểm.

### EN: How do you choose between two Edit buttons?

**VI:** Làm sao chọn đúng giữa hai nút Sửa?

**Answer:** I find the row for the member I want to edit. Then I look for the Edit button inside that row.

**Answer VI:** Tôi tìm row của thành viên cần sửa. Sau đó tôi tìm nút Sửa trong row đó.

**Vocabulary:** row /roʊ/ hàng, inside /ɪnˈsaɪd/ bên trong

**Grammar:** `The member I want to edit` lược đại từ quan hệ `that`.

### EN: What does Playwright check before a click?

**VI:** Playwright kiểm gì trước click?

**Answer:** The target must be visible, stable, and enabled. Playwright also checks whether the target can receive the click.

**Answer VI:** Đích phải nhìn thấy được, ổn định và đang bật. Playwright cũng kiểm đích có thể nhận click hay không.

**Vocabulary:** stable /ˈsteɪbəl/ ổn định, enabled /ɪˈneɪbəld/ được bật

**Grammar:** `Whether + mệnh đề` diễn tả câu hỏi có hay không.

### EN: Why use a web-first assertion for a status message?

**VI:** Vì sao dùng assertion web-first cho thông báo trạng thái?

**Answer:** The message may appear after the click returns. A web-first assertion checks the locator again until the message matches or the time runs out.

**Answer VI:** Thông báo có thể xuất hiện sau khi click đã trả về. Assertion web-first kiểm lại locator cho tới khi nội dung khớp hoặc hết thời gian.

**Vocabulary:** appear /əˈpɪr/ xuất hiện, match /mætʃ/ khớp

**Grammar:** `Until + mệnh đề` đánh dấu lúc việc chờ kết thúc.

### EN: When should two parallel tests use different accounts?

**VI:** Khi nào hai test song song nên dùng tài khoản khác nhau?

**Answer:** I use different accounts when the tests change shared account settings. Each browser context has its own cookies, but the server can still see the same account.

**Answer VI:** Tôi dùng tài khoản khác nhau khi các test thay đổi cài đặt chung theo tài khoản. Mỗi browser context có cookie riêng, nhưng server vẫn có thể thấy cùng một tài khoản.

**Vocabulary:** account /əˈkaʊnt/ tài khoản, parallel /ˈpærəˌlɛl/ song song

**Grammar:** `Its own + danh từ` nói dữ liệu riêng của một đối tượng.

### EN: How do you use a trace to debug a failed save?

**VI:** Bạn dùng trace để debug lần lưu thất bại thế nào?

**Answer:** I open the failed step and check the action log. If the click finished, I look at network requests and the page snapshot around that step.

**Answer VI:** Tôi mở bước lỗi và kiểm action log. Nếu click đã xong, tôi xem request mạng và snapshot của trang quanh bước đó.

**Vocabulary:** failed /feɪld/ thất bại, snapshot /ˈsnæpˌʃɑt/ ảnh chụp trạng thái

**Grammar:** `Around + danh từ` trong `around that step` chỉ khoảng gần bước đó.

## quick-review

### Key concepts

- E2E đi qua hành trình người dùng và kiểm điểm kết thúc có ý nghĩa. Dùng unit hoặc integration cho tổ hợp quy tắc ở phía dưới.
- Locator mô tả đích theo role, tên và phạm vi. Strictness giúp phát hiện thao tác thiếu danh tính.

### Mechanisms

- Click chờ các điều kiện actionability của click. Matcher web-first chờ DOM đạt điều kiện sau thao tác. Timeout của test vẫn giới hạn toàn bộ quá trình.
- Event waiter phải được đăng ký trước action kích hoạt. Locator được phân giải lại ở các lần thao tác hoặc lần thử assertion.
- `storageState` khởi tạo cookie và storage vào context mới. Tài khoản phía server, thời hạn phiên và dữ liệu bản ghi vẫn cần quản lý riêng.

### Common mistakes

- Dùng sleep cố định hoặc click ép để đi qua overlay. Kiểm nguyên nhân overlay vẫn nhận hit trước.
- Dùng `isVisible()` với expect boolean để đợi trạng thái đến muộn. Dùng matcher trên locator.
- Dùng chung bản ghi giữa worker rồi diễn giải xung đột dữ liệu thành lỗi timing.

### Production solutions

- Dựng fixture theo danh tính ổn định, scope locator theo hàng hoặc dialog, kiểm kết quả bằng trạng thái người dùng thấy.
- Giữ trace có lần lỗi, đối chiếu action log, snapshot và network. Khi retry xanh, kiểm bản ghi khác nhau giữa hai lượt trước khi kết luận.

### Interview keywords

- Actionability, strictness, accessible name, web-first assertion, event waiter, browser context, storageState, trace.

### Câu hỏi đào sâu

- Nếu response đã về nhưng UI vẫn báo đang lưu, bằng chứng nào giúp phân biệt state chưa cập nhật với việc test đang quan sát vùng DOM khác?
- Nếu hai test dùng tài khoản riêng vẫn đụng nhau, fixture nào còn có phạm vi toàn môi trường?
