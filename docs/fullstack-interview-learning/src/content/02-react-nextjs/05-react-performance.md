Khi một thao tác bị chậm, bạn sẽ đo gì để biết phần nào đáng tối ưu? Bài này nối dữ liệu từ Profiler với ba cơ chế `React.memo`, `useMemo` và `useCallback`. Các bài tập phân biệt chi phí gọi component, tính dữ liệu, so sánh và cập nhật DOM để bạn giải thích được bản sửa cải thiện bước nào.

## objectives

- Dùng hai bản ghi của cùng thao tác để xác định subtree hoặc phép tính tốn thời gian.
- Dự đoán tác động của một prop có reference mới lên component có `memo`.
- Chọn đúng giữa cache kết quả bằng `useMemo` và cache hàm trả về bằng `useCallback`.
- Tìm được comparator làm UI giữ event handler cũ và sửa theo hợp đồng hành vi.
- Giải thích giới hạn của memoization khi input thật sự đổi hoặc chi phí nằm ở layout và paint.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| profiling | /ˈproʊfaɪlɪŋ/ | đo chi phí thực thi | Ghi lại công việc trong một lần tương tác để tìm nơi tốn thời gian |
| memoization | /ˌmɛməˈzeɪʃən/ | tái sử dụng kết quả đã tính | Giữ kết quả theo đầu vào để bỏ qua công việc trên lần cập nhật sau |
| bailout | /ˈbeɪlˌaʊt/ | bỏ qua một phần công việc | React có thể tái sử dụng kết quả khi điều kiện cập nhật cho phép |
| shallow comparison | /ˈʃæloʊ kəmˈpærəsən/ | so sánh nông | So từng prop trực tiếp, qua reference với object và function |
| referential equality | /ˌrɛfəˈrɛnʃəl iˈkwɑləti/ | bằng nhau về tham chiếu | Hai giá trị object chỉ bằng nhau khi trỏ cùng một object |
| comparator | /kəmˈpærətɚ/ | hàm so sánh | Hàm xác định props cũ và mới có cho cùng đầu ra và hành vi hay không |
| cache hit | /kæʃ hɪt/ | dùng được cache | Có thể tái sử dụng giá trị đã giữ cho các dependency hiện tại |
| render duration | /ˈrɛndɚ duˈreɪʃən/ | thời gian render | Thời gian dành cho công việc render của phần cây đang đo |
| commit | /kəˈmɪt/ | áp dụng kết quả | Mốc React áp dụng kết quả render được chọn cho giao diện |
| layout | /ˈleɪˌaʊt/ | tính bố cục | Browser tính kích thước và vị trí của phần tử |
| virtualization | /ˌvɝtʃuələˈzeɪʃən/ | ảo hóa danh sách | Chỉ dựng cửa sổ dòng đang cần cùng vùng đệm thích hợp |

## fundamentals

### WHAT: Đo công việc trước khi chọn cách bỏ qua

