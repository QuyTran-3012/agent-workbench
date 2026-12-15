# Frontend

Bắt đầu với TypeScript và JavaScript để ôn mô hình kiểu dữ liệu và cách mã thực thi trong trình duyệt. Lần theo cách React và Next.js dựng giao diện, rồi đối chiếu với cơ chế phản ứng của Vue 3, cách chia sẻ trạng thái bằng Vuex, thư viện Vuetify và cách Angular tổ chức ứng dụng. Ôn HTML và CSS/SCSS qua ngữ nghĩa, bố cục và thao tác bàn phím. Sau đó học từ đầu React Server Components để biết phần giao diện nào chạy trên máy chủ và Redux Toolkit để quản lý trạng thái dùng chung ở trình duyệt.

## TypeScript

### Là gì

TypeScript là ngôn ngữ do Microsoft phát triển, bổ sung kiểu tĩnh cho JavaScript. Trình kiểm tra kiểu phân tích mã trước khi chạy, còn các chú thích kiểu bị xóa khi phát ra JavaScript. Ví dụ dùng TypeScript 7 với chế độ `strict`.

Tài liệu chính thức: https://www.typescriptlang.org/docs/handbook/2/narrowing.html

### Dùng để làm gì

Dùng để mô hình hóa hợp đồng giữa các module và phát hiện chỗ bị ảnh hưởng khi đổi cấu trúc dữ liệu. Ở ranh giới HTTP hoặc dữ liệu lưu trữ, cần kiểm tra giá trị thực trước khi đưa vào miền đã có kiểu. JavaScript với JSDoc, tức chú thích mô tả kiểu, và `checkJs` là lựa chọn khi cần kiểm tra kiểu dần trong mã `.js`.

### Kiến thức cần học

- [ ] **Structural typing**. Tính tương thích dựa trên cấu trúc giá trị, nên hai kiểu khác tên vẫn có thể gán được nếu trường và kiểu trường phù hợp. Kiểu có nhãn riêng như `OrderId` giúp chặn việc truyền nhầm mã có cùng kiểu nền `string`.
- [ ] **`unknown` và narrowing**. Gán đầu vào chưa tin cậy kiểu `unknown`, sau đó dùng `typeof`, kiểm tra `null` và kiểm tra thuộc tính để thu hẹp kiểu theo từng nhánh. Một kiểu do hàm kiểm tra khẳng định chỉ đáng tin khi kiểm tra đủ điều kiện của kiểu đó.
- [ ] **Discriminated union và kiểm tra đủ nhánh**. Dùng một trường có giá trị cố định như `status` để gắn mỗi trạng thái với dữ liệu hợp lệ của nó. Gán giá trị còn lại vào `never` ở cuối `switch` giúp trình biên dịch báo lỗi khi một trạng thái mới chưa được xử lý.
- [ ] **Generics, `keyof` và indexed access**. Generic giữ quan hệ giữa các kiểu, chẳng hạn `K extends keyof T` giới hạn khóa hợp lệ và `T[K]` giữ đúng kiểu của giá trị tại khóa đó. Đặt generic tại nơi cần bảo toàn quan hệ này.
- [ ] **Mapped type và conditional type**. Mapped type biến đổi các trường theo một quy tắc, còn conditional type chọn kiểu dựa trên điều kiện kiểu. Conditional type với tham số kiểu đứng riêng phía trái `extends` có thể phân phối qua từng nhánh của union.
- [ ] **`satisfies` và tùy chọn kiểm tra chặt**. `satisfies` kiểm tra một biểu thức có khớp hợp đồng mà vẫn giữ kiểu suy ra của biểu thức. `noUncheckedIndexedAccess` buộc xử lý khả năng khóa hoặc chỉ số chưa có, còn `exactOptionalPropertyTypes` phân biệt trường vắng mặt với trường được gán `undefined`.

### Code ví dụ

```ts
type Result =
  | { status: 'ready'; total: number }
  | { status: 'invalid' };

function parseTotal(input: unknown): Result {
  if (typeof input === 'object' && input !== null && 'total' in input) {
    const { total } = input;
    if (typeof total === 'number' && Number.isFinite(total)) {
      return { status: 'ready', total };
    }
  }
  return { status: 'invalid' };
}

function describe(result: Result): string {
  switch (result.status) {
    case 'ready': return `Tổng ${result.total}`;
    case 'invalid': return 'Dữ liệu không hợp lệ';
    default: {
      const unhandled: never = result;
      return unhandled;
    }
  }
}

console.log(describe(parseTotal(JSON.parse('{"total":42}'))));
```
**Giải thích code:**

- `parseTotal` nhận `unknown` và chỉ lấy `total` sau khi xác nhận thuộc tính tồn tại. Kiểm tra số hữu hạn ngăn `NaN` và `Infinity` nếu hàm được gọi từ nguồn khác ngoài JSON.
- `status` giúp `describe` truy cập `total` đúng nhánh. Khi thêm một nhánh vào `Result`, phép gán vào `never` sẽ báo lỗi cho đến khi `switch` xử lý nhánh đó.

### Lỗi hay gặp

- Ép `response.json()` thành DTO, kiểu mô tả dữ liệu truyền giữa các lớp, bằng `as`. Phép ép yêu cầu trình biên dịch tin kiểu đã khai báo, nên hãy nhận `unknown` rồi kiểm tra dữ liệu và trả lỗi có nghĩa tại ranh giới.
- Dùng nhiều trường tùy chọn để biểu diễn trạng thái loại trừ nhau. Hãy chuyển thành union theo trạng thái để chặn tổ hợp vô nghĩa ngay khi viết mã.
- Tin rằng `strict` tự bật kiểm tra phần tử bị thiếu khi tra chỉ số. Hãy bật `noUncheckedIndexedAccess` và xử lý trường hợp vắng mặt tại nơi truy cập.

### Tự kiểm tra

1. Vì sao `as Order` vẫn cho phép payload sai lọt vào hàm?  
Gợi ý: Ép kiểu chỉ đổi cách trình biên dịch nhìn biểu thức, dữ liệu lúc chạy vẫn giữ nguyên.
2. Khi nào `satisfies` hữu ích cho bảng cấu hình?  
Gợi ý: Khi cần kiểm tra đủ khóa và đúng dạng giá trị nhưng vẫn muốn giữ kiểu suy ra chi tiết ở mỗi khóa.
3. Thêm trạng thái `loading` sẽ làm dòng nào báo lỗi trong ví dụ?  
Gợi ý: Phép gán vào `unhandled` vì giá trị đi vào `default` bây giờ có kiểu cụ thể khác `never`.

## JavaScript

### Là gì

JavaScript là ngôn ngữ lập trình được chuẩn hóa thành ECMAScript bởi TC39 của Ecma International. Ví dụ dùng JavaScript theo ECMAScript 2026, được đánh số theo năm, chạy trong trình duyệt hiện đại. Timer và event loop của trình duyệt thuộc môi trường chạy được WHATWG đặc tả.

Tài liệu chính thức: https://tc39.es/ecma262/2026/multipage/control-abstraction-objects.html

### Dùng để làm gì

Dùng để triển khai hành vi chạy trên trình duyệt hoặc máy chủ, từ xử lý sự kiện đến điều phối công việc bất đồng bộ. Với mã có nhiều người sửa hoặc cần kiểm tra hợp đồng tĩnh, cân nhắc TypeScript và vẫn giữ các kiểm tra lúc chạy. Liên kết điều hướng, gửi form và các tương tác HTML sẵn có thường có thể hoạt động ngay cả khi trang chưa tải JavaScript.

### Kiến thức cần học

- [ ] **Closure và thời điểm đọc dữ liệu**. Closure là hàm giữ quyền truy cập vào biến ở phạm vi khai báo của nó. Mỗi lần gọi hàm tạo một phạm vi mới, nên callback giữ biến của lần gọi đã tạo nó, dù callback chạy muộn hơn.
- [ ] **Object identity và sao chép nông**. Hai object cùng nội dung vẫn có thể khác tham chiếu. `{ ...state }` chỉ sao chép tầng ngoài, nên sửa một object lồng vẫn có thể làm bẩn snapshot mà bộ chọn hoặc cơ chế render đang dùng.
- [ ] **ES modules và side effect**. `import` dùng một liên kết sống tới tên đã được xuất, nên lần đọc sau có thể thấy giá trị mới của tên đó. Mã ở đầu module có thể tạo tác động phụ khi được nạp, chẳng hạn mở kết nối hoặc truy cập DOM, cây đối tượng của tài liệu trong trình duyệt.
- [ ] **Task và microtask**. Trong trình duyệt, handler sự kiện và callback timer chạy theo các task. Phản ứng của Promise và `queueMicrotask` chạy ở điểm kiểm tra microtask sau khi mã đồng bộ nhường quyền, trước task kế tiếp.
- [ ] **Phối hợp Promise và hủy công việc**. `Promise.all` reject khi một Promise đầu vào reject, trong khi `Promise.allSettled` đợi kết quả từng việc. Hủy công việc nền cần cơ chế riêng như `AbortController` và một API chịu lắng nghe tín hiệu hủy.
- [ ] **Race condition và giới hạn đồng thời**. Khi hai request đua nhau, phản hồi cũ có thể tới sau rồi ghi đè dữ liệu mới. Hủy request cũ, kiểm tra mã định danh trước khi ghi, hoặc dùng hàng đợi có giới hạn khi nguồn lực hữu hạn.

