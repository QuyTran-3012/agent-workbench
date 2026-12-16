Một ô hiển thị tổng tiền vẫn đứng yên dù bạn thấy giá đã đổi trong DevTools. Bài này giúp lần từ dòng ghi dữ liệu đến dependency, lần tính lại và lượt cập nhật DOM. Với Vue 3 và TypeScript ở Smart Exchange trong CV, bạn có thể dùng cách phân tích này khi được hỏi sâu về một dashboard có nhiều nguồn cập nhật.

## objectives

- Mô tả được Vue 2 và Vue 3 bắt phép ghi thuộc tính ở đâu, kể cả khi thêm khóa mới.
- Chọn được `ref` hay `reactive` dựa trên cách cập nhật nguồn và sửa lỗi destructuring.
- Dự đoán được số lượt gọi getter khi đọc `computed` nhiều lần và khi đổi dependency.
- Chọn được nguồn theo dõi và thời điểm chạy phù hợp cho `watch` hoặc `watchEffect`.
- Dùng log dependency và kiểm tra DOM sau một lượt flush để khoanh vùng lỗi.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| reactivity | /ˌriækˈtɪvəti/ | tính phản ứng | Nối lần đọc dữ liệu với việc cập nhật phần phụ thuộc |
| proxy | /ˈprɑksi/ | đối tượng trung gian | Chặn các thao tác như đọc, ghi và xóa thuộc tính |
| trap | /træp/ | hàm chặn | Phương thức handler được Proxy gọi cho một loại thao tác |
| dependency | /dɪˈpɛndənsi/ | dữ liệu phụ thuộc | Nguồn mà một phép tính hoặc một effect đã đọc |
| effect | /ɪˈfɛkt/ | tác vụ phản ứng | Công việc chạy trong ngữ cảnh có thu thập dependency |
| ref | /rɛf/ | hộp chứa reactive | Cho phép theo dõi lần đọc và ghi qua `.value` |
| cache | /kæʃ/ | bộ nhớ đệm | Giữ kết quả của getter để tái sử dụng |
| invalidate | /ɪnˈvæləˌdeɪt/ | đánh dấu hết hiệu lực | Buộc kiểm tra lại kết quả đã lưu khi có dependency đổi |
| flush | /flʌʃ/ | xử lý lượt công việc | Thời điểm scheduler cho watcher chạy so với cập nhật DOM |
| destructure | /diˈstrʌktʃɚ/ | tách thuộc tính | Lấy giá trị từ object và đặt vào các binding riêng |

## fundamentals

### WHAT: Theo dõi nơi đọc giá trị

