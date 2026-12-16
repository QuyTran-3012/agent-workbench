Một màn hình có nháp đang nhập, bộ lọc chia sẻ và dữ liệu do API sở hữu. Bạn sẽ đặt từng giá trị ở đâu, và làm sao biết component nào nhận cập nhật? Bài này đi từ quyền sở hữu state tới luồng dispatch, cách Redux Toolkit cập nhật bất biến và phạm vi cập nhật của Context.

## objectives

- Chọn được nơi lưu state dựa trên nguồn dữ liệu, người đọc và vòng đời.
- Lần được action qua middleware, reducer, store và selector đến component.
- Dự đoán nhánh nào đổi reference sau khi một case reducer của Redux Toolkit sửa draft.
- Chứng minh vì sao đổi identity của Provider value cập nhật tất cả consumer tương ứng.
- Tái hiện cache dùng sai key và giải thích cách RTK Query đồng bộ một query sau mutation.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| source of truth | /sɔrs əv truθ/ | nguồn dữ liệu chuẩn | Nơi có quyền quyết định giá trị hiện tại |
| store | /stɔr/ | kho state | Giữ state tree, hỗ trợ dispatch, đọc và đăng ký |
| action | /ˈækʃən/ | mô tả sự kiện | Object có `type`, có thể mang payload |
| dispatch | /dɪˈspætʃ/ | gửi action | Đưa action vào luồng xử lý của store |
| reducer | /rɪˈdusɚ/ | hàm chuyển state | Tính state kế tiếp từ state trước và action |
| middleware | /ˈmɪdəlˌwɛr/ | tầng trung gian | Bao quanh dispatch để xử lý logging, thunk hoặc tác vụ khác |
| selector | /səˈlɛktɚ/ | hàm chọn state | Đọc hoặc tính dữ liệu từ state cho caller |
| structural sharing | /ˈstrʌktʃərəl ˈʃɛrɪŋ/ | chia sẻ cấu trúc | Bản state mới giữ reference của những nhánh giữ nguyên |
| provider | /prəˈvaɪdɚ/ | thành phần cung cấp | Đưa giá trị Context xuống một phần cây React |
| consumer | /kənˈsumɚ/ | thành phần đọc | Component đăng ký đọc Context từ Provider tương ứng |
| normalization | /ˌnɔrmələˈzeɪʃən/ | chuẩn hóa state | Lưu mỗi thực thể theo ID và dùng ID để biểu diễn quan hệ |
| invalidation | /ɪnˌvæləˈdeɪʃən/ | làm mất hiệu lực | Đánh dấu cache cần loại bỏ hoặc làm mới sau thay đổi dữ liệu |

## fundamentals

### WHAT: Xác định ai được quyền ghi từng giá trị

Nháp thuộc màn hình đang sửa. Bộ lọc cần chia sẻ bằng link có thể thuộc URL. Dữ liệu sản phẩm thuộc backend, còn frontend giữ cache và trạng thái request. Với dữ liệu dẫn xuất như số sản phẩm đang hiện, tính từ danh sách và bộ lọc. Nếu hai nơi cùng ghi một giá trị gốc, sẽ phải tự giải quyết chênh lệch sau reset, refetch hoặc quay lại trang.

