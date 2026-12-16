Một thay đổi ở API tính phí nên được bắt bằng unit test hay integration test? Bài này đi từ hợp đồng cần bảo vệ đến cách chọn ranh giới, viết assertion và điều khiển dependency bằng Jest. CV có việc chuyển test case theo chuẩn QC thành Jest test. Khi kể về việc đó, hãy chuẩn bị giải thích một assertion sẽ đỏ trước lỗi nghiệp vụ nào.

## objectives

- Chọn được unit test hoặc integration test cho một quy tắc tính phí và một lỗi ánh xạ dữ liệu HTTP.
- Viết được assertion theo kết quả công khai và chỉ ra thay đổi nội bộ nào test nên cho phép.
- Dùng `jest.fn`, `jest.spyOn` và module mock đúng phạm vi, rồi dọn trạng thái đã thay đổi.
- Dự đoán thứ tự đăng ký mock và nạp module trong Jest có Babel transform và trong native ESM.
- Kiểm thử được callback timer có bước Promise và nhận diện assertion bất đồng bộ bị bỏ quên.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| unit test | /ˈjunɪt tɛst/ | kiểm thử đơn vị | Chạy một đơn vị hành vi với phạm vi dependency có kiểm soát |
| integration test | /ˌɪntəˈɡreɪʃən tɛst/ | kiểm thử tích hợp | Chạy các thành phần thật qua ranh giới có thể phát sinh lỗi nối ghép |
| assertion | /əˈsɝʃən/ | phép xác nhận | Đối chiếu kết quả với hợp đồng đã biết |
| boundary | /ˈbaʊndəri/ | ranh giới | Điểm giao tiếp có thể thay thế hoặc kiểm thử riêng |
| fixture | /ˈfɪkstʃɚ/ | dữ liệu hoặc môi trường dựng sẵn | Cung cấp trạng thái đầu cho phép thử |
| stub | /stʌb/ | thành phần giả trả dữ liệu | Đưa dependency vào một kịch bản định trước |
| spy | /spaɪ/ | hàm theo dõi | Ghi lời gọi và có thể giữ hoặc thay hành vi gốc |
| hoisting | /ˈhɔɪstɪŋ/ | đưa lên trước | Trong ví dụ Jest, transform đổi vị trí thực thi của lệnh đăng ký mock |
| fake timer | /feɪk ˈtaɪmɚ/ | bộ định giờ giả | Cho test chủ động tiến đồng hồ dùng bởi các API timer đã được thay |
| coverage | /ˈkʌvərɪdʒ/ | độ bao phủ | Cho biết phần code đã chạy dưới cấu hình đo của suite |

## fundamentals

### WHAT: Chọn phạm vi theo hành vi cần xác nhận

Unit test có thể kiểm một hàm thuần hoặc một cụm nhỏ cộng tác qua API công khai. Ví dụ, với phí giao hàng, đưa tổng tiền ngay dưới và đúng ngưỡng miễn phí rồi đọc giá trị trả về. Tách test theo quy tắc đầu vào để lỗi báo rõ biên nào sai. Integration test kiểm các thành phần ghép thật, chẳng hạn adapter đọc tên trường từ JSON rồi chuyển giá trị vào quy tắc tính phí. Nếu dùng DB để kiểm unique constraint hoặc transaction, cho test đi qua DB cùng loại với môi trường chạy và tạo fixture riêng. Luồng đi qua trình duyệt thuộc bài 9.2.

### WHY: Test phải đỏ vì hành vi cần bảo vệ

Test phí giao hàng có thể dùng `expect(total).toBe(10500)` cho đơn hàng 10000 với phí 500. Giá trị 10500 đến từ ví dụ nghiệp vụ, nên test có thể phát hiện lỗi khi công thức đổi. Nếu phần expected gọi lại hàm tính phí của production thì cùng một lỗi có thể đi vào cả hai vế. Tương tự, chỉ kiểm helper đã được gọi có thể bỏ lọt lỗi quên cộng kết quả của helper. Kiểm interaction khi interaction là hợp đồng, ví dụ đơn bị từ chối không được gửi thông báo xác nhận.

### HOW: Dựng ở ranh giới, chạy hệ thống thật bên trong

Tách phần nói chuyện với dịch vụ ngoài thành một adapter. Trong unit test, truyền một hàm giả trả đúng cấu trúc mà adapter cam kết, hoặc reject với lỗi mà caller phải xử lý. Bên trong đơn vị, dùng các hàm validate, tính phí và tạo kết quả thật. Thêm integration test cho chính adapter để kiểm JSON, kiểu dữ liệu và ánh xạ lỗi. Nếu thay mọi module bên trong thành mock trả dữ liệu đẹp, suite chỉ xác nhận các giả định có sẵn trong test.

Viết Arrange, Act, Assert đủ ngắn để người đọc thấy thứ tự. Arrange dựng dữ liệu và behavior của ranh giới. Act gọi entry point một lần. Assert đợi kết quả rồi đối chiếu đầu ra hoặc side effect công khai. Với dependency lỗi một lần rồi thành công, `mockRejectedValueOnce` và `mockResolvedValueOnce` mô tả hai phản hồi. Chỉ kiểm số lần gọi nếu chính sách retry hoặc chi phí bên ngoài khiến số lần đó là yêu cầu.

### Khi nào dùng, khi nào không