Một tương tác có thể bị chậm ở JavaScript tính dữ liệu, React render, DOM commit hoặc browser layout và paint. Component con thông thường chạy lại khi React render cha và đi xuống để render các con. Props giống nhau vẫn có thể dẫn tới lần gọi đó. `React.memo` cho React cơ hội bỏ qua công việc do render từ cha nếu props được xem là bằng nhau. State cục bộ và Context đã đổi vẫn có đường cập nhật riêng. Xem bài 2.1 về render và commit, bài 2.4 về Context và selector. [React, memo](https://react.dev/reference/react/memo)

### WHY: Bớt một render chỉ có ý nghĩa nếu bớt công việc đáng kể

Một badge render nhiều lần có thể rẻ hơn một phép nhóm hoặc sắp xếp dữ liệu chạy một lần. Bọc `memo` có chi phí so props. Giữ cache có chi phí bộ nhớ, so dependency và bảo trì những ràng buộc về identity. Bắt đầu với một thao tác và bộ dữ liệu cố định. Xem subtree nào tham gia commit rồi đối chiếu Performance trace để biết người dùng đang chờ JavaScript, layout, paint hay phản hồi API. Cách đo chỉ số trải nghiệm toàn trang xem bài 7.2.

### HOW: Chọn ranh giới để tái sử dụng

`memo(Component)` so từng prop bằng `Object.is` theo mặc định. Một prop mới, chẳng hạn `{ density: "compact" }`, làm kết quả so đổi dù nội dung giống nhau. Nếu component chỉ cần một field primitive, truyền field đó. Nếu phép tính thực sự tốn thời gian hoặc cần giữ reference của kết quả cho một consumer, dùng `useMemo(calculate, deps)`. Nếu điểm sử dụng cần identity của hàm, dùng `useCallback(fn, deps)`. React vẫn nhận biểu thức hàm được tạo trong lượt render, rồi có thể trả lại hàm lưu từ trước. [React, useMemo](https://react.dev/reference/react/useMemo), [React, useCallback](https://react.dev/reference/react/useCallback)

### Khi nào dùng, khi nào không

- Giữ state cục bộ nếu chỉ một vùng dùng nó. Khi gõ nháp mà cả màn hình nặng chạy lại, đưa draft xuống vùng nhập trước khi thêm hàng loạt lớp cache.
- Memo hóa phép tính thuần có đầu vào ổn định trong nhiều lần cập nhật. Với phép tính nhỏ hoặc input thay đổi ở mọi lượt, lợi ích có thể thấp.
- Nếu thao tác chậm vì phải dựng quá nhiều node DOM, dùng phân trang hoặc virtualization để giảm lượng DOM. Nếu thời gian nằm ở request, xem Network và chiến lược fetch. Dynamic import và bundle xem bài 7.3.

### Hiểu lầm thường gặp

- `useMemo` là gợi ý tối ưu, có thể mất cache khi React bỏ kết quả, ví dụ component suspend lúc mount đầu. Nếu ứng dụng cần một giá trị bền để đúng nghiệp vụ, mô hình giá trị bằng state hoặc ref tùy cách dùng.
- `useCallback` không tự làm component con bỏ qua render. Cần một nơi tận dụng identity, chẳng hạn `memo` hoặc dependency của Hook khác. Mọi giá trị reactive đọc bởi callback vẫn phải được khai báo.
- React Compiler là bước build tùy chọn. React 19 không tự bật Compiler khi nâng thư viện runtime. Nếu dự án đã bật Compiler, kiểm phiên bản, cấu hình và đo lại trước khi thêm hoặc bỏ memo thủ công. [React Compiler, Installation](https://react.dev/learn/react-compiler/installation), [React Compiler v1.0](https://react.dev/blog/2025/10/07/react-compiler-1)

## internals

Theo lần thay trạng thái của một thanh công cụ. Giả sử nó và bảng có cha chung, `memo` bọc bảng, Compiler tắt, và bảng nhận `rows`, `density`, `onOpen`.

| Bước | Cơ chế | Cần kiểm gì |
|---|---|---|
| 1. Cha được render | Lượt mới chạy thân cha và tính props của bảng | State nào kích hoạt, nằm ở component nào |
| 2. Hook trong cha chạy | `useMemo` và `useCallback` so các dependency bằng `Object.is` | Dependency nào đổi, phép tính hoặc identity nào được tái sử dụng |
| 3. React xét bảng | `memo` so props cũ và mới. Cập nhật state hoặc Context có thể cần render riêng | Xem cả object, function và JSX truyền qua `children` |
| 4. Bảng chạy hoặc được bỏ qua | Khi cần, React gọi bảng và xử lý các kết quả render | Còn phép tính đắt hoặc subtree lớn không |
| 5. Commit và browser | React áp dụng thay đổi cần thiết, rồi browser xử lý bố cục và hiển thị theo lịch của nó | Có thay đổi DOM thật, layout hay paint đắt không |

Với comparator tùy chỉnh `arePropsEqual(prev, next)`, trả `true` khi props mới sẽ cho cùng đầu ra và hành vi. So cả callback. Một handler có thể giữ snapshot của dữ liệu cha và vẫn bị dùng sau khi cha đã render handler mới. Nếu comparator đi qua danh sách lớn, đo thời gian của phép so với thời gian render phần cây nó định bỏ qua. [React, Specifying a custom comparison function](https://react.dev/reference/react/memo#specifying-a-custom-comparison-function)

`<Profiler>` gọi `onRender` khi phần cây được đo commit cập nhật. `actualDuration` đo công việc render cho update vừa commit. `baseDuration` là ước lượng chi phí render toàn subtree khi không có tối ưu, dựa trên thời gian render gần nhất của các component. Dùng chúng để so phạm vi công việc, rồi xem Performance trace cho tổng độ trễ tương tác. Profiler có overhead và callback profiling bị tắt theo mặc định trong production build thường. Muốn lấy số ở production dùng build hỗ trợ profiling. [React, Profiler](https://react.dev/reference/react/Profiler)

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ `useMemo` như một ô giữ lần tính gần nhất của Hook theo dependency và `memo` như cửa so props do cha truyền. React có thể bỏ hoặc làm lại công việc render trước commit. Fiber và cách một nhánh được đánh dấu ưu tiên là chi tiết implementation, xem bài 2.1. React 19 còn tái sử dụng kết quả `useMemo` và `useCallback` của lần render đầu trong lần render kiểm tra thứ hai của Strict Mode. Việc tính toán phải thuần vì React vẫn có thể gọi kiểm tra thêm trong development. Đừng dựa vào số lần log để suy ra số commit. [React 19, Strict Mode Changes](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#strict-mode-changes), [React, useMemo](https://react.dev/reference/react/useMemo)

## workflow

```flow
title: Đo một thao tác chậm rồi kiểm chứng bản sửa
Chọn một thao tác | Giữ nguyên dữ liệu và thao tác, ví dụ gõ một ký tự trong ô nháp.
Ghi baseline | Dùng React Profiler xem commit và Performance trace xem luồng chính.
Khoanh vùng | Xác định subtree, phép tính, layout hoặc công việc khác chiếm thời gian.
Thay đúng đầu vào | Thu hẹp vùng state hoặc ổn định đúng prop khiến công việc lặp.
Đo lại | Lặp cùng thao tác, so thời gian và thử update mà UI phải phản ánh.
```

Đọc từ trên xuống. Bước cuối cần kiểm cả thao tác không liên quan lẫn thao tác liên quan để phát hiện bản sửa vô tình giữ UI cũ. Trong **React.memo + useMemo + useCallback Lab**, giữ `React.memo(Child)` và bấm **Đổi unrelatedNote**. Bật riêng `useMemo(config, [count])`, bấm hai lần rồi xem callback vẫn khác. Bật thêm `useCallback(onAction, [])`, bấm hai lần để quan sát cả ba prop có thể bằng nhau. Sau đó bấm **Tăng count** để thấy count và config đổi. Simulator mô phỏng identity, callback trong đó đọc biến `count` mutable của simulator. Với React thật, đừng dùng dependency rỗng nếu callback đọc snapshot `count` và cần theo dõi nó.

## code

### Ví dụ 1: So từng prop trong một lượt render từ cha

Mô hình JS thuần cho các bộ props có cùng tên, cùng số lượng trường. So giá trị từng prop bằng `Object.is`.

```js run
const config = { density: "compact" };
const onOpen = () => "open";
const before = { count: 3, config, onOpen };
const candidates = [
  { count: 3, config: { density: "compact" }, onOpen },
  { count: 3, config, onOpen: () => "open" },
  { count: 3, config, onOpen },
  { count: 4, config, onOpen },
];

for (const props of candidates) {
  const changed = Object.keys(before).filter(key => !Object.is(before[key], props[key]));
  console.log(changed.join(",") || "same");
}
```
```output
config
onOpen
same
count
```

Object mới và function mới đổi identity dù nội dung nhìn giống nhau. Bộ thứ ba có thể qua ranh giới memo. Bộ thứ tư phải phản ánh count mới. Với comparator thực, cần tính đến cả trường bị thêm hoặc bỏ.

**Lỗi thường gặp** Dùng `JSON.stringify` để kết luận props bằng nhau. Nó bỏ qua function trong object và có thể không thể hiện hành vi của callback.

**Ứng dụng production** Khi Profile cho thấy một bảng chạy lại sau khi đổi một cờ không liên quan, kiểm tra từng prop trước khi đề xuất cache mọi thứ.

### Ví dụ 2: Giữ kết quả lọc trong lúc mở hướng dẫn

Chạy component mặc định trong app React 18/19 dùng JSX, không bật Compiler. Mở hướng dẫn rồi đổi bộ lọc. Tắt Strict Mode nếu đang đếm log trong dev.

```jsx
import { useMemo, useState } from "react";

const orders = [{ code: "A-1" }, { code: "B-2" }, { code: "A-3" }];

function findCodes(rows, prefix) {
  console.log("calculate");
  return rows.filter(row => row.code.startsWith(prefix)).map(row => row.code);
}

export default function OrderSearch() {
  const [prefix, setPrefix] = useState("A");
  const [help, setHelp] = useState(false);
  const codes = useMemo(() => findCodes(orders, prefix), [prefix]);
  return <>
    <input aria-label="Prefix" value={prefix} onChange={e => setPrefix(e.target.value)} />
    <button onClick={() => setHelp(v => !v)}>Hướng dẫn</button>
    {help && <p>Nhập tiền tố mã đơn.</p>}
    <output>{codes.join(", ")}</output>
  </>;
}
```

Ban đầu thấy `A-1, A-3`. Mở trợ giúp giữ prefix và có thể tái sử dụng kết quả, nên log thường không thêm. Thay `A` bằng `B` trong ô Prefix làm phép lọc chạy lại rồi hiện `B-2`. Dữ liệu mẫu nhỏ để theo dõi, không dùng để kết luận hiệu năng.

**Lỗi thường gặp** Nếu chuyển `orders` thành prop reactive thì phải đưa vào dependency. Đổi dữ liệu có thể yêu cầu kết quả khác dù prefix giữ nguyên.

**Ứng dụng production** Đo với lượng dữ liệu đại diện. Nếu phần chậm chỉ xảy ra khi đổi prefix và mỗi lần đều tính mới, cân nhắc đổi thuật toán hoặc nơi thực hiện truy vấn.

### Ví dụ 3: Cache một hàm thêm mã cho component con

Trong app JSX như ví dụ 2, đổi trạng thái gợi ý rồi bấm Add. `AddButton` là nơi hưởng lợi từ identity ổn định của prop `onAdd`.

```jsx
import { memo, useCallback, useState } from "react";

const AddButton = memo(function AddButton({ onAdd }) {
  console.log("button render");
  return <button onClick={() => onAdd("X")}>Add X</button>;
});

export default function SelectionToolbar() {
  const [ids, setIds] = useState([]);
  const [hint, setHint] = useState(false);
  const add = useCallback(id => {
    setIds(previous => [...previous, id]);
  }, []);

  return <>
    <button onClick={() => setHint(v => !v)}>Đổi gợi ý</button>
    {hint && <p>Mỗi lần bấm thêm một mã.</p>}
    <AddButton onAdd={add} />
    <output>{ids.join(",")}</output>
  </>;
}
```

Đổi gợi ý làm cha chạy lại. `add` có thể giữ identity vì chỉ đọc setter ổn định, còn danh sách trước do React đưa vào updater. Bấm Add hai lần vẫn hiện `X,X`. Hàm inline bên trong nút chỉ được tạo khi chính nút render.

**Lỗi thường gặp** Viết `setIds([...ids, id])` nhưng để dependency rỗng. Handler khi đó đọc snapshot cũ, xem bài 2.2.

**Ứng dụng production** Khi prop callback chỉ cộng dồn state, updater giúp ổn định identity mà vẫn giữ đúng nghĩa của thao tác. Nút nhẹ này là ví dụ cơ chế. Với UI thật, đo trước khi bọc memo.

### Ví dụ 4: Đo phạm vi render bằng Profiler

Mount component trong app JSX ở dev để xem trường đo. Bấm «Tăng» vài lần. Muốn so thời gian, chạy lại bằng build profiling phù hợp với cùng dữ liệu và cấu hình.

```jsx
import { Profiler, useState } from "react";

function report(id, phase, actualDuration, baseDuration) {
  console.log({ id, phase, actualDuration, baseDuration });
}

function Summary({ total }) {
  return <output>{total}</output>;
}

export default function Meter() {
  const [total, setTotal] = useState(0);
  return <>
    <button onClick={() => setTotal(n => n + 1)}>Tăng</button>
    <Profiler id="summary" onRender={report}>
      <Summary total={total} />
    </Profiler>
  </>;
}
```

Log có ID `summary`, phase `mount` rồi các phase `update` và thời gian tính bằng mili giây. Profiler chỉ bao phần Summary. Số đo thay đổi theo máy, build và dữ liệu.

**Lỗi thường gặp** Cộng thời gian từ hai Profiler lồng nhau như thể hai vùng độc lập. Phần con có thể đã được tính trong số của vùng cha.

**Ứng dụng production** Bao một subtree nghi ngờ và theo đúng thao tác khi lấy trace. Kiểm thêm chi phí layout và paint trong Performance panel.

## comparison

| Cách làm | Phần có thể bỏ qua | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|---|
| Đưa state về vùng dùng | Render lan từ nơi sở hữu state trước đó | Ít phụ thuộc vào cache | Có thể phải xác định lại giao diện dữ liệu giữa các vùng | Draft hoặc hover chỉ thuộc một nhánh |
| `React.memo` | Render con liên quan đến lượt render của cha | Giữ được phần cây tương đối đắt khi props ổn định | Chi phí so props, state và Context có đường cập nhật riêng | Nhiều update từ cha không tác động bảng |
| `useMemo` | Tính lại giá trị trong một render mới | Có thể giữ cả kết quả tính và identity | Tốn cache, mất lợi ích khi dependency đổi liên tục | Lọc, nhóm hoặc giữ derived prop cần ổn định |
| `useCallback` | Đổi identity của hàm được trả về từ Hook khi deps giữ nguyên | Hữu ích cho memoized child hoặc dependency | Chữ ký dependency phải đúng, không bỏ chi phí chạy thân callback lúc gọi | Consumer cần callback ổn định |
| Phân trang hoặc virtualization | Dựng những dòng không có mặt trong trang hoặc viewport | Giảm công việc với danh sách lớn ngay cả khi nội dung thật sự đổi | Phải xử lý điều hướng, focus, cuộn và trường hợp chiều cao động | Bottleneck là số node hoặc layout |

## questions

### Q: React.memo là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** Nó bọc component để React có thể bỏ qua lượt render đến từ cha nếu props bằng nhau. Mặc định React so từng prop bằng `Object.is`. Tôi dùng khi phần con đủ tốn thời gian và props giữ ổn định qua nhiều update.

**Sâu:** `memo` tạo một component dùng ở ranh giới render. State riêng đổi hoặc Context consumer đọc value mới có thể khiến chính component đó render. **Bẫy follow-up.** JSX tạo mới rồi truyền vào `children` cũng là prop có identity mới, dù phần markup nhìn giống nhau.

### Q: useMemo là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** `useMemo` cho React tái sử dụng kết quả của một phép tính khi dependency giữ nguyên. Tôi dùng cho phép tính thuần hoặc khi một consumer cần identity ổn định của kết quả. Hiệu quả nằm ở những lần cập nhật có cache hit.

**Sâu:** Dependency có số lượng cố định và được so từng phần tử qua `Object.is`. Cache có thể bị bỏ, ví dụ suspend lúc component mount đầu. **Bẫy follow-up.** Nếu bỏ `useMemo` mà logic sai, kiểm tra cách biểu diễn state hoặc cách Effect quản lý tài nguyên trước.

### Q: useCallback là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** Hook này có thể trả lại callback đã cache khi dependency chưa đổi. Tôi dùng khi có nơi hưởng lợi từ identity của hàm, ví dụ truyền cho con memoized. Lúc gọi callback, phần thân hàm vẫn chạy bình thường.

**Sâu:** JavaScript vẫn đánh giá biểu thức hàm mỗi render. React có thể bỏ hàm vừa nhận và trả hàm từ lần trước. **Bẫy follow-up.** Bỏ prop reactive khỏi deps để callback «ổn định hơn» có thể giữ snapshot cũ và làm hành vi sai.

### Q: useMemo và useCallback khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** `useMemo` cache giá trị do hàm tính trả về. `useCallback` cache chính hàm. Nếu tôi cần danh sách đã lọc, tôi dùng `useMemo`; nếu cần identity của handler truyền xuống dưới, tôi dùng `useCallback`.

**Sâu:** Về ý nghĩa trả về, `useCallback(fn, deps)` tương tự `useMemo(() => fn, deps)`. `useMemo` gọi hàm tính trong render khi cần, nên phép tính phải thuần. **Bẫy follow-up.** `useMemo(fn, deps)` sẽ lấy kết quả của `fn` và có thể gọi nó trong render. Đặt thao tác gửi request vào đó làm sai vòng đời.

### Q: Thêm React.memo rồi mà bảng vẫn chạy lại khi gõ nháp, kiểm gì trước?
> type: practical | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Tôi xem commit của thao tác gõ, rồi so từng prop của bảng. Thường sẽ thấy object hay callback mới được tạo bởi cha. Tôi cũng kiểm state và Context mà bảng đọc vì hai đường đó vẫn có thể kích hoạt cập nhật.

**Sâu:** Thử truyền trường primitive cần thiết hoặc chuyển draft xuống component nhập. Giữ nguyên thao tác lọc thật để kiểm bảng vẫn cập nhật đúng. **Bẫy follow-up.** Render lại không đồng nghĩa DOM đã đổi. Bản ghi Performance giúp phân biệt chi phí tính JSX và chi phí trình duyệt.

### Q: Comparator bỏ qua onClick có thể làm UI sai thế nào?
> type: mechanism | difficulty: senior | priority: P0 | skills: react | project: -

**Ngắn:** Nếu comparator chỉ so nhãn, nút có thể giữ handler của render cũ. Khi bấm, handler đọc giá trị mà cha đã thay đổi từ trước. Tôi kiểm output và cả hành vi của callback trước khi trả `true`.

**Sâu:** Tái hiện bằng cách đổi một prop mà handler capture nhưng nhãn giữ nguyên, rồi bấm nút. Nếu dùng comparator mặc định, function mới làm props khác. **Bẫy follow-up.** Một function ổn định do `useCallback` với dependency thiếu vẫn có thể sai dù comparator đã so đầy đủ.

### Q: actualDuration giảm nhưng thao tác vẫn giật, bạn xem gì?
> type: production | difficulty: senior | priority: P0 | skills: react | project: -

**Ngắn:** Tôi kiểm tra vùng đo có bao đúng phần chậm không, rồi mở Performance trace của cùng thao tác. Có thể render React nhanh hơn nhưng main thread vẫn bận layout, paint hoặc tác vụ JavaScript ở nơi khác.

**Sâu:** So từng phần từ event tới frame được vẽ và xem number of nodes nếu bảng lớn. Một lần commit ít render hơn vẫn có thể thêm nhiều node khiến browser phải tính bố cục. **Bẫy follow-up.** `baseDuration` là ước lượng chi phí render subtree, không đo độ trễ từ click đến frame.

### Q: Input gõ ký tự nào cũng làm dependency đổi, useMemo giúp gì?
> type: practical | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Nếu mỗi ký tự có một query mới thì cache ở Hook thường phải tính lại. Tôi đo xem chậm ở bước lọc hay render danh sách. Nếu lọc chậm, tôi xem cách giảm dữ liệu, đổi thuật toán hoặc đưa truy vấn sang backend.

**Sâu:** Tách state của input khỏi phần hiển thị hoặc dùng `useDeferredValue` nếu UX cho phép hiển thị kết quả chậm một nhịp. Deferred rendering có thể giữ ưu tiên phản hồi nhập liệu, phép tính vẫn tồn tại và một đoạn JS đồng bộ dài vẫn chiếm luồng. **Bẫy follow-up.** Hoãn render không có nghĩa số request giảm. Debounce và cache request có hợp đồng riêng. [React, useDeferredValue](https://react.dev/reference/react/useDeferredValue)

### Q: React 19 có tự memo hóa mọi component không?
> type: follow-up | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Tôi sẽ kiểm build có bật React Compiler không. Compiler là bước tối ưu tùy chọn. Với component được compile, có thể giảm memo thủ công, nhưng tôi vẫn kiểm bằng profile và giữ các dependency đúng.

**Sâu:** Compiler phân tích code và áp dụng memoization ở phần đủ điều kiện. Kiểm cấu hình hoặc xác nhận qua output build và React DevTools. **Bẫy follow-up.** Số log khác khi nâng từ 18 lên 19 trong dev còn có thể do hành vi Strict Mode. Kiểm commit và cấu hình build trước khi quy cho Compiler.

### Q: Khi nào bạn bỏ một comparator so sánh sâu đang có?
> type: production | difficulty: senior | priority: P0 | skills: react | project: -

**Ngắn:** Tôi đo comparator với dữ liệu đại diện và so với chi phí render nó định tránh. Nếu so sâu tốn hơn hoặc thiết kế dữ liệu cho phép giữ reference ổn định, tôi thu hẹp props rồi thử quay về phép so mặc định.

**Sâu:** So sâu có thể là hợp đồng hợp lý với cấu trúc nhỏ, độ sâu biết trước. Nếu kích thước tăng theo dữ liệu, phải đo trường hợp thường gặp lẫn lớn. **Bẫy follow-up.** Nếu caller mutate cùng object, comparator còn có thể nhìn cùng một object qua cả props cũ và mới nên không thể phục hồi snapshot trước.

## cases

Các block JSX chạy trong app React 18/19 dùng client root. Tắt Compiler và Strict Mode trong lượt tái hiện bằng log, rồi dùng build có profiling để so thời gian khi cần.

### Case: Đóng mở panel hướng dẫn làm vùng tóm tắt nhận cấu hình mới
> group: performance | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Một vùng tóm tắt memo hóa nằm cùng cha với panel hướng dẫn. Vùng tóm tắt chỉ dùng chế độ hiển thị dạng chuỗi.

#### Symptom
Bấm mở panel khiến vùng tóm tắt render dù chế độ vẫn là compact.

#### Root Cause
Mỗi lượt render cha tạo object `display` mới. `memo` so prop theo identity, nên object này làm lần so thất bại.

#### Reproduction
Mount mỗi bản, clear console, bấm «Hướng dẫn». Bản lỗi in `summary render compact`. Bản sửa vẫn đổi panel, không cần chạy lại vùng tóm tắt ở lượt đó.

#### Debugging
So value từ hai lượt render bằng `Object.is`. Kiểm tra component con thực sự đọc bao nhiêu trường của `display`.

#### Tools
React DevTools Profiler và log tạm tại component con.

#### Solution
Truyền một prop chuỗi tương ứng với trường component sử dụng.

#### Code Before
```jsx
import { memo, useState } from "react";

const Summary = memo(function Summary({ display }) {
  console.log("summary render", display.mode);
  return <output>{display.mode}</output>;
});

export default function Overview() {
  const [help, setHelp] = useState(false);
  return <>
    <button onClick={() => setHelp(v => !v)}>Hướng dẫn</button>
    {help && <p>Chế độ hiển thị của phần tóm tắt.</p>}
    <Summary display={{ mode: "compact" }} />
  </>;
}
```

#### Code After
```jsx
import { memo, useState } from "react";

const Summary = memo(function Summary({ mode }) {
  console.log("summary render", mode);
  return <output>{mode}</output>;
});

export default function Overview() {
  const [help, setHelp] = useState(false);
  return <>
    <button onClick={() => setHelp(v => !v)}>Hướng dẫn</button>
    {help && <p>Chế độ hiển thị của phần tóm tắt.</p>}
    <Summary mode="compact" />
  </>;
}
```

#### Trade-off
Prop primitive làm rõ dữ liệu cần dùng. Nếu component cần nhiều cấu hình có quan hệ, một object ổn định có thể giữ API dễ hiểu hơn; kiểm soát nơi tạo và thời điểm nó đổi.

#### Prevention
Khi thêm object prop, rà lại component con dùng trường nào. Đo lại thao tác thay đổi state không liên quan và thao tác đổi chế độ thật.

#### Interview Answer
Nếu mở panel mà vùng tóm tắt chạy lại dù chế độ giữ nguyên, tôi sẽ kiểm reference của prop. Summary chỉ dùng một chuỗi. Truyền thẳng chuỗi giúp `memo` nhận ra lần mở panel không yêu cầu render lại Summary.

### Case: Nút gửi bản xem trước dùng mẫu cũ sau khi đổi mẫu
> group: state | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Nút gửi bản xem trước có nhãn cố định. Cha lưu mẫu đang chọn và truyền handler vào nút.

#### Symptom
Chọn mẫu B, màn hình hiện B nhưng lần bấm «Gửi preview» vẫn log `send A`.

#### Root Cause
Comparator chỉ so `label` và bỏ qua `onSend`. Nút giữ handler của render có `template = "A"` dù cha đã tạo handler mới.

#### Reproduction
Mount từng bản, bấm «Chọn B», kiểm output B, rồi bấm «Gửi preview». Bản sửa log `send B`.

#### Debugging
Đặt breakpoint trong comparator và trong callback. So `prev.onSend === next.onSend` rồi xem giá trị `template` tại lúc gửi.

#### Tools
Browser debugger, bảng Scope và test interaction kiểm payload.

#### Solution
Bỏ comparator thiếu để `memo` mặc định so cả handler.

#### Code Before
```jsx
import { memo, useState } from "react";

const Send = memo(function Send({ label, onSend }) {
  return <button onClick={onSend}>{label}</button>;
}, (prev, next) => prev.label === next.label);

export default function Preview() {
  const [template, setTemplate] = useState("A");
  return <>
    <button onClick={() => setTemplate("B")}>Chọn B</button>
    <output>{template}</output>
    <Send label="Gửi preview" onSend={() => console.log("send", template)} />
  </>;
}
```

#### Code After
```jsx
import { memo, useState } from "react";

const Send = memo(function Send({ label, onSend }) {
  return <button onClick={onSend}>{label}</button>;
});

export default function Preview() {
  const [template, setTemplate] = useState("A");
  return <>
    <button onClick={() => setTemplate("B")}>Chọn B</button>
    <output>{template}</output>
    <Send label="Gửi preview" onSend={() => console.log("send", template)} />
  </>;
}
```

#### Trade-off
Nút nhẹ có thể render theo cha mà vẫn đủ nhanh. Nếu component thật đắt và cha còn nhiều update độc lập, có thể cache callback theo `[template]` sau khi đo.

#### Prevention
Test chọn dữ liệu mới rồi gọi action cũ qua UI. Khi review comparator, liệt kê toàn bộ props ảnh hưởng cả markup lẫn hành vi.

#### Interview Answer
Tôi xem comparator có so handler không. Ở đây nhãn giữ nguyên nên nút bị giữ cùng callback cũ. Tôi dùng lại phép so mặc định và test payload ngay sau khi đổi mẫu.

### Case: Gõ ghi chú làm chạy lại vùng lịch sử chỉ đọc
> group: performance | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Màn hình có ô ghi chú chưa lưu bên cạnh danh sách lịch sử bất biến trong thao tác gõ.

#### Symptom
Mỗi ký tự làm `History` chạy lại. Với dữ liệu đại diện lớn, React Profiler cho thấy vùng lịch sử tham gia vào commit của thao tác gõ.

#### Root Cause
State nháp nằm ở `Workspace`. Cập nhật mỗi ký tự bắt đầu render tại đó và kéo theo component lịch sử thông thường.

#### Reproduction
Chạy từng bản, nhập ba ký tự. Bản trước log `history render` trên từng lượt nhập. Bản sửa chỉ có log lần mount nếu không có update khác.

#### Debugging
Trong Profiler chọn commit của một phím. Vẽ quan hệ nơi giữ state và hai vùng con. Xác nhận dữ liệu lịch sử và quyền lưu nháp độc lập.

#### Tools
React DevTools Profiler, console và cùng một bộ dữ liệu trong hai lần đo.

#### Solution
Chuyển state của ô ghi chú vào component `Notes`. Giữ điểm khai báo component ở cấp module và giữ nguyên hành vi nhập.

#### Code Before
```jsx
import { useState } from "react";

const rows = ["Imported", "Reviewed", "Published"];
function History() {
  console.log("history render");
  return <ul>{rows.map(row => <li key={row}>{row}</li>)}</ul>;
}
function Notes({ note, setNote }) {
  return <textarea aria-label="Ghi chú" value={note} onChange={e => setNote(e.target.value)} />;
}
export default function Workspace() {
  const [note, setNote] = useState("");
  return <><Notes note={note} setNote={setNote} /><History /></>;
}
```

#### Code After
```jsx
import { useState } from "react";

const rows = ["Imported", "Reviewed", "Published"];
function History() {
  console.log("history render");
  return <ul>{rows.map(row => <li key={row}>{row}</li>)}</ul>;
}
function Notes() {
  const [note, setNote] = useState("");
  return <textarea aria-label="Ghi chú" value={note} onChange={e => setNote(e.target.value)} />;
}
export default function Workspace() {
  return <><Notes /><History /></>;
}
```

#### Trade-off
State sống theo vòng đời Notes. Nếu cần giữ nháp khi ẩn hẳn Notes, hoặc nút lưu ở ngoài cần dữ liệu đang gõ, xác định lại quyền sở hữu hay giao diện submit trước khi di chuyển.

#### Prevention
Khi thêm state tần suất cao như nhập liệu, xem component nào thật sự đọc nó. Dùng profiler trên một thao tác gõ, kiểm focus và dữ liệu sau khi sửa.

#### Interview Answer
Nếu mỗi phím cập nhật state ở cha chung dù lịch sử không dùng nháp, tôi sẽ chuyển state xuống vùng nhập, giữ component ở cấp module và đo lại cùng thao tác để kiểm lịch sử được bỏ qua.

### Case: Bật trạng thái xem chi tiết làm báo cáo sắp xếp lại
> group: performance | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Bảng sắp xếp theo cột đang chọn. Cùng màn hình có công tắc hiển thị phần chi tiết, dùng chung object chứa cài đặt của màn hình.

#### Symptom
Đóng mở chi tiết làm phép sort chạy lại dù cột sắp xếp và dữ liệu giữ nguyên.

#### Root Cause
Memo đọc `options.sortKey` nhưng dependency chứa cả object `options`. Thay trường `details` tạo object mới, làm cache miss.

#### Reproduction
Mount từng bản, bấm «Đổi chi tiết», rồi bấm «Đổi cột». Bản sửa chỉ log `sort` lúc mount và khi đổi cột. Giá trị đúng đổi thứ tự từ `A,B` sang `B,A`.

#### Debugging
So dependency trước và sau khi đổi chi tiết. Đặt dấu đo quanh `sortRows` để xác nhận nó chạy lại, rồi thử cả cột khác để phát hiện deps thiếu.

#### Tools
Console trong fixture và JavaScript sampling trong Performance trace với bộ dữ liệu đại diện.

#### Solution
Tách `sortKey` thành giá trị được phép tính đọc và chỉ đưa giá trị đó vào dependency. `rows` là hằng cấp module trong fixture.

#### Code Before
```jsx
import { useMemo, useState } from "react";

const rows = [{ id: "A", name: "Z" }, { id: "B", name: "A" }];
function sortRows(items, key) {
  console.log("sort");
  return [...items].sort((a, b) => a[key].localeCompare(b[key]));
}
export default function Report() {
  const [options, setOptions] = useState({ details: false, sortKey: "id" });
  const sorted = useMemo(() => sortRows(rows, options.sortKey), [options]);
  return <>
    <button onClick={() => setOptions(o => ({ ...o, details: !o.details }))}>Đổi chi tiết</button>
    <button onClick={() => setOptions(o => ({ ...o, sortKey: "name" }))}>Đổi cột</button>
    {options.details && <p>Hiện phần chi tiết.</p>}
    <output>{sorted.map(row => row.id).join(",")}</output>
  </>;
}
```

#### Code After
```jsx
import { useMemo, useState } from "react";

const rows = [{ id: "A", name: "Z" }, { id: "B", name: "A" }];
function sortRows(items, key) {
  console.log("sort");
  return [...items].sort((a, b) => a[key].localeCompare(b[key]));
}
export default function Report() {
  const [options, setOptions] = useState({ details: false, sortKey: "id" });
  const { sortKey } = options;
  const sorted = useMemo(() => sortRows(rows, sortKey), [sortKey]);
  return <>
    <button onClick={() => setOptions(o => ({ ...o, details: !o.details }))}>Đổi chi tiết</button>
    <button onClick={() => setOptions(o => ({ ...o, sortKey: "name" }))}>Đổi cột</button>
    {options.details && <p>Hiện phần chi tiết.</p>}
    <output>{sorted.map(row => row.id).join(",")}</output>
  </>;
}
```

#### Trade-off
Giới hạn dependency giúp giữ kết quả giữa hai lượt cùng cột. Đổi cột vẫn cần sort lại. Nếu rows đến từ props hoặc store, thêm nguồn rows vào dependency và giữ cập nhật bất biến.

#### Prevention
Test giá trị đầu ra sau lần đổi cột. Khi xem deps, liệt kê đầu vào của phép tính thay vì chỉ kiểm tên object ở scope ngoài.

#### Interview Answer
Tôi kiểm xem sort cần toàn bộ options hay chỉ cần tên cột. Nó chỉ dùng tên cột, nên tôi truyền và theo dõi đúng giá trị đó. Tôi kiểm thêm nút đổi cột để chắc cache không giữ nhầm thứ tự cũ.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| React | Technical Skills + Experience | PIM | Xây màn hình React để cấu hình schema trích xuất web và thử trích xuất từ PDF và web. | Có minh chứng dự án | Nêu đúng phạm vi UI trong CV. Kiến thức bổ trợ phỏng vấn về cách cô lập thao tác, đo render và chọn ranh giới memoization. |

## english

### EN: What does React compare by default for a memoized component?

**VI:** React mặc định so gì ở component có memo?

**Answer:** React compares each prop with its previous value. A new object can make the comparison fail even when its fields look the same.

**Answer VI:** React so từng prop với giá trị trước đó. Object mới có thể làm phép so thất bại dù các field nhìn giống nhau.

**Vocabulary:** compare /kəmˈpɛr/ so sánh; field /fild/ trường

**Grammar:** `Even when` đưa ra tình huống mà kết quả vẫn xảy ra.

### EN: When would you cache a calculation with useMemo?

**VI:** Khi nào bạn cache một phép tính bằng useMemo?

**Answer:** I use it when a calculation is slow and its inputs often stay the same. I measure the update before and after the change.

**Answer VI:** Tôi dùng khi phép tính chậm và các đầu vào thường giữ nguyên. Tôi đo lượt cập nhật trước và sau khi sửa.

**Vocabulary:** calculation /ˌkælkjəˈleɪʃən/ phép tính; input /ˈɪnˌpʊt/ đầu vào

**Grammar:** `Before and after + danh từ` cho biết hai thời điểm so sánh.

### EN: What does useCallback keep between renders?

**VI:** useCallback giữ gì giữa các lượt render?

**Answer:** It can keep the same function while its dependencies stay the same. The function still does its work when someone calls it.

**Answer VI:** Nó có thể giữ cùng một hàm khi các dependency giữ nguyên. Hàm vẫn thực hiện công việc khi được gọi.

**Vocabulary:** function /ˈfʌŋkʃən/ hàm; dependency /dɪˈpɛndənsi/ giá trị phụ thuộc

**Grammar:** `While` diễn tả khoảng thời gian điều kiện còn đúng.

### EN: Why should a custom comparator check callback props?

**VI:** Vì sao comparator tùy chỉnh nên so cả prop callback?

**Answer:** A callback can use values from an earlier render. If the child keeps the old callback, a click may use old data.

**Answer VI:** Callback có thể dùng giá trị từ render trước đó. Nếu component con giữ callback cũ, một lần bấm có thể dùng dữ liệu cũ.

**Vocabulary:** earlier /ˈɝliɚ/ trước đó; callback /ˈkɔlˌbæk/ hàm gọi lại

**Grammar:** `If` giới thiệu điều kiện, `may` diễn tả hệ quả có thể xảy ra.

### EN: How would you check whether layout makes a click slow?

**VI:** Bạn kiểm layout có làm một lần bấm bị chậm bằng cách nào?

**Answer:** I record the click in the browser's Performance panel. I check how much time layout takes during the click and in the frames that follow.

**Answer VI:** Tôi ghi lại lần bấm trong Performance panel của trình duyệt. Tôi xem layout tốn bao lâu trong lúc xử lý lần bấm và ở các frame tiếp theo.

**Vocabulary:** record /rɪˈkɔrd/ ghi lại; layout /ˈleɪˌaʊt/ bố cục

**Grammar:** `How much time` dùng với danh từ không đếm được `time`.

### EN: Can upgrading to React 19 enable the Compiler by itself?

**VI:** Chỉ nâng lên React 19 có bật Compiler không?

**Answer:** The compiler needs to be enabled in the build. I check the build settings before I decide whether to add manual memoization.

**Answer VI:** Compiler cần được bật trong quá trình build. Tôi kiểm cài đặt build trước khi quyết định có thêm memoization thủ công không.

**Vocabulary:** compiler /kəmˈpaɪlɚ/ trình biên dịch; manual /ˈmænjuəl/ thủ công

**Grammar:** `Needs to be enabled` là dạng bị động, diễn tả việc cần được thực hiện.

## quick-review

### Key concepts

- Render từ cha có thể gọi lại con dù props bằng nhau. Một lần gọi component có thể không tạo thay đổi DOM.
- Đo thao tác cụ thể. Chọn tối ưu theo công việc thực sự tốn thời gian, như tính giá trị, render, số node hoặc layout.

### Mechanisms

- `memo` so từng prop bằng `Object.is` theo mặc định. `useMemo` so dependency để tái sử dụng giá trị. `useCallback` so dependency để tái sử dụng hàm.
- `actualDuration` đo phần render cho lượt được commit trong vùng Profile. Dùng Performance panel để theo dõi layout, paint và công việc khác trên luồng chính.

### Common mistakes

- Truyền object, JSX hoặc callback mới qua ranh giới memo rồi kỳ vọng không render lại khi cha cập nhật.
- Bỏ dependency hoặc bỏ so handler để tăng cache hit. Đánh giá hiệu năng production từ số log trong Strict Mode.

### Production solutions

- Thu hẹp nơi giữ state hoặc hình dạng props trước. Đo lại thao tác cũ và thao tác phải thay đổi nội dung.
- Memo hóa phép tính thuần có đầu vào ổn định. Nếu nhiều node là phần chậm, giảm số dòng được dựng bằng phân trang hoặc virtualization.

### Interview keywords

- Profiler, actualDuration, dependency identity, shallow comparison, bailout, stale callback, render versus commit, React Compiler.

### Câu hỏi đào sâu

- Nếu bảng vẫn lag mỗi khi dữ liệu từ API đổi và props đều phải đổi, phép đo tiếp theo giúp tách thời gian tính dữ liệu khỏi thời gian dựng bảng như thế nào?
- Nếu comparator tiết kiệm render ở dữ liệu nhỏ nhưng chậm ở dữ liệu lớn, bạn chọn bộ đầu vào nào để quyết định có giữ nó?
