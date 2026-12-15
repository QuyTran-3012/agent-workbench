# Engineering Practices

Ôn cách đặt ranh giới trong Frontend Architecture, chia giao diện thành component, chọn Design Patterns và tổ chức nhiều package bằng pnpm workspaces. Dùng amCharts 5 và ApexCharts để xem các quyết định đó ảnh hưởng thế nào đến vòng đời biểu đồ và dữ liệu. Sau đó ôn E2E Testing, tức kiểm thử một luồng hoàn chỉnh, và Code Review, tức đọc và đánh giá thay đổi mã. Cuối cùng học từ đầu cách dựng trạng thái giao diện bằng Storybook và đặt tên giá trị thiết kế bằng Design Tokens, rồi đo trang bằng Lighthouse trước khi tách mã tải theo nhu cầu với Code Splitting.

## Frontend Architecture

### Là gì

Frontend Architecture là cách tổ chức giao diện, dữ liệu và ranh giới phụ thuộc của một ứng dụng frontend. Đây là phạm trù thiết kế do cộng đồng kỹ thuật phát triển, không có phiên bản chung. Ví dụ dùng Next.js 16 của Vercel với App Router, hệ định tuyến dựa trên thư mục `app`.

Tài liệu chính thức: https://nextjs.org/docs/app/getting-started/server-and-client-components

### Dùng để làm gì

Tổ chức theo feature, tức nhóm nghiệp vụ, giúp một thay đổi về danh mục sản phẩm đi qua ít module và ít nhóm phụ trách hơn. Cách này hữu ích khi nhiều nhóm cùng sửa ứng dụng hoặc khi quy tắc nghiệp vụ và nguồn dữ liệu thay đổi thường xuyên. Với ứng dụng ít màn hình, chia theo route và một thư mục dùng chung nhỏ thường đủ. Microfrontend, tức chia giao diện thành các phần phát hành độc lập, là một lựa chọn khi các nhóm thật sự cần triển khai riêng và chấp nhận chi phí tích hợp, đồng bộ phiên bản và giám sát nhiều phần.

### Kiến thức cần học

- [ ] **Ranh giới feature và chiều phụ thuộc.** Giữ màn hình, quy tắc và truy cập dữ liệu gần feature sở hữu chúng. Cho feature khác dùng giao diện công khai của module để việc đổi cấu trúc bên trong không kéo theo thay đổi hàng loạt câu lệnh `import`.
- [ ] **Quyền sở hữu trạng thái.** Để bộ lọc cần chia sẻ qua liên kết trong URL, dữ liệu lấy từ API trong cơ chế tải hoặc bộ nhớ đệm phù hợp, và trạng thái tạm như menu đang mở trong component gần nhất. Hai bản sao có thể sửa độc lập của cùng dữ liệu sẽ cần thêm quy tắc đồng bộ.
- [ ] **Ranh giới tin cậy giữa server và browser.** Server Component chạy trên server và có thể truy cập nguồn dữ liệu nội bộ. Client Component nhận các giá trị truyền vào có thể tuần tự hóa, tức chuyển thành dạng truyền qua mạng, và xử lý tương tác trên browser. Chỉ truyền các trường cần hiển thị vì dữ liệu gửi xuống browser có thể được đọc ở đó.
- [ ] **Render, hydration và tải song song.** Hydration là bước browser gắn logic tương tác vào HTML đã nhận từ server. Khi hai truy vấn độc lập, khởi động chúng song song để giảm thời gian chờ nối tiếp. Dùng `Suspense`, ranh giới cho phép hiển thị nội dung chờ, để phần chậm không trì hoãn các phần đã sẵn sàng.
- [ ] **Cache, invalidation và đo đạc.** Invalidation là làm mất hiệu lực bản lưu khi dữ liệu gốc thay đổi. Xác định độ cũ chấp nhận được và các giá trị phải đưa vào khóa cache, chẳng hạn ngôn ngữ hoặc phạm vi quyền. Đo thời điểm hiển thị nội dung chính, độ trễ tương tác và dung lượng JavaScript theo từng route.
- [ ] **Tiến hóa kiến trúc theo lát chức năng.** Di chuyển một luồng hoàn chỉnh từ route đến API, giữ giao diện cũ chạy trong giai đoạn chuyển tiếp. Kiểm tra hành vi tại ranh giới module và dùng quy tắc kiểm tra `import` để giữ chiều phụ thuộc sau khi chuyển.

### Code ví dụ

Đặt trong `app/catalog/page.tsx`. Ví dụ giả định `CATALOG_API_ORIGIN` trỏ tới dịch vụ nội bộ có `GET /catalog/summary` trả JSON với trường `available` kiểu số nguyên.

```tsx
async function getCatalogSummary() {
  const origin = process.env.CATALOG_API_ORIGIN;
  if (!origin) throw new Error("Missing CATALOG_API_ORIGIN");

  const response = await fetch(new URL("/catalog/summary", origin), {
    cache: "no-store",
    signal: AbortSignal.timeout(2000),
  });
  if (!response.ok) throw new Error("Catalog request failed");

  const data: unknown = await response.json();
  if (typeof data !== "object" || data === null || !("available" in data)) {
    throw new Error("Invalid catalog response");
  }
  const { available } = data;
  if (typeof available !== "number" || !Number.isSafeInteger(available) || available < 0) {
    throw new Error("Invalid catalog count");
  }
  return { available };
}

export default async function CatalogPage() {
  const { available } = await getCatalogSummary();
  return <p>Có {available} sản phẩm</p>;
}
```
**Giải thích code:**