- Dùng unit test cho bảng quyết định nhiều nhánh, đặc biệt là giá trị sát ngưỡng, input rỗng và mã lỗi có hợp đồng.
- Dùng integration test cho wiring, serialize/parse, constraint và tương tác qua giao thức. Chọn fixture nhỏ mà dependency thật vẫn thực thi đúng phần rủi ro.
- Dùng fake timers khi hợp đồng có cơ chế chờ như debounce hoặc backoff. Với một phép tính ngày nhận timestamp đầu vào, truyền trực tiếp các mốc cần thử. I/O thật vẫn có vòng đời riêng dù test dùng đồng hồ giả.

### Hiểu lầm thường gặp

- `jest.spyOn` mặc định gọi implementation gốc. Muốn chặn tác vụ ngoài, thay implementation của spy hoặc tiêm stub.
- Line coverage cao cho biết dòng đã chạy. Kiểm riêng nhánh bị lỗi và chất lượng assertion trước khi kết luận suite bảo vệ hợp đồng.
- `async` trên callback test chỉ làm Jest chờ Promise mà callback đó trả về. Một assertion Promise tách rời vẫn cần `await` hoặc `return`.

## internals

Xét một suite Jest 30 chạy test môi trường Node, dự án CommonJS có `babel-jest` và dùng preset mặc định của Jest. Native ESM đi theo đường khác ở bước nạp module.

| Bước | Jest hoặc runtime làm gì | Điều cần kiểm khi debug |
|---|---|---|
| 1. Transform file | Babel plugin của Jest đưa lời gọi `jest.mock` đủ điều kiện lên trước phần nạp module | Xem transformer thực tế và phạm vi khai báo của biến dùng trong factory |
| 2. Nạp test và dependency | Lệnh mock đăng ký factory. Khi module mocked được yêu cầu, Jest lấy mock thay cho module thật | Kiểm import sớm trong setup file, tên module và module đã được nạp |
| 3. Thu thập test | Callback `describe` chạy để đăng ký hook và test | Đặt việc tạo fixture có side effect trong hook hoặc thân test |
| 4. Chạy một test | Jest đợi callback đồng bộ kết thúc, Promise được trả về settle, hoặc callback `done` tùy chữ ký | Trả về hoặc await `.resolves` và `.rejects`. Chọn một cách báo hoàn tất |
| 5. Dọn trạng thái | Hook có thể khôi phục spy và chuyển lại đồng hồ thật | Kiểm xem test thay lời gọi, implementation, property hay timer để dọn đúng thứ |