### Code ví dụ

```js
console.log('đồng bộ bắt đầu');
setTimeout(() => console.log('timer'), 0);
Promise.resolve().then(() => console.log('promise'));
queueMicrotask(() => console.log('microtask'));
console.log('đồng bộ kết thúc');
```
**Giải thích code:**

- Hai `console.log` đồng bộ chạy trước, dù lệnh đăng ký timer nằm giữa chúng.
- Phản ứng `then` được xếp vào hàng microtask trước callback của `queueMicrotask`, nên in `promise` rồi `microtask`.
- Timer chạy trong một task sau đó. Độ trễ `0` chỉ yêu cầu đủ điều kiện sớm, thời điểm chạy còn phụ thuộc lịch của môi trường.

### Luồng chạy

```flow
Chọn task :: Trình duyệt chạy mã đồng bộ của script hoặc handler đã được chọn
Kiểm tra microtask :: Chạy các microtask đang chờ, kể cả mục mới được thêm trong lúc xử lý
Cơ hội vẽ :: Trình duyệt có thể cập nhật giao diện nếu đến thời điểm render
Chọn task kế tiếp :: Task từ timer hoặc nguồn sự kiện đủ điều kiện có thể được chọn
```

Một chuỗi microtask tự xếp tiếp có thể làm chậm xử lý tương tác và cập nhật giao diện.

### Lỗi hay gặp

- Dùng `await items.forEach(async ...)` rồi đọc kết quả ngay. Dùng `for...of` nếu phải chạy tuần tự, hoặc `await Promise.all(items.map(...))` nếu chạy song song có giới hạn phù hợp.
- Dùng `Promise.all` và cho rằng request anh em sẽ dừng khi một request lỗi. Truyền tín hiệu hủy cho tác vụ hỗ trợ hủy và xử lý kết quả đang tới.
- Chia khối tính toán lớn thành nhiều microtask rồi chờ trình duyệt vẽ xen kẽ. Hãy phân đoạn để nhường ở mức task hoặc chuyển tính toán sang Web Worker, luồng chạy JavaScript tách khỏi luồng giao diện.

### Tự kiểm tra

1. Khi nào sao chép bằng spread vẫn làm thay đổi snapshot cũ?  
Gợi ý: Khi sửa object lồng được chia sẻ qua cùng tham chiếu.
2. Vì sao `setTimeout(..., 0)` in sau callback `then` trong ví dụ?  
Gợi ý: Hàng microtask được xử lý trước khi trình duyệt chọn task tiếp theo.
3. Khi nào dashboard nên chọn `allSettled`?  
Gợi ý: Khi từng ô có thể hiển thị độc lập và cần biết ô nào thành công hay thất bại.

## React

### Là gì

React là thư viện xây dựng giao diện từ component, tức đơn vị giao diện có đầu vào riêng, do Meta khởi tạo và nhóm React cùng cộng đồng duy trì. Ví dụ dùng React 19.

Tài liệu chính thức: https://react.dev/learn/render-and-commit

### Dùng để làm gì

Dùng khi giao diện và tương tác cần được biểu diễn theo state, tức trạng thái component ghi nhớ, và chia thành các component có thể kết hợp. Với một trang tĩnh có ít tương tác, HTML và một lượng nhỏ JavaScript thường đủ. Vue là lựa chọn tương đương nếu nhóm muốn dùng template và hệ thống theo dõi phụ thuộc phản ứng của Vue.

### Kiến thức cần học

- [ ] **State snapshot và batching**. Mỗi lần render, tức lần tính giao diện, giữ một ảnh chụp của props đầu vào và state. React có thể gom nhiều cập nhật, nên dùng dạng updater như `setCount(n => n + 1)` khi mỗi cập nhật phải đọc kết quả của lượt trước trong hàng đợi.
- [ ] **Identity và reconciliation**. React quyết định giữ hay đặt lại state dựa vào vị trí, loại component và `key` trong danh sách anh em. Dùng khóa của thực thể khi danh sách có thể đổi thứ tự, hoặc đổi `key` có chủ đích để đặt lại form.
- [ ] **Render, commit và Effect**. Render tính kết quả và cần thuần, nghĩa là không thay đổi hệ thống bên ngoài. Commit cập nhật DOM, còn Effect đồng bộ một kết nối, bộ lắng nghe hoặc hệ thống khác với trạng thái đã commit.
- [ ] **Cleanup và dependency**. Khi phụ thuộc của Effect đổi, React dọn hiệu ứng cũ trước khi thiết lập hiệu ứng mới. Chu kỳ thiết lập và dọn thêm trong Strict Mode ở môi trường phát triển giúp phát hiện đoạn kết nối bị rò rỉ.
- [ ] **Cập nhật ưu tiên và memoization**. `useDeferredValue` cho một phần UI tạm dùng giá trị cũ khi phần mới đang render. `memo` có thể giúp danh sách nặng bỏ qua lần render khi props ổn định, nên đo bằng Profiler, công cụ ghi thời gian render, trước khi thêm.
- [ ] **Nguồn state và phạm vi Context**. Để state gần nơi ghi và tính dữ liệu dẫn xuất trong render. Context truyền dữ liệu xuống cây component, và các consumer đọc context sẽ cập nhật khi giá trị provider đổi, kể cả khi được bọc `memo`.

### Code ví dụ

Ví dụ dùng JSX, cú pháp mô tả cây giao diện trong mã JavaScript hoặc TypeScript.

```tsx
import { memo, useDeferredValue, useState } from 'react';

const labels = ['React', 'Vue', 'Angular'];
const Results = memo(function Results({ query }: { query: string }) {
  const matches = labels.filter(label => label.toLowerCase().includes(query));
  return <ul>{matches.map(label => <li key={label}>{label}</li>)}</ul>;
});

export default function Search() {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  return (
    <section aria-label="Tìm thư viện">
      <label>
        Từ khóa
        <input value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <div aria-busy={query !== deferred}>
        <Results query={deferred.trim().toLowerCase()} />
      </div>
    </section>
  );
}
```
**Giải thích code:**

- `query` cập nhật trực tiếp theo thao tác gõ, còn `deferred` có thể tạm giữ giá trị cũ để ưu tiên phản hồi của input.
- `Results` chỉ nhận một chuỗi. `memo` giúp bỏ qua render danh sách nếu chuỗi lọc vẫn như cũ, còn `aria-busy` báo vùng kết quả đang cập nhật cho công nghệ hỗ trợ.
- Danh sách nhỏ để dễ chạy thử. Trong ứng dụng, kiểm tra chi phí danh sách thật bằng Profiler trước khi áp dụng.

### Luồng chạy

```flow
Yêu cầu cập nhật :: Setter xếp cập nhật state vào hàng đợi
Render :: React gọi component để tính cây giao diện từ snapshot hiện tại
Commit :: React áp thay đổi cần thiết lên DOM
Đồng bộ Effect :: React dọn Effect cũ nếu cần rồi chạy thiết lập cho giao diện đã commit
```

Render đang tính có thể bị làm lại hoặc bỏ dở. Nếu cây chưa được commit thì Effect của lần render đó chưa chạy.

### Lỗi hay gặp

- Dùng Effect và state phụ để lưu danh sách lọc. Hãy tính trong render để bỏ lần cập nhật thứ hai và tránh dữ liệu dẫn xuất chậm một nhịp.
- Dùng chỉ số mảng làm `key` trong danh sách có thể sắp xếp lại. Hãy dùng mã định danh ổn định để giữ state đúng hàng.
- Thêm prop dạng object mới ở mỗi render cho component `memo`. Hãy truyền các trường đơn giản cần dùng hoặc ổn định tham chiếu khi đã đo thấy vấn đề.
- Tắt cảnh báo dependency để Effect chỉ chạy một lần. Hãy thiết kế Effect quanh đúng tài nguyên cần đồng bộ và thực hiện cleanup đối xứng.

### Tự kiểm tra

1. Khi nào đổi `key` là cách đặt lại state hợp lý?  
Gợi ý: Khi chuyển sang thực thể khác và toàn bộ state của form cũ phải được bỏ.
2. Vì sao gọi setter hai lần với `count + 1` có thể chỉ tăng một đơn vị?  
Gợi ý: Cả hai lời gọi cùng đọc snapshot cũ, còn dạng updater đọc kết quả đang chờ của lượt trước.
3. Vì sao `useDeferredValue` vẫn có thể gửi request theo mọi lần gõ?  
Gợi ý: Nó điều phối render, còn gom hoặc hủy request cần logic riêng.

