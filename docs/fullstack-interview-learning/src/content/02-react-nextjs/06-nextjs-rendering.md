Khi mở một URL Next.js, nội dung đã có từ lúc build, phải dựng theo request, hay chỉ xuất hiện sau khi JavaScript chạy? Bài này dùng App Router để phân biệt CSR, SSR, SSG, ISR và vai trò của React Server Components. CV có minh chứng dùng Next.js ở Smart Hub. Các quyết định rendering dưới đây là kiến thức phỏng vấn và có ví dụ riêng để kiểm chứng.

## objectives

- Xác định được môi trường và thời điểm tạo nội dung chính của một route từ code và dấu vết Network.
- Chọn được CSR, SSR, SSG hoặc ISR theo độ mới, điều kiện truy cập và chi phí dựng trang.
- Mô tả được vai trò riêng của HTML, RSC Payload và JavaScript ở lần tải đầu.
- Dự đoán được các lượt đọc trên một timeline ISR có lần tạo lại thất bại.
- Dời được một phép đọc chậm vào đúng phía của ranh giới Suspense để gửi shell sớm.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| client-side rendering | /ˈklaɪənt ˌsaɪd ˈrɛndərɪŋ/ | dựng phía trình duyệt | JavaScript trên browser tạo phần giao diện đang xét |
| server-side rendering | /ˈsɝvɚ ˌsaɪd ˈrɛndərɪŋ/ | dựng phía server | Trong bài này là dựng HTML theo request cho lần tải tài liệu |
| static generation | /ˈstætɪk ˌdʒɛnəˈreɪʃən/ | tạo trang tĩnh | Chuẩn bị kết quả render để dùng lại cho nhiều lượt đọc |
| incremental regeneration | /ˌɪnkrəˈmɛntəl riˌdʒɛnəˈreɪʃən/ | tạo lại từng phần | Tạo lại kết quả tĩnh theo route sau build |
| prerender | /priˈrɛndɚ/ | dựng trước | Tạo kết quả trước lượt truy cập đang xét |
| payload | /ˈpeɪˌloʊd/ | tải dữ liệu | RSC Payload mang kết quả server render, tham chiếu module và props |
| streaming | /ˈstrimɪŋ/ | truyền theo luồng | Response gửi được từng phần khi công việc tương ứng hoàn tất |
| shell | /ʃɛl/ | khung trang | Phần giao diện sẵn sàng gửi trước các vùng còn chờ |
| fallback | /ˈfɔlˌbæk/ | giao diện tạm | Nội dung của Suspense trong lúc vùng con đang chờ |
| stale | /steɪl/ | đã cũ | Bản cache đã đến ngưỡng cần làm mới |
| revalidation | /riˌvæləˈdeɪʃən/ | kiểm tra và làm mới | Cho phép tạo lại nội dung theo thời gian hoặc sau một sự kiện |

## fundamentals

### WHAT: Theo dõi nội dung chính qua ba quyết định

CSR, SSR, SSG và ISR mô tả **nơi và thời điểm** dựng phần nội dung đang bàn. Với CSR, browser chạy JavaScript để dựng nội dung, có thể sau khi tự gọi API. Với SSR theo nghĩa dùng trong bài, server dựng HTML theo request. Với SSG, build tạo sẵn kết quả để phục vụ nhiều lượt tải. ISR phục vụ kết quả tĩnh và cho phép tạo lại từng route sau build. Một URL có thể kết hợp nhiều cơ chế. Ví dụ trang bài viết được dựng tĩnh, nút lưu có handler ở browser, còn khung xem trước lấy dữ liệu sau khi người dùng mở.