Lệnh `jest.mock` đăng ký module, còn factory tạo giá trị mock lúc module được yêu cầu. Việc biến tên bắt đầu bằng `mock` được plugin cho qua kiểm tra truy cập biến ngoài scope trong một số trường hợp vẫn chịu quy tắc khởi tạo của JavaScript. Đọc một `const mockClient` trong factory trước initializer vẫn có thể ném `ReferenceError`. Tạo đối tượng giả trong factory rồi lấy nó qua `require` là một cách tránh lệ thuộc thứ tự đó. `jest.doMock` cho phép đăng ký tại thời điểm gọi khi test cần tự kiểm soát thứ tự, và module dưới test cần được nạp sau đó trong registry thích hợp. Với native ESM, static import được liên kết và dependency được đánh giá trước thân module test. Để mock đích ESM, đăng ký factory bằng API thử nghiệm `jest.unstable_mockModule` rồi nạp module cần test bằng dynamic `import()`. Với đích CommonJS, dùng `jest.mock` và nạp sau khi đã đăng ký. [Jest, The Jest Object](https://jestjs.io/docs/jest-object), [Jest, ECMAScript Modules](https://jestjs.io/docs/ecmascript-modules)

`jest.useFakeTimers()` trong chế độ modern thay thế một nhóm API timer và clock. `advanceTimersByTime` tiến đồng hồ giả và xử lý timer đến hạn theo thao tác đồng bộ. Với callback timer có `await`, dùng `await jest.advanceTimersByTimeAsync(ms)` để runner cho Promise callback có cơ hội chạy khi tiến thời gian, rồi đợi Promise của hành vi cần kiểm. API async đó không hỗ trợ legacy fake timers. Event loop thật xem bài 1.3. [Jest, Timer Mocks](https://jestjs.io/docs/timer-mocks), [Jest, Fake Timers](https://jestjs.io/docs/jest-object#fake-timers)

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ «runner → module → test → assertion». Trong Jest, resolver, transform, module registry và test environment quyết định module nào được nạp và mock có hiệu lực ở đâu. Hoisting ở đây là hành vi của transform được cấu hình, còn TDZ và thứ tự đánh giá ESM do JavaScript quy định. Đồng hồ giả giúp chạy timer mà không chờ thời gian thực. Một request mạng hoặc query DB vẫn cần được thay ở ranh giới hoặc đợi hoàn tất theo giao thức của nó.

## workflow

```flow
title: Chọn test cho thay đổi phí giao hàng
Đọc hợp đồng | Ghi kết quả ở ngay dưới và đúng ngưỡng miễn phí.
Khoanh ranh giới | Xác định phần chọn phí và phần lấy cấu hình từ dịch vụ ngoài.
Dựng fixture | Truyền cấu hình giả ở unit test và JSON đại diện ở test adapter.
Chạy entry point | Gọi hàm giá đơn rồi đợi kết quả hoặc lỗi.
Soi đường thất bại | Thử đổi toán tử ở ngưỡng và xem assertion báo giá trị nào sai.
```

Đọc từ trên xuống. Sau bước khoanh ranh giới, hỏi thêm test nào phát hiện được việc đổi tên trường phía cung cấp. Unit test có cấu hình giả có thể xanh trong tình huống đó, nên đặt thêm test adapter ở chỗ parse JSON thật. Khi test lỗi, đọc giá trị expected và received trước khi sửa fixture. Nếu fixture chưa đi tới nhánh định kiểm, sửa cách dựng input rồi chạy lại.

## code

### Ví dụ 1: Kiểm quy tắc tại ngưỡng miễn phí

Quy tắc dùng đơn vị nhỏ nhất của tiền tệ. Hai đầu vào sát nhau giúp lộ lỗi đổi `>=` thành `>`.

```js run
import assert from "node:assert/strict";

function quotedTotal(subtotal, policy) {
  return subtotal + (subtotal >= policy.freeFrom ? 0 : policy.fee);
}

const policy = { freeFrom: 10000, fee: 500 };
for (const [subtotal, total] of [[9999, 10499], [10000, 10000]]) {
  assert.equal(quotedTotal(subtotal, policy), total);
  console.log(subtotal, total);
}
```
```output
9999 10499
10000 10000
```

Test dựng policy, gọi hàm báo giá và đối chiếu giá cuối theo hai ví dụ nghiệp vụ. Đổi cách tính nội bộ vẫn hợp lệ nếu các kết quả được giữ. Block dùng Node assert để chạy trực tiếp. Trong Jest có thể dùng `test.each` với hai hàng và `toBe`.

**Lỗi thường gặp** Chọn cả hai đầu vào cách xa ngưỡng nên lỗi toán tử tại điểm bằng không bị phát hiện.

**Ứng dụng production** Dùng bảng input/output nhỏ cho từng chính sách phí, ưu tiên các giá trị biên và mã lỗi caller có xử lý riêng.

### Ví dụ 2: Kiểm tích hợp adapter với lớp tính giá

Http client được thay ở biên. Hàm đọc JSON và hàm áp dụng phí vẫn chạy thật. Chạy dưới Node 22, nơi có `Response`.

```js run
import assert from "node:assert/strict";

async function loadRate(request) {
  const response = await request("/rates");
  if (!response.ok) throw new Error("RATE_UNAVAILABLE");
  const { fee_cents: fee } = await response.json();
  if (!Number.isInteger(fee)) throw new Error("INVALID_RATE");
  return fee;
}

async function quote(subtotal, request) {
  return subtotal + await loadRate(request);
}

const request = async () => Response.json({ fee_cents: 500 });
const total = await quote(10000, request);
assert.equal(total, 10500);
console.log("total:", total);
```
```output
total: 10500
```

Adapter đọc body rồi chuyển tên trường wire thành số dùng trong nghiệp vụ. `quote` cộng kết quả sau khi Promise hoàn tất. Bài test kiểm phần tích hợp adapter và service, còn kết nối TCP và server bên ngoài nằm ngoài phạm vi fixture.

**Lỗi thường gặp** Stub luôn `loadRate`, rồi nghĩ suite đã kiểm `fee_cents`.

**Ứng dụng production** Giữ fixture JSON khớp với contract phía cung cấp. Nếu lỗi nằm ở header, URL hoặc middleware HTTP, thêm test ở lớp có chạy phần đó.

### Ví dụ 3: Module mock được đăng ký trước require

Dùng Jest 30 trong thư mục CommonJS không có `"type": "module"`, cài `jest@30 babel-jest@30 @babel/core`. Đặt hai file bên dưới vào cùng thư mục và chạy `npx jest --config '{}' --runInBand send.test.js`. `babel-jest` mặc định xử lý file `.js` và chèn preset của Jest.

```js
// gateway.js
exports.send = async () => { throw new Error("network unavailable"); };
```

```js
// send.test.js
const { send } = require("./gateway");

jest.mock("./gateway", () => ({
  send: jest.fn().mockResolvedValue({ id: "receipt-1" }),
}));

test("returns receipt id", async () => {
  await expect(send({ orderId: 7 })).resolves.toEqual({ id: "receipt-1" });
});
```

Kết quả mong đợi là một test pass. Transform đưa đăng ký mock lên trước `require`. Lúc `require` chạy, factory dựng mock và biến `send` nhận hàm giả. Đây là phép thử cơ chế module mock. Với kiểm thử nghiệp vụ, hãy gọi module sử dụng gateway và assert đầu ra mà caller quan sát.

**Lỗi thường gặp** Lấy vị trí nhìn thấy trong file làm thứ tự thực thi, rồi áp cùng mẹo cho native ESM.

**Ứng dụng production** Dùng module mock để cách ly module client khó tiêm qua tham số. Giữ factory nhỏ và xác định chính xác module nào đã bị setup nạp.

### Ví dụ 4: Tiến đồng hồ qua timer được đặt sau một await

Lưu block vào một file test CommonJS dưới Jest 30. Hành vi cần giữ là trả mã chỉ sau khi policy đã được tải và khoảng chờ kết thúc.

```js
async function requestAfterDelay(loadDelay, send) {
  const delay = await loadDelay();
  await new Promise((resolve) => setTimeout(resolve, delay));
  return send();
}

afterEach(() => jest.useRealTimers());

test("returns the receipt after the configured delay", async () => {
  jest.useFakeTimers();
  const send = jest.fn().mockResolvedValue("receipt-1");
  const receipt = requestAfterDelay(async () => 100, send);
  await jest.advanceTimersByTimeAsync(99);
  expect(send).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await expect(receipt).resolves.toBe("receipt-1");
});
```

Kết quả mong đợi là test pass. Bước async đầu cho continuation của `loadDelay` đặt timer trước khi đồng hồ tiến đến 99. Mốc kế tiếp giải phóng timer và hàm tiếp tục gọi `send`. Sau test, hook trả các API timer về đồng hồ thật.

**Lỗi thường gặp** Tiến đồng hồ đồng bộ ngay sau khi gọi hàm async. Timer còn chưa được đăng ký nên lần tiến đó không giải phóng Promise.

**Ứng dụng production** Kiểm các mốc trước và đúng hạn khi debounce, retry hoặc giới hạn tần suất là một cam kết với người dùng hoặc dịch vụ khác.

## comparison

| Phạm vi | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Unit với input thuần | Nhiều tổ hợp chạy nhanh, dễ đọc lỗi ở từng biên | Bỏ qua nối ghép ngoài đơn vị đã chọn | Làm tròn, tính phí, ánh xạ trạng thái |
| Integration với adapter thật | Phát hiện sai schema, parse hoặc wiring | Fixture phải bám hợp đồng và phải dọn phụ thuộc có trạng thái | Kiểm đường từ JSON đến kết quả nghiệp vụ |
| Integration với DB thật | Kiểm được hành vi transaction và constraint của DB | Chi phí khởi tạo, reset dữ liệu và cách ly khi chạy song song | Điều kiện uniqueness hoặc hành vi rollback |
| E2E qua trình duyệt | Kiểm được luồng người dùng qua nhiều lớp | Chi phí dựng môi trường và phân tích lỗi lớn hơn | Một luồng chính có rủi ro ở điểm nối UI/API, xem bài 9.2 |

| Công cụ thay thế | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `jest.fn` truyền vào | Ranh giới và behavior thấy ngay trong test | Cần interface hoặc tham số cho dependency | Client gửi request, clock, publisher |
| `jest.spyOn` | Có thể quan sát cùng một object đã tồn tại | Mặc định gọi thật và thay property đến lúc restore | Theo dõi hoặc thay một method trên adapter |
| `jest.mock` | Thay dependency được import trực tiếp | Phụ thuộc thứ tự nạp module và cấu hình transform | Cô lập client cấp module trong mã cũ |

## questions

### Q: Unit test là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: jest | project: -

**Ngắn:** Unit test kiểm một hành vi trong phạm vi nhỏ, ví dụ phí về 0 khi giá đơn vừa chạm ngưỡng. Tôi truyền input, gọi API của đơn vị rồi kiểm kết quả. Phạm vi có thể là một nhóm hàm nếu chúng cùng thực hiện một hành vi.

**Sâu:** Chọn đơn vị theo thứ test cần bảo vệ và thời gian khoanh lỗi. Một hàm parse nội bộ có thể chạy thật cùng service. Nếu đổi từ hai helper thành một helper mà kết quả vẫn đúng thì test nên tiếp tục xanh. Bẫy follow-up là đồng nhất một unit với đúng một method và mock mọi lời gọi còn lại.

### Q: Integration test là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: jest | project: -

**Ngắn:** Integration test chạy các thành phần thật qua một điểm nối. Ví dụ, tôi đưa JSON giống phản hồi của dịch vụ vào adapter rồi để service dùng kết quả đã parse. Test đó bắt được lỗi đọc sai tên trường mà unit test với dữ liệu đã parse bỏ qua.

**Sâu:** Phạm vi tùy rủi ro: lỗi mapping cần adapter thật, còn lỗi transaction cần DB thật. Có thể thay mạng phía ngoài mà vẫn kiểm tích hợp giữa adapter và service. Bẫy follow-up là nghĩ tên runner quyết định loại test. Cùng Jest có thể chạy cả hai loại.

### Q: Jest là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: jest | project: -

**Ngắn:** Jest là framework kiểm thử JavaScript. Nó tìm và chạy test, cung cấp `expect`, mock, fake timers và báo cáo coverage. Tôi chọn môi trường và dependency dựa vào hành vi cần kiểm, ví dụ môi trường Node khi test service.

**Sâu:** Runner quản lý vòng đời suite và hook, assertion kiểm hợp đồng, module system của Jest cho phép thay dependency ở lúc nạp. Các test có thể chạy với môi trường Node hoặc môi trường DOM được cấu hình. Bẫy follow-up: chạy với DOM mô phỏng chưa kiểm được hành vi layout và thao tác của trình duyệt thật.

### Q: Mock là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: jest | project: -

**Ngắn:** Mock là một cách thay dependency để test điều khiển phản hồi và, nếu cần, kiểm lời gọi. Ví dụ, tôi cho client gửi email trả thành công rồi kiểm service trả mã xác nhận. Nếu quy tắc cấm gửi hai lần, tôi kiểm luôn số lần gọi.

**Sâu:** Có thể dùng stub chỉ trả giá trị định trước, hoặc mock function có lịch sử đối số và kết quả. Với một thư viện tính toán thuần đáng tin cậy, chạy thật thường dễ bảo trì hơn. Bẫy follow-up: test dùng mock được định kiểu đúng vẫn có thể lệch JSON thật ngoài mạng.

### Q: Khi nào nên dùng fake timers?
> type: practical | difficulty: middle | priority: P1 | skills: jest | project: -

**Ngắn:** Tôi dùng fake timers khi chính thời điểm là một phần của yêu cầu, như chỉ retry sau 100 ms. Tôi tiến đến 99, kiểm chưa retry, rồi tiến thêm một và kiểm kết quả. Cuối test tôi trả đồng hồ về thật.

**Sâu:** Nếu timer được đặt sau một Promise hoặc callback có `await`, chọn API tiến clock async phù hợp và đợi đầu ra của tác vụ. Bẫy follow-up: tăng đồng hồ giả không làm query DB hoàn tất. DB vẫn phải hoàn tất theo I/O của nó.

### Q: Vì sao jest.mock đặt dưới require vẫn có thể có hiệu lực?
> type: mechanism | difficulty: middle | priority: P1 | skills: jest | project: -

**Ngắn:** Với cấu hình Babel của Jest có plugin hoist, lệnh đăng ký mock được chạy trước require dù viết bên dưới. Đến lúc require, Jest dùng factory đã đăng ký. Tôi sẽ kiểm transformer trước khi dựa vào thứ tự này.

**Sâu:** Một `const` dùng trong factory có thể còn ở TDZ khi factory được gọi. Với native ESM, static import được đánh giá trước thân test. Để mock một module ESM, đăng ký bằng `unstable_mockModule` rồi dùng dynamic import. Bẫy follow-up: tên bắt đầu bằng `mock` có thể qua kiểm tra của plugin nhưng không làm initializer chạy sớm.

### Q: clear, reset và restore mock khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: jest | project: -

**Ngắn:** Clear xóa lịch sử lời gọi và giữ implementation đang dùng. Reset còn xóa implementation giả đã cài. Restore đưa spy về method gốc, nên tôi dùng nó khi test đã thay method của một object thật.

**Sâu:** `mockReset` trên mock function đưa nó về implementation rỗng trả `undefined`. `restoreAllMocks` áp dụng cho spy tạo qua `jest.spyOn` và property được thay qua `jest.replaceProperty`. Bẫy follow-up: nếu tự gán `obj.method = jest.fn()`, cần giữ và khôi phục giá trị gốc bằng tay.

### Q: Một test từ chối đơn hàng nên kiểm bao nhiêu lời gọi?
> type: follow-up | difficulty: middle | priority: P1 | skills: jest | project: -

**Ngắn:** Tôi kiểm lỗi mà caller nhận. Nếu hợp đồng còn yêu cầu đơn bị từ chối không phát thông báo, tôi assert publisher chưa được gọi. Tôi để các lời gọi helper nội bộ thay đổi cùng cách triển khai.

**Sâu:** Hỏi «nếu lời gọi này đổi, user hoặc hệ thống ngoài có thấy hậu quả không?». Lệnh ghi và publish có thể là cam kết, kiểu traversal nội bộ thường chỉ là triển khai. Bẫy follow-up: assert publisher được gọi một lần trong nhánh lỗi có thể vô tình xác nhận chính side effect cần cấm.

### Q: Test async báo xanh dù API trả mã lỗi sai, bạn bắt đầu từ đâu?
> type: production | difficulty: middle | priority: P1 | skills: jest | project: -

**Ngắn:** Tôi kiểm test có await hoặc return assertion `.rejects` hay chưa. Sau đó tôi cố tình đổi mã expected để chắc chắn test đỏ ngay tại assertion. Nếu test vẫn xanh, tôi tìm nhánh return sớm hoặc assertion nằm trong callback chưa chạy.

**Sâu:** Với `try/catch` chỉ assert ở `catch`, Promise resolve có thể bỏ qua assertion. Dùng `await expect(promise).rejects.toMatchObject(...)` hoặc ràng buộc số assertion khi có lý do dùng callback. Bẫy follow-up: chỉ thêm `async` vào chữ ký test vẫn để Promise assertion chạy tách rời.

### Q: Coverage cao mà lỗi tính phí vẫn qua được, vì sao?
> type: production | difficulty: middle | priority: P1 | skills: jest | project: -

**Ngắn:** Có thể các dòng đã chạy nhưng test chọn sai input hoặc kiểm quá ít. Tôi mở report để xem nhánh nào đã chạy, rồi đọc expected có lấy từ hợp đồng không. Với ngưỡng miễn phí, tôi thêm trường hợp đúng ngưỡng để bắt lỗi toán tử.

**Sâu:** Line, branch và function coverage cho từng loại tín hiệu. Dù cả hai nhánh đều chạy, test có thể chỉ so kiểu số và bỏ lọt tổng tiền sai. Bẫy follow-up: tăng coverage bằng cách gọi hàm thêm một lần mà không kiểm giá trị nghiệp vụ vẫn để lỗi cũ lọt qua.

## cases

### Case: Đổi cách cộng phí làm mock helper chặn một refactor đúng
> group: testing | tech: jest | priority: P1 | project: -

#### Scenario
Case minh họa: Hàm báo giá nhận callback cộng phí. Người viết muốn thử bản refactor gọi trực tiếp phép cộng. Hợp đồng của hàm là trả đúng tổng tiền.

#### Symptom
Giá đơn vẫn là 10500. Test đòi callback được gọi và báo đỏ dù kết quả công khai đúng.

#### Root Cause
Assertion biến một bước triển khai nội bộ thành yêu cầu bắt buộc.

#### Reproduction
Chạy từng block trên Node. Cả hai dùng cùng hàm đã refactor. Bản trước ghi «test đỏ», bản sau xác nhận tổng tiền.

#### Debugging
So giá thực tế và bảng quy tắc. Dừng ở return rồi kiểm xem callback là tích hợp bên ngoài hay chỉ là một phép cộng trong quá trình refactor.

#### Tools
Node assert và debugger. Trong Jest, đọc dòng so sánh mock call count trong failure report.

#### Solution
Đổi assertion sang tổng tiền. Để callback tạm thời trong fixture để hai block chỉ khác điều kiện xác nhận.

#### Code Before
```js run
import assert from "node:assert/strict";
let calls = 0;
const add = (a, b) => { calls++; return a + b; };
const quote = (subtotal, _add) => subtotal + 500;
const total = quote(10000, add);
try {
  assert.equal(calls, 1);
  console.log("pass");
} catch {
  console.log("test đỏ");
}
```
```output
test đỏ
```

#### Code After
```js run
import assert from "node:assert/strict";
let calls = 0;
const add = (a, b) => { calls++; return a + b; };
const quote = (subtotal, _add) => subtotal + 500;
const total = quote(10000, add);
try {
  assert.equal(total, 10500);
  console.log("pass");
} catch {
  console.log("test đỏ");
}
```
```output
pass
```

#### Trade-off
Test theo kết quả cho phép đổi thuật toán. Nếu phép gọi có tác động quan sát được như ghi sổ, interaction cần một assertion riêng.

#### Prevention
Ghi tiêu chí chấp nhận trước khi viết test. Mỗi spy trong assertion cần chỉ được điều kiện nghiệp vụ tương ứng.

#### Interview Answer
Tôi sẽ kiểm tổng tiền mà caller nhận được. Nếu hai cách cộng ra cùng kết quả và phép cộng không tạo side effect, tôi cho phép đổi cách triển khai.

### Case: Nhánh đăng ký thành công làm phép thử reject xanh giả
> group: testing | tech: jest | priority: P1 | project: -

#### Scenario
Case minh họa: Input rỗng phải bị từ chối. Fixture mô phỏng một regression khi hàm lại resolve thành công.

#### Symptom
Test cũ xanh dù chưa hề chạy assertion kiểm lỗi.

#### Root Cause
Assertion nằm trong `catch`. Khi Promise resolve, test kết thúc bình thường.

#### Reproduction
Lưu từng block lần lượt vào `register.test.js` trong thư mục Jest 30 ở ví dụ 3. Chạy `npx jest --config '{}' --runInBand register.test.js` bằng Bash. Bản trước pass, bản sau đỏ và báo Promise đã resolve.

#### Debugging
Đặt breakpoint ở catch hoặc thêm `expect.assertions(1)` để xác nhận thân catch không chạy.

#### Tools
Jest failure report và matcher `rejects`.

#### Solution
Đặt assertion trực tiếp lên Promise để test thất bại khi Promise resolve hoặc reject với `message` khác chính xác giá trị mong đợi.

#### Code Before
```js
const register = async (_name) => ({ id: 1 });

test("rejects an empty name", async () => {
  try {
    await register("");
  } catch (error) {
    expect(error.message).toBe("NAME_REQUIRED");
  }
});
```

#### Code After
```js
const register = async (_name) => ({ id: 1 });

test("rejects an empty name", async () => {
  await expect(register("")).rejects.toMatchObject({ message: "NAME_REQUIRED" });
});
```

#### Trade-off
`toMatchObject` so khớp giá trị của các thuộc tính đã nêu. Nếu hợp đồng còn có `code` hoặc dữ liệu lỗi, thêm chúng vào object mong đợi. `toThrow("NAME_REQUIRED")` chỉ kiểm chuỗi con trong `message`.

#### Prevention
Thử cho implementation resolve và reject sai mã. Cả hai biến thể phải làm test đỏ trước khi sửa phần nghiệp vụ thật.

#### Interview Answer
Tôi sẽ để assertion bao cả Promise. Khi hàm resolve ngoài hợp đồng, Jest phải báo đỏ ngay, rồi tôi mới sửa logic validate.

### Case: Retry chưa được lên lịch khi test đã tiến đồng hồ
> group: testing | tech: jest | priority: P1 | project: -

#### Scenario
Case minh họa: Job đọc thời gian chờ bất đồng bộ rồi mới đặt timer thử lại.

#### Symptom
Jest báo test timeout dù code đã tiến đồng hồ hơn khoảng chờ yêu cầu.

#### Root Cause
Bước tiến đồng bộ diễn ra trước continuation của `await`. Khi continuation đặt timer, clock giả đã ở mốc 100 và timer mới đến hạn ở 200.

#### Reproduction
Chạy từng block trong Jest 30 ở chế độ fake timers modern. Bản trước hết 1000 ms theo timeout test, bản sau trả `"retried"`.

#### Debugging
Xem `jest.getTimerCount()` ngay trước lúc tiến clock, rồi quan sát thời điểm timer được đăng ký.

#### Tools
Jest timer API và breakpoint ngay sau `await`.

#### Solution
Dùng thao tác tiến clock async để continuation đã sẵn sàng có cơ hội đặt timer.

#### Code Before
```js
afterEach(() => jest.useRealTimers());

async function retry(loadDelay) {
  const delay = await loadDelay();
  await new Promise((resolve) => setTimeout(resolve, delay));
  return "retried";
}

test("finishes the scheduled retry", async () => {
  jest.useFakeTimers();
  const result = retry(async () => 100);
  jest.advanceTimersByTime(100);
  await expect(result).resolves.toBe("retried");
}, 1000);
```

#### Code After
```js
afterEach(() => jest.useRealTimers());

async function retry(loadDelay) {
  const delay = await loadDelay();
  await new Promise((resolve) => setTimeout(resolve, delay));
  return "retried";
}

test("finishes the scheduled retry", async () => {
  jest.useFakeTimers();
  const result = retry(async () => 100);
  await jest.advanceTimersByTimeAsync(100);
  await expect(result).resolves.toBe("retried");
}, 1000);
```

#### Trade-off
Async clock phù hợp với fixture có Promise ngắn. Với nguồn delay có I/O thật, kiểm soát việc Promise hoàn tất ở ranh giới riêng.

#### Prevention
Trong test timer, đánh dấu vị trí timer được đặt so với các điểm `await` và luôn khôi phục clock sau test.

#### Interview Answer
Tôi sẽ xem đồng hồ được tiến trước hay sau lúc timer xuất hiện. Ở đây hàm còn đợi policy, nên tôi cho Promise chạy trước khi clock tiến qua hạn.

### Case: Spy thay đồng tiền mặc định của test chạy sau
> group: testing | tech: jest | priority: P1 | project: -

#### Scenario
Case minh họa: Hai test trong một file dùng chung adapter cấu hình. Test đầu cần cấu hình riêng là JPY, test sau cần mặc định USD.

#### Symptom
Chạy riêng test mặc định thì xanh. Chạy cả file, test đó nhận JPY.

#### Root Cause
`clearAllMocks` chỉ xóa lịch sử mock. Method trên adapter vẫn là spy có implementation trả JPY.

#### Reproduction
Chạy từng bản bằng Jest 30, tắt các tùy chọn tự clear/reset/restore. Hai test tuần tự trong cùng file. Bản trước test thứ hai đỏ, bản sau cả hai xanh.

#### Debugging
So behavior của `config.currency` ở đầu test thứ hai với lúc mới tạo adapter. Kiểm tra hook teardown gọi API nào.

#### Tools
`jest.isMockFunction(config.currency)`, hook `afterEach` và chế độ chạy theo tên test.

#### Solution
Khôi phục method gốc ở cuối mỗi test dùng spy.

#### Code Before
```js
const config = { currency: () => "USD" };
const label = () => "Currency " + config.currency();
afterEach(() => jest.clearAllMocks());

test("uses project currency", () => {
  jest.spyOn(config, "currency").mockReturnValue("JPY");
  expect(label()).toBe("Currency JPY");
});

test("uses default currency", () => {
  expect(label()).toBe("Currency USD");
});
```

#### Code After
```js
const config = { currency: () => "USD" };
const label = () => "Currency " + config.currency();
afterEach(() => jest.restoreAllMocks());

test("uses project currency", () => {
  jest.spyOn(config, "currency").mockReturnValue("JPY");
  expect(label()).toBe("Currency JPY");
});

test("uses default currency", () => {
  expect(label()).toBe("Currency USD");
});
```

#### Trade-off
Restore phù hợp với spy trên object thật. Khởi tạo adapter riêng mỗi test giảm chia sẻ trạng thái nếu fixture cho phép tiêm dependency.

#### Prevention
Khi thêm spy vào object dùng chung, thêm teardown ở cùng phạm vi. Chạy cả file và thử chạy riêng test từng thất bại.

#### Interview Answer
Tôi sẽ kiểm teardown trước. Spy còn thay method dù lịch sử đã bị xóa. Sau khi restore method gốc, tôi chạy lại cả hai test để kiểm sự độc lập.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Jest | Technical Skills + Engineering Productivity | Engineering Productivity | Xây skill Claude Code và Codex chuyển test case theo chuẩn QC thành Jest test tự động. | Có minh chứng dự án | Nêu một test case đã chuyển thật, phần Arrange/Act/Assert và kiểu lỗi nó bắt được. Cơ chế fake timers và module mocking là kiến thức bổ trợ phỏng vấn. |

## english

### EN: What makes a good unit test?

**VI:** Điều gì làm một unit test tốt?

**Answer:** It checks one clear behavior with a small set of inputs. If the result changes in a wrong way, the test tells me which rule broke.

**Answer VI:** Test kiểm một hành vi rõ ràng bằng một tập input nhỏ. Nếu kết quả thay đổi sai, test chỉ cho tôi quy tắc nào bị vi phạm.

**Vocabulary:** behavior /bɪˈheɪvjɚ/ hành vi, rule /rul/ quy tắc

**Grammar:** `If + hiện tại đơn` nêu điều kiện có thể xảy ra.

### EN: When would you keep the real adapter in a test?

**VI:** Khi nào bạn giữ adapter thật trong test?

**Answer:** I would keep it when I want to check the shape of a response. I can give it a sample JSON response and see how the service uses it.

**Answer VI:** Tôi sẽ giữ adapter khi cần kiểm cấu trúc response. Tôi có thể đưa một phản hồi JSON mẫu vào rồi xem service dùng nó thế nào.

**Vocabulary:** adapter /əˈdæptɚ/ bộ chuyển tiếp, shape /ʃeɪp/ cấu trúc

**Grammar:** `When I want to check` nói điều kiện chọn adapter thật.

### EN: Where would you put a mock for an email service?

**VI:** Bạn đặt mock cho dịch vụ email ở đâu?

**Answer:** I would put it at the email client boundary. The service can build the real message, and the mock can record what it receives.

**Answer VI:** Tôi sẽ đặt mock ở ranh giới email client. Service có thể dựng nội dung thật, còn mock ghi nhận dữ liệu nhận được.

**Vocabulary:** message /ˈmɛsɪdʒ/ thông điệp, receive /rɪˈsiv/ nhận

**Grammar:** `What it receives` là cụm danh từ làm tân ngữ của `record`.

### EN: Why should you await an asynchronous assertion?

**VI:** Vì sao nên await một assertion bất đồng bộ?

**Answer:** The assertion finishes after the promise settles. Awaiting it tells Jest to wait for the result before it completes the test.

**Answer VI:** Assertion hoàn tất sau khi Promise có kết quả. Await assertion báo cho Jest đợi kết quả trước khi kết thúc test.

**Vocabulary:** asynchronous /eɪˈsɪŋkrənəs/ bất đồng bộ, settle /ˈsɛtəl/ đi vào trạng thái cuối

**Grammar:** `Awaiting it` dùng dạng V-ing làm chủ ngữ.

### EN: How do you test a retry delay without a real wait?

**VI:** Bạn kiểm khoảng chờ retry mà không chờ thật thế nào?

**Answer:** I use a fake clock and move it to just before the retry time. Then I move it to the retry time and check the outcome.

**Answer VI:** Tôi dùng đồng hồ giả và đưa nó tới ngay trước thời điểm retry. Sau đó tôi đưa clock đến đúng mốc đó và kiểm kết quả.

**Vocabulary:** retry /ˌriˈtraɪ/ thử lại, outcome /ˈaʊtˌkʌm/ kết quả

**Grammar:** `Just before` chỉ thời điểm ngay trước một mốc.

### EN: What does restoring a spy do?

**VI:** Restore spy làm gì?

**Answer:** It puts the original method back on the object. This lets the next test call the original method again.

**Answer VI:** Thao tác này đưa method gốc trở lại object. Test tiếp theo có thể gọi lại method gốc.

**Vocabulary:** restore /rɪˈstɔr/ khôi phục, original /əˈrɪdʒənəl/ ban đầu

**Grammar:** `Let + tân ngữ + động từ nguyên mẫu`, như `lets the next test call`.

## quick-review

### Key concepts

- Chọn ranh giới theo lỗi cần bắt. Kiểm ngưỡng phí bằng unit test. Kiểm tên trường JSON qua adapter thật. Chừa một số luồng người dùng cho E2E.
- Behavior có thể là giá trị, lỗi, trạng thái lưu hoặc side effect mà caller quan sát được. Số lần gọi helper chỉ có ý nghĩa nếu bản thân interaction là một phần hợp đồng.

### Mechanisms

- Jest đợi Promise do test trả về. Đặt `await` hoặc `return` trước assertion bất đồng bộ.
- Với Babel transform có plugin hoist, đăng ký `jest.mock` chạy trước module load. Với đích ESM, đăng ký `jest.unstable_mockModule` trước dynamic import.
- Clear xóa lịch sử, reset xóa cả implementation giả, restore đưa spy về method gốc. Fake timers modern có API tiến đồng hồ async.

### Common mistakes

- Dùng cùng hàm production để tính expected. Input đúng nhánh vẫn có thể cho test xanh với kết quả sai.
- Thay mọi lớp thành mock rồi dùng kết quả đó làm bằng chứng wiring hoạt động.
- Tiến timer khi callback sau `await` còn chưa đặt thời điểm chạy. Test có thể treo ở Promise chưa settle.

### Production solutions

- Đóng gói truy cập dịch vụ ngoài ở adapter. Dùng ít nhất một fixture kiểm đúng tên trường wire và đường lỗi dự kiến của adapter.
- Giữ test độc lập. Dựng dữ liệu riêng, khôi phục spy và timer trong teardown. Với DB thật, reset dữ liệu trong phạm vi test.

### Interview keywords

- Arrange/Act/Assert, observable behavior, boundary, fixture, spy, hoisted mock, modern fake timers, branch coverage.

### Câu hỏi đào sâu

- Một thay đổi chuyển gửi thông báo từ đồng bộ sang hàng đợi. Assertion đang kiểm lời gọi nào cần đổi để vẫn phản ánh đúng cam kết của service?
- Nếu `advanceTimersByTimeAsync` đã xong nhưng Promise nghiệp vụ còn pending, dependency nào đang giữ bước tiếp theo và bạn kiểm bằng gì?
