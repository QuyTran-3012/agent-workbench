Vì sao tên sản phẩm tìm thấy bằng `match` nhưng cùng chuỗi đó lại trượt khi dùng `term`? Vì sao API báo đã ghi mà danh sách tìm kiếm chưa có sản phẩm mới? Bài này giúp bạn lần từ request đến token, điểm xếp hạng và thời điểm document xuất hiện trong kết quả. Đây là nền tảng để trao đổi về Elasticsearch trước khi đi vào việc chuyển backend visual search ở bài 5.5.

## objectives

- Vẽ được postings cho ba document và xác định kết quả của phép giao hoặc hợp các term.
- Chọn được `text`, `keyword` hoặc multi-field cho tên, SKU, bộ lọc và facet của một danh mục.
- Dùng `_analyze` để đối chiếu token lúc lập chỉ mục với token của một truy vấn tìm kiếm.
- Viết được `bool` có phần chấm điểm, điều kiện lọc bắt buộc và điều kiện ưu tiên.
- Phân biệt được thời điểm ghi thành công, đọc bằng ID, thấy qua `_search` và phục hồi sau sự cố.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| inverted index | /ɪnˈvɝtɪd ˈɪndɛks/ | chỉ mục đảo | Tra từ term đến danh sách document chứa term |
| posting list | /ˈpoʊstɪŋ ˌlɪst/ | danh sách postings | Thông tin khớp term, có thể gồm tần suất và vị trí |
| mapping | /ˈmæpɪŋ/ | ánh xạ trường | Định nghĩa kiểu và cách lập chỉ mục của trường |
| analyzer | /ˈænəˌlaɪzɚ/ | bộ phân tích văn bản | Chuỗi xử lý tạo token từ văn bản |
| tokenizer | /ˈtoʊkəˌnaɪzɚ/ | bộ tách token | Tách văn bản thành token và ghi thông tin vị trí |
| keyword | /ˈkiˌwɝd/ | giá trị dùng để khớp chính xác | Thường lập chỉ mục toàn bộ giá trị như một term |
| relevance | /ˈrɛləvəns/ | độ liên quan | Cơ sở xếp hạng kết quả theo nội dung truy vấn |
| shard | /ʃɑrd/ | phân mảnh | Một đơn vị phân phối dữ liệu, có chỉ mục Lucene riêng trên mỗi bản sao |
| segment | /ˈsɛɡmənt/ | đoạn chỉ mục | Đơn vị dữ liệu Lucene được tạo và hợp nhất theo thời gian |
| refresh | /rɪˈfrɛʃ/ | làm mới khả năng tìm kiếm | Mở view tìm kiếm có các thay đổi mới |
| flush | /flʌʃ/ | commit dữ liệu Lucene | Tạo Lucene commit và thế hệ translog mới |

## fundamentals

### WHAT: Elasticsearch tra term và xếp hạng document

Elasticsearch nhận document JSON và lập chỉ mục theo mapping. Với nội dung văn bản, inverted index lưu quan hệ `term → document IDs`. Ví dụ, term `chair` có postings `[A, B]`, còn `oak` có `[A, C]`. Điều kiện cần cả hai term tìm được `A`. Cấu trúc này giúp công cụ tìm kiếm đi thẳng tới các document ứng viên. Khi truy vấn có chấm điểm, Elasticsearch còn có thể dùng thống kê term và độ dài trường để xếp hạng.

### WHY: Cùng một chuỗi có thể cần hai cách lập chỉ mục

`title: "Oak Chair"` kiểu `text` với analyzer `standard` sinh các token `oak` và `chair`. `title.raw` kiểu `keyword` thường giữ `Oak Chair` thành một term. `match` trên `title` phù hợp cho ô tìm kiếm. `term` trên `title.raw` phù hợp khi chọn đúng nhãn từ facet. Sort và `terms` aggregation thường dùng `keyword` với doc values. `_source` vẫn chứa giá trị gốc của `title`, nên nhìn JSON trả về chưa đủ để suy ra term đã lập chỉ mục. [Elastic 8.19, text](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/text.html), [Elastic 8.19, keyword](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/keyword.html)

### HOW: Đặt quy tắc khớp vào đúng bước

Analyzer có thể chạy character filters, một tokenizer, rồi token filters. Khi ghi `text`, analyzer lúc index tạo các term đưa vào postings. Khi chạy `match`, analyzer lúc search xử lý chuỗi chỉ để tạo truy vấn. Thường hai bên dùng cùng analyzer. Với autocomplete kiểu edge n-gram, phía index lưu tiền tố, phía search thường giữ từ đã gõ thành một token. `term` trên `text` tra term tường minh và bỏ qua phân tích full-text. Với `keyword` có normalizer, một số term-level query như `term` vẫn chuẩn hóa giá trị theo mapping. [Elastic 8.19, index and search analysis](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/analysis-index-search-time.html), [Elastic 8.19, normalizer](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/normalizer.html)

Trong Query DSL, `bool.must` thường chứa `match` cần chấm điểm. `bool.filter` và `must_not` đánh giá điều kiện có khớp hay không, bỏ qua đóng góp vào `_score`. Elasticsearch có thể cache một số điều kiện lọc. `should` có thể dùng để ưu tiên kết quả hoặc làm điều kiện khớp tùy `minimum_should_match`. Khi có `must` hoặc `filter`, mặc định `should` có thể khớp 0 clause. [Elastic 8.19, query and filter context](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/query-filter-context.html), [Elastic 8.19, boolean query](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/query-dsl-bool-query.html)