Redux Toolkit (RTK) là bộ API chuẩn để viết Redux. `configureStore` cấu hình reducer, middleware mặc định và hỗ trợ DevTools. `createSlice` nhóm reducer cùng tên action và sinh action creator. RTK Query là lớp quản lý dữ liệu server trong Redux. React Redux cung cấp `Provider`, `useDispatch` và `useSelector` để kết nối UI với store. [Redux Toolkit, configureStore](https://redux.js.org/toolkit/api/configureStore), [Redux Toolkit, createSlice](https://redux.js.org/toolkit/api/createSlice), [React Redux, Hooks](https://redux.js.org/react-redux/api/hooks)

### WHY: State chia sẻ kéo theo phạm vi cập nhật

Context truyền giá trị từ Provider gần nhất tới consumer trong cây. Khi `value` đổi theo `Object.is`, React cập nhật tất cả consumer đang đọc giá trị từ Provider đó, kể cả consumer chỉ đọc một field giữ nguyên hoặc được bọc `memo`. Một Provider cùng Context lồng bên trong có giá trị riêng và che Provider ngoài đối với các consumer của nó. React Redux dùng Context để đưa store đến các component, sau đó `useSelector` đăng ký với store và lọc theo kết quả selector. [React, useContext](https://react.dev/reference/react/useContext), [React Redux, Hooks](https://redux.js.org/react-redux/api/hooks)

### HOW: Chọn mức chia sẻ nhỏ nhất đáp ứng nghiệp vụ

Giữ state gần nơi dùng, nâng lên cha chung khi hai component cần phối hợp, xem bài 2.3. Dùng Context cho các giá trị theo cây như locale và vùng hiển thị. Provider có thể sở hữu state bằng `useState` hoặc `useReducer`. Với nhiều màn hình có action chung và cần đăng ký theo từng nhánh state, cân nhắc Redux. Với dữ liệu server cần dedup, theo dõi trạng thái tải và làm mới sau mutation, cân nhắc RTK Query hoặc lớp query cache tương đương.

### Khi nào dùng, khi nào không

- Dùng URL cho tiêu chí tìm kiếm cần back, forward hoặc bookmark. Nháp nhập trước khi bấm Apply có thể ở local state nếu UX có bước xác nhận riêng.
- Tách Context khi các nhóm consumer thực sự đọc những giá trị có nhịp đổi khác nhau. Giữ một Context nếu các thành phần đều luôn cần cả hai giá trị và chúng thay đổi cùng nhau.
- Đưa workflow nhiều màn hình vào Redux khi cần action rõ và quan sát được thứ tự cập nhật. Chi phí middleware, reducer, selector và hợp đồng store sẽ cao nếu tính năng chỉ có một component.

### Hiểu lầm thường gặp

- Redux Toolkit dùng Immer trong `createSlice` và `createReducer` cho state draftable. Phép gán trong case reducer tác động lên draft. Sửa object từ `store.getState()` ở bên ngoài reducer vi phạm hợp đồng immutable.
- Context không tự chọn field. `useContext(Settings).locale` đăng ký với cả giá trị Context. Provider value giữ nguyên chỉ tránh cập nhật qua Context. Render từ cha hoặc state cục bộ vẫn có thể xảy ra, xem bài 2.5.
- Redux dispatch và React commit là hai mốc. Với plain action đi qua middleware đến base dispatch, state mới có thể đọc ngay bằng `getState()` khi dispatch trả về. DOM theo lịch React riêng.

## internals

Giả sử màn hình gửi action `tasks/toggled` cho task A. Một component hiển thị task A, component khác hiển thị bộ lọc.

| Bước | Cơ chế | Dấu hiệu kiểm tra |
|---|---|---|
| 1. Gửi action | Action creator dựng object với type và payload | DevTools hiện đúng ID A |
| 2. Qua middleware | Middleware có thể xử lý trước hoặc sau `next(action)`, hay chặn một action | Log action và `getState()` đúng thời điểm |
| 3. Tính state | Root reducer gọi các slice reducer. Immer hoàn tất bản mới từ draft đã đổi | Task A và đường dẫn tới A có reference mới |
| 4. Thông báo | Store Redux cơ bản gọi subscriber sau khi reducer xử lý | Subscriber có thể đọc state mới |
| 5. Chọn dữ liệu | React Redux đối chiếu kết quả `useSelector`, mặc định dùng `===` | Selector trả task A đổi. Selector trả bộ lọc giữ nguyên |
| 6. Lên lịch UI | Kết quả selector đổi yêu cầu cập nhật ở component tương ứng | Xem commit trong React DevTools |

Với Immer, chọn một trong hai cách trong mỗi lượt case reducer: sửa draft hoặc trả state thay thế. Cú pháp `state => state.ids.push(id)` vô tình làm cả hai, vì `push` sửa mảng và trả độ dài mới. Khi thay toàn bộ state, `return next` có tác dụng, còn `state = next` chỉ gán lại tham số. Immer giữ reference của các nhánh không đổi. Với cấu trúc `{ ids, entities }`, có thể cho từng dòng chọn `entities[id]` để một lần sửa A giữ nguyên B. `createEntityAdapter` hỗ trợ các thao tác trên cấu trúc chuẩn hóa đó. [Redux Toolkit, Writing Reducers with Immer](https://redux.js.org/toolkit/usage/immer-reducers), [Redux Toolkit, createEntityAdapter](https://redux.js.org/toolkit/api/createEntityAdapter)

Một selector cần thuần vì có thể chạy nhiều lần. `useSelector(s => ({ total: s.cart.total }))` thường sinh object mới sau mỗi thay đổi state liên quan tới việc chạy selector. Chọn trực tiếp primitive nếu chỉ cần một trường. Khi cần một kết quả dẫn xuất, `createSelector` cache theo các đầu vào và có thể giữ output cũ khi đầu vào giữ nguyên. `shallowEqual` là lựa chọn nếu muốn nhóm vài trường và hợp đồng chỉ cần so nông. [React Redux, Equality Comparisons and Updates](https://redux.js.org/react-redux/api/hooks#equality-comparisons-and-updates), [Redux, Deriving Data with Selectors](https://redux.js.org/usage/deriving-data-selectors)

RTK Query định danh cache bằng endpoint và đối số đã serialize. Hai subscriber cùng key chia sẻ một entry và có thể dùng cùng request đang chạy. Khi subscriber cuối bỏ đăng ký, entry còn sống trong khoảng retention cấu hình. Query khai báo tag, mutation làm mất hiệu lực tag tương ứng. Entry có subscriber đang hoạt động được refetch khi invalidation được xử lý. Thời điểm xử lý còn phụ thuộc vào cấu hình như `invalidationBehavior`. [RTK Query, Cache Behavior](https://redux.js.org/toolkit/rtk-query/usage/cache-behavior), [RTK Query, Automated Re-fetching](https://redux.js.org/toolkit/rtk-query/usage/automated-refetching)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ luồng dưới đây mô tả plain action đi tới store cơ bản. Middleware có thể trì hoãn hoặc dừng action, và enhancer như `autoBatchEnhancer` của RTK 2.x có thể trì hoãn thông báo cho một số action đánh dấu ưu tiên thấp. Simulator so kết quả selector bằng `Object.is`, trong khi mặc định của `useSelector` là `===`. Hai phép so cho kết quả giống nhau với các reference object trong bài. [Redux, Store API](https://redux.js.org/api/store), [Redux Toolkit, autoBatchEnhancer](https://redux.js.org/toolkit/api/autoBatchEnhancer)

## workflow

```seq
title: Theo một lần đánh dấu task đã xong
actors: UI | Middleware | Store | Selector
UI -> Middleware: dispatch tasks/toggled với ID A
Middleware -> Store: Chuyển plain action đến reducer
note: Reducer đổi A và giữ nguyên các nhánh không liên quan
Store -> Selector: Subscriber đọc snapshot mới
Selector --> UI: Kết quả của dòng A đổi reference
```

Đọc theo thứ tự từ trên xuống. Tại Store, đánh dấu nhánh thực sự đổi. Tại Selector, ghi riêng kết quả trước và sau của từng component. Trong **Redux Data Flow & Reference Equality**, bấm **Dispatch INC** rồi **Dispatch TOGGLE_FIRST** khi checkbox đột biến đang tắt. So dòng log của root và items với bộ đếm render của CounterView và DoneCountView. Reset, bật **Reducer đột biến state**, rồi bấm **Dispatch ADD_ITEM**. Store có thêm phần tử, TodoListView vẫn giữ dữ liệu cũ do cùng reference. Reducer của simulator dùng JavaScript trực tiếp, không có draft Immer.

## code

### Ví dụ 1: Đổi một thực thể và giữ reference của thực thể còn lại

Chạy mô hình cập nhật bất biến bằng JavaScript thuần. Hai dòng UI lần lượt đọc A và B.

```js run
const before = {
  filter: "all",
  tasks: { A: { done: false }, B: { done: false } },
};
const after = {
  ...before,
  tasks: { ...before.tasks, A: { ...before.tasks.A, done: true } },
};
console.log(before === after, before.tasks === after.tasks);
console.log(before.tasks.A === after.tasks.A, before.tasks.B === after.tasks.B);
console.log(before.tasks.A.done, after.tasks.A.done);
```
```output
false false
false true
false true
```

Root, bảng task và task A nhận object mới. B giữ nguyên identity. Snapshot cũ vẫn ghi A chưa xong. Case reducer của RTK có thể đạt cùng hình dạng thay đổi thông qua draft.

**Lỗi thường gặp** Spread root rồi sửa trực tiếp `after.tasks.A.done` khi `tasks` vẫn trỏ vào bảng cũ.

**Ứng dụng production** Chọn theo entity ID khi các dòng cập nhật độc lập. Giữ danh sách ID riêng để phép đổi nội dung một dòng không tự tạo danh sách ID mới.

### Ví dụ 2: Từ createSlice tới selector được cache

Chạy dưới dạng `.mjs` trong dự án có `@reduxjs/toolkit` 2.x. Tăng số lần mở màn hình rồi thay đổi danh sách.

```js
import { configureStore, createSelector, createSlice } from "@reduxjs/toolkit";

const tasks = createSlice({
  name: "tasks",
  initialState: { items: [{ id: "A", done: false }], visits: 0 },
  reducers: {
    visited(state) { state.visits += 1; },
    completed(state, action) {
      const task = state.items.find(item => item.id === action.payload);
      if (task) task.done = true;
    },
  },
});
const store = configureStore({ reducer: { tasks: tasks.reducer } });
const selectDoneIds = createSelector(
  [state => state.tasks.items],
  items => items.filter(item => item.done).map(item => item.id),
);
const first = selectDoneIds(store.getState());
store.dispatch(tasks.actions.visited());
console.log(first === selectDoneIds(store.getState()));
store.dispatch(tasks.actions.completed("A"));
console.log(selectDoneIds(store.getState()).join(","));
```

Dòng đầu in `true`, dòng sau in `A`. `visited` làm root đổi nhưng `items` giữ reference, nên selector dùng lại output. `completed` sửa draft ở nhánh items, selector nhận đầu vào mới và tính lại.

**Lỗi thường gặp** Đặt `filter().map()` trong input selector. Kết quả đầu vào mới khiến lớp memo của phép tính phía sau mất tác dụng.

**Ứng dụng production** Giữ selector ổn định ngoài component nếu không cần cấu hình theo instance. Với selector có tham số, kiểm tra cách tạo selector và cache theo bộ đối số thực tế.

### Ví dụ 3: Context chọn Provider gần nhất

Chạy component này trong app React 18/19 dùng JSX. Hai vùng nhìn thấy hai locale khác nhau. `.Provider` dùng được ở cả hai phiên bản, React 19 còn hỗ trợ cú pháp `<Locale value="vi">`.

```jsx
import { createContext, useContext } from "react";

const Locale = createContext("en");

function LocaleLabel() {
  return <output>{useContext(Locale)}</output>;
}

export default function LocalePreview() {
  return <Locale.Provider value="vi">
    <LocaleLabel />
    <Locale.Provider value="ja">
      <LocaleLabel />
    </Locale.Provider>
  </Locale.Provider>;
}
```

Nhãn ngoài hiện `vi`, nhãn trong hiện `ja`. Nếu bỏ cả Provider, consumer lấy fallback `en`. Thay Provider gần nhất bằng `value={undefined}` thì consumer nhận `undefined`, vì Provider hiện diện. [React, createContext](https://react.dev/reference/react/createContext)

**Lỗi thường gặp** Gọi `useContext` trong component rồi kỳ vọng Provider được chính component đó trả về cung cấp giá trị cho lần gọi này.

**Ứng dụng production** Preview có thể đặt locale riêng trong một vùng. Kiểm cả nhãn bên ngoài vùng preview để xác nhận phạm vi override.

## comparison

| Nơi lưu | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Local state hoặc reducer | Vòng đời đi cùng màn hình, dễ tìm nơi ghi | Cần truyền props nếu nhiều nhánh đọc | Nháp một form, tab đang mở |
| URL | Có thể chia sẻ link và phục hồi bằng lịch sử | Cần parse, validate và chọn cách serialize | Bộ lọc, trang hiện tại |
| Context và state trong Provider | Có phạm vi rõ theo cây, ít mã thiết lập | Đổi value cập nhật mọi consumer tương ứng | Locale, danh tính hiện tại, cấu hình theo vùng |
| Redux Toolkit | Action rõ, chọn theo slice và quan sát trên DevTools | Phải thiết kế action, shape state và selector | Workflow nhiều màn hình, state client chia sẻ |
| RTK Query | Quản lý cache, subscriber và làm mới sau mutation | Cần thiết kế key và invalidation đúng | Tài nguyên API được nhiều màn hình đọc |

## questions

### Q: Redux Toolkit là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: redux-toolkit | project: -

**Ngắn:** Redux Toolkit là bộ công cụ chính thức để viết Redux. Tôi dùng `configureStore` để dựng store, `createSlice` để khai báo cách xử lý action và sinh action creator. Store vẫn cập nhật qua reducer và dispatch.

**Sâu:** RTK cung cấp middleware mặc định, hỗ trợ DevTools và tích hợp Immer cho reducer tạo bằng API của nó. React Redux là thư viện kết nối component với store. **Bẫy follow-up.** Dùng RTK trong một tác vụ Node là hợp lệ, kể cả khi không có React hay `Provider`.

### Q: Reducer trong Redux là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: redux-toolkit | project: -

**Ngắn:** Reducer nhận state trước và action rồi tính state sau. Tôi giữ nó thuần để cùng đầu vào cho cùng kết quả, có thể chạy test trực tiếp. Việc gọi API thuộc luồng xử lý bên ngoài reducer.

**Sâu:** Root reducer ghép state của các feature và trả snapshot mới khi cần. Case reducer trong slice dùng draft cho object và array để thể hiện dạng cập nhật bất biến. **Bẫy follow-up.** State kiểu số hay chuỗi cần trả giá trị mới. Gán lại tham số của reducer không thay state.

### Q: Context API là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** Context cho một component đọc giá trị từ Provider gần nhất phía trên cây. Tôi dùng nó khi dữ liệu có phạm vi theo cây, như locale hoặc cấu hình vùng. Value có thể đến từ state của Provider.

**Sâu:** Khi giá trị cung cấp đổi theo `Object.is`, React cập nhật mọi consumer đọc từ Provider đó. Consumer có thể đọc một field nhưng subscription vẫn theo toàn bộ value. **Bẫy follow-up.** Một Provider có `value={undefined}` vẫn thắng fallback truyền vào `createContext`.

### Q: Khi nào dùng Context, khi nào dùng Redux?
> type: fundamental | difficulty: middle | priority: P0 | skills: react, redux-toolkit | project: -

**Ngắn:** Tôi xem ai đọc, ai ghi và state sống bao lâu. Với locale đổi ít trong một phần cây, Context đủ rõ. Với workflow nhiều màn hình, cần theo dõi action và mỗi vùng chỉ đọc một nhánh thường xuyên đổi, tôi cân nhắc RTK.

**Sâu:** Context có thể ghép với `useReducer` cho một tính năng có chuyển trạng thái rõ. Redux mang thêm middleware, DevTools và subscription theo kết quả selector. **Bẫy follow-up.** Nếu nguồn gốc là API, thêm một slice thường chưa giải quyết dedup, cache key hay thời điểm refetch.

### Q: Vì sao viết state.items.push vẫn hợp lệ trong createSlice?
> type: mechanism | difficulty: middle | priority: P1 | skills: redux-toolkit | project: -

**Ngắn:** Case reducer nhận draft do Immer quản lý. Khi tôi push vào draft, Immer tạo state bất biến mới cho các nhánh đổi. Các nhánh giữ nguyên tiếp tục dùng reference cũ để selector dễ nhận ra chúng.

**Sâu:** Viết thân block để `push` không trở thành giá trị trả về. Nếu muốn thay state bằng snapshot từ action, trả snapshot ấy và giữ draft nguyên trong lần xử lý đó. **Bẫy follow-up.** Object mới lấy từ payload rồi gán vào draft có thể còn là reference bên ngoài. Tránh tiếp tục mutate object đó như thể nó đã được draft hóa.

### Q: Dispatch xong có đọc được state mới ngay không?
> type: mechanism | difficulty: middle | priority: P1 | skills: redux-toolkit | project: -

**Ngắn:** Nếu là plain action đã đi qua middleware tới reducer đồng bộ, `getState()` đọc được state mới khi dispatch trả về. Biến selector trong handler React đang chạy vẫn thuộc snapshot cũ, và DOM có lịch commit riêng.

**Sâu:** Middleware đọc state trước và sau `next(action)` để thấy hai snapshot nếu action được chuyển tiếp đồng bộ. `dispatch(thunk)` có hợp đồng trả về theo thunk, có thể chạy công việc bất đồng bộ. **Bẫy follow-up.** Với `createAsyncThunk`, Promise do dispatch trả thường resolve thành action kết quả kể cả khi request thất bại. Dùng `.unwrap()` nếu caller cần nhận payload hoặc lỗi theo kiểu await.

### Q: Vì sao badge render lại khi action chỉ đổi cờ sidebar?
> type: practical | difficulty: middle | priority: P1 | skills: react, redux-toolkit | project: -

**Ngắn:** Tôi kiểm tra selector của badge trả primitive hay object cấp phát mỗi lần. Nếu nó chỉ cần tổng số, tôi chọn riêng con số đó. Sau action sidebar, tổng vẫn bằng trước nên đường cập nhật từ store không yêu cầu render badge.

**Sâu:** Gọi selector hai lần trên cùng input để xem output có giữ reference không. Nếu cần phép lọc nặng, dùng selector memo với input nhỏ và ổn định. **Bẫy follow-up.** Selector không chặn render do cha render. Profiler cần phân biệt đường kích hoạt trước khi kết luận.

### Q: Payload sửa một dòng, nên normalize state thế nào?
> type: practical | difficulty: middle | priority: P1 | skills: redux-toolkit | project: -

**Ngắn:** Tôi giữ danh sách ID và lưu mỗi dòng một lần dưới `entities[id]`. Dòng trên UI đọc theo ID riêng. Khi sửa A thì B có thể giữ reference, còn thay thứ tự chỉ cần cập nhật danh sách ID.

**Sâu:** Nếu một danh sách có bộ lọc riêng, có thể lưu ID theo từng tập kết quả hoặc tính từ những trường cần lọc. `createEntityAdapter` hỗ trợ các thao tác trên entity đã chuẩn hóa. **Bẫy follow-up.** Hai query khác key trong RTK Query vẫn có thể chứa cùng entity dưới hai bản cache. Invalidation theo tag giúp cập nhật những bản liên quan.

### Q: Sau mutation thành công, vì sao màn hình danh sách còn dữ liệu cũ?
> type: production | difficulty: middle | priority: P1 | skills: redux-toolkit | project: -

**Ngắn:** Tôi kiểm tra query cung cấp tag nào và mutation làm mất hiệu lực tag nào. Nếu cập nhật làm thay đổi tập phần tử của danh sách, tôi kiểm cả tag danh sách. Chỉ invalidate một ID chưa chắc làm query cần thiết chạy lại.

**Sâu:** Khi query đang có subscriber và tag khớp, RTK Query sẽ refetch sau khi invalidation được xử lý. Nếu cần cập nhật lạc quan, phải quy định rollback hoặc refetch khi lỗi. **Bẫy follow-up.** Tạo item mới không thể trông chờ vào tag của ID đó nếu danh sách cũ chưa có item. Gắn tag cho tập kết quả.

### Q: Có nên lưu cả items lẫn filteredItems trong store?
> type: follow-up | difficulty: middle | priority: P1 | skills: redux-toolkit | project: -

**Ngắn:** Nếu `filteredItems` chỉ là phép tính từ `items` và bộ lọc, tôi lưu hai đầu vào rồi tính qua selector. Như vậy thay bộ lọc hay sửa item đều đi theo cùng công thức và không cần thêm action để đồng bộ hai bản.

**Sâu:** Nếu backend trả một tập kết quả phân trang, tập đó thuộc cache theo query, kèm metadata như cursor. Lọc một trang trên client không thể tái tạo toàn bộ kết quả server. **Bẫy follow-up.** Nếu API cung cấp tổng toàn bộ tập, đếm số phần tử của trang hiện tại sẽ cho một nghĩa khác.

## cases

### Case: Thêm thẻ xong slice báo lỗi vì reducer trả độ dài mảng
> group: reliability | tech: redux-toolkit | priority: P1 | project: -

#### Scenario
Case minh họa: Một slice lưu thẻ đang chọn. Case reducer viết dưới dạng arrow một biểu thức.

#### Symptom
Dispatch `tags/added` ném lỗi ở bản phát triển của RTK và danh sách vẫn rỗng.

#### Root Cause
`push` vừa sửa draft, vừa trả độ dài mảng. Arrow trả ngầm giá trị đó. Immer nhận cả thay đổi draft lẫn state thay thế trong cùng lượt.

#### Reproduction
Chạy mỗi block trong file `.mjs` riêng với `@reduxjs/toolkit` 2.x. Hai bản đều dispatch cùng một action. Bản sửa in `urgent`.

#### Debugging
Đặt breakpoint trong case reducer và xem giá trị trả từ `push`. Kiểm state sau khi catch để xác nhận action lỗi chưa áp dụng.

#### Tools
Node debugger và test chạy qua `store.dispatch` thật.

#### Solution
Đổi arrow thành thân block, giữ thao tác push và để hàm trả `undefined`.

#### Code Before
```js
import { configureStore, createSlice } from "@reduxjs/toolkit";
const tags = createSlice({
  name: "tags",
  initialState: { ids: [] },
  reducers: { added: (state, action) => state.ids.push(action.payload) },
});
const store = configureStore({ reducer: tags.reducer });
try {
  store.dispatch(tags.actions.added("urgent"));
  console.log(store.getState().ids.join(","));
} catch (error) {
  console.log(error.name, store.getState().ids.length);
}
```

#### Code After
```js
import { configureStore, createSlice } from "@reduxjs/toolkit";
const tags = createSlice({
  name: "tags",
  initialState: { ids: [] },
  reducers: { added: (state, action) => { state.ids.push(action.payload); } },
});
const store = configureStore({ reducer: tags.reducer });
try {
  store.dispatch(tags.actions.added("urgent"));
  console.log(store.getState().ids.join(","));
} catch (error) {
  console.log(error.name, store.getState().ids.length);
}
```

#### Trade-off
Sửa draft giữ thao tác ngắn. Trả object thay thế phù hợp khi reducer nhận toàn bộ snapshot mới. Cả hai cách đều cần test action và state sau reducer.

#### Prevention
Xem giá trị trả về trong code review của arrow reducer. Test action thay đổi mảng qua slice reducer hoặc store thật.

#### Interview Answer
Tôi kiểm tra arrow có trả gì hay không. Ở đây `push` trả một số trong lúc draft cũng bị sửa. Thêm thân block để giữ đúng một cơ chế, rồi chạy lại action và kiểm danh sách.

### Case: Đổi độ rộng thanh bên làm nhãn ngôn ngữ render lại
> group: rendering | tech: react | priority: P1 | project: -

#### Scenario
Case minh họa: Một Provider gộp locale với độ rộng sidebar. Hai consumer memo hóa đọc hai giá trị riêng.

#### Symptom
Mỗi lần bấm đổi độ rộng, console in thêm `locale render` dù nhãn còn là `vi`.

#### Root Cause
Provider tạo object value mới có width mới. Context truyền thay đổi tới cả hai consumer của object. `memo` không chặn bản cập nhật Context.

#### Reproduction
Chạy từng block JSX với React 18/19, tắt Compiler và Strict Mode để đọc log. Sau mount, bấm nút tăng width. Ở bản sau, chỉ width đổi trong UI, nhãn memo không nhận update Context vì locale giữ nguyên.

#### Debugging
So value bằng `Object.is` và kiểm tra consumer đang gọi `useContext` trên context nào.

#### Tools
Console hoặc React DevTools Profiler. So commit từ một lần bấm duy nhất.

#### Solution
Tách đúng hai miền giá trị thành hai Context. Giữ nơi sở hữu width và hành vi nút như trước.

#### Code Before
```jsx
import { createContext, memo, useContext, useState } from "react";
const Settings = createContext(null);
const Locale = memo(function Locale() {
  console.log("locale render");
  return <p>{useContext(Settings).locale}</p>;
});
const Width = memo(function Width() {
  return <p>{useContext(Settings).width}</p>;
});
export default function Layout() {
  const [width, setWidth] = useState(200);
  return <Settings.Provider value={{ locale: "vi", width }}>
    <button onClick={() => setWidth(w => w + 10)}>Tăng width</button>
    <Locale /><Width />
  </Settings.Provider>;
}
```

#### Code After
```jsx
import { createContext, memo, useContext, useState } from "react";
const LocaleValue = createContext("vi");
const WidthValue = createContext(200);
const Locale = memo(function Locale() {
  console.log("locale render");
  return <p>{useContext(LocaleValue)}</p>;
});
const Width = memo(function Width() {
  return <p>{useContext(WidthValue)}</p>;
});
export default function Layout() {
  const [width, setWidth] = useState(200);
  return <LocaleValue.Provider value="vi">
    <WidthValue.Provider value={width}>
      <button onClick={() => setWidth(w => w + 10)}>Tăng width</button>
      <Locale /><Width />
    </WidthValue.Provider>
  </LocaleValue.Provider>;
}
```

#### Trade-off
Hai Provider làm dài composition nhưng giúp mỗi consumer đăng ký đúng miền. Nếu hai field thường đi cùng nhau, đo lại trước khi tách thêm.

#### Prevention
Xem nhóm reader khi thiết kế value. Test cập nhật field nóng và kiểm render của consumer chỉ đọc field ổn định.

#### Interview Answer
Tôi thấy `Locale` đã có `memo`, nên kiểm tra đường Context. Width đổi làm cả value đổi. Tách hai giá trị cho phép nhãn ngôn ngữ giữ subscription riêng, rồi tôi đo lại thao tác tăng width.

### Case: Selector của giỏ hàng trả object mới khi chỉ bật menu
> group: performance | tech: redux-toolkit, react | priority: P1 | project: -

#### Scenario
Case minh họa: Badge ở cạnh menu đăng ký Redux để đọc số sản phẩm đã chọn.

#### Symptom
Mở và đóng menu làm badge chạy lại dù số sản phẩm không đổi.

#### Root Cause
Selector tạo một object mới mỗi lần đọc. React Redux so kết quả mặc định bằng `===`. Store cập nhật menu và snapshot đổi, nên kết quả mới bị xem là khác.

#### Reproduction
Chạy mỗi bản JSX trong app có `react-redux` và RTK 2.x. Tắt Compiler và Strict Mode. Sau mount, bấm «Đổi menu» rồi xem log `badge render`. Bản sửa giữ nguyên số 2 và không cần cập nhật badge từ store. Sau đó bấm «Thêm sản phẩm». Cả hai bản đều render badge với số 3.

#### Debugging
Gọi selector hai lần với cùng snapshot và kiểm tra reference. Xác nhận nút chỉ dispatch action của menu.

#### Tools
Redux DevTools để xem diff, React DevTools Profiler để kiểm commit và cảnh báo ổn định selector trong development.

#### Solution
Chọn trực tiếp con số. Giữ cấu trúc store và action menu.

#### Code Before
```jsx
import { configureStore } from "@reduxjs/toolkit";
import { Provider, useDispatch, useSelector } from "react-redux";

const store = configureStore({
  reducer: (state = { total: 2, open: false }, action) => {
    switch (action.type) {
      case "menu/toggled": return { ...state, open: !state.open };
      case "cart/added": return { ...state, total: state.total + 1 };
      default: return state;
    }
  },
});
function Controls() {
  const dispatch = useDispatch();
  return <>
    <button onClick={() => dispatch({ type: "menu/toggled" })}>Đổi menu</button>
    <button onClick={() => dispatch({ type: "cart/added" })}>Thêm sản phẩm</button>
  </>;
}
function Badge() {
  const { total } = useSelector(s => ({ total: s.total }));
  console.log("badge render");
  return <output>{total}</output>;
}
export default function Header() {
  return <Provider store={store}><Controls /><Badge /></Provider>;
}
```

#### Code After
```jsx
import { configureStore } from "@reduxjs/toolkit";
import { Provider, useDispatch, useSelector } from "react-redux";

const store = configureStore({
  reducer: (state = { total: 2, open: false }, action) => {
    switch (action.type) {
      case "menu/toggled": return { ...state, open: !state.open };
      case "cart/added": return { ...state, total: state.total + 1 };
      default: return state;
    }
  },
});
function Controls() {
  const dispatch = useDispatch();
  return <>
    <button onClick={() => dispatch({ type: "menu/toggled" })}>Đổi menu</button>
    <button onClick={() => dispatch({ type: "cart/added" })}>Thêm sản phẩm</button>
  </>;
}
function Badge() {
  const total = useSelector(s => s.total);
  console.log("badge render");
  return <output>{total}</output>;
}
export default function Header() {
  return <Provider store={store}><Controls /><Badge /></Provider>;
}
```

#### Trade-off
Chọn primitive là thay đổi nhỏ khi badge cần đúng một trường. Nếu cần nhiều trường, nhiều selector riêng, `shallowEqual` hay selector memo phù hợp tùy hợp đồng dữ liệu và chi phí tính toán.

#### Prevention
Kiểm cả update liên quan lẫn không liên quan. Đọc cảnh báo selector trả kết quả khác nhau trên cùng input.

#### Interview Answer
Action chỉ đổi menu nhưng selector tạo một object mới nên badge nhận kết quả khác theo `===`. Tôi chọn thẳng con số, rồi thử nút menu và đường cập nhật tổng để kiểm cả hai phía.

### Case: Đổi ngôn ngữ tài liệu nhưng cache vẫn trả bản tiếng Việt
> group: data-consistency | tech: redux-toolkit | priority: P1 | project: -

#### Scenario
Case minh họa: Endpoint đọc tiêu đề theo ID và ngôn ngữ. Query trước và sau đều thành công.

#### Symptom
Đọc tài liệu `A` tiếng Việt rồi chọn Nhật, lần hai vẫn nhận `A:vi` và mock API chỉ in một lần tải.

#### Root Cause
`serializeQueryArgs` chỉ giữ ID, nên hai đối số khác locale trỏ đến cùng cache entry. Với cache đã fulfilled và không ép refetch, lần hai dùng lại kết quả đầu.

#### Reproduction
Chạy từng block bằng Node dưới dạng `.mjs` với RTK 2.x. Bản lỗi in một dòng `load` và hai kết quả `A:vi`. Bản sửa có hai lần tải, lần hai trả `A:ja`.

#### Debugging
So đối số đi vào query và key trong API slice. Đếm số lần mock `baseQuery` được gọi.

#### Tools
Node console, RTK Query state trong Redux DevTools hoặc log `getState()[api.reducerPath].queries` trước khi reset fixture.

#### Solution
Bỏ serialize tùy chỉnh để RTK Query dùng toàn bộ đối số theo mặc định. Giữ logic tải và đầu vào hai lần gọi.

#### Code Before
```js
import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";

const api = createApi({
  baseQuery: async ({ id, locale }) => {
    console.log("load", locale);
    return { data: id + ":" + locale };
  },
  endpoints: build => ({
    title: build.query({
      query: args => args,
      serializeQueryArgs: ({ queryArgs }) => ({ id: queryArgs.id }),
    }),
  }),
});
const store = configureStore({
  reducer: { [api.reducerPath]: api.reducer },
  middleware: getDefault => getDefault().concat(api.middleware),
});
for (const locale of ["vi", "ja"]) {
  const result = store.dispatch(api.endpoints.title.initiate({ id: "A", locale }));
  console.log(await result.unwrap());
  result.unsubscribe();
}
store.dispatch(api.util.resetApiState());
```

#### Code After
```js
import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";

const api = createApi({
  baseQuery: async ({ id, locale }) => {
    console.log("load", locale);
    return { data: id + ":" + locale };
  },
  endpoints: build => ({
    title: build.query({
      query: args => args,
    }),
  }),
});
const store = configureStore({
  reducer: { [api.reducerPath]: api.reducer },
  middleware: getDefault => getDefault().concat(api.middleware),
});
for (const locale of ["vi", "ja"]) {
  const result = store.dispatch(api.endpoints.title.initiate({ id: "A", locale }));
  console.log(await result.unwrap());
  result.unsubscribe();
}
store.dispatch(api.util.resetApiState());
```

#### Trade-off
Thêm chiều locale tạo nhiều entry hơn. Nếu caller gửi cả dữ liệu phụ không ảnh hưởng kết quả, xét bỏ riêng phần phụ khỏi cache key và giữ các trường xác định response.

#### Prevention
Thử đổi từng tham số ảnh hưởng dữ liệu trong lúc cache còn sống. Kiểm cả hai điều kiện: cùng key thực sự chia sẻ cache và khác key không trả nhầm nội dung.

#### Interview Answer
Tôi sẽ kiểm key trước khi tìm lỗi ở backend. Truy vấn đổi locale nhưng key chỉ còn ID, nên lần hai trúng cache cũ. Tôi sửa key rồi xác nhận cùng ID nhưng khác locale tạo hai kết quả đúng.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Redux Toolkit | Technical Skills | - | CV liệt kê Redux Toolkit trong Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về slice, Immer, selector và RTK Query. |
| React | Technical Skills + Experience | PIM | Xây màn hình React để cấu hình schema trích xuất web và thử trích xuất từ PDF và web. | Có minh chứng dự án | Mô tả bối cảnh UI có trong CV. Kiến thức bổ trợ phỏng vấn về cách chọn nơi sở hữu state và phạm vi Context. |

## english

### EN: What is the source of truth for a product returned by an API?

**VI:** Nguồn dữ liệu chuẩn của sản phẩm do API trả về là gì?

**Answer:** The backend owns the product data. The frontend can keep a cached copy and fetch it again after a change.

**Answer VI:** Backend sở hữu dữ liệu sản phẩm. Frontend có thể giữ một bản cache và tải lại sau khi có thay đổi.

**Vocabulary:** source /sɔrs/ nguồn; copy /ˈkɑpi/ bản sao

**Grammar:** `Can + động từ nguyên mẫu` diễn tả điều frontend có thể làm.

### EN: What happens after a plain action reaches the store?

**VI:** Điều gì xảy ra sau khi plain action đến store?

**Answer:** The reducer calculates the next state. Subscribers can then read that state and check the values they use.

**Answer VI:** Reducer tính state kế tiếp. Subscriber sau đó có thể đọc state và kiểm tra giá trị mình dùng.

**Vocabulary:** subscriber /səbˈskraɪbɚ/ bên đăng ký; calculate /ˈkælkjəˌleɪt/ tính toán

**Grammar:** `Then` nối hai bước theo thứ tự thời gian.

### EN: Why is it safe to change an Immer draft in a slice reducer?

**VI:** Vì sao có thể sửa draft Immer trong slice reducer?

**Answer:** Immer tracks changes to the draft. It creates a new state for the changed parts and keeps references for the other parts.

**Answer VI:** Immer theo dõi thay đổi trên draft. Nó tạo state mới cho các nhánh thay đổi và giữ reference của các nhánh còn lại.

**Vocabulary:** draft /dræft/ bản nháp; reference /ˈrɛfərəns/ tham chiếu

**Grammar:** Hai động từ `creates` và `keeps` dùng chung chủ ngữ `it`.

### EN: Which Context value does a component read?

**VI:** Component đọc giá trị Context nào?

**Answer:** It reads the value from the closest matching provider above it. If there is no provider, it reads the default value.

**Answer VI:** Nó đọc giá trị từ Provider tương ứng gần nhất phía trên. Nếu không có Provider, nó đọc giá trị mặc định.

**Vocabulary:** closest /ˈkloʊsəst/ gần nhất; default /dɪˈfɔlt/ mặc định

**Grammar:** `If + mệnh đề` chỉ điều kiện để dùng fallback.

### EN: Why can a selector cause an update after an unrelated action?

**VI:** Vì sao selector có thể gây cập nhật sau một action không liên quan?

**Answer:** The selector may return a new object every time. React Redux compares the returned values, so the new object can trigger an update.

**Answer VI:** Selector có thể trả object mới mỗi lần. React Redux so các kết quả trả về, nên object mới có thể kích hoạt cập nhật.

**Vocabulary:** unrelated /ˌʌnrɪˈleɪtɪd/ không liên quan; trigger /ˈtrɪɡɚ/ kích hoạt

**Grammar:** `May + động từ nguyên mẫu` nói về một khả năng.

### EN: Why should the query key include the locale?

**VI:** Vì sao query key nên chứa locale?

**Answer:** Different locales can return different text for the same ID. The cache needs a separate entry for each language.

**Answer VI:** Các locale khác nhau có thể trả văn bản khác nhau cho cùng ID. Cache cần entry riêng cho mỗi ngôn ngữ.

**Vocabulary:** locale /loʊˈkæl/ thiết lập ngôn ngữ vùng; separate /ˈsɛpərət/ riêng

**Grammar:** `Each + danh từ số ít` dùng để nói đến từng đối tượng trong một tập.

## quick-review

### Key concepts

- Bắt đầu bằng chủ sở hữu, thời hạn và phạm vi đọc. Lưu state dẫn xuất dưới dạng công thức nếu có thể tính từ dữ liệu gốc.
- Context truyền một value theo cây. Redux tập trung chuyển trạng thái qua action, reducer và subscription. Server data có vòng đời cache riêng.

### Mechanisms

- Sau plain action đồng bộ, reducer tính state, store thông báo, selector so kết quả, React lên lịch cập nhật. Immer tạo reference mới trên đường tới nhánh đã sửa.
- Context so value bằng `Object.is`, React Redux `useSelector` mặc định so kết quả bằng `===`. Tag của RTK Query nối thay đổi do mutation với query bị ảnh hưởng.

### Common mistakes

- Sửa draft rồi vô tình return kết quả của `push`. Trả object từ selector mỗi khi snapshot thay đổi dù component chỉ cần một trường.
- Bỏ tham số ảnh hưởng response khỏi cache key. Đọc một field từ Context rồi kỳ vọng Context tự chọn đúng field đó.

### Production solutions

- Dùng Redux DevTools để lần action và diff. Dùng React Profiler để xác nhận component nhận cập nhật nào.
- Chọn state theo ID, tách Context khi miền cập nhật khác nhau, kiểm invalidation bằng subscriber đang hoạt động.

### Interview keywords

- Source of truth, dispatch, slice, Immer draft, structural sharing, selector equality, normalization, cache key, tag invalidation.

### Câu hỏi đào sâu

- Khi click Apply thay cả URL và Redux, nơi nào nên là nguồn chuẩn nếu người dùng bấm Back?
- Nếu mutation chuyển một thực thể từ nhóm A sang B, cần làm mới những query nào để hai danh sách đều nhất quán?
