Khi một controller cần service, NestJS tìm instance ở đâu và dùng lại nó trong bao lâu? Bài này theo dấu module, token và scope để giải thích lỗi DI từ lúc khởi động đến lúc phục vụ request. Bạn có thể nối câu trả lời với phần API NestJS ở Smart Hub và phần mở rộng dịch vụ ETL ở PIM ghi trong CV.

## objectives

- Vẽ được ranh giới `imports`, `controllers`, `providers`, `exports` của hai feature module.
- Tra đúng token ở một tham số constructor và xác định module nào có quyền cung cấp token đó.
- Chọn được `useClass`, `useValue`, `useFactory` hoặc `useExisting` cho một thiết kế cụ thể.
- Dự đoán được instance nào dùng chung, instance nào tách theo request và scope nào lan sang bên phụ thuộc.
- Phân biệt được vòng import file, vòng import module Nest và vòng DI của provider.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| module | /ˈmɑdʒul/ | mô-đun | Định nghĩa ranh giới controller, provider và API DI được export |
| controller | /kənˈtroʊlɚ/ | bộ điều khiển | Chứa các method mà Nest ánh xạ tới route |
| provider | /prəˈvaɪdɚ/ | thành phần cung cấp | Binding mô tả cách Nest lấy giá trị cho một token |
| dependency | /dɪˈpɛndənsi/ | thành phần phụ thuộc | Giá trị hoặc dịch vụ mà một consumer cần để hoạt động |
| injection | /ɪnˈdʒɛkʃən/ | cấp dependency | Đưa dependency đã được phân giải vào consumer |
| container | /kənˈteɪnɚ/ | bộ quản lý DI | Nơi Nest giữ đồ thị module và thông tin để phân giải provider |
| injection token | /ɪnˈdʒɛkʃən ˈtoʊkən/ | khóa DI | Danh tính runtime của dependency, ví dụ class, symbol hoặc string |
| singleton | /ˈsɪŋɡəltən/ | instance dùng chung | Scope mặc định, tái sử dụng instance của đăng ký provider trong container |
| request scope | /rɪˈkwɛst skoʊp/ | phạm vi request | Tái sử dụng instance theo context ID của request |
| transient | /ˈtrænziənt/ | riêng theo consumer | Với cây tĩnh, mỗi consumer inject nhận một instance riêng |
| alias | /ˈeɪliəs/ | bí danh | Token phụ trỏ đến provider đã đăng ký qua token khác |
| circular dependency | /ˈsɝkjəlɚ dɪˈpɛndənsi/ | phụ thuộc vòng | Đường phụ thuộc quay lại chính module hoặc provider đã đi qua |

## fundamentals

### WHAT: Module định nghĩa ranh giới mà container nhìn thấy

