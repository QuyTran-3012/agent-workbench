API dựa vào đâu để nhận ra một phiên đăng nhập, và làm gì khi thông tin xác thực hết hạn? Bài này nối các dấu hiệu trên frontend với quyết định của backend. Bạn có thể bắt đầu từ phần tích hợp portal SSO và mở rộng REST API trong CV, rồi giải thích cách quản lý phiên trong một thiết kế giả định.

## objectives

- Phân biệt được authentication, authorization và chọn mã 401 hoặc 403 cho từng lỗi.
- Dự đoán được browser gửi cookie đi đâu dựa trên thuộc tính trong `Set-Cookie`.
- Chỉ ra được dữ liệu được ký trong JWT và kiểm tra claims theo hợp đồng của API.
- Vẽ được luồng refresh rotation, nhận diện request đua nhau và điều kiện thu hồi family.
- Chọn được mô hình phiên theo yêu cầu thu hồi, độ trễ và số dịch vụ.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| authentication | /ɔˌθɛntəˈkeɪʃən/ | xác thực | Xác lập danh tính của bên gọi |
| authorization | /ˌɔθərəˈzeɪʃən/ | phân quyền | Quyết định một hành động có được phép |
| session | /ˈsɛʃən/ | phiên | Trạng thái đăng nhập có vòng đời riêng |
| cookie | /ˈkʊki/ | cookie | Dữ liệu browser lưu và gửi theo quy tắc HTTP |
| bearer token | /ˈbɛrɚ ˈtoʊkən/ | token theo quyền nắm giữ | Ai giữ token hợp lệ có thể dùng nó trong phạm vi đã cấp |
| claim | /kleɪm/ | thông tin được khai báo | Trường dữ liệu như `sub` hoặc `exp` trong JWT |
| issuer | /ˈɪʃuɚ/ | bên phát hành | Bên phát token, được nhận diện qua `iss` |
| audience | /ˈɔdiəns/ | bên nhận dự kiến | Đích mà token hướng tới |
| signature | /ˈsɪɡnətʃɚ/ | chữ ký | Dữ liệu kiểm tra nguồn phát hành và tính toàn vẹn theo khóa tin cậy |
| rotation | /roʊˈteɪʃən/ | xoay vòng | Đổi refresh token đã dùng lấy token kế tiếp |
| revocation | /ˌrɛvəˈkeɪʃən/ | thu hồi | Vô hiệu hóa credential hoặc grant trước hạn |

## fundamentals

### WHAT: Tách danh tính, quyền và cách gửi credential

Authentication trả lời bên gọi là ai. Authorization xét bên gọi được thực hiện thao tác gì với tài nguyên cụ thể. Có phiên hợp lệ mà thiếu quyền duyệt đơn thì API vẫn từ chối. Quyền theo organization, department và project xem bài 8.3.

Với server-side session, cookie thường mang ID opaque, ngẫu nhiên khó đoán. Server tra ID để tìm phiên, kiểm hạn và lấy danh tính. Cookie là cơ chế vận chuyển của browser. Cookie có thể mang session ID hoặc token, và JWT có thể được gửi qua header `Authorization: Bearer ...`. Hai lựa chọn về nơi giữ trạng thái và cách gửi credential độc lập với nhau.

### WHY: Access token và refresh token phục vụ hai điểm nhận

Client gửi access token đến resource server, thường với thời hạn ngắn và giới hạn theo scope hoặc audience. Client trình refresh token tại token endpoint để lấy access token mới. Refresh token có thể sống lâu hơn và cần được ràng buộc với grant và client tương ứng. Cả hai loại có thể dùng chuỗi opaque. JWT là định dạng dữ liệu.

Nếu sản phẩm đòi hỏi khóa phiên ngay, xóa hoặc đánh dấu phiên trong kho là cách tập trung. Với JWT verify cục bộ, API có thể tiếp tục chấp nhận access token đến `exp` sau khi grant đã thu hồi. Cam kết thu hồi sớm hơn đòi hỏi API có nguồn trạng thái đủ mới.

### HOW: Chọn thuộc tính cookie theo đường đi của request

Bỏ `Domain` để cookie có phạm vi host-only. `Path` giới hạn URL browser gửi cookie; các đường dẫn chung origin vẫn không có biên bảo mật riêng. `Secure` giới hạn gửi qua kênh bảo mật, có ngoại lệ cho localhost tùy browser. `HttpOnly` chặn API script như `document.cookie` đọc giá trị, nhưng browser vẫn có thể gửi cookie trong request do script tạo. `Max-Age` tính bằng giây và được ưu tiên hơn `Expires`. Server tự kiểm hạn phiên.