## Next.js

### Là gì

Next.js là framework React do Vercel phát triển, cung cấp định tuyến, render và tích hợp máy chủ. Ví dụ dùng Next.js 16 với App Router, bộ định tuyến dựa trên thư mục `app/`, và bật Cache Components để phối hợp phần đã kết xuất sẵn với phần cần tính ở mỗi request.

Tài liệu chính thức: https://nextjs.org/docs/app/api-reference/directives/use-cache

### Dùng để làm gì

Dùng khi một ứng dụng React cần định tuyến lồng nhau, HTML ban đầu do máy chủ render, hoặc cần xử lý truy vấn và thay đổi dữ liệu sát giao diện. Với một ứng dụng nội bộ dùng API độc lập, không cần render máy chủ và chỉ triển khai tệp tĩnh, React với Vite và React Router có thể đủ.

### Kiến thức cần học

- [ ] **Route segment và ranh giới dữ liệu**. Mỗi đoạn đường dẫn có thể có `layout`, `page`, `loading` hoặc `error` riêng. Đặt dữ liệu cần cho từng nhánh ở gần nơi đọc để layout dùng chung vẫn có thể giữ ổn định khi điều hướng.
- [ ] **Server Component, Client Component và Route Handler**. Trang App Router mặc định là Server Component và có thể gọi thẳng lớp dữ liệu. Dùng Client Component cho state tương tác, và dùng Route Handler, tức endpoint HTTP riêng, khi phục vụ webhook hoặc client bên ngoài.
- [ ] **Kết xuất sẵn, render theo request và streaming**. Với Cache Components, phần tĩnh có thể được chuẩn bị trước, còn phần phụ thuộc request nằm dưới `Suspense`, ranh giới cho phép gửi giao diện dự phòng sớm trong lúc chờ nội dung.
- [ ] **Cache key, lifetime và tag**. Cache key nhận diện dữ liệu có thể dùng chung, lifetime đặt lịch dùng lại và làm mới, còn tag gom các mục cache để vô hiệu hóa. Vạch rõ dữ liệu công khai và dữ liệu phụ thuộc danh tính trước khi chọn phạm vi cache.
- [ ] **Vô hiệu hóa sau thay đổi dữ liệu**. `updateTag` dùng trong Server Action, tức hàm máy chủ được gọi từ giao diện, để lần đọc kế tiếp đợi dữ liệu mới. `revalidateTag(tag, 'max')` cho phép dùng giá trị cũ trong khi làm mới nền, phù hợp khi chấp nhận độ trễ đồng bộ.
- [ ] **Nhiều lớp cache khi vận hành**. Cache dữ liệu trên máy chủ, cache điều hướng trên client và cache HTTP ở CDN, mạng phân phối nội dung, có vòng đời khác nhau. Khi triển khai nhiều máy chủ, kiểm tra kho lưu và cơ chế truyền thông tin vô hiệu hóa giữa các máy.

### Code ví dụ

Trong dự án App Router, bật Cache Components ở `next.config.ts`.

```ts
import type { NextConfig } from 'next';

const config: NextConfig = { cacheComponents: true };
export default config;
```
**Giải thích code:**

- `cacheComponents: true` bật cơ chế cho phép đánh dấu hàm hoặc component là có thể cache bằng chỉ thị `'use cache'`.

Đặt ví dụ sau vào `app/page.tsx`.

```tsx
import { cacheLife, cacheTag } from 'next/cache';

async function readPublicSnapshot() {
  'use cache';
  cacheLife('minutes');
  cacheTag('public-snapshot');
  return { generatedAt: new Date().toISOString() };
}

export default async function Page() {
  const snapshot = await readPublicSnapshot();
  return <p>Ảnh chụp lúc <time dateTime={snapshot.generatedAt}>{snapshot.generatedAt}</time></p>;
}
```
**Giải thích code:**

- `readPublicSnapshot` minh họa dữ liệu dùng chung bằng thời điểm tạo. Nếu kết quả được lấy từ cache, thời điểm hiển thị vẫn là thời điểm tạo bản đang dùng.
- `cacheLife('minutes')` chọn cấu hình vòng đời có sẵn, còn `cacheTag` đặt tên nhóm để ứng dụng có thể vô hiệu hóa sau khi dữ liệu nguồn thay đổi.
- `Page` đọc dữ liệu trực tiếp từ hàm phía máy chủ. Thuộc tính `dateTime` lưu thời điểm ở dạng máy đọc được.

### Luồng chạy

```flow
Khớp route :: App Router chọn page và các layout của đoạn đường dẫn
Chuẩn bị nội dung :: Next.js dùng lại phần có thể lấy từ cache hoặc chạy mã cần thiết trên máy chủ
Gửi HTML và dữ liệu React :: Lần truy cập đầu nhận HTML để hiển thị sớm cùng dữ liệu để React khôi phục cây
Hydrate phần tương tác :: Trình duyệt gắn xử lý sự kiện vào Client Component đã có HTML
Điều hướng tiếp :: App Router có thể dùng dữ liệu đã tải trước và chỉ cập nhật các đoạn route thay đổi
```

Khi đi qua `Suspense`, nội dung dự phòng có thể hiển thị trước. Ranh giới lỗi thích hợp của đoạn route xử lý lỗi render trong nhánh của nó.

### Lỗi hay gặp

- Dùng cùng một cache cho dữ liệu phụ thuộc phiên đăng nhập. Hãy tách phần công khai khỏi phần cá nhân hóa và kiểm tra quyền tại nơi truy cập dữ liệu.
- Gọi endpoint nội bộ chỉ để Server Component đọc DB. Hãy chia sẻ hàm truy vấn và dành endpoint cho bên thực sự cần hợp đồng HTTP.
- Gọi `router.refresh()` rồi kỳ vọng cache dữ liệu máy chủ tự hết hạn. Hãy vô hiệu hóa đúng tag hoặc đường dẫn ở lớp máy chủ khi thay đổi dữ liệu.
- Gộp tất cả truy vấn vào layout chung khiến cả nhánh phải chờ. Hãy chuyển truy vấn về đoạn sử dụng và đặt `Suspense` quanh phần có thể tải độc lập.

### Tự kiểm tra

1. Vì sao một bảng có thể vẫn cũ sau khi đổi dữ liệu và điều hướng lại?  
Gợi ý: Lần đọc có thể dùng lại cache dữ liệu hoặc cache điều hướng, nên truy vết lớp đang phục vụ kết quả.
2. Khi nào chọn `updateTag` sau khi người dùng gửi form?  
Gợi ý: Khi lần đọc kế tiếp cần thấy ngay kết quả vừa ghi.
3. Đặt truy vấn chậm ở đâu để phần khung xuất hiện trước?  
Gợi ý: Đặt nó trong nhánh component dưới `Suspense`, giữ phần khung ngoài ranh giới chờ.

## Vue 3

### Là gì

Vue là framework giao diện do Evan You khởi tạo, được nhóm Vue và cộng đồng phát triển. Composition API là nhóm API để tổ chức logic theo tính năng và kết hợp state phản ứng trong các hàm. Ví dụ dùng Vue 3, từ 3.5 trở lên đối với hành vi destructure props được đề cập.

Tài liệu chính thức: https://vuejs.org/api/reactivity-core.html

### Dùng để làm gì

Dùng Composition API khi một component có nhiều phần logic cần tách hoặc tái sử dụng, chẳng hạn lọc dữ liệu và truy vấn theo từ khóa. Options API là lựa chọn khi bảo trì component cũ ít logic hoặc nhóm đã có quy ước ổn định theo `data`, `computed` và `methods`.

### Kiến thức cần học

- [ ] **`ref`, `reactive` và theo dõi truy cập**. `ref` bọc giá trị trong `.value`, còn `reactive` dùng `Proxy` để theo dõi truy cập thuộc tính. Destructure một trường nguyên thủy từ `reactive` làm mất liên kết, trừ khi chuyển trường đó thành ref bằng `toRef` hoặc `toRefs`.
- [ ] **Props phản ứng trong `<script setup>`**. Từ Vue 3.5, trình biên dịch giữ tính phản ứng cho biến được destructure trực tiếp từ `defineProps` trong cùng khối. Truyền getter `() => id` vào `watch` hoặc composable để nơi nhận có thể đọc lại khi nguồn đổi.
- [ ] **`computed`, `watch` và `watchEffect`**. `computed` lưu kết quả dẫn xuất cho đến khi phụ thuộc đổi. `watch` có nguồn rõ ràng và thích hợp cho tác động phụ, còn `watchEffect` theo dõi những gì nó đọc đồng bộ, kể cả trước điểm `await` đầu tiên.
- [ ] **Lịch cập nhật và cleanup**. Vue gom nhiều thay đổi vào một đợt cập nhật DOM. Dùng `flush: 'post'` nếu watcher cần DOM của component sau cập nhật, và đăng ký cleanup ngay khi tạo tài nguyên có thể bị thay thế.
- [ ] **Composable và quyền sở hữu state**. Composable là hàm đóng gói logic có tính phản ứng, thường trả về các ref và hàm thao tác. Khởi tạo state bên trong hàm nếu mỗi nơi gọi cần một bản riêng, đồng thời dọn bộ lắng nghe hoặc timer theo vòng đời nơi sở hữu.
- [ ] **`shallowRef` cho dữ liệu lớn**. Đọc dữ liệu lồng trong `shallowRef` tránh theo dõi sâu khi dùng dữ liệu bất biến hoặc thư viện bên ngoài. Thay `.value` bằng tham chiếu gốc mới để báo cập nhật.

