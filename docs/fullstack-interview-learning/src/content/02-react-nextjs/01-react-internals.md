Khi một lần bấm nút làm nhiều component chạy lại nhưng chỉ đổi một dòng chữ, React đã làm gì? Bài này lần theo đường từ update đến DOM, rồi dùng danh tính của component để giải thích vì sao state được giữ hay bị reset. Đây là kiến thức bổ trợ khi trình bày kinh nghiệm xây màn hình React ở PIM.

## objectives

- Phân biệt được một lần gọi component, một lần commit và một lần trình duyệt paint.
- Dự đoán được state giữ hay reset khi đổi thứ tự, `key`, component type hoặc parent.
- Giải thích được Fiber tham gia lập lịch và reconciliation như thế nào trong React DOM.
- Kiểm chứng được component con chạy lại dù prop giữ nguyên và DOM con không đổi.
- Giải thích automatic batching của React 18/19 và chọn đúng lúc cần đọc DOM mới.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| element | /ˈɛləmənt/ | phần tử mô tả | Giá trị mô tả type, props và key của phần giao diện cần dựng |
| host node | /ˈhoʊst ˌnoʊd/ | nút của môi trường đích | Với React DOM, thường là phần tử DOM hoặc text node |
| render | /ˈrɛndɚ/ | tính giao diện | React gọi component để tính kết quả cho lần cập nhật |
| reconciliation | /ˌrɛkənsɪliˈeɪʃən/ | đối chiếu cây | Ghép phần tử mới với công việc cũ, quyết định giữ, chèn hay xóa |
| commit | /kəˈmɪt/ | áp dụng kết quả | React đưa công việc đã chọn vào cây đang hiển thị |
| Fiber | /ˈfaɪbɚ/ | đơn vị công việc nội bộ | Bản ghi để reconciler theo dõi một phần cây và update liên quan |
| lane | /leɪn/ | nhóm update nội bộ | Bitmask React dùng để theo dõi và chọn công việc theo ưu tiên |
| key | /ki/ | khóa đối chiếu | Giúp nhận diện phần tử giữa các sibling qua các lần render |
| remount | /ˌriˈmaʊnt/ | gắn lại từ đầu | Instance cũ rời cây và instance mới bắt đầu với state riêng |
| batching | /ˈbætʃɪŋ/ | gom cập nhật | Xử lý nhiều update cùng đợt để tránh render trung gian |
| paint | /peɪnt/ | vẽ lên màn hình | Công việc hiển thị của trình duyệt sau khi xử lý các thay đổi liên quan |

## fundamentals

### WHAT: Từ mô tả giao diện đến DOM

JSX như `<Row id="A" />` tạo React element mô tả điều cần hiển thị. React DOM còn có cây Fiber để quản lý công việc và cây DOM mà trình duyệt sở hữu. «Virtual DOM» là cách gọi chung cho lớp biểu diễn UI trong bộ nhớ. Khi phỏng vấn, nên gọi tên chính xác đối tượng đang nói tới vì một React element, một Fiber và một DOM node có vòng đời khác nhau. Function component có thể trả một element mô tả nút host, một cây element hoặc `null`.

### WHY: Một lượt render có thể không đổi DOM