- `CatalogPage` là Server Component. Địa chỉ dịch vụ được đọc từ cấu hình server và chỉ số lượng sản phẩm xuất hiện trong kết quả render.
- `no-store` yêu cầu đọc mới thay vì dùng cache dữ liệu của Next.js. `AbortSignal.timeout` giới hạn thời gian của thao tác `fetch`, gồm việc đọc thân phản hồi.
- Hàm kiểm tra dữ liệu tại ranh giới mạng. Khi dịch vụ lỗi hoặc đổi kiểu dữ liệu, route có thể hiển thị giao diện lỗi thay vì render số sai. [Next.js `fetch`](https://nextjs.org/docs/app/api-reference/functions/fetch)

### Luồng chạy

```flow
Chọn route :: Next.js xác định trang và layout cho yêu cầu
Đọc dữ liệu :: Server Component tải dữ liệu và áp dụng chính sách cache của lần đọc
Render trên server :: Next.js tạo kết quả Server Component và HTML cho lần tải đầu
Khởi tạo tương tác :: Browser hiển thị HTML rồi tải và hydrate các Client Component
Cập nhật giao diện :: Browser xử lý tương tác hoặc yêu cầu dữ liệu mới khi điều hướng
```

Một nhánh được bọc bởi `Suspense` có thể hiển thị nội dung chờ trước khi dữ liệu về. Cấu hình `error.tsx` để lỗi trong đoạn route tương ứng có giao diện phục hồi.

### Lỗi hay gặp

- Đưa cả route vào client vì một nút cần tương tác. Tách nút thành Client Component để phần đọc dữ liệu vẫn chạy trên server.
- Tạo thư mục `shared` cho mọi đoạn giống nhau. Chỉ tách khi các bên dùng chung một quy tắc và có thể thống nhất bên sở hữu nó.
- Dùng cùng khóa cache cho phản hồi khác quyền xem. Loại dữ liệu riêng tư khỏi cache dùng chung hoặc đưa đầy đủ phạm vi quyền vào khóa.
- Chọn microfrontend chỉ vì kho mã lớn. Đo nhu cầu phát hành độc lập và chi phí phối hợp trước khi chia phần triển khai.

### Tự kiểm tra

**Vì sao bộ lọc cần chia sẻ qua liên kết nên ở URL?**  
Gợi ý: URL cho phép khôi phục bộ lọc khi tải lại, chia sẻ liên kết hoặc dùng nút quay lại.

**Hai API không phụ thuộc nhau nhưng thời gian chờ bị cộng dồn. Sửa ở đâu?**  
Gợi ý: Khởi động cả hai lần đọc trước khi chờ kết quả và tách `Suspense` theo phần giao diện cần hiển thị sớm.

**Khi nào nên tách một module nội bộ thành package dùng chung?**  
Gợi ý: Khi nhiều bên thực sự dùng cùng hợp đồng và có thể chỉ rõ ai duy trì, kiểm tra và phát hành thay đổi.

## Component-based Design

### Là gì

Component-based Design chia giao diện thành các đơn vị có đầu vào, hành vi và cách kết hợp rõ ràng. Đây là cách thiết kế của cộng đồng UI, không có phiên bản riêng. Ví dụ dùng React 19, thư viện UI do dự án React duy trì, khởi nguồn tại Meta.

Tài liệu chính thức: https://react.dev/learn/thinking-in-react

### Dùng để làm gì

Dùng component để thể hiện ranh giới hành vi và tái sử dụng giao diện. Một phần có trạng thái, quy tắc tương tác hoặc yêu cầu truy cập riêng như bộ chọn chủ đề là ứng viên tốt. Với nội dung tĩnh ngắn chỉ dùng một chỗ, viết markup, tức cấu trúc thẻ HTML hoặc JSX, ngay trong màn hình thường dễ đọc hơn. Khi nhiều framework phải dùng chung một phần giao diện, Web Components là lựa chọn theo chuẩn web, với hợp đồng thuộc tính, sự kiện và cách trình bày riêng cần thiết kế rõ.

### Kiến thức cần học

- [ ] **Ranh giới theo trách nhiệm.** Gom phần giao diện và hành vi thay đổi cùng nhau. Tách phần trình bày khỏi truy cập dữ liệu khi muốn tái sử dụng nó ở nhiều nguồn hoặc kiểm tra hành vi mà không cần API.
- [ ] **Props và nguồn sự thật duy nhất.** Props là dữ liệu hoặc hàm mà component cha truyền xuống. Với component controlled, giá trị do cha quản lý và con báo ý định thay đổi qua callback. Với uncontrolled, con giữ giá trị và có thể nhận giá trị khởi tạo.
- [ ] **Derived state và identity.** Derived state là giá trị tính được từ props hoặc state hiện có. Tính nó trong lần render để không phát sinh thêm một bản phải đồng bộ. React giữ state theo vị trí và loại component trong cây, có xét `key`, nên `key` ổn định quan trọng khi danh sách đổi thứ tự.
- [ ] **Composition và accessibility.** Composition là tạo giao diện lớn bằng cách kết hợp các phần nhỏ qua `children`, vùng nội dung thay thế hoặc callback. Thiết kế cùng lúc hành vi bàn phím, focus và tên mà trình đọc màn hình nhận biết, ưu tiên phần tử HTML có sẵn.
- [ ] **Render, commit và effect.** Render tính giao diện từ dữ liệu đầu vào. Commit áp dụng kết quả vào DOM, cây phần tử trong browser. Dùng effect để đồng bộ với hệ thống bên ngoài như kết nối hoặc bộ hẹn giờ, và trả hàm dọn dẹp khi có đăng ký.
- [ ] **Hợp đồng và chi phí render.** Kiểm tra theo hành vi quan sát được như cập nhật giá trị và giữ focus. Chỉ thêm memoization, tức lưu kết quả tính hoặc render, khi đo được chi phí và xác định được đầu vào ổn định.

### Code ví dụ

```tsx
import { useState } from "react";

type Topic = "frontend" | "backend";
type TopicPickerProps = {
  value: Topic;
  onChange: (topic: Topic) => void;
};

function TopicPicker({ value, onChange }: TopicPickerProps) {
  return (
    <label>
      Chủ đề
      <select value={value} onChange={(event) => {
        const next = event.currentTarget.value;
        if (next === "frontend" || next === "backend") onChange(next);
      }}>
        <option value="frontend">Frontend</option>
        <option value="backend">Backend</option>
      </select>
    </label>
  );
}

export default function TopicPanel() {
  const [topic, setTopic] = useState<Topic>("frontend");
  const title = topic === "frontend" ? "Giao diện" : "Dữ liệu và dịch vụ";
  return (
    <section>
      <TopicPicker value={topic} onChange={setTopic} />
      <h2>{title}</h2>
    </section>
  );
}
```
**Giải thích code:**

- `TopicPanel` giữ lựa chọn duy nhất để bộ chọn và tiêu đề cùng đọc. `title` được tính trực tiếp từ `topic`.
- `TopicPicker` nhận giá trị và báo thay đổi theo hợp đồng `TopicPickerProps`. Phần tử `select` có `label` và hỗ trợ bàn phím sẵn.
- Khi `setTopic` cập nhật state, lần render tiếp theo tính cả giá trị của `select` lẫn tiêu đề từ trạng thái mới. [React `useState`](https://react.dev/reference/react/useState)

### Luồng chạy

```flow
Nhận tương tác :: Người dùng chọn một mục và component con gọi callback được truyền qua props
Lên lịch cập nhật :: Component cha yêu cầu cập nhật state qua hàm setter
Render :: React gọi lại component để tính giao diện từ props và state của lần render mới
Commit :: React cập nhật những phần DOM cần đổi
Đồng bộ bên ngoài :: Effect nếu có sẽ chạy theo vòng đời của nó để cập nhật hệ thống bên ngoài React
```

React có thể thực hiện lại render trước khi commit. Giữ hàm render thuần, tức không tạo tác động bên ngoài, để những lần tính lại an toàn.

### Lỗi hay gặp

- Chép `value` từ props sang state rồi đồng bộ bằng effect. Đọc trực tiếp từ props nếu cha sở hữu giá trị.
- Dùng vị trí làm `key` trong danh sách có thể chèn hoặc sắp xếp lại. Dùng định danh ổn định của mục để giữ đúng state khi di chuyển.
- Dùng `div` làm nút hoặc bộ chọn mà thiếu tương tác bàn phím. Dùng thẻ HTML phù hợp hoặc triển khai đầy đủ hành vi truy cập nếu cần điều khiển tùy biến.
- Thêm hàng loạt prop boolean để hỗ trợ biến thể. Tách biến thể thành API có kiểu rõ hoặc để bên dùng ghép các phần qua composition.

### Tự kiểm tra

**Khi nào nên đưa state từ con lên cha?**  
Gợi ý: Khi nhiều component phải đọc hoặc cập nhật cùng một giá trị, cha chung có thể giữ nguồn dữ liệu duy nhất.

**Vì sao input trong một hàng có thể bám nhầm bản ghi sau khi sắp xếp?**  
Gợi ý: `key` theo vị trí khiến React liên kết state với vị trí cũ thay vì định danh bản ghi.

**Luồng nào phù hợp với effect?**  
Gợi ý: Đăng ký sự kiện hoặc đồng bộ với hệ thống ngoài React, kèm dọn tài nguyên khi cấu hình đổi hoặc component rời cây.

## Design Patterns

### Là gì

Design Patterns là các mẫu giải quyết vấn đề thiết kế lặp lại, mô tả cả cấu trúc lẫn đánh đổi. Erich Gamma, Richard Helm, Ralph Johnson và John Vlissides hệ thống hóa 23 mẫu hướng đối tượng trong sách *Design Patterns*. Các mẫu không có phiên bản chung. Ví dụ dùng TypeScript 7 của Microsoft.

Tài liệu chính thức: https://www.informit.com/store/design-patterns-elements-of-reusable-object-oriented-9780201633610

### Dùng để làm gì

Dùng pattern khi có thay đổi lặp lại mà một ranh giới ổn định giúp cục bộ hóa, chẳng hạn phải đọc danh mục theo nhiều chính sách xếp hạng hoặc đổi nhà cung cấp. Với một nhánh nhỏ hay phép biến đổi cố định, hàm thuần và câu lệnh điều kiện trực tiếp thường dễ đọc hơn. Trong TypeScript, function và object nhỏ thường đủ để hiện thực pattern.

### Kiến thức cần học

- [ ] **Trục thay đổi và hợp đồng.** Xác định phần nào thường đổi và bên nào chịu tác động. Định nghĩa hợp đồng dựa trên những gì bên gọi cần, bao gồm đầu vào, kết quả, lỗi và quyền sở hữu tài nguyên.
- [ ] **Strategy và Factory.** Strategy đóng gói các cách thực hiện cùng một việc sau một hợp đồng, để bên gọi lựa chọn khi cấu hình hoặc chạy chương trình. Factory tập trung việc tạo đối tượng hay hàm nếu việc chọn cách khởi tạo cần cấu hình, tài nguyên hoặc kiểm tra hợp lệ.
- [ ] **Adapter và Facade.** Adapter chuyển giao diện của một phụ thuộc sang giao diện mà ứng dụng cần. Facade tạo một cửa vào đơn giản cho nhiều thao tác nội bộ, chẳng hạn đọc dữ liệu, tính kết quả và ghi dấu vết qua một lời gọi.
- [ ] **Observer và quyền sở hữu vòng đời.** Observer cho nhiều bên đăng ký nhận thông báo khi trạng thái đổi. Quy định ai gỡ đăng ký, thứ tự thông báo và cách xử lý lỗi để tránh rò bộ nhớ hoặc cập nhật lặp.
- [ ] **Dependency inversion và composition.** Dependency inversion cho nghiệp vụ cấp cao phụ thuộc vào hợp đồng, với phần triển khai được nối từ bên ngoài. Composition lắp các phần qua hàm hoặc đối tượng để thay từng phần mà không tạo cây kế thừa sâu.
- [ ] **Giữ tính thay thế được.** Hai phần triển khai cùng kiểu có thể khác nhau về lỗi, giá trị biên, khả năng hủy hoặc thứ tự kết quả. Dùng cùng bộ kiểm tra hợp đồng khi các phần thực sự được dùng thay nhau.

### Code ví dụ

```ts
type Article = { id: string; publishedAt: number; score: number };
type Ranking = (first: Article, second: Article) => number;

const newestFirst: Ranking = (first, second) =>
  second.publishedAt - first.publishedAt;
const highestScore: Ranking = (first, second) => second.score - first.score;

function rankArticles(articles: readonly Article[], rank: Ranking): Article[] {
  return [...articles].sort((first, second) =>
    rank(first, second) || first.id.localeCompare(second.id),
  );
}

const articles = [
  { id: "a", publishedAt: 100, score: 9 },
  { id: "b", publishedAt: 200, score: 5 },
];
console.log(rankArticles(articles, newestFirst).map(({ id }) => id));
console.log(rankArticles(articles, highestScore).map(({ id }) => id));
```
**Giải thích code:**

- `Ranking` là hợp đồng Strategy. Bên gọi chọn thứ tự theo thời điểm hoặc điểm, còn `rankArticles` giữ chung việc sao chép và sắp xếp.
- Khi chiến lược trả `0`, định danh quyết định thứ tự. Sao chép mảng trước `sort` để không đổi thứ tự dữ liệu của bên gọi.
- Ví dụ in `b, a` theo độ mới và `a, b` theo điểm. Hai trường hợp dùng cùng một hàm xếp hạng.

### Lỗi hay gặp

- Tạo class và interface cho một nhánh đơn giản chưa có dấu hiệu thay đổi. Giữ hàm trực tiếp đến khi có trục thay đổi rõ.
- Để kiểu trả về của SDK, tức bộ thư viện của nhà cung cấp, lan khắp nghiệp vụ. Chuyển dữ liệu và lỗi về kiểu nội bộ ở Adapter.
- Dùng Observer nhưng không gỡ đăng ký. Trả hàm hủy và gọi nó khi phần đăng ký kết thúc vòng đời.
- Xem hai Strategy là tương đương chỉ vì cùng kiểu TypeScript. Kiểm tra quy tắc làm tròn, trường hợp rỗng, thứ tự khi bằng điểm và lỗi được phép trả về.

### Tự kiểm tra

**Khi máy chủ đổi tên trường dữ liệu, Adapter giúp gì?**  
Gợi ý: Sửa phép ánh xạ ở ranh giới để phần nghiệp vụ tiếp tục đọc hợp đồng nội bộ.

**Strategy và Factory có trách nhiệm gì trong một bài toán xếp hạng?**  
Gợi ý: Strategy tính thứ tự. Factory có thể chọn và khởi tạo Strategy dựa vào cấu hình.

**Khi nào một pattern làm code khó bảo trì hơn?**  
Gợi ý: Khi nó thêm lớp, hợp đồng hoặc vòng đời quản lý mà phần thay đổi thực tế quá nhỏ để có lợi.

## Monorepo (pnpm workspaces)

### Là gì

Monorepo là một kho mã chứa nhiều ứng dụng hoặc thư viện. Workspace là nhóm package mà package manager quản lý cùng nhau. Ví dụ dùng pnpm 12, trình quản lý package JavaScript mã nguồn mở do dự án pnpm duy trì.

Tài liệu chính thức: https://pnpm.io/workspaces

### Dùng để làm gì

Monorepo hữu ích khi một thay đổi ở thư viện nội bộ phải được cập nhật và kiểm tra cùng lúc ở ứng dụng sử dụng nó. pnpm workspaces khai báo package nào thuộc kho và chúng phụ thuộc nhau ra sao. Nhiều kho riêng với thư viện phát hành qua registry, nơi lưu và phân phối package, phù hợp hơn khi quyền truy cập phải tách theo kho. npm workspaces là lựa chọn cùng mô hình nếu nhóm đã chuẩn hóa chuỗi công cụ trên npm.

### Kiến thức cần học

- [ ] **Manifest và dependency graph.** Mỗi package có `package.json`, tức bản khai báo tên, script và phụ thuộc. Quan hệ phụ thuộc được lấy từ manifest để công cụ chọn package cần build hoặc kiểm tra, kể cả khi mọi thư mục cùng một kho.
- [ ] **Workspace protocol.** `workspace:*` yêu cầu pnpm tìm đúng package cục bộ, tránh vô tình tải bản trùng tên từ registry. Khi đóng gói để phát hành, pnpm chuyển khai báo này thành phiên bản tương ứng của package nội bộ.
- [ ] **Content-addressable store và lockfile.** Store lưu nội dung package theo dấu vân tay của tệp để tái sử dụng giữa các dự án. Lockfile ghi kết quả giải phiên bản cùng dữ liệu kiểm tra toàn vẹn. Ghim phiên bản pnpm và dùng `--frozen-lockfile` trong CI, hệ thống kiểm tra mỗi thay đổi, để cài đặt lỗi ngay khi manifest lệch lockfile.
- [ ] **Public exports và peer dependencies.** `exports` định nghĩa các đường import công khai. `peerDependencies` khai báo phiên bản thư viện mà bên dùng phải cung cấp, phù hợp với thư viện component cần chạy cùng bản React của ứng dụng chủ.
- [ ] **Phạm vi chạy việc trong CI.** Khi build một ứng dụng, chọn nó cùng các package mà nó phụ thuộc. Khi đổi thư viện, kiểm tra thêm các package dùng thư viện đó. Bộ nhớ đệm kết quả build là trách nhiệm của công cụ như Nx hoặc Turborepo, hoặc của cấu hình CI.
- [ ] **Phát hành và tương thích.** Chọn phiên bản chung hoặc theo từng package dựa trên nhịp phát hành và người dùng bên ngoài kho. Kiểm tra cả sản phẩm đã đóng gói để phát hiện đường dẫn hoặc tệp chỉ tình cờ có sẵn khi chạy trong workspace.

### Code ví dụ

Tại gốc kho, khai báo thành viên trong `pnpm-workspace.yaml`.

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```
**Giải thích code:**

- Hai mẫu đường dẫn chọn package ứng dụng và thư viện. Mỗi thư mục khớp có manifest riêng.
- pnpm dựa vào manifest của các thành viên để liên kết package trong lần cài đặt ở gốc.

Trong `apps/storefront/package.json`, khai báo phụ thuộc vào `packages/catalog`, nơi có manifest mang tên `@demo/catalog`.

```json
{
  "name": "@demo/storefront",
  "private": true,
  "dependencies": {
    "@demo/catalog": "workspace:*"
  }
}
```
**Giải thích code:**

- `private` ngăn phát hành nhầm package ứng dụng. `workspace:*` yêu cầu `@demo/catalog` tồn tại trong kho.
- Khi các package đã có script `build`, `pnpm --filter "@demo/storefront..." run build` chọn ứng dụng và các phụ thuộc của nó. `pnpm --filter "...@demo/catalog" run test` chọn thư viện và các package phụ thuộc ngược để kiểm tra sau thay đổi. [Cú pháp filter của pnpm](https://pnpm.io/filtering)

### Luồng chạy

```flow
Phát hiện thành viên :: pnpm đọc pnpm-workspace.yaml và các manifest tương ứng
Giải phụ thuộc :: pnpm kiểm tra lockfile, xác định phiên bản bên ngoài và đối chiếu các package workspace
Liên kết package :: pnpm đặt nội dung tải về vào store và tạo liên kết theo cây phụ thuộc
Chọn phạm vi :: CI lọc package cần build hoặc kiểm tra dựa trên thay đổi và quan hệ phụ thuộc
Chạy script :: pnpm chạy script trong từng package thuộc phạm vi đã chọn
```

Cài đặt với `--frozen-lockfile` dừng khi lockfile thiếu hoặc cần cập nhật. Phụ thuộc `workspace:` không tìm thấy cũng làm cài đặt dừng.

### Lỗi hay gặp

- Import thẳng `src` của package khác. Khai báo phụ thuộc và import qua `exports` để build riêng vẫn hoạt động.
- Chỉ kiểm tra thư viện vừa sửa. Chạy thêm kiểm tra ở các ứng dụng và thư viện phụ thuộc ngược.
- Tạo vòng giữa các package. Chuyển phần cả hai bên cần vào package nhỏ hơn hoặc chuyển giao tiếp về module cấp trên.
- Cài riêng một thư viện `workspace:` bên ngoài cấu trúc kho. Đóng gói hoặc phát hành nó với manifest đã được pnpm chuyển đổi.

### Tự kiểm tra

**Khi nào dùng `@demo/storefront...` và khi nào dùng `...@demo/catalog`?**  
Gợi ý: Dấu ba chấm phía sau chọn các phụ thuộc. Dấu ở phía trước chọn các bên đang dùng package.

**Ứng dụng chạy trong kho nhưng thư viện đã phát hành bị lỗi import. Kiểm tra gì?**  
Gợi ý: Kiểm tra nội dung gói, `exports`, đường dẫn tệp đã build và phụ thuộc được khai báo.

**Theo dõi thay đổi lockfile cùng manifest giúp CI phát hiện vấn đề gì?**  
Gợi ý: `--frozen-lockfile` phát hiện kết quả giải phụ thuộc chưa được cập nhật tương ứng với thay đổi manifest.

## amCharts 5

### Là gì

amCharts 5 là bộ thư viện trực quan hóa JavaScript và TypeScript do amCharts phát triển. Nó hỗ trợ biểu đồ, bản đồ và tương tác như phóng to, thu nhỏ. Ví dụ dùng `@amcharts/amcharts5` major 5.

Tài liệu chính thức: https://docs.amcharts.com/v5/charts/xy-chart/

### Dùng để làm gì

Dùng khi dashboard cần phối hợp nhiều trục, series, tooltip hoặc thao tác trên chuỗi thời gian và bản đồ. Series là một tập điểm dữ liệu được vẽ như một đường, nhóm cột hoặc hình thức hiển thị khác. Với một số ít giá trị tĩnh, bảng hoặc biểu đồ đơn giản dễ đọc và ít chi phí hơn. Apache ECharts là lựa chọn khi ứng dụng cần nhiều loại biểu đồ với mô hình cấu hình khác.

### Kiến thức cần học

- [ ] **Root, chart, axis và series**. `Root` sở hữu cấu hình và tài nguyên của biểu đồ trong một vùng DOM. Chart chứa các trục, còn mỗi series ánh xạ trường dữ liệu vào trục mà nó sử dụng.
- [ ] **Trục thời gian và độ phân giải**. `DateAxis` dùng mốc thời gian theo mili giây, và `baseInterval` mô tả độ phân giải cơ bản của dữ liệu. Sắp xếp điểm theo thời gian tăng dần và thống nhất cách hiển thị múi giờ trước khi phân nhóm hay đối chiếu số liệu.
- [ ] **Miền giá trị và dữ liệu thiếu**. Phân biệt `0` đã đo với mẫu không có giá trị. Chọn rõ cách biểu diễn đoạn đứt và miền trục để người xem hiểu đúng biến động cũng như đơn vị đo.
- [ ] **Cập nhật dữ liệu và vòng đời DOM**. Tạo `Root` khi vùng hiển thị đã có mặt, gọi `series.data.setAll` để thay dữ liệu khi cấu trúc chart giữ nguyên. Gọi `root.dispose()` khi tháo component để dọn cả các phần con.
- [ ] **Phân nhóm thời gian và chi phí vẽ**. Có thể gom điểm theo khoảng trên `DateAxis` hoặc tổng hợp trước ở máy chủ. Chọn phép tổng hợp theo ý nghĩa của số liệu, ví dụ tổng số lượt trong ngày và giá trị cực đại của một phép đo.
- [ ] **Khả năng đọc và truy cập**. Ghi nhãn đơn vị ở trục hoặc tên series, dùng dấu hiệu bổ sung ngoài màu khi cần, và cung cấp bảng hoặc bản tóm tắt cho số liệu cần tra chính xác. Kiểm tra cách biểu đồ đọc được khi dùng bàn phím và phóng chữ.

### Code ví dụ

Gọi `mountCapacityChart(host)` với một phần tử đã gắn vào DOM và có chiều cao xác định. Dùng hàm trả về làm cleanup khi tháo component.

```ts
import * as am5 from '@amcharts/amcharts5';
import * as am5xy from '@amcharts/amcharts5/xy';

export function mountCapacityChart(host: HTMLElement) {
  const root = am5.Root.new(host);
  root.utc = true;
  const chart = root.container.children.push(am5xy.XYChart.new(root, {}));
  const xAxis = chart.xAxes.push(am5xy.DateAxis.new(root, {
    baseInterval: { timeUnit: 'day', count: 1 },
    renderer: am5xy.AxisRendererX.new(root, {}),
  }));
  const yAxis = chart.yAxes.push(am5xy.ValueAxis.new(root, {
    renderer: am5xy.AxisRendererY.new(root, {}),
  }));
  const series = chart.series.push(am5xy.LineSeries.new(root, {
    name: 'Số đơn hoàn tất', xAxis, yAxis,
    valueXField: 'day', valueYField: 'count', connect: false,
  }));

  series.data.setAll([
    { day: Date.UTC(2026, 0, 1), count: 8 },
    { day: Date.UTC(2026, 0, 2), count: 11 },
  ]);
  return () => root.dispose();
}
```
**Giải thích code:**

- `Root.new` khởi tạo tài nguyên trên phần tử `host`. `root.utc = true` dùng UTC khi trục xử lý thời gian, tương thích với mốc tạo bằng `Date.UTC`.
- `DateAxis` và `ValueAxis` nhận trường từ series theo `valueXField` và `valueYField`. `baseInterval` đặt độ phân giải theo ngày, còn `connect: false` cho phép đường đứt khi có khoảng trống phù hợp.
- `setAll` truyền các điểm đã sắp xếp tăng dần. Hàm trả về hủy `Root` và các phần tử con do nó sở hữu.

### Luồng chạy

```flow
Gắn vùng hiển thị :: Component chuẩn bị phần tử DOM có kích thước xác định
Tạo Root :: amCharts tạo tài nguyên và vùng chứa biểu đồ
Lắp trục và series :: Mỗi series được gắn trục và tên trường dữ liệu
Nạp dữ liệu :: Series tạo mục dữ liệu và ánh xạ qua trục để vẽ
Cập nhật hoặc dọn :: Ứng dụng thay dữ liệu trên series đang có hoặc dispose Root khi rời màn hình
```

Nếu nguồn trả tập rỗng, hiển thị trạng thái rỗng rõ ràng. Nếu phần tử chưa có kích thước, chờ bố cục ổn định rồi kiểm tra kích thước trước khi khởi tạo.

### Lỗi hay gặp

- Tạo `Root` mới mỗi khi mảng đổi. Hãy cập nhật dữ liệu trên series hiện có và dọn `Root` khi host bị tháo.
- Truyền Unix timestamp theo giây hoặc chuỗi ngày mơ hồ. Hãy chuẩn hóa thành mili giây và kiểm tra múi giờ biểu đồ.
- Nối đường qua mẫu thiếu khiến người xem hiểu là có dữ liệu. Hãy đặt chính sách khoảng trống theo độ phân giải và giải thích trong giao diện.
- Gộp cùng một cách cho tổng giao dịch và nhiệt độ tối đa. Hãy chọn hàm tổng hợp theo ý nghĩa số liệu.

### Tự kiểm tra

1. Vì sao `DateAxis` có thể hiển thị sai ngày dù số timestamp hợp lệ?  
Gợi ý: Nhãn và ranh giới ngày có thể dùng múi giờ khác với quy ước tạo dữ liệu.
2. Khi nào nên gọi `series.data.setAll` thay vì tạo lại chart?  
Gợi ý: Khi dữ liệu thay đổi nhưng trục, dạng series và host vẫn giữ nguyên.
3. Vì sao cần chọn phép tổng hợp trước khi nhóm dữ liệu theo tuần?  
Gợi ý: Hình khối có thể giống nhau nhưng tổng, trung bình và cực đại trả lời các câu hỏi khác nhau.

## ApexCharts

### Là gì

ApexCharts là thư viện biểu đồ JavaScript do nhóm ApexCharts phát triển, có thể tích hợp trực tiếp hoặc qua wrapper, tức component trung gian của framework. Ví dụ dùng gói lõi `apexcharts` major 8.

Tài liệu chính thức: https://apexcharts.com/docs/methods/

### Dùng để làm gì

Dùng khi cần biểu đồ thống kê tương tác từ mô hình `series` và `options`, chẳng hạn đường, cột hoặc vùng trong dashboard. Với một vài số đo tĩnh, bảng hoặc định dạng văn bản có thể đáp ứng tốt hơn yêu cầu tra cứu. Apache ECharts là lựa chọn nếu cần hệ sinh thái kiểu biểu đồ hoặc pipeline dữ liệu theo cấu hình của ECharts.

### Kiến thức cần học

- [ ] **`series`, options và kiểu trục**. `series` mô tả dữ liệu, `options` mô tả cách biểu đồ xử lý và hiển thị. Dùng trục `datetime` với timestamp đã chuẩn hóa để một khoảng 48 giờ chiếm khoảng cách gấp đôi 24 giờ.
- [ ] **Formatter, đơn vị và giá trị rỗng**. Formatter là hàm đổi giá trị sang nhãn hiển thị cho trục hoặc tooltip. Giữ giá trị số gốc trong series và chỉ định dạng ở tầng hiển thị để tránh sai khi sắp xếp, tính miền hoặc nhóm dữ liệu.
- [ ] **`render`, `updateSeries` và `updateOptions`**. `render` dựng phiên bản đầu, `updateSeries` thay tập series, còn `updateOptions` đổi cấu hình và có thể đưa dữ liệu mới vào cùng lượt khi cần đồng bộ trục. Chờ Promise cập nhật khi bước tiếp theo phụ thuộc biểu đồ đã vẽ lại.
- [ ] **Vòng đời framework và SSR**. Khởi tạo phiên bản dùng DOM sau khi host ở trình duyệt đã được gắn và gọi `destroy` khi tháo. Nếu wrapper quản lý instance, truyền dữ liệu qua API của wrapper và giữ mỗi vùng đồ thị có một chủ sở hữu.
- [ ] **Mật độ dữ liệu và tương tác**. Lấy mẫu hoặc tổng hợp theo phạm vi người dùng đang xem để giảm số điểm họ phải đọc. Đo chi phí redraw, tooltip và cuộn khi cập nhật thường xuyên, đồng thời kiểm tra trạng thái tương phản và bàn phím.
- [ ] **Tương thích và khả năng đọc**. Kiểm tra cặp phiên bản lõi và wrapper khi nâng major vì mặc định hoặc DOM có thể thay đổi. Bổ sung nhãn có đơn vị và bản thay thế dạng bảng cho dữ liệu người dùng cần đọc chính xác.

### Code ví dụ

Trong mã chạy ở trình duyệt, `await mountOrdersChart(host)` với một phần tử DOM đã được gắn. Dùng hàm trả về để dọn khi rời màn hình.

```ts
import ApexCharts from 'apexcharts';

export async function mountOrdersChart(host: HTMLElement) {
  const firstDay = { x: Date.UTC(2026, 0, 1), y: 8 };
  const chart = new ApexCharts(host, {
    chart: { type: 'line', height: 240 },
    series: [{ name: 'Đơn hoàn tất', data: [firstDay] }],
    xaxis: { type: 'datetime', labels: { datetimeUTC: true } },
  });

  try {
    await chart.render();
    await chart.updateSeries([{
      name: 'Đơn hoàn tất',
      data: [firstDay, { x: Date.UTC(2026, 0, 3), y: 11 }],
    }], false);
  } catch (error) {
    chart.destroy();
    throw error;
  }
  return () => chart.destroy();
}
```
**Giải thích code:**

- Dữ liệu dạng `{ x, y }` dùng mốc UTC theo mili giây. Trục `datetime` giữ khoảng cách thời gian thật và `datetimeUTC` hiển thị nhãn theo UTC.
- `render()` dựng biểu đồ ban đầu. `updateSeries(..., false)` thay dữ liệu bằng mảng mới và tắt animation cho lần cập nhật minh họa.
- `destroy()` dọn phiên bản nếu quá trình dựng hoặc cập nhật lỗi, và làm cleanup cho trường hợp mount thành công.

### Luồng chạy

```flow
Tạo instance :: Ứng dụng truyền host, kiểu biểu đồ, trục và series ban đầu
Render :: ApexCharts dựng biểu đồ và gắn tương tác lên vùng hiển thị
Đổi dữ liệu :: Ứng dụng gọi updateSeries hoặc updateOptions khi có kết quả mới
Vẽ lại :: Thư viện xử lý dữ liệu mới và cập nhật trục cùng phần hiển thị theo cấu hình
Hủy instance :: Ứng dụng gọi destroy khi không còn dùng biểu đồ
```

Nếu dữ liệu và miền trục cần đổi cùng nhau, đưa cả hai vào một lần `updateOptions`. Với luồng dữ liệu đến dồn dập, gom các bản cập nhật theo cửa sổ phù hợp với giao diện.

### Lỗi hay gặp

- Dùng nhãn ngày làm trục `category` cho dữ liệu thời gian có khoảng cách không đều. Hãy dùng timestamp với trục `datetime` khi độ dài khoảng cách có ý nghĩa.
- Gọi `updateSeries` với riêng điểm mới rồi mất dữ liệu cũ. Hãy truyền toàn bộ series thay thế hoặc dùng `appendData` khi chủ đích là nối thêm điểm theo series.
- Tạo chart mới mỗi lần render component. Hãy giữ instance theo vòng đời host và cập nhật bằng phương thức đã có.
- Chuyển số thành chuỗi có dấu phân cách trước khi đưa vào `series`. Hãy giữ số gốc và dùng formatter của nhãn hoặc tooltip.

### Tự kiểm tra

1. `updateSeries` thay gì khi nhận series chỉ chứa một điểm?  
Gợi ý: Nó thay mảng series và tập dữ liệu bằng nội dung được truyền, nên các điểm cũ vắng khỏi mảng mới sẽ biến mất.
2. Tại sao hai ngày trống vẫn ảnh hưởng vị trí điểm trên trục `datetime`?  
Gợi ý: Trục biểu diễn độ chênh thời gian thật, kể cả khi giữa hai mốc không có bản ghi.
3. Khi nào nên gộp dữ liệu với thay đổi cấu hình vào `updateOptions`?  
Gợi ý: Khi chúng phải có hiệu lực cùng lúc, ví dụ dữ liệu mới đi với miền trục mới.

## E2E Testing

### Là gì

End-to-end testing (E2E Testing) là thực hành kiểm thử luồng hoàn chỉnh từ điểm vào của người dùng đến kết quả quan sát được qua các lớp ứng dụng. Đây là thực hành chung của ngành. Ví dụ dùng cách phân tầng kiểm thử trong bài The Practical Test Pyramid của Ham Vocke. Mẫu YAML mô tả kế hoạch kiểm thử và độc lập với phiên bản công cụ.

Tài liệu chính thức: https://martinfowler.com/articles/practical-test-pyramid.html

### Dùng để làm gì

Dùng E2E cho một số hành trình quan trọng, chẳng hạn tạo đơn và xác nhận đơn còn hiển thị sau khi tải lại trang. Dùng unit test, tức kiểm thử một đơn vị mã, cho các tổ hợp quy tắc tính giá. Dùng integration test, tức kiểm thử các thành phần phối hợp, cho việc lưu đơn và hành vi khi giao dịch thất bại. Hai lớp này chạy nhanh hơn và chỉ rõ vùng lỗi hơn khi hành vi cần kiểm tra nằm trong phạm vi của chúng.

### Kiến thức cần học

- [ ] **Chọn hành trình theo rủi ro.** Chọn hành trình có hậu quả rõ khi hỏng và dễ gặp lỗi ở điểm giao giữa UI, API và kho dữ liệu. Kiểm tra dấu hiệu người dùng thấy, chẳng hạn đơn mới xuất hiện sau khi tải lại.
- [ ] **Đặt ranh giới kiểm thử.** Giữ các lớp thuộc hành trình thật trong môi trường kiểm thử. Với dịch vụ ngoài nhóm quản lý, dùng môi trường thử của nhà cung cấp khi cần kiểm tra kết nối, hoặc dùng bản mô phỏng và ghi rõ phần nằm ngoài phạm vi.
- [ ] **Cô lập dữ liệu và trạng thái.** Chuẩn bị dữ liệu thử qua điểm thiết lập phù hợp và cấp mã riêng cho từng test hoặc lượt chạy. Giữ thao tác chính trong bài test và dọn dữ liệu ngay cả khi kiểm tra thất bại để chạy song song an toàn.
- [ ] **Chẩn đoán flaky test.** Flaky test là bài lúc đạt lúc lỗi trên cùng phiên bản mã. Chờ trạng thái quan sát được với thời hạn rõ, xem log và trace (bản ghi các bước chạy), rồi xử lý nguyên nhân như dữ liệu dùng chung hoặc yêu cầu nền chưa xong.
- [ ] **Chọn điểm chạy trong CI.** CI (Continuous Integration) tự động tích hợp và kiểm tra thay đổi. Chạy smoke suite nhỏ, tức nhóm bài xác nhận luồng chính, trên pull request sau kiểm tra nhanh và khi môi trường đã sẵn sàng. Chạy bộ rộng hơn trên nhánh chính, theo lịch hoặc trước khi phát hành tùy mức rủi ro.

### Code ví dụ

Mẫu YAML ghi phạm vi một bài kiểm thử và điều kiện chạy trong CI.

```yaml
scenario: Tạo đơn và xem lại sau khi tải trang
setup:
  account: Tài khoản thử riêng cho bài
  product: Sản phẩm thử còn hàng
actions:
  - Tạo đơn qua giao diện và ghi lại mã đơn hiển thị
  - Tải lại trang lịch sử đơn
assert: Danh sách có đúng mã đơn vừa tạo
cleanup: Dọn dữ liệu thuộc bài kể cả khi bài thất bại
ci:
  pull_request: Chạy khói trên trình duyệt chính
  nightly: Chạy thêm trên các trình duyệt được hỗ trợ
```
**Giải thích code:**

- `setup` cấp dữ liệu nhân tạo riêng, nên bài này chạy được độc lập.
- `actions` và `assert` xác nhận kết quả qua giao diện sau một lượt đọc mới.
- `ci` nêu mục đích của mỗi lượt chạy. Xem mục [Playwright](#playwright) để chuyển kịch bản này thành bài kiểm thử trình duyệt.

### Luồng chạy

```flow
Chuẩn bị :: CI dựng ứng dụng và chờ các dịch vụ kiểm thử sẵn sàng.
Tạo dữ liệu :: Bộ kiểm thử cấp tài khoản và dữ liệu riêng cho kịch bản.
Chạy hành trình :: Trình duyệt thao tác qua giao diện và kiểm tra kết quả sau khi tải lại.
Lưu bằng chứng :: CI lưu kết quả và các bản ghi cần thiết để điều tra lỗi.
Dọn môi trường :: Bộ kiểm thử thu hồi dữ liệu hoặc hủy môi trường cô lập.
```

Nếu môi trường chưa sẵn sàng, dùng log khởi động để khoanh vùng. Nếu bài chỉ đạt khi chạy lại, lưu bằng chứng của lần lỗi đầu và giao người xử lý.

### Lỗi hay gặp

- Lặp toàn bộ tổ hợp đầu vào qua trình duyệt. Đưa các biến thể quy tắc xuống unit test và giữ vài luồng tiêu biểu ở E2E.
- Dùng dữ liệu do bài trước tạo. Cấp fixture, tức dữ liệu chuẩn bị cho bài, riêng để bài có thể chạy một mình.
- Dùng thời gian chờ cố định hoặc tăng số lần thử lại để CI báo đạt. Chờ tín hiệu nghiệp vụ và theo dõi các bài từng lỗi trong lần chạy đầu.
- Chặn mọi pull request bằng bộ bài chậm. Giữ nhóm bài ngắn để phát hiện hồi quy chính và chạy bộ đầy đủ ở điểm phù hợp.

### Tự kiểm tra

1. Lỗi làm tròn giá ở một trong nhiều mức giảm nên bắt ở tầng nào?  
   Gợi ý: Dùng unit test cho quy tắc tính và giữ một mức đại diện để kiểm tra giá hiển thị ở E2E.
2. Tại sao một bài luôn đạt khi chạy riêng nhưng hay lỗi khi chạy song song?  
   Gợi ý: Kiểm tra dữ liệu, tài khoản hoặc tài nguyên đã bị bài khác thay đổi.
3. Bạn làm gì khi smoke test chỉ đạt sau lần thử lại?  
   Gợi ý: Đọc trace lần lỗi đầu, kiểm tra trạng thái dịch vụ và dữ liệu rồi xử lý nguyên nhân.

## Code Review

### Là gì

Code Review là thực hành đọc và đánh giá thay đổi mã trước khi tích hợp. Người viết chuẩn bị bối cảnh và bằng chứng, còn người duyệt kiểm tra hành vi và tác động lên hệ thống. Mẫu dùng hướng dẫn Engineering Practices của Google và độc lập với công cụ quản lý mã.

Tài liệu chính thức: https://google.github.io/eng-practices/review/

### Dùng để làm gì

Dùng khi cần một góc nhìn độc lập về tính đúng, khả năng bảo trì và rủi ro phát hành. Dùng kiểm tra tự động cho kiểu dữ liệu, định dạng và hồi quy đã biết. Với thiết kế còn nhiều điểm chưa thống nhất, trao đổi thiết kế trước hoặc cùng viết mã trực tiếp, rồi ghi lại quyết định để người duyệt hiểu phần thay đổi.

### Kiến thức cần học

- [ ] **Chuẩn bị pull request.** Pull request (PR) là yêu cầu tích hợp thay đổi. Tác giả tự đọc diff, tức phần khác biệt giữa hai phiên bản, rồi nêu bối cảnh, hành vi mới, cách xác minh và chỗ muốn người duyệt xem kỹ.
- [ ] **Chia PR theo một mục tiêu.** Tách việc định dạng hoặc đổi tên diện rộng khỏi thay đổi hành vi nếu từng phần có thể tích hợp an toàn. Giữ mã sử dụng và bài kiểm thử liên quan cùng thay đổi để người duyệt có đủ ngữ cảnh.
- [ ] **Đọc theo rủi ro.** Xác nhận phạm vi, lần từ điểm gọi đến trạng thái lỗi và dữ liệu cũ, rồi kiểm hợp đồng, phân quyền, hiệu năng hoặc khả năng dùng bằng bàn phím tùy bề mặt thay đổi. Xem bài kiểm thử có chứng minh đúng hành vi hay chỉ lặp lại cách cài đặt.
- [ ] **Phản hồi có thể xử lý.** Nêu tình huống, hậu quả và kết quả cần đạt. Phân biệt lỗi cần sửa trước khi tích hợp với góp ý tùy chọn. Tác giả trả lời bằng thay đổi, bằng chứng hoặc lý do giữ phương án hiện tại.
- [ ] **Đọc thay đổi do AI tạo.** Tác giả phải giải thích được từng phần có ảnh hưởng. Người duyệt đối chiếu API với phiên bản đang cài, rà phụ thuộc và tệp ngoài phạm vi, và kiểm tra bài test có thể thất bại khi lỗi thực sự xảy ra.

### Code ví dụ

Mẫu ghi chú dùng chung cho tác giả và người duyệt của một PR sửa bộ lọc.

```yaml
author:
  goal: Giữ bộ lọc khi tải lại trang danh mục
  scope: Đọc và ghi bộ lọc qua URL
  evidence: Thử tải lại, dùng nút Back và mở URL có bộ lọc sai
reviewer:
  check:
    - URL hợp lệ cũ vẫn mở được
    - Giá trị sai có mặc định rõ ràng
    - Bài kiểm thử kiểm tra trạng thái sau khi tải lại
  blocking: URL có page=0 làm bảng trống. Hãy đưa về trang 1 và thêm test.
  optional: Có thể đổi tên hàm để thể hiện đầu vào là query string.
```
**Giải thích code:**

- `author` nêu một mục tiêu và các bước người duyệt có thể lặp lại.
- `check` nối thay đổi với người gọi cũ, đường lỗi và bằng chứng kiểm thử.
- `blocking` chỉ ra đầu vào tái hiện và hành vi cần sửa. `optional` đánh dấu đề xuất có thể xử lý sau.

### Lỗi hay gặp

- Đọc từng dòng mà bỏ qua hành vi cần đạt. Đọc mô tả và ít nhất một điểm gọi trước khi xem chi tiết.
- Bỏ sót tác động vì diff nhỏ. Kiểm tra dữ liệu cũ, nhánh lỗi và phạm vi dùng chung của phần được sửa.
- Dùng góp ý về sở thích làm điều kiện duyệt. Nêu căn cứ hoặc đánh dấu góp ý là tùy chọn.
- Tin rằng thay đổi AI đúng vì tất cả bài kiểm thử đạt. Xem mỗi bài thực sự khẳng định điều gì và đối chiếu các API, quyền hoặc phụ thuộc mới.

### Tự kiểm tra

1. Bạn chia thế nào một PR vừa đổi tên hàng loạt vừa sửa cách đọc bộ lọc?  
   Gợi ý: Tách phần đổi tên giữ nguyên hành vi và giữ lỗi cùng bài kiểm thử hồi quy trong PR sửa hành vi.
2. Một góp ý cần có gì để tác giả xử lý ngay?  
   Gợi ý: Nêu bối cảnh, hậu quả quan sát được, điều kiện chấp nhận và mức độ cần sửa.
3. AI thêm một hàm từ thư viện đang cài và CI đều đạt. Bạn kiểm thêm gì?  
   Gợi ý: Đối chiếu API ở đúng phiên bản và xem có bài nào chạy qua nhánh gọi hàm khi dữ liệu bất thường.

## Storybook

### Là gì

Storybook là công cụ phát triển và tài liệu hóa component do nhóm Storybook và cộng đồng phát triển. Một story là một tình huống dựng component với đầu vào và môi trường xác định. Ví dụ dùng Storybook 11 với `@storybook/react-vite` và Component Story Format 3, định dạng story bằng module JavaScript hoặc TypeScript vẫn được hỗ trợ.

Tài liệu chính thức: https://storybook.js.org/docs/writing-stories/typescript

### Dùng để làm gì

Dùng khi cần dựng độc lập các trạng thái khó mở từ ứng dụng, chẳng hạn rỗng, lỗi, đang tải hoặc hộp thoại sau một lượt bấm. Nếu cần kiểm chứng đăng nhập, định tuyến hoặc dữ liệu đi qua nhiều hệ thống thật, dùng môi trường ứng dụng và kiểm thử end-to-end, tức kiểm thử luồng hoàn chỉnh, bằng Playwright. Với một số ít trạng thái và không cần catalogue, bộ kiểm thử component của framework có thể đủ.

### Kiến thức cần học

- [ ] **Component, story và Canvas**. Component là mã giao diện sản phẩm, story đặt component vào một ngữ cảnh cụ thể và Canvas hiển thị kết quả đó. Tạo story theo trạng thái người dùng thực sự gặp để mỗi mục có lý do tồn tại.
- [ ] **Component Story Format và metadata**. Với CSF 3, default export mô tả nhóm story và component, còn named export là từng story. Gắn kiểu `Meta` và `StoryObj` giúp phát hiện prop hoặc biến thể khai báo sai.
- [ ] **Args, Controls và trạng thái**. Args là đầu vào của story mà Controls có thể điều chỉnh để khám phá giao diện. Đặt giá trị mặc định ở metadata và ghi đè từng story để thể hiện các trạng thái quan trọng.
- [ ] **Decorators, parameters và dữ liệu giả lập**. Decorator bọc story bằng theme, router hoặc provider để tái tạo môi trường. Parameters cấu hình Storybook hoặc addon, còn mock là dữ liệu hoặc hành vi thay thế giúp chạy lặp lại mà không phụ thuộc máy chủ thật.
- [ ] **`play` và truy vấn theo ngữ nghĩa**. `play` chạy sau render và mô phỏng thao tác qua `userEvent`. Truy vấn theo vai trò và tên nút để kiểm tra cách người dùng thực sự tìm điều khiển, rồi chờ assertion hoàn thành.
- [ ] **Kiểm thử ngoài Canvas**. Vitest addon có thể chạy tương tác story trong dự án dùng trình đóng gói Vite. Kiểm tra ảnh giúp phát hiện sai lệch trình bày, còn kiểm thử end-to-end vẫn cần cho các hợp đồng giữa nhiều màn hình và hệ thống.

### Code ví dụ

Trong dự án Storybook React Vite, tạo component `counter-button.tsx`.

```tsx
import { useState } from 'react';

export function CounterButton({ initial = 0 }: { initial?: number }) {
  const [count, setCount] = useState(initial);
  return (
    <button type="button" onClick={() => setCount(value => value + 1)}>
      Số lượng {count}
    </button>
  );
}
```
**Giải thích code:**

- `initial` đặt state ban đầu của component. Nút tăng state theo một đơn vị, và nhãn thay đổi theo kết quả mới để story có thể kiểm tra hành vi.

Đặt story bên cạnh trong `counter-button.stories.tsx` và bảo đảm cấu hình `stories` bao gồm tệp này.

```tsx
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CounterButton } from './counter-button';

const meta = {
  component: CounterButton,
  args: { initial: 2 },
} satisfies Meta<typeof CounterButton>;
export default meta;

type Story = StoryObj<typeof meta>;
export const Increments: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Số lượng 2' }));
    await expect(canvas.getByRole('button', { name: 'Số lượng 3' })).toBeVisible();
  },
};
```
**Giải thích code:**

- Metadata trỏ tới component thật và đặt `initial` là `2`. `satisfies` kiểm tra cấu hình mà vẫn giữ kiểu suy ra để `StoryObj` biết các args.
- `Increments` là một story có tương tác. `play` truy vấn trong Canvas, bấm theo tên nút hiện tại và kiểm tra nút với tên mới sau thao tác.

### Luồng chạy

```flow
Tìm story :: Storybook nhận diện các module story theo cấu hình
Nạp metadata :: Storybook ghép args và decorator ở các phạm vi liên quan
Render Canvas :: Framework dựng component với đầu vào và provider đã chọn
Chạy play :: Storybook mô phỏng tương tác và ghi lại kết quả assertion khi có
Hiển thị kết quả :: Người dùng xem giao diện, Controls hoặc lỗi của bước tương tác
```

Nếu provider hoặc mock bị thiếu, sửa môi trường của story trước khi kết luận component lỗi. Khi `play` fail, xem bước thao tác và phần tử được truy vấn trong Canvas.

### Lỗi hay gặp

- Dùng dữ liệu thật thay đổi theo thời gian làm mặc định. Hãy cố định dữ liệu giả lập cho từng story cần lặp lại.
- Chỉ có story cho trạng thái thành công. Hãy thêm các trạng thái quan trọng như rỗng, đang tải và lỗi với args rõ ràng.
- Truy vấn bằng class CSS rồi test hỏng sau khi đổi style. Hãy chọn phần tử theo vai trò và tên khi có thể.
- Quên `await` lời gọi `userEvent` và `expect` trong `play`. Hãy chờ từng bước để Storybook ghi được đúng thứ tự và kết quả.

### Tự kiểm tra

1. Khi nào chọn `args` và khi nào chọn decorator?  
Gợi ý: `args` đặt đầu vào component, còn decorator dựng môi trường bao quanh như theme hoặc router.
2. Vì sao nên tạo story riêng cho trạng thái lỗi?  
Gợi ý: Có thể mở và kiểm tra trực tiếp trạng thái đó mà không cần ép máy chủ thật trả lỗi.
3. Story `Increments` chứng minh điều gì qua tên nút?  
Gợi ý: Thao tác bấm đổi state, rồi tên truy cập của nút phản ánh số mới.

## Design Tokens

### Là gì

Design token là giá trị thiết kế có tên, kiểu và ý nghĩa, ví dụ màu văn bản hoặc khoảng cách của một điều khiển. Design Tokens Community Group xây dựng định dạng trao đổi dữ liệu cho công cụ thiết kế và mã nguồn. Ví dụ dùng bản ổn định DTCG 2025.10, được đánh số theo năm và tháng.

Tài liệu chính thức: https://www.designtokens.org/tr/2025.10/format/

### Dùng để làm gì

Dùng khi nhiều component, theme hoặc nền tảng cần chia sẻ cùng quyết định thiết kế và kiểm soát tác động khi đổi. Với một trang web nhỏ, custom properties viết tay có thể đủ. Một dự án cần xuất cả CSS, mã ứng dụng và dữ liệu cho công cụ thiết kế có thể dùng định dạng nguồn chung theo DTCG và một công cụ chuyển đổi như Style Dictionary.

### Kiến thức cần học

- [ ] **Tên, kiểu và giá trị**. Một token có tên để nơi dùng tham chiếu, kiểu để công cụ hiểu cách kiểm tra và chuyển đổi, và giá trị cụ thể ở `$value`. Tên và ý nghĩa nên ổn định khi giá trị như mã màu thay đổi.
- [ ] **Primitive, semantic và component token**. Primitive mô tả giá trị nền như một sắc xanh, semantic mô tả vai trò như màu chữ chính, và component token mô tả nhu cầu riêng như màu chữ của nút. Tầng component có ích khi cần quy ước ổn định riêng cho component, còn vai trò chung nên được tái sử dụng.
- [ ] **Alias và kiểm tra tham chiếu**. Alias tham chiếu một token khác thay vì chép giá trị. Bộ giải tham chiếu cần phát hiện đường dẫn thiếu, kiểu không khớp và vòng phụ thuộc trước khi phát hành.
- [ ] **Mode và theme**. Mode là một bối cảnh như sáng, tối hoặc tương phản cao. Giữ vai trò semantic ổn định và chọn giá trị nền theo mode để component dùng cùng tên token trong mọi theme.
- [ ] **Chuyển đổi theo nền tảng**. Công cụ có thể phát CSS custom properties cho web và kiểu dữ liệu tương ứng cho nền tảng khác. Thống nhất đơn vị, cách đặt tên và việc giữ alias trước khi tạo đầu ra để hạn chế sai lệch giữa các nơi dùng.
- [ ] **Kiểm tra và phát hành thay đổi**. Xem việc đổi tên hoặc kiểu token như đổi một phần hợp đồng công khai. Kiểm tra cặp màu chữ và nền, trạng thái focus và các màn hình thực tế vì giá trị hợp lệ về cú pháp vẫn có thể khó nhìn khi đặt cạnh nhau.

### Code ví dụ

Ví dụ nguồn token JSON theo DTCG 2025.10.

```json
{
  "palette": {
    "ink": { "$type": "color", "$value": { "colorSpace": "srgb", "components": [0, 0, 0] } },
    "paper": { "$type": "color", "$value": { "colorSpace": "srgb", "components": [1, 1, 1] } }
  },
  "text": {
    "primary": { "$type": "color", "$value": "{palette.ink}" }
  },
  "surface": {
    "base": { "$type": "color", "$value": "{palette.paper}" }
  }
}
```
**Giải thích code:**

- Hai token nền dùng kiểu `color` với ba thành phần sRGB chuẩn hóa trong miền từ `0` đến `1`.
- `text.primary` và `surface.base` biểu diễn vai trò. Chuỗi trong ngoặc nhọn trỏ đến đường dẫn token nguồn để một màu nền có thể được dùng lại mà không chép giá trị.

Ví dụ CSS đầu ra giữ alias dưới dạng `var()`. Mode tối đổi cách gán các vai trò khi chạy.

```css
:root {
  --palette-ink: #000;
  --palette-paper: #fff;
  --text-primary: var(--palette-ink);
  --surface-base: var(--palette-paper);
}

