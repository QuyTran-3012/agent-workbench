Khi thêm một màn hình, bạn đặt logic ở đâu để kiểm soát những module bị ảnh hưởng? Bài này dùng các thay đổi về hợp đồng API và luồng nghiệp vụ để so sánh layered với feature-based. Đây là cách đi sâu vào phần kiến trúc frontend ghi trong CV, từ quyết định tổ chức code đến quy tắc import có thể kiểm tra khi review.

## objectives

- Vẽ được đồ thị import và chỉ ra module sở hữu mỗi quy tắc nghiệp vụ.
- So sánh hai cách tổ chức dựa trên những file thường phải sửa cùng nhau.
- Thiết kế được public API nhỏ cho một feature và nhận ra dependency xuyên qua phần nội bộ.
- Chọn được chỗ nối hai feature và đặt hành vi cấp route đúng chỗ.
- Đề xuất được một bước di chuyển có thể kiểm chứng trong codebase đang chạy.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| architecture | /ˈɑrkəˌtɛktʃɚ/ | kiến trúc | Cách phân trách nhiệm và đặt quy tắc phụ thuộc trong hệ thống |
| layer | /ˈleɪɚ/ | tầng | Nhóm code theo trách nhiệm kỹ thuật như trình bày hoặc truy cập dữ liệu |
| feature | /ˈfitʃɚ/ | tính năng | Nhóm code phục vụ một khả năng nghiệp vụ có chủ sở hữu |
| boundary | /ˈbaʊndəri/ | ranh giới | Chỗ quy định điều gì caller được dùng và dữ liệu nào được đi qua |
| dependency | /dɪˈpɛndənsi/ | phụ thuộc | Module cần hợp đồng hoặc giá trị do module khác cung cấp |
| cohesion | /koʊˈhiʒən/ | độ gắn kết | Mức độ những phần trong một module phục vụ cùng một mục đích |
| coupling | /ˈkʌplɪŋ/ | mức ràng buộc | Mức độ một thay đổi buộc các module khác phải đổi theo |
| entry point | /ˈɛntri ˌpɔɪnt/ | điểm vào | Đường dẫn mà caller được phép dùng để tiếp cận module |
| contract | /ˈkɑntrækt/ | hợp đồng | Dữ liệu, hành vi và lỗi mà hai bên cam kết với nhau |
| adapter | /əˈdæptɚ/ | bộ chuyển đổi | Chuyển hợp đồng của hệ thống bên ngoài sang hợp đồng phía trong |
| transitive | /ˈtrænsətɪv/ | bắc cầu | Quan hệ qua một hoặc nhiều cạnh trung gian của đồ thị phụ thuộc |
| orchestration | /ˌɔrkəˈstreɪʃən/ | điều phối | Chọn thứ tự và điều kiện gọi các thao tác thuộc nhiều module |

## fundamentals

### WHAT: Hai trục tổ chức code frontend

Trong frontend, kiến trúc quyết định module nào sở hữu dữ liệu và hành vi, caller được dựa vào hợp đồng nào, và dependency được phép đi theo chiều nào. Layered tổ chức theo trách nhiệm kỹ thuật. Chẳng hạn, trong một công cụ CRUD, `screens/` dùng `services/`, còn service dùng `data/` để đọc và ghi. Feature-based tổ chức theo khả năng nghiệp vụ, chẳng hạn `inventory/` và `procurement/`. Mỗi feature có thể giữ UI, logic và adapter riêng. Có thể chia tầng bên trong từng feature nếu code đủ lớn để hưởng lợi.

### WHY: Hợp đồng quyết định phạm vi phải sửa

Giả sử API kho đổi `available_units` thành `available`. Nếu ba màn đọc thẳng payload, cả ba phải biết schema mới. Nếu một module sở hữu việc chuyển payload sang kiểu `StockSummary`, các màn có thể giữ nguyên khi hợp đồng nghiệp vụ vẫn vậy. Đổi tên thư mục chỉ giúp tìm file. Việc thu hẹp phạm vi sửa đến từ chủ sở hữu rõ ràng và một hợp đồng mà caller thực sự dùng.

### HOW: Đặt ranh giới trước, đặt tên thư mục sau

Lấy hai việc có khả năng xảy ra, ví dụ đổi cách tính tồn khả dụng và đổi HTTP client. Xác định quy tắc nào phải đổi cùng nhau, rồi chọn chiều import. Trong một cấu trúc kết hợp, route có thể dùng public API của các feature. Feature dùng tiện ích kỹ thuật ở `shared/`. `shared/` có caller từ nhiều nơi nên giữ độc lập với route và nghiệp vụ riêng. Giao tiếp giữa hai feature có thể qua public API nếu phụ thuộc một chiều, ổn định và có lý do rõ. Nếu thứ tự gọi xuất phát từ một luồng cụ thể, đặt điều phối ở module sở hữu luồng.

Public API là danh sách export và cam kết cho caller, gồm kiểu input/output, ý nghĩa dữ liệu, lỗi và side effect có thể quan sát. Entry point giúp mọi người import đúng chỗ. Bên trong feature vẫn có thể import file nội bộ trực tiếp. Với một thư mục cùng app, `index.ts` tự nó chỉ cung cấp một điểm vào. Cần kiểm tra đường import đã phân giải nếu muốn cấm deep import qua cả alias lẫn đường tương đối.

### Khi nào dùng, khi nào không