Khi component cha render, React mặc định tiếp tục render các component con mà cha trả về, kể cả khi giá trị prop giữ nguyên. Một bailout như `memo` có thể bỏ qua công việc phù hợp, xem bài 2.5. React đối chiếu kết quả mới để giữ lại những nút host còn dùng được. Ví dụ, thay bộ đếm cạnh một ô input không buộc React xóa rồi tạo lại ô input nếu danh tính của ô vẫn giữ nguyên. Một update ở riêng component con cũng không có nghĩa thân hàm của mọi ancestor phải chạy lại. [React, Render and Commit](https://react.dev/learn/render-and-commit)

### HOW: Xác định phạm vi, kiểu và key

Trước hết xét cùng parent trong cây React. Trong một danh sách sibling có key, React dùng key để tìm ứng viên cũ rồi xét type. Khi không có key, vị trí là điểm tựa đối chiếu. Cùng vị trí nhận diện và cùng type có thể giữ state. Đổi type hoặc key sẽ thay instance tại điểm đó và reset state bên dưới. Key chỉ cần ổn định và duy nhất giữa các sibling. Cùng key ở hai parent khác nhau không chuyển state từ parent này sang parent kia. [React, Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state)

### Khi nào dùng, khi nào không

- Dùng ID nghiệp vụ ổn định cho danh sách có thêm, xóa hoặc sắp xếp. Index chỉ hợp lý nếu danh sách thực sự tĩnh và vị trí chính là danh tính.
- Dùng `key={recordId}` cho editor khi đổi bản ghi phải bỏ bản nháp cục bộ. Nếu phải giữ bản nháp của từng bản ghi, lưu bản nháp theo ID ở nơi có vòng đời dài hơn.
- Để React commit theo lịch thông thường. Cân nhắc `flushSync` ở ranh giới tích hợp bắt buộc gọi code bên ngoài ngay sau khi DOM đổi. Việc đồng bộ có thể kéo theo công việc khác và làm chậm tương tác. [React, flushSync](https://react.dev/reference/react-dom/flushSync)

### Hiểu lầm thường gặp

- Log trong thân component cho thấy React đã thử tính UI. Kiểm tra DOM hoặc Profiler để xác định kết quả nào đã được commit.
- `startTransition` đánh dấu update có thể nhường cho công việc gấp hơn. Đoạn JavaScript đồng bộ nặng chạy ngay trong callback vẫn chặn main thread.
- React DOM 18 với `createRoot` mở rộng automatic batching sang update trong Promise, timer và native event. Root legacy `ReactDOM.render` của React 18 giữ hành vi cũ. React 19 bỏ API root legacy này và giữ batching trên `createRoot`. Các lần click riêng vẫn có ranh giới an toàn. [React 18, Automatic Batching](https://react.dev/blog/2022/03/29/react-v18#new-feature-automatic-batching), [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide)

## internals

Xét một update ở bảng gồm thanh công cụ, danh sách dòng và nhãn đếm. Với React DOM 18/19, có thể lần cập nhật theo các bước sau. Các tên Fiber, lane và flags mô tả implementation của React, còn tính thuần của render và hành vi giữ state là các quy tắc ứng dụng dựa vào.

| Bước | React làm gì | Cách kiểm chứng |
|---|---|---|
| 1. Nhận update | Đưa update vào queue tương ứng và đánh dấu công việc cần xử lý trên root | Handler giữ snapshot của lần render đã tạo ra nó, xem bài 2.2 |
| 2. Chọn công việc | Reconciler chọn các lane có thể xử lý và chuẩn bị cây work-in-progress từ cây đã commit | Update tương tác gấp có thể chen trước một lượt render transition chưa xong |
| 3. Tính và đối chiếu | Chạy những component cần thiết, đối chiếu children theo vị trí, key và type, ghi lại công việc host cần áp dụng | Component con có thể chạy lại dù nhãn nó trả ra giống lần trước |
| 4. Commit | Áp dụng thay đổi DOM từ kết quả đã chọn, cập nhật ref và chạy layout effect ở các bước tương ứng | Trong `useLayoutEffect`, có thể đọc DOM mới trước khi trình duyệt repaint |
| 5. Hiển thị | Trình duyệt xử lý style, layout và paint khi cần | Một commit có thể không sửa DOM, và paint có lịch riêng của trình duyệt |

Fiber có liên kết `child`, `sibling` và `return` để lần cây. Liên kết `alternate`, khi có, nối bản ghi hiện tại và bản ghi thay thế của cùng phần công việc. Nhờ lưu tiến độ trong các bản ghi, React có thể tạm nhường giữa các đơn vị công việc ở một lượt concurrent render, tiếp tục hoặc bỏ lượt đó. Cơ chế này không chia nhỏ một vòng lặp đồng bộ dài bên trong thân component. Khi đã vào commit, React áp dụng kết quả đã chọn đồng bộ. Passive effect như `useEffect` có lịch chạy riêng, xem bài 2.2 để phân biệt với layout effect. [ReactFiber.js, React 19.0](https://github.com/facebook/react/blob/v19.0.0/packages/react-reconciler/src/ReactFiber.js), [React 18, Concurrent React](https://react.dev/blog/2022/03/29/react-v18#what-is-concurrent-react)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ «update → render và đối chiếu → commit» đủ để lần phần lớn lỗi UI. Reconciliation diễn ra trong công việc render, dù có thể tách ra khi vẽ để dễ học. Code ứng dụng chỉ nên dựa vào API React. Thứ tự ghép từng sibling, cấu trúc Fiber, tên cờ và thuật toán chọn lane có thể thay đổi. Đừng dùng số log, thứ tự log giữa các nhánh hoặc số lần paint làm điều kiện nghiệp vụ.

## workflow

```flow
title: Theo dấu khi tăng bộ đếm cạnh danh sách
Đặt update | Nút tăng yêu cầu thay state của phần cha.
Tính UI mới | Cha chạy và trả về bộ đếm mới cùng danh sách có các prop cũ.
Đối chiếu | React giữ danh tính của các dòng cùng type và key.
Commit | React áp dụng text mới cho bộ đếm và giữ nguyên DOM của các dòng.
Browser paint | Trình duyệt hiển thị thay đổi theo lịch của nó.
```

Đọc theo thứ tự từ trên xuống. Tách hai câu hỏi «hàm nào chạy?» và «nút DOM nào đổi?». Trong simulator `react-render`, bấm **setState ở App** khi chưa bật memo, rồi so danh sách Render với DOMCommit. Bật memo của Chart, giữ props ổn định và thử lại. Đổi props sang tạo mới mỗi lần để thấy khác biệt. Bấm **setState ở Chart** để xem update do chính Chart khởi tạo. Simulator dùng cây cố định và chỉ đánh dấu node đổi state là node đổi DOM. UI thật có thể đổi DOM ở nhiều descendants vì output của chúng phụ thuộc state phía trên.

## code

Các block JSX trong bài là component hoàn chỉnh. Dán từng block độc lập vào `App.jsx` của app React DOM 18/19 với `createRoot`, tắt React Compiler và bỏ wrapper `<StrictMode>` để quan sát log dev theo luồng thông thường. Các block JavaScript thuần chạy bằng Node.

### Ví dụ 1: Cùng prop, con vẫn render

Tăng bộ đếm trong `App` và theo dõi một nhãn con nhận giá trị tĩnh.

```jsx
import { useState } from "react";

function Label({ text }) {
  console.log("Label rendered", text);
  return <p>{text}</p>;
}

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <>
      <button onClick={() => setCount(count + 1)}>{count}</button>
      <Label text="Sẵn sàng" />
    </>
  );
}
```

Kết quả mong đợi. Mỗi lần bấm, console có log từ `Label`, nút tăng số và đoạn `<p>` giữ nguyên. React gọi `App`, gặp `Label` trong kết quả mới rồi gọi `Label`. Khi so output của `Label`, nội dung đoạn văn vẫn giống cũ.

**Lỗi thường gặp** Dùng dòng log của `Label` để kết luận đoạn `<p>` đã bị thay. Xem subtree modification breakpoint riêng ở đoạn văn.

**Ứng dụng production** Nếu một ô input vẫn giữ focus nhưng có log render theo bộ đếm bên cạnh, ưu tiên đo chi phí render trước khi tìm lỗi DOM bị tháo.

### Ví dụ 2: Dự đoán danh tính khi đổi thứ tự

Mô hình JavaScript sau minh họa việc ghép sibling có key duy nhất dưới một parent. Nó chỉ theo dõi state dựa trên key và type.

```js run
const current = new Map([
  ["A", { type: "Row", draft: "note A" }],
  ["B", { type: "Row", draft: "note B" }],
]);
const next = [
  { key: "B", type: "Row" },
  { key: "A", type: "Summary" },
  { key: "C", type: "Row" },
];

for (const element of next) {
  const old = current.get(element.key);
  const label = old?.type === element.type ? old.draft : "new state";
  console.log(element.key, label);
}
```
```output
B note B
A new state
C new state
```

Key B tìm đúng `Row` dù đã lên đầu. Key A tìm thấy mục cũ nhưng type đổi. C chưa có mục cũ. Mô hình bỏ qua thao tác dịch chuyển DOM, fragment và cập nhật không có key.

**Lỗi thường gặp** Cho rằng cùng key đủ để giữ state khi từ `<Row>` đổi hẳn sang `<Summary>`.

**Ứng dụng production** Khi đổi cách trình bày từ bảng sang thẻ, giữ draft ở parent nếu người dùng cần tiếp tục sửa xuyên qua hai loại component.

### Ví dụ 3: Hai update trong cùng một lượt Promise

Theo dõi các cặp state đã commit sau một click. Chạy lại từ mount mới để đối chiếu log.

```jsx
import { useLayoutEffect, useState } from "react";

export default function App() {
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("idle");

  useLayoutEffect(() => {
    console.log("committed", total, status);
  }, [total, status]);

  function load() {
    Promise.resolve().then(() => {
      setTotal(3);
      setStatus("ready");
    });
  }

  return <button onClick={load}>{status} {total}</button>;
}
```

Kết quả mong đợi. `committed 0 idle` khi mount, rồi `committed 3 ready` khi bấm. Hai setter trong cùng callback được batch. Sau cả hai setter, biến `total` bên trong callback vẫn thuộc snapshot mà callback đã capture. Nếu cần ràng buộc hai giá trị luôn thay cùng nhau trên nhiều đường code, biểu diễn chúng bằng một state hoặc reducer chung.

**Lỗi thường gặp** Suy ra mọi setter ở hai phía của `await` đều nằm trong cùng một lần commit. React có thể flush công việc ở giữa, tùy ranh giới và loại update.

**Ứng dụng production** Khi đối chiếu một trạng thái loading thoáng qua, log cặp state tại commit và ghi lại nơi enqueue từng update.

## comparison

| Giai đoạn | Thứ được xử lý | Ưu điểm của quan sát ở đây | Hạn chế | Khi dùng |
|---|---|---|---|---|
| Render | Props, state, JSX và công việc đối chiếu | Tìm được nhánh thực sự tính lại | Log có thể thuộc lượt render bị bỏ | Debug chi phí tính hoặc kết quả JSX |
| Commit | Mutation DOM, ref và layout effect | Xác định phiên bản UI đã được React áp dụng | Một commit có thể giữ nguyên DOM, chưa nói lên thời điểm paint | Debug ref, focus và trình tự DOM |
| Paint | Công việc hiển thị của trình duyệt | Thấy frame thực tế và ảnh hưởng của layout | Timeline không tự giải thích danh tính hoặc state React | Debug nhấp nháy và frame chậm |

| Lựa chọn key | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| ID bản ghi ổn định | Dòng đi cùng state qua reorder | Cần dữ liệu có danh tính duy nhất | Danh sách chỉnh sửa được |
| Index | Có sẵn | State có thể bám sai mục nếu chèn, xóa hoặc đổi vị trí | Danh sách tĩnh theo vị trí |
| ID đổi có chủ đích | Reset toàn bộ state trong subtree | Mất draft, ref và subscription cũ | Chuyển ngữ cảnh cần phiên chỉnh sửa mới |

## questions

### Q: Virtual DOM là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** Tôi dùng tên đó để chỉ biểu diễn UI trong bộ nhớ. React tính giao diện tiếp theo từ component, đối chiếu với cây đang dùng, rồi React DOM mới áp dụng những thay đổi cần thiết lên DOM.

**Sâu:** JSX là cú pháp tạo element mô tả type và props. Fiber là bản ghi công việc nội bộ và DOM là cây trình duyệt dùng. **Bẫy follow-up.** Virtual DOM không mặc định nhanh hơn một lệnh DOM có đích rõ. React đổi chi phí đối chiếu lấy mô hình cập nhật khai báo và khả năng gom công việc.

### Q: React Fiber là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Fiber là bản ghi mà reconciler dùng để theo dõi từng phần công việc trên cây. Nó giúp React lưu tiến độ render và chọn xử lý công việc khác trước khi áp dụng kết quả.

**Sâu:** Một Fiber có các liên kết cây, thông tin update và cờ dùng trong commit. Root có thể giữ cây đang hiển thị cùng công việc chuẩn bị cho cây tiếp theo. **Bẫy follow-up.** Fiber không đưa component lên Web Worker. Một hàm đang chạy đồng bộ vẫn phải trả về trước khi React có thể nhường ở ranh giới công việc.

### Q: Reconciliation là gì?
> type: mechanism | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Đó là lúc React đối chiếu mô tả UI mới với cây hiện tại. Nó xác định phần nào được giữ và cập nhật, phần nào phải thêm mới hoặc bỏ đi. Với list, tôi nhìn key và type dưới cùng parent trước.

**Sâu:** Cùng type và identity cho phép giữ state. Đổi type ở một điểm thay cả subtree dưới điểm đó. **Bẫy follow-up.** Component cha trả một element mới mỗi lần render là bình thường. Đối tượng element mới không tự tạo remount nếu danh tính trong cây vẫn giữ.

### Q: Vì sao React cần key trong list?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** Key giúp React ghép đúng dòng với lần render trước, kể cả khi dòng đó đổi vị trí. Với hàng có input, tôi dùng ID ổn định để bản nháp đi theo hàng khi sắp xếp danh sách.

**Sâu:** Key được xét giữa sibling. `key` cũng là trường dành riêng, nên nếu Row cần ID nghiệp vụ thì truyền `id` riêng. **Bẫy follow-up.** UUID có thể làm key tốt nếu tạo một lần khi tạo item và lưu lại. Gọi `randomUUID()` trong render làm key thay đổi theo lượt.

### Q: Render và commit khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Render tính UI, commit áp dụng kết quả được chọn. Có lúc hàm con chạy lại nhưng JSX cuối vẫn cho cùng nội dung DOM. Khi cần biết người dùng đã thấy gì, tôi kiểm commit và timeline của trình duyệt.

**Sâu:** DOM mutation thuộc commit, còn browser paint theo lịch trình duyệt. Render concurrent có thể bị bỏ trước commit. **Bẫy follow-up.** `useLayoutEffect` chạy sau khi DOM liên quan được cập nhật và trước repaint, nên có thể đo layout ở đó nhưng công việc nặng sẽ trì hoãn paint.

### Q: Component con render lại khi nào?
> type: practical | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Bình thường khi cha render và trả lại component con, React tiếp tục render con dù props bằng cũ. Con cũng có thể có update do state riêng hoặc Context nó đọc. Tôi sẽ xem nguồn update trước khi thêm `memo`.

**Sâu:** Truyền JSX qua `children` có thể để wrapper cập nhật phần riêng trong khi vẫn nhận cùng element từ bên ngoài. `memo` là một ranh giới khác, xem bài 2.5. **Bẫy follow-up.** Memo hóa một parent không chặn state update của descendant. React vẫn có thể đi vào nhánh có công việc.

### Q: Hai setter trong Promise có tạo hai commit trên React 18 không?
> type: follow-up | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Với `createRoot`, hai setter thông thường trong cùng callback Promise được batch. Nếu đang so với app 18 còn dùng `ReactDOM.render`, root legacy giữ hành vi cũ. Sang React 19 thì API đó bị bỏ.

**Sâu:** Thử với hai state độc lập, log cặp giá trị đã commit bằng layout effect như ví dụ 3. **Bẫy follow-up.** Batching không biến setter thành phép gán cho biến đang nằm trong closure. Hai lần `setCount(count + 1)` vẫn enqueue cùng giá trị nếu đọc cùng snapshot.

### Q: Vì sao input mất focus khi chỉ sửa một ký tự?
> type: production | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Tôi sẽ kiểm tra input có bị remount không, nhất là khi `key` dùng chính nội dung đang nhập. Nếu mỗi ký tự đổi key, React tháo input cũ rồi tạo input mới, nên focus có thể mất.

**Sâu:** Lưu DOM node cũ trong DevTools rồi so identity với node sau khi nhập. Kiểm tra thêm component type có được định nghĩa lại bên trong parent hay không. **Bẫy follow-up.** Nội dung input controlled vẫn có thể đúng ngay sau remount vì đến từ state của cha. Kiểm tra focus và node identity để thấy lỗi.

### Q: Nếu React có thể bỏ một lượt render, gửi analytics ở đâu?
> type: production | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Nếu sự kiện có nghĩa là người dùng đã bấm, tôi gửi từ handler. Nếu nó có nghĩa là phần UI đã được gắn hoặc một điều kiện hiển thị đã đạt, tôi dùng cơ chế quan sát đúng điều kiện rồi xử lý gửi trùng.

**Sâu:** Đẩy event từ thân render có thể gửi cả khi UI của lượt đó không được commit. Effect gắn với công việc đã commit, và kiểm tra development có thể chạy lại setup. **Bẫy follow-up.** Component commit chưa chứng minh nó đã xuất hiện trong viewport. Khi metric là impression, cần đo điều kiện hiển thị thực tế.

### Q: Vì sao bọc phép lọc nặng trong startTransition mà input vẫn lag?
> type: follow-up | difficulty: senior | priority: P1 | skills: react | project: -

**Ngắn:** Tôi sẽ xem phép lọc chạy ở đâu. Callback truyền cho `startTransition` chạy ngay. Nếu tôi lọc một mảng lớn đồng bộ trong callback đó rồi mới gọi setter, việc đánh dấu transition chưa giúp giảm thời gian chặn input.

**Sâu:** Transition thay cách React ưu tiên update được đánh dấu. Với phép tính độc lập đang chặn lâu, cân nhắc giảm khối lượng, chia việc, hoặc chuyển dữ liệu tính được qua worker nếu chi phí trao đổi phù hợp. **Bẫy follow-up.** State điều khiển trực tiếp text input cần cập nhật gấp. Transition có thể mang update của danh sách kết quả đi riêng. [React, startTransition](https://react.dev/reference/react/startTransition)

## cases

### Case: Ghi chú đi theo vị trí sau khi đảo danh sách
> group: state | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Mỗi dòng có draft ghi chú riêng và bảng cho phép đảo thứ tự hai dòng.

#### Symptom
Nhập `kiểm lại` vào dòng A rồi đảo danh sách. Dòng B hiện nội dung vừa nhập.

#### Root Cause
`key={index}` để React ghép `Row` theo slot. Dòng B chuyển vào slot `0`, dùng lại state của `Row` từng hiển thị A.

#### Reproduction
Dán từng bản vào `App.jsx` theo thiết lập ở phần code. Gõ vào input A, bấm **Đảo** rồi so giá trị hai input.

#### Debugging
Xem ID và state của từng `Row` trước và sau khi đảo. Ở bản lỗi, instance có draft vẫn ở slot đầu trong khi prop `id` đổi.

#### Tools
React DevTools Components, ô nhập có label A hoặc B và React DOM 18/19.

#### Solution
Dùng `id` cố định làm key để danh tính của `Row` đi theo bản ghi trong cùng danh sách.

#### Code Before
```jsx
import { useState } from "react";

function Row({ id }) {
  const [draft, setDraft] = useState("");
  return <label>{id}<input value={draft} onChange={e => setDraft(e.target.value)} /></label>;
}

export default function App() {
  const [ids, setIds] = useState(["A", "B"]);
  return <>
    <button onClick={() => setIds(ids.toReversed())}>Đảo</button>
    {ids.map((id, index) => <Row key={index} id={id} />)}
  </>;
}
```

#### Code After
```jsx
import { useState } from "react";

function Row({ id }) {
  const [draft, setDraft] = useState("");
  return <label>{id}<input value={draft} onChange={e => setDraft(e.target.value)} /></label>;
}

export default function App() {
  const [ids, setIds] = useState(["A", "B"]);
  return <>
    <button onClick={() => setIds(ids.toReversed())}>Đảo</button>
    {ids.map(id => <Row key={id} id={id} />)}
  </>;
}
```

#### Trade-off
ID cần duy nhất trong nhóm sibling. Nếu cùng bản ghi xuất hiện hai lần dưới một parent, key cần thêm danh tính của vị trí nghiệp vụ, chẳng hạn ID mục của từng nhóm kết quả.

#### Prevention
Test điền giá trị rồi reorder. Truy vấn input theo nhãn của bản ghi để phát hiện state bám vị trí.

#### Interview Answer
Tôi sẽ gõ vào A rồi đổi thứ tự và xem draft đi theo ID hay slot. Trường hợp này React thấy key `0` ở chỗ cũ nên giữ state của slot đó. Dùng ID ổn định cho từng `Row` thì draft theo đúng bản ghi.

### Case: Bản nháp của yêu cầu A xuất hiện khi mở yêu cầu B
> group: state | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Hai yêu cầu dùng chung editor. Quy trình yêu cầu xóa draft cục bộ khi chuyển sang yêu cầu khác.

#### Symptom
Tiêu đề chuyển từ A sang B, nhưng giá trị input vẫn chứa draft của A.

#### Root Cause
Cùng `Editor` ở cùng vị trí giữ state. Prop `id` đổi nhưng `useState` chỉ dùng giá trị đầu khi khởi tạo instance.

#### Reproduction
Gõ chữ cạnh A rồi bấm **Mở B**. Bản lỗi giữ chữ cũ, bản sửa cho input trống.

#### Debugging
Kiểm tra prop `id` và hook state của `Editor`. Phân biệt việc instance được tái sử dụng với việc ứng dụng nạp dữ liệu từ server.

#### Tools
React DevTools Components và hai bản ghi giả lập A, B.

#### Solution
Đặt `key={id}` đúng trên ranh giới editor để mỗi lần đổi bản ghi bắt đầu phiên chỉnh sửa mới.

#### Code Before
```jsx
import { useState } from "react";

function Editor({ id }) {
  const [draft, setDraft] = useState("");
  return <label>{id}<input value={draft} onChange={e => setDraft(e.target.value)} /></label>;
}

export default function App() {
  const [id, setId] = useState("A");
  return <><button onClick={() => setId("B")}>Mở B</button><Editor id={id} /></>;
}
```

#### Code After
```jsx
import { useState } from "react";

function Editor({ id }) {
  const [draft, setDraft] = useState("");
  return <label>{id}<input value={draft} onChange={e => setDraft(e.target.value)} /></label>;
}

export default function App() {
  const [id, setId] = useState("A");
  return <><button onClick={() => setId("B")}>Mở B</button><Editor key={id} id={id} /></>;
}
```

#### Trade-off
Remount cũng reset focus và những state con khác. Chọn ranh giới thấp nhất đúng với vòng đời của phiên chỉnh sửa.

#### Prevention
Test đổi bản ghi khi draft đang có dữ liệu. Nếu đặc tả đổi sang giữ draft, test thêm vòng A → B → A với draft lưu theo ID.

#### Interview Answer
Tôi sẽ kiểm nghiệp vụ xem có cần giữ nháp theo yêu cầu không. Ở đây chuyển bản ghi phải bắt đầu lại, nên tôi dùng ID làm key ngay trên editor. Tiêu đề và draft lúc đó cùng thuộc phiên của B.

### Case: Tiêu đề bảng tăng dần số dòng dù bộ lọc không đổi
> group: rendering | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Bảng thêm một hàng tổng hợp vào danh sách nguồn trước khi tính số dòng hiển thị.

#### Symptom
Ban đầu có hai dòng. Bấm nút vẽ lại vài lần, con số tăng dù dữ liệu đầu vào giữ nguyên.

#### Root Cause
`Report` gọi `push` trên mảng nhận từ bên ngoài. Lần render tiếp theo đọc mảng đã bị sửa và thêm tiếp một hàng.

#### Reproduction
Mở bản lỗi và bấm **Đổi giao diện** hai lần. Trong cấu hình chung, thấy lần lượt `2`, `3`, `4` dòng. Bản sửa luôn hiện `2`.

#### Debugging
Dừng trước phép `push`, quan sát chiều dài mảng đã tăng sau lần render trước. Thử đóng băng fixture khi viết test để lỗi lộ ngay tại dòng ghi.

#### Tools
Breakpoint ở `Report` và phép so sánh mảng đầu vào trước và sau tương tác.

#### Solution
Tạo mảng kết quả cục bộ trong render để việc bổ sung dòng tổng không thay đổi đầu vào.

#### Code Before
```jsx
import { useState } from "react";

const rows = ["A"];

function Report({ rows }) {
  const shown = rows;
  shown.push("Tổng");
  return <p>{shown.length} dòng</p>;
}

export default function App() {
  const [dark, setDark] = useState(false);
  return <section style={{ background: dark ? "#ccc" : "white" }}>
    <button onClick={() => setDark(!dark)}>Đổi giao diện</button>
    <Report rows={rows} />
  </section>;
}
```

#### Code After
```jsx
import { useState } from "react";

const rows = ["A"];

function Report({ rows }) {
  const shown = [...rows];
  shown.push("Tổng");
  return <p>{shown.length} dòng</p>;
}

export default function App() {
  const [dark, setDark] = useState(false);
  return <section style={{ background: dark ? "#ccc" : "white" }}>
    <button onClick={() => setDark(!dark)}>Đổi giao diện</button>
    <Report rows={rows} />
  </section>;
}
```

#### Trade-off
Sao chép mảng tốn chi phí tỷ lệ với số dòng. Nếu UI chỉ cần số lượng, tính `rows.length + 1` là đủ. Khi cần hiển thị các dòng thật, chọn mức sao chép theo dữ liệu cần sửa.

#### Prevention
Kiểm tra một lần render lại do state không liên quan. Kỳ vọng output ổn định và chiều dài nguồn giữ nguyên.

#### Interview Answer
Tôi sẽ kiểm tra đầu vào của lần render thứ hai. Nếu nó đã dài hơn dù chưa có update dữ liệu, tôi tìm chỗ mutate trong render. Ở đây `shown` trỏ cùng mảng với `rows`. Tạo mảng cục bộ thì chạy lại bao nhiêu lần cũng cho cùng kết quả.

### Case: Adapter đo bảng trước khi dòng mới được commit
> group: rendering | tech: react | priority: P1 | project: -

#### Scenario
Case minh họa: Một adapter bên ngoài yêu cầu đọc số dòng DOM ngay trong callback mà nó giao cho ứng dụng.

#### Symptom
Lần bấm đầu báo `1`, dù người dùng thấy hai dòng sau khi callback kết thúc.

#### Root Cause
Handler đặt state rồi đọc DOM ngay trên cùng call stack. React chưa áp dụng update vào DOM ở thời điểm đo.

#### Reproduction
Tải mới rồi bấm **Thêm và đo** một lần. So số trong console với số `<li>` hiển thị. Bản sửa báo `2` ngay trong callback.

#### Debugging
Đặt breakpoint ngay ở phép đọc và xem `list.current.children.length`. Tiếp tục chạy tới cuối sự kiện để kiểm tra DOM đã đổi khi nào.

#### Tools
Browser DevTools, breakpoint ở handler và ref trỏ đến `ul`.

#### Solution
Dùng `flushSync` quanh đúng setter cần đồng bộ vì ở ví dụ này adapter cần kết quả ngay. Nếu adapter cho phép đo sau callback, đo trong layout effect phù hợp hơn.

#### Code Before
```jsx
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

export default function App() {
  const [rows, setRows] = useState([1]);
  const list = useRef(null);

  function addAndMeasure() {
    setRows(current => [...current, current.length + 1]);
    console.log("rows in DOM", list.current.children.length);
  }

  return <>
    <button onClick={addAndMeasure}>Thêm và đo</button>
    <ul ref={list}>{rows.map(id => <li key={id}>{id}</li>)}</ul>
  </>;
}
```

#### Code After
```jsx
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

export default function App() {
  const [rows, setRows] = useState([1]);
  const list = useRef(null);

  function addAndMeasure() {
    flushSync(() => setRows(current => [...current, current.length + 1]));
    console.log("rows in DOM", list.current.children.length);
  }

  return <>
    <button onClick={addAndMeasure}>Thêm và đo</button>
    <ul ref={list}>{rows.map(id => <li key={id}>{id}</li>)}</ul>
  </>;
}
```

#### Trade-off
Đồng bộ commit có thể flush update đang chờ ngoài callback và làm chậm sự kiện. DOM mới sẵn cho phép đo khi `flushSync` trả về, còn paint vẫn do browser lên lịch.

#### Prevention
Trong test adapter, assert số dòng đọc được ngay trong callback. Test lại sau khi thêm liên tiếp để phát hiện phép đo chậm một lượt.

#### Interview Answer
Tôi sẽ thử đo ngay sau setter và kiểm thời điểm DOM đổi. Nếu thư viện buộc DOM sẵn trong callback, tôi dùng `flushSync` cho update đó. Nếu thư viện có thể đợi, tôi đo sau commit để giữ cơ chế gom update bình thường.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| React | Technical Skills + Experience | PIM | Xây màn hình React cấu hình schema trích xuất web và thử trích xuất từ PDF, web. | Có minh chứng dự án | Trình bày màn hình theo dữ kiện CV. Đối chiếu Fiber, commit và key là kiến thức bổ trợ phỏng vấn. |

## english

### EN: What does a React element describe?

**VI:** Một React element mô tả điều gì?

**Answer:** It describes what React should show. It includes a type and props for that part of the UI.

**Answer VI:** Nó mô tả điều React cần hiển thị. Nó có type và props cho phần đó của UI.

**Vocabulary:** describe /dɪˈskraɪb/ mô tả; include /ɪnˈklud/ bao gồm

**Grammar:** `What React should show` là cụm đóng vai trò tân ngữ của `describes`.

### EN: When does React apply DOM changes?

**VI:** Khi nào React áp dụng thay đổi DOM?

**Answer:** React applies DOM changes during the commit. The browser can paint the updated UI later.

**Answer VI:** React áp dụng thay đổi DOM trong commit. Trình duyệt có thể vẽ giao diện mới sau đó.

**Vocabulary:** apply /əˈplaɪ/ áp dụng; paint /peɪnt/ vẽ

**Grammar:** `During + danh từ` chỉ giai đoạn xảy ra hành động.

### EN: How can a row keep its draft after sorting?

**VI:** Làm sao để một dòng giữ draft sau khi sắp xếp?

**Answer:** I give each row a stable key from its record ID. When the rows move, React can match each row to the right state.

**Answer VI:** Tôi cấp cho mỗi dòng một key ổn định từ ID bản ghi. Khi các dòng đổi vị trí, React có thể ghép từng dòng với state tương ứng.

**Vocabulary:** stable /ˈsteɪbəl/ ổn định; match /mætʃ/ ghép tương ứng

**Grammar:** `When` mở mệnh đề chỉ lúc xảy ra hành động chính.

### EN: Why can a child run again with the same props?

**VI:** Vì sao hàm component con có thể chạy lại với cùng props?

**Answer:** The parent rendered again and returned the child. By default, React also renders that child.

**Answer VI:** Cha render lại và trả component con. Mặc định, React cũng render component con đó.

**Vocabulary:** parent /ˈpɛrənt/ component cha; default /dɪˈfɔlt/ mặc định

**Grammar:** `Rendered` và `returned` nối bằng `and` vì cùng chủ ngữ.

### EN: What can happen to unfinished transition work?

**VI:** Công việc transition chưa xong có thể gặp chuyện gì?

**Answer:** React can pause the work when a more urgent update arrives. It can also restart the render before it commits the result.

**Answer VI:** React có thể tạm ngừng khi một update gấp hơn đến. Nó cũng có thể bắt đầu lại render trước khi commit kết quả.

**Vocabulary:** urgent /ˈɝdʒənt/ gấp; restart /riˈstɑrt/ bắt đầu lại

**Grammar:** `More + tính từ` dùng để so sánh, như `more urgent`.

### EN: Why is the new row missing during a synchronous DOM read?

**VI:** Vì sao dòng mới chưa xuất hiện khi đọc DOM đồng bộ?

**Answer:** The setter queued an update. The handler read the list before React committed the new row.

**Answer VI:** Setter đã đưa update vào queue. Handler đọc danh sách trước khi React commit dòng mới.

**Vocabulary:** queue /kju/ đưa vào hàng đợi; synchronous /ˈsɪŋkrənəs/ đồng bộ

**Grammar:** `Before` nối mệnh đề mô tả hành động xảy ra sau lần đọc.

## quick-review

### Key concepts

- Element mô tả UI, Fiber quản lý công việc, DOM là cây host. JSX và số node DOM không nhất thiết ứng với nhau từng phần tử.
- Render tính và đối chiếu UI. Commit áp dụng kết quả được chọn. Browser paint theo lịch riêng.

### Mechanisms

- Khi lần theo state của một dòng, ghi parent, key hoặc vị trí, và type trước/sau. Key ổn định giúp đối chiếu đúng dòng khi reorder trong cùng parent.
- React DOM 18/19 với `createRoot` tự batch nhiều update thông thường trong cùng callback. Lần gọi component và lần commit cần hai phép quan sát khác nhau.

### Common mistakes

- Nói prop phải đổi thì con mới chạy, hoặc log render đồng nghĩa với thay DOM.
- Dùng index cho list chỉnh sửa được, hoặc đặt key theo dữ liệu người dùng đang gõ.
- Gọi side effect trong render rồi xem số lượt gọi là số lần UI xuất hiện.

### Production solutions

- Khi state đi nhầm dòng, tái hiện bằng reorder có draft và kiểm key trước khi sửa setter.
- Khi adapter đọc DOM cũ, kiểm ranh giới commit. Chỉ flush đồng bộ cho hợp đồng cần DOM sẵn ngay.
- Khi tương tác chậm, tách thời gian tính React với layout và paint trước khi chọn hướng sửa.

### Interview keywords

- Element identity, Fiber, work-in-progress, `alternate`, lanes, reconciliation, commit, automatic batching, `flushSync`.

### Câu hỏi đào sâu

- Một panel được chuyển từ parent trái sang parent phải với cùng key. State cục bộ sẽ thuộc instance nào, và bạn cần đặt draft ở đâu để giữ qua thao tác đó?
- Nút đã đổi class sau commit nhưng trace có layout chậm. Bạn sẽ mở đúng vùng nào trong timeline để phân biệt phần React tính UI và phần trình duyệt vẽ?