[data-theme="dark"] {
  --text-primary: var(--palette-paper);
  --surface-base: var(--palette-ink);
}

.panel {
  color: var(--text-primary);
  background-color: var(--surface-base);
}
```
**Giải thích code:**

- Các biến `--palette-*` giữ giá trị nền. Hai biến vai trò ánh xạ sang giá trị khác theo selector theme, nên vùng con có thể đổi màu khi thuộc tính `data-theme` thay đổi.
- `.panel` chỉ đọc tên có ý nghĩa với nó. Cùng component dùng được trong hai theme mà không cần biết mã màu cụ thể.

### Luồng chạy

```flow
Định nghĩa nguồn :: Nhóm thiết kế và kỹ thuật đặt tên, kiểu, giá trị và alias
Kiểm tra nguồn :: Công cụ đối chiếu định dạng, kiểu và các tham chiếu
Chọn bối cảnh :: Công cụ chọn tập giá trị phù hợp cho từng mode cần phát hành
Chuyển đổi :: Công cụ phát tên và giá trị theo dạng từng nền tảng tiêu thụ
Áp vào giao diện :: Component dùng token semantic và người dùng nhận giá trị từ theme đang hoạt động
```

Nếu alias tạo vòng hoặc trỏ đến tên đã bị xóa, dừng xuất đầu ra và sửa tham chiếu nguồn. Với web, công cụ có thể phát nhiều mode trong cùng CSS để trình duyệt chọn qua selector.

### Lỗi hay gặp

- Dùng trực tiếp `palette.ink` trong mọi component. Hãy dùng token theo vai trò như `text.primary` để đổi theme ở một chỗ.
- Đặt tên semantic theo mã màu, chẳng hạn đặt chữ chính bằng tên một sắc xanh. Hãy đặt theo vai trò để thay sắc độ mà giữ ý nghĩa tên.
- Sửa trực tiếp CSS sinh ra và để JSON giữ giá trị cũ. Hãy cập nhật nguồn token, chạy lại chuyển đổi và so sánh đầu ra.
- Dùng alias vòng hoặc trỏ vào nhóm thay vì token hợp lệ. Hãy kiểm tra tham chiếu lúc build và dùng đường dẫn đến token cụ thể.

### Tự kiểm tra

1. Vì sao component nên đọc `text.primary` dù hiện tại nó trỏ tới `palette.ink`?  
Gợi ý: Tên semantic diễn tả vai trò và có thể trỏ sang màu khác trong theme tối.
2. JSON trong ví dụ định nghĩa theme sáng và tối ở đâu?  
Gợi ý: JSON chỉ định nghĩa bộ giá trị cùng alias cơ bản. CSS minh họa ánh xạ bổ sung cho mode tối.
3. Một token màu hợp lệ về cấu trúc vẫn có thể gây lỗi giao diện nào?  
Gợi ý: Màu chữ và nền có thể thiếu tương phản khi ghép nhau, dù từng giá trị đều hợp lệ.

## Lighthouse

### Là gì

Lighthouse là công cụ kiểm tra tự động mã nguồn mở do nhóm Google Chrome phát triển. Công cụ chạy trang trong trình duyệt và tạo báo cáo về hiệu năng, khả năng tiếp cận, thực hành phát triển web và SEO, tức khả năng được công cụ tìm kiếm đọc và lập chỉ mục. Ví dụ dùng Lighthouse CLI 13.x, giao diện chạy bằng dòng lệnh.

Tài liệu chính thức: https://github.com/GoogleChrome/lighthouse

### Dùng để làm gì

Dùng Lighthouse để đo tải trang trong điều kiện kiểm soát, tìm điểm nghẽn và so sánh trước sau khi thay đổi. Dùng Chrome DevTools Performance nếu cần lần theo một tương tác cụ thể. Dùng Real User Monitoring (RUM), tức đo trên lượt truy cập thực, hoặc Chrome UX Report (CrUX), bộ dữ liệu tổng hợp về trải nghiệm thực từ Chrome. Kiểm tra khả năng tiếp cận tự động vẫn cần bổ sung bằng thao tác bàn phím và trình đọc màn hình. [Tài liệu Web Vitals](https://web.dev/articles/vitals)

### Kiến thức cần học

- [ ] **Lab data và field data.** Lab data đến từ một lần chạy với cấu hình thiết bị và mạng đã chọn. Field data tổng hợp lượt truy cập thực với nhiều thiết bị, mạng và hành vi khác nhau.
- [ ] **Core Web Vitals.** Largest Contentful Paint (LCP) đo thời gian phần tử nội dung lớn nhất đang nhìn thấy được vẽ. Interaction to Next Paint (INP) phản ánh độ trễ tương tác, còn Cumulative Layout Shift (CLS) phản ánh độ xê dịch bố cục ngoài dự kiến.
- [ ] **Total Blocking Time (TBT).** Trong khoảng đo tải trang, TBT cộng phần vượt quá 50 ms của mỗi tác vụ dài trên main thread, tức luồng chính của trình duyệt. Ví dụ một tác vụ 70 ms đóng góp 20 ms. [Tài liệu TBT](https://developer.chrome.com/docs/lighthouse/performance/lighthouse-total-blocking-time)
- [ ] **Performance score và insights.** Điểm tổng hợp từ nhiều chỉ số nên cùng một thay đổi điểm có thể đến từ các nguyên nhân khác nhau. Mở chi tiết LCP và các gợi ý chẩn đoán để phân biệt thời gian chờ máy chủ, chờ tải tài nguyên và chờ trình duyệt vẽ.
- [ ] **Đo lặp lại.** Giữ cố định URL, cấu hình Lighthouse, dữ liệu trang và trạng thái đăng nhập. Chạy nhiều lần, so sánh trung vị của các chỉ số và chỉ điều tra khác biệt có thể tái hiện.
- [ ] **Performance budget.** Đặt ngưỡng theo chỉ số hoặc kích thước tài nguyên quan trọng, chẳng hạn lượng JavaScript tải ban đầu. Chọn ngưỡng dựa trên kết quả đo ban đầu và độ dao động để theo dõi suy giảm qua các bản phát hành.

### Code ví dụ

Cần Chrome, Node.js tương thích với Lighthouse 13.x và bản production đang phục vụ ở cổng 3000.

```bash
npx --yes lighthouse@13 http://localhost:3000/ \
  --only-categories=performance \
  --output=json \
  --output-path=./lighthouse-before.json
