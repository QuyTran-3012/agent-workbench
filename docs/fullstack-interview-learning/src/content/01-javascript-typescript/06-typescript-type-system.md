Vì sao một response đã được gán kiểu vẫn có thể làm UI lỗi? Bài này theo dấu một giá trị từ lúc compiler kiểm tra kiểu đến lúc JavaScript chạy, rồi dùng generic, utility types và narrowing để viết hợp đồng có thể kiểm chứng. Kinh nghiệm phát triển frontend Vue 3 và TypeScript ở Smart Exchange là điểm xuất phát để giải thích cách kiểm tra dữ liệu giữa UI và API khi phỏng vấn Full Stack.

## objectives

- Dự đoán phép gán nào hợp lệ theo cấu trúc, kể cả khi object literal và biến trung gian có cùng dữ liệu.
- Giải thích kiểu compiler suy ra khi dùng annotation, `satisfies` và `as`, đồng thời chỉ ra JavaScript nào thực sự chạy.
- Viết generic giữ liên hệ giữa object, key và kiểu của giá trị được đọc.
- Dùng mapped type và conditional type để suy ra kiểu patch, kiểu trường hoặc một nhánh của union.
- Thu hẹp `unknown` bằng kiểm tra runtime và dùng `never` để phát hiện nhánh nghiệp vụ bị bỏ sót.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| structural typing | /ˈstrʌktʃərəl ˈtaɪpɪŋ/ | định kiểu theo cấu trúc | So các thành viên của kiểu khi kiểm tra khả năng gán |
| assignability | /əˌsaɪnəˈbɪləti/ | khả năng gán | Cho biết kiểu nguồn có dùng được ở vị trí đòi kiểu đích hay không |
| type erasure | /ˈtaɪp ɪˈreɪʃɚ/ | xóa thông tin kiểu | Khi sinh JavaScript, compiler bỏ các khai báo và biểu thức chỉ dùng để kiểm kiểu |
| type annotation | /ˈtaɪp ˌænəˈteɪʃən/ | chú thích kiểu | Khai báo kiểu tại một vị trí như biến, tham số hoặc giá trị trả về |
| type assertion | /ˈtaɪp əˈsɝʃən/ | khẳng định kiểu | Chỉ định kiểu mà checker nên dùng cho biểu thức, trong giới hạn của phép assertion |
| type inference | /ˈtaɪp ˈɪnfərəns/ | suy luận kiểu | Suy ra kiểu từ biểu thức, đối số hoặc ngữ cảnh |
| generic constraint | /dʒəˈnɛrɪk kənˈstreɪnt/ | ràng buộc generic | Giới hạn tập kiểu có thể truyền cho một tham số kiểu |
| mapped type | /ˈmæpt ˌtaɪp/ | kiểu ánh xạ | Duyệt tập key để dựng hoặc biến đổi các property trong kiểu |
| conditional type | /kənˈdɪʃənəl ˌtaɪp/ | kiểu có điều kiện | Chọn kiểu kết quả dựa trên một phép kiểm kiểu |
| narrowing | /ˈnæroʊɪŋ/ | thu hẹp kiểu | Suy ra kiểu cụ thể hơn tại một điểm trong luồng chạy |
| type predicate | /ˈtaɪp ˈprɛdɪkət/ | vị từ kiểu | Chữ ký `value is T` cung cấp thông tin thu hẹp cho caller |
| discriminated union | /dɪˈskrɪməˌneɪtɪd ˈjunjən/ | union có trường phân biệt | Các nhánh có chung một key với giá trị literal phân biệt từng nhánh |
| exhaustiveness | /ɪɡˈzɔstɪvnəs/ | tính bao quát | Mọi thành viên của union đã có nhánh xử lý |

## fundamentals

### WHAT: TypeScript kiểm tra hợp đồng của code JavaScript

TypeScript thêm cú pháp kiểu và phân tích tĩnh vào JavaScript. Ví dụ `interface HasId { id: string }` nhận cả object thường lẫn instance từ một class có `id: string` phù hợp. Checker chủ yếu xét cấu trúc của kiểu nguồn so với các thành viên mà kiểu đích yêu cầu. Với thành viên `private` hoặc `protected` của class, khả năng tương thích còn phụ thuộc vào nguồn gốc khai báo của thành viên. [TypeScript Handbook, Type Compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html)

