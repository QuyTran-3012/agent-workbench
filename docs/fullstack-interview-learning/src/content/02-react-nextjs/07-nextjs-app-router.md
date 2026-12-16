Vì sao đổi query bằng `<Link>` có thể giữ layout, trang vừa tải có thể báo hydration mismatch, và nút làm mới đôi khi vẫn nhận dữ liệu cũ? Bài này lần theo URL, RSC Payload và các tầng cache trong Next.js App Router. Kinh nghiệm thiết lập Next.js monorepo và API layer ở Smart Hub là bối cảnh để luyện cách giải thích luồng dữ liệu. Các ca lỗi trong bài dùng dữ liệu giả định.

## objectives

- Ánh xạ được URL sang layout, page hoặc Route Handler và lấy đúng `params`, `searchParams`.
- Chọn được dữ liệu nào đọc ở Server Component, dữ liệu nào nên tải từ browser và props nào đi qua ranh giới.
- Khoanh được nguyên nhân hydration mismatch bằng cách so HTML, DOM đã parse và render client đầu tiên.
- Phân biệt được memoization theo lượt render, Data Cache, Full Route Cache và Router Cache.
- Chọn được điểm kiểm tra quyền và cơ chế làm mới dữ liệu sau một Server Action.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| segment | /ˈsɛɡmənt/ | đoạn route | Một cấp của cây định tuyến App Router |
| layout | /ˈleɪˌaʊt/ | bố cục dùng chung | Bao các route con và có thể được tái sử dụng khi điều hướng |
| query string | /ˈkwɪri ˌstrɪŋ/ | chuỗi truy vấn | Phần sau `?`, có thể chứa nhiều giá trị cùng khóa |
| route handler | /ˈrut ˌhændlɚ/ | trình xử lý route | Code trong `route.ts` hoặc `route.js` nhận request HTTP |
| hydration | /haɪˈdreɪʃən/ | gắn React vào HTML sẵn có | React tái sử dụng DOM đã dựng và nối phần tương tác |
| mismatch | /ˈmɪsˌmætʃ/ | sai khác | Kết quả render đầu ở client không khớp DOM cần hydrate |
| memoization | /ˌmɛməəˈzeɪʃən/ | ghi nhớ kết quả | Tái dùng lần đọc trùng trong phạm vi một lượt render |
| invalidation | /ɪnˌvæləˈdeɪʃən/ | vô hiệu hóa cache | Đánh dấu dữ liệu cũ để hết hiệu lực hoặc tái xác thực |
| prefetch | /ˌpriˈfɛtʃ/ | tải trước | Lấy trước dữ liệu điều hướng khi người dùng chưa chuyển trang |
| serializable | /ˌsɪriəˈlaɪzəbəl/ | tuần tự hóa được | Giá trị React hỗ trợ truyền qua ranh giới RSC |
| authorization | /ˌɔθərəˈzeɪʃən/ | kiểm tra quyền | Xác nhận người gọi được thực hiện thao tác trên tài nguyên cụ thể |

## fundamentals

### WHAT: Từ URL đến code xử lý

