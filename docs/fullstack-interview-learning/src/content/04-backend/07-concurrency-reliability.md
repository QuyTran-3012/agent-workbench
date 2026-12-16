Nếu bấm gửi một lần rồi nhận timeout, lần gửi lại sẽ tạo thêm một giao dịch hay lấy được kết quả cũ? Bài này theo dấu thao tác từ API đến database, đến worker và qua lần retry. Kinh nghiệm làm form, API và luồng thanh toán trong CV là điểm xuất phát để giải thích trạng thái UI khi backend chưa xác nhận được kết quả.

## objectives

- Vẽ được lịch xen kẽ dẫn tới lost update hoặc hai yêu cầu cùng vượt qua một bước kiểm tra.
- Thiết kế được một `Idempotency-Key` có phạm vi, fingerprint, ràng buộc duy nhất và response để phát lại.
- Quyết định được khi nào nên retry, chọn deadline chung và tính backoff mũ có jitter.
- Mô tả được cửa sổ lỗi trước và sau khi worker ack, rồi chọn cách xử lý giao lại.
- Chọn được mã phản hồi, trạng thái tra cứu và metric để vận hành API khi dependency chậm hoặc queue tồn đọng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| concurrency | /kənˈkɝənsi/ | xử lý đồng thời | Nhiều lượt xử lý cùng tiến triển và có thể xen giữa các bước |
| race condition | /ˈreɪs kənˌdɪʃən/ | lỗi tranh chấp | Tính đúng phụ thuộc vào thứ tự xen kẽ giữa các thao tác |
| lost update | /ˌlɔst ˈʌpˌdeɪt/ | cập nhật bị mất | Một lượt ghi đè kết quả ghi trước bằng dữ liệu đọc từ trạng thái cũ |
| idempotency | /ˌaɪdəmˈpoʊtənsi/ | tính lũy đẳng | Nhiều request giống nhau có hiệu ứng dự kiến như một request |
| fingerprint | /ˈfɪŋɡɚˌprɪnt/ | dấu vân tay dữ liệu | Dấu nhận diện input theo hợp đồng để phát hiện tái sử dụng key sai |
| timeout | /ˈtaɪmˌaʊt/ | giới hạn chờ | Thời gian tối đa phía gọi chờ một giai đoạn hay một lần gọi |
| deadline | /ˈdɛdˌlaɪn/ | hạn cuối | Mốc kết thúc chung cho cả thao tác, gồm chờ và các lần thử |
| exponential backoff | /ˌɛkspəˈnɛnʃəl ˈbækˌɔf/ | lùi nhịp theo hàm mũ | Tăng cửa sổ chờ qua các lần thử, thường có trần |
| jitter | /ˈdʒɪtɚ/ | độ lệch ngẫu nhiên | Rải lần thử lại của nhiều client ra các thời điểm khác nhau |
| acknowledgment | /əkˈnɑlɪdʒmənt/ | xác nhận đã xử lý | Tín hiệu để queue biết có thể kết thúc lượt giao job |
| redelivery | /ˌridɪˈlɪvəri/ | giao lại | Queue đưa lại một job chưa được xác nhận theo hợp đồng giao nhận |
| transactional outbox | /trænˈzækʃənəl ˈaʊtˌbɑks/ | hộp gửi cùng giao dịch | Lưu thay đổi nghiệp vụ và sự kiện cần gửi trong cùng transaction |

## fundamentals

### WHAT: Tách tranh chấp dữ liệu khỏi việc lặp yêu cầu

Concurrency xảy ra ngay cả trong một process Node.js khi handler A đọc dữ liệu rồi `await` và handler B chạy trong lúc chờ. Hai yêu cầu khác nhau có thể cùng thấy còn một suất. Cần điều kiện ghi nguyên tử để chỉ một yêu cầu nhận suất. Hai bản gửi của cùng một thao tác lại cần một danh tính chung để trả cùng kết quả. Đặt key chống lặp mới cho từng lần gửi sẽ làm chúng trở thành hai thao tác với server.

Theo HTTP, safe nói về hiệu ứng yêu cầu mang tính đọc, còn idempotent nói về hiệu ứng dự kiến khi lặp. Chẳng hạn `PUT` và `DELETE` có semantics idempotent dù chúng có thể thay đổi trạng thái, và status của hai response có thể khác. `POST` cần một hợp đồng riêng nếu client muốn gửi lặp an toàn. Bài 4.5 trình bày cụ thể safe, PUT/PATCH, status và offset/keyset. [RFC 9110, Safe Methods and Idempotent Methods](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2)

### WHY: Timeout tạo ra trạng thái chưa biết kết quả

Hết thời gian chờ có thể do request chưa đến server, server đang xử lý, hoặc server đã commit rồi nhưng response bị mất. Client cần giữ operation ID hoặc Idempotency-Key để tra cứu hay gửi lại theo hợp đồng. Khi gọi dịch vụ ngoài, abort phía gọi có thể đóng đường chờ cục bộ nếu thư viện hỗ trợ tín hiệu, trong khi dịch vụ đích vẫn có thể hoàn thành thay đổi.

### HOW: Đặt giới hạn cho cả thao tác và cho từng tầng