`@Module()` khai báo `controllers` của feature, `providers` do module sở hữu, các module trong `imports` và những token hoặc module được công bố qua `exports`. Một controller dùng decorator như `@Controller('labels')` và `@Get(':code')` để gắn method vào HTTP. Controller nhận input của transport, gọi use case và trả kết quả. Provider có thể là service, repository, giá trị cấu hình hoặc adapter được tạo từ factory. [NestJS, Modules](https://docs.nestjs.com/modules), [NestJS, Controllers](https://docs.nestjs.com/controllers)

### WHY: Tách nơi sử dụng khỏi nơi tạo giúp thay dependency đúng chỗ

Nếu `LabelService` tự `new` một client, mỗi lần thay client hoặc dựng test phải đi qua code của service. Với constructor injection, service khai báo dependency và module quyết định implementation. Viết `providers: [LabelService]` là dạng ngắn của `{ provide: LabelService, useClass: LabelService }`. Để chọn adapter qua interface TypeScript, thiết kế một token runtime và dùng `@Inject(TOKEN)`. Interface bị xóa khi biên dịch. [NestJS, Custom providers](https://docs.nestjs.com/fundamentals/custom-providers)

### HOW: Tìm token trong ngữ cảnh module của consumer

Hỏi ba việc theo thứ tự. Tham số constructor yêu cầu token nào? Module nào chứa consumer? Module đó tự cung cấp token hay import module xuất token ra? Một lệnh `import` TypeScript chỉ giúp tham chiếu tên trong file. Đăng ký và độ hiển thị của provider do các khai báo Nest quyết định. `@Injectable()` giúp Nest đọc metadata của class được trang trí theo toolchain phù hợp. Module hoặc custom provider vẫn phải đưa class vào container. [NestJS, Providers](https://docs.nestjs.com/providers)

### Khi nào dùng, khi nào không

- Giữ controller mỏng khi cùng nghiệp vụ còn được gọi từ job hoặc transport khác. Đặt logic dùng chung trong provider và giữ quy ước HTTP ở lớp HTTP.
- Dùng `DEFAULT` cho logic dùng chung hoặc client được thiết kế để chia sẻ. Chọn `REQUEST` khi cần dữ liệu hoặc trạng thái sống đúng một request. Chọn `TRANSIENT` khi mỗi consumer cần instance riêng, chẳng hạn logger có nhãn theo consumer.
- Dùng dynamic module khi bên import cần chọn cấu hình lúc đăng ký. Method như `register()` trả metadata `DynamicModule` gồm `module` và các `providers`/`exports` tương ứng. `register` và `forRoot` là quy ước đặt tên API của thư viện. [NestJS, Dynamic modules](https://docs.nestjs.com/fundamentals/dynamic-modules)

### Hiểu lầm thường gặp

- Hai module cùng khai báo một class trong `providers` có hai đăng ký. Muốn cùng dùng instance mặc định, một module sở hữu và export token, các module còn lại import nó.
- `@Global()` làm các provider đã export của module hiện diện ở các module khác sau khi module được đăng ký. API module công khai rõ ràng vẫn dễ lần đồ thị hơn khi chỉ có vài consumer.
- Constructor của controller được dựng khi container phân giải dependency. Thứ tự gọi guard, pipe và handler của từng request xem bài 4.4.

## internals

Giả sử `LabelsController → LabelService → LABEL_SOURCE`. `LabelSourceModule` sở hữu token `LABEL_SOURCE` và export nó. `LabelsModule` sở hữu controller và service, đồng thời import module nguồn.

| Bước | NestJS làm gì | Quan sát khi debug |
|---|---|---|
| 1. Quét module | Bắt đầu từ root, đọc khai báo module và các quan hệ import | Tìm một cạnh import được khai báo trong `@Module()` |
| 2. Ghi đăng ký | Lưu binding theo token trong từng module và danh sách export của nó | Cùng tên biến có thể đại diện hai `Symbol()` khác nhau |
| 3. Đọc dependency | Ghép token từ metadata constructor với override `@Inject()` hoặc đọc mảng `inject` của factory | Index trong lỗi DI trỏ tới tham số constructor hoặc vị trí trong danh sách dependency của factory |
| 4. Tìm binding | Tìm trong module sở hữu consumer và theo các nhánh import có công bố token | Module nguồn có provider nhưng thiếu export vẫn khiến lớp ở module tiêu thụ không phân giải được |
| 5. Lấy instance | Tạo hoặc dùng lại giá trị theo scope và context, chờ factory bất đồng bộ khi cần | Hai đường inject cùng token có thể nhận cùng hoặc khác instance tùy binding và context |

Với `Controller → CatalogService → RequestContext`, scope `REQUEST` của `RequestContext` lan lên `CatalogService` và controller, vì cả hai cần dependency của đúng request. Nếu `CatalogService` còn inject `CatalogRepository` mặc định và repository không phụ thuộc cây request, repository vẫn dùng chung. Một transient được inject vào singleton tạo instance riêng cho consumer singleton đó, và singleton tiếp tục dùng instance đã nhận qua các lần gọi method. `REQUEST` của `@nestjs/core` là token đại diện request HTTP trong cây DI tương ứng. `ModuleRef.get()` dùng cho provider scope mặc định có cây phụ thuộc tĩnh. Với request scope hoặc transient, dùng `resolve()`. Những lần resolve cần chia sẻ cùng cây phải dùng chung context ID. [NestJS, Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes), [NestJS, Module reference](https://docs.nestjs.com/fundamentals/module-ref)

Khi A và B inject lẫn nhau, ưu tiên tìm dependency dùng chung hoặc một use case trung gian để bỏ cạnh ngược. Với vòng giữa hai class provider thực sự cần giữ tạm, Nest hỗ trợ `@Inject(forwardRef(() => B))` và khai báo tương ứng ở đầu kia. Với vòng giữa hai module, dùng `forwardRef(() => OtherModule)` ở `imports` hai bên. `forwardRef` hoãn tra tham chiếu, và thứ tự dựng constructor trong vòng là bất định. Khai báo `class B` chưa khởi tạo vẫn có thể gây lỗi nếu compiler phát sinh metadata đọc trực tiếp class đó trước khi callback `forwardRef` được gọi. Vòng import file qua barrel `index.ts` cần xem riêng theo bài 1.1. [NestJS, Circular dependency](https://github.com/nestjs/docs.nestjs.com/blob/master/content/fundamentals/circular-dependency.md)

### Mô hình đơn giản hóa và implementation thực tế

Vẽ mỗi module như một hộp có cổng `exports`, rồi ghi token và scope lên mũi tên. Đây là mô hình đọc code. Trong NestJS, scanner, injector và các wrapper instance quản lý các quan hệ và context ID. TypeScript cần phát decorator metadata nếu muốn suy ra token class từ kiểu constructor. Ví dụ Nest bên dưới giả định dự án NestJS 11 dùng legacy decorators với `experimentalDecorators` và `emitDecoratorMetadata`, cùng `reflect-metadata` và `@nestjs/testing` cùng major với `@nestjs/core` khi có dùng test. [NestJS, Custom providers](https://docs.nestjs.com/fundamentals/custom-providers), [NestJS, Testing](https://docs.nestjs.com/fundamentals/testing)

## workflow

```graph
title: Lần token từ controller đến module sở hữu
row: ctrl[LabelsController]
row: svc[LabelService] | feature[LabelsModule]
row: src[LABEL_SOURCE] | sourceModule[LabelSourceModule]
ctrl -> svc: inject class token
svc -> src: inject symbol token
feature -> sourceModule: imports
sourceModule -> src: provides và exports
```

Đọc bên trái để biết ai yêu cầu dependency. Đọc bên phải để kiểm tra container có con đường hợp lệ tới binding hay không. Nếu log báo lỗi ở index `0` của `LabelService`, kiểm đúng token `LABEL_SOURCE` rồi mở `LabelSourceModule` xem cả `providers` lẫn `exports`. Sau khi token đã phân giải, mới theo scope để biết tại sao hai caller nhận chung hoặc khác instance.

## code

### Ví dụ 1: Controller gọi service qua cổng của một module khác

Chạy block trong một dự án Nest với `@nestjs/testing`. Controller có route thật, nhưng fixture gọi method sau khi dựng module để kiểm tra riêng đồ thị DI.

```ts
import 'reflect-metadata';
import { Controller, Get, Inject, Injectable, Module, Param } from '@nestjs/common';
import { Test } from '@nestjs/testing';

const LABEL_SOURCE = Symbol('LABEL_SOURCE');
interface LabelSource { read(code: string): string; }

@Module({
  providers: [{ provide: LABEL_SOURCE, useValue: { read: (code: string) => `Item ${code}` } }],
  exports: [LABEL_SOURCE],
})
class LabelSourceModule {}

@Injectable()
class LabelService {
  constructor(@Inject(LABEL_SOURCE) private readonly source: LabelSource) {}
  read(code: string) { return this.source.read(code); }
}

@Controller('labels')
class LabelsController {
  constructor(private readonly labels: LabelService) {}

  @Get(':code')
  getLabel(@Param('code') code: string) { return this.labels.read(code); }
}

@Module({ imports: [LabelSourceModule], controllers: [LabelsController], providers: [LabelService] })
class LabelsModule {}

async function main() {
  const app = await Test.createTestingModule({ imports: [LabelsModule] }).compile();
  console.log(app.get(LabelsController).getLabel('A7'));
  await app.close();
}
void main();
```

Kết quả là `Item A7`. Container tìm `LabelService` trong `LabelsModule`, rồi lần tới symbol được `LabelSourceModule` công bố. `@Inject()` chọn symbol runtime cho tham số mang kiểu interface.

**Lỗi thường gặp** Gọi thẳng method trong test rồi coi như đã kiểm tra mapping URL và pipe. Cần một HTTP test cho phần đó.

**Ứng dụng production** Giữ adapter tìm dữ liệu trong module sở hữu và export token cần dùng để feature có thể đổi nguồn dữ liệu qua cấu hình hoặc test override.

### Ví dụ 2: Chọn adapter khi dựng service, giữ nguyên code nghiệp vụ

Đây là mô hình JS thuần của một lần resolve factory. Một token nhận cấu hình và factory chọn cách tạo nhãn từ cấu hình đó.

```js run
const OPTIONS = Symbol('OPTIONS');
const FORMATTER = Symbol('FORMATTER');
const instances = new Map([[OPTIONS, { prefix: 'SKU' }]]);
const factory = {
  provide: FORMATTER,
  inject: [OPTIONS],
  useFactory: (options) => ({ format: code => `${options.prefix}:${code}` }),
};

const args = factory.inject.map(token => instances.get(token));
instances.set(factory.provide, factory.useFactory(...args));
class LabelService {
  constructor(formatter) { this.formatter = formatter; }
  label(code) { return this.formatter.format(code); }
}
console.log(new LabelService(instances.get(FORMATTER)).label('42'));
```
```output
SKU:42
```

`inject` chọn dependency theo vị trí và `useFactory` nhận đúng cấu hình đó. Sau khi dựng formatter, service chỉ gọi hợp đồng `format`. Nest thực tế còn kiểm tra độ hiển thị token, scope và trạng thái khởi tạo factory.

**Lỗi thường gặp** Đảo thứ tự `inject: [A, B]` trong khi `useFactory` vẫn nhận `(b, a)`. Kiểu của tham số factory không sửa thứ tự truyền.

**Ứng dụng production** Dùng factory cho client phụ thuộc cấu hình hoặc công việc khởi tạo bất đồng bộ. Provider tiêu thụ đợi factory resolve trước khi được dựng, nên lỗi kết nối lúc khởi động phải được xử lý theo chính sách của ứng dụng. [NestJS, Asynchronous providers](https://docs.nestjs.com/fundamentals/async-providers)

### Ví dụ 3: Controller dùng chung repository giữa hai context

Chạy fixture trong dự án Nest. Tạo hai context DI để quan sát request-scope bubbling mà không cần gửi HTTP.

```ts
import 'reflect-metadata';
import { Controller, Injectable, Scope } from '@nestjs/common';
import { ContextIdFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';

@Injectable({ scope: Scope.REQUEST })
class RequestMarker {}

@Injectable()
class CatalogRepository {}

@Injectable()
class CatalogService {
  constructor(readonly marker: RequestMarker, readonly repository: CatalogRepository) {}
}

@Controller('catalog')
class CatalogController {
  constructor(readonly service: CatalogService) {}
}

async function main() {
  const app = await Test.createTestingModule({
    controllers: [CatalogController], providers: [CatalogService, RequestMarker, CatalogRepository],
  }).compile();
  const a = ContextIdFactory.create();
  const b = ContextIdFactory.create();
  const first = await app.resolve(CatalogController, a);
  const again = await app.resolve(CatalogController, a);
  const second = await app.resolve(CatalogController, b);
  console.log(first === again, first.service === second.service);
  console.log(first.service.repository === second.service.repository);
  await app.close();
}
void main();
```

Kết quả lần lượt là `true false` và `true`. `RequestMarker` thuộc context. Service và controller phụ thuộc vào nó nên tách theo context. Repository tĩnh vẫn dùng cùng một instance.

**Lỗi thường gặp** Chỉ nhìn decorator `@Injectable()` trên service để kết luận nó là singleton. Cần lần cả đường phụ thuộc đi ra từ service.

**Ứng dụng production** So danh tính theo hai context trong test nếu muốn giữ client đắt tiền ở scope mặc định và dữ liệu từng request ở cây riêng.

## comparison

| Đăng ký | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `useClass` | Container dựng implementation và inject constructor | Đăng ký thêm token bằng `useClass` có thể tạo thêm instance | Chọn adapter class cho một cổng DI |
| `useValue` | Cấp đúng object hoặc giá trị đã có | Object mutable có thể bị sửa chung | Cấu hình cố định, test double hoặc instance dựng bên ngoài |
| `useFactory` | Dựng giá trị từ dependency khác, hỗ trợ async | Phải khớp thứ tự `inject`, lỗi factory có thể chặn khởi tạo | Tạo client từ config hoặc chọn implementation theo cấu hình |
| `useExisting` | Hai token có thể lấy cùng instance singleton | Token đích phải phân giải được trong module chứa alias | Đổi tên API DI hoặc công bố hai cổng trỏ cùng một service |

| Scope | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `DEFAULT` | Tái sử dụng instance của cùng đăng ký | Field mutable sống qua các request | Service stateless, adapter hoặc client dùng chung |
| `REQUEST` | Cô lập theo context của request | Khởi tạo cây phụ thuộc theo request, lan tới consumer | Provider phải giữ dữ liệu của một request trong cây DI |
| `TRANSIENT` | Mỗi consumer inject có instance riêng | Nhiều instance hơn, singleton giữ instance đã cấp cho nó | Logger giữ nhãn riêng cho từng consumer |

## questions

### Q: Module trong NestJS là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Module là ranh giới để Nest nhóm controller và provider. Nó khai báo mình dùng module nào qua `imports` và công bố token nào cho module khác qua `exports`.

**Sâu:** Một module là class có metadata `@Module()`. Các provider mặc định có độ hiển thị trong module sở hữu. Có thể xuất token hoặc tái xuất module đã import. **Bẫy follow-up.** Hai module cùng xuất hiện trong `AppModule.imports` chưa có nghĩa là chúng nhìn thấy provider của nhau.

### Q: Controller trong NestJS dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Controller nhận request theo route, lấy input và gọi nghiệp vụ. Tôi để logic có thể dùng lại ở service để một job hoặc transport khác cũng gọi được.

**Sâu:** `@Controller` khai báo prefix. Method decorator như `@Get` gắn HTTP method và path. Các decorator tham số chọn input cho method. **Bẫy follow-up.** Gọi controller trực tiếp trong unit test kiểm tra code bên trong method, còn HTTP route và các tầng bọc method cần test qua application.

### Q: Provider trong NestJS là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Provider cho Nest biết lấy giá trị cho một token bằng cách nào. Có thể cấp một class, một object có sẵn, kết quả từ factory hoặc một alias tới token khác.

**Sâu:** `providers: [ReportService]` đăng ký class vừa là token vừa là implementation. Một adapter có thể bind dưới symbol để consumer dùng interface TypeScript. **Bẫy follow-up.** `@Injectable()` đặt metadata lên class, còn việc xuất hiện trong container đến từ đăng ký provider của module.

### Q: Dependency Injection là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Lớp nhận dependency từ bên ngoài, thường qua constructor. Trong Nest, module định nghĩa cách cấp dependency, còn container dùng token để dựng và nối các instance.

**Sâu:** Chẳng hạn service nhận cổng `LabelSource` còn module chọn nguồn thật hoặc fixture. Constructor injection làm lộ các dependency bắt buộc ở chữ ký và giúp unit test truyền đối tượng trực tiếp. **Bẫy follow-up.** Một interface không tồn tại ở runtime, nên nếu dùng interface ở constructor cần token runtime riêng.

### Q: NestJS có những provider scope nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Scope mặc định dùng chung một instance của đăng ký. `REQUEST` tách theo context của request. `TRANSIENT` cấp instance riêng cho từng consumer inject.

**Sâu:** Nếu service inject provider request-scoped, service và controller phụ thuộc vào nó cũng được phân giải theo request. Dependency tĩnh ở phía dưới có thể vẫn dùng chung. **Bẫy follow-up.** Singleton inject transient thì singleton giữ đúng instance transient đã nhận và vẫn là singleton.

### Q: Xử lý circular dependency trong NestJS thế nào?
> type: practical | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Tôi vẽ hai chiều phụ thuộc rồi tìm chiều có thể bỏ hoặc tách thành use case riêng. Nếu phải giữ vòng lúc chuyển đổi, tôi dùng `forwardRef()` đúng ở cạnh provider hoặc import module đang có vòng.

**Sâu:** Phân biệt lỗi JavaScript nạp hai file, module Nest import qua lại và constructor hai provider cần lẫn nhau. `forwardRef` hoãn lấy tham chiếu. **Bẫy follow-up.** Khởi tạo trong vòng có thứ tự bất định, nên gọi ngay method của đối tác từ constructor vẫn có thể dùng đối tượng chưa sẵn sàng.

### Q: Log báo không resolve được index 1, cách tìm đúng dependency là gì?
> type: practical | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Tôi mở consumer được nêu trong lỗi và đọc tham số thứ hai. Tôi kiểm tra token sau `@Inject()` nếu có, rồi lần từ module sở hữu consumer tới module cung cấp token.

**Sâu:** Với factory, index nằm trong thứ tự `inject`. Với constructor dùng interface, metadata thường hiện `Object`. Tìm token thật qua `@Inject(TOKEN)` hoặc xem lại metadata của compiler. **Bẫy follow-up.** Hai chỗ gọi `Symbol('SOURCE')` cho hai token khác nhau dù log in cùng mô tả.

### Q: Hai token cấp cùng class nhưng cache riêng, bạn sẽ kiểm tra gì?
> type: production | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Tôi so danh tính hai đối tượng rồi đọc cách bind hai token. Nếu mỗi token dùng `useClass`, Nest có thể dựng riêng. Khi hai token cần cùng cache, tôi dùng `useExisting` cho token thứ hai.

**Sâu:** Cũng cần xem class có bị khai báo lại trong hai module hay không. Mỗi đăng ký mặc định có instance riêng. Giữ một module sở hữu cache và export token. **Bẫy follow-up.** Đổi một alias chỉ sửa cạnh đó. Consumer trỏ vào một đăng ký riêng ở module khác vẫn có cache khác.

### Q: Có nên đánh dấu cả service là request-scoped chỉ để ghi request ID không?
> type: production | difficulty: middle | priority: P0 | skills: nestjs | project: -

**Ngắn:** Tôi xem những service nào thật sự cần ID. Nếu chỉ dùng khi gọi một method, truyền ID tường minh là cách nhỏ gọn. Nếu cả cây cần ngữ cảnh đó, tôi kiểm tra số consumer bị kéo theo trước khi chọn request scope.

**Sâu:** Request scope có chi phí dựng instance theo context. Có thể cân nhắc `AsyncLocalStorage` cho ngữ cảnh xuyên qua các lời gọi async nếu đã thiết lập và kiểm tra điểm khởi tạo phù hợp. **Bẫy follow-up.** Giữ ID trên field của singleton có thể bị ghi đè khi hai request xen nhau qua `await`.

### Q: Hai lần gọi ModuleRef.resolve trong cùng job có nhận cùng instance không?
> type: follow-up | difficulty: senior | priority: P0 | skills: nestjs | project: -

**Ngắn:** Với provider request-scoped, tôi truyền cùng context ID nếu cả hai lần thuộc một job. Nếu tự tạo hai context, chúng sẽ nhận instance khác nhau.

**Sâu:** Mỗi lần `resolve()` không có context ID tường minh có thể dựng một cây riêng cho provider theo scope. Nếu cây cần token `REQUEST`, context tự tạo còn cần đăng ký payload qua `registerRequestByContextId()`. **Bẫy follow-up.** Truyền context ID của cùng công việc giúp chia sẻ trong cây đó với provider request-scoped, còn transient khi inject vẫn có thể tách theo consumer. [NestJS, Module reference](https://docs.nestjs.com/fundamentals/module-ref)

## cases

### Case: Module tìm nhãn đã import nguồn nhưng vẫn không resolve được token
> group: architecture | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một module chứa adapter nguồn nhãn. Team chuyển service tìm nhãn sang feature module riêng và import module nguồn.

#### Symptom
`Test.createTestingModule(...).compile()` reject khi dựng `Lookup`. Lỗi chỉ vào dependency ở index `0` trong `LookupModule`.

#### Root Cause
`SourceModule` đăng ký `SOURCE` nội bộ nhưng thiếu export. `LookupModule` đã có cạnh import hợp lệ, song token chưa được công bố trên cạnh đó.

#### Reproduction
Chạy mỗi block như một file `.ts` độc lập trong dự án Nest có cấu hình ở phần internals. Bản đầu in `compile failed`, bản sau in `local`.

#### Debugging
Xem lỗi gốc của `compile()`, đối chiếu index với `@Inject(SOURCE)`, rồi lần từ `LookupModule.imports` đến `SourceModule.exports`.

#### Tools
`@nestjs/testing`, lỗi `UnknownDependenciesException` và metadata của hai module.

#### Solution
Export đúng symbol `SOURCE` từ module sở hữu. Giữ một đăng ký cho giá trị nguồn nhãn.

#### Code Before
```ts
import 'reflect-metadata';
import { Inject, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

const SOURCE = Symbol('SOURCE');
@Module({ providers: [{ provide: SOURCE, useValue: 'local' }] })
class SourceModule {}

@Injectable()
class Lookup {
  constructor(@Inject(SOURCE) readonly source: string) {}
}
@Module({ imports: [SourceModule], providers: [Lookup] })
class LookupModule {}

async function main() {
  const app = await Test.createTestingModule({ imports: [LookupModule] }).compile();
  console.log(app.get(Lookup).source);
  await app.close();
}
void main().catch(() => console.log('compile failed'));
```

#### Code After
```ts
import 'reflect-metadata';
import { Inject, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

const SOURCE = Symbol('SOURCE');
@Module({ providers: [{ provide: SOURCE, useValue: 'local' }], exports: [SOURCE] })
class SourceModule {}

@Injectable()
class Lookup {
  constructor(@Inject(SOURCE) readonly source: string) {}
}
@Module({ imports: [SourceModule], providers: [Lookup] })
class LookupModule {}

async function main() {
  const app = await Test.createTestingModule({ imports: [LookupModule] }).compile();
  console.log(app.get(Lookup).source);
  await app.close();
}
void main().catch(() => console.log('compile failed'));
```

#### Trade-off
Export token giúp các module import dùng được cổng ổn định. Nếu export class adapter cụ thể, các feature có thể bắt đầu dựa vào method ngoài hợp đồng chung.

#### Prevention
Dựng cấu hình module thật trong một smoke test. Nếu test tự khai báo fake provider ngay cạnh consumer, giữ thêm test cho đường import/export thật.

#### Interview Answer
Tôi tìm token ở index bị báo rồi đi theo module chứa consumer. Ở đây adapter có đăng ký, nhưng module nguồn chưa export token. Tôi export đúng token và chạy lại test dựng nguyên feature module.

### Case: Hai cổng truy cập dùng hai bản cache trong cùng module
> group: state | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một module đưa thêm cổng đọc cache cho code mới trong khi code cũ vẫn inject `LabelCache`.

#### Symptom
Code cũ ghi `A7`, cổng mới đọc `undefined` dù cả hai được khai báo với cùng class.

#### Root Cause
`LabelCache` và `READER` có hai binding `useClass`. Nest tạo một instance cho mỗi đăng ký singleton. `Map` trên hai instance khác nhau.

#### Reproduction
Chạy mỗi block `.ts` độc lập. Đặt giá trị vào token class trước và đọc từ token symbol ngay sau đó.

#### Debugging
So `app.get(LabelCache) === app.get(READER)`. Sau đó tìm binding của `READER` trong danh sách provider.

#### Tools
`@nestjs/testing`, so tham chiếu và breakpoint ở lúc khởi tạo `LabelCache`.

#### Solution
Đổi binding thứ hai thành `useExisting: LabelCache` để hai cổng tới cùng cache đã đăng ký.

#### Code Before
```ts
import 'reflect-metadata';
import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';

const READER = Symbol('READER');
@Injectable()
class LabelCache { readonly entries = new Map<string, string>(); }

async function main() {
  const app = await Test.createTestingModule({ providers: [
    LabelCache, { provide: READER, useClass: LabelCache },
  ] }).compile();
  app.get(LabelCache).entries.set('A7', 'ready');
  console.log(app.get<LabelCache>(READER).entries.get('A7'));
  await app.close();
}
void main();
```

#### Code After
```ts
import 'reflect-metadata';
import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';

const READER = Symbol('READER');
@Injectable()
class LabelCache { readonly entries = new Map<string, string>(); }

async function main() {
  const app = await Test.createTestingModule({ providers: [
    LabelCache, { provide: READER, useExisting: LabelCache },
  ] }).compile();
  app.get(LabelCache).entries.set('A7', 'ready');
  console.log(app.get<LabelCache>(READER).entries.get('A7'));
  await app.close();
}
void main();
```

#### Trade-off
Alias chia sẻ cả trạng thái mutable lẫn vòng đời của cache. Nếu hai cổng thực sự cần chính sách nhất quán khác nhau, thiết kế chúng thành hai đăng ký có tên và hợp đồng rõ.

#### Prevention
Test ghi qua token cũ và đọc qua token mới. Khi đổi phạm vi cache, kiểm tiếp đường import để bảo đảm cả hai consumer trỏ cùng đăng ký.

#### Interview Answer
Tôi so hai instance trước. Nếu mỗi token có một `useClass`, Nest dựng hai cache dù class giống nhau. Tôi giữ cache gốc và bind token mới bằng `useExisting`, rồi test ghi một bên, đọc một bên.

### Case: Job tạo context DI nhưng request provider thiếu payload
> group: reliability | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: Một job nội bộ gọi lại service đang đọc mã xử lý qua token `REQUEST`. Job tự tạo context DI mà không có HTTP adapter.

#### Symptom
Service in `missing` dù job đã có mã `job-7` trong payload.

#### Root Cause
`ContextIdFactory.create()` cấp ID để phân giải cây. Context tự tạo chưa được gắn giá trị cho token `REQUEST`.

#### Reproduction
Chạy từng fixture `.ts` độc lập. Resolve `WorkLabel` với chính ID vừa tạo. Bản sau đăng ký payload cho ID đó trước khi resolve và in `job-7`.

#### Debugging
Dừng ở constructor và kiểm tra giá trị `request`. So context ID dùng để đăng ký với ID truyền vào `resolve`.

#### Tools
`ContextIdFactory`, `ModuleRef` và test module cô lập.

#### Solution
Trong fixture, gọi `registerRequestByContextId(payload, contextId)` trước `resolve` để mô phỏng việc gắn request vào cây.

#### Code Before
```ts
import 'reflect-metadata';
import { Inject, Injectable, Scope } from '@nestjs/common';
import { ContextIdFactory, ModuleRef, REQUEST } from '@nestjs/core';
import { Test } from '@nestjs/testing';

@Injectable({ scope: Scope.REQUEST })
class WorkLabel {
  constructor(@Inject(REQUEST) private readonly request?: { id: string }) {}
  label() { return this.request?.id ?? 'missing'; }
}

async function main() {
  const app = await Test.createTestingModule({ providers: [WorkLabel] }).compile();
  const ref = app.get(ModuleRef);
  const id = ContextIdFactory.create();
  const payload = { id: 'job-7' };
  console.log((await ref.resolve(WorkLabel, id)).label());
  await app.close();
}
void main();
```

#### Code After
```ts
import 'reflect-metadata';
import { Inject, Injectable, Scope } from '@nestjs/common';
import { ContextIdFactory, ModuleRef, REQUEST } from '@nestjs/core';
import { Test } from '@nestjs/testing';

@Injectable({ scope: Scope.REQUEST })
class WorkLabel {
  constructor(@Inject(REQUEST) private readonly request?: { id: string }) {}
  label() { return this.request?.id ?? 'missing'; }
}

async function main() {
  const app = await Test.createTestingModule({ providers: [WorkLabel] }).compile();
  const ref = app.get(ModuleRef);
  const id = ContextIdFactory.create();
  const payload = { id: 'job-7' };
  ref.registerRequestByContextId(payload, id);
  console.log((await ref.resolve(WorkLabel, id)).label());
  await app.close();
}
void main();
```

#### Trade-off
Đăng ký payload tiện cho test hoặc adapter chuyển tiếp có hợp đồng tương thích. Nếu lớp còn cần method của HTTP request thật, nên để lớp HTTP lấy dữ kiện cần thiết và truyền chúng vào use case dùng chung.

#### Prevention
Kiểm tra cả đường HTTP lẫn đường job. Với hai context tự tạo, gắn hai ID nghiệp vụ khác nhau và so kết quả riêng của từng cây.

#### Interview Answer
Tôi sẽ kiểm tra job đã gắn payload vào context chưa. Tạo context ID chỉ định danh cây. Trong fixture này, tôi đăng ký payload trước khi resolve. Nếu nghiệp vụ còn chạy ở nhiều transport, tôi sẽ truyền ID thẳng vào use case.

### Case: Module báo vòng phụ thuộc sau khi service tóm tắt nhận thêm dependency
> group: architecture | tech: nestjs | priority: P0 | project: -

#### Scenario
Case minh họa: `ExportService` gọi `SummaryService` để lấy nội dung. Một lần chỉnh constructor của `SummaryService` thêm dependency ngược dự trù cho tính năng chưa dùng.

#### Symptom
Test module dùng hai provider báo lỗi vòng phụ thuộc ngay ở `compile()`. Method `title()` chưa được gọi.

#### Root Cause
`EXPORT → SUMMARY → EXPORT` là vòng giữa token DI. Hai token symbol đã có giá trị khi module nạp. Vòng nằm ở constructor injection.

#### Reproduction
Chạy hai block `.ts` độc lập. Bản đầu in `compile failed`. Bản sau in `Inventory` khi gọi qua `EXPORT`.

#### Debugging
Lấy lỗi gốc rồi vẽ hai constructor. Kiểm tra `SummaryService` có thực sự đọc adapter xuất dữ liệu ở đâu không.

#### Tools
`@nestjs/testing` để tái hiện lúc dựng container và tìm tham chiếu constructor trong IDE.

#### Solution
Bỏ tham số chưa dùng ở `SummaryService` để chiều phụ thuộc còn lại phản ánh luồng nghiệp vụ.

#### Code Before
```ts
import 'reflect-metadata';
import { Inject, Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';

const EXPORT = Symbol('EXPORT');
const SUMMARY = Symbol('SUMMARY');
interface ExportJob { title(): string; }

@Injectable()
class SummaryService {
  constructor(@Inject(EXPORT) readonly exporter: ExportJob) {}
  title() { return 'Inventory'; }
}
@Injectable()
class ExportService implements ExportJob {
  constructor(@Inject(SUMMARY) private readonly summary: SummaryService) {}
  title() { return this.summary.title(); }
}

async function main() {
  const app = await Test.createTestingModule({ providers: [
    { provide: SUMMARY, useClass: SummaryService }, { provide: EXPORT, useClass: ExportService },
  ] }).compile();
  console.log(app.get<ExportJob>(EXPORT).title());
  await app.close();
}
void main().catch(() => console.log('compile failed'));
```

#### Code After
```ts
import 'reflect-metadata';
import { Inject, Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';

const EXPORT = Symbol('EXPORT');
const SUMMARY = Symbol('SUMMARY');
interface ExportJob { title(): string; }

@Injectable()
class SummaryService {
  title() { return 'Inventory'; }
}
@Injectable()
class ExportService implements ExportJob {
  constructor(@Inject(SUMMARY) private readonly summary: SummaryService) {}
  title() { return this.summary.title(); }
}

async function main() {
  const app = await Test.createTestingModule({ providers: [
    { provide: SUMMARY, useClass: SummaryService }, { provide: EXPORT, useClass: ExportService },
  ] }).compile();
  console.log(app.get<ExportJob>(EXPORT).title());
  await app.close();
}
void main().catch(() => console.log('compile failed'));
```

#### Trade-off
Bỏ dependency chưa dùng giữ luồng một chiều. Nếu hai service thực sự cần một phần dữ liệu chung, tách phần đó thành provider riêng sẽ thêm một thành phần cần đặt tên và duy trì.

#### Prevention
Review dependency mới dựa trên method đang dùng nó, rồi compile module trong test. Khi có vòng thật, kiểm tra cả graph file import và graph token DI.

#### Interview Answer
Tôi sẽ vẽ hai mũi tên từ constructor. Ở đây service xuất cần phần tóm tắt, nhưng phần tóm tắt chưa cần dùng service xuất. Tôi bỏ cạnh ngược và chạy lại module. Nếu sau này cả hai cần dữ liệu chung, tôi sẽ đưa nguồn đó về một provider riêng.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| NestJS | Technical Skills + Experience | Smart Hub, PIM | Xây API NestJS cho tính năng tìm sản phẩm bằng hình ảnh ở Smart Hub. Mở rộng dịch vụ ETL NestJS cho luồng dữ liệu sản phẩm ở PIM. | Có minh chứng dự án | Mở câu trả lời bằng phần API hoặc dịch vụ đã làm. Kiến thức bổ trợ phỏng vấn về module boundaries, token và scope. |

## english

### EN: What does a Nest module export?

**VI:** Một module Nest export gì?

**Answer:** A module can export provider tokens. A module that imports it can use those exported providers.

**Answer VI:** Module có thể export token của provider. Module import nó có thể dùng những provider đã được export đó.

**Vocabulary:** export /ɪkˈspɔrt/ công bố, provider /prəˈvaɪdɚ/ thành phần cung cấp

**Grammar:** `That imports it` là mệnh đề quan hệ bổ nghĩa cho `a module`.

### EN: Why does a TypeScript interface need an injection token?

**VI:** Vì sao interface TypeScript cần một injection token?

**Answer:** TypeScript removes the interface when it compiles the code. Nest needs a runtime value, such as a symbol, to find the provider.

**Answer VI:** TypeScript xóa interface khi biên dịch code. Nest cần giá trị runtime, ví dụ symbol, để tìm provider.

**Vocabulary:** interface /ˈɪntɚˌfeɪs/ giao diện, symbol /ˈsɪmbəl/ symbol

**Grammar:** `Such as` giới thiệu một ví dụ cụ thể.

### EN: Why use constructor injection in a service?

**VI:** Vì sao dùng constructor injection trong service?

**Answer:** The constructor shows what the service needs. In a test, I can pass a fake dependency to the constructor.

**Answer VI:** Constructor cho biết service cần gì. Trong test, tôi có thể truyền dependency giả vào constructor.

**Vocabulary:** constructor /kənˈstrʌktɚ/ hàm khởi tạo, fake /feɪk/ giả lập

**Grammar:** `What the service needs` làm tân ngữ của `shows`.

### EN: When would you use two tokens for one instance?

**VI:** Khi nào bạn dùng hai token cho cùng một instance?

**Answer:** I would do this when old and new code need the same singleton service. I use `useExisting` to point the new token to the old one.

**Answer VI:** Tôi làm vậy khi code cũ và mới cần cùng một instance của service singleton. Tôi dùng `useExisting` để token mới trỏ đến token cũ.

**Vocabulary:** instance /ˈɪnstəns/ thể hiện, point to /ˈpɔɪnt tə/ trỏ tới

**Grammar:** `The old one` dùng `one` thay cho danh từ `token` đã nhắc đến.

### EN: What happens when a controller depends on a request-scoped service?

**VI:** Điều gì xảy ra khi controller phụ thuộc vào service có request scope?

**Answer:** Nest resolves the controller for each request context. A shared repository can stay a singleton if it has no request-scoped dependencies.

**Answer VI:** Nest phân giải controller cho từng context request. Repository dùng chung có thể giữ scope singleton nếu cây DI của nó không chứa dependency có request scope.

**Vocabulary:** resolve /rɪˈzɑlv/ phân giải, shared /ʃɛrd/ dùng chung

**Grammar:** `If` đưa ra điều kiện để repository tiếp tục là singleton.

### EN: How would you investigate two services that depend on each other?

**VI:** Bạn sẽ kiểm tra hai service phụ thuộc lẫn nhau thế nào?

**Answer:** I would draw the two dependencies first. Then I would check if we can move the shared work into a separate provider.

**Answer VI:** Trước hết tôi vẽ hai dependency. Sau đó tôi kiểm tra xem có thể chuyển công việc dùng chung vào một provider riêng không.

**Vocabulary:** each other /ˌitʃ ˈʌðɚ/ lẫn nhau, separate /ˈsɛpərət/ riêng

**Grammar:** `Can + động từ nguyên mẫu` diễn tả khả năng, như `can move`.

## quick-review

### Key concepts

- Controller đưa request vào nghiệp vụ. Module sở hữu controller và provider, rồi công bố token qua `exports`.
- Token runtime quyết định tra binding. Class, string và symbol đều có thể là token. Với interface TypeScript, chỉ định token bằng `@Inject()`.
- Singleton dùng chung theo đăng ký. Request scope theo context. Transient tách theo consumer inject.

### Mechanisms

- Lấy index từ lỗi DI → xác định token → tìm module sở hữu consumer → lần `imports` và `exports` → xem scope của cây.
- Request scope lan lên consumer phụ thuộc. Một repository tĩnh ở phía dưới vẫn có thể giữ instance dùng chung.
- `useExisting` tạo alias để dùng provider đã có. `useFactory` lấy đối số theo thứ tự `inject` và có thể trả Promise.

### Common mistakes

- Nghĩ import TypeScript hoặc hai module cùng nằm trong root đủ để provider hiển thị qua module.
- Tạo lại symbol cùng mô tả ở hai file hoặc đăng ký cùng class nhiều nơi rồi kỳ vọng cùng instance.
- Dùng `forwardRef()` khi chưa biết vòng nằm ở import file, module hay provider. Gọi dependency vòng trong constructor khi đối tác có thể chưa sẵn sàng.

### Production solutions

- Smoke test compile module thật để phát hiện lỗi token và export trước khi chạy HTTP.
- Kiểm thử hai context để xác nhận cây request được cô lập và tài nguyên tĩnh được dùng chung đúng chỗ.
- Giữ nghiệp vụ có thể gọi từ nhiều transport bằng tham số tường minh, nhất là dữ liệu nhận từ HTTP request.

### Interview keywords

- Module visibility, injection token, constructor injection, provider scope, context ID, alias, circular dependency, `forwardRef`.

### Câu hỏi đào sâu

- Nếu tách log theo request ra khỏi một service, những consumer ở phía trên đổi scope thế nào và bạn chứng minh bằng phép so danh tính nào?
- Nếu module nguồn đổi `useClass` sang `useFactory` async, điều gì xảy ra với consumer khi factory reject trong lúc khởi động?
