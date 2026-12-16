Khi nào API nên trả 409, khi nào client phải gửi lại toàn bộ representation, và vì sao trang thứ hai có thể lặp dữ liệu? Bài này nối quyết định ở backend với cách UI xử lý lỗi, cập nhật dữ liệu và tải thêm kết quả. Phần mở rộng REST API cho approval workflow ở Attainia là điểm tựa trong CV để nói về hợp đồng API.

## objectives

- Chọn HTTP method theo hiệu ứng mà client yêu cầu và giải thích được safety, idempotency.
- Chọn status và header cho các đường tạo, cập nhật, từ chối quyền và phát hiện xung đột.
- Dự đoán được kết quả của PUT, PATCH và cập nhật có điều kiện với `If-Match`.
- Tái hiện một trang bị lặp với offset và xây được cursor theo khóa sắp xếp duy nhất.
- Chọn cách đưa version vào request và nêu phép kiểm giữ tương thích cho client cũ.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| resource | /ˈrisɔrs/ | tài nguyên | Đối tượng được định danh qua URI |
| representation | /ˌrɛprɪzɛnˈteɪʃən/ | biểu diễn | Dữ liệu thể hiện trạng thái của tài nguyên theo một định dạng |
| safe method | /ˈseɪf ˌmɛθəd/ | phương thức an toàn | Semantics mang tính đọc theo yêu cầu của client |
| idempotent | /ˌaɪdəmˈpoʊtənt/ | lặp cùng hiệu ứng dự kiến | Gửi nhiều request giống nhau có cùng hiệu ứng dự kiến như gửi một lần |
| media type | /ˈmidiə ˌtaɪp/ | kiểu nội dung | Định dạng và quy tắc diễn giải một representation |
| precondition | /ˌprikənˈdɪʃən/ | điều kiện tiên quyết | Điều kiện để server thực hiện method lên trạng thái hiện tại |
| entity tag | /ˈɛntəti ˌtæɡ/ | nhãn biểu diễn | Validator mà origin dùng để phân biệt các representation |
| pagination | /ˌpædʒəˈneɪʃən/ | phân trang | Chia tập kết quả có thứ tự thành nhiều lượt lấy |
| offset | /ˈɔfˌsɛt/ | số dòng bỏ qua | Vị trí tương đối trong tập kết quả ở lượt query hiện tại |
| cursor | /ˈkɝsɚ/ | con trỏ trang | Token chứa hoặc tham chiếu điểm tiếp tục và ngữ cảnh truy vấn |
| versioning | /ˈvɝʒənɪŋ/ | quản lý phiên bản | Cho client chọn hợp đồng API cần dùng |

## fundamentals

### WHAT: Tài nguyên, representation và hợp đồng HTTP

REST là một kiểu kiến trúc. Các ràng buộc liên quan trực tiếp tới thiết kế API gồm uniform interface, giao tiếp stateless, cache và phân lớp. Client gửi request đủ ngữ cảnh để server xử lý. Server vẫn lưu trạng thái tài nguyên. Ví dụ `/requisitions/42` định danh một phiếu, còn JSON trả về là một representation của phiếu. Một tài nguyên có thể có nhiều representation. Với thao tác hủy cần lưu dấu vết, có thể dùng `POST /requisitions/42/cancellations` để tạo yêu cầu hủy theo hợp đồng của domain. [Fielding, REST](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm)

### WHY: UI quyết định bước kế tiếp từ tín hiệu trên wire

Với `201 Created` ở collection, `Location` cho client URI của tài nguyên chính mới tạo. `204 No Content` xác nhận thành công và kết thúc sau headers. `202 Accepted` chỉ xác nhận đã nhận để xử lý, nên nếu có job bất đồng bộ thì đưa đường dẫn theo dõi. Khi lỗi, `401` yêu cầu thông tin xác thực hợp lệ và response phải có challenge `WWW-Authenticate` phù hợp. `403` là server hiểu yêu cầu nhưng từ chối thực hiện, ví dụ người đã đăng nhập thiếu quyền. `404` cũng có thể được dùng để che sự tồn tại của tài nguyên bị cấm. Chi tiết xác thực và phân quyền xem bài 8.1 và 8.3.

### HOW: Chọn method dựa trên hiệu ứng dự kiến

