Khi nào nên đưa state vào store, và làm sao biết store hay component đang làm màn hình chậm? Bài này đi từ đường ghi Vuex qua form Vuetify tới chi phí cập nhật Vue. CV có Vuex ở Attainia và liệt kê Vuetify trong Technical Skills. Hai dữ kiện đó hỗ trợ hai kiểu câu trả lời khác nhau khi được hỏi về kinh nghiệm.

## objectives

- Phân loại được UI state, state dùng chung và dữ liệu do API sở hữu theo vòng đời và nơi ghi.
- Theo được một lượt `dispatch → commit → state → view` trong module Vuex có namespace.
- Chỉ ra được vì sao một mutation bất đồng bộ làm sai mốc ghi nhận thay đổi.
- Viết được luồng submit đợi kết quả validation của Vuetify 3.
- Phân biệt được chi phí tải bundle, cập nhật component và số lượng node DOM để chọn tối ưu phù hợp.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| store | /stɔr/ | kho trạng thái | Cung cấp một nơi đọc và ghi state dùng chung |
| mutation | /mjuˈteɪʃən/ | thao tác ghi | Handler đồng bộ đổi state khi Vuex commit |
| dispatch | /dɪˈspætʃ/ | điều phối action | Gọi action qua type và payload |
| namespace | /ˈneɪmˌspeɪs/ | không gian tên | Tiền tố tách type và getter của các module |
| selector | /səˈlɛktɚ/ | hàm chọn dữ liệu | Tạo lát cắt hoặc giá trị dẫn xuất cho người đọc |
| validation | /ˌvæləˈdeɪʃən/ | xác thực đầu vào | Đánh giá input theo tập rule của form |
| virtualization | /ˌvɝtʃuələˈzeɪʃən/ | ảo hóa danh sách | Giới hạn số hàng được mount quanh vùng nhìn thấy |
| profiling | /ˈproʊfaɪlɪŋ/ | đo dấu vết thực thi | Đo pha tải, scripting, cập nhật component hoặc layout |
| invalidation | /ɪnˌvæləˈdeɪʃən/ | làm mất hiệu lực | Yêu cầu xem lại giá trị dẫn xuất hoặc dữ liệu đệm |
| snapshot | /ˈsnæpˌʃɑt/ | ảnh chụp trạng thái | Giá trị biểu diễn dữ liệu ở một thời điểm xác định |

## fundamentals

### WHAT: State có chủ sở hữu và vòng đời

