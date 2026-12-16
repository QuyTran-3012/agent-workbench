Vì sao request trả 403 mà interceptor chưa ghi log? Vì sao pipe ném 400 mà client lại thấy phản hồi thành công? Bài này lần theo đường vào, đường trả kết quả và đường lỗi của một HTTP request trong NestJS. CV có phần xây API tìm sản phẩm bằng ảnh ở Smart Hub và mở rộng dịch vụ ETL ở PIM, đủ bối cảnh để giải thích lúc dữ liệu đi qua từng tầng.

## objectives

- Vẽ được thứ tự middleware, guard, interceptor, pipe, handler và nhánh lỗi tới exception filter.
- Dự đoán được tầng nào chạy và tầng nào bị bỏ qua khi guard từ chối, pipe ném lỗi hoặc interceptor trả kết quả sớm.
- Xác định được guard đọc dữ liệu dạng nào và handler nhận đối số ra sao sau pipe.
- Giải thích được thứ tự global, controller và route ở hai chiều, rồi chỉ ra filter nào nhận một exception cụ thể.
- Tái hiện được các lỗi bằng một request thành công và các request chỉ làm hỏng một bước mỗi lần.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| middleware | /ˈmɪdəlˌwɛr/ | lớp xử lý trung gian | Thao tác trên request hoặc response ở tầng adapter, rồi chuyển tiếp hoặc kết thúc request |
| guard | /ɡɑrd/ | lớp quyết định truy cập | Quyết định có cho request vào phần thực thi của handler đã chọn hay không |
| interceptor | /ˌɪntɚˈsɛptɚ/ | lớp bao quanh thực thi | Dùng `CallHandler` để điều khiển và xử lý stream từ phần thực thi phía trong |
| pipe | /paɪp/ | bước biến đổi đầu vào | Chuyển đổi hoặc kiểm tra giá trị lấy cho một đối số của handler |
| handler | /ˈhændlɚ/ | hàm xử lý | Method của controller được chọn cho route |
| exception filter | /ɪkˈsɛpʃən ˈfɪltɚ/ | bộ xử lý ngoại lệ | Nhận exception phù hợp và xử lý phản hồi lỗi |
| execution context | /ˌɛksəˈkjuʃən ˈkɑntɛkst/ | ngữ cảnh xử lý | Cho guard và interceptor truy cập handler, controller và đối số theo transport |
| short-circuit | /ˈʃɔrt ˈsɝkət/ | trả kết quả sớm | Kết thúc hoặc rẽ khỏi đường bình thường trước khi gọi các bước phía trong |
| subscription | /səbˈskrɪpʃən/ | lượt đăng ký | Kích hoạt công việc phía trong khi subscribe vào stream trì hoãn của `next.handle()` |
| passthrough | /ˈpæsˌθru/ | chuyển tiếp quyền gửi | Cho handler truy cập response gốc trong khi Nest vẫn gửi giá trị handler trả về |
| scope | /skoʊp/ | phạm vi | Vị trí gắn một thành phần hoặc tuổi thọ instance, tùy ngữ cảnh |

## fundamentals

### WHAT: Đường vào, đường ra và đường lỗi

Trong HTTP NestJS, request đi qua middleware khớp route, guards, interceptors chiều vào, pipes rồi tới handler. Khi handler trả kết quả, kết quả đi qua interceptors chiều ra trước khi Nest gửi response theo cơ chế chuẩn. Filter là nhánh xử lý exception còn thoát ra tới lớp xử lý lỗi. Request thành công không cần chạy filter. Service chạy khi handler hoặc lớp khác gọi nó. [NestJS, Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle)

### WHY: Mỗi tầng biết một phần khác nhau của request