- Chọn layered cho vài màn CRUD có cùng mô hình, cùng chính sách xử lý và thay đổi thường đi theo tầng. Một đợt đổi client hoặc quy tắc chuyển lỗi có một chỗ rõ để sửa. Chi phí tăng nếu mỗi thay đổi nghiệp vụ lại phải đi qua nhiều thư mục lớn.
- Chọn feature-based khi các luồng có từ vựng, quy tắc và nhịp thay đổi khác nhau. Đặt phần thường đổi cùng nhau cạnh nhau. Chấp nhận một feature có thể chỉ cần vài file, và giữ hạ tầng dùng chung đủ nhỏ.
- Với code đang chạy, chuyển từng luồng có căn cứ từ lịch sử thay đổi. Giữ entry point cũ làm cầu nối trong lúc chuyển caller. Đo số caller cần biết chi tiết nội bộ trước và sau.

### Hiểu lầm thường gặp

- Component tree mô tả UI đang được ghép thế nào. Đồ thị import mô tả dependency của mã nguồn. Quan hệ component, props và Hook xem bài 2.3.
- `import type` có thể loại một cạnh ở runtime JavaScript. Caller TypeScript vẫn phải biết kiểu ở module đích và có thể bị ảnh hưởng khi kiểu đổi.
- Đưa file vào `shared/` chỉ có ích khi phần đó có hợp đồng phù hợp với tất cả caller. Hai tên giống nhau ở hai nghiệp vụ có thể cần phát triển riêng.

## internals

Xét màn tạo phiếu nhập cần đọc tồn kho rồi gửi đề xuất mua. Luồng chạy là phiếu nhập gọi chức năng kiểm tra tồn và gọi chức năng tạo đề xuất. Đồ thị code có thể cho thấy cả hai lời gọi xuất phát từ module điều phối, trong khi hai feature vẫn phát triển độc lập.

| Bước | Module chịu trách nhiệm | Hành vi kiểm được |
|---|---|---|
| 1. Nối luồng | Màn phiếu nhập hoặc module workflow của màn | Import thao tác công khai của inventory và procurement |
| 2. Đọc và chuyển payload | Adapter của inventory | Chuyển tên trường và đơn vị từ hợp đồng backend, từ chối dữ liệu sai theo hợp đồng đã chọn |
| 3. Trả tồn khả dụng | Inventory | Entry point trả kiểu `StockSummary` tính theo đơn vị sản phẩm |
| 4. Quyết định tiếp | Workflow phiếu nhập | Dùng tồn khả dụng để quyết định có gửi đề xuất, giữ quy tắc riêng của luồng ở đây |
| 5. Gửi đề xuất | Procurement | Nhận input công khai rồi chuyển sang request của mình |

Để kiểm chiều phụ thuộc, bắt đầu ở một câu `import` hoặc một re-export. Dùng resolver đúng với cấu hình dự án để tìm file thật, sau đó phân loại cạnh theo module sở hữu hai đầu. Cạnh từ route tới entry point hợp lệ khác với cạnh route tới file nội bộ. Kiểm cả re-export và các đường có thể bắc cầu qua `shared/`. Test hành vi public API và kiểm đồ thị giải hai câu hỏi khác nhau. Test hành vi bắt trường hợp dữ liệu chuyển sai, còn kiểm đồ thị bắt caller vừa mở một đường đi vào phần nội bộ.

Trong một số thiết kế, use case khai báo hợp đồng đọc dữ liệu theo nhu cầu của nó. Adapter triển khai kiểu hợp đồng ấy và nơi khởi tạo truyền adapter vào. Khi chạy, use case gọi adapter. Khi đọc mã nguồn, hợp đồng nằm phía use case và adapter có thể import kiểu đó. Chiều lời gọi lúc chạy và chiều phụ thuộc mã nguồn vì vậy có thể khác nhau. Đặt thêm interface khi có lý do cụ thể như cô lập I/O để kiểm thử hoặc hỗ trợ hai adapter có cùng hợp đồng.

### Mô hình đơn giản hóa và implementation thực tế

Một hộp trong sơ đồ đại diện cho một nhóm file. JavaScript và TypeScript không quy định thư mục tên `features` phải có ranh giới riêng. Entry point là quy ước trong cùng app, còn package có thể công bố subpath qua trường `exports` nếu công cụ phân giải hỗ trợ. Với đường dẫn nội bộ, bộ kiểm import trong CI cần hiểu alias của dự án. `import type` bị xóa khi phát JS, nhưng vẫn có ý nghĩa với type checker. Cơ chế đóng gói nhiều package xem bài 6.4. [TypeScript Modules Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html)

## workflow

```graph
title: Chiều import trong luồng phiếu nhập
row: page[Route phiếu nhập]
row: flow[Workflow phiếu nhập]
row: stock[Public API tồn kho] | purchasing[Public API mua hàng]
row: stockapi[Adapter tồn kho] | buyapi[Adapter mua hàng]
row: http[HTTP client dùng chung]
page -> flow: gọi luồng của màn
flow -> stock: hỏi tồn khả dụng
flow -> purchasing: gửi đề xuất khi thiếu
stock -> stockapi: chuyển dữ liệu nguồn
purchasing -> buyapi: gửi yêu cầu
stockapi -> http: gửi request
buyapi -> http: gửi request
```

Mỗi mũi tên đi từ bên import đến module mà nó sử dụng. Khi chạy, kết quả đi ngược về phía caller. Khi thêm một route kiểm kho, bắt đầu từ API tồn kho và chỉ nối thêm workflow nếu route mới thực sự điều phối nhiều thao tác. Khi backend đổi cách biểu diễn số lượng, theo cạnh tới adapter để xác định nơi cần đổi và chạy lại test của entry point.

## code

### Ví dụ 1: Layered cho công cụ CRUD dùng một cách ánh xạ dữ liệu

