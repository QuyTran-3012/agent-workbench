Khi màn hình đầu tải quá nhiều JavaScript, phần nào nên bỏ khỏi bundle, phần nào nên hoãn và phần nào nên giữ trong cache? Bài này đi từ module graph lúc build đến request thật trên browser, rồi tới chính sách cache khi deploy. Bạn sẽ có cách kiểm xem một thay đổi giảm byte, giảm CPU hay chỉ chuyển chi phí sang lần bấm đầu tiên.

## objectives

- Phân biệt được code splitting, lazy loading, tree shaking và minification trên một module graph.
- Chỉ ra vì sao bundler giữ dependency hoặc làm rơi CSS khi gặp cấu hình sideEffects sai.
- Chọn được `preload`, `modulepreload` hoặc `prefetch` theo thời điểm tài nguyên được dùng.
- Giải thích được freshness, validation, cache key, `Age` và điều kiện trả `304`.
- Đọc được build stats, Network và Coverage để kiểm ngân sách tải đầu lẫn chi phí mở tính năng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| bundle | /ˈbʌndəl/ | gói mã | Tài sản đầu ra gom các module hoặc mã runtime |
| chunk | /tʃʌŋk/ | phần mã tách | Nhóm module đầu ra mà runtime có thể tải theo dependency |
| lazy loading | /ˈleɪzi ˈloʊdɪŋ/ | nạp khi cần | Hoãn thời điểm yêu cầu hoặc khởi tạo phần chưa cần |
| tree shaking | /ˈtri ˌʃeɪkɪŋ/ | loại mã không dùng | Phân tích graph để bỏ export và module có thể bỏ an toàn |
| side effect | /ˈsaɪd ɪˌfɛkt/ | tác dụng phụ | Hành vi xảy ra khi đánh giá module, ví dụ nạp CSS hoặc đăng ký handler |
| minification | /ˌmɪnɪfɪˈkeɪʃən/ | rút gọn mã | Giảm mã đầu ra bằng biến đổi và xóa phần thừa trong điều kiện hợp lệ |
| preload | /ˈpriˌloʊd/ | tải trước tài nguyên cần sớm | Khởi fetch sớm tài nguyên đã biết của trang hiện tại |
| prefetch | /ˈpriˌfɛtʃ/ | tải dự đoán | Gợi ý tải tài nguyên có khả năng dùng sau |
| freshness | /ˈfrɛʃnəs/ | độ tươi cache | Thời hạn response có thể được dùng theo quy tắc freshness |
| revalidation | /riˌvæləˈdeɪʃən/ | tái xác thực | Hỏi server xem representation lưu trong cache còn dùng được không |
| content hash | /ˈkɑntɛnt hæʃ/ | mã băm nội dung | Thành phần tên file đổi khi nội dung build tương ứng đổi |

## fundamentals

### WHAT: Ba thao tác tác động ở ba thời điểm

