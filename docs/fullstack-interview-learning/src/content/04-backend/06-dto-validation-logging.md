Khi API nhận JSON từ form, đâu là chỗ kiểm kiểu dữ liệu, đâu là chỗ kiểm nghiệp vụ và lỗi nào UI có thể dùng để chỉ đúng trường cần sửa? Bài này đi từ DTO của NestJS đến response lỗi, log có cấu trúc và cấu hình được kiểm tra lúc khởi động. Bạn có thể nối kinh nghiệm dựng form với phần việc NestJS và REST API ghi trong CV bằng cách giải thích một request bị từ chối đi qua những bước nào.

## objectives

- Viết được input DTO có validation cho object lồng nhau và tách được output DTO khỏi dữ liệu lưu trữ.
- Dự đoán được handler nhận gì khi đổi `whitelist`, `forbidNonWhitelisted` và `transform` trong `ValidationPipe`.
- Phân loại được lỗi parse, lỗi field, lỗi do trạng thái hiện tại và lỗi server, rồi thiết kế mã lỗi để UI xử lý.
- Dựng được một sự kiện log JSON có request ID và kiểm tra đầu ra không chứa thông tin nhạy cảm.
- Kiểm tra biến môi trường lúc bootstrap và truyền cấu hình đã đổi kiểu cho provider.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| data transfer object | /ˈdeɪtə ˈtrænsfɚ ˈɑbdʒɛkt/ | đối tượng truyền dữ liệu | Biểu diễn dữ liệu đi vào hoặc ra khỏi một ranh giới |
| runtime metadata | /ˈrʌnˌtaɪm ˈmɛtəˌdeɪtə/ | siêu dữ liệu lúc chạy | Cho framework biết class gắn với tham số handler khi metadata được phát sinh |
| validation | /ˌvæləˈdeɪʃən/ | kiểm tra hợp lệ | Áp điều kiện cho giá trị đầu vào trước khi dùng |
| transformation | /ˌtrænsfɚˈmeɪʃən/ | biến đổi | Tạo instance hoặc đổi biểu diễn, ví dụ từ query string sang số |
| coercion | /koʊˈɝʒən/ | ép kiểu | Chuyển kiểu theo quy tắc có thể chấp nhận cả giá trị gây bất ngờ |
| allowlist | /əˈlaʊˌlɪst/ | danh sách cho phép | Tập trường đầu vào hoặc trường log được nhận theo chính sách |
| invariant | /ɪnˈvɛriənt/ | bất biến | Điều kiện nghiệp vụ phải đúng sau mọi lần ghi |
| exception filter | /ɪkˈsɛpʃən ˈfɪltɚ/ | bộ lọc ngoại lệ | Thành phần NestJS chuyển ngoại lệ chưa được bắt thành response theo chính sách |
| structured log | /ˈstrʌktʃɚd lɔɡ/ | log có cấu trúc | Bản ghi có tên trường và kiểu để tìm, lọc và tổng hợp |
| correlation ID | /ˌkɔrəˈleɪʃən ˌaɪˈdi/ | mã liên kết | Mã dùng để nối các bản ghi cùng một luồng xử lý |
| redaction | /rɪˈdækʃən/ | che hoặc bỏ dữ liệu nhạy cảm | Giới hạn nội dung được ghi trước khi chuyển đến nơi lưu log |
| fail fast | /ˌfeɪl ˈfæst/ | dừng sớm khi có lỗi | Từ chối khởi động nếu cấu hình bắt buộc sai |

## fundamentals

### WHAT: Đặt hợp đồng ở ranh giới HTTP

Input DTO mô tả trường client được gửi, kiểu và điều kiện kiểm tra. Output DTO mô tả biểu diễn mà client được đọc. Một entity có thể có cả trường nội bộ như khóa lưu trữ hoặc trạng thái vận hành. Map sang output DTO bằng danh sách trường công khai để field mới trong entity không tự xuất hiện trên wire. Với NestJS và bộ decorator TypeScript truyền thống, DTO dạng class có constructor ở runtime. Interface và type alias chỉ giúp kiểm tra lúc biên dịch.

### WHY: Đầu vào hợp lệ vẫn có thể bị từ chối

