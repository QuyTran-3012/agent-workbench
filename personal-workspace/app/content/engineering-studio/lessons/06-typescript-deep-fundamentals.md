> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 6. TYPESCRIPT DEEP FUNDAMENTALS

## Lý thuyết trọng tâm
TypeScript là **static type checker** cho JavaScript; types bị loại bỏ khi build, không tự validate dữ liệu runtime.

**Structural typing:** compatibility dựa vào cấu trúc thay vì tên type. **Union/intersection**, **type narrowing**, **discriminated union** mô hình hóa trạng thái.

```ts
type Result<T> =
  | { status: "success"; data: T }
  | { status: "error"; message: string };

function render<T>(result: Result<T>) {
  if (result.status === "success") return result.data;
  return result.message;
}
```

**Generics** mô hình hóa quan hệ giữa types; **utility types** như `Partial<T>`, `Pick<T,K>`, `Omit<T,K>`, `Record<K,V>`; **mapped types** biến đổi properties; **conditional types** phân nhánh theo type; `infer` trích xuất type trong conditional types.

**`unknown` vs `any`:** `unknown` buộc narrowing trước khi dùng, `any` bỏ qua phần lớn kiểm tra. **`never`** hữu ích cho exhaustive checks.

```ts
function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}
```

**Runtime validation:** API JSON phải được validate (ví dụ Zod) ở boundary nếu cần tin cậy.

## Production cases
### Case 1 — `as User` che lỗi API schema
- **Triệu chứng:** Compile thành công, runtime crash khi `user.profile.name` không tồn tại.
- **Nguyên nhân:** Type assertion không validate dữ liệu.
- **Sửa:** Parse schema runtime; tách DTO khỏi domain model.
- **Trade-off:** Runtime validation có CPU cost và schema maintenance.

### Case 2 — Union không exhaustive
- **Triệu chứng:** Backend thêm trạng thái `cancelled` nhưng UI không xử lý.
- **Sửa:** Discriminated unions + `assertNever` ở switch; đồng bộ API contract.

### Case 3 — Generic API helper quá lỏng
- **Triệu chứng:** `api<T>` cho phép caller “tự khai” type sai.
- **Sửa:** Tách typed transport khỏi parsing/validation, sinh types từ OpenAPI khi phù hợp.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Type inference** | /taɪp ˈɪn.fɚ.əns/ | Suy luận kiểu |
| **Generic** | /dʒəˈner.ɪk/ | Kiểu tổng quát |
| **Union** | /ˈjuː.njən/ | Hợp kiểu |
| **Intersection** | /ˌɪn.tɚˈsek.ʃən/ | Giao kiểu |
| **Narrowing** | /ˈner.oʊ.ɪŋ/ | Thu hẹp kiểu |
| **Conditional type** | /kənˈdɪʃ.ən.əl taɪp/ | Kiểu điều kiện |
| **Mapped type** | /mæpt taɪp/ | Kiểu ánh xạ |
| **Discriminated union** | /dɪˈskrɪm.ə.neɪ.tɪd ˈjuː.njən/ | Hợp kiểu phân biệt |
| **Assertion** | /əˈsɝː.ʃən/ | Khẳng định kiểu |
| **Validation** | /ˌvæl.əˈdeɪ.ʃən/ | Xác thực dữ liệu |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “The response must be validated at runtime.”

**Dịch:** Response phải được validate tại runtime.

**Ngữ pháp:** Modal passive. **Cấu trúc:** `Subject + must + be + past participle`.


---

<a id="bài-7"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — any che lỗi runtime
- **Tín hiệu:** any che lỗi runtime.
- **Giả thuyết nguyên nhân:** Bypass type safety.
- **Cách điều tra:** Search any usage; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** unknown + narrowing.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — API data giả định đúng type
- **Tín hiệu:** API data giả định đúng type.
- **Giả thuyết nguyên nhân:** Compile-time không validate JSON.
- **Cách điều tra:** Malformed payload test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Runtime schema validation.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Discriminated union thiếu branch
- **Tín hiệu:** Discriminated union thiếu branch.
- **Giả thuyết nguyên nhân:** Exhaustiveness không enforced.
- **Cách điều tra:** tsc strict; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** never exhaustive check.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Generic quá phức tạp
- **Tín hiệu:** Generic quá phức tạp.
- **Giả thuyết nguyên nhân:** Type abstraction lạm dụng.
- **Cách điều tra:** Review inference; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Đơn giản hóa public types.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Optional property sai nghĩa
- **Tín hiệu:** Optional property sai nghĩa.
- **Giả thuyết nguyên nhân:** undefined và missing bị lẫn.
- **Cách điều tra:** Contract tests; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** exactOptionalPropertyTypes.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Date JSON bị coi Date
- **Tín hiệu:** Date JSON bị coi Date.
- **Giả thuyết nguyên nhân:** Serialization không giữ class.
- **Cách điều tra:** Inspect response; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Parse dates explicitly.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Readonly chỉ ở compile time
- **Tín hiệu:** Readonly chỉ ở compile time.
- **Giả thuyết nguyên nhân:** Runtime vẫn mutate.
- **Cách điều tra:** Mutation test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Immutable patterns.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Enum runtime size tăng
- **Tín hiệu:** Enum runtime size tăng.
- **Giả thuyết nguyên nhân:** Emit JS không cần thiết.
- **Cách điều tra:** Bundle analyzer; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Literal unions khi hợp lý.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Circular type imports
- **Tín hiệu:** Circular type imports.
- **Giả thuyết nguyên nhân:** Module graph coupling.
- **Cách điều tra:** tsc trace; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** type-only imports.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Unsafe assertion
- **Tín hiệu:** Unsafe assertion.
- **Giả thuyết nguyên nhân:** as che null case.
- **Cách điều tra:** Strict null tests; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Type guards.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 06; viết một minimal reproduction và lưu bước tái hiện.
2. Thu thập logs, metrics hoặc profiler trace phù hợp; ghi giả thuyết và bằng chứng.
3. Đưa ra hai phương án sửa, giải thích vì sao chọn một phương án.
4. Viết regression test và production checklist cho lỗi đã chọn.

## Kiểm tra tự đánh giá
1. Giải thích cơ chế nền tảng bằng sơ đồ hoặc ví dụ.
2. Nêu ba dấu hiệu cho thấy vấn đề là bug logic, không phải vấn đề hạ tầng.
3. Mô tả quy trình tái hiện → quan sát → giả thuyết → thử nghiệm → xác nhận.
4. Trình bày một trade-off bằng tiếng Anh sử dụng “Although ... , ...”.
5. Trình bày root cause bằng tiếng Anh sử dụng “The issue occurred because ...”.

**Lưu ý chất lượng:** Đây là bản mở rộng thực hành của nội dung tổng hợp đã có. Những lab cases là kịch bản hướng dẫn; chưa có đủ 10 bài phân tích dài với code riêng cho từng case, và phần quiz cần tiếp tục phát triển.