Code splitting chia mã đầu ra thành nhiều chunk, ví dụ một phần chung và một phần cho tính năng xuất báo cáo. Lazy loading dời thời điểm yêu cầu phần đó tới lúc cần. Có thể tách chunk mà vẫn tải nó ngay khi khởi động. Tree shaking bỏ phần mã bundler xác định không cần giữ. Trong webpack, để tree shaking hiệu quả cần giữ cú pháp ESM cho phân tích `import` và `export`, có cấu hình hoặc metadata `sideEffects` đúng để bỏ an toàn cả module/subtree, và chạy tối ưu production. Phân tích export chưa dùng vẫn có thể hoạt động khi thiếu khai báo `sideEffects`. Không nên gắn `false` bừa: câu đó cho phép bỏ module chỉ được import vì hiệu ứng khi đánh giá. [webpack, Tree Shaking](https://webpack.js.org/guides/tree-shaking/), [webpack, Code Splitting](https://webpack.js.org/guides/code-splitting/)

### WHY: Byte đầu vào và CPU có quan hệ nhưng cần đo riêng

Mỗi byte có chi phí truyền, còn JavaScript sau giải nén phải đi qua parse, compile và evaluation khi được dùng. Gzip hoặc Brotli giảm byte qua mạng. Xóa một dependency không dùng có thể giảm cả byte và CPU. Vì vậy, so transferred size trong Network với kích thước decoded và thời gian thực thi trong Performance. Coverage cho biết byte được chạy trong phiên đo hiện tại. Mở thêm các luồng chính trước khi kết luận phần đang đỏ có thể xóa. Nếu cần quy độ trễ về TBT hoặc tương tác thật, xem bài 7.2.

### HOW: Chọn lịch tải và hợp đồng cache

Một `import("./reports.js")` với đường dẫn tĩnh cho bundler thấy ranh giới bất đồng bộ. Giữ lời gọi ở đường dẫn sử dụng nếu muốn hoãn request. `preload` dùng cho tài nguyên quan trọng sắp dùng trong trang đang tải. Gắn `as` phù hợp và khớp URL, destination, mode và credentials với consumer, đặc biệt `crossorigin` cho font. Với ES module, `modulepreload` có thể fetch, parse và compile để chuẩn bị module map, chưa đánh giá module. `prefetch` là gợi ý ít gấp hơn cho nhu cầu tương lai, browser có thể bỏ qua hoặc dời tùy điều kiện. [HTML Standard, preload](https://html.spec.whatwg.org/multipage/links.html#link-type-preload), [HTML Standard, modulepreload](https://html.spec.whatwg.org/multipage/links.html#link-type-modulepreload), [HTML Standard, prefetch](https://html.spec.whatwg.org/multipage/links.html#link-type-prefetch)

### Khi nào dùng, khi nào không

- Tách theo route hoặc tính năng lớn ít dùng. Đo thời gian mở tính năng lần đầu sau khi tách. Nếu thường dùng ngay, cân nhắc tải sớm sau tín hiệu đủ mạnh như focus hay mở menu cha.
- Dùng tên chứa content hash cho tài sản build có thể duy trì nhiều phiên bản. Giữ HTML hoặc manifest đổi thường xuyên có chính sách tái kiểm tra phù hợp.
- Tách thời hạn của browser cache khỏi shared cache khi cần thông qua `s-maxage`. Với dữ liệu cá nhân, quyết định rõ response được giữ trong private cache hay dùng `no-store`.

### Hiểu lầm thường gặp

- Một barrel có ESM vẫn có thể tree shake. Module có side effect, CJS sau bước transpile hoặc dynamic access có thể làm bundler giữ thêm mã.
- `no-cache` cho phép lưu rồi tái xác thực trước khi dùng lại. `no-store` yêu cầu cache không lưu response đó. Cơ chế cache của Next.js theo framework xem bài 2.7.

## internals

| Bước | Cơ chế | Điều cần soi |
|---|---|---|
| 1. Build graph | Bundler phân giải static import và các dynamic import có thể phân tích | File ở entry nào, import nào kéo phụ thuộc qua ranh giới |
| 2. Tối ưu | Phân tích export đã dùng, tác dụng phụ, chia chunk, minify | CJS, side-effect import và dependency bị lặp giữa chunk |
| 3. Sinh asset | Runtime/manifest ánh xạ chunk sang file có thể có hash | Build cũ còn trỏ tới URL nào sau lần deploy mới |
| 4. Tìm cache | Cache xét request method, URI và các request header được chọn qua `Vary` | `Vary: Accept-Language` giúp phân biệt các representation ngôn ngữ |
| 5. Kiểm freshness | Cache so tuổi hiện tại với freshness lifetime | `Age` phản ánh tuổi do cache tính, gồm cả thời gian đã lưu ở cache trước và độ trễ theo quy tắc RFC |
| 6. Validate hoặc lấy mới | Cache có validator như ETag gửi request điều kiện, hoặc tải response mới | Với GET hoặc HEAD có `If-None-Match` khớp, server trả `304` không body nếu request lẽ ra trả `200`. Khi GET cần lấy bản đã đổi, response thường là `200` với body mới |

| Response directive | Tác dụng |
|---|---|
| `max-age=60` | Đặt freshness lifetime là 60 giây. Bản cache còn fresh khi tuổi hiện tại nhỏ hơn 60 giây |
| `s-maxage=300` | Với shared cache, đặt lifetime riêng và ưu tiên hơn `max-age` hoặc `Expires`. Khi stale, shared cache phải validate trước khi reuse theo ngữ nghĩa shared-cache revalidation |
| `no-cache` | Response có thể lưu, nhưng không được dùng lại nếu chưa validate thành công |
| `no-store` | Cache không được lưu request/response tương ứng hoặc dùng response đó để thỏa mãn request khác |
| `private` / `public` | `private` chặn shared cache lưu toàn bộ response. `public` cho phép lưu rõ ràng ở nơi vốn bị cấm lưu theo quy tắc mặc định, vẫn chịu các directive khác |
| `must-revalidate` | Khi response stale, phải validate thành công trước khi reuse. Cache mất kết nối không được tự ý trả bản stale |
| `immutable` | Trong freshness lifetime, tài nguyên không đổi. Client có thể bỏ bước gửi request điều kiện với bản còn fresh, kể cả reload thông thường theo khuyến nghị RFC |

`If-None-Match` so với ETag hiện hành. `If-Modified-Since` dùng mốc sửa đổi nếu phù hợp, và `If-None-Match` có ưu tiên khi cả hai cùng có. `Vary` chọn header request để so biến thể. Ví dụ tài nguyên thay đổi theo nén có thể dùng `Vary: Accept-Encoding`. `stale-while-revalidate` có thể cho phép trả bản stale trong khoảng cấu hình và tái xác thực nền, phù hợp dữ liệu chấp nhận cũ tạm thời khi các directive phối hợp cho phép. [RFC 9111, HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111.html), [RFC 9110, If-None-Match](https://www.rfc-editor.org/rfc/rfc9110.html#name-if-none-match), [RFC 8246, HTTP Immutable Responses](https://www.rfc-editor.org/rfc/rfc8246.html), [RFC 5861](https://www.rfc-editor.org/rfc/rfc5861.html)

### Mô hình đơn giản hóa và implementation thực tế

ECMAScript quy định cách liên kết và đánh giá module, còn việc phân giải đường dẫn hoặc tên module và nạp file do host như browser hay Node.js xử lý. Cách nhóm chunk, minify, suy export chưa dùng và đọc `sideEffects` là quyết định của toolchain. HTTP quy định hành vi cache được phép, nhưng CDN có thể có cấu hình cache key và purge riêng. Trong Network, `memory cache`, `disk cache`, `304` và response do service worker phục vụ là các dấu hiệu khác nhau. Xem header và status để phân biệt. Tải lại mạnh hoặc bật Disable cache làm thay đổi điều kiện thí nghiệm. [ECMAScript, Scripts and Modules](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html), [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html)

## workflow

```flow
title: Kiểm chi phí của tính năng vừa được tách chunk
Build production | Xem module graph và tìm kích thước chunk ban đầu của route.
Mở trang cache lạnh | Dùng Network kiểm tài nguyên nào được yêu cầu trước lần bấm.
Mở tính năng | Xác nhận request đầu tiên cho chunk và xem thời gian tới lúc dùng được.
Thử cache ấm | Bật cache và kiểm lại status, Age, cache key hoặc validator.
Thử qua deploy | Giữ tab cũ rồi kiểm chunk mà runtime phiên bản cũ cần còn tải được.
```

Đọc từng bước theo một build và lưu số nền trước khi đổi cấu hình. Dùng stats của bundler tìm module nào kéo vào entry, Coverage giúp đặt giả thuyết về mã chưa dùng, còn Performance cho biết việc parse hoặc chạy mã thực tế. Khi số request tăng sau split, xem waterfall để tìm chuỗi import lồng nhau trước khi thêm hint tải sớm.

## code

### Ví dụ 1: Dynamic import bắt đầu lúc feature được mở

Chạy ESM trên Node. Dùng data URL để fixture nằm trong một block. Đây là ví dụ thời điểm import và evaluate, còn việc phát sinh chunk cần bundler.

```js run
const source = 'console.log("report evaluated"); export const rows = 12;';
const reportModule = "data:text/javascript," + encodeURIComponent(source);

async function openReport() {
  const report = await import(reportModule);
  console.log("rows:", report.rows);
}

console.log("shell ready");
await openReport();
await openReport();
```
```output
shell ready
report evaluated
rows: 12
rows: 12
```

Entry có thể làm việc trước khi gọi import. Lần đầu nạp và đánh giá module. Lần sau dùng module đã được đánh giá với cùng URL trong cùng môi trường chạy.

**Lỗi thường gặp** Đưa lời gọi `import()` lên cấp module rồi kỳ vọng mạng đợi tới lúc bấm.

**Ứng dụng production** Dùng đường dẫn import tĩnh cho bundler và ghi trace một lần tải lạnh để thấy request có đúng sau tín hiệu mở feature.

### Ví dụ 2: Chỉ dẫn tải sớm cho trang hiện tại và trang sau

Giả sử build có sẵn `entry.js` là ES module và hai file woff2 đúng các URL bên dưới. Lưu HTML cạnh module và phục vụ qua HTTP. Trang hiện tại dùng font heading. Font thứ hai dành cho một trang tài liệu có thể mở sau.

```html
<!doctype html>
<meta charset="utf-8">
<link rel="preload" href="/heading.woff2" as="font" type="font/woff2" crossorigin>
<link rel="modulepreload" href="/entry.js">
<link rel="prefetch" href="/docs-font.woff2">
<style>
  @font-face {
    font-family: Heading;
    src: url("/heading.woff2") format("woff2");
    font-display: swap;
  }
  h1 { font-family: Heading, sans-serif; }
</style>
<h1>Báo cáo</h1>
<script type="module" src="/entry.js"></script>
```

Network có thể cho thấy font trang hiện tại và module được yêu cầu sớm; font tài liệu xuất hiện nếu browser thực hiện prefetch. Stylesheet tiêu thụ font bằng đúng URL và chế độ CORS của preload. Thẻ script thực hiện việc đánh giá module khi đến lượt.

**Lỗi thường gặp** Đưa mọi chunk vào preload rồi tạo cạnh tranh với ảnh LCP hoặc CSS thật sự cần sớm.

**Ứng dụng production** Xem priority, initiator và thời gian ảnh hoặc font quan trọng kết thúc trước và sau khi thêm hint.

### Ví dụ 3: Validate HTML, dùng freshness dài cho asset có hash

Giả sử một server dùng chung URL `/` cho HTML và đường dẫn mới mỗi lần nội dung asset đổi. Các đoạn HTTP sau lược phần header không liên quan. Response `200` có body tương ứng.

```http
HTTP/1.1 200 OK
Cache-Control: no-cache
ETag: "page-v2"
Content-Type: text/html; charset=utf-8
```

```http
GET / HTTP/1.1
Host: example.test
If-None-Match: "page-v2"
```

```http
HTTP/1.1 304 Not Modified
Cache-Control: no-cache
ETag: "page-v2"
```

```http
HTTP/1.1 200 OK
Cache-Control: public, max-age=31536000, immutable
Content-Type: text/javascript
```

Ba block đầu là lần cache lưu HTML, request điều kiện và xác nhận tiếp tục dùng body đã lưu. Block cuối là response cho asset như `/app.a81d7.js`. HTML có thể đổi sang URL mới mà asset cũ vẫn có hợp đồng bất biến.

**Lỗi thường gặp** Gắn TTL một năm và `immutable` cho cả đường dẫn HTML cố định hoặc asset sẽ bị ghi đè cùng URL.

**Ứng dụng production** Cấu hình TTL theo loại tài sản và thử tải qua hai phiên bản. Kiểm tab cũ vẫn tải được chunk của phiên bản trước.

## comparison

| Kỹ thuật | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Tách theo route hoặc tính năng | Giảm mã khởi động, định vị nhóm phụ thuộc dễ | Có thể thêm request và độ trễ mở lần đầu | Luồng xuất báo cáo hoặc trình chỉnh sửa ít mở |
| Tách vendor dùng chung | Có thể dùng lại asset ổn định qua route và deploy | Chunk dùng chung quá lớn có thể kéo mã chưa cần vào route nhẹ | Nhiều entry thực sự dùng cùng dependency |
| Tree shaking + minification | Giảm lượng mã đầu ra thực tế | Phụ thuộc cấu trúc ESM, khả năng phân tích và metadata side effect | Package tiện ích có nhiều export độc lập |
| Preload / prefetch | Có thể che thời gian tải của tài nguyên dùng sớm hoặc ở lượt sau | Sai hint gây tải dư, cạnh tranh băng thông hoặc lệch request | Font đầu trang hoặc tính năng kế có xác suất mở cao |
| Freshness dài cho asset có hash | Nhiều lượt dùng lại không cần round trip | Deploy phải giữ khả năng phục vụ URL cũ trong thời gian hỗ trợ | Tài sản build tĩnh được đặt tên theo nội dung |

## questions

### Q: Code splitting là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: code-splitting | project: -

**Ngắn:** Code splitting là chia mã build ra thành nhiều chunk. Ví dụ trang đầu chỉ cần shell, còn tính năng xuất báo cáo nằm ở chunk có thể tải sau.

**Sâu:** Bundler có thể tạo chunk theo dynamic import, nhiều entry hoặc cấu hình shared chunks. Chunk phụ vẫn có thể được tải ngay nếu entry cần nó. **Bẫy follow-up.** Tăng số chunk quá mức có thể thêm request và waterfall; mở Network để kiểm thời điểm từng chunk.

### Q: Lazy loading là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: code-splitting | project: -

**Ngắn:** Lazy loading là dời việc nạp tới khi người dùng hoặc màn hình cần tới phần đó. Nếu cần hoãn tải, tôi sẽ đặt lời gọi trong luồng mở tính năng và chuẩn bị trạng thái chờ, lỗi.

**Sâu:** `import()` trả Promise. Code ở cấp module có thể gọi nó ngay khi trang khởi động nên chunk vẫn tải sớm. Giữ lời gọi ở event hoặc điều kiện cần dùng. **Bẫy follow-up.** Một người có thể bấm nhiều lần trong lúc tải; phần điều khiển UI vẫn cần chủ động tránh nhiều thao tác trùng nhau.

### Q: Tree shaking là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: code-splitting | project: -

**Ngắn:** Bundler phân tích import và export để bỏ mã không dùng mà vẫn giữ hành vi. Tôi kiểm toolchain còn ESM và khai báo side effects đúng, rồi mở output production để thấy phần nào đã bỏ.

**Sâu:** Trong webpack, `usedExports` đánh dấu export đang dùng để tối ưu tiếp. `sideEffects` cho phép bỏ cả module khi phù hợp. Nếu transpiler hạ toàn bộ ESM thành CommonJS trước bundling, mất nhiều thông tin phân tích tĩnh. **Bẫy follow-up.** `import "./theme.css"` có tác dụng phụ dù không lấy export nào.

### Q: Preload khác prefetch thế nào?
> type: fundamental | difficulty: middle | priority: P1 | skills: code-splitting, lighthouse | project: -

**Ngắn:** Preload dành cho tài nguyên trang hiện tại cần sớm. Prefetch gợi ý một tài nguyên có thể cần ở lần dùng sau và browser được chọn tải lúc thuận tiện.

**Sâu:** Preload chỉ chuẩn bị fetch, consumer vẫn phải sử dụng tài nguyên theo đúng URL và thuộc tính request. Với ESM, dùng `modulepreload` khi muốn chuẩn bị module map. **Bẫy follow-up.** Hint prefetch không cam kết tài nguyên còn dùng được ở lượt sau, vì còn tùy phân vùng cache, response và browser.

### Q: Cache-Control no-cache khác no-store thế nào?
> type: fundamental | difficulty: middle | priority: P1 | skills: code-splitting | project: -

**Ngắn:** No-cache có thể lưu response rồi hỏi lại server trước khi dùng. No-store yêu cầu cache không lưu response đó. Với HTML luôn cần kiểm có bản mới, tôi có thể dùng no-cache và ETag.

**Sâu:** Khi tái xác thực GET bằng ETag còn khớp, server trả `304`, client dùng lại body đang có và vẫn mất một round trip. **Bẫy follow-up.** Thêm no-store vào response mới không thay thế thao tác purge một bản cũ mà cache vẫn đang xem là fresh.

### Q: Webpack chỉ dùng một hàm nhưng vẫn kéo cả thư viện, bạn xem gì?
> type: practical | difficulty: middle | priority: P1 | skills: code-splitting, lighthouse | project: -

**Ngắn:** Tôi mở build stats để xem file entry nào được resolve và nguyên nhân module được giữ. Tôi kiểm package đã đưa vào ESM hay CJS, rồi xem chỗ import có truy cập export theo tên tĩnh hay không.

**Sâu:** Nếu có nhiều entry package, so browser entry bundler thực sự chọn. Tìm top-level side effects hoặc dependency bị entry khác giữ. **Bẫy follow-up.** Đổi từ named import sang đường dẫn con chỉ hợp lệ nếu package public export đường dẫn đó và build vẫn đúng hành vi.

### Q: Vì sao tab cũ mở báo cáo lỗi ngay sau deploy?
> type: production | difficulty: senior | priority: P1 | skills: code-splitting | project: -

**Ngắn:** Tôi xem URL chunk bị lỗi có thuộc build cũ không. Tab đang mở vẫn giữ runtime cũ, nên khi mở báo cáo nó yêu cầu file hash cũ. Nếu deploy đã xóa file ấy thì request có thể trả 404.

**Sâu:** Phục vụ asset cũ đủ lâu hoặc triển khai theo phiên bản có thể cùng tồn tại. Với UI lỗi tải chunk, cho người dùng cập nhật trang có chủ đích và giữ công việc chưa lưu. **Bẫy follow-up.** Chỉ retry cùng URL sẽ không giúp khi asset đã biến mất.

### Q: CDN trả bản fresh trong khi browser lại tái xác thực sớm hơn, vì sao?
> type: mechanism | difficulty: middle | priority: P1 | skills: code-splitting | project: -

**Ngắn:** Tôi sẽ kiểm `s-maxage` và `max-age`. Shared cache có thể dùng lifetime riêng, còn browser dùng quy tắc private cache. Cũng cần nhìn `Age` vì response có thể đã nằm ở cache trước đó.

**Sâu:** Với `max-age=30, s-maxage=120`, một response đã có tuổi 45 giây có thể stale ở browser và vẫn fresh theo lifetime của CDN. Hành vi request cụ thể còn phụ thuộc request directive và validator. **Bẫy follow-up.** Bộ đếm tuổi không tự quay về 0 chỉ vì browser nhận response từ CDN.

### Q: Tách chunk làm trang đầu nhẹ nhưng lần bấm đầu chậm, xử lý sao?
> type: production | difficulty: middle | priority: P1 | skills: code-splitting, lighthouse | project: -

**Ngắn:** Tôi đo thời gian từ lúc bấm tới khi feature dùng được, rồi xem waterfall, parse và khởi tạo. Nếu tính năng gần như luôn được dùng, tôi thử tải từ sớm hơn ở một tín hiệu hợp lý và đo lại cả trang đầu.

**Sâu:** Có thể phân biệt chunk UI vỏ với dependency nặng của bước sâu hơn, hoặc bắt đầu một import khi người dùng focus nút mở. **Bẫy follow-up.** Hover không có trên mọi thiết bị và có thể kích hoạt tải thừa. Giữ click làm đường tải chính nếu hint không chạy.

### Q: Header Vary có giúp sửa cache dùng nhầm ngôn ngữ không?
> type: follow-up | difficulty: middle | priority: P1 | skills: code-splitting | project: -

**Ngắn:** Có, nếu response cùng URL thực sự được chọn theo `Accept-Language` và các cache tôn trọng `Vary`. Tôi cũng kiểm cấu hình CDN để chắc cách chọn biến thể khớp origin.

**Sâu:** Cache so header đã dùng cho response lưu với request mới. Nếu toàn bộ ngôn ngữ nằm trên URL riêng, URI tự phân biệt các bản. **Bẫy follow-up.** Dùng header nhiều giá trị làm variant có thể giảm tỉ lệ hit. URL locale hoặc chuẩn hóa ở một lớp có hợp đồng rõ giúp giới hạn số biến thể.

## cases

### Case: Chunk xuất CSV tải từ lúc mở trang dù chưa bấm nút
> group: performance | tech: code-splitting, lighthouse | priority: P1 | project: -

#### Scenario
Case minh họa: Một trang có nút xuất CSV. Nhóm đã dùng dynamic import nhưng vẫn thấy request chunk trong lượt tải đầu.

#### Symptom
Network có request module xuất CSV trước khi người dùng bấm. Lần bấm đầu thường lấy module đã tải.

#### Root Cause
Lời gọi `import()` chạy ngay ở đầu entry và lưu Promise. Việc `await` trong handler chỉ quyết định lúc lấy kết quả Promise.

#### Reproduction
Lưu mỗi entry sau thành `main.js` riêng khi thử. Tạo `csv.js` cạnh nó với `export const toCsv = rows => rows.join("\n");`. Tạo HTML có `<button id="export">Xuất</button>` rồi `<script type="module" src="./main.js"></script>`. Chạy `python -m http.server 8000` trong thư mục thử. Mở qua localhost, record cả trước và sau khi bấm. Kết quả console vẫn là hai dòng A, B. Thử source modules để thấy lịch request hoặc build production bằng webpack để thấy lịch request chunk.

#### Debugging
Mở request `csv.js` hoặc chunk tương ứng, xem Initiator và mốc request so với mốc bấm trong trace.

#### Tools
Network với cache lạnh, Performance và build stats nếu có bundler.

#### Solution
Dời biểu thức gọi import vào `try` trong handler để lỗi tải được bắt ngay trong luồng bấm. Bản trước có thể báo Promise rejection chưa xử lý nếu import thất bại trước khi người dùng bấm. Phép dựng CSV giữ nguyên.

#### Code Before
```js
const csv = import("./csv.js");
document.querySelector("#export").onclick = async () => {
  try {
    const { toCsv } = await csv;
    console.log(toCsv(["A", "B"]));
  } catch (error) {
    console.error("Không nạp được tính năng xuất", error);
  }
};
```

#### Code After
```js
document.querySelector("#export").onclick = async () => {
  try {
    const { toCsv } = await import("./csv.js");
    console.log(toCsv(["A", "B"]));
  } catch (error) {
    console.error("Không nạp được tính năng xuất", error);
  }
};
```

#### Trade-off
Lượt tải đầu nhẹ hơn nếu người dùng không xuất CSV. Lần bấm đầu chờ chunk. Khi feature nặng, UI cần hiện trạng thái chờ và kiểm thời gian lần mở đầu.

#### Prevention
Kiểm cả waterfall trước click và luồng mở feature với cache lạnh. Thử đường lỗi tải chunk để chắc người dùng thấy thông báo.

#### Interview Answer
Tôi sẽ mở Initiator để xem ai bắt đầu request. Dynamic import ở đầu file vẫn chạy ngay. Tôi đưa lời gọi về lúc bấm và đo cả tải đầu lẫn lần bấm đầu.

### Case: Bản production mất viền vì package khai báo CSS là module thuần
> group: reliability | tech: code-splitting | priority: P1 | project: -

#### Scenario
Case minh họa: Một workspace dùng webpack 5 thêm `sideEffects: false` vào package để bỏ mã không dùng. Entry import CSS chỉ để áp style.

#### Symptom
Build production chạy được nhưng card mất viền. File CSS tồn tại và dự định áp cho cả màn hình.

#### Root Cause
Webpack được báo mọi module trong package đều không có hiệu ứng khi đánh giá. CSS import không cung cấp export được dùng nên có thể bị bỏ.

#### Reproduction
Tạo project thử với `npm install --save-dev webpack@5 webpack-cli css-loader style-loader`. Giữ trường `sideEffects` như mẫu tương ứng trong `package.json`. Đặt `import "./theme.css";` trong `index.js`, và `.card { border: 3px solid red; }` trong `theme.css`. Tạo `webpack.config.cjs` bên dưới. Chạy `npx webpack`, mở HTML có `<div class="card">Thử</div><script src="./dist/main.js"></script>`. Chạy lại cùng lệnh sau khi đổi metadata.

#### Debugging
So style thật ở Elements và output production. Tìm selector `.card` trong bundle hoặc dùng stats để xem module CSS có được kéo vào entry không.

#### Tools
webpack 5 production, DevTools Elements và output build.

#### Solution
Đánh dấu file CSS có side effect. Các module còn lại của fixture có thể giữ hợp đồng thuần. Cấu hình build dùng chung như sau.

```js
module.exports = {
  mode: "production",
  entry: "./index.js",
  module: {
    rules: [{ test: /\.css$/, use: ["style-loader", "css-loader"] }],
  },
};
```

#### Code Before
```json
{
  "sideEffects": false
}
```

#### Code After
```json
{
  "sideEffects": ["**/*.css"]
}
```

#### Trade-off
Giữ các CSS module được dùng vì side effect. Nếu package còn polyfill, đăng ký custom element hoặc mã khởi tạo toàn cục, liệt kê cả module đó. Ngược lại, đánh dấu mọi file có side effect có thể làm mất cơ hội bỏ cả module.

#### Prevention
Chạy test smoke trên build production với một component có style. Review metadata cùng các import chỉ để chạy effect.

#### Interview Answer
Tôi sẽ kiểm CSS có trong output production hay đã bị lược bỏ. Ở đây package nói mọi module đều thuần, nhưng CSS được nạp chính vì tác dụng phụ. Tôi khai báo đúng CSS rồi build lại cùng fixture.

### Case: Font tải hai lần dù cùng đường dẫn
> group: performance | tech: lighthouse, code-splitting | priority: P1 | project: -

#### Scenario
Case minh họa: Một landing page thêm preload cho font đầu trang và dùng đúng URL đó trong @font-face.

#### Symptom
Browser có thể tải font hai lần, hoặc báo preload không được dùng trong lúc tài nguyên font vẫn được yêu cầu.

#### Root Cause
Preload thiếu `crossorigin` nên chế độ request không khớp fetch font từ CSS. Cùng URL vẫn chưa đủ để tiêu thụ entry preload.

#### Reproduction
Đặt file woff2 hợp lệ tên `heading.woff2` cạnh HTML, phục vụ qua localhost bằng `python -m http.server 8000`. Mở bằng Chrome với cache lạnh, lọc Network theo tên file và xem Console. Thử lại cùng cấu hình sau khi thêm thuộc tính.

#### Debugging
Kiểm URL, initiator và thông báo credentials mode mismatch. Cùng origin vẫn cần khớp mode cho font preload.

#### Tools
DevTools Network, Console và Rendered Fonts để kiểm đúng font được dùng.

#### Solution
Dùng `crossorigin` trên preload để khớp anonymous CORS của request font trong fixture.

#### Code Before
```html
<!doctype html>
<meta charset="utf-8">
<link rel="preload" as="font" href="./heading.woff2" type="font/woff2">
<style>
  @font-face { font-family: Heading; src: url("./heading.woff2") format("woff2"); }
  h1 { font-family: Heading, sans-serif; }
</style>
<h1>Revenue report</h1>
```

#### Code After
```html
<!doctype html>
<meta charset="utf-8">
<link rel="preload" as="font" href="./heading.woff2" type="font/woff2" crossorigin>
<style>
  @font-face { font-family: Heading; src: url("./heading.woff2") format("woff2"); }
  h1 { font-family: Heading, sans-serif; }
</style>
<h1>Revenue report</h1>
```

#### Trade-off
Preload giúp font được phát hiện sớm nhưng dùng băng thông ở đầu trang. Chỉ giữ nếu đo thấy lợi ích. Font ở origin khác còn cần response CORS phù hợp.

#### Prevention
Thử cache lạnh, kiểm font thực tế đã render và xác nhận cảnh báo preload biến mất với build production.

#### Interview Answer
Tôi sẽ nhìn initiator ở hai request và kiểm kiểu credentials. Ở đây URL đúng nhưng preload không cùng mode với CSS font. Thêm crossorigin rồi tải lạnh lại để kiểm.

### Case: Tệp cấu hình URL cố định vẫn trả cờ của lần triển khai trước
> group: deployment | tech: code-splitting, lighthouse | priority: P1 | project: -

#### Scenario
Case minh họa: Shell lấy cờ công khai từ `/flags.json` ở mỗi lần mở màn hình. Server thay nội dung file tại cùng URL khi bật tính năng.

#### Symptom
Cùng thời điểm, lần mở sau trên cache ấm vẫn thấy cờ cũ. Một profile sạch thấy cờ mới.

#### Root Cause
`max-age=3600` làm response cũ còn fresh. Browser có quyền dùng lại nó mà không gọi server. Sự cố tái hiện ngay cả khi server đã đổi ETag.

#### Reproduction
Lưu mỗi block thành `flags.mjs` và chạy riêng. Mở `http://127.0.0.1:8123/` với Disable cache tắt. Bấm «Đọc», đợi log `{ enabled: false }`, bấm «Bật», đợi log «đã bật» rồi bấm «Đọc» lần nữa. Bản trước có thể giữ `false` ở lần đọc cuối do cache còn fresh. Bản sau xác thực lại rồi hiện `true`. Đọc thêm một lần khi cờ chưa đổi để kiểm `304`. Dùng profile sạch hoặc xóa site data giữa hai bản để bỏ response TTL cũ.

#### Debugging
So response của request đầu và sau khi server đổi cờ. Xem Network có bắn request điều kiện không và ETag nào đã được gửi.

#### Tools
Node.js, browser DevTools Network và Console. Server demo chỉ bind loopback.

#### Solution
Đặt `no-cache` và giữ ETag cho tài nguyên thay đổi cùng URL. Các nút dùng fetch mặc định để quan sát browser cache.

#### Code Before
```js
import { createServer } from "node:http";

let enabled = false;
createServer((req, res) => {
  if (req.url === "/enable" && req.method === "POST") {
    enabled = true;
    res.writeHead(204, { "Cache-Control": "no-store" }).end();
  } else if (req.url === "/flags.json") {
    const tag = enabled ? '"on"' : '"off"';
    const headers = { "Cache-Control": "public, max-age=3600", ETag: tag };
    if (req.headers["if-none-match"] === tag) {
      res.writeHead(304, headers).end();
    } else {
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ enabled }));
    }
  } else {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(
      '<button onclick="fetch(\'/flags.json\').then(r=>r.json()).then(console.log)">Đọc</button>' +
      '<button onclick="fetch(\'/enable\',{method:\'POST\'}).then(()=>console.log(\'đã bật\'))">Bật</button>',
    );
  }
}).listen(8123, "127.0.0.1");
```

#### Code After
```js
import { createServer } from "node:http";

let enabled = false;
createServer((req, res) => {
  if (req.url === "/enable" && req.method === "POST") {
    enabled = true;
    res.writeHead(204, { "Cache-Control": "no-store" }).end();
  } else if (req.url === "/flags.json") {
    const tag = enabled ? '"on"' : '"off"';
    const headers = { "Cache-Control": "no-cache", ETag: tag };
    if (req.headers["if-none-match"] === tag) {
      res.writeHead(304, headers).end();
    } else {
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ enabled }));
    }
  } else {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(
      '<button onclick="fetch(\'/flags.json\').then(r=>r.json()).then(console.log)">Đọc</button>' +
      '<button onclick="fetch(\'/enable\',{method:\'POST\'}).then(()=>console.log(\'đã bật\'))">Bật</button>',
    );
  }
}).listen(8123, "127.0.0.1");
```

#### Trade-off
Mỗi lần dùng lại cần round trip. Conditional request có thể tiết kiệm body. Với bản cũ TTL dài đã tới client, chuyển sang URL mới giúp lần deploy sửa dùng cache key mới. Fixture chỉ so validator đơn do chính browser tạo, server thật cần xử lý cú pháp điều kiện đầy đủ.

#### Prevention
Thử cả client đã có response cũ và client sạch khi đổi policy. Duy trì bảng header theo loại tài nguyên và kiểm qua lớp CDN nếu có.

#### Interview Answer
Nếu profile sạch thấy cờ mới, tôi kiểm riêng lượt cache ấm. Ở đây URL giữ nguyên và bản cũ còn fresh nên chưa có request. Tôi cho tài nguyên validate bằng ETag và xử lý riêng bản cũ đã phát hành khi rollout.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Code Splitting | Technical Skills | - | Có trong danh sách kỹ năng. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về chunk theo route, thời điểm tải và xử lý khi deploy. |
| Lighthouse | Technical Skills | - | Có trong danh sách kỹ năng. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về so build trước sau và truy chi phí về Network, Coverage, Performance. |

## english

### EN: When would you split a feature into a separate chunk?

**VI:** Khi nào bạn tách một tính năng sang chunk riêng?

**Answer:** I would split a large feature that users rarely open. I would check the first load and the wait after the first click.

**Answer VI:** Tôi sẽ tách một tính năng lớn ít người mở. Tôi sẽ kiểm tra lần tải trang đầu và thời gian chờ sau lần bấm đầu tiên.

**Vocabulary:** split /splɪt/ tách, rarely /ˈrɛrli/ hiếm khi

**Grammar:** `That users rarely open` bổ nghĩa cho `feature`.

### EN: Why can a dynamic import still fetch a chunk at startup?

**VI:** Vì sao dynamic import vẫn có thể tải chunk ngay lúc khởi động?

**Answer:** The fetch can start as soon as the app calls `import()`. I would move the call into the action that needs the module.

**Answer VI:** Fetch có thể bắt đầu ngay khi app gọi `import()`. Tôi sẽ đưa lời gọi vào thao tác cần module đó.

**Vocabulary:** startup /ˈstɑrtˌʌp/ lúc khởi động, fetch /fɛtʃ/ lấy tài nguyên

**Grammar:** `As soon as` diễn tả hai việc nối nhau ngay khi sự kiện đầu xảy ra.

### EN: What should a bundler know about CSS imports?

**VI:** Bundler cần biết điều gì về các import CSS?

**Answer:** A CSS import can change the page style. The bundler needs to know this before it removes an unused module.

**Answer VI:** Import CSS có thể thay đổi kiểu của trang. Bundler cần biết điều đó trước khi bỏ module không có export được dùng.

**Vocabulary:** style /staɪl/ kiểu trình bày, unused /ʌnˈjuzd/ không được dùng

**Grammar:** `Can + động từ nguyên mẫu` nêu một khả năng.

### EN: Why would you preload a font and prefetch a later resource?

**VI:** Vì sao bạn preload font và prefetch tài nguyên dùng sau?

**Answer:** The current page needs the font soon. A later page may need the other resource, so I can let the browser fetch it when it has time.

**Answer VI:** Trang hiện tại cần font sớm. Trang sau có thể cần tài nguyên kia, nên tôi để browser tải nó khi thuận tiện.

**Vocabulary:** current /ˈkɝənt/ hiện tại, later /ˈleɪtɚ/ sau

**Grammar:** `May need` diễn tả nhu cầu có thể xảy ra.

### EN: What does a 304 response let the browser do?

**VI:** Response 304 cho phép browser làm gì?

**Answer:** It lets the browser use the body it already has. The browser still makes a request to check the saved response.

**Answer VI:** Nó cho browser dùng body đã giữ. Browser vẫn gửi request để kiểm tra response đó.

**Vocabulary:** body /ˈbɑdi/ thân phản hồi, saved /seɪvd/ đã lưu

**Grammar:** `Let + tân ngữ + động từ nguyên mẫu` diễn tả cho phép.

### EN: Why should a hashed asset keep its old URL after a deployment?

**VI:** Vì sao asset có hash cần giữ URL phiên bản cũ sau khi triển khai?

**Answer:** An open tab can still ask for an old chunk. I would keep that file available so the tab can load the feature.

**Answer VI:** Tab đang mở vẫn có thể yêu cầu chunk cũ. Tôi sẽ giữ file sẵn sàng để tab tải được tính năng.

**Vocabulary:** deployment /dɪˈplɔɪmənt/ lần triển khai, available /əˈveɪləbəl/ có sẵn

**Grammar:** `So + mệnh đề` diễn tả kết quả mong muốn.

## quick-review

### Key concepts

- Splitting tạo ranh giới chunk, lazy loading chọn lúc nạp, tree shaking bỏ phần giữ lại là không cần thiết và an toàn để bỏ.
- ESM tĩnh giúp bundler phân tích. Metadata side effect cần phản ánh CSS, polyfill và mã đăng ký chạy ở cấp module.

### Mechanisms

- Preload phục vụ tài nguyên cần sớm của trang hiện tại. Modulepreload chuẩn bị module ESM. Prefetch là gợi ý dự đoán nhu cầu sau.
- Cache xét freshness từ tuổi response và chính sách phù hợp cho private/shared cache. ETag hỗ trợ tái xác thực khi có request điều kiện.
- Đặt content hash vào URL asset để phiên bản mới có cache key mới. Runtime của tab cũ vẫn có thể giữ URL phiên bản cũ.

### Common mistakes

- Kỳ vọng `await` trong handler quyết định thời điểm import dù Promise đã được tạo ở startup.
- Coi Coverage trong một lượt đo là danh sách mã có thể xóa.
- Dùng TTL dài cho URL có thể bị ghi đè hoặc quên so request mode giữa preload và consumer.

### Production solutions

- Dùng build stats để tìm chủ sở hữu module. Kiểm waterfall trang đầu và lần mở feature với cache lạnh.
- Kiểm policy qua cả lượt đầu, lượt cache ấm và lượt qua deploy mới. Giữ phép thử tab cũ với chunk chưa nạp.
- Giữ nhu cầu giao diện và tính đúng của response khi tối ưu transferred size, CPU và khả năng tái sử dụng.

### Interview keywords

- Module graph, dynamic import, ESM, sideEffects, content hash, preload, prefetch, ETag, Age, Vary, conditional request.

### Câu hỏi đào sâu

- Nếu kích thước tải đầu giảm còn TBT đứng yên, bạn dùng trace tìm chi phí nào?
- Nếu CDN vẫn trả response cũ dù origin vừa đổi header, cache key và tuổi của bản đang giữ là gì?