### Khi nào dùng, khi nào không

- Dùng Elasticsearch cho tìm văn bản có xếp hạng, phân tích từ và facet. Với nghiệp vụ cần ràng buộc dữ liệu và giao dịch nhiều bản ghi, giữ nguồn chuẩn ở hệ quản trị phù hợp rồi lập chỉ mục một bản phục vụ tìm kiếm. Xem bài 5.1 và 5.3.
- Dùng explicit mapping cho field thuộc hợp đồng API. Có thể dùng `dynamic: "strict"` để phát hiện tên field lạ ở luồng nhập đã có schema. Nếu đầu vào cố ý có thuộc tính linh hoạt, định nghĩa phần nào được lập chỉ mục và giới hạn số field phát sinh.
- Dùng `refresh=wait_for` ở đường ghi thực sự cần document xuất hiện trong kết quả ngay sau khi API trả về. Nhập hàng loạt nên gom batch để giảm số lượt đợi và giữ thông lượng ghi.

### Hiểu lầm thường gặp

- `match` mặc định có thể khớp một phần các từ đã phân tích. Để yêu cầu đủ các từ trong ví dụ, dùng `operator: "and"`. Để xét vị trí và thứ tự, dùng `match_phrase` với cấu hình phù hợp.
- Kiểu của field đã có và `analyzer` lúc index không đổi tại chỗ. Tạo index với mapping mới, reindex và chuyển alias khi đã kiểm tra. Một số tham số như `search_analyzer` có thể cập nhật theo quy tắc của API. Thêm multi-field cũng được, nhưng dữ liệu cũ phải được lập chỉ mục lại để có giá trị ở field con. Quy trình chuyển xem bài 5.5. [Elastic 8.19, update mapping](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/indices-put-mapping.html), [Elastic, search_analyzer](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/search-analyzer)

## internals

Theo dõi một lần ghi tên `Oak Chair` và lượt tìm `chair` trên Elasticsearch 8.19. Bảng tách đường ghi và đường đọc để thấy mapping tác động ở cả hai phía.

| Bước | Cơ chế trong Elasticsearch và Lucene | Dấu hiệu kiểm tra |
|---|---|---|
| 1. Định tuyến ghi | Elasticsearch dùng routing để xác định shard rồi chuyển thao tác ghi tới primary | Kiểm tra index thực, `_id` và routing khi đọc lại |
| 2. Xử lý field | Mapping chọn kiểu field. Analyzer sinh term cho `title` và field con `title.raw` được lập chỉ mục độc lập theo kiểu `keyword` | Dùng `_mapping` và `_analyze` để kiểm cấu hình và token |
| 3. Ghi thao tác | Primary xử lý document trong Lucene, ghi thao tác vào translog rồi chuyển thao tác tới replica trong tập in-sync. Mỗi replica thực thi ghi cục bộ. Với mặc định `index.translog.durability=request`, acknowledgement chờ translog được fsync và commit trên primary cùng các replica được phân bổ. [Elastic 8.19, Reading and writing documents](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/docs-replication.html) | Request có thể thành công trước khi `_search` thấy thay đổi |
| 4. Refresh | Searcher mở view có các segment mới để `_search` sử dụng | Tìm đúng `_id` qua `_search` sau refresh để kiểm khả năng hiển thị |
| 5. Query trên shard | Điều phối gửi truy vấn tới một bản sao của mỗi shard cần tìm. Full-text query phân tích input, đọc postings và thu top hits của shard | `_explain` giải thích cách một document khớp và được tính điểm |
| 6. Gộp và fetch | Node điều phối gộp top hits và lấy dữ liệu cho các hit cần trả về | Đối chiếu `_score`, thứ tự và `_source` ở response |

Lucene segment có cấu trúc postings riêng. Với `text` mặc định, thông tin vị trí giúp xử lý phrase query. Điểm BM25 mặc định tính đến tần suất term trong document, độ hiếm của term trong tập thống kê và độ dài trường. Với `query_then_fetch` mặc định, thống kê dùng ở bước chấm điểm là thống kê cục bộ trên shard, nên cách chia dữ liệu có thể ảnh hưởng điểm. [Elastic 8.19, similarity](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/index-modules-similarity.html), [Elastic 8.19, Search API](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/search-search.html)

