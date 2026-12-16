Khi hai màn hình có UI giống nhau, phần nào đáng làm thành component dùng lại? Bài này đi từ hợp đồng của component đến cách mở rộng bằng cấu hình hoặc composition. Bạn sẽ tập trả lời bằng quyết định cụ thể về người sở hữu dữ liệu, markup và hành vi, phù hợp với phần shared components trong CV.

## objectives

- Chỉ ra điểm giống nhau về hành vi và semantics trước khi tách component dùng lại.
- Chọn được prop cấu hình, slot hoặc render prop cho một yêu cầu mở rộng cụ thể.
- Viết được hợp đồng cho phần bất biến, giá trị mặc định và trường hợp chủ động bỏ nội dung.
- Tách được HTTP, quy tắc nghiệp vụ và trình bày để kiểm từng phần bằng fixture nhỏ.
- Tìm được lỗi do thứ tự spread props hoặc do wrapper vi phạm mô hình nội dung của HTML.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| component | /kəmˈpoʊnənt/ | thành phần giao diện | Đơn vị trình bày hoặc hành vi có hợp đồng sử dụng |
| reusable | /riˈjuzəbəl/ | dùng lại được | Giữ được hợp đồng khi ghép vào nhiều ngữ cảnh phù hợp |
| composition | /ˌkɑmpəˈzɪʃən/ | ghép thành phần | Caller xây UI lớn bằng cách kết hợp các phần có hợp đồng nhỏ |
| configuration | /kənˌfɪɡjəˈreɪʃən/ | cấu hình | Dữ liệu chọn cách hiển thị mà component đã triển khai |
| slot | /slɑt/ | vị trí chèn nội dung | Vùng UI có mục đích rõ để caller truyền nội dung vào |
| render prop | /ˈrɛndɚ ˌprɑp/ | prop hàm để render | Hàm nhận dữ liệu từ component rồi trả nội dung cần hiển thị |
| variant | /ˈvɛriənt/ | biến thể | Một lựa chọn có tên trong số cách hiển thị đã được hỗ trợ |
| concern | /kənˈsɝn/ | mối quan tâm | Trách nhiệm có quy tắc và lý do thay đổi riêng |
| presentational | /ˌprɛzənˈteɪʃənəl/ | thiên về trình bày | Component nhận dữ liệu phù hợp với UI rồi kết xuất markup |
| fallback | /ˈfɔlˌbæk/ | giá trị thay thế | Nội dung xuất hiện trong trường hợp điều kiện mặc định được đáp ứng |
| semantic | /sɪˈmæntɪk/ | thuộc về ngữ nghĩa | Vai trò của phần tử, chẳng hạn điều hướng hay thao tác |

## fundamentals

### WHAT: Dùng lại hợp đồng, rồi dùng lại markup

Component-based design chia giao diện thành các phần có đầu vào và hành vi rõ. Một component có thể chỉ phục vụ một màn nếu nó diễn tả đúng một phần việc. Component dùng lại có thêm yêu cầu giữ ý nghĩa nhất quán ở những call site khác nhau. Một bảng giữ cấu trúc hàng và ô, còn từng màn chọn dữ liệu và cách hiển thị ô. Một nút có thể giữ điều kiện vô hiệu hóa, còn caller cung cấp thao tác của màn.

### WHY: Hai giao diện giống nhau có thể thay đổi vì lý do khác nhau

Địa chỉ xuất hóa đơn và địa chỉ giao hàng có thể dùng cùng cách trình bày. Địa chỉ hóa đơn lấy từ hồ sơ thuế, còn địa chỉ giao hàng có thể thay đổi cho từng đơn. Nếu component địa chỉ tự quyết định nơi lưu, mỗi màn sẽ phải can thiệp vào hành vi của component. Separation of concerns để từng luồng chọn nguồn và chịu trách nhiệm về quy tắc ghi. Phần trình bày địa chỉ nhận dữ liệu đã chọn và giữ bố cục chung.

### HOW: Chọn mức mở rộng từ người sở hữu quyết định

Dùng cấu hình cho các lựa chọn hữu hạn mà component hiểu hết, ví dụ `tone: "info" | "warning"`. Caller chọn giá trị, component chọn markup và style tương ứng. Dùng slot có tên khi caller sở hữu cả một phần nội dung, chẳng hạn chi tiết trong ô trạng thái. Dùng render prop khi component có dữ liệu ở thời điểm render mà caller cần để quyết định nội dung. Với ô bảng, hàm render nhận dòng hiện tại. Bảng giữ `td`, còn caller cung cấp phần nằm bên trong.

Khi tách nghiệp vụ, giữ dữ liệu của view đủ để đọc và kiểm. Ví dụ, một connector nhận kết quả từ API và biến nó thành nhánh `empty`, `ready` hoặc `failed`. View hiển thị từng nhánh và phát thao tác có nghĩa với UI. Kiểu union có thể bỏ các tổ hợp như `loading: true` cùng dữ liệu hoàn tất khi sản phẩm không hỗ trợ trạng thái đó. Nếu sản phẩm giữ kết quả cũ trong lúc refresh, thêm trạng thái mô tả chính xác hành vi ấy. Về props, giao tiếp và custom Hooks, xem bài 2.3.

### Khi nào dùng, khi nào không