### Code ví dụ

```vue
<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const typed = ref('');
const settled = ref('');
const labels = ['Vue', 'React', 'Angular'];
const matches = computed(() =>
  labels.filter(label => label.toLowerCase().includes(settled.value)),
);

watch(typed, (value, _oldValue, onCleanup) => {
  const timer = setTimeout(() => {
    settled.value = value.trim().toLowerCase();
  }, 250);
  onCleanup(() => clearTimeout(timer));
});
</script>

<template>
  <label>Từ khóa <input v-model="typed" /></label>
  <ul><li v-for="label in matches" :key="label">{{ label }}</li></ul>
</template>
```
**Giải thích code:**

- `v-model` cập nhật `typed` khi nhập. `watch` đặt timer để chỉ đồng bộ `settled` sau khi người dùng ngừng gõ một lúc.
- `onCleanup` hủy timer cũ trước lần chạy watcher tiếp theo và khi watcher dừng. `computed` chỉ cần tính danh sách khi `settled` thực sự đổi.

### Luồng chạy

```flow
Đọc nguồn :: Lần render hoặc computed đọc ref để Vue ghi nhận phụ thuộc
Ghi nguồn :: Sự kiện cập nhật ref và đánh dấu phần phụ thuộc cần cập nhật
Xử lý hàng đợi :: Vue gom cập nhật, chạy watcher theo lịch và tính lại dữ liệu dẫn xuất khi được đọc
Cập nhật DOM :: Vue áp thay đổi rồi chạy watcher được cấu hình flush post
```

Watcher đồng bộ với `flush: 'sync'` chạy ngay khi giá trị đổi, nên cần tránh dùng cho nguồn có thể bị sửa liên tục trong cùng đợt.

### Lỗi hay gặp

- Dùng `watch(props.id, ...)` với `id` là giá trị nguyên thủy. Hãy truyền `() => props.id` để watcher theo dõi lần đọc.
- Đọc DOM ngay sau khi gán ref rồi đo kích thước cũ. Hãy chờ `nextTick()` hoặc dùng watcher với `flush: 'post'`.
- Dùng watcher sâu trên một cây dữ liệu lớn chỉ để theo dõi một cờ. Hãy theo dõi getter của đúng trường cần dùng.
- Để timer hoặc request cũ ghi đè kết quả mới. Hãy dọn hoặc hủy công việc cũ trong callback cleanup.

### Tự kiểm tra

1. Vì sao `watchEffect(async () => ...)` có thể bỏ qua một ref chỉ đọc sau `await`?  
Gợi ý: Việc thu thập phụ thuộc của `watchEffect` chỉ diễn ra trong phần thực thi đồng bộ.
2. Khi nào dùng `computed` để thay cho `watch`?  
Gợi ý: Khi chỉ cần tạo một giá trị từ state khác, ví dụ danh sách đã lọc.
3. `shallowRef` cần cập nhật thế nào khi thay một phần tử trong mảng lớn?  
Gợi ý: Tạo mảng mới và gán lại `.value` để phát tín hiệu đổi ở tầng gốc.

## Vuex

### Là gì

Vuex là thư viện quản lý state tập trung do nhóm Vue phát triển. Ví dụ dùng Vuex 4 với Vue 3. Pinia là thư viện kế nhiệm được tài liệu Vuex khuyến nghị cho ứng dụng mới.

Tài liệu chính thức: https://vuex.vuejs.org/

### Dùng để làm gì

Dùng khi bảo trì ứng dụng có state chia sẻ và cần truy vết nơi ghi vào store, tức nơi chứa trạng thái chung. Trạng thái mở của một menu thường để tại component, còn bộ lọc cần chia sẻ qua URL thì đặt ở router. Với tính năng mới cần store toàn ứng dụng, Pinia là lựa chọn chính và có thể đưa vào dần trong lúc di chuyển từng module.

### Kiến thức cần học

- [ ] **State, getter, mutation và action**. State là dữ liệu gốc, getter đọc dữ liệu dẫn xuất, mutation ghi đồng bộ qua `commit`, còn action điều phối việc bất đồng bộ qua `dispatch`. Đặt thay đổi vào mutation giúp khi xem lịch sử có thể gắn thay đổi với sự kiện cụ thể.
- [ ] **Module và namespace**. Module chia store theo miền và có state riêng. `namespaced: true` đặt getter, action và mutation dưới tiền tố module để hai miền có thể cùng đặt tên `load`.
- [ ] **Thời điểm hoàn tất và lỗi**. `dispatch` trả Promise theo công việc action trả về. Hãy chờ hoặc trả Promise của request, ghi trạng thái kết thúc và để giao diện nhận được lỗi khi thao tác thất bại.
- [ ] **Strict mode và snapshot**. Strict mode phát hiện ghi trực tiếp vào state ngoài mutation bằng trình theo dõi sâu và đồng bộ. Dùng trong môi trường phát triển để tìm nguồn ghi sai, vì theo dõi toàn cây có chi phí ở môi trường chạy thật.
- [ ] **Store theo request trong SSR**. SSR là bước render HTML trên máy chủ, khi đó mỗi request cần store riêng để tách state người dùng và tránh dữ liệu của lần render này xuất hiện trong lần khác. Chỉ chuyển sang client phần dữ liệu được phép công khai cho phiên đó.
- [ ] **Di chuyển sang Pinia**. Quy đổi từng module theo miền thành store, chuyển logic mutation thành action hoặc phép gán có chủ đích, rồi đổi lần lượt component tiêu thụ. Chọn một nguồn ghi cho mỗi miền trong giai đoạn hai thư viện cùng tồn tại.

### Code ví dụ

```js
import { createStore } from 'vuex';

const store = createStore({
  strict: true,
  modules: {
    inventory: {
      namespaced: true,
      state: () => ({ rows: [] }),
      getters: {
        total: state => state.rows.length,
      },
      mutations: {
        replaceRows(state, rows) { state.rows = rows; },
      },
      actions: {
        async load({ commit }, readRows) {
          const rows = await readRows();
          commit('replaceRows', rows);
        },
      },
    },
  },
});

await store.dispatch('inventory/load', async () => [{ id: 'item-1' }]);
console.log(store.getters['inventory/total']);
```
**Giải thích code:**

- Chạy dưới dạng ES module với `vue` và `vuex` đã cài. `inventory/load` gọi action trong namespace `inventory`, dùng hàm đọc giả lập để ví dụ chạy độc lập.
- Action chờ dữ liệu rồi gọi mutation nội bộ `replaceRows`. Sau `await` ở nơi gọi, getter `inventory/total` đọc state đã được ghi và trả `1`.

### Luồng chạy

```flow
Dispatch :: Component gửi tên action theo namespace và dữ liệu đầu vào
Chờ nguồn dữ liệu :: Action chờ công việc bất đồng bộ hoàn tất
Commit :: Mutation ghi state đồng bộ sau khi đã có dữ liệu hợp lệ
Thông báo phụ thuộc :: Getter và component liên quan đọc trạng thái mới theo lịch cập nhật của Vue
```

Nếu nguồn đọc reject trong ví dụ, `dispatch` reject và giữ nguyên danh sách trước đó. Ứng dụng có thể lưu trạng thái lỗi trong một mutation riêng khi nhiều nơi cùng cần đọc.

### Lỗi hay gặp

- Sửa đối tượng lấy từ store bằng `v-model` trực tiếp. Hãy dùng state tạm cho form hoặc setter gọi mutation có tên rõ ràng.
- Chạy request bên trong mutation. Hãy chờ request ở action và chỉ commit kết quả đã sẵn sàng.
- Tạo một store ở phạm vi module cho mọi SSR request. Hãy gọi hàm tạo store riêng khi tạo mỗi ứng dụng phía máy chủ.
- Để Vuex và Pinia cùng ghi dữ liệu cho một miền trong lúc di chuyển. Hãy đổi quyền sở hữu và các nơi tiêu thụ theo từng miền.

### Tự kiểm tra

1. Sau `await dispatch`, khi nào có thể đọc state đã tải?  
Gợi ý: Khi action chờ hoặc trả công việc tải và commit trước khi hoàn tất.
2. Vì sao bật strict mode có thể đắt với store lớn?  
Gợi ý: Nó theo dõi sâu và đồng bộ để bắt mọi thay đổi ngoài mutation.
3. Tại sao gọi `commit('replaceRows', rows)` trong action mà không cần tiền tố?  
Gợi ý: `commit` trong ngữ cảnh module namespaced mặc định xử lý tên cục bộ.