Hai màn hình đọc cùng một tài nguyên. Block gom các tầng vào một file để chạy thử. Tên hàm chỉ ra trách nhiệm có thể tách thành file khi tích hợp.

```ts run
type TagRow = { tag_id: string; display_name: string };
type ReadTags = () => Promise<TagRow[]>;

function makeTagService(readTags: ReadTags) {
  return async () => {
    const rows = await readTags();
    return rows.map(row => ({ id: row.tag_id, label: row.display_name }));
  };
}

const listTags = makeTagService(async () => [
  { tag_id: "t1", display_name: "Fragile" },
]);
const tags = await listTags();
console.log("table:", tags.map(tag => tag.label).join(", "));
console.log("picker:", tags.map(tag => tag.id + "=" + tag.label).join(", "));
```
```output
table: Fragile
picker: t1=Fragile
```

Adapter giả trả dữ liệu nguồn. Service ánh xạ một lần trong ví dụ, rồi hai caller dùng cùng hợp đồng `id` và `label`. Nếu hai màn gọi service riêng, chúng dùng chung cách ánh xạ, còn số lần đọc dữ liệu tùy cách caller tổ chức.

**Lỗi thường gặp** Cho picker đọc thẳng `tag_id` để tiết kiệm một lần sửa file. Khi backend đổi tên field, màn đó vẫn phải cập nhật.

**Ứng dụng production** Với vài màn cùng dùng tài nguyên và cùng semantics, một service theo tài nguyên giữ việc mapping ở đúng một nơi.

### Ví dụ 2: Chọn những export caller được dùng

Lưu hai file theo đường dẫn ở đầu từng block, với `preview.mjs` nằm cạnh thư mục `inventory`. Chạy `node preview.mjs` từ thư mục chứa file đó.

```js
// inventory/index.mjs
function countUnits(packs, unitsPerPack) {
  return packs * unitsPerPack;
}

export function describeStock(entry) {
  return { sku: entry.sku, availableUnits: countUnits(entry.packs, 12) };
}
```

```js
// preview.mjs
import { describeStock } from "./inventory/index.mjs";

const stock = describeStock({ sku: "BX", packs: 3 });
console.log(stock.sku, stock.availableUnits);
```

Kết quả là `BX 36`. Caller dùng thao tác nghiệp vụ. `countUnits` nằm trong cùng module và không có tên export. Nếu chuyển nó ra một file để hai phần bên trong inventory dùng chung, có thể export ở file đó rồi giữ nó ngoài API công khai. Lúc ấy quy tắc import cấp thư mục mới quyết định caller khác có được vào file phụ hay không.

**Lỗi thường gặp** Dùng `export *` cho mọi file trong thư mục. Một helper đang thử nghiệm có thể trở thành API mà caller tưởng được cam kết.

**Ứng dụng production** Khi review thay đổi, so danh sách export và các invariant của kiểu trả về, như số lượng luôn tính theo sản phẩm lẻ.

### Ví dụ 3: Đặt luồng liên tính năng ở caller sở hữu quyết định

Màn phiếu nhập chỉ tạo đề xuất cho phần thiếu. Hai hàm bên ngoài được truyền vào để thử thứ tự gọi mà không cần server.

```ts run
type ReadAvailable = (sku: string) => Promise<number>;
type SuggestPurchase = (sku: string, units: number) => Promise<void>;

async function planReceipt(
  sku: string,
  requested: number,
  readAvailable: ReadAvailable,
  suggest: SuggestPurchase,
) {
  const missing = requested - await readAvailable(sku);
  if (missing > 0) await suggest(sku, missing);
  return Math.max(0, missing);
}

const suggest: SuggestPurchase = async (sku, units) => {
  console.log("suggest:", sku, units);
};
console.log("shortage:", await planReceipt("A7", 8, async () => 5, suggest));
console.log("shortage:", await planReceipt("A7", 8, async () => 10, suggest));
```
```output
suggest: A7 3
shortage: 3
shortage: 0
```

Workflow đợi kết quả tồn, tính phần thiếu rồi mới gọi thao tác ghi. Trong sơ đồ, module workflow import hai thao tác công khai. Ví dụ truyền chúng qua tham số để thử thứ tự gọi. Một tính năng chỉ đọc tồn có thể dùng API inventory độc lập. Nếu đề xuất cần tính nhất quán với tồn kho tại thời điểm ghi, backend phải kiểm lại điều kiện. Quy trình UI này chỉ dùng giá trị đã đọc.

**Lỗi thường gặp** Cho hàm đọc tồn tự gọi thao tác mua khi số lượng thấp. Mọi caller chỉ muốn xem tồn cũng bị kéo vào hành vi ghi.

**Ứng dụng production** Kiểm thử tồn đủ, tồn thiếu và backend từ chối ghi ngay tại workflow. Mỗi feature giữ test riêng cho hợp đồng đọc hoặc ghi.

## comparison

| Cách tổ chức | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Layered toàn app | Một đường đi rõ qua các trách nhiệm kỹ thuật, dễ tìm quy tắc chung | Một thay đổi nghiệp vụ lớn có thể rải qua nhiều thư mục | Công cụ nội bộ có vài màn CRUD trên cùng dữ liệu và vòng đời |
| Feature-based | Các file thường đổi cùng nhau nằm gần nhau, dễ gán quyền sở hữu | Cần quyết định chỗ nối luồng và chặn import nội bộ. Các feature có thể lặp lại phần hạ tầng | Các nghiệp vụ thay đổi độc lập hoặc có nhiều nhóm phụ trách |
| Feature chứa tầng nhỏ | Giữ ranh giới nghiệp vụ và vẫn tách được I/O với quy tắc trong một feature | Tạo đủ thư mục cho mọi feature nhỏ làm việc điều hướng tốn công | Feature lớn có nhiều adapter hoặc bước xử lý đáng kiểm độc lập |
| Module dùng chung theo trách nhiệm hạ tầng | Giảm việc lặp lại logic HTTP hoặc xử lý format ổn định | Chính sách đặt nhầm trong đó lan đến tất cả caller | Nhiều luồng có cùng hợp đồng kỹ thuật và nhu cầu thay đổi cùng nhau |