- Tách phần có lý do thay đổi riêng hoặc hợp đồng đã lặp qua các call site thật. Khi mới có một màn, một component cục bộ cũng có thể làm đoạn UI dài dễ kiểm.
- Giữ cấu hình nhỏ nếu khác biệt chỉ là kích cỡ, tone hoặc một biến thể đóng. Khi caller cần render một cấu trúc riêng, slot giúp giữ logic chọn cấu trúc ở nơi có đủ ngữ cảnh.
- Giữ hai bản cục bộ tạm thời nếu chúng mới giống về hình thức và chưa biết chung hành vi nào. Sau hai thay đổi thật, so điểm giống và chi phí khi thêm một prop tổng quát.

### Hiểu lầm thường gặp

- Tên prop ngắn như `options` có thể che nhiều tổ hợp. Kiểu chặt cần đi kèm hợp đồng rõ về giá trị mặc định và thứ tự ưu tiên.
- Thêm slot không trao quyền thay mọi phần của cấu trúc cha. Component vẫn phải giữ cấu trúc HTML và cung cấp vùng hợp lệ cho nội dung truyền vào.
- Component thiên về trình bày vẫn có thể có logic phục vụ UI như chọn style hoặc trình bày đơn vị. Quy tắc tính số tiền, endpoint và chính sách quyền có chủ sở hữu khác.

## internals

Xét bảng hồ sơ có một cột trạng thái và hai màn dùng cách hiển thị khác nhau. Bảng sở hữu vòng duyệt, thứ tự cột và cấu trúc bảng. Caller chọn cột, nhãn và markup nội dung của từng ô.

| Bước | Ai sở hữu | Hành vi quan sát được |
|---|---|---|
| 1. Chuẩn bị dữ liệu | Màn hoặc adapter dữ liệu | Chuyển DTO sang dòng view có mã ổn định và trạng thái thuộc kiểu đã định |
| 2. Chọn cột | Màn | Khai báo danh sách cột và cung cấp hàm vẽ ô trạng thái |
| 3. Tạo ô | Component bảng | Tạo `td` cho cặp dòng và cột rồi gọi hàm render với dòng đó |
| 4. Tính nội dung | Render prop của caller | Trả React node từ dữ liệu của dòng. Nếu nội dung có thao tác, gắn handler cho thời điểm tương tác |
| 5. Kiểm markup | Test component hoặc browser | Xác nhận đầu cột, số ô, cách biểu diễn trạng thái và semantics của control tương tác |

