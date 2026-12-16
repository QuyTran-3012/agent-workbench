Smart Hub là ví dụ trong CV có cả UI Next.js lẫn API NestJS cho cùng một tính năng. Bài này luyện cách kể phần bạn phụ trách và bảo vệ một thiết kế tìm sản phẩm bằng ảnh khi được hỏi về tọa độ, chất lượng kết quả và chuyển search engine. Luồng tạo ảnh và màn hình đối chiếu báo giá PDF giúp chuẩn bị hai câu chuyện khác về cách người dùng kiểm tra kết quả AI.

## objectives

- Giới thiệu domain, team và phạm vi đóng góp trong khoảng một phút.
- Vẽ luồng từ ảnh đến polygon và từ vùng được chọn đến kết quả sản phẩm.
- Tính đúng tọa độ overlay khi ảnh preview có khoảng đệm.
- Đặt điều kiện kiểm chứng trước khi chuyển lượt đọc sang Elasticsearch.
- Mô tả cách bảo toàn phiên bản ảnh đầu vào và bản sửa báo giá trong thiết kế tham chiếu.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| monorepo | /ˈmɑnoʊˌrɛpoʊ/ | kho mã chung | Một repo chứa nhiều package hoặc ứng dụng |
| workspace | /ˈwɝkˌspeɪs/ | nhóm package làm việc chung | pnpm dùng cấu hình workspace để nhận diện và liên kết package cục bộ |
| polygon | /ˈpɑliˌɡɑn/ | đa giác | Danh sách đỉnh biểu diễn biên vùng vật thể |
| overlay | /ˈoʊvɚˌleɪ/ | lớp phủ | Lớp hiển thị được căn vào hệ tọa độ của ảnh |
| aspect ratio | /ˈæspɛkt ˌreɪʃioʊ/ | tỷ lệ khung hình | Tỷ lệ chiều rộng trên chiều cao |
| embedding | /ɪmˈbɛdɪŋ/ | biểu diễn vector | Một lựa chọn để truy hồi ảnh tương tự trong thiết kế tham chiếu |
| relevance | /ˈrɛləvəns/ | độ liên quan | Mức phù hợp giữa kết quả và nhu cầu tìm |
| cutover | /ˈkʌtˌoʊvɚ/ | thời điểm chuyển luồng | Bắt đầu phục vụ lượt đọc qua đích mới |
| rollback | /ˈroʊlˌbæk/ | quay về phiên bản trước | Chuyển lại đích cũ khi điều kiện vận hành cho phép |
| revision | /rɪˈvɪʒən/ | bản sửa đổi | Định danh một trạng thái của ảnh, bản bố trí hoặc tài liệu |

## fundamentals

### WHAT: Smart Hub và phần việc theo CV

| Mục | Dữ kiện |
|---|---|
| Dự án và domain | Nền tảng AI cho thiết kế nội thất tại Nhật Bản, từ tháng 7/2025 đến tháng 4/2026 |
| Vai trò | Frontend developer, backend developer và frontend reviewer |
| Team | 2 frontend, 2 backend, 2 QC |
| Stack có căn cứ | Next.js, NestJS, pnpm workspaces, MUI, Tailwind CSS, OpenSearch và Elasticsearch |
| Nền tảng frontend | Đề xuất và triển khai kiến trúc frontend, gồm quyết định kỹ thuật và thư viện. Thiết lập Next.js monorepo với shared components, API layer và common styles dùng lại giữa các tính năng, đồng thời review code frontend |
| Tìm sản phẩm bằng ảnh | Làm end to end từ UI Next.js hiển thị kết quả polygon detection đến API NestJS. Chuyển backend visual search từ OpenSearch sang Elasticsearch với AI coding agents và các bước kiểm chứng đã định |
| Các workflow còn lại | Làm giao diện đối chiếu và sửa bảng báo giá trích từ PDF bên cạnh tài liệu gốc. Triển khai luồng tạo ảnh có upload mặt bằng, chỉ định vị trí nội thất và chỉnh ảnh bằng prompt. Dùng AI coding agents làm UI với MUI và Tailwind CSS rồi review đầu ra |

### WHY: Lỗi viền ảnh và lỗi xếp hạng cần hai phép kiểm

Polygon trả lời «vùng nào trên ảnh?». Kết quả tìm sản phẩm trả lời «mặt hàng nào phù hợp với vùng này?». Một khung lệch vài chục pixel có thể đến từ phép chiếu UI dù dịch vụ detection trả đúng. Kết quả đúng vùng nhưng sai mặt hàng lại cần so input của truy hồi, danh sách ID và thứ hạng. Hai phép kiểm này cần fixture cùng một ảnh và vùng có ID ổn định.

### HOW: Thiết kế tham chiếu cho ranh giới UI–API

Next.js giữ trạng thái chọn vùng, hiển thị polygon và gọi API qua một lớp dùng chung. NestJS xác thực định dạng input, điều phối detection và ánh xạ kết quả từ adapter tìm kiếm sang contract của UI. Một lựa chọn cho truy hồi là tạo embedding cho vùng crop rồi tìm sản phẩm gần trong không gian vector với bộ lọc catalog. Khi ứng viên được hỏi model, thuật toán xếp hạng hay topology thật, điền [điền chi tiết thực tế] từ phần đã kiểm chứng.