## questions

### Q: Kiến trúc frontend là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Đó là cách tôi chia trách nhiệm trong ứng dụng và quyết định phần nào được dựa vào phần nào. Ví dụ, khi backend đổi payload, tôi muốn biết ngay ai sở hữu việc chuyển dữ liệu và màn hình nào có thể giữ nguyên.

**Sâu:** Cần mô tả ownership, hợp đồng và quy tắc dependency. Ví dụ màn hình đọc kiểu nghiệp vụ, adapter chịu trách nhiệm chuyển schema của API, workflow phối hợp nhiều thao tác. **Bẫy follow-up.** Đổi tên thư mục sang `features` vẫn để nguyên coupling nếu caller tiếp tục đọc DTO bên trong.

### Q: Layered architecture là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Layered chia code theo trách nhiệm kỹ thuật. Tôi có thể đi từ màn hình xuống service, rồi tới phần đọc ghi dữ liệu. Khi sửa một chính sách áp dụng cho toàn bộ lớp dữ liệu, tôi biết phải bắt đầu ở tầng nào.

**Sâu:** Kiến trúc có thể yêu cầu mỗi tầng chỉ đi qua tầng ngay bên dưới hoặc cho phép bỏ qua một số tầng tùy quy ước. Điều đáng kiểm là trách nhiệm và chiều import thực tế. **Bẫy follow-up.** Chèn một service chỉ chuyển tiếp nguyên đối số và kết quả làm tăng số bước phải đọc nếu nó chưa giữ hợp đồng hay quy tắc nào.

### Q: Feature-based architecture là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Tôi nhóm theo khả năng nghiệp vụ như tồn kho hoặc mua hàng. Code hỗ trợ khả năng đó nằm cùng chỗ và feature công bố những thao tác bên ngoài được dùng. Khi quy tắc tồn kho đổi, tôi có một vùng rõ để bắt đầu sửa.

**Sâu:** Feature có thể chứa nhiều màn hình hoặc cung cấp một thao tác không có UI. Một route có thể ghép nhiều feature. **Bẫy follow-up.** Nếu tách feature theo từng màn nhưng mọi màn gọi chung một quy trình theo cách khác nhau, ranh giới đó có thể làm một thay đổi phải chạm nhiều nơi.

### Q: Khi nào chọn layered thay vì feature-based?
> type: practical | difficulty: middle | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Nếu tôi có vài màn cùng quản lý một kiểu dữ liệu, dùng cùng quy tắc, tôi bắt đầu với layered. Khi các luồng có quy tắc riêng và thường thay đổi độc lập, tôi nhóm theo feature để những file cần sửa cùng nhau nằm gần nhau.

**Sâu:** Hãy so hai thay đổi gần nhất và một thay đổi sắp tới. Nếu phần khác biệt chỉ là cách trình bày cùng tài nguyên, một service và một adapter chung giảm việc phải đồng bộ nhiều bản. **Bẫy follow-up.** Feature-based vẫn có thể dùng cùng HTTP client. Tái sử dụng hạ tầng không tự quyết định cấu trúc nghiệp vụ.

### Q: Public API của một feature gồm những gì?
> type: mechanism | difficulty: middle | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Tôi công bố những thao tác và kiểu mà caller cần dùng. Với tồn kho, tôi ghi rõ số lượng tính theo đơn vị gì, khi không thấy mã hàng thì trả gì, và thao tác nào sẽ ghi dữ liệu. Nhờ vậy caller biết phần nào có thể dựa vào khi feature thay đổi bên trong.

**Sâu:** Entry point liệt kê export có chủ đích. Hợp đồng còn bao gồm invariant, lỗi và side effect, kể cả khi signature giữ nguyên. Test public API với fixture đầu vào thật sự quan trọng. **Bẫy follow-up.** `index.ts` không chặn được đường import tương đối đi thẳng tới file nội bộ.

### Q: Có nên cho hai feature import lẫn nhau không?
> type: follow-up | difficulty: senior | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Nếu mua hàng cần hỏi tồn, tôi xem nó có thể dùng một thao tác công khai một chiều hay không. Nếu mỗi bên lại phải gọi ngược bên kia chỉ vì cùng tham gia một luồng, tôi tìm module sở hữu luồng đó và để nó điều phối.

**Sâu:** Đầu tiên xác định hợp đồng nào là dependency nghiệp vụ thật. Nếu thứ tự gọi thuộc route, đặt ở route hoặc workflow của route. Nếu hai bên cùng cần một khái niệm, chỉ tách contract chung sau khi xác nhận chung semantics. **Bẫy follow-up.** Dùng event có thể bỏ import trực tiếp, nhưng vẫn còn phụ thuộc vào schema, thời điểm và quy tắc xử lý event.

### Q: Vì sao import type vẫn có thể vi phạm ranh giới?
> type: mechanism | difficulty: middle | priority: P1 | skills: frontend-architecture | project: -