`interface`, type alias, annotation và tham số kiểu bị xóa khi sinh JavaScript. Các cấu trúc TypeScript có hành vi runtime, chẳng hạn `enum` thường, có thể sinh JavaScript. Nếu pipeline chỉ chuyển đổi cú pháp, vẫn cần chạy `tsc --noEmit` để kiểm tra kiểu. [TypeScript Handbook, The Basics](https://www.typescriptlang.org/docs/handbook/2/basic-types.html), [TypeScript Handbook, Enums](https://www.typescriptlang.org/docs/handbook/enums.html)

### WHY: Cùng một hợp đồng cần hai loại kiểm tra

Compiler có thể bắt chỗ UI đọc sai trường của một kiểu đã biết. Dữ liệu từ JSON, file hay bộ nhớ trình duyệt chỉ có giá trị cụ thể khi chương trình chạy. Giữ kiểu `unknown` tại điểm nhận buộc code kiểm tra dữ liệu trước khi đọc trường. Guard hoặc parser phải kiểm các trường thực sự dùng, kể cả khi frontend và backend import cùng một kiểu.

### HOW: Giữ quan hệ giữa các kiểu và thu hẹp theo nhánh

- Union `A | B` cho phép giá trị thuộc một trong hai kiểu. Trước khi kiểm tra, thao tác phải hợp lệ với mọi khả năng còn lại. Intersection `A & B` yêu cầu thỏa cả hai kiểu, có thể tạo ra trường kiểu `never` nếu hai khai báo trường xung đột.
- Generic cho phép một hàm hoặc kiểu nhận tham số kiểu. Với `K extends keyof T`, caller chọn một key hợp lệ của `T`. Khi `K` là một key cụ thể, `T[K]` cho kết quả đúng với kiểu của trường đó.
- Utility type biến đổi kiểu đã có. `Partial<T>` làm các trường cấp ngoài thành tùy chọn. `Pick<T, K>` giữ các key được chọn, `Omit<T, K>` bỏ key khỏi kiểu kết quả, còn `Record<K, V>` gán kiểu giá trị `V` cho tập key `K`. `Extract` và `Exclude` lọc các thành viên của union theo quan hệ gán. [TypeScript Handbook, Utility Types](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- Narrowing dùng guard, phép gán và luồng điều khiển để suy ra kiểu tại một điểm. `typeof`, `instanceof`, `in` và so sánh literal cho checker các loại bằng chứng khác nhau. Sau một `return`, checker chỉ xét các đường còn đi tới câu tiếp theo. [TypeScript Handbook, Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)

### Khi nào dùng, khi nào không

- Dùng generic khi chữ ký cần giữ một quan hệ, chẳng hạn kiểu phần tử đi từ đối số vào kết quả. Khi hàm chỉ cần `id: string` và trả `string`, nhận trực tiếp `{ id: string }` thường đủ.
- Dùng union có trường phân biệt khi mỗi trạng thái có dữ liệu riêng. Một object gồm toàn trường tùy chọn phù hợp hơn nếu các trường thực sự độc lập.
- Dùng utility type để dẫn xuất hợp đồng nội bộ. Khi hợp đồng truyền qua mạng có tên trường, mặc định hay cấu trúc riêng, viết mapper hoặc parser cho ranh giới đó.

### Hiểu lầm thường gặp

- `value as User` có thể làm phép đọc `value.name` qua kiểm kiểu. Giá trị JavaScript vẫn giữ nguyên, kể cả khi `name` là số. Assertion thông thường vẫn có giới hạn tương thích, còn `as unknown as User` có thể đi vòng qua giới hạn đó.
- `satisfies` kiểm biểu thức có gán được cho kiểu đích và giữ kiểu kết quả của biểu thức. Kiểu đích có thể cung cấp contextual typing, nên kiểu suy ra vẫn có thể khác khi bỏ `satisfies`.
- `Readonly<T>` chặn ghi property cấp ngoài qua kiểu đó. Alias có quyền ghi vẫn có thể sửa cùng object. Muốn phân tích danh tính object và dữ liệu dùng chung, xem bài 1.4.

## internals

Giả sử hàm `readField<T, K extends keyof T>(row: T, key: K): T[K]` nhận `{ id: "A7", retries: 2 }` và `"retries"`. Sau đó caller đưa kết quả vào `format(value: string | number)`, nơi nhánh `typeof value === "number"` trả `value.toFixed(0)` ngay.

| Bước | Compiler xét gì | Hệ quả ở ví dụ |
|---|---|---|
| 1. Suy luận tham số kiểu | Dùng kiểu của đối số làm dữ kiện cho `T` và `K` | `T` có `id: string` và `retries: number`, `K` là `"retries"` |
| 2. Kiểm constraint | `keyof T` cho tập key `"id"` hoặc `"retries"` | `"retries"` hợp lệ, `"count"` bị từ chối |
| 3. Tính kiểu kết quả | Indexed access `T[K]` lấy kiểu của trường tương ứng | Kết quả của lời gọi này có kiểu `number` |
| 4. Theo luồng của `format` | Bên trong hàm, tham số bắt đầu với kiểu đã khai báo. Guard `typeof` phân biệt hai nhánh | Trong nhánh số có thể gọi `toFixed`. Sau `return` của nhánh đó, tham số còn kiểu `string` |
| 5. Sinh và chạy JS | Compiler bỏ cú pháp kiểu, giữ `row[key]`, `typeof` và `return` | JavaScript đọc trường và thử guard bằng giá trị thật |

Compiler tính mapped type và conditional type ở bước kiểm kiểu. Ví dụ `type Patch<T> = { [K in keyof T]?: T[K] }` thêm dấu `?` cho từng trường. Với `type Remove<T, U> = T extends U ? never : T`, `Remove<"new" | "done", "done">` cho `"new"`. Điều kiện phân phối qua các nhánh vì `T` đứng trực tiếp bên trái `extends` và là tham số kiểu. Viết `[T] extends [U]` để xét union như một khối trong ví dụ này. [TypeScript Handbook, Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html), [Mapped Types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html), [Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html)

Một biến có thể có kiểu quan sát được khác nhau dọc đường chạy. Sau `let value: string | number = 1`, ở điểm đọc đầu tiên compiler biết `value` là `number`. Phép gán `value = "ok"` vẫn hợp lệ theo kiểu khai báo và điểm đọc kế tiếp thấy `string`. Nếu hai nhánh gán hai kiểu khác nhau rồi cùng đi đến một điểm, kiểu tại điểm đó có thể trở lại thành union.

Toán tử `in` kiểm sự tồn tại của property trên object hoặc chuỗi prototype. Từ TypeScript 4.9, sau khi thu hẹp `raw` về `object`, kiểm `"name" in raw` có thể cho checker kiểu `object & Record<"name", unknown>`. Chỗ đọc `raw.name` khi đó hợp lệ về cú pháp kiểu, còn kiểu của giá trị vẫn là `unknown` cho đến khi kiểm tiếp. Với một union đã có trường `name` tùy chọn, thành viên đó có thể còn ở cả hai nhánh vì property có thể hiện diện hoặc vắng mặt. [TypeScript 4.9, Unlisted Property Narrowing](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html#unlisted-property-narrowing-with-the-in-operator), [TypeScript Handbook, `in` narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#the-in-operator-narrowing)

### Mô hình đơn giản hóa và implementation thực tế

Khi giải bài phỏng vấn, hãy liệt kê các thành viên union rồi gạch những thành viên bị loại trên từng đường. Đây là mô hình cho các ví dụ nhỏ. Checker thực tế phân tích cả phép gán, đường rẽ, đường đi tới điểm sử dụng và thông tin kiểu từ ngữ cảnh. Phạm vi thu hẹp phụ thuộc vào cú pháp và phiên bản compiler. Các ví dụ dùng TypeScript 4.9 trở lên, `strict` và JavaScript đích ES2022. Ví dụ có thêm tùy chọn compiler sẽ ghi rõ. [TypeScript Handbook, Control Flow Analysis](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#control-flow-analysis), [TypeScript 4.9, `satisfies` và narrowing với `in`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)

## workflow

```flow
title: Từ JSON tới nhánh hiển thị
Nhận unknown | Đọc kết quả parse và giữ kiểu unknown tại ranh giới.
Kiểm tra object | Loại null và các giá trị không phải object trước khi dùng toán tử in.
Kiểm tra trường | So literal của kind và kiểm kiểu của các trường cần đọc trong nhánh tương ứng.
Trả kiểu miền | Tạo kết quả đã kiểm tra hoặc trả lỗi có thông tin về trường sai.
Chọn nhánh hiển thị | Dùng switch theo kind và kiểm tra phần còn lại bằng never.
```

Đọc từ trên xuống. Ba bước đầu dùng giá trị thật, kể cả khi payload trông đúng trong editor. Sau bước trả kiểu miền, caller dùng hợp đồng đã kiểm chứng. Khi thêm một trạng thái vào union, xem `switch` nào còn nhận được trạng thái đó ở nhánh mặc định.

Trong simulator **TypeScript Control Flow Narrowing**, áp dụng `typeof x === 'object'` và đi theo TRUE. Dự đoán vì sao union vẫn có `null`. Áp dụng tiếp `x === null` và đi theo FALSE, rồi thử `x.kind === 'circle'` để tách hai kiểu hình. Reset rồi thử `if (x)` để thấy `string` và `number` còn xuất hiện ở cả hai nhánh vì `""` và `0`. Simulator xét từng guard trên tập kiểu có sẵn. Dùng ví dụ 5 để kiểm tra thêm early return và `never` bằng compiler.

## code

Chạy từng block `ts run` như một file độc lập. Để kiểm cả các dòng đánh dấu `@ts-expect-error`, dùng `tsc --noEmit --strict --target ES2022 ten-file.ts`. Lệnh báo lỗi nếu dòng kế tiếp không còn gây ra lỗi kiểu. Checker của bài chuyển TypeScript sang JavaScript rồi so output.

### Ví dụ 1: Hai cách truyền cùng một cấu trúc

Hàm dựng nhãn chỉ cần mã. Thử đưa vào một biến chứa thêm trường và đưa object literal trực tiếp.

```ts run
interface HasId {
  id: string;
}

function label(row: HasId): string {
  return `Row ${row.id}`;
}

const stored = { id: "A7", region: "APAC" };
console.log(label(stored));
// @ts-expect-error Object literal written here has an extra property.
console.log(label({ id: "A7", region: "APAC" }));
console.log(stored.region);
```
```output
Row A7
Row A7
APAC
```

`stored` có `id` đúng kiểu, nên gán được theo cấu trúc. Với literal viết ngay tại nơi gọi, checker còn dùng excess property check và báo `region` là trường ngoài hợp đồng. Sau khi sinh JavaScript, cả hai lần gọi đều đọc `id`. Sau lần gọi đầu, object vẫn có `region`.

**Lỗi thường gặp** Suy từ lỗi ở literal rằng kiểu `HasId` chỉ chấp nhận object có đúng một key.

**Ứng dụng production** Đặt shape nhỏ ở chữ ký helper. Nếu hợp đồng yêu cầu lọc trường ở runtime, tạo object mới với các trường cần trả.

### Ví dụ 2: Generic trả đúng kiểu theo key

Một helper lấy giá trị từ object phải từ chối key sai và giữ kiểu riêng của từng trường.

```ts run
function readField<T, K extends keyof T>(row: T, key: K): T[K] {
  return row[key];
}

const row = { id: "A7", retries: 2 };
console.log(readField(row, "retries").toFixed(1));
console.log(readField(row, "id").toLowerCase());
// @ts-expect-error The fixture has no such key.
console.log(readField(row, "attempts"));
```
```output
2.0
a7
undefined
```

Compiler suy ra `K` riêng tại từng lời gọi rồi tính `T[K]`. Dòng cuối cố ý vượt qua diagnostic để xem hành vi JS. Object fixture không có `attempts`, nên phép đọc trả `undefined`.

**Lỗi thường gặp** Dùng chung kiểu trả về `T[keyof T]`, khiến hai lời gọi hợp lệ đều trả `string | number` ở góc nhìn của caller.

**Ứng dụng production** Dùng chữ ký này cho lookup với key đã biết ở compile time. Khi key đến từ URL hoặc storage, xác thực key với tập key thực tế trước khi gọi.

### Ví dụ 3: Dẫn xuất hợp đồng patch và lọc union

Màn hình cho sửa `label` hoặc `retryLimit`, rồi dựng kết quả lưu theo hai nhánh.

```ts run
type Settings = { id: string; label: string; retryLimit: number };
type SettingsPatch = Partial<Pick<Settings, "label" | "retryLimit">>;
type SaveResult =
  | { kind: "saved"; value: Settings }
  | { kind: "failed"; reason: string };
type Saved = Extract<SaveResult, { kind: "saved" }>;

function applyPatch(current: Settings, patch: SettingsPatch): Saved {
  const value = {
    ...current,
    label: patch.label ?? current.label,
    retryLimit: patch.retryLimit ?? current.retryLimit,
  };
  return { kind: "saved", value };
}

const initial = { id: "A7", label: "Monthly", retryLimit: 3 };
const result = applyPatch(initial, { retryLimit: 0 });
console.log(result.kind, result.value.label, result.value.retryLimit);
```
```output
saved Monthly 0
```

`Pick` chọn hai key rồi `Partial` cho phép bỏ từng trường. `Extract` chỉ giữ thành viên có `kind: "saved"`, nên caller đọc được `result.value`. Khi chạy, hàm chỉ đọc hai trường được phép sửa từ `patch`. Một biến có thêm `id` vẫn có thể qua kiểm kiểu theo cấu trúc, nhưng `id` của `current` được giữ. `??` giữ `label` cũ và dùng `retryLimit` mới bằng `0`. Nếu dùng hàm này làm hợp đồng nội bộ, bật thêm `--exactOptionalPropertyTypes` để checker từ chối patch `{ retryLimit: undefined }`. Dữ liệu ngoài vẫn cần parse trước khi gọi. [TypeScript TSConfig, exactOptionalPropertyTypes](https://www.typescriptlang.org/tsconfig/exactOptionalPropertyTypes.html)

**Lỗi thường gặp** Dùng `Partial<Settings>` cho màn hình này, vô tình cho phép sửa cả `id` trong hợp đồng.

**Ứng dụng production** Chọn danh sách trường được sửa trước khi dẫn xuất kiểu patch. Ở ranh giới nhận dữ liệu, xác định cách xử lý trường vắng, `null` và các giá trị hợp lệ như `0`.

### Ví dụ 4: Đọc cấu hình qua annotation, satisfies và assertion

Hợp đồng cho phép giá trị cấu hình của mỗi chế độ là chuỗi hoặc object. So kiểu của từng property sau khi khai báo bảng cấu hình.

```ts run
type Mode = "compact" | "detail";
type Setting = string | { columns: number };
type Config = Record<Mode, Setting>;

const annotated: Config = { compact: "summary", detail: { columns: 3 } };
const checked = { compact: "summary", detail: { columns: 3 } } satisfies Config;
const asserted = { compact: "summary" } as Config;

console.log(typeof annotated.compact, checked.compact.toUpperCase());
console.log(checked.detail.columns, asserted.detail);
```
```output
string SUMMARY
3 undefined
```

`annotated.compact` có kiểu `Setting`, nên phải thu hẹp mới gọi được `toUpperCase()`. `checked.compact` có kiểu `string` và `checked.detail` giữ được cấu trúc có `columns`. `as Config` chấp nhận assertion ở ví dụ này dù object thiếu `detail`. Checker cho phép đọc trường đó với kiểu `Setting`. JavaScript đọc object thật và trả `undefined`.

**Lỗi thường gặp** Dùng `as Config` để làm mất lỗi thiếu key trong bảng cấu hình viết tay.

**Ứng dụng production** Với bảng cấu hình tĩnh có key hữu hạn, dùng `satisfies Record<Mode, Setting>` để bắt key thiếu ngay tại chỗ viết và vẫn để mỗi giá trị giữ kiểu hữu ích cho caller.

### Ví dụ 5: Theo discriminator qua các nhánh trả sớm

Hàm dựng nhãn nhận trạng thái công việc. Cho `count: 0` đi qua nhánh thành công và kiểm điểm cuối của hàm.

```ts run
type Job =
  | { kind: "running" }
  | { kind: "done"; count: number }
  | { kind: "failed"; message: string };

function renderJob(job: Job): string {
  switch (job.kind) {
    case "running": return "Running";
    case "done": return `Imported: ${job.count}`;
    case "failed": return `Failed: ${job.message}`;
    default: {
      const unhandled: never = job;
      throw new Error(`Unexpected job: ${JSON.stringify(unhandled)}`);
    }
  }
}

console.log(renderJob({ kind: "done", count: 0 }));
console.log(renderJob({ kind: "failed", message: "missing header" }));
```
```output
Imported: 0
Failed: missing header
```

Mỗi `case` chọn một kiểu theo `kind`. Sau ba nhánh trả về, `job` ở `default` có kiểu `never`. Thêm `{ kind: "queued" }` vào union rồi chạy `tsc --noEmit` với các cờ ở trên. Dòng gán sang `never` báo lỗi cho tới khi xử lý nhánh mới.

**Lỗi thường gặp** Dùng `default: return "Unknown"` cho union nội bộ, khiến compiler không chỉ ra chỗ quên cập nhật khi thêm trạng thái.

**Ứng dụng production** Dùng kiểm tra này ở mapper trạng thái sang nhãn, icon hoặc mã phản hồi. Với giá trị ngoài hệ thống, định nghĩa đường xử lý phiên bản lạ ngay tại parser.

## comparison

| Cách khai báo | Compiler làm gì | Ưu điểm | Giới hạn | Dùng khi |
|---|---|---|---|---|
| `const value: T = expr` | Kiểm initializer gán được cho `T`. Kiểu khai báo của biến là `T` | Hợp đồng tại nơi khai báo rõ, có thể khai báo rộng để chứa nhiều giá trị | Có thể mất chi tiết của initializer. Kiểu quan sát được còn tùy narrowing | Công bố kiểu cho tham số, biến cấu hình dùng theo hợp đồng chung |
| `expr satisfies T` | Kiểm khả năng gán cho `T`, giữ kiểu kết quả của biểu thức sau contextual typing | Bắt key thiếu hoặc sai kiểu mà caller vẫn đọc được chi tiết | Có thể suy ra kiểu hẹp hơn mức cần nếu giá trị sẽ thay đổi | Bảng handler, bảng label và cấu hình tĩnh |
| `expr as T` | Yêu cầu checker dùng `T` cho biểu thức nếu phép assertion được chấp nhận | Diễn đạt một invariant do hệ thống khác bảo đảm | Có thể che lỗi. Giá trị runtime giữ nguyên | Interop khi có bằng chứng cụ thể mà checker không suy ra được |

| Cách xử lý kiểu | Ưu điểm | Giới hạn | Dùng khi |
|---|---|---|---|
| `unknown` và guard | Buộc kiểm tra trước khi dùng, thực thi được với payload thật | Phải kiểm đủ trường và duy trì logic kiểm | API, file và storage |
| Generic có constraint | Giữ quan hệ giữa các kiểu ở call site | Chữ ký phức tạp thêm nếu quan hệ không cần thiết | Lookup, mapper dùng lại với nhiều shape |
| Utility type | Dẫn xuất hợp đồng nhất quán từ kiểu nguồn | Chỉ đổi kiểu, thường tác động cấp ngoài với utility trên object | Patch nội bộ, chọn trường, lọc thành viên union |

## questions

### Q: TypeScript là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: typescript | project: -

**Ngắn:** TypeScript thêm kiểu tĩnh vào JavaScript. Tôi dùng nó để bắt lỗi về hợp đồng giữa các hàm và module trước khi chạy. Khi sinh JavaScript, thông tin như interface và annotation bị xóa, nên dữ liệu đi vào từ API vẫn cần kiểm tra lúc chạy.

**Sâu:** `interface User` chỉ có ở phía checker, nên `value instanceof User` không hợp lệ. Nếu `User` là class thì có constructor ở runtime, nhưng `instanceof` kiểm quan hệ với prototype theo cơ chế thông thường. Object lấy từ JSON vẫn cần được kiểm nội dung. **Bẫy follow-up.** Code TypeScript có lỗi kiểu vẫn có thể sinh JS, tùy pipeline và tùy chọn như `noEmitOnError`.

### Q: interface và type khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: typescript | project: -

**Ngắn:** Cả hai đều mô tả được shape của object. Tôi dùng `interface` khi cần một hợp đồng object có thể mở rộng qua declaration merging. Với union, tuple hoặc một kiểu tính từ kiểu khác, tôi dùng `type`.

**Sâu:** Hai interface cùng tên trong cùng phạm vi có thể hợp nhất nếu khai báo tương thích. Type alias cùng tên trong một phạm vi gây lỗi khai báo trùng. `interface` có thể `extends` nhiều kiểu object phù hợp, còn type alias có thể kết hợp kiểu bằng `&`. **Bẫy follow-up.** Hai property `id: string` và `id: number` ở hai vế intersection tạo `id: never`. Với interface extends, xung đột kiểu như vậy bị báo ở khai báo. [TypeScript Handbook, Differences Between Type Aliases and Interfaces](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#differences-between-type-aliases-and-interfaces)

### Q: any và unknown khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: typescript | project: -

**Ngắn:** Cả hai nhận được giá trị bất kỳ. Với `any`, tôi có thể gọi method hoặc đọc property mà checker cho qua. Với `unknown`, tôi phải kiểm tra giá trị trước. Tôi thường đặt kiểu `unknown` ở chỗ nhận dữ liệu chưa được xác thực.

**Sâu:** Với `const raw: unknown = JSON.parse(body)`, một lần parse thành công chỉ cho biết cú pháp JSON hợp lệ. Thu hẹp bằng `typeof raw === "string"` cho phép dùng method của chuỗi. Với object, phải kiểm `null`, sự tồn tại và kiểu của trường cần dùng. **Bẫy follow-up.** `raw as User` bỏ qua bước kiểm dữ liệu dù khai báo ban đầu đã dùng `unknown`.

### Q: Generic là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: typescript | project: -

**Ngắn:** Generic cho phép một hàm hoặc kiểu nhận tham số kiểu. Tôi dùng nó khi cần giữ quan hệ qua chữ ký. Ví dụ một hàm bọc kết quả nhận `T` và trả `{ value: T }`, nên bên gọi vẫn biết kiểu chính xác của `value`.

**Sâu:** Với `wrap<T>(value: T): { value: T }`, compiler có thể suy ra `T` từ đối số. Bên trong hàm chỉ dùng được các khả năng mà constraint của `T` bảo đảm. **Bẫy follow-up.** `T extends { id: string }` cho phép đọc `id`, nhưng tự dựng `{ id: "A7" }` chưa đủ để trả `T`, vì `T` của caller có thể đòi thêm trường.

### Q: Type narrowing là gì?
> type: mechanism | difficulty: middle | priority: P0 | skills: typescript | project: -

**Ngắn:** Narrowing là lúc compiler có đủ căn cứ để dùng kiểu cụ thể hơn ở một điểm. Nếu tham số có kiểu `string | number` và nhánh `typeof value === "number"` đã trả về, phần code tiếp theo có thể xử lý `value` như một chuỗi.

**Sâu:** Checker theo đường chạy tới từng lần đọc. Sau phép gán mới, kiểu quan sát được có thể thay đổi. Tại điểm hai nhánh gặp lại, checker xét các khả năng còn đi tới đó. **Bẫy follow-up.** `typeof value === "object"` giữ lại `null` nếu kiểu ban đầu có `null`, vì đó là kết quả `typeof null` trong JavaScript.

### Q: Vì sao truyền biến có trường thừa được, nhưng viết cùng object ngay trong lời gọi lại lỗi?
> type: mechanism | difficulty: middle | priority: P0 | skills: typescript | project: -

**Ngắn:** Kiểu object của TypeScript chủ yếu tương thích theo cấu trúc. Một biến có đủ trường cần thiết thường gán được dù có thêm trường. Với literal viết trực tiếp ở chỗ có kiểu đích, compiler còn kiểm các trường thừa để bắt lỗi như gõ nhầm tên option.

**Sâu:** `use({ id: "A7", region: "APAC" })` có thể bị báo về `region` nếu tham số chỉ yêu cầu `{ id: string }`. `const row = { id: "A7", region: "APAC" }; use(row)` qua được nếu `id` đúng kiểu. **Bẫy follow-up.** Nếu đổi `id` thành số, cả hai đều lỗi vì trường bắt buộc không tương thích.

### Q: Khi khai báo bảng config, satisfies khác annotation và assertion ra sao?
> type: practical | difficulty: middle | priority: P0 | skills: typescript | project: -

**Ngắn:** Với annotation, biến có hợp đồng kiểu tôi khai báo. Tôi dùng `satisfies` khi muốn kiểm bảng khớp hợp đồng và vẫn giữ kiểu riêng của từng giá trị. `as` yêu cầu compiler chấp nhận một cách nhìn khác về biểu thức và có thể che lỗi cấu hình.

**Sâu:** Với `Record<"compact" | "detail", string | { columns: number }>`, annotation có thể khiến đọc `compact` ra union dù initializer truyền chuỗi. `satisfies` kiểm hai key và cho thấy `compact` là `string` trong ví dụ 4. **Bẫy follow-up.** Kiểu đích vẫn có thể định hướng suy luận, ví dụ khiến `[1, 2] satisfies [number, number]` có kiểu tuple thay vì `number[]`.

### Q: Partial và Extract biến đổi kiểu theo cơ chế nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: typescript | project: -

**Ngắn:** `Partial` duyệt từng key rồi thêm dấu tùy chọn vào property. `Extract` đi qua từng thành viên của union và giữ thành viên gán được cho kiểu lọc. Tôi dùng chúng khi muốn hợp đồng mới tự cập nhật theo kiểu gốc.

**Sâu:** `Partial<{ view: { columns: number } }>` làm `view` tùy chọn. Nếu truyền `view`, nó vẫn cần `columns`. `Extract<"new" | "done", "done">` trả `"done"` vì conditional type phân phối qua union. **Bẫy follow-up.** Viết `[T] extends [U]` sẽ so cả union một lần trong ví dụ lọc này.

### Q: Chữ ký nào giúp hàm đọc theo key trả đúng kiểu của từng trường?
> type: practical | difficulty: middle | priority: P0 | skills: typescript | project: -

**Ngắn:** Tôi dùng `readField<T, K extends keyof T>(row: T, key: K): T[K]`. `keyof T` giới hạn key được phép. Phần `T[K]` cho compiler biết kết quả phụ thuộc vào key cụ thể mà bên gọi truyền.

**Sâu:** Nhận `key: keyof T` và trả `T[keyof T]` thường làm gộp kiểu của mọi trường. Thêm `K` riêng giữ liên hệ tại call site. **Bẫy follow-up.** Nếu caller có key kiểu `"id" | "retries"` và cả hai vẫn có thể xảy ra tại lời gọi, kết quả vẫn là `string | number`. Hàm không thể chọn trước kiểu của một key chưa biết.

### Q: Type guard tự viết có thể làm compiler tin nhầm bằng cách nào?
> type: follow-up | difficulty: middle | priority: P1 | skills: typescript | project: -

**Ngắn:** Khi tôi viết `value is Item`, compiler dựa vào chữ ký đó để thu hẹp ở chỗ gọi. Nếu guard chỉ kiểm có trường `id` mà bỏ qua kiểu của `id`, nó vẫn có thể trả `true` cho dữ liệu sai. Tôi sẽ test cả giá trị đúng và các kiểu sai của từng trường được dùng.

**Sâu:** Với `isShortText(x: string | number): x is string` chỉ trả `true` khi `x` là chuỗi dưới năm ký tự, nhánh `else` được checker xem là `number`. Chuỗi dài vẫn rơi vào đó lúc chạy. **Bẫy follow-up.** Nếu điều kiện độ dài là quy tắc nghiệp vụ, thu hẹp `typeof x === "string"` trước rồi kiểm độ dài trong nhánh chuỗi, hoặc cho helper kiểm độ dài trả `boolean`.

### Q: Khi client cũ nhận trạng thái mới từ API, kiểm tra exhaustiveness có đủ không?
> type: production | difficulty: middle | priority: P0 | skills: typescript | project: -

**Ngắn:** `never` bắt chỗ thiếu nhánh theo union lúc build. Nếu API được triển khai trước và gửi một trạng thái mới, client cũ vẫn phải quyết định cách xử lý payload đó. Tôi sẽ kiểm trạng thái ở nơi đọc response, rồi trả lỗi có kiểm soát hoặc hiển thị trạng thái chưa hỗ trợ.

**Sâu:** Thử bản client cũ với fixture có literal mới để kiểm chính sách tương thích, rồi thử thêm literal đó vào union nội bộ để kiểm mapper nào chưa cập nhật. **Bẫy follow-up.** Mở discriminator thành `string` chấp nhận nhiều input hơn nhưng làm mất khả năng kiểm bao quát bằng union literal. Nếu cần fallback, mô hình hóa một nhánh riêng như `{ kind: "unsupported"; rawKind: string }` sau khi parse.

## cases

### Case: Tên tuyến giao hàng dạng số làm lỗi bước dựng nhãn
> group: reliability | tech: typescript | priority: P0 | project: -

#### Scenario
Case minh họa: UI hiển thị tên tuyến từ một tài liệu JSON. Các bản ghi cũ dùng chuỗi, một bản ghi lỗi chứa `28` ở trường `name`.

#### Symptom
Payload hợp lệ in `NORTH`. Với payload lỗi, UI dừng khi gọi `toUpperCase()` và lần theo thông báo chỉ thấy `TypeError` ở formatter.

#### Root Cause
Hàm đọc JSON dùng `as Route` ngay sau parse. Assertion đổi kiểu được thấy trong editor. Runtime vẫn đưa số vào formatter.

#### Reproduction
Chạy hai block như hai file độc lập. Mỗi file thử payload hợp lệ trước, rồi payload có `name: 28`. Case này bắt lỗi tại caller để giữ cả hai lần chạy trong cùng fixture.

#### Debugging
Dừng ngay sau `JSON.parse()` và kiểm `typeof` của trường `name` trong lượt thứ hai. Đối chiếu với kiểu `string` khi hover ở lệnh gọi formatter.

#### Tools
Node.js, breakpoint tại hàm đọc JSON và `tsc --noEmit --strict --target ES2022` để kiểm cả hai bản.

#### Solution
Giữ kết quả parse ở `unknown`. Kiểm object và `name` tại biên đọc dữ liệu. Ném lỗi chỉ rõ trường sai trước khi formatter được gọi.

#### Code Before
```ts run
type Route = { name: string };

function parseRoute(json: string): Route {
  return JSON.parse(json) as Route;
}

for (const json of ['{"name":"north"}', '{"name":28}']) {
  try {
    console.log(parseRoute(json).name.toUpperCase());
  } catch (error) {
    console.log(error instanceof TypeError ? "TypeError" : String(error));
  }
}
```
```output
NORTH
TypeError
```

#### Code After
```ts run
type Route = { name: string };

function parseRoute(json: string): Route {
  const raw: unknown = JSON.parse(json);
  if (typeof raw === "object" && raw !== null && "name" in raw && typeof raw.name === "string") {
    return { name: raw.name };
  }
  throw new Error("route.name must be a string");
}

for (const json of ['{"name":"north"}', '{"name":28}']) {
  try {
    console.log(parseRoute(json).name.toUpperCase());
  } catch (error) {
    console.log(error instanceof TypeError ? "TypeError" : String(error));
  }
}
```
```output
NORTH
Error: route.name must be a string
```

#### Trade-off
Parser viết tay gọn với một trường. Khi hợp đồng nhiều tầng, duy trì riêng runtime schema và kiểu tĩnh dễ lệch nhau. Có thể suy kiểu từ schema nếu thư viện và luồng build hỗ trợ.

#### Prevention
Thử fixture `null`, thiếu `name`, `name` là số và `name` là chuỗi tại chính điểm đọc response. Kiểm error path của UI với dữ liệu bị từ chối.

#### Interview Answer
Tôi sẽ giữ nguyên payload lỗi và dừng ở chỗ parse. Compiler thấy `name` là chuỗi vì có `as Route`, còn dữ liệu thật là số. Tôi đưa kiểm tra vào parser để UI nhận tên hợp lệ hoặc một lỗi chỉ đúng trường, rồi chạy lại cả hai payload.

### Case: Form gửi yêu cầu tắt thông báo nhưng thiết lập vẫn bật
> group: state | tech: typescript | priority: P0 | project: -

#### Scenario
Case minh họa: Có một form lưu một phần thiết lập. Patch vắng `notify` nghĩa là giữ giá trị cũ. Patch có `notify: false` nghĩa là tắt.

#### Symptom
Từ thiết lập `true`, gửi `false` vẫn lưu `true`. Gửi patch rỗng rồi đọc lại cũng được `true`, nên hai hành động khác nhau cho cùng kết quả.

#### Root Cause
Điều kiện `if (patch.notify)` xét truthiness. Cả `undefined` khi thiếu trường và `false` khi tắt đều đi qua nhánh giữ giá trị cũ.

#### Reproduction
Bắt đầu từ cùng cấu hình `notify: true` cho từng lời gọi, rồi thử `{}`, `{ notify: false }` và `{ notify: true }` theo thứ tự của fixture.

#### Debugging
Xem `patch.notify` tại `if` với patch tắt. Giá trị nhận đúng là `false`. Theo tiếp đường chạy để xác nhận phép gán bị bỏ qua.

#### Tools
Node.js, breakpoint có điều kiện `patch.notify === false` và fixture cho cả ba trường hợp cập nhật.

#### Solution
Đổi guard sang `patch.notify !== undefined`. Theo hợp đồng nội bộ này, `undefined` được xử lý như trường vắng và cả hai giá trị boolean đều đi vào nhánh ghi.

#### Code Before
```ts run
type Preferences = { notify: boolean };

function update(current: Preferences, patch: Partial<Preferences>): Preferences {
  if (patch.notify) return { notify: patch.notify };
  return current;
}

const current = { notify: true };
const patches = [{}, { notify: false }, { notify: true }];
for (const patch of patches) console.log(update(current, patch).notify);
```
```output
true
true
true
```

#### Code After
```ts run
type Preferences = { notify: boolean };

function update(current: Preferences, patch: Partial<Preferences>): Preferences {
  if (patch.notify !== undefined) return { notify: patch.notify };
  return current;
}

const current = { notify: true };
const patches = [{}, { notify: false }, { notify: true }];
for (const patch of patches) console.log(update(current, patch).notify);
```
```output
true
false
true
```

#### Trade-off
Kiểm giá trị ngắn gọn khi trường vắng và giá trị `undefined` có cùng ý nghĩa. Nếu nghiệp vụ phân biệt hai trường hợp, hợp đồng phải xét sự hiện diện của key. `exactOptionalPropertyTypes` hỗ trợ kiểm phép gán ở phía TypeScript.

#### Prevention
Với mỗi thiết lập boolean, kiểm cả thao tác bật, tắt và bỏ trường. Khi review truthiness guard trên dữ liệu patch, đối chiếu các giá trị hợp lệ nhưng falsy như `false`, `0` và chuỗi rỗng.

#### Interview Answer
Tôi sẽ xem giá trị đến hàm lưu trước. Ở đây `false` đã được gửi đúng, nhưng điều kiện truthy làm bỏ qua phép cập nhật. Kiểm `undefined` giữ được hành vi của patch rỗng và vẫn cho `false` ghi xuống.

### Case: Trạng thái chờ kiểm tra bị báo hoàn tất
> group: state | tech: typescript | priority: P0 | project: -

#### Scenario
Case minh họa: Chức năng nhập danh mục thêm trạng thái `review` vào union khi có dòng cần người dùng kiểm tra lại. Mapper badge vẫn là bản cũ.

#### Symptom
Badge hiện `Completed` dù công việc đang chờ kiểm tra. Bản ghi thực sự `done` cũng mang nhãn đó, nên QA nhầm hai trạng thái.

#### Root Cause
Mapper liệt kê mỗi `running` rồi dùng `default` cho mọi nhánh còn lại. `review` đi vào một nhánh hợp lệ và nhánh này trả `string`, nên compiler không báo lỗi.

#### Reproduction
Chạy fixture với `running`, `done` và `review`. Sau khi chạy bản sửa, tạm bỏ nhánh `review` trên bản sao thử nghiệm và chạy `tsc --noEmit --strict --target ES2022` để thấy diagnostic ở phép gán `never`.

#### Debugging
Dừng ở `switch` với `state.kind === "review"`. Xác nhận `review` đã đến mapper và theo đường chạy đến giá trị trả về mặc định.

#### Tools
Breakpoint lúc mapper chạy, fixture bảng trạng thái và kiểm kiểu bằng `tsc --noEmit`.

#### Solution
Tách `done` và `review` thành nhánh rõ ràng. Dùng `never` ở `default` để lần thêm trạng thái sau báo lỗi tại mapper.

#### Code Before
```ts run
type ImportState = { kind: "running" } | { kind: "done" } | { kind: "review" };

function badge(state: ImportState): string {
  switch (state.kind) {
    case "running": return "Running";
    default: return "Completed";
  }
}

console.log(badge({ kind: "running" }));
console.log(badge({ kind: "done" }));
console.log(badge({ kind: "review" }));
```
```output
Running
Completed
Completed
```

#### Code After
```ts run
type ImportState = { kind: "running" } | { kind: "done" } | { kind: "review" };

function badge(state: ImportState): string {
  switch (state.kind) {
    case "running": return "Running";
    case "done": return "Completed";
    case "review": return "Needs review";
    default: {
      const unhandled: never = state;
      throw new Error(`Unhandled state: ${JSON.stringify(unhandled)}`);
    }
  }
}

console.log(badge({ kind: "running" }));
console.log(badge({ kind: "done" }));
console.log(badge({ kind: "review" }));
```
```output
Running
Completed
Needs review
```

#### Trade-off
Mỗi mapper phải có quyết định cho từng trạng thái. Nếu nhiều nhánh đúng là dùng chung nhãn, có thể nhóm các `case` rồi viết một lần `return`. Giá trị từ API vẫn cần được chuyển thành kiểu miền ở bước parse.

#### Prevention
Khi thêm giá trị vào union, chạy kiểm kiểu và test badge cho giá trị mới. Bật bước `tsc --noEmit` trong pipeline nếu bước build chỉ chuyển đổi cú pháp.

#### Interview Answer
Tôi sẽ lần theo `kind` ở mapper. `review` đến đúng nơi nhưng rơi vào `default` mang nhãn hoàn tất. Tôi xử lý rõ cả `done` và `review`, rồi đặt phép gán `never` ở cuối để lần thêm trạng thái tiếp theo compiler chỉ ra chỗ cần cập nhật.

### Case: File xuất danh mục có thêm cột ghi chú bản nháp
> group: data-consistency | tech: typescript | priority: P0 | project: -

#### Scenario
Case minh họa: Tác vụ xuất JSON chỉ được ghi `id` và `label`. Object của màn hình soạn thảo có `draftNote` dùng cho preview cục bộ.

#### Symptom
Trong editor, kết quả của hàm serialize được mô tả bằng kiểu bỏ `draftNote`. File thực tế vẫn chứa key này, nên bộ nhập danh mục từ chối bản ghi vì cột lạ.

#### Root Cause
`Omit` thay đổi kiểu trả về. `return row` được chấp nhận vì kiểu của `row` có đủ trường yêu cầu. Hàm trả chính object đầu vào. Với object thường trong ví dụ này, `JSON.stringify` xét các trường khả liệt kê thuộc chính object và có key dạng chuỗi, trong đó có `draftNote`.

#### Reproduction
Chạy hai block độc lập với cùng một `row`. So chuỗi JSON và xác nhận `row.draftNote` vẫn dùng được ở màn hình soạn thảo sau cả hai lượt.

#### Debugging
Dừng trong `toExport`. Dùng `Object.keys(row)` để xem các key còn trên object. Chạy từng bước để xem hàm trả chính `row` hay tạo object mới.

#### Tools
Node.js, debugger và assertion lên tập key của giá trị đã serialize.

#### Solution
Dựng object xuất từ hai trường mà định dạng cho phép ngay trong mapper. Giữ nguyên `Omit` làm hợp đồng kiểu ở chữ ký hiện tại.

#### Code Before
```ts run
type DraftRow = { id: string; label: string; draftNote: string };
type ExportRow = Omit<DraftRow, "draftNote">;

function toExport(row: DraftRow): ExportRow {
  return row;
}

const row = { id: "A7", label: "Shelf", draftNote: "check label" };
console.log(JSON.stringify(toExport(row)));
console.log(row.draftNote);
```
```output
{"id":"A7","label":"Shelf","draftNote":"check label"}
check label
```

#### Code After
```ts run
type DraftRow = { id: string; label: string; draftNote: string };
type ExportRow = Omit<DraftRow, "draftNote">;

function toExport(row: DraftRow): ExportRow {
  return { id: row.id, label: row.label };
}

const row = { id: "A7", label: "Shelf", draftNote: "check label" };
console.log(JSON.stringify(toExport(row)));
console.log(row.draftNote);
```
```output
{"id":"A7","label":"Shelf"}
check label
```

#### Trade-off
Mapper cấp phát thêm object cho mỗi dòng và cần đổi khi thêm cột xuất. Với định dạng ổn định, khai báo kiểu `ExportRow` theo danh sách trường được phép bằng `Pick` hoặc kiểu DTO riêng để việc thêm cột nháp sau này không tự mở rộng hợp đồng xuất.

#### Prevention
Test tập key từ JSON đầu ra, bao gồm cả trường được phép và điều kiện loại trường nháp. Đưa thêm một trường chưa biết vào fixture để kiểm rằng mapper vẫn giữ tập key hai phần tử.

#### Interview Answer
Tôi sẽ xem ngay JSON đã xuất. `Omit` khiến editor chỉ thấy hai trường, còn hàm vẫn trả object có ghi chú. Tôi dựng object với `id` và `label`, rồi kiểm lại file để xác nhận tập key đúng và dữ liệu nháp vẫn còn ở màn hình.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| TypeScript | Technical Skills + Experience | Smart Exchange | Phát triển frontend Vue 3 và TypeScript, gồm dashboard amCharts với dải dự báo AI-vote và cấu hình lưu theo cặp tiền tệ. | Có minh chứng dự án | Dẫn chứng khi nói mình đã dùng TypeScript ở frontend. Kiến thức bổ trợ phỏng vấn gồm parse ở ranh giới API, generic có constraint và kiểm đủ nhánh. Nếu được hỏi một ví dụ từ dự án về những kỹ thuật đó, chỉ kể chi tiết thực tế mình nhớ. |

## english

### EN: When can a class instance match an interface it never declares?

**VI:** Khi nào một instance của class tương thích với interface mà class không khai báo implement?

**Answer:** It can match when it has the required properties with compatible types. For a simple public interface, the compiler checks those properties.

**Answer VI:** Instance có thể tương thích khi có các trường bắt buộc với kiểu phù hợp. Với interface đơn giản chỉ có trường public, compiler kiểm tra các trường đó.

**Vocabulary:** instance /ˈɪnstəns/ đối tượng được tạo từ class, required /rɪˈkwaɪɚd/ bắt buộc

**Grammar:** `When + mệnh đề` trong `when it has the required properties` diễn tả điều kiện.

### EN: Where would you check the shape of an API response?

**VI:** Bạn sẽ kiểm tra cấu trúc response API ở đâu?

**Answer:** I would check the response where the app reads it. I would start with `unknown` and check the fields before I use them.

**Answer VI:** Tôi sẽ kiểm response ngay tại chỗ ứng dụng đọc nó. Tôi sẽ bắt đầu với `unknown` và kiểm các trường trước khi dùng.

**Vocabulary:** response /rɪˈspɑns/ phản hồi, field /fild/ trường dữ liệu

**Grammar:** `Before + mệnh đề` trong `before I use them` chỉ thứ tự thực hiện.

### EN: How can a generic keep the link between a key and its value?

**VI:** Generic giữ liên hệ giữa một key và giá trị của key đó bằng cách nào?

**Answer:** I can use one type parameter for the object and another for the key. When the caller picks a key, the return type follows that key.

**Answer VI:** Tôi có thể dùng một tham số kiểu cho object và một tham số khác cho key. Khi caller chọn một key, kiểu trả về đi theo key đó.

**Vocabulary:** parameter /pəˈræmətɚ/ tham số, return /rɪˈtɝn/ trả về

**Grammar:** `One … and another …` nói về hai đối tượng riêng trong cùng một nhóm.

### EN: What does Partial do to a nested object type?

**VI:** `Partial` tác động thế nào đến một kiểu object lồng nhau?

**Answer:** It makes the top-level fields optional. If I pass a nested object, its required fields still need to be present.

**Answer VI:** Nó làm các trường cấp ngoài thành tùy chọn. Nếu tôi truyền một object lồng, các trường bắt buộc của object đó vẫn phải có.

**Vocabulary:** nested /ˈnɛstɪd/ lồng nhau, optional /ˈɑpʃənəl/ tùy chọn

**Grammar:** `If + hiện tại đơn` trong `if I pass a nested object` nêu điều kiện áp dụng.

### EN: Why might you use satisfies for a table of labels?

**VI:** Vì sao bạn có thể dùng `satisfies` cho một bảng nhãn?

**Answer:** It can check that the table has every required key. I can still use the type of each value when I read it later.

**Answer VI:** Nó có thể kiểm bảng có đủ key bắt buộc. Khi đọc về sau, tôi vẫn có thể dùng kiểu của từng giá trị.

**Vocabulary:** satisfy /ˈsætəsˌfaɪ/ thỏa mãn, label /ˈleɪbəl/ nhãn

**Grammar:** `Every + danh từ số ít` dùng để nói tới từng phần tử, như `every required key`.

### EN: How would you tell a missing option from a false value?

**VI:** Bạn phân biệt một tùy chọn bị thiếu với giá trị `false` thế nào?

**Answer:** If `undefined` means the option is missing, I can compare the value directly with `undefined`. This lets me keep `false` as a valid value.

**Answer VI:** Nếu `undefined` có nghĩa là tùy chọn bị thiếu, tôi có thể so sánh trực tiếp giá trị với `undefined`. Như vậy tôi vẫn giữ được `false` làm giá trị hợp lệ.

**Vocabulary:** compare /kəmˈpɛr/ so sánh, valid /ˈvælɪd/ hợp lệ

**Grammar:** `Let + tân ngữ + động từ nguyên mẫu` trong `lets me keep` diễn tả việc cho phép.

### EN: What happens to a never check when you add a union member?

**VI:** Kiểm tra bằng `never` sẽ ra sao khi bạn thêm một thành viên vào union?

**Answer:** The compiler reports an error if the new case can reach the `never` check. I then add a branch for that case.

**Answer VI:** Compiler báo lỗi nếu trường hợp mới đi được tới chỗ kiểm `never`. Sau đó tôi thêm một nhánh cho trường hợp ấy.

**Vocabulary:** union /ˈjunjən/ hợp kiểu, branch /bræntʃ/ nhánh

**Grammar:** `Can + động từ nguyên mẫu` trong `can reach` nói về khả năng xảy ra.

## quick-review

### Key concepts

- TypeScript chủ yếu xét cấu trúc. Literal viết trực tiếp ở vị trí có kiểu đích còn có thể bị excess property check.
- `unknown` buộc kiểm tra trước khi đọc hoặc gọi. `any` cho phép bỏ qua các kiểm tra đó. `never` biểu diễn trường hợp không có giá trị hợp lệ theo kiểu.

### Mechanisms

- `K extends keyof T` giới hạn key. `T[K]` giữ kiểu giá trị theo key được truyền tại lần gọi.
- Mapped type duyệt key. Conditional type có tham số kiểu đứng trực tiếp bên trái `extends` phân phối qua union.
- Narrowing theo guard và đường chạy. Sau một `return`, kiểu ở câu kế tiếp chỉ xét nhánh còn đến được.

### Common mistakes

- Dùng `as` thay cho kiểm JSON, hoặc dùng `satisfies` với kỳ vọng nó sẽ xác thực object khi ứng dụng chạy.
- Dùng `if (x)` để nhận biết trường vắng dù `false`, `0` hay `""` có ý nghĩa.
- Dùng `Omit` hoặc `Readonly` rồi suy ra object đã bị xóa trường hoặc bị khóa ghi khi chạy.

### Production solutions

- Parse dữ liệu ngoài từ `unknown` và test payload sai ngay ở điểm nhận.
- Dựng object xuất theo tập trường đã công bố và test chính JSON sinh ra.
- Kiểm bao quát bằng `never` cho trạng thái nội bộ. Chạy kiểm kiểu riêng khi build chỉ transpile.

### Interview keywords

- Structural assignability, excess property check, type erasure, contextual typing, indexed access, discriminant, exhaustiveness.

### Câu hỏi đào sâu

- Một helper lọc dùng `x is string` nhưng loại cả chuỗi rỗng sẽ làm checker suy sai gì ở nhánh `false`?
- Với `config.enabled?: boolean`, hợp đồng cần gì nếu vắng key, có key với `undefined` và có key với `false` mang ba ý nghĩa khác nhau?