## Vuetify

### Là gì

Vuetify là thư viện component Vue theo Material Design do nhóm Vuetify phát triển. Ví dụ dùng Vuetify 4 với Vue 3.

Tài liệu chính thức: https://vuetifyjs.com/components/data-tables

### Dùng để làm gì

Dùng khi muốn một hệ thống Vue đồng bộ từ theme, bố cục ứng dụng đến form, overlay và bảng. Với dashboard hoặc ứng dụng nội bộ cũng có thể chọn Element Plus nếu ưu tiên bộ component và quy ước của nó. Giao diện nhận diện riêng, ít phụ thuộc kiểu Material, có thể dùng các component headless cùng theme tự xây.

### Kiến thức cần học

- [ ] **Plugin, app layout và overlay**. Plugin Vuetify cấp theme, cấu hình mặc định và các dịch vụ dùng chung. App layout phân bổ chỗ cho vùng điều hướng và nội dung, còn overlay như dialog có vòng đời hiển thị và quản lý focus riêng.
- [ ] **Theme theo vai trò và default props**. Định nghĩa màu theo vai trò như `primary` và `surface` để nhiều component đổi theo một nguồn. Dùng mặc định khi giá trị là quy ước chung và giữ prop cục bộ cho ngoại lệ.
- [ ] **Props điều khiển và slot**. Với `v-model:page`, component cha đọc và ghi được trang hiện tại. Tùy biến cell qua slot khi cần đổi nội dung, đồng thời giữ nhãn cột và hành vi điều hướng của bảng.
- [ ] **`VDataTable`, `VDataTableServer` và bảng ảo**. Chọn bảng thường khi có đủ dữ liệu để xử lý ở client, bảng server khi API trả một trang và tổng, và bảng ảo khi nút thắt nằm ở số lượng hàng render. Mô hình dữ liệu quyết định loại bảng cần dùng.
- [ ] **Quản lý phản hồi chồng lấn và lỗi**. Với `update:options`, một lần đổi trang hoặc sort mới có thể đến trước response trước đó. Hủy request cũ hoặc gắn mã truy vấn để giữ đúng kết quả, trạng thái tải và thông báo lỗi.
- [ ] **Nâng phiên bản và kiểm tra UI quan trọng**. Kiểm tra thay đổi về CSS, API component và layout trong hướng dẫn nâng phiên bản. Ưu tiên xác nhận các kịch bản có menu, dialog, responsive và theme riêng vì lỗi ở các vùng này thường phụ thuộc cấu hình toàn app.

### Code ví dụ

Đặt component trong ứng dụng Vue đã cài plugin Vuetify 4, nạp `vuetify/styles` và có `VApp` ở gốc. Dữ liệu bên dưới giả lập một API phân trang.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import { VDataTableServer } from 'vuetify/components';

const stock = [
  { id: 'p1', name: 'Bàn phím' },
  { id: 'p2', name: 'Chuột' },
  { id: 'p3', name: 'Màn hình' },
];
const headers = [{ title: 'Sản phẩm', key: 'name', sortable: false }];
const page = ref(1);
const pageSize = ref(2);
const items = computed(() => {
  const start = (page.value - 1) * pageSize.value;
  return stock.slice(start, start + pageSize.value);
});
</script>

<template>
  <VDataTableServer
    v-model:page="page" v-model:items-per-page="pageSize"
    :items-per-page-options="[2, 3]" :headers="headers"
    :items="items" :items-length="stock.length" item-value="id"
  />
</template>
```
**Giải thích code:**

- Hai `v-model` giúp dữ liệu tính lại khi người dùng đổi trang hoặc số hàng mỗi trang. `item-value="id"` giữ danh tính cho mỗi bản ghi.
- `items` chỉ chứa lát dữ liệu của trang hiện tại trong khi `items-length` là tổng của cả tập. Khi tích hợp API, hai giá trị lần lượt lấy từ trường danh sách và trường tổng trong response.

### Luồng chạy

```flow
Đổi tùy chọn :: Người dùng đổi trang, số hàng hoặc thứ tự sắp xếp
Cập nhật truy vấn :: Component cha lấy tùy chọn mới và gửi truy vấn phân trang tới API
Chờ dữ liệu :: Bảng hiển thị trạng thái tải khi request đang chạy
Áp kết quả :: Component cha cập nhật danh sách và tổng từ response của truy vấn mới nhất
Render trang :: Bảng hiển thị đúng tập hàng và tính điều hướng từ tổng kết quả
```

Nếu request lỗi, kết thúc trạng thái tải và giữ thông tin truy vấn để có thể thử lại. Nếu bộ lọc làm trang hiện tại vượt phạm vi, đưa trang về giá trị hợp lệ rồi tải lại.

### Lỗi hay gặp

- Truyền số hàng của trang hiện tại vào `items-length`. Hãy dùng tổng số hàng thỏa bộ lọc để bộ phân trang tính đúng số trang.
- Đổi bộ lọc nhưng giữ số trang cao từ kết quả cũ. Hãy đặt lại trang khi đổi truy vấn làm thay đổi tập kết quả.
- Bắt đầu hai request và để response tới sau luôn thắng. Hãy hủy phiên cũ hoặc kiểm tra khóa truy vấn trước khi ghi.
- Tùy biến toàn bộ nội dung hàng chỉ để thêm một nhãn trạng thái. Hãy dùng slot của cột để giữ cấu trúc và hành vi mặc định.

### Tự kiểm tra

1. Khi API trả 20 hàng trong tổng số 86, `items-length` nhận bao nhiêu?  
Gợi ý: Nhận 86 để bảng tính điều hướng trên cả tập.
2. Trường hợp nào chọn bảng ảo thay vì bảng server?  
Gợi ý: Khi dữ liệu đã có ở client và chi phí chính là render quá nhiều hàng cùng lúc.
3. Khi đổi sort và trang trong cùng đợt, phần nào quyết định thứ tự toàn tập dữ liệu?  
Gợi ý: Máy chủ áp dụng sort trước khi cắt trang theo truy vấn.

## Angular

### Là gì

Angular là framework ứng dụng web do nhóm Angular tại Google và cộng đồng phát triển. Nó tích hợp template, định tuyến, dependency injection để cấp đối tượng phụ thuộc và công cụ build để tạo bản chạy. Ví dụ dùng Angular 22 với standalone component, tức component khai báo trực tiếp phụ thuộc dùng trong template.

Tài liệu chính thức: https://angular.dev/guide/signals

### Dùng để làm gì

Dùng khi ứng dụng dài hạn có nhiều màn hình và cần chuẩn chung cho cấu trúc tính năng, biểu mẫu, định tuyến và kiểm thử. Với một widget nhúng hoặc một trang ít tương tác, Vue với cấu hình tối thiểu hoặc Web Components có thể giảm phần framework phải mang theo.

### Kiến thức cần học

- [ ] **Standalone API và ranh giới route**. Khai báo phụ thuộc template ở `imports` của component. Dùng lazy loading, tức tải mã khi vào route tương ứng, để tách tính năng và giảm mã cần lúc khởi động.
- [ ] **Dependency injection và phạm vi provider**. Angular cấp service theo cây injector, tức nơi tìm và tạo đối tượng phụ thuộc. Provider ở root dùng chung toàn ứng dụng, còn provider tại component hoặc route có thể tạo phạm vi riêng cho tính năng.
- [ ] **Signals và computed**. Signal chứa giá trị và ghi nhận nơi đọc nó. `computed` ghi nhớ giá trị dẫn xuất và chỉ theo dõi các signal đã thực sự được đọc trong lần tính gần nhất.
- [ ] **Change detection và OnPush**. Change detection đồng bộ template với trạng thái. Angular theo dõi signal được đọc trong template và có thể đánh dấu view `OnPush` cần kiểm tra khi signal đổi, đồng thời bỏ qua các nhánh đủ điều kiện vẫn sạch.
- [ ] **RxJS và vòng đời subscription**. `Observable` biểu diễn luồng giá trị theo thời gian. Dùng `switchMap` cho tìm kiếm chỉ quan tâm truy vấn mới nhất và `AsyncPipe` hoặc `takeUntilDestroyed` để đăng ký kết thúc theo vòng đời phù hợp.
- [ ] **Biểu mẫu, tải dữ liệu và kiểm thử ranh giới**. Xác định validator đồng bộ, validator bất đồng bộ và các trạng thái đang chờ hoặc lỗi. Kiểm tra qua thao tác người dùng và hợp đồng HTTP để phát hiện vấn đề chuyển trạng thái hay phản hồi cũ tới muộn.

### Code ví dụ

```ts
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="addOne()">Thêm một</button>
    <p>Số lượng {{ quantity() }}, tổng {{ total() }}</p>
  `,
})
class InventoryComponent {
  readonly quantity = signal(1);
  readonly total = computed(() => this.quantity() * 12);

  addOne() { this.quantity.update(quantity => quantity + 1); }
}

void bootstrapApplication(InventoryComponent);
```
**Giải thích code:**