Tab đang mở hoặc text chưa lưu thường thuộc component. Bộ lọc mà nhiều màn hình cần đọc và ghi có thể thuộc store. Dữ liệu API có nguồn chuẩn ở server. Nếu giữ bản sao trên client, cần quy định key, độ mới và lúc làm mới sau ghi. Giá trị như số dòng đã lọc có thể tính từ nguồn hiện có, tránh tạo thêm một trường phải đồng bộ. Truyền dữ liệu trong một subtree bằng props hoặc provide/inject được giải thích ở bài 3.2. [Vue, State Management](https://vuejs.org/guide/scaling-up/state-management.html)

### WHY: Có một mốc để biết state đã đổi vì thao tác nào

Trong Vuex 4, `dispatch` gọi action, phù hợp để điều phối API và commit khi từng mốc hoàn thành. `commit` chạy mutation đồng bộ. Getter mô tả phép đọc dẫn xuất từ state hoặc getter khác. Với `namespaced: true` ở module `members`, component gọi `store.dispatch('members/load')`, còn action trong module dùng `commit('replace')` để ghi trong namespace của mình. Muốn gọi root type từ context module, dùng tùy chọn `{ root: true }`. Vuex đang ở chế độ bảo trì và Vue khuyến nghị Pinia cho ứng dụng mới. Pinia là kiến thức bổ trợ phỏng vấn, ngoài dữ kiện CV. [Vuex, Modules](https://vuex.vuejs.org/guide/modules.html), [Vue, State Management](https://vuejs.org/guide/scaling-up/state-management.html#pinia)

### HOW: Kết nối UI và đo đúng đường chậm

Vuetify 3 cung cấp UI components, grid và theme. Root `v-app` cùng layout components giúp bố trí khung ứng dụng. Theme dùng tên màu ngữ nghĩa như `primary` để các màn hình dùng cùng thiết lập. `v-text-field` nhận `rules`, `v-form` tổng hợp kết quả từ các field. Khi lưu, kiểm kết quả của lần validate thực tế, đưa lỗi nghiệp vụ từ server về UI và giữ draft ở phạm vi phù hợp. Tuân theo API của major version đang dùng. [Vuetify 3, VForm API](https://v3.vuetifyjs.com/en/api/v-form/), [Vuetify 3, Theme](https://v3.vuetifyjs.com/en/features/theme/)

Khi màn hình chậm, ghi một trace theo đúng thao tác. Nếu chậm lúc vào route, xem tải và thực thi bundle rồi cân nhắc lazy route. Nếu chậm lúc đổi một dòng, xem component update và độ ổn định của props. Nếu có quá nhiều DOM node dù mỗi hàng nhẹ, giới hạn số hàng bằng phân trang hoặc virtualization. Layout và paint nằm trong trace trình duyệt. Một lần render Vue nhanh vẫn có thể dẫn tới layout đắt. [Vue, Performance](https://vuejs.org/guide/best-practices/performance.html)

### Khi nào dùng, khi nào không

- Giữ Vuex ở ứng dụng đã vận hành ổn khi việc chuyển store chưa đem lại giá trị tương xứng. Nếu chuyển sang Pinia, kiểm nghiệp vụ, route, khả năng tương thích plugin và SSR theo từng module.
- Chuẩn hóa `byId` khi rất nhiều lần đọc cùng truy cập theo ID. Với danh sách nhỏ chỉ tra một lần, duy trì thêm bảng chỉ mục có thể tốn hơn phép tìm tuyến tính.
- Chuẩn hóa theme và các wrapper Vuetify cho quy ước lặp lại như lỗi form. Giữ layout đặc thù tại feature khi lớp wrapper bắt đầu che mọi prop và event của component gốc.

### Hiểu lầm thường gặp

- Strict mode của Vuex phát hiện ghi ngoài mutation nhờ watcher sâu đồng bộ. Nó có chi phí, nên Vuex hướng dẫn tắt trong production. Quy ước mọi lần ghi đi qua mutation vẫn giữ nguyên.
- Vuex module có namespace riêng cho action, mutation và getter khi bật `namespaced`. State của module nằm theo đường dẫn module dù tùy chọn namespace bật hay tắt.
- `computed` có thể tái sử dụng kết quả khi dependency giữ nguyên. Nếu source đổi mà getter tạo object kết quả mới, reference mới vẫn có thể làm consumer cập nhật. Xem bài 3.1 về cơ chế cache. [Vuex, Strict Mode](https://vuex.vuejs.org/guide/strict.html), [Vue, Computed Stability](https://vuejs.org/guide/best-practices/performance.html#computed-stability)

## internals

Theo một thao tác tải danh sách quyền. Store giữ bản sao của các hàng từ API và UI đọc danh sách qua getter. Với store Vuex, mốc commit đồng bộ có thể quan sát riêng với lượt patch DOM.

| Bước | Cơ chế | Dấu vết để kiểm |
|---|---|---|
| 1. Bấm tải | View gọi action theo module và giữ Promise nếu cần chờ | Type đúng namespace và tham số API đúng bộ lọc |
| 2. Action đợi API | Action thực hiện side effect rồi chọn dữ liệu sẽ commit | Return hoặc await Promise để caller chờ công việc và nhận lỗi chưa được xử lý. Caller chỉ nhận dữ liệu mà action trả về |
| 3. Commit | Mutation thay state ngay trong phạm vi commit | Subscriber nhận type, payload và state sau mutation |
| 4. Tính dẫn xuất | Getter property đọc qua computed ở Vuex 4.1.0 | Getter trả cùng kết quả đã cache khi không cần tính lại |
| 5. Đổi giao diện | Vue schedule update. Kiểm tra prop nào đổi và công việc theo sau | Component update, DOM patch, rồi công việc của browser khi vẽ |

Trong Vuex 4.1.0, mỗi getter property được đặt trên `computed` trong một detached effect scope của store. Getter kiểu `state => id => state.rows.find(...)` có thể cache hàm trả về, nhưng lời gọi hàm vẫn tìm từng lần. Nếu cần tra nhiều ID từ một snapshot, có thể tạo một getter property xây bảng tra một lần cho snapshot. Tính chi phí xây chỉ mục khi cập nhật dữ liệu. [Vuex 4.1.0, Store Utilities](https://github.com/vuejs/vuex/blob/v4.1.0/src/store-util.js), [Vuex, Getters](https://vuex.vuejs.org/guide/getters.html)

Một component có thể chậm dù store đúng. Với `<Row :active-id="selected" />`, mọi hàng đang mount nhận cùng một prop thay đổi. Nếu truyền `:active="row.id === selected"` từ cha, chỉ hàng cũ và mới nhận boolean thay đổi khi đổi giữa hai ID. Cha vẫn duyệt danh sách. Nếu số hàng được mount quá lớn, virtualization giải bài toán khác bằng cách giảm số component và DOM node sống cùng lúc. Phải tính thêm hành vi cuộn, focus và chiều cao hàng.

### Mô hình đơn giản hóa và implementation thực tế

Mũi tên từ mutation tới render cho biết quan hệ dữ liệu. Vuex chạy subscriber sau handler, còn Vue có scheduler riêng cho hiệu ứng và cập nhật view. Vue 3 còn có tối ưu từ compiler như patch flags. Chi phí thực tế phụ thuộc template, các dependency của từng component và layout browser. Đo chính thao tác đang gặp vấn đề trước khi chọn biện pháp. [Vuex 4.1.0, Store](https://github.com/vuejs/vuex/blob/v4.1.0/src/store.js), [Vue, Rendering Mechanism](https://vuejs.org/guide/extras/rendering-mechanism.html#compiler-informed-virtual-dom)

## workflow

```flow
title: Từ thao tác chậm tới phép đo đối chứng
Chọn thao tác | Ghi cùng bước đổi bộ lọc trên cùng snapshot và thiết bị.
Xem Network | Đo lượt tải dữ liệu và tải chunk trước khi quy lỗi cho render.
Xem timeline | Tìm phần thời gian nằm ở script, component update, layout hoặc paint.
Kiểm đầu vào | So các prop của hàng trước và sau một lượt chọn.
Đổi một yếu tố | Giữ fixture và thay đúng nguồn chi phí đã nghi ngờ.
Đo lại | So cùng mốc tương tác và kiểm các hành vi cuộn, chọn, lưu liên quan.
```

Đọc từ thao tác có thể lặp lại. Nếu Network kết thúc sớm nhưng flame chart cho thấy nhiều hàng chạy lại, thử giảm số prop thay đổi. Nếu thao tác còn chậm khi chỉ mount ít hàng, xem hàm tính và layout trước khi động đến virtualization. Với lỗi sai dữ liệu, xem timeline Vuex hoặc subscriber, rồi đối chiếu response và payload commit.

## code

### Ví dụ 1: Đợi action trong module hoàn thành

Chạy như ESM trong thư mục có Vue 3 và Vuex 4.1.0. Ví dụ dùng Promise giả lập API để giữ thứ tự output ổn định.

```js
import { createStore } from "vuex";

const store = createStore({
  modules: {
    roles: {
      namespaced: true,
      state: () => ({ rows: [] }),
      getters: {
        count: (state) => state.rows.length,
      },
      mutations: {
        replace(state, rows) { state.rows = rows; },
      },
      actions: {
        async load({ commit }) {
          const rows = await Promise.resolve([{ id: "reader" }]);
          commit("replace", rows);
        },
      },
    },
  },
});

console.log(store.getters["roles/count"]);
await store.dispatch("roles/load");
console.log(store.getters["roles/count"]);
```

Output là `0` rồi `1`. Action nhận context của module. `commit('replace')` tìm mutation trong `roles`. Khi Promise của action hoàn tất, state đã có hàng. View thật có thể còn chờ lượt flush trước khi DOM đổi.

**Lỗi thường gặp** Gọi API trong action nhưng bỏ `return` và `await`, khiến caller đợi `dispatch` xong trước lúc API hoàn tất.

**Ứng dụng production** Đặt điều kiện đóng dialog hoặc điều hướng sau khi action lưu hoàn tất, đồng thời xử lý đường lỗi ở caller phù hợp.

### Ví dụ 2: Tra quyền theo ID từ một snapshot

JS thuần sau mô hình hóa việc xây một chỉ mục và đọc nhiều lần. Giả định mỗi ID xuất hiện đúng một lần.

```js run
const roles = [
  { id: "viewer", label: "Read" },
  { id: "editor", label: "Write" },
];

const rolesById = new Map(roles.map((role) => [role.id, role]));
for (const id of ["editor", "missing", "viewer"]) {
  console.log(rolesById.get(id)?.label ?? "Unknown");
}
```
```output
Write
Unknown
Read
```

Đầu tiên duyệt snapshot để tạo bảng tra. Mỗi lần đọc truy cập theo key rồi giữ fallback cho ID không tồn tại. Trong Vuex, đặt phép xây chỉ mục trong getter property nếu cần dùng cùng snapshot ở nhiều view và kiểm dependency mà nó đọc.

**Lỗi thường gặp** Duy trì thêm chỉ mục bằng một mutation khác, khiến consumer có lúc nhìn thấy danh sách mới và chỉ mục cũ.

**Ứng dụng production** Dùng với màn hình nhiều hàng cần ánh xạ ID vai trò sang nhãn. Dữ liệu đổi liên tục hoặc chỉ đọc một lần có thể hợp với phép tìm trực tiếp hơn.

### Ví dụ 3: Theme theo tên ngữ nghĩa trong Vuetify 3

Trong app Vue 3 đã cài Vuetify 3, dùng entry sau và component `App.vue` bên dưới. HTML có node `#app`.

```js
import { createApp } from "vue";
import { createVuetify } from "vuetify";
import { VApp, VBtn, VMain } from "vuetify/components";
import "vuetify/styles";
import App from "./App.vue";

const vuetify = createVuetify({
  components: { VApp, VBtn, VMain },
  theme: {
    defaultTheme: "workspace",
    themes: {
      workspace: { dark: false, colors: { primary: "#3157A2" } },
    },
  },
});

createApp(App).use(vuetify).mount("#app");
```

```vue
<template>
  <v-app>
    <v-main>
      <v-btn color="primary" variant="flat">Áp dụng</v-btn>
    </v-main>
  </v-app>
</template>
```

Nút lấy màu primary của theme workspace. Component giữ tên ngữ nghĩa, cấu hình quyết định giá trị màu. Root và main quản lý khung layout. Với bundler và plugin phù hợp, cũng có thể cấu hình auto-import thay cho đăng ký tường minh.

**Lỗi thường gặp** Đăng ký cả bộ component hoặc icon mà app chỉ dùng một phần nhỏ. Xem output bundle vì hiệu quả tree shaking còn tùy cách import và build.

**Ứng dụng production** Đổi theme ở một chỗ cho nhóm control có cùng vai trò, rồi kiểm tương phản màu và trạng thái focus của chúng.

## comparison

| Nơi giữ state | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Component hoặc composable theo instance | Vòng đời gắn với view, ít phụ thuộc chéo | Nhiều view cần đồng bộ thì khó phối hợp | Modal, draft, cờ tương tác cục bộ |
| Vuex module | Có type, commit và subscriber để lần dấu, hợp codebase đang dùng Vuex | Nhiều khai báo, migration cần kiểm plugin và luồng ghi | Duy trì feature có store Vuex |
| Pinia store | API đơn giản hơn, suy luận kiểu tốt, được Vue khuyến nghị cho dự án mới | Chuyển từ Vuex phải rà cách patch và các plugin hiện có | State dùng chung ở app Vue mới hoặc migrate dần |
| Cache theo request key | Mô tả rõ dữ liệu server, lúc refetch và phạm vi chia sẻ | Phải định nghĩa key và invalidation đúng | Danh sách, chi tiết và truy vấn server có thể dùng lại |

| Biện pháp | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Props ổn định | Giảm component con cần update | Cha vẫn phải tính và duyệt danh sách | Một thao tác chỉ tác động một vài hàng |
| Virtualization | Giữ DOM và component theo vùng đang nhìn | Có thể phức tạp với hàng cao biến đổi, focus và a11y | Nhiều hàng cần cuộn liên tục |
| Lazy route | Giảm JS tải trước khi dùng route | Lượt vào đầu tiên có thêm chi phí tải | Feature lớn và ít dùng ở đường vào chính |

## questions

### Q: Vuex là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vuex | project: -

**Ngắn:** Vuex là store quản lý state dùng chung trong Vue. Tôi dùng state làm nguồn đọc, getter cho dữ liệu dẫn xuất, mutation để ghi và action để điều phối công việc như gọi API rồi commit.

**Sâu:** Component có thể dùng `useStore` trong setup và bọc lần đọc trong computed khi cần một ref dẫn xuất. Store có thể chia thành module theo domain. **Bẫy follow-up.** Những dữ liệu chỉ tồn tại khi modal mở thường vẫn để ở component.

### Q: Action và mutation khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: vuex | project: -

**Ngắn:** Mutation ghi state đồng bộ để có một mốc thay đổi rõ. Action có thể đợi API và commit một hay nhiều mutation. Component dùng dispatch cho action và commit cho mutation.

**Sâu:** Action có thể trả Promise để caller đợi. `commit` kết thúc sau phần đồng bộ, nên đoạn sau `await` trong mutation sẽ nằm ngoài mốc ghi nhận đó. **Bẫy follow-up.** Đưa API vào action vẫn phải return hoặc await Promise nếu caller dựa vào `dispatch` để chờ.

### Q: Getter trong Vuex là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vuex | project: -

**Ngắn:** Getter là giá trị đọc được tính từ state, ví dụ số quyền đang bật. Nó giúp nhiều view dùng cùng một quy tắc tính mà không giữ một trường đếm riêng để tự đồng bộ.

**Sâu:** Getter property trong Vuex 4.1.0 dùng `computed`. Nếu getter trả hàm tìm bản ghi theo ID, bản thân hàm có thể được giữ lại nhưng các lần tìm theo ID không tự memoize. **Bẫy follow-up.** Nếu mỗi hàng gọi hàm tuyến tính đó, tổng chi phí tăng theo cả số hàng và kích cỡ danh sách.

### Q: Khi nào dùng Vuex, khi nào dùng Pinia?
> type: fundamental | difficulty: middle | priority: P1 | skills: vuex, vue3 | project: -

**Ngắn:** Với app đang chạy Vuex ổn định, tôi vẫn có thể duy trì nó vì chi phí chuyển đổi là thật. Với app Vue mới cần store, Vue khuyến nghị Pinia. Vuex hiện ở chế độ bảo trì.

**Sâu:** Nếu cần migrate, tôi sẽ chọn một module có ranh giới rõ rồi kiểm luồng async, quy ước ghi, plugin và cách khởi tạo state theo request nếu có SSR. **Bẫy follow-up.** Kinh nghiệm Vuex trong CV có thể dùng để nói về các quyết định quản lý state. Pinia là kiến thức bổ trợ phỏng vấn.

### Q: Vuetify là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: vuetify | project: -

**Ngắn:** Vuetify là thư viện UI cho Vue. Nó cho tôi các component form, layout và theme để ráp màn hình theo quy ước chung, rồi tôi nối chúng với state và thao tác của tính năng.

**Sâu:** Ví dụ trong Vuetify 3, `v-form` tổng hợp validation của các field, còn theme cấu hình màu ngữ nghĩa. **Bẫy follow-up.** Kết quả validate UI phù hợp để phản hồi nhanh. Quy tắc nghiệp vụ và quyền của thao tác lưu vẫn phải được API xác nhận.

### Q: Tại sao commit đúng tên mutation mà module vẫn không nhận?
> type: mechanism | difficulty: middle | priority: P1 | skills: vuex | project: -

**Ngắn:** Tôi kiểm module có bật namespace hay không và lệnh commit chạy ở đâu. Trong module, context có thể tự thêm namespace. Từ component, tôi thường phải dùng type đầy đủ như `roles/replace`.

**Sâu:** Với `namespaced: true`, mutation, action và getter được đăng ký theo tiền tố module. Context module cung cấp phiên bản local của commit và dispatch. **Bẫy follow-up.** State vẫn đi theo đường dẫn module, nên `store.state.roles` dùng cùng đường dẫn kể cả khi bỏ namespacing.

### Q: Vì sao Vuex phát hiện lỗi khi v-model trỏ thẳng vào state?
> type: practical | difficulty: middle | priority: P1 | skills: vuex, vue3 | project: -

**Ngắn:** Khi gõ, v-model ghi trực tiếp vào đích. Nếu đích là state của Vuex và strict bật, lần ghi đó nằm ngoài commit. Tôi sẽ giữ draft ở form hoặc dùng computed setter gọi commit nếu nghiệp vụ muốn ghi ngay.

**Sâu:** Cần phân biệt chỉnh bản nháp và chỉnh state chia sẻ theo từng phím. Writable computed có thể dùng getter để đọc store và setter để commit. **Bẫy follow-up.** Với object, sửa trường lồng qua một computed chỉ trả object có thể đi vòng qua setter của computed.

### Q: Có dữ liệu cho nhiều bộ lọc, làm sao tránh response cũ ghi đè trạng thái đang xem?
> type: production | difficulty: middle | priority: P1 | skills: vuex, vue3 | project: -

**Ngắn:** Tôi sẽ log ID yêu cầu, key bộ lọc và mốc commit. Nếu kết quả cũ về sau, tôi kiểm ID yêu cầu trước khi commit vào vùng đang hiển thị, hoặc lưu cache theo key rồi chỉ đọc key đang chọn.

**Sâu:** Hai action có thể chạy đồng thời. Mutation đồng bộ chỉ bảo đảm từng lần ghi có mốc rõ, còn thứ tự phản hồi do công việc async quyết định. **Bẫy follow-up.** Cờ loading chung cũng có thể bị lần cũ hạ sai. Buộc mỗi cờ và lỗi đi cùng request đang sở hữu chúng.

### Q: Vì sao đổi dòng đang chọn khiến gần như cả bảng chạy update?
> type: production | difficulty: middle | priority: P1 | skills: vue3 | project: -

**Ngắn:** Tôi xem từng hàng đang nhận prop nào. Nếu mọi hàng đều nhận ID đang chọn, prop của tất cả đều đổi. Tôi thử cho cha tính một boolean active cho mỗi hàng rồi ghi lại cùng thao tác trên profiler.

**Sâu:** Với ID duy nhất, chọn từ A sang B chỉ đổi boolean ở hai hàng nếu các props khác ổn định. Cha vẫn duyệt danh sách. **Bẫy follow-up.** Nếu cha đồng thời truyền một object mới cho mọi hàng, tối ưu boolean có thể chưa giúp skip phần update đó.

### Q: Có nên bật strict mode của Vuex trong production?
> type: follow-up | difficulty: middle | priority: P1 | skills: vuex | project: -

**Ngắn:** Tôi bật lúc phát triển để bắt những lần ghi ngoài mutation. Vuex hướng dẫn tắt trong production vì strict mode phải quan sát sâu state đồng bộ, đặc biệt tốn khi store lớn hoặc ghi liên tục.

**Sâu:** Strict mode là công cụ phát hiện vi phạm hợp đồng ghi. Các mutation vẫn phải đồng bộ và action vẫn xử lý async dù đã tắt strict. **Bẫy follow-up.** Một lần ghi ngoài commit có thể vẫn cập nhật UI vì state reactive. Timeline mutation sẽ thiếu mốc ghi đó.

## cases

### Case: Subscriber ghi nhận tải quyền thành công khi danh sách còn rỗng
> group: data-consistency | tech: vuex | priority: P1 | project: -

#### Scenario
Case minh họa: Subscriber theo dõi mutation `replace` để xuất số quyền vừa nạp. API giả lập trả một hàng.

#### Symptom
Subscriber in `committed size 0` nhưng ngay sau đó state có một hàng.

#### Root Cause
Action truyền Promise thẳng vào mutation async. Sau `await`, mutation ghi state khi `commit` đã chạy subscriber xong. Store không có commit khác để subscriber ghi nhận lần đổi đó.

#### Reproduction
Chạy từng block dưới dạng ESM với Vue 3 và Vuex 4. Bản lỗi in `committed size 0` rồi `visible size 1`. Bản sửa in `1` ở cả hai mốc.

#### Debugging
Đặt breakpoint trong subscriber và dòng gán `state.rows`. So thứ tự hai điểm dừng và payload ngay khi commit. Trong môi trường dev, strict mode có thể hỗ trợ phát hiện lần ghi ngoài commit.

#### Tools
Vuex subscriber, debugger và timeline mutation trong Vue Devtools nếu app đã tích hợp.

#### Solution
Đợi dữ liệu trong action và truyền mảng đã resolve vào mutation đồng bộ.

#### Code Before
```js
import { createStore } from "vuex";

const loadRows = () => Promise.resolve([{ id: "editor" }]);
const store = createStore({
  state: () => ({ rows: [] }),
  mutations: {
    async replace(state, rows) { state.rows = await rows; },
  },
  actions: {
    async load({ commit }) { commit("replace", loadRows()); },
  },
});
store.subscribe((_, state) => console.log("committed size", state.rows.length));

await store.dispatch("load");
console.log("visible size", store.state.rows.length);
```

#### Code After
```js
import { createStore } from "vuex";

const loadRows = () => Promise.resolve([{ id: "editor" }]);
const store = createStore({
  state: () => ({ rows: [] }),
  mutations: {
    replace(state, rows) { state.rows = rows; },
  },
  actions: {
    async load({ commit }) { commit("replace", await loadRows()); },
  },
});
store.subscribe((_, state) => console.log("committed size", state.rows.length));

await store.dispatch("load");
console.log("visible size", store.state.rows.length);
```

#### Trade-off
Action giữ thêm bước điều phối. Đổi lại, payload của mutation đã là dữ liệu và subscriber biết chính xác mốc ghi. Nếu muốn theo dõi cả lúc bắt đầu tải và lỗi, thêm các mốc state riêng theo yêu cầu giao diện.

#### Prevention
Kiểm state trong subscriber, không chỉ kiểm state sau lượt async. Với fixture Promise chờ mở bằng tay, xác nhận chưa commit kết quả khi fixture chưa trả dữ liệu.

#### Interview Answer
Tôi sẽ đặt hai breakpoint để biết subscriber chạy trước hay sau phép ghi. Ở đây mutation tạm dừng ở await, nên subscriber đọc state cũ. Tôi chuyển bước chờ API về action để lúc commit đã có dữ liệu.

### Case: Form thanh toán gửi dữ liệu dù trường bắt buộc trống
> group: reliability | tech: vuetify | priority: P1 | project: -

#### Scenario
Case minh họa: Khi đổi sang API Vuetify 3, handler lưu tiếp tục dùng kết quả `validate()` như một boolean. Nút Lưu của fixture gọi hàm qua click.

#### Symptom
Để trống mã rồi bấm Lưu. Input hiện lỗi bắt buộc, nhưng console vẫn in `sent:` với giá trị rỗng.

#### Root Cause
`validate()` trả Promise giải quyết thành object chứa `valid` và `errors`. Promise là truthy, nên `!form.value.validate()` không chặn luồng gửi. Ngay cả object kết quả sau khi await cũng truthy khi trường `valid` là false.

#### Reproduction
Mount từng SFC trong app Vuetify 3 đã đăng ký form, text field và button. Bấm Lưu với mã rỗng, sau đó nhập `A7` và thử lại. Bản sửa chỉ ghi log lần thứ hai.

#### Debugging
Dừng ngay sau lần gọi validate trong handler và xem kiểu kết quả. Đợi Promise rồi kiểm thuộc tính `valid`.

#### Tools
Browser debugger, console và Vue Devtools. Thay console bằng spy trong test hoặc xem Network nếu handler thật gọi API.

#### Solution
Await validation và rẽ nhánh theo boolean `valid`. Nút trong fixture dùng type button và giữ một đường kích hoạt duy nhất.

#### Code Before
```vue
<script setup>
import { ref } from "vue";

const code = ref("");
const form = ref(null);
const rules = [value => Boolean(value?.trim()) || "Cần mã"];

async function save() {
  if (!form.value.validate()) return;
  console.log("sent:", code.value);
}
</script>

<template>
  <v-form ref="form" @submit.prevent>
    <v-text-field v-model="code" :rules="rules" />
    <v-btn type="button" @click="save">Lưu</v-btn>
  </v-form>
</template>
```

#### Code After
```vue
<script setup>
import { ref } from "vue";

const code = ref("");
const form = ref(null);
const rules = [value => Boolean(value?.trim()) || "Cần mã"];

async function save() {
  const { valid } = await form.value.validate();
  if (!valid) return;
  console.log("sent:", code.value);
}
</script>

<template>
  <v-form ref="form" @submit.prevent>
    <v-text-field v-model="code" :rules="rules" />
    <v-btn type="button" @click="save">Lưu</v-btn>
  </v-form>
</template>
```

#### Trade-off
Đợi validation làm lộ thời gian chạy của rule async. Với form thật, dùng một đường submit hỗ trợ bàn phím, khóa gửi lặp trong lúc xử lý và quyết định giá trị nào được validate nếu người dùng có thể sửa trước khi gửi.

#### Prevention
Test dữ liệu rỗng và hợp lệ với một spy ở bước gửi. Khi nâng major, kiểm cả kiểu return của `validate()` và hành vi submit của `v-form`. [Vuetify 3, Form implementation](https://github.com/vuetifyjs/vuetify/blob/v3.7.19/packages/vuetify/src/composables/form.ts)

#### Interview Answer
Tôi sẽ kiểm ngay giá trị trả về từ validate. Promise luôn qua điều kiện truthy, kể cả khi kết quả sau đó là form không hợp lệ. Tôi chờ kết quả và dùng đúng trường valid, rồi xác nhận đầu vào rỗng không gọi bước gửi.

### Case: Đổi dòng chọn làm cả cụm hàng được kiểm lại
> group: performance | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Bảng cấp quyền hiển thị ba hàng. Chọn một hàng mới chỉ cần đổi trạng thái active ở hai hàng.

#### Symptom
Trong bản lỗi, lần đổi A sang B tạo log `updated A`, `updated B` và `updated C`.

#### Root Cause
Mọi hàng đều nhận prop `active` chứa cùng một chuỗi ID, nên prop thay đổi ở cả hàng C. Phép so với ID riêng xảy ra quá muộn, bên trong từng hàng.

#### Reproduction
Chạy từng SFC làm `App.vue` trong ứng dụng Vue 3. Bấm nút Chọn B một lần. Bản sửa in log của A và B. Hàng C vẫn hiển thị không được chọn.

#### Debugging
Đối chiếu số lần component update giữa hai bản. Xem giá trị prop trước và sau cho hàng C. Dữ liệu hiển thị giữ nguyên dù prop chuỗi đã đổi.

#### Tools
Log `onUpdated` trong fixture, Vue Devtools và Chrome Performance khi đo fixture lớn hơn.

#### Solution
Tính `id === selected` ở cha và truyền kết quả boolean. Giữ danh tính các hàng qua key ID.

#### Code Before
```vue
<script setup>
import { defineComponent, h, onUpdated, ref } from "vue";

const selected = ref("A");
const ids = ["A", "B", "C"];
const Row = defineComponent({
  props: ["rowId", "active"],
  setup(props) {
    onUpdated(() => console.log("updated", props.rowId));
    return () => h("li", props.rowId + (props.active === props.rowId ? " *" : ""));
  },
});
</script>

<template>
  <button @click="selected = 'B'">Chọn B</button>
  <ul><Row v-for="id in ids" :key="id" :row-id="id" :active="selected" /></ul>
</template>
```

#### Code After
```vue
<script setup>
import { defineComponent, h, onUpdated, ref } from "vue";

const selected = ref("A");
const ids = ["A", "B", "C"];
const Row = defineComponent({
  props: ["rowId", "active"],
  setup(props) {
    onUpdated(() => console.log("updated", props.rowId));
    return () => h("li", props.rowId + (props.active ? " *" : ""));
  },
});
</script>

<template>
  <button @click="selected = 'B'">Chọn B</button>
  <ul><Row v-for="id in ids" :key="id" :row-id="id" :active="id === selected" /></ul>
</template>
```

#### Trade-off
Cha vẫn tạo danh sách vnode. Cách này giảm công việc của con khi prop khác giữ nguyên. Nếu bảng nặng ngay khi mở, cần kiểm số node được mount và kích thước dữ liệu, vì tối ưu này chỉ giúp đường cập nhật.

#### Prevention
Profile một lần mount và một lần đổi lựa chọn trên cùng fixture. Kiểm hàng cũ mất dấu chọn, hàng mới có dấu chọn và hàng không liên quan giữ nguyên.

#### Interview Answer
Tôi sẽ tìm một hàng không liên quan và xem prop nào đổi. Hàng C nhận ID mới dù vẫn không được chọn. Tôi đưa phép so lên cha, gửi boolean xuống rồi đo lại số hàng chạy update.

### Case: Danh sách snapshot hiện tồn kho cũ sau một bản vá cục bộ
> group: rendering | tech: vue3 | priority: P1 | project: -

#### Scenario
Case minh họa: Màn hình giữ snapshot danh sách lớn trong `shallowRef`. Một thao tác nhập kho cập nhật đúng một trường của bản ghi.

#### Symptom
Đọc lại object thấy số `8`, nhưng output theo dõi dữ liệu chỉ in `stock 5`.

#### Root Cause
Giá trị lồng là object thường. `shallowRef` theo dõi truy cập và thay `.value`, còn ghi vào thuộc tính lồng không báo cho effect.

#### Reproduction
Chạy từng block ESM với Vue 3. Bản lỗi in `stock 5` và `stored 8`. Bản sửa thêm `stock 8` trước `stored 8`.

#### Debugging
Tìm nơi đang ghi vào object hàng. Dùng `isReactive` kiểm object lồng và thêm log khi root reference được thay. Quan sát effect qua một lượt `nextTick`.

#### Tools
Node.js với Vue 3, hoặc Vue Devtools và breakpoint tại nơi áp dụng bản vá.

#### Solution
Tạo mảng mới và bản ghi mới cho phần thay đổi, rồi gán vào `.value`.

#### Code Before
```js
import { nextTick, shallowRef, watchEffect } from "vue";

const rows = shallowRef([{ id: "A7", stock: 5 }, { id: "B2", stock: 4 }]);
watchEffect(() => console.log("stock", rows.value[0].stock));

rows.value[0].stock = 8;
await nextTick();
console.log("stored", rows.value[0].stock);
```

#### Code After
```js
import { nextTick, shallowRef, watchEffect } from "vue";

const rows = shallowRef([{ id: "A7", stock: 5 }, { id: "B2", stock: 4 }]);
watchEffect(() => console.log("stock", rows.value[0].stock));

rows.value = rows.value.map(row => row.id === "A7" ? { ...row, stock: 8 } : row);
await nextTick();
console.log("stored", rows.value[0].stock);
```

#### Trade-off
Copy mảng có chi phí tuyến tính và giữ reference của các hàng còn lại. Nếu ứng dụng sửa lồng thường xuyên và không cần immutable snapshot, cân nhắc deep reactivity. `triggerRef` có thể thông báo sau khi sửa tại chỗ, nhưng caller phải nhớ thực hiện và reference con giữ nguyên. [Vue, shallowRef và triggerRef](https://vuejs.org/api/reactivity-advanced.html#shallowref)

#### Prevention
Kiểm đường cập nhật cục bộ trên cùng snapshot cùng với đường thay toàn bộ dữ liệu. Đo lại chi phí nếu ứng dụng dồn nhiều bản vá liên tiếp vào danh sách lớn.

#### Interview Answer
Tôi sẽ kiểm vì sao dữ liệu bên trong đã đổi mà effect không chạy. Store đang theo dõi root của shallowRef, còn phép ghi chỉ sửa trường lồng. Tôi thay snapshot và giữ lại reference của những hàng không đổi.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Vuex | Technical Skills + Experience | Attainia | Xây tính năng Vue và Vuex cho quản lý người dùng, thiết lập vai trò, giới hạn theo phòng ban và quyền theo dự án. | Có minh chứng dự án | Dẫn phần việc này khi kể về state dùng chung. Phiên bản store và chi tiết module cần dữ kiện thực tế nếu được hỏi. |
| Vuetify | Technical Skills | - | Skill được liệt kê, CV không gắn dự án. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về `v-form`, theme và API theo major. |
| Vue 3 | Technical Skills + Experience | Smart Exchange | Smart Exchange dùng Vue 3 và TypeScript. Attainia dùng Vue và Vuex, CV không ghi phiên bản Vue ở Attainia. | Có minh chứng dự án | Minh họa UI có dashboard và thiết lập theo cặp tiền với Smart Exchange. Các case profiling là kiến thức bổ trợ phỏng vấn. |

## english

### EN: When should a form keep its state locally?

**VI:** Khi nào form nên giữ state cục bộ?

**Answer:** I would keep an unsaved draft inside the form. If other screens need the saved value, I can update shared state after the save.

**Answer VI:** Tôi sẽ giữ bản nháp chưa lưu trong form. Nếu màn khác cần giá trị đã lưu, tôi có thể cập nhật state chung sau khi lưu.

**Vocabulary:** unsaved /ʌnˈseɪvd/ chưa lưu, shared /ʃɛrd/ dùng chung

**Grammar:** `Would + động từ` nói cách xử lý trong một tình huống giả định.

### EN: Why should a Vuex mutation be synchronous?

**VI:** Vì sao mutation Vuex nên đồng bộ?

**Answer:** Vuex notifies mutation subscribers after the synchronous handler runs. An action can wait for the API and then commit the result.

**Answer VI:** Vuex thông báo cho mutation subscriber sau khi handler đồng bộ chạy xong. Action có thể đợi API rồi commit kết quả.

**Vocabulary:** synchronous /ˈsɪŋkrənəs/ đồng bộ, commit /kəˈmɪt/ commit thay đổi

**Grammar:** `Can + động từ nguyên mẫu` mô tả khả năng của action.

### EN: How do you choose a store for a new Vue application?

**VI:** Bạn chọn store cho app Vue mới như thế nào?

**Answer:** I first check if several screens need the same state. If a shared store is needed, I would consider Pinia because Vue recommends it for new apps.

**Answer VI:** Trước tiên tôi kiểm có nhiều màn hình cần cùng state hay không. Nếu cần store chung, tôi cân nhắc Pinia vì Vue khuyến nghị nó cho app mới.

**Vocabulary:** several /ˈsɛvərəl/ một số, recommend /ˌrɛkəˈmɛnd/ khuyến nghị

**Grammar:** `Because + mệnh đề` đưa ra lý do chọn store.

### EN: What do you check after validating a Vuetify 3 form?

**VI:** Bạn kiểm giá trị nào sau khi validate form Vuetify 3?

**Answer:** I wait for the validation result. I send the data only if its valid field is true.

**Answer VI:** Tôi chờ kết quả validation. Tôi chỉ gửi dữ liệu nếu trường valid là true.

**Vocabulary:** valid /ˈvælɪd/ hợp lệ, result /rɪˈzʌlt/ kết quả

**Grammar:** `Only if` nêu điều kiện cần để gửi dữ liệu.

### EN: How can you make row props more stable?

**VI:** Bạn làm props của từng hàng ổn định hơn bằng cách nào?

**Answer:** I can pass a true or false value to each row. When the selection changes, only the old and new active rows get a different value for that prop.

**Answer VI:** Tôi có thể truyền boolean vào từng hàng. Khi đổi lựa chọn, chỉ hàng active cũ và mới nhận giá trị khác cho prop đó.

**Vocabulary:** stable /ˈsteɪbəl/ ổn định, selection /səˈlɛkʃən/ lựa chọn

**Grammar:** `For that prop` chỉ phạm vi của điều thay đổi.

### EN: What does list virtualization save?

**VI:** Virtualization tiết kiệm công việc nào khi hiển thị danh sách?

**Answer:** It keeps fewer row elements in the DOM. The list renders the rows around the visible area as the user scrolls.

**Answer VI:** Nó giữ ít phần tử hàng hơn trong DOM. Danh sách render hàng quanh vùng nhìn thấy khi người dùng cuộn.

**Vocabulary:** fewer /ˈfjuɚ/ ít hơn, visible /ˈvɪzəbəl/ nhìn thấy được

**Grammar:** `Fewer + danh từ đếm được số nhiều` diễn tả số lượng giảm.

## quick-review

### Key concepts

- Local state sống theo view. Store giữ state dùng chung. Dữ liệu API cần quy tắc key, thời hạn và invalidation ngay cả khi lưu bản sao trong store.
- Vuex đang bảo trì. Vue khuyến nghị Pinia cho ứng dụng mới. Vuetify cung cấp component UI, layout và theme.

### Mechanisms

- Action await công việc async rồi commit mutation đồng bộ. Subscriber thấy state sau mutation và DOM cập nhật theo scheduler của Vue.
- Getter property trong Vuex 4.1.0 dùng computed. Lời gọi getter trả hàm chưa tự cache kết quả theo đối số.
- `v-form.validate()` của Vuetify 3 trả Promise chứa kết quả. Đọc `valid` của object đã resolve.

### Common mistakes

- Đợi `dispatch` nhưng action không trả Promise đang chạy. Ghi trong mutation sau await làm mốc ghi nhận lệch.
- Dùng `v-model` ghi thẳng state Vuex trong lúc chỉnh draft. Truyền prop volatile từ cha xuống tất cả hàng dù chỉ hai hàng đổi hiển thị.

### Production solutions

- Đặt breakpoint ở action, mutation và subscriber để tìm lần ghi thiếu hoặc sai thứ tự.
- Đo Network, scripting và layout với cùng một tương tác. Thử props ổn định khi nhiều hàng nhận input thay đổi. Dùng virtualization khi số node DOM là vấn đề.
- Với `shallowRef` chứa snapshot dữ liệu thường, thay root khi cập nhật hoặc thiết kế cơ chế phát tín hiệu rõ ràng.

### Interview keywords

- Namespaced module, synchronous commit, strict mode, getter cache, async validation, props stability, virtualization.

### Câu hỏi đào sâu

- Nếu getter trả mảng đã lọc, khi nào chi phí cập nhật reference đầu ra lớn hơn chi phí lọc?
- Nếu bảng ảo hóa có input đang focus và người dùng cuộn qua vùng ngoài cửa sổ render, bạn giữ draft và focus theo ID thế nào?