`title` đúng kiểu chuỗi mới qua kiểm tra cấu trúc. Quy tắc «phiếu đã đóng thì không sửa tiêu đề» cần trạng thái hiện tại, nên thuộc use case. Nếu trạng thái có thể đổi giữa hai lượt truy cập, bảo vệ điều kiện ngay lúc ghi, chẳng hạn cập nhật có điều kiện trong DB. Dùng `400` cho JSON hỏng, hoặc cho lỗi DTO theo mặc định của `ValidationPipe`. API có thể chọn `422` cho nội dung đã hiểu kiểu media và cú pháp nhưng chỉ dẫn trong đó không xử lý được, ví dụ ngày kết thúc trước ngày bắt đầu. Dùng `409` khi thao tác vướng trạng thái hiện tại của tài nguyên, ví dụ phiếu đã đóng. Bài 4.5 trình bày bảng status đầy đủ. [NestJS, Validation](https://docs.nestjs.com/techniques/validation), [RFC 9110, Client Error](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5)

### HOW: Kiểm dữ liệu, trả lỗi công khai, giữ ngữ cảnh chẩn đoán

- DTO giữ quy tắc hình dạng, độ dài và kiểu. Use case giữ quy tắc liên trường và điều kiện phụ thuộc trạng thái khi quy tắc đó còn được dùng ngoài HTTP. Database giữ ràng buộc cần đúng với mọi đường ghi.
- Chuyển lỗi đã biết thành status và mã ổn định như `DRAFT_CLOSED`. Trả mã cùng đường dẫn field khi client sửa được. Với lỗi bất ngờ, trả thông báo chung và request ID, rồi ghi nguyên nhân nội bộ đã lọc ở ranh giới xử lý lỗi. Exception filter có thể chuẩn hóa body, đồng thời giữ các header thuộc hợp đồng HTTP như `WWW-Authenticate` trên `401`. [NestJS, Exception filters](https://docs.nestjs.com/exception-filters), [RFC 9457, Security Considerations](https://www.rfc-editor.org/rfc/rfc9457.html#section-5)
- Chọn trường log như `event`, `requestId`, `route`, `status`, `errorCode` và `durationMs`. Dùng route template thay URL thô nếu path hoặc query chứa dữ liệu người dùng. Chọn request ID tại biên tin cậy hoặc kiểm định ID từ upstream đã tin cậy. Cấu hình log có thể phát JSON, nhưng chính dữ liệu đưa vào logger quyết định có lộ secret hay không. [NestJS, Logger](https://docs.nestjs.com/techniques/logger)
- Đọc cấu hình lúc bootstrap, parse và kiểm tra khoảng giá trị rồi cấp cho provider qua `ConfigService` hoặc config token. Dùng mặc định cho tùy chọn có mặc định an toàn. Thiếu cấu hình bắt buộc thì dừng khởi động với tên biến bị lỗi. Đọc secret từ nguồn triển khai cung cấp và giữ giá trị ngoài log. [NestJS, Configuration](https://docs.nestjs.com/techniques/configuration)

### Khi nào dùng, khi nào không

- Dùng `ValidationPipe` global khi các route có chính sách chung. Nếu một route cũ còn phụ thuộc vào trường thừa bị bỏ qua, đánh giá payload hiện có trước khi bật chế độ từ chối toàn cục.
- Dùng `ParseIntPipe` hoặc một phép parse tường minh cho path hay query đơn lẻ khi cần rõ quy tắc chuyển kiểu. Với body, chọn rõ trường nào chấp nhận chuỗi số. Điểm kiểm tra có thể giữ nguyên kiểu JSON nghiêm ngặt.
- Dùng response lỗi có cấu trúc cho client công khai. Nếu chọn Problem Details, dùng media type `application/problem+json`, một URI `type` ổn định và extension như `errors` khi cần danh sách vi phạm. `detail` phục vụ người đọc, UI dựa vào mã để chọn hành động. [RFC 9457, Members of a Problem Details Object](https://www.rfc-editor.org/rfc/rfc9457.html#section-3.1)

### Hiểu lầm thường gặp

- Kiểu TypeScript trên `@Body()` không tự kiểm JSON. Một interface hoặc import DTO chỉ bằng `import type` làm mất class runtime mà pipe cần.
- `whitelist` của class-validator dựa trên metadata decorator kiểm tra, kể cả `@Allow()`, chứ không dựa riêng vào khai báo property. `forbidNonWhitelisted` đi cùng `whitelist` để từ chối trường ngoài danh sách. Kiểm tra quyền vẫn cần guard hoặc use case theo bài 4.4 và 8.3.
- `transform: true` có thể đổi tham số path hoặc query đơn theo kiểu phản chiếu. Với property của body DTO, conversion phụ thuộc cấu hình class-transformer hoặc decorator tường minh. Ví dụ `Boolean("false")` là `true`, nên tập chuỗi hợp lệ cần được parse theo hợp đồng.

## internals

Xét `POST /drafts` trả lỗi từ input DTO hoặc từ quy tắc nghiệp vụ. Request lifecycle tổng quát xem bài 4.4. Bảng này đi theo dữ liệu trong phần kiểm tra và cách lỗi được chuyển sang wire.

| Bước | Cơ chế | Điểm kiểm chứng |
|---|---|---|
| 1. Parse body | Adapter chọn parser theo cấu hình và media type. JSON sai cú pháp bị parser từ chối trước khi gọi handler | Gửi JSON thiếu dấu đóng và so với JSON hợp lệ có một field sai |
| 2. Lấy metatype | Nest truyền kiểu tham số đọc từ metadata cho pipe. `ValidationPipe` áp validation theo class cho kiểu DTO phù hợp | Dùng class cụ thể và bật metadata trong cấu hình TypeScript của Nest |
| 3. Dựng instance | Với DTO class, pipe dùng class-transformer để dựng instance phục vụ validation. `@Type(() => LineDto)` cung cấp kiểu cho phần tử mảng lồng | Quan sát prototype của phần tử sau transform và chạy ca có field con sai |
| 4. Kiểm constraint | class-validator đọc metadata validation, áp chính sách whitelist và theo `@ValidateNested` để kiểm bên trong. Khi bật `transform`, pipe trả instance đã xử lý nếu validation thành công | Thử field thừa ở cấp gốc, rồi thử field thừa ở một phần tử |
| 5. Kiểm nghiệp vụ | Handler nhận DTO đã qua pipe. Use case kiểm trạng thái hoặc thử ghi có ràng buộc | Request hợp lệ về kiểu vẫn có thể ra `409` hoặc gặp lỗi DB |
| 6. Tạo response | Pipe dùng `exceptionFactory` khi có lỗi validation. Filter hoặc lớp xử lý mặc định của Nest chuyển ngoại lệ HTTP thành response | Kiểm status thật, mã lỗi công khai và request ID trong log |

Khi tạo error envelope riêng, chuyển mỗi lỗi field thành đường dẫn xác định được, ví dụ `lines.0.quantity`. Với class-validator, hãy duyệt cả `children` của `ValidationError` và đặt `validationError: { target: false, value: false }` nếu đội dự định xử lý các đối tượng đó. Giới hạn dữ liệu nhiều tầng và chọn nội dung message công khai. Một message tự viết có thể chèn lại giá trị nhập, nên tắt `target` và `value` chưa đủ để log thẳng toàn bộ lỗi. [class-validator, Validation errors](https://github.com/typestack/class-validator#validation-errors), [class-transformer, Working with nested objects](https://github.com/typestack/class-transformer#working-with-nested-objects)

Ở đường bootstrap, `ConfigModule.forRoot({ validate })` đưa cấu hình đã nạp vào hàm validate đồng bộ. Hàm có thể trả giá trị đã ép kiểu hoặc ném lỗi để chặn bootstrap. Với cách nạp `.env` mặc định, biến đã có trong môi trường tiến trình có quyền ưu tiên khi trùng tên. `ConfigService.get<number>()` chỉ mô tả kiểu kỳ vọng cho TypeScript, nên kết quả kiểu số phải đến từ bước validate hoặc config factory thực sự trả số. [NestJS, Configuration](https://docs.nestjs.com/techniques/configuration)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ dưới gộp parser và việc lấy tham số vào một đường đi dữ liệu. Thứ tự hook và cách ghi response thuộc NestJS và HTTP adapter. RFC quy định ý nghĩa status trên wire. Các mã `INPUT_INVALID` và `DRAFT_CLOSED`, nội dung log, quy tắc lấy request ID và cách map field đều do API thiết kế. Ví dụ JavaScript bên dưới dùng hàm thuần cho những phần chính sách này. Ví dụ NestJS dùng pipe thật để kiểm cả metadata của DTO lồng.

## workflow

```flow
title: Từ lỗi của trường nhập đến log tra cứu được
Nhận JSON | Adapter đọc body và thiết lập ngữ cảnh request.
Kiểm DTO | Pipe phát hiện số lượng sai tại lines.0.quantity.
Tạo lỗi công khai | API chọn mã INPUT_INVALID, đường dẫn trường và status theo hợp đồng.
Ghi log JSON | Logger ghi mã lỗi và request ID từ ngữ cảnh đã kiểm soát.
Trả lỗi cho UI | Form đọc mã và đường dẫn để đánh dấu dòng bị lỗi.
```

Đọc từ trên xuống và giữ cùng một request ID ở hai bước cuối. Nếu JSON hỏng cú pháp, bước nhận body sẽ thất bại và pipe không có DTO để kiểm. Nếu DTO hợp lệ, use case mới đọc trạng thái phiếu và có thể phát sinh lỗi khác. Khi điều tra, đối chiếu response trong tab Network với log theo request ID để biết lỗi xảy ra ở parser, pipe hay use case.

## code

### Ví dụ 1: Kiểm DTO có mảng object lồng nhau

Thêm file làm entry point của một app NestJS 11 dùng adapter Express mặc định, với `class-validator`, `class-transformer`, `experimentalDecorators` và `emitDecoratorMetadata`. Đây là ví dụ framework, chạy bằng quy trình build của app NestJS.

```ts
import "reflect-metadata";
import { Body, Controller, Module, Post, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Type } from "class-transformer";
import { ArrayNotEmpty, IsArray, IsInt, IsObject, Min, ValidateNested } from "class-validator";

class LineDto {
  @IsInt()
  @Min(1)
  quantity!: number;
}

class DraftDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => LineDto)
  lines!: LineDto[];
}

@Controller("draft-previews")
class DraftController {
  @Post()
  preview(@Body() draft: DraftDto) {
    return { total: draft.lines.reduce((sum, line) => sum + line.quantity, 0) };
  }
}

@Module({ controllers: [DraftController] })
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));
  await app.listen(3000);
}

void bootstrap();
```

Gửi `POST /draft-previews` với `Content-Type: application/json` và body `{"lines":[{"quantity":2},{"quantity":3}]}`. Kết quả mong đợi là `201` với `{"total":5}` vì đây là handler `@Post()` dùng status mặc định của Nest. Gửi lại với `"quantity":"2"`, thêm `"debug":true` vào một phần tử hoặc gửi `{"lines":[[{"quantity":2}]]}` đều ra `400`. Pipe tạo các `LineDto` nhờ `@Type`, rồi validator đi vào từng phần tử nhờ `@ValidateNested`. `@IsObject({ each: true })` từ chối mảng ở vị trí phần tử vì `@ValidateNested` cũng duyệt được mảng nhiều chiều. Không có phép chuyển từ chuỗi sang số cho `quantity` trong cấu hình này. [class-validator, Validating nested objects](https://github.com/typestack/class-validator#validating-nested-objects)

**Lỗi thường gặp** Dùng type `LineDto[]` rồi kỳ vọng metadata mảng giữ được kiểu phần tử. Kiểm tra cả số thập phân, phần tử rỗng và trường thừa ở cấp con.

**Ứng dụng production** Khi biên API cần chấp nhận số dưới dạng chuỗi vì client cũ, thực hiện chuyển đổi có chủ đích ở đúng trường và test lại cả chuỗi rỗng.

### Ví dụ 2: Giữ dạng lỗi cho form, giữ bí mật trong log

Đầu ra công khai cần chỉ được trường sai. Log vận hành chỉ cần phân loại lỗi và nối với response.

```js run
const context = { requestId: "req-17", route: "/draft-previews" };
const input = { lines: [{ quantity: 0 }], internalNote: "private-text" };
const errors = input.lines.flatMap((line, index) =>
  line.quantity >= 1 ? [] : [{ path: "lines." + index + ".quantity", code: "MIN" }]
);
const problem = { code: "INPUT_INVALID", requestId: context.requestId, errors };
const event = {
  event: "request.rejected",
  route: context.route,
  requestId: context.requestId,
  status: 422,
  errorCode: problem.code,
};
console.log(JSON.stringify(problem));
console.log(JSON.stringify(event));
```
```output
{"code":"INPUT_INVALID","requestId":"req-17","errors":[{"path":"lines.0.quantity","code":"MIN"}]}
{"event":"request.rejected","route":"/draft-previews","requestId":"req-17","status":422,"errorCode":"INPUT_INVALID"}
```

Đoạn chạy giả sử các phần tử đã có `quantity` kiểu số và API chọn `422` cho lỗi giá trị. Bước đầu tạo đường dẫn và mã từng trường. Bước sau tạo response công khai và sự kiện log từ các trường đã chọn. Form tra `MIN` trong từ điển của UI, còn log dùng `INPUT_INVALID` để nhóm theo loại lỗi.

**Lỗi thường gặp** Ghi lại toàn bộ DTO vì muốn biết field nào sai. Những giá trị đã qua whitelist vẫn có thể là email, ghi chú riêng tư hoặc mật khẩu.

**Ứng dụng production** Chọn một nơi ghi sự kiện lỗi chính cho request. Khi lỗi đi qua nhiều tầng, thêm ngữ cảnh tại nguồn rồi truyền lỗi tiếp để tránh đếm cùng một thất bại nhiều lần.

### Ví dụ 3: Parse timeout trước khi provider nhận cấu hình

Giả sử API quy định `UPSTREAM_TIMEOUT_MS` là số nguyên dương và cho dùng `1000` khi không có biến. Giá trị rỗng được xem là lỗi triển khai.

```js run
function validateConfig(env) {
  const raw = env.UPSTREAM_TIMEOUT_MS ?? "1000";
  const timeoutMs = Number(raw);
  if (typeof raw !== "string" || !/^[1-9][0-9]*$/.test(raw) ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs > 30_000) {
    throw new Error("Invalid UPSTREAM_TIMEOUT_MS");
  }
  return { UPSTREAM_TIMEOUT_MS: timeoutMs };
}

for (const raw of [undefined, "750", "", "5s"]) {
  try {
    const config = validateConfig({ UPSTREAM_TIMEOUT_MS: raw });
    console.log(config.UPSTREAM_TIMEOUT_MS, typeof config.UPSTREAM_TIMEOUT_MS);
  } catch (error) {
    console.log(error.message);
  }
}
```
```output
1000 number
750 number
Invalid UPSTREAM_TIMEOUT_MS
Invalid UPSTREAM_TIMEOUT_MS
```

Hàm chọn mặc định khi biến vắng, kiểm dạng thập phân và kiểm khoảng trước khi trả số. Với NestJS, có thể gọi hàm từ callback `validate` của `ConfigModule.forRoot` rồi truyền kết quả qua config service. Nếu app còn dùng các biến khác, bổ sung chúng vào phần validate và kết quả phù hợp với hợp đồng của app.

**Lỗi thường gặp** Dùng `parseInt("5s", 10)` rồi nhận `5` mili giây, hoặc dùng mặc định cho cả biến có giá trị sai.

**Ứng dụng production** Kiểm cấu hình của môi trường triển khai bằng chính bước validate lúc startup. Khi log lỗi, ghi tên khóa cần sửa và giữ giá trị gốc tại nguồn cấu hình.

## comparison

| Cách xử lý input | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| DTO class và decorator | Gắn trực tiếp vào signature của handler NestJS, dùng được với pipe chung | Phụ thuộc metadata runtime và cấu hình kiểu lồng | API dùng NestJS và có schema theo route |
| Schema runtime tường minh | Một schema có thể chạy ở HTTP, worker và test | Cần adapter hoặc pipe để map lỗi sang hợp đồng API | Cùng dữ liệu có nhiều điểm vào |
| Parse riêng từng tham số | Quy tắc chuyển kiểu dễ đọc, lỗi gần tham số | Dài khi payload nhiều tầng | Path ID hoặc một query đơn |

| Ranh giới kiểm tra | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Pipe | Phát hiện lỗi field sớm, có thể báo đường dẫn chính xác | Thiếu trạng thái nghiệp vụ nhất quán tại lúc ghi | Kiểu, độ dài, enum và cấu trúc |
| Use case | Dùng được từ HTTP lẫn worker, hiểu trạng thái nghiệp vụ | Đọc rồi kiểm riêng vẫn có thể bị request khác chen vào | Chuyển trạng thái và quy tắc liên trường |
| Ràng buộc DB hoặc ghi có điều kiện | Áp dụng ngay tại đường ghi, kể cả khi nhiều tiến trình cùng cập nhật | Cần map lỗi theo ràng buộc và nghiệp vụ cụ thể | Uniqueness, trạng thái cho phép ghi hoặc quan hệ bắt buộc |

## questions

### Q: DTO là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs, rest-api | project: -

**Ngắn:** DTO là kiểu dữ liệu mình dùng để truyền qua một ranh giới, ví dụ body tạo phiếu hoặc response của API. Tôi sẽ tách input DTO khỏi dữ liệu lưu trữ để chỉ cho client gửi và đọc những trường đã công bố.

**Sâu:** Input DTO kiểm các giá trị đến từ mạng, còn output DTO giúp giữ wire contract ổn định khi persistence thay đổi. Trong NestJS, DTO class có metadata để pipe dùng lúc chạy. **Bẫy follow-up.** Khai báo kiểu trả về là `DraftResponse` chỉ giúp TypeScript kiểm tra. Nếu vẫn return nguyên entity, field thừa có thể vẫn ra JSON.

### Q: ValidationPipe dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Nó kiểm dữ liệu truyền vào handler dựa trên metadata của DTO. Tôi có thể dùng nó để từ chối input sai, lọc trường thừa và trả DTO đã transform. Khi lỗi validation xảy ra thì handler chưa chạy.

**Sâu:** Với cấu hình thông thường, NestJS dùng class-transformer để dựng đối tượng phục vụ class-validator. Object lồng cần metadata kiểu con và yêu cầu kiểm con riêng. **Bẫy follow-up.** Global pipe vẫn cần kiểu tham số ở runtime. Thay class bằng interface có thể khiến metadata chỉ còn `Object` và mất kiểm tra theo class.

### Q: whitelist và forbidNonWhitelisted khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** `whitelist` bỏ trường không có decorator validation. Bật thêm `forbidNonWhitelisted` thì request có trường ngoài danh sách bị từ chối. Tôi chọn chế độ từ chối nếu muốn client biết ngay hợp đồng đã bị dùng sai.

**Sâu:** Một property chỉ có khai báo TypeScript vẫn có thể bị lọc. `@Allow()` giữ trường mà không thêm constraint nội dung. Ở DTO lồng, cần vào được đối tượng con để áp quy tắc ở cấp đó. **Bẫy follow-up.** Field có decorator vẫn có thể là field client không được sửa trong một trạng thái cụ thể. Quyền và trạng thái cần kiểm riêng.

### Q: transform: true có tác dụng gì?
> type: mechanism | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Với body có DTO class, handler nhận instance đã transform. Với path hoặc query lấy theo tên, Nest còn có thể đổi primitive dựa trên type của tham số. Tôi vẫn chọn cách parse cụ thể nếu API cần quy tắc chuyển kiểu rõ ràng.

**Sâu:** `@Param("id") id: number` đi qua đường transform primitive. Property kiểu `number` của body DTO không tự nhận cùng quy tắc. Hãy kiểm tra cấu hình implicit conversion hoặc decorator của trường. **Bẫy follow-up.** Chuyển một giá trị sang số rồi vẫn phải kiểm tra đó là số nguyên, nằm trong khoảng và hợp lệ cho nghiệp vụ.

### Q: Structured logging là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: nestjs | project: -

**Ngắn:** Tôi ghi log theo các trường cố định, ví dụ event, request ID, route và status. Khi có lỗi, tôi query theo các trường đó để tìm đúng request hoặc đếm các lỗi cùng loại. Format JSON giúp hệ thống thu thập đọc từng trường.

**Sâu:** Route template giúp nhóm `/drafts/:id` thay vì có một giá trị route cho mỗi bản ghi. Request ID hữu ích để tra từng lượt xử lý, nhưng có cardinality cao và không phù hợp làm nhãn metric. **Bẫy follow-up.** `JSON.stringify(req)` có thể chứa header, cookie và cả body. Phải chọn các trường được phép trước khi ghi.

### Q: Vì sao client gửi null vẫn qua DTO cập nhật?
> type: practical | difficulty: middle | priority: P1 | skills: nestjs, rest-api | project: -

**Ngắn:** Tôi sẽ xem field có dùng `@IsOptional()` không. Decorator này bỏ qua các validator khác nếu giá trị là `null` hoặc `undefined`. Nếu field chỉ được bỏ qua khi vắng, tôi sẽ viết điều kiện kiểm tra đúng trường hợp đó.

**Sâu:** Với payload JSON, một key thiếu thường đọc thành `undefined`, còn key có `null` biểu thị giá trị gửi tường minh. `@ValidateIf((_, value) => value !== undefined)` kết hợp với `@IsString()` cho phép bỏ trường và từ chối `null` ở cấu hình mặc định. **Bẫy follow-up.** `skipMissingProperties: true` cũng bỏ qua `null` và `undefined` cho nhiều validator. Hãy chạy test qua pipe với đúng tùy chọn của route. [class-validator, Validation decorators](https://github.com/typestack/class-validator#validation-decorators)

### Q: Cùng một request cập nhật bị 409 hoặc 500, UI nên đọc trường nào?
> type: production | difficulty: middle | priority: P1 | skills: rest-api, nestjs | project: -

**Ngắn:** Tôi dùng status và mã lỗi đã công bố. Nếu là `409 DRAFT_CLOSED`, UI có thể tải lại phiếu để cập nhật trạng thái. Nếu là `500`, UI báo lỗi chung và giữ request ID để đội vận hành tra cứu.

**Sâu:** Một lỗi DB chỉ nên map thành `409` khi nhận diện được ràng buộc và biết nó đúng với xung đột nghiệp vụ của route. Các lỗi bất ngờ đi theo đường `500`. Client đọc code ổn định thay vì so literal trong message đã dịch. **Bẫy follow-up.** Nếu custom filter tạo body mới cho `401`, phải giữ challenge `WWW-Authenticate` theo hợp đồng HTTP. Chi tiết status xem bài 4.5.

### Q: Nếu QUEUE_ENABLED=false mà worker vẫn chạy, bạn kiểm gì trước?
> type: practical | difficulty: middle | priority: P1 | skills: nestjs | project: -

**Ngắn:** Tôi kiểm tra kiểu của giá trị ngay chỗ cấp config. Biến môi trường thường là chuỗi, nên `Boolean("false")` vẫn ra `true`. Tôi sẽ parse chính xác hai giá trị được cho phép lúc bootstrap.

**Sâu:** Kiểm thứ tự ưu tiên giữa môi trường triển khai và file `.env`, rồi xem provider nhận config đã parse hay đọc lại `process.env`. Viết test với `"true"`, `"false"`, biến vắng và giá trị gõ sai. **Bẫy follow-up.** `get<boolean>()` chỉ chỉ định kiểu kỳ vọng, nó không chuyển giá trị string thành boolean.

### Q: Custom filter có nên ghi mọi exception ở mức error?
> type: follow-up | difficulty: middle | priority: P1 | skills: nestjs | project: -

**Ngắn:** Tôi chọn level theo điều cần điều tra. Input sai dự kiến có thể ghi một sự kiện ngắn, còn lỗi nội bộ bất ngờ cần tín hiệu để tra. Với lỗi lặp trên nhiều tầng, tôi chọn một nơi ghi lỗi chính để tránh đếm trùng.

**Sâu:** Dùng log theo policy và metric theo nhóm mã/status để phân biệt lỗi người dùng với lỗi hệ thống. Stack và cause có ích với sự cố 5xx, nhưng message của driver hoặc response upstream vẫn có thể chứa dữ liệu nhạy cảm. **Bẫy follow-up.** Một mức tăng mạnh của 4xx sau deploy vẫn cần điều tra, dù từng bản ghi được ghi ở mức thấp.

### Q: Nếu agent sinh DTO và error filter, bạn review gì trước khi merge?
> type: production | difficulty: middle | priority: P1 | skills: ai-backend, nestjs, rest-api | project: -

**Ngắn:** Tôi sẽ gửi vài request qua app thật, gồm field thừa, object lồng sai và lỗi nghiệp vụ. Tôi kiểm cả status, mã cho UI và log đầu ra. Với thay đổi global, tôi sẽ chạy lại một route cũ để xem hợp đồng có bị đổi không.

**Sâu:** Review metadata runtime, hành vi với trường vắng và `null`, cùng phép map lỗi đã biết. Tạo fixture có giá trị nhạy cảm giả rồi kiểm log thu được không chứa giá trị đó. **Bẫy follow-up.** Unit test chỉ gọi handler với object typed sẽ bỏ qua pipe và filter. Một phép thử HTTP mới xác nhận được chúng đã được đăng ký đúng phạm vi.

## cases

### Case: Dòng nháp mất tên khi form gửi null
> group: data-consistency | tech: nestjs | priority: P1 | project: -

#### Scenario
Case minh họa: Hợp đồng cập nhật cho phép bỏ qua `title` để giữ tên cũ. UI gửi `null` khi xóa nội dung ô nhập, còn API chỉ cho phép tiêu đề kiểu chuỗi.

#### Symptom
Pipe chấp nhận `{ title: null }` và trả DTO có `title` bằng `null`. Nếu đường ghi dùng giá trị đó, tiêu đề cũ có thể bị mất.

#### Root Cause
`@IsOptional()` bỏ qua validation khi trường là `null` hoặc `undefined`. `@IsString()` không chạy trong nhánh này.

#### Reproduction
Trong app NestJS 11 đã có `class-validator` và `class-transformer`, biên dịch từng block TypeScript bằng chế độ decorator truyền thống và chạy file đã biên dịch. Các block gọi pipe thật với metadata truyền tường minh. Kết quả trước sửa là `accepted null` và `accepted undefined`. Sau sửa là `400` và `accepted undefined`.

#### Debugging
Gửi lần lượt `{}` và `{"title":null}`. Dừng ngay sau pipe, quan sát giá trị `title` ở trường hợp được chấp nhận rồi so với hợp đồng của ứng dụng.

#### Tools
NestJS `ValidationPipe`, Node debugger và kiểm thử HTTP tại endpoint có DTO tương ứng.

#### Solution
Chỉ bỏ qua validator khi `title` vắng. Giữ `@IsString()` cho mọi trường hợp client gửi giá trị.

#### Code Before
```ts
import "reflect-metadata";
import { HttpException, ValidationPipe } from "@nestjs/common";
import { IsOptional, IsString } from "class-validator";

class EditDraftDto {
  @IsOptional()
  @IsString()
  title?: string;
}

async function verify() {
  const pipe = new ValidationPipe({ transform: true });
  for (const input of [{ title: null }, {}]) {
    try {
      const dto = await pipe.transform(input, { type: "body", metatype: EditDraftDto });
      console.log("accepted", dto.title);
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      console.log(error.getStatus());
    }
  }
}

void verify();
```

#### Code After
```ts
import "reflect-metadata";
import { HttpException, ValidationPipe } from "@nestjs/common";
import { IsString, ValidateIf } from "class-validator";

class EditDraftDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  title?: string;
}

async function verify() {
  const pipe = new ValidationPipe({ transform: true });
  for (const input of [{ title: null }, {}]) {
    try {
      const dto = await pipe.transform(input, { type: "body", metatype: EditDraftDto });
      console.log("accepted", dto.title);
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      console.log(error.getStatus());
    }
  }
}

void verify();
```

#### Trade-off
DTO giờ thực thi đúng hợp đồng bỏ trống để giữ nguyên. Với field thực sự hỗ trợ thao tác xóa, cần định nghĩa giá trị xóa và cách apply riêng rồi thông báo cho client.

#### Prevention
Kiểm cả field vắng, `null`, chuỗi rỗng và một chuỗi hợp lệ. Viết thêm assertion rằng ở nhánh 400 không có lệnh ghi.

#### Interview Answer
Tôi sẽ gửi riêng hai payload, một cái thiếu `title` và một cái gửi `null`. Nếu cả hai đều qua pipe vì `IsOptional`, tôi đổi điều kiện để chỉ bỏ qua khi giá trị là `undefined`. Sau đó tôi kiểm lại response và xác nhận bản ghi vẫn giữ tên cũ.

### Case: Lỗi trạng thái phiếu bị đổi thành lỗi nhập liệu
> group: reliability | tech: nestjs, rest-api | priority: P1 | project: -

#### Scenario
Case minh họa: API sửa phiếu có nhánh báo `DRAFT_CLOSED` nếu phiếu đã đóng. Handler bắt mọi lỗi từ use case để trả mã chung `INPUT_INVALID`.

#### Symptom
UI hiện lỗi nhập liệu và người dùng thử sửa lại nội dung. HTTP lẽ ra cho thấy xung đột trạng thái để UI tải lại phiếu.

#### Root Cause
Khối `catch` của handler thay mọi lỗi bằng `INPUT_INVALID`. Lớp biên chỉ còn thấy mã mới và ánh xạ nó thành `400`.

#### Reproduction
Chạy từng block độc lập. Bản JavaScript mô phỏng handler và lớp ánh xạ lỗi ở ngoài. Gọi sửa với phiếu đóng, sau đó thử với phiếu mở để thấy đường thành công vẫn trả `200`.

#### Debugging
Đặt breakpoint tại chỗ ném `DRAFT_CLOSED` và chỗ ánh xạ response. So mã lỗi tại hai điểm để xác định tầng đã thay lỗi.

#### Tools
Node debugger, tab Network và bản ghi sự kiện có request ID.

#### Solution
Bỏ khối bắt lỗi bao trùm. Để lỗi đã phân loại đi đến ranh giới HTTP, còn lỗi bất ngờ dùng response chung.

#### Code Before
```js run
function editDraft(state) {
  if (state === "closed") throw new Error("DRAFT_CLOSED");
  return 200;
}
function handler(state) {
  try {
    return editDraft(state);
  } catch {
    throw new Error("INPUT_INVALID");
  }
}
for (const state of ["closed", "open"]) {
  try {
    console.log(handler(state));
  } catch (error) {
    const status = { DRAFT_CLOSED: 409, INPUT_INVALID: 400 }[error.message] ?? 500;
    console.log(status);
  }
}
```
```output
400
200
```

#### Code After
```js run
function editDraft(state) {
  if (state === "closed") throw new Error("DRAFT_CLOSED");
  return 200;
}
function handler(state) {
  return editDraft(state);
}
for (const state of ["closed", "open"]) {
  try {
    console.log(handler(state));
  } catch (error) {
    const status = { DRAFT_CLOSED: 409, INPUT_INVALID: 400 }[error.message] ?? 500;
    console.log(status);
  }
}
```
```output
409
200
```

#### Trade-off
Map tại lớp biên giữ use case dùng được ngoài HTTP. Khi làm thật, dùng kiểu lỗi hoặc mã tường minh thay vì so `error.message` như fixture, và quyết định nơi chuyển mỗi lỗi nghiệp vụ.

#### Prevention
Kiểm thử một phiếu đóng, một phiếu mở, DTO sai và lỗi hạ tầng giả lập. Xác nhận mỗi lỗi ra đúng status và đúng mã công khai.

#### Interview Answer
Tôi sẽ lần theo mã lỗi từ use case đến response. Ở đây use case đã báo phiếu đóng, nhưng handler đổi lỗi thành 400. Tôi bỏ catch bao trùm để lớp HTTP trả 409, rồi kiểm lại UI có tải trạng thái mới hay không.

### Case: Log truy vết lưu cả header xác thực
> group: security | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Sau khi bổ sung log cho request cần xác thực, logger nhận toàn bộ headers của request và đẩy bản ghi vào nơi thu thập log chung.

#### Symptom
Tìm theo request ID thấy cả giá trị token giả trong trường `headers.authorization`.

#### Root Cause
Code serialize nguyên object headers. Các trường JSON có cấu trúc nên pipeline thu thập vẫn lưu cả credential.

#### Reproduction
Chạy từng block với giá trị token giả đã cho. Tìm chuỗi `example-only` trong dòng output. Sau sửa, dòng log vẫn còn request ID, method và route để tra cứu.

#### Debugging
Kiểm dữ liệu ngay trước lời gọi logger và bản ghi ở sink. Làm tương tự với middleware, interceptor và filter vì chúng có thể ghi cùng một request theo các đường khác nhau.

#### Tools
Fixture capture stdout, bộ thu log thử nghiệm và tìm kiếm theo request ID.

#### Solution
Tạo object log từ danh sách trường cần cho sự kiện. Lấy route template đã phân giải và request ID từ ngữ cảnh phía server.

#### Code Before
```js run
const request = {
  requestId: "req-25",
  method: "GET",
  route: "/drafts/:id",
  headers: { authorization: "Bearer example-only" },
};
const { requestId, method, route } = request;
console.log(JSON.stringify({ requestId, method, route, headers: request.headers }));
```
```output
{"requestId":"req-25","method":"GET","route":"/drafts/:id","headers":{"authorization":"Bearer example-only"}}
```

#### Code After
```js run
const request = {
  requestId: "req-25",
  method: "GET",
  route: "/drafts/:id",
  headers: { authorization: "Bearer example-only" },
};
const { requestId, method, route } = request;
console.log(JSON.stringify({ requestId, method, route }));
```
```output
{"requestId":"req-25","method":"GET","route":"/drafts/:id"}
```

#### Trade-off
Allowlist cần được cập nhật khi có nhu cầu chẩn đoán mới. Một lớp redaction trong logger có thể giảm rủi ro từ đường ghi khác, với điều kiện chính sách được kiểm thử cho các trường lồng và message lỗi.

#### Prevention
Kiểm output của log với token giả, cookie giả và một field cá nhân trong body. Nếu đã ghi credential thật, xử lý thu hồi hoặc xoay credential và dữ liệu log bị ảnh hưởng theo quy trình sự cố.

#### Interview Answer
Tôi sẽ tìm một request trong log và xem giá trị nhạy cảm đi vào từ đâu. Nếu middleware đưa nguyên headers cho logger, tôi chỉ giữ request ID, method và route cần để tra cứu. Tôi sẽ chạy lại với token giả để kiểm ngay tại đầu ra.

### Case: Cấu hình chuỗi bật chế độ ghi chẩn đoán ngoài ý muốn
> group: deployment | tech: nestjs | priority: P1 | project: -

#### Scenario
Case minh họa: Hai môi trường dùng cùng bản build. Cấu hình `DEBUG_EXPORT` nhận hai giá trị `true` và `false`, mặc định tắt khi không có biến.

#### Symptom
Môi trường đặt `DEBUG_EXPORT=false` vẫn bật chế độ chẩn đoán.

#### Root Cause
Bootstrap dùng `Boolean(raw)`. Chuỗi không rỗng nào cũng truthy, kể cả chuỗi `"false"`.

#### Reproduction
Chạy mỗi block với bốn giá trị có sẵn. Bản lỗi bật cả `"false"` và `"flase"`. Bản đã sửa tắt giá trị đầu và báo lỗi cấu hình cho giá trị gõ nhầm.

#### Debugging
Xác nhận tên khóa và nguồn thắng khi trùng cấu hình. Đặt breakpoint trong hàm parse để kiểm kiểu của giá trị trước khi khởi tạo provider.

#### Tools
Node.js, breakpoint ở bootstrap và phép kiểm config trong môi trường thử nghiệm.

#### Solution
Tách hai giá trị hợp lệ và từ chối mọi chuỗi còn lại. Dùng parser trong bước validate lúc bootstrap.

#### Code Before
```js run
function parseDebug(raw = "false") {
  return Boolean(raw);
}
for (const raw of [undefined, "false", "true", "flase"]) {
  try {
    console.log(parseDebug(raw));
  } catch (error) {
    console.log(error.message);
  }
}
```
```output
true
true
true
true
```

#### Code After
```js run
function parseDebug(raw = "false") {
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error("Invalid DEBUG_EXPORT");
}
for (const raw of [undefined, "false", "true", "flase"]) {
  try {
    console.log(parseDebug(raw));
  } catch (error) {
    console.log(error.message);
  }
}
```
```output
false
false
true
Invalid DEBUG_EXPORT
```

#### Trade-off
Parse nghiêm giúp phát hiện typo trước khi API nhận traffic. Nếu cấu hình triển khai cũ đã dùng `1` hoặc `0`, cần quyết định hỗ trợ chúng trong parser hoặc cập nhật cấu hình khi phát hành.

#### Prevention
Kiểm config hợp lệ và sai tại bước khởi động trong pipeline triển khai. Provider dùng giá trị đã parse, tránh đọc lại string ở từng chỗ gọi.

#### Interview Answer
Nếu đặt false mà tính năng vẫn bật, tôi xem giá trị bên trong tiến trình là chuỗi hay boolean. Ở đây `Boolean("false")` là true. Tôi parse hai chuỗi rõ ràng ngay khi khởi động và cho app báo lỗi nếu cấu hình gõ sai.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| NestJS | Technical Skills + Experience | Smart Hub, PIM | Xây NestJS API cho tìm sản phẩm theo ảnh ở Smart Hub và mở rộng NestJS ETL services ở PIM. | Có minh chứng dự án | Dẫn phần việc API hoặc ETL. DTO lồng, filter và log có cấu trúc trong bài là kiến thức bổ trợ phỏng vấn. |
| REST APIs | Technical Skills + Experience | Attainia | Mở rộng REST API cho approval workflow, gồm kiểm tra sửa và xóa, thay workflow, hủy hoặc lưu trữ phiếu. | Có minh chứng dự án | Dẫn một điều kiện kiểm tra đã làm nếu nhớ rõ. Với status và mã lỗi thực tế, dùng [điền chi tiết thực tế]. |
| AI-assisted Backend Development | Engineering Productivity | Engineering Productivity | Nghiên cứu thư viện, case production, thiết kế module, API và DB để định nghĩa coding skill cho agent và review đầu ra. | Có minh chứng dự án | Giải thích cách review ranh giới API. Checklist DTO, lỗi và log của bài là kiến thức bổ trợ phỏng vấn. |

## english

### EN: Why do you use a class for a NestJS input DTO?

**VI:** Vì sao bạn dùng class cho input DTO trong NestJS?

**Answer:** The class is available at runtime. The validation pipe can use its metadata to check the request body.

**Answer VI:** Class có mặt lúc chạy. Validation pipe có thể dùng metadata của class để kiểm tra body.

**Vocabulary:** runtime /ˈrʌnˌtaɪm/ lúc chạy; metadata /ˈmɛtəˌdeɪtə/ siêu dữ liệu

**Grammar:** `Can + động từ nguyên mẫu` diễn tả khả năng của pipe.

### EN: What happens when a client sends an extra field to a strict DTO?

**VI:** Điều gì xảy ra nếu client gửi thêm trường vào endpoint dùng DTO ở chế độ nghiêm?

**Answer:** I turn on both whitelist options for that endpoint. If a client sends a field outside the allowlist, the pipe rejects the request.

**Answer VI:** Tôi bật cả hai tùy chọn whitelist cho endpoint đó. Nếu client gửi trường ngoài danh sách cho phép, pipe từ chối request.

**Vocabulary:** extra /ˈɛkstrə/ thừa; reject /rɪˈdʒɛkt/ từ chối

**Grammar:** `If + hiện tại đơn` nêu điều kiện của một quy tắc đang áp dụng.

### EN: How do you report an error in a nested form field?

**VI:** Bạn báo lỗi của trường lồng nhau trong form thế nào?

**Answer:** I return a stable error code and the path to the field. The UI can use the path to show the error next to the right input.

**Answer VI:** Tôi trả mã lỗi ổn định và đường dẫn tới trường. UI có thể dùng đường dẫn để hiện lỗi cạnh đúng ô nhập.

**Vocabulary:** nested /ˈnɛstɪd/ lồng nhau; path /pæθ/ đường dẫn

**Grammar:** `To show the error` diễn tả mục đích của việc dùng đường dẫn.

### EN: What would you log when a request fails?

**VI:** Bạn sẽ ghi log gì khi request thất bại?

**Answer:** I would log the request ID, route, status, and error code. I would keep tokens and passwords out of the log.

**Answer VI:** Tôi sẽ ghi request ID, route, status và mã lỗi. Tôi sẽ giữ token và mật khẩu ngoài log.

**Vocabulary:** request /rɪˈkwɛst/ yêu cầu; password /ˈpæsˌwɝd/ mật khẩu

**Grammar:** `Would + động từ nguyên mẫu` nêu cách làm trong một tình huống giả định.

### EN: Why check environment variables at startup?

**VI:** Vì sao cần kiểm tra biến môi trường lúc khởi động?

**Answer:** I want to catch missing or invalid settings before the app accepts traffic. I also convert values to the types that the app expects.

**Answer VI:** Tôi muốn phát hiện cấu hình thiếu hoặc sai trước khi app nhận traffic. Tôi cũng chuyển giá trị sang kiểu mà app cần.

**Vocabulary:** startup /ˈstɑrtˌʌp/ lúc khởi động; setting /ˈsɛtɪŋ/ thiết lập

**Grammar:** `Before + chủ ngữ + động từ` chỉ bước xảy ra sau việc kiểm tra.

### EN: What should an API return for an unexpected server error?

**VI:** API nên trả gì khi có lỗi server bất ngờ?

**Answer:** I would return a 500 status and a short public message. A request ID helps the team find the matching log entry.

**Answer VI:** Tôi sẽ trả status 500 cùng thông báo ngắn dành cho client. Request ID giúp đội ngũ tìm bản ghi log tương ứng.

**Vocabulary:** unexpected /ˌʌnɪkˈspɛktɪd/ bất ngờ; matching /ˈmætʃɪŋ/ tương ứng

**Grammar:** `Help + người + động từ nguyên mẫu`, như `helps the team find`, nêu việc được hỗ trợ.

## quick-review

### Key concepts

- Input DTO giữ hợp đồng đầu vào. Output DTO giúp giới hạn các trường công khai. TypeScript kiểm kiểu tĩnh, còn dữ liệu từ wire cần kiểm ở runtime.
- Tách lỗi field, lỗi xung đột trạng thái và lỗi hạ tầng. UI dùng mã lỗi ổn định và đường dẫn field, đội vận hành tra theo request ID.

### Mechanisms

- Body hợp lệ về JSON → lấy metatype → dựng DTO → kiểm decorator và whitelist → chạy use case → map lỗi tại ranh giới HTTP.
- Với mảng DTO lồng, `@Type` cung cấp class cho phần tử, `@ValidateNested` bảo validator đi vào phần tử.
- Bootstrap nạp cấu hình theo thứ tự nguồn, parse và kiểm giá trị rồi cấp config đã đổi kiểu cho provider.

### Common mistakes

- Dùng `@IsOptional()` rồi cho rằng `null` sẽ còn được `@IsString()` kiểm. Kiểm cả tùy chọn skip của pipe.
- Bắt tất cả lỗi rồi ném `400`, làm client mất khả năng phân biệt lỗi nghiệp vụ và lỗi hệ thống.
- Ghi toàn bộ request, URL thô hay đối tượng lỗi vào JSON log. Một chuỗi lỗi của thư viện cũng có thể chứa dữ liệu nhạy cảm.

### Production solutions

- Chốt code lỗi và field path với UI. Tạo phép thử HTTP gửi sai cú pháp, sai kiểu, field lồng sai và DTO hợp lệ nhưng vi phạm trạng thái.
- Giới hạn trường log tại nguồn và kiểm thử bản ghi ở sink. Chỉ trả request ID cùng thông báo công khai khi lỗi bất ngờ.
- Dùng config đã parse qua provider. Thiếu biến bắt buộc hoặc gặp giá trị ngoài phạm vi thì dừng lúc bootstrap.

### Interview keywords

- Runtime metadata, DTO, `ValidationPipe`, whitelist, nested validation, error code, structured logging, correlation ID, config validation.

### Câu hỏi đào sâu

- Nếu cấp gốc bị từ chối khi thêm field lạ mà DTO con vẫn nhận field đó, kiểm metadata và decorator nào trước?
- Nếu một lỗi bị ghi ở service, interceptor và filter, bạn giữ thông tin chẩn đoán thế nào để số liệu theo request vẫn đúng?