- Đặt đoạn trên vào điểm vào của dự án Angular với `<app-root>` trong HTML. `bootstrapApplication` khởi động từ component standalone.
- `quantity.update` ghi số lượng mới. `total` là giá trị dẫn xuất được tính từ `quantity`, còn template gọi các signal để Angular ghi nhận phụ thuộc của view.

### Luồng chạy

```flow
Gắn template :: Angular khởi tạo component và ghi nhận những signal được đọc trong view
Tiếp nhận tương tác :: Handler gọi update để ghi tín hiệu mới
Lên lịch kiểm tra :: Angular đánh dấu view liên quan và đưa cập nhật vào đợt kiểm tra
Đọc giá trị :: Template đọc signal và giá trị dẫn xuất cần tính lại
Cập nhật DOM :: Angular đồng bộ các binding đổi giá trị vào giao diện
```

Nếu một `computed` có nhánh điều kiện, lần tính mới có thể thôi theo dõi signal của nhánh không còn được đọc.

### Lỗi hay gặp

- Sửa trực tiếp object trong signal rồi giữ nguyên tham chiếu. Hãy trả object mới từ `update` để phát hiện thay đổi theo cơ chế so sánh mặc định.
- Dùng `effect` để sao chép giá trị dẫn xuất vào một signal khác. Hãy dùng `computed` để mô hình hóa quan hệ và tránh vòng lặp ghi.
- Đăng ký `Observable` bằng `subscribe` rồi quên dọn khi rời route. Hãy dùng `AsyncPipe` hoặc gắn việc hủy vào vòng đời thích hợp.
- Cấp provider cục bộ cho service cần dùng chung. Hãy kiểm tra phạm vi injector và chọn nơi cung cấp dựa trên quyền sở hữu state.

### Tự kiểm tra

1. Vì sao `OnPush` vẫn cập nhật khi `quantity` đổi trong ví dụ?  
Gợi ý: Template đã đọc signal, nên Angular biết view này phụ thuộc vào nó.
2. Khi nào `switchMap` phù hợp hơn việc xử lý mọi response độc lập?  
Gợi ý: Khi truy vấn mới thay thế truy vấn cũ, chẳng hạn tìm kiếm mỗi lần đổi từ khóa.
3. Provider ở route mang lại điều gì cho một service chứa bộ lọc của tính năng?  
Gợi ý: Nó giới hạn nơi chia sẻ instance theo nhánh định tuyến của tính năng.

## HTML

### Là gì

HTML là ngôn ngữ đánh dấu để mô tả cấu trúc và ý nghĩa nội dung. WHATWG duy trì HTML Living Standard, bản tiêu chuẩn cập nhật liên tục, nên ví dụ theo tiêu chuẩn hiện hành và không có số major riêng.

Tài liệu chính thức: https://html.spec.whatwg.org/multipage/forms.html

### Dùng để làm gì

Dùng HTML ngữ nghĩa để trình duyệt và công nghệ hỗ trợ nhận biết nội dung, luồng điều hướng và điều khiển. Dùng CSS cho trình bày và dùng JavaScript khi cần hành vi vượt khả năng phần tử gốc. JSX hoặc template framework là lựa chọn để sinh cùng cấu trúc HTML khi giao diện có dữ liệu động.

### Kiến thức cần học

- [ ] **Semantics và cây trợ năng**. Semantic HTML gán ý nghĩa cho nội dung qua phần tử như `nav`, `main`, `button` và `a`. Trình duyệt chuyển ngữ nghĩa thành cây trợ năng để công nghệ hỗ trợ biết tên, vai trò và trạng thái của phần tử.
- [ ] **Accessible name, label và focus**. Tên truy cập mô tả điều khiển mà trình đọc màn hình sẽ công bố. Kết nối `label` bằng `for` và `id`, ưu tiên thứ tự focus theo DOM, và dùng nhãn tường minh khi có nhiều vùng cùng vai trò.
- [ ] **Form, tên trường và submitter**. Trình duyệt gửi các control đủ điều kiện theo thuộc tính `name`, và có thể thêm tên cùng giá trị của nút đã gửi form. `id` kết nối nhãn hoặc hỗ trợ truy cập DOM, còn `name` tham gia hợp đồng dữ liệu.
- [ ] **Constraint validation và progressive enhancement**. Kiểm tra ràng buộc như `required` hoặc `type="email"` giúp người dùng sửa sớm, còn máy chủ phải kiểm tra lại dữ liệu nhận được. Progressive enhancement giữ thao tác cơ bản hoạt động bằng HTML rồi bổ sung JavaScript khi có.
- [ ] **Tài nguyên responsive và ưu tiên tải**. `srcset` kết hợp `sizes` cho trình duyệt chọn kích thước ảnh theo chỗ hiển thị và mật độ điểm ảnh. Khai báo `width` và `height` để dành tỷ lệ trước khi tải, và cân nhắc tránh tải lười với ảnh chính ở đầu trang.
- [ ] **Điều khiển gốc có quản lý focus**. `dialog.showModal()` đưa dialog lên lớp trên cùng và làm nội dung bên ngoài trở nên bất hoạt. Khi thêm dialog, kiểm tra điểm focus đầu tiên, cơ chế đóng bằng bàn phím và điều khiển được nhận lại focus.

### Code ví dụ

Lưu ví dụ thành một tệp HTML và mở qua máy chủ tĩnh. Gửi form để xem chuỗi truy vấn trên URL.

```html
<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8">
    <title>Tìm tài liệu</title>
  </head>
  <body>
    <main>
      <h1>Tìm tài liệu</h1>
      <form method="get" role="search" aria-label="Tìm tài liệu">
        <label for="query">Từ khóa</label>
        <input id="query" name="q" type="search" required>
        <button type="submit" name="scope" value="docs">Tìm</button>
      </form>
    </main>
  </body>
</html>
```
**Giải thích code:**

- `lang="vi"` khai báo ngôn ngữ trang, `main` xác định nội dung chính và `role="search"` mô tả vùng tìm kiếm.
- `for="query"` kết nối nhãn với input. `required` yêu cầu có giá trị trước khi gửi theo hành vi mặc định.
- Form dùng GET về cùng tài liệu vì bỏ `action`. Bấm nút tạo truy vấn với `q` và `scope=docs`, kể cả khi trang chưa tải JavaScript.

### Luồng chạy

```flow
Kích hoạt gửi :: Người dùng bấm nút hoặc kích hoạt gửi bằng bàn phím
Kiểm tra ràng buộc :: Trình duyệt kiểm tra control theo các thuộc tính xác thực của form
Phát submit :: Handler có thể chặn hành vi mặc định nếu ứng dụng xử lý form bằng JavaScript
Tạo dữ liệu :: Trình duyệt lấy các control đủ điều kiện và dữ liệu của nút gửi khi có
Điều hướng :: Với method GET, trình duyệt mã hóa dữ liệu vào chuỗi truy vấn của URL đích
```

Nếu kiểm tra ràng buộc thất bại, trình duyệt dừng lần gửi mặc định. Khi mô phỏng nút gửi từ mã, `requestSubmit()` áp dụng bước kiểm tra và phát sự kiện `submit`.

### Lỗi hay gặp

- Dùng `div` có click cho hành động chính. Hãy dùng `button` để có tương tác bàn phím và vai trò mặc định phù hợp.
- Dùng placeholder làm nhãn. Hãy thêm `label` nhìn thấy được để tên trường vẫn tồn tại sau khi nhập.
- Tạo nút mở menu bên trong form và bỏ `type`. Hãy đặt `type="button"` để tránh hành vi gửi mặc định.
- Gọi `form.submit()` và kỳ vọng các handler chạy như khi bấm nút. Hãy dùng `requestSubmit()` khi cần luồng gửi thông thường.

### Tự kiểm tra

1. Vì sao input có `id` nhưng thiếu `name` không có trong chuỗi truy vấn?  
Gợi ý: Trình duyệt dùng `name` làm khóa khi dựng dữ liệu form.
2. Khi nào chọn `a href` thay cho `button`?  
Gợi ý: Khi thao tác điều hướng tới một tài nguyên có URL.
3. Vì sao vẫn cần validator máy chủ dù form có `required`?  
Gợi ý: Bên gọi có thể gửi HTTP trực tiếp hoặc thay đổi mã phía trình duyệt.

## CSS/SCSS

### Là gì

CSS là ngôn ngữ mô tả trình bày, do CSS Working Group của W3C phát triển theo các mô-đun có cấp độ riêng. SCSS là cú pháp của Sass, bộ tiền xử lý chuyển mã nguồn thành CSS do nhóm Sass duy trì. Ví dụ dùng CSS hiện đại theo các mô-đun trong CSS Snapshot 2026 và Dart Sass 1 cho SCSS.