- `GET`, `HEAD`, `OPTIONS` và `TRACE` có semantics safe, nên cũng idempotent. Truy cập log hoặc bộ đếm kỹ thuật có thể phát sinh. Client gọi GET để đọc, nên chức năng hủy hoặc duyệt phiếu phải dùng một method thay đổi trạng thái.
- `PUT` yêu cầu tạo hoặc thay trạng thái của URI đích theo representation gửi lên. Server có thể quản lý riêng ID, audit và trường chỉ đọc. `DELETE` yêu cầu gỡ liên kết của URI đích với chức năng hiện tại. Cả hai idempotent theo semantics HTTP. DELETE có thể trả `204` lần đầu và `404` lần sau mà trạng thái đích vẫn vắng mặt.
- `PATCH` gửi chỉ dẫn sửa đổi theo media type của patch document. Server phải áp dụng cả tập thay đổi một cách nguyên tử. Method này không mặc định safe hay idempotent. Một bản sửa đặt đúng giá trị cố định có thể lặp được ở cấp ứng dụng. Bản sửa thêm phần tử vào cuối mảng có thể sinh thêm phần tử sau mỗi lần gửi.
- `POST` yêu cầu tài nguyên đích xử lý nội dung theo semantics riêng, ví dụ tạo phiếu trong collection. Khi muốn retry thao tác tạo an toàn cần hợp đồng riêng, xem bài 4.7. [RFC 9110, Methods](https://www.rfc-editor.org/rfc/rfc9110.html#section-9), [RFC 5789, PATCH](https://www.rfc-editor.org/rfc/rfc5789.html#section-2)

### Khi nào dùng, khi nào không

- Dùng offset khi người dùng cần nhảy tới số trang và tập kết quả nhỏ hoặc thay đổi ít. Dùng keyset khi cần tải tiếp trên một thứ tự có khóa phân định duy nhất, ví dụ `created_at DESC, id DESC`.
- Giữ version hiện tại cho thay đổi tương thích theo hợp đồng của client. Đổi shape, kiểu, ý nghĩa field hoặc điều kiện bắt buộc có thể làm client cũ hỏng. Đưa hợp đồng mới ra song song và đo lưu lượng còn dùng bản cũ trước ngày ngừng hỗ trợ.
- Dùng `Content-Type` để mô tả body đã gửi và `Accept` để nêu loại response mong muốn. API có thể trả `415` nếu định dạng request không được hỗ trợ, hoặc `406` nếu không có representation hợp lệ theo thương lượng và server không chọn gửi fallback.

### Hiểu lầm thường gặp

- Idempotency nói về hiệu ứng dự kiến. Response, số log và thời điểm quan sát có thể khác nhau. Một GET vẫn có thể đọc ra dữ liệu mới do người dùng khác ghi.
- JSON hợp lệ chưa đủ để xử lý. `400` là lỗi request theo nghĩa rộng, ví dụ JSON hỏng. `422 Unprocessable Content` phù hợp khi server hiểu loại nội dung, cú pháp hợp lệ, nhưng không thể xử lý chỉ dẫn, ví dụ ngày kết thúc trước ngày bắt đầu. `409 Conflict` biểu thị xung đột với trạng thái hiện tại, ví dụ gửi yêu cầu hủy cho phiếu đã khóa.
- Cursor có thể gói cả một offset. Hiệu năng tìm theo khóa chỉ có khi query thực sự dùng mốc khóa và có execution plan phù hợp. Keyset cũng không tự tạo snapshot xuyên nhiều request. [RFC 9110, Status Codes](https://www.rfc-editor.org/rfc/rfc9110.html#section-15), [PostgreSQL, LIMIT and OFFSET](https://www.postgresql.org/docs/current/queries-limit.html)

## internals

Giả sử UI chỉnh một phiếu bằng JSON Patch. Hai tab đọc cùng một representation và cầm strong ETag `"v7"`. API nhận `PATCH` kèm `If-Match: "v7"`. ETag là token opaque đối với client. Server có thể lấy từ version nếu cách sinh tag bảo đảm strong validator cho đúng representation.

| Bước | Cơ chế | Dấu hiệu quan sát |
|---|---|---|
| 1. Đọc tài nguyên | Origin trả representation hiện tại và `ETag: "v7"` | Cả hai tab lưu chính xác giá trị header, gồm dấu nháy |
| 2. Nhận bản sửa | Route chọn tài nguyên, kiểm request và quyền rồi hiểu chỉ dẫn theo `Content-Type` | Patch document hợp lệ mới được xét cập nhật |
| 3. Kiểm điều kiện | `If-Match` so strong với tag hiện tại, hoặc `*` yêu cầu có representation hiện tại | Weak tag cùng phần nội dung vẫn không thỏa strong comparison |
| 4. Áp dụng thay đổi | API kiểm điều kiện và ghi nguyên tử, ví dụ update có điều kiện theo revision hoặc dùng transaction với khóa phù hợp | Tab A đổi trạng thái từ v7 sang v8 |
| 5. Xử lý ghi cũ | Tab B gửi tag v7, điều kiện thất bại và server trả `412` cho lần sửa chưa được áp dụng | UI lấy lại dữ liệu và cho người dùng quyết định việc ghép thay đổi |

Nếu chỉ đọc revision rồi update không kèm điều kiện, hai handler có thể đều đọc v7 rồi cùng ghi. Kiểm tra ở bước ghi mới ràng buộc kết quả. RFC 9110 cũng cho phép response 2xx trong trường hợp origin xác định được thay đổi yêu cầu đã thành công trước đó. Bài này dùng nhánh 412 cho hai bản sửa khác nhau. Với GET có điều kiện, `If-None-Match` dùng weak comparison. Nếu tag khớp và điều kiện đó khiến GET không chạy, response là `304 Not Modified` để dùng lại representation đã lưu. `Cache-Control: no-cache` yêu cầu cache xác thực trước khi dùng lại, còn `no-store` yêu cầu không lưu. [RFC 9110, Conditional Requests](https://www.rfc-editor.org/rfc/rfc9110.html#section-13), [RFC 9111, Cache-Control](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2)

Với keyset giảm dần theo cặp `(created_at, id)` không null, đoạn sau cursor chọn hàng có cặp nhỏ hơn cặp cuối trang trước. Nếu cùng timestamp, ID so tiếp. API thường lấy `limit + 1` để biết có trang tiếp, trả tối đa `limit` và dùng hàng cuối **đã trả** làm mốc. Scope phân quyền và bộ lọc vẫn áp dụng lại ở request kế tiếp. Nếu filter, sort hoặc version đổi, API nên yêu cầu client bắt đầu trang mới. [PostgreSQL, Row Constructor Comparison](https://www.postgresql.org/docs/current/functions-comparisons.html#ROW-WISE-COMPARISON)

### Mô hình đơn giản hóa và implementation thực tế

Bài dùng một biến revision và một mảng để mô phỏng header và thứ tự. HTTP quy định wire semantics, còn API chọn cách lưu revision, chọn version và serialize cursor. Cơ sở dữ liệu chọn execution plan theo filter, order và index. Nếu dùng header riêng để chọn API version, response cacheable cần `Vary` theo header đó để cache biết các biến thể. URL version tách cache theo URI. NestJS có các chế độ chọn version theo URI, header, media type hoặc extractor tùy chỉnh. [RFC 9110, Vary](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5), [NestJS, Versioning](https://docs.nestjs.com/techniques/versioning)

## workflow

```seq
title: Hai tab cùng sửa một phiếu
actors: Tab A | Tab B | API | DB
Tab A -> API: GET phiếu
API --> Tab A: 200 với ETag v7
Tab B -> API: GET phiếu
API --> Tab B: 200 với ETag v7
Tab A -> API: PATCH với If-Match v7
API -> DB: Ghi nếu revision bằng 7
DB --> API: Đã ghi revision 8
API --> Tab A: 204
Tab B -> API: PATCH với If-Match v7
API -> DB: Ghi nếu revision bằng 7
DB --> API: Không có dòng được ghi
API --> Tab B: 412 Precondition Failed
```

Đọc từ trên xuống. Hai tab giữ cùng revision cho đến lần ghi của A. Để kiểm vị trí xảy ra xung đột, so header gửi đi của B với revision ở DB tại lúc ghi. Sơ đồ giả định tài nguyên còn tồn tại và cả hai tab đều có quyền.

## code

### Ví dụ 1: Hai lần xóa cùng một URI

Mô hình dưới đây biểu diễn trạng thái có hoặc không có liên kết tới một mục.

```js run
const requisitions = new Set(["R42"]);

function deleteRequisition(id) {
  return requisitions.delete(id) ? 204 : 404;
}

for (const attempt of [1, 2]) {
  console.log(attempt, deleteRequisition("R42"), requisitions.has("R42"));
}
```
```output
1 204 false
2 404 false
```

Lần đầu `Set.delete` gỡ mục và trả `true`. Lần hai tập đã thiếu mục đó nên trả `false`. Cả hai lần đều để mục vắng mặt. Mô hình chỉ minh họa một lựa chọn status của API.

**Lỗi thường gặp** Dùng khác biệt status làm bằng chứng DELETE mất tính idempotent.

**Ứng dụng production** Đặc tả rõ khi nào API trả `404` cho mục đã xóa và UI nào có thể coi trạng thái vắng mặt là đã đạt mục tiêu.

### Ví dụ 2: Phân biệt kiểu nội dung gửi lên và kiểu muốn nhận

Gửi một chỉ dẫn thay trường `title` đã tồn tại trên phiếu. Giả sử token fixture còn hợp lệ, revision hiện tại là v7 và API hỗ trợ JSON Patch.

```http
PATCH /v1/requisitions/42 HTTP/1.1
Host: api.example.test
Authorization: Bearer fixture-token
Content-Type: application/json-patch+json
Accept: application/json
If-Match: "v7"
Content-Length: 52

[{"op":"replace","path":"/title","value":"Revised"}]
```

```http
HTTP/1.1 204 No Content
```

Body là 52 byte ASCII khi không tính dấu xuống dòng sau JSON. `Content-Type` hướng server tới bộ diễn giải JSON Patch và `Accept` nêu loại representation mà client muốn nếu response có body. Khi revision còn khớp và patch thành công, ví dụ này chọn `204`. Nếu gửi lại sau lần ghi với tag đã cũ, API có thể trả `412` theo chính sách ở phần internals.

**Lỗi thường gặp** Gửi object `{"title":"Revised"}` trong khi khai báo JSON Patch. Dạng document của JSON Patch là một mảng operation. [RFC 6902, JSON Patch](https://www.rfc-editor.org/rfc/rfc6902.html#section-3)

**Ứng dụng production** Khai báo media type patch được hỗ trợ trong hợp đồng và có thể quảng bá qua `Accept-Patch`. Client có thể GET lại để lấy tag mới sau response `204` không chứa ETag.

### Ví dụ 3: Tiếp tục sau hàng cuối khi hai hàng có cùng timestamp

Timestamp trong fixture là số nguyên biểu diễn thứ tự thời gian. Dữ liệu đầu vào đã được sắp giảm dần theo `(time, id)`.

```js run
const rows = [{ time: 90, id: 5 }, { time: 90, id: 4 }, { time: 80, id: 3 }];
const first = rows.slice(0, 1);
const cursor = first.at(-1);
const next = rows.filter(row =>
  row.time < cursor.time ||
  (row.time === cursor.time && row.id < cursor.id)
).slice(0, 1);

console.log(first[0].id, next[0].id);
```
```output
5 4
```

Bước đầu giữ cặp `(90, 5)`. Ở bước tiếp, hàng 4 qua điều kiện thứ hai vì trùng timestamp và có ID nhỏ hơn. Hàng 3 qua điều kiện thứ nhất, được giữ cho trang kế tiếp. Với SQL, điều kiện tương ứng là `(created_at, id) < ($1, $2)` cùng thứ tự giảm dần đã công bố.

**Lỗi thường gặp** Gói mỗi timestamp hoặc giảm độ chính xác timestamp khi serialize cursor. Cả hai đều có thể làm mốc lệch khỏi hàng đã trả.

**Ứng dụng production** Giữ nguyên độ chính xác từ DB, kiểm dữ liệu cursor lúc giải mã và xem bài 5.2 để chọn index cùng thứ tự khóa và filter.

## comparison

| Cách phân trang | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Offset và limit | Dễ biểu diễn số trang, dễ nhảy trang | Offset sâu vẫn phải bỏ qua các hàng trước. Chèn hoặc xóa trước mốc làm dịch vị trí | Danh sách quản trị nhỏ cần truy cập theo số trang |
| Keyset với cursor | Đi tiếp từ một mốc giá trị, có thể seek với index phù hợp | Khó nhảy ngẫu nhiên. Cần sort duy nhất và chính sách khi sort key đổi | Cuộn liên tục hoặc lấy lần lượt qua danh sách lớn |

| Cách chọn version | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| URI như `/v1/requisitions` | Dễ thấy trong log, route và cache key | Đường dẫn đổi khi client nâng version | API với client cần nâng cấp theo lịch riêng |
| Header riêng như `X-API-Version` | Giữ URI ổn định | Gateway phải chuyển header, cache phải phân biệt biến thể | Hệ thống đã có client SDK hoặc gateway thống nhất |
| Media type trong `Accept` | Gắn lựa chọn với representation | Cần thương lượng, xử lý fallback và `Vary: Accept` rõ ràng | Nhiều representation thực sự cùng tồn tại cho một tài nguyên |

## questions

### Q: REST API là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Tôi thiết kế quanh tài nguyên có URI, cho client đọc hoặc yêu cầu thay đổi qua giao diện thống nhất. Mỗi request gửi đủ ngữ cảnh để xử lý. Ví dụ URI chỉ tới một phiếu và response JSON cho biết trạng thái phiếu đó.

**Sâu:** Stateless là ràng buộc của tương tác, còn server vẫn có thể lưu trạng thái tài nguyên. Uniform interface của REST còn gồm message tự mô tả và hypermedia dẫn dắt trạng thái ứng dụng. **Bẫy follow-up.** API trao JSON qua HTTP có thể dùng nhiều nguyên tắc REST mà chưa đáp ứng mọi ràng buộc của kiểu kiến trúc đó.

### Q: Safe và idempotent khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: rest-api | project: -

**Ngắn:** Safe nói client không yêu cầu thay đổi trạng thái của server. Idempotent nói lặp cùng request có hiệu ứng dự kiến như gửi một lần. GET thuộc cả hai. DELETE có thể thay đổi trạng thái bằng cách gỡ liên kết của URI với chức năng hiện tại. Gửi lại cùng yêu cầu có cùng hiệu ứng dự kiến là liên kết đó đã được gỡ.

**Sâu:** Semantics cho phép side effect phụ như log từng request. Nếu dùng GET để duyệt phiếu, crawler hoặc prefetch có thể kích hoạt việc duyệt. **Bẫy follow-up.** GET đọc hai giá trị khác nhau sau khi có cập nhật từ nơi khác vẫn có thể là safe và idempotent.

### Q: PUT và PATCH khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Với PUT tôi gửi trạng thái muốn đặt tại URI đã biết. Với PATCH tôi gửi chỉ dẫn để sửa trạng thái hiện tại, theo định dạng API hỗ trợ. Tôi chọn PATCH nếu form chỉ gửi những thay đổi đã thực hiện.

**Sâu:** Khi PUT tạo thành công representation cho tài nguyên đích chưa có representation hiện tại, origin server phải trả 201. Khi PUT sửa thành công representation hiện tại, origin server phải trả 200 hoặc 204. PATCH có thể idempotent tùy operation. **Bẫy follow-up.** JSON Patch với operation `add` vào `/items/-` nối thêm một phần tử vào cuối mảng `items` mỗi lần patch được áp dụng. Việc dùng cùng payload chưa đủ để lặp an toàn. [RFC 9110, PUT](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.3.4), [RFC 6902, add](https://www.rfc-editor.org/rfc/rfc6902.html#section-4.1)

### Q: 401 và 403 khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Nếu request thiếu thông tin xác thực hợp lệ, tôi trả 401 với challenge theo cơ chế xác thực. Nếu server hiểu yêu cầu nhưng từ chối, ví dụ tài khoản hợp lệ thiếu quyền duyệt, tôi trả 403.

**Sâu:** `WWW-Authenticate` chỉ cách xác thực cho 401. UI có thể đi vào luồng xác thực theo hợp đồng cụ thể. Với 403 do thiếu quyền, gửi lại cùng thông tin xác thực thường không giúp. **Bẫy follow-up.** Server có thể chọn 404 khi không muốn xác nhận rằng tài nguyên tồn tại.

### Q: Khi nào trả 409, khi nào trả 422?
> type: practical | difficulty: middle | priority: P0 | skills: rest-api | project: -

**Ngắn:** Tôi dùng 409 khi request đụng trạng thái hiện tại, ví dụ phiếu đã khóa. Tôi dùng 422 khi API hiểu body và cú pháp hợp lệ nhưng chỉ dẫn sai nghiệp vụ, ví dụ khoảng ngày bị đảo đầu cuối.

**Sâu:** Trả mã lỗi nghiệp vụ ổn định giúp UI biết phải tải lại phiếu hay sửa field. JSON sai cú pháp có thể trả 400 trước khi tới service. **Bẫy follow-up.** Nếu client gửi `If-Match` và điều kiện đó thất bại, dùng `412` cho trường hợp cập nhật chưa được áp dụng thay vì gộp vào 409.

### Q: Khi nào dùng offset, khi nào dùng cursor?
> type: practical | difficulty: middle | priority: P0 | skills: rest-api | project: -

**Ngắn:** Tôi dùng offset nếu phải nhảy trang và dữ liệu đủ nhỏ. Nếu UI tải thêm theo thứ tự, tôi ưu tiên cursor dạng keyset. Mốc cần chứa cả khóa sort lẫn trường phân định để không mất các dòng trùng giá trị sort.

**Sâu:** Cursor đại diện cho một điểm trong thứ tự. Hai query phải dùng cùng chiều sort và bộ lọc tương ứng. **Bẫy follow-up.** Với khóa sort có thể đổi giữa hai lượt, hàng đã xem có thể dịch xuống sau mốc và xuất hiện lại. Snapshot nhất quán là yêu cầu bổ sung.

### Q: Content-Type và Accept khác nhau thế nào?
> type: mechanism | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Content-Type mô tả body đang gửi. Accept mô tả định dạng response mà client có thể nhận. Với PATCH tôi có thể gửi JSON Patch và yêu cầu server trả JSON thông thường nếu có response body.

**Sâu:** Hai header thuộc hai hướng quyết định khác nhau. API có thể từ chối body lạ với `415`, còn thương lượng response không thành có thể dẫn tới `406`. **Bẫy follow-up.** Accept không chuyển một object JSON thành patch document. Server vẫn đọc input theo Content-Type của request.

### Q: Làm sao tránh tab lưu muộn ghi đè dữ liệu mới?
> type: production | difficulty: middle | priority: P0 | skills: rest-api | project: -

**Ngắn:** Tôi trả ETag khi đọc và yêu cầu UI gửi lại bằng If-Match khi lưu. Backend ràng buộc revision ngay lúc ghi. Nếu revision không còn khớp thì trả 412 để UI tải lại và cho người dùng xem thay đổi.

**Sâu:** Dùng strong validator cho representation đang sửa và gắn kiểm tra với update. Nếu hai bước tách riêng ra, một request có thể chen giữa chúng. **Bẫy follow-up.** `If-Match: *` chỉ kiểm tra sự tồn tại của representation nên nó không bảo vệ một revision cụ thể.

### Q: Đổi amount từ number sang string có cần version mới không?
> type: follow-up | difficulty: middle | priority: P1 | skills: rest-api | project: -

**Ngắn:** Nếu number là kiểu đã công bố, tôi xem đây là thay đổi phá tương thích. Tôi sẽ giữ payload cũ cho client cũ, rồi công bố payload mới qua version hoặc field mới tùy lộ trình nâng cấp.

**Sâu:** Contract test cần kiểm cả kiểu, ý nghĩa dữ liệu và mã lỗi. Thêm field thường tương thích với client dung nạp field lạ, nhưng strict decoder có thể từ chối. **Bẫy follow-up.** Có version trên URL vẫn chưa bảo vệ client nếu server đổi shape ngay trên URL cũ.

### Q: Tại sao CDN có thể trả nhầm payload v2 cho request v1?
> type: production | difficulty: senior | priority: P1 | skills: rest-api | project: -

**Ngắn:** Tôi sẽ so URI, header chọn version và cache key của hai request. Nếu API chọn version bằng header mà cache chỉ dùng URI, một variant có thể bị dùng chung. Tôi sẽ cấu hình cache tách theo header đó và kiểm tra Vary.

**Sâu:** Tái hiện bằng cách prime cache với v2 rồi gọi v1 ở cùng URI với header khác. Kiểm cả khả năng gateway chuyển header và cache thực thi chính sách. **Bẫy follow-up.** Tách version vẫn chưa đủ để cache nội dung riêng tư theo đúng giới hạn người dùng.

## cases

### Case: Client gửi bản ghi thiếu trường qua PUT rồi dữ liệu trở về mặc định
> group: data-consistency | tech: rest-api | priority: P0 | project: -

#### Scenario
Case minh họa: Endpoint nhận cả PUT và PATCH cho cấu hình một danh mục. PUT thay toàn bộ phần client quản lý, còn merge patch chỉ gửi các trường cần sửa. Giá trị mặc định của tiền tệ khi trường vắng trong PUT là USD.

#### Symptom
UI đổi mỗi tên danh mục nhưng tiền tệ từ JPY thành USD.

#### Root Cause
Client dùng PUT với payload của form sửa một trường. Server hiểu payload theo hợp đồng thay toàn bộ và dùng mặc định cho trường bị bỏ.

#### Reproduction
Chạy hai block độc lập. Mỗi block bắt đầu bằng JPY và gửi cùng nội dung đổi tên. Trong fixture, nhánh PATCH mô hình hóa merge patch với các field chuỗi không null.

#### Debugging
So Network method, Content-Type và các field đã gửi với hợp đồng endpoint. Kiểm tra trạng thái server trước và sau request để loại trừ lỗi chỉ hiển thị ở UI.

#### Tools
DevTools Network, truy vết request theo ID và contract test cho hai method.

#### Solution
Gửi PATCH theo media type merge patch vì form chỉ sở hữu trường `name`. Fixture chọn nhánh theo method và lược bỏ lớp HTTP.

#### Code Before
```js run
const current = { name: "Catalog", currency: "JPY" };
function update(method, input) {
  return method === "PUT"
    ? { currency: "USD", ...input }
    : { ...current, ...input };
}
const saved = update("PUT", { name: "Supplies" });
console.log(saved.name, saved.currency);
```
```output
Supplies USD
```

#### Code After
```js run
const current = { name: "Catalog", currency: "JPY" };
function update(method, input) {
  return method === "PUT"
    ? { currency: "USD", ...input }
    : { ...current, ...input };
}
const saved = update("PATCH", { name: "Supplies" });
console.log(saved.name, saved.currency);
```
```output
Supplies JPY
```

#### Trade-off
PATCH cho phép UI gửi payload nhỏ nhưng cần thống nhất nghĩa của field vắng và `null`. Với JSON Merge Patch, `null` trong object patch yêu cầu xóa member. [RFC 7396, JSON Merge Patch](https://www.rfc-editor.org/rfc/rfc7396.html#section-2)

#### Prevention
Thêm contract test gửi payload chỉ có `name` rồi đọc lại `currency`. Giữ test riêng cho biểu diễn toàn bộ của PUT.

#### Interview Answer
Nếu đổi tên mà tiền tệ cũng đổi, tôi sẽ xem UI có gửi PUT với body chỉ chứa tên không. Với hợp đồng này, server đã thay bản cấu hình và áp mặc định. Tôi đổi form sang gửi merge patch rồi kiểm rằng tiền tệ cũ vẫn giữ nguyên.

### Case: Mục cuối trang đầu lặp lại khi danh sách có bản ghi mới
> group: data-consistency | tech: rest-api | priority: P0 | project: -

#### Scenario
Case minh họa: Một danh sách cuộn dần theo ID giảm dần. Có thêm một mục mới sau khi UI lấy trang đầu.

#### Symptom
Trang đầu có ID 5 và 4. Trang tiếp lại bắt đầu bằng ID 4.

#### Root Cause
Offset 2 tính trên danh sách mới. Mục 6 đã chiếm một vị trí trước hai hàng đã đọc nên vị trí cũ của ID 4 bị dịch.

#### Reproduction
Chạy mỗi block độc lập. In trang đầu, chèn ID 6, sau đó lấy hai mục kế tiếp.

#### Debugging
Lưu hai request và chụp thứ tự hàng tại mỗi lượt đọc. Đối chiếu vị trí của ID 4 trước và sau khi chèn.

#### Tools
Fixture có thứ tự cố định, DevTools Network và log tham số truy vấn trang.

#### Solution
Dùng ID cuối trang trước làm mốc loại trừ. Với thứ tự giảm dần, trang sau chọn ID nhỏ hơn mốc.

#### Code Before
```js run
const ids = [5, 4, 3, 2];
const first = ids.slice(0, 2);
ids.unshift(6);
const next = ids.slice(first.length, first.length + 2);
console.log(first.join(","), next.join(","));
```
```output
5,4 4,3
```

#### Code After
```js run
const ids = [5, 4, 3, 2];
const first = ids.slice(0, 2);
ids.unshift(6);
const next = ids.filter(id => id < first.at(-1)).slice(0, 2);
console.log(first.join(","), next.join(","));
```
```output
5,4 3,2
```

#### Trade-off
Mục 6 ở phía trước cursor, nên người dùng cần tải lại từ đầu để thấy nó. Keyset phù hợp khi thao tác hiện tại là tải tiếp danh sách.

#### Prevention
Viết test chèn giữa hai lượt lấy trang. Với nhiều khóa sort, thêm test có giá trị khóa chính của sort trùng nhau.

#### Interview Answer
Tôi sẽ xem hàng mới vào trước hay sau vị trí đã đọc. Ở đây offset đếm lại trên danh sách đổi vị trí. Vì UI cần tải tiếp, tôi dùng ID cuối làm điểm tiếp tục, rồi cho lần làm mới danh sách lấy các mục mới ở trên.

### Case: Form duyệt hiện lại hộp đăng nhập cho người đã xác thực
> group: auth | tech: rest-api | priority: P0 | project: -

#### Scenario
Case minh họa: Frontend mở luồng đăng nhập lại trên 401. Một endpoint duyệt phiếu dùng 401 cho cả thiếu quyền.

#### Symptom
Người dùng đăng nhập lại nhưng vẫn bị trả về hộp đăng nhập khi bấm duyệt.

#### Root Cause
Backend dùng cùng status cho credential vắng và quyền vắng. UI vì thế xử lý từ chối quyền như thất bại xác thực.

#### Reproduction
Chạy hai block với request thiếu principal, request có principal chỉ được đọc và request có principal được duyệt. Fixture mô phỏng status của API và nhánh UI.

#### Debugging
So kết quả kiểm credential với quyết định policy trước khi map sang HTTP. Đối chiếu status đó với nhánh xử lý ở interceptor phía client.

#### Tools
DevTools Network và log quyết định quyền chỉ chứa mã lý do cùng request ID.

#### Solution
Giữ 401 cho thiếu xác thực. Trả 403 khi principal hợp lệ thiếu quyền. Adapter thật gửi thêm challenge cho nhánh 401.

#### Code Before
```js run
function status(principal) {
  if (!principal) return 401;
  if (!principal.canApprove) return 401;
  return 204;
}
for (const principal of [null, { canApprove: false }, { canApprove: true }]) {
  const code = status(principal);
  console.log(code, { 401: "sign-in", 403: "denied", 204: "approved" }[code]);
}
```
```output
401 sign-in
401 sign-in
204 approved
```

#### Code After
```js run
function status(principal) {
  if (!principal) return 401;
  if (!principal.canApprove) return 403;
  return 204;
}
for (const principal of [null, { canApprove: false }, { canApprove: true }]) {
  const code = status(principal);
  console.log(code, { 401: "sign-in", 403: "denied", 204: "approved" }[code]);
}
```
```output
401 sign-in
403 denied
204 approved
```

#### Trade-off
403 giúp UI giải thích người dùng thiếu quyền. Nếu endpoint cần che sự tồn tại của một tài nguyên, thiết kế trả 404 nhất quán cho người không được biết về tài nguyên đó.

#### Prevention
Đặt hai test auth riêng với credential thiếu và với credential hợp lệ nhưng thiếu quyền. Kiểm cả challenge ở nhánh 401.

#### Interview Answer
Nếu đăng nhập lại vẫn quay về hộp đăng nhập, tôi sẽ tách kết quả xác thực và kết quả phân quyền trên cùng request. Người dùng ở đây đã xác thực được. Trả 403 cho nhánh thiếu quyền giúp UI hiển thị lý do đúng và giữ 401 cho nhánh cần đăng nhập.

### Case: Bản sửa cũ ghi đè tên do endpoint bỏ qua If-Match
> group: data-consistency | tech: rest-api | priority: P0 | project: -

#### Scenario
Case minh họa: Hai tab mở cùng bản ghi ở revision 1, rồi mỗi tab thay tên theo ý khác nhau. Cả hai client gửi tag đọc được lúc mở form.

#### Symptom
Tab A báo đã lưu. Ngay sau đó tên A bị ghi đè bởi tab B dù B gửi tag cũ.

#### Root Cause
Handler nhận `If-Match` nhưng không dùng nó để ràng buộc thao tác ghi.

#### Reproduction
Chạy từng block với cùng giá trị tag `"v1"` cho hai lần ghi. Quan sát status lần hai và tên cuối.

#### Debugging
Kiểm header ở gateway và handler. So revision của DB sau lần A với điều kiện thực sự trong câu lệnh ghi từ B.

#### Tools
Hai request HTTP tuần tự, log revision và test update có điều kiện.

#### Solution
Kiểm tra tag cùng thao tác ghi. Fixture đồng bộ dùng đúng một tag cụ thể với bản ghi luôn tồn tại. Ứng dụng thật cần parse cú pháp header và ghi có điều kiện nguyên tử.

#### Code Before
```js run
const row = { revision: 1, name: "Initial" };
function save(ifMatch, name) {
  row.name = name;
  row.revision++;
  return 204;
}
console.log(save('"v1"', "A"), save('"v1"', "B"), row.name);
```
```output
204 204 B
```

#### Code After
```js run
const row = { revision: 1, name: "Initial" };
function save(ifMatch, name) {
  if (ifMatch !== '"v' + row.revision + '"') return 412;
  row.name = name;
  row.revision++;
  return 204;
}
console.log(save('"v1"', "A"), save('"v1"', "B"), row.name);
```
```output
204 412 A
```

#### Trade-off
Client phải giữ validator và có luồng xử lý xung đột. Hai sửa đổi ở hai field khác nhau vẫn có thể xung đột nếu validator bao phủ toàn representation.

#### Prevention
Chạy test hai cập nhật cùng revision và kiểm đúng một lần ghi thành công. Kiểm cả dữ liệu cuối cùng trong nguồn lưu.

#### Interview Answer
Tôi sẽ lấy ETag của cùng một lần đọc rồi gửi hai bản sửa. Nếu cả hai đều ghi được, tôi sẽ đưa revision vào điều kiện ghi. Khi update thứ hai không khớp nữa, API trả 412 để người dùng thấy bản mới trước khi sửa tiếp.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| REST APIs | Technical Skills + Experience | Attainia | Mở rộng REST API cho approval workflow, gồm kiểm tra sửa và xóa, thay workflow, hủy hoặc lưu trữ requisition. | Có minh chứng dự án | Kể phần API đã làm theo CV. Kiến thức bổ trợ phỏng vấn gồm conditional request, keyset pagination và versioning. |

## english

### EN: What makes a GET request safe?

**VI:** Điều gì làm cho GET là một request safe?

**Answer:** The client asks to read a resource. The server may still write an access log.

**Answer VI:** Client yêu cầu đọc tài nguyên. Server vẫn có thể ghi access log.

**Vocabulary:** resource /ˈrisɔrs/ tài nguyên, access /ˈæksɛs/ truy cập

**Grammar:** `May + động từ nguyên mẫu` diễn tả khả năng được phép xảy ra.

### EN: Can two DELETE requests return different status codes?

**VI:** Hai request DELETE giống nhau có thể trả status khác nhau không?

**Answer:** Yes. The first call can remove the item. The second call can return 404 because the item is already gone.

**Answer VI:** Có. Lần gọi đầu có thể xóa mục. Lần gọi sau có thể trả 404 vì mục đã vắng mặt.

**Vocabulary:** remove /rɪˈmuv/ gỡ bỏ, gone /ɡɔn/ đã vắng mặt

**Grammar:** `Because + mệnh đề` nêu nguyên nhân trả 404.

### EN: When would you choose PATCH for an edit form?

**VI:** Khi nào bạn chọn PATCH cho form chỉnh sửa?

**Answer:** I would use PATCH when the form sends only the intended changes. The API must document the patch format it accepts.

**Answer VI:** Tôi sẽ dùng PATCH khi form chỉ gửi những thay đổi muốn thực hiện. API phải tài liệu hóa định dạng patch mà nó nhận.

**Vocabulary:** edit /ˈɛdɪt/ chỉnh sửa, format /ˈfɔrˌmæt/ định dạng

**Grammar:** `Would use` diễn đạt lựa chọn trong tình huống được hỏi.

### EN: What should the UI do after a stale edit gets a 412?

**VI:** UI nên làm gì khi bản sửa từ dữ liệu cũ nhận 412?

**Answer:** I would load the latest version. Then I would show the differences before the user submits another edit.

**Answer VI:** Tôi sẽ tải phiên bản mới nhất. Sau đó tôi sẽ hiển thị khác biệt trước khi người dùng gửi bản sửa khác.

**Vocabulary:** stale /steɪl/ đã cũ, submit /səbˈmɪt/ gửi

**Grammar:** `Before + chủ ngữ + hiện tại đơn` mô tả thứ tự giữa hai hành động.

### EN: Why does a keyset cursor need a tie-breaker?

**VI:** Vì sao cursor của keyset cần trường phân định khi trùng khóa sort?

**Answer:** Two rows can share the same timestamp. A unique ID tells the server which row came last on the previous page.

**Answer VI:** Hai hàng có thể trùng timestamp. ID duy nhất giúp server biết hàng nào đứng cuối trang trước.

**Vocabulary:** timestamp /ˈtaɪmˌstæmp/ dấu thời gian, previous /ˈpriviəs/ trước đó

**Grammar:** `Which row came last` là câu hỏi gián tiếp, dùng trật tự chủ ngữ rồi động từ.

### EN: What would you test when releasing a new API version?

**VI:** Bạn kiểm thử gì khi phát hành version API mới?

**Answer:** I would test both versions with real client payloads. I would check caching too if a header selects the version.

**Answer VI:** Tôi sẽ kiểm cả hai version bằng payload từ client thực tế. Tôi cũng sẽ kiểm cơ chế cache nếu header quyết định version.

**Vocabulary:** release /rɪˈlis/ phát hành, cache /kæʃ/ bộ nhớ đệm

**Grammar:** `If + hiện tại đơn` nêu điều kiện để thực hiện phép kiểm.

## quick-review

### Key concepts

- Resource có URI, representation có media type. Mỗi request đến API stateless mang đủ ngữ cảnh để xử lý.
- Safe mô tả tính chất đọc của yêu cầu. Idempotent mô tả hiệu ứng dự kiến khi gửi request giống nhau nhiều lần.
- PUT đặt trạng thái tại URI đích. PATCH áp dụng chỉ dẫn theo định dạng được công bố. POST xử lý body theo hợp đồng tài nguyên.

### Mechanisms

- `Content-Type` chọn cách xử lý body. `Accept` thương lượng định dạng trả về. `Vary` cho cache biết header nào được dùng để chọn biến thể.
- `If-Match` dùng strong comparison và cần được ràng buộc với lần ghi thật. `If-None-Match` trên GET có thể dẫn đến 304 khi tag khớp.
- Offset bỏ qua số dòng cố định. Keyset tìm tiếp sau cặp giá trị ở hàng cuối đã trả, theo cùng bộ lọc và thứ tự.

### Common mistakes

- Dùng GET cho thao tác duyệt, hoặc đòi mọi lần DELETE phải có cùng status để được gọi là idempotent.
- Trả 401 cho mọi lỗi quyền và làm UI đăng nhập lặp. Trả 409 cho điều kiện `If-Match` thất bại trong đường cập nhật.
- Gửi body của form sửa một field qua PUT khi hợp đồng coi field vắng là mặc định.

### Production solutions

- Kiểm request và response qua Network, gồm cả method, status, header và representation.
- Đặt test hai lần ghi với cùng revision. Kiểm insert giữa hai lượt lấy trang và giá trị trùng sort key.
- Mở version mới song song khi hợp đồng đổi. Kiểm client cũ đi qua cùng proxy và cache như lúc phát hành thật.

### Interview keywords

- Uniform interface, safe method, idempotency, strong ETag, precondition, content negotiation, stable sort, keyset, `Vary`.

### Câu hỏi đào sâu

- Nếu API đổi sort từ thời điểm tạo sang thời điểm sửa, cursor cũ cần được xử lý ra sao?
- Nếu GET lấy tài nguyên với `If-None-Match` nhận 304, client lấy body ở đâu và còn cần kiểm header cache nào?
