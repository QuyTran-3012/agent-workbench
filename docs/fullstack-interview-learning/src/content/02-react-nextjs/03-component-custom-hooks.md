Một ô chọn dòng, thanh công cụ và khung xem trước đều cần biết dòng nào đang được chọn. Ai giữ giá trị đó, component con báo thay đổi thế nào, và khi nào nên trích logic thành custom Hook? Bài này giúp bạn trả lời từ hợp đồng giữa các component, rồi liên hệ với kinh nghiệm làm màn hình React ở PIM và thiết lập shared components ở Smart Hub.

## objectives

- Chỉ ra owner của từng state trong một màn hình có nhiều component cùng đọc hoặc sửa dữ liệu.
- Thiết kế được một cặp prop và callback diễn tả giá trị hiện tại và thay đổi do người dùng đề nghị.
- Phân biệt được state cục bộ, state do cha kiểm soát và giá trị dẫn xuất từ props.
- Trích được logic có state thành custom Hook và dự đoán kết quả khi hai component cùng gọi Hook đó.
- Dùng vị trí, type và key để giải thích vì sao một component giữ hoặc mất state khi đổi dữ liệu.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| component | /kəmˈpoʊnənt/ | thành phần giao diện | Đơn vị React kết hợp giao diện với hợp đồng đầu vào |
| prop | /prɑp/ | đầu vào của component | Giá trị cha cung cấp cho một lần render của con |
| callback | /ˈkɔlˌbæk/ | hàm gọi lại | Hàm cha truyền để con báo một tương tác hoặc đề nghị thay đổi |
| state ownership | /ˈsteɪt ˈoʊnɚˌʃɪp/ | quyền sở hữu state | Nơi quyết định giá trị hiện tại và thực hiện cập nhật |
| controlled | /kənˈtroʊld/ | do bên gọi điều khiển | Giá trị đang xét đến từ prop của cha |
| uncontrolled | /ˌʌnkənˈtroʊld/ | tự giữ giá trị | Giá trị do component hoặc DOM quản lý sau khởi tạo |
| derived state | /dɪˈraɪvd steɪt/ | trạng thái dẫn xuất | Giá trị tính được từ dữ liệu đã có, thường tính trong render |
| composition | /ˌkɑmpəˈzɪʃən/ | lắp ghép thành phần | Ghép component qua props, children hoặc các điểm mở rộng |
| custom Hook | /ˈkʌstəm hʊk/ | Hook tự viết | Hàm theo quy tắc Hooks để đóng gói logic có thể dùng lại |
| identity | /aɪˈdɛntəti/ | danh tính | Căn cứ React dùng để nối state cũ với phần tử ở lần render mới |

## fundamentals

### WHAT: Thiết kế từ dữ liệu và thao tác

Component nên có hợp đồng cụ thể. Danh sách nhận `rows` và `selectedId`, hiển thị dòng được chọn rồi báo `onSelect(id)` khi người dùng bấm. Component cha có thể chấp nhận, từ chối hoặc chuẩn hóa ID trước khi truyền prop mới xuống. Danh sách chỉ có thể vẽ giá trị cha đã truyền cho lần render đó.