RSC mô tả **component nào thực thi ở đâu** và React chuyển kết quả của phần chạy trên server qua ranh giới thế nào. Trong App Router, `page` và `layout` là Server Components theo mặc định. Một Server Component có thể chạy lúc build, khi tái tạo route hoặc theo request. Phần tương tác được dựng từ Client Components. Next.js mặc định cũng render Client Components trên server để tạo HTML cho lần tải tài liệu đầu, cả khi dựng trước lẫn khi dựng theo request. [Next.js, Server and Client Components](https://nextjs.org/docs/15/app/getting-started/server-and-client-components)

### WHY: Mỗi cách dựng đưa chi phí về một chỗ khác

- CSR dời công việc sang thiết bị người dùng. Nếu browser chỉ phát hiện request dữ liệu sau khi tải và chạy bundle, đường đến nội dung có thêm một lượt mạng. Đo mục tiêu người dùng thực sự cần thấy, vì spinner xuất hiện sớm vẫn có thể đi cùng nội dung đến muộn.
- SSR cho server dùng cookie hoặc dữ liệu theo request ngay khi dựng. TTFB có thể tăng nếu phần cần cho HTML đầu tiên phải chờ nguồn chậm. Streaming có thể gửi shell trước khi vùng dữ liệu hoàn tất.
- SSG dời việc dựng sang build và cho máy chủ hoặc CDN phục vụ kết quả đã tạo. Cần kiểm tra thời gian build theo số URL và cách xuất bản nội dung mới.
- ISR chuyển một phần công việc sang lượt truy cập sau build. Người xem có thể nhận bản cũ khi quá trình tạo bản mới đang chạy. Chọn cơ chế theo độ cũ mà nghiệp vụ chấp nhận được.

### HOW: Chọn điểm lấy dữ liệu và thời điểm tạo HTML

Đầu tiên hỏi kết quả có giống nhau giữa các người xem không. Nếu kết quả phụ thuộc từng request, đọc dữ liệu ở phạm vi request cho vùng tương ứng. Nếu dùng chung được, hỏi dữ liệu có sẵn lúc build không, người dùng chấp nhận nội dung cũ bao lâu và thay đổi nào phải có hiệu lực ngay. Sau khi quyết định thời điểm, giữ code lấy dữ liệu và phép biến đổi thuần server trong Server Component. Chuyển state tương tác, sự kiện và API trình duyệt vào Client Component ở vị trí cần dùng.

Các ví dụ dùng Next.js 15 App Router, mô hình cache trước Cache Components. Ví dụ cần render theo request dùng `connection()` rõ ràng. Đọc `params` của page bằng `await` từ Next.js 15. Từ Next.js 16, nếu bật `cacheComponents: true`, phần tĩnh hoặc cached có thể vào shell còn phần runtime được đặt dưới Suspense. Khi chuyển các ví dụ sang chế độ này, bỏ các export `dynamic`, `dynamicParams` và `revalidate`. Dùng `'use cache'` và `cacheLife` cho phần cần cache và làm mới. Với slug thiếu dữ liệu, kiểm tra trong page và gọi `notFound()`. Xem bài 2.7 để phân biệt Data Cache với cache của route. [Next.js 15 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-15), [Next.js, Migrating to Cache Components](https://nextjs.org/docs/app/guides/migrating-to-cache-components)

### Khi nào dùng, khi nào không

- Dùng CSR cho phần dùng dữ liệu chỉ có sau thao tác browser, như vùng xem trước tệp do người dùng vừa chọn. Nếu danh sách công khai cần nhìn thấy ngay khi mở URL, cân nhắc tạo danh sách phía server và giữ bộ lọc tương tác phía client.
- Dùng SSR cho giao diện cần dữ liệu mới hoặc phụ thuộc phiên truy cập. Nếu kết quả giống nhau giữa mọi lượt đọc và chấp nhận dùng lại, SSG hoặc ISR giảm công việc theo request.
- Dùng SSG cho tập tài liệu phát hành cùng bản build. Dùng ISR khi thay đổi nội dung độc lập với deploy và có thể chấp nhận cửa sổ stale. Dữ liệu dùng để ra quyết định giao dịch nên được kiểm tra lại ở nguồn có thẩm quyền tại thời điểm xử lý.

### Hiểu lầm thường gặp

- Tên `[slug]` chỉ nói mẫu URL có tham số. `generateStaticParams` có thể cung cấp các giá trị để prerender lúc build.
- Nút bấm hoạt động trên trang SSG vì trình duyệt có thể hydrate Client Components từ HTML đã dựng sẵn.
- Thời gian `revalidate` của ISR theo thời gian là ngưỡng cho lượt đọc kích hoạt làm mới. Lúc đồng hồ chạm mốc, có thể chưa có request nào đến.
- RSC và streaming là hai cơ chế khác nhau. `await` dữ liệu ngay trong page trước khi trả về `<Suspense>` vẫn có thể làm chậm khung do page tạo.

## internals

Lần theo một request tài liệu mới vào trang danh mục có nút lưu và một vùng gợi ý chậm. Giả sử trang có thể chạy theo request và browser chưa tải module của nút.

| Bước | App Router và React thực hiện | Quan sát được |
|---|---|---|
| 1. Xác định route | Chọn layout và page ứng với URL. Route tĩnh có thể dùng kết quả đã prerender còn route động dựng phần cần thiết ở lượt này. | Cùng URL nhưng một đường đọc có thể có log render còn đường khác trả từ kết quả đã tạo. |
| 2. Render RSC | Chạy Server Components. Payload mang kết quả, tham chiếu tới module client và props qua ranh giới. | Code chỉ chạy phía server không cần tải vào browser. Dữ liệu đưa vào HTML hoặc payload có thể được browser đọc. |
| 3. Tạo HTML ban đầu | Next.js dùng RSC Payload và Client Components để tạo HTML. Suspense có thể cho phép gửi shell và fallback trước khi phần con hoàn tất. | View Source cho biết response có markup gì. Network có thể thấy byte đến trước khi response kết thúc. |
| 4. Gắn React vào trang | Browser hiển thị HTML, React dùng Payload để hợp nhất cây và dùng JavaScript để hydrate vùng client. | Nút có thể đã nhìn thấy trong khi JavaScript để xử lý click vẫn đang tải. |
| 5. Điều hướng nội bộ | App Router dùng RSC Payload cho vùng route cần cập nhật, có thể lấy từ lần prefetch. Client Components render ở browser trong lượt điều hướng này. | Bấm `<Link>` thường không tạo request tài liệu HTML mới. Xem cách đọc cache điều hướng ở bài 2.7. |

Khi SSR theo request, dữ liệu chậm nằm ngoài mọi boundary phù hợp có thể giữ lại shell. Khi vùng chậm nằm dưới Suspense, server có thể lập tức tạo phần shell đang sẵn sàng, đồng thời tiếp tục phần đã suspend. Nếu đường truyền hoặc tầng trung gian đệm response, browser có thể nhận các đoạn cùng lúc dù code đã đặt boundary đúng. [Next.js, Linking and Navigating](https://nextjs.org/docs/app/getting-started/linking-and-navigating), [React, renderToPipeableStream](https://react.dev/reference/react-dom/server/renderToPipeableStream)

Với ISR theo thời gian ở mô hình trước Cache Components, route đã có bản render sẽ phục vụ bản đang lưu. Khi một lượt đọc đến sau ngưỡng, Next.js có thể trả bản cũ trong lúc tạo lại. Thành công thì bản mới thay bản cũ. Nếu quá trình tạo lại ném lỗi, bản tốt gần nhất tiếp tục được phục vụ và các lượt sau có thể kích hoạt thử lại. ISR cần server có khả năng render và lưu kết quả. Khi triển khai nhiều instance, kiểm tra cách nền tảng chia sẻ hoặc làm mới cache giữa chúng. [Next.js, Incremental Static Regeneration](https://nextjs.org/docs/app/guides/incremental-static-regeneration)

### Mô hình đơn giản hóa và implementation thực tế

Các nhãn CSR, SSR, SSG, ISR giúp vẽ sơ đồ của một phần trang. Một tài liệu thực có thể gồm phần tĩnh, phần stream theo request và phần browser dựng sau tương tác. Bảng trên mô tả trách nhiệm của từng bước. Trong implementation, HTML, dữ liệu RSC và các chunk có thể đan xen trên đường truyền. Cách đóng gói payload và chunk là chi tiết của React và tích hợp Next.js. Dùng API của framework để khai báo ranh giới và dùng trace để đo thời điểm đến của từng phần. [React, Server Components](https://react.dev/reference/rsc/server-components)

## workflow

```seq
title: Một lượt tải trang có vùng gợi ý chậm
actors: Browser | Next.js | Nguồn dữ liệu
Browser -> Next.js: GET /catalog
Next.js -> Nguồn dữ liệu: Đọc danh sách gợi ý
Next.js --> Browser: HTML shell và fallback
Nguồn dữ liệu --> Next.js: Dữ liệu gợi ý
Next.js --> Browser: Phần giao diện gợi ý đã sẵn sàng
note: Browser tải module client và hydrate phần cần tương tác.
```

Đọc từ trên xuống. Mũi tên trả shell diễn ra trong khi vùng gợi ý vẫn chờ dữ liệu. So ba mốc khi debug là byte đầu, nội dung gợi ý xuất hiện và nút thao tác được. Ba mốc có thể lệch đáng kể trên mạng chậm.

Trong simulator **Render Strategies & ISR Stale-While-Revalidate**, giữ Network cố định rồi tăng Server time. So **CSR**, **SSR** và **Streaming RSC** ở mốc nội dung thấy được. Ở chế độ **ISR**, để revalidate 5 giây và khoảng cách request 3 giây, gửi bốn request liên tiếp để thấy MISS → HIT → STALE → HIT sau khi tạo lại xong (với Server time mặc định). Mốc «Nội dung dữ liệu thấy được» ước lượng lúc dữ liệu đến. FCP có thể xảy ra sớm hơn nếu shell hoặc spinner đã được vẽ. Các giả định về RTT, bundle và hydrate dùng để so đường đi, không dùng để dự báo chỉ số của một trang thật.

## code

Các đoạn TSX chạy từng ví dụ trong một app Next.js 15 App Router có root layout chuẩn và dùng Node runtime. Mỗi đường dẫn chú thích là file của ví dụ. Giữ Cache Components ngoài cấu hình của các ví dụ này.

### Ví dụ 1: Dựng SSG cho tập bài công khai đã biết

Dựng trước các slug trong dữ liệu mẫu, và trả 404 cho URL ngoài tập phát hành.

```tsx
// app/guide/[slug]/page.tsx
const guide = new Map([
  ['intro', 'Bắt đầu'],
  ['install', 'Cài đặt'],
])

export const dynamicParams = false

export function generateStaticParams() {
  return [...guide.keys()].map((slug) => ({ slug }))
}

export default async function Page({ params }: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  return <h1>{guide.get(slug)}</h1>
}
```

Chạy `npm run build` rồi `npm run start`. `/guide/install` có HTML chứa `Cài đặt`. `/guide/other` trả 404. Lúc build, Next.js gọi `generateStaticParams`, lấy từng bộ tham số và tạo trước kết quả cho hai URL. Khi truy cập, Next.js dùng bản đã tạo.

**Lỗi thường gặp** Thêm slug vào nguồn bên ngoài sau deploy rồi trông chờ `generateStaticParams` chạy lại trong ISR.

**Ứng dụng production** Dựng trước tài liệu phát hành theo phiên bản với danh sách URL đã kiểm tra tại build. [Next.js, generateStaticParams](https://nextjs.org/docs/app/api-reference/functions/generate-static-params)

### Ví dụ 2: SSR đọc trạng thái của lần truy cập

Trang minh họa hiển thị một mã ngẫu nhiên tạo ở server sau khi request đến. Dùng `connection()` để ràng buộc thời điểm sinh mã dù page không cần đọc cookie hay query.

```tsx
// app/request-demo/page.tsx
import { randomUUID } from 'node:crypto'
import { connection } from 'next/server'

export default async function Page() {
  await connection()
  return <p>Mã lượt dựng: {randomUUID()}</p>
}
```

Mở trực tiếp `/request-demo` hai lần ở chế độ production. HTML của từng lượt đã có mã. Hai lần render độc lập tạo hai mã khác nhau với xác suất trùng cực nhỏ. `connection()` chờ request, sau đó Server Component mới tính giá trị và Next.js có thể đưa giá trị đó vào HTML.

**Lỗi thường gặp** Tạo mã ở cấp module rồi mới gọi `connection()` trong page. Module đã được đánh giá trước phép tạo mã theo request mà bạn muốn quan sát.

**Ứng dụng production** Khi đọc nguồn dữ liệu cập nhật theo request qua client không phải `fetch`, buộc điểm đọc thuộc đúng lượt render. Nếu dữ liệu phụ thuộc user, truy vấn theo danh tính và quyền của request đó. [Next.js, connection](https://nextjs.org/docs/app/api-reference/functions/connection)

### Ví dụ 3: CSR cho phần xem trước tệp cục bộ

Tên và kích thước tệp chỉ có khi người dùng chọn tệp trong browser. Dùng cùng state khởi tạo để HTML và lượt render client đầu đều có lời nhắc.

```tsx
// app/local-preview/page.tsx
'use client'

import { useState } from 'react'

export default function Page() {
  const [file, setFile] = useState<File | null>(null)
  return (
    <section>
      <label>
        Chọn tệp
        <input type="file" onChange={(event) => {
          setFile(event.target.files?.[0] ?? null)
        }} />
      </label>
      <p>{file ? `${file.name} (${file.size} byte)` : 'Chưa chọn tệp'}</p>
    </section>
  )
}
```

HTML tải đầu có input và `Chưa chọn tệp`. Sau hydrate, chọn tệp `sample.txt` có nội dung đúng ba byte. State nhận `File`, React dựng lại đoạn mô tả và browser hiện `sample.txt (3 byte)`. Việc xem tên và kích thước không tạo request tải tệp lên.

**Lỗi thường gặp** Cho rằng `'use client'` khiến toàn bộ route trả HTML rỗng. Phần CSR trong ví dụ là đoạn kết quả phụ thuộc thao tác với input.

**Ứng dụng production** Cho người dùng xem thông tin tệp cục bộ trước bước upload. Khi có upload thật, server vẫn kiểm tra quyền và xác thực dữ liệu tệp.

### Ví dụ 4: Timeline ISR khi lần tạo lại đầu tiên thất bại

Mô phỏng một route đã prerender ở giây 0. Mỗi lần tạo lại mất hai giây, ngưỡng là năm giây. Nguồn thất bại ở lần làm mới đầu tiên. Đây là mô hình Node độc lập để dự đoán bản được đọc.

```js run
let entry = { version: 1, builtAt: 0 };
let pending = null;
let attempts = 0;

function visit(now) {
  if (pending && now >= pending.doneAt) {
    if (pending.ok) {
      entry = { version: entry.version + 1, builtAt: pending.doneAt };
    }
    pending = null;
  }

  if (now - entry.builtAt < 5) return `${now} fresh v${entry.version}`;
  if (!pending) {
    attempts += 1;
    pending = { doneAt: now + 2, ok: attempts > 1 };
  }
  return `${now} stale v${entry.version}`;
}

for (const second of [2, 6, 7, 9, 12]) console.log(visit(second));
```
```output
2 fresh v1
6 stale v1
7 stale v1
9 stale v1
12 fresh v2
```

Lượt 6 bắt đầu tạo lại. Lượt 7 còn trong thời gian chờ nên vẫn đọc v1. Lần tạo lại kết thúc với lỗi ở giây 8. Lượt 9 vẫn đọc v1 và lên lịch thử lại. Từ giây 11 có v2, nên lượt 12 đọc bản mới. Mô hình áp dụng kết quả job ở đầu lượt đọc kế tiếp để tránh timer thật. Next.js thực tế quản lý job, lưu cache và retry theo implementation cùng hạ tầng triển khai.

**Lỗi thường gặp** Hứa rằng dữ liệu chỉ cũ tối đa đúng năm giây. Còn phải tính thời điểm request tới, thời gian dựng lại, lỗi nguồn và các tầng cache khác.

**Ứng dụng production** Kiểm thử một lần tạo lại thất bại sau khi đã có bản tốt, rồi kiểm tra khả năng phục hồi khi nguồn hoạt động trở lại.

## comparison

| Cách dựng nội dung chính | Ưu điểm | Nhược điểm | Trường hợp dùng |
|---|---|---|---|
| CSR sau tải tài liệu | Dùng state và API browser ngay trong giao diện tương tác | Nội dung có thể chờ bundle rồi mới đến request dữ liệu | Xem trước tệp cục bộ hoặc chi tiết chỉ mở theo thao tác |
| SSR theo request | Có thể đưa dữ liệu theo request vào HTML đầu | Tốn compute theo lượt dựng, nguồn chậm có thể kéo dài thời gian đợi | Trang cần dữ liệu luôn được đọc theo lượt truy cập |
| SSG lúc build | Kết quả đã dựng để phục vụ nhiều lượt đọc | Chi phí build tăng theo số trang, nội dung cập nhật theo build | Tài liệu phát hành theo phiên bản |
| ISR | Dùng lại kết quả tĩnh, thay từng route mà không build lại mọi trang | Dữ liệu có thể stale, cần quan sát lần tái tạo và nơi lưu cache | Trang danh mục hoặc bài viết chấp nhận độ trễ xuất bản |

| Phạm vi cần quyết định | Phương án | Chi phí cần kiểm tra |
|---|---|---|
| Xử lý dữ liệu và biến đổi lớn | Tính trong Server Component, truyền kết quả đã thu gọn | Compute phía server và số byte trong RSC Payload |
| Tương tác trên danh sách | Đặt state trong Client Component nhỏ near nút hoặc vùng điều khiển | JavaScript cần tải, hydrate và số props qua ranh giới |
| Nguồn chậm trong trang tổng hợp | Đặt phép đọc trong component con dưới Suspense | Fallback, độ dịch chuyển bố cục và buffering qua proxy |

## questions

### Q: CSR là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nextjs | project: -

**Ngắn:** CSR là để JavaScript trong trình duyệt dựng phần UI đang nói tới. Ví dụ khi tôi chọn một tệp, browser có đối tượng `File` rồi React mới hiện tên tệp. Khung trang có thể đã hiện từ trước.

**Sâu:** Nếu cần dữ liệu từ API, browser phải tới được đoạn code gửi request trước khi nhận và vẽ nội dung. Đo khoảng cách giữa lúc tài liệu về và lúc request đó bắt đầu để nhận ra waterfall. **Bẫy follow-up.** HTML có từ server vẫn có thể chứa một vùng CSR. Hãy nói rõ đang phân tích cả tài liệu hay một widget.

### Q: SSR là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nextjs | project: -

**Ngắn:** Với Next.js, khi nói SSR theo request, tôi hiểu là server dựng HTML cho lượt tải đó. Cách này cho phép đưa dữ liệu của request vào ngay lần mở trang. Browser vẫn cần JavaScript để hydrate các vùng tương tác.

**Sâu:** Server có thể đọc dữ liệu trước khi gửi markup, hoặc gửi shell trước và stream vùng chậm. Phân biệt byte HTML đầu tiên với lúc đoạn dữ liệu quan trọng đã xuất hiện. **Bẫy follow-up.** App Router điều hướng bằng RSC Payload trong lượt chuyển trang nội bộ. Đo với một lần mở URL mới nếu mục tiêu là kiểm tra HTML ban đầu.

### Q: SSG là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nextjs | project: -

**Ngắn:** SSG tạo sẵn kết quả trang lúc build để nhiều người có thể dùng lại. Với route có `[slug]`, tôi cung cấp danh sách slug cần build qua `generateStaticParams`.

**Sâu:** Chi phí lấy dữ liệu và render được đưa về build. Một bản phát hành tài liệu có thể dùng kết quả cố định để mọi độc giả thấy cùng một nội dung. **Bẫy follow-up.** Trang dựng tĩnh vẫn có thể có nút tương tác, vì JavaScript của Client Component có thể hydrate HTML đó.

### Q: ISR là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: nextjs | project: -

**Ngắn:** ISR cho dùng lại bản trang đã dựng và cập nhật từng route sau build. Với revalidate theo thời gian, lượt đọc đến sau ngưỡng có thể nhận bản cũ trong lúc Next.js tạo bản mới.

**Sâu:** Với bản đã cache, ngưỡng quyết định khi nào một lượt đọc đủ điều kiện khởi động lần tạo lại. Nếu không có lượt đọc, cũng chưa có lần tạo lại theo cơ chế đó. **Bẫy follow-up.** Nếu việc tạo lại ném lỗi, Next.js giữ bản đã tạo thành công trước đó. Thời gian revalidate vì vậy chưa đủ để cam kết SLA về độ mới. [Next.js, Incremental Static Regeneration](https://nextjs.org/docs/app/guides/incremental-static-regeneration)

### Q: React Server Components là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: rsc, nextjs | project: -

**Ngắn:** Đó là component chạy trong môi trường server của React. Nó có thể đọc dữ liệu ở server rồi gửi kết quả của cây xuống qua RSC Payload. Code của component đó không cần chạy trong browser.

**Sâu:** Payload biểu diễn kết quả render của Server Components, các vị trí Client Component cùng tham chiếu module và props. Next.js còn tạo HTML ở lần tải tài liệu đầu. **Bẫy follow-up.** Một Server Component có thể chạy ngay lúc build. Muốn kết luận nó có chạy mỗi request hay không, kiểm tra cách route lấy dữ liệu và có prerender hay không. [React, Server Components](https://react.dev/reference/rsc/server-components), [Next.js, Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

### Q: Vì sao View Source có cả chữ của nút mang chỉ thị use client?
> type: mechanism | difficulty: middle | priority: P0 | skills: nextjs, rsc | project: -

**Ngắn:** Next.js có thể chạy Client Component trên server để dựng HTML đầu tiên. Browser hiện nút từ HTML đó rồi tải JavaScript để React gắn phần tương tác. Tôi sẽ kiểm tra riêng hai mốc đó.

**Sâu:** `'use client'` khai báo ranh giới module cho phần client của app RSC. Nó không yêu cầu bỏ SSR. Logic truy cập browser trong render vẫn có thể lỗi lúc dựng HTML. **Bẫy follow-up.** Nếu chủ động dùng `next/dynamic` với `{ ssr: false }` trong Client Component, subtree được nạp theo cách đó là ngoại lệ. Xem bài 2.7 cho lỗi sai khác ở lượt hydrate. [Next.js, Lazy Loading](https://nextjs.org/docs/app/guides/lazy-loading)

### Q: Một trang công khai phải phản ánh việc gỡ bài ngay, nên chọn gì?
> type: production | difficulty: senior | priority: P0 | skills: nextjs | project: -

**Ngắn:** Tôi sẽ hỏi “ngay” áp dụng cho lượt mở mới hay cả tab đang mở. Với lượt mở mới, tôi ưu tiên kiểm tra trạng thái xuất bản theo request nếu hệ thống chưa có cơ chế thu hồi nhất quán ở mọi tầng cache.

**Sâu:** Một TTL ISR và quy trình tạo lại nền vẫn có cửa sổ stale. Invalidation theo sự kiện giảm cửa sổ, nhưng phải xác định phạm vi cache cần thu hồi và chính sách của CDN. **Bẫy follow-up.** SSR theo request tự nó không thay nội dung đã gửi vào tab đang mở. Yêu cầu đó cần thêm cơ chế cập nhật ở client và yêu cầu bảo mật phải được thực thi tại nguồn dữ liệu.

### Q: Thêm Suspense nhưng TTFB vẫn tăng theo thời gian truy vấn, bạn tìm gì trước?
> type: practical | difficulty: middle | priority: P0 | skills: nextjs, rsc | project: -

**Ngắn:** Tôi sẽ tìm dòng `await` thực sự chặn page tạo shell. Nếu page chờ dữ liệu rồi mới trả boundary thì fallback chưa có để gửi. Tôi đưa phép chờ vào component con rồi đo lại response.

**Sâu:** So `curl -N` gọi server trực tiếp với cùng request qua proxy để kiểm tra buffering. Đo thời điểm nhận marker của shell và marker của nội dung chậm. **Bẫy follow-up.** Một layout cha cũng có thể đang chờ trước khi boundary bên dưới được dựng, dù page đã được tách đúng.

### Q: Khi đổi một slug trong CMS, ISR có gọi lại generateStaticParams không?
> type: follow-up | difficulty: middle | priority: P1 | skills: nextjs | project: -

**Ngắn:** Không. Next.js dùng `generateStaticParams` để lấy tham số khi tạo trước ở build. Việc tạo lại một trang đã có URL không quét lại danh sách slug từ CMS.

**Sâu:** Với Next.js 15 ở mô hình trước Cache Components, khi `dynamicParams = false`, slug ngoài tập đã tạo trước trả 404. Nếu chấp nhận URL mới ở runtime, đặt chính sách cho các param chưa liệt kê và kiểm tra dữ liệu tồn tại trong page. **Bẫy follow-up.** Cho phép param mới cũng đồng nghĩa request đầu vào param hợp lệ đó có thể phải chờ render. [Next.js, generateStaticParams](https://nextjs.org/docs/app/api-reference/functions/generate-static-params)

### Q: Trang SSR có HTML nhanh nhưng nút phản hồi muộn, bạn đo ở đâu?
> type: practical | difficulty: middle | priority: P1 | skills: nextjs, rsc | project: -

**Ngắn:** Tôi sẽ so lúc nút xuất hiện với lúc JavaScript của nó tải và chạy xong. Nếu HTML đến nhanh mà main thread bận xử lý bundle hoặc hydrate, tối ưu truy vấn server chưa xử lý được đoạn chậm đó.

**Sâu:** Trong Performance, xem các long task sau khi markup đã hiển thị. Trong Network, xem module tương ứng và thứ tự tải. Giữ phần tĩnh của cây trên server có thể giảm code client phải tải cho trang. **Bẫy follow-up.** Lần quay lại bằng `<Link>` có thể tái sử dụng JS đã tải. Đo cold load riêng với điều hướng sau đó. Xem bài 2.5 cho performance sau khi React đã hoạt động.

### Q: Có thể dùng static export cho một trang ISR không?
> type: production | difficulty: middle | priority: P1 | skills: nextjs | project: -

**Ngắn:** Nếu deploy dạng `output: 'export'`, tôi có file được tạo ở build để phục vụ trực tiếp. ISR cần runtime của Next.js có thể render và ghi lại cache khi cần. Tôi sẽ chọn môi trường triển khai theo yêu cầu cập nhật đó.

**Sâu:** Với static export, quy trình xuất bản có thể dùng build mới khi dữ liệu đổi. Với ISR chạy nhiều instance, kiểm tra cache nằm ở đâu và chính sách giữa các instance. **Bẫy follow-up.** Đưa HTML ra CDN không tự cung cấp khả năng tạo lại route. CDN cần kết hợp với origin có runtime phù hợp nếu muốn ISR. [Next.js, ISR caveats](https://nextjs.org/docs/app/guides/incremental-static-regeneration#caveats)

## cases

### Case: Trang hiển thị tồn kho đứng yên theo lần nạp module
> group: data-consistency | tech: nextjs, rsc | priority: P0 | project: -

#### Scenario
Case minh họa: Một trang nội bộ đọc số tồn kho từ tệp fixture trong app Next.js 15. Trang đã dùng `connection()` để dựng theo request.

#### Symptom
Mở trang thấy `12`. Sau khi thay tệp thành `9`, mở lại bằng request tài liệu mới trên cùng một server vẫn thấy `12`.

#### Root Cause
Promise đọc tệp được tạo ở cấp module. Mỗi lượt render gọi `await` trên cùng một Promise đã có kết quả tại instance đang phục vụ. `connection()` chỉ ràng buộc code bên dưới trong page.

#### Reproduction
Đặt code vào `app/inventory/page.tsx`. Tạo `stock-demo.txt` chứa `12` ở thư mục app trước khi build, chạy `npm run build` rồi `npm run start`. Mở `/inventory`, sửa tệp thành `9` và gọi URL lại bằng `curl`. Giữ server đang chạy suốt hai lần đọc. Lặp phép thử sau khi thay phiên bản code.

#### Debugging
Ghi log một lần ở phép đọc tệp và một lần khi page render. Sau hai request, so số lần xuất hiện của hai marker.

#### Tools
`curl`, terminal của server và timestamp chỉnh sửa tệp fixture. Dùng request tài liệu trực tiếp để loại tác động của cache điều hướng.

#### Solution
Tạo Promise đọc tệp sau `await connection()` trong mỗi lượt render.

#### Code Before
```tsx
import { readFile } from 'node:fs/promises'
import { connection } from 'next/server'

const stock = readFile('stock-demo.txt', 'utf8')

export default async function Page() {
  await connection()
  return <p>Tồn kho: {(await stock).trim()}</p>
}
```

#### Code After
```tsx
import { readFile } from 'node:fs/promises'
import { connection } from 'next/server'

export default async function Page() {
  await connection()
  const stock = readFile('stock-demo.txt', 'utf8')
  return <p>Tồn kho: {(await stock).trim()}</p>
}
```

#### Trade-off
Mỗi request giờ chịu chi phí I/O của nguồn. Nếu một phần dữ liệu có thể dùng chung, tách phần ấy khỏi phép đọc tồn kho và đặt chính sách riêng.

#### Prevention
Trong kiểm thử production local, đổi dữ liệu nguồn giữa hai request mà giữ process. Kiểm tra các Promise đọc dữ liệu có tuổi đời theo đúng yêu cầu độ mới.

#### Interview Answer
Nếu page thực sự chạy lại mà số vẫn đứng yên, tôi sẽ tìm chỗ Promise được tạo. Trong ví dụ này, request thứ hai chờ cùng Promise đã đọc `12`. Tôi chuyển thao tác đọc vào page sau `connection()` rồi thử đổi tệp khi server vẫn chạy.

### Case: Bài vừa xuất bản trả 404 dù nguồn đã có tệp
> group: rendering | tech: nextjs | priority: P0 | project: -

#### Scenario
Case minh họa: Site hướng dẫn dùng Next.js 15, prerender các bài phổ biến nhưng cần cho người đọc mở được bài mới sau khi xuất bản.

#### Symptom
`/handbook/intro` hoạt động. `/handbook/setup` trả 404 sau khi tệp của bài `setup` đã xuất hiện.

#### Root Cause
`dynamicParams = false` giới hạn các giá trị được phục vụ ở tập trả về từ `generateStaticParams`. `setup` nằm ngoài tập nên page không đọc đến tệp của nó.

#### Reproduction
Lưu một bản bên dưới vào `app/handbook/[slug]/page.tsx`. Tạo `intro.txt` ở thư mục app và giữ `setup.txt` vắng mặt khi build. Sau `npm run build` và `npm run start`, tạo `setup.txt` chứa `Cài đặt`. Gọi `/handbook/setup` trực tiếp lần đầu, rồi gọi `/handbook/missing`. Bản sửa hiện `Cài đặt` cho URL đầu và vẫn hiện trạng thái không tìm thấy cho URL thứ hai.

#### Debugging
Thêm marker lúc page nhận `slug`. Xác nhận handler của page chưa chạy với `setup` ở bản lỗi, rồi đối chiếu tên slug với dữ liệu build.

#### Tools
Log `next build`, `curl` và log của Node.js. Với trang stream, giao diện not-found có thể được gửi sau khi mã HTTP đã được xác định. [Next.js, not-found.js](https://nextjs.org/docs/app/api-reference/file-conventions/not-found)

#### Solution
Cho phép tham số ngoài tập dựng trước. Giữ kiểm tra slug và kiểm tra tệp trong page.

#### Code Before
```tsx
import { readFile } from 'node:fs/promises'
import { notFound } from 'next/navigation'

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return [{ slug: 'intro' }]
}

export default async function Page({ params }: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  if (!/^[a-z0-9-]+$/.test(slug)) notFound()

  const text = await readFile(`${slug}.txt`, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') notFound()
    throw error
  })
  return <h1>{text.trim()}</h1>
}
```

#### Code After
```tsx
import { readFile } from 'node:fs/promises'
import { notFound } from 'next/navigation'

export const dynamic = 'force-static'
export const dynamicParams = true

export function generateStaticParams() {
  return [{ slug: 'intro' }]
}

export default async function Page({ params }: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  if (!/^[a-z0-9-]+$/.test(slug)) notFound()

  const text = await readFile(`${slug}.txt`, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') notFound()
    throw error
  })
  return <h1>{text.trim()}</h1>
}
```

#### Trade-off
Lượt đầu vào một slug mới phải dựng kết quả. Nếu URL từng bị truy cập khi bài chưa xuất bản hoặc bài còn có thể thay đổi, luồng xuất bản cần tính cả invalidation của path đó.

#### Prevention
Trong kiểm thử sau build, tạo một slug mới rồi gọi trực tiếp URL. Kiểm tra thêm một slug thực sự vắng mặt và một lần nguồn đọc bị lỗi.

#### Interview Answer
Tôi sẽ xem `setup` bị chặn ở router hay page tự gọi `notFound()`. Ở đây `dynamicParams = false` chặn nó trước bước đọc tệp. Tôi cho phép slug mới được dựng khi có request rồi xác nhận slug không tồn tại vẫn ra trang not-found.

### Case: Một lần lỗi nguồn thay trang ISR tốt bằng thông báo tạm
> group: reliability | tech: nextjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một route thông báo dùng ISR theo thời gian trong Next.js 15. Trang đã có nội dung hợp lệ từ build. Nguồn fixture tạm thời không đọc được khi tái tạo.

#### Symptom
Lượt sau ngưỡng có thể vẫn thấy nội dung tốt. Sau khi lần tái tạo chạy xong, các lượt tiếp theo lại thấy `Tạm thời chưa có thông báo` trong HTML dù đó chỉ là trạng thái lỗi tạm.

#### Root Cause
`catch` biến lỗi đọc nguồn thành dữ liệu hợp lệ. Render hoàn tất, nên Next.js có thể lưu thông báo tạm như kết quả ISR thành công.

#### Reproduction
Đặt code vào `app/notice/page.tsx`. Tạo `notice-demo.txt` chứa `Lịch mở cửa đã xác nhận`, rồi build và start. Đổi tên tệp khi server đang chạy, chờ quá năm giây và gọi `/notice` để kích hoạt tạo lại. Gọi lại sau khi job kết thúc. Với bản sau sửa, bản tốt vẫn được phục vụ và server ghi lỗi khi thử tạo lại. Khôi phục tệp với nội dung mới rồi quan sát các lượt đọc sau khi lần thử mới thành công.

#### Debugging
So lần request kích hoạt tái tạo với lần kiểm tra sau khi job hoàn tất. Kiểm tra log của phép đọc tệp để xem lỗi được truyền ra hay bị thay bằng một chuỗi.

#### Tools
`next build`, `next start`, nhiều lượt `curl` theo thời gian và log server. Có thể bật `NEXT_PRIVATE_DEBUG_CACHE=1` ở môi trường thử để xem trace ISR theo tài liệu của Next.js. [Next.js, Debugging ISR](https://nextjs.org/docs/app/guides/incremental-static-regeneration#verifying-correct-production-behavior)

#### Solution
Để lỗi tạm thời truyền ra khỏi render. Khi đó cơ chế ISR có thể giữ bản thành công gần nhất.

#### Code Before
```tsx
import { readFile } from 'node:fs/promises'

export const revalidate = 5

export default async function Page() {
  const notice = await readFile('notice-demo.txt', 'utf8')
    .catch(() => 'Tạm thời chưa có thông báo')
  return <h1>{notice.trim()}</h1>
}
```

#### Code After
```tsx
import { readFile } from 'node:fs/promises'

export const revalidate = 5

export default async function Page() {
  const notice = await readFile('notice-demo.txt', 'utf8')
  return <h1>{notice.trim()}</h1>
}
```

#### Trade-off
Giữ bản tốt giúp trang tiếp tục có nội dung trong thời gian nguồn lỗi. Nếu nguồn lỗi ngay từ build hoặc khi chưa từng tạo bản tốt, cần chính sách riêng cho lần tạo đầu tiên.

#### Prevention
Kiểm thử lỗi nguồn sau khi cache có dữ liệu. Cảnh báo khi quá trình tạo lại thất bại kéo dài, vì người đọc có thể vẫn nhận trang hiển thị bình thường.

#### Interview Answer
Tôi sẽ xem bản ISR mới có được ghi dù nguồn lỗi hay không. Ở đây `catch` trả một chuỗi nên render thành công và thông báo tạm có thể ghi đè bản tốt. Tôi để lỗi truyền ra rồi làm lại bài test mất nguồn và phục hồi nguồn.

### Case: Khung trang chờ cùng truy vấn dù đã có Suspense
> group: performance | tech: nextjs, rsc | priority: P0 | project: -

#### Scenario
Case minh họa: Một trang chi tiết trong Next.js 15 có tiêu đề sẵn và phần gợi ý chậm. Page bọc đoạn kết quả trong Suspense.

#### Symptom
Trong request trực tiếp vào server ứng dụng, tiêu đề và nội dung gợi ý đến gần như cùng lúc. Fallback của vùng gợi ý không xuất hiện trước.

#### Root Cause
Page chờ `getSuggestion()` trước khi trả JSX. React chưa gặp boundary khi lời đọc đang chờ, nên boundary chưa thể cung cấp fallback.

#### Reproduction
Lưu từng bản vào `app/suggestions/page.tsx`. Dùng `npm run build`, `npm run start` rồi `curl -N --trace-time --trace-ascii - --output suggestions.html http://localhost:3000/suggestions`. So thời điểm nhận các thẻ HTML có `id="suggestion-title"` và `id="suggestion-result"` trong trace ASCII. Có thể dùng Network và throttling để quan sát giao diện. Chạy trực tiếp với `next start` để giảm ảnh hưởng từ proxy.

#### Debugging
Đặt marker trước và sau `await`. Vẽ vị trí của `await` theo cây JSX. Kiểm tra phản hồi có đến theo nhiều đợt trực tiếp từ server hay bị gộp trên đường đến client.

#### Tools
`curl`, Network panel và log server. Dùng marker HTML để phân biệt chunk chứa shell với thời điểm request hoàn tất.

#### Solution
Đưa phép chờ vào Server Component con để boundary đã tồn tại khi vùng gợi ý suspend.

#### Code Before
```tsx
import { Suspense } from 'react'
import { connection } from 'next/server'

async function getSuggestion() {
  await new Promise((resolve) => setTimeout(resolve, 2500))
  return 'Đèn bàn'
}

export default async function Page() {
  await connection()
  const suggestion = await getSuggestion()
  return (
    <main>
      <h1 id="suggestion-title">Chi tiết</h1>
      <Suspense fallback={<p>Đang tải gợi ý…</p>}>
        <p id="suggestion-result">{suggestion}</p>
      </Suspense>
    </main>
  )
}
```

#### Code After
```tsx
import { Suspense } from 'react'
import { connection } from 'next/server'

async function getSuggestion() {
  await new Promise((resolve) => setTimeout(resolve, 2500))
  return 'Đèn bàn'
}

async function Suggestion() {
  const suggestion = await getSuggestion()
  return <p id="suggestion-result">{suggestion}</p>
}

export default async function Page() {
  await connection()
  return (
    <main>
      <h1 id="suggestion-title">Chi tiết</h1>
      <Suspense fallback={<p>Đang tải gợi ý…</p>}>
        <Suggestion />
      </Suspense>
    </main>
  )
}
```

#### Trade-off
Khung và fallback có thể đến sớm hơn trong khi thời gian lấy gợi ý giữ nguyên. Thiết kế fallback có chiều cao tương đương nếu cần tránh bố cục dịch chuyển khi dữ liệu đến.

#### Prevention
Review vị trí bắt đầu chờ dữ liệu ở page, layout và component con. Kiểm thử thời điểm nhận shell trên đường triển khai thật nếu trải nghiệm phụ thuộc streaming.

#### Interview Answer
Tôi sẽ tìm dòng `await` đang chạy trước khi React nhìn thấy boundary. Nếu page phải chờ xong mới trả JSX, Suspense không có fallback để gửi. Tôi đưa đoạn chờ xuống component con rồi kiểm tra hai mốc shell và kết quả trên response.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Next.js | Technical Skills + Experience | Smart Hub | Thiết lập Next.js monorepo với shared components, API layer và common styles. Xây phần UI cho image-based product search. | Có minh chứng dự án | Dùng việc đã làm để nói về cách tổ chức UI và gọi API. Với lựa chọn SSR, SSG hoặc ISR, dùng một tình huống giả định nếu chưa có chi tiết thực tế. |
| React Server Components | Technical Skills | - | CV liệt kê trong Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn. Vẽ luồng HTML, RSC Payload và JavaScript bằng ví dụ trong bài. |

## english

### EN: What does the browser render in CSR?

**VI:** Browser dựng phần nào trong CSR?

**Answer:** The browser runs JavaScript to build the UI. For example, it can show a file preview after the user selects a file.

**Answer VI:** Browser chạy JavaScript để dựng UI. Ví dụ, nó có thể hiện bản xem trước sau khi người dùng chọn tệp.

**Vocabulary:** browser /ˈbraʊzɚ/ trình duyệt, preview /ˈpriˌvju/ bản xem trước

**Grammar:** `after + chủ ngữ + động từ` chỉ thời điểm sau một thao tác.

### EN: When would you render HTML on every request?

**VI:** Khi nào bạn dựng HTML theo từng request?

**Answer:** I would do this when the page needs data from the current request. A common example is a page with account details.

**Answer VI:** Tôi sẽ làm vậy khi trang cần dữ liệu từ request hiện tại. Một ví dụ phổ biến là trang có thông tin tài khoản.

**Vocabulary:** current /ˈkɝənt/ hiện tại, account /əˈkaʊnt/ tài khoản

**Grammar:** `would + động từ nguyên mẫu` trình bày lựa chọn trong tình huống giả định.

### EN: What happens to a static page at build time?

**VI:** Điều gì xảy ra với trang tĩnh lúc build?

**Answer:** Next.js renders the page during the build. The app can serve that result to many visitors.

**Answer VI:** Next.js dựng trang trong lúc build. Ứng dụng có thể phục vụ kết quả đó cho nhiều người truy cập.

**Vocabulary:** during /ˈdʊrɪŋ/ trong lúc, visitor /ˈvɪzətɚ/ người truy cập

**Grammar:** `during + danh từ` diễn đạt sự việc xảy ra trong một giai đoạn.

### EN: Can an ISR visitor see an old page after the revalidation time?

**VI:** Người dùng có thể thấy trang ISR cũ sau mốc làm mới không?

**Answer:** Yes, the visitor can get the old page. Next.js can build a fresh version in the background.

**Answer VI:** Có, người truy cập có thể nhận trang cũ. Next.js có thể dựng phiên bản mới trong nền.

**Vocabulary:** fresh /frɛʃ/ mới, background /ˈbækˌɡraʊnd/ nền

**Grammar:** `can + động từ nguyên mẫu` diễn tả khả năng xảy ra.

### EN: What can the RSC payload contain?

**VI:** RSC Payload có thể chứa gì?

**Answer:** It can contain the result of rendering Server Components. It can also carry references and props for Client Components.

**Answer VI:** Nó có thể chứa kết quả render Server Components. Nó cũng có thể mang tham chiếu và props cho Client Components.

**Vocabulary:** payload /ˈpeɪˌloʊd/ tải dữ liệu, reference /ˈrɛfərəns/ tham chiếu

**Grammar:** Đặt `also` sau `can` để bổ sung khả năng thứ hai.

### EN: How can a page show its title before slow data is ready?

**VI:** Làm sao để một trang hiện tiêu đề trước khi dữ liệu chậm sẵn sàng?

**Answer:** I can put the slow component inside Suspense. The server can send the title and a fallback first.

**Answer VI:** Tôi có thể đặt component chậm vào Suspense. Server có thể gửi tiêu đề và giao diện tạm trước.

**Vocabulary:** inside /ɪnˈsaɪd/ bên trong, fallback /ˈfɔlˌbæk/ giao diện tạm

**Grammar:** `first` ở cuối câu diễn tả bước được làm trước.

### EN: Can a static page still have interactive buttons?

**VI:** Trang tĩnh vẫn có thể có nút tương tác không?

**Answer:** Yes. The page can include Client Components. React hydrates their HTML after the JavaScript loads.

**Answer VI:** Có. Trang có thể chứa Client Components. React hydrate HTML của chúng sau khi JavaScript tải xong.

**Vocabulary:** interactive /ˌɪntɚˈæktɪv/ tương tác, hydrate /ˈhaɪˌdreɪt/ gắn React vào HTML có sẵn

**Grammar:** `their` chỉ HTML của các Client Components vừa được nhắc.

## quick-review

### Key concepts

- CSR dựng nội dung trong browser. SSR theo request dựng HTML từ lượt truy cập. SSG tạo sẵn lúc build. ISR tạo lại bản tĩnh sau build.
- RSC chọn nơi component thực thi. App Router dùng kết quả RSC và Client Components để tạo HTML ban đầu.

### Mechanisms

- Tải đầu có HTML, RSC Payload và JavaScript cần cho tương tác. Điều hướng nội bộ áp dụng payload cho phần cây cần cập nhật.
- ISR theo thời gian có bản tốt → lượt đọc sau ngưỡng có thể nhận stale → làm mới thành công mới thay bản tốt.
- Đặt phép chờ trong vùng con của Suspense để shell có thể đến trước vùng chậm.

### Common mistakes

- Quy kết `[slug]` luôn buộc SSR mỗi request.
- Đặt thao tác đọc cần độ mới ở cấp module dù page dựng theo request.
- Nuốt lỗi tái tạo thành giá trị fallback rồi lưu giá trị đó như kết quả đúng.

### Production solutions

- Kiểm tra độ mới bằng ít nhất hai request tài liệu với một lần thay đổi nguồn ở giữa.
- Chạy `next build` và `next start` khi kiểm tra prerender và ISR. Với streaming, so truy cập trực tiếp và qua đường triển khai có proxy.
- Bám theo yêu cầu dữ liệu ngay sau khi thay đổi để chọn ISR, invalidation theo sự kiện hoặc đọc theo request.

### Interview keywords

- Prerender, RSC Payload, request-time rendering, `generateStaticParams`, stale-while-revalidate, Suspense boundary.

### Câu hỏi đào sâu

- Đâu là phần HTML có trước khi tải JavaScript và đâu là nội dung chỉ xuất hiện sau lần tương tác đầu?
- Nếu nguồn ngừng phục vụ sau một lần tái tạo thành công, lượt đọc nào thấy bản cũ và dấu hiệu nào báo rằng hệ thống đang gặp lỗi?
