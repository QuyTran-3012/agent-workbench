# Backend & Data

Bắt đầu với vòng đời xử lý yêu cầu trong Node.js, rồi lần theo các lớp xử lý của NestJS và cách chúng thực hiện hợp đồng REST APIs. Ôn PostgreSQL qua giao dịch, chỉ mục và kế hoạch truy vấn. Sau cùng đối chiếu Elasticsearch với OpenSearch để giải thích khi nào cần kho tìm kiếm riêng và cách giữ dữ liệu tìm kiếm đồng bộ với nguồn chính.

## Node.js

### Là gì

Node.js là runtime, tức môi trường chạy JavaScript ngoài browser. Dự án Node.js thuộc OpenJS Foundation, dùng bộ máy JavaScript V8 và thư viện libuv để tổ chức I/O, tức đọc ghi tệp, mạng và các thiết bị. Ví dụ dùng Node.js 26 LTS, dòng được hỗ trợ dài hạn.

Tài liệu chính thức: https://nodejs.org/api/stream.html

### Dùng để làm gì

Node.js phù hợp với API, dịch vụ trung gian cho frontend và tác vụ có nhiều thời gian chờ I/O. Khi một request cần tính toán nặng, chuyển phần tính sang `worker_threads`, tiến trình nền hoặc dịch vụ chuyên dụng để giữ độ trễ cho request khác. Go là lựa chọn khi dịch vụ cần mô hình đồng thời khác hoặc dễ phát hành dạng tệp thực thi riêng.

### Kiến thức cần học

- [ ] **Event loop và libuv.** Event loop điều phối việc chạy callback JavaScript. Việc chờ mạng thường do hệ điều hành đảm nhận, còn một số tác vụ như đọc tệp và nén dùng nhóm luồng của libuv. Một đoạn JavaScript chạy lâu vẫn có thể giữ luồng chính của tiến trình.
- [ ] **Promise, microtask và hủy thao tác.** Continuation của Promise chạy trong hàng đợi microtask, tức hàng đợi tác vụ ngắn được xử lý giữa các lượt công việc. Bọc mã tính toán trong `async` không chuyển nó sang luồng khác. Dùng `AbortSignal` với API hỗ trợ hủy và tiếp tục truyền tín hiệu đến phần đọc bên dưới.
- [ ] **Stream và backpressure.** Stream xử lý dữ liệu theo từng đoạn. Backpressure là phản hồi từ bên ghi khi bên đọc cấp dữ liệu nhanh hơn khả năng xử lý. `pipeline` nối các stream, phối hợp tốc độ và xử lý dọn dẹp khi có lỗi.
- [ ] **Giới hạn đồng thời và deadline.** Deadline là thời điểm công việc phải dừng. Giới hạn số tác vụ đang chạy theo dung lượng nhóm kết nối hoặc năng lực dịch vụ đích, vì `Promise.all` trên danh sách lớn có thể phát sinh rất nhiều I/O cùng lúc.
- [ ] **Song song cho CPU và cách ly lỗi.** `worker_threads` chạy JavaScript ở luồng riêng, có chi phí chuyển dữ liệu và khởi tạo. Một hàng đợi tác vụ bền vững phù hợp khi công việc cần tiếp tục hoặc thử lại sau khi tiến trình web bị thay thế.
- [ ] **Quan sát và tắt có trật tự.** Đo độ trễ event loop, thời gian chờ kết nối và bộ nhớ khi tăng tải. Khi tắt, ngừng nhận việc mới, đặt giới hạn thời gian cho việc đang chạy và giải phóng kết nối hoặc stream còn mở.

### Code ví dụ

Lưu thành `compress.mjs` và chạy `node compress.mjs input.txt > output.txt.gz` trong shell hỗ trợ chuyển hướng nguyên dạng byte, chẳng hạn Bash.

```js
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

const input = process.argv[2];
if (!input) throw new Error("Usage: node compress.mjs <file>");

try {
  await pipeline(createReadStream(input), createGzip(), process.stdout, {
    signal: AbortSignal.timeout(30_000),
  });
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
```
**Giải thích code:**

- `createReadStream` đọc tệp theo từng đoạn, `createGzip` nén và `process.stdout` nhận byte đầu ra. `pipeline` chờ bên ghi khi cần thay vì nạp cả tệp vào bộ nhớ.
- `AbortSignal.timeout` hủy pipeline khi quá 30 giây. `process.exitCode` báo thất bại mà vẫn cho tiến trình kết thúc theo cách bình thường.
- Lỗi được ghi ra `stderr`, tách khỏi luồng byte nén. Nếu lệnh lỗi giữa chừng, tệp chuyển hướng có thể chỉ chứa một phần kết quả và cần bỏ đi.

### Luồng chạy

```flow
Nhận việc :: Event loop chạy callback xử lý yêu cầu hoặc lệnh đang chờ
Khởi tạo I/O :: API Node chuyển việc đọc mạng, đọc tệp hoặc nén sang cơ chế phù hợp
Nhận kết quả :: Event loop tiếp tục chạy việc khác rồi xử lý kết quả I/O khi có thông báo
Chuyển dữ liệu :: Pipeline đưa từng đoạn qua khâu xử lý và chờ khi đầu ra bị nghẽn
Hoàn tất :: Promise kết thúc khi dữ liệu đã đi hết qua pipeline hoặc bị lỗi hay hủy
```

Một đoạn tính toán đồng bộ lâu có thể trì hoãn các bước trên, kể cả callback hủy do timer kích hoạt.

### Lỗi hay gặp