Một component có thể được kiểm soát về lựa chọn và vẫn tự quản lý việc mở phần trợ giúp. Với input gốc, `value` điều khiển giá trị ô nhập văn bản, `checked` điều khiển trạng thái chọn của checkbox hoặc radio. Input controlled có thể chỉnh sửa cần `onChange` cập nhật giá trị tương ứng đồng bộ. Với trường cố ý chỉ đọc, có thể khai báo `readOnly`. `defaultValue` hoặc `defaultChecked` thiết lập giá trị ban đầu cho DOM. Với component tự viết, tên `defaultX` cũng nên mang nghĩa khởi tạo một lần và cần được mô tả trong API. [React, Sharing State Between Components](https://react.dev/learn/sharing-state-between-components), [React, input](https://react.dev/reference/react-dom/components/input)

### WHY: Hai bản sao của cùng một lựa chọn dễ lệch nhau

Nếu bảng và preview đều giữ `selectedId`, thao tác ở bảng phải cập nhật đồng thời cả hai nơi. Một lần reset từ toolbar hoặc thay danh sách có thể bỏ sót một nơi. Đưa ID lên cha chung gần nhất giúp bảng, preview và toolbar cùng đọc một nguồn. Khi đã có `rows` và `selectedId`, tra ra `selectedRow` trong render để luôn dùng dữ liệu mới nhất. Giá trị lưu độc lập chỉ cần thiết nếu nghiệp vụ thực sự có hai khái niệm, chẳng hạn draft đang sửa và bản đã lưu.

### HOW: Đặt state trước, rồi đặt ranh giới component và Hook

Liệt kê state tối thiểu, các nơi đọc, các nơi ghi và điều kiện reset. Đặt state tại component gần nhất có thể điều phối các nơi đó. Truyền dữ liệu xuống và truyền callback theo ý định lên, như `onSelect(id)` hoặc `onApply(filters)`. Những component chỉ cung cấp layout có thể nhận `children` để bên gọi tự ghép nội dung. Xem bài 6.3 để đào sâu thiết kế component tái sử dụng.

Custom Hook phù hợp khi muốn gom một quy trình dùng React, chẳng hạn lưu draft và cung cấp thao tác reset. Gọi các Hook thông thường ở top level của component hoặc custom Hook, trước early return và ngoài nhánh, vòng lặp, event handler. Tên bắt đầu bằng `use` theo sau là chữ hoa. Với phép tính thuần như lọc danh sách, dùng hàm thường để gọi được ở cả render, handler và test. Chi tiết Effect và closure theo render xem bài 2.2. [React, Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks), [React, Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks)

### Khi nào dùng, khi nào không

- Đặt state tại ô nhập nếu thay đổi chỉ ảnh hưởng giá trị đang gõ. Nâng state lên cha khi nút Reset, preview hoặc kiểm tra liên trường cần cùng giá trị ngay lúc gõ.
- Dùng prop và callback khi phạm vi chia sẻ gọn trong một cây tính năng. Nếu nhiều nhánh xa cùng đọc và cập nhật, xem Context và Redux Toolkit ở bài 2.4.
- Tách custom Hook khi tên Hook diễn đạt một hành vi cụ thể và đầu ra đủ nhỏ để caller hiểu cách dùng. Nếu cần thay đổi markup độc lập với hành vi, giữ JSX tại component gọi Hook.

### Hiểu lầm thường gặp

- Hai component gọi cùng một custom Hook thường nhận hai bộ local state riêng. Muốn chia sẻ giá trị, gọi Hook một lần ở owner hoặc để các caller cùng đọc một nguồn chung theo thiết kế.
- `useState(prop)` chỉ thiết lập state cho lần mount. Prop đổi sau đó vẫn để lại draft cũ, trừ khi ứng dụng có chính sách đồng bộ hoặc reset riêng.
- Callback `onSelect` là hàm JavaScript được truyền qua prop. Việc con gọi nó khác với DOM event bubbling và React không tự tìm component cha để gọi một prop trùng tên.

## internals

Giả sử `Workspace` giữ `selectedId = "A"`, truyền nó cho `ItemList` và tính tiêu đề của `Preview`. Component con nhận `onSelect` từ cha.

| Bước | React và ứng dụng làm gì | Quan sát được |
|---|---|---|
| 1. Render cây | Cha đọc snapshot state và tạo các phần tử con với props | Danh sách đánh dấu A, preview đọc dữ liệu dòng A |
| 2. Nhận tương tác | Handler của nút B gọi `onSelect("B")` | Callback mang ID nghiệp vụ qua ranh giới component |
| 3. Lên lịch cập nhật | Owner gọi setter, React đưa cập nhật vào hàng đợi | Giá trị đọc trong handler đang chạy vẫn thuộc render cũ |
| 4. Tính giao diện mới | Với cập nhật được xử lý, owner đọc B và tạo props tương ứng | Danh sách và preview được tính từ cùng ID |
| 5. Commit | React áp dụng thay đổi giao diện đã chọn để commit | Người dùng thấy B được chọn và nội dung của B |

Các primitive Hook bên trong custom Hook gắn với lần gọi ở component đang render. Ví dụ `RecordEditor` gọi `useDraft("Tên")` rồi `useDraft("Ghi chú")`. Cả hai lượt gọi cùng đi qua một thân hàm `useDraft`, nhưng hai `useState` được React theo dõi ở hai vị trí gọi khác nhau trong cùng component. Khi `RecordEditor` render lại, thứ tự Hook ổn định cho React biết state nào ứng với ô nào. Khi mount một `RecordEditor` khác, instance mới có state riêng. Context hoặc external store có thể là nguồn chung mà một custom Hook đọc, dù local state của các caller vẫn riêng.

State sống theo danh tính của component trong cây. Ở cùng vị trí, cùng type và cùng key, đổi prop thường giữ state. Đổi key hoặc type khiến React dùng instance mới tại ranh giới đó và reset state bên dưới. Key cần ổn định theo bản ghi khi render một danh sách có thể sắp xếp lại. Key được so sánh giữa các phần tử cùng cha và component không nhận nó như prop thông thường. Truyền thêm `recordId` nếu con cần đọc ID. [React, Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state), [React, Rendering Lists](https://react.dev/learn/rendering-lists)

### Mô hình đơn giản hóa và implementation thực tế

Khi giải thích trên bảng, vẽ owner, dữ liệu đi xuống, callback đi lên và vài ô state theo thứ tự gọi. React có thể batch các cập nhật và chạy lại hoặc bỏ một lượt render trước commit. Mô hình ô state phục vụ việc giải thích quy tắc Hooks. Cấu trúc Fiber, hàng đợi và lịch thực thi thuộc implementation, xem bài 2.1. Hợp đồng component nên dựa vào snapshot trong render và handler, cùng chính sách giữ hoặc reset state, để vẫn đúng dù React đổi cách lập lịch. [React, State as a Snapshot](https://react.dev/learn/state-as-a-snapshot)

## workflow

```seq
title: Chọn một dòng và cập nhật cả hai vùng nhìn
actors: Người dùng | Danh sách | Workspace | Preview
Workspace -> Danh sách: rows và selectedId A
Workspace -> Preview: dữ liệu dòng A
Người dùng -> Danh sách: bấm nút dòng B
Danh sách -> Workspace: onSelect B
note: Workspace lên lịch đổi selectedId, rồi tính giao diện từ B
Workspace -> Danh sách: selectedId B
Workspace -> Preview: dữ liệu dòng B
```

Đọc từ trên xuống. Hai mũi tên cuối là luồng props của render mới, còn `onSelect` là lời gọi hàm trong handler. Khi thiết kế, thử thêm thao tác «Bỏ chọn» vào toolbar. Nếu toolbar chỉ cần gọi setter ở Workspace và cả hai vùng tự hiển thị lại, owner đã đủ phạm vi. Nếu yêu cầu đổi thành «mỗi panel chọn một dòng riêng», tách state về từng panel để thao tác bên này khỏi tác động bên kia.

## code

Với các ví dụ JSX, thay component mặc định trong `src/App.jsx` của một app React 19 chạy trong browser. Ví dụ JS thuần chạy độc lập trên Node.

### Ví dụ 1: Chọn một mã và hiển thị chi tiết ở component anh em

Danh sách và khung chi tiết cần phản ánh cùng một lựa chọn. Cha giữ ID, bảng chỉ báo lại thao tác.

```jsx
import { useState } from "react";

const rows = [
  { id: "A7", name: "Ghế gỗ" },
  { id: "B2", name: "Bàn thấp" },
];

function RowList({ rows, selectedId, onSelect }) {
  return rows.map((row) => (
    <button key={row.id} aria-pressed={row.id === selectedId}
      onClick={() => onSelect(row.id)}>
      {row.id}
    </button>
  ));
}

function Preview({ row }) {
  return <p>{row?.name ?? "Chưa chọn dòng"}</p>;
}

export default function App() {
  const [selectedId, setSelectedId] = useState(null);
  const selectedRow = rows.find((row) => row.id === selectedId);
  return <>
    <RowList rows={rows} selectedId={selectedId} onSelect={setSelectedId} />
    <button onClick={() => setSelectedId(null)}>Bỏ chọn</button>
    <Preview row={selectedRow} />
  </>;
}
```

Ban đầu hiện «Chưa chọn dòng». Bấm B2 thì nút B2 có trạng thái pressed và preview hiện «Bàn thấp». Bấm «Bỏ chọn» thì cả hai nút đều hết pressed. Setter đổi ID ở cha, lần render tiếp theo tra dòng tương ứng và phát props mới cho cả hai con.

**Lỗi thường gặp** Lưu thêm `selectedRow` trong state và quên cập nhật nó khi dữ liệu dòng được tải lại.

**Ứng dụng production** Đặt quy tắc khi bản ghi bị xóa. Ví dụ hiển thị trạng thái trống nếu ID không còn trong danh sách, hoặc xóa lựa chọn ngay tại thao tác xóa bản ghi.

### Ví dụ 2: Ghép shell với các nút do tính năng quyết định

Hai màn hình muốn dùng chung bố cục nhưng mỗi màn hình có hành động khác nhau.

```jsx
import { useState } from "react";

function Panel({ title, actions, children }) {
  return <section>
    <header><h2>{title}</h2>{actions}</header>
    {children}
  </section>;
}

export default function App() {
  const [showNote, setShowNote] = useState(false);
  return <Panel title="Mẫu trích xuất" actions={
    <button aria-expanded={showNote} aria-controls="note"
      onClick={() => setShowNote((show) => !show)}>
      Ghi chú
    </button>
  }>
    <p id="note" hidden={!showNote}>Kiểm tra ngày và mã hàng.</p>
  </Panel>;
}
```

Lúc đầu ghi chú ẩn. Bấm «Ghi chú» để mở, bấm lần nữa để đóng. `Panel` bố trí phần tử nhận qua hai slot. Bên gọi tạo JSX của nút và nội dung, giữ state cùng cách nối hai phần đó.

**Lỗi thường gặp** Thêm prop riêng cho từng nghiệp vụ như `showExtractHelp` khi shell chỉ cần chỗ đặt nội dung.

**Ứng dụng production** Đặt trách nhiệm semantic rõ ràng. Shell trong ví dụ tạo heading, còn caller chọn quan hệ accessibility giữa nút và nội dung điều khiển.

### Ví dụ 3: Tách hành vi đổi và xóa draft thành Hook

Hai ô nhập dùng cùng hành vi nhưng có giá trị và thao tác reset riêng.

```jsx
import { useState } from "react";

function useDraft(initialValue) {
  const [value, setValue] = useState(initialValue);
  return {
    value,
    setValue,
    clear: () => setValue(""),
  };
}

export default function App() {
  const title = useDraft("Bảng giá");
  const note = useDraft("Bản nháp");
  return <>
    <label>Tên <input value={title.value}
      onChange={(event) => title.setValue(event.target.value)} /></label>
    <label>Ghi chú <input value={note.value}
      onChange={(event) => note.setValue(event.target.value)} /></label>
    <button onClick={note.clear}>Xóa ghi chú</button>
  </>;
}
```

Bấm «Xóa ghi chú» chỉ làm trống ô ghi chú. Mỗi lần gọi `useDraft` có một lượt gọi `useState` riêng. Handler giữ setter của đúng lượt gọi. Giá trị khởi tạo dùng khi mount và thao tác clear có nghĩa rõ ràng là gán chuỗi rỗng.

**Lỗi thường gặp** Mong Hook chia sẻ giá trị chỉ vì hai nơi dùng chung tên hoặc chung giá trị khởi tạo.

**Ứng dụng production** Giữ dữ liệu DOM như event.target ở adapter UI. Hook nhận giá trị đã đọc, nên cùng hành vi có thể dùng với input gốc hoặc component thư viện phát trực tiếp một chuỗi.

### Ví dụ 4: Kiểm tra giá trị dẫn xuất khi dữ liệu dòng đổi

ID vẫn được chọn sau lần tải lại, nhưng tên dòng phải lấy từ danh sách mới. Kiểm thử phép tra cứu dưới dạng hàm thuần.

```js run
function findSelectedRow(rows, selectedId) {
  return rows.find((row) => row.id === selectedId) ?? null;
}

const initial = [{ id: "B2", name: "Bàn thấp" }];
const updated = [{ id: "B2", name: "Bàn thấp màu đen" }];

console.log(findSelectedRow(initial, "B2").name);
console.log(findSelectedRow(updated, "B2").name);
console.log(findSelectedRow([], "B2"));
```
```output
Bàn thấp
Bàn thấp màu đen
null
```

Owner giữ `"B2"`. Mỗi lần gọi lấy danh sách hiện tại, nên tên đi theo dữ liệu mới. Khi dòng biến mất, kết quả là `null`, để caller quyết định trạng thái trống.

**Lỗi thường gặp** Đồng bộ object dòng qua Effect dù có thể tra từ ID ở mỗi lần render.

**Ứng dụng production** Nếu bảng lớn và chi phí tra cứu đo được đáng kể, cân nhắc index theo ID hoặc tối ưu phép tính theo bài 2.5. Giữ nguyên hợp đồng khi không tìm thấy ID.

## comparison

| Cách đặt hợp đồng | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| State cục bộ và prop khởi tạo | Ít wiring, trạng thái gần nơi tương tác | Cha cần API riêng hoặc remount nếu muốn reset | Bộ lọc nháp chỉ áp dụng khi bấm nút |
| Controlled với giá trị và callback | Điều phối được nhiều vùng, reset qua một owner | Cha phải giữ state và xử lý đề nghị | Danh sách, preview và toolbar cùng dùng một lựa chọn |
| Composition qua children hoặc slot | Caller chọn nội dung, shell quản bố cục | Có thể cần quy định heading, focus hoặc quan hệ giữa slot | Panel dùng chung với hành động khác nhau |
| Custom Hook | Dùng chung hành vi có state mà vẫn tự chọn markup | Hai lượt gọi có local state riêng và API cần nêu rõ cách reset | Các editor có cùng quy tắc thao tác draft |

## questions

### Q: Props và state khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: react | project: -

**Ngắn:** Props là đầu vào cha truyền cho lần render. State là dữ liệu React giữ cho một instance và component có thể yêu cầu cập nhật qua setter. Một giá trị có thể là state ở cha và thành prop khi truyền xuống con.

**Sâu:** Cả hai được đọc như snapshot của từng render. Nếu con muốn đổi giá trị do cha sở hữu, con gọi callback để báo thay đổi. **Bẫy follow-up.** Nếu prop là object, việc sửa property của nó vẫn là mutation dữ liệu chung và React không tự lên lịch render từ phép gán đó.

### Q: Controlled và uncontrolled component là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: react, component-design | project: -

**Ngắn:** Với phần controlled, caller quyết định giá trị qua prop và xử lý callback khi người dùng tương tác. Với phần uncontrolled, component hoặc DOM giữ giá trị sau lúc khởi tạo. Tôi chọn theo việc các component khác có cần điều khiển giá trị đó không.

**Sâu:** Ô nhập văn bản controlled nhận `value` dạng chuỗi. Checkbox và radio controlled nhận `checked` dạng boolean. Với ô cho phép chỉnh sửa, cập nhật backing state đồng bộ trong `onChange`. Input uncontrolled có thể dùng `defaultValue` hoặc `defaultChecked` và đọc khi submit. **Bẫy follow-up.** Khởi đầu bằng `value={undefined}` rồi chuyển sang chuỗi khiến ô nhập đổi chế độ. Dùng chuỗi rỗng từ đầu nếu ô nhập controlled chưa có dữ liệu.

### Q: Lifting state up là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: react | project: -

**Ngắn:** Tôi đưa state cần chia sẻ lên cha chung gần nhất. Cha truyền giá trị và callback xuống cho các con. Ví dụ bảng và preview đều nhận cùng một lựa chọn, còn thao tác bỏ chọn chỉ cần cập nhật ở cha.

**Sâu:** Xác định dữ liệu tối thiểu trước khi nâng. Với bảng, giữ ID là đủ nếu dữ liệu dòng đến từ danh sách hiện tại. **Bẫy follow-up.** Nâng lựa chọn chung không bắt buộc nâng luôn trạng thái mở tooltip của từng dòng. Tooltip vẫn có thể ở component dòng.

### Q: Custom Hook là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: react | project: -

**Ngắn:** Custom Hook là hàm đặt tên theo dạng `useSomething`, gom logic dùng với React để component có thể dùng lại. Chẳng hạn `useDraft` giữ giá trị và trả thao tác xóa. Component gọi Hook vẫn quyết định giao diện.

**Sâu:** Custom Hook chạy như một lời gọi hàm trong render và tuân Rules of Hooks. Nó có thể gọi các Hook khác. **Bẫy follow-up.** Nếu chỉ định dạng một giá trị và không dùng Hook nào, hàm thường hợp lý hơn và caller có thể dùng cả ngoài React.

### Q: Hai lượt gọi useDraft trong cùng một component có chia sẻ giá trị không?
> type: mechanism | difficulty: middle | priority: P1 | skills: react | project: -

**Ngắn:** Hai lượt đó có hai bộ state riêng nếu `useDraft` dùng `useState` bên trong. Tôi có thể xóa ghi chú mà vẫn giữ tên. Muốn hai vùng thấy chung một draft, tôi gọi Hook một lần ở owner và truyền kết quả xuống.

**Sâu:** React theo dõi các lời gọi primitive Hook theo thứ tự trong instance. Call site ổn định giúp nó ghép đúng state qua các lượt render. **Bẫy follow-up.** Một custom Hook đọc cùng Context hay external store có thể trả dữ liệu chung vì nguồn ở ngoài local state của nó.

### Q: Component con nên trả event DOM hay ID qua callback?
> type: practical | difficulty: middle | priority: P1 | skills: react, component-design | project: -

**Ngắn:** Nếu cha chỉ cần chọn một bản ghi, tôi truyền `onSelect(id)`. Component con tự xử lý chi tiết click hay bàn phím. Nếu mục tiêu của component là bọc input gốc, truyền event theo API của input có thể hợp lý hơn.

**Sâu:** Hợp đồng theo ý định giữ logic nghiệp vụ độc lập với markup. Có thể test callback bằng một ID cụ thể dù nút được thay bằng component thư viện. **Bẫy follow-up.** Một prop như `onSelect` không tự bubble lên nhiều cấp. Muốn chuyển tiếp phải truyền hàm hoặc định nghĩa cơ chế chia sẻ khác.

### Q: Khi nào dùng children thay cho một loạt prop bật tắt?
> type: practical | difficulty: middle | priority: P1 | skills: react, component-design | project: -

**Ngắn:** Nếu component chỉ lo bố cục và từng màn hình cần nội dung khác nhau, tôi dùng `children` hoặc slot có tên. Nếu biến thể là một phần cố định của design system, một prop có kiểu rõ ràng thường dễ dùng hơn.

**Sâu:** Ví dụ `Panel` có `actions` và `children` để sắp vị trí. Caller chịu trách nhiệm chọn nút nghiệp vụ và cung cấp handler. **Bẫy follow-up.** Slot tùy ý cần hợp đồng nếu shell phải kiểm soát focus hoặc đảm bảo landmark và heading.

### Q: Vì sao đổi bản ghi mà editor vẫn giữ giá trị của bản ghi trước?
> type: mechanism | difficulty: middle | priority: P1 | skills: react | project: -

**Ngắn:** Nếu editor dùng `useState(initialName)`, giá trị đó chỉ khởi tạo ở lúc mount. Cha đổi prop nhưng React vẫn giữ editor cùng danh tính. Tôi sẽ xác nhận yêu cầu giữ hay bỏ draft rồi chọn chính sách reset rõ ràng.

**Sâu:** Có thể gắn key theo ID nếu chuyển bản ghi đồng nghĩa bỏ toàn bộ draft của editor. Nếu phải giữ từng draft, store theo ID ở owner phù hợp hơn. **Bẫy follow-up.** Key theo tên có thể đổi khi nhập, gây remount và mất focus.

### Q: Vì sao gọi custom Hook bên trong map gây lỗi khi số dòng thay đổi?
> type: follow-up | difficulty: middle | priority: P1 | skills: react | project: -

**Ngắn:** Các Hook thông thường cần cùng thứ tự gọi qua các render. Gọi Hook theo số dòng trong `map` làm số vị trí gọi thay đổi. Tôi tách một component dòng, đặt Hook ở top level của component đó và dùng key theo ID.

**Sâu:** Mỗi dòng trở thành một instance có chuỗi Hook riêng. Giữ type của component dòng ổn định bằng cách khai báo ở phạm vi module và render qua JSX. **Bẫy follow-up.** Gọi `Row(row)` như hàm thường trong `map` không tạo ranh giới component và có thể kéo Hook về chuỗi gọi của cha.

### Q: Thiết kế form có nút Apply và nút Reset ở toolbar như thế nào?
> type: production | difficulty: middle | priority: P1 | skills: react, component-design | project: -

**Ngắn:** Tôi hỏi trước Reset xóa dữ liệu đang gõ hay cả bộ lọc đã áp dụng. Nếu toolbar và form phải sửa cùng draft, tôi đặt draft ở cha chung và truyền hành động xuống. Bộ lọc gửi đi vẫn được chốt riêng khi bấm Apply.

**Sâu:** Draft và giá trị đã áp dụng có vòng đời riêng. Nếu Reset chỉ hoàn tác draft, trả draft về bộ lọc đã áp dụng và giữ kết quả hiện tại. **Bẫy follow-up.** Sao chép prop đã áp dụng vào draft mỗi lần prop đổi có thể xóa dữ liệu đang gõ. Cần quyết định rõ khi nào nhận bản mới từ bên ngoài.

## cases

### Case: Picker vẫn đánh dấu A sau khi toolbar đã chọn B
> group: state | tech: react, component-design | priority: P1 | project: -

#### Scenario
Case minh họa: Thanh công cụ chọn một mã mặc định. Picker nhận mã qua prop và báo thay đổi qua callback.

#### Symptom
Bấm «Chọn B từ toolbar» làm preview hiện B, nhưng nút A trong picker vẫn có `aria-pressed="true"`.

#### Root Cause
Picker sao chép `value` vào `useState` khi mount. Các lần render sau vẫn so sánh với bản sao ban đầu, dù prop đã là B.

#### Reproduction
Đặt từng bản làm `src/App.jsx` của app React 19. Mở lại trang rồi bấm nút toolbar. So giá trị đoạn `p` với thuộc tính `aria-pressed` của hai nút mã.

#### Debugging
Trong React DevTools, xem `Picker` sau thao tác. Bản lỗi có prop `value = "B"` và Hook state vẫn bằng A.

#### Tools
React DevTools Components và bảng Elements của trình duyệt.

#### Solution
Bỏ bản sao cục bộ, dùng trực tiếp prop `value` để hiển thị trạng thái chọn.

#### Code Before

```jsx
import { useState } from "react";

function Picker({ value, onSelect }) {
  const [selected] = useState(value);
  return ["A", "B"].map((id) => (
    <button key={id} aria-pressed={selected === id}
      onClick={() => onSelect(id)}>{id}</button>
  ));
}

export default function App() {
  const [value, setValue] = useState("A");
  return <>
    <button onClick={() => setValue("B")}>Chọn B từ toolbar</button>
    <Picker value={value} onSelect={setValue} />
    <p>Preview: {value}</p>
  </>;
}
```

#### Code After

```jsx
import { useState } from "react";

function Picker({ value, onSelect }) {
  return ["A", "B"].map((id) => (
    <button key={id} aria-pressed={value === id}
      onClick={() => onSelect(id)}>{id}</button>
  ));
}

export default function App() {
  const [value, setValue] = useState("A");
  return <>
    <button onClick={() => setValue("B")}>Chọn B từ toolbar</button>
    <Picker value={value} onSelect={setValue} />
    <p>Preview: {value}</p>
  </>;
}
```

#### Trade-off
Cha phải phản hồi callback để UI nhận giá trị mới. Nếu cần phê duyệt bất đồng bộ, cha có thể biểu diễn pending riêng và quyết định khi nào xác nhận lựa chọn.

#### Prevention
Test cập nhật từ cả picker và toolbar. So lựa chọn hiển thị, trạng thái accessibility và preview sau mỗi thao tác.

#### Interview Answer
Nếu preview và picker lệch nhau, tôi sẽ nhìn prop và state của picker sau lần chọn từ toolbar. Ở đây prop đã đổi còn bản sao vẫn là giá trị lúc mount. Tôi dùng prop để hiển thị và kiểm thử cả hai đường thay đổi.

### Case: Draft của chứng từ cũ xuất hiện dưới tiêu đề chứng từ mới
> group: state | tech: react | priority: P1 | project: -

#### Scenario
Case minh họa: Người dùng sửa tiêu đề chứng từ rồi chuyển sang chứng từ khác. Yêu cầu của màn hình là bỏ draft khi chuyển chứng từ.

#### Symptom
Tiêu đề ngoài form đã hiện ID B2, nhưng nội dung ô nhập vẫn là bản nháp của A7.

#### Root Cause
`Editor` giữ cùng type và vị trí, không có key thay đổi theo bản ghi. React duy trì state của instance đang tồn tại.

#### Reproduction
Đặt từng bản vào app React 19. Sửa ô tên thành «Bản sửa A7», bấm «Chuyển sang B2» và xem ô nhập. Bản sau hiện «Bàn thấp».

#### Debugging
Xem prop `initialName` và state của editor quanh lúc chuyển. Prop mới xuất hiện trong cả hai bản. Bản sửa mount editor mới với state khởi tạo từ prop đó.

#### Tools
React DevTools Components và kiểm tra trực tiếp giá trị textbox.

#### Solution
Gắn key bằng ID tại ranh giới editor, nơi toàn bộ draft cần reset.

#### Code Before

```jsx
import { useState } from "react";

const records = [
  { id: "A7", name: "Ghế gỗ" },
  { id: "B2", name: "Bàn thấp" },
];

function Editor({ initialName }) {
  const [name, setName] = useState(initialName);
  return <label>Tên <input value={name}
    onChange={(event) => setName(event.target.value)} /></label>;
}

export default function App() {
  const [index, setIndex] = useState(0);
  const record = records[index];
  return <>
    <h2>{record.id}</h2>
    <button onClick={() => setIndex(1)}>Chuyển sang B2</button>
    <Editor initialName={record.name} />
  </>;
}
```

#### Code After

```jsx
import { useState } from "react";

const records = [
  { id: "A7", name: "Ghế gỗ" },
  { id: "B2", name: "Bàn thấp" },
];

function Editor({ initialName }) {
  const [name, setName] = useState(initialName);
  return <label>Tên <input value={name}
    onChange={(event) => setName(event.target.value)} /></label>;
}

export default function App() {
  const [index, setIndex] = useState(0);
  const record = records[index];
  return <>
    <h2>{record.id}</h2>
    <button onClick={() => setIndex(1)}>Chuyển sang B2</button>
    <Editor key={record.id} initialName={record.name} />
  </>;
}
```

#### Trade-off
Remount cũng reset focus, state con và các subscription bên dưới editor. Nếu nghiệp vụ cần giữ draft khi quay lại A7, lưu draft theo ID và áp dụng chính sách phục hồi cụ thể.

#### Prevention
Test chuyển bản ghi sau khi gõ. Kiểm thêm lần render lại cùng ID để bảo đảm draft vẫn giữ nguyên.

#### Interview Answer
Tôi sẽ kiểm tra danh tính editor khi ID đổi. Ở đây prop mới đến đúng, nhưng React vẫn giữ instance và draft cũ. Vì đặc tả của màn hình yêu cầu bỏ draft khi chuyển chứng từ, tôi dùng key theo ID ngay trên editor.

### Case: Nút Mở trợ giúp vô tình gửi form
> group: reliability | tech: react, component-design | priority: P1 | project: -

#### Scenario
Case minh họa: Một component nút dùng chung được lắp vào form. Nút mở trợ giúp chỉ có nhiệm vụ bật phần hướng dẫn.

#### Symptom
Bấm trợ giúp vừa hiện ghi chú vừa tăng số lần gửi form. Người dùng chưa bấm nút Lưu.

#### Root Cause
Component xuất ra `button` không đặt `type`. Trong form thông thường của ví dụ, nút đó mặc định là submit và handler mở trợ giúp không hủy hành vi mặc định.

#### Reproduction
Đặt mỗi bản vào app React 19. Bấm trợ giúp trước, xem bộ đếm. Sau đó bấm Lưu để xác nhận submit chủ ý vẫn hoạt động.

#### Debugging
Inspect thuộc tính `type` của nút qua DOM. Dừng trong `onSubmit` và xem `event.nativeEvent.submitter` để xác nhận nút đã kích hoạt submit.

#### Tools
Browser DevTools, React DevTools và bộ đếm submit trong fixture.

#### Solution
Đặt mặc định `type="button"` cho nút dùng chung trong fixture. Caller chỉ định `type="submit"` tại nút có nhiệm vụ gửi.

#### Code Before

```jsx
import { useState } from "react";

function Button({ type, ...props }) {
  return <button type={type} {...props} />;
}

export default function App() {
  const [open, setOpen] = useState(false);
  const [submits, setSubmits] = useState(0);
  return <form onSubmit={(event) => {
    event.preventDefault();
    setSubmits((count) => count + 1);
  }}>
    <Button onClick={() => setOpen(true)}>Mở trợ giúp</Button>
    <Button type="submit">Lưu</Button>
    {open && <p>Nhập mã trước khi lưu.</p>}
    <p>Số lần gửi: {submits}</p>
  </form>;
}
```

#### Code After

```jsx
import { useState } from "react";

function Button({ type = "button", ...props }) {
  return <button type={type} {...props} />;
}

export default function App() {
  const [open, setOpen] = useState(false);
  const [submits, setSubmits] = useState(0);
  return <form onSubmit={(event) => {
    event.preventDefault();
    setSubmits((count) => count + 1);
  }}>
    <Button onClick={() => setOpen(true)}>Mở trợ giúp</Button>
    <Button type="submit">Lưu</Button>
    {open && <p>Nhập mã trước khi lưu.</p>}
    <p>Số lần gửi: {submits}</p>
  </form>;
}
```

#### Trade-off
Đổi mặc định trên component dùng chung có thể ảnh hưởng caller đang ngầm dựa vào submit. Với API đã phát hành, kiểm kê các caller trước khi đổi mặc định. Có thể giới hạn bản sửa ở một nơi bằng cách truyền `type="button"` tại nút trợ giúp. [HTML Standard, The button element](https://html.spec.whatwg.org/multipage/form-elements.html#the-button-element)

#### Prevention
Test hành vi của component nút khi đặt trong form. Ghi rõ giá trị mặc định và yêu cầu khai báo tường minh ở nút gửi form.

#### Interview Answer
Tôi sẽ kiểm tra nút nào kích hoạt submit. Trong ví dụ này, nút trợ giúp dùng hành vi submit mặc định của HTML. Tôi đặt type theo vai trò của nút, rồi thử lại cả đường mở trợ giúp và đường lưu.

### Case: Bộ đếm của badge đứng yên khi thêm dòng từ bảng
> group: state | tech: react | priority: P1 | project: -

#### Scenario
Case minh họa: Badge và bảng cần đọc cùng số dòng được chọn. Developer dùng cùng Hook `useSelection` ở hai component.

#### Symptom
Bấm «Chọn A7» làm bảng báo một dòng đã chọn, còn badge vẫn hiện 0.

#### Root Cause
Badge và bảng gọi Hook riêng nên mỗi nơi nhận một `useState` riêng. Bấm nút chỉ cập nhật instance Hook trong bảng.

#### Reproduction
Đặt từng bản vào app React 19. Bấm «Chọn A7» hai lần. Bản trước hiện badge 0 và bảng 1, rồi cả hai về 0. Bản sau cho hai số luôn bằng nhau.

#### Debugging
Dừng tại lần cập nhật rồi xem cây React DevTools. Bản trước có Hook state ở cả `Badge` và `Table`, nhưng chỉ state của `Table` đổi.

#### Tools
React DevTools Components và hai giá trị text hiển thị trong fixture.

#### Solution
Gọi `useSelection` một lần ở `App` và truyền dữ liệu cùng thao tác xuống. Giữ nguyên logic chọn trong Hook.

#### Code Before

```jsx
import { useState } from "react";

function useSelection() {
  const [selected, setSelected] = useState(false);
  return { count: Number(selected), toggle: () => setSelected((value) => !value) };
}

function Badge() {
  const { count } = useSelection();
  return <p>Badge: {count}</p>;
}

function Table() {
  const { count, toggle } = useSelection();
  return <>
    <button onClick={toggle}>Chọn A7</button>
    <p>Bảng: {count}</p>
  </>;
}

export default function App() {
  return <><Badge /><Table /></>;
}
```

#### Code After

```jsx
import { useState } from "react";

function useSelection() {
  const [selected, setSelected] = useState(false);
  return { count: Number(selected), toggle: () => setSelected((value) => !value) };
}

function Badge({ count }) {
  return <p>Badge: {count}</p>;
}

function Table({ count, toggle }) {
  return <>
    <button onClick={toggle}>Chọn A7</button>
    <p>Bảng: {count}</p>
  </>;
}

export default function App() {
  const { count, toggle } = useSelection();
  return <><Badge count={count} /><Table count={count} toggle={toggle} /></>;
}
```

#### Trade-off
Cha trở thành nơi điều phối nên cập nhật lựa chọn bắt đầu ở đó. Nếu badge nằm xa bảng, có thể cung cấp cùng nguồn qua Context theo phạm vi tính năng. Với hai bảng cần lựa chọn riêng, mỗi bảng nên có một owner.

#### Prevention
Test một tương tác qua cả vùng phát và vùng đọc. Khi review custom Hook, hỏi mỗi call site cần state riêng hay cần nhìn cùng giá trị.

#### Interview Answer
Cùng tên Hook chỉ cho tôi cùng logic. Hai component trong ví dụ vẫn giữ hai state riêng, nên badge đứng yên. Tôi đặt một lần gọi ở cha chung rồi kiểm tra hai vùng sau cả thao tác chọn lẫn bỏ chọn.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| React | Technical Skills + Experience | PIM | Làm màn hình React để cấu hình schema trích xuất web và thử trích xuất từ PDF hoặc web. | Có minh chứng dự án | Kể về màn hình đã làm. Khi nói owner, draft hoặc custom Hook cụ thể, dùng dữ kiện ứng viên xác nhận hoặc trình bày như kiến thức bổ trợ phỏng vấn. |
| Component-based Design | Technical Skills + Experience | Smart Hub | Thiết lập monorepo Next.js có shared components dùng lại qua các tính năng. | Có minh chứng dự án | Nêu phần shared components theo CV. Các hợp đồng controlled, slot và callback trong bài là kiến thức bổ trợ phỏng vấn. |

## english

### EN: What is the difference between props and state?

**VI:** Props và state khác nhau thế nào?

**Answer:** A parent passes props to a component. React keeps state for a component, and the component can ask React to update it.

**Answer VI:** Cha truyền props cho component. React giữ state cho component và component có thể yêu cầu React cập nhật nó.

**Vocabulary:** parent /ˈpɛrənt/ thành phần cha; update /ʌpˈdeɪt/ cập nhật

**Grammar:** `Ask + người hoặc hệ thống + to + động từ` diễn tả yêu cầu thực hiện một việc.

### EN: Where would you keep state shared by sibling components?

**VI:** Bạn đặt state dùng chung giữa các component anh em ở đâu?

**Answer:** I would keep it in their closest common parent. The parent can pass the value and a callback to both children.

**Answer VI:** Tôi sẽ giữ ở cha chung gần nhất. Cha có thể truyền giá trị và callback cho cả hai con.

**Vocabulary:** sibling /ˈsɪblɪŋ/ thành phần anh em; closest /ˈkloʊsəst/ gần nhất

**Grammar:** `Both + danh từ số nhiều` chỉ cả hai đối tượng.

### EN: Do two calls to the same custom Hook share local state?

**VI:** Hai lượt gọi cùng một custom Hook có dùng chung local state không?

**Answer:** If the Hook calls useState, each call has its own local state. If I need one shared draft, I can call the Hook in the parent and pass the value down.

**Answer VI:** Nếu Hook gọi `useState`, mỗi lượt có local state riêng. Nếu cần chung một draft, tôi có thể gọi Hook ở cha rồi truyền giá trị xuống.

**Vocabulary:** local /ˈloʊkəl/ cục bộ; draft /dræft/ bản nháp

**Grammar:** `Each + danh từ số ít` đi với động từ số ít như `has`.

### EN: When would you make an input controlled?

**VI:** Khi nào bạn sẽ dùng một input controlled?

**Answer:** I would use a controlled input when another part of the screen needs its current value. The parent can also clear it with a reset button.

**Answer VI:** Tôi sẽ dùng input controlled khi phần khác của màn hình cần giá trị hiện tại của nó. Cha cũng có thể xóa nội dung bằng nút Reset.

**Vocabulary:** current /ˈkɝənt/ hiện tại; clear /klɪr/ xóa nội dung

**Grammar:** `When` nối lựa chọn với điều kiện áp dụng.

### EN: How can a key reset an editor?

**VI:** Key có thể reset editor bằng cách nào?

**Answer:** I can use the record ID as the editor's key. When the ID changes, React mounts a new editor with fresh state.

**Answer VI:** Tôi có thể dùng ID bản ghi làm key của editor. Khi ID đổi, React mount editor mới với state mới.

**Vocabulary:** record /ˈrɛkɚd/ bản ghi; mount /maʊnt/ gắn component

**Grammar:** `As + danh từ` trong `as the editor's key` diễn tả vai trò của ID.

### EN: Why would you pass an ID through onSelect?

**VI:** Vì sao bạn truyền ID qua `onSelect`?

**Answer:** The parent needs to know which item the user selected. The child can handle the click and send just the item ID.

**Answer VI:** Cha cần biết người dùng chọn mục nào. Con có thể xử lý click rồi chỉ gửi ID của mục đó.

**Vocabulary:** select /sɪˈlɛkt/ chọn; item /ˈaɪtəm/ mục

**Grammar:** `Which item the user selected` là câu hỏi gián tiếp, dùng thứ tự chủ ngữ rồi đến động từ.

## quick-review

### Key concepts

- Tìm owner theo chỗ đọc và chỗ ghi. Nếu cả bảng lẫn preview cần cùng lựa chọn, đặt ID ở cha chung gần nhất.
- Controlled và uncontrolled mô tả quyền quyết định một giá trị cụ thể. Cùng component có thể dùng cả hai cho hai phần dữ liệu khác nhau.

### Mechanisms

- Con gọi callback mang ý định. Owner yêu cầu cập nhật rồi truyền props mới trong render kế tiếp.
- Custom Hook dùng lại cách tổ chức logic. Local state vẫn gắn với component và vị trí gọi primitive Hook.
- Type, key và vị trí trong cây ảnh hưởng việc giữ state. Đổi key ở editor có thể reset toàn bộ cây con.

### Common mistakes

- Sao chép `value` vào local state rồi chờ prop mới tự thay bản sao.
- Giữ cả ID và object hiện tại dù object có thể tính từ danh sách.
- Gọi Hook thông thường theo điều kiện hoặc trong vòng lặp dựng danh sách.

### Production solutions

- Test hai đường cập nhật, chẳng hạn bảng và toolbar, rồi đối chiếu cả lựa chọn lẫn preview.
- Khi chọn chính sách draft, thử đổi ID và quay lại bản ghi cũ. Kiểm cả state, focus và thao tác phụ thuộc editor.
- Đặt slot cho nội dung linh hoạt và ghi rõ shell chịu trách nhiệm phần nào của giao diện.

### Interview keywords

- State ownership, controlled input, lift state up, one-way data flow, callback prop, composition, custom Hook, component identity.

### Câu hỏi đào sâu

- Nếu toolbar đổi mặc định trong lúc người dùng đang nhập, draft và bộ lọc đã áp dụng cần cập nhật theo quy tắc nào?
- Nếu thay thứ tự các dòng, key nào giữ đúng state theo bản ghi? Sau khi xóa dòng đang chọn, owner nên hiển thị gì?