Trong App Router, thư mục dưới `app/` tổ chức route theo segment. `app/(shop)/products/[sku]/page.tsx` phục vụ UI của `/products/A1`. `(shop)` là route group, dùng tổ chức code hoặc layout và không thêm phần vào URL. `[sku]` nhận một segment, `[...slug]` nhận một hoặc nhiều segment dưới dạng mảng, `[[...slug]]` còn khớp URL gốc khi thiếu phần đó. `layout.tsx` bao UI con, `loading.tsx` cung cấp fallback cho vùng page thông qua Suspense và `error.tsx` tạo error boundary cho vùng con tương ứng. Layout dùng chung có thể được giữ qua nhiều lần chuyển trang. [Next.js, Project Structure](https://nextjs.org/docs/app/getting-started/project-structure), [Next.js, Dynamic Segments](https://nextjs.org/docs/app/api-reference/file-conventions/dynamic-routes)

Ở Next.js 14, `params` của page/layout/handler và `searchParams` của page được truy cập đồng bộ. Từ 15, chuyển sang Promise, có cơ chế tương thích đồng bộ tạm thời trong 15. Từ 16, dùng `await` ở server hoặc React `use()` trong Client Component khi nhận Promise. `searchParams` của page giải ra object thường, với từng giá trị có thể là `string`, `string[]` hoặc `undefined`. Layout không nhận prop này. Trong Route Handler, đọc query từ `request.nextUrl.searchParams` nếu dùng `NextRequest`, hoặc từ `new URL(request.url).searchParams` với Web `Request`. [Next.js 15 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-15), [Next.js 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16), [Next.js, page.js](https://nextjs.org/docs/app/api-reference/file-conventions/page)

### WHY: Tách lần đọc dữ liệu khỏi API và tương tác

Server Component có thể gọi hàm dữ liệu hoặc upstream từ server, giảm một lượt gọi API nội bộ và giữ thông tin kết nối ở server. Route Handler trong `route.ts` cung cấp hợp đồng HTTP cho browser, webhook hoặc ứng dụng khác. `route.ts` và `page.tsx` không cùng chiếm một route ở cùng cấp. Tách `/api/...` nếu cần cả UI lẫn endpoint. Client Component dùng state và event của browser. Đặt `'use client'` tại file ranh giới, vì dependency được import qua ranh giới có thể vào đồ thị module client. Xem bài 2.6 về thời điểm Next.js tạo HTML của Client Components. [Next.js, Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers), [React, use client](https://react.dev/reference/rsc/use-client)

### HOW: Đặt phép đọc, khai báo độ mới và xác định người được ghi

Đọc query trong Page nếu nó thay đổi truy vấn server. Đọc bằng `useSearchParams()` trong Client Component nếu layout dùng chung cần hiện query hiện tại. Với route tĩnh, bọc consumer bằng Suspense để production build có boundary cho phần cần CSR. Khởi động song song các lần đọc độc lập sớm, rồi chờ chung nếu UI cần đủ dữ liệu, hoặc đặt từng vùng sau Suspense khi chúng có thể xuất hiện riêng. [Next.js, useSearchParams](https://nextjs.org/docs/app/api-reference/functions/use-search-params), [Next.js, Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data)

Tách TTL của dữ liệu, phần UI đã dựng và trạng thái tab khi chọn cache. Server Action có thể xử lý form, ghi dữ liệu rồi làm mới dữ liệu liên quan. Action được đưa ra để gọi từ app là một endpoint HTTP `POST` có thể nhận lời gọi từ mạng. Kiểm tra phiên, quyền trên tài nguyên và dữ liệu đầu vào trong mỗi lần xử lý, kể cả khi UI đã ẩn nút. Đọc và ghi trong giới hạn quyền hiện tại của người gọi. Nếu trạng thái quyền có thể đổi đồng thời với lần ghi, cần ràng buộc quyền trong thao tác cập nhật hoặc giao dịch phù hợp. [Next.js, Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data), [Next.js, Data Security](https://nextjs.org/docs/app/guides/data-security)

### Khi nào dùng, khi nào không

- Đọc từ Server Component khi dữ liệu cần cho UI ban đầu hoặc yêu cầu quyền truy cập phía server. Nếu nguồn là cùng app, dùng chung hàm dữ liệu với Route Handler thay vì gọi vòng tới URL của app. Ở lúc build, HTTP server của chính bản build có thể chưa chạy.
- Đọc từ browser cho dữ liệu xuất hiện theo tương tác hoặc cần refresh liên tục sau khi mở tab. Khi cần cả UI đầu tiên và cập nhật sau đó, dùng kết quả server làm dữ liệu khởi đầu theo đúng hợp đồng của client.
- Dùng Server Action cho mutation gắn với form hoặc UI Next.js. Dùng Route Handler nếu consumer cần đường dẫn, method, status và schema có hợp đồng HTTP rõ ràng.

### Hiểu lầm thường gặp

- Hai lời gọi `fetch` trùng nhau cùng lượt render có thể được memoize dù chúng không được lưu vào Data Cache.
- `router.refresh()` yêu cầu cập nhật UI cho route hiện tại. Nếu kết quả đọc ở server vẫn nằm trong cache, response mới có thể có dữ liệu cũ.
- `typeof window !== 'undefined'` giúp tránh đọc biến vắng mặt. Nếu điều kiện làm thay đổi markup ngay ở lần render client đầu, hydration vẫn có thể lệch.
- React hỗ trợ một tập kiểu tuần tự hóa riêng, gồm cả `Date` và `Map` hợp lệ. Chọn DTO nhỏ và kiểm tra quyền đối với mọi dữ liệu truyền sang client. [React, Serializable types](https://react.dev/reference/rsc/use-client#serializable-types)

## internals

Lần theo `/products/A1?tab=stock` khi người dùng tới page lần đầu rồi đổi thành `?tab=details` qua `<Link>`.

| Bước | Cơ chế | Dấu hiệu khi debug |
|---|---|---|
| 1. Ghép route | App Router chọn layout dùng chung và page `[sku]`. Page lấy `A1` từ `params` và `stock` từ `searchParams`. | Kiểm tra URL, thư mục và chỗ `await` hai Promise. |
| 2. Đọc dữ liệu | Server Component lấy dữ liệu từ nguồn hoặc cache. Cùng URL và tùy chọn `GET` có thể dùng chung kết quả trong lượt render. | Đặt log ở hàm đọc và tại origin để phân biệt “hàm chạy” với “request mạng chạy”. |
| 3. Hydrate tài liệu | Browser parse HTML thành DOM. React dùng RSC Payload và bundle client để nối cây tương tác lên DOM đó. Markup lần render client đầu phải khớp. | So response với DOM trước JavaScript và với diff trong cảnh báo React. |
| 4. Chuyển query | App Router cập nhật segment cần thiết và có thể dùng kết quả prefetch. Page nhận query mới. Layout Server Component dùng chung có thể giữ qua lần chuyển. | Browser không nhất thiết tải tài liệu mới. Đọc `tab` cập nhật từ Page hoặc Client Component theo URL. |
| 5. Ghi dữ liệu | Server Action nhận `POST`, kiểm tra quyền và ghi. Sau khi ghi thành công, vô hiệu hóa path hoặc tag cần thiết rồi trả kết quả cho UI. | Kiểm tra giá trị tại nguồn trước, rồi kiểm cache và payload mới. |

Hydration mismatch có nhiều nguồn. Giá trị sinh trong render như `Date.now()`, `Math.random()`, format ngày theo locale hoặc timezone khác nhau, hay đọc `localStorage` quá sớm có thể làm text lệch. HTML sai nesting như `div` bên trong `p` có thể bị browser sửa cây trước khi React chạy. Extension, proxy biến đổi HTML, CSS-in-JS cấu hình sai hoặc dữ liệu đổi giữa hai lần render cũng cần xem xét. Dùng cùng snapshot đầu tiên. Sau hydrate, `useEffect` hoặc event có thể đồng bộ phần chỉ có trong browser. `suppressHydrationWarning` chỉ áp dụng cho thuộc tính và nội dung trực tiếp của phần tử được gắn prop khi sai khác không tránh được. React không sửa phần text bị lệch ở phần tử đó. [React, hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot), [Next.js, Hydration Error](https://nextjs.org/docs/messages/react-hydration-error)

| Nơi lưu | Phạm vi | Cách nhận ra giá trị cũ |
|---|---|---|
| Request memoization | Một lượt server render của cây React. Memoize `GET` trùng URL và tùy chọn. Có thể dùng React `cache()` để dedupe hàm đọc dữ liệu ngoài `fetch`. | Hai component cùng đọc nhưng origin chỉ được gọi một lần trong lượt. Route Handler chạy ngoài cây này. |
| Data Cache | Server lưu kết quả đọc qua nhiều request khi có chính sách cache. | Page log lại ở mỗi lượt, origin vẫn không nhận lần đọc mới. |
| Full Route Cache | Với mô hình trước Cache Components, server giữ HTML và RSC Payload của route tĩnh. | Cả lần tải tài liệu mới vẫn nhận output đã prerender. Nếu một route phụ thuộc dữ liệu trong Data Cache và dữ liệu đó được làm mới, kết quả route liên quan có thể được tạo lại. |
| Client Router Cache | Browser giữ dữ liệu RSC của các segment phục vụ điều hướng. | Chuyển trang trong tab đang mở có thể dùng lại một phần cây hoặc payload đã lấy. Lần mở tài liệu mới giúp tách ảnh hưởng của cache trong tab. |

Trong mô hình App Router của Next.js 14, `fetch` phía server được lưu vào Data Cache theo mặc định khi đủ điều kiện. Các tùy chọn như `no-store` và các quy tắc liên quan đến Dynamic APIs có thể khiến lần đọc bỏ cache. `GET` Route Handler đủ điều kiện trong 14 có thể cache tự động. Next.js 15 bỏ caching mặc định ở cả `fetch` và `GET` Route Handler. Với Next.js 15, khi điều hướng bằng `<Link>` hoặc `useRouter` theo mặc định, page segment không được tái sử dụng theo cách của 14 cho chuyển trang thông thường. Shared layout và loading state vẫn được tái sử dụng, còn back/forward có quy tắc riêng. Dù `fetch` không opt-in Data Cache ở 15, route đủ điều kiện vẫn có thể prerender và dùng lại kết quả render. [Next.js 14, Caching](https://nextjs.org/docs/14/app/building-your-application/caching), [Next.js 14, Route Handlers](https://nextjs.org/docs/14/app/building-your-application/routing/route-handlers), [Next.js 15 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-15)

Next.js 16 giới thiệu Cache Components. Khi bật `cacheComponents: true`, phần xác định được lúc prerender có thể tham gia shell. Dùng `'use cache'` để cache kết quả của hàm hoặc component và `cacheLife` để khai báo vòng đời. Bao phần đọc dữ liệu chưa cache hoặc dùng API theo request bằng Suspense khi muốn để phần đó chạy tại request. Đọc `cookies()` và `headers()` bên ngoài scope `'use cache'` thông thường. Với bản 16 chạy mô hình trước Cache Components, vẫn có thể dùng `fetch` với `cache: 'force-cache'` hoặc `next.revalidate` để opt-in rõ ràng. [Next.js, Cache Components](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents), [Next.js, use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache), [Next.js, Caching (Previous Model)](https://nextjs.org/docs/app/guides/caching-without-cache-components)

### Mô hình đơn giản hóa và implementation thực tế

Bốn tầng trên là cách lần theo một lượt đọc. Request memoization sống theo phạm vi React, Data Cache và output đã dựng do Next.js quản lý, còn HTTP cache của browser hoặc CDN có quy tắc riêng. Máy chủ chạy nhiều instance có thể thêm tầng cache chia sẻ. Khi chẩn đoán, ghi rõ phiên bản Next.js, cấu hình Cache Components, cách điều hướng và tầng cache đang đo. So production local với dev vì HMR có thể dùng lại `fetch` ngay cả khi code cấu hình `no-store`. [Next.js, fetch](https://nextjs.org/docs/app/api-reference/functions/fetch)

## workflow

```seq
title: Từ nút Lưu đến lần đọc mới
actors: Browser | Server Action | Nguồn dữ liệu | Cache
Browser -> Server Action: POST từ form chỉnh sửa
Server Action -> Nguồn dữ liệu: Xác nhận quyền và ghi thay đổi
Nguồn dữ liệu --> Server Action: Đã commit
Server Action -> Cache: Vô hiệu hóa dữ liệu liên quan
Server Action --> Browser: Kết quả và UI cập nhật khi phù hợp
note: Nếu lần đọc kế tiếp vẫn cũ, kiểm tra cache server trước khi kết luận tab giữ dữ liệu.
```

Đọc từ trên xuống. Ở mũi tên đầu, dữ liệu và mã tài nguyên đến từ form là input cần kiểm tra. Sau commit, chọn cách cập nhật dựa vào yêu cầu độ mới. Trong Next.js 16, `updateTag` trong Server Action làm entry có tag hết hiệu lực ngay, lần đọc kế tiếp phải chờ dữ liệu mới. `revalidateTag(tag, 'max')` cho phép lượt đọc tiếp theo thấy bản cũ trong lúc tái xác thực nền. `revalidatePath` gắn với path. Khi gọi từ Route Handler, path được đánh dấu để xử lý ở lần truy cập kế tiếp. [Next.js, updateTag](https://nextjs.org/docs/app/api-reference/functions/updateTag), [Next.js, revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag), [Next.js, revalidatePath](https://nextjs.org/docs/app/api-reference/functions/revalidatePath)

## code

Dùng app Next.js 16 App Router có root layout chuẩn và Node.js 22 để thử từng ví dụ framework độc lập. Chỉ bật `cacheComponents: true` cho ví dụ ghi rõ. Block `js run` bên dưới chạy độc lập bằng Node.

### Ví dụ 1: Lấy mã hàng từ path và giữ query đúng trên Link

`/products/A1?tab=stock` cần đọc path và query. Query lặp hoặc sai tên tab quay về `details` theo quy tắc của ví dụ.

```tsx
// app/products/[sku]/page.tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'

type Props = {
  params: Promise<{ sku: string }>
  searchParams: Promise<{ tab?: string | string[] }>
}

export default async function Page({ params, searchParams }: Props) {
  const [{ sku }, query] = await Promise.all([params, searchParams])
  if (!/^[A-Z][0-9]+$/.test(sku)) notFound()
  const tab = query.tab === 'stock' ? 'stock' : 'details'
  return (
    <main>
      <h1>{sku} / {tab}</h1>
      <Link href={{ pathname: `/products/${sku}`, query: { tab: 'stock' } }}>
        Xem tồn kho
      </Link>
    </main>
  )
}
```

Mở `/products/A1` thấy `A1 / details`. Bấm `Xem tồn kho` để Page đọc query mới và hiện `A1 / stock`. Với `?tab=stock&tab=details`, `tab` là mảng, nên quy tắc so sánh trả về `details`.

**Lỗi thường gặp** Lấy `searchParams.get('tab')` ngay trong Page. Prop này giải ra object thường. `useSearchParams()` ở client mới trả đối tượng có `.get()`.

**Ứng dụng production** Xác định quy tắc cho query lặp, mặc định và giá trị ngoài tập cho phép trước khi dùng query làm bộ lọc.

### Ví dụ 2: Khởi động hai lượt đọc độc lập trước khi chờ kết quả

Hai phép đọc giả lập có thứ tự hoàn tất ngược với thứ tự bắt đầu. Dùng microtask để đo thứ tự mà không dựa vào đồng hồ.

```js run
async function read(name, yields) {
  console.log('start', name);
  for (let i = 0; i < yields; i += 1) await Promise.resolve();
  console.log('done', name);
  return name;
}

const product = read('product', 2);
const labels = read('labels', 1);
const result = await Promise.all([product, labels]);
console.log('result', result.join(', '));
```
```output
start product
start labels
done labels
done product
result product, labels
```

Mỗi lời gọi `read` chạy tới `await` đầu tiên rồi nhường lượt. Cả hai đã khởi động trước `await Promise.all`. Kết quả giữ thứ tự truyền vào ngay cả khi `labels` xong trước. Trong app thật, hai lời gọi I/O độc lập có thể chồng thời gian đợi. Phần biến đổi đồng bộ nặng vẫn giữ main thread đang chạy nó.

**Lỗi thường gặp** Viết `Promise.all([await getProduct(), await getLabels()])`. Hai phép chờ đã xảy ra trước khi `Promise.all` được gọi.

**Ứng dụng production** Lấy song song nhãn dùng chung và chi tiết theo SKU. Nếu truy vấn thứ hai cần ID lấy từ kết quả thứ nhất, giữ quan hệ phụ thuộc đó hoặc đổi hợp đồng API.

### Ví dụ 3: Một Route Handler cho consumer HTTP

Endpoint công khai này trả SKU đã chuẩn hóa khi hợp lệ. Dữ liệu giả định nên không có phép đọc hàng nội bộ.

```ts
// app/api/sku/[sku]/route.ts
export async function GET(request: Request, { params }: {
  params: Promise<{ sku: string }>
}) {
  const { sku } = await params
  if (!/^[a-z][0-9]+$/i.test(sku)) {
    return Response.json({ error: 'Invalid SKU' }, { status: 400 })
  }

  const format = new URL(request.url).searchParams.get('format')
  const value = format === 'lower' ? sku.toLowerCase() : sku.toUpperCase()
  return Response.json({ sku: value })
}
```

`GET /api/sku/a1` trả `200` và `{"sku":"A1"}`. `GET /api/sku/A1?format=lower` trả `200` và `{"sku":"a1"}`. `/api/sku/bad` trả `400`. Handler lấy tham số path từ context và query từ Web Request.

**Lỗi thường gặp** Thêm một `page.tsx` cạnh handler để cố phục vụ cả UI lẫn JSON trên đúng cùng path. Đặt page khác cấp, hoặc chuyển handler xuống `/api`.

**Ứng dụng production** Dùng status và schema rõ ràng cho consumer ngoài React. Nếu UI cũng dùng quy tắc chuẩn hóa này, tách nó thành hàm dùng chung.

### Ví dụ 4: Cache một phép đọc công khai trong Next.js 16

Cache kết quả đọc nhãn theo ngôn ngữ. Tạo `labels-vi.txt` có nội dung `Danh mục` ở thư mục app trước build.

```ts
// next.config.ts
import type { NextConfig } from 'next'

const config: NextConfig = { cacheComponents: true }
export default config
```

```tsx
// app/labels/page.tsx
import { readFile } from 'node:fs/promises'
import { cacheLife, cacheTag } from 'next/cache'

async function readLabel(locale: 'vi' | 'en') {
  'use cache'
  cacheLife('hours')
  cacheTag(`labels:${locale}`)
  return (await readFile(`labels-${locale}.txt`, 'utf8')).trim()
}

export default async function Page() {
  return <h1>{await readLabel('vi')}</h1>
}
```

Build và mở `/labels` thấy `Danh mục`. Argument `locale` tham gia cache key, còn tag cho phép chọn nhóm entry cần làm mới. `cacheLife('hours')` chọn profile vòng đời của Next.js 16 cho scope. Chuẩn bị cả tệp tiếng Anh nếu thêm lượt gọi `readLabel('en')`.

**Lỗi thường gặp** Coi tag như cache key hoặc truyền một object giữ toàn bộ request vào scope cached. Tag gom entry theo chủ đề, còn argument dùng để tính cache key phải tuần tự hóa được theo quy tắc của `'use cache'`.

**Ứng dụng production** Cache nhãn công khai theo locale. Sau khi lưu thay đổi, quyết định dùng cơ chế expire ngay hay làm mới nền tùy vào trải nghiệm người dùng cần thấy.

## comparison

| Điểm lấy hoặc ghi dữ liệu | Ưu điểm | Nhược điểm | Trường hợp dùng |
|---|---|---|---|
| Server Component gọi nguồn trực tiếp | Giữ logic đọc ở server, có thể đưa dữ liệu vào lần render ban đầu | Cần đặt ranh giới Suspense và cache theo độ mới | Page chi tiết đọc sản phẩm theo SKU |
| Client Component gọi HTTP | Phản ứng được với state, polling và thao tác browser | Có thể thêm lượt mạng sau hydration, cần xử lý trạng thái tải | Tìm gợi ý khi nhập hoặc polling tiến độ |
| Route Handler cung cấp HTTP | Consumer dùng method, status và response theo hợp đồng | Cần thiết kế và bảo vệ endpoint riêng | API cho client ngoài site hoặc webhook |
| Server Action ghi từ UI Next.js | Form gửi dữ liệu và framework có thể trả UI đã cập nhật | Handler vẫn cần validation và authorization, giao thức gắn với Next.js | Form đổi thông tin sản phẩm |

| Cách cập nhật sau mutation | Ưu điểm | Nhược điểm | Trường hợp dùng |
|---|---|---|---|
| `router.refresh()` | Yêu cầu payload mới cho route đang xem, giữ state client không bị ảnh hưởng | Kết quả server có thể vẫn cũ nếu server cache giữ bản cũ | Tải lại route động sau thay đổi ở nơi khác khi dữ liệu đã mới ở server |
| `revalidatePath(path)` | Chọn path hoặc cây layout cần làm mới | Route khác đọc cùng dữ liệu có thể cần invalidation riêng | Tái xác thực một trang đã biết sau publish |
| `revalidateTag(tag, 'max')` trong Next.js 16 | Làm mới nền các entry dùng chung tag | Người đọc kế tiếp có thể vẫn nhận bản cũ | Dữ liệu công khai chấp nhận eventual consistency |
| `updateTag(tag)` trong Next.js 16 | Lượt đọc kế tiếp chờ dữ liệu mới từ nguồn | Chỉ dùng trong Server Action, lượt đọc có thể phải chờ I/O | Người dùng lưu xong cần đọc thấy giá trị vừa ghi |

## questions

### Q: App Router định tuyến như thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: nextjs | project: -

**Ngắn:** Next.js ánh xạ thư mục dưới `app` thành các segment. `page` tạo UI cho một URL, `layout` bao các route con, còn `route` xử lý HTTP. Tên `[id]` bắt một đoạn động từ URL.

**Sâu:** Với `app/(shop)/items/[id]/page.tsx`, URL `/items/A1` có `id` bằng `A1`. Route group `(shop)` ảnh hưởng cách tổ chức layout mà không hiện trên URL. **Bẫy follow-up.** `app/items/[id]/route.ts` sẽ xung đột nếu đặt cùng cấp với `page.tsx` cho cùng route.

### Q: Layout khác Page thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: nextjs | project: -

**Ngắn:** Page là nội dung riêng của route, còn layout là phần bao dùng chung cho các route con. Khi chuyển giữa các page dùng cùng layout, App Router có thể giữ layout và state của các Client Components đang được giữ lại bên trong.

**Sâu:** Layout không nhận `searchParams` prop vì layout dùng chung không render lại theo mỗi lần điều hướng. Nếu thanh lọc trên layout cần query mới, đọc trong một Client Component bằng `useSearchParams()`. Nếu query quyết định phép đọc server, dùng Page. **Bẫy follow-up.** State được giữ còn phụ thuộc segment dùng chung và định danh của subtree. Đổi sang nhánh layout khác có thể làm mất phần state đó. [Next.js, layout.js](https://nextjs.org/docs/app/api-reference/file-conventions/layout)

### Q: Hydration là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nextjs, rsc | project: -

**Ngắn:** Hydration là lúc React nối phần tương tác vào DOM đã được tạo từ HTML server. React kỳ vọng lượt render client đầu khớp DOM này. Nếu khớp, trình duyệt có thể tái sử dụng markup sẵn có.

**Sâu:** Client Component được dùng khi Next.js tạo HTML của lần tải đầu, rồi code client xử lý tương tác sau khi tải. **Bẫy follow-up.** Nếu response có HTML nhưng nhấn nút chưa chạy, có thể JavaScript đang tải hoặc thực thi. Cần xem lỗi React và thời điểm hoạt động, thay vì suy từ HTML có chữ. [React, hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot)

### Q: Server Component khác Client Component thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: nextjs, rsc | project: -

**Ngắn:** Tôi dùng Server Component để lấy dữ liệu và dựng phần UI phía server. Khi cần state, sự kiện hoặc API browser, tôi đặt Client Component ở vùng đó. Client Component vẫn có thể góp phần tạo HTML đầu tiên.

**Sâu:** Xem đồ thị import. Một component client có thể nhận UI dựng từ Server Component qua `children` do parent server truyền xuống. Cấu trúc lồng trên UI không tự kéo module server vào bundle client. **Bẫy follow-up.** Nếu file client import trực tiếp module chỉ dành cho server, đó là một quan hệ import khác. `server-only` giúp phát hiện import sai khi build. [Next.js, Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

### Q: Server Action là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: nextjs, rsc | project: -

**Ngắn:** Đó là Server Function được dùng cho một action, chẳng hạn hàm đặt vào `action` của form. Browser gọi nó qua `POST`. Tôi coi action đó là endpoint và kiểm tra quyền ghi trong hàm xử lý.

**Sâu:** Server Action có thể đọc dữ liệu form, kiểm tra danh tính và quyền hiện tại, ghi dữ liệu rồi gọi API invalidation. Cơ chế của framework giúp kết nối form với server. **Bẫy follow-up.** Một ID tài nguyên truyền trong form hoặc qua `bind` vẫn phải được kiểm tra trong phạm vi quyền của caller. [Next.js, Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data)

### Q: Next.js có những tầng cache nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: nextjs | project: -

**Ngắn:** Với mô hình trước Cache Components, tôi tách memoization của một lượt render, cache dữ liệu ở server, cache kết quả cả route và cache segment ở browser. Tôi tìm tầng nào đã trả lại giá trị cũ trước khi chọn cách làm mới.

**Sâu:** Phân biệt Data Cache giữ kết quả đọc với Full Route Cache giữ HTML và RSC Payload. Một route động còn có thể đọc dữ liệu dùng chung đã cache. **Bẫy follow-up.** Trong Next.js 15, bỏ mặc định cache của `fetch` không đủ để kết luận mọi route đều render theo request. Kiểm tra route có prerender được hay không và cách thử đang dùng.

### Q: Vì sao trang đúng khi tải qua Link nhưng báo mismatch khi tải thẳng URL?
> type: practical | difficulty: middle | priority: P0 | skills: nextjs, rsc | project: -

**Ngắn:** Tôi sẽ kiểm tra render đầu có đọc dữ liệu chỉ có ở browser hay không. Khi tải thẳng, React phải hydrate DOM đã dựng từ HTML. Một lượt chuyển bằng `<Link>` có thể chỉ render segment mới ở browser và bỏ qua đúng đường lỗi đó.

**Sâu:** So response HTML, DOM mà browser parse và giá trị render client đầu. Ví dụ chuỗi format từ cùng một timestamp có thể khác nếu hai nơi dùng timezone mặc định khác nhau. **Bẫy follow-up.** Nếu dữ liệu giống nhau nhưng cây khác, kiểm tra browser có sửa nesting sai hoặc extension có thay DOM trước hydration không.

### Q: Tại sao một Server Component nên gọi nguồn dữ liệu thay vì gọi Route Handler cùng app?
> type: practical | difficulty: middle | priority: P1 | skills: nextjs, rsc | project: -

**Ngắn:** Nếu cả hai đều ở cùng app, tôi sẽ dùng chung hàm dữ liệu. Page tránh thêm vòng HTTP, còn handler vẫn có thể phục vụ consumer cần một API. Kiểm tra quyền nằm tại chỗ đọc dữ liệu thích hợp cho cả hai đường.

**Sâu:** Gọi vòng nội bộ đòi URL hợp lệ, truyền tiếp ngữ cảnh cần thiết và một HTTP server thực sự đang lắng nghe. Trong lúc `next build` prerender, server đó có thể chưa chạy. **Bẫy follow-up.** Nếu dữ liệu từ một dịch vụ độc lập có hợp đồng HTTP, vẫn gọi dịch vụ đó. Chỗ cần tránh là tự vòng qua Route Handler của cùng app chỉ để lấy dữ liệu.

### Q: Từ Next.js 15, xử lý params và searchParams trong Page thế nào?
> type: follow-up | difficulty: middle | priority: P0 | skills: nextjs | project: -

**Ngắn:** Tôi khai báo cả hai là Promise và `await` trong Server Component. Nếu prop Promise được truyền vào Client Component, tôi có thể đọc bằng React `use()`. Với Next.js 16, kiểu truy cập đồng bộ cũ đã bị bỏ.

**Sâu:** `params` đến từ các dynamic segment, còn `searchParams` của Page đến từ query, gồm cả trường hợp một khóa có nhiều giá trị. `useSearchParams()` là API client khác với prop này. **Bẫy follow-up.** Handler cũng nhận `params` dạng Promise ở context, nhưng đọc query từ URL của request. [Next.js 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)

### Q: Lưu xong cần thấy ngay giá mới trên nhiều màn hình, bạn chọn API nào?
> type: production | difficulty: senior | priority: P0 | skills: nextjs | project: -

**Ngắn:** Với Next.js 16, nếu các lần đọc dùng chung tag, tôi sẽ gọi `updateTag` trong Server Action sau khi ghi thành công. Lượt đọc kế tiếp phải lấy bản mới. Tôi cũng xác nhận màn hình nào thực sự yêu cầu đọc lại.

**Sâu:** Một path có thể chứa nhiều loại dữ liệu, một tag có thể gom cùng loại dữ liệu trên nhiều path. Dùng tag đủ hẹp cho tài nguyên cần làm mới. **Bẫy follow-up.** Vô hiệu hóa server cache chưa tự đẩy giao diện mới sang mọi tab đang mở. Nếu tất cả tab cần cập nhật ngay, cần cơ chế yêu cầu lại hoặc nhận sự kiện. [Next.js, updateTag](https://nextjs.org/docs/app/api-reference/functions/updateTag)

### Q: Vì sao hai Server Components gọi cùng URL mà origin chỉ thấy một request?
> type: mechanism | difficulty: middle | priority: P1 | skills: nextjs, rsc | project: -

**Ngắn:** Nếu cùng `GET`, cùng URL và tùy chọn trong một lượt render, framework có thể dùng chung kết quả. Tôi sẽ gọi lại từ một request tài liệu mới để xem có cache phía server sống qua nhiều lượt hay không.

**Sâu:** Request memoization thuộc cây React trong lượt render. Data Cache giữ dữ liệu qua request khi đã cache. Có thể kiểm tra riêng bằng log từng lượt render và từng lần mạng tới origin. **Bẫy follow-up.** Một `fetch` trong Route Handler không nhận memoization của cây React chỉ vì có URL giống phép đọc trong Page. [Next.js, fetch memoization](https://nextjs.org/docs/app/api-reference/functions/fetch#memoization)

## cases

### Case: Build báo thiếu thuộc tính team sau nâng Next.js 16
> group: deployment | tech: nextjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một App Router page được nâng từ chữ ký đồng bộ lên type Promise. Code thân hàm còn destructure trực tiếp prop `params`.

#### Symptom
`next build` với kiểm tra TypeScript báo `team` không tồn tại trên `Promise<{ team: string }>`. Tệp đã đổi type theo migration nhưng không build được.

#### Root Cause
Page nhận Promise theo API từ Next.js 15. Dòng destructure lấy property trên Promise thay vì giá trị được resolve. Next.js 16 đã bỏ cơ chế truy cập đồng bộ tạm thời.

#### Reproduction
Lưu bản trước sửa vào `app/teams/[team]/page.tsx` của app Next.js 16 rồi chạy `npm run build`. Lặp sau khi thay đúng dòng đọc `params`, chạy `npm run start` và mở `/teams/design`. Heading phải là `design`.

#### Debugging
Xem type của `params` ở editor. Tìm các props tương tự ở layout, handler và metadata. Query của Page cũng cần `await` từ phiên bản này.

#### Tools
TypeScript, `next build` và một request vào URL động. Có thể dùng `next typegen` để tạo kiểu hỗ trợ route trên các phiên bản có lệnh này. [Next.js 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)

#### Solution
Chờ Promise resolve trong async Page rồi mới destructure.

#### Code Before
```tsx
type Props = { params: Promise<{ team: string }> }

export default async function Page({ params }: Props) {
  const { team } = params
  return <h1>{team}</h1>
}
```

#### Code After
```tsx
type Props = { params: Promise<{ team: string }> }

export default async function Page({ params }: Props) {
  const { team } = await params
  return <h1>{team}</h1>
}
```

#### Trade-off
Trên app dùng Cache Components, vị trí unwrap dữ liệu theo request có thể ảnh hưởng phần nào được prerender. Nếu chỉ một vùng cần giá trị, có thể truyền Promise xuống vùng con có boundary phù hợp.

#### Prevention
Chạy typecheck và production build sau nâng phiên bản. Kiểm tra route có path động và query lặp bằng các URL cụ thể.

#### Interview Answer
Tôi sẽ mở type của `params` trước. Nếu nó là Promise thì `team` nằm trên object đã resolve. Tôi thêm `await`, chạy lại build và gọi thẳng `/teams/design` để xác nhận page dùng đúng giá trị.

### Case: Nhãn chế độ tối khác HTML khi tải lại trang
> group: rendering | tech: nextjs, rsc | priority: P0 | project: -

#### Scenario
Case minh họa: Một badge đọc tùy chọn theme từ `localStorage`. Khi server tạo HTML, code dùng giá trị mặc định sáng. Người dùng đã lưu theme tối.

#### Symptom
Hard reload hiển thị cảnh báo hydration. Response HTML chứa `Theme: light` trong khi lượt render đầu ở browser muốn `Theme: dark`.

#### Root Cause
Nhánh `typeof window` tránh lỗi lúc chạy server nhưng vẫn tạo hai snapshot đầu khác nhau. React đang hydrate markup `light` với cây client `dark`.

#### Reproduction
Đặt badge làm `app/theme-demo/page.tsx` trong app Next.js 16. Mở `/theme-demo` trên localhost, nhập `localStorage.setItem('theme-demo', 'dark')` trong Console rồi tải lại trang. Bản lỗi phát sinh hydration mismatch. Thay bằng bản sửa, tải lại và kiểm tra badge cập nhật thành `Theme: dark` sau khi hydrate.

#### Debugging
Mở response của request tài liệu để xem badge server gửi. So diff của React với giá trị storage. Xóa khóa `theme-demo` rồi tải lại để đối chứng. Tab thường khác trên cùng origin và cùng hồ sơ trình duyệt vẫn dùng chung `localStorage`.

#### Tools
DevTools Network, Console và Application → Local Storage. Tắt extension gây sửa DOM trong phiên thử nếu cần cô lập nguồn sai khác.

#### Solution
Dùng cùng state khởi tạo ở server và client. Đọc tùy chọn browser sau hydration rồi cập nhật state.

#### Code Before
```tsx
'use client'

export default function ThemeBadge() {
  const theme = typeof window !== 'undefined' &&
    localStorage.getItem('theme-demo') === 'dark' ? 'dark' : 'light'
  return <p>Theme: {theme}</p>
}
```

#### Code After
```tsx
'use client'

import { useEffect, useState } from 'react'

export default function ThemeBadge() {
  const [theme, setTheme] = useState('light')
  useEffect(() => {
    if (localStorage.getItem('theme-demo') === 'dark') setTheme('dark')
  }, [])
  return <p>Theme: {theme}</p>
}
```

#### Trade-off
Người dùng có thể thấy `light` trước khi React đổi thành `dark`. Nếu theme ảnh hưởng cả bố cục ở lần paint đầu, dùng nguồn server đọc được như cookie và truyền cùng giá trị khởi tạo sang client.

#### Prevention
Kiểm tra hard reload sau khi đổi tùy chọn lưu ở browser, với JavaScript tải chậm và trong tab mới. Đưa việc đọc storage ra khỏi đường render đầu.

#### Interview Answer
Tôi sẽ so text trong response với lượt render client đầu. Guard chỉ giúp code tránh truy cập `window` ở server, còn hai bên vẫn chọn theme khác nhau. Tôi cho render đầu cùng dùng `light`, rồi đọc storage trong effect. Nếu không chấp nhận nháy theme, tôi sẽ chọn nguồn mà server đọc được.

### Case: Tải mới route nhưng tỷ giá vẫn lấy bản trong Data Cache
> group: data-consistency | tech: nextjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một trang tỷ giá công khai trên Next.js 16, tắt Cache Components, cần lấy bản mới mỗi lượt tải. Page đã dùng `connection()` nhưng vẫn đặt `force-cache` cho request dữ liệu.

#### Symptom
Origin đã trả `25100` khi gọi trực tiếp. Trang vẫn hiện `25000` qua các lượt tải tài liệu mới trên cùng ứng dụng.

#### Root Cause
Phần HTML có thể được dựng theo request trong khi kết quả `fetch` vẫn lấy từ Data Cache. `connection()` ràng buộc thời điểm render, còn `cache: 'force-cache'` yêu cầu Next.js tái dùng dữ liệu đã lưu.

#### Reproduction
Tạo `rate-demo.txt` chứa `25000`. Chạy đoạn Node dưới đây ở thư mục app trong terminal riêng. Đặt một trong hai bản Page vào `app/rate/page.tsx`, build và start ứng dụng. Mở `/rate` một lần để nạp dữ liệu, sửa tệp thành `25100`, xác nhận origin trả giá mới rồi mở lại `/rate` với request tài liệu mới. Bản sửa phải hiện `25100` mà không cần restart origin.

```js
// origin-demo.mjs
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

createServer(async (_request, response) => {
  console.log('origin read')
  try {
    response.end(await readFile('rate-demo.txt', 'utf8'))
  } catch {
    response.statusCode = 503
    response.end('Fixture unavailable')
  }
}).listen(4100, '127.0.0.1')
```

#### Debugging
Ghi log trong Page rồi so với `origin read`. Gọi thẳng origin để xác nhận nội dung nguồn. Một request mới vào Page có thể tạo log Page mà không tạo `origin read`.

#### Tools
`node origin-demo.mjs`, `next start`, `curl` và log hai process. Thử bằng production local để tránh đối chiếu nhầm với cache HMR.

#### Solution
Khai báo `cache: 'no-store'` cho phép đọc yêu cầu độ mới theo request.

#### Code Before
```tsx
import { connection } from 'next/server'

export default async function Page() {
  await connection()
  const response = await fetch('http://127.0.0.1:4100/rate', {
    cache: 'force-cache',
  })
  if (!response.ok) throw new Error(`Rate origin: ${response.status}`)
  return <p>Tỷ giá: {(await response.text()).trim()}</p>
}
```

#### Code After
```tsx
import { connection } from 'next/server'

export default async function Page() {
  await connection()
  const response = await fetch('http://127.0.0.1:4100/rate', {
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`Rate origin: ${response.status}`)
  return <p>Tỷ giá: {(await response.text()).trim()}</p>
}
```

#### Trade-off
Mỗi lượt đọc cần I/O tới origin. Nếu nghiệp vụ cho phép độ trễ hữu hạn, đặt TTL rõ ràng hoặc hiệu lực theo sự kiện. Với thao tác giao dịch, kiểm tra lại giá trị dùng để xử lý tại server.

#### Prevention
Kiểm thử hai lượt đọc với lần đổi dữ liệu ở giữa. Review riêng chính sách cache của từng phép đọc khi dựng route theo request.

#### Interview Answer
Nếu tải tài liệu mới vẫn thấy giá cũ, tôi sẽ đối chiếu log Page với log origin. Trong ví dụ này, Page chạy lại nhưng `force-cache` giữ kết quả đọc. Tôi đổi riêng policy của phép đọc tỷ giá rồi kiểm tra origin được gọi lại.

### Case: Quyền chỉnh sửa bị thu hồi khi form vẫn đang mở
> group: auth | tech: nextjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một form Next.js đã render cho người có quyền. Quản trị viên thu hồi quyền chỉnh sửa sau khi form hiện. Bộ kiểm thử cục bộ dùng một người gọi cố định và một tệp fixture để mô phỏng quyền hiện tại trên một tài nguyên.

#### Symptom
Kiểm thử quyền kỳ vọng lần lưu sau thu hồi không đổi tiêu đề. Bản lỗi vẫn ghi dữ liệu, vì lần lưu tin vào điều kiện đã kiểm tra khi dựng form.

#### Root Cause
Page chỉ đọc quyền khi render. Server Action thiếu bước kiểm tra authorization tại thời điểm xử lý `POST`. Những gì UI đã render là snapshot của lần đọc trước.

#### Reproduction
Trong app Next.js 16 dùng local fixture, tạo `edit-grant.txt` chứa `allow` và `title-demo.txt` chứa `Tiêu đề cũ`. Lưu từng bản vào `app/rename/page.tsx` và mở `/rename`. Đổi fixture quyền thành `deny` khi form vẫn mở. Kiểm tra form theo luồng lưu thông thường với `Tiêu đề mới`, rồi đọc tệp tiêu đề. Ở bản sửa, tệp giữ nguyên sau quyết định từ chối. Cấp lại quyền, mở form và kiểm thử trường hợp lưu thành công.

#### Debugging
Đối chiếu thời điểm page kiểm tra grant với thời điểm action nhận yêu cầu. Ghi log kết quả kiểm tra quyền theo tài nguyên trong bản test. Xác nhận mẫu sau sửa từ chối trước dòng ghi tệp.

#### Tools
App Router form, terminal kiểm tra fixture và log server. Đây là fixture cho regression test của quyền đã thu hồi. Production cần xác thực người gọi từ phiên phía server và kiểm tra đối tượng ghi cụ thể.

#### Solution
Đọc lại quyền hiện tại trong action trước khi xử lý ghi. Giữ kiểm tra ở Page để hiển thị đúng UI ở lần mở form mới.

#### Code Before
```tsx
import { readFile, writeFile } from 'node:fs/promises'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'

async function mayEdit() {
  return (await readFile('edit-grant.txt', 'utf8')).trim() === 'allow'
}

async function rename(form: FormData) {
  'use server'
  const title = form.get('title')
  if (typeof title !== 'string' || !title.trim() || title.length > 80) {
    throw new Error('Invalid title')
  }
  await writeFile('title-demo.txt', title.trim())
  redirect('/rename')
}

export default async function Page() {
  await connection()
  if (!(await mayEdit())) return <p>Không có quyền chỉnh sửa</p>
  return (
    <form action={rename}>
      <label>Tiêu đề <input name="title" required maxLength={80} /></label>
      <button type="submit">Lưu</button>
    </form>
  )
}
```

#### Code After
```tsx
import { readFile, writeFile } from 'node:fs/promises'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'

async function mayEdit() {
  return (await readFile('edit-grant.txt', 'utf8')).trim() === 'allow'
}

async function rename(form: FormData) {
  'use server'
  if (!(await mayEdit())) redirect('/rename')
  const title = form.get('title')
  if (typeof title !== 'string' || !title.trim() || title.length > 80) {
    throw new Error('Invalid title')
  }
  await writeFile('title-demo.txt', title.trim())
  redirect('/rename')
}

export default async function Page() {
  await connection()
  if (!(await mayEdit())) return <p>Không có quyền chỉnh sửa</p>
  return (
    <form action={rename}>
      <label>Tiêu đề <input name="title" required maxLength={80} /></label>
      <button type="submit">Lưu</button>
    </form>
  )
}
```

#### Trade-off
Kiểm tra lại quyền có chi phí đọc và xử lý ở mỗi mutation. Nếu thời điểm thu hồi có thể trùng chính bước ghi, tệp fixture không mô hình hóa được tính nhất quán đó. Production cần kiểm tra quyền và ghi theo một điều kiện hoặc giao dịch mà nguồn dữ liệu thực thi.

#### Prevention
Kiểm thử cả hai nhánh quyền cho phép và quyền bị thu hồi sau khi mở form. Kiểm tra dữ liệu nguồn, vì thông báo ở UI có thể không phản ánh mutation đã chạy hay chưa.

#### Interview Answer
Form có thể được mở từ lúc người dùng còn quyền. Tôi kiểm tra lại quyền trong Server Action trước khi ghi, vì action nhận request riêng. Tôi sẽ viết test đổi quyền giữa lúc mở form và lúc lưu rồi xác nhận dữ liệu không bị sửa.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Next.js | Technical Skills + Experience | Smart Hub | Thiết lập Next.js monorepo với API layer, shared components và common styles. Xây UI tìm kiếm theo ảnh cùng API NestJS phía sau. | Có minh chứng dự án | Có thể giải thích luồng UI và API đã xây. Nếu được hỏi route convention, chiến lược cache hay Server Action ở dự án, chỉ nêu chi tiết mình có thể xác nhận. |
| React Server Components | Technical Skills | - | CV liệt kê trong Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn. Dùng URL và sơ đồ trong bài để giải thích chỗ lấy dữ liệu và ranh giới server/client. |

## english

### EN: How does App Router match a product URL?

**VI:** App Router khớp một URL sản phẩm như thế nào?

**Answer:** Next.js uses folders to match URL segments. A folder named `[sku]` captures the product code.

**Answer VI:** Next.js dùng thư mục để khớp các segment URL. Thư mục tên `[sku]` nhận mã sản phẩm.

**Vocabulary:** folder /ˈfoʊldɚ/ thư mục, capture /ˈkæptʃɚ/ bắt giá trị

**Grammar:** `named [sku]` rút gọn mệnh đề `that is named [sku]`.

### EN: Where do you read the query in a shared layout?

**VI:** Bạn đọc query ở đâu trong layout dùng chung?

**Answer:** I can use a Client Component inside the layout. The component can read the current query with `useSearchParams`.

**Answer VI:** Tôi có thể dùng một Client Component bên trong layout. Component đó có thể đọc query hiện tại bằng `useSearchParams`.

**Vocabulary:** shared /ʃɛrd/ dùng chung, query /ˈkwɪri/ truy vấn

**Grammar:** `with + danh từ` diễn tả công cụ được dùng để thực hiện thao tác.

### EN: Why can local storage cause a hydration mismatch?

**VI:** Vì sao local storage có thể gây hydration mismatch?

**Answer:** The browser may read a saved preference during its first render. If the server used a different value, React sees a mismatch.

**Answer VI:** Browser có thể đọc tùy chọn đã lưu trong lượt render đầu. Nếu server dùng giá trị khác, React phát hiện sai khác.

**Vocabulary:** preference /ˈprɛfərəns/ tùy chọn, mismatch /ˈmɪsˌmætʃ/ sai khác

**Grammar:** `may + động từ nguyên mẫu` nêu một khả năng.

### EN: What do you validate in a Server Action?

**VI:** Bạn kiểm tra gì trong Server Action?

**Answer:** I check who is calling and whether they can change the resource. Then I validate the input before I save anything.

**Answer VI:** Tôi kiểm tra ai đang gọi và họ có được đổi tài nguyên đó hay không. Sau đó tôi xác thực đầu vào trước khi lưu bất cứ thứ gì.

**Vocabulary:** resource /ˈriˌsɔrs/ tài nguyên, validate /ˈvæləˌdeɪt/ xác thực tính hợp lệ

**Grammar:** `whether + chủ ngữ + động từ` tạo một câu hỏi có hoặc không gián tiếp.

### EN: Does a router refresh clear the server cache?

**VI:** Router refresh có xóa cache server không?

**Answer:** No. It requests an updated response for the current route. The server can still read data from its own cache.

**Answer VI:** Không. Nó yêu cầu response cập nhật cho route hiện tại. Server vẫn có thể đọc từ cache của mình.

**Vocabulary:** refresh /rɪˈfrɛʃ/ làm mới, response /rɪˈspɑns/ phản hồi

**Grammar:** `still` đứng sau `can` để chỉ hành vi vẫn có thể xảy ra.

### EN: How do you start two independent data requests together?

**VI:** Bạn khởi động hai request dữ liệu độc lập cùng nhau thế nào?

**Answer:** I call both functions before I await either result. Then I can use `Promise.all` to get both results.

**Answer VI:** Tôi gọi cả hai hàm trước khi chờ một trong hai kết quả. Sau đó tôi có thể dùng `Promise.all` để lấy cả hai kết quả.

**Vocabulary:** independent /ˌɪndɪˈpɛndənt/ độc lập, result /rɪˈzʌlt/ kết quả

**Grammar:** `both + danh từ số nhiều` chỉ cả hai đối tượng.

### EN: When would you use a Route Handler for data?

**VI:** Khi nào bạn dùng Route Handler cho dữ liệu?

**Answer:** I would use a Route Handler when an external client needs an HTTP API. The handler receives requests at a URL and returns a status code, with a body when needed.

**Answer VI:** Tôi sẽ dùng Route Handler khi client bên ngoài cần API HTTP. Handler nhận request tại một URL và trả mã trạng thái, kèm body khi cần.

**Vocabulary:** external /ɪkˈstɝnəl/ bên ngoài, status /ˈsteɪtəs/ trạng thái

**Grammar:** `when + mệnh đề` mô tả điều kiện áp dụng lựa chọn.

## quick-review

### Key concepts

- Page đọc path và query. Layout chia sẻ phần bao. Route Handler phục vụ hợp đồng HTTP riêng.
- Server Component giữ phần đọc và tính toán server. Client Component có thể xuất hiện trong HTML đầu và nhận trách nhiệm tương tác sau hydration.

### Mechanisms

- Next.js 15 chuyển `params` và `searchParams` sang Promise. Next.js 16 bỏ truy cập đồng bộ.
- Hydration so lần render client đầu với DOM từ HTML ban đầu. Browser có thể đã sửa nesting trước khi React bắt đầu.
- `fetch` server đủ điều kiện được cache mặc định trong Next.js 14. Next.js 15 đổi mặc định. Next.js 16 có thêm tùy chọn Cache Components và `'use cache'`.

### Common mistakes

- Dùng giá trị browser trong render đầu và nghĩ guard `typeof window` đã đủ để hydrate.
- Refresh router rồi giả định mọi tầng cache phía server cùng hết hiệu lực.
- Chỉ kiểm tra quyền ở Page mà bỏ qua quyền ở Server Action lúc ghi.

### Production solutions

- Giữ snapshot đầu đồng nhất rồi đồng bộ state chỉ browser có trong effect.
- Sau mutation, chọn phạm vi tag hoặc path và mức độ mới theo hợp đồng hiển thị.
- Gắn trace vào lượt render và lượt gọi origin, thử lại với production local.

### Interview keywords

- Async Request APIs, shared layout, `useSearchParams`, hydration mismatch, request memoization, `cacheTag`, read-your-own-writes, authorization.

### Câu hỏi đào sâu

- Nếu refresh làm phát sinh request RSC mới mà origin không có log, kiểm tra cấu hình nào để tìm cache đã phục vụ giá trị?
- Nếu hai widget đều cần dữ liệu sản phẩm và chỉ một widget yêu cầu quyền xem giá, DTO và phép kiểm tra quyền nên nằm ở đâu?