**Ngắn:** Nó biến mất khỏi JavaScript khi phát mã, nhưng TypeScript vẫn cần kiểu đó để kiểm tra caller. Nếu tôi import DTO nội bộ, một lần đổi field ở feature kia vẫn có thể buộc màn này phải sửa. Tôi dùng kiểu do API công khai sở hữu.

**Sâu:** Phân riêng đồ thị type và đồ thị dependency runtime. Cạnh type không khiến module đích được nạp qua câu import đó. Nó vẫn là coupling mã nguồn. **Bẫy follow-up.** Đưa cùng kiểu sang `shared` mà giữ nguyên schema nội bộ chỉ chuyển nơi caller phụ thuộc.

### Q: Nên đặt việc chuyển đơn vị của một endpoint ở đâu?
> type: practical | difficulty: middle | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Tôi chuyển ở ranh giới tiếp nhận dữ liệu nếu đó là đơn vị trên wire. Ví dụ API trả số kiện, adapter đổi sang số món trước khi công bố tồn khả dụng. Màn hình đọc số món và chỉ chịu trách nhiệm hiển thị nó.

**Sâu:** Nếu tỷ lệ kiện phụ thuộc vào mã hàng, adapter hoặc tầng nghiệp vụ cần nhận đúng tỷ lệ từ nguồn có thẩm quyền. Định kiểu và kiểm fixture có cả tỷ lệ khác nhau. **Bẫy follow-up.** Làm tròn để hiển thị là quyết định riêng của UI. Làm tròn trước khi tính nghiệp vụ có thể thay kết quả.

### Q: Làm sao ngăn deep import khi dự án dùng alias?
> type: production | difficulty: senior | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Tôi đặt entry point cho từng feature rồi dùng rule hiểu được cả alias và đường dẫn tương đối. Tôi muốn hai cách viết trỏ tới cùng file đều bị xử lý như nhau. CI chạy rule đó để tránh phụ thuộc vào việc người review có nhìn ra hay không.

**Sâu:** Kiểm rule bằng một import hợp lệ và hai import sai trỏ tới cùng file qua hai dạng đường dẫn. Xét cả re-export hợp lệ về cú pháp nhưng bắc cầu ra phần nội bộ. **Bẫy follow-up.** Resolver dùng trong CI cần khớp với app. Kiểm alias bằng mẫu chuỗi chỉ bao phủ các cách viết đã liệt kê.

### Q: Bắt đầu chuyển một frontend layered đang chạy như thế nào?
> type: production | difficulty: senior | priority: P0 | skills: frontend-architecture | project: -

**Ngắn:** Tôi chọn một luồng có quy tắc riêng và bị sửa rải rác nhiều lần. Tôi giữ hành vi bằng test ở điểm vào, gom code của luồng đó, rồi chuyển từng caller sang API mới. Khi hết caller của đường cũ thì dọn cầu nối.

**Sâu:** So đồ thị import trước và sau, nhất là phụ thuộc của module dùng chung. Giữ cảnh báo hoặc quy tắc hạn chế caller mới dùng đường cũ nếu quá trình chuyển kéo dài. **Bẫy follow-up.** Chuyển file mà kéo route vào adapter có thể làm đường dẫn đẹp hơn và đồ thị khó kiểm soát hơn.

### Q: Bạn đã làm phần kiến trúc frontend nào ở Smart Exchange?
> type: practical | difficulty: middle | priority: P0 | skills: frontend-architecture | project: smart-exchange

**Ngắn:** Ở Smart Exchange, tôi thiết lập cấu trúc frontend ban đầu và tham gia các quyết định về kỹ thuật và thư viện. Tôi cũng phát triển phần Vue 3 và TypeScript, trong đó có dashboard amCharts và chức năng lưu thiết lập theo cặp tiền.

**Sâu:** CV xác nhận việc thiết lập cấu trúc và quyết định kỹ thuật. Chuẩn bị tên các module đã tham gia, một dependency từng cân nhắc và lý do chọn ([điền chi tiết thực tế]). **Bẫy follow-up.** Khi được hỏi về layered hay feature-based, nêu cấu trúc thực tế mình nhớ được và phân biệt với cách đề xuất cho tình huống giả định.

## cases

### Case: Màn kiểm kê đọc nhầm số kiện thành số sản phẩm
> group: data-consistency | tech: frontend-architecture | priority: P0 | project: -

#### Scenario
Case minh họa: Inventory lưu tồn theo kiện. Màn kiểm kê cần hiện số sản phẩm và dùng trực tiếp một helper đọc số kiện khi thêm chế độ preview.

#### Symptom
Cùng mã hàng, preview hiện `3 units`, còn báo cáo tồn hiện `36 units`.

#### Root Cause
Caller import file nội bộ `storage.mjs`. Helper ở đó trả số kiện. API công khai đã đổi sang số sản phẩm, nhưng cả hai giá trị đều là number nên chỗ dùng sai vẫn chạy.

#### Reproduction
Tạo hai file fixture dưới đây và lưu Code Before thành `preview.mjs` cạnh thư mục `inventory`. Chạy `node preview.mjs`, rồi thay nội dung preview bằng Code After và chạy lại.

```js
// inventory/storage.mjs
export function quantity(sku) {
  if (sku !== "BX") throw new Error("Unknown SKU");
  return 3;
}
```

```js
// inventory/index.mjs
import { quantity as readPacks } from "./storage.mjs";

export function quantity(sku) {
  return readPacks(sku) * 12;
}
```

#### Debugging
Đi từ dòng in nhãn đến định nghĩa `quantity` mà màn thực sự gọi. Kiểm tên đơn vị và so giá trị tại đầu ra của `inventory/index.mjs`.