```

**Giải thích code:**

- `lighthouse@13` giữ cùng major version khi chạy lại. Khi cần so sánh lâu dài, cố định cả minor và patch.
- `--only-categories=performance` giới hạn báo cáo vào nhóm hiệu năng. `--output=json` cho phép đọc số đo tự động.
- Lưu lần chạy sau vào `lighthouse-after.json`. So sánh số đo thô của LCP và TBT cùng với điểm tổng hợp.

### Luồng chạy

```flow
Mở trang :: Chrome tải URL theo điều kiện đo đã cấu hình.
Ghi dữ liệu :: Lighthouse thu thập trace, tức dấu vết hoạt động, cùng dữ liệu mạng và thông tin trang.
Phân tích :: Lighthouse tính các chỉ số và tìm tài nguyên hoặc tác vụ làm chậm trang.
Xuất báo cáo :: Báo cáo lưu số đo, điểm và gợi ý điều tra.
```

Nếu URL chuyển sang trang đăng nhập hoặc trả trang lỗi, kết quả phản ánh trang đó. Kiểm tra URL cuối và nội dung đã tải trước khi so điểm.

### Lỗi hay gặp

- Đo qua dev server. Hãy phục vụ bản production vì mã phục vụ phát triển và chạy nóng làm sai lệch số đo.
- Kết luận từ một lần chạy. Lặp lại cùng cấu hình trên máy ít tải nền và so trung vị.
- Dùng TBT để báo cáo INP. Hãy dùng dữ liệu tương tác thực cho INP và dùng TBT để tìm nghẽn trong lúc tải.
- Sửa theo danh sách gợi ý từ trên xuống. Xác định chỉ số cần cải thiện, rồi dùng trace để kiểm tra tài nguyên hoặc tác vụ nào thực sự nằm trên đường tải quan trọng.

### Tự kiểm tra

1. Điểm Lighthouse tăng nhưng INP thực tế giảm chất lượng. Bạn xem gì tiếp?
   Gợi ý: Xem loại tương tác chậm trên RUM, rồi ghi trace của thao tác đó trong DevTools.
2. LCP chậm vì ảnh chính chỉ được phát hiện sau khi JavaScript chạy. Bạn ưu tiên thử gì?
   Gợi ý: Đưa ảnh vào tài liệu tải ban đầu để trình duyệt phát hiện sớm, rồi kiểm tra lại thời điểm bắt đầu tải ảnh.
3. Làm sao biết bản sửa thực sự giảm TBT?
   Gợi ý: Chạy lặp lại cùng thiết bị mô phỏng, mạng và URL. Kiểm tra trung vị TBT và các tác vụ dài trong trace.

## Code Splitting

### Là gì

Code Splitting là kỹ thuật chia mã đầu ra thành các chunk, tức các phần JavaScript có thể tải riêng. Đây là kỹ thuật chung của các bundler, tức công cụ đóng gói module, và được hỗ trợ trong nhiều framework. Ví dụ giả định webpack 5.x do cộng đồng webpack duy trì, dùng cú pháp chuẩn JavaScript `import()`.

Tài liệu chính thức: https://webpack.js.org/guides/code-splitting/

### Dùng để làm gì

Dùng để đưa phần ít dùng, chẳng hạn màn hình quản trị hoặc thư viện biểu đồ, ra khỏi đường tải ban đầu. Ưu tiên chia theo route, tức tuyến URL, rồi cân nhắc chia theo tính năng được mở theo yêu cầu. Giữ module nhỏ và thiết yếu trong phần tải sớm khi việc tải riêng làm chậm thao tác chính. Nếu vấn đề là mã thừa, dùng tree shaking, tức loại bỏ export không được dùng lúc đóng gói.

### Kiến thức cần học

- [ ] **Đồ thị module.** Bundler lần theo quan hệ import từ entry point, tức điểm vào của ứng dụng. Import tĩnh đặt module vào đồ thị cần cho đường tải hiện tại, còn `import()` tạo ranh giới bất đồng bộ mà bundler có thể chia riêng.
- [ ] **Ranh giới theo route và theo tương tác.** Một route nặng có thể tách khỏi route chính, còn một hộp thoại ít mở có thể tải khi người dùng bấm. Phần giao diện đang cần vẫn phải phản hồi trong lúc chờ chunk.
- [ ] **Shared chunk và cache trình duyệt.** Một thư viện dùng chung có thể được trích ra để các route tái sử dụng. Tên tệp chứa mã băm nội dung giúp giữ cache của chunk còn nguyên qua các lần triển khai.
- [ ] **Độ trễ khi tải chunk.** Chuỗi import lồng nhau có thể tạo waterfall, tức yêu cầu sau phải chờ yêu cầu trước. Xem thẻ Network và chỉ tải sớm phần có khả năng dùng ngay để tránh giành băng thông của tài nguyên chính.
- [ ] **Xử lý bản triển khai lệch nhau.** Tab cũ có thể trỏ đến tên chunk đã bị xóa. Giữ tài nguyên của bản trước đủ lâu hoặc cho người dùng chủ động làm mới khi gặp lỗi tải phiên bản cũ.
- [ ] **Kiểm chứng trên bản production.** Kiểm tra file đầu ra, lượng JavaScript tải ban đầu và độ trễ lúc mở tính năng lần đầu. Đo cả khi cache trống và khi trình duyệt đã có một số chunk.

### Code ví dụ

Dùng `src/index.js` làm entry mặc định trong dự án có webpack 5 và webpack CLI. Chạy `npx webpack --mode production`. Trang thử cần nút có ID `open-report` và một phần tử có ID `report` để hiện kết quả, rồi nạp `dist/main.js` bằng script có thuộc tính `defer`.

```js
// src/report.js
export function renderReport(container) {
  container.textContent = "Đơn hàng hôm nay: 12";
}