`SameSite=Strict` hạn chế gửi cookie trong ngữ cảnh cross-site. `Lax` cho phép thêm điều hướng top-level cross-site bằng phương thức an toàn như GET. `None` cho phép xét gửi cross-site và cần `Secure`; chính sách third-party cookie vẫn có thể chặn. Site và origin được phân biệt ở bài 8.4. [IETF, Cookies: HTTP State Management Mechanism](https://httpwg.org/http-extensions/draft-ietf-httpbis-rfc6265bis.html)

### Khi nào dùng, khi nào không

- Web cùng origin cần khóa phiên nhanh có thể dùng cookie host-only và kho phiên. Đổi lại, đường xử lý phụ thuộc lookup.
- Nhiều resource server có thể dùng access JWT sống ngắn để verify cục bộ. Cần phân phối khóa và cấu hình audience riêng.
- Backend-for-frontend (BFF) giữ token upstream và cấp cookie phiên cho browser. Cách này giảm token xuất hiện trong JavaScript frontend, đổi lại là thêm hop mạng, quản lý phiên và kiểm CSRF ở endpoint dùng cookie.

### Hiểu lầm thường gặp

- Signed JWT ba phần dạng JWS mang chữ ký hoặc MAC. Payload dùng base64url và đọc được. JWT mã hóa dùng JWE. [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519)
- Token đúng chữ ký vẫn có thể hết hạn, dành cho API khác hoặc thuộc profile khác.
- Xóa cookie làm browser mất credential cục bộ. Kho phiên hoặc grant phải được thu hồi theo hợp đồng logout. Luồng logout liên ứng dụng xem bài 8.2.

## internals

| Bước | Cơ chế | Điều cần kiểm |
|---|---|---|
| 1. Tạo phiên | Xác minh credential rồi cấp ID phiên mới | Phiên trước đăng nhập không tiếp tục mang quyền mới |
| 2. Nhận request | Browser chọn cookie hoặc client đặt bearer header | Endpoint đọc đúng loại credential |
| 3. Xác thực | Tra phiên còn hiệu lực hoặc verify JWT và validate claims | Phản hồi HTTP 401 phải có challenge `WWW-Authenticate` phù hợp |
| 4. Phân quyền | Áp policy lên principal, action và resource | Thiếu quyền thường trả 403; có thể chọn 404 nhất quán để giấu tồn tại |
| 5. Gia hạn | Token endpoint đổi refresh token theo grant và client | Chỉ một lượt được tiêu thụ refresh token hiện hành |
| 6. Thu hồi | Xóa phiên hoặc đánh dấu grant/token family | API tuân thủ chính sách thu hồi của loại access token |

Với OAuth bearer token hết hạn, phản hồi điển hình là 401 và `WWW-Authenticate: Bearer error="invalid_token"`. Khi thiếu hẳn credential bearer, challenge dùng scheme `Bearer` mà không cần gắn mã lỗi. [RFC 9110, 401 Unauthorized](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.2), [RFC 6750, Bearer Token Usage](https://www.rfc-editor.org/rfc/rfc6750.html#section-3)

Compact JWS ký trên chính hai đoạn base64url nhận được, nối bằng dấu chấm. Nếu parse JSON rồi serialize lại, thứ tự key hay khoảng trắng có thể đổi byte được ký. Cấu hình verifier giới hạn thuật toán và nguồn khóa tin cậy. `kid` giúp chọn trong tập khóa đó. Nếu profile yêu cầu chữ ký, từ chối `alg: none`. Sau verify, kiểm `iss`, `aud`, loại token theo profile, `exp`, và `nbf` nếu có. NumericDate dùng giây, trong khi `Date.now()` dùng mili giây. Thời điểm hiện tại phải đứng trước `exp`, với tolerance nhỏ nếu hệ thống cần dung sai đồng hồ. [RFC 7515](https://www.rfc-editor.org/rfc/rfc7515), [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725)

Rotation giữ quan hệ giữa các token của một grant. Lượt đổi hợp lệ đánh dấu token hiện tại đã dùng và lưu token tiếp theo trong cùng thao tác nguyên tử. Khi phát hiện refresh token đã dùng bị trình lại, cơ chế rotation trong RFC 9700 thu hồi refresh token hiện hành của grant. Client hợp lệ phải xin grant mới. Issuer không phân biệt được lượt gửi trùng từ tab khác với việc credential bị lộ chỉ bằng tín hiệu reuse. Token lạ chưa từng phát và token hết hạn cần được phân loại riêng. [RFC 9700, Refresh Token Protection](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14)

### Mô hình đơn giản hóa và implementation thực tế

Trên bảng có thể vẽ một family với ba trạng thái `current`, `spent`, `revoked`. Bản triển khai cần lưu grant, client, thời hạn và dấu vết token đã dùng. Với token opaque có entropy cao có thể lưu hash. Điều kiện cập nhật phải có hiệu lực xuyên các instance, ví dụ dùng transaction hay compare-and-set. RFC 9700 yêu cầu refresh token của public client được bảo vệ bằng sender-constraining hoặc rotation. Single-flight ở client giảm số lượt đổi trùng nhưng kho phía issuer vẫn phải bảo toàn tính nguyên tử.

## workflow

```seq
title: Gia hạn sau khi access token hết hạn
actors: App | API | Issuer
App -> API: Gọi API với access token
API --> App: 401 do access token hết hạn
App -> Issuer: Đổi refresh token hiện tại
Issuer --> App: Trả bộ token mới
App -> API: Gọi lại thao tác đủ điều kiện retry
API --> App: Trả kết quả theo policy
```

Đọc từ trên xuống. Điều kiện kích hoạt refresh do hợp đồng API quyết định. Hàng đợi dùng chung kết quả refresh trong một client. Retry tối đa một lần cho luồng này; với thao tác ghi, bảo toàn ngữ nghĩa bằng hợp đồng idempotency khi thích hợp, xem bài 4.7.

Trong simulator token refresh, chọn **Tua tới khi access token hết hạn**, rồi **Gửi 3 request song song**. Khi chưa bật single-flight, các lượt đổi trùng làm family bị thu hồi. Chọn **Đăng nhập lại**, bật **Single-flight refresh** rồi lặp lại hai thao tác đầu để thấy chỉ một lượt đổi token. Lúc này family còn hiệu lực và có token cũ để thử nút **Kẻ trộm dùng refresh token cũ**.

## code

### Ví dụ 1: Tính MAC của compact JWT bằng HS256

In subject để thấy payload đọc được rồi kiểm MAC của token fixture.

```js run
import { createHmac, timingSafeEqual } from "node:crypto";

const key = Buffer.alloc(32, 5);
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const mac = input => createHmac("sha256", key).update(input).digest();

const input = encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ sub: "demo" });
const token = input + "." + mac(input).toString("base64url");
const [header, payload, tag] = token.split(".");
const actual = Buffer.from(tag, "base64url");
const expected = mac(header + "." + payload);
console.log(JSON.parse(Buffer.from(payload, "base64url").toString()).sub);
console.log(actual.length === expected.length && timingSafeEqual(actual, expected));
```
```output
demo
true
```

Hai đoạn đầu là JSON được encode. HS256 tính HMAC-SHA-256 trên chuỗi gồm hai đoạn và dấu chấm. Đoạn thứ ba chứa MAC. So độ dài trước vì `timingSafeEqual` đòi hai buffer cùng kích thước.

**Lỗi thường gặp** Gắn danh tính ngay sau decode. Ví dụ này chỉ minh họa MAC với khóa fixture và chưa validate claims.

**Ứng dụng production** Dùng thư viện JOSE và policy của API. Với HMAC, bên có khóa verify cũng tạo được MAC. Chữ ký bất đối xứng cho phép resource server chỉ giữ public key.

### Ví dụ 2: Đặt cookie phiên giới hạn ở host ứng dụng

Server đã tạo phiên và gửi ID opaque trên HTTPS. Header dùng giá trị giả cho ví dụ.

```http
HTTP/1.1 204 No Content
Set-Cookie: __Host-session=fixture; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=1800
Cache-Control: no-store
```

Browser hỗ trợ prefix lưu cookie host-only vì có `Secure`, `Path=/` và thiếu `Domain`. Lượt gửi tiếp theo còn phụ thuộc HTTPS và ngữ cảnh request. API kiểm hạn và trạng thái phiên khi nhận ID.

**Lỗi thường gặp** Đặt thêm `Domain` để chia cookie cho subdomain. Khi đó browser hỗ trợ `__Host-` loại header.

**Ứng dụng production** Xem Network để đọc lý do blocked và Application để xác nhận phạm vi lưu. Không ghi giá trị cookie vào log.

### Ví dụ 3: Ba request nhận cùng kết quả refresh

Ba caller cùng đánh giá access token hết hạn. Block mô phỏng phối hợp trong một tab.

```js run
let calls = 0;
let pending;
async function exchange() {
  calls++;
  return "new-access";
}
function freshAccess() {
  pending ??= exchange().finally(() => { pending = undefined; });
  return pending;
}

const tokens = await Promise.all([freshAccess(), freshAccess(), freshAccess()]);
console.log(tokens.join(", "));
console.log("exchanges:", calls);
```
```output
new-access, new-access, new-access
exchanges: 1
```

Lượt đầu lưu promise trong phần chạy đồng bộ. Hai lượt sau tới trước `finally`, nên dùng chung kết quả. `finally` dọn trạng thái chờ dù lượt đổi thành công hay thất bại.

**Lỗi thường gặp** Đặt biến `pending` sau `await`. Caller khác có thể gọi exchange trong khoảng chờ.

**Ứng dụng production** Khi nhiều tab giữ chung credential, bổ sung cơ chế điều phối phù hợp. Nếu grant bị hủy, dọn phiên và chuyển sang đăng nhập thay vì lặp refresh.

## comparison

| Mô hình | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Cookie session ID + kho phiên | Thu hồi tập trung, browser chỉ giữ ID | Phụ thuộc độ trễ và tính sẵn sàng của kho phiên | Web cùng origin cần quản lý phiên tập trung |
| Bearer JWT verify tại API | Verify cục bộ, ít lookup liên dịch vụ | Quản lý khóa; quyền và thu hồi có thể trễ tới hết hạn | Nhiều resource server cần xác minh độc lập |
| Opaque token + introspection | Tra trạng thái active theo policy issuer | Thêm round trip; cache giảm độ mới | Cần quản lý tập trung trạng thái token |
| BFF giữ token upstream | Giảm token đi vào JavaScript frontend | BFF vận hành phiên, proxy và kiểm CSRF | Web app có backend riêng trước API upstream |

## questions

### Q: Authentication là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Authentication là xác minh danh tính của bên gọi. Khi credential đăng nhập hoặc credential phiên hợp lệ, API mới có cơ sở gắn request với một tài khoản.

**Sâu:** Kết quả là principal để bước sau dùng, ví dụ user ID và nguồn xác thực. Với bearer token, API phải xác minh token theo hợp đồng trước khi lấy principal. **Bẫy follow-up.** Có principal vẫn cần kiểm quyền với tài nguyên cụ thể.

### Q: Authorization là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Authorization quyết định tài khoản có được thực hiện hành động với tài nguyên đang xét hay không. Chẳng hạn đăng nhập thành công vẫn có thể thiếu quyền duyệt đơn.

**Sâu:** Quyết định dùng principal đã xác thực, action, resource và điều kiện nghiệp vụ. Với credential thiếu hoặc không hợp lệ, API thường dùng 401; thiếu quyền thường dùng 403. **Bẫy follow-up.** Chọn 404 để giấu tồn tại cần áp nhất quán giữa các đường đọc và ghi.

### Q: Session và cookie khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: sso | project: -

**Ngắn:** Session là trạng thái của phiên đăng nhập. Cookie là dữ liệu browser lưu và gửi theo quy tắc HTTP. Một thiết kế phổ biến là cookie giữ ID để server tra phiên.

**Sâu:** Xóa cookie làm browser mất ID. Xóa phiên ở kho làm ID không còn hiệu lực tại API. Kho phiên có thể áp cả hạn tuyệt đối và hạn không hoạt động. **Bẫy follow-up.** Cookie hết hạn sau 30 phút không tự động xóa bản ghi phía server.

### Q: JWT là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: rest-api | project: -

**Ngắn:** JWT là định dạng mang một tập claims. Dạng signed JWT hay gặp có header, payload và chữ ký hoặc MAC. Payload dạng này đọc được, còn API phải verify và kiểm claims trước khi tin.

**Sâu:** Compact JWS có ba phần. MAC hoặc chữ ký tính trên header và payload đã encode. JWT cũng có dạng mã hóa JWE; endpoint cần chỉ rõ profile chấp nhận. **Bẫy follow-up.** Chữ ký đúng chưa chứng minh token dành cho API này.

### Q: Access token và refresh token khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: rest-api | project: -

**Ngắn:** Access token dùng để gọi API và thường sống ngắn. Refresh token dùng tại bên cấp token để lấy access token mới, nên cách lưu và thu hồi cần chặt hơn.

**Sâu:** Resource server áp các giới hạn của access token. Token endpoint kiểm refresh token theo grant và client. **Bẫy follow-up.** Access token có thể là chuỗi opaque; refresh token không đi kèm request để lấy dữ liệu.

### Q: Vì sao JWT đúng chữ ký vẫn bị API từ chối?
> type: mechanism | difficulty: middle | priority: P0 | skills: rest-api | project: -

**Ngắn:** Verify cho biết dữ liệu khớp khóa tin cậy. Tôi còn kiểm issuer, audience, thời hạn và đúng loại token. Một token phát cho dịch vụ khác vẫn phải bị từ chối.

**Sâu:** Verifier cấu hình tập thuật toán và tập khóa theo issuer đã biết. Nếu profile yêu cầu claim cụ thể, thiếu claim cũng là lỗi. **Bẫy follow-up.** `aud` có thể là chuỗi hoặc mảng; so sánh theo profile nhận token.

### Q: Nên lưu thông tin đăng nhập ở đâu trong web app cùng origin?
> type: practical | difficulty: middle | priority: P0 | skills: sso | project: -

**Ngắn:** Nếu có backend riêng, tôi cân nhắc cookie phiên host-only có `HttpOnly`, `Secure` và `SameSite` theo luồng. Backend giữ token upstream, kiểm CSRF và thu hồi phiên khi logout.

**Sâu:** localStorage tồn tại qua reload và script cùng origin đọc được. Memory giảm thời gian lưu qua reload, nhưng script đang chạy cùng origin vẫn có thể can thiệp luồng. **Bẫy follow-up.** `HttpOnly` ngăn đọc giá trị, còn browser vẫn gửi request trong phiên.

### Q: Hai tab cùng refresh thì issuer nên xử lý thế nào?
> type: production | difficulty: senior | priority: P0 | skills: rest-api | project: -

**Ngắn:** Issuer cần một phép tiêu thụ nguyên tử để chỉ một lượt đổi được token hiện tại. Với rotation theo RFC 9700, nếu lượt sau trình token đã dùng và issuer phát hiện reuse, issuer thu hồi refresh token hiện hành của family. Client cũng cần giảm số lượt gửi trùng.

**Sâu:** Khóa trong một process không đủ cho hai instance. Kho dùng chung phải kiểm điều kiện token hiện hành và ghi token kế tiếp trong cùng transaction hoặc CAS. **Bẫy follow-up.** Nếu response đầu mất sau commit, retry có thể trông giống reuse.

### Q: Logout rồi thì access token đã phát còn hiệu lực bao lâu?
> type: follow-up | difficulty: middle | priority: P0 | skills: sso | project: -

**Ngắn:** Nếu API chỉ verify JWT và kiểm hạn, token có thể còn hiệu lực đến `exp`. Để thu hồi sớm, API cần đọc thêm trạng thái phiên, denylist hoặc dùng introspection phù hợp.

**Sâu:** Xóa cookie và chặn refresh kết thúc phiên ở browser và ngăn cấp token mới. Thời gian chặn ở resource server phụ thuộc nguồn và độ mới của trạng thái. **Bẫy follow-up.** Cache introspection có thể tiếp tục cho phép token theo kết quả active cũ.

### Q: Làm sao luân phiên khóa ký mà tránh rớt phiên đang hoạt động?
> type: production | difficulty: senior | priority: P1 | skills: rest-api | project: -

**Ngắn:** Tôi công bố khóa verify mới trước khi issuer bắt đầu ký với nó. Tôi giữ khóa cũ trong thời gian token đã phát còn hợp lệ rồi gỡ theo kế hoạch.

**Sâu:** Verifier cache tập khóa tin cậy và có thể làm mới có giới hạn khi gặp `kid` mới. Cửa sổ chồng lấp dựa vào tuổi token và tolerance. **Bẫy follow-up.** Nếu khóa cũ bị lộ, cần thu hồi khẩn và chấp nhận gián đoạn phiên.

## cases

### Case: API báo hết hạn ngay sau khi token được cấp
> group: auth | tech: rest-api | priority: P0 | project: -

#### Scenario
Case minh họa: API đã verify chữ ký rồi đưa claim `exp` và đồng hồ JavaScript vào helper.

#### Symptom
Helper báo hết hạn dù token còn một phút theo đồng hồ kiểm thử.

#### Root Cause
So epoch mili giây với NumericDate tính theo giây.

#### Reproduction
Chạy từng block riêng với đồng hồ và hạn cố định. Kết quả sau sửa phải là `false`.

#### Debugging
Dừng tại phép so, xác định đơn vị ở cả hai phía theo hợp đồng.

#### Tools
Đồng hồ cố định trong unit test và breakpoint ở lớp validate claims.

#### Solution
Đổi giá trị đồng hồ sang giây trước khi so với hạn.

#### Code Before
```js run
const expired = (exp, nowMs) => nowMs >= exp;
console.log(expired(1700000060, 1700000000000));
```
```output
true
```

#### Code After
```js run
const expired = (exp, nowMs) => nowMs / 1000 >= exp;
console.log(expired(1700000060, 1700000000000));
```
```output
false
```

#### Trade-off
Helper làm rõ đơn vị, còn dùng thư viện verify sẽ giảm việc tự duy trì xử lý kiểu dữ liệu và dung sai.

#### Prevention
Kiểm ngay trước hạn, đúng hạn và ngay sau hạn bằng frozen clock.

#### Interview Answer
Nếu token mới đã báo hết hạn, tôi sẽ so đơn vị của claim và đồng hồ. Ở đây một bên là giây và bên kia là mili giây. Tôi sửa phép quy đổi rồi test lại đúng ranh giới hết hạn.

### Case: Header đăng nhập qua HTTPS không tạo cookie phiên
> group: auth | tech: sso | priority: P0 | project: -

#### Scenario
Case minh họa: Web thử nghiệm và API chạy cùng host HTTPS, dùng cookie có prefix `__Host-`.

#### Symptom
Login trả 204, nhưng bước đọc phiên không có cookie và nhận 401.

#### Root Cause
`Domain` vi phạm yêu cầu host-only của prefix. Browser hỗ trợ prefix từ chối lưu.

#### Reproduction
Trên fixture HTTPS `app.example.test` của bài test, trả hai header lần lượt. Kiểm trạng thái lưu trước lần đọc phiên.

#### Debugging
So lý do cookie bị blocked với thuộc tính thực tế của response sau proxy.

#### Tools
DevTools Network, Application và browser test dùng HTTPS.

#### Solution
Bỏ riêng `Domain` vì web và API đã dùng cùng host.

#### Code Before
```http
Set-Cookie: __Host-session=fixture; Secure; HttpOnly; Path=/; SameSite=Lax; Domain=app.example.test
```

#### Code After
```http
Set-Cookie: __Host-session=fixture; Secure; HttpOnly; Path=/; SameSite=Lax
```

#### Trade-off
Phạm vi hẹp giúp cô lập host. API ở host khác cần hợp đồng credential riêng hoặc proxy qua BFF.

#### Prevention
Kiểm browser nhận cookie và đọc được phiên ngay sau login.

#### Interview Answer
Tôi sẽ xem browser có lưu cookie sau 204 hay không. Với `__Host-`, thêm `Domain` làm cookie bị loại. Bỏ thuộc tính đó phù hợp vì API đã đi qua cùng host.

### Case: Access token hợp lệ bị từ chối khi audience chuyển sang dạng mảng
> group: auth | tech: rest-api | priority: P0 | project: -

#### Scenario
Case minh họa: Issuer triển khai profile access token dùng mảng `aud`, kể cả khi chỉ có một audience. API đã xác minh chữ ký và các claims khác nhưng dùng helper riêng để kiểm audience.

#### Symptom
API nhận đúng token dành cho dịch vụ của mình rồi báo audience không khớp.

#### Root Cause
Helper so bằng giữa `aud` và một chuỗi, nên bỏ qua biểu diễn mảng được profile chấp nhận.

#### Reproduction
Chạy hai block với cùng hai payload giả, sau khi giả định đã validate cấu trúc claim. Audience thứ nhất phải được nhận, còn audience chỉ dành cho báo cáo phải bị từ chối.

#### Debugging
Kiểm kiểu dữ liệu của audience ngay trước phép so và so với profile của access token.

#### Tools
Fixture JSON và unit test của verifier; log loại claim hoặc mã lỗi thay vì ghi token.

#### Solution
Chuẩn hóa chuỗi hợp lệ thành mảng một phần tử và tìm audience dự kiến bằng phép so chính xác.

#### Code Before
```js run
const intendedForBilling = aud => aud === "billing-api";
console.log(intendedForBilling(["billing-api"]), intendedForBilling(["report-api"]));
```
```output
false false
```

#### Code After
```js run
const intendedForBilling = aud => (Array.isArray(aud) ? aud : [aud]).includes("billing-api");
console.log(intendedForBilling(["billing-api"]), intendedForBilling(["report-api"]));
```
```output
true false
```

#### Trade-off
Helper hỗ trợ hai biểu diễn chuẩn của claim. Profile riêng có thể quy định thêm điều kiện về tập audience, nên trong sản phẩm ưu tiên bộ kiểm có cấu hình và validate kiểu dữ liệu đầy đủ.

#### Prevention
Test audience dạng chuỗi, mảng một phần tử, mảng thiếu đích cần thiết và claim sai kiểu theo profile.

#### Interview Answer
Tôi sẽ kiểm profile trước khi sửa phép so. Nếu nó nhận cả chuỗi và mảng, tôi tìm đúng audience ở từng dạng, rồi test thêm trường hợp token chỉ dành cho API khác.

### Case: Logout đã xóa cookie nhưng kho phiên vẫn báo active
> group: auth | tech: sso | priority: P0 | project: -

#### Scenario
Case minh họa: Web dùng cookie opaque và kho phiên. Handler logout chỉ trả lệnh xóa cookie.

#### Symptom
UI hiện đã đăng xuất, còn invariant test ở kho phiên báo phiên vẫn hoạt động.

#### Root Cause
Handler kết thúc credential ở browser mà bỏ qua cập nhật phiên ở server.

#### Reproduction
Chạy fixture của từng block. Kiểm `sessions.has` ngay sau logout.

#### Debugging
Theo lời gọi invalidate theo ID của phiên đã xác thực và so trạng thái trước/sau.

#### Tools
Unit test với kho in-memory và audit log đã ẩn credential.

#### Solution
Xóa bản ghi phía server trước khi trả header xóa cookie cùng tên và phạm vi.

#### Code Before
```js run
const sessions = new Set(["browser-session"]);
function logout(id) {
  return "clear-cookie";
}
console.log(logout("browser-session"), sessions.has("browser-session"));
```
```output
clear-cookie true
```

#### Code After
```js run
const sessions = new Set(["browser-session"]);
function logout(id) {
  sessions.delete(id);
  return "clear-cookie";
}
console.log(logout("browser-session"), sessions.has("browser-session"));
```
```output
clear-cookie false
```

#### Trade-off
Thu hồi phụ thuộc kho phiên. Nếu kho lỗi, ứng dụng cần phân biệt trạng thái browser và trạng thái thu hồi để xử lý theo hợp đồng.

#### Prevention
Kiểm cả response clearing cookie và việc session bị vô hiệu hóa. Giữ thao tác thu hồi idempotent.

#### Interview Answer
Tôi sẽ kiểm bản ghi phía server. Với phiên opaque, logout cần thu hồi ID trong kho rồi trả header hết hạn cookie. Tôi kiểm hai phía để biết phiên thật sự kết thúc.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| SSO, Password Management, Coordinated Logout | Experience | Smart Exchange | Tích hợp portal SSO, gồm quản lý mật khẩu, coordinated logout và TOTP reset. | Có minh chứng dự án | Nêu phạm vi tích hợp portal. Kiến thức bổ trợ phỏng vấn về session, JWT và refresh rotation. |
| REST APIs | Technical Skills + Experience | Attainia | Mở rộng REST API cho approval workflows. | Có minh chứng dự án | Nêu phần API đã mở rộng. Kiến thức bổ trợ phỏng vấn về 401, 403 và kiểm claims. |

## english

### EN: What does a session ID identify?
**VI:** Session ID nhận diện điều gì?
**Answer:** A session ID points to a session on the server. The server checks whether the session is still active.
**Answer VI:** Session ID trỏ đến một phiên phía server. Server kiểm tra xem phiên còn hoạt động hay không.
**Vocabulary:** point /pɔɪnt/ trỏ đến; active /ˈæktɪv/ còn hoạt động
**Grammar:** `Whether` mở đầu mệnh đề có hai kết quả có thể xảy ra.

### EN: Can a client read a signed JWT payload?
**VI:** Client có thể đọc payload của signed JWT không?
**Answer:** Yes, the payload uses base64url encoding. The API verifies the signature and checks the claims before it trusts them.
**Answer VI:** Có, payload dùng mã hóa biểu diễn base64url. API xác minh chữ ký và kiểm claims trước khi tin chúng.
**Vocabulary:** payload /ˈpeɪloʊd/ phần dữ liệu; trust /trʌst/ tin cậy
**Grammar:** `Before + mệnh đề` chỉ thứ tự hai hành động.

### EN: When would your API return a 403 response?
**VI:** Khi nào API của bạn trả 403?
**Answer:** It can return 403 when the user has signed in but lacks permission. For example, a reader may be unable to approve a request.
**Answer VI:** API có thể trả 403 khi người dùng đã đăng nhập nhưng thiếu quyền. Ví dụ người có quyền đọc có thể không được duyệt yêu cầu.
**Vocabulary:** permission /pɚˈmɪʃən/ quyền; approve /əˈpruv/ phê duyệt
**Grammar:** `May be unable to + động từ` diễn tả khả năng bị giới hạn.

### EN: What changes when a refresh token is rotated?
**VI:** Điều gì thay đổi khi refresh token được xoay vòng?
**Answer:** The token server consumes the current refresh token and issues a new one. The client uses the new token for its next refresh.
**Answer VI:** Token server tiêu thụ refresh token hiện tại và cấp token mới. Client dùng token mới cho lượt refresh kế tiếp.
**Vocabulary:** consume /kənˈsum/ tiêu thụ; issue /ˈɪʃu/ cấp
**Grammar:** `One` thay danh từ số ít đã nhắc đến là `refresh token`.

### EN: What does HttpOnly change for a session cookie?
**VI:** HttpOnly thay đổi điều gì đối với cookie phiên?
**Answer:** It keeps scripts from reading the cookie through browser APIs. The browser can still send the cookie with a matching request.
**Answer VI:** Nó ngăn script đọc cookie qua API browser. Browser vẫn có thể gửi cookie với request tương ứng.
**Vocabulary:** script /skrɪpt/ mã script; matching /ˈmætʃɪŋ/ phù hợp
**Grammar:** `Keep someone from doing something` diễn tả việc ngăn một hành động.

### EN: How would you handle an expired access token?
**VI:** Bạn sẽ xử lý access token hết hạn thế nào?
**Answer:** If I have a valid refresh token, I would use it at the token endpoint. If I cannot refresh because the grant has ended, I would ask the user to sign in again.
**Answer VI:** Nếu có refresh token hợp lệ, tôi sẽ dùng nó tại token endpoint. Nếu không thể refresh vì grant đã kết thúc, tôi sẽ yêu cầu người dùng đăng nhập lại.
**Vocabulary:** expired /ɪkˈspaɪɚd/ hết hạn; grant /ɡrænt/ quyền đã cấp
**Grammar:** `Ask + người + to + động từ` diễn tả việc yêu cầu ai làm gì.

## quick-review

### Key concepts

- Authentication xác lập principal. Authorization xét action với tài nguyên. Cookie mang credential theo phạm vi do browser thực thi.
- Session ID trỏ vào kho phiên. JWT dạng JWS mang claims đọc được. Access token đi tới resource server và refresh token đi tới issuer.

### Mechanisms

- Chọn thuật toán và khóa theo cấu hình → verify chữ ký → kiểm issuer, audience, loại token và thời hạn → kiểm quyền.
- Rotation tiêu thụ token hiện tại nguyên tử, giữ quan hệ family và phát hiện reuse. Single-flight giảm gửi trùng trong một client.

### Common mistakes

- Lẫn giây và mili giây, coi decode là verify hoặc nhận chung mọi loại token vào một endpoint.
- Xóa cookie và bỏ sót kho phiên. Giả định access JWT hết hiệu lực ngay khi refresh family bị thu hồi.

### Production solutions

- Đặt phạm vi cookie rõ và test cả response login lẫn request đọc phiên tiếp theo.
- Chọn kỳ hạn và cơ chế thu hồi theo cam kết của sản phẩm. Kiểm logout, hết hạn và lỗi refresh dưới các lượt gọi đồng thời.

### Interview keywords

- Principal, opaque session ID, compact JWS, NumericDate, audience, single-flight, rotation, token family.

### Câu hỏi đào sâu

- Nếu response refresh mất sau commit, client thấy gì và issuer dựa vào dấu hiệu nào để áp policy reuse?
- Nếu sản phẩm cần khóa mọi access token đang hiệu lực ngay, API phải đọc thêm trạng thái ở bước nào?