#### Tools
Go to Definition và Node.js chạy fixture. Dùng rule kiểm import đã phân giải để phát hiện đường vào storage từ ngoài inventory.

#### Solution
Đổi sang entry point công khai. Hợp đồng của `quantity` tại đó là số sản phẩm lẻ.

#### Code Before
```js
import { quantity } from "./inventory/storage.mjs";

console.log(quantity("BX") + " units");
```

Kết quả là `3 units`.

#### Code After
```js
import { quantity } from "./inventory/index.mjs";

console.log(quantity("BX") + " units");
```

Kết quả là `36 units`.

#### Trade-off
Dùng entry point giữ một nơi định nghĩa số lượng công khai. Nếu sau này bên ngoài thực sự cần số kiện, nên thêm thao tác có tên rõ đơn vị để caller chọn có chủ đích.

#### Prevention
Kiểm public API với mã có hơn một sản phẩm mỗi kiện. Chặn import storage từ ngoài inventory, kể cả qua alias.

#### Interview Answer
Tôi sẽ lần theo import trước vì cả hai con số đều hợp lệ về kiểu. Preview đang đọc số kiện qua helper nội bộ. Đổi sang API công khai trả số sản phẩm sửa đúng chỗ sai, rồi tôi sẽ thêm rule để bắt lại đường import đó.

### Case: Widget tùy chọn làm gián đoạn route công khai
> group: architecture | tech: frontend-architecture | priority: P0 | project: -

#### Scenario
Case minh họa: Trang công khai hiển thị thêm mục ưa thích cho người đã đăng nhập. Caller lắp widget bằng cùng helper dùng cho route bắt buộc đăng nhập.

#### Symptom
Khách mở trang công khai bị chuyển sang đăng nhập khi endpoint mục ưa thích trả `401`.

#### Root Cause
Điểm nối ở route công khai gắn handler của route bảo vệ vào lỗi của request tùy chọn. Transport báo status đúng. Chính sách xử lý `401` được chọn sai tại call site.

#### Reproduction
Chạy hai block với Node.js. Giá trị `401` mô phỏng cùng một phản hồi trong cả hai đường. Route bảo vệ vẫn phải in yêu cầu đăng nhập sau khi sửa widget.

#### Debugging
Đối chiếu Network và call stack của handler điều hướng. Xem request thuộc route nào và caller nào gắn callback vào nhánh `401`.

#### Tools
Network trong DevTools, breakpoint ở handler điều hướng và log tại caller trong fixture.

#### Solution
Gắn hành vi ẩn widget ở route công khai, giữ chính sách đăng nhập ở route mà toàn bộ nội dung cần phiên.

#### Code Before
```js run
function handleResponse(status, onUnauthorized) {
  if (status === 401) onUnauthorized();
}

const requireLogin = () => console.log("open login");
const hideFavorites = () => console.log("hide favorites");

handleResponse(401, requireLogin); // public page widget
handleResponse(401, requireLogin); // protected page
```
```output
open login
open login
```

#### Code After
```js run
function handleResponse(status, onUnauthorized) {
  if (status === 401) onUnauthorized();
}

const requireLogin = () => console.log("open login");
const hideFavorites = () => console.log("hide favorites");

handleResponse(401, hideFavorites); // public page widget
handleResponse(401, requireLogin); // protected page
```
```output
hide favorites
open login
```

#### Trade-off
Đặt chính sách ở điểm nối giúp từng route quyết định đúng. Nếu nhóm route bảo vệ đông, có thể cấu hình một wrapper riêng cho cả nhóm để bớt lặp, trong khi vẫn kiểm được widget tùy chọn.

#### Prevention
Test trang công khai bằng phiên khách và test route bảo vệ trên cùng fixture `401`. Hai đường cần hai kết quả quan sát khác nhau.

#### Interview Answer
Tôi sẽ xem request nào dẫn tới redirect. Nếu đó là mục tùy chọn, tôi kiểm tra handler mà route truyền vào. Ở đây route công khai dùng nhầm handler của trang bảo vệ, nên tôi đổi đúng callback rồi chạy lại cả hai đường.

### Case: Module shared kéo theo feature mà app thứ hai không có
> group: architecture | tech: frontend-architecture | priority: P1 | project: -

#### Scenario
Case minh họa: Hai frontend dùng chung module định dạng dữ liệu. Một người thêm import từ module đó vào API công khai của inventory. CI đã có quy tắc chặn route import phần nội bộ của feature.

#### Symptom
CI vẫn cho phép cạnh import mới. Khi frontend thứ hai dùng module định dạng mà không có inventory trong nguồn của app, build báo không phân giải được module.

#### Root Cause
Rule chỉ kiểm file đích có phải nội bộ hay entry point. Nó thiếu kiểm tra chiều phụ thuộc. Một entry point hợp lệ cho route vẫn là dependency sai từ `shared/` lên feature.

#### Reproduction
Chạy hai block để thử năm cặp đường dẫn đã được resolver phân giải, viết tương đối từ gốc `src/`. Fixture giữ file nội bộ dưới `internal/`. So cạnh shared tới inventory và tới route, cạnh route tới public API và tới file nội bộ, cùng cạnh hợp lệ từ inventory xuống shared.

#### Debugging
Lần từ import lỗi ngược về file đầu tiên trong shared. Khi xem log của rule, kiểm cả loại module ở đầu đi và đầu đến. File đích là public chỉ trả lời được một trong hai điều kiện.

#### Tools
Log đồ thị import, resolver của dự án và unit test của rule. Fixture dưới đây mô hình hóa phần quyết định sau bước phân giải.