// src/index.js
const button = document.querySelector("#open-report");
const container = document.querySelector("#report");

button.addEventListener("click", async () => {
  button.disabled = true;
  container.textContent = "Đang tải báo cáo…";
  try {
    const { renderReport } = await import("./report.js");
    renderReport(container);
  } catch {
    container.textContent = "Không mở được báo cáo. Hãy thử lại.";
  } finally {
    button.disabled = false;
  }
});
```

**Giải thích code:**

- Tách hai đoạn theo tên file. `report.js` chỉ được tham chiếu bằng `import()` nên webpack có thể tạo chunk bất đồng bộ cho nó.
- Khi bấm, ứng dụng hiển thị trạng thái chờ và khóa nút để tránh gọi trùng trong cùng lần tải.
- `catch` xử lý lỗi tải hoặc lỗi khi hiển thị. `finally` mở lại nút để người dùng thử lại.

### Luồng chạy

```flow
Đóng gói :: webpack tìm điểm import bất đồng bộ và phát hành chunk có thể tải riêng.
Mở trang :: Trình duyệt tải phần JavaScript ban đầu và gắn sự kiện cho nút.
Mở tính năng :: import() yêu cầu chunk nếu phần đó chưa có sẵn.
Chạy module :: Module được thực thi và hàm renderReport hiển thị nội dung.
```

Nếu mạng gián đoạn hoặc chunk đã bị gỡ sau khi triển khai, lời gọi import có thể thất bại. Khi trang giữ tham chiếu cũ, cần làm mới trang để nhận bản mới.

### Lỗi hay gặp

- Import tĩnh cùng tính năng từ entry rồi thêm `import()` ở nút. Kiểm tra đồ thị và bỏ đường import tĩnh nếu phần code đó được phép tải muộn.
- Chia mỗi component thành một chunk. Bắt đầu theo route hoặc nhóm tính năng và đo số yêu cầu, kích thước và độ trễ thực tế.
- Chỉ đo lúc mở trang. Đo cả thao tác mở tính năng với cache trống để thấy chi phí chuyển sang lần tương tác đầu tiên.
- Vừa triển khai đã dọn sạch toàn bộ chunk cũ. Giữ chunk cũ trong giai đoạn chuyển bản và xử lý lỗi tải ở giao diện.

### Tự kiểm tra

1. Khi nào nên tách thư viện biểu đồ?
   Gợi ý: Khi biểu đồ nặng và chỉ xuất hiện ở route phụ hoặc sau tương tác, hãy tách rồi đo cả hai đường tải.
2. Tại sao có `import()` mà code vẫn tải ngay?
   Gợi ý: Lời gọi có thể chạy lúc khởi động hoặc một đường import tĩnh khác đã kéo module vào phần tải đầu.
3. Code Splitting và tree shaking thay đổi đầu ra ra sao?
   Gợi ý: Code Splitting thay đổi cách phân phối code qua các chunk. Tree shaking bỏ code không dùng khỏi đầu ra.