- Dùng API đọc tệp đồng bộ trong đường xử lý request. Chuyển sang API bất đồng bộ hoặc stream nếu dữ liệu lớn.
- Gọi hàng nghìn tác vụ I/O bên ngoài cùng lúc. Chia lô hoặc giới hạn đồng thời theo năng lực của hệ thống đích.
- Đặt timer nhưng bỏ qua `signal` ở API I/O. Truyền signal qua các tầng hỗ trợ nó để tài nguyên có thể được giải phóng khi dừng.
- Thử lại mọi lần ghi sau lỗi mạng. Xác định thao tác có thể lặp an toàn và dùng khóa chống trùng khi cần.

### Tự kiểm tra

**Thêm `async` trước hàm tính toán dài có giải phóng event loop không?**  
Gợi ý: Không. Mã đồng bộ vẫn chạy trên luồng gọi cho đến khi trả quyền điều khiển.

**Vì sao `pipeline` hữu ích khi ghi vào đích chậm?**  
Gợi ý: Nó điều phối tốc độ giữa các stream và truyền lỗi qua toàn bộ chuỗi.

**Nhận biết hệ thống nghẽn vì CPU hay vì dịch vụ phụ thuộc bằng cách nào?**  
Gợi ý: So sánh độ trễ event loop và thời gian CPU với thời gian chờ I/O và chờ kết nối.

## NestJS

### Là gì

NestJS là framework backend cho Node.js, do Kamil Myśliwiec khởi tạo và đội NestJS duy trì. Framework tổ chức ứng dụng bằng module và dependency injection, cơ chế cấp phụ thuộc từ bên ngoài lớp sử dụng. Ví dụ dùng NestJS 12 với TypeScript 6 theo tài liệu di chuyển của Nest.

Tài liệu chính thức: https://docs.nestjs.com/faq/request-lifecycle

### Dùng để làm gì

Dùng NestJS khi nhiều nhóm cần thống nhất cách tổ chức API, kiểm tra đầu vào, thực thi quyền và gắn giám sát. Adapter HTTP là phần nối Nest với thư viện xử lý HTTP như Express hoặc Fastify. Với dịch vụ ít route và ít quy tắc dùng chung, dùng Express hoặc Fastify trực tiếp có thể giúp đường đi của request dễ đọc hơn.

### Kiến thức cần học

- [ ] **Module và public API.** `imports` đưa các module khác vào phạm vi hiện tại, `providers` đăng ký phụ thuộc, và `exports` cho module khác dùng các provider đã công bố. Thiết kế module quanh năng lực nghiệp vụ để giới hạn số chỗ cần import lẫn nhau.
- [ ] **Token và vòng đời provider.** Token là định danh dùng để tìm provider, có thể là class hoặc giá trị riêng. Provider mặc định được chia sẻ trong vòng đời ứng dụng. Provider request-scoped tạo theo request và có thể làm bên phụ thuộc phải dùng cùng phạm vi, tăng chi phí khởi tạo.
- [ ] **Controller, pipe và DTO.** Controller xử lý giao thức và gọi nghiệp vụ. DTO, tức đối tượng định dạng dữ liệu trao đổi, mô tả đầu vào mong đợi. Pipe chuyển kiểu hoặc kiểm tra dữ liệu lúc chạy, vì kiểu TypeScript tự nó không xác thực JSON.
- [ ] **Guard, interceptor và exception filter.** Guard quyết định request được đi tiếp hay không. Interceptor bọc việc thực thi handler để đo thời gian hoặc biến đổi phản hồi. Exception filter chuyển lỗi chưa được xử lý thành phản hồi nhất quán.
- [ ] **Ranh giới transaction và nghiệp vụ.** Đặt transaction, tức nhóm thao tác dữ liệu thành công hoặc thất bại cùng nhau, quanh một ca sử dụng. Kiểm tra quyền trên đối tượng ngay nơi tải hoặc cập nhật dữ liệu để tránh quên ràng buộc khi nghiệp vụ được gọi từ đường khác.
- [ ] **Kiểm tra từng ranh giới.** Thay provider qua token để kiểm tra nghiệp vụ. Dùng kiểm tra qua HTTP để phát hiện cấu hình sai của guard, pipe hoặc filter, vì gọi trực tiếp phương thức controller sẽ bỏ qua các bước đó.

### Code ví dụ

Trong ứng dụng NestJS 12 hiện có, thêm module sau và đưa `CatalogModule` vào `imports` của module gốc.

```ts
import { Controller, Get, Inject, Injectable, Module } from "@nestjs/common";

@Injectable()
class CatalogService {
  summary() {
    return { available: 3 };
  }
}

@Controller("catalog")
class CatalogController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get("summary")
  summary() {
    return this.catalog.summary();
  }
}

@Module({ controllers: [CatalogController], providers: [CatalogService] })
export class CatalogModule {}
```
**Giải thích code:**