#### Solution
Thêm điều kiện về chiều phụ thuộc. Ở app thật, dời phần định dạng riêng của inventory vào feature đó và để caller chọn nó. Giữ module shared độc lập.

#### Code Before
```js run
function allowed(from, to) {
  const targetIsPrivate = /^features\/[^/]+\/internal\//.test(to);
  const ownsTarget = from.split("/").slice(0, 2).join("/") ===
    to.split("/").slice(0, 2).join("/");
  return !targetIsPrivate || ownsTarget;
}

console.log(allowed("shared/format.js", "features/inventory/index.js"));
console.log(allowed("shared/format.js", "routes/report.js"));
console.log(allowed("routes/report.js", "features/inventory/index.js"));
console.log(allowed("routes/report.js", "features/inventory/internal/dto.js"));
console.log(allowed("features/inventory/index.js", "shared/format.js"));
```
```output
true
true
true
false
true
```

#### Code After
```js run
function allowed(from, to) {
  const targetIsPrivate = /^features\/[^/]+\/internal\//.test(to);
  const ownsTarget = from.split("/").slice(0, 2).join("/") ===
    to.split("/").slice(0, 2).join("/");
  if (from.startsWith("shared/") && /^(features|routes)\//.test(to)) return false;
  return !targetIsPrivate || ownsTarget;
}

console.log(allowed("shared/format.js", "features/inventory/index.js"));
console.log(allowed("shared/format.js", "routes/report.js"));
console.log(allowed("routes/report.js", "features/inventory/index.js"));
console.log(allowed("routes/report.js", "features/inventory/internal/dto.js"));
console.log(allowed("features/inventory/index.js", "shared/format.js"));
```
```output
false
false
true
false
true
```

#### Trade-off
Rule rõ hơn giữ shared dùng độc lập. Cần đồng bộ cách phân loại file với cấu trúc thật. Nếu phần shared thực sự phải gọi một hành vi tùy app, caller có thể truyền hàm theo hợp đồng trung lập.

#### Prevention
Test cả cạnh hợp lệ và cạnh đi ngược tầng. Nếu dự án dùng re-export, kiểm luôn cạnh từ file thực hiện re-export.

#### Interview Answer
Tôi sẽ lần từ lỗi build về import trong shared. Entry point của inventory hợp lệ với route, nhưng shared không có quyền phụ thuộc lên đó. Tôi dời phần logic riêng về feature rồi thêm test để rule phân biệt hai chiều import.

### Case: Trang xem trước ghi giao dịch do gọi sai thao tác công khai
> group: architecture | tech: frontend-architecture | priority: P0 | project: -

#### Scenario
Case minh họa: Module điều chuyển công bố thao tác ước tính phí và thao tác xác nhận. Route xem trước nối với hàm mới sau khi đổi tên nút xác nhận.

#### Symptom
Mở preview vẫn thấy mức phí đúng, đồng thời có một lượt ghi giao dịch trước khi người dùng xác nhận.

#### Root Cause
Điểm vào của route gọi `confirm` thay cho `estimate`. Hai thao tác cùng trả phí, nhưng `confirm` có cam kết ghi. Kiểm thử chỉ xem con số không thấy tác dụng phụ này.

#### Reproduction
Chạy từng block. So dòng phí và số lượt ghi sau khi chỉ gọi preview, rồi kiểm riêng đường xác nhận.

#### Debugging
Lần từ request ghi đến route đã kích hoạt nó. So hành vi đã cam kết của hai export và nơi route chọn thao tác.

#### Tools
Network cho request ghi và spy hoặc mảng ghi nhận lời gọi trong test workflow.

#### Solution
Nối preview với `estimate`. Giữ `confirm` ở bước xác nhận riêng.

#### Code Before
```js run
const writes = [];
const transfers = {
  estimate: units => units * 2,
  confirm(units) {
    writes.push(units);
    return this.estimate(units);
  },
};

console.log("fee:", transfers.confirm(3));
console.log("after preview:", writes.length);
transfers.confirm(3);
console.log("after confirmation:", writes.length);
```
```output
fee: 6
after preview: 1
after confirmation: 2
```

#### Code After
```js run
const writes = [];
const transfers = {
  estimate: units => units * 2,
  confirm(units) {
    writes.push(units);
    return this.estimate(units);
  },
};

console.log("fee:", transfers.estimate(3));
console.log("after preview:", writes.length);
transfers.confirm(3);
console.log("after confirmation:", writes.length);
```
```output
fee: 6
after preview: 0
after confirmation: 1
```

#### Trade-off
Hai thao tác rõ nghĩa giữ hợp đồng đọc và ghi tường minh. Khi phí phải tính lại ở lúc xác nhận, giá trị cuối có thể khác preview và UI cần thể hiện được kết quả cuối.

#### Prevention
Test preview có đúng phí và không gọi thao tác ghi. Dùng tên export thể hiện hành vi quan sát được, nhất là với những hàm trả cùng kiểu.

#### Interview Answer
Phí đúng chỉ chứng minh phép tính. Tôi sẽ xem preview đã gọi thao tác nào và có phát request ghi hay không. Tôi sửa ở điểm nối route rồi kiểm cả hai bước, preview không ghi và xác nhận ghi đúng một lần.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Frontend Architecture | Technical Skills + Experience | Smart Exchange, Smart Hub | Đề xuất và triển khai kiến trúc frontend. Thiết lập cấu trúc ban đầu của Smart Exchange. Smart Hub có shared components, API layer và common styles dùng lại giữa các feature. | Có minh chứng dự án | Dùng để mở đầu câu chuyện về quyết định kỹ thuật có thật. Kiến thức bổ trợ phỏng vấn về chiều import, public API và lựa chọn layered hay feature-based. |

