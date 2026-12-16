Nếu đổi engine mà API vẫn trả 200, bạn cần kiểm gì để biết dữ liệu, quyền và kết quả tìm kiếm đã chuyển đúng? Bài này đi từ khác biệt giữa OpenSearch và Elasticsearch đến backfill, cutover và đo chất lượng tìm kiếm. Bạn có thể dùng việc chuyển backend visual search trong CV làm điểm xuất phát, rồi trình bày các quyết định kỹ thuật dưới dạng tình huống giả định.

## objectives

- Chỉ ra điểm cần đối chiếu giữa hai engine ở client, security, vector mapping và kNN query.
- Lập được kế hoạch backfill, phát lại cập nhật và delete, chuyển traffic rồi rollback.
- Dùng đúng `_reindex` và `_aliases` cho một lần đổi index trong cùng cluster.
- Giải thích chi phí deep paging và dựng được lượt đọc kế tiếp với `search_after` và PIT.
- Thiết kế được phép đo độ đúng, relevance và latency trước khi tăng traffic sang đích.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| fork | /fɔrk/ | nhánh phát triển từ mã nguồn | Điểm rẽ của hai sản phẩm có chung một phần lịch sử |
| compatibility | /kəmˌpætəˈbɪləti/ | khả năng tương thích | Mức tương thích của API, client, dữ liệu hoặc hành vi ở hai phiên bản |
| embedding | /ɪmˈbɛdɪŋ/ | biểu diễn dạng vector | Dãy số thuộc không gian biểu diễn của mô hình |
| nearest neighbor | /ˈnɪrəst ˈneɪbɚ/ | láng giềng gần nhất | Vector gần truy vấn theo metric đã chọn |
| reindex | /riˈɪndɛks/ | lập chỉ mục lại | Đọc document rồi ghi vào index theo cấu hình đích |
| alias | /ˈeɪliəs/ | tên thay thế | Tên logic trỏ tới một hoặc nhiều index trong cluster |
| backfill | /ˈbækˌfɪl/ | nạp bù dữ liệu có sẵn | Đưa dữ liệu lịch sử vào đích trước khi chuyển luồng chạy |
| cutover | /ˈkʌtˌoʊvɚ/ | chuyển luồng chạy | Thời điểm luồng đọc hoặc ghi bắt đầu dùng đích mới |
| rollback | /ˈroʊlˌbæk/ | quay về cấu hình trước | Khôi phục đường phục vụ với dữ liệu đủ mới |
| point in time | /ˌpɔɪnt ɪn ˈtaɪm/ | view tại một thời điểm | Giữ góc nhìn tương đối ổn định cho chuỗi request tìm kiếm |
| recall | /rɪˈkɔl/ | độ bao phủ | Tỷ lệ kết quả cần tìm đã xuất hiện trong tập trả về |
| tiebreaker | /ˈtaɪˌbreɪkɚ/ | khóa phân định khi bằng nhau | Đảm bảo thứ tự xác định khi một số giá trị sort trùng nhau |

## fundamentals

### WHAT: Chuyển hợp đồng tìm kiếm giữa hai sản phẩm

