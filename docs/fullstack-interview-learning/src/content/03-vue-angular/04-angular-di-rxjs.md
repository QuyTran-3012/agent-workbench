Vì sao hai component inject cùng một service lại thấy hai giá trị khác nhau? Vì sao stream có dữ liệu nhưng giao diện chưa đổi? Hai câu hỏi buộc bạn chỉ ra injector đã cấp instance, subscription còn sống và điều kiện để Angular kiểm view. Dữ kiện Angular trong CV là các luồng thanh toán, nạp tiền ở Kardsys và các màn hình quản lý nuôi trồng thủy sản tại kỳ thực tập Tepbac.com.

## objectives

- Vẽ được ranh giới component, route, service và provider cho một feature Angular.
- Dự đoán được injector nào trả instance và phát hiện được provider vô tình che khuất provider cha.
- Phân biệt được Observable, subscription, producer và thời điểm kết thúc hoặc teardown.
- Chọn được `switchMap`, `mergeMap`, `concatMap` hoặc `exhaustMap` theo yêu cầu đồng thời.
- Giải thích được Angular lên lịch kiểm view bằng Zone.js hoặc thông báo zoneless và lúc `OnPush` được kiểm.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| dependency injection | /dɪˈpɛndənsi ɪnˈdʒɛkʃən/ | tiêm phụ thuộc | Framework phân giải token và cấp dependency |
| injector | /ɪnˈdʒɛktɚ/ | bộ cấp phụ thuộc | Giữ provider và instance theo scope |
| provider | /prəˈvaɪdɚ/ | cấu hình cấp phụ thuộc | Ánh xạ token sang lớp, giá trị, factory hoặc alias |
| observable | /əbˈzɝvəbəl/ | nguồn thông báo có thể đăng ký | Gửi giá trị, lỗi hoặc tín hiệu hoàn tất cho subscriber |
| subscription | /səbˈskrɪpʃən/ | lượt đăng ký | Quản lý một lượt quan sát và thao tác hủy nó |
| teardown | /ˈtɛrˌdaʊn/ | thao tác thu hồi | Giải phóng tài nguyên của execution khi subscription kết thúc |
| concurrency | /kənˈkɝənsi/ | xử lý đồng thời | Số inner subscription được phép cùng chạy |
| flattening | /ˈflætənɪŋ/ | làm phẳng stream | Chuyển stream sinh inner streams thành một stream kết quả |
| change detection | /tʃeɪndʒ dɪˈtɛkʃən/ | phát hiện thay đổi | Kiểm binding của view để cập nhật giao diện |
| signal | /ˈsɪɡnəl/ | tín hiệu | Giá trị reactive đọc được đồng bộ và ghi nhận nơi sử dụng |
| idempotency | /ˌaɪdəmˈpoʊtənsi/ | tính lũy đẳng | Thử lại cùng ý định mà không tạo thêm hiệu ứng nghiệp vụ |

## fundamentals

### WHAT: Ranh giới của một feature Angular