## english

### EN: What is a feature boundary?

**VI:** Ranh giới của một feature là gì?

**Answer:** A feature boundary shows what other modules can use. I expose the operations they need and keep internal details inside the feature.

**Answer VI:** Ranh giới của feature chỉ ra phần các module khác có thể dùng. Tôi công bố các thao tác họ cần và giữ chi tiết nội bộ trong feature.

**Vocabulary:** boundary /ˈbaʊndəri/ ranh giới, expose /ɪkˈspoʊz/ công bố

**Grammar:** `What other modules can use` là mệnh đề đứng sau `shows`.

### EN: When would you choose a layered frontend?

**VI:** Khi nào bạn chọn cấu trúc frontend phân tầng?

**Answer:** I would start with layers for a small app with a few similar screens. They can use the same service and data rules.

**Answer VI:** Tôi sẽ bắt đầu bằng các tầng cho app nhỏ có vài màn hình tương tự. Các màn đó có thể dùng cùng service và quy tắc dữ liệu.

**Vocabulary:** layered /ˈleɪɚd/ phân tầng, similar /ˈsɪmələr/ tương tự

**Grammar:** `I would start` diễn tả lựa chọn trong tình huống giả định.

### EN: Where do you put code that calls two features in order?

**VI:** Bạn đặt code gọi hai feature theo thứ tự ở đâu?

**Answer:** I put it in the module that owns the workflow. That module calls both features through their public APIs.

**Answer VI:** Tôi đặt nó ở module sở hữu luồng. Module đó gọi cả hai feature qua API công khai của chúng.

**Vocabulary:** workflow /ˈwɝkˌfloʊ/ luồng công việc, through /θru/ thông qua

**Grammar:** `Both` nói đến cả hai feature đã được nhắc tới.

### EN: What do you check before exposing a new function?

**VI:** Bạn kiểm tra gì trước khi công bố một hàm mới?

**Answer:** I check what callers need from it. I also write down what it returns and whether it writes any data.

**Answer VI:** Tôi kiểm tra caller cần gì ở hàm đó. Tôi cũng ghi rõ hàm trả gì và có ghi dữ liệu hay không.

**Vocabulary:** return /rɪˈtɝn/ trả về, whether /ˈwɛðɚ/ liệu có hay không

**Grammar:** `Whether` mở đầu câu hỏi gián tiếp có hai khả năng.

### EN: How would you find an import that crosses a module boundary?

**VI:** Bạn tìm import vượt ranh giới module như thế nào?

**Answer:** I would follow the import to the real file. Then I would check the entry point and the allowed dependency direction.

**Answer VI:** Tôi sẽ lần theo import tới file thật. Sau đó tôi kiểm tra điểm vào có công khai và chiều phụ thuộc có được phép hay không.

**Vocabulary:** follow /ˈfɑloʊ/ lần theo, entry /ˈɛntri/ điểm vào

**Grammar:** `Then` nối hai bước theo thứ tự.

### EN: What changes when an endpoint renames a field?

**VI:** Thay đổi gì khi endpoint đổi tên một trường?

**Answer:** The adapter can read the new field and return the same value to the screen. If the meaning also changes, I check the screen's contract again.

**Answer VI:** Adapter có thể đọc trường mới và trả cùng giá trị cho màn hình. Nếu ý nghĩa cũng đổi, tôi kiểm tra lại hợp đồng của màn.

**Vocabulary:** rename /ˌriˈneɪm/ đổi tên, field /fild/ trường dữ liệu

**Grammar:** `Also` đặt trước động từ thường `changes` để bổ sung điều kiện.

## quick-review

### Key concepts

- Layered gom theo trách nhiệm kỹ thuật. Feature-based gom theo khả năng nghiệp vụ. Feature có thể chứa các tầng nhỏ của riêng nó.
- Public API gồm điểm vào và cam kết về hành vi. Chốt cả tên trường, đơn vị, lỗi và tác dụng phụ có thể quan sát.

### Mechanisms

- Vẽ cạnh import từ caller sang dependency. Khi ứng dụng chạy, giá trị hoặc lỗi có thể đi ngược chiều đó về caller.
- Route hoặc workflow nối các thao tác công khai. Adapter chuyển dữ liệu nguồn thành hợp đồng dành cho caller.
- Phân giải alias và đường tương đối về file thật để kiểm tra ranh giới. Xét riêng dependency TypeScript và dependency runtime.

### Common mistakes

- Thêm `index.ts` rồi tiếp tục import helper sâu qua đường tương đối.
- Đặt chính sách của một route trong một module mà mọi route cùng dùng.
- Kiểm kết quả nhìn thấy trên UI mà bỏ sót thao tác ghi từ hàm được gọi.

### Production solutions

- Chọn cấu trúc sau khi xem lịch sử các file đổi cùng nhau. Một nhóm màn CRUD cùng mô hình có thể dùng layered với ít điểm nối hơn.
- Test fixture qua entry point. Tách test ranh giới import khỏi test hành vi. Kiểm cả caller cũ khi dùng đường chuyển tiếp.

### Interview keywords

- Layered, vertical slice, ownership, public entry point, source dependency, adapter, orchestration.

### Câu hỏi đào sâu

- Nếu hai feature cùng có khái niệm “đã duyệt”, chúng có cùng vòng đời và quyền thay đổi trạng thái không? Contract nào thực sự ổn định để chia sẻ?
- Nếu UI cần cả dữ liệu gốc lẫn dữ liệu đã chuyển, public API nên biểu diễn hai đơn vị ra sao để caller chọn rõ ràng?