Middleware thấy request và response của adapter, phù hợp cho việc chung theo HTTP như gắn thông tin tương quan hoặc đo từ lúc request tới. Guard có `ExecutionContext`, đọc được `getHandler()`, `getClass()` và request qua `switchToHttp()`. Nó có thể dùng metadata trên route để quyết định có cho thực thi tiếp. `canActivate()` trả `boolean`, `Promise<boolean>` hoặc `Observable<boolean>`. `false` dẫn tới `ForbiddenException` trong HTTP NestJS. Nếu cần báo thiếu xác thực, guard có thể ném `UnauthorizedException` để Nest trả 401. Lớp xử lý HTTP cần gửi kèm challenge `WWW-Authenticate` phù hợp với cơ chế xác thực. [NestJS, Middleware](https://docs.nestjs.com/middleware), [NestJS, Guards](https://docs.nestjs.com/guards), [RFC 9110, 401 Unauthorized](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.2)

Pipe nhận giá trị của một đối số và `ArgumentMetadata` như nguồn giá trị, kiểu runtime nếu có và khóa truyền vào decorator, ví dụ `"id"` trong `@Param("id")`. Nó trả giá trị mới hoặc ném exception. Ví dụ, `ParseIntPipe` cho handler số `7` từ URL có đoạn `7`. Guard chạy trước nên vẫn thấy chuỗi trong `req.params.id`, giả sử middleware chưa sửa nó. Pipe tạo đối số để Nest gọi handler. Đừng dựa vào phép biến đổi đó để tìm số đã parse trên request gốc. Xem bài 4.6 cho DTO và cấu hình `ValidationPipe`. [NestJS, Pipes](https://docs.nestjs.com/pipes)

### HOW: Bọc phần thực thi phía trong bằng CallHandler

Interceptor chạy trước khi Nest chuẩn bị các đối số qua pipes. `next.handle()` trả Observable đại diện phần thực thi phía trong. Interceptor có thể trả stream đã gắn `map`, `tap`, `catchError` hoặc `finalize`. Nest sở hữu lượt subscribe để lấy phản hồi. Nếu interceptor trả `of(cachedValue)` và bỏ qua `next.handle()`, các interceptor sâu hơn, pipes và handler không chạy. Interceptor đã bao bên ngoài vẫn thấy giá trị cache. Guard chạy trước khi stream này được thực thi. [NestJS, Interceptors](https://docs.nestjs.com/interceptors)

### Khi nào dùng, khi nào không

- Middleware phù hợp với quan sát ở ranh giới HTTP. Đặt quyết định dựa trên metadata route trong guard. Nếu middleware đã kết thúc response, dừng luồng ở đó. Nếu còn việc phía sau, gọi `next()`.
- Dùng pipe cho hợp đồng đầu vào, interceptor cho thao tác bao quanh handler như đo phần thực thi hoặc định dạng giá trị trả về, và filter cho cách phản hồi khi còn lỗi thoát ra.
- Giữ lỗi dự kiến ở dạng exception khi client cần phân biệt thất bại. Trả một fallback thành công từ interceptor chỉ khi hợp đồng route quy định fallback đó.

### Hiểu lầm thường gặp

- Global binding nói thành phần được áp dụng ở những route nào. Provider scope nói instance sống bao lâu. Một interceptor gắn toàn cục vẫn có thể dựa vào dependency theo request.
- `tap({ next: ... })` nhận giá trị thành công. `tap({ error: ... })` quan sát lỗi, còn `finalize` chạy khi subscription kết thúc do complete, error hoặc unsubscribe. Muốn biết status cuối gửi ra socket, quan sát response HTTP ở adapter thay vì suy từ stream handler.
- Từ “pipeline” ở đây chỉ chuỗi xử lý request. Nest `PipeTransform` làm việc trên một đối số. `Observable.pipe(...)` ghép RxJS operators, còn `stream.pipeline()` nối Node streams và điều phối lỗi, teardown. Xem bài 3.4 và 4.2 ở các ngữ cảnh đó. [RxJS, finalize](https://rxjs.dev/api/operators/finalize), [Node.js, stream.pipeline](https://nodejs.org/docs/latest-v22.x/api/stream.html#streampipelinesource-transforms-destination-callback)

## internals

Giả sử `GET /items/7` dùng `ParseIntPipe` và có interceptor global, controller và route. Ở mỗi bước, theo dõi kiểu ID, giá trị trả về hoặc lỗi đang được truyền.

| Bước | Việc diễn ra | Dấu vết để kiểm |
|---|---|---|
| 1. Middleware | Middleware toàn cục qua `app.use()`, rồi middleware module đã bind cho đường dẫn | Request có thể dừng ngay nếu middleware gửi response |
| 2. Guards | Global → controller → route. Mỗi guard phải cho qua mới tới bước sau | Có thể đọc raw param `"7"` và metadata method |
| 3. Interceptors vào | Global → controller → route. Mỗi lớp quyết định có mở stream phía trong không | Trả cache sớm có thể bỏ qua cả bước 4 và 5 |
| 4. Pipes | Với từng đối số, áp dụng chuỗi global → controller → route → pipe gắn ngay trên tham số | Handler sẽ nhận `7` dạng number nếu pipe thành công |
| 5. Handler | Nest gọi method với các đối số đã giải quyết. Method có thể gọi service | Log trong handler chỉ xuất hiện sau khi qua toàn bộ bước chuẩn bị |
| 6. Interceptors ra | Giá trị đi từ route → controller → global. Một lỗi phía trong cũng có thể đi qua các lớp bao đang hoạt động | `map` sửa giá trị, `catchError` có thể khôi phục hoặc truyền tiếp lỗi |
| 7. Response hoặc filter | Luồng thành công dùng cơ chế response của route. Lỗi còn thoát ra được đối chiếu với filter route → controller → global | Filter khớp đầu tiên xử lý exception. Khi không có filter tùy chỉnh khớp, Nest dùng xử lý mặc định |

Theo tài liệu lifecycle, khi có nhiều tham số, Nest bắt đầu xử lý từ tham số cuối. Trong Nest 11.1.11, `RouterExecutionContext` dùng `Promise.all` cho các tác vụ resolve tham số. Chuỗi pipe của cùng một giá trị có thứ tự, còn việc hoàn tất giữa các tham số có thể xen kẽ nếu có async. Giữ pipe của hai tham số độc lập thay vì dùng biến dùng chung để chuyển kết quả từ pipe này sang pipe kia. [NestJS, Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle), [Nest 11.1.11, RouterExecutionContext](https://github.com/nestjs/nest/blob/v11.1.11/packages/core/router/router-execution-context.ts#L356-L387)

Exception từ pipe, handler hoặc service được gọi trong handler có thể đi qua `catchError` của interceptor đang bao đoạn đó. Guard từ chối trước lúc tạo đường chạy đó. Filter route khớp exception thì filter global không nhận lại exception ấy. Khi exception từ middleware được đăng ký qua `MiddlewareConsumer` đi vào lớp xử lý exception của Nest, các filter của controller và route đích chưa tham gia. Với callback gắn trực tiếp qua `app.use()`, đường truyền lỗi còn đi qua adapter. Lỗi từ callback tách rời sau khi request kết thúc cần được xử lý ở vòng đời riêng của callback. [NestJS, Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle), [Nest 11.1.11, MiddlewareModule](https://github.com/nestjs/nest/blob/v11.1.11/packages/core/middleware/middleware-module.ts#L284-L295), [Nest 11.1.11, NestApplication](https://github.com/nestjs/nest/blob/v11.1.11/packages/core/nest-application.ts#L247-L249)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ tuyến tính đủ để lần request thông thường. Trong implementation Nest 11, core tạo wrapper cho route, chạy guard rồi chạy chuỗi interceptor trì hoãn. Chuỗi đó bao phần lấy đối số qua pipes và gọi method. Với phản hồi HTTP thông thường, Nest lấy kết quả cuối từ Observable khi nó complete. SSE có cách xử lý riêng. HTTP adapter thực sự ghi response. Khi handler tự gửi qua `@Res()`, phép map giá trị return không đổi được body đã gửi. [Nest 11.1.11, InterceptorsConsumer](https://github.com/nestjs/nest/blob/v11.1.11/packages/core/interceptors/interceptors-consumer.ts), [NestJS, Returning Observables](https://docs.nestjs.com/controllers#asynchronicity), [NestJS, Response mapping](https://docs.nestjs.com/interceptors#response-mapping)

Constructor chạy lúc instance được DI cấp, ngoài thứ tự các hook ở bảng. Với scope mặc định, Nest dùng lại provider. Transient cấp instance riêng theo consumer. Request scope lan theo chiều tới các consumer phụ thuộc nó. Ví dụ service inject `REQUEST` làm controller tiêm service đó cũng được tạo theo request, còn repository mà service gọi vẫn có thể dùng scope mặc định. Xem bài 4.3 cho provider scopes, đồ thị phụ thuộc và cách gỡ circular dependency khi các enhancer cũng cần inject service. [NestJS, Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes)

## workflow

```flow
title: Lần request đọc một mục
Middleware | Gắn thông tin theo dõi rồi gọi next.
Guard | Đọc metadata và cho route tiếp tục hoặc từ chối.
Interceptor vào | Bọc phần xử lý phía trong bằng stream trả cho Nest.
Pipe | Chuyển chuỗi id từ URL thành đối số kiểu số.
Handler | Đọc mục theo id đã chuyển đổi và trả kết quả.
Interceptor ra | Map hoặc quan sát giá trị trả về từ phía trong.
Gửi response | Adapter gửi dữ liệu sau khi Nest có kết quả.
```

Đọc từ trên xuống cho đường thành công. Nếu guard dừng request, bỏ qua từ interceptor trở đi và tìm filter khớp. Nếu pipe ném lỗi, handler chưa chạy nhưng interceptor đã mở có thể quan sát hoặc xử lý lỗi. Tìm bước cuối thực sự chạy, rồi xác nhận exception còn tồn tại khi rời bước đó.

Trong simulator **NestJS Request Lifecycle**, giữ hai interceptor. Với **Không lỗi**, dự đoán thứ tự A vào, B vào, B ra, A ra. Đổi lần lượt sang **Guard trả false (403)** và **Pipe: dữ liệu không hợp lệ (400)**, rồi so những bước bỏ qua. Thử filter `@Catch(HttpException)` với **Handler ném NotFoundException (404)** và **Handler ném Error thường**. Simulator minh họa một filter, các bước tuần tự và lỗi chưa được chuyển thành giá trị. Dùng ví dụ bên dưới để xem `finalize` trên đường lỗi và phần filter theo route.

## code

### Ví dụ 1: Theo dấu một route NestJS thật

Đặt đoạn sau vào `src/main.ts` của app NestJS 11 dùng adapter Express, TypeScript decorators và RxJS. Chạy app rồi gọi ba URL ở phần kết quả.

```ts
import "reflect-metadata";
import {
  CallHandler, CanActivate, Controller, ExecutionContext,
  Get, Injectable, Module, NestInterceptor, Param, ParseIntPipe, UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import { finalize, map } from "rxjs";

@Injectable()
class PreviewGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    console.log("guard");
    return ctx.switchToHttp().getRequest<Request>().query.preview === "yes";
  }
}

@Injectable()
class Envelope implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler) {
    console.log("inside interceptor");
    return next.handle().pipe(
      map(value => {
        console.log("map");
        return { data: value };
      }),
      finalize(() => console.log("finalize")),
    );
  }
}

@Controller("probe")
class ProbeController {
  @Get(":id")
  @UseGuards(PreviewGuard)
  @UseInterceptors(Envelope)
  read(@Param("id", ParseIntPipe) id: number) {
    console.log("handler", typeof id);
    return { id };
  }
}

@Module({ controllers: [ProbeController], providers: [PreviewGuard, Envelope] })
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.use((_req: Request, _res: Response, next: NextFunction) => {
    console.log("middleware");
    next();
  });
  await app.listen(3000, "127.0.0.1");
}

void bootstrap();
```

| URL | Log theo thứ tự | HTTP quan sát được |
|---|---|---|
| `/probe/7?preview=yes` | `middleware`, `guard`, `inside interceptor`, `handler number`, `map`, `finalize` | 200, `{"data":{"id":7}}` |
| `/probe/7` | `middleware`, `guard` | 403 |
| `/probe/oops?preview=yes` | `middleware`, `guard`, `inside interceptor`, `finalize` | 400 |

Ở lượt đầu, guard đọc query, sau đó pipe cấp số cho handler. Lượt hai dừng trước interceptor. Lượt ba vào interceptor rồi nhận lỗi từ pipe. Subscription kết thúc bằng lỗi nên vẫn in `finalize`, còn `map` chỉ chạy khi có giá trị.

**Lỗi thường gặp** Đọc log `finalize` như tín hiệu client đã nhận response thành công.

**Ứng dụng production** Đặt trace ở cả bên ngoài và bên trong route để phân biệt lượt bị từ chối sớm với lượt chết ở bước chuẩn bị đối số.

### Ví dụ 2: Hai lớp bọc và lỗi ở bước chuẩn bị đối số

Đây là mô hình JS thuần của hai interceptor bao phần thực thi phía trong. Dùng Promise để quan sát thứ tự trả giá trị và truyền lỗi. Trong Nest thật, phần này chạy qua Observable.

```js run
async function around(name, next) {
  console.log(name, "in");
  try {
    const result = await next();
    console.log(name, "out");
    return result;
  } catch (error) {
    console.log(name, "error", error.message);
    throw error;
  }
}

for (const raw of ["7", "oops"]) {
  try {
    const result = await around("global", () => around("route", () => {
      console.log("pipe", raw);
      if (!/^\d+$/.test(raw)) throw new Error("bad id");
      console.log("handler");
      return Number(raw);
    }));
    console.log("response", result);
  } catch (error) {
    console.log("filter", error.message);
  }
}
```
```output
global in
route in
pipe 7
handler
route out
global out
response 7
global in
route in
pipe oops
route error bad id
global error bad id
filter bad id
```

Lớp ngoài vào trước và nhận kết quả sau lớp trong. Khi phép parse ném lỗi, các nhánh thành công đều bị bỏ. Hai lớp báo lỗi rồi truyền tiếp tới nơi đóng vai trò filter.

**Lỗi thường gặp** Dùng một hook chỉ quan sát giá trị để đếm cả các request lỗi.

**Ứng dụng production** Kiểm cả trace của lỗi validation khi thay logging hoặc metrics ở interceptor.

### Ví dụ 3: Filter chỉ bắt đúng lỗi nghiệp vụ đã biết

Dùng đoạn dưới làm `src/main.ts` trong app NestJS của ví dụ 1, sau khi dừng bản đang chạy trên cổng 3000. Filter lấy HTTP adapter từ DI để gửi phản hồi.

```ts
import "reflect-metadata";
import {
  ArgumentsHost, Catch, Controller, ExceptionFilter, Get, Injectable, Module,
  UseFilters,
} from "@nestjs/common";
import { HttpAdapterHost, NestFactory } from "@nestjs/core";

class ItemGone extends Error {}

@Injectable()
@Catch(ItemGone)
class ItemGoneFilter implements ExceptionFilter<ItemGone> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(_error: ItemGone, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    this.adapterHost.httpAdapter.reply(response, { code: "ITEM_GONE" }, 410);
  }
}

@Controller("items")
class ItemsController {
  @Get("retired")
  @UseFilters(ItemGoneFilter)
  retired() {
    throw new ItemGone();
  }
}

@Module({ controllers: [ItemsController] })
class ItemsModule {}

async function bootstrap() {
  const app = await NestFactory.create(ItemsModule);
  await app.listen(3000, "127.0.0.1");
}

void bootstrap();
```

`GET /items/retired` trả 410 và body `{"code":"ITEM_GONE"}`. Nest kiểm kiểu exception trước khi gọi `catch`. Kiểu `ItemGone` ở tham số phục vụ kiểm kiểu TypeScript. Nest lấy metadata để chọn filter ở runtime từ `@Catch(ItemGone)`.

**Lỗi thường gặp** Viết filter `@Catch()` rồi khai kiểu hẹp cho tham số `error`, khiến code xử lý nhầm lỗi khác.

**Ứng dụng production** Dùng filter theo phạm vi hẹp khi một nhóm route có lý do cần hợp đồng phản hồi riêng cho một loại lỗi.

## comparison

| Thành phần | Ưu điểm | Nhược điểm hoặc giới hạn | Khi dùng |
|---|---|---|---|
| Middleware | Thấy request sớm, có thể theo sát vòng đời HTTP | Gắn theo route/path của adapter và không có `ExecutionContext` của handler | Gắn thông tin tương quan, quan sát response hoàn tất |
| Guard | Biết handler và controller đã chọn, đọc metadata | Chạy trước khi pipes chuẩn bị đối số | Quyết định truy cập route |
| Interceptor | Bọc cả pipes và handler, xử lý được giá trị hoặc lỗi từ phía trong | Phạm vi chỉ gồm đoạn nó thực sự bọc, response tự gửi không đổi được bằng `map` | Bao response, đo thời gian thực thi, trả cache |
| Pipe | Quy định kiểu và điều kiện cho từng đối số | Chạy sau guard, có thể chạy xen kẽ với pipe của đối số khác | Parse ID, kiểm tra hình dạng đầu vào |
| Exception filter | Ánh xạ exception thoát ra thành phản hồi theo transport | Filter đầu tiên khớp sẽ xử lý. Các filter còn lại không tự nhận lỗi ấy | Trả hợp đồng lỗi chung hoặc cho một kiểu lỗi cụ thể |

| Cách đăng ký global | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `app.useGlobalInterceptors(new MyInterceptor())` | Rõ chỗ đăng ký trong bootstrap | Code của bạn tạo instance, nên Nest không inject constructor cho lần `new` đó | Enhancer đơn giản, hoặc dependencies được truyền tường minh |
| Provider với token `APP_INTERCEPTOR` | Nest tạo instance và giải quyết dependencies | Hiệu lực global dù đăng ký trong một feature module, nên cần kiểm các route chịu tác động | Enhancer có dependency do Nest quản lý |

Quy tắc tương tự áp dụng cho `APP_GUARD`, `APP_PIPE` và `APP_FILTER` khi cần đăng ký qua DI. [NestJS, Binding interceptors](https://docs.nestjs.com/interceptors#binding-interceptors)

## questions

### Q: Thứ tự xử lý một request trong NestJS là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Request qua middleware, guard rồi vào interceptors. Bên trong là pipes và handler. Khi có kết quả, nó đi ngược qua các interceptor đã bọc. Nếu còn exception thoát ra, Nest tìm filter phù hợp rồi xử lý response.

**Sâu:** Guards và chiều vào của interceptors đi theo global, controller rồi route. Chiều ra đi ngược lại. Filter được xét từ route trở ra global. **Bẫy follow-up.** Nếu guard trả `false`, interceptor chưa chạy. Filter vẫn có thể nhận `ForbiddenException`.

### Q: Middleware và guard khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Middleware xử lý request ở tầng HTTP và gọi next nếu muốn chuyển tiếp. Guard biết request sắp vào method nào. Tôi dùng guard khi quyết định có cho phép chạy route dựa vào metadata hoặc quyền của người gọi.

**Sâu:** Guard có `ExecutionContext`. Middleware dùng request, response và `next` của adapter. Guard có thể trả boolean, Promise hoặc Observable. **Bẫy follow-up.** Middleware tự gửi response sẽ kết thúc đường xử lý đó. Gọi `next()` sau khi gửi có thể khiến code ở tầng sau cố ghi response lần nữa.

### Q: Interceptor trong NestJS dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Interceptor bọc phần thực thi của route. Tôi có thể chạy code trước, rồi sửa hoặc quan sát kết quả đi qua stream của `next.handle()`. Nó cũng có thể trả kết quả sớm, ví dụ trả dữ liệu đã cache.

**Sâu:** `next.handle()` chuyển việc thực thi phần còn lại thành Observable để Nest subscribe. `map` đổi giá trị. `catchError` có thể truyền tiếp lỗi hoặc thay bằng kết quả theo hợp đồng route. **Bẫy follow-up.** Cache hit trả ngay bằng `of(value)` sẽ bỏ qua pipes và handler. Hợp đồng cache cần tính đến đầu vào mà bình thường pipes mới kiểm.

### Q: Pipe trong NestJS là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Pipe chuyển đổi hoặc kiểm tra đối số trước khi Nest gọi handler. Ví dụ ParseIntPipe nhận ID dạng chuỗi từ URL, đưa số vào method, hoặc báo 400 nếu chuỗi không hợp lệ.

**Sâu:** `transform(value, metadata)` nhận giá trị đã được decorator trích ra và metadata của đối số. Có thể gắn pipe chung hoặc trên chính tham số. **Bẫy follow-up.** Viết `id: number` là khai kiểu cho TypeScript. Request từ mạng vẫn cần bước parse ở runtime.

### Q: Exception filter trong NestJS dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Filter nhận exception còn thoát ra khỏi phần xử lý request. Nó có thể đọc context và quyết định status hoặc body lỗi. Tôi dùng kiểu exception cụ thể nếu chỉ muốn thay phản hồi cho một nhóm lỗi.

**Sâu:** Nest chọn filter khớp từ route đến controller rồi global. Nếu thiếu custom filter khớp, lớp mặc định xử lý. **Bẫy follow-up.** Khi handler đã bắt lỗi và trả một object, object đó đi theo đường thành công. Đặt chữ `error` trong object không kích hoạt filter.

### Q: Vì sao guard thấy id là chuỗi dù tham số handler là number?
> type: mechanism | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Guard đọc request trước khi pipe chạy. ParseIntPipe tạo đối số số cho handler sau đó. Nếu guard thật sự cần ID đã chuẩn hóa, tôi cho nó chuẩn hóa ở chỗ đọc và giữ cùng quy tắc với route.

**Sâu:** `ExecutionContext` cho guard truy cập raw request của adapter. Pipe chạy đối với giá trị được trích từ request và ghi kết quả vào danh sách đối số. **Bẫy follow-up.** Nếu quy tắc cho phép ủy quyền dựa vào cùng ID đó, cần thống nhất cách xử lý chuỗi rỗng, số âm hoặc số vượt phạm vi giữa policy và phần đọc dữ liệu.

### Q: Hai tham số đều có pipe async, pipe nào hoàn tất trước?
> type: follow-up | difficulty: senior | priority: P1 | skills: nestjs | project: -

**Ngắn:** Tôi dựa vào thứ tự pipe của mỗi tham số. Với hai tham số khác nhau, chúng có thể xử lý xen kẽ. Tôi sẽ đợi handler nhận đủ đối số trước khi đặt logic phụ thuộc cả hai.

**Sâu:** Nest 11.1.11 khởi động các tác vụ resolve tham số rồi chờ bằng `Promise.all`. Trong mỗi tác vụ, giá trị đi qua các pipe theo thứ tự. **Bẫy follow-up.** Khi một promise reject, `Promise.all` reject nhưng không tự hủy promise đang chạy cho tham số còn lại. [Nest 11.1.11, RouterExecutionContext](https://github.com/nestjs/nest/blob/v11.1.11/packages/core/router/router-execution-context.ts#L356-L387)

### Q: Vì sao filter global không nhận lỗi mà filter của method đã ghi?
> type: practical | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Nest chọn một filter khớp gần route nhất. Filter trên method đã xử lý thì filter global không được gọi cho cùng lỗi. Tôi sẽ xem decorator `@Catch` và nơi gắn filter trước.

**Sâu:** `@Catch()` khớp mọi exception tới nơi được gắn. Nếu filter cục bộ chỉ cần xử lý một lỗi đã biết, thu hẹp về class lỗi đó. **Bẫy follow-up.** Khi filter đã được chọn nhưng chỉ log rồi kết thúc, Nest không tự thử filter tiếp để gửi response.

### Q: Đo thế nào để thống kê cả request bị guard từ chối?
> type: production | difficulty: middle | priority: P1 | skills: nestjs | project: -

**Ngắn:** Tôi đo ở tầng HTTP vào trước guard. Với Express, có thể gắn listener `finish` từ middleware để đọc status khi response được hoàn tất bên server. Để đếm riêng lượt bị guard chặn, tôi ghi nhận quyết định tại guard vì 401 hoặc 403 có thể đến từ tầng khác.

**Sâu:** `finish` cho biết dữ liệu cuối đã được chuyển cho hệ điều hành để gửi. Nếu cần thống kê lượt kết nối đóng sớm, theo dõi thêm `close` và phân biệt lượt đã finish. **Bẫy follow-up.** Một request có thể phát cả hai event, nên ghi một kết quả duy nhất theo quy tắc đã chọn. [Node.js, HTTP ServerResponse](https://nodejs.org/docs/latest-v22.x/api/http.html#class-httpserverresponse)

### Q: Interceptor có nên tự subscribe vào next.handle để ghi audit không?
> type: production | difficulty: middle | priority: P1 | skills: nestjs | project: -

**Ngắn:** Tôi gắn thao tác audit vào stream rồi trả stream cho Nest. Nếu tôi tự subscribe và Nest cũng subscribe để lấy kết quả, phần phía trong có thể chạy hai lần, kể cả thao tác ghi trong handler.

**Sâu:** Với một side effect đồng bộ, `tap` biểu diễn rõ phần quan sát. Nếu phải đợi ghi audit async, kết hợp tác vụ đó vào stream bằng operator phù hợp và định nghĩa cách xử lý khi audit lỗi. **Bẫy follow-up.** `tap(async () => ...)` bỏ qua Promise trả về từ callback, nên Nest không đợi audit xong.

### Q: Phần chuẩn hóa JSON còn chạy khi handler nhận đối tượng response gốc không?
> type: practical | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Tôi xem handler có tự gửi body không. Nếu đã gọi `res.json()`, mapper vẫn có thể chạy trên giá trị return, nhưng body đã đi theo đường gửi trực tiếp. Nếu chỉ cần đặt header, tôi dùng passthrough rồi return dữ liệu cho Nest.

**Sâu:** `@Res()` chuyển quyền gửi response chuẩn sang cho handler. `@Res({ passthrough: true })` giữ quyền gửi dữ liệu ở Nest. **Bẫy follow-up.** Bật passthrough mà vẫn tự gọi `res.send()` có thể dẫn tới hai nơi cùng cố gửi response.

## cases

### Case: Request preview treo khi thiếu header tùy chọn
> group: reliability | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Middleware đặt header phản hồi nếu client gửi `x-demo-label`. Route preview vẫn phải trả kết quả trong cả hai trường hợp.

#### Symptom
Gửi kèm header thì nhận 200. Bỏ header thì client chờ hết thời hạn tự đặt và handler không ghi log.

#### Root Cause
`next()` nằm trong nhánh có header. Nhánh còn lại thoát khỏi middleware mà chưa chuyển request cho route và chưa gửi response.

#### Reproduction
Thay callback `app.use(...)` của ví dụ 1 bằng từng đoạn dưới, giữ bootstrap và route. Gọi `curl --max-time 2 -i "http://127.0.0.1:3000/probe/7?preview=yes"` trước, rồi chạy lại với `-H "x-demo-label: sample"`. Ở PowerShell có alias `curl`, có thể gọi `curl.exe`.

#### Debugging
Đặt breakpoint ở đầu callback và trong guard. Request thiếu header đi vào callback nhưng không tới guard. Theo dõi thêm sự kiện `finish` để xác nhận server chưa ghi xong response.

#### Tools
curl, debugger và log ở đầu guard.

#### Solution
Gọi `next()` sau khối thêm header để cả hai đường cùng chuyển tiếp.

#### Code Before
```ts
app.use((req: Request, res: Response, next: NextFunction) => {
  const label = req.get("x-demo-label");
  if (label) {
    res.setHeader("x-demo-label", label);
    next();
  }
});
```

Có header thì trả 200 và header được đặt. Thiếu header thì lệnh curl báo timeout.

#### Code After
```ts
app.use((req: Request, res: Response, next: NextFunction) => {
  const label = req.get("x-demo-label");
  if (label) {
    res.setHeader("x-demo-label", label);
  }
  next();
});
```

Cả hai request trả 200. Chỉ request có `x-demo-label` nhận header tương ứng.

#### Trade-off
Gọi `next()` ở cuối làm rõ nhánh xử lý header là tùy chọn. Nếu thêm một nhánh chủ động gửi response, nhánh đó cần kết thúc callback trước khi tới `next()`.

#### Prevention
Kiểm tra cả request có và thiếu header. Khẳng định hai lượt đều tới handler và response chỉ có header trong trường hợp tương ứng.

#### Interview Answer
Tôi sẽ so đường có header với đường thiếu header. Nếu request đã vào middleware mà guard chưa chạy, tôi tìm xem nhánh đó gọi next hay gửi response ở đâu. Ở đây chỉ cần dời next ra sau phép kiểm header.

### Case: Route xem mục thử nghiệm từ chối ID hợp lệ do guard so sai kiểu
> group: reliability | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Route chỉ bật bản preview khi giá trị `id` đã được Express giải mã là chuỗi `"7"`. Sau guard, handler dùng ID dạng số.

#### Symptom
`/probe/7` trả 403 dù đây là mã đã bật preview. Đổi phần khai kiểu của tham số handler vẫn không sửa được.

#### Root Cause
Guard thực hiện so sánh strict với số `7` trên giá trị URL dạng chuỗi. Pipe của handler chưa chạy.

#### Reproduction
Trong ví dụ 1, thay class `PreviewGuard` bằng từng bản. Gọi `GET /probe/7`, `GET /probe/%37` và `GET /probe/8` trên app cục bộ. So status và xác nhận handler chỉ ghi log `handler number` ở đường thành công.

#### Debugging
Đặt breakpoint ở `canActivate`. Kiểm `typeof id` và giá trị nhận được. Đặt thêm breakpoint ở handler để xác nhận bản trước sửa chưa qua được guard.

#### Tools
Debugger, curl và log kiểu dữ liệu trong handler.

#### Solution
So `req.params.id` với chuỗi `"7"` theo đúng hợp đồng của preview. Giữ `ParseIntPipe` để handler tiếp tục nhận số.

#### Code Before
```ts
@Injectable()
class PreviewGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const id: unknown = ctx.switchToHttp().getRequest<Request>().params.id;
    return id === 7;
  }
}
```

Cả ba lượt trả 403.

#### Code After
```ts
@Injectable()
class PreviewGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const id: unknown = ctx.switchToHttp().getRequest<Request>().params.id;
    return id === "7";
  }
}
```

`/probe/7` và `/probe/%37` trả 200 với `{"data":{"id":7}}`. `/probe/8` vẫn trả 403.

#### Trade-off
So chuỗi trên `req.params.id` chấp nhận cả `/probe/7` và `/probe/%37`, vì Express giải mã tham số. `/probe/07` vẫn bị từ chối. Nếu sản phẩm xem `7` và `07` là cùng một ID, policy cần dùng bộ parse có hợp đồng rõ thay cho so sánh chuỗi. [Express 5, req.params](https://expressjs.com/en/5x/api/request/#req.params)

#### Prevention
Kiểm trên HTTP thật với hai ID. Thử thêm dạng `07` nếu hợp đồng định nghĩa ID canonical. Test gọi thẳng method bằng số sẽ bỏ qua lỗi trong guard.

#### Interview Answer
Tôi sẽ nhìn giá trị ngay ở guard. Express cung cấp giá trị tham số đã giải mã ở dạng chuỗi. Pipe chuyển nó thành số khi chuẩn bị đối số cho handler. Ở route này quy tắc xét chuỗi đã giải mã, nên tôi so với chuỗi rồi kiểm lại cả mã được bật và mã bị từ chối.

### Case: Body mất trường data sau khi handler thêm header tải về
> group: reliability | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một route đọc cấu hình dùng interceptor chuẩn hóa thành `{ data: ... }`. Handler thêm header riêng bằng đối tượng response của Express.

#### Symptom
Header mới xuất hiện và status vẫn 200, nhưng client đọc `body.data` thấy thiếu. Log của interceptor cho thấy mapper đã chạy.

#### Root Cause
Handler dùng `@Res()` và gọi `res.json()` trực tiếp. Body được gửi trước khi interceptor map giá trị trả về của handler.

#### Reproduction
Thêm `Res` vào import từ `@nestjs/common` trong ví dụ 1. Thay `ProbeController` bằng từng bản rồi gọi `GET /probe/7?preview=yes`. Giữ giá trị của header và interceptor.

#### Debugging
So body qua curl với giá trị trên đường return. Đặt breakpoint ở `res.json` và `map` để xác nhận nơi gửi response thực tế.

#### Tools
curl với `-i`, debugger và log trong mapper.

#### Solution
Dùng passthrough để đặt header. Trả object từ handler để Nest áp dụng kết quả map trước khi ghi.

#### Code Before
```ts
@Controller("probe")
class ProbeController {
  @Get(":id")
  @UseGuards(PreviewGuard)
  @UseInterceptors(Envelope)
  read(@Param("id", ParseIntPipe) id: number, @Res() res: Response) {
    res.setHeader("content-disposition", 'attachment; filename="item.json"');
    res.json({ id });
  }
}
```

Body là `{"id":7}` và header tải về có mặt.

#### Code After
```ts
@Controller("probe")
class ProbeController {
  @Get(":id")
  @UseGuards(PreviewGuard)
  @UseInterceptors(Envelope)
  read(@Param("id", ParseIntPipe) id: number, @Res({ passthrough: true }) res: Response) {
    res.setHeader("content-disposition", 'attachment; filename="item.json"');
    return { id };
  }
}
```

Body là `{"data":{"id":7}}` với cùng header tải về.

#### Trade-off
Passthrough giữ phần gửi body trong Nest và vẫn gắn handler với kiểu response của adapter. Với header cố định như fixture này, `@Header` cũng diễn tả được yêu cầu và bỏ dependency vào Express khỏi chữ ký method.

#### Prevention
Kiểm body, status và header qua HTTP. Unit test chỉ gọi mapper không quan sát được ai đã ghi response trước.

#### Interview Answer
Tôi sẽ đặt breakpoint ở chỗ gửi body. Dù mapper chạy, Express đã gửi JSON từ handler rồi. Tôi để handler đặt header qua passthrough và return object, rồi kiểm body thực nhận có lại trường data.

### Case: Filter của route nhận cả lỗi ngoài hợp đồng tùy chỉnh
> group: reliability | tech: nestjs | priority: P1 | project: -

#### Scenario
Case minh họa: Một nhóm route quy định trả 410 cho mục đã ngừng phục vụ. Nhóm này dùng chung filter dành cho lỗi `ItemGone`.

#### Symptom
`/items/retired` trả 410 như yêu cầu. Khi dependency của `/items/sensor` lỗi, route này cũng trả 410.

#### Root Cause
`@Catch()` không có danh sách kiểu nên filter khớp cả lỗi `Error` thông thường. Kiểu tham số `ItemGone` ở TypeScript không giới hạn lựa chọn filter. Filter đã được chọn sẽ gửi 410.

#### Reproduction
Dùng app của ví dụ 3. Trong `ItemsController`, thêm method `@Get("sensor") @UseFilters(ItemGoneFilter) sensor() { throw new Error("dependency failed"); }`. Giữ nguyên cả hai method, thay `ItemGoneFilter` bằng từng bản dưới đây rồi gọi `GET /items/retired` và `GET /items/sensor`. Lỗi không khớp filter sẽ tới lớp xử lý mặc định của Nest.

#### Debugging
Log `error.constructor.name` ngay khi vào filter. Nếu `Error` thường vẫn vào đó, kiểm danh sách kiểu truyền cho `@Catch` và metadata `@UseFilters` trên method.

#### Tools
curl để kiểm status và breakpoint ở `catch` của filter.

#### Solution
Khai rõ `@Catch(ItemGone)`. Lỗi khớp vẫn được xử lý ở route. Lỗi khác có thể tới filter ở phạm vi rộng hơn hoặc lớp xử lý mặc định.

#### Code Before
```ts
@Injectable()
@Catch()
class ItemGoneFilter implements ExceptionFilter<ItemGone> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(_error: ItemGone, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    this.adapterHost.httpAdapter.reply(response, { code: "ITEM_GONE" }, 410);
  }
}
```

Cả hai URL đều trả 410.

#### Code After
```ts
@Injectable()
@Catch(ItemGone)
class ItemGoneFilter implements ExceptionFilter<ItemGone> {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(_error: ItemGone, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    this.adapterHost.httpAdapter.reply(response, { code: "ITEM_GONE" }, 410);
  }
}
```

Route `retired` vẫn trả 410. Route `sensor` trả 500.

#### Trade-off
Filter hẹp bảo toàn xử lý chung cho lỗi khác. Các nơi tạo lỗi cần dùng cùng class nghiệp vụ, và filter nên có test cho mỗi loại được khai báo.

#### Prevention
Thử một lỗi khớp và một lỗi không khớp trên cùng cách gắn filter. Kiểm nguyên status của lỗi sau khi thêm filter cục bộ.

#### Interview Answer
Nếu lỗi từ dependency ra 410, tôi sẽ kiểm filter gần route đã bắt loại exception nào. Ở đây decorator bắt tất cả. Tôi khai đúng ItemGone để giữ hợp đồng 410 cho mục đã ngừng phục vụ, rồi thử lại lỗi dependency để xác nhận 500.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| NestJS | Technical Skills + Experience | Smart Hub, PIM | Xây NestJS API cho tìm sản phẩm bằng ảnh ở Smart Hub và mở rộng NestJS ETL services ở PIM. | Có minh chứng dự án | Dùng phần việc đã làm để nêu bối cảnh API hoặc service. Kiến thức bổ trợ phỏng vấn gồm thứ tự xử lý request, giới hạn của interceptor và phạm vi áp dụng filter. |

## english

### EN: What runs before a guard in a NestJS request?

**VI:** Thành phần nào chạy trước guard trong một request NestJS?

**Answer:** Middleware runs first. If it calls next, Nest can continue to the guard for the route.

**Answer VI:** Middleware chạy trước. Nếu nó gọi next, Nest có thể tiếp tục tới guard của route.

**Vocabulary:** middleware /ˈmɪdəlˌwɛr/ lớp xử lý trung gian; continue /kənˈtɪnju/ tiếp tục

**Grammar:** `If it calls next` nêu điều kiện để xử lý tiếp.

### EN: Why does a guard see a string for the route ID?

**VI:** Vì sao guard thấy ID của route ở dạng chuỗi?

**Answer:** The guard reads the value from the URL before the pipe runs. The pipe can turn that string into a number for the handler.

**Answer VI:** Guard đọc giá trị từ URL trước khi pipe chạy. Pipe có thể chuyển chuỗi đó thành số cho handler.

**Vocabulary:** string /strɪŋ/ chuỗi; handler /ˈhændlɚ/ hàm xử lý

**Grammar:** `Turn A into B` diễn tả việc chuyển A thành B.

### EN: What happens if an interceptor returns a cached value?

**VI:** Nếu interceptor trả giá trị từ cache thì chuyện gì xảy ra?

**Answer:** The interceptor can return the value without calling next.handle. In that case, the pipes and the handler do not run.

**Answer VI:** Interceptor có thể trả giá trị mà không gọi next.handle. Khi đó pipes và handler không chạy.

**Vocabulary:** cached /kæʃt/ đã lưu trong bộ nhớ đệm; return /rɪˈtɝn/ trả về

**Grammar:** Sau `without`, động từ dùng dạng `-ing`, như `without calling`.

### EN: Which interceptor sees the handler result first?

**VI:** Interceptor nào thấy kết quả của handler trước?

**Answer:** The innermost interceptor sees it first. The result then goes to the interceptors outside it.

**Answer VI:** Interceptor trong cùng thấy kết quả trước. Sau đó kết quả đi tới các lớp interceptor bao ngoài.

**Vocabulary:** innermost /ˈɪnɚˌmoʊst/ trong cùng; result /rɪˈzʌlt/ kết quả

**Grammar:** `Then` chỉ bước tiếp theo trong thứ tự xử lý.

### EN: When does Nest use a route-level exception filter?

**VI:** Khi nào Nest dùng exception filter gắn trên route?

**Answer:** Nest checks the filters on the route first. When one of them matches the error, that filter handles it.

**Answer VI:** Nest kiểm filter trên route trước. Khi một filter khớp với lỗi, filter đó xử lý lỗi.

**Vocabulary:** match /mætʃ/ khớp; error /ˈɛrɚ/ lỗi

**Grammar:** `One of them` chỉ một thành viên trong nhóm filter.

### EN: How would you track requests that a guard blocks?

**VI:** Bạn theo dõi những request bị guard chặn thế nào?

**Answer:** I would record the decision in the guard. Middleware can log the final HTTP status when the server finishes the response.

**Answer VI:** Tôi sẽ ghi nhận quyết định tại guard. Middleware có thể ghi mã HTTP cuối khi server hoàn tất response.

**Vocabulary:** track /træk/ theo dõi; status /ˈsteɪtəs/ trạng thái

**Grammar:** `I would + động từ nguyên mẫu` diễn tả cách làm trong tình huống giả định.

## quick-review

### Key concepts

- Middleware xử lý ở tầng HTTP. Guard quyết định quyền đi vào route đã chọn. Pipe chuẩn bị đối số. Interceptor bọc xử lý, còn filter chọn cách phản hồi khi có exception phù hợp.
- Một exception có thể được interceptor chuyển thành giá trị. Nếu vẫn còn là lỗi và thoát ra đến exception layer, Nest chọn filter theo phạm vi và kiểu.

### Mechanisms

- Đường thành công đi qua middleware → guards → interceptors vào → pipes → handler → interceptors ra → response.
- Guard và interceptor đi vào theo global → controller → route. Giá trị đi ra theo chiều ngược lại. Filter được xét từ route tới global cho tới filter khớp đầu tiên.
- Guard đọc dữ liệu từ request. Pipe chuyển đổi giá trị được trích ra thành đối số cho handler. Hai pipe ở hai tham số khác nhau có thể hoàn tất khác thứ tự bắt đầu.

### Common mistakes

- Dùng log interceptor để đếm cả lượt bị guard chặn.
- Gửi response trực tiếp rồi chờ mapper sửa body.
- Dùng `@Catch()` cho filter chỉ biết xử lý một lỗi nghiệp vụ.

### Production solutions

- Tạo ba request làm mốc khi debug: thành công, bị guard chặn, và qua guard nhưng pipe báo lỗi. So bước cuối chạy được với status thực tế.
- Với HTTP metrics, đo từ middleware đến lúc response hoàn tất. Với việc đo phần thực thi của route, dùng những callback stream tương ứng với giá trị, lỗi và kết thúc.

### Interview keywords

- `ExecutionContext`, `CallHandler`, `ArgumentMetadata`, `ArgumentsHost`, `APP_INTERCEPTOR`, `@Catch`, `@Res({ passthrough: true })`.

### Câu hỏi đào sâu

- Nếu interceptor route chuyển exception thành `of(fallback)`, interceptor global thấy gì? Filter còn cơ hội xử lý không?
- Nếu pipe nào đó đã báo lỗi, việc bất đồng bộ trong pipe của đối số khác còn chạy tiếp không? Đặt side effect ở tầng nào để handler chỉ ghi dữ liệu sau khi mọi đối số hợp lệ?
