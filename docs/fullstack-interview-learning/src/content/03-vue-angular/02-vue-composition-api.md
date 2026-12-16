Khi tách logic từ một Vue component, ai giữ state, ai được sửa nó và ai dọn side effect? Ba câu hỏi này giúp bạn giải thích cả cách thiết kế component lẫn cách debug khi UI giữ dữ liệu cũ. CV có Vue 3 và TypeScript ở Smart Exchange, một điểm bắt đầu để nói về hợp đồng component trên dashboard và phần thiết lập theo cặp tiền.

## objectives

- Chọn được ranh giới giữa component, composable và hàm thuần cho một tính năng cụ thể.
- Xác định được lúc nào template ref có phần tử, lúc nào dọn tài nguyên và watcher nào cần tự quản vòng đời.
- Truyền được prop đổi theo thời gian vào composable, kể cả khi dùng destructure trong Vue 3.5.
- Thiết kế được hợp đồng props, emits, slot và provide/inject cho ba tầng component.
- Tái hiện được lỗi do event dừng ở wrapper và lỗi draft sửa ngược dữ liệu của cha.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| composition | /ˌkɑmpəˈzɪʃən/ | kết hợp | Tổ chức state, hàm và hook theo từng phần nghiệp vụ |
| composable | /kəmˈpoʊzəbəl/ | hàm tái sử dụng logic | Hàm dùng Composition API để đóng gói logic có trạng thái |
| lifecycle | /ˈlaɪfˌsaɪkəl/ | vòng đời | Các mốc tạo, gắn, cập nhật và tháo instance |
| mount | /maʊnt/ | gắn | Đưa cây DOM của component vào container cha |
| cleanup | /ˈklinˌʌp/ | dọn tài nguyên | Hủy tác vụ hoặc bỏ đăng ký khi chủ sở hữu hết vòng đời |
| prop | /prɑp/ | đầu vào component | Giá trị cha gửi xuống con |
| emit | /ɪˈmɪt/ | phát sự kiện | Gọi handler mà cha trực tiếp đăng ký cho component |
| slot | /slɑt/ | khe nội dung | Cho cha cung cấp phần hiển thị tại vị trí do con chọn |
| injection | /ɪnˈdʒɛkʃən/ | tiêm phụ thuộc | Tra giá trị từ provider qua một key |
| ownership | /ˈoʊnɚˌʃɪp/ | quyền sở hữu | Quyết định nơi ghi dữ liệu và chịu trách nhiệm dọn tài nguyên |

## fundamentals

### WHAT: Tổ chức code quanh phần việc