Tài liệu chính thức: https://www.w3.org/TR/css/

### Dùng để làm gì

Dùng CSS để kiểm soát bố cục, đáp ứng theo kích thước, theme và chuyển động. SCSS phù hợp khi cần hàm, mô-đun hoặc sinh CSS ở bước build, tức bước biên dịch và đóng gói. CSS thuần với custom properties và cascade layers thường đủ nếu yêu cầu chủ yếu là đổi theme lúc chạy và kiểm soát thứ tự ghi đè.

### Kiến thức cần học

- [ ] **Cascade, layer và specificity**. Cascade là thuật toán chọn khai báo thắng, xét nguồn và mức quan trọng rồi thứ tự layer trước độ cụ thể của selector. Với khai báo thường cùng nguồn, layer đứng sau thắng và khai báo ngoài layer thắng cả các layer, kể cả khi selector trong layer cụ thể hơn.
- [ ] **Kế thừa và custom properties**. Custom property là biến CSS như `--surface`, thường kế thừa và được thay bằng `var()` khi tính giá trị. Đặt biến ở phạm vi theme để component nhận màu mới mà không cần sinh lại CSS.
- [ ] **Intrinsic sizing và overflow**. Intrinsic sizing là cách trình duyệt suy kích thước theo nội dung. Một flex item hoặc track grid có thể không co do kích thước tối thiểu tự động, nên kiểm tra `min-width: 0` hoặc `minmax(0, 1fr)` ở phần cần co.
- [ ] **Container query và logical properties**. Container query xét kích thước vùng chứa để component dùng được ở cột hẹp lẫn khung rộng. Thuộc tính logic như `padding-inline` đi theo trục viết, giúp bố cục thích ứng với hướng văn bản.
- [ ] **Stacking context và chi phí render**. Stacking context là phạm vi xếp chồng mà `z-index` so sánh bên trong nó. Dùng công cụ hiệu năng để phân biệt chi phí tính bố cục, vẽ và ghép lớp khi xử lý animation hoặc cuộn chậm.
- [ ] **Sass module và biến thời gian biên dịch**. `@use` nạp module theo namespace và dùng được hàm có sẵn như `math.div`. Sass tính biến `$name` khi tạo CSS, còn custom property vẫn có thể đổi theo phần tử hoặc theme khi trình duyệt chạy.

### Code ví dụ

Áp CSS sau khi phần tử `.card-host` bao ngoài `.card`.

```css
@layer base, components;

@layer base {
  :root { --card-gap: 0.75rem; }
}

@layer components {
  .card-host { container-type: inline-size; }
  .card { display: grid; gap: var(--card-gap); }

  @container (min-width: 32rem) {
    .card { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
}
```
**Giải thích code:**

- Dòng đầu định thứ tự ưu tiên cho khai báo thường của hai layer. `--card-gap` có thể được đặt lại ở vùng theme rồi kế thừa vào `.card`.
- `.card-host` là vùng được đo. `.card` đổi sang hai cột khi vùng chứa đủ rộng, và `minmax(0, 1fr)` cho phép mỗi cột co dưới kích thước tối thiểu theo nội dung.

Biên dịch ví dụ thứ hai bằng Dart Sass.

```scss
@use "sass:math";

$gutter: 1.5rem;

.toolbar {
  padding-inline: math.div($gutter, 2);
  gap: var(--toolbar-gap, #{$gutter});
}
```
**Giải thích code:**

- `@use` cung cấp hàm `math.div`, giúp Sass tính `padding-inline` thành `0.75rem` trước khi trình duyệt đọc tệp.
- `#{$gutter}` chèn giá trị vào CSS phát ra. `var()` vẫn cho phép theme đổi khoảng cách trong lúc chạy và dùng `1.5rem` làm dự phòng.

### Lỗi hay gặp

- Tăng liên tục `z-index` dù phần tử nằm dưới stacking context khác. Hãy kiểm tra tổ tiên tạo context và đặt lớp phủ vào nơi cùng phạm vi xếp chồng khi cần.
- Thêm `!important` để ghi đè mọi trạng thái. Hãy kiểm tra layer, thứ tự nạp và độ cụ thể trước khi đổi CSS.
- Dùng Sass variable cho giá trị phải đổi khi người dùng đổi theme. Hãy để giá trị ở custom property và cập nhật theo selector theme.
- Đặt container query và mong chính phần tử làm container tự đổi bố cục theo query của nó. Hãy áp quy tắc cho phần tử con hoặc thêm một lớp bọc được đo.

### Tự kiểm tra

1. Vì sao một rule ngoài `@layer` có thể thắng rule có selector cụ thể hơn trong layer?  
Gợi ý: Cascade xét vị trí layer trước specificity cho các khai báo thường cùng nguồn.
2. Khi nào dùng `minmax(0, 1fr)` cho grid?  
Gợi ý: Khi cột cần co theo vùng có sẵn dù chứa nội dung dài, sau đó xử lý phần nội dung tràn.
3. Biến Sass và biến CSS được giải quyết ở thời điểm nào?  
Gợi ý: Sass thay biến trong khi biên dịch, còn trình duyệt xử lý `var()` khi tính kiểu cho phần tử.

## React Server Components

### Là gì

React Server Components, viết tắt là RSC, là mô hình của nhóm React cho phép một số component chạy ở môi trường máy chủ và gửi kết quả render sang client. Ví dụ dùng React 19 trong Next.js 16 App Router, framework đảm nhiệm cơ chế ghép mã và truyền dữ liệu cho mô hình này.

Tài liệu chính thức: https://react.dev/reference/rsc/server-components

### Dùng để làm gì

Dùng khi một phần giao diện cần đọc dữ liệu ở máy chủ hoặc có thư viện chỉ dùng để dựng nội dung trước khi gửi đi. Đặt state, sự kiện và truy cập API trình duyệt trong Client Component. Nếu ứng dụng tĩnh chỉ gọi API riêng từ trình duyệt, có thể dùng React chạy phía client, hoặc thêm SSR truyền thống nếu cần HTML ban đầu cho cùng cây component.

### Kiến thức cần học

- [ ] **Hai môi trường chạy**. Server Component có thể chạy lúc build hoặc trên máy chủ để đọc dữ liệu và trả về JSX. Client Component có thể tham gia tạo HTML ban đầu và chạy trên trình duyệt để xử lý state và sự kiện.
- [ ] **Ranh giới module với `'use client'`**. Chỉ thị này đánh dấu điểm vào của mã client và kéo các phụ thuộc mà module đó import vào cây mã client. Trong App Router, component mặc định là server khi nằm ngoài cây module client, vì vậy không cần đánh dấu hàm render bằng `'use server'`.
- [ ] **RSC payload, SSR và hydration**. Payload là dữ liệu React mô tả phần cây đã render phía server, các tham chiếu tới Client Component và props cần thiết. SSR là render HTML trên máy chủ, còn hydration gắn hành vi cho component tương tác vào HTML đã có.
- [ ] **Props đi qua ranh giới**. React chỉ truyền được các giá trị thuộc tập có thể tuần tự hóa mà giao thức hỗ trợ, ví dụ chuỗi, mảng, object thuần và các phần tử React trong trường hợp kết hợp cây. Kiểm tra quyền trên máy chủ và chỉ truyền trường mà trình duyệt được phép nhận.
- [ ] **Ghép cây qua `children`**. Server Component có thể dựng nội dung rồi truyền qua `children` của một lớp bọc client. Nhờ đó lớp bọc có trạng thái mở hoặc đóng, trong khi phần nội dung vẫn được tính ở server.
- [ ] **Bất đồng bộ, Suspense và Server Functions**. Server Component có thể `await` dữ liệu, và `Suspense` cho phép hiển thị phần dự phòng khi một nhánh còn chờ. `'use server'` đánh dấu Server Function có thể gọi qua ranh giới, nên hàm ghi dữ liệu cần xác thực và kiểm tra quyền ở chính nó.

### Code ví dụ

Tạo lớp bọc tương tác trong `app/disclosure.tsx`.

```tsx
'use client';

import { useId, useState, type ReactNode } from 'react';

export function Disclosure({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <section>
      <button type="button" aria-expanded={open} aria-controls={panelId}
        onClick={() => setOpen(value => !value)}>
        {open ? 'Ẩn' : 'Hiện'} danh mục
      </button>
      <div id={panelId} hidden={!open}>{children}</div>
    </section>
  );
}
```
**Giải thích code:**

- `'use client'` tạo điểm vào có thể dùng state và handler. `useId` liên kết nút với vùng nội dung thông qua `aria-controls`.
- `children` là chỗ nhận nội dung đã dựng. Nút chỉ đổi việc hiển thị nội dung đã có.

Trong `app/page.tsx`, ghép nội dung server vào lớp bọc trên.