- Các decorator như `@Controller` và `@Get` gắn cấu hình cho class và phương thức. Với cấu hình đường dẫn mặc định, route là `GET /catalog/summary`.
- `providers` đăng ký `CatalogService`, còn `@Inject(CatalogService)` yêu cầu Nest cấp provider theo token đó. Controller không tự tạo service.
- Service giữ logic tổng hợp. Module khác chỉ cần `exports` khi có nhu cầu tiêm cùng provider ở ngoài `CatalogModule`. [Providers của NestJS](https://docs.nestjs.com/providers)

### Luồng chạy

```flow
Middleware :: Chạy xử lý HTTP chung trước khi vào đường thực thi của Nest
Guard :: Chặn yêu cầu không thỏa điều kiện truy cập
Interceptor trước handler :: Bắt đầu theo dõi hoặc bọc lời gọi handler
Pipe :: Chuyển kiểu và kiểm tra đối số từ request
Controller và service :: Điều phối ca sử dụng và tạo kết quả
Interceptor sau handler :: Xử lý kết quả theo thứ tự lồng ngược lại
Phản hồi :: Adapter HTTP gửi trạng thái, header và body cho client
```

Guard từ chối hoặc pipe lỗi sẽ dừng trước controller. Lỗi chưa được xử lý đi qua exception filter phù hợp. Interceptor có thể thấy lỗi phát sinh ở phần thực thi mà nó bọc.

### Lỗi hay gặp

- Dồn kiểm tra quyền theo từng bản ghi vào guard dùng chung. Giữ xác thực và quyền chung ở guard, kèm ràng buộc quyền trên truy vấn nghiệp vụ.
- Tin rằng khai báo DTO đã chặn JSON ngoài hợp đồng. Cấu hình pipe hoặc validator làm việc lúc chạy và kiểm tra các trường thừa theo hợp đồng.
- Dùng module toàn cục để chữa lỗi tìm provider. Kiểm tra `providers`, `exports`, `imports` và token cần tiêm tại đúng ranh giới.
- Chọn request scope để chuyền mọi thông tin request. Ưu tiên truyền dữ liệu nghiệp vụ cần thiết bằng tham số và chỉ dùng scope đặc biệt khi có lý do rõ.

### Tự kiểm tra

**Guard và pipe chạy theo thứ tự nào, và khi pipe lỗi thì sao?**  
Gợi ý: Guard chạy trước. Pipe lỗi thì handler không được gọi.

**Module A cần một provider của module B. Cấu hình ở đâu?**  
Gợi ý: B đăng ký rồi export provider theo token. A import B và yêu cầu đúng token.

**Vì sao unit test gọi controller trực tiếp vẫn có thể bỏ sót lỗi quyền?**  
Gợi ý: Lời gọi trực tiếp bỏ qua request lifecycle, gồm guard và các lớp cấu hình quanh handler.

## REST APIs

### Là gì

REST (Representational State Transfer) là phong cách kiến trúc cho hệ thống phân tán do Roy Fielding mô tả. Tài nguyên có định danh, còn client thao tác qua các biểu diễn của tài nguyên như JSON. REST không có phiên bản major. Ví dụ dùng `fetch` trên Node.js 26 và quy tắc HTTP theo RFC 9110 của IETF, tổ chức xây dựng các chuẩn Internet.

Tài liệu chính thức: https://www.rfc-editor.org/rfc/rfc9110.html

### Dùng để làm gì

Dùng REST cho API cần URL ổn định, ngữ nghĩa HTTP rõ và khả năng tận dụng cache, proxy và công cụ phổ biến. Khi client cần chọn các tập trường và quan hệ rất khác nhau, GraphQL có thể giảm số endpoint phải duy trì nhưng tăng công việc kiểm soát chi phí truy vấn. Với lời gọi nội bộ kiểu thủ tục có hợp đồng nhị phân, cân nhắc gRPC. [Luận án của Roy Fielding](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm)

### Kiến thức cần học

- [ ] **Tài nguyên, biểu diễn và stateless.** URL định danh tài nguyên, `Content-Type` cho biết dạng biểu diễn, và `Accept` mô tả định dạng client chấp nhận. Stateless nghĩa là mỗi request mang đủ ngữ cảnh để xử lý, trong khi server vẫn có thể lưu trạng thái của tài nguyên.
- [ ] **Safe, idempotent và retry.** Phương thức safe như `GET` có mục đích đọc. Idempotent nghĩa là lặp cùng yêu cầu có cùng tác động dự kiến như gửi một lần. `PUT` và `DELETE` có tính chất này dù mã trả về có thể thay đổi giữa các lần gọi. Với `POST` tạo dữ liệu, có thể thiết kế khóa chống trùng được lưu cùng kết quả nghiệp vụ.
- [ ] **Mã trạng thái và hợp đồng lỗi.** `201` biểu thị đã tạo, `202` biểu thị đã nhận nhưng chưa xử lý xong, và `204` có body rỗng. Problem Details theo RFC 9457 định nghĩa nội dung lỗi máy có thể đọc, giúp client xử lý theo `type` và HTTP status thay vì phân tích câu chữ. [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html)
- [ ] **Cache và cập nhật có điều kiện.** `ETag` là nhãn nhận dạng một phiên bản của biểu diễn. Client dùng `If-None-Match` để hỏi có cần tải lại hay không và dùng `If-Match` với ETag mạnh để ghi khi bản đã đọc vẫn là bản hiện hành. Server có thể trả `304` khi dữ liệu đọc chưa đổi hoặc `412` khi điều kiện ghi thất bại.
- [ ] **Phân trang, lọc và thứ tự.** Cursor là giá trị đại diện cho vị trí tiếp tục đọc. Dùng thứ tự ổn định và trường phân biệt khi nhiều bản ghi bằng nhau. Gắn cursor với điều kiện truy vấn và phạm vi quyền tương ứng để tránh chuyển sai trang.
- [ ] **Tương thích và khả năng quan sát.** Coi kiểu trường, giá trị enum, tính bắt buộc và ý nghĩa mã lỗi là phần của hợp đồng. Theo dõi mức sử dụng và thời hạn hỗ trợ trước khi bỏ trường hoặc thay ngữ nghĩa, vì client có thể phát hành chậm hơn server.

### Code ví dụ

Hàm dưới đây giả định `url` trỏ tới API đã xác thực được từ môi trường gọi, có `GET` trả ETag mạnh và `PUT` chấp nhận biểu diễn thay thế đầy đủ. Server phải kiểm tra điều kiện `If-Match` đồng thời với lần ghi.

```js
export async function replaceDocument(url, edit, signal) {
  const current = await fetch(url, { signal });
  if (!current.ok) throw new Error(`GET failed: ${current.status}`);

  const etag = current.headers.get("etag");
  if (!etag || etag.startsWith("W/")) throw new Error("Strong ETag required");
  const previous = await current.json();
  const replacement = edit(previous);

  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "If-Match": etag },
    body: JSON.stringify(replacement),
    signal,
  });
  if (response.status === 412) return { saved: false, previous };
  if (!response.ok) throw new Error(`PUT failed: ${response.status}`);
  return { saved: true };
}
```
**Giải thích code:**

- `GET` lấy biểu diễn hiện tại cùng nhãn ETag. `W/` đánh dấu ETag yếu, không phù hợp với phép so mạnh của `If-Match`.
- Hàm `edit` tạo biểu diễn thay thế từ đúng bản vừa đọc. `PUT` gửi biểu diễn đó cùng ETag tương ứng. `412` cho phép bên gọi tải bản mới và quyết định có áp dụng lại thay đổi hay không.
- Hàm dùng trạng thái thành công thay vì luôn gọi `response.json()`, vì `PUT` có thể thành công với `204` và không có body.

### Luồng chạy

```flow
Đọc tài nguyên :: Client lấy biểu diễn hiện tại và ETag mạnh từ server
Chuẩn bị thay đổi :: Client xác định nội dung mới dựa trên bản đã đọc
Gửi có điều kiện :: Client gửi PUT kèm If-Match chứa ETag đã đọc
Kiểm tra và ghi :: Server đối chiếu ETag với bản hiện hành trong cùng thao tác kiểm tra và cập nhật
Xử lý kết quả :: Client xác nhận lưu hoặc tải lại và giải quyết xung đột
```

Quyền ghi vẫn được kiểm tra độc lập với ETag. Khi mạng lỗi giữa chừng, client cần đọc lại hoặc xác minh kết quả trước khi báo lần ghi thất bại.

### Lỗi hay gặp

- Tiến hành thay đổi khi gọi `GET`. Dùng phương thức phù hợp để trình duyệt, cache hoặc trình tải trước không kích hoạt ghi ngoài ý muốn.
- Trả `200` cho cả lỗi nghiệp vụ. Chọn mã trạng thái theo ngữ nghĩa và mô tả chi tiết bằng định dạng lỗi nhất quán.
- Gửi lại `POST` sau timeout mà không chống trùng. Lưu khóa chống trùng cùng kết quả và giới hạn phạm vi theo người gọi và thao tác.
- Phân trang dữ liệu thay đổi nhanh mà thiếu thứ tự ổn định. Dùng cursor và thêm trường phân biệt duy nhất trong thứ tự sắp xếp.

### Tự kiểm tra

**Vì sao hai lần `DELETE` có thể trả hai mã khác nhau mà vẫn idempotent?**  
Gợi ý: Cả hai đều để tài nguyên ở trạng thái đã bị xóa. Mã phản hồi có thể mô tả lần gọi cụ thể.

**`304` khác `412` ở điểm nào?**  
Gợi ý: `304` cho phép dùng lại bản lưu của lần đọc có điều kiện. `412` báo điều kiện yêu cầu không thỏa, chẳng hạn phiên bản cần ghi đã đổi.

**Muốn trả `202` cho công việc lâu thì client theo dõi thế nào?**  
Gợi ý: Trả định danh hoặc URL của tài nguyên công việc để client tra trạng thái và kết quả.

## PostgreSQL

### Là gì

PostgreSQL là hệ quản trị cơ sở dữ liệu quan hệ mã nguồn mở do PostgreSQL Global Development Group duy trì. Nó hỗ trợ SQL, transaction, ràng buộc dữ liệu và nhiều phương thức lập chỉ mục. Ví dụ dùng PostgreSQL 19.

Tài liệu chính thức: https://www.postgresql.org/docs/19/

### Dùng để làm gì

Dùng PostgreSQL làm nơi giữ dữ liệu gốc khi nhiều người cùng đọc ghi và dữ liệu phải giữ đúng các quan hệ hoặc quy tắc nghiệp vụ. SQLite phù hợp với ứng dụng nhúng, dữ liệu cục bộ và ít tác vụ ghi đồng thời. Elasticsearch hoặc OpenSearch bổ sung tìm toàn văn hay tổng hợp phục vụ tìm kiếm khi cần tách tải và chấp nhận độ trễ đồng bộ từ nguồn gốc.

### Kiến thức cần học

- [ ] **Mô hình dữ liệu và constraints.** Dùng khóa chính để định danh, khóa ngoại để giữ tham chiếu, `UNIQUE` để chống trùng và `CHECK` để giữ điều kiện trên từng hàng. Thêm `NOT NULL` khi bắt buộc có giá trị, vì biểu thức `CHECK` ra `NULL` không làm hàng bị từ chối.
- [ ] **MVCC và snapshot.** MVCC là cơ chế lưu nhiều phiên bản dòng để mỗi câu truy vấn đọc một ảnh chụp dữ liệu phù hợp với mức cô lập. Với `READ COMMITTED`, mặc định của PostgreSQL, hai câu `SELECT` trong cùng transaction có thể thấy dữ liệu khác nhau nếu có transaction khác commit giữa chúng.
- [ ] **Khóa, transaction và xung đột.** Dùng một `UPDATE` có điều kiện hoặc khóa hàng trước khi tính và ghi khi quy tắc cần nhìn trạng thái hiện hành. Giữ transaction ngắn, khóa các hàng cùng thứ tự khi có thể và thử lại toàn bộ transaction khi gặp lỗi serialization cần retry. [Transaction Isolation](https://www.postgresql.org/docs/19/transaction-iso.html)
- [ ] **B-tree, composite index và thiết kế truy vấn.** B-tree giữ khóa theo thứ tự và hỗ trợ so sánh bằng, khoảng và sắp xếp. Với chỉ mục nhiều cột, điều kiện bằng trên các cột đầu rồi điều kiện khoảng trên cột kế tiếp thường giới hạn tốt hơn phần chỉ mục phải đọc.
- [ ] **Đọc execution plan.** `EXPLAIN` cho kế hoạch ước lượng, còn `EXPLAIN (ANALYZE, BUFFERS)` chạy câu lệnh và ghi số hàng, thời gian và truy cập bộ đệm. So sánh ước lượng với thực tế và xem tải đọc trước khi thêm chỉ mục, vì tối ưu đường đọc cũng làm tăng chi phí ghi.
- [ ] **Kết nối, bảo trì và di chuyển schema.** Connection pool tái sử dụng kết nối và giới hạn số kết nối đồng thời. Autovacuum dọn các phiên bản dòng đã chết khi có thể và cập nhật thống kê. Khi đổi schema lớn, triển khai từng bước tương thích với cả hai bản ứng dụng và kiểm tra phục hồi từ bản sao lưu.

### Code ví dụ

Ví dụ trừ tồn kho trong một câu lệnh, trên bảng tạm của phiên hiện tại.

```sql
CREATE TEMP TABLE stock (
  sku text PRIMARY KEY,
  available integer NOT NULL CHECK (available >= 0)
);

INSERT INTO stock (sku, available) VALUES ('notebook', 3);

UPDATE stock
SET available = available - 2
WHERE sku = 'notebook' AND available >= 2
RETURNING available;
```
**Giải thích code:**

- `CHECK` chặn số âm ở cấp dữ liệu, và `NOT NULL` chặn giá trị bị thiếu. `WHERE` kiểm tra đủ hàng cùng lúc với việc cập nhật.
- `RETURNING` trả số tồn còn lại khi có cập nhật. Kết quả rỗng nghĩa là không có hàng phù hợp với cả mã và điều kiện tồn kho.
- Bảng tạm giúp thử ví dụ trong một phiên. Với bảng thật được chia sẻ và mức `READ COMMITTED`, lệnh `UPDATE` chờ lần ghi cạnh tranh trên cùng hàng và đánh giá lại điều kiện sau khi hàng đổi.

Ví dụ đọc trang tiếp theo trên bảng `events` đã có dữ liệu, với `id` duy nhất và `created_at` bắt buộc.

```sql
CREATE INDEX events_workspace_page_idx
ON events (workspace_id, created_at DESC, id DESC);

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, created_at
FROM events
WHERE workspace_id = 42
  AND (created_at, id) < (TIMESTAMPTZ '2026-01-01 00:00:00+00', 1000)
ORDER BY created_at DESC, id DESC
LIMIT 25;
```
**Giải thích code:**

- `workspace_id` giới hạn phạm vi bằng đối sánh chính xác. Cặp `(created_at, id)` dùng thứ tự từ điển và lấy các dòng đứng sau mốc của trang trước theo thứ tự giảm dần.
- Chỉ mục đặt điều kiện bằng trước hai cột phân trang. Kế hoạch thực tế còn tùy kích thước bảng, thống kê và độ chọn lọc. [Chỉ mục nhiều cột](https://www.postgresql.org/docs/19/indexes-multicolumn.html)
- `ANALYZE` thực thi câu lệnh. Dùng trên dữ liệu đại diện để xem số hàng và bộ đệm thực tế, đặc biệt cẩn thận nếu phân tích câu ghi.

### Luồng chạy

```flow
Nhận câu lệnh :: PostgreSQL phân tích cú pháp và xác định bảng, cột cùng quyền liên quan
Chọn kế hoạch :: Planner ước lượng chi phí từ thống kê, điều kiện lọc và chỉ mục
Thực thi :: Executor đọc các phiên bản hàng phù hợp hoặc lấy khóa cần thiết để ghi
Kiểm tra ràng buộc :: Cơ sở dữ liệu kiểm tra các quy tắc áp dụng cho lần ghi
Hoàn tất :: Transaction commit để công bố thay đổi hoặc rollback để hủy
```

Một số ràng buộc được khai báo hoãn có thể được kiểm tra lúc commit. Khi lỗi làm transaction bị hủy, bên gọi phải rollback trước khi dùng lại kết nối.

### Lỗi hay gặp

- Đọc tồn kho rồi cập nhật theo giá trị cũ mà không khóa. Dùng cập nhật có điều kiện hoặc giữ khóa trong cùng transaction.
- Giả định mọi `Seq Scan`, tức quét tuần tự, đều chậm. So sánh lượng hàng và bộ đệm thực tế, vì đọc phần lớn bảng có thể hiệu quả hơn quét chỉ mục.
- Tăng số kết nối để chữa chậm truy vấn. Đo thời gian chờ pool, tải truy vấn và giới hạn máy chủ trước khi đổi dung lượng kết nối.
- Mở transaction rồi chờ HTTP bên ngoài trả về. Chuyển bước mạng ra khỏi phạm vi khóa hoặc dùng cơ chế ghi sự kiện cùng thay đổi dữ liệu.

### Tự kiểm tra

**Vì sao `CHECK (available >= 0)` cần đi cùng `NOT NULL`?**  
Gợi ý: So sánh với `NULL` không cho `false`, nên `CHECK` đơn độc vẫn chấp nhận giá trị thiếu.

**Khi nhiều dòng có cùng `created_at`, vì sao cursor cần thêm `id`?**  
Gợi ý: Cặp giá trị tạo vị trí duy nhất để trang sau không bỏ sót hoặc lặp các dòng cùng thời điểm.

**`EXPLAIN ANALYZE` khác `EXPLAIN` ở điểm nào quan trọng khi dùng với `UPDATE`?**  
Gợi ý: `ANALYZE` thực thi lần ghi. Dùng môi trường phù hợp hoặc kiểm soát tác động bằng phạm vi transaction.

## Elasticsearch

### Là gì

Elasticsearch là công cụ tìm kiếm và phân tích phân tán do Elastic phát triển trên Apache Lucene, thư viện lập chỉ mục và truy vấn văn bản. Nó lưu tài liệu JSON trong index, tức tập tài liệu có cấu trúc phục vụ truy vấn. Ví dụ dùng Elasticsearch 9.

Tài liệu chính thức: https://www.elastic.co/docs/products/elasticsearch

### Dùng để làm gì

Dùng Elasticsearch khi cần tìm theo độ liên quan, lọc theo nhiều thuộc tính và tổng hợp theo nhóm trên cùng tập tài liệu. Với điều kiện lọc đơn giản hoặc tìm toàn văn ở quy mô vừa phải, PostgreSQL có thể giảm vận hành một hệ thống dữ liệu thứ hai. OpenSearch là lựa chọn khi hệ sinh thái và khả năng vận hành của nó phù hợp hơn, sau khi kiểm tra tính tương thích của tính năng và công cụ.

### Kiến thức cần học

- [ ] **Mapping, `text` và `keyword`.** Mapping định nghĩa kiểu trường và cách lập chỉ mục. `text` đi qua analyzer, tức chuỗi bước chuẩn hóa và tách từ. `keyword` giữ giá trị dùng để lọc, sắp xếp hoặc gom nhóm theo đối sánh chính xác.
- [ ] **Inverted index và relevance.** Inverted index ánh xạ từ đã lập chỉ mục đến tài liệu chứa nó. Truy vấn `match` phân tích chuỗi truy vấn, còn `term` đối sánh giá trị đã lập chỉ mục. Thay analyzer có thể làm tập kết quả và thứ hạng đổi dù endpoint giữ nguyên.
- [ ] **Query context và filter context.** Query context tính điểm liên quan, còn filter context chỉ kiểm tra một điều kiện đúng hay sai. Đưa phạm vi dữ liệu hoặc trạng thái hiển thị vào `bool.filter` để điều kiện bắt buộc không tác động lên thứ hạng.
- [ ] **Shard, replica và refresh.** Index chia dữ liệu thành các shard, mỗi shard có thể có replica, tức bản sao để phục hồi và phục vụ đọc. Refresh làm thay đổi bắt đầu xuất hiện khi tìm kiếm, vì vậy phản hồi ghi thành công có thể đến trước lúc `_search` thấy bản ghi mới.
- [ ] **Phân trang sâu và aggregation.** Aggregation tóm tắt dữ liệu theo nhóm hoặc số đo. Với phân trang sâu, dùng `search_after` cùng thứ tự ổn định và PIT, tức góc nhìn index tại một thời điểm, để tránh tải quá nhiều kết quả chỉ để bỏ qua ở mỗi shard. [Phân trang kết quả của Elastic](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/paginate-search-results)
- [ ] **Vận hành index và đồng bộ nguồn gốc.** Dùng index theo phiên bản, alias làm tên trỏ ổn định và cơ chế phát lại cập nhật từ nguồn dữ liệu gốc. So sánh thứ hạng, độ trễ và lỗi từng mục khi ghi theo lô trước khi đổi cấu hình trên lưu lượng thật.

### Code ví dụ

Các lệnh Bash dùng cụm thử nghiệm Elasticsearch 9. Đặt `ES_URL` và `ES_API_KEY` cho tài khoản được phép tạo, ghi và đọc index thử nghiệm.

```bash
curl -fsS -X PUT "$ES_URL/catalog-v1" \
  -H "Authorization: ApiKey $ES_API_KEY" --json '{
    "mappings": {"properties": {
      "title": {"type": "text"},
      "status": {"type": "keyword"}
    }}
  }'

curl -fsS -X PUT "$ES_URL/catalog-v1/_doc/item-1?refresh=wait_for" \
  -H "Authorization: ApiKey $ES_API_KEY" \
  --json '{"title":"distributed systems handbook","status":"published"}'
```
**Giải thích code:**

- `title` được phân tích thành các từ để tìm toàn văn. `status` là giá trị chính xác dùng cho điều kiện lọc.
- `item-1` là định danh cố định của bản ghi mẫu. `refresh=wait_for` đợi lần refresh làm bản ghi xuất hiện trong kết quả tìm kiếm, thuận tiện cho bước kế tiếp. [Tham số refresh của Elastic](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/refresh-parameter)

```bash
curl -fsS "$ES_URL/catalog-v1/_search" \
  -H "Authorization: ApiKey $ES_API_KEY" --json '{
    "query": {"bool": {
      "must": [{"match": {"title": "distributed systems"}}],
      "filter": [{"term": {"status": "published"}}]
    }}
  }'
```
**Giải thích code:**

- `--json` gửi body JSON và dùng `POST` mặc định. Endpoint `_search` chấp nhận truy vấn theo cách này.
- `must` yêu cầu kết quả khớp truy vấn và cho phép `match` tính điểm. `filter` giữ riêng quy tắc chỉ lấy tài liệu đã xuất bản.

### Luồng chạy

```flow
Nhận lần ghi :: Nút nhận yêu cầu định tuyến tài liệu đến primary shard tương ứng
Lập chỉ mục :: Shard áp dụng mapping và analyzer rồi phối hợp thao tác ghi với các bản sao cần thiết
Refresh :: Các thay đổi trở nên khả dụng đối với truy vấn tìm kiếm
Phân phối truy vấn :: Nút điều phối gửi truy vấn đến một bản sao phù hợp của từng shard liên quan
Gộp kết quả :: Nút điều phối kết hợp kết quả, lấy nội dung cần trả và hoàn thành phản hồi
```

Khi kết quả có thể thiếu shard, kiểm tra trạng thái shard trong phản hồi hoặc chọn chế độ yêu cầu kết quả đầy đủ phù hợp với API của ứng dụng.

### Lỗi hay gặp

- Dùng `term` trên trường `text` với nguyên câu. Dùng `match` để truy vấn qua analyzer, hoặc thêm trường `keyword` khi cần đối sánh chính xác.
- Mong tìm thấy ngay tài liệu vừa ghi. Chọn độ trễ nhất quán phù hợp và dùng `refresh=wait_for` cho ca cần đọc thấy ngay sau ghi.
- Tăng `from` và `size` để đọc qua rất nhiều trang. Dùng `search_after` với PIT và thứ tự phân biệt được các bản ghi.
- Chỉ kiểm tra kết quả mẫu sau khi đổi analyzer. Đo tập truy vấn đại diện, nhóm từ ít kết quả và thứ hạng các tài liệu mong muốn.

### Tự kiểm tra

**Khi nào một trường nên có cả kiểu `text` và kiểu `keyword` qua multi-field?**  
Gợi ý: Khi cùng dữ liệu cần tìm theo từ và lọc, sắp xếp hoặc tổng hợp theo nguyên giá trị.

**Vì sao đưa `status` vào `bool.filter`?**  
Gợi ý: Trạng thái quyết định tài liệu có đủ điều kiện xuất hiện mà không cần cộng điểm liên quan.

**Vì sao ghi thành công nhưng `_search` vẫn chưa có kết quả?**  
Gợi ý: Lần ghi có thể được xác nhận trước một đợt refresh công bố thay đổi cho tìm kiếm.

## OpenSearch

### Là gì

OpenSearch là công cụ tìm kiếm phân tán tách nhánh từ Elasticsearch 7.10.2, hiện do cộng đồng OpenSearch phát triển dưới OpenSearch Software Foundation thuộc Linux Foundation. Ví dụ dùng OpenSearch 3 và xét chuyển đổi từ Elasticsearch 9.

Tài liệu chính thức: https://docs.opensearch.org/latest/migrate-or-upgrade/

### Dùng để làm gì

Dùng OpenSearch khi khả năng tìm kiếm, cách cấp quyền, các plugin và mô hình vận hành của nó phù hợp với yêu cầu. Khi hệ thống hiện tại phụ thuộc sâu vào Kibana, Elastic Security hoặc các API riêng của Elastic, giữ Elasticsearch là lựa chọn có chi phí chuyển đổi thấp hơn. Nếu chuyển, dựng cụm đích và đối chiếu hành vi trên cùng dữ liệu trước khi thay kết nối trong ứng dụng.

### Kiến thức cần học

- [ ] **Phạm vi tương thích sau khi tách nhánh.** Một số API như `_search`, `_bulk` và alias giữ cấu trúc quen thuộc. Chọn thư viện kết nối OpenSearch tương ứng, rồi kiểm tra các request, tham số, trường phản hồi và cách xác thực ứng dụng thật đang dùng.
- [ ] **Mapping, vector và plugin.** OpenSearch dùng `knn_vector` cho dữ liệu vector, còn Elasticsearch dùng `dense_vector`. Khi chuyển, đối chiếu số chiều, độ đo khoảng cách, phương thức tạo index và kiểu truy vấn, rồi đo lại các kết quả gần nhất. [Chuyển kiểu dữ liệu vector](https://docs.opensearch.org/latest/migration-assistant/migration-phases/migrate-metadata/transform-dense-vector-knn-vector/)
- [ ] **Tương đương vận hành và phân quyền.** Chuyển chính sách ILM, tức quản lý vòng đời index của Elastic, sang quy tắc ISM của OpenSearch nếu phù hợp. Dựng lại người dùng, vai trò, các chính sách dữ liệu và đối tượng giao diện Kibana cần dùng trong OpenSearch Dashboards. Kiểm tra từng quyền đọc và ghi bằng tài khoản ứng dụng.
- [ ] **Đường di chuyển theo phiên bản.** Snapshot là ảnh sao lưu dạng riêng của cụm. Xác minh phiên bản trước khi chọn khôi phục snapshot, remote reindex hoặc công cụ tự động. Ma trận Migration Assistant hiện liệt kê Elasticsearch đến 8.x. Với nguồn 9.x, có thể xuất dữ liệu từ nguồn gốc hoặc đọc qua API của nguồn rồi nạp lại theo mapping đích đã kiểm tra. [Ma trận Migration Assistant](https://docs.opensearch.org/latest/migration-assistant/is-migration-assistant-right-for-you/)
- [ ] **Backfill và phát lại thay đổi.** Backfill là nạp dữ liệu lịch sử. Chốt mốc đọc và lưu thay đổi phát sinh kể từ mốc đó, gồm xóa. Ghi bằng ID ổn định, theo dõi tiến độ đã xác nhận và dùng thứ tự hoặc phiên bản dữ liệu để bản cũ không đè lên bản mới.
- [ ] **Đối soát, cutover và rollback.** Cutover là lúc đổi lưu lượng thật, rollback là quay về hệ thống cũ. So sánh số tài liệu theo nhóm, mẫu bản ghi, chuỗi kết quả đầu, quyền truy cập và độ trễ trước khi đổi dần. Giữ đường đồng bộ về hệ cũ hoặc khả năng phát lại lần ghi mới trong thời gian có thể cần quay về.

### Code ví dụ

Ví dụ dùng cụm OpenSearch đích, trong đó `catalog-v2` đã có mapping. Đặt `OS_URL`, `OS_USER` và `OS_PASSWORD` cho tài khoản dùng trong môi trường thử nghiệm đã cấu hình TLS.

```bash
curl -fsS -u "$OS_USER:$OS_PASSWORD" "$OS_URL/_bulk" \
  -H 'Content-Type: application/x-ndjson' --data-binary @- <<'NDJSON'
{"index":{"_index":"catalog-v2","_id":"item-1"}}
{"title":"distributed systems handbook","status":"published"}
NDJSON
```
**Giải thích code:**

- `_bulk` nhận NDJSON, tức một đối tượng JSON trên mỗi dòng, có dòng mới cuối cùng. Dòng đầu chọn thao tác và định danh, dòng sau chứa dữ liệu đích.
- ID ổn định giúp nạp lại cùng bản ghi mà không tạo thêm bản sao. Khi phát lại thay đổi, vẫn cần giữ thứ tự để tránh ghi đè bằng phiên bản cũ.
- Mã HTTP thành công có thể đi cùng `errors: true`. Đọc từng mục trong `items` để xác định lỗi, rồi chỉ thử lại phần phù hợp. [Bulk API của OpenSearch](https://docs.opensearch.org/latest/api-reference/document-apis/bulk/)

Ví dụ đổi index bên trong cụm đích sau khi đối soát. Giả định alias `catalog` đang trỏ duy nhất tới `catalog-v1` trong chính cụm OpenSearch đó.

```bash
curl -fsS -u "$OS_USER:$OS_PASSWORD" "$OS_URL/_aliases" --json '{
  "actions": [
    {"remove": {"index":"catalog-v1","alias":"catalog","must_exist":true}},
    {"add": {"index":"catalog-v2","alias":"catalog","is_write_index":true}}
  ]
}'
```
**Giải thích code:**

- Hai thao tác thay đổi alias trong cùng cập nhật. Index cũ vẫn tồn tại, vì thao tác `remove` chỉ bỏ liên kết alias.
- `must_exist` ngăn chuyển khi alias cũ không như giả định. Ứng dụng chuyển từ Elasticsearch sang OpenSearch bằng cấu hình kết nối, vì alias chỉ tồn tại trong cụm quản lý nó. [Manage Aliases API](https://docs.opensearch.org/latest/api-reference/alias/aliases-api/)

### Luồng chạy

```flow
Kiểm kê :: Ghi lại phiên bản nguồn, mapping, truy vấn, quyền và thành phần cần thay thế
Dựng cụm đích :: Tạo cấu hình, chỉ mục và vai trò OpenSearch để thử bằng client đích
Nạp lịch sử :: Đọc nguồn theo mốc xác định, chuyển dữ liệu và ghi theo lô vào index đích
Bắt kịp thay đổi :: Phát lại các lần thêm, sửa và xóa từ mốc đã chốt theo thứ tự phù hợp
Đối soát :: Kiểm tra dữ liệu, thứ hạng, quyền và chỉ số vận hành với tải đại diện
Chuyển lưu lượng :: Chuyển cấu hình client từng bước và theo dõi đến hết thời gian có thể quay lại
```

Nếu không có nhật ký thay đổi tin cậy, có thể tạm dừng ghi để nạp hoặc đối soát phần cuối. Nếu đích đã nhận lần ghi mới, cần đồng bộ hoặc phát lại chúng trước khi quay về nguồn.

### Lỗi hay gặp

- Dùng phiên bản Elasticsearch 9 với đường migration chỉ được xác nhận cho 8.x. Chọn đường có tài liệu xác nhận hoặc xuất và nạp lại qua hợp đồng riêng của hai cụm.
- Chuyển tài liệu mà quên xóa phát sinh trong lúc backfill. Ghi lại sự kiện xóa và chạy đối soát theo nhóm sau khi phát lại.
- Tưởng dữ liệu bằng nhau vì tổng số tài liệu trùng. Kiểm tra nội dung mẫu, các nhóm dữ liệu, phân quyền và thứ hạng trên tập truy vấn đại diện.
- Đổi lưu lượng rồi tắt cập nhật ở cụm cũ ngay. Giữ luồng đồng bộ hoặc nhật ký phát lại cho đến khi chốt hết khả năng rollback.

### Tự kiểm tra

**Có thể dùng ma trận hiện tại để kết luận Migration Assistant hỗ trợ Elasticsearch 9 không?**  
Gợi ý: Không. Bảng được dẫn chỉ liệt kê Elasticsearch đến 8.x. Với 9.x, có thể xây lại index từ nguồn dữ liệu gốc.

**Vì sao phát lại cần bản ghi xóa và phiên bản hoặc thứ tự cập nhật?**  
Gợi ý: Để kết quả theo đúng trạng thái cuối, kể cả xóa trong lúc nạp lịch sử hoặc khi một lô được gửi lại.

**Thay alias có chuyển ứng dụng giữa hai cụm không?**  
Gợi ý: Không. Alias chọn index bên trong một cụm. Cấu hình endpoint hoặc tầng định tuyến mới chuyển kết nối giữa các cụm.