Một workspace có thể chia package UI và package contract. App khai báo phụ thuộc cục bộ bằng `workspace:`. Nếu app Next.js cần biên dịch nguồn trong package, `transpilePackages` là tùy chọn từ Next.js 13. Đặt chiều phụ thuộc từ feature tới package dùng chung. Xem bài 6.4 về link và exports, bài 2.7 về biên server/client. [pnpm Workspace](https://pnpm.io/workspaces/), [Next.js transpilePackages](https://nextjs.org/docs/pages/api-reference/config/next-config-js/transpilePackages)

### Khi nào dùng, khi nào không

- Chia package khi nhiều feature đã có cùng contract hoặc cùng component. Giữ logic riêng trong feature khi mới có một caller và API component còn thay đổi.
- Dùng MUI cho component tương tác và theme, dùng Tailwind cho bố cục quanh component trong thiết kế tham chiếu. Với tích hợp Tailwind v4 theo hướng dẫn MUI, cấu hình cascade layer và kiểm precedence của utility trên thuộc tính bị trùng. Phiên bản và quy ước đã dùng ở dự án cần xác nhận. [MUI Tailwind CSS v4 integration](https://mui.com/material-ui/integrations/tailwindcss/tailwindcss-v4/)
- Dùng job có trạng thái nếu tạo ảnh kéo dài qua vòng đời request. Nếu xử lý luôn xong trong ngân sách request và kết quả rẻ để tính lại, phản hồi đồng bộ giảm chi phí vận hành.

### Hiểu lầm thường gặp

- Điểm chuẩn hóa theo ảnh detection chỉ dùng trực tiếp được khi UI hiển thị đúng khung và hướng của ảnh đó. Backend resize, crop hoặc chuẩn hóa hướng ảnh đều có thể thêm một phép biến đổi.
- Index đích có đủ số bản ghi vẫn có thể trả sai thứ hạng, thiếu filter hoặc trả DTO khác. Xem bài 5.5 về cơ chế reindex và migration.
- Model báo cáo đã hoàn thành phần code là một đầu vào cho review. Điều kiện chấp nhận cần dựa trên diff và hành vi chạy được.

## internals

### Thiết kế tham chiếu: Từ ảnh đến kết quả tìm

| Bước | Dữ liệu tại ranh giới | Điều cần kiểm |
|---|---|---|
| 1. Tiếp nhận | `imageId`, kích thước và hướng sau chuẩn hóa | Detector và preview cùng tham chiếu một revision ảnh |
| 2. Detection | `objectId`, polygon, hệ tọa độ và kích thước ảnh tham chiếu | Đỉnh hữu hạn và vùng có thể chọn qua cả overlay lẫn danh sách |
| 3. Chiếu lên preview | Kích thước vùng ảnh thực sự chiếm và offset trong container | Resize cửa sổ vẫn giữ trùng biên |
| 4. Chọn vật thể | Cặp `imageId` và `objectId` | Bộ truy hồi xác định đúng vùng mà người dùng chọn |
| 5. Truy hồi | ID sản phẩm, thứ tự và trường trình bày đã chuẩn hóa | So DTO và thứ hạng theo bộ truy vấn có kỳ vọng |
| 6. Hiển thị | Kết quả kèm định danh vùng đã yêu cầu | UI gắn kết quả với đúng lựa chọn hiện tại |

Với preview `contain` căn giữa, scale là min của hai tỷ lệ khung trên ảnh, mỗi offset bằng nửa phần dư trên trục tương ứng. SVG có thể đặt `viewBox="0 0 W H"` với `preserveAspectRatio="xMidYMid meet"`. Khi SVG và ảnh chia cùng hộp, ảnh căn giữa và không có padding khác nhau, cả hai cùng áp dụng phép co dãn đồng nhất. [CSS Images, object-fit](https://drafts.csswg.org/css-images-3/#the-object-fit), [SVG 2, preserveAspectRatio](https://www.w3.org/TR/SVG2/coords.html#PreserveAspectRatioAttribute)

Ở luồng tạo ảnh, snapshot tham chiếu gồm revision mặt bằng, bố trí và prompt. Mỗi job có danh tính riêng vì cùng input có thể tạo nhiều biến thể. Khi job xong, UI có thể mở lại đúng biến thể qua ID, sau đó dùng biến thể đó làm nguồn cho lượt chỉnh bằng prompt. Ở luồng báo giá, giữ tham chiếu PDF và dòng trích xuất cùng bản nháp chỉnh sửa. Khi lưu, gửi phiên bản bản nháp mà người dùng đã mở để backend có thể báo xung đột nếu nguồn chỉnh sửa đã đổi.

### Mô hình đơn giản hóa và implementation thực tế

Bảng mô tả contract và điểm chẩn đoán của một thiết kế tham chiếu. Case chạy Node chỉ mô phỏng phép chiếu, lựa chọn và ánh xạ dữ liệu. `object-fit` và phép biến đổi SVG là hành vi trình duyệt theo đặc tả. Cách dự án triển khai detection, lưu job, lập chỉ mục, xếp hạng và phát hành nằm ở [điền chi tiết thực tế]. Elasticsearch `_reindex` cần `_source` ở index nguồn và không sao chép mapping hay settings. Tài liệu Elastic mô tả remote reindex từ Elasticsearch. Khi nguồn là OpenSearch, kiểm tương thích theo phiên bản cụ thể trước khi chọn cách chuyển. Tạo mapping và settings đích trước, rồi kiểm chứng bằng query đại diện. [Elasticsearch Reindex API](https://www.elastic.co/docs/api/elasticsearch/operation/operation-reindex)

## workflow

```seq
title: Thiết kế tham chiếu cho tìm sản phẩm theo vùng ảnh
actors: Next.js UI | NestJS API | Detector | Search adapter
Next.js UI -> NestJS API: Gửi ảnh để phát hiện vật thể
NestJS API -> Detector: Gửi ảnh theo hướng đã chuẩn hóa
Detector --> NestJS API: Trả polygon cùng kích thước tham chiếu
NestJS API --> Next.js UI: Trả ảnh tham chiếu và vùng có ID
Next.js UI -> NestJS API: Tìm theo imageId và objectId
NestJS API -> Search adapter: Truy hồi theo đặc trưng vùng
Search adapter --> NestJS API: Trả kết quả theo thứ hạng
NestJS API --> Next.js UI: Trả danh sách sản phẩm chuẩn hóa
```

Đọc từ trên xuống. Nửa đầu kết thúc khi người dùng nhìn thấy các vùng chọn được. Nửa sau bắt đầu tại thao tác chọn vùng. Khi phỏng vấn, chỉ vào chỗ adapter trả dữ liệu để giải thích cách giữ contract UI khi đổi engine. Với job tạo ảnh, thay phần tìm sản phẩm bằng xác nhận job, trạng thái xử lý và lần lấy kết quả theo job ID.

## code

### Ví dụ 1: Đưa hai đỉnh chuẩn hóa về pixel của ảnh

UI nhận hai đỉnh tạo thành một cạnh polygon. Contract giả định trục X hướng sang phải, trục Y hướng xuống và mỗi trục được chuẩn hóa riêng theo kích thước ảnh.

```js run
function toImagePixels(point, width, height) {
  return { x: point.x * width, y: point.y * height };
}

const edge = [{ x: 0.25, y: 0.5 }, { x: 0.75, y: 0.5 }];
for (const point of edge) {
  const { x, y } = toImagePixels(point, 800, 400);
  console.log(x, y);
}
```
```output
200 200
600 200
```

Đổi từng trục trong cùng hệ ảnh nguồn. Cặp điểm này có cùng tung độ, nên tạo cạnh ngang trên ảnh. Bước này cung cấp tọa độ để dựng polygon trong SVG có viewBox theo kích thước ảnh. Trình duyệt sẽ thực hiện phép biến đổi từ viewBox ra viewport.

**Lỗi thường gặp** Dùng chiều ngang cho cả hai trục, kết quả tình cờ đúng trên ảnh vuông. Nếu detector đã crop vùng, cần thêm phép dịch từ crop về ảnh gốc trước khi so với preview.

**Ứng dụng production** Lưu cùng fixture ảnh rộng và ảnh cao, kiểm đỉnh biên ở góc trước khi kiểm ảnh có nhiều vật thể.

### Ví dụ 2: So chất lượng chuyển engine bằng ID kỳ vọng

Một truy vấn fixture yêu cầu mặt hàng `chair-A` xuất hiện trong hai kết quả đầu. Danh sách của hai engine có cùng số lượng.

```js run
function rankOf(ids, expectedId) {
  const index = ids.indexOf(expectedId);
  return index === -1 ? null : index + 1;
}

const expectedId = "chair-A";
for (const [engine, hits] of [
  ["old", ["chair-A", "chair-B", "chair-C"]],
  ["new", ["chair-B", "chair-C", "chair-A"]],
]) {
  const rank = rankOf(hits, expectedId);
  console.log(engine, hits.length, rank ?? "missing", rank !== null && rank <= 2);
}
```
```output
old 3 1 true
new 3 3 false
```

Tìm ID kỳ vọng trong mỗi danh sách, chuyển index từ gốc 0 sang hạng từ gốc 1, rồi áp dụng tiêu chí top 2. Ngưỡng này thuộc fixture minh họa. Bộ kiểm rộng hơn cần vùng có nhiều mặt hàng hợp lệ, trường hợp bộ lọc loại kết quả và vùng không có sản phẩm phù hợp.

**Lỗi thường gặp** So trực tiếp điểm số từ hai engine như cùng một thang hoặc bắt mọi danh sách trùng thứ tự dù nghiệp vụ chấp nhận đồng hạng.

**Ứng dụng production** Chọn trước bộ truy vấn và tiêu chí chấp nhận với người phụ trách tìm kiếm. Dùng cùng phiên bản catalog và cùng điều kiện filter khi so sánh.

### Ví dụ 3: Giữ nguồn trích xuất khi người dùng sửa báo giá

Giả sử một dòng trích xuất có ID riêng, số trang và dữ liệu đọc từ PDF. UI cần hiện giá đã sửa và vẫn giữ giá gốc để người dùng đối chiếu.

```js run
const extracted = { id: "row-3", page: 2, price: "1,200" };
const draftById = new Map([["row-3", { price: "1,280" }]]);

function displayRow(source) {
  return { ...source, ...draftById.get(source.id) };
}

const shown = displayRow(extracted);
console.log(shown.page, shown.price);
console.log(extracted.price);
```
```output
2 1,280
1,200
```

Đọc patch bằng ID dòng rồi ghép vào bản hiển thị. Dữ liệu gốc vẫn giữ giá ban đầu để người dùng đối chiếu. UI giữ giá dạng chuỗi khi người dùng đang gõ và kiểm định dạng khi họ lưu.

**Lỗi thường gặp** Dùng vị trí trong mảng làm khóa patch. Sau khi lọc hoặc sắp xếp, patch có thể áp sang dòng khác.

**Ứng dụng production** Gửi bản sửa theo ID và phiên bản tài liệu. Khi backend báo xung đột, hiện bản vừa mở và bản mới để người dùng quyết định cách gộp.

## comparison

| Quyết định trong thiết kế tham chiếu | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Tách package UI và contract dùng chung | Nhiều feature dùng cùng contract và có một nơi sửa | Thay đổi API package cần kiểm các consumer | Có nhu cầu dùng lại đã rõ |
| Giữ logic chọn polygon trong feature | Thay đổi nhanh cùng UX tìm ảnh | Feature thứ hai có thể cần rút phần dùng chung về sau | Tọa độ hoặc hành vi riêng với ảnh search |
| Đọc thử hai engine trước cutover | So được cùng fixture, thu thêm tín hiệu về sai khác thứ hạng | Tăng chi phí chạy và cần giữ dữ liệu tương đương | Cần xác nhận relevance trước khi đổi đích đọc |
| Chuyển sau khi tạm dừng ghi | Đối chiếu snapshot đơn giản hơn | Gián đoạn cập nhật catalog trong lúc chuyển | Nghiệp vụ chấp nhận cửa sổ dừng ghi |
| Job tạo ảnh có ID riêng | Theo dõi lần tạo và giữ kết quả theo đúng input | Phải quản lý trạng thái, retry và dọn kết quả | Tạo ảnh lâu hoặc cần mở lại kết quả |

## questions

### Q: Smart Hub làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nextjs, image-search | project: smart-hub

**Ngắn:** Smart Hub là nền tảng AI cho thiết kế nội thất tại Nhật Bản. Tôi phụ trách cả frontend và backend, đồng thời review frontend. Ví dụ dễ hình dung nhất là tìm sản phẩm bằng ảnh. Tôi làm UI hiện vùng vật thể và viết API NestJS phía sau.

**Sâu:** Team có 2 frontend, 2 backend và 2 QC. Nếu chỉ có một phút, dành phần lớn thời gian cho một luồng có đầu vào, thao tác người dùng và kết quả, sau đó nêu phần bạn trực tiếp làm. **Bẫy follow-up.** Nếu được hỏi bạn có xây model detection không, câu trả lời có căn cứ là phần UI và API đã làm. Với phần model, nói rõ mức tham gia [điền chi tiết thực tế].

### Q: Vì sao dùng monorepo?
> type: fundamental | difficulty: junior | priority: P0 | skills: monorepo, nextjs | project: smart-hub

**Ngắn:** Monorepo là một repo chứa nhiều package hoặc app. Ở Smart Hub, tôi thiết lập Next.js monorepo để các feature dùng lại component, lớp API và style chung. Khi sửa phần dùng chung, cùng một thay đổi có thể được kiểm với các feature đang dùng nó.

**Sâu:** Monorepo quyết định cách tổ chức source. pnpm workspaces nhận diện các package và protocol `workspace:` yêu cầu resolve dependency đó từ workspace. **Bẫy follow-up.** Tách package chưa quyết định app và API deploy cùng nhau. Hãy chuẩn bị dependency graph và cấu hình build thật nếu interviewer hỏi.

### Q: Tìm kiếm bằng ảnh hoạt động thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: image-search, nestjs | project: smart-hub

**Ngắn:** Tôi sẽ tách hai bước. Hệ thống phát hiện vùng vật thể, UI vẽ polygon để người dùng chọn. Sau đó backend tìm sản phẩm tương ứng với vùng đã chọn. Phần tôi làm ở Smart Hub là UI Next.js và API NestJS của tính năng đó.

**Sâu:** Trong thiết kế tham chiếu, dùng đặc trưng của crop làm truy vấn, lấy ứng viên gần và áp tiêu chí catalog. Trả dữ liệu chuẩn hóa cho UI để renderer chỉ cần biết sản phẩm và vùng nào tạo ra kết quả. **Bẫy follow-up.** Chất lượng crop và chất lượng xếp hạng cần được kiểm riêng, với câu hỏi «tọa độ đầu vào đúng chưa?» đặt trước câu hỏi về ranking.

### Q: Tại sao lại chuyển từ OpenSearch sang Elasticsearch?
> type: fundamental | difficulty: middle | priority: P0 | skills: search-migration | project: smart-hub

**Ngắn:** Tôi đã thực hiện phần chuyển backend visual search với AI coding agents và có các bước kiểm chứng được định trước. Lý do chọn đích là [điền chi tiết thực tế]. Tôi sẽ nêu yêu cầu dẫn tới quyết định đó trước khi nói về khâu chuyển dữ liệu.

**Sâu:** Chuẩn bị ai quyết định, ràng buộc tại thời điểm đó và vì sao cần thay đổi. Nếu bạn phụ trách triển khai, có thể nói «Tôi phụ trách phần chuyển đổi và kiểm chứng. Để nói chính xác vì sao đội chọn Elasticsearch, tôi cần xác nhận lại tiêu chí lúc đó». **Bẫy follow-up.** Nếu interviewer hỏi hiệu năng, hãy nêu phép đo và điều kiện so sánh đã xác nhận [điền chi tiết thực tế].

### Q: Bạn căn polygon lên ảnh responsive như thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: image-search | project: smart-hub

**Ngắn:** Tôi sẽ kiểm hợp đồng tọa độ trước. Hệ detection phải cho biết polygon thuộc ảnh nào và ảnh đó rộng cao bao nhiêu. Với ảnh vừa khung và căn giữa, tôi áp cùng scale và cùng phần đệm cho ảnh lẫn polygon.

**Sâu:** Thiết kế tham chiếu dùng SVG với viewBox theo ảnh và cùng tỷ lệ căn như preview. Nếu ảnh trước đó đã xoay hoặc crop, áp biến đổi tương ứng trước khi dựng overlay. **Bẫy follow-up.** Với `cover`, dùng max thay min cho scale đồng đều và phần dư có thể âm. Kiểm cả click vào vùng và vị trí hiển thị sau resize.

**Khung STAR cho tính năng tìm bằng ảnh.** **S** Tác vụ người dùng cần thực hiện trên ảnh [điền chi tiết thực tế]. **T** Phần UI Next.js và API NestJS tôi phụ trách. **A** Một quyết định tại ranh giới UI–API mà tôi trực tiếp triển khai, cùng cách kiểm với ảnh mẫu [điền chi tiết thực tế]. **R** Hành vi đã được QC hoặc người dùng xác nhận [điền chi tiết thực tế].

### Q: Bạn review UI do agent viết thế nào khi dùng cả MUI và Tailwind?
> type: practical | difficulty: middle | priority: P1 | skills: mui, tailwind | project: smart-hub

**Ngắn:** Tôi dùng coding agents để triển khai UI với MUI và Tailwind rồi review đầu ra. Nếu nhận một diff tương tự, tôi sẽ kiểm component dùng chung trước, sau đó chạy màn hình ở các kích thước chính và kiểm những trạng thái thao tác như focus, lỗi và đang tải.

**Sâu:** Kiểm token màu, spacing và trạng thái từ theme, rồi xem CSS computed khi utility và component cùng ghi một thuộc tính. Nếu project theo mô hình Tailwind v4 và MUI có CSS layer, thứ tự layer ảnh hưởng kết quả. **Bẫy follow-up.** Hai breakpoint có cùng tên vẫn có thể dùng giá trị khác nếu mỗi hệ được cấu hình riêng. Kiểm giá trị thật.

### Q: Bạn thiết kế luồng tạo ảnh và sửa bằng prompt ra sao?
> type: practical | difficulty: middle | priority: P0 | skills: ai-image-generation | project: smart-hub

**Ngắn:** Ở dự án, tôi triển khai các bước upload mặt bằng, chỉ định vị trí nội thất và chỉnh ảnh bằng prompt. Nếu được yêu cầu thiết kế lại, tôi sẽ lưu revision đầu vào cho mỗi lượt tạo. Khi sửa, request sẽ tham chiếu đúng ảnh mà người dùng đang mở.

**Sâu:** Trong thiết kế tham chiếu, trạng thái job có các nhánh chờ, đang chạy, xong và lỗi. UI dùng job ID để mở kết quả, còn một lần thử lại vì timeout dùng định danh của cùng yêu cầu nếu backend có hợp đồng idempotency. **Bẫy follow-up.** Nút «tạo biến thể mới» phải khởi tạo lượt khác, kể cả nếu prompt giữ nguyên.

### Q: Bạn làm gì nếu bảng báo giá trích xuất có ô sai?
> type: practical | difficulty: middle | priority: P0 | skills: pdf-extraction-ui | project: smart-hub

**Ngắn:** Ở Smart Hub, tôi làm giao diện để người dùng đối chiếu và sửa bảng cạnh PDF nguồn. Nếu thiết kế bản nháp, tôi sẽ giữ dữ liệu trích xuất để đối chiếu và lưu các giá trị đã sửa theo ID dòng.

**Sâu:** Đặt liên kết từ dòng tới trang nguồn và ghi phiên bản đang chỉnh. Trước khi áp dụng thay đổi, kiểm kiểu dữ liệu và các quy tắc nghiệp vụ liên quan. **Bẫy follow-up.** Khi phiên bản PDF hoặc kết quả trích xuất thay đổi, cần xác định lại ID dòng có còn trỏ cùng dữ liệu không trước khi mang bản sửa sang.

### Q: Hai index có cùng số bản ghi, bạn cần kiểm gì trước cutover?
> type: production | difficulty: middle | priority: P0 | skills: search-migration, nestjs | project: smart-hub

**Ngắn:** Tôi sẽ chạy tập ảnh và vùng tiêu biểu trên cùng snapshot catalog rồi so ID, thứ hạng và bộ lọc. Tôi cũng kiểm response mà UI nhận để bắt lỗi chuyển đổi dữ liệu. Sau đó mới xem đích mới đã theo kịp các lượt ghi và xóa chưa.

**Sâu:** Thiết kế tham chiếu kiểm mapping, lỗi từng item trong batch, truy vấn không có hit và ảnh có nhiều kết quả tương tự. Chốt ngưỡng chấp nhận và cách quay lại trước khi chuyển. **Bẫy follow-up.** Alias Elasticsearch trỏ vào index trong cluster của nó. Nếu đích cũ và mới là hai engine riêng, có thể đổi đích đọc ở cấu hình adapter của ứng dụng.

### Q: Nếu cần quay về OpenSearch sau khi đã chuyển lượt ghi thì sao?
> type: follow-up | difficulty: senior | priority: P0 | skills: search-migration | project: smart-hub

**Ngắn:** Tôi sẽ kiểm đích cũ đã nhận đủ cập nhật và xóa trong thời gian phục vụ trên đích mới chưa. Nếu còn lệch, cần đồng bộ phần chênh hoặc phục hồi từ nguồn dữ liệu chuẩn trước khi chuyển lại lượt đọc.

**Sâu:** Nếu thiết kế dựa trên nhật ký thay đổi, lưu mốc xử lý, replay theo thứ tự có nghĩa với từng sản phẩm và xác nhận cả thao tác xóa. Nếu chỉ có snapshot, phải nêu thời gian phục hồi và mức dữ liệu cũ mà nghiệp vụ có thể chấp nhận. **Bẫy follow-up.** Ghi hai nơi có thể thành công một phía. Cần có cách phát hiện và sửa phần lệch.

### Q: Bạn kể phần migration do mình làm theo STAR thế nào?
> type: follow-up | difficulty: middle | priority: P0 | skills: search-migration | project: smart-hub

**Ngắn:** Tôi sẽ kể việc chuyển visual search từ OpenSearch sang Elasticsearch. Phần tôi làm là chuyển backend visual search với coding agents và các bước kiểm chứng đã định. Tôi sẽ lấy một thay đổi cụ thể để cho thấy mình đã review diff và xác nhận hành vi ra sao.

**Sâu:** **S** Nhu cầu và ràng buộc migration [điền chi tiết thực tế]. **T** Phạm vi backend visual search tôi phụ trách [điền chi tiết thực tế]. **A** Dùng agent, nêu một thay đổi đã review và phép kiểm thực sự dùng [điền chi tiết thực tế]. **R** Kết quả quan sát được [điền chi tiết thực tế]. **Bẫy follow-up.** Nếu hỏi agent từng sai gì, chỉ kể một diff bạn đã trực tiếp đọc và nhớ được lỗi cùng bước kiểm.

## cases

### Case: Viền ghế trượt vào khoảng đệm của ảnh preview
> group: rendering | tech: image-search | priority: P0 | project: smart-hub

#### Scenario
Case minh họa: Một preview vuông hiển thị ảnh ngang bằng `contain` căn giữa. Polygon đầu ra ở hệ pixel ảnh gốc.

#### Symptom
Đỉnh có `y=0` bị vẽ ở mép trên container thay vì mép trên phần ảnh thực.

#### Root Cause
Hàm đã dùng đúng scale đồng đều nhưng bỏ offset dọc do căn giữa.

#### Reproduction
Chạy hai block riêng trên Node. Ảnh 800×400 hiển thị trong 400×400. Đỉnh đầu ra phải nằm tại `(100, 100)`.

#### Debugging
So chiều cao hộp với chiều cao ảnh sau scale. Phần dư là 200 pixel, chia đều hai phía.

#### Tools
Node.js để kiểm phép chiếu. DevTools kiểm kích thước content box và giá trị `object-position` của preview thật.

#### Solution
Cộng offset căn giữa theo trục Y. Phép chiếu trục X đã có offset và được giữ nguyên.

#### Code Before
```js run
const image = { width: 800, height: 400 };
const box = { width: 400, height: 400 };
const point = { x: 200, y: 0 };
const scale = Math.min(box.width / image.width, box.height / image.height);
const left = (box.width - image.width * scale) / 2;
const top = (box.height - image.height * scale) / 2;
console.log(point.x * scale + left, point.y * scale);
```
```output
100 0
```

#### Code After
```js run
const image = { width: 800, height: 400 };
const box = { width: 400, height: 400 };
const point = { x: 200, y: 0 };
const scale = Math.min(box.width / image.width, box.height / image.height);
const left = (box.width - image.width * scale) / 2;
const top = (box.height - image.height * scale) / 2;
console.log(point.x * scale + left, point.y * scale + top);
```
```output
100 100
```

#### Trade-off
Công thức dễ kiểm khi ảnh căn giữa. Nếu thêm crop, zoom hoặc đổi điểm neo, nên biểu diễn đầy đủ phép biến đổi và dùng chung cho vẽ lẫn hit test.

#### Prevention
Thêm fixture ảnh đứng và ảnh ngang trong hộp vuông. Kiểm góc và tâm sau resize.

#### Interview Answer
Tôi sẽ đo phần ảnh thực sự chiếm trong khung. Trong ví dụ này nó cao 200 pixel trong hộp cao 400, vậy cần cộng 100 pixel vào tọa độ dọc. Tôi kiểm tiếp ảnh đứng để bắt lỗi tương tự trên trục ngang.

### Case: Ẩn vùng độ tin cậy thấp khiến UI tìm nhầm chiếc bàn
> group: state | tech: image-search, nextjs | priority: P0 | project: smart-hub

#### Scenario
Case minh họa: UI bỏ vùng có điểm detection thấp. Danh sách gốc vẫn được dùng khi dựng yêu cầu tìm.

#### Symptom
Người dùng chọn vùng ghế đầu tiên đang hiện nhưng payload chứa ID bàn đã bị ẩn.

#### Root Cause
Chỉ số của dòng trong danh sách đã lọc được dùng để tra lại danh sách gốc.

#### Reproduction
Chạy từng block. Vùng bàn có điểm `0.2`, vùng ghế có `0.9`. Sau lọc, kiểm ID trong payload của dòng đầu.

#### Debugging
Đặt breakpoint khi xây body. So ID của item tại render với ID trước khi gửi.

#### Tools
Node.js cho fixture, Network panel của browser cho request body đã gửi.

#### Solution
Lấy ID từ dòng hiện có. Trong UI, truyền trực tiếp ID từ item được bấm.

#### Code Before
```js run
const detected = [{ id: "table", score: 0.2 }, { id: "chair", score: 0.9 }];
const visible = detected.filter((item) => item.score >= 0.5);
const clicked = 0;
const request = { objectId: detected[clicked].id };
console.log(visible[clicked].id, request.objectId);
```
```output
chair table
```

#### Code After
```js run
const detected = [{ id: "table", score: 0.2 }, { id: "chair", score: 0.9 }];
const visible = detected.filter((item) => item.score >= 0.5);
const clicked = 0;
const request = { objectId: visible[clicked].id };
console.log(visible[clicked].id, request.objectId);
```
```output
chair chair
```

#### Trade-off
ID ổn định tách payload khỏi thứ tự hiển thị. ID cần phạm vi cụ thể, chẳng hạn theo ảnh hoặc theo lần detection.

#### Prevention
Kiểm click sau khi lọc và đổi thứ tự. Assert ID gửi tới API cùng ID hiển thị.

#### Interview Answer
Renderer hiện ghế, còn handler lấy vị trí của ghế để tra danh sách chưa lọc. Tôi sẽ lấy ID ngay từ item được bấm, rồi kiểm payload sau khi lọc và sắp xếp.

### Case: Nút tạo biến thể trả về ảnh của lần tạo trước
> group: data-consistency | tech: ai-image-generation | priority: P0 | project: smart-hub

#### Scenario
Case minh họa: Service cho phép retry an toàn với cùng request ID. UI cũng có nút tạo biến thể khác từ cùng bản bố trí.

#### Symptom
Bấm tạo biến thể lần hai với cùng bản bố trí vẫn nhận job đầu tiên.

#### Root Cause
Service dùng ID bản bố trí làm khóa dedupe. Khóa đó dùng chung cho cả retry và yêu cầu biến thể mới.

#### Reproduction
Gửi hai lần cùng request ID, sau đó gửi request ID khác với bố trí giữ nguyên. So ba ID job.

#### Debugging
Theo dõi khóa lookup và request ID cho từng lần bấm. Xác nhận lần ba là thao tác mới.

#### Tools
Node.js và log tương quan request/job với fixture dùng map trong bộ nhớ.

#### Solution
Dùng request ID làm khóa trong fixture một người dùng. Trong hệ thống thật, định phạm vi theo người dùng và loại thao tác, đồng thời kiểm payload khớp khi dùng lại khóa.

#### Code Before
```js run
const jobs = new Map();
function start(input) {
  const key = input.layoutId;
  if (!jobs.has(key)) jobs.set(key, "job-" + (jobs.size + 1));
  return jobs.get(key);
}

for (const requestId of ["run-a", "run-a", "run-b"]) {
  console.log(start({ requestId, layoutId: "room-1" }));
}
```
```output
job-1
job-1
job-1
```

#### Code After
```js run
const jobs = new Map();
function start(input) {
  const key = input.requestId;
  if (!jobs.has(key)) jobs.set(key, "job-" + (jobs.size + 1));
  return jobs.get(key);
}

for (const requestId of ["run-a", "run-a", "run-b"]) {
  console.log(start({ requestId, layoutId: "room-1" }));
}
```
```output
job-1
job-1
job-2
```

#### Trade-off
Cần giữ thông tin dedupe đủ lâu và tạo job một cách nguyên tử theo khóa khi có nhiều worker. Map chỉ biểu diễn hành vi của một tiến trình.

#### Prevention
Kiểm hai đường riêng: gửi lại cùng ID sau timeout và tạo biến thể với ID mới từ cùng mặt bằng.

#### Interview Answer
Tôi sẽ kiểm khóa mà backend dùng để tìm lại job. Cùng bố trí có thể có nhiều lượt tạo, nên tôi giữ cùng request ID khi retry và cấp ID mới khi người dùng yêu cầu biến thể khác.

### Case: Adapter trả mã document thay cho mã sản phẩm
> group: search | tech: search-migration, nestjs | priority: P0 | project: smart-hub

#### Scenario
Case minh họa: Index đích gán ID riêng cho document của từng hình đại diện. UI vẫn cần mã sản phẩm để mở chi tiết.

#### Symptom
Danh sách có kết quả nhưng ID được truyền sang chi tiết là `photo-17` thay cho `sku-9`.

#### Root Cause
Adapter ánh xạ metadata `_id` sang trường ID sản phẩm dù contract đích chuẩn hóa ID sản phẩm từ `_source.productId`.

#### Reproduction
Chạy hai block với ID document khác ID nghiệp vụ. Kiểm giá trị trả cho UI.

#### Debugging
So raw hit, DTO gửi ra và ID mà link chi tiết nhận. Tái hiện với fixture có hai ID khác nhau.

#### Tools
Node.js, test adapter và Network panel tại response API của môi trường thử nghiệm.

#### Solution
Chọn đúng trường nghiệp vụ. Bản thực tế cần validate việc trường đó tồn tại tại ranh giới adapter.

#### Code Before
```js run
function asProduct(hit) {
  return { id: hit._id, name: hit._source.name };
}

const hit = { _id: "photo-17", _source: { productId: "sku-9", name: "Chair" } };
console.log(asProduct(hit).id);
```
```output
photo-17
```

#### Code After
```js run
function asProduct(hit) {
  return { id: hit._source.productId, name: hit._source.name };
}

const hit = { _id: "photo-17", _source: { productId: "sku-9", name: "Chair" } };
console.log(asProduct(hit).id);
```
```output
sku-9
```

#### Trade-off
Lấy ID theo cách này yêu cầu `productId` có trong `_source` được trả về. Nếu nhiều hình ứng với một sản phẩm, cần thêm quy tắc gộp theo ID nghiệp vụ khi màn hình muốn hiện mỗi sản phẩm một lần.

#### Prevention
Dùng fixture có `_id` khác `productId` và test chọn sản phẩm từ kết quả tìm. Thử thêm dữ liệu thiếu ID trong test contract.

#### Interview Answer
Tôi sẽ so ID trong response với ID route chi tiết cần. Trong ví dụ này, adapter đang lấy mã document tìm kiếm. Tôi sẽ trả mã sản phẩm và thêm fixture có hai mã khác nhau để kiểm.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Monorepo (pnpm workspaces) | Technical Skills + Experience | Smart Hub | Thiết lập monorepo Next.js. | Có minh chứng dự án | Nêu cách tái sử dụng shared components, API layer, common styles. |
| Image-based Search, Polygon Detection UI | Experience | Smart Hub | Làm tính năng tìm bằng ảnh end to end, gồm UI polygon detection. | Có minh chứng dự án | Kể luồng từ vùng ảnh tới danh sách sản phẩm. |
| AI Image Generation Workflow | Experience | Smart Hub | Triển khai upload mặt bằng, đặt nội thất và chỉnh bằng prompt. | Có minh chứng dự án | Giải thích thao tác UI, dùng snapshot job như kiến thức bổ trợ phỏng vấn. |
| PDF Extraction UI, PDF Viewer | Experience | Smart Hub | Xây màn hình đối chiếu và sửa bảng báo giá trích từ PDF. | Có minh chứng dự án | Mô tả thao tác đối chiếu với tài liệu nguồn. |
| OpenSearch → Elasticsearch Migration | Experience | Smart Hub | Chuyển backend visual search với coding agents và bước kiểm chứng. | Có minh chứng dự án | Chuẩn bị phép kiểm thật và phần diff mình review. |
| Next.js | Technical Skills + Experience | Smart Hub | Thiết lập monorepo và xây UI tìm bằng ảnh. | Có minh chứng dự án | Mô tả app và các phần dùng chung đã làm. |
| NestJS | Technical Skills + Experience | Smart Hub | Xây API phía sau tìm sản phẩm theo ảnh. | Có minh chứng dự án | Giải thích contract đầu vào và đầu ra mình phụ trách. |
| MUI | Experience | Smart Hub | Dùng agent triển khai UI rồi review. | Có minh chứng dự án | Chuẩn bị một ví dụ review component. |
| Tailwind CSS | Experience | Smart Hub | Dùng agent triển khai UI rồi review. | Có minh chứng dự án | Chuẩn bị một ví dụ review layout hoặc CSS. |

## english

### EN: What was Smart Hub built for?

**VI:** Smart Hub được xây để làm gì?

**Answer:** Smart Hub is an AI platform for interior design in Japan. I worked on the frontend and backend, and I reviewed frontend code.

**Answer VI:** Smart Hub là nền tảng AI cho thiết kế nội thất tại Nhật Bản. Tôi làm cả frontend và backend, đồng thời review code frontend.

**Vocabulary:** interior /ɪnˈtɪriɚ/ nội thất, review /rɪˈvju/ rà soát

**Grammar:** Dùng hiện tại đơn với `is` để mô tả sản phẩm và quá khứ đơn với `worked` để kể phần việc.

### EN: What did you share across features in the monorepo?

**VI:** Bạn dùng chung những gì giữa các feature trong monorepo?

**Answer:** I set up the Next.js monorepo. The features shared components, an API layer, and common styles.

**Answer VI:** Tôi thiết lập monorepo Next.js. Các feature dùng chung component, lớp API và style.

**Vocabulary:** share /ʃɛr/ dùng chung, layer /ˈleɪɚ/ lớp

**Grammar:** Trong `The features shared ...`, dùng quá khứ đơn để kể cách các feature dùng chung thành phần trong dự án.

### EN: Which parts of image search did you build?

**VI:** Bạn xây những phần nào của tính năng tìm kiếm bằng ảnh?

**Answer:** I built the Next.js screen that showed detected areas as polygons. I also built the NestJS API behind that screen.

**Answer VI:** Tôi xây màn Next.js hiển thị các vùng phát hiện dưới dạng đa giác. Tôi cũng xây API NestJS phía sau màn hình đó.

**Vocabulary:** detect /dɪˈtɛkt/ phát hiện, polygon /ˈpɑliˌɡɑn/ đa giác

**Grammar:** `That showed detected areas` bổ nghĩa cho `screen`.

### EN: How would you check the search results after a migration?

**VI:** Bạn sẽ kiểm tra kết quả tìm kiếm sau migration thế nào?

**Answer:** I would run the same examples on both search engines. I would compare the product IDs, the order, and the filters.

**Answer VI:** Tôi sẽ chạy cùng bộ ví dụ trên cả hai search engine. Tôi sẽ so ID sản phẩm, thứ tự và bộ lọc.

**Vocabulary:** migration /maɪˈɡreɪʃən/ chuyển đổi, filter /ˈfɪltɚ/ bộ lọc

**Grammar:** `Both + danh từ số nhiều` chỉ cả hai engine.

### EN: What could users do with the quotation PDF?

**VI:** Người dùng có thể làm gì với PDF báo giá?

**Answer:** They could view the source PDF next to the extracted table. They could also review and edit the table.

**Answer VI:** Họ có thể xem PDF nguồn bên cạnh bảng trích xuất. Họ cũng có thể rà soát và sửa bảng.

**Vocabulary:** quotation /kwoʊˈteɪʃən/ báo giá, extract /ɪkˈstrækt/ trích xuất

**Grammar:** `Could + động từ nguyên mẫu` diễn tả khả năng mà màn hình đã cung cấp.

### EN: How could users prepare an image generation request?

**VI:** Người dùng chuẩn bị yêu cầu tạo ảnh như thế nào?

**Answer:** They could upload a floor plan and choose where to place furniture. They could then edit an image with a text prompt.

**Answer VI:** Họ có thể upload mặt bằng và chọn chỗ đặt nội thất. Sau đó họ có thể chỉnh ảnh bằng prompt văn bản.

**Vocabulary:** furniture /ˈfɝnɪtʃɚ/ đồ nội thất, prompt /prɑmpt/ chỉ dẫn

**Grammar:** `Where to + động từ` diễn tả việc chọn vị trí làm gì.

### EN: What would you do if a search result opened the wrong product?

**VI:** Bạn sẽ làm gì nếu kết quả tìm mở nhầm sản phẩm?

**Answer:** I would check the ID in the API response. Then I would compare it with the product ID used on the details page.

**Answer VI:** Tôi sẽ kiểm ID trong response của API. Sau đó tôi sẽ so với ID sản phẩm mà trang chi tiết dùng.

**Vocabulary:** response /rɪˈspɑns/ phản hồi, compare /kəmˈpɛr/ so sánh

**Grammar:** `Used on the details page` là cụm rút gọn bổ nghĩa cho `product ID`.

## quick-review

### Key concepts

- Mở bài bằng nền tảng AI thiết kế nội thất, team 2 frontend, 2 backend, 2 QC và vai trò frontend/backend kiêm frontend reviewer.
- Giải thích visual search theo hai thao tác người dùng nhìn thấy: chọn vùng vật thể và xem sản phẩm phù hợp với vùng đó.

### Mechanisms

- Ảnh và polygon cần cùng hướng, cùng không gian tọa độ. Tính scale rồi tính offset cho cả hai trục.
- Giữ contract giữa NestJS adapter và Next.js khi đổi index. So danh sách kết quả có nghĩa với nghiệp vụ, gồm ID, hạng và filter.

### Common mistakes

- Tra ID từ index của danh sách đã lọc hoặc đồng nhất ID document ảnh với ID sản phẩm.
- Dùng cùng khóa cho retry và tạo biến thể mới. Ghi rõ request nào đại diện cho từng thao tác.

### Production solutions

- Dùng fixture ảnh ngang, ảnh đứng và trường hợp nhiều vật thể để tách lỗi overlay khỏi lỗi ranking.
- Kiểm điều kiện chuyển và điều kiện quay lại. Ghi lại trạng thái dữ liệu ở cả hai đích, đặc biệt là cập nhật và xóa.

### Interview keywords

- Workspace dependency, polygon coordinate space, search adapter, relevance, cutover, revision, verification checks.

### Câu hỏi đào sâu

- Nếu hai phiên bản ảnh có chung kích thước nhưng khác phép xoay, contract nào giúp phát hiện overlay đang gắn vào sai ảnh?
- Chuẩn bị các dữ kiện thật trước buổi phỏng vấn:
  - Một package dùng chung, các consumer của nó và quyết định MUI/Tailwind bạn trực tiếp review [điền chi tiết thực tế].
  - Một request/response tìm sản phẩm đã rút gọn, hệ tọa độ thật và phạm vi backend bạn phụ trách [điền chi tiết thực tế].
  - Lý do migration, bước kiểm agent, tiêu chí nghiệm thu và kết quả có thể xác nhận [điền chi tiết thực tế].
  - Một thao tác báo giá và một thao tác tạo hoặc sửa ảnh, nêu việc bạn trực tiếp làm và điều UI hiển thị khi lỗi [điền chi tiết thực tế].