Trong React, JSX tạo element descriptions. Khi bảng gọi `column.render(row)` trong render, đó là lời gọi callback để tính nội dung. Viết callback này như logic render thuần theo input. Nếu cần Hook cho mỗi ô, trả element `<StatusCell row={row} />` rồi khai báo Hook trong `StatusCell`. Bảng cũng có thể nhận node do caller tạo sẵn ở prop. Dùng dạng node khi component cha không cần cấp thêm dữ liệu tại chỗ chèn. [React, createElement](https://react.dev/reference/react/createElement), [React, Components and Hooks must be pure](https://react.dev/reference/rules/components-and-hooks-must-be-pure)

Giá trị mặc định là một điều khoản của API. Nếu `undefined` dùng nội dung mặc định và `null` chủ động bỏ nội dung, toán tử `??` sẽ gộp hai trường hợp. Khi component dùng rest props để forward thuộc tính xuống DOM, xem thứ tự spread và gán prop tường minh. Thuộc tính phía sau sẽ thắng nếu trùng khóa. Hãy quyết định thuộc tính nào người gọi được sửa, thuộc tính nào là cam kết bắt buộc của component, và cách phối hợp khi cả hai cùng có quyền tác động.

### Mô hình đơn giản hóa và implementation thực tế

Trong ví dụ thiết kế, caller, bảng và ô là các vai trò riêng. Browser nhận các phần tử mà renderer tạo ra. React render phần tử theo cây, còn HTML quy định ô hợp lệ và mô hình nội dung của link hoặc button. TypeScript kiểm kiểu props trong source nhưng `ReactNode` không đảm bảo nội dung chèn luôn hợp lệ bên trong một thẻ tương tác. Bài kiểm HTML tĩnh hữu ích cho thuộc tính và wrapper. Kiểm bàn phím, focus và click cần chạy trên giao diện tương tác. Phần semantics mở rộng xem bài 6.6. [HTML Standard, The a element](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element), [React, renderToStaticMarkup](https://react.dev/reference/react-dom/server/renderToStaticMarkup)

## workflow

```flow
title: Tách component từ hai màn đang dùng thật
So hai call site | Ghi riêng phần cùng hành vi và phần chỉ giống về cách nhìn.
Chốt hợp đồng | Chọn phần component luôn giữ, phần caller đổi được và giá trị mặc định.
Chọn kiểu mở rộng | Dùng variant cho lựa chọn đóng, node cho vùng nội dung, callback khi cần dữ liệu.
Chuyển một call site | Dùng component ở một màn trước để kiểm markup và thao tác đang có.
Thử điểm khác biệt | Chuyển màn thứ hai và kiểm cả lựa chọn khác, slot rỗng hoặc nội dung tùy chỉnh.
```

Đọc sơ đồ từ trên xuống. Ở bước cuối, nếu màn thứ hai cần cờ có tên màn hoặc cần chèn thẻ không hợp lệ, quay lại bước chốt hợp đồng. Giữ test cho markup mà component sở hữu. Test tích hợp ở call site xác nhận phiên bản đang ghép thực hiện đúng ngữ nghĩa nghiệp vụ.

## code

Các block TSX trong bài dùng React và React DOM 19. Để chạy offline khi đã có các dependency, lưu từng block riêng thành `fixture.tsx` ở gốc một dự án có React, React DOM, TypeScript và kiểu tương ứng. Biên dịch bằng `npx --no-install tsc fixture.tsx --jsx react-jsx --target ES2022 --module node16 --outDir dist`, rồi chạy `node dist/fixture.js`. Các block chỉ quan sát HTML tĩnh, còn block `ts run` chạy độc lập với React.

### Ví dụ 1: Cấu hình tone bằng một tập lựa chọn đóng

Một khung ghi chú luôn hiển thị đoạn văn. Call site chọn cách nhấn mạnh bằng một giá trị có tên thay cho việc tự sinh class.

```tsx
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Tone = "info" | "warning";
const toneClass: Record<Tone, string> = {
  info: "notice-info",
  warning: "notice-warning",
};

function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <p className={toneClass[tone]}>{children}</p>;
}

console.log(renderToStaticMarkup(<Notice tone="warning">Missing address</Notice>));
```

Kết quả là `<p class="notice-warning">Missing address</p>`. Caller chọn `warning`. Component đọc class tương ứng và tự giữ thẻ `p`. Hợp đồng yêu cầu nội dung phù hợp với đoạn văn. Ví dụ dùng chuỗi và kiểm markup, còn CSS định nghĩa ở app.

**Lỗi thường gặp** Thêm `warning`, `info` như hai boolean độc lập rồi để người dùng component tự nhớ không được bật cả hai.

**Ứng dụng production** Giữ variant nhỏ và kiểm từng tên có ngữ nghĩa rõ. Khi các biến thể trở thành quy ước áp dụng cho nhiều component, xem bài 6.5.

### Ví dụ 2: Render prop nhận dòng, còn bảng giữ cấu trúc hàng

Một cột cần hiện trạng thái bằng markup riêng. Bảng có đủ dữ liệu để gọi hàm render tại mỗi ô.

```tsx
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Column<Row> = {
  id: string;
  title: string;
  render: (row: Row) => ReactNode;
};

function Table<Row extends { id: string }>({
  rows, columns,
}: { rows: readonly Row[]; columns: readonly Column<Row>[] }) {
  return (
    <table>
      <thead><tr>{columns.map(column => (
        <th key={column.id} scope="col">{column.title}</th>
      ))}</tr></thead>
      <tbody>{rows.map(row => (
        <tr key={row.id}>{columns.map(column => (
          <td key={column.id}>{column.render(row)}</td>
        ))}</tr>
      ))}</tbody>
    </table>
  );
}

type Job = { id: string; ready: boolean };
const columns: Column<Job>[] = [
  { id: "code", title: "Code", render: row => row.id },
  { id: "status", title: "Status", render: row =>
    row.ready ? <strong>Ready</strong> : "Waiting" },
];
const rows = [{ id: "J1", ready: true }, { id: "J2", ready: false }];
const html = renderToStaticMarkup(<Table rows={rows} columns={columns} />);
console.log(html.includes("<td><strong>Ready</strong></td>"));
console.log(html.includes("<td>Waiting</td>"));
```

Hai dòng đều in `true`. Bảng tạo đầu cột từ cấu hình và gọi các render prop ứng với từng dòng. Markup `strong` đi vào trong `td`, cùng đường với nội dung chuỗi của dòng chờ. Hợp đồng cần ID duy nhất cho các dòng trong tbody và cho các cột trong danh sách.

**Lỗi thường gặp** Để render prop trả thêm `td` khi bảng đã sinh `td`. Nếu phải hỗ trợ `colSpan` hoặc thuộc tính ô, mở một API có chủ đích cho thuộc tính đó.

**Ứng dụng production** Cấu hình schema cột và dùng composition cho nội dung khác theo màn. Kiểm component bảng bằng ít nhất hai dòng có markup khác nhau.

### Ví dụ 3: Chuyển trạng thái tải dữ liệu thành hợp đồng dành cho view

View chỉ cần nhãn cho ba nhánh đã được quyết định. Chuyển đổi tách khỏi React để thử bằng fixture thuần.

```ts run
type ReportResponse =
  | { kind: "pending" }
  | { kind: "rejected"; cause: Error }
  | { kind: "loaded"; total: number };
type ReportView =
  | { kind: "pending"; message: string }
  | { kind: "error"; message: string }
  | { kind: "count"; total: number };

function toReportView(response: ReportResponse): ReportView {
  switch (response.kind) {
    case "pending": return { kind: "pending", message: "Loading report" };
    case "rejected": return { kind: "error", message: "Report unavailable" };
    case "loaded": return { kind: "count", total: response.total };
  }
}

function renderSummary(view: ReportView) {
  return view.kind === "count" ? String(view.total) + " rows" : view.message;
}

console.log(renderSummary(toReportView({ kind: "loaded", total: 0 })));
console.log(renderSummary(toReportView({ kind: "rejected", cause: new Error("offline") })));
```
```output
0 rows
Report unavailable
```

Input của phần chuyển đổi biểu diễn trạng thái nguồn. Nhánh `loaded` giữ số `0` là dữ liệu hợp lệ. Nhánh lỗi đổi thông tin kỹ thuật thành thông báo dành cho view. View chỉ đọc trường tương ứng với discriminant của nó.

**Lỗi thường gặp** Cho một component trình bày dùng `if (!total)` để suy ra trạng thái chưa tải. Số không lúc đó mất ý nghĩa.

**Ứng dụng production** Tách hợp đồng view ở chỗ DTO hoặc trạng thái bất đồng bộ có nhiều nghĩa. Với một view nhỏ, có thể giữ hàm chuyển đổi cạnh caller để dễ tìm.

## comparison

| Cách mở rộng | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Prop cấu hình kiểu union | Lựa chọn dễ tìm và dễ kiểm đủ | Thêm lựa chọn cần sửa component | Tone, density hoặc một mode có nghĩa cố định |
| Slot nhận node | Caller tự chọn nội dung, component vẫn giữ cấu trúc bên ngoài | Cần tả vùng chèn và quy ước bỏ trống | Nội dung đã có, chẳng hạn khối chú thích |
| Render prop | Caller có dữ liệu theo từng dòng hoặc vị trí | Thêm callback trong render và trách nhiệm giữ purity | Nhiều kiểu hiển thị cho cùng dạng bản ghi |
| Hai component cục bộ | Hợp đồng mỗi call site ngắn và phù hợp với nhu cầu hiện tại | Thành phần thật sự chung có thể phải sửa hai lần | UI mới chỉ giống hình thức hoặc còn thay đổi nhanh |

## questions

### Q: Reusable component là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Đó là component giữ cùng một cam kết khi dùng ở nhiều chỗ. Chẳng hạn bảng luôn dựng hàng, đầu cột và ô, còn màn chọn dữ liệu cần trình bày. Khi thêm màn thứ hai, tôi có thể dùng lại cách bảng dựng ô với dữ liệu của màn mới.

**Sâu:** Kiểm phần bất biến như markup, quy tắc tương tác và cách đọc dữ liệu, rồi định rõ phần caller được đổi. **Bẫy follow-up.** Hai component giống ảnh chụp có thể không dùng chung được nếu một control điều hướng còn control kia gửi một thao tác.

### Q: Composition trong thiết kế component là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi xây giao diện bằng cách ghép các phần tự có hợp đồng. Chẳng hạn bảng giữ khung hàng và ô, rồi dùng phần nội dung ô do màn cung cấp. Mỗi phần có một trách nhiệm tôi có thể kiểm riêng.

**Sâu:** Component chủ giữ cấu trúc và quy định nơi chèn. Caller chọn phần nội dung hoặc hàm sinh nội dung. **Bẫy follow-up.** Việc nhận mọi thứ qua props vẫn có thể là composition nếu props mang các phần UI được ghép. Nếu props chỉ chọn nhánh dựng sẵn, đó là cấu hình.

### Q: Separation of concerns là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi để mỗi phần xử lý điều nó có đủ ngữ cảnh để quyết định. Màn biết số liệu nào cần tính, component biết cách trình bày số liệu đó. Khi đổi công thức, tôi muốn giữ phần bố cục và kiểm lại phản hồi ở đúng nơi.

**Sâu:** Có thể đặt view, selector và nơi nối API trong cùng một feature. Quan trọng là đầu vào và đầu ra của mỗi phần rõ, kể cả việc lỗi mạng trở thành thông báo nào. **Bẫy follow-up.** Tách ba file mà view vẫn tự đọc DTO và gọi API thì các trách nhiệm còn trộn nhau.

### Q: Khi nào nên tách một component?
> type: practical | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi tách khi một phần có ý nghĩa riêng, đáng kiểm riêng hoặc đã có cách dùng thứ hai cùng hợp đồng. Nếu chỉ có markup ngắn giống nhau trước mắt, tôi xem thêm chúng thay đổi vì lý do gì rồi mới chọn abstraction.

**Sâu:** Đọc các call site và thử một yêu cầu mới lên cả hai. Nếu mọi thay đổi kéo theo prop có tên theo màn, phần chung đang giữ nhiều trách nhiệm. **Bẫy follow-up.** Một component có duy nhất một caller vẫn hợp lý nếu tách giúp hiểu và kiểm một phần phức tạp.

### Q: Render prop là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Render prop là một prop kiểu hàm mà component dùng để lấy nội dung cần vẽ. Ví dụ bảng gọi hàm với dòng hiện tại, còn màn quyết định hiện chữ hay biểu tượng. Bảng vẫn chịu trách nhiệm tạo ô.

**Sâu:** Thao tác gọi render prop diễn ra lúc render. Callback nên tính kết quả từ input và có thể trả một React element. **Bẫy follow-up.** Nếu cần Hook riêng theo từng ô, trả element của component con. Tránh gọi Hook trực tiếp trong callback chạy theo vòng lặp của bảng.

### Q: Dùng variant hay cho caller truyền nội dung tùy chỉnh?
> type: mechanism | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi dùng variant nếu component đã hiểu hết các lựa chọn, như tone thông tin hay cảnh báo. Nếu caller cần đưa vào cấu trúc và hành vi riêng, tôi mở một vùng chèn có hợp đồng rõ. Tôi vẫn giữ phần markup chung ở component.

**Sâu:** Variant tốt khi thêm một giá trị là thay đổi thực sự thuộc component. Slot giúp tránh kéo nhánh nghiệp vụ của từng caller vào cùng một phần dùng chung. **Bẫy follow-up.** Một bảng có thể nhận config cho danh sách cột và dùng render prop cho nội dung ô trong cùng API.

### Q: Nên làm gì khi pass-through props xung đột với invariant của wrapper?
> type: mechanism | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi xác định ai sở hữu mỗi thuộc tính. Nếu nút phải bị khóa trong lúc gửi, tôi kết hợp trạng thái gửi với yêu cầu vô hiệu hóa của caller. Tôi kiểm markup để chắc spread không ghi đè điều kiện đó.

**Sâu:** Tách prop cần tính khỏi rest props hoặc gán giá trị tính được ở cuối. Nếu caller được phép truyền handler cùng handler nội bộ, định nghĩa thứ tự chạy và cách xử lý khi một bên hủy hành động. **Bẫy follow-up.** Kiểu `Omit` hữu ích với caller có type, nhưng thứ tự gán runtime mới bảo vệ giá trị thực nếu dữ liệu lọt vào qua mã JavaScript.

### Q: Một slot tùy chọn nên hiểu undefined và null ra sao?
> type: follow-up | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi quyết định trước hai giá trị có cùng nghĩa hay không. Nếu bỏ prop nghĩa là dùng mặc định còn `null` nghĩa là chủ động ẩn, tôi dùng mặc định chỉ cho `undefined`. Tôi sẽ kiểm cả trường hợp caller truyền nội dung thật.

**Sâu:** Default khi destructure chỉ dùng lúc giá trị là `undefined`. Toán tử `??` dùng fallback cả với `null`. **Bẫy follow-up.** Một React node là số `0` có thể là nội dung cần vẽ, nên phép kiểm truthy còn làm mất thêm giá trị hợp lệ.

### Q: Component dùng lại nên nhận DTO hay dữ liệu dành cho view?
> type: practical | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Nếu component dùng qua nhiều màn, tôi cho nó nhận đúng dữ liệu cần vẽ. Màn hoặc adapter xử lý tên field và chính sách của nghiệp vụ. Với component cục bộ, tôi cân nhắc mức chuyển đổi cần thiết dựa trên việc DTO có đang gây ràng buộc thật không.

**Sâu:** Một `BalanceSummary` có thể nhận giá trị và đơn vị đã quyết định, còn màn tổng hợp số liệu theo hợp đồng của nó. Tách logic nếu DTO có định dạng khác hoặc vòng thay đổi riêng. **Bẫy follow-up.** Sao chép toàn bộ DTO sang kiểu mới mà giữ mọi tên và mọi trường vẫn khiến view biết các chi tiết chưa cần.

### Q: Làm sao test một component được dùng ở nhiều ngữ cảnh?
> type: production | difficulty: middle | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi bắt đầu bằng hợp đồng dùng chung, như nút bị khóa khi đang gửi hoặc bảng luôn tạo đúng đầu cột. Sau đó tôi thử vài call site có nội dung thực sự khác nhau. Nếu có tương tác, tôi kiểm bằng hành vi người dùng nhìn thấy.

**Sâu:** Test component kiểm phần component sở hữu, test tích hợp kiểm lựa chọn của caller. Fixture HTML tĩnh kiểm được cấu trúc, còn tương tác cần renderer gắn vào môi trường thích hợp. **Bẫy follow-up.** Snapshot toàn trang có thể xanh dù thao tác bàn phím sai nếu test chưa mô phỏng đường tương tác đó.

### Q: Khi nào nên tách một reusable component đã có quá nhiều option?
> type: production | difficulty: senior | priority: P1 | skills: component-design | project: -

**Ngắn:** Tôi tìm các option luôn xuất hiện cùng nhau và các tổ hợp không có nghĩa. Nếu bề ngoài có chung một khung nhưng hai luồng có hành vi riêng, tôi tách chúng thành hai component nhỏ cùng dùng phần khung. Như vậy mỗi caller đọc một API đúng với việc nó làm.

**Sâu:** Thống kê tổ hợp thật từ call site và chọn phần có cam kết còn chung. Có thể giữ một adapter tương thích khi chuyển dần caller. **Bẫy follow-up.** Thay tất cả prop bằng một object JSON hoặc một context lớn chỉ giấu độ phức tạp nếu vẫn còn cùng số tổ hợp bất hợp lệ.

## cases

### Case: Thẻ hồ sơ lồng nút Ghim vào link chi tiết
> group: rendering | tech: component-design, react | priority: P1 | project: -

#### Scenario
Case minh họa: Thẻ hồ sơ ban đầu chỉ điều hướng. Sau đó caller truyền thêm một nút Ghim vào slot hành động của thẻ.

#### Symptom
Markup có `button` nằm trong link. Nếu link cũng có handler click, sự kiện từ nút có thể nổi lên tới handler đó. Hai thao tác độc lập đang được biểu diễn bằng một cấu trúc HTML không hợp lệ.

#### Root Cause
Wrapper dùng thẻ `a` cho cả nội dung và slot. Theo mô hình nội dung HTML, thẻ `a` không được chứa interactive content. API của thẻ lại cho caller đưa control tương tác vào. [HTML Standard, The a element](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element)

#### Reproduction
Chạy mỗi block TSX theo hướng dẫn ở phần code. Bản đầu in `true` vì HTML có nút trong link. Để thử tương tác, mount component trong app React và gắn handler Ghim vào nút. Sau sửa, dùng Tab lần lượt đến link và nút rồi kích hoạt từng control.

#### Debugging
Trong Elements, kiểm tra cây cha của button. Đọc slot của `RecordCard` để xem vì sao markup từ caller được đặt bên trong link.

#### Tools
HTML tĩnh kiểm cấu trúc, DevTools Elements kiểm DOM và trình duyệt tương tác kiểm Tab với kích hoạt.

#### Solution
Dùng một phần tử bao không tương tác. Đặt link ở tiêu đề và để slot hành động cạnh link trong cùng thẻ.

#### Code Before
```tsx
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

function RecordCard({ actions }: { actions: ReactNode }) {
  return <a href="/records/A7"><h3>Record A7</h3>{actions}</a>;
}

const html = renderToStaticMarkup(
  <RecordCard actions={<button type="button">Pin</button>} />
);
console.log(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<button\b/.test(html));
```

Bản này in `true`.

#### Code After
```tsx
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

function RecordCard({ actions }: { actions: ReactNode }) {
  return <article><h3><a href="/records/A7">Record A7</a></h3>{actions}</article>;
}

const html = renderToStaticMarkup(
  <RecordCard actions={<button type="button">Pin</button>} />
);
console.log(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<button\b/.test(html));
```

Bản này in `false`. Link và button đều còn trong kết quả.

#### Trade-off
Chỉ phần tiêu đề là link. Nếu thiết kế cần vùng click rộng hơn, phải kiểm thiết kế CSS để link không che nút Ghim và focus vẫn rõ ở hai vị trí.

#### Prevention
Ghi rõ slot hành động cho phép control riêng. Test có ít nhất một button trong slot để lộ lỗi cấu trúc, thêm kiểm thao tác bàn phím cho thư viện UI.

#### Interview Answer
Tôi sẽ nhìn cây DOM của thẻ trước. Slot cho phép nút riêng, nhưng thẻ lại dùng link bao quanh mọi thứ. Tôi chuyển link về tiêu đề để nút có vùng tương tác riêng và kiểm lại bằng bàn phím.

### Case: Nút gửi vẫn bật khi prop từ màn ghi đè trạng thái pending
> group: state | tech: component-design, react | priority: P1 | project: -

#### Scenario
Case minh họa: Nút dùng lại phải bị vô hiệu hóa nếu đang gửi hoặc caller muốn khóa. Màn truyền `disabled: false` khi người dùng có thể gửi theo điều kiện của màn.

#### Symptom
Trong lúc gửi, HTML của nút không có thuộc tính `disabled`. Người dùng có thể thử kích hoạt nút lần nữa trong giao diện tương tác.

#### Root Cause
Wrapper tính `disabled={pending}`, rồi spread props của caller lên sau. Giá trị `false` ở đó thay giá trị `true`.

#### Reproduction
Chạy từng block TSX. Thử cả hai nguồn khóa độc lập và cả khi hai nguồn đều cho phép. Kết quả mong muốn là `true true false` cho ba lần kiểm thuộc tính `disabled`.

#### Debugging
So props đầu vào trong React DevTools với thuộc tính DOM. Đọc thứ tự spread và xác nhận giá trị cuối cùng ở markup.

#### Tools
React DevTools, Elements và test thuộc tính. Với trạng thái đang gửi thật, kiểm thao tác đúp trên bản UI tương tác.

#### Solution
Forward props trước. Gán giá trị `disabled` cuối theo phép OR giữa pending và điều kiện của caller.

#### Code Before
```tsx
import type { ComponentPropsWithoutRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Props = ComponentPropsWithoutRef<"button"> & { pending: boolean };

function SendButton({ pending, ...props }: Props) {
  return <button disabled={pending} {...props} />;
}

const isDisabled = (pending: boolean, disabled: boolean) =>
  renderToStaticMarkup(
    <SendButton pending={pending} disabled={disabled}>Send</SendButton>
  ).includes(" disabled=");
console.log(isDisabled(true, false), isDisabled(false, true), isDisabled(false, false));
```

Bản lỗi in `false true false`.

#### Code After
```tsx
import type { ComponentPropsWithoutRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Props = ComponentPropsWithoutRef<"button"> & { pending: boolean };

function SendButton({ pending, ...props }: Props) {
  return <button {...props} disabled={pending || props.disabled} />;
}

const isDisabled = (pending: boolean, disabled: boolean) =>
  renderToStaticMarkup(
    <SendButton pending={pending} disabled={disabled}>Send</SendButton>
  ).includes(" disabled=");
console.log(isDisabled(true, false), isDisabled(false, true), isDisabled(false, false));
```

Bản sửa in `true true false`.

#### Trade-off
Caller vẫn có thể khóa nút nhưng pending luôn thắng khi `true`. Nếu cần giữ nút trong thứ tự Tab khi đang chờ, phải thiết kế lại hợp đồng tương tác và xử lý kích hoạt tương ứng.

#### Prevention
Test ma trận giữa pending và disabled do caller cung cấp. Đặt quy tắc thứ tự prop ở cạnh wrapper. Khóa nút giúp UI nhưng thao tác ghi vẫn có thể cần idempotency ở backend, xem bài 4.7.

#### Interview Answer
Tôi sẽ so trạng thái pending với thuộc tính trên DOM. Nếu props được spread sau, `false` có thể ghi đè giá trị đã tính. Tôi cho hai nguồn khóa cùng tham gia vào kết quả cuối rồi thử đủ cả hai đường.

### Case: Khu vực trợ giúp xuất hiện dù caller chủ động bỏ slot
> group: rendering | tech: component-design, react | priority: P1 | project: -

#### Scenario
Case minh họa: Trong khung chi tiết, bỏ prop `help` dùng gợi ý mặc định. Trong chế độ in, caller truyền `null` để bỏ gợi ý. Màn chỉnh sửa cung cấp chỉ dẫn riêng.

#### Symptom
Bản in vẫn chứa câu `Default help`. Màn chỉnh sửa vẫn đúng nên test chỉ chạy với nội dung có thật không phát hiện lỗi.

#### Root Cause
`help ?? defaultHelp` dùng mặc định khi prop là `undefined` hoặc `null`. Hợp đồng chỉ cho phép dùng mặc định khi thiếu prop.

#### Reproduction
Chạy từng block TSX. Kiểm ba trường hợp: thiếu prop, truyền `null` và truyền nội dung tùy chỉnh.

#### Debugging
Quan sát giá trị của `help` tại caller, rồi đi qua biểu thức chọn giá trị trong component. Xác nhận hai từ khóa đầu ra xuất hiện đúng nơi.

#### Tools
React DevTools xem props và một phép kiểm HTML tĩnh cho ba trường hợp.

#### Solution
Chọn nội dung mặc định chỉ khi `help === undefined`. Giữ `null` cho React biểu diễn vùng không có nội dung.

#### Code Before
```tsx
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

function Details({ help }: { help?: ReactNode }) {
  const defaultHelp = <small>Default help</small>;
  return <section><h3>Details</h3>{help ?? defaultHelp}</section>;
}

console.log(renderToStaticMarkup(<Details />).includes("Default help"));
console.log(renderToStaticMarkup(<Details help={null} />).includes("Default help"));
console.log(renderToStaticMarkup(<Details help={<small>Custom help</small>} />)
  .includes("Custom help"));
```

Kết quả là `true`, `true`, `true`.

#### Code After
```tsx
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

function Details({ help }: { help?: ReactNode }) {
  const defaultHelp = <small>Default help</small>;
  return <section><h3>Details</h3>{help === undefined ? defaultHelp : help}</section>;
}

console.log(renderToStaticMarkup(<Details />).includes("Default help"));
console.log(renderToStaticMarkup(<Details help={null} />).includes("Default help"));
console.log(renderToStaticMarkup(<Details help={<small>Custom help</small>} />)
  .includes("Custom help"));
```

Kết quả là `true`, `false`, `true`.

#### Trade-off
Phân biệt `undefined` và `null` cho mỗi mục đích một cách gọi rõ. Khi có nhiều trạng thái điều khiển slot, chẳng hạn mặc định, ẩn và render theo quyền, một union có tên có thể dễ đọc hơn.

#### Prevention
Ghi hợp đồng cho bỏ prop, ẩn và chèn custom content. Giữ cả ba fixture khi refactor.

#### Interview Answer
Tôi sẽ kiểm caller đã bỏ prop hay truyền `null`. Trong ví dụ này, caller muốn ẩn, nhưng `??` biến quyết định đó thành mặc định. Tôi đổi điều kiện rồi chạy lại cả bản in, bản mặc định và màn chỉnh sửa.

### Case: Thẻ thống kê tính theo quy tắc của màn đầu tiên
> group: data-consistency | tech: component-design, react | priority: P1 | project: -

#### Scenario
Case minh họa: Một thẻ đếm ban đầu chỉ dùng ở màn hoàn tất, sau đó được dùng ở tổng quan. Màn hoàn tất cần số phiếu đã xử lý. Tổng quan cần số phiếu đã tạo, kể cả phiếu còn chờ.

#### Symptom
Với một phiếu hoàn tất và một phiếu đang chờ, tổng quan ghi `All requests: 1` thay vì `2`.

#### Root Cause
Component vừa định dạng count, vừa cài phép lọc `done` của màn đầu tiên. Đổi `label` chỉ đổi lời hiển thị, còn quy tắc tính count giữ nguyên.

#### Reproduction
Chạy từng block TSX với cùng hai phiếu. Kiểm số ở thẻ tổng quan và thẻ hoàn tất.

#### Debugging
So dữ liệu nguồn với count tại điểm render. Xác định ai chịu trách nhiệm chọn tập phiếu cho từng nhãn. Đổi CSS hay nhãn không giải quyết phép lọc.

#### Tools
Fixture có nhiều trạng thái và HTML tĩnh cho cả hai call site. Đặt test riêng cho selector nếu quy tắc chọn phiếu phức tạp hơn.

#### Solution
Đưa quyết định tính count về màn. Component dùng lại chỉ nhận nhãn và số đã xác định.

#### Code Before
```tsx
import { renderToStaticMarkup } from "react-dom/server";

type RequestItem = { done: boolean };
const requests: RequestItem[] = [{ done: true }, { done: false }];

function CountCard({ label, items }: { label: string; items: RequestItem[] }) {
  return <p>{label}: {items.filter(item => item.done).length}</p>;
}

console.log(renderToStaticMarkup(<CountCard label="All requests" items={requests} />));
console.log(renderToStaticMarkup(<CountCard label="Completed" items={requests} />));
```

Hai dòng HTML lần lượt chứa `All requests: 1` và `Completed: 1`.

#### Code After
```tsx
import { renderToStaticMarkup } from "react-dom/server";

type RequestItem = { done: boolean };
const requests: RequestItem[] = [{ done: true }, { done: false }];

function CountCard({ label, count }: { label: string; count: number }) {
  return <p>{label}: {count}</p>;
}

console.log(renderToStaticMarkup(<CountCard label="All requests" count={requests.length} />));
console.log(renderToStaticMarkup(
  <CountCard label="Completed" count={requests.filter(item => item.done).length} />
));
```

Hai dòng HTML lần lượt chứa `All requests: 2` và `Completed: 1`.

#### Trade-off
View nhận input đơn giản hơn, còn các màn chịu trách nhiệm về count. Nếu ứng dụng dùng phân trang server, caller cần truyền tổng theo đúng hợp đồng của backend bởi `items.length` khi đó có thể chỉ là số phiếu trên một trang.

#### Prevention
Test hai call site với cùng fixture trộn các trạng thái. Đặt selector cạnh nghiệp vụ hoặc ở tầng có đủ dữ liệu để tính chỉ số.

#### Interview Answer
Tôi sẽ kiểm con số trước khi nó đi vào thẻ. Màn tổng quan và màn hoàn tất đang hỏi hai câu khác nhau, nhưng thẻ lại luôn đếm phiếu hoàn tất. Tôi để từng màn tính con số mình cần và thẻ chỉ lo phần hiển thị.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Component-based Design | Technical Skills + Experience | Smart Hub | Thiết lập monorepo Next.js với shared components được dùng lại giữa các feature và review frontend code. | Có minh chứng dự án | Dùng dữ kiện đó để giới thiệu phần việc. Kiến thức bổ trợ phỏng vấn về hợp đồng component, slot, cấu hình và cách chia giữa dữ liệu với trình bày. |

## english

### EN: What should stay inside a reusable table?

**VI:** Phần nào nên nằm trong một bảng dùng lại?

**Answer:** The table owns its rows, headers, and cells. A screen can decide what content goes inside each cell.

**Answer VI:** Bảng sở hữu hàng, đầu cột và ô. Màn hình có thể quyết định nội dung đặt trong từng ô.

**Vocabulary:** header /ˈhɛdɚ/ phần đầu, cell /sɛl/ ô

**Grammar:** `Its` chỉ các phần thuộc về bảng.

### EN: When is a variant a good choice?

**VI:** Khi nào variant là lựa chọn phù hợp?

**Answer:** A variant works when the component knows all the choices. For example, a notice can have an info tone or a warning tone.

**Answer VI:** Variant phù hợp khi component biết đủ mọi lựa chọn. Ví dụ, khung ghi chú có thể có tone thông tin hoặc cảnh báo.

**Vocabulary:** variant /ˈvɛriənt/ biến thể, warning /ˈwɔrnɪŋ/ cảnh báo

**Grammar:** `Or` nối hai lựa chọn trong câu.

### EN: Why would a table accept a function for a cell?

**VI:** Vì sao bảng có thể nhận một hàm để render ô?

**Answer:** The table can pass the current row to the function. The screen can then use that row to create the right content.

**Answer VI:** Bảng có thể truyền dòng hiện tại vào hàm. Màn hình dùng dòng đó để tạo nội dung phù hợp.

**Vocabulary:** current /ˈkɝənt/ hiện tại, content /ˈkɑntɛnt/ nội dung

**Grammar:** `To create` diễn đạt mục đích của việc dùng dữ liệu dòng.

### EN: How do you make a slot optional?

**VI:** Bạn thiết kế slot tùy chọn như thế nào?

**Answer:** I define what happens when the caller leaves it out. I can also let the caller pass `null` to hide the slot content.

**Answer VI:** Tôi định nghĩa hành vi khi caller bỏ prop. Tôi cũng có thể cho caller truyền `null` để ẩn nội dung slot.

**Vocabulary:** optional /ˈɑpʃənəl/ tùy chọn, hide /haɪd/ ẩn

**Grammar:** `Let + người + động từ nguyên mẫu` diễn đạt việc cho phép làm gì.

### EN: Who should decide which requests count in a summary card?

**VI:** Ai nên quyết định những yêu cầu nào được tính vào thẻ tóm tắt?

**Answer:** The screen knows the rule for its count. It sends the result and a label to the card.

**Answer VI:** Màn hình biết quy tắc đếm của mình. Nó gửi kết quả và nhãn cho thẻ.

**Vocabulary:** summary /ˈsʌməri/ tóm tắt, count /kaʊnt/ số đếm

**Grammar:** `The rule for its count` dùng `for` để chỉ quy tắc áp dụng cho số đếm.

### EN: How would you test a card with a link and a button?

**VI:** Bạn kiểm một thẻ có link và button bằng cách nào?

**Answer:** I would check the HTML first. Then I would use the keyboard to reach and activate each control on its own.

**Answer VI:** Tôi sẽ kiểm HTML trước. Sau đó tôi dùng bàn phím để tới và kích hoạt riêng từng control.

**Vocabulary:** keyboard /ˈkiˌbɔrd/ bàn phím, activate /ˈæktəˌveɪt/ kích hoạt

**Grammar:** `Each + danh từ số ít` chỉ từng phần tử trong nhóm.

## quick-review

### Key concepts

- Component dùng lại cần một hợp đồng chung. So hành vi, người sở hữu dữ liệu và phần DOM trước khi so vẻ ngoài.
- Cấu hình chọn biến thể đã định. Slot nhận nội dung. Render prop nhận dữ liệu ở vị trí render rồi trả nội dung.

### Mechanisms

- Component giữ invariant về cấu trúc và điều kiện tương tác. Caller quyết định dữ liệu, nội dung và thao tác thuộc nghiệp vụ của màn.
- Destructuring default áp dụng khi giá trị là `undefined`. `??` dùng fallback cả với `null`. Spread và prop tường minh lấy giá trị theo thứ tự ghi.
- React node thể hiện nội dung dự kiến. Cấu trúc HTML thật cần được kiểm riêng khi ghép những phần có ngữ nghĩa tương tác.

### Common mistakes

- Truyền cờ tên màn để cứu một abstraction đã giữ nhiều việc.
- Gộp `null` và `undefined` khi API phân biệt ẩn và mặc định. Dùng kiểm truthy cho nội dung có thể là số 0.
- Cho slot chèn button bên trong link, hoặc để spread ghi đè thuộc tính wrapper có trách nhiệm bảo vệ.

### Production solutions

- Tách phép chọn dữ liệu khỏi view. Kiểm cùng fixture trên hai call site có chính sách khác nhau.
- Test markup ở cấp component và hành vi bàn phím, click ở cấp giao diện.

### Interview keywords

- Composition, slot contract, render prop, finite variant, presentational component, fallback, semantic markup.

### Câu hỏi đào sâu

- Nếu muốn caller mở rộng thuộc tính của `td`, API nào vẫn cho bảng giữ đúng số ô và quyền sở hữu cấu trúc?
- Khi cần giữ kết quả cũ trong lúc refresh, view model cần thể hiện điều gì để UI vẫn có thể render nhất quán?