```tsx
import { Disclosure } from './disclosure';

async function loadCatalog() {
  return [{ id: 'keyboard', label: 'Bàn phím' }];
}

export default async function Page() {
  const catalog = await loadCatalog();
  return (
    <Disclosure>
      <ul>{catalog.map(item => <li key={item.id}>{item.label}</li>)}</ul>
    </Disclosure>
  );
}
```
**Giải thích code:**

- `Page` là Server Component trong App Router. `loadCatalog` dùng dữ liệu giả lập để có thể chạy ví dụ mà không cần cơ sở dữ liệu.
- `Page` tạo danh sách rồi truyền cây React qua `children`. Bấm nút ở client chỉ đổi `hidden`, nên dữ liệu danh mục đã đến trình duyệt dù ban đầu bị ẩn.

### Luồng chạy

```flow
Phân tích module :: Framework nhận diện điểm vào client và chuẩn bị mã cho từng môi trường
Render server :: Server Component đọc dữ liệu rồi tạo cây React và tham chiếu tới phần client
Truyền kết quả :: Framework gửi RSC payload và có thể gửi HTML ở lần truy cập đầu
Gắn tương tác :: Client dùng payload để ghép cây và hydrate các component cần xử lý sự kiện
Xử lý cập nhật :: State cục bộ chạy ở client và điều hướng có thể lấy RSC payload mới
```

Khi một nhánh chờ dưới `Suspense`, framework có thể gửi phần dự phòng trước. Dữ liệu tải theo yêu cầu người dùng cần thêm điểm truy vấn hoặc điều hướng thích hợp.

### Lỗi hay gặp

- Thêm `'use client'` ở cấp layout chỉ để xử lý một nút. Hãy đưa ranh giới xuống component thực sự cần state hoặc sự kiện.
- Import trực tiếp module chỉ dành cho máy chủ vào Client Component. Hãy dựng nội dung ở server rồi truyền qua slot như `children`.
- Nghĩ rằng nội dung server hoặc phần tử `hidden` luôn giữ kín dữ liệu. Hãy lọc trường ở server trước khi render hoặc truyền props.
- Thêm `'use server'` lên Server Component vì tưởng đó là cách chọn môi trường render. Hãy để framework xác định Server Component và dùng chỉ thị này cho Server Function thích hợp.

### Tự kiểm tra

1. Vì sao Client Component vẫn có thể xuất hiện trong HTML trả về lúc đầu?  
Gợi ý: Framework có thể SSR cây ban đầu, rồi hydrate phần có hành vi khi mã client tải xong.
2. Khi nhấn nút `Disclosure`, hàm `loadCatalog` có chạy lại không?  
Gợi ý: Không. Nút chỉ đổi state client, danh sách đã được máy chủ dựng và gửi.
3. Vì sao truyền `children` có thể giữ logic danh mục ở máy chủ?  
Gợi ý: Server Component tạo cây đó trước rồi truyền kết quả vào lớp bọc, vốn không cần import module đọc danh mục.

## Redux Toolkit

### Là gì

Redux Toolkit, viết tắt là RTK, là bộ công cụ chính thức do nhóm Redux duy trì để viết ứng dụng theo mô hình Redux. Nó cung cấp cách tạo store, định nghĩa thay đổi và quản lý dữ liệu từ API. Ví dụ dùng Redux Toolkit 2.

Tài liệu chính thức: https://redux.js.org/toolkit/introduction/getting-started

### Dùng để làm gì

Dùng khi nhiều phần ứng dụng đọc và ghi cùng state, và nhóm cần theo dõi các sự kiện đã làm thay đổi state. State nhỏ nên để ở component hoặc Context kết hợp `useReducer`. Nếu nhu cầu dùng chung chủ yếu là tải và giữ cache dữ liệu API, RTK Query hoặc TanStack Query phù hợp theo stack đã chọn.

### Kiến thức cần học

- [ ] **Store, action và dispatch**. Store giữ cây state chung, action là object mô tả một sự kiện với `type` và có thể kèm `payload`, còn dispatch gửi sự kiện vào store. Component chọn phần state cần đọc và phát sự kiện khi cần thay đổi.
- [ ] **Reducer và cập nhật bất biến**. Reducer nhận state hiện tại cùng action để tính state tiếp theo, với cùng đầu vào thì cho cùng kết quả. Mỗi lần cập nhật chỉ thay tham chiếu của nhánh đã đổi, giúp nơi đọc nhận ra phần mình cần cập nhật.
- [ ] **`configureStore`, `createSlice` và Immer**. `configureStore` lắp reducers và middleware mặc định, còn `createSlice` gộp state ban đầu, reducers và các hàm tạo action. RTK dùng Immer để theo dõi thao tác trên bản nháp và tạo kết quả bất biến.
- [ ] **Selector và phạm vi đặt state**. Selector là hàm đọc hoặc tính một giá trị từ store. Chọn state tối thiểu cần dùng và ghi nhớ kết quả dẫn xuất đắt tiền khi đầu vào ổn định để tránh tạo tham chiếu mới ở mọi lần đọc.
- [ ] **Middleware và việc bất đồng bộ**. Middleware nằm giữa dispatch và reducer để xử lý việc như ghi log, gọi API hoặc dispatch tiếp. Thunk là hàm có thể dùng `dispatch` và `getState`, hữu ích khi một thao tác cần phối hợp nhiều bước trước khi cập nhật.
- [ ] **RTK Query và cache phía client**. RTK Query lưu kết quả theo endpoint và tham số truy vấn, chia sẻ kết quả giữa nơi đăng ký cùng khóa. Tag kết nối dữ liệu truy vấn với thao tác ghi để dữ liệu liên quan có thể được tải lại khi đang có nơi dùng.

### Code ví dụ

```ts
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';

const initialState: { ids: string[] } = { ids: [] };
const selection = createSlice({
  name: 'selection',
  initialState,
  reducers: {
    selected(state, action: PayloadAction<string>) {
      if (!state.ids.includes(action.payload)) state.ids.push(action.payload);
    },
  },
});

const store = configureStore({ reducer: { selection: selection.reducer } });
type RootState = ReturnType<typeof store.getState>;
const selectCount = (state: RootState) => state.selection.ids.length;

store.dispatch(selection.actions.selected('row-1'));
store.dispatch(selection.actions.selected('row-1'));
console.log(selectCount(store.getState()));
```
**Giải thích code:**

- `createSlice` tạo reducer và hàm `selected` tạo action cho miền chọn hàng. `PayloadAction<string>` buộc nơi dispatch truyền chuỗi.
- `push` chỉnh bản nháp Immer. Store nhận một state mới khi lần chọn đầu đổi danh sách, còn lần chọn trùng giữ nguyên nội dung.
- `configureStore` gắn slice vào khóa `selection`. `RootState` lấy kiểu trực tiếp từ store và `selectCount` trả `1` sau hai lần dispatch.

### Luồng chạy

```flow
Tạo action :: Mã giao diện mô tả sự kiện và dữ liệu kèm theo
Dispatch :: Store chuyển action qua middleware đã đăng ký
Tính state :: Reducer xử lý action và Immer hoàn thành kết quả cập nhật nếu bản nháp đổi
Thông báo :: Store đánh thức các subscriber sau khi xử lý action
Chọn dữ liệu :: Component kết nối qua React Redux đọc selector và cập nhật khi kết quả được chọn đổi
```

Với công việc bất đồng bộ, middleware có thể phát các action riêng cho lúc bắt đầu, hoàn tất và thất bại. Reducer xử lý từng sự kiện đồng bộ.

### Lỗi hay gặp

- Gọi HTTP, lấy giờ hiện tại hoặc sửa biến toàn cục trong reducer. Hãy làm việc đó ở middleware, thunk hoặc lớp gọi rồi truyền kết quả qua action.
- Đưa mọi form và menu vào store. Hãy giữ state cục bộ nếu phạm vi đọc và ghi chỉ nằm trong một component hoặc một nhánh.
- Lấy cả cây state hoặc tạo object mới ở mọi lần chạy selector. Hãy chọn đúng giá trị cần dùng và ghi nhớ dữ liệu dẫn xuất khi cần.
- Chép kết quả RTK Query vào một slice và để cả hai bản được ghi độc lập. Hãy giữ cache làm nguồn dữ liệu API và chỉ lưu state giao diện hoặc bản nháp có mục đích riêng.

### Tự kiểm tra

1. Sau khi một nút được bấm, thành phần nào thực sự tính state tiếp theo?  
Gợi ý: Reducer nhận action được dispatch và state hiện tại để tính kết quả.
2. Vì sao `state.ids.push(...)` trong ví dụ phù hợp với cập nhật bất biến?  
Gợi ý: Giá trị được sửa là bản nháp do Immer theo dõi, còn snapshot cũ được giữ nguyên.
3. Sau khi một thao tác ghi đổi một bản ghi, RTK Query làm mới truy vấn đang hiển thị bằng cách nào?  
Gợi ý: Thao tác ghi vô hiệu hóa tag mà truy vấn tương ứng đã khai báo cung cấp.