Composition API cho phép khai báo state, giá trị dẫn xuất, watcher và lifecycle hook ngay cạnh nhau. Ví dụ, logic chọn cặp tiền có thể gom nguồn ID, hành động đổi ID và công việc đồng bộ thiết lập. Options API vẫn là một lựa chọn được hỗ trợ. Nếu component nhỏ, chia theo `data`, `methods` và `computed` cũng dễ đọc. Trong SFC, `<script setup>` là cú pháp biên dịch trên nền `setup()`. Code bên trong chạy cho từng instance và các binding cấp cao trong block được dùng từ template. [Vue, Composition API FAQ](https://vuejs.org/guide/extras/composition-api-faq.html), [Vue, script setup](https://vuejs.org/api/sfc-script-setup.html)

### WHY: Ranh giới cho biết ai được làm gì

Component điều phối giao diện. Composable như `usePreview` có thể nhận nguồn reactive, giữ dữ liệu riêng và trả refs cùng thao tác. Một hàm thuần tính nhãn từ hai chuỗi thì chỉ cần đối số và kết quả. Khi hai component gọi cùng composable, state tạo bên trong mỗi lần gọi là riêng. Đặt một ref ngoài hàm sẽ chia sẻ ref đó cho các caller của module, kể cả qua các request trong cùng tiến trình SSR nếu module được dùng lại. [Vue, Composables](https://vuejs.org/guide/reusability/composables.html), [Vue, SSR](https://vuejs.org/guide/scaling-up/ssr.html#cross-request-state-pollution)

### HOW: Truyền dữ liệu theo chủ sở hữu

- Với cha con, cha truyền props xuống. Con emit ý định như `save` hoặc `update:modelValue`. Component event chỉ đến listener gắn trên component đã phát. Nếu có wrapper ở giữa, thiết kế wrapper để chuyển tiếp event.
- `v-model` mặc định trên component tương ứng với prop `modelValue` và event `update:modelValue`. Từ Vue 3.4, `defineModel()` khai báo cặp đó và trả model ref. Với `v-model:query`, hợp đồng là `query` và `update:query`.
- Slot cho cha quyết định cách hiển thị. Slot props cho con đưa dữ liệu vào nội dung đó. Biểu thức trong slot thuộc scope của cha, cộng các slot props đã nhận.
- Provide/inject hợp với ngữ cảnh dùng trong một subtree, như cấu hình của một bộ form. Dùng `Symbol` hoặc `InjectionKey<T>` cho key. Provider có thể truyền ref để giữ liên kết reactive, và dùng `readonly` cùng hàm cập nhật để giữ quyền ghi tại nguồn. [Vue, Component Events](https://vuejs.org/guide/components/events.html), [Vue, Component v-model](https://vuejs.org/guide/components/v-model.html), [Vue, Slots](https://vuejs.org/guide/components/slots.html), [Vue, Provide / Inject](https://vuejs.org/guide/components/provide-inject.html)

### Khi nào dùng, khi nào không

- Giữ draft cục bộ nếu nó thuộc panel. Khi yêu cầu đóng panel đồng nghĩa bỏ draft, unmount panel hoặc reset draft tường minh nếu instance vẫn được giữ, chẳng hạn khi dùng `v-show` hoặc `KeepAlive`. Đưa state lên cha gần nhất khi hai con phải phối hợp. Nếu nhiều màn hình cần đọc và ghi chung, xem bài 3.3 để chọn phạm vi store.
- Truyền getter `() => props.id` hoặc ref cho composable cần đọc ID mới. Truyền chuỗi ngay nếu nó chỉ cần ID khởi tạo. Nêu rõ hợp đồng đó trong chữ ký.
- Đăng ký hook trong lượt `setup` đồng bộ. Tạo side effect chỉ cần DOM trong `onMounted` và thu hồi nó khi tháo. Với watcher, dùng cleanup theo lượt để thu hồi việc đã khởi động từ lần chạy trước.

### Hiểu lầm thường gặp

- Tách primitive từ `reactive()` lấy giá trị tại thời điểm tách. Nếu trường đang là proxy lồng, phép tách vẫn giữ proxy đó nhưng bỏ lỡ lần thay cả trường. Tách trực tiếp từ `defineProps()` trong `<script setup>` dùng compiler transform bật mặc định từ Vue 3.5. Xem bài 3.1 về Vue 3 Proxy, accessor `Object.defineProperty` của Vue 2 và cache của `computed`.
- `onMounted` cho biết DOM của component đã được tạo và con đồng bộ đã mount. Nó không đợi mọi con bất đồng bộ hoặc nội dung trong `Suspense`. Template ref có thể trở về `null` khi nhánh `v-if` bị tháo.
- Props có luồng một chiều. Object truyền xuống vẫn có thể chia sẻ cùng reference, nên sửa trường lồng có thể sửa state của cha. Với editor có nút Hủy, tạo draft phù hợp với cấu trúc dữ liệu. [Vue, Lifecycle Hooks](https://vuejs.org/api/composition-api-lifecycle.html), [Vue, Props](https://vuejs.org/guide/components/props.html#one-way-data-flow)

## internals

Xét một component xem trước tài liệu. Nó nhận `docId` và gọi composable để chuẩn bị nội dung. Người dùng có thể đổi tài liệu trong khi panel vẫn mở.

| Bước | Vue hoặc ứng dụng làm gì | Điều cần kiểm tra |
|---|---|---|
| 1. Biên dịch SFC | Compiler nhận macro `defineProps`, tạo khai báo props và chuyển lần đọc biến đã destructure trong cùng block thành lần đọc prop | Phiên bản compiler có bật reactive props destructure hay chưa |
| 2. Chạy setup | Runtime thiết lập instance, chạy logic khởi tạo và gắn hook cùng watcher tạo đồng bộ vào vòng đời phù hợp | Composable được gọi lúc nào và state được tạo ở phạm vi nào |
| 3. Mount | Runtime dựng và chèn DOM rồi gọi hook mounted theo hợp đồng của Vue | Template ref có node ở nhánh đang hiển thị |
| 4. Đổi đầu vào | Cha cập nhật dữ liệu, con nhận prop mới. Watcher đọc getter và có thể thu hồi tác vụ trước đó | Getter có đọc prop lúc chạy và cleanup có đăng ký không |
| 5. Unmount | Vue dừng render effect và watcher gắn với component. Cleanup của ứng dụng giải phóng tài nguyên bên ngoài | Timer, observer hoặc watcher tạo rời scope đã dừng chưa |

`watch` theo dõi nguồn được chỉ định. `watchEffect` theo dõi các lần đọc reactive trong phần chạy đồng bộ của effect. Cả hai có lựa chọn flush. Mặc định callback cập nhật chạy trước khi DOM của chính component được cập nhật và sau cập nhật của cha nếu có. Dùng `flush: 'post'` khi callback cần DOM mới, còn `sync` chạy ngay và không batch. Xem bài 3.1 để lần thứ tự cụ thể. Với callback async, đăng ký cleanup trước `await` để kịp hủy lượt cũ. Vue 3.5 thêm `onWatcherCleanup`, API này yêu cầu gọi đồng bộ. Callback `onCleanup` truyền vào watcher gắn trực tiếp với watcher và không có giới hạn đồng bộ đó. [Vue, Watchers](https://vuejs.org/guide/essentials/watchers.html#side-effect-cleanup)

`onBeforeUnmount` chạy khi instance còn hoạt động. Đến `onUnmounted`, component con đã được tháo và các effect liên kết đã dừng. Nếu dùng `KeepAlive`, instance có thể chỉ bị đưa vào cache. Dùng `onActivated` và `onDeactivated` để quản lý việc đang chạy theo trạng thái hiện diện. Thiết kế thao tác thu hồi theo cách gọi lặp vẫn an toàn. [Vue, Lifecycle Hooks](https://vuejs.org/api/composition-api-lifecycle.html), [Vue, KeepAlive](https://vuejs.org/guide/built-ins/keep-alive.html#lifecycle-of-cached-instance)

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ một hộp cho mỗi instance và ghi các effect thuộc hộp đó. Trong Vue, scope quản lý effect, còn hook được đăng ký lên instance đang hoạt động. Một callback chạy muộn có thể đã ra khỏi ngữ cảnh đó. Trường hợp top-level `await` trong `<script setup>` có chuyển đổi riêng để giữ ngữ cảnh sau `await`. Khác biệt này đến từ SFC compiler, còn phép destructuring của JavaScript thông thường vẫn lấy giá trị ở thời điểm đánh giá. [Vue, script setup](https://vuejs.org/api/sfc-script-setup.html#top-level-await), [Vue, Effect Scope](https://vuejs.org/api/reactivity-advanced.html#effectscope)

## workflow

```seq
title: Lưu bản nháp qua hợp đồng cha con
actors: Parent | Editor | Preview
Parent -> Editor: truyền bản ghi hiện tại qua prop
Editor -> Preview: truyền bản nháp đang sửa
Editor -> Parent: emit save kèm payload
Parent -> Parent: lưu và xác nhận dữ liệu mới
Parent -> Editor: truyền bản ghi đã xác nhận khi có phản hồi
```

Đọc theo thứ tự thời gian. Editor giữ draft riêng cho đến khi bấm Lưu. Preview chỉ đọc draft để hiển thị. Nếu API báo lỗi, cha có thể đưa trạng thái lỗi xuống và Editor vẫn giữ draft để thử lại. Nếu người dùng đổi ID bản ghi lúc còn draft chưa lưu, cần chọn chính sách xác nhận bỏ thay đổi hoặc giữ draft theo ID.

## code

### Ví dụ 1: Cha cung cấp template, con cung cấp slot prop

Đặt file sau làm `App.vue` trong app Vue 3. Callback slot do cha khai báo có thể dùng cả giá trị của cha lẫn ID do con đưa vào.

```vue
<script setup>
import { defineComponent, h } from "vue";

const prefix = "Bản ghi";
const ResultRow = defineComponent({
  props: { rowId: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h("li", slots.default?.({ id: props.rowId }) ?? props.rowId);
  },
});
</script>

<template>
  <ul>
    <ResultRow row-id="A7" v-slot="{ id }">{{ prefix }} {{ id }}</ResultRow>
    <ResultRow row-id="B2" />
  </ul>
</template>
```

Màn hình hiển thị hai dòng `Bản ghi A7` và `B2`. Lần đầu `ResultRow` gọi slot với `{ id: 'A7' }`. Lần sau không có slot nên nó hiển thị ID trực tiếp.

**Lỗi thường gặp** Đọc `rowId` trực tiếp trong nội dung slot của cha. Cha chỉ nhận tên `id` qua slot props trong ví dụ này.

**Ứng dụng production** Dùng slot cho vùng hiển thị tùy màn hình mà vẫn giữ một component kiểm soát cấu trúc hàng.

### Ví dụ 2: Observer sống cùng phần tử của panel

Trong app Vue 3, mount SFC sau ở nhánh `v-if` của một component cha. Mỗi lần mount tạo một observer cho node của instance đó.

```vue
<script setup>
import { onMounted, onUnmounted, ref } from "vue";

const panel = ref(null);
const width = ref(0);
let observer;

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.round(entry.contentRect.width);
  });
  observer.observe(panel.value);
});

onUnmounted(() => observer?.disconnect());
</script>

<template>
  <section ref="panel" style="width: 240px">
    {{ width }} px
  </section>
</template>
```

Nhãn bắt đầu ở `0 px` và thành `240 px` khi observer báo kích thước. `onMounted` chạy sau khi ref được gắn. Khi cha tắt `v-if`, hook unmount ngắt observer. Nếu chính node `section` có thể bị thay trong khi instance còn sống, cần quản lý đăng ký theo node hiện thời.

**Lỗi thường gặp** Gọi `observe(panel.value)` ngay trong setup, khi ref chưa trỏ vào DOM.

**Ứng dụng production** Đo container chart khi kích thước panel thay đổi và ngắt theo vòng đời của view.

### Ví dụ 3: Hợp đồng nguồn đọc và hợp đồng giá trị khởi tạo

Block sau chạy bằng JavaScript thuần để tách việc truyền đối số khỏi cách Vue phát hiện thay đổi.

```js run
function makeRequestKey(readId) {
  return () => "preview/" + readId();
}

const view = { currentId: "a7" };
const originalId = view.currentId;
const fromCurrent = makeRequestKey(() => view.currentId);
const fromInitial = makeRequestKey(() => originalId);

view.currentId = "b2";
console.log(fromCurrent());
console.log(fromInitial());
```
```output
preview/b2
preview/a7
```

Hai hàm đều gọi getter ở thời điểm dùng. Getter đầu đọc property hiện tại. Getter sau đọc tên chứa chuỗi đã lấy trước đó. Trong Vue, nếu getter đầu đọc prop trong `watch`, Vue theo dõi lần đọc đó.

**Lỗi thường gặp** Bọc snapshot trong arrow rồi nghĩ việc thêm arrow đã khôi phục liên kết với nguồn.

**Ứng dụng production** Khi dùng lại composable cho cả ID cố định lẫn ID thay đổi, nhận getter hoặc chuẩn hóa `MaybeRefOrGetter` bằng `toValue` từ Vue 3.3. Đặt lần đọc trong ngữ cảnh cần theo dõi. [Vue, toValue](https://vuejs.org/api/reactivity-utilities.html#tovalue)

## comparison

| Kênh | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Props và emits | Input và ý định ghi thấy ngay ở nơi dùng. Dễ test theo từng component | Wrapper sâu có thể phải lặp tham số và event | Hai tầng trao đổi hoặc component có API công khai |
| Component `v-model` | Mẫu đồng bộ giá trị chuẩn và ngắn | Hai phía cần thống nhất thời điểm phát, giá trị rỗng và mặc định | Input tái sử dụng có giá trị do cha giữ |
| Scoped slot | Caller kiểm soát markup, component vẫn giữ logic | Cần định nghĩa dữ liệu slot ổn định. Một số hành vi UI dễ bị phân tán vào caller | Bảng hoặc list cho tùy biến cách vẽ từng hàng |
| Provide / inject | Truyền ngữ cảnh tới nhiều cấp con và cho phép provider gần hơn ghi đè | Nguồn giá trị ít rõ ở call site. Test cần cấp provider hoặc fallback | Một bộ field dùng chung form context trong subtree |

## questions

### Q: Composition API là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vue3 | project: -

**Ngắn:** Đây là nhóm API của Vue để khai báo state, effect và hook bằng các hàm. Tôi có thể gom mọi thứ liên quan đến cùng một nghiệp vụ trong setup, rồi trích thành composable khi chỗ khác cần dùng.

**Sâu:** `ref`, `computed`, `watch` và hook như `onMounted` có thể nằm trong cùng khối logic. Options API vẫn dùng được trong Vue 3. **Bẫy follow-up.** `<script setup>` là một cách viết được compiler xử lý. Composition API cũng chạy trong `setup()` thông thường.

### Q: Composable là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vue3, component-design | project: -

**Ngắn:** Tôi dùng composable để đóng gói logic có trạng thái dùng lại, ví dụ nạp dữ liệu theo một ID và cung cấp trạng thái loading. Component gọi hàm rồi dùng refs và các thao tác mà nó trả về.

**Sâu:** Trả một object thường chứa refs giúp caller destructure mà vẫn giữ được ref. Nếu trả `reactive({ loading: false })` và caller tách `loading`, caller lấy boolean hiện tại. **Bẫy follow-up.** State đặt ngoài hàm có thể được chia sẻ giữa nhiều lần gọi. Quyết định đó phải thuộc hợp đồng của composable.

### Q: Các lifecycle hook chính trong Vue là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vue3 | project: -

**Ngắn:** Tôi khởi tạo logic trong setup, dùng mounted để làm việc với DOM đã gắn, updated để quan sát DOM đã cập nhật và unmounted để dọn tài nguyên còn giữ. Vue có các hook before tương ứng khi cần chạy trước mỗi mốc.

**Sâu:** Nếu chỉ cần đọc DOM sau một lần đổi cụ thể, chờ `nextTick` từ nơi ghi hoặc dùng post watcher cho nguồn đó. `onUpdated` có thể chạy vì nhiều nguồn khác nhau và ghi state ở đó có thể tạo chu kỳ cập nhật. **Bẫy follow-up.** Mounted và updated không chạy trong SSR.

### Q: Props và emits trong Vue dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vue3, component-design | project: -

**Ngắn:** Cha dùng props để đưa dữ liệu xuống. Con phát event để báo thao tác như chọn một dòng hay lưu bản nháp. Tôi để cha xử lý ý định đó nếu cha đang sở hữu dữ liệu.

**Sâu:** `defineEmits` mô tả tên và payload của event. Với wrapper, listener cho event đã khai báo cần được gọi bằng emit của wrapper nếu muốn cha nhận. **Bẫy follow-up.** DOM event có cơ chế bubbling riêng. Component event đi tới listener của component phát ra nó.

### Q: Khi nào dùng provide/inject?
> type: practical | difficulty: middle | priority: P1 | skills: vue3, component-design | project: -

**Ngắn:** Tôi dùng khi nhiều component ở sâu trong cùng cây cần chung ngữ cảnh, chẳng hạn form và các field. Tôi để provider giữ quyền cập nhật và dùng một key riêng để tránh đụng tên.

**Sâu:** Vue lấy provider gần nhất có key tương ứng. Nếu cung cấp ref, consumer nhận chính ref đó và đọc `.value` trong script. Nếu cung cấp `ref.value` đang là số, consumer chỉ nhận số ở thời điểm cung cấp. **Bẫy follow-up.** Test riêng consumer cần dựng provider phù hợp hoặc cung cấp fallback qua `inject`.

### Q: Vì sao biến destructure từ defineProps vẫn cập nhật trong Vue 3.5?
> type: mechanism | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Từ Vue 3.5, compiler của SFC viết lại lần đọc biến đó trong cùng block thành lần đọc property của props. Nếu tôi truyền biến thẳng vào hàm khác, hàm vẫn nhận giá trị đã đánh giá lúc gọi.

**Sâu:** `usePreview(() => docId)` giữ một đường đọc mà compiler có thể chuyển thành `() => props.docId`. `watch(docId, cb)` với prop đã destructure bị compiler báo lỗi. Dùng `watch(() => docId, cb)`. **Bẫy follow-up.** Cùng cú pháp tách từ `reactive()` hoặc từ tham số `setup(props)` không được biến đổi như macro trực tiếp trong `<script setup>`.

### Q: Vì sao lần gọi usePreview thứ hai có thể thấy dữ liệu của lần đầu?
> type: production | difficulty: middle | priority: P1 | skills: vue3, component-design | project: -

**Ngắn:** Tôi sẽ mở composable và xem ref được tạo bên trong hàm hay bên ngoài. Nếu ref nằm ở module scope, hai panel có thể đang dùng chung một ref. Nếu mỗi panel cần preview riêng, tôi khởi tạo nó trong từng lần gọi.

**Sâu:** So hai ref bằng `===` và đổi ID ở một panel. Nếu chia sẻ có chủ ý, cần quyết định tuổi thọ và key của cache. **Bẫy follow-up.** Với SSR, singleton theo module có thể sống qua nhiều request, nên state theo người dùng phải theo instance ứng dụng hay request thích hợp.

### Q: Vì sao watcher tạo sau khi nạp cấu hình còn chạy sau khi đóng màn hình?
> type: production | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Watcher được tạo trong callback async có thể nằm ngoài scope của component, nên unmount không dừng nó. Tôi sẽ tạo watcher đồng bộ trong setup rồi để callback bỏ qua khi cấu hình chưa sẵn sàng, hoặc quản lý hàm stop rõ ràng.

**Sâu:** Thử đóng view trước và sau lúc cấu hình về. Nếu giữ cách tạo muộn, cần tránh tạo watcher khi owner đã ngừng và thu hồi watcher được tạo trước đó. **Bẫy follow-up.** `await` cấp cao nhất trong `<script setup>` là trường hợp compiler có xử lý ngữ cảnh riêng.

### Q: Vì sao component có defineModel default có thể khác giá trị của cha?
> type: follow-up | difficulty: middle | priority: P1 | skills: vue3, component-design | project: -

**Ngắn:** Nếu ref của cha đang là undefined và con có default, con có thể hiển thị default trong khi ref của cha vẫn là undefined. Nếu cả hai cần cùng giá trị ngay từ đầu, tôi khởi tạo giá trị ở cha.

**Sâu:** Prop default được giải quyết ở phía con. Bước đó không phát `update:modelValue` để ghi vào cha. **Bẫy follow-up.** Prop mặc định có thể vẫn được dùng khi cha có truyền binding nhưng giá trị binding là `undefined`. [Vue, defineModel](https://vuejs.org/api/sfc-script-setup.html#definemodel)

### Q: Khi component nằm trong KeepAlive, đóng tab có dừng công việc của tab không?
> type: follow-up | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Nếu tab chỉ bị vô hiệu hóa và vẫn nằm trong cache, tôi không dựa vào unmounted để dừng polling. Tôi dùng deactivated để tạm dừng và activated để chạy lại nếu tab cần dữ liệu mới.

**Sâu:** `onActivated` cũng được gọi ở lần mount đầu của instance được cache. `onDeactivated` cũng được gọi khi instance bị unmount. Giữ một handle cho tác vụ đang sống để tránh mở hai lần. **Bẫy follow-up.** `v-show` chỉ đổi hiển thị, nên cần cơ chế điều khiển khác nếu trạng thái cần bám visibility.

## cases

### Case: Panel giữ khóa tài liệu cũ sau khi cha chuyển mục
> group: state | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Cha giữ một panel mounted khi chuyển giữa hai tài liệu. Panel dùng composable nhận giá trị, ref hoặc getter để dựng khóa preview.

#### Symptom
Cha chuyển từ `A7` sang `B2`, nhưng panel tiếp tục hiển thị `preview/A7`.

#### Root Cause
Vue 3.5 biên dịch lần đọc `docId` thành lần đọc prop. Ở bản lỗi, lần đọc làm đối số xảy ra lúc setup. Composable giữ chuỗi thu được. `computed` bên trong gọi `toValue` trên chuỗi đó và không đọc prop.

#### Reproduction
Dùng Vue 3.5+. Lưu từng bản làm `PreviewPanel.vue`. Trong cha, khai báo `const id = ref('A7')`, render `<PreviewPanel :doc-id="id" />` và thêm nút `@click="id = 'B2'"`. Bấm nút một lần, giữ nguyên instance panel.

#### Debugging
So prop trong Vue Devtools với nhãn hiển thị. Dừng ở lần gọi composable và kiểm đối số là chuỗi hay hàm. Sau khi đổi prop, kiểm getter của computed có chạy lại không.

#### Tools
Vue Devtools, breakpoint trong `usePreviewKey` và phép kiểm văn bản sau khi đổi prop.

#### Solution
Truyền getter đọc `docId` để `toValue` đọc prop khi computed được đánh giá.

#### Code Before
```vue
<script setup>
import { computed, toValue } from "vue";

const { docId } = defineProps({ docId: { type: String, required: true } });

function usePreviewKey(source) {
  return computed(() => "preview/" + toValue(source));
}

const previewKey = usePreviewKey(docId);
</script>

<template><output>{{ previewKey }}</output></template>
```

#### Code After
```vue
<script setup>
import { computed, toValue } from "vue";

const { docId } = defineProps({ docId: { type: String, required: true } });

function usePreviewKey(source) {
  return computed(() => "preview/" + toValue(source));
}

const previewKey = usePreviewKey(() => docId);
</script>

<template><output>{{ previewKey }}</output></template>
```

#### Trade-off
Getter giữ liên kết với prop hiện thời. Nếu người dùng đã bắt đầu xuất bản cho tài liệu A7, bước xuất bản có thể cần snapshot A7 tại lúc bấm để mọi bước của tác vụ dùng cùng một ID.

#### Prevention
Kiểm thử cập nhật props trên cùng instance. Nếu hỗ trợ Vue 3.4 theo cấu hình mặc định, dùng `const props = defineProps(...)` và `() => props.docId`.

#### Interview Answer
Tôi sẽ đổi ID ở cha mà không remount panel. Nếu prop mới đã tới con nhưng khóa vẫn cũ, tôi xem composable đang giữ chuỗi hay đang đọc prop qua getter. Ở đây đổi sang getter là đủ để computed nhận được ID mới.

### Case: Theo dõi tín hiệu refresh vẫn ghi log sau khi màn hình đóng
> group: memory | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Một màn hình tạo watcher sau bước khởi tạo bất đồng bộ. Tín hiệu refresh ở bên ngoài màn hình và tiếp tục sống khi màn hình đóng.

#### Symptom
Tăng tín hiệu sau khi đóng vẫn in `refresh 2`. Mount lại có thể tạo thêm một watcher xử lý cùng tín hiệu.

#### Root Cause
Scope hoạt động chỉ trong lượt gọi đồng bộ của `owner.run`. Tiếp tục sau `await` đã ra khỏi lượt đó, nên watcher không thuộc scope cần dừng.

#### Reproduction
Chạy từng block như file ESM trong một thư mục có package `vue`. `owner.stop()` mô phỏng tháo chủ sở hữu. Bản lỗi in `refresh 1` và `refresh 2`. Bản sửa chỉ in `refresh 1`.

#### Debugging
Thêm log tại nơi tạo watcher, nơi đóng màn hình và callback refresh. Nếu callback chạy sau stop, kiểm nơi tạo còn có scope hay không bằng `getCurrentScope()`.

#### Tools
Node.js với Vue 3, console và breakpoint trước lúc gọi `watch`.

#### Solution
Vào lại scope bằng `owner.run` ngay tại nơi tạo watcher sau `await`. Trong component có thể chọn khai báo watcher đồng bộ và mở điều kiện xử lý khi dữ liệu đã nạp.

#### Code Before
```js
import { effectScope, nextTick, ref, watch } from "vue";

const epoch = ref(0);
const owner = effectScope();
await owner.run(async () => {
  await Promise.resolve();
  watch(epoch, (n) => console.log("refresh", n));
});

epoch.value++;
await nextTick();
owner.stop();
epoch.value++;
await nextTick();
```

#### Code After
```js
import { effectScope, nextTick, ref, watch } from "vue";

const epoch = ref(0);
const owner = effectScope();
await owner.run(async () => {
  await Promise.resolve();
  owner.run(() => watch(epoch, (n) => console.log("refresh", n)));
});

epoch.value++;
await nextTick();
owner.stop();
epoch.value++;
await nextTick();
```

#### Trade-off
Scope tường minh hợp với nhóm effect khởi tạo ngoài component. Với tác vụ thật có thể hoàn tất sau lúc đóng, kiểm `owner.active` trước khi gọi `run` để tránh gọi scope đã dừng. Việc dừng scope chỉ thu hồi tài nguyên bên ngoài nếu có cleanup đăng ký cho tài nguyên đó.

#### Prevention
Phát tín hiệu sau khi đóng và sau khi mở lại. Đếm số callback thực chạy cho mỗi tín hiệu.

#### Interview Answer
Tôi sẽ tạo một tín hiệu refresh bên ngoài view rồi phát nó sau khi đóng. Nếu nó vẫn được xử lý, tôi kiểm watcher được tạo lúc nào. Trong ví dụ này, watcher được tạo sau await và đã ra khỏi scope, nên tôi gắn nó lại với scope lúc đăng ký.

### Case: Nút xác nhận ở con bấm được nhưng cha không lưu
> group: state | tech: vue3, component-design | priority: P1 | project: -

#### Scenario
Case minh họa: Cha nghe event `confirm` từ wrapper. Nút thật nằm trong một component con của wrapper.

#### Symptom
Nhấn nút có phát event ở con nhưng log của cha vẫn trống.

#### Root Cause
Wrapper đã khai báo event `confirm`, nên listener của cha gắn vào event của wrapper. Event từ con chỉ đến listener trên chính thẻ con. Wrapper chưa nghe và phát lại.

#### Reproduction
Lưu từng bản thành `ConfirmBox.vue`. Dùng `<ConfirmBox @confirm="save" />` ở cha, với `save = id => console.log('saved', id)` trong script. Bấm Xác nhận. Bản sửa in đúng một dòng `saved A7`.

#### Debugging
Đặt breakpoint ở listener click và callback `save`. Nếu chỉ tới điểm đầu, kiểm thẻ con trong wrapper có `@confirm` hay chưa.

#### Tools
Vue Devtools để xem cây component, trình gỡ lỗi browser và phép kiểm payload cha nhận.

#### Solution
Wrapper nghe event của con rồi emit lại cùng payload qua API công khai.

#### Code Before
```vue
<script setup>
import { defineComponent, h } from "vue";

const emit = defineEmits(["confirm"]);
const ConfirmButton = defineComponent({
  emits: ["confirm"],
  setup(_, { emit }) {
    return () => h("button", { onClick: () => emit("confirm", "A7") }, "Xác nhận");
  },
});
</script>

<template><ConfirmButton /></template>
```

#### Code After
```vue
<script setup>
import { defineComponent, h } from "vue";

const emit = defineEmits(["confirm"]);
const ConfirmButton = defineComponent({
  emits: ["confirm"],
  setup(_, { emit }) {
    return () => h("button", { onClick: () => emit("confirm", "A7") }, "Xác nhận");
  },
});
</script>

<template><ConfirmButton @confirm="emit('confirm', $event)" /></template>
```

#### Trade-off
Chuyển tiếp tường minh thêm một dòng code và giữ được hợp đồng khi wrapper đổi root. Nếu wrapper không khai báo event, listener có thể đi qua fallthrough attrs với root phù hợp. Khi ấy hành vi phụ thuộc cấu trúc root và việc chuyển attrs. [Vue, Fallthrough Attributes](https://vuejs.org/guide/components/attrs.html)

#### Prevention
Mount wrapper qua API công khai, bấm nút và kiểm cha nhận đúng một event cùng ID mong đợi.

#### Interview Answer
Tôi sẽ theo event từ nút đến đúng thẻ component mà cha đang nghe. Ở đây cha nghe wrapper, trong khi nút phát event từ component con. Tôi nối hai tầng bằng một listener chuyển tiếp rồi kiểm lại payload.

### Case: Bấm Hủy mà tùy chọn hiển thị vẫn bị đổi
> group: data-consistency | tech: vue3, component-design | priority: P1 | project: -

#### Scenario
Case minh họa: Editor nhận object cấu hình từ cha và tạo draft bằng spread. Nút Hủy chỉ đóng editor, vì dữ liệu gốc được kỳ vọng chưa bị ghi.

#### Symptom
Tắt hiển thị ngay trong draft rồi bấm Hủy. Màn hình cha cũng đã tắt hiển thị.

#### Root Cause
Spread sao chép object ngoài. `draft.display` và `settings.display` trỏ cùng object. Phép ghi trường `showTotals` tác động lên dữ liệu cha đang giữ.

#### Reproduction
Hai block mô phỏng dữ liệu của cha và bản nháp bằng JavaScript thuần. Chạy từng block. `closeEditor()` chỉ đóng editor. Bản lỗi in `false false`, còn bản sửa in `false true`.

#### Debugging
So `draft.display === settings.display` trước lần ghi. Đặt breakpoint ngay trước bước đóng để xác nhận dữ liệu gốc đã đổi từ lúc sửa, trước thao tác Hủy.

#### Tools
Node.js để kiểm alias, breakpoint hoặc Vue Devtools để kiểm thời điểm giá trị nguồn đổi.

#### Solution
Sao chép thêm đúng nhánh `display` mà editor sửa. Chỉ chuyển draft về cha qua thao tác lưu.

#### Code Before
```js run
const settings = { display: { showTotals: true } };
const draft = { ...settings };
let editorOpen = true;

function closeEditor() {
  editorOpen = false;
}

draft.display.showTotals = false;
closeEditor();
console.log(editorOpen, settings.display.showTotals);
```
```output
false false
```

#### Code After
```js run
const settings = { display: { showTotals: true } };
const draft = { ...settings, display: { ...settings.display } };
let editorOpen = true;

function closeEditor() {
  editorOpen = false;
}

draft.display.showTotals = false;
closeEditor();
console.log(editorOpen, settings.display.showTotals);
```
```output
false true
```

#### Trade-off
Copy một nhánh có chi phí nhỏ và hợp với schema đã biết. Nếu editor sửa nhiều tầng, cần chuẩn hóa dữ liệu draft hoặc tạo snapshot đúng theo schema. `structuredClone` chạy với dữ liệu có thể clone, còn Vue proxy truyền trực tiếp vào đó sẽ gây lỗi.

#### Prevention
Kiểm cả hai đường Hủy và Lưu, mỗi đường sửa ít nhất một trường lồng. Xác nhận lúc chưa lưu thì dữ liệu cha giữ nguyên.

#### Interview Answer
Tôi sẽ kiểm dữ liệu cha ngay lúc sửa, trước khi bấm Hủy. Nếu trường bên cha đã đổi, tôi so reference của nhánh bị sửa. Spread ở đây chỉ copy lớp ngoài, nên tôi tách thêm nhánh `display` và chỉ ghi lại khi người dùng lưu.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Vue 3 | Technical Skills + Experience | Smart Exchange | Phát triển frontend Vue 3 và TypeScript, gồm dashboard amCharts và thiết lập lưu theo cặp tiền. | Có minh chứng dự án | Dùng phần việc này để mô tả đầu vào và quyền sở hữu thiết lập. Hook, composable và cơ chế cụ thể dùng kiến thức bổ trợ phỏng vấn khi CV chưa ghi. |
| Component-based Design | Technical Skills + Experience | Smart Hub | Thiết lập cấu trúc frontend Next.js với shared components được dùng lại qua nhiều tính năng. | Có minh chứng dự án | Dẫn chứng về ranh giới và hợp đồng component dùng chung. Chuyển nguyên tắc sang Vue là kiến thức bổ trợ phỏng vấn. |

## english

### EN: What would you put in a Vue composable?

**VI:** Bạn sẽ đặt phần nào trong một Vue composable?

**Answer:** I would put reusable state and logic there. The component can use the refs and actions that the composable returns.

**Answer VI:** Tôi sẽ đặt state và logic dùng lại ở đó. Component có thể dùng các ref và thao tác mà composable trả về.

**Vocabulary:** reusable /riˈjuzəbəl/ dùng lại được, action /ˈækʃən/ thao tác

**Grammar:** `That the composable returns` bổ nghĩa cho `the refs and actions`.

### EN: When is a template ref ready to use?

**VI:** Khi nào có thể dùng template ref?

**Answer:** I can read the element after the component mounts if the element is present. If Vue removes the element, the ref can become null again.

**Answer VI:** Tôi có thể đọc phần tử sau khi component mount nếu phần tử có mặt. Nếu Vue gỡ phần tử, ref có thể trở lại null.

**Vocabulary:** template /ˈtɛmplət/ mẫu, present /ˈprɛzənt/ có mặt

**Grammar:** `If + hiện tại đơn` đặt điều kiện để đọc được phần tử.

### EN: How does a wrapper pass a child event to its parent?

**VI:** Wrapper truyền event của con lên cha như thế nào?

**Answer:** The wrapper listens for the event on its child. It then emits its own event with the same data.

**Answer VI:** Wrapper nghe event trên component con. Sau đó nó phát event của mình với cùng dữ liệu.

**Vocabulary:** wrapper /ˈræpɚ/ thành phần bọc, emit /ɪˈmɪt/ phát

**Grammar:** `Its own` nhấn mạnh event thuộc chính wrapper.

### EN: Why pass a getter to a composable instead of a string?

**VI:** Vì sao truyền getter cho composable thay vì truyền chuỗi?

**Answer:** A getter can read the current prop each time it runs. A string gives the composable the value from the time of the call.

**Answer VI:** Getter có thể đọc prop hiện thời mỗi lần chạy. Chuỗi cung cấp cho composable giá trị tại lúc gọi.

**Vocabulary:** getter /ˈɡɛtɚ/ hàm đọc giá trị, current /ˈkɝənt/ hiện thời

**Grammar:** `Each time + mệnh đề` diễn tả việc lặp lại qua mỗi lần gọi.

### EN: Who should own the draft of an edit form?

**VI:** Ai nên sở hữu bản nháp của form chỉnh sửa?

**Answer:** The editor can keep a local draft until the user saves it. On save, it sends the changes to the parent.

**Answer VI:** Editor có thể giữ bản nháp cục bộ đến khi người dùng lưu. Khi lưu, nó gửi thay đổi lên cha.

**Vocabulary:** draft /dræft/ bản nháp, local /ˈloʊkəl/ cục bộ

**Grammar:** `Until + mệnh đề` chỉ mốc kết thúc việc giữ draft.

### EN: What happens to a cached tab when it becomes inactive?

**VI:** Điều gì xảy ra khi tab trong cache trở thành inactive?

**Answer:** Vue can keep its component instance in memory. I can pause polling when the tab becomes inactive and resume it when it is active again.

**Answer VI:** Vue có thể giữ instance của component trong bộ nhớ. Tôi có thể tạm dừng polling khi tab inactive và chạy tiếp khi tab active lại.

**Vocabulary:** cached /kæʃt/ được lưu trong cache, resume /rɪˈzum/ tiếp tục

**Grammar:** Hai mệnh đề với `when` chỉ thời điểm dừng và chạy lại.

## quick-review

### Key concepts

- Composition API nhóm logic theo phần việc. Mỗi lượt gọi composable có thể tạo state riêng, còn state cấp module có thể dùng chung.
- Props là dữ liệu vào, emits là ý định hoặc kết quả gửi đến listener của component đó. Slot chuyển quyền vẽ nội dung cho cha.

### Mechanisms

- Setup đồng bộ đăng ký hook và watcher theo owner. Mount mở cửa cho side effect cần DOM. Unmount dừng effect gắn với owner và gọi hook dọn tài nguyên.
- Vue 3.5 viết lại lần đọc prop destructure từ macro trong cùng block. Getter giữ đường đọc khi chuyển qua ranh giới hàm.
- Model mặc định là prop `modelValue` và event `update:modelValue`. Inject tra provider gần nhất có cùng key.

### Common mistakes

- Bọc một chuỗi đã tách sẵn trong getter rồi tưởng nó sẽ thấy prop mới.
- Sửa object lồng nằm trong prop hoặc draft copy nông. Cha có thể đổi trước cả khi con emit save.
- Chờ event từ component cháu tự tới cha, hoặc chờ unmount khi tab vẫn ở trong `KeepAlive`.

### Production solutions

- Đổi prop trên cùng instance để kiểm nguồn đọc. Dùng getter hoặc ref cho đầu vào biến đổi.
- Theo dấu tạo và dừng effect. Kiểm một lần đóng trước khi async hoàn tất và một lần đóng sau đó.
- Test wrapper qua props, event và slot công khai. Với form sửa dữ liệu lồng, kiểm cả bỏ thay đổi lẫn gửi payload mới.

### Interview keywords

- Component ownership, reactive props destructure, effect scope, forward event, scoped slot, `onDeactivated`.

### Câu hỏi đào sâu

- Nếu lưu theo bản ghi A7 vẫn đang chạy lúc panel chuyển sang B2, phần nào cần giữ ID snapshot?
- Nếu provider chứa state dùng chung trong subtree, nơi nào cập nhật state khi hai consumer cùng phát ý định ghi?