Vue 3 dùng `Proxy` cho object reactive và dùng getter/setter ở `.value` của `ref`. `ref` nhận cả primitive lẫn object. Object trong `ref` thông thường được chuyển sang reactive sâu. Khi render hay getter đọc một giá trị trong ngữ cảnh theo dõi, Vue ghi lại quan hệ. Một phép ghi được Vue nhận diện sẽ thông báo cho các phần phụ thuộc liên quan. [Vue, Reactivity in Depth](https://vuejs.org/guide/extras/reactivity-in-depth.html)

### WHY: Cùng một object có thể có hai đường ghi

Vue 2 dùng `Object.defineProperty` để chuyển các thuộc tính đã biết thành getter và setter. Gán thuộc tính mới hoặc xóa khóa bằng toán tử `delete` không đi qua các accessor đó. Với object lồng đã được quan sát, dùng `Vue.set` hoặc `Vue.delete` cho các thay đổi này. Đổi index hoặc `length` của mảng trực tiếp cũng là giới hạn của Vue 2. Với Vue 3, phép thêm hoặc xóa qua proxy có thể báo thay đổi cả cho consumer duyệt tập khóa. Ghi trực tiếp lên raw object vẫn bỏ qua proxy. [Vue 2, Reactivity in Depth](https://v2.vuejs.org/v2/guide/reactivity.html), [Vue 3, Reactivity Fundamentals](https://vuejs.org/guide/essentials/reactivity-fundamentals.html)

### HOW: Tách nguồn, giá trị dẫn xuất và side effect

Chọn `ref` khi thay cả snapshot, chẳng hạn `rows.value = response.rows`. Chọn `reactive` khi nhiều trường cùng thuộc một object ổn định và được cập nhật qua chính object đó. Gán một proxy mới vào biến cục bộ thông thường sẽ bỏ liên kết theo dõi trước đó với proxy cũ. Tách `const { price } = state` lấy giá trị ngay lúc tách. Nếu giá là số, giữ đường đọc bằng `state.price`, getter `() => state.price` hoặc `toRef(state, 'price')`. Nếu trường được tách đang là object reactive, các phép đọc thuộc tính trên object đó vẫn có thể được theo dõi. Binding đã tách sẽ không trỏ sang object mới khi trường bị thay. Trường hợp compiler xử lý `defineProps` từ Vue 3.5 xem bài 3.2.

Dùng `computed` cho phép tính thuần. Getter thu thập dependency lúc chạy và lưu kết quả. Đọc lại khi dependency còn hợp lệ dùng kết quả đã lưu. Dùng `watch` khi side effect có nguồn tường minh hoặc cần so giá trị cũ và mới. `watchEffect` chạy lần đầu tự động và thu thập các lần đọc đồng bộ. Với callback async, các lần đọc sau `await` đầu tiên nằm ngoài lượt thu thập đó. [Vue, Computed Properties](https://vuejs.org/guide/essentials/computed.html), [Vue, Watchers](https://vuejs.org/guide/essentials/watchers.html)

### Khi nào dùng, khi nào không

- Tính tổng từ số lượng và đơn giá bằng `computed`. Gọi phương thức trực tiếp nếu caller cần đối số động hoặc cần lấy giá trị mới ở mỗi lời gọi.
- Dùng `watch` với getter của một trường nếu muốn tải dữ liệu theo trường đó. Mặc định callback chờ nguồn đổi. Thêm `immediate: true` nếu cần chạy ngay khi đăng ký.
- Dùng `flush: 'post'` khi callback phải đo DOM của chính component sau cập nhật. Giữ flush mặc định cho side effect độc lập với DOM. Chỉ cân nhắc `sync` khi phải phản ứng ngay trên một nguồn nhỏ.

### Hiểu lầm thường gặp

- Ghi state có hiệu lực ngay. DOM thường được Vue gom cập nhật vào lượt flush tiếp theo.
- Ref trong thuộc tính của một object `reactive` sâu được tự mở hộp khi đọc. Phần tử mảng reactive và giá trị trong collection như `Map` vẫn cần `.value`.
- Deep watcher quan sát mutation lồng. Khi vẫn dùng cùng object, `oldValue` và `newValue` có thể cùng một reference.

## internals

Theo dõi một template dùng `total` với getter `() => state.price * state.qty`. Giả sử `price` và `qty` đổi liên tiếp trong cùng handler.

| Bước | Vue xử lý | Điều có thể kiểm tra |
|---|---|---|
| 1. Render đọc total | Lượt render đăng ký phụ thuộc vào computed. Getter chạy để lấy kết quả ban đầu | Đọc total hai lần liên tiếp dùng cùng kết quả |
| 2. Getter đọc nguồn | Proxy bắt hai phép đọc. Computed phụ thuộc vào hai khóa trên object | Một trường khác như note không thuộc phép tính |
| 3. Handler ghi hai trường | Proxy chuyển phép ghi tới target. Dependency liên quan được thông báo và scheduler có thể gom việc | JS đọc state ngay sẽ thấy hai giá trị mới |
| 4. Vue xử lý việc đã xếp | Watcher mặc định chạy sau cập nhật của component cha nếu có, trước khi DOM của component sở hữu watcher được cập nhật | Callback có thể thấy state mới và DOM cũ |
| 5. Render và patch | Khi cần giá trị, computed kiểm tra dependency để lấy kết quả mới. Vue dùng kết quả render để cập nhật DOM | Watcher post đã xếp hàng chạy sau cập nhật DOM của component |

`watch(() => state.filter, cb)` theo dõi kết quả getter. Nếu getter trả object, mặc định callback chạy khi reference đổi. `watch(state.filter, cb)` với một object reactive theo dõi sâu object được truyền tại lúc đăng ký, kể cả khi sau đó khóa `filter` trỏ sang object khác. Chọn getter với `deep: true` nếu cần thấy cả thay reference lẫn thay trường lồng. Trong Vue 3.5+, `deep` có thể là độ sâu tối đa. Traversal rộng có chi phí đọc và thu thập nhiều property. [Vue, Deep Watchers](https://vuejs.org/guide/essentials/watchers.html#deep-watchers)

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ `WeakMap<target, Map<key, subscribers>>` để nhớ dữ liệu nào được đọc và ai quan tâm. ECMAScript định nghĩa các thao tác của Proxy và Reflect. Vue định nghĩa việc theo dõi đọc, thông báo, so giá trị và xếp lịch. Runtime Vue còn dọn dependency của nhánh đã bỏ, xử lý khác nhau cho thao tác thêm, xóa và duyệt tập khóa, và có instrumentation riêng cho collection. Từ Vue 3.4, một computed giữ nguyên kết quả có thể tránh chạy lại effect chỉ phụ thuộc vào giá trị đó. Getter vẫn có thể phải tính để biết kết quả có đổi. [Vue, Reactivity in Depth](https://vuejs.org/guide/extras/reactivity-in-depth.html), [Vue, Computed Stability](https://vuejs.org/guide/best-practices/performance.html#computed-stability)

## workflow

```flow
title: Từ giá vừa đổi tới nhãn tổng tiền
Đọc hai trường | Getter total đọc price và qty trong cùng một lượt tính.
Ghi giá mới | Setter qua proxy thông báo dependency của price.
Gom việc | Vue gom job render và watcher mặc định khi có nhiều lần ghi liên tiếp.
Đọc total | Vue kiểm tra cache và chỉ gọi getter khi cần tính lại.
Patch DOM | Template nhận tổng mới trước khi watcher post đọc DOM đã cập nhật.
```

Đọc từ trên xuống. Nếu nhãn đứng yên, xác nhận lần đọc và lần ghi đi qua cùng một nguồn trước khi nghi ngờ scheduler. Nếu nhãn cập nhật nhưng hàm đo kích thước đọc sai, kiểm tra flush của watcher.

Trong simulator **Vue 3 Proxy Reactivity**, bấm **Đọc total.value (computed)** hai lần và so `computedRuns`. Tăng `state.price`, quan sát cờ dirty rồi đọc total lại. Tạo effect dùng bản copy của `price` và tăng giá một lần nữa để so hai bộ đếm. Simulator chạy effect đồng bộ và giản lược việc dọn dependency. Dùng ví dụ 3 để kiểm thứ tự scheduler thật.

## code

### Ví dụ 1: Cùng nhìn thấy giá mới, chỉ một đường đi qua trap

Mô hình JavaScript tối giản dùng bộ đếm để chứng minh phép ghi nào Proxy nhìn thấy.

```js run
const raw = { amount: 10 };
const state = new Proxy(raw, {
  set(target, key, value, receiver) {
    console.log("set", key, value);
    return Reflect.set(target, key, value, receiver);
  },
});

raw.amount = 11;
console.log(state.amount);
state.amount = 12;
console.log(raw.amount);
```
```output
11
set amount 12
12
```

Phép ghi raw sửa dữ liệu mà cả hai cùng nhìn thấy. Phép ghi qua state mới chạy trap. Vue chỉ có thể thông báo thay đổi qua những thao tác mà cơ chế reactive quan sát được.

**Lỗi thường gặp** Thấy phép đọc qua proxy trả giá trị mới rồi suy ra các effect đã được thông báo.

**Ứng dụng production** Adapter nhận dữ liệu SDK có thể đưa snapshot mới vào một ref khi nhận callback. Làm vậy giữ đường cập nhật rõ ràng ngay cả khi SDK tự sửa object của nó.

### Ví dụ 2: Đếm số lần computed tính lại

Chạy file module trong một project có Vue 3. Log chỉ dùng để quan sát getter trong ví dụ.

```js
import { computed, ref } from 'vue';

const seats = ref(2);
const note = ref('');
const cost = computed(() => {
  console.log('calculate');
  return seats.value * 15;
});

console.log(cost.value, cost.value);
note.value = 'confirmed';
console.log(cost.value);
seats.value = 3;
console.log(cost.value);
```

Log lần lượt là `calculate`, `30 30`, `30`, `calculate` và `45`. Lượt đọc đầu chạy getter. Đổi `note` không thay dependency của nó. Sau khi đổi `seats`, lượt đọc dùng giá trị mới.

**Lỗi thường gặp** Đọc `Date.now()` trong getter rồi kỳ vọng kết quả tự đổi theo đồng hồ. Cần một nguồn reactive được cập nhật theo thời gian.

**Ứng dụng production** Đưa phép tổng hợp danh sách dùng ở nhiều binding vào computed. Giữ các thao tác ghi log nghiệp vụ hoặc gọi API bên ngoài getter.

### Ví dụ 3: Hai lần ghi trong cùng một lượt

Chạy trong project Vue 3. Ví dụ chỉ dùng runtime nên chạy được cả khi chưa mount component.

```js
import { nextTick, ref, watch, watchEffect } from 'vue';

const page = ref(1);
watchEffect(() => console.log('effect', page.value));
watch(page, (current, previous) => console.log('pre', previous, current));
watch(page, (current) => console.log('post', current), { flush: 'post' });
watch(page, (current) => console.log('sync', current), { flush: 'sync' });

page.value = 2;
page.value = 3;
console.log('handler done');
await nextTick();
console.log('flush done');
```

Kỳ vọng `effect 1` lúc đăng ký, rồi `sync 2` và `sync 3` trước `handler done`. Lượt flush in `effect 3` và `pre 1 3` trước `post 3`, cuối cùng là `flush done`. Thứ tự giữa hai job pre trong fixture phụ thuộc scheduler, nên điểm cần kiểm là cả hai chạy trước post. Trên component thật, dùng watcher post để đọc DOM đã cập nhật và dùng `await nextTick()` khi chính handler cần đợi patch sau phép ghi.

**Lỗi thường gặp** Đổi mọi watcher sang sync để sửa một phép đo DOM. Sync chạy trước khi Vue kịp patch và có thể lặp theo từng lần ghi.

**Ứng dụng production** Khi đồng bộ bộ lọc sang URL, chọn một watcher mặc định với nguồn cụ thể để xử lý kết quả cuối của chuỗi cập nhật đồng bộ.

## comparison

| Công cụ | Ưu điểm | Chi phí hoặc giới hạn | Khi dùng |
|---|---|---|---|
| `ref` | Giữ một hộp ổn định, thay cả snapshot dễ dàng | Cần `.value` ở JavaScript, có quy tắc unwrap theo ngữ cảnh | Số, cờ hoặc danh sách được thay từ API |
| `reactive` | Truy cập trường tự nhiên và theo dõi từng khóa | Phải giữ đường truy cập qua proxy, dễ tách nhầm primitive | Object draft có nhiều trường sửa tại chỗ |
| `computed` | Lưu kết quả theo dependency, consumer đọc như state | Getter cần thuần, tạo object mới có thể làm mất tính ổn định của kết quả | Giá trị dẫn xuất được đọc nhiều lần |
| `watch` | Nguồn rõ ràng, có cặp mới/cũ và cleanup | Phải chọn nguồn đúng, theo dõi sâu có thể tốn traversal | Tải dữ liệu khi ID đổi |
| `watchEffect` | Thu thập những gì callback thực sự đọc đồng bộ | Dễ theo dõi thừa nếu vô tình đọc thêm dữ liệu | Đồng bộ một side effect với nhiều nguồn đồng bộ |

## questions

### Q: Reactivity trong Vue là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vue3 | project: -

**Ngắn:** Vue ghi nhận phần nào của UI đã đọc dữ liệu nào. Khi dữ liệu đó đổi qua một đường ghi reactive, Vue biết phải cập nhật phần phụ thuộc. Ví dụ tổng tiền đọc số lượng và giá, nên đổi ghi chú không làm tổng thay đổi.

**Sâu:** Đồ thị phụ thuộc xuất phát từ các lần đọc trong lúc render, trong computed hoặc trong effect đang theo dõi. **Bẫy follow-up.** Log một property trong handler thông thường có thể thấy giá trị mới nhưng chính lần đọc đó không đăng ký render effect.

### Q: ref và reactive khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: vue3 | project: -

**Ngắn:** Ref là một hộp có `.value`, dùng được cả cho số và object. Reactive nhận object và trả proxy cho object đó. Nếu mỗi response thay cả danh sách, tôi dùng ref để lần thay vẫn đi qua cùng hộp.

**Sâu:** `ref(object)` thường chuyển object bên trong thành reactive sâu. Với `reactive`, consumer cần tiếp tục truy cập qua proxy. **Bẫy follow-up.** Gán lại một biến `let state` sang proxy mới không tự thông báo từ binding `state` cho consumer đã theo dõi proxy cũ.

### Q: computed khác method thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: vue3 | project: -

**Ngắn:** Computed lưu kết quả dựa trên các dependency reactive đã đọc. Đọc hai lần khi nguồn chưa đổi thường chỉ tính một lần. Method tính mỗi khi tôi gọi nó, nên hợp hơn nếu cần nhận đối số hoặc đọc giá trị tức thời.

**Sâu:** Template gọi method mỗi lần thực thi biểu thức chứa lời gọi. Computed chỉ có thể tự cập nhật từ dependency reactive. **Bẫy follow-up.** Một getter chỉ đọc giờ hệ thống có thể giữ giá trị lần đầu. Đồng hồ cần cung cấp tick thông qua nguồn Vue theo dõi.

### Q: watch và watchEffect khác gì nhau?
> type: fundamental | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Với watch tôi khai báo nguồn, rồi xử lý khi nguồn đổi. Với watchEffect tôi viết việc cần làm, Vue theo dõi các nguồn reactive mà nó đọc đồng bộ. Nếu đang tải lại theo đúng một ID thì tôi chọn watch để hợp đồng rõ.

**Sâu:** `watch` mặc định chờ thay đổi, còn `watchEffect` có lượt chạy đầu tự động. Flush là lựa chọn riêng của cả hai API. **Bẫy follow-up.** Đọc ID lần đầu sau `await` trong `watchEffect` sẽ không đăng ký ID cho lượt chạy đó.

### Q: Vue 3 dùng Proxy để giải quyết giới hạn nào của Vue 2?
> type: mechanism | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Vue 2 cài accessor trên từng thuộc tính đã biết nên phép gán khóa mới đi ngoài accessor. Vue 3 nhận phép gán qua Proxy, nhận ra thao tác thêm khóa và có thể báo cả cho lượt render đang duyệt danh sách khóa.

**Sâu:** Proxy hỗ trợ các trap cho phép đọc, ghi, duyệt và xóa. Vue còn phân biệt thêm khóa với đổi khóa có sẵn. **Bẫy follow-up.** Nếu mã giữ raw object và ghi thẳng vào đó, dùng Vue 3 vẫn không nhận được thông báo từ proxy.

### Q: Vì sao tách address vẫn thấy street đổi nhưng bỏ lỡ lần thay address?
> type: mechanism | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Biến đã tách có thể giữ proxy của address hiện tại. Sửa street trên proxy đó vẫn reactive. Khi gán object khác cho `state.address`, biến cũ vẫn trỏ về address trước đó, nên tôi sẽ đọc qua `state.address` ở nơi dùng.

**Sâu:** Có hai dependency khác nhau, khóa `address` trên state và khóa `street` trên giá trị con. Đọc `state.address.street` trong effect đăng ký cả hai. **Bẫy follow-up.** `toRef(state.address, 'street')` vẫn ghim vào object con hiện tại. Getter `() => state.address.street` đọc lại cả đường dẫn.

### Q: Vì sao deep watch nhận hai đối số cùng một object?
> type: follow-up | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Theo dõi sâu cho watcher biết có mutation bên trong. Vue vẫn truyền cùng reference nếu tôi sửa ngay trên object đó. Nếu cần so địa chỉ cũ và mới, tôi theo dõi từng trường cần thiết hoặc lưu snapshot có chủ đích.

**Sâu:** Traversal đăng ký dependency ở các tầng đọc được. Nó không tạo bản sao dữ liệu trước mỗi phép ghi. **Bẫy follow-up.** Gán object mới cho một property được theo dõi bằng getter có thể cho hai reference khác nhau ngay cả khi nội dung trông giống nhau.

### Q: Khi đổi bộ lọc, lúc nào watcher đo được chiều cao hàng mới?
> type: practical | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Tôi đặt callback đo DOM ở `flush: 'post'` để nó chạy sau khi Vue cập nhật DOM của component. Nếu phép đo nằm ngay trong handler vừa đổi bộ lọc, tôi chờ `nextTick` rồi mới đọc.

**Sâu:** Default watcher chạy trước patch DOM của component chứa nó. `sync` còn chạy sớm hơn và không batch callback. **Bẫy follow-up.** DOM đã patch vẫn có thể đổi kích thước về sau khi font hoặc ảnh tải xong. Trường hợp đó cần quan sát kích thước thực, chẳng hạn bằng `ResizeObserver`.

### Q: Dữ liệu thay hai lần trong một handler thì watch có lưu được cả hai trạng thái?
> type: production | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Với watcher mặc định, tôi kỳ vọng một lượt xử lý sau khi Vue gom việc, nên có thể chỉ nhận giá trị cuối. Nếu cần lịch sử từng thao tác, tôi ghi ở nơi thực hiện thao tác để còn giữ cả thông tin ai đã làm gì.

**Sâu:** Với một primitive trở lại giá trị ban đầu trước khi watcher chạy, callback thông thường có thể không chạy. `flush: 'sync'` quan sát từng lần đổi nhưng có chi phí, và nó thấy cả trạng thái trung gian. **Bẫy follow-up.** Watcher sâu có điều kiện kích hoạt khác với watcher trả một primitive.

### Q: Khi nhánh trong computed đổi, dependency của nhánh cũ còn ảnh hưởng không?
> type: follow-up | difficulty: senior | priority: P1 | skills: vue3 | project: -

**Ngắn:** Sau khi tính lại, tập dependency phản ánh nhánh vừa chạy. Ví dụ tổng dùng giá mặc định khi chưa áp mã. Khi đã chọn nhánh dùng giá khuyến mại, nó chỉ còn theo dõi các nguồn thật sự được đọc trong nhánh đó.

**Sâu:** Getter kiểu `usePromo.value ? promo.value : standard.value` luôn đọc `usePromo`. Lượt chạy mới giữ các dependency được dùng và bỏ quan hệ của nhánh cũ. **Bẫy follow-up.** Thoát sớm vì tự so giá trị trước khi đọc đủ các nguồn cần thiết có thể làm lần theo dõi tiếp theo thiếu dependency.

## cases

### Case: Cột phụ phí giữ số cũ sau khi chọn mức phí khác
> group: state | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Bộ tính phụ phí lấy đơn giá từ object reactive khi khởi tạo màn hình.

#### Symptom
Sau khi nhập phí `7`, tổng vẫn bằng `12`. Tổng mong đợi là `17`.

#### Root Cause
Destructuring đã lấy số `2`. Getter chỉ đọc biến số này nên Vue không ghi nhận dependency với khóa `fee`.

#### Reproduction
Chạy từng block độc lập trong project Vue 3. Đọc tổng trước và sau phép gán giống nhau.

#### Debugging
Đặt breakpoint tại getter và kiểm tra giá trị `fee` mà nó thực sự đọc. Bản lỗi chỉ chạy getter một lần ở hai lần đọc đã cho.

#### Tools
Console và tùy chọn debug `onTrack` của computed trong môi trường development.

#### Solution
Giữ phép đọc `state.fee` ngay trong getter.

#### Code Before
```js
import { computed, reactive } from 'vue';
const state = reactive({ fee: 2 });
const { fee } = state;
const total = computed(() => 10 + fee);
console.log(total.value);
state.fee = 7;
console.log(total.value);
```

#### Code After
```js
import { computed, reactive } from 'vue';
const state = reactive({ fee: 2 });
const total = computed(() => 10 + state.fee);
console.log(total.value);
state.fee = 7;
console.log(total.value);
```

#### Trade-off
Đọc qua state giữ quan hệ cập nhật. Nếu API con cần nhận một nguồn độc lập, truyền getter hoặc dùng `toRef` để giữ hợp đồng đọc.

#### Prevention
Kiểm thử giá trị tính ra sau khi cập nhật chính nguồn ban đầu, với ít nhất hai mức phí.

#### Interview Answer
Tôi sẽ kiểm tra getter còn đọc property trên proxy không. Ở đây nó giữ số lấy lúc destructuring. Đọc qua `state.fee` làm tổng theo phí hiện tại, và lần đọc thứ hai phải ra `17`.

### Case: Số trường có lỗi không tăng khi validator thêm khóa
> group: data-consistency | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Một validator ghi lỗi vào object rỗng. Huy hiệu hiển thị số trường có lỗi.

#### Symptom
Object đã có khóa `email` nhưng huy hiệu vẫn báo `0` sau một lượt flush.

#### Root Cause
Validator ghi lên object gốc. Computed đang theo dõi việc duyệt khóa qua proxy, nên lần thêm khóa không thông báo được cho nó.

#### Reproduction
Trong project Vue 3, chạy mỗi block như module riêng. Log lần lượt phải là `0, 0` ở bản lỗi và `0, 1` ở bản sửa, mỗi giá trị một dòng.

#### Debugging
Đặt breakpoint tại dòng thêm khóa và so reference được ghi với object reactive mà computed đang dùng.

#### Tools
Console, `isReactive` và hook `onTrigger` của computed trong development để dò phép thêm khóa.

#### Solution
Đưa phép ghi khóa qua proxy `errors`.

#### Code Before
```js
import { computed, nextTick, reactive } from 'vue';
const raw = {};
const errors = reactive(raw);
const count = computed(() => Object.keys(errors).length);
console.log(count.value);
raw.email = 'Required';
await nextTick();
console.log(count.value);
```

#### Code After
```js
import { computed, nextTick, reactive } from 'vue';
const raw = {};
const errors = reactive(raw);
const count = computed(() => Object.keys(errors).length);
console.log(count.value);
errors.email = 'Required';
await nextTick();
console.log(count.value);
```

#### Trade-off
Thư viện ngoài có thể cần object riêng. Khi thư viện tự mutation, có thể chuyển kết quả tại callback thành snapshot mới trong ref.

#### Prevention
Kiểm tra cả thêm lẫn xóa khóa trong bản tái hiện, giữ cùng đường cập nhật mà validator thật dùng.

#### Interview Answer
Tôi sẽ xem validator ghi vào proxy hay object gốc. Trong ví dụ này, chờ thêm một tick không giúp vì Vue chưa hề nhận phép ghi. Chuyển phép ghi qua proxy thì bộ đếm nhận lần thêm khóa.

### Case: Cuộn tới hàng mới thất bại dù danh sách đã có dữ liệu
> group: rendering | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Sau khi nối thêm một hàng, component muốn tìm hàng cuối trong DOM để cuộn tới đó.

#### Symptom
Bấm thêm hàng lần đầu, danh sách hiện A2 nhưng kết quả tìm hàng cuối tại watcher là A1.

#### Root Cause
Watcher mặc định chạy trước bản patch DOM của chính component. Dữ liệu đã có A2 và DOM mà ref trỏ tới vẫn chứa A1.

#### Reproduction
Mount từng SFC trong app Vue 3, bấm **Thêm** một lần và so log. Fixture ghi log hàng được chọn làm đích cuộn. Bản lỗi ra `A1`. Bản sửa ra `A2`.

#### Debugging
Log cả `rows.value.at(-1)` và text của node cuối bên trong callback để thấy hai thời điểm đọc lệch nhau.

#### Tools
DevTools Console, Elements và breakpoint tại callback của watcher.

#### Solution
Chuyển watcher sang `flush: 'post'`.

#### Code Before
```vue
<script setup>
import { ref, watch } from 'vue';
const rows = ref(['A1']);
const list = ref(null);
watch(() => rows.value.length, () => {
  console.log(list.value.lastElementChild.textContent);
});
</script>

<template>
  <button @click="rows.push('A' + (rows.length + 1))">Thêm</button>
  <ul ref="list"><li v-for="row in rows" :key="row">{{ row }}</li></ul>
</template>
```

#### Code After
```vue
<script setup>
import { ref, watch } from 'vue';
const rows = ref(['A1']);
const list = ref(null);
watch(() => rows.value.length, () => {
  console.log(list.value.lastElementChild.textContent);
}, { flush: 'post' });
</script>

<template>
  <button @click="rows.push('A' + (rows.length + 1))">Thêm</button>
  <ul ref="list"><li v-for="row in rows" :key="row">{{ row }}</li></ul>
</template>
```

#### Trade-off
Callback quan sát hàng cuối sau cả batch. Nếu yêu cầu cuộn tới một hàng cụ thể, giữ ID đích và tìm đúng hàng đó sau patch.

#### Prevention
Trong test UI, xác nhận node đích là hàng vừa thêm. Kiểm tra cả trường hợp nối nhiều hàng cùng lượt.

#### Interview Answer
Tôi sẽ so ID cuối trong state với ID cuối trong DOM ngay tại watcher. Nếu state đã đúng, tôi để watcher chạy sau patch rồi kiểm lại node mà thao tác cuộn nhắm tới.

### Case: Tác vụ đồng bộ tỷ giá chỉ chạy đúng lần đầu
> group: reliability | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Một effect chuẩn bị xong adapter bất đồng bộ rồi đồng bộ bộ lọc tiền tệ hiện tại.

#### Symptom
Sau lượt đồng bộ USD đầu tiên, đổi sang EUR không tạo lượt đồng bộ thứ hai.

#### Root Cause
Lần đọc duy nhất của `currency.value` nằm sau `await` đầu tiên. Vue đã kết thúc thu thập dependency của effect.

#### Reproduction
Chạy hai module riêng trong project Vue 3. Bản lỗi in `sync USD` một lần. Bản sửa in thêm `sync EUR`.

#### Debugging
Tìm lần đọc đầu tiên của ref trong callback. Dùng hook `onTrack` trong development để xác nhận nguồn có được đăng ký hay không.

#### Tools
Console và debugger đặt điểm dừng hai bên của `await`.

#### Solution
Đọc ref trước `await` và giữ giá trị của lượt chạy vào biến cục bộ.

#### Code Before
```js
import { nextTick, ref, watchEffect } from 'vue';
const currency = ref('USD');
const ready = Promise.resolve();
watchEffect(async () => {
  await ready;
  const selected = currency.value;
  console.log('sync', selected);
});
await nextTick();
currency.value = 'EUR';
await nextTick();
```

#### Code After
```js
import { nextTick, ref, watchEffect } from 'vue';
const currency = ref('USD');
const ready = Promise.resolve();
watchEffect(async () => {
  const selected = currency.value;
  await ready;
  console.log('sync', selected);
});
await nextTick();
currency.value = 'EUR';
await nextTick();
```

#### Trade-off
Mỗi lượt chạy giữ snapshot của nó. Với adapter có thể chậm hoặc có nhiều lượt chạy chồng nhau, đăng ký cleanup để vô hiệu hóa kết quả của lượt cũ.

#### Prevention
Trong test, chờ lần đồng bộ đầu hoàn tất rồi đổi nguồn. Kiểm thêm trường hợp hai lượt trả kết quả ngược thứ tự nếu có I/O thật.

#### Interview Answer
Tôi tìm chỗ ref được đọc. Nếu đọc lần đầu sau await, watchEffect không biết cần chạy lại khi ref đổi. Tôi đọc nguồn trước await hoặc khai báo nguồn bằng watch nếu chỉ có một ID.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Vue 3 | Technical Skills + Experience | Smart Exchange | CV ghi Vue 3 và TypeScript cho frontend Smart Exchange, gồm dashboard và thiết lập lưu theo cặp tiền tệ. Attainia ghi Vue và Vuex, phiên bản Vue chưa được nêu. | Có minh chứng dự án | Dùng Smart Exchange để mở phần hỏi về Vue 3. Kiến thức bổ trợ phỏng vấn về dependency và lịch watcher. |

## english

### EN: How does Vue know which view uses a field?

**VI:** Vue biết view nào dùng một trường bằng cách nào?

**Answer:** Vue tracks the field when the view reads it. A write through the proxy can notify the view that uses that field.

**Answer VI:** Vue theo dõi trường khi view đọc nó. Ghi qua proxy có thể thông báo cho view đang dùng trường đó.

**Vocabulary:** field /fild/ trường, notify /ˈnoʊtəˌfaɪ/ thông báo

**Grammar:** `That uses that field` bổ nghĩa cho `the view`.

### EN: Can I put a number in reactive?

**VI:** Tôi có thể đưa một số vào reactive không?

**Answer:** I use a ref for a number. I read or change the number through its value property in JavaScript.

**Answer VI:** Tôi dùng ref cho một số. Tôi đọc hoặc sửa số qua thuộc tính value trong JavaScript.

**Vocabulary:** number /ˈnʌmbɚ/ số, property /ˈprɑpɚti/ thuộc tính

**Grammar:** `Through` chỉ đường truy cập trong `through its value property`.

### EN: When can a computed value use its cache?

**VI:** Khi nào computed có thể dùng cache của nó?

**Answer:** It can use its cache while its reactive inputs stay the same. If an input changes, Vue checks the result again when it needs the value.

**Answer VI:** Nó có thể dùng cache khi các đầu vào reactive vẫn giữ nguyên. Nếu một đầu vào đổi, Vue kiểm tra lại kết quả lúc cần giá trị.

**Vocabulary:** cache /kæʃ/ bộ nhớ đệm, input /ˈɪnˌpʊt/ đầu vào

**Grammar:** `While` nối điều kiện đang kéo dài với hành động có thể xảy ra trong khoảng đó.

### EN: Which watcher can read the updated owner DOM?

**VI:** Watcher nào có thể đọc DOM đã cập nhật của component sở hữu nó?

**Answer:** I use a post watcher. It runs after Vue updates the DOM of that component.

**Answer VI:** Tôi dùng watcher post. Nó chạy sau khi Vue cập nhật DOM của component đó.

**Vocabulary:** owner /ˈoʊnɚ/ bên sở hữu, after /ˈæftɚ/ sau khi

**Grammar:** `After` đi với mệnh đề ở hiện tại đơn trong câu này.

### EN: Why does a local copy of a price stay the same?

**VI:** Vì sao bản sao cục bộ của giá vẫn giữ nguyên?

**Answer:** The copy holds the number from the first read. I read the price from the reactive object again to get the new number.

**Answer VI:** Bản sao giữ số ở lần đọc đầu. Tôi đọc lại giá từ object reactive để lấy số mới.

**Vocabulary:** copy /ˈkɑpi/ bản sao, price /praɪs/ giá

**Grammar:** `To get` chỉ mục đích của lần đọc lại.

### EN: When does watchEffect track reads in an async function?

**VI:** WatchEffect theo dõi lần đọc ở thời điểm nào trong hàm async?

**Answer:** It tracks reactive reads during the first synchronous part of the function. I read the fields I need before the first await.

**Answer VI:** Nó theo dõi các lần đọc reactive ở phần đồng bộ đầu của hàm. Tôi đọc các trường cần dùng trước await đầu tiên.

**Vocabulary:** synchronous /ˈsɪŋkrənəs/ đồng bộ, await /əˈweɪt/ chờ

**Grammar:** `I need` bổ nghĩa cho `the fields`. Có thể viết đầy đủ là `the fields that I need`.

## quick-review

### Key concepts

- Vue 2 cài getter/setter trên property đã biết. Với Vue 3, mutate qua proxy để Vue biết cả việc thêm hoặc xóa khóa.
- Ref theo dõi qua `.value`. Reactive theo dõi các thuộc tính qua proxy. Computed lưu kết quả một hàm dẫn xuất từ nguồn reactive.
- Việc ghi state và việc DOM được patch có thể nằm ở hai thời điểm trong cùng một lượt cập nhật của Vue.

### Mechanisms

- Consumer đang chạy đọc nguồn → Vue ghi dependency. Ghi nguồn qua proxy hoặc ref → runtime thông báo và scheduler xử lý consumer liên quan.
- `watch` khai báo nguồn. `watchEffect` theo dõi các lần đọc đồng bộ. Getter computed chạy theo nhu cầu và cập nhật dependency theo nhánh thực tế.
- Watcher mặc định đứng trước patch DOM của component sở hữu nó. Post đứng sau patch. Sync chạy ngay với từng thay đổi liên quan.

### Common mistakes

- Ghi qua raw object. Tách một primitive rồi kỳ vọng consumer còn đọc qua proxy. Dùng `watch(state.count, ...)` khi `state.count` chỉ là số.
- Đọc dependency duy nhất sau await. Dùng đồng hồ thường trong computed rồi chờ kết quả đổi. So hai đối số deep watch như hai bản sao độc lập.

### Production solutions

- Dùng getter hoặc `toRef` theo đúng cấp object cần giữ. Thay snapshot qua một ref khi nhận dữ liệu mới từ bên ngoài.
- Đo DOM trong watcher post hoặc sau `nextTick`. Thử hai lần ghi trong cùng handler để xác nhận có cần quan sát trạng thái trung gian không.

### Interview keywords

- Proxy trap, dependency tracking, lazy evaluation, cached result, deep traversal, batched updates, flush timing.

### Câu hỏi đào sâu

- Nếu effect có hai nhánh và một điều kiện reactive, lần đổi nhánh nào thay tập dependency đã thu thập?
- Nếu console thấy state mới nhưng computed và DOM đều cũ, probe nào phân biệt lỗi ghi raw với lỗi đọc một bản copy?