Component gồm class, template và metadata. Template binding đưa state vào view và chuyển sự kiện về class. Service phù hợp để đóng gói gọi API hoặc nghiệp vụ dùng chung. Router chọn view và có thể tải component bằng `loadComponent`, hoặc đặt provider cho một nhánh route. Trong app standalone, component khai báo trực tiếp template dependencies trong `imports`. Codebase dùng NgModule có thể khai báo component non-standalone trong module và cung cấp dependency theo cấu hình module. Trước khi sửa, xác định app bootstrap theo cách nào và provider thực sự nằm ở đâu. [Angular, Components](https://angular.dev/guide/components), [Angular, Route](https://angular.dev/api/router/Route)

### WHY: Cùng một token có thể ra các instance khác nhau

DI cho caller lấy dependency theo token. `@Injectable({ providedIn: 'root' })` cấp service theo root injector của app. Nếu component khai báo `providers: [CartDraft]`, injector của mỗi instance component có thể cấp `CartDraft` riêng cho subtree tương ứng và che provider có cùng token ở xa hơn. `InjectionToken<T>` dùng cho cấu hình hoặc hợp đồng kiểu interface, vì interface TypeScript bị xóa khi emit JavaScript. `useValue` cấp giá trị, `useClass` tạo qua một class, `useFactory` tính dependency, `useExisting` làm alias tới một token khác. [Angular, Dependency Providers](https://angular.dev/guide/di/dependency-injection-providers), [Angular, Hierarchical Injectors](https://angular.dev/guide/di/hierarchical-dependency-injection)

### HOW: Theo dòng dữ liệu từ event đến binding

RxJS dùng Observable để mô tả các thông báo `next`, `error`, `complete`. Một cold source như Observable từ `HttpClient` bắt đầu request khi subscribe. Nhiều lượt subscribe thường tạo nhiều request. Một `Subject` có thể phát cùng input tới các observer đã đăng ký. Observable có thể phát đồng bộ, như `of(1, 2)`, hoặc bất đồng bộ tùy producer. `error` và `complete` đều kết thúc một subscription. Unsubscribe dừng lượt đăng ký và chạy teardown mà source đã thiết lập. [RxJS, Observable](https://rxjs.dev/guide/observable), [Angular, Making Requests](https://angular.dev/guide/http/making-requests#http-observables)

Angular change detection kiểm các binding để đồng bộ view. Trong chế độ dùng Zone.js, Zone.js patch các API async như timer hoặc event listener. Khi các microtask trong zone đã xử lý hết ở thời điểm kiểm tra, tín hiệu `NgZone.onMicrotaskEmpty` cho Angular cơ hội chạy một lượt đồng bộ. Với zoneless, Angular lên lịch từ các thông báo như event của template, `markForCheck` (cả khi gọi qua `AsyncPipe`) hoặc cập nhật signal đang được template đọc. Zoneless là mặc định từ Angular 21. Từ Angular 22, `OnPush` là chiến lược kiểm view mặc định. Hỏi app lên lịch khi nào, rồi hỏi view nào được kiểm trong lượt đó. [Angular 20.2, NgZone change detection scheduler](https://github.com/angular/angular/blob/20.2.0/packages/core/src/change_detection/scheduling/ng_zone_scheduling.ts), [Angular, Zoneless](https://angular.dev/guide/zoneless), [Angular, Skipping Component Subtrees](https://angular.dev/best-practices/skipping-subtrees)

Nếu cần ôn reactivity hoặc store của Vue trước khi so hai framework, xem bài 3.1 về Proxy, `computed` và lịch chạy watcher, bài 3.2 về destructure props từ Vue 3.5 và bài 3.3 về Vuex 4 và Pinia.

### Khi nào dùng, khi nào không

- Cấp service ở root cho state cần dùng chung trong app. Cấp theo component khi mỗi instance cần draft riêng. Cấp theo route khi dependency chỉ thuộc nhánh route đó. Tránh giữ dữ liệu người dùng quá phạm vi cần thiết.
- Dùng RxJS cho chuỗi sự kiện, async và chính sách đồng thời. Dùng signal cho giá trị hiện tại như bộ lọc đã chọn, với `computed` cho dữ liệu dẫn xuất đồng bộ. Có thể đọc một Observable trong view qua `AsyncPipe` hoặc chuyển bằng `toSignal` một lần rồi dùng lại signal đó. [Angular, RxJS Interop](https://angular.dev/ecosystem/rxjs-interop)
- Dùng `switchMap` khi chỉ kết quả mới nhất còn giá trị. Với thao tác ghi, chọn dựa vào việc giữ thứ tự, giữ mọi thao tác hay bỏ lần bấm trong lúc bận. Hủy subscription ở trình duyệt vẫn có thể xảy ra sau khi server đã xử lý ghi.

### Hiểu lầm thường gặp

- Một lượt change detection đi qua cây không đồng nghĩa mọi component đều render lại. Nhánh `OnPush` sạch có thể được bỏ qua. Kết quả còn tùy nguồn đánh dấu view, vị trí event và input mà binding cập nhật.
- Signal mặc định so giá trị bằng `Object.is`. Sửa object bên trong rồi ghi lại cùng reference không tạo thông báo thay đổi theo phép so đó. Dùng phép cập nhật trả object mới khi cần thông báo theo cách mặc định.
- Với `inject()`, constructor và field initializer của class do Angular tạo có injection context. Gọi trần trong `ngOnInit` thường nằm ngoài context. Truyền dependency đã inject nếu callback cần dùng nó. [Angular, Signals](https://angular.dev/guide/signals), [Angular, Injection Context](https://angular.dev/guide/di/dependency-injection-context)

## internals

Xét một màn hình tra người nhận. Component inject service, chuyển chuỗi tìm thành request và render kết quả mới nhất.

| Bước | Ai làm gì | Kết quả quan sát được |
|---|---|---|
| 1. Tạo view | Angular tra token từ các `ElementInjector` liên quan, rồi tới cây `EnvironmentInjector` nếu cần | Provider gần hơn có thể cấp instance khác |
| 2. Đăng ký stream | `AsyncPipe` subscribe khi nhận Observable để hiển thị | Cold source có thể bắt đầu công việc cho mỗi subscription |
| 3. Nhập từ khóa | Handler đẩy term vào stream. `switchMap` hủy inner cũ rồi subscribe inner mới | Kết quả inner cũ đến sau sẽ không đi tới view qua pipeline đó |
| 4. Nhận kết quả | AsyncPipe giữ giá trị mới và đánh dấu view qua `markForCheck` | Angular có thông báo cần kiểm view đang đọc giá trị |
| 5. Tháo view | AsyncPipe unsubscribe. Unsubscribe truyền xuống các inner đang chạy | Tài nguyên được thu hồi theo teardown của source |

Tra token mặc định bắt đầu theo nơi yêu cầu. Provider trong `ElementInjector` phục vụ component và các consumer nhìn thấy provider đó. `viewProviders` giới hạn cho view của component, có thể làm projected content thấy provider khác với view con. Provider của route tạo ranh giới `EnvironmentInjector`. Một service được tạo ở root vẫn lấy dependency theo context tạo của nó, kể cả khi component gọi service từ route có override. [Angular, Hierarchical Injectors](https://angular.dev/guide/di/hierarchical-dependency-injection), [Angular, AsyncPipe](https://angular.dev/api/common/AsyncPipe)

Về `OnPush`, Angular có thể kiểm component khi binding của cha cấp input mới, khi xử lý event trong nhánh, khi view được đánh dấu bằng `markForCheck` hoặc khi signal đã đọc trong template đổi. Với object input, sửa lồng rồi giữ nguyên danh tính có thể khiến một con `OnPush` giữ kết quả cũ. Event ở chính con có thể vô tình che lỗi bằng cách làm con được kiểm. `detectChanges()` yêu cầu kiểm cục bộ ngay. `markForCheck()` báo view cần được xét ở lượt đồng bộ giao diện thích hợp. Trong ví dụ signal ở dưới, Angular ghi nhận view đang đọc signal dẫn xuất. Nếu phép tính trong `computed` rẽ nhánh, những signal được đọc thực sự trong lượt tính gần nhất mới là dependencies của nó. [Angular, Skipping Component Subtrees](https://angular.dev/best-practices/skipping-subtrees), [Angular, ChangeDetectorRef](https://angular.dev/api/core/ChangeDetectorRef), [Angular, Signals](https://angular.dev/guide/signals)

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ hai cây khi debug, một cây để tìm provider và một cây để theo việc kiểm view. Angular còn có các quy tắc về logical view, projection và cờ phân giải như `self` hay `skipSelf`. Trong RxJS, các operator quản lý subscription của inner source. Unsubscribe với `HttpClient` có thể abort request đang diễn ra. Với Promise đã bắt đầu, unsubscribe chỉ ngừng chuyển kết quả qua subscription nếu không có cơ chế hủy riêng. Quy tắc cập nhật nghiệp vụ ở server phải được đảm bảo ở server. [Angular, Hierarchical Injectors](https://angular.dev/guide/di/hierarchical-dependency-injection), [Angular, Making Requests](https://angular.dev/guide/http/making-requests#http-observables), [RxJS 7.8.2, switchMap](https://github.com/ReactiveX/rxjs/blob/7.8.2/src/internal/operators/switchMap.ts)

## workflow

```seq
title: Luồng tra người nhận khi từ khóa thay nhanh
actors: Input | Stream | HTTP | View
Input -> Stream: nhập an rồi anna
Stream -> HTTP: subscribe request an
Stream -> HTTP: unsubscribe an rồi subscribe anna
HTTP --> Stream: trả danh sách anna
Stream -> View: AsyncPipe nhận danh sách và đánh dấu view
```

Đọc từ trên xuống. Hãy tìm riêng mốc term đi vào pipeline, mốc request bắt đầu và mốc binding được kiểm. Nếu Network thấy request mới nhưng view cũ, kiểm thứ tự phản hồi, operator và nguồn mà template đang đọc. Nếu hai vùng đọc lệch nhau ngay khi khởi tạo, so danh tính service trước khi nhìn change detection.

## code

### Ví dụ 1: Component hiển thị signal dẫn xuất

Dùng làm `main.ts` trong app Angular standalone có thẻ `app-root`. Ví dụ đặt `OnPush` tường minh để dùng được cả với các phiên bản chưa lấy chiến lược đó làm mặc định. API `provideZonelessChangeDetection()` ổn định từ Angular 20.2. [Angular, provideZonelessChangeDetection](https://angular.dev/api/core/provideZonelessChangeDetection)

```ts
import {
  ChangeDetectionStrategy, Component, computed,
  provideZonelessChangeDetection, signal,
} from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";

@Component({
  selector: "app-root",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<button (click)="increment()">Thêm</button><p>{{ label() }}</p>',
})
class App {
  readonly quantity = signal(0);
  readonly label = computed(() => "Số lượng: " + this.quantity());

  increment() {
    this.quantity.update(n => n + 1);
  }
}

bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] });
```

Màn hình hiện `Số lượng: 0`, rồi `Số lượng: 1` sau một lần bấm. Template đọc `label()`, còn computed đọc `quantity()`. Phép update làm giá trị dẫn xuất mất hiệu lực. Khi Angular kiểm view, template lấy giá trị mới. Event template cũng là một thông báo trong chế độ zoneless.

**Lỗi thường gặp** Bind `label` thay vì gọi `label()`, hoặc đọc signal một lần thành field thường và mong field tự đổi.

**Ứng dụng production** Giữ số lượng và nhãn dẫn xuất trong cùng view. Với dữ liệu từ stream, chuyển qua một điểm đọc rõ như AsyncPipe hoặc một `toSignal` được dùng lại.

### Ví dụ 2: Cùng cold Observable, hai lần thực thi

Chạy ESM với RxJS 7. Đếm số lần producer chạy bằng `defer`.

```js
import { defer, of } from "rxjs";

let calls = 0;
const result$ = defer(() => of(++calls));

result$.subscribe(value => console.log("first", value));
result$.subscribe(value => console.log("second", value));
```

Output lần lượt là `first 1` và `second 2`. Mỗi `subscribe` vào `defer` mới gọi factory, và `of` phát đồng bộ rồi complete. Việc đặt hậu tố `$` chỉ là quy ước đặt tên.

**Lỗi thường gặp** Dùng nhiều biểu thức AsyncPipe riêng cho cùng nguồn cold rồi bất ngờ thấy nhiều request. Có thể bind kết quả một lần rồi tái sử dụng trong template.

**Ứng dụng production** Khi chia sẻ nguồn thật, cần chọn khi nào giữ giá trị, khi nào ngắt source và khi nào tải lại. Đừng dùng một cache không có giới hạn vòng đời cho dữ liệu theo người dùng.

### Ví dụ 3: Hủy lượt nghe phải gỡ tài nguyên của producer

Đoạn JS thuần cô lập phần setup và teardown của một producer dùng DOM event. Hàm trả về có vai trò như thao tác unsubscribe. RxJS còn có hợp đồng cho nhiều observer, `error` và `complete`.

```js run
function listen(target, emit) {
  const controller = new AbortController();
  const onStatus = () => emit("status changed");
  target.addEventListener("status", onStatus, { signal: controller.signal });
  return () => controller.abort();
}

const bus = new EventTarget();
const unsubscribe = listen(bus, value => console.log(value));
bus.dispatchEvent(new Event("status"));
unsubscribe();
bus.dispatchEvent(new Event("status"));
console.log("closed");
```
```output
status changed
closed
```

`listen` tạo controller riêng cho một lượt nghe. Dispatch đầu gọi listener đồng bộ. `abort()` làm `EventTarget` gỡ listener của lượt đó, nên lần dispatch sau không còn chuyển giá trị. Nếu bọc API này bằng `new Observable(...)`, hàm producer có thể trả chính hàm cleanup để RxJS gọi khi thu hồi subscription. [RxJS, Observable disposal](https://rxjs.dev/guide/observable#disposing-observable-executions)

**Lỗi thường gặp** Bọc API đăng ký callback trong Observable nhưng bỏ qua bước gỡ listener của API gốc. Subscriber đóng rồi, nguồn vẫn giữ listener và có thể tiếp tục làm việc.

**Ứng dụng production** Với adapter cho thư viện biểu đồ hoặc SDK, kiểm số listener trước khi mount, sau khi mount và sau khi rời view.

## comparison

| Operator | Nếu outer phát B lúc inner A đang chạy | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|---|
| `switchMap` | Unsubscribe A, subscribe B | Kết quả cũ không thể về sau B qua subscription cũ | Bỏ kết quả A. Hủy phía client không hoàn tác server | Tìm kiếm khi term mới thay thế term cũ |
| `mergeMap` | Chạy B song song nếu chưa chạm giới hạn concurrency, nếu chạm thì xếp chờ | Giữ công việc độc lập và tận dụng đồng thời | Kết quả có thể đảo thứ tự. Concurrency cap vẫn có thể để hàng đợi tăng | Tải độc lập nhiều mục với giới hạn phù hợp |
| `concatMap` | Xếp B chờ A complete | Giữ thứ tự thực thi inner theo input | Inner không kết thúc sẽ chặn hàng đợi | Ghi tuần tự các thao tác cần đúng thứ tự |
| `exhaustMap` | Bỏ B khi A còn chạy | Giữ lượt đầu và chặn các lần bấm dư trong cùng stream | Làm mất input mới, kể cả input khác có ý nghĩa | Chặn submit lặp khi đang xử lý |

Với lỗi inner chưa được xử lý, pipeline có thể kết thúc trước khi chuyển tới input kế tiếp. Chọn vị trí `catchError` theo ý định tiếp tục hay kết thúc outer. [RxJS 7.8.2, mergeMap](https://github.com/ReactiveX/rxjs/blob/7.8.2/src/internal/operators/mergeMap.ts), [RxJS 7.8.2, concatMap](https://github.com/ReactiveX/rxjs/blob/7.8.2/src/internal/operators/concatMap.ts), [RxJS 7.8.2, exhaustMap](https://github.com/ReactiveX/rxjs/blob/7.8.2/src/internal/operators/exhaustMap.ts)

| Nguồn đọc trong view | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Observable với AsyncPipe | Xử lý đăng ký, đổi nguồn và thu hồi lúc view bị hủy | Cần quản lý số lần subscribe và trạng thái trước emission đầu | Dữ liệu API hoặc chuỗi sự kiện async |
| Signal với computed | Đọc đồng bộ, template theo dõi nơi dùng, cache giá trị dẫn xuất | Cần mô hình hóa riêng loading, lỗi và chính sách xử lý các tác vụ chồng nhau | UI state và giá trị dẫn xuất đồng bộ |
| Subscribe trực tiếp | Điều khiển rõ callback và side effect từ class | Phải quản vòng đời và thông báo thay đổi view khi tự ghi field | Side effect không biểu diễn bằng một binding trực tiếp |

## questions

### Q: Dependency Injection trong Angular là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: angular | project: -

**Ngắn:** Angular nhận token, tìm provider phù hợp rồi cấp dependency cho component hoặc service. Tôi có thể thay cách tạo hoặc thay implementation trong cấu hình mà không phải sửa chỗ sử dụng.

**Sâu:** Một class có thể làm token. Với interface bị xóa ở runtime, khai báo `InjectionToken` và provider tạo giá trị tương ứng. **Bẫy follow-up.** `useExisting` trả cùng instance với token đích. Hai provider dùng `useClass` riêng có thể tạo hai instance dù cùng class.

### Q: Observable khác Promise thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: angular | project: -

**Ngắn:** Promise settle một lần. Observable có thể phát nhiều giá trị hoặc kết thúc mà chưa phát giá trị nào. Với nguồn cold, subscribe mới khởi động công việc. Hủy subscription sẽ chạy phần thu hồi mà nguồn hỗ trợ.

**Sâu:** Promise executor chạy khi tạo Promise. Một Observable có thể bọc công việc đã bắt đầu hoặc nối tới nguồn hot, nên cần xem nguồn cụ thể để nói về thời điểm bắt đầu và chia sẻ. **Bẫy follow-up.** `from(promise)` không biến Promise đang chạy thành công việc có thể tự hủy.

### Q: Change detection trong Angular là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: angular | project: -

**Ngắn:** Đó là lượt Angular kiểm binding của view và cập nhật chỗ cần đổi. Khi debug, tôi tách câu hỏi Angular có nhận tín hiệu cần kiểm hay chưa và view đích có được xét trong lượt đó hay chưa.

**Sâu:** Ứng dụng dùng Zone.js và ứng dụng zoneless có thể lên lịch theo cơ chế khác nhau. `OnPush` quyết định điều kiện kiểm view trong cây. **Bẫy follow-up.** Log thấy class field đổi chỉ chứng minh dữ liệu trong class đã đổi, chưa chứng minh template đã được đánh giá lại.

### Q: OnPush hoạt động thế nào?
> type: fundamental | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** Angular có thể bỏ qua nhánh OnPush còn sạch. Tôi kỳ vọng view được kiểm khi nó nhận input mới qua binding, có event liên quan, được đánh dấu kiểm hoặc có signal đang được template đọc vừa đổi.

**Sâu:** Angular 22 dùng OnPush mặc định. Với phiên bản cũ, nên kiểm metadata thay vì giả định. **Bẫy follow-up.** Cùng object input bị sửa lồng chưa tạo input mới. Nếu event xảy ra trong chính component đó, event vẫn có thể khiến nó được kiểm và che lỗi.

### Q: Zone.js có vai trò gì trong Angular?
> type: mechanism | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** Với app dùng Zone.js, nó theo dõi các tác vụ async đã patch, còn Angular dùng tín hiệu của NgZone để biết lúc có thể kiểm giao diện. Với app zoneless, Angular dựa vào các thông báo của core như signal, event template và markForCheck.

**Sâu:** Nếu thư viện bên thứ ba tạo nhiều timer mà UI không cần cập nhật, trong app dùng zone có thể khởi tạo nó bằng `runOutsideAngular` rồi đưa thông báo cần render về đúng chỗ. **Bẫy follow-up.** Chuyển mặc định sang zoneless từ Angular 21 không đồng nghĩa mọi app đã nâng cấp đều bỏ cấu hình dùng zone. [Angular, Zone Pollution](https://angular.dev/best-practices/zone-pollution)

### Q: Lazy-load một route có tự tạo bản riêng của service root không?
> type: practical | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** Nếu route chỉ lazy-load component, Angular vẫn có thể lấy cùng service từ root. Nếu tôi cần state riêng cho một nhánh, tôi khai provider cho nhánh đó rồi kiểm nơi những consumer thực sự inject service.

**Sâu:** `loadComponent` hoãn tải component. `Route.providers` tạo một `EnvironmentInjector` cho route và các route con. Hai cấu hình giải quyết hai việc khác nhau. **Bẫy follow-up.** Provider cấp route chưa chắc tạo instance mới mỗi lần điều hướng quay lại. Với draft cần theo đúng vòng đời view, kiểm scope của component và chiến lược reuse route. [Angular, Route](https://angular.dev/api/router/Route)

### Q: switchMap và mergeMap khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** SwitchMap giữ inner mới nhất bằng cách unsubscribe inner trước. MergeMap giữ nhiều inner cùng chạy, nên kết quả có thể về khác thứ tự input. Tôi chọn theo việc kết quả cũ còn có ý nghĩa hay không.

**Sâu:** Typeahead thường dùng switchMap vì term mới thay thế term cũ. Với nhiều yêu cầu độc lập, mergeMap có thể giới hạn concurrency. **Bẫy follow-up.** MergeMap vẫn có thể xếp chờ khi đạt giới hạn. Nó không tự biến dữ liệu từ API thành kết quả theo thứ tự nhập.

### Q: Khi nào chọn concatMap hoặc exhaustMap cho nút gửi?
> type: production | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** Nếu mọi ý định cần được xử lý theo thứ tự, tôi xếp hàng bằng concatMap. Nếu chỉ muốn thực hiện cú bấm đầu và bỏ bấm lặp trong lúc bận, tôi dùng exhaustMap. Tôi cần xác nhận cú bấm thứ hai có phải thao tác mới hợp lệ hay không.

**Sâu:** ConcatMap chờ inner trước complete. ExhaustMap bỏ input mới lúc đang có inner. Với thao tác thanh toán, kiểm soát này chỉ có phạm vi stream của client. **Bẫy follow-up.** Reload, nhiều tab hoặc retry sau timeout vẫn cần kiểm soát ở API, chẳng hạn idempotency key theo cùng ý định.

### Q: Khi rời route, bạn dọn subscription như thế nào?
> type: practical | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** Nếu chỉ dùng giá trị để render, tôi dùng AsyncPipe để view sở hữu subscription. Nếu cần subscribe trong class, tôi dùng takeUntilDestroyed với đúng vòng đời hoặc lưu subscription để hủy ở nơi chịu trách nhiệm.

**Sâu:** `takeUntilDestroyed()` lấy `DestroyRef` từ injection context. Khi gọi ngoài context, truyền `DestroyRef` đã inject. Đặt operator dọn sau phép flatten nếu mục tiêu là unsubscribe cả inner còn chạy. **Bẫy follow-up.** `takeUntilDestroyed` gắn với service root có tuổi thọ khác với component route. Nếu chiến lược reuse tách view để lưu lại, view vẫn sống và các subscription gắn với lúc hủy view có thể tiếp tục chạy sau khi điều hướng. [Angular, takeUntilDestroyed](https://angular.dev/api/core/rxjs-interop/takeUntilDestroyed), [Angular, Route reuse strategy](https://angular.dev/guide/routing/customizing-route-behavior#route-reuse-strategy)

### Q: Signals có thay thế RxJS không?
> type: follow-up | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** Tôi dùng signal cho giá trị hiện tại mà view cần đọc, như lựa chọn hoặc bộ đếm. Tôi vẫn dùng RxJS khi cần điều phối request, hủy lượt cũ hoặc xếp hàng nhiều thao tác. Kết quả stream có thể đưa sang signal nếu view cần đọc kiểu đó.

**Sâu:** Signal đọc đồng bộ và computed cache giá trị dẫn xuất. Observable mô tả các thông báo theo thời gian. `toSignal` subscribe ngay khi được tạo và thường thu hồi theo context sở hữu. **Bẫy follow-up.** Tạo `toSignal` nhiều lần cho một nguồn cold có thể tạo nhiều subscription và nhiều request.

### Q: Vì sao dùng hai AsyncPipe có thể thấy hai request giống nhau?
> type: production | difficulty: middle | priority: P1 | skills: angular | project: -

**Ngắn:** Nếu mỗi pipe subscribe riêng vào HTTP Observable cold, mỗi lượt subscribe có thể tạo một request. Tôi sẽ xác nhận trong Network rồi thử bind theo một kết quả chung trong template hoặc chia sẻ nguồn với vòng đời rõ ràng.

**Sâu:** Một biến Observable dùng chung vẫn có thể có nhiều subscription. Ngược lại, nguồn đã multicast có thể chia sẻ một execution. **Bẫy follow-up.** Chia sẻ cache toàn app để bớt request có thể làm dữ liệu cũ hoặc đặt sai phạm vi người dùng nếu key và invalidation thiết kế thiếu.

## cases

### Case: Ô xem trước đọc bản nháp riêng dù nằm trong cùng màn hình
> group: state | tech: angular | priority: P1 | project: -

#### Scenario
Case minh họa: Một trang nhập nhãn có ô chỉnh sửa và ô xem trước. Hai vùng cần dùng chung một bản nháp trong phạm vi trang.

#### Symptom
Bấm **Đổi nhãn** cập nhật vùng chỉnh sửa từ `Nháp` thành `Đã sửa`, còn preview vẫn hiện `Nháp`.

#### Root Cause
Trang có provider `LabelDraft`. Preview khai báo thêm provider cùng token trên element của chính nó. Hai component đọc được signal, nhưng mỗi signal thuộc một instance khác.

#### Reproduction
Thay `main.ts` của một app Angular standalone 21+ có thẻ `app-root` bằng từng bản dưới đây. Với Angular 20 dùng Zone.js, giữ polyfill Zone.js của app. Tải lại trước mỗi lượt rồi bấm **Đổi nhãn** một lần.

#### Debugging
Dừng trong field initializer `inject(LabelDraft)` của preview và chỗ ghi `draft.label.set(...)` của trang. So hai instance bằng `===`, rồi dò `providers` dọc cây component.

#### Tools
Angular DevTools để xác định cây component và debugger của browser để so instance.

#### Solution
Bỏ provider trùng ở preview. Cả hai lần inject sẽ dùng provider trên trang. Mỗi instance trang vẫn có draft riêng.

#### Code Before
```ts
import { Component, Injectable, inject, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";

@Injectable()
class LabelDraft {
  readonly label = signal("Nháp");
}

@Component({
  selector: "label-preview",
  standalone: true,
  providers: [LabelDraft],
  template: '<p>Preview: {{ draft.label() }}</p>',
})
class LabelPreview {
  readonly draft = inject(LabelDraft);
}

@Component({
  selector: "app-root",
  standalone: true,
  imports: [LabelPreview],
  providers: [LabelDraft],
  template: `
    <button (click)="draft.label.set('Đã sửa')">Đổi nhãn</button>
    <p>Editor: {{ draft.label() }}</p>
    <label-preview />
  `,
})
class App {
  readonly draft = inject(LabelDraft);
}

bootstrapApplication(App);
```

Kết quả sau khi bấm là `Editor: Đã sửa` và `Preview: Nháp`.

#### Code After
```ts
import { Component, Injectable, inject, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";

@Injectable()
class LabelDraft {
  readonly label = signal("Nháp");
}

@Component({
  selector: "label-preview",
  standalone: true,
  template: '<p>Preview: {{ draft.label() }}</p>',
})
class LabelPreview {
  readonly draft = inject(LabelDraft);
}

@Component({
  selector: "app-root",
  standalone: true,
  imports: [LabelPreview],
  providers: [LabelDraft],
  template: `
    <button (click)="draft.label.set('Đã sửa')">Đổi nhãn</button>
    <p>Editor: {{ draft.label() }}</p>
    <label-preview />
  `,
})
class App {
  readonly draft = inject(LabelDraft);
}

bootstrapApplication(App);
```

Kết quả sau khi bấm là `Editor: Đã sửa` và `Preview: Đã sửa`.

#### Trade-off
Preview phụ thuộc vào provider ở ancestor. Nếu preview cần dùng ở nơi khác, truyền nhãn bằng input sẽ giúp chỗ sử dụng cung cấp dữ liệu tường minh.

#### Prevention
Kiểm thử sửa nhãn qua editor và đọc ngay trong preview. Nếu một page có thể xuất hiện hai lần, kiểm thêm rằng mỗi page giữ draft riêng.

#### Interview Answer
Nếu editor đổi mà preview đứng yên, tôi sẽ so hai instance trước. Ở đây preview tự cấp một draft thứ hai. Tôi bỏ provider ở preview để nó đọc chung draft của trang, rồi kiểm cả hai vùng sau một lần sửa.

### Case: Thẻ OnPush giữ tên cũ sau khi cha sửa thuộc tính lồng
> group: rendering | tech: angular | priority: P1 | project: -

#### Scenario
Case minh họa: Component cha cho đổi tên trên hồ sơ. Thẻ tóm tắt dùng `OnPush` và nhận cả object hồ sơ qua input.

#### Symptom
Tên ở cha hiện `Bình`, còn thẻ con giữ `An`.

#### Root Cause
Event đánh dấu view cha. Cha đã sửa `profile.name`, nhưng binding `[profile]` vẫn thấy cùng object. View con sạch nên có thể được bỏ qua trong lượt kiểm này.

#### Reproduction
Dùng từng bản làm `main.ts` trong cùng app Angular standalone 21+ có thẻ `app-root`. Với Angular 20 dùng Zone.js, giữ polyfill Zone.js của app. Tải lại, bấm nút ở cha một lần và đọc hai dòng.

#### Debugging
Lưu reference trước khi đổi rồi so với reference sau khi đổi. Đặt breakpoint trong `ngOnChanges` nếu thêm hook để chẩn đoán, hoặc xem thẻ có được kiểm trong lượt bấm ở cha không.

#### Tools
Debugger của browser và Angular DevTools Profiler.

#### Solution
Tạo object mới khi đổi tên để `[profile]` ghi input mới ở thẻ.

#### Code Before
```ts
import { ChangeDetectionStrategy, Component, Input } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";

@Component({
  selector: "profile-card",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>Thẻ: {{ profile.name }}</p>',
})
class ProfileCard {
  @Input({ required: true }) profile!: { name: string };
}

@Component({
  selector: "app-root",
  standalone: true,
  imports: [ProfileCard],
  template: `
    <button (click)="rename()">Đổi tên</button>
    <p>Cha: {{ profile.name }}</p>
    <profile-card [profile]="profile" />
  `,
})
class App {
  profile = { name: "An" };

  rename() {
    this.profile.name = "Bình";
  }
}

bootstrapApplication(App);
```

Sau khi bấm, thấy `Cha: Bình` và `Thẻ: An`.

#### Code After
```ts
import { ChangeDetectionStrategy, Component, Input } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";

@Component({
  selector: "profile-card",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>Thẻ: {{ profile.name }}</p>',
})
class ProfileCard {
  @Input({ required: true }) profile!: { name: string };
}

@Component({
  selector: "app-root",
  standalone: true,
  imports: [ProfileCard],
  template: `
    <button (click)="rename()">Đổi tên</button>
    <p>Cha: {{ profile.name }}</p>
    <profile-card [profile]="profile" />
  `,
})
class App {
  profile = { name: "An" };

  rename() {
    this.profile = { ...this.profile, name: "Bình" };
  }
}

bootstrapApplication(App);
```

Sau khi bấm, thấy `Cha: Bình` và `Thẻ: Bình`.

#### Trade-off
Spread tạo bản sao nông. Với object lồng sâu, chỉ sao các lớp bị đổi. Nếu thẻ chỉ dùng tên, input kiểu chuỗi giảm phạm vi dữ liệu mà thẻ phải theo dõi.

#### Prevention
Test bằng sự kiện từ cha. Một click trực tiếp trong thẻ có thể làm Angular kiểm thẻ và khiến phép thử bỏ sót lỗi.

#### Interview Answer
Tôi sẽ bấm nút ở cha rồi so reference mà binding gửi vào thẻ. Nếu object vẫn là bản cũ, thẻ OnPush có thể được bỏ qua. Tôi tạo object mới tại chỗ cập nhật và kiểm rằng thẻ đổi ngay sau lần bấm đó.

### Case: Kết quả tra mã đến muộn ghi đè lựa chọn mới
> group: race-condition | tech: angular | priority: P1 | project: -

#### Scenario
Case minh họa: Ô tra mã chỉ hiển thị kết quả của từ khóa mới nhất. Hai lần tra có thể trả về ngược thứ tự gửi.

#### Symptom
View vừa nhận `B2` rồi quay về `A7`, dù ô tìm vẫn là `B`.

#### Root Cause
`mergeMap` giữ cả hai inner subscription. Kết quả A phát sau B và trở thành giá trị cuối view nhận được.

#### Reproduction
Chạy từng block ESM với RxJS 7. Hai `Subject` đóng vai trò nguồn phản hồi để điều khiển thứ tự hoàn toàn bằng tay. Phát B trước, rồi phát A.

#### Debugging
Ghi term khi bắt đầu request và khi kết quả đi vào view. Đối chiếu hai mốc để phân biệt lỗi lựa chọn operator với lỗi dữ liệu trả về từ server.

#### Tools
RxJS 7 và Network của browser khi kiểm trên UI thật. Dùng `Subject` hoặc `TestScheduler` khi cần ép thứ tự phản hồi trong test.

#### Solution
Đổi sang `switchMap`. Khi term B xuất hiện, pipeline hủy đăng ký inner của A trước khi đăng ký B.

#### Code Before
```js
import * as rx from "rxjs";

const terms$ = new rx.Subject();
const responses = new Map([
  ["A", new rx.Subject()],
  ["B", new rx.Subject()],
]);
const view = terms$.pipe(rx.mergeMap(term => responses.get(term)))
  .subscribe(value => console.log("view", value));

terms$.next("A");
terms$.next("B");
responses.get("B").next("B2");
responses.get("A").next("A7");
view.unsubscribe();
```

Output lần lượt là `view B2` và `view A7`.

#### Code After
```js
import * as rx from "rxjs";

const terms$ = new rx.Subject();
const responses = new Map([
  ["A", new rx.Subject()],
  ["B", new rx.Subject()],
]);
const view = terms$.pipe(rx.switchMap(term => responses.get(term)))
  .subscribe(value => console.log("view", value));

terms$.next("A");
terms$.next("B");
responses.get("B").next("B2");
responses.get("A").next("A7");
view.unsubscribe();
```

Output chỉ có `view B2`.

#### Trade-off
Kết quả cũ bị loại theo thiết kế. Cơ chế này hợp với tra cứu thay thế. Với các đồng bộ độc lập cần nhận đủ kết quả, giữ `mergeMap` và gắn kết quả với đúng khóa.

#### Prevention
Fake thứ tự phản hồi mới về trước cũ và kiểm cả giá trị cuối cùng lẫn các lần cập nhật trung gian.

#### Interview Answer
Tôi sẽ ép phản hồi của từ khóa cũ về sau để xem nó còn cập nhật view không. Nếu màn hình tra cứu chỉ giữ kết quả mới nhất, tôi dùng switchMap để hủy lượt nghe cũ ngay khi có từ khóa mới.

### Case: Một lần tải lỗi làm nút thử lại im lặng
> group: reliability | tech: angular | priority: P1 | project: -

#### Scenario
Case minh họa: Một nút tải danh sách phát vào stream mỗi lần bấm. UI cần hiển thị lỗi của một lượt tải và vẫn cho bấm lại.

#### Symptom
Lượt đầu hiện `offline`. Lượt hai im lặng dù fixture đã cho request thành công.

#### Root Cause
`catchError` đặt sau `switchMap` thay toàn bộ pipeline bị lỗi bằng `of("offline")`. Observable thay thế phát một giá trị rồi complete, nên subscription đã rời nguồn click.

#### Reproduction
Chạy từng block ESM với RxJS 7. Fixture chủ động cho lượt đầu lỗi và lượt sau thành công. Phát hai click trên cùng Subject.

#### Debugging
Ghi số lần gọi `load` và thời điểm callback `complete` ở subscriber. Nếu subscriber nhận `complete` trước click thứ hai, kiểm vị trí `catchError` so với `switchMap`.

#### Tools
RxJS 7, debugger trong `load` và observer có callback `complete`.

#### Solution
Bắt lỗi trong inner để chỉ thay request lỗi. Nguồn click vẫn được quan sát và có thể khởi động lượt kế tiếp.

#### Code Before
```js
import { Subject, catchError, of, switchMap, throwError } from "rxjs";

const clicks$ = new Subject();
let count = 0;
const load = () => ++count === 1
  ? throwError(() => new Error("offline"))
  : of("loaded");
const fallback = () => of("offline");

clicks$.pipe(switchMap(load), catchError(fallback)).subscribe({
  next: value => console.log(value),
  complete: () => console.log("closed"),
});
clicks$.next();
clicks$.next();
clicks$.complete();
```

Output lần lượt là `offline` và `closed`.

#### Code After
```js
import { Subject, catchError, of, switchMap, throwError } from "rxjs";

const clicks$ = new Subject();
let count = 0;
const load = () => ++count === 1
  ? throwError(() => new Error("offline"))
  : of("loaded");
const fallback = () => of("offline");

clicks$.pipe(switchMap(() => load().pipe(catchError(fallback)))).subscribe({
  next: value => console.log(value),
  complete: () => console.log("closed"),
});
clicks$.next();
clicks$.next();
clicks$.complete();
```

Output lần lượt là `offline`, `loaded` và `closed`.

#### Trade-off
Bắt trong inner giữ UI tương tác được. Trong app thật, nên phân biệt giá trị thành công với lỗi theo kiểu dữ liệu, và chỉ chuyển những lỗi có thể xử lý tại màn hình thành trạng thái hiển thị.

#### Prevention
Viết test lỗi rồi thành công trên cùng subscription. Kiểm cả việc lần bấm thứ hai thực sự gọi API.

#### Interview Answer
Tôi sẽ kiểm xem subscription của màn hình đã kết thúc ngay sau lỗi chưa. Ở đây catchError đang thay cả pipeline. Đưa nó vào từng request giúp UI nhận lỗi của lượt đó và vẫn nghe lần bấm tiếp theo.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Angular | Technical Skills + Experience | Kardsys, Tepbac.com (thực tập) | Xây luồng thanh toán nội địa, quốc tế và nạp tiền ở Kardsys. Xây màn hình Angular cho sản phẩm quản lý nuôi trồng thủy sản ở Tepbac.com. | Có minh chứng dự án | Dùng hai bối cảnh này để mô tả màn hình và luồng đã làm. Kiến thức bổ trợ phỏng vấn gồm phạm vi injector, lựa chọn RxJS operator, `OnPush`, signals và zoneless. |

## english

### EN: Where does Angular look for a provider?

**VI:** Angular tìm provider ở đâu?

**Answer:** Angular starts near the component that asks for the token. If it finds a matching local provider, it uses that provider.

**Answer VI:** Angular bắt đầu tìm gần component yêu cầu token. Nếu thấy provider cục bộ khớp token, nó dùng provider đó.

**Vocabulary:** matching /ˈmætʃɪŋ/ khớp; local /ˈloʊkəl/ cục bộ

**Grammar:** `That asks for the token` bổ nghĩa cho `the component`.

### EN: When does an HTTP Observable send the request?

**VI:** Khi nào HTTP Observable gửi request?

**Answer:** It sends the request when I subscribe. If I subscribe twice to the same cold source, I can get two requests.

**Answer VI:** Nó gửi request khi tôi subscribe. Nếu subscribe hai lần vào cùng nguồn cold, tôi có thể tạo hai request.

**Vocabulary:** subscribe /səbˈskraɪb/ đăng ký; twice /twaɪs/ hai lần

**Grammar:** `When I subscribe` cho biết thời điểm hành động xảy ra.

### EN: What makes an OnPush child update after its parent changes an object?

**VI:** Điều gì khiến con OnPush cập nhật sau khi cha sửa object?

**Answer:** I can pass a new object through the input binding. Angular sees a new reference and can check the child.

**Answer VI:** Tôi có thể truyền một object mới qua input binding. Angular thấy reference mới và có thể kiểm view con.

**Vocabulary:** binding /ˈbaɪndɪŋ/ liên kết; reference /ˈrɛfərəns/ tham chiếu

**Grammar:** `Through the input binding` diễn tả đường truyền giá trị.

### EN: How does a signal help Angular update a view?

**VI:** Signal giúp Angular cập nhật view như thế nào?

**Answer:** The template reads the signal. When the value changes, Angular knows that it needs to check the view.

**Answer VI:** Template đọc signal. Khi giá trị đổi, Angular biết cần kiểm view.

**Vocabulary:** template /ˈtɛmplət/ mẫu giao diện; value /ˈvælju/ giá trị

**Grammar:** `Needs to check` dùng `need + to + động từ` để diễn tả việc cần làm.

### EN: Which operator would you use for a search box?

**VI:** Bạn sẽ dùng operator nào cho ô tìm kiếm?

**Answer:** I would use switchMap if the user only needs the latest results. When a new term arrives, it unsubscribes from the old request stream.

**Answer VI:** Tôi sẽ dùng switchMap nếu người dùng chỉ cần kết quả mới nhất. Khi có từ khóa mới, nó hủy đăng ký stream của request cũ.

**Vocabulary:** latest /ˈleɪtəst/ mới nhất; term /tɝm/ từ khóa

**Grammar:** `I would use` diễn tả lựa chọn trong một tình huống giả định.

### EN: How can a failed request leave the click stream active?

**VI:** Làm sao giữ stream click hoạt động khi một request lỗi?

**Answer:** I catch the error inside each request stream. The click stream stays active, so the user can try again.

**Answer VI:** Tôi bắt lỗi bên trong stream của mỗi request. Stream click vẫn hoạt động nên người dùng có thể thử lại.

**Vocabulary:** catch /kætʃ/ bắt lỗi; active /ˈæktɪv/ đang hoạt động

**Grammar:** `So` nối nguyên nhân với kết quả người dùng có thể thử lại.

## quick-review

### Key concepts

- Component sở hữu template và binding. Provider quyết định nơi tạo và chia sẻ dependency. Cùng class service có thể có nhiều instance.
- Signal biểu diễn giá trị hiện tại. Observable biểu diễn thông báo theo thời gian. Subscription giữ liên kết giữa observer và lượt thực thi.

### Mechanisms

- Trace theo thứ tự `token → injector → instance`. Với consumer trong view, kiểm provider gần nó trước rồi đến các injector môi trường liên quan.
- Khi xử lý kết quả đến muộn, hỏi inner nào còn được subscribe. `switchMap` thay lượt đang nghe, `mergeMap` giữ đồng thời, `concatMap` xếp chờ, `exhaustMap` bỏ các input trong lúc bận.
- Angular nhận tín hiệu để lên lịch đồng bộ view. Sau đó `OnPush` giúp bỏ qua nhánh sạch. Hai câu hỏi cần kiểm riêng khi log có dữ liệu nhưng UI chưa đổi.

### Common mistakes

- Khai lại service có state trong component con dù cha muốn chia sẻ cùng instance.
- Giữ object input cũ sau khi sửa dữ liệu lồng. Test bằng click trong con có thể che lỗi.
- Bắt lỗi ở ngoài phép flatten rồi đợi nguồn sự kiện tiếp tục phát đến subscriber cũ.

### Production solutions

- Tái hiện stale response bằng cách đảo thứ tự hoàn tất của hai request. Với thao tác ghi, quyết định chính sách đồng thời dựa trên ý định nghiệp vụ.
- Dùng `AsyncPipe` hoặc gắn subscription thủ công vào đúng `DestroyRef`. Kiểm số request và listener sau khi tháo view.

### Interview keywords

- `ElementInjector`, `EnvironmentInjector`, cold Observable, teardown, flattening, Zone.js, zoneless, `OnPush`, signal.

### Câu hỏi đào sâu

- Nếu route override token cấu hình nhưng service tiêu thụ token được tạo ở root, hãy chỉ ra nơi tạo từng instance và cấu hình mà nó nhận.
- Nếu debounce đặt trước `switchMap`, phản hồi từ term cũ có thể về trong lúc chờ debounce của term mới không? UI nên hiện gì trong khoảng đó?