- Thử một lần trong timeout phù hợp với dependency và phần deadline còn lại. Chỉ thử lại khi lỗi có thể tạm thời **và** thao tác có semantics phù hợp, có hợp đồng dedupe còn hiệu lực hoặc có bằng chứng lần trước chưa được áp dụng. Timeout một mình không xác định được điều kiện đó.
- Giới hạn số lần thử và thời gian tổng. Với lần retry thứ `i`, bắt đầu từ `i = 0`, đặt trần cửa sổ `min(cap, base * 2 ** i)`. Full jitter lấy một delay ngẫu nhiên trong cửa sổ. Khi server gửi `Retry-After` hợp lệ, tôn trọng thời gian chờ được chỉ định nếu ngân sách cho phép. Nếu đợi sẽ quá hạn thì kết thúc ở client. Retry ở một tầng chủ động để tránh nhân số lượt gọi giữa nhiều tầng. [RFC 9110, Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3), [AWS Builders’ Library, Timeouts, retries, and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- Đưa việc dài như tạo export ra background job. API có thể trả `202 Accepted` sau khi lưu chấp nhận một cách bền vững, kèm ID hoặc đường dẫn trạng thái. Worker nhận job, kiểm điều kiện, ghi kết quả rồi ack theo cơ chế của queue. Giới hạn concurrency, số lần chạy lại và chuyển job lỗi liên tục sang nơi điều tra nếu hệ thống queue hỗ trợ. [RFC 9110, 202 Accepted](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.3), [NestJS, Queues](https://docs.nestjs.com/techniques/queues)

### Khi nào dùng, khi nào không

- Dùng ghi có điều kiện để bảo vệ bất biến đơn giản ngay trên hàng cần sửa. Nếu bất biến liên quan nhiều hàng hoặc nhiều phép ghi, chọn transaction và cơ chế khóa, constraint hoặc isolation theo bài 5.3.
- Retry lỗi vận chuyển hoặc lỗi quá tải khi chính sách endpoint cho phép. Với `400`, `422` và lỗi quyền, sửa đầu vào hoặc quyền trước khi gửi lại. `409` chỉ đáng thử lại theo cơ chế riêng, ví dụ API ghi rõ thao tác cùng key còn đang xử lý và chỉ định cách chờ hoặc tra cứu.
- Dùng queue khi kết quả có thể đến sau và tác vụ cần tồn tại qua việc restart tiến trình. Một task best-effort chấp nhận bị mất có thể dùng cơ chế nhẹ hơn. `setTimeout` hay promise chạy trong process chỉ tồn tại trong vòng đời process đó.

### Hiểu lầm thường gặp

- Check key rồi làm nghiệp vụ rồi mới ghi key qua các bước độc lập có lỗ hổng race. Key store trong RAM cũng tách rời giữa các instance. Cần ràng buộc unique ở nơi mọi lượt gửi cùng đi qua, và với hiệu ứng local, chốt dữ liệu nghiệp vụ cùng response trong một transaction.
- `Promise.race` cho phía chờ một kết quả sớm. Promise thua cuộc vẫn có thể tiếp tục. Muốn yêu cầu dừng tác vụ cần cơ chế hủy mà tác vụ thực sự hỗ trợ.
- Queue có thể giao lại cùng một job sau crash. Thiết kế handler theo mô hình at-least-once khi đó là hợp đồng của queue. Job ID để nhận ra bản giao lại và khóa tạm của worker phục vụ hai mục đích khác nhau.

## internals

Xét một API tạo phiếu trong PostgreSQL, sử dụng transaction `READ COMMITTED`. Scope của key gồm tenant, caller và operation. API xác thực và kiểm quyền trước khi tạo hoặc phát lại kết quả. Fingerprint được tính trên biểu diễn ổn định của input có ý nghĩa đối với thao tác, chẳng hạn payload đã kiểm tra và tham số đường dẫn liên quan. Hai client gửi cùng key nhưng fingerprint khác phải nhận lỗi theo hợp đồng riêng, ví dụ `422 KEY_PAYLOAD_MISMATCH`.

| Bước | Cơ chế | Kết quả khi có hai request giống nhau |
|---|---|---|
| 1. Giữ chỗ | `INSERT ... ON CONFLICT DO NOTHING RETURNING ...` vào bảng có unique key theo scope | Chỉ request lấy được hàng trả về mới chạy nhánh tạo phiếu |
| 2. Xử lý xung đột | Insert thứ hai có thể chờ transaction đang giữ key quyết định | Nếu request đầu rollback, request thứ hai có thể giành được chỗ. Nếu request đầu commit, request thứ hai không insert |
| 3. Chốt tác động | Request thắng ghi phiếu và lưu status, body cùng header có ý nghĩa như `Location` trong cùng transaction | Sau commit, kết quả còn tồn tại dù API chết trước khi trả response |
| 4. Phát lại | Request không insert đọc hàng đã lưu bằng statement mới ở `READ COMMITTED` rồi so fingerprint | Cùng fingerprint thì phát lại kết quả. Khác fingerprint thì trả lỗi mà không tạo thêm phiếu. Nếu hàng đã bị dọn trong lúc chờ, xử lý theo chính sách key hết hạn |
| 5. Hết thời hạn | API xóa dữ liệu theo thời gian giữ đã công bố, tránh xóa một key còn trong cửa sổ retry | Sau khi hết hạn, cần tra cứu kết quả nghiệp vụ theo ID nếu chưa rõ kết quả. Gửi lại sau TTL có thể tạo thao tác mới |

Tại bước 4, một statement mới quan trọng vì `ON CONFLICT DO NOTHING` có thể bị ảnh hưởng bởi transaction khác mà hàng xung đột chưa xuất hiện trong snapshot của statement đó. Nếu chính sách ưu tiên trả lời sớm thay vì chờ, cần thiết kế trạng thái in-flight quan sát được, hoặc giới hạn thời gian chờ rồi xử lý rollback và trả kết quả theo hợp đồng. Với kết quả lỗi, công bố loại nào được lưu. Ví dụ lưu kết quả nghiệp vụ đã chốt, còn lỗi tạm thời trước commit có thể rollback cả key để cho phép lần thử hợp lệ kế tiếp. [PostgreSQL 17, Read Committed](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED), [PostgreSQL 17, INSERT](https://www.postgresql.org/docs/17/sql-insert.html)

Một transaction DB chỉ bao được thay đổi trong DB đó. Nếu nhà cung cấp ngoài đã tạo tác động rồi nhưng ứng dụng chưa lưu kết quả, rollback local vẫn để lại tác động bên ngoài. Cần operation ID ổn định, hỗ trợ dedupe hoặc tra cứu từ nhà cung cấp và đối soát kết quả chưa rõ. Kiến thức bổ trợ là **transactional outbox**. Lưu row chứa sự kiện cùng transaction với dữ liệu nghiệp vụ. Relay gửi sự kiện đã commit và đánh dấu đã gửi sau khi được xác nhận. Nếu relay chết ở giữa hai bước, sự kiện có thể gửi lại. Consumer dùng event ID và thao tác ghi idempotent để chịu giao trùng. [AWS Prescriptive Guidance, Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

### Mô hình đơn giản hóa và implementation thực tế

Simulator dùng đồng hồ giả lập, một store và backoff mũ cố định. Phản hồi `409` khi key còn chạy là chính sách của mô hình. Ví dụ PostgreSQL giữ luôn key và kết quả trong transaction local, nên insert trùng có thể chờ rồi đọc kết quả đã commit. Với job queue thật cần xem cách hệ thống giữ quyền xử lý, renew lock hoặc đặt visibility timeout, xử lý crash và giới hạn redelivery. Cả key store lẫn queue đều cần kiểm tình huống restart trên cùng dữ liệu bền vững.

## workflow

```seq
title: Request tạo phiếu đã commit nhưng client mất response
actors: Client | API | DB
Client -> API: POST /exports, key X
API -> DB: Giữ key X, ghi phiếu và response trong transaction
DB --> API: Commit thành công
note: Client hết timeout trước khi nhận response
Client -> API: POST /exports, cùng key X và payload
API -> DB: Insert không tạo hàng mới, đọc kết quả đã lưu
DB --> API: Response của key X
API --> Client: 201 và Location của phiếu cũ
```

Đọc lần gửi đầu tới mốc commit trước, rồi theo lần gửi thứ hai. API trả lại status và `Location` đã lưu. Nếu xác nhận đầu tiên là `202` cho một job, client dùng cùng ID job để poll trạng thái. Job đã hoàn tất thì API trạng thái trả kết quả theo hợp đồng riêng của endpoint tra cứu.

Trong simulator **Retry, Backoff và Idempotency Key**, chọn **Response bị mất** ở một lần gửi đầu và giữ các giá trị mặc định khác. So số charge khi tắt store, bật store và bật thêm **Client sinh key mới mỗi lần retry (sai)**. Sau đó chọn **Server chậm (quá timeout)** với timeout 500 ms và bật store để thấy key còn chạy. Simulator retry `409` trong tình huống cụ thể và chưa dùng jitter. Ví dụ backoff bên dưới thêm jitter và deadline để so cách hai client phân lịch.

## code

### Ví dụ 1: Giảm suất bằng một phép ghi có điều kiện

Chạy trong một session PostgreSQL. Hai lệnh `UPDATE` tượng trưng cho hai yêu cầu nhận suất. Để quan sát tranh chấp giữa các session thật, dùng một bảng fixture dùng chung thay cho bảng tạm, giữ transaction đầu mở trước khi chạy lệnh thứ hai và commit nó khi đã thấy lượt thứ hai chờ.

```sql
create temporary table interview_slots (
  id integer primary key,
  remaining integer not null check (remaining >= 0)
);
insert into interview_slots values (1, 1);

update interview_slots set remaining = remaining - 1
where id = 1 and remaining > 0 returning remaining;

update interview_slots set remaining = remaining - 1
where id = 1 and remaining > 0 returning remaining;
```

Lần đầu trả một hàng có `remaining = 0`. Lần hai không trả hàng nào. Ở `READ COMMITTED`, khi lệnh thứ hai phải chờ người ghi trước, PostgreSQL đánh giá lại `WHERE` trên phiên bản hàng mới sau khi lượt trước commit. Với thao tác nhận suất còn cần tạo bản ghi đặt chỗ, đặt cả hai lệnh vào một transaction và chỉ tạo đặt chỗ nếu lệnh giảm trả về một hàng. [PostgreSQL 17, Read Committed](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED)

**Lỗi thường gặp** Kiểm `remaining > 0` trong một truy vấn đọc rồi ghi `remaining = remembered - 1` vô điều kiện. Khi hai lượt đều đọc `1`, cả hai có thể cùng thành công.

**Ứng dụng production** Chuyển số hàng được cập nhật thành quyết định nghiệp vụ. Nếu một ID vắng và một ID hết suất có hợp đồng lỗi khác nhau, xử lý hai tình huống đó rõ ràng tại biên.

### Ví dụ 2: Ràng buộc duy nhất và response được chốt cùng dữ liệu

Chạy SQL theo thứ tự trong một session PostgreSQL, bắt đầu với hai bảng tạm mới. Chuỗi fingerprint đại diện cho dấu đã tính từ payload chuẩn hóa. Ví dụ giữ status, body JSON và `Location` để dựng lại response có cùng nội dung.

```sql
create temporary table interview_export (
  id bigint generated always as identity primary key,
  name text not null
);
create temporary table interview_idempotency (
  scope text not null,
  request_key text not null,
  fingerprint text not null,
  status integer,
  body jsonb,
  location text,
  primary key (scope, request_key)
);

begin isolation level read committed;
with claim as (
  insert into interview_idempotency (scope, request_key, fingerprint)
  values ('tenant-a/user-a/create-export', 'key-1', 'digest-of-catalog')
  on conflict (scope, request_key) do nothing
  returning request_key
)
insert into interview_export (name)
select 'catalog' from claim
returning id;

-- Fixture: nhánh thắng vừa nhận id = 1 từ bảng mới.
update interview_idempotency
set status = 201, body = jsonb_build_object('id', 1), location = '/exports/1'
where scope = 'tenant-a/user-a/create-export' and request_key = 'key-1';
commit;

begin isolation level read committed;
insert into interview_idempotency (scope, request_key, fingerprint)
values ('tenant-a/user-a/create-export', 'key-1', 'digest-of-catalog')
on conflict (scope, request_key) do nothing
returning request_key;

select fingerprint, status, body, location
from interview_idempotency
where scope = 'tenant-a/user-a/create-export' and request_key = 'key-1';
commit;
```

Lượt đầu insert một phiếu và lưu response. Lượt sau nhận 0 hàng từ `RETURNING`, đọc `201`, body `{"id":1}`, `/exports/1` rồi lớp ứng dụng so fingerprint trước khi phát lại. Trong API thật, bind ID từ `RETURNING` vào câu cập nhật, chỉ cập nhật ở nhánh thắng và kiểm cả lỗi commit trước khi gửi response. Để thử hai session, dùng bảng fixture dùng chung và cho session thứ hai chạy từ `BEGIN` ngay trước commit đầu. Nếu transaction đầu rollback, session thứ hai có thể insert được và phải chạy nhánh thắng của chính nó. [PostgreSQL 17, INSERT](https://www.postgresql.org/docs/17/sql-insert.html)

**Lỗi thường gặp** Dùng `ON CONFLICT DO UPDATE` để thay fingerprint bằng payload của lần gửi sau. Làm vậy mất dấu input gốc và phá kiểm tra tái sử dụng key.

**Ứng dụng production** Dùng tham số SQL cho giá trị từ client, giới hạn độ dài key và giữ response vừa đủ để phát lại. Những header theo từng lần gửi như request ID có thể được tạo mới, còn status, biểu diễn và `Location` giữ theo hợp đồng. Nếu cần replay byte giống hệt, chọn định dạng lưu giữ được byte gốc.

### Ví dụ 3: Full jitter với ngân sách chung

Giả sử thao tác đã được đánh giá là an toàn để retry và lỗi trước đó cho phép thử lại. Hàm sau nhận thời gian còn lại và một hàm sinh số để phép thử có output ổn định.

```js run
function planRetry(index, remainingMs, random) {
  const windowMs = Math.min(800, 100 * 2 ** index);
  const delayMs = Math.floor(random() * windowMs);
  const minAttemptMs = 25;
  if (delayMs + minAttemptMs > remainingMs) return "stop";
  return delayMs;
}

console.log(planRetry(0, 250, () => 0.25));
console.log(planRetry(0, 250, () => 0.75));
console.log(planRetry(2, 250, () => 0.75));
console.log(planRetry(5, 500, () => 0.5));
```
```output
25
75
stop
400
```

Hai client cùng cửa sổ đầu là 100 ms nhưng có độ chờ khác nhau. Ở retry thứ ba, cửa sổ là 400 ms và delay thử là 300 ms, vượt ngân sách. Ở retry thứ sáu, cửa sổ chạm trần 800 ms, delay 400 vẫn chừa đủ chỗ. Đây là bước lập lịch. Vòng gọi thật còn cần số lần gửi tối đa, kiểm deadline lại sau khi thức dậy và cap timeout mỗi lần theo thời gian còn lại.

**Lỗi thường gặp** Tính delay có jitter rồi cho mỗi lần thử dùng lại timeout gốc. Chuỗi delay và timeout có thể vượt thời gian chờ mà UI cam kết.

**Ứng dụng production** Truyền deadline theo luồng gọi, đo elapsed time bằng đồng hồ đơn điệu trong tiến trình, ghi metric retry theo dependency và chừa ngân sách cho bước trả response.

## comparison

| Cơ chế | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Ghi có điều kiện trên DB | Kiểm và ghi hợp nhất tại nơi lưu dữ liệu, chịu nhiều API instance | Cần xử lý kết quả 0 hàng và transaction nếu còn tác động đi kèm | Giảm suất hoặc chuyển trạng thái có điều kiện |
| Idempotency key và response đã lưu | Nối các lần gửi của cùng thao tác và xử lý mất response sau commit | Tốn storage, cần chính sách TTL, scope và bảo vệ response | Tạo phiếu qua POST có hợp đồng retry |
| Khóa DB cho đoạn đọc rồi ghi | Giữ trạng thái ổn định trong đoạn cần đọc nhiều dữ liệu trước khi quyết định | Tăng chờ, có thể deadlock nếu thứ tự khóa khác nhau | Bất biến cần đọc và cập nhật dưới cùng khóa, xem bài 5.3 |

| Cách thực hiện tác vụ | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Xử lý trong request | Trả kết quả ngay, ít trạng thái điều phối | Bị ràng buộc bởi timeout và kéo dài thời gian giữ tài nguyên | Ghi local nhanh hoặc truy vấn có giới hạn |
| Durable job và endpoint status | Tồn tại qua restart, tách tải thành phần và giới hạn số worker | UI phải xử lý pending hoặc failed. Worker phải chịu giao lại | Xuất tệp, xử lý ảnh hoặc công việc dài |

## questions

### Q: Race condition là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs, rest-api | project: -

**Ngắn:** Đó là khi kết quả đúng hay sai tùy vào thứ tự các thao tác chạy xen nhau. Ví dụ hai request cùng đọc còn một suất, rồi cả hai đều xác nhận. Tôi sẽ đưa điều kiện còn suất vào cùng lệnh ghi để chỉ một request thắng.

**Sâu:** Một event loop vẫn chuyển sang handler khác trong lúc handler đầu đợi I/O. Khi chạy nhiều instance, request có thể đến hai tiến trình riêng. **Bẫy follow-up.** Mutex trong RAM có thể bảo vệ đoạn code trong một process. Nó không bao cả những process khác cùng ghi DB.

### Q: Idempotency là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Cùng một yêu cầu được gửi nhiều lần vẫn có hiệu ứng dự kiến như gửi một lần. Với API tạo phiếu có idempotency key, tôi giữ cùng key qua các lần thử để backend trả kết quả của thao tác gốc.

**Sâu:** HTTP định nghĩa idempotency theo hiệu ứng dự kiến. Response có thể khác giữa hai lần gửi, ví dụ DELETE lần đầu thành công và lần hai báo tài nguyên vắng. Một hợp đồng replay theo key có thể cam kết thêm status và body cũ. **Bẫy follow-up.** Hai key khác nhau vẫn có thể tranh cùng một suất. Cần bảo vệ điều kiện nghiệp vụ riêng.

### Q: Timeout và retry khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Timeout giới hạn tôi chờ một lần gọi bao lâu. Retry là quyết định gửi thêm một lần khi gặp lỗi phù hợp. Tôi đặt deadline chung để tất cả các lần gọi và thời gian chờ giữa chúng còn nằm trong ngân sách.

**Sâu:** Có thể giới hạn riêng thời gian kết nối hay chờ toàn response tùy client. Kiểm cấu hình thực sự bao phần DNS, TLS và việc đọc body nào. **Bẫy follow-up.** Hết timeout không cho biết server đã commit chưa. Với thao tác có tác động, cần cơ chế kiểm trạng thái hoặc gửi lại an toàn.

### Q: Exponential backoff và jitter là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: rest-api | project: -

**Ngắn:** Backoff mũ mở rộng thời gian chờ giữa các lần thử, thường có mức trần. Jitter thêm yếu tố ngẫu nhiên để các client không cùng thử vào một thời điểm. Tôi vẫn giới hạn số lần gửi và dừng khi deadline không còn đủ.

**Sâu:** Với full jitter, chọn delay trong cửa sổ từ 0 đến trần theo lần thử, nên delay thực tế không nhất thiết tăng ở từng lần. Nếu server chỉ định `Retry-After`, chờ đủ khi deadline cho phép. **Bẫy follow-up.** Jitter dàn tải ra theo thời gian. Một dependency quá tải dài vẫn cần giới hạn concurrency, ngân sách retry hoặc dừng nhận thêm việc.

### Q: Background job là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: nestjs, rest-api | project: -

**Ngắn:** Đó là công việc chạy tách khỏi thời gian xử lý HTTP, ví dụ tạo tệp export. API ghi job rồi trả ID để UI theo dõi. Worker lấy job, xử lý và lưu trạng thái hoặc kết quả.

**Sâu:** Nếu hợp đồng yêu cầu job sống qua restart, cần nơi lưu bền vững và xác nhận tiếp nhận trước khi trả `202`. Dùng timeout cho từng lượt xử lý, theo dõi backlog và giới hạn số lần chạy lại. **Bẫy follow-up.** `202` xác nhận request đã được chấp nhận xử lý. Kết quả nghiệp vụ vẫn có thể thất bại sau đó.

### Q: Hai request cùng một key đến hai API instance thì ai được ghi?
> type: mechanism | difficulty: senior | priority: P0 | skills: nestjs, rest-api | project: -

**Ngắn:** Tôi đặt unique constraint trên scope và key trong storage dùng chung. Request insert được hàng mới thực hiện nghiệp vụ. Request còn lại đợi kết quả hoặc đi theo chính sách đang xử lý mà API đã công bố.

**Sâu:** Với PostgreSQL và effect local, `INSERT ... ON CONFLICT DO NOTHING RETURNING` phân quyền ghi. Chốt effect và response trong cùng một transaction. Request thua đọc row đã commit ở statement mới rồi so fingerprint. **Bẫy follow-up.** Nếu insert giữ chỗ được commit riêng, process chết sau bước đó có thể để lại key kẹt. Khi chọn mô hình đó cần lease, ownership và đường phục hồi phù hợp.

### Q: POST tạo thanh toán bị timeout, bạn cho UI làm gì?
> type: practical | difficulty: middle | priority: P0 | skills: payment-flow, rest-api | project: -

**Ngắn:** Tôi cho UI hiện trạng thái đang xác minh. Nếu backend cam kết dedupe, UI giữ operation ID, tra cứu hoặc thử lại với cùng key trong thời hạn cho phép. Nếu backend chưa có hợp đồng đó, tôi chỉ gửi thêm lệnh tạo khi nguồn có thẩm quyền xác nhận lần trước chưa tạo tác động và cũng không còn đang xử lý.

**Sâu:** UI cần lưu danh tính thao tác đủ lâu cho lần quay lại phù hợp và phân biệt ý định mới với retry. Backend cần đường đối soát khi phía cung cấp thanh toán có thể đã thực hiện nhưng response bị mất. **Bẫy follow-up.** Vô hiệu nút gửi giúp giảm double click. Reload, timeout hoặc retry qua gateway vẫn có thể tạo bản gửi lặp.

### Q: Worker chết sau khi ghi kết quả nhưng trước khi ack thì sao?
> type: mechanism | difficulty: middle | priority: P1 | skills: nestjs, rest-api | project: -

**Ngắn:** Với queue giao lại job chưa ack, worker khác có thể thấy chính job đó. Tôi dùng job ID để tìm hoặc ghi kết quả một cách idempotent. Khi kết quả đã lưu bền vững, worker mới ack lần giao hiện tại.

**Sâu:** Với tác động local, có thể chốt khóa xử lý theo event ID và bản ghi kết quả cùng transaction. Với thao tác bên ngoài cần hợp đồng idempotency của dịch vụ đích hoặc cơ chế đối soát. **Bẫy follow-up.** Dời ack xuống cuối giúp tránh mất job khi chết trước tác động. Cửa sổ giao trùng sau tác động vẫn tồn tại.

### Q: Queue tăng nhanh mà endpoint tạo job vẫn trả 202, bạn xem chỉ số nào?
> type: production | difficulty: middle | priority: P1 | skills: nestjs, rest-api | project: -

**Ngắn:** Tôi xem tuổi job cũ nhất đang chờ, thời gian từ nhận đến hoàn tất, số lần retry và tốc độ hoàn tất. Nếu dependency phía worker đang lỗi, tôi kiểm concurrency và retry trước khi tăng số worker.

**Sâu:** Một endpoint nhận việc có tỷ lệ 2xx tốt vẫn có thể bỏ lỡ mục tiêu hoàn thành. Đo backlog theo thời gian, tách queue wait khỏi processing time và coi failed là trạng thái phía người dùng cần thấy. **Bẫy follow-up.** Tăng worker khi DB hoặc upstream đã bão hòa có thể làm timeout tăng. Có thể giảm concurrency, trì hoãn việc ít ưu tiên hoặc từ chối nhận thêm theo chính sách.

### Q: Outbox có bảo đảm consumer chỉ chạy đúng một lần không?
> type: follow-up | difficulty: senior | priority: P1 | skills: nestjs, rest-api | project: -

**Ngắn:** Outbox giữ thay đổi nghiệp vụ và sự kiện cần gửi cùng một transaction. Relay có thể publish xong rồi chết trước khi đánh dấu đã gửi. Tôi vẫn thiết kế consumer nhận ra event ID đã xử lý.

**Sâu:** Khi hiệu ứng nằm cùng DB với consumer, insert event ID có ràng buộc duy nhất và ghi thay đổi trong một transaction. Khi hiệu ứng nằm ở hệ thống khác, tận dụng khóa chống lặp của hệ thống đó hoặc đối soát. **Bẫy follow-up.** Việc giữ thứ tự sự kiện theo một entity cần policy về version hoặc thứ tự relay. Ghi outbox một mình không đảm bảo consumer xử lý đúng thứ tự.

## cases

### Case: Hai lượt đặt cùng lấy suất cuối qua hai bước đọc và ghi
> group: race-condition | tech: nestjs, rest-api | priority: P0 | project: -

#### Scenario
Case minh họa: Hai handler đặt chỗ cho một tài nguyên còn một suất. Cả hai đọc trạng thái rồi chờ I/O trước khi ghi.

#### Symptom
Cả hai handler báo thành công trong khi chỉ còn một suất lúc bắt đầu. Giá trị cuối vẫn bằng `0`, nên chỉ nhìn số dư không thấy lỗi.

#### Root Cause
Điều kiện được kiểm trên snapshot đã cũ. Cả hai ghi cùng một giá trị tính trước và cùng trả thành công.

#### Reproduction
Chạy từng module trên Node.js. `Promise.resolve()` tạo điểm xen kẽ xác định để cả hai lời gọi chụp snapshot trước khi tiếp tục.

#### Debugging
Ghi số suất đã đọc và số lượt ghi thành công dưới hai request ID. Trên DB thật, xem câu update có chứa điều kiện và kiểm số hàng `RETURNING`.

#### Tools
Node debugger, hai session DB trong môi trường test và log số hàng cập nhật.

#### Solution
Kiểm điều kiện trên giá trị hiện tại cùng bước ghi. Đoạn sửa gom việc kiểm và ghi vào phần đồng bộ của một process để mô phỏng lệnh có điều kiện trong DB ở ví dụ 1.

#### Code Before
```js run
let remaining = 1;

async function reserve() {
  const snapshot = remaining;
  await Promise.resolve();
  if (snapshot === 0) return false;
  remaining = snapshot - 1;
  return true;
}

console.log(...await Promise.all([reserve(), reserve()]), remaining);
```
```output
true true 0
```

#### Code After
```js run
let remaining = 1;

async function reserve() {
  await Promise.resolve();
  if (remaining === 0) return false;
  remaining = remaining - 1;
  return true;
}

console.log(...await Promise.all([reserve(), reserve()]), remaining);
```
```output
true false 0
```

#### Trade-off
Ghi có điều kiện đơn giản cho một hàng. Nếu mỗi suất còn cần một booking hoặc phải trừ nhiều hàng, cần tính phạm vi transaction để rollback toàn bộ khi một bước thất bại.

#### Prevention
Cho hai request đến đồng thời trên hai connection DB và xác nhận chỉ một booking được commit. Kiểm cả số hàng ghi lẫn số suất cuối.

#### Interview Answer
Tôi sẽ tái hiện bằng hai request cùng đọc một suất. Nếu cả hai cùng báo thành công, tôi kiểm xem điều kiện nằm ở bước đọc hay bước ghi. Tôi sẽ đưa điều kiện vào lệnh update và dùng số hàng cập nhật để quyết định request nào thực sự đặt được.

### Case: Một lần tạo export có hai ID sau khi mất response
> group: data-consistency | tech: rest-api, nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: API đã tạo export và lưu response theo key, nhưng client không nhận được response lần đầu. Client sinh key trong vòng lặp thử lại.

#### Symptom
Client thấy một export thành công, còn hệ thống lưu hai job với hai ID.

#### Root Cause
Server đã dedupe nhất quán theo từng key. Client tạo key mới cho mỗi lần gửi, nên server xử lý chúng như hai ý định khác nhau.

#### Reproduction
Chạy từng block trong Node.js. Store ở fixture đại diện cho kết quả server đã chốt. Lần đầu gọi hàm server thành công nhưng vòng lặp bỏ response để mô phỏng mất phản hồi.

#### Debugging
So cùng một operation ID ở phía UI với key của từng lần gửi. Kiểm log đã lọc hoặc dùng key giả trong môi trường thử nghiệm để đối chiếu với hai ID job.

#### Tools
Tab Network, fixture mất response và bảng kết quả idempotency trong môi trường test.

#### Solution
Sinh key tại lúc tạo ý định nghiệp vụ và tái sử dụng qua các lượt gửi cùng input. Fixture đổi đúng nơi sinh key. Cơ chế server dùng chung nằm ở ví dụ 2.

#### Code Before
```js run
const responses = new Map();
let sequence = 0;
let keys = 0;
const newKey = () => "key-" + ++keys;

function createExport(key) {
  if (!responses.has(key)) {
    responses.set(key, { status: 201, id: ++sequence });
  }
  return responses.get(key);
}

for (let attempt = 0; attempt < 2; attempt++) {
  const key = newKey();
  const response = createExport(key);
  if (attempt === 0) continue;
  console.log("received", response.status, response.id);
}
console.log("jobs", sequence);
```
```output
received 201 2
jobs 2
```

#### Code After
```js run
const responses = new Map();
let sequence = 0;
let keys = 0;
const newKey = () => "key-" + ++keys;

function createExport(key) {
  if (!responses.has(key)) {
    responses.set(key, { status: 201, id: ++sequence });
  }
  return responses.get(key);
}

const key = newKey();
for (let attempt = 0; attempt < 2; attempt++) {
  const response = createExport(key);
  if (attempt === 0) continue;
  console.log("received", response.status, response.id);
}
console.log("jobs", sequence);
```
```output
received 201 1
jobs 1
```

#### Trade-off
Client phải giữ key qua đúng vòng đời thao tác và tôn trọng TTL của server. Khi người dùng đổi dữ liệu và xác nhận một ý định mới, tạo key mới để API phân biệt với retry.

#### Prevention
Kiểm thử mất response sau commit, retry qua instance khác và gửi lại cùng key với payload khác. Kiểm cả số bản ghi cuối và response nhận được.

#### Interview Answer
Tôi sẽ xem key của hai request trước. Nếu client sinh key khác sau timeout, server có lý do để tạo job mới. Tôi giữ một key cho cả thao tác và thử lại tình huống mất response sau commit để kiểm số job trong DB.

### Case: Chính sách retry kéo một lần đọc vượt thời hạn của UI
> group: reliability | tech: rest-api | priority: P1 | project: -

#### Scenario
Case minh họa: Service đọc trạng thái bằng GET và có thể retry khi timeout. Màn hình có deadline tổng 250 ms. Khi lần gọi đầu timeout, tổng thời gian đã dùng là 180 ms, gồm 60 ms chuẩn bị và 120 ms chờ upstream.

#### Symptom
Client vẫn chờ thêm 50 ms rồi mở lần thử mới với timeout 120 ms. Nếu lần này cũng timeout, client nhận lỗi cuối lúc 350 ms.

#### Root Cause
Vòng retry dùng timeout ban đầu cho lượt sau dù deadline chỉ còn 20 ms sau backoff.

#### Reproduction
Chạy hai block trên Node.js. Đồng hồ giả lập tăng theo ba bước để kiểm quyết định retry mà không phụ thuộc scheduler. Fixture yêu cầu còn ít nhất 25 ms cho một lần thử sau khi chờ backoff.

#### Debugging
Theo dõi start, delay, timeout theo từng attempt và thời lượng còn lại. Kiểm từng tầng có tự retry hay reset timeout riêng không.

#### Tools
Đồng hồ giả, trace trên HTTP client và metric tổng thời gian của thao tác phía UI.

#### Solution
Chỉ lên lịch retry nếu còn chỗ cho thời gian chờ và ngân sách tối thiểu của lần gọi. Caller thật cũng cần giới hạn timeout từng attempt bằng thời gian còn lại lúc bắt đầu.

#### Code Before
```js run
const deadline = 250;
const delay = 50;
const timeout = 120;
const minUsefulAttempt = 25;
let now = 180;

if (now < deadline) {
  now += delay + timeout;
  console.log("retry timeout at", now);
} else {
  console.log("stop at", now);
}
```
```output
retry timeout at 350
```

#### Code After
```js run
const deadline = 250;
const delay = 50;
const timeout = 120;
const minUsefulAttempt = 25;
let now = 180;

if (now + delay + minUsefulAttempt <= deadline) {
  now += delay + Math.min(timeout, deadline - now - delay);
  console.log("retry timeout at", now);
} else {
  console.log("stop at", now);
}
```
```output
stop at 180
```

#### Trade-off
Ngưỡng tối thiểu bỏ qua vài lượt có thể thành công rất nhanh khi sắp hết hạn. Chọn ngưỡng dựa trên phân bố thời gian của dependency, yêu cầu UX và chi phí tải thêm một attempt.

#### Prevention
Dùng clock test cho deadline còn ít, còn đúng ngưỡng và vượt ngưỡng. Khi thực sự sleep, kiểm lại deadline sau khi thức dậy vì timer có thể chạy muộn.

#### Interview Answer
Tôi sẽ tách timeout từng lần khỏi deadline tổng. Sau lần đầu và backoff, ví dụ này chỉ còn 20 ms. Tôi dừng nếu không còn đủ cho một lần thử có ích, và mỗi lần gửi thật vẫn bị giới hạn theo thời gian còn lại.

### Case: Job xuất tệp biến mất sau khi worker báo nhận quá sớm
> group: reliability | tech: nestjs, rest-api | priority: P1 | project: -

#### Scenario
Case minh họa: Worker xác nhận đã xử lý ngay lúc lấy job. Tiến trình thất bại trước khi lưu tệp kết quả.

#### Symptom
Trạng thái của export vẫn pending, nhưng queue không còn job nào để giao lại.

#### Root Cause
Ack đã hoàn tất trước tác động bền vững. Khi worker chết, queue xem lượt giao đã xong.

#### Reproduction
Chạy hai bản Node.js. Fixture giữ job ở đầu queue khi chưa ack và gọi lại lần nữa sau lỗi đầu tiên. Lỗi được chèn ngay trước khi lưu kết quả.

#### Debugging
So thời điểm ack và thời điểm dữ liệu kết quả xuất hiện. Bằng fault injection, dừng worker lần lượt trước và sau lúc ghi để kiểm mất việc và giao trùng.

#### Tools
Worker log theo job ID, mô phỏng crash và màn hình trạng thái job trong môi trường test.

#### Solution
Ack sau khi kết quả đã được lưu. Trong queue thật, xử lý timeout hoặc mất lease theo hợp đồng queue và bảo đảm bước ghi kết quả chịu được việc giao lại.

#### Code Before
```js run
const pending = ["export-1"];
const results = new Map();

function deliver(crash) {
  const id = pending[0];
  if (!id) return;
  pending.shift();
  if (crash) throw new Error("worker stopped");
  results.set(id, "ready");
}

try {
  deliver(true);
} catch (error) {
  console.log(error.message);
}
deliver(false);
console.log(results.get("export-1") ?? "missing");
```
```output
worker stopped
missing
```

#### Code After
```js run
const pending = ["export-1"];
const results = new Map();

function deliver(crash) {
  const id = pending[0];
  if (!id) return;
  if (crash) throw new Error("worker stopped");
  results.set(id, "ready");
  pending.shift();
}

try {
  deliver(true);
} catch (error) {
  console.log(error.message);
}
deliver(false);
console.log(results.get("export-1") ?? "missing");
```
```output
worker stopped
ready
```

#### Trade-off
Ack muộn mở lại đường phục hồi khi worker chết trước ghi. Nếu worker chết sau ghi mà trước ack, lượt sau có thể chạy lại. Một artifact hoàn chỉnh được commit theo job ID giúp lần giao lại nhận ra kết quả cũ.

#### Prevention
Kiểm ba điểm dừng. Dừng trước ghi, sau ghi trước ack và sau ack. Xác nhận job cuối cùng có kết quả và lượt giao trùng không tạo thêm tác động.

#### Interview Answer
Tôi sẽ tìm mốc ack và mốc lưu kết quả. Nếu worker ack ngay lúc nhận, queue sẽ không giao lại khi worker chết trước khi ghi. Tôi chuyển ack xuống sau bước lưu, rồi thử thêm điểm dừng ngay trước ack để kiểm trường hợp bị giao trùng.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| NestJS | Technical Skills + Experience | Smart Hub, PIM | Xây NestJS API cho tìm sản phẩm bằng ảnh ở Smart Hub. Mở rộng NestJS ETL services ở PIM. | Có minh chứng dự án | Dẫn phần API hoặc ETL đã làm. Worker, retry và outbox trong bài là kiến thức bổ trợ phỏng vấn. |
| REST APIs | Technical Skills + Experience | Attainia | Mở rộng REST API của approval workflow, gồm kiểm sửa, xóa, thay workflow, hủy và lưu trữ phiếu. | Có minh chứng dự án | Có thể giải thích thêm cách bảo vệ chuyển trạng thái như một thiết kế giả định. Chi tiết triển khai thật dùng [điền chi tiết thực tế]. |
| Payment Validation, Payment Flows | Experience | Attainia, Kardsys | Làm phần kiểm tra thanh toán trên màn hình requisition và invoice ở Attainia. Làm luồng thanh toán nội địa, quốc tế và nạp tiền ở Kardsys. | Có minh chứng dự án | Nêu cách UI thể hiện kết quả chưa rõ trong một tình huống minh họa. Dedupe thanh toán phía backend là kiến thức bổ trợ phỏng vấn. |

## english

### EN: Can two requests race in a single Node.js process?

**VI:** Hai request có thể tranh chấp trong một tiến trình Node.js không?

**Answer:** Yes. One request can wait for the database while another request reads the same state. I check the condition again as part of the database write.

**Answer VI:** Có. Một request có thể chờ database trong khi request khác đọc cùng trạng thái. Tôi kiểm tra lại điều kiện ngay trong bước ghi DB.

**Vocabulary:** race /reɪs/ tranh chấp; state /steɪt/ trạng thái

**Grammar:** `While + chủ ngữ + động từ` mô tả hai hành động diễn ra cùng khoảng thời gian.

### EN: Why should a retry use the same idempotency key?

**VI:** Vì sao lần thử lại cần dùng cùng idempotency key?

**Answer:** The key identifies one operation. With the same key and payload, the server can return the saved result.

**Answer VI:** Key nhận diện một thao tác. Với cùng key và payload, server có thể trả kết quả đã lưu.

**Vocabulary:** identify /aɪˈdɛntəˌfaɪ/ nhận diện; payload /ˈpeɪˌloʊd/ dữ liệu gửi

**Grammar:** `With + danh từ` nêu dữ liệu hoặc điều kiện đi kèm hành động.

### EN: Does a timeout tell you if the server saved the change?

**VI:** Timeout có cho biết server đã lưu thay đổi chưa không?

**Answer:** The server may have saved the change before the response was lost. I would check the operation status before starting a new operation.

**Answer VI:** Server có thể đã lưu thay đổi trước khi response bị mất. Tôi sẽ kiểm tra trạng thái trước khi bắt đầu một thao tác mới.

**Vocabulary:** timeout /ˈtaɪmˌaʊt/ hết thời gian chờ; lost /lɔst/ bị mất

**Grammar:** `May have + quá khứ phân từ` diễn tả một việc có thể đã xảy ra.

### EN: Why add jitter to retry delays?

**VI:** Vì sao thêm jitter vào thời gian chờ trước khi retry?

**Answer:** Many clients can fail at the same time. Jitter helps them retry at different times. This reduces traffic spikes.

**Answer VI:** Nhiều client có thể gặp lỗi cùng lúc. Jitter giúp chúng thử lại ở các thời điểm khác nhau. Cách này giảm các đợt tải tăng vọt.

**Vocabulary:** delay /dɪˈleɪ/ khoảng chờ; spike /spaɪk/ đợt tăng vọt

**Grammar:** `Them` thay cho danh từ số nhiều `clients`.

### EN: When should a worker acknowledge a job?

**VI:** Khi nào worker nên ack một job?

**Answer:** I would acknowledge the job after saving the result. If the queue delivers the same job again, the worker can check its job ID.

**Answer VI:** Tôi sẽ ack job sau khi lưu kết quả. Nếu queue giao lại cùng job, worker có thể kiểm tra job ID.

**Vocabulary:** acknowledge /əkˈnɑlɪdʒ/ xác nhận; deliver /dɪˈlɪvɚ/ giao

**Grammar:** `After + động từ thêm -ing` diễn tả việc đã làm trước khi ack.

### EN: What should a client do after it receives a 202 response?

**VI:** Client nên làm gì sau khi nhận response 202?

**Answer:** The client can show that the job is pending. If the response includes a job ID, the client can use it to check the status.

**Answer VI:** Client có thể hiển thị job đang chờ. Nếu response kèm job ID, client có thể dùng ID đó để kiểm tra trạng thái.

**Vocabulary:** pending /ˈpɛndɪŋ/ đang chờ; ready /ˈrɛdi/ sẵn sàng

**Grammar:** `That + mệnh đề` trong `show that the job is pending` nêu nội dung được hiển thị.

## quick-review

### Key concepts

- Hai ý định khác nhau có thể tranh cùng một tài nguyên. Hai lần gửi của một ý định cần cùng danh tính để phát lại kết quả.
- Timeout phía gọi có thể đến trước hoặc sau commit. UI cần thể hiện trạng thái chưa xác nhận được và có đường tra cứu.
- Với API cam kết job sống qua restart, lưu việc chấp nhận job một cách bền vững trước khi trả `202`. Ack sau khi có kết quả bền vững và chuẩn bị cho khả năng giao lại.

### Mechanisms

- Ghi có điều kiện trên DB bảo vệ bất biến đơn giản ở lúc ghi. Xem khả năng phải chờ và kiểm lại điều kiện theo isolation thực tế.
- Unique scope và key → claim bằng insert nguyên tử → ghi hiệu ứng local và response trong cùng transaction → đọc lại và so fingerprint.
- Retry cần lỗi phù hợp, thao tác có thể lặp an toàn, giới hạn lần thử, backoff có jitter và deadline tổng.

### Common mistakes

- Dùng lock trong RAM qua nhiều instance, tách kiểm key và ghi key, hoặc đổi key sau timeout.
- Thấy `409` là retry vô điều kiện. Đọc mã lỗi và chính sách riêng của endpoint trước.
- Ack trước khi lưu kết quả, hoặc ack muộn rồi giả định worker chỉ chạy một lần.

### Production solutions

- Dùng operation ID ổn định để nối API, worker và trang trạng thái. Đo tuổi job cũ nhất, tỷ lệ retry và thời gian hoàn tất.
- Phân nhánh lỗi bất ngờ với lỗi tạm thời. Khi dependency quá tải, giới hạn concurrency và nhận việc theo năng lực xử lý.
- Với phát sự kiện từ DB, cân nhắc outbox và consumer dedupe như kiến thức bổ trợ. Với dịch vụ ngoài, xây đường tra cứu hoặc đối soát kết quả chưa rõ.

### Interview keywords

- Conditional update, unique constraint, request fingerprint, response replay, deadline, full jitter, durable job, redelivery, transactional outbox.

### Câu hỏi đào sâu

- Nếu request thua insert nhưng statement chưa nhìn thấy hàng thắng, vì sao đọc bằng statement mới có thể thấy ở `READ COMMITTED`?
- Nếu dịch vụ ngoài trả timeout sau khi có thể đã thực hiện tác động, operation ID nào được giữ và phía nào có quyền xác nhận kết quả?