`GET /index/_doc/id` mặc định đọc theo chế độ realtime và có thể thấy document trước `_search`. Refresh làm các thay đổi có thể tìm được. Flush tạo Lucene commit và bắt đầu thế hệ translog mới, giúp giới hạn phần log phải phát lại lúc phục hồi. Elasticsearch tự flush. Dùng chính sách refresh để điều khiển khả năng tìm thấy document sau khi ghi. [Elastic 8.19, GET API](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/docs-get.html), [Elastic, translog](https://www.elastic.co/docs/reference/elasticsearch/index-settings/translog), [Elastic v8, Flush API](https://www.elastic.co/docs/api/doc/elasticsearch/v8/operation/operation-indices-flush)

### Mô hình đơn giản hóa và implementation thực tế

Mô hình JS bên dưới dùng `Map<term, Set<id>>` và tách từ ASCII bằng regex. Nó mô tả phép giao postings, bỏ qua vị trí từ, tần suất, xóa, merge và phân phối shard. Lucene ghi nhiều cấu trúc theo từng segment. Elasticsearch bổ sung mapping, routing, replication và Query DSL ở lớp trên. Hành vi của analyzer `standard`, nhất là dấu và ranh giới từ Unicode, cần kiểm bằng `_analyze` của phiên bản đang dùng.

## workflow

```flow
title: Từ dữ liệu nguồn đến hit tìm kiếm
Chọn mapping | Đặt title là text và chọn keyword cho mã SKU.
Phân tích lúc ghi | Analyzer tách tiêu đề thành các term được ghi vào index.
Mở view tìm kiếm | Refresh giúp searcher thấy thay đổi mới trên shard.
Phân tích câu tìm | Match tạo term truy vấn theo search analyzer của field.
Lọc và xếp hạng | Filter chọn tập đủ điều kiện và truy vấn nội dung tính điểm.
Gộp và trả hit | Node điều phối gộp kết quả rồi lấy dữ liệu của các hit cần trả.
```

Đọc theo hai nửa. Ba bước đầu diễn ra ở đường ghi. Ba bước cuối diễn ra ở mỗi lượt tìm kiếm. Trong simulator `inverted-index`, chọn một term xuất hiện ở nhiều document và một term chỉ có ở một phần trong số đó. Viết ra hai posting list, đoán phép giao và phép hợp rồi đối chiếu với danh sách hit. Với Elasticsearch thật, làm lại bằng `match` có `operator: "and"` và `"or"` rồi kiểm token của field bằng `_analyze`.

## code

### Ví dụ 1: Giao postings để tìm tài liệu chứa hai từ

Mô hình JS dưới đây lập chỉ mục cho ba tên ASCII và tìm ứng viên cho `oak chair`.

```js run
const documents = [["A", "Oak Chair"], ["B", "Steel Chair"], ["C", "Oak Desk"]];
const tokenize = (text) => text.toLowerCase().match(/[a-z]+/g) ?? [];
const postings = new Map();
for (const [id, title] of documents) {
  for (const term of tokenize(title)) {
    if (!postings.has(term)) postings.set(term, new Set());
    postings.get(term).add(id);
  }
}

const [first, second] = tokenize("oak chair").map((term) => postings.get(term));
console.log("oak:", [...first].join(","));
console.log("chair:", [...second].join(","));
console.log("AND:", [...first].filter((id) => second.has(id)).join(","));
```
```output
oak: A,C
chair: A,B
AND: A
```

Vòng lặp ghi `A` vào hai posting list. Lượt tìm lấy hai danh sách bằng token đã chuẩn hóa rồi chỉ giữ ID có mặt ở cả hai.

**Lỗi thường gặp** Dùng phép hợp rồi kỳ vọng mọi hit đều chứa đủ hai từ.

**Ứng dụng production** Khi nhiều kết quả chỉ khớp một từ, kiểm `operator` và `minimum_should_match` trước khi chỉnh boost.

### Ví dụ 2: Dựng fixture với hai cách lập chỉ mục cho title

Các block `http` dùng cú pháp Kibana Dev Tools Console trên Elasticsearch 8.19. Chạy lần lượt với tên index chưa tồn tại trong cluster học tập. Index này cũng là fixture cho các case bên dưới.

```http
PUT /study-54-catalog
{
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "title": { "type": "text", "analyzer": "standard", "fields": { "raw": { "type": "keyword" } } },
      "status": { "type": "keyword" },
      "in_stock": { "type": "boolean" }
    }
  }
}

PUT /study-54-catalog/_doc/A?refresh=true
{"title":"Oak Chair","status":"active","in_stock":true}

PUT /study-54-catalog/_doc/B?refresh=true
{"title":"Steel Chair","status":"active","in_stock":false}

PUT /study-54-catalog/_doc/C?refresh=true
{"title":"Oak Chair","status":"draft","in_stock":true}

POST /study-54-catalog/_analyze
{"field":"title","text":"Oak Chair"}

GET /study-54-catalog/_search
{"query":{"term":{"title.raw":"Oak Chair"}}}
```

`_analyze` trả `oak` và `chair` cho `title`. Lệnh `term` trên `title.raw` khớp `A` và `C` vì field con lập chỉ mục cả giá trị `Oak Chair` thành một term. Field con được tạo từ cùng giá trị trong `_source`. Các lần ghi ép refresh để fixture dùng được ngay.

**Lỗi thường gặp** Đọc `title.raw` trong `_source` và bỏ sót việc field con vẫn tồn tại trong mapping.

**Ứng dụng production** Chốt field dùng cho tìm kiếm, sort và facet ngay khi thống nhất hợp đồng với frontend.

### Ví dụ 3: Tìm theo tên, lọc trạng thái, ưu tiên cụm từ

Hiện sản phẩm active có chữ `chair`, đồng thời ưu tiên cụm `oak chair`.

```http
GET /study-54-catalog/_search
{
  "query": {
    "bool": {
      "must": [{"match":{"title":"Chair"}}],
      "filter": [{"term":{"status":"active"}}],
      "should": [{"match_phrase":{"title":{"query":"oak chair","boost":2}}}]
    }
  }
}
```

Kết quả mong đợi là `A` rồi `B`. Hai document active có `chair` và tên dài bằng nhau. `A` khớp thêm phrase nên có điểm cao hơn. `C` qua điều kiện nội dung nhưng bị loại bởi trạng thái. Trong truy vấn này `should` là tùy chọn vì đã có `must` và `filter`.

**Lỗi thường gặp** Đặt `minimum_should_match: 1` trong khi phrase chỉ là ưu tiên. Khi đó `B` bị loại khỏi kết quả.

**Ứng dụng production** Kiểm fixture có hit được ưu tiên, hit đủ điều kiện nhưng điểm thấp hơn và document đúng tên nhưng bị bộ lọc loại.

### Ví dụ 4: Đối chiếu phân tích tiền tố ở hai đầu

Thử riêng hai bước với tokenizer chuẩn và edge n-gram từ 2 đến 10 ký tự. `_analyze` ở ví dụ này dùng cấu hình inline, độc lập với `study-54-catalog`.

```http
POST /_analyze
{
  "tokenizer":"standard",
  "filter":["lowercase",{"type":"edge_ngram","min_gram":2,"max_gram":10}],
  "text":"Chair"
}

POST /_analyze
{"analyzer":"standard","text":"Cha"}
```

Kết quả mong đợi lần lượt là `ch`, `cha`, `chai`, `chair` và `cha`. Nếu cấu hình field lúc index theo bước đầu, `match` dùng `standard` lúc search có thể tra đúng term `cha`. Với cấu hình này, một token truy vấn dài hơn `max_gram` không có term tiền tố dài tương ứng trong index. Giới hạn áp dụng cho từng token, kể cả khi truy vấn có nhiều từ. [Elastic 8.19, edge n-gram token filter](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/analysis-edgengram-tokenfilter.html)

**Lỗi thường gặp** Dùng lại n-gram lúc search rồi gặp nhiều kết quả chỉ chung tiền tố rất ngắn.

**Ứng dụng production** Kiểm cả truy vấn ngắn nhất và từ dài nhất theo yêu cầu autocomplete. Cân nhắc field full-text riêng nếu vẫn cần tìm từ đầy đủ.

## comparison

| Cách lập chỉ mục hoặc truy vấn | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `text` + `match` | Tìm theo token, hỗ trợ xếp hạng theo nội dung | Kết quả phụ thuộc analyzer và quy tắc khớp nhiều token | Ô tìm tên hoặc mô tả |
| `keyword` + `term` trong `filter` | Kiểm tra chính xác giá trị đã lập chỉ mục, không đóng góp điểm | Cần thống nhất quy tắc chuẩn hóa chữ hoa và khoảng trắng | SKU, trạng thái, bộ lọc được chọn từ facet |
| Multi-field `text` + `keyword` | Cùng giá trị nguồn phục vụ cả full-text và sort hoặc facet | Tăng kích thước index và cần backfill nếu bổ sung về sau | Tên thương hiệu hoặc tên sản phẩm cần hai cách tra |
| `match_phrase` trong `should` | Ưu tiên từ đi cùng nhau đúng vị trí | Kết quả đảo thứ tự từ có thể mất phần điểm ưu tiên | Tăng thứ hạng cho cụm từ mà người dùng nhập |

## questions

### Q: Elasticsearch là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Elasticsearch là công cụ tìm kiếm và phân tích phân tán. Tôi đưa document JSON vào index, rồi dùng Query DSL để tìm theo nội dung, lọc điều kiện hoặc tính aggregation. Với danh mục, tôi dùng nó để phục vụ tìm kiếm và lấy facet.

**Sâu:** Elasticsearch phân phối dữ liệu bằng shard, mỗi bản sao shard có chỉ mục Lucene. Node điều phối gộp kết quả từ các shard cần tìm. **Bẫy follow-up.** Nếu API vừa ghi xong, hãy phân biệt cam kết của thao tác ghi với lúc `_search` bắt đầu thấy thay đổi.

### Q: Inverted index là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Nó là cấu trúc tra ngược từ term đến danh sách document chứa term. Ví dụ `oak` xuất hiện ở A và C, còn `chair` ở A và B. Nếu cần cả hai từ, tôi lấy giao hai danh sách và được A.

**Sâu:** Tùy cấu hình, postings còn chứa tần suất hoặc vị trí. Vị trí cho phép xét quan hệ giữa các term trong phrase query. **Bẫy follow-up.** Giao hai danh sách chỉ chứng minh hai term cùng xuất hiện. Nó chưa chứng minh chúng liền nhau hoặc đúng thứ tự.

### Q: text và keyword khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** `text` phân tích văn bản thành token để tìm nội dung. `keyword` thường giữ nguyên cả giá trị để khớp chính xác, sort hoặc tạo facet. Nếu tên sản phẩm cần cả hai, tôi tạo một field `text` và một field con `keyword`.

**Sâu:** `title.raw` là một field được lập chỉ mục riêng từ cùng giá trị `title`. Sort và aggregation thường lấy doc values của field con. **Bẫy follow-up.** Thêm field con sau khi đã ghi dữ liệu vẫn cần lập chỉ mục lại các document cũ thì chúng mới có giá trị để sort và aggregate.

### Q: Analyzer là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Analyzer biến văn bản thành token. Nó có thể sửa đầu vào bằng character filter, tách qua một tokenizer, rồi chỉnh token bằng token filter. Tôi kiểm token ở cả lúc index và lúc search nếu một câu tìm không khớp.

**Sâu:** Token lúc index đi vào cấu trúc tìm kiếm. Token lúc search được dùng để xây truy vấn full-text. Ví dụ edge n-gram tạo tiền tố vào index và analyzer truy vấn giữ nguyên từ người dùng gõ sau khi chuẩn hóa. **Bẫy follow-up.** Đổi search analyzer chỉ thay cách xử lý truy vấn. Các term đã ghi giữ nguyên.

### Q: match và term khác nhau thế nào?
> type: practical | difficulty: middle | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** `match` phân tích đầu vào khi tìm trên field `text`. `term` tìm đúng một term đã lập chỉ mục, nên tôi hay dùng với SKU hoặc trạng thái kiểu `keyword`. Với `Oak Chair` trên field `text` dùng `standard`, tôi chọn `match`.

**Sâu:** `term` với `Oak Chair` sẽ không trúng field `text` của fixture vì chỉ có `oak` và `chair`. `term` với `chair` vẫn trúng. **Bẫy follow-up.** Với `keyword` có normalizer, Elasticsearch cũng áp dụng normalizer của field ở truy vấn `term`, dù truy vấn đó vẫn là term-level.

### Q: Query context và filter context khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Query context dùng để tìm document và tính mức độ liên quan. Filter context chỉ quyết định document có qua điều kiện hay không. Tôi đặt tên sản phẩm vào truy vấn chấm điểm và đặt trạng thái bắt buộc vào `filter`.

**Sâu:** Trong `bool`, `must` ở query context thường tham gia chấm điểm. `filter` và `must_not` bỏ qua điểm và các clause lọc có thể đủ điều kiện cache. **Bẫy follow-up.** Chuyển `match` vào `filter` vẫn phân tích văn bản. Thao tác chuyển context bỏ phần chấm điểm, còn kiểu query quyết định cách khớp.

### Q: Refresh và flush khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Refresh giúp `_search` thấy thay đổi mới. Flush tạo một commit của Lucene và bắt đầu thế hệ translog mới để phục hồi hiệu quả hơn. Nếu màn hình vừa lưu cần tìm lại ngay, tôi xem chính sách refresh của request ghi.

**Sâu:** Ghi thành công, search visibility và Lucene commit là các mốc khác nhau. Với durability mặc định, translog giúp khôi phục các thao tác đã được xác nhận dù chưa có Lucene commit mới. **Bẫy follow-up.** `GET` theo ID mặc định là realtime, nên GET thành công chưa chứng minh `_search` đã thấy document.

### Q: Đổi mapping của field đã có được không?
> type: follow-up | difficulty: middle | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Tôi không thể đổi field `text` hiện hữu thành `keyword` tại chỗ. Tôi tạo index với mapping mới, reindex dữ liệu, kiểm tra rồi đổi alias. Nếu chỉ cập nhật một tham số được API hỗ trợ, tôi kiểm tài liệu của tham số đó.

**Sâu:** Field type và analyzer lúc index quyết định dữ liệu đã được ghi vào Lucene, nên sửa cấu hình không thể tái tạo term cũ. **Bẫy follow-up.** Nếu index còn nhận ghi trong lúc reindex, cần xử lý phần ghi phát sinh và delete trước khi chuyển alias. Xem bài 5.5 cho trình tự cutover.

### Q: Vì sao bật bộ lọc còn hàng mà kết quả vẫn có sản phẩm hết hàng?
> type: production | difficulty: middle | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Tôi sẽ xem request thực tế để biết điều kiện còn hàng nằm ở `filter` hay `should`. Nếu nó nằm ở `should` cùng một filter trạng thái, nó có thể chỉ tăng điểm. Tôi sẽ đưa nó vào `filter` nếu nghiệp vụ bắt buộc.

**Sâu:** Khi `bool` đã có `must` hoặc `filter`, mặc định `minimum_should_match` là `0`. **Bẫy follow-up.** Tăng ngưỡng lên `1` vẫn sai nếu còn `should` khác có thể thay thế điều kiện còn hàng. Đặt trực tiếp điều kiện bắt buộc vào `filter` thể hiện đúng hợp đồng.

### Q: Cùng chứa một từ khóa, vì sao hai document có điểm BM25 khác nhau?
> type: follow-up | difficulty: senior | priority: P1 | skills: elasticsearch | project: -

**Ngắn:** BM25 xét cả tần suất của từ trong document, độ hiếm của từ và độ dài field. Tôi sẽ chạy `_explain` trên hai document với cùng query, xem phần nào tạo chênh lệch rồi mới quyết định có chỉnh boost hay không.

**Sâu:** Tần suất có hiệu ứng bão hòa, nên lặp từ gấp đôi không làm toàn bộ điểm tăng gấp đôi. **Bẫy follow-up.** Mặc định thống kê liên quan đến chấm điểm được tính theo shard. Khi so fixture ở hai index, kiểm cả dữ liệu, analyzer, similarity và cách chia shard.

## cases

### Case: Ô tìm tên gửi nguyên cụm vào term query
> group: search | tech: elasticsearch | priority: P0 | project: -

#### Scenario
Case minh họa: Thanh tìm danh mục gửi `Oak Chair` vào field `title` do dùng lại bộ dựng request từ ô lọc SKU.

#### Symptom
Không có hit dù fixture có hai document mang tên `Oak Chair`.

#### Root Cause
`term` tìm chuỗi `Oak Chair` như một term. Field `title` dùng `standard` nên postings ở đó chỉ có `oak` và `chair` cho tên này.

#### Reproduction
Chạy fixture ở ví dụ 2 rồi chạy mỗi truy vấn. Bản lỗi trả 0 hit. Bản sửa trả `A` và `C`, theo thứ tự bất kỳ nếu điểm bằng nhau.

#### Debugging
Đọc trường và kiểu query trong payload thực. Gọi `_analyze` với `field: "title"` và so token trả về với giá trị trong clause `term`.

#### Tools
Kibana Dev Tools, `_mapping`, `_analyze` và `_explain/A` để kiểm document đã biết.

#### Solution
Dùng `match` cho input full-text và đặt `operator: "and"` theo yêu cầu tìm đủ từ. Giữ nguyên field và input.

#### Code Before
```http
GET /study-54-catalog/_search
{"query":{"term":{"title":{"value":"Oak Chair"}}}}
```

#### Code After
```http
GET /study-54-catalog/_search
{"query":{"match":{"title":{"query":"Oak Chair","operator":"and"}}}}
```

#### Trade-off
`and` tăng độ chặt với câu tìm nhiều từ. Nếu cần khớp đúng cả tên, kể cả thứ tự và giá trị đầy đủ, hãy chọn điều kiện trên `title.raw` theo quy tắc chuẩn hóa tên.

#### Prevention
Fixture gồm một tên có hai từ, một tên chỉ chung một từ và một tên đảo thứ tự để kiểm đúng hợp đồng.

#### Interview Answer
Tôi sẽ kiểm token của `title` trước. Với tên này, index có `oak` và `chair`, nên `term` tra cả chuỗi sẽ trượt. Tôi dùng `match` với `and` vì ô tìm cần đủ hai từ.

### Case: Bộ lọc còn hàng chỉ tăng điểm cho sản phẩm
> group: search | tech: elasticsearch | priority: P0 | project: -

#### Scenario
Case minh họa: Khi khách bật «chỉ còn hàng», API thêm điều kiện tồn kho vào `should` của truy vấn đã lọc trạng thái.

#### Symptom
Fixture vẫn trả `B` là sản phẩm đã hết hàng, dù `A` được ưu tiên ở phía trên.

#### Root Cause
`should` tùy chọn khi `bool` đã có `filter`. Document `B` chỉ cần qua điều kiện `status=active` để có mặt trong kết quả.

#### Reproduction
Dùng fixture ở ví dụ 2. Chạy hai request độc lập. Truy vấn đầu cho tập ID `A, B`, truy vấn sau chỉ còn `A`.

#### Debugging
So danh sách hit với `in_stock` trong `_source` và chạy `_explain/B` cho request lỗi. Kiểm `minimum_should_match` cùng các clause cấp `bool` đó.

#### Tools
Dev Tools, payload đã gửi và `_explain` cho document hết hàng.

#### Solution
Dời `term` kiểm `in_stock` vào cùng danh sách `filter` với điều kiện `status`.

#### Code Before
```http
GET /study-54-catalog/_search
{
  "query": {"bool": {
    "filter": [{"term":{"status":"active"}}],
    "should": [{"term":{"in_stock":true}}]
  }}
}
```

#### Code After
```http
GET /study-54-catalog/_search
{
  "query": {"bool": {
    "filter": [{"term":{"status":"active"}}, {"term":{"in_stock":true}}]
  }}
}
```

#### Trade-off
Filter giảm tập kết quả theo đúng yêu cầu của công tắc. Nếu luồng khác cho phép đặt hàng trước và muốn ưu tiên hàng sẵn, luồng đó cần giữ điều kiện tồn kho mềm.

#### Prevention
Kiểm toàn bộ danh sách trả về ở cả hai trạng thái công tắc. Nhìn riêng hit đầu sẽ bỏ sót lỗi này.

#### Interview Answer
Tôi sẽ xem API gắn công tắc vào clause nào. `should` ở đây chỉ cộng điểm, nên hàng hết vẫn có thể lọt vào trang. Tôi chuyển điều kiện vào `filter` rồi kiểm cả `A` và `B`.

### Case: Facet mới chỉ đếm các thương hiệu được ghi sau khi đổi mapping
> group: search | tech: elasticsearch | priority: P1 | project: -

#### Scenario
Case minh họa: Một danh mục thêm `brand.raw` kiểu `keyword` để tạo facet cho field `brand` vốn là `text`. Màn hình bật facet ngay sau khi cập nhật mapping.

#### Symptom
Bucket `North Oak` có `doc_count` bằng `1` dù hai document trong `_source` đều có thương hiệu đó.

#### Root Cause
Document ghi trước lúc thêm multi-field chưa có giá trị `brand.raw` trong index. Aggregation chỉ đọc giá trị field con đã được lập chỉ mục.

#### Reproduction
Chạy các request dựng fixture dưới đây trên một tên index chưa tồn tại. `A` được ghi trước khi thêm field con và `B` được ghi sau. Chạy Before rồi After. Bucket `North Oak` tăng từ `1` lên `2` sau khi lập chỉ mục lại document cũ.

```http
PUT /study-54-facets
{"mappings":{"properties":{"brand":{"type":"text"}}}}

PUT /study-54-facets/_doc/A?refresh=true
{"brand":"North Oak"}

PUT /study-54-facets/_mapping
{"properties":{"brand":{"type":"text","fields":{"raw":{"type":"keyword"}}}}}

PUT /study-54-facets/_doc/B?refresh=true
{"brand":"North Oak"}
```

#### Debugging
Lấy hai document theo ID để so `_source.brand`, rồi dùng `exists` trên `brand.raw`. Nếu mapping đã có field con nhưng chỉ document mới khớp `exists`, kiểm tiến độ backfill.

#### Tools
Dev Tools, `_mapping`, `exists` query và `doc_count` của bucket.

#### Solution
Dùng `_update_by_query` để Elasticsearch lập chỉ mục lại `A` theo mapping mới mà giữ nguyên `_source`. Đợi refresh trước khi chạy lại cùng aggregation. [Elastic 8.19, update mapping](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/indices-put-mapping.html)

#### Code Before
```http
GET /study-54-facets/_search
{"size":0,"aggs":{"brands":{"terms":{"field":"brand.raw"}}}}
```

#### Code After
```http
POST /study-54-facets/_update_by_query?refresh=true
{"query":{"ids":{"values":["A"]}}}

GET /study-54-facets/_search
{"size":0,"aggs":{"brands":{"terms":{"field":"brand.raw"}}}}
```

#### Trade-off
Backfill tại chỗ giữ được tên index nhưng tạo tải ghi và có thể gặp version conflict khi dữ liệu đổi đồng thời. Với lô lớn, giới hạn tốc độ, kiểm các dòng lỗi và chỉ bật facet khi đã đối soát đủ dữ liệu.

#### Prevention
Test với một document có sẵn trước thay đổi mapping và một document ghi sau thay đổi. Kiểm cả số hit của `exists` lẫn số lượng trong facet.

#### Interview Answer
Nếu facet thiếu dữ liệu cũ, tôi sẽ kiểm giá trị của field con trên hai document được ghi trước và sau lúc thêm mapping. Ở đây chỉ document mới có `brand.raw`. Tôi backfill dữ liệu cũ rồi đối soát lại số đếm.

### Case: Ô tìm vừa lưu vẫn dùng view cũ của shard
> group: state | tech: elasticsearch | priority: P0 | project: -

#### Scenario
Case minh họa: Fixture tắt refresh định kỳ để tái hiện đường API ghi sản phẩm rồi UI tìm lại ngay bằng `_search`.

#### Symptom
Request ghi thành công và GET theo ID đọc được `D`. `_search` theo ID vẫn trả 0 hit.

#### Root Cause
Thao tác ghi dùng `refresh=false` và shard chưa được refresh. Tìm kiếm vẫn đọc view cũ. GET theo ID mặc định dùng đường realtime.

#### Reproduction
Sau ví dụ 2, gửi `PUT /study-54-catalog/_settings` với body `{"index":{"refresh_interval":"-1"}}`. Chạy cả nhóm Before trước, rồi cả nhóm After, tránh tác vụ refresh khác trên fixture. Trước sửa, lần search trả 0 hit với ID `D` mới. Sau sửa, nó trả `D`. Kết thúc bài tập, khôi phục mặc định bằng `PUT /study-54-catalog/_settings` với body `{"index":{"refresh_interval":null}}`.

#### Debugging
Đối chiếu trạng thái PUT, GET theo ID và ID trong hit của `_search`. Kiểm `refresh_interval` khi lần chạy tích hợp chờ mãi không thấy thay đổi.

#### Tools
Dev Tools, API settings và ba request dưới đây để tách đường ghi, đọc realtime và tìm kiếm.

#### Solution
Trong fixture đã tắt refresh định kỳ, dùng `refresh=true` để buộc cập nhật khả năng tìm thấy cho shard bị tác động.

#### Code Before
```http
PUT /study-54-catalog/_doc/D?refresh=false
{"title":"Pine Stool","status":"draft","in_stock":true}

GET /study-54-catalog/_doc/D

GET /study-54-catalog/_search
{"query":{"ids":{"values":["D"]}}}
```

#### Code After
```http
PUT /study-54-catalog/_doc/D?refresh=true
{"title":"Pine Stool","status":"draft","in_stock":true}

GET /study-54-catalog/_doc/D

GET /study-54-catalog/_search
{"query":{"ids":{"values":["D"]}}}
```

#### Trade-off
Ép refresh mỗi lần ghi có thể làm tăng số segment nhỏ và chi phí merge. Khi refresh định kỳ đang bật, cân nhắc `refresh=wait_for` ở đường cần đọc ngay. Khi đã tắt refresh định kỳ, `wait_for` có thể chờ tới lúc một hoạt động khác kích hoạt refresh. [Elastic, refresh parameter](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/refresh-parameter)

#### Prevention
Trong test tích hợp, dùng chính sách refresh tường minh cho fixture. Kiểm search visibility với đúng endpoint được UI gọi.

#### Interview Answer
Tôi sẽ dùng một ID mới để thử cả GET lẫn `_search`. Nếu GET thấy và search chưa thấy, tôi kiểm refresh trước. Tùy yêu cầu hiển thị và tải ghi, tôi mới chọn đợi refresh hay để danh sách cập nhật sau.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Elasticsearch | Technical Skills + Experience | Smart Hub | Chuyển backend visual search từ OpenSearch sang Elasticsearch bằng AI coding agents với các bước kiểm tra đã xác định. | Có minh chứng dự án | Dẫn chứng cho việc chuyển backend. Mapping, analyzer, DSL và các ca trong bài là kiến thức bổ trợ phỏng vấn. |

## english

### EN: How does a search engine find documents for two terms?

**VI:** Công cụ tìm kiếm tìm document cho hai term bằng cách nào?

**Answer:** It looks up the posting list for each term. If both terms are required, it keeps the documents that appear in both lists.

**Answer VI:** Nó tra posting list của từng term. Nếu cần cả hai term, nó giữ các document xuất hiện trong cả hai danh sách.

**Vocabulary:** appear /əˈpɪr/ xuất hiện, required /rɪˈkwaɪɚd/ bắt buộc

**Grammar:** `Both + danh từ số nhiều` trong `both lists` chỉ cả hai danh sách.

### EN: Which field type would you use for a product code?

**VI:** Bạn sẽ dùng field type nào cho mã sản phẩm?

**Answer:** I would use a `keyword` field. It can store the code as one term for an exact lookup.

**Answer VI:** Tôi sẽ dùng field `keyword`. Field này có thể lưu mã thành một term để tra chính xác.

**Vocabulary:** exact /ɪɡˈzækt/ chính xác, lookup /ˈlʊkˌʌp/ thao tác tra cứu

**Grammar:** `As one term` mô tả dạng biểu diễn của mã.

### EN: Why may the tokens differ between indexing and search?

**VI:** Vì sao token lúc lập chỉ mục và lúc tìm kiếm có thể khác nhau?

**Answer:** The field can use a different analyzer for search. For autocomplete, the index can store prefixes while the query keeps the word the user typed.

**Answer VI:** Field có thể dùng analyzer riêng lúc tìm. Với autocomplete, index có thể lưu các tiền tố trong khi query giữ từ người dùng đã gõ.

**Vocabulary:** prefix /ˈpriˌfɪks/ tiền tố, typed /taɪpt/ đã gõ

**Grammar:** `While` nối hai mệnh đề mô tả cách xử lý ở hai bước.

### EN: Where would you put an active-product rule in a bool query?

**VI:** Bạn đặt điều kiện chỉ lấy sản phẩm active ở đâu trong `bool` query?

**Answer:** I would put it in `filter`. It decides which products can appear. The filter itself adds no score.

**Answer VI:** Tôi sẽ đặt điều kiện trong `filter`. Nó quyết định sản phẩm nào được xuất hiện. Điều kiện lọc không cộng điểm.

**Vocabulary:** rule /rul/ quy tắc, score /skɔr/ điểm

**Grammar:** `Itself` nhấn mạnh chính điều kiện lọc.

### EN: Why can a new document be visible by ID before search finds it?

**VI:** Vì sao có thể đọc document mới theo ID trước khi search tìm thấy nó?

**Answer:** A get request by ID is real-time by default. A search uses a view of the index that changes on refresh.

**Answer VI:** Request GET theo ID mặc định là realtime. Search dùng một view của index được cập nhật khi refresh.

**Vocabulary:** visible /ˈvɪzəbəl/ thấy được, refresh /rɪˈfrɛʃ/ làm mới

**Grammar:** `That changes on refresh` bổ nghĩa cho `a view of the index`.

### EN: How would you check why one document ranks above another?

**VI:** Bạn sẽ kiểm bằng cách nào để biết vì sao một document xếp trên document khác?

**Answer:** I would run the explain API for two documents with the same query. Then I would compare the clauses and score details for both hits.

**Answer VI:** Tôi sẽ chạy explain API cho hai document dùng cùng query. Sau đó tôi sẽ so clause và chi tiết tính điểm của hai hit.

**Vocabulary:** explain /ɪkˈspleɪn/ giải thích, clause /klɔz/ mệnh đề truy vấn

**Grammar:** `With the same query` diễn tả điều kiện giữ nguyên ở cả hai phép thử.

## quick-review

### Key concepts

- Inverted index nối term với postings theo document. Mapping quyết định mỗi field được lập chỉ mục và đọc theo cách nào.
- `text` cho full-text, `keyword` cho các điều kiện dựa vào toàn bộ giá trị. Multi-field cho phép cùng dữ liệu phục vụ cả hai.

### Mechanisms

- Analyzer lúc index tạo term lưu vào Lucene, analyzer lúc search tạo term truy vấn. Kiểm `field`, analyzer mặc định và override trong request khi hai đầu không khớp.
- `must` trong query context tham gia tìm và chấm điểm. `filter` và `must_not` chỉ xét điều kiện. `should` mặc định là tùy chọn khi có `must` hoặc `filter`.
- Refresh cập nhật view của searcher. Flush tạo Lucene commit và thế hệ translog mới. GET theo ID có thể thấy thay đổi sớm hơn search.

### Common mistakes

- Suy token từ `_source` hoặc dùng `term` với cả câu nhập từ ô tìm tên.
- Thêm multi-field rồi kiểm thử bằng toàn document vừa index, bỏ qua dữ liệu cũ chưa backfill.
- Dùng `should` cho trường bắt buộc hoặc ép refresh từng document của một đợt import lớn.

### Production solutions

- So kết quả `_analyze` ở hai đầu trước khi chỉnh relevance. Dùng `_explain` trên một hit mong đợi để kiểm từng clause.
- Đổi kiểu field bằng index mới, reindex và alias swap sau khi kiểm tra. Để ô tìm có trạng thái rõ ràng nếu mới lưu nhưng dữ liệu cần đợi refresh.

### Interview keywords

- Postings, `search_analyzer`, multi-fields, doc values, BM25, filter context, near real-time, translog.

### Câu hỏi đào sâu

- Kết quả sai vì document thiếu term, vì `bool` loại mất, hay vì shard chưa refresh? Bạn sẽ dùng API nào để loại từng khả năng?
- Khi thêm một facet tên thương hiệu vào index đang chạy, cần kiểm dữ liệu mới và dữ liệu cũ theo trình tự nào?