OpenSearch tách từ Elasticsearch OSS 7.10.2. Hai sản phẩm có chung nền tảng Lucene và nhiều phần Query DSL. Khi chuyển ứng dụng, kiểm khả năng tương thích ở đúng cặp phiên bản đang chạy. Các ví dụ minh họa dưới đây dùng OpenSearch 2.19 và Elasticsearch 8.19. [AWS, Introducing OpenSearch](https://aws.amazon.com/blogs/opensource/introducing-opensearch/), [OpenSearch, language clients](https://docs.opensearch.org/latest/clients/)

### WHY: Request thành công mới chỉ kiểm được một đường chạy

Ở lớp Node.js, `@opensearch-project/opensearch` trả response có `body` trong cách gọi chuẩn. `@elastic/elasticsearch` 8.x trả trực tiếp body theo mặc định, có thể lấy cả metadata bằng `{ meta: true }`. Client chính thức của Elastic còn xác thực sản phẩm mà nó kết nối. Security cũng có hợp đồng riêng. Chẳng hạn, OpenSearch Security có API `/_plugins/_security/api/rolesmapping/{role}`. Elasticsearch có `/_security/role_mapping/{name}` với mô hình cấu hình và quyền riêng. Hãy kiểm CA, phương thức xác thực, quyền index và cả lượt đọc bị từ chối bằng tài khoản của ứng dụng. [OpenSearch, JavaScript client](https://docs.opensearch.org/latest/clients/javascript/index/), [Elastic 8.19, JavaScript client](https://www.elastic.co/guide/en/elasticsearch/client/javascript-api/8.19/client-connecting.html), [OpenSearch 2.19, Security API](https://docs.opensearch.org/2.19/security/access-control/api/), [Elastic 8.19, create role mapping](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/security-api-put-role-mapping.html)

Vector có hợp đồng về số chiều, không gian embedding, metric và cú pháp. OpenSearch 2.19 dùng `knn_vector` với `dimension`, và ví dụ truy vấn lồng `query.knn.<field>.vector`. Elasticsearch 8.19 dùng `dense_vector` với `dims`, và Search API nhận `knn` cấp cao với `field`, `query_vector`, `k`, `num_candidates`. Ngay cả khi dùng cùng dữ liệu vector, thứ tự top-k có thể khác vì cách tìm gần đúng, số ứng viên, bộ lọc và cách tính điểm. [OpenSearch 2.19, k-NN query](https://docs.opensearch.org/2.19/query-dsl/specialized/k-nn/), [Elastic 8.19, kNN search](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/knn-search.html)

### HOW: Nạp dữ liệu, kiểm hợp đồng rồi đổi đường phục vụ

Tạo index đích với mapping, analyzer, setting và quyền đã kiểm. `_reindex` trong Elasticsearch 8.19 đọc `_source` và ghi lại document vào đích. Nó không sao chép sẵn mapping, settings hoặc template. Giữ khóa ổn định để đối chiếu và áp lại cập nhật. Nếu nguồn vẫn nhận ghi, thiết kế mốc snapshot đồng bộ với log thay đổi hoặc tạm dừng ghi để xác định ranh giới. Phát lại cả cập nhật lẫn delete. Trong cùng cluster, dùng một request `_aliases` để đổi alias sau khi đích sẵn sàng. Giữa hai cluster, chuyển endpoint và adapter ở ứng dụng. [Elastic 8.19, Reindex API](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/docs-reindex.html), [Elastic 8.19, aliases](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/aliases.html)

### Khi nào dùng, khi nào không

- Dùng `_reindex` nội bộ khi đổi kiểu field đã lập chỉ mục hoặc thay index analyzer như ở bài 5.4. Giữa OpenSearch và Elasticsearch, thử remote reindex trên đúng version, xác thực và dữ liệu mẫu trước khi chọn. Export rồi Bulk API, hoặc dựng lại từ nguồn chuẩn, cho phép chuyển schema tường minh.
- Dùng `from/size` cho vài trang đầu có giới hạn. Với luồng cuộn sâu, chọn `search_after` và PIT nếu cần giữ cùng view qua các trang. Hợp đồng API cho client xem bài 4.5.
- Cân nhắc kNN gần đúng khi cần giảm chi phí so với chấm điểm chính xác trên cả tập ứng viên. Đo recall và latency trên truy vấn có filter thực tế trước khi chọn tham số.

### Hiểu lầm thường gặp

- Alias swap đổi đích của request trong một cluster. Nó không đồng bộ dữ liệu, cũng không đổi kết nối sang một cluster khác.
- Tổng document bằng nhau vẫn có thể sai ID, mất bản cập nhật hoặc giữ lại document đã xóa. Đối chiếu theo khóa, nội dung có ý nghĩa và các truy vấn chuẩn.
- `_score` giữa hai engine hoặc hai cấu hình vector có thể dùng thang khác nhau. Nếu ứng dụng cần threshold, hiệu chỉnh lại với tập có nhãn thay vì bê nguyên số cũ.

## internals

| Bước | Cơ chế | Điều phải xác nhận |
|---|---|---|
| 1. Cố định ranh giới | Chọn snapshot gắn với mốc log. Nếu tạm dừng ghi, đợi các ghi đang chạy hoàn tất và refresh nguồn trước khi `_reindex` | Biết sự kiện nào nằm trong bản nạp đầu và sự kiện nào phải phát lại |
| 2. Backfill | Đọc document, chuyển kiểu nếu cần, ghi bằng ID nghiệp vụ ổn định. Mapping đích dựng postings hoặc chỉ mục vector mới | Ghi nhận lỗi từng item, kiểm dữ liệu nguồn còn đủ để dựng lại |
| 3. Bắt kịp thay đổi | Áp các sự kiện sau mốc, kể cả delete. Tôn trọng thứ tự theo ID hoặc dùng version nguồn và giữ dấu xóa đủ lâu để chặn bản cũ | Độ trễ cập nhật đã đạt ngưỡng để chuyển. Sau lần chặn ghi cuối, đích đã áp tới mốc cuối |
| 4. Kiểm đích | Đợi search visibility rồi đối chiếu khóa, giá trị, query, quyền và tải | Tài khoản ứng dụng đọc đúng tài liệu, lỗi từng item đã xử lý |
| 5. Cutover | Đổi alias nội bộ hoặc chuyển client và endpoint qua đích | Theo dõi traffic đọc lẫn ghi thực, các request đang chạy và mốc dữ liệu cuối |
| 6. Cửa sổ rollback | Giữ môi trường cũ cùng khả năng bắt kịp các ghi mới hoặc rebuild | Xác nhận dữ liệu cũ đủ mới trước khi phục vụ lại |

Ở Elasticsearch 8.19, `_reindex` với một slice đọc snapshot tìm kiếm tại lúc bắt đầu. Khi chia nhiều slice, mỗi slice lấy snapshot riêng ở thời điểm gần nhau. `_reindex` không tiếp tục theo các lần ghi mới. Đích mặc định dùng version nội bộ và có thể ghi đè cùng ID. `op_type: "create"` chỉ tạo ID còn thiếu, document đã có gây version conflict. `conflicts: "proceed"` chỉ đổi cách xử lý version conflict. Vẫn phải đọc `failures`, `version_conflicts` và các counter liên quan. Với remote reindex, cấu hình quyền, host được phép kết nối, TLS và batch phù hợp. Giữ giới hạn tải hoặc throttle để tránh làm nghẽn luồng đang phục vụ. [Elastic 8.19, Reindex API](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/docs-reindex.html)

Deep paging với `from+size` buộc mỗi shard giữ đủ ứng viên cho cả phần bỏ qua. Ví dụ `from=9000, size=100` có thể yêu cầu mỗi shard thu tới 9100 hit trước khi node điều phối gộp kết quả. Elasticsearch mặc định giới hạn cửa sổ ở 10.000. `search_after` bắt đầu sau tuple sort của hit cuối. PIT giữ view qua nhiều request và Elasticsearch thêm `_shard_doc` làm tiebreaker trong PIT. Giữ nguyên query và sort, chuyển tiếp toàn bộ `hit.sort` và dùng PIT ID mới nhất mà response trả. Đóng PIT khi xong. PIT sống lâu có thể giữ segment và tăng tài nguyên cho cluster. [Elastic 8.19, paginate search results](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/paginate-search-results.html)

### Mô hình đơn giản hóa và implementation thực tế

Các block JS mô phỏng bằng mảng đã sắp cho thứ tự phân trang, `Map` cho đích đã backfill và tập ID cho phép đo recall. Trong engine thật, backfill chạy theo batch, có thể lỗi một phần và chịu áp lực từ shard. PIT giữ search context của các shard liên quan. Với ANN (tìm láng giềng gần nhất theo phương pháp gần đúng), recall và chi phí còn phụ thuộc thuật toán như HNSW, dữ liệu, filter và số ứng viên.

## workflow

```flow
title: Từ chuẩn bị đích đến chuyển luồng tìm kiếm
Chốt hợp đồng | Ghi phiên bản, truy vấn, kiểu field và quyền mà ứng dụng cần.
Tạo index đích | Cài analyzer và vector mapping rồi ghi fixture nhỏ.
Nạp bản ban đầu | Đọc dữ liệu tại mốc đã chọn và backfill theo ID ổn định.
Bắt kịp thay đổi | Phát lại cập nhật và delete tới mốc chặn ghi cuối.
Kiểm trước khi chuyển | So dữ liệu và quyền, đo top k cùng thời gian phản hồi.
Mở traffic tại đích | Chuyển từng phần lưu lượng nếu có thể và quan sát lỗi.
Đóng cửa sổ rollback | Chỉ dừng nguồn cũ khi đạt tiêu chí đã thống nhất.
```

Lệch tập ID thì quay lại so bản nạp và log thay đổi. Tập ID đúng mà top-k lệch thì kiểm mapping, query, metric và cấu hình ứng viên. Lỗi chỉ xuất hiện khi dùng tài khoản ứng dụng thì đối chiếu quyền ở đích.

## code

### Ví dụ 1: Đổi kiểu SKU bằng reindex và alias swap

Chạy các request trong Dev Tools của Elasticsearch 8.19, với tên index và alias chưa tồn tại. Fixture ngừng ghi sau document đầu tiên. Cả hai index có cùng field logic nhưng mapping khác nhau.

```http
PUT /study-55-v1
{
  "mappings":{"properties":{"sku":{"type":"text"}}},
  "aliases":{"study-55-catalog":{"is_write_index":true}}
}

PUT /study-55-catalog/_doc/A7?refresh=true
{"sku":"S-007"}

PUT /study-55-v2
{"mappings":{"properties":{"sku":{"type":"keyword"}}}}

POST /_reindex?refresh=true
{
  "source":{"index":"study-55-v1"},
  "dest":{"index":"study-55-v2","op_type":"create"}
}

GET /study-55-v2/_search
{"query":{"term":{"sku":"S-007"}}}
```

Kỳ vọng reindex tạo một document, không có `failures` và truy vấn trả `A7`. Khi đã kiểm xong, chạy block tiếp theo.

```http
POST /_aliases
{
  "actions":[
    {"remove":{"index":"study-55-v1","alias":"study-55-catalog","must_exist":true}},
    {"add":{"index":"study-55-v2","alias":"study-55-catalog","is_write_index":true}}
  ]
}

GET /study-55-catalog/_search
{"query":{"term":{"sku":"S-007"}}}
```

Alias trỏ sang `v2` và truy vấn vẫn trả `A7`. `must_exist` trên hành động remove buộc yêu cầu thất bại nếu alias cũ đã lệch với điều kiện dự kiến. Kiểm `acknowledged` và kết quả thao tác trước khi mở ghi.

**Lỗi thường gặp** Gọi remove và add bằng hai request riêng, tạo khoảng trống hoặc trạng thái trung gian.

**Ứng dụng production** Đặt mapping và điều kiện nghiệm thu trong quy trình triển khai. Với nguồn còn ghi, chỉ swap sau bước đối soát phần thay đổi.

### Ví dụ 2: Hai payload kNN trên cùng một fixture vector

Chạy block đầu ở OpenSearch 2.19 và block sau ở Elasticsearch 8.19. Dùng tên index mới trên từng môi trường. Fixture dùng hai chiều, metric cosine và cùng một vector khác không ở cả hai phía.

```http
PUT /study-55-os-vector
{
  "settings":{"index.knn":true},
  "mappings":{"properties":{"embedding":{
    "type":"knn_vector","dimension":2,
    "method":{"name":"hnsw","engine":"lucene","space_type":"cosinesimil"}
  }}}
}

PUT /study-55-os-vector/_doc/A?refresh=true
{"embedding":[1,0]}

GET /study-55-os-vector/_search
{"size":1,"query":{"knn":{"embedding":{"vector":[1,0],"k":1}}}}
```

```http
PUT /study-55-es-vector
{
  "mappings":{"properties":{"embedding":{
    "type":"dense_vector","dims":2,"index":true,"similarity":"cosine"
  }}}
}

PUT /study-55-es-vector/_doc/A?refresh=true
{"embedding":[1,0]}

GET /study-55-es-vector/_search
{"size":1,"knn":{"field":"embedding","query_vector":[1,0],"k":1,"num_candidates":10}}
```

Mỗi kết quả mong đợi chứa `A`. Ở Elasticsearch, `num_candidates` đặt số ứng viên xem xét mỗi shard cho lượt tìm gần đúng. Trong OpenSearch, tham số và filter hỗ trợ tùy engine và phiên bản, nên kiểm tài liệu của method được chọn. Fixture này kiểm tuyến request, mapping và vector đầu vào. Chất lượng xếp hạng cần tập có nhiều ứng viên. [OpenSearch 2.19, k-NN vector](https://docs.opensearch.org/2.19/field-types/supported-field-types/knn-vector/), [Elastic 8.19, Search API](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/search-search.html)

**Lỗi thường gặp** Sao nguyên `knn_vector`, `dimension` và payload tìm kiếm sang Elasticsearch.

**Ứng dụng production** Viết contract test cho payload từng adapter, rồi chạy fixture trên đúng version đích. Nếu đổi mô hình embedding, lập lại vector của dữ liệu và truy vấn theo cùng không gian.

### Ví dụ 3: Duyệt index theo PIT và tuple sort

Sau ví dụ 1, thêm một document. Dùng trường `sku` có doc values để sort.

```http
PUT /study-55-catalog/_doc/B8?refresh=true
{"sku":"S-008"}
```

Đoạn JS sau mở PIT, đọc hết các trang và đóng PIT trên Node.js 22. Nó dùng `fetch` và các biến `ES_URL` (URL gốc HTTPS có CA được Node tin cậy) và `ES_API_KEY` (API key ở dạng encoded có quyền `read` cho các index mà alias trỏ tới) của môi trường học. Chạy sau khi hai document của fixture đã được ghi. Mỗi lần lặp chỉ lấy một document để thấy rõ cursor.

```js
const { ES_URL, ES_API_KEY } = process.env;
async function request(method, path, body) {
  const response = await fetch(new URL(path, ES_URL), {
    method,
    headers: { authorization: `ApiKey ${ES_API_KEY}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`);
  return response.json();
}

let { id } = await request("POST", "/study-55-catalog/_pit?keep_alive=1m");
let after;
try {
  for (;;) {
    const page = await request("POST", "/_search?allow_partial_search_results=false", {
      pit: { id, keep_alive: "1m" },
      size: 1,
      sort: [{ sku: "asc" }, "_shard_doc"],
      track_total_hits: false,
      ...(after ? { search_after: after } : {}),
    });
    id = page.pit_id ?? id;
    if (page.timed_out || page._shards.failed) throw new Error("incomplete search");
    const hit = page.hits.hits[0];
    if (!hit) break;
    console.log(hit._id);
    after = hit.sort;
  }
} finally {
  await request("DELETE", "/_pit", { id });
}
```

Kỳ vọng in `A7` rồi `B8`. Chuỗi tìm bỏ tên index khỏi đường dẫn `/_search` vì PIT đã giữ ngữ cảnh index. Nếu nhận kết quả một phần hoặc timeout, chương trình dừng và đóng PIT bằng ID mới nhất đã nhận.

**Lỗi thường gặp** Chỉ chuyển `sku` sang lượt sau và bỏ giá trị `_shard_doc` cuối tuple.

**Ứng dụng production** Gắn cursor với đúng bộ lọc và sort. Nếu UI chỉ cần biết còn trang kế tiếp, có thể lấy thêm một hit để kiểm và tắt đếm tổng chính xác bằng `track_total_hits: false`. Khi đó cursor vẫn lấy từ hit cuối trả cho người dùng, để lượt sau đọc được hit đã dùng làm dấu kiểm.

### Ví dụ 4: Đo recall@k so với kết quả chính xác

Cho ID top 3 từ phép tính chính xác trên cùng tập dữ liệu và filter. So hai kết quả gần đúng trong fixture nhỏ.

```js run
const exactTop = ["A", "B", "C"];
function recallAtK(approximate) {
  const returned = new Set(approximate.slice(0, exactTop.length));
  return exactTop.filter((id) => returned.has(id)).length / exactTop.length;
}

console.log(recallAtK(["A", "D", "C"]).toFixed(2));
console.log(recallAtK(["C", "B", "A"]).toFixed(2));
```
```output
0.67
1.00
```

Lượt đầu tìm được hai trong ba ID chuẩn. Lượt sau tìm đủ dù thứ tự đảo. Recall kiểm độ bao phủ, nên cần metric theo thứ tự như NDCG nếu vị trí của kết quả tốt có ý nghĩa.

**Lỗi thường gặp** Đo recall với tập lọc khác nhau hoặc dùng điểm tuyệt đối từ hai engine làm chuẩn chung.

**Ứng dụng production** Dùng tập truy vấn đại diện với ground truth cùng metric và filter. Thay đổi từng tham số như `num_candidates` rồi so recall cùng p95 dưới tải tương đương. Khi điều tra query chậm, dùng `profile` trên mẫu vì nó thêm overhead và không đo đủ thời gian mạng, hàng đợi hoặc gộp kết quả. [Elastic 8.19, Profile API](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/search-profile.html)

## comparison

| Lựa chọn | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `_reindex` trong cùng cluster | Chạy qua API, dùng lại ID và xây lại index theo mapping đích | Tốn tài nguyên lúc sao chép và cần kế hoạch cho cập nhật sau mốc | Đổi kiểu field hoặc analyzer của index đang dùng alias |
| Export và Bulk giữa hai cluster | Kiểm soát chuyển đổi document, ID và việc ghi lỗi riêng | Phải theo dõi retry từng item cùng vị trí đọc | Đổi sản phẩm hoặc khi query, kiểu và quyền ở đích cần chuyển đổi |
| Dựng lại từ nguồn chuẩn | Tái tạo được dữ liệu theo hợp đồng mới và kiểm độc lập với index cũ | Cần nguồn đầy đủ, thời gian đọc và xử lý lại | Search index là dữ liệu dẫn xuất, nguồn chuẩn còn truy xuất được |

| Phân trang | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `from/size` | API đơn giản, có thể nhảy thẳng số trang | Tốn tài nguyên khi offset lớn, dễ trùng hoặc thiếu nếu view thay đổi | Vài trang đầu có giới hạn |
| `search_after` với PIT | Duyệt sâu theo cursor với view ổn định | Cần giữ cursor và quản lý vòng đời PIT | Infinite scroll hoặc tác vụ duyệt tuần tự |

## questions

### Q: OpenSearch là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: opensearch | project: -

**Ngắn:** OpenSearch là công cụ tìm kiếm và phân tích phân tán, tách từ Elasticsearch OSS 7.10.2. Hai bên có chung nhiều khái niệm như index, shard và Query DSL. Khi tích hợp tôi sẽ kiểm đúng phiên bản và dùng client của sản phẩm đó.

**Sâu:** Nguồn gốc giải thích các API có hình dạng giống nhau, còn mỗi dòng phát triển có thêm plugin và khả năng riêng. **Bẫy follow-up.** Server trả phiên bản tương thích cho một công cụ cũ chưa chứng minh client mới, API bảo mật hoặc tính năng vector sẽ hoạt động đúng.

### Q: OpenSearch và Elasticsearch khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: opensearch, elasticsearch | project: -

**Ngắn:** Khi chuyển ứng dụng, tôi kiểm ba chỗ trước là client, security và vector search. Ví dụ hai client Node.js có cách trả body khác nhau. API quản lý quyền và cách khai báo trường vector cũng cần cấu hình lại theo engine đích.

**Sâu:** Các truy vấn `match` hoặc `bool` phổ biến có thể giữ được cấu trúc. Tôi vẫn chạy fixture cho filter, aggregation và truy vấn có quyền hạn. **Bẫy follow-up.** `knn_vector` và `dense_vector` cùng chứa dãy số nhưng field mapping, cách gọi kNN và cách diễn giải điểm cần được kiểm độc lập.

### Q: Reindex là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: elasticsearch, search-migration | project: -

**Ngắn:** Reindex là đọc lại document rồi lập chỉ mục vào một index khác theo cấu hình đích. Tôi tạo mapping trước và kiểm cả số document ghi thành công lẫn lỗi. Ví dụ tôi dùng nó khi cần đổi kiểu SKU đã lập chỉ mục.

**Sâu:** Elasticsearch `_reindex` cần `_source` ở nguồn và không tự sao chép mapping hay settings sang đích. **Bẫy follow-up.** Nếu bản ghi cùng ID đã có ở đích, cách ghi mặc định có thể ghi đè. Cần chọn thứ tự backfill và replay, hoặc chọn chính sách version phù hợp trước khi cho hai luồng chạy song song.

### Q: Index alias là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Alias là tên logic để ứng dụng gọi index. Tôi dùng một request đổi alias từ index cũ sang index mới sau khi đã kiểm đích. Nếu một alias trỏ nhiều index và vẫn dùng để ghi, tôi chỉ rõ index nhận ghi.

**Sâu:** Một request `_aliases` có thể áp các thay đổi alias trong một lần cập nhật trạng thái cluster. Khi cần tránh trường hợp add thành công dù remove alias cũ thất bại, dùng `must_exist` và kiểm kết quả. **Bẫy follow-up.** Nếu hai index ở hai cluster khác nhau, từng alias chỉ phân giải trong cluster của nó.

### Q: Vì sao phân trang sâu bằng from và size chậm?
> type: mechanism | difficulty: middle | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** Mỗi shard phải thu cả các ứng viên ở những trang trước để node điều phối biết thứ tự toàn cục. Offset càng lớn thì số hit giữ và gộp càng nhiều. Với luồng duyệt tuần tự, tôi chuyển sang cursor qua `search_after`.

**Sâu:** `from=9000, size=100` có thể yêu cầu mỗi shard giữ tới 9100 ứng viên. Tăng `index.max_result_window` nâng giới hạn nhưng tài nguyên cho request vẫn tăng. **Bẫy follow-up.** `search_after` giúp duyệt sâu theo thứ tự đã chọn. Nhảy thẳng tới trang bất kỳ còn cần cơ chế định vị riêng.

### Q: search_after có đủ để tránh trùng hoặc thiếu hit khi dữ liệu đổi không?
> type: follow-up | difficulty: middle | priority: P0 | skills: elasticsearch | project: -

**Ngắn:** `search_after` chỉ nói tiếp tục sau tuple sort. Nếu document đổi giá trị sort giữa hai lượt, nó có thể đi sang phía khác của ranh giới. Tôi mở PIT, giữ nguyên query và sort rồi lấy nguyên `hit.sort` của hit cuối.

**Sâu:** PIT giữ view cho các lượt đọc liên tiếp. Sort cần thứ tự toàn phần, Elasticsearch bổ sung `_shard_doc` trong PIT. **Bẫy follow-up.** Mỗi response có thể trả PIT ID mới. Gửi ID mới nhất và xử lý hết hạn tường minh, vì mở PIT mới có thể làm thay đổi tập đang duyệt.

### Q: Hai index có cùng tổng số document thì còn phải kiểm gì trước khi chuyển?
> type: practical | difficulty: middle | priority: P0 | skills: search-migration | project: -

**Ngắn:** Tôi kiểm tập ID, một số trường quan trọng theo từng ID, cả cập nhật và delete phát sinh trong lúc nạp. Sau đó tôi chạy truy vấn chuẩn bằng tài khoản ứng dụng, xem filter, top-k và quyền đọc có đúng không.

**Sâu:** Cùng tổng số vẫn có thể thiếu một ID và thừa một ID khác. So theo nhóm khóa hoặc khoảng ID để khoanh vùng, rồi dùng dữ liệu mẫu có kết quả mong đợi. **Bẫy follow-up.** Với ANN, yêu cầu score tuyệt đối bằng nhau thường không phản ánh mục tiêu. Hãy chọn ngưỡng recall hoặc metric xếp hạng phù hợp với tính năng.

### Q: Làm sao rollback khi hệ mới đã nhận cập nhật sau cutover?
> type: production | difficulty: senior | priority: P0 | skills: search-migration | project: -

**Ngắn:** Tôi sẽ xác nhận nguồn cũ đã bắt kịp các ghi mới tới mốc nào trước khi đổi traffic lại. Nếu còn thiếu, tôi phát lại thay đổi hoặc dựng lại từ nguồn chuẩn. Kế hoạch rollback cần có sẵn đường đồng bộ và điểm kiểm tra dữ liệu.

**Sâu:** Có thể duy trì log nguồn chuẩn cho cả hai bản projection và đo lag từng đích. Khi cần quay về, chốt mốc ghi, kiểm ID mới, trạng thái cập nhật và delete sau mốc cutover. **Bẫy follow-up.** Giữ index cũ nguyên vẹn chỉ giữ được khả năng đọc dữ liệu cũ. Dữ liệu mới cần một đường ghi hoặc replay riêng.

### Q: Tăng num_candidates chữa được trường hợp nào trong Elasticsearch kNN?
> type: practical | difficulty: middle | priority: P1 | skills: elasticsearch | project: -

**Ngắn:** Nó cho Elasticsearch xét thêm ứng viên gần đúng trên mỗi shard, nên có thể tăng recall. Tôi sẽ đo cùng một tập truy vấn ở vài mức và so latency. Nếu vector hoặc metric sai thì tăng ngân sách ứng viên khó giải quyết gốc vấn đề.

**Sâu:** So tập hit ANN với phép tính chính xác trong cùng tập lọc. Nếu điều kiện bắt buộc nằm sau bước chọn top-k, ứng viên hợp lệ có thể bị bỏ từ sớm. Với `knn` cấp cao đặt điều kiện vào `knn.filter` để dùng pre-filter. **Bẫy follow-up.** Filter hẹp có thể đổi đường thực thi ANN, nên cần benchmark trên mức chọn lọc thực tế.

### Q: Bạn đã làm gì khi chuyển backend visual search từ OpenSearch sang Elasticsearch?
> type: production | difficulty: middle | priority: P0 | skills: search-migration, opensearch, elasticsearch | project: smart-hub

**Ngắn:** Ở Smart Hub, tôi chuyển backend visual search từ OpenSearch sang Elasticsearch, dùng AI coding agents và xác định các bước kiểm tra. Khi được hỏi sâu, tôi sẽ mô tả một phần tôi trực tiếp làm cùng một phép kiểm mà tôi có thể giải thích rõ.

**Sâu:** Chuẩn bị dữ kiện thật cho hai chỗ: phần agent xử lý `[điền chi tiết thực tế]` và phép kiểm xác nhận thay đổi `[điền chi tiết thực tế]`. Với câu hỏi giả định về migration, có thể giải thích cách kiểm mapping, adapter và kết quả. **Bẫy follow-up.** Nếu được hỏi vì sao đổi engine, dùng lý do thực tế của dự án hoặc nói rõ giới hạn phần mình biết.

## cases

### Case: Adapter còn đọc lớp body của client cũ
> group: search | tech: opensearch, elasticsearch | priority: P0 | project: -

#### Scenario
Case minh họa: Sau khi thay client Node.js, endpoint đã gọi Elasticsearch 8.x với tùy chọn response mặc định nhưng vẫn dùng parser của OpenSearch.

#### Symptom
Engine trả hit `A7`, còn API bắt `TypeError` khi dựng danh sách ID trả cho UI.

#### Root Cause
Parser đọc `response.body.hits`. Response mặc định của Elasticsearch JS 8.x đã là body, nên `response.body` là `undefined`.

#### Reproduction
Chạy hai block độc lập trên Node.js. Fixture mô phỏng cấu trúc phản hồi có một hit. Bản lỗi in `TypeError`, bản sửa in đúng `A7`.

#### Debugging
Kiểm shape object ở ranh giới client và adapter. Xác nhận cấu hình `meta` và tránh log toàn bộ response có dữ liệu người dùng.

#### Tools
Node debugger, contract test response shape và request trực tiếp tới cluster thử nghiệm để so status/body.

#### Solution
Trong adapter của Elasticsearch, đọc `response.hits.hits` theo hợp đồng client mặc định.

#### Code Before
```js run
const response = { hits: { hits: [{ _id: "A7" }] } };
try {
  console.log(response.body.hits.hits.map((hit) => hit._id).join(","));
} catch (error) {
  console.log(error.name);
}
```
```output
TypeError
```

#### Code After
```js run
const response = { hits: { hits: [{ _id: "A7" }] } };
try {
  console.log(response.hits.hits.map((hit) => hit._id).join(","));
} catch (error) {
  console.log(error.name);
}
```
```output
A7
```

#### Trade-off
Sửa parser theo client mới giữ contract nội bộ rõ. Nếu cần HTTP headers hoặc status cho chức năng khác, bật `meta: true` tại nơi gọi và kiểm parser tương ứng.

#### Prevention
Kiểm adapter bằng cả fixture có hit và fixture rỗng. Thêm một phép thử chạy với server đích để kiểm body thực từ client.

#### Interview Answer
Tôi sẽ đặt điểm dừng ngay sau lần gọi client. Nếu search được mà API lỗi ở bước map, tôi so response thực với parser. Trong ví dụ này client mới đã trả body trực tiếp, nên bỏ một lớp `.body` là đủ.

### Case: Bản sao ban đầu giữ sản phẩm đã bị xóa lúc chuyển dữ liệu
> group: data-consistency | tech: search-migration | priority: P0 | project: -

#### Scenario
Case minh họa: Bản nạp ban đầu có `A7` và `B8`. Giữa lúc backfill và cutover, nguồn cập nhật `A7` và xóa `B8`.

#### Symptom
Tên mới của `A7` đã đúng nhưng tìm kiếm ở đích vẫn thấy `B8` sau cutover.

#### Root Cause
Worker phát lại chỉ xử lý sự kiện upsert. Checkpoint của đợt chuyển đã đi qua sự kiện delete mà projection không áp lệnh xóa tương ứng.

#### Reproduction
Chạy từng block Node.js với cùng snapshot và hai sự kiện đã sắp theo thứ tự. So danh sách ID ở đích sau khi phát lại.

#### Debugging
Tra ID `B8` tại snapshot, log và cả hai index. So mốc sự kiện cuối đã đọc với các sự kiện thật sự tạo thao tác Bulk ở đích.

#### Tools
Fixture replay, log theo ID và vị trí sự kiện, mục kết quả Bulk và `_count` hoặc truy vấn theo nhóm ID để đối soát.

#### Solution
Xử lý sự kiện `delete` bằng thao tác xóa theo cùng ID và cùng routing nếu index dùng custom routing. Chỉ xác nhận mốc bắt kịp sau khi đích đã áp thành công các thao tác trước mốc.

#### Code Before
```js run
const destination = new Map([["A7", "old chair"], ["B8", "desk"]]);
const changes = [
  { kind: "upsert", id: "A7", title: "new chair" },
  { kind: "delete", id: "B8" },
];
for (const change of changes) {
  if (change.kind === "upsert") destination.set(change.id, change.title);
}
console.log([...destination].map(([id, title]) => `${id}=${title}`).join(", "));
```
```output
A7=new chair, B8=desk
```

#### Code After
```js run
const destination = new Map([["A7", "old chair"], ["B8", "desk"]]);
const changes = [
  { kind: "upsert", id: "A7", title: "new chair" },
  { kind: "delete", id: "B8" },
];
for (const change of changes) {
  if (change.kind === "upsert") destination.set(change.id, change.title);
  if (change.kind === "delete") destination.delete(change.id);
}
console.log([...destination].map(([id, title]) => `${id}=${title}`).join(", "));
```
```output
A7=new chair
```

#### Trade-off
Phát lại delete đòi hỏi nguồn lưu được sự kiện xóa hoặc dấu xóa tới hết khoảng chuyển. Nếu chặn ghi cũ bằng external versioning của Elasticsearch 8.19, version của document đã xóa chỉ được giữ theo `index.gc_deletes` (mặc định 60 giây). Muốn chống ghi cũ sau khoảng đó, giữ dấu xóa bền vững hoặc bảo đảm thứ tự replay. Nếu nguồn chỉ có snapshot, có thể chọn cửa sổ tạm dừng ghi để rebuild và kiểm tập ID cuối. [Elastic 8.19, Delete API](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/docs-delete.html)

#### Prevention
Tạo fixture có update và delete xảy ra sau mốc snapshot. Chạy cả trường hợp phát lại một sự kiện đã xử lý và kiểm ID xóa không xuất hiện lại do bản ghi cũ.

#### Interview Answer
Tôi sẽ chọn một ID bị xóa sau lúc lấy snapshot và lần từ nguồn đến đích. Nếu luồng replay chỉ đẩy upsert, ID đó còn sót. Tôi thêm đường delete và kiểm mốc cuối đã áp xong rồi mới đổi traffic.

### Case: Payload kNN của nguồn được gửi nguyên sang đích
> group: search | tech: opensearch, elasticsearch | priority: P0 | project: -

#### Scenario
Case minh họa: Mapping đích đã dùng `dense_vector`, nhưng adapter vẫn dựng kNN request theo OpenSearch 2.19.

#### Symptom
Elasticsearch 8.19 từ chối request cũ khi phân tích kNN query. Truy vấn đúng cho fixture trả `A`.

#### Root Cause
Adapter đặt tên vector field làm key bên trong `query.knn` và dùng `vector`. Elasticsearch 8.19 hỗ trợ `knn` query với schema của nó. Schema OpenSearch không khớp. Bản sửa dùng dạng `knn` cấp cao của Search API.

#### Reproduction
Tạo `study-55-es-vector` như ví dụ 2 trên Elasticsearch 8.19. Gửi hai request tới đúng index này. Kỳ vọng bản đầu HTTP 400, bản sau HTTP 200 với ID `A`.

#### Debugging
Ghi lại request ở adapter sau khi serialize. So cấp lồng, tên field, số chiều và dạng vector với mapping và Search API của đích.

#### Tools
Dev Tools trên Elasticsearch, `_mapping`, JSON request và nội dung lỗi parser.

#### Solution
Dùng schema đích cho cùng một vector và giữ `size=1`, `k=1`. Đặt `num_candidates` theo kiểu request Elasticsearch.

#### Code Before
```http
GET /study-55-es-vector/_search
{"size":1,"query":{"knn":{"embedding":{"vector":[1,0],"k":1}}}}
```

#### Code After
```http
GET /study-55-es-vector/_search
{"size":1,"knn":{"field":"embedding","query_vector":[1,0],"k":1,"num_candidates":10}}
```

#### Trade-off
Adapter riêng giúp mỗi engine có cấu hình đúng và có chỗ chỉnh ngân sách tìm ứng viên. Nếu API hỗ trợ cả hai cùng lúc, cần giữ contract đầu vào chung và test trực tiếp với hai engine.

#### Prevention
Chạy smoke test bằng một vector hợp lệ trên cluster đích. Sau khi request chạy đúng, thêm fixture nhiều vector để kiểm thứ tự, filter và ngưỡng điểm nếu API dùng đến.

#### Interview Answer
Tôi sẽ thử lại nguyên payload trên cluster đích để tách lỗi query khỏi lỗi client. Mapping đã đúng mà payload vẫn theo OpenSearch thì Elasticsearch lỗi ở bước parse. Tôi sửa riêng adapter, rồi mới đo độ đúng của top-k.

### Case: Cursor trang hai bỏ sót bản ghi có cùng giá trị sort
> group: data-consistency | tech: elasticsearch | priority: P0 | project: -

#### Scenario
Case minh họa: API duyệt theo `updated_at` và trường `keyword` duy nhất có doc values để phân định. Trong Elasticsearch 8.19, mặc định không thể dùng `_id` trực tiếp để sort. [Elastic 8.19, Migrating to 8.0](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/migrating-8.0.html) Khi đóng gói cursor, một mapper chỉ giữ thời điểm của hit cuối.

#### Symptom
Trang đầu trả `A`. Trang hai nhảy thẳng sang `C` và bỏ qua `B` có cùng thời điểm với `A`.

#### Root Cause
Mapper rút tuple sort thành một giá trị và API dùng điều kiện `updated_at > cursor`. Điều kiện này bỏ cả nhóm bằng thời điểm đó, kể cả các ID đứng sau `A`.

#### Reproduction
Chạy từng block Node.js. Mảng đã được sắp theo hai khóa trong cùng một view. Trang có một hit. Đây là mô hình thao tác của adapter, không mô phỏng parser Elasticsearch. Elasticsearch yêu cầu đủ giá trị nếu dùng `search_after` với cả hai field sort.

#### Debugging
So `hit.sort` thô với cursor sau khi decode. Kiểm hai hit liên tiếp có cùng khóa chính nhưng khác khóa phân định.

#### Tools
Fixture Node.js, log cursor đã lược dữ liệu nhạy cảm và Console để đối chiếu `hits.hits[].sort`.

#### Solution
Giữ đủ tuple và tiếp tục theo thứ tự từ điển hai khóa. Với Elasticsearch gửi nguyên tuple làm `search_after`, dùng PIT nếu cần cùng view qua các trang.

#### Code Before
```js run
const view = [[100, "A"], [100, "B"], [101, "C"]];
const [time, id] = view[0];
const next = view.find(([t]) => t > time);
console.log(id, next[1]);
```
```output
A C
```

#### Code After
```js run
const view = [[100, "A"], [100, "B"], [101, "C"]];
const [time, id] = view[0];
const next = view.find(([t, key]) => t > time || (t === time && key > id));
console.log(id, next[1]);
```
```output
A B
```

#### Trade-off
Cursor có nhiều thành phần hơn và chỉ hợp lệ với bộ lọc, sort, PIT của lượt đọc đó. Đổi query hoặc hết PIT cần quy định rõ cách bắt đầu lượt mới.

#### Prevention
Kiểm fixture có nhóm trùng khóa kéo dài qua hai trang. Thêm một phép thử tích hợp ghi xen giữa hai lượt đọc để xác nhận đường PIT giữ đúng view.

#### Interview Answer
Nếu chỉ thiếu hit có cùng thời điểm, tôi sẽ kiểm cursor có giữ khóa thứ hai không. Ở đây nó chỉ gửi thời điểm nên bỏ cả nhóm còn lại. Tôi truyền nguyên `hit.sort` và giữ query cùng sort giữa các request.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| OpenSearch | Technical Skills + Experience | Smart Hub | Là engine nguồn trong lần chuyển backend visual search. | Có minh chứng dự án | Nêu đúng chiều chuyển đổi. Mapping, kNN và security trong bài là kiến thức bổ trợ phỏng vấn. |
| Elasticsearch | Technical Skills + Experience | Smart Hub | Là engine đích trong lần chuyển backend visual search. | Có minh chứng dự án | Dẫn chứng tiếp xúc với engine đích. Các phiên bản và fixture trong bài là kiến thức bổ trợ phỏng vấn. |
| OpenSearch → Elasticsearch Migration | Experience | Smart Hub | Chuyển backend visual search bằng AI coding agents với các bước kiểm tra đã xác định. | Có minh chứng dự án | Mô tả phạm vi và bước kiểm theo dữ kiện thực tế. Khi đề bài giả định, giải thích phương án backfill, đối soát và cutover. |

## english

### EN: Why should a migration use a client built for the target engine?

**VI:** Vì sao khi migration nên dùng client dành cho engine đích?

**Answer:** Each client has its own request and response rules. I would test the target client with the same kind of account the application uses.

**Answer VI:** Mỗi client có quy tắc riêng cho request và response. Tôi sẽ thử client đích bằng loại tài khoản mà ứng dụng sử dụng.

**Vocabulary:** target /ˈtɑrɡət/ đích, account /əˈkaʊnt/ tài khoản

**Grammar:** `The application uses` bổ nghĩa cho `the same kind of account`.

### EN: What should you prepare before reindexing into a new index?

**VI:** Bạn cần chuẩn bị gì trước khi reindex vào index mới?

**Answer:** I would create the target index with the right mapping and settings. I would also check that the source has the fields we need to copy.

**Answer VI:** Tôi sẽ tạo index đích với mapping và settings cần thiết. Tôi cũng kiểm nguồn có đủ field cần sao chép.

**Vocabulary:** source /sɔrs/ nguồn, setting /ˈsɛtɪŋ/ thiết lập

**Grammar:** `Before + V-ing` đặt hoạt động chuẩn bị trước lúc reindex.

### EN: How do you handle a deletion that happens during backfill?

**VI:** Bạn xử lý bản ghi bị xóa trong lúc backfill bằng cách nào?

**Answer:** I would record the deletion in the change log. After the first copy, I would apply the delete on the target before I move traffic.

**Answer VI:** Tôi sẽ ghi sự kiện xóa vào log thay đổi. Sau bản sao đầu tiên, tôi sẽ phát lại lệnh xóa ở đích trước khi chuyển traffic.

**Vocabulary:** deletion /dɪˈliʃən/ lần xóa, replay /ˌriˈpleɪ/ phát lại

**Grammar:** `Before + chủ ngữ + động từ` trong `before I move traffic` xác định thời hạn của bước replay.

### EN: What does a point in time give you when you load more results?

**VI:** PIT giúp gì khi bạn tải tiếp kết quả?

**Answer:** A point in time keeps the same view for my search requests. I use the last hit's sort values to get the next page.

**Answer VI:** PIT giữ cùng một view cho các request tìm kiếm của tôi. Tôi dùng giá trị sort của hit cuối để lấy trang kế tiếp.

**Vocabulary:** view /vju/ góc nhìn dữ liệu, sort /sɔrt/ sắp xếp

**Grammar:** `'s` trong `the last hit's sort values` cho biết các giá trị sort thuộc hit cuối.

### EN: How would you tell whether a vector search finds enough good matches?

**VI:** Bạn kiểm vector search tìm được đủ kết quả tốt bằng cách nào?

**Answer:** I would compare the first few results with an exact search on the same data. Then I would count how many of the exact results appear in both lists.

**Answer VI:** Tôi sẽ so vài kết quả đầu với phép tìm chính xác trên cùng dữ liệu. Sau đó, tôi đếm số kết quả chính xác xuất hiện trong cả hai danh sách.

**Vocabulary:** exact /ɪɡˈzækt/ chính xác, compare /kəmˈpɛr/ so sánh

**Grammar:** `How many + danh từ số nhiều` trong câu gián tiếp dùng trật tự câu kể, như `how many ... appear`.

### EN: What needs to be ready before you switch traffic back?

**VI:** Cần chuẩn bị gì trước khi chuyển traffic về môi trường cũ?

**Answer:** The old system needs the changes made after the switch. I would check the latest updates and deletes before I send requests back to it.

**Answer VI:** Hệ cũ cần nhận các thay đổi phát sinh sau khi chuyển. Tôi sẽ kiểm cập nhật và xóa mới nhất trước khi gửi request về đó.

**Vocabulary:** switch /swɪtʃ/ lần chuyển, latest /ˈleɪtəst/ mới nhất

**Grammar:** `Made after the switch` là cụm phân từ bổ nghĩa cho `the changes`.

## quick-review

### Key concepts

- OpenSearch tách từ Elasticsearch OSS 7.10.2. Kiểm tương thích theo cặp phiên bản ở client, security, mapping, query vector và cách tính điểm.
- Reindex dựng index mới từ document. Alias giúp đổi tên trỏ nội bộ, đổi cluster cần chuyển endpoint và adapter ở ứng dụng.

### Mechanisms

- Backfill gắn với mốc log. Phát lại update và delete theo ID, kiểm lag và nội dung trước cutover. Kế hoạch rollback phải tính phần ghi sau cutover.
- `from/size` thu ứng viên cho cả phần bỏ qua. `search_after` dùng nguyên tuple của hit cuối. PIT giữ view, Elasticsearch thêm `_shard_doc` để phân định.
- `num_candidates` ở Elasticsearch điều chỉnh ngân sách ứng viên theo shard. Đo recall với tìm chính xác trên cùng dữ liệu và cùng filter.

### Common mistakes

- Đưa `knn_vector` và request của OpenSearch sang Elasticsearch, hoặc trên client Elastic 8.x vẫn code theo lớp `response.body` mặc định của client nguồn.
- Dùng count để phê duyệt migration, bỏ qua ID, delete và quyền trên dữ liệu thật.
- Mở PIT nhưng đổi sort, chỉ lưu một giá trị trong tuple hoặc quên đóng PIT khi hết việc.

### Production solutions

- Đo top-k và latency với account của ứng dụng, truy vấn đại diện và mức tải có thể so sánh. Theo dõi riêng lỗi index/bulk và lỗi query.
- Khi query chậm, tách phần thực thi trên shard với thời gian API, tải mạng hoặc hàng đợi. Dùng profile để khoanh vùng và đo lại khi đã tắt profile.

### Interview keywords

- `_reindex`, version conflict, alias swap, cutover, replay delete, PIT, `_shard_doc`, ANN, recall@k.

### Câu hỏi đào sâu

- Một bản ghi biến mất khỏi top-k sau khi chuyển engine. Bạn kiểm theo thứ tự nào để tách lỗi quyền, lọc, dữ liệu và relevance?
- Nếu phải dừng đợt chuyển sau khi ứng dụng đã ghi sang đích, điều kiện dữ liệu nào cho phép quay lại hệ cũ?
