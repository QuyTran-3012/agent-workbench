Khi browser báo lỗi CORS, request đã đến server chưa, và kiểm soát nào bảo vệ thao tác ghi? Bài này kiểm tra cách browser diễn giải HTML, cách API xử lý request có phiên, cách driver gửi truy vấn SQL và cách backend giữ secret. Kinh nghiệm JavaScript và REST API trong CV là điểm xuất phát để giải thích quyết định ở cả frontend và backend.

## objectives

- Xác định được sink có thể diễn giải dữ liệu thành HTML và chọn biện pháp theo ngữ cảnh.
- Phân biệt được CSRF, CORS và authorization, rồi đọc đúng kết quả của preflight.
- Giải thích được giới hạn SameSite bằng ví dụ same-site nhưng khác origin.
- Chuyển được truy vấn nối chuỗi sang bind parameters và chọn sort key bằng allowlist.
- Vạch được đường đi của secret từ nơi cấp đến runtime, kèm cách xoay khóa và kiểm log.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| cross-site scripting | /ˈkrɔs ˈsaɪt ˈskrɪptɪŋ/ | chèn script vào ngữ cảnh web | Dữ liệu không tin cậy gây thực thi code trong ngữ cảnh trang |
| request forgery | /rɪˈkwɛst ˈfɔrdʒəri/ | giả mạo yêu cầu | Browser của người dùng gửi thao tác trái với ý định của họ |
| origin | /ˈɔrədʒɪn/ | nguồn gốc web | Với URL HTTP(S), tổ hợp scheme, host và port |
| preflight | /ˈpriˌflaɪt/ | yêu cầu kiểm trước | Fetch dùng OPTIONS để kiểm một số CORS request trước khi gửi request chính |
| credential | /krɪˈdɛnʃəl/ | thông tin xác thực | Ví dụ cookie phiên hoặc token |
| sanitization | /ˌsænətəˈzeɪʃən/ | làm sạch dữ liệu | Loại cấu trúc ngoài policy trong dữ liệu cần giữ dưới dạng markup |
| parameterized query | /pəˈræməˌtəˌraɪzd ˈkwɪri/ | truy vấn tham số hóa | Tách giá trị đầu vào khỏi cú pháp SQL |
| allowlist | /əˈlaʊˌlɪst/ | danh sách cho phép | Tập giá trị hoặc nguồn được chấp nhận rõ ràng |
| secret rotation | /ˈsikrət roʊˈteɪʃən/ | xoay vòng bí mật | Thay credential và thu hồi giá trị cũ theo vòng đời |
| redaction | /rɪˈdækʃən/ | che dữ liệu nhạy cảm | Loại secret và credential trước khi ghi telemetry |

## fundamentals

### WHAT: Mỗi lớp có một câu hỏi kiểm soát riêng

XSS xảy ra khi dữ liệu không tin cậy thành code chạy trong ngữ cảnh trang. Stored và reflected mô tả đường dữ liệu đi qua lưu trữ hoặc phản hồi. DOM-based mô tả đường xử lý qua code phía client và một sink DOM. Các mô tả có thể giao nhau. Ví dụ bình luận được lưu và frontend dùng một HTML sink có thể liên quan cả lưu trữ lẫn xử lý DOM.

CSRF xảy ra khi browser dùng thông tin xác thực được gửi tự động để thực hiện request mà người dùng không chủ ý. CORS là giao thức browser dùng cùng Fetch để quyết định quyền đọc response cross-origin, kèm preflight cho các request thuộc diện cần kiểm trước. Access control của API vẫn do server thực hiện với danh tính và quyền trên tài nguyên. [Fetch Standard, CORS protocol](https://fetch.spec.whatwg.org/#http-cors-protocol), [OWASP, CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

### WHY: Khác origin vẫn có thể cùng site

`https://app.example.test` và `https://api.example.test` khác origin vì khác host, nhưng cùng schemeful site vì cùng scheme và registrable domain. Quyết định SameSite dựa trên site và ngữ cảnh request; CORS dựa trên origin. SameSite có ích để giảm gửi cookie cross-site, nhưng không bao phủ sibling origin cùng site. `Lax` vẫn cho phép cookie ở điều hướng top-level cross-site với phương thức an toàn. Bởi vậy GET phải giữ semantics đọc. Một số browser dùng mặc định nới hơn một thời gian ngắn cho cookie mới khi thiếu thuộc tính SameSite. Đặt thuộc tính tường minh và dùng biện pháp CSRF của ứng dụng. [IETF, Cookies: HTTP State Management Mechanism](https://httpwg.org/http-extensions/draft-ietf-httpbis-rfc6265bis.html)

### HOW: Giữ dữ liệu ở đúng ngữ cảnh

Với plain text, dùng rendering mặc định của framework hoặc `textContent` cho text node. Với rich text, dùng sanitizer có policy cho phép tag, attribute và URL cần thiết. Khi dữ liệu đi vào URL, kiểm scheme và đích theo hợp đồng. HTML escaping một giá trị không làm nó tự động an toàn trong URL, CSS hoặc JavaScript. CSP thêm lớp giảm khả năng chạy script ngoài policy; nonce của CSP dành cho script trên response đó và khác mục đích với nonce của OIDC.

Với SQL, driver gửi giá trị qua bind parameters. Identifier và hướng sắp xếp thuộc cấu trúc SQL nên chọn từ map cố định. Dùng tài khoản DB đặc quyền tối thiểu. Với secret, cấp quyền đọc theo service identity, lấy từ secret manager hoặc cơ chế cấp được kiểm soát và đưa vào runtime server. Secret đã đưa vào browser bundle được xem là công khai. Với việc đổi khóa theo lịch, có thể cho hai phiên bản hợp lệ trong khoảng ngắn nếu nơi cấp hỗ trợ. Kiểm consumer đã dùng credential mới rồi thu hồi credential cũ. Khi nghi lộ, ưu tiên thời điểm thu hồi theo mức rủi ro. [OWASP, Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)

### Khi nào dùng, khi nào không

- Với cookie session và thao tác ghi, dùng CSRF token ràng buộc với phiên và kiểm Origin theo policy phù hợp. Xem thuộc tính cookie ở bài 8.1. Kiểm tra chính xác origin và có quy tắc khi header vắng mặt.
- Với web client hợp lệ ở origin khác, cấu hình CORS cho đúng origin, method và headers. Credentialed CORS dùng origin cụ thể và `Access-Control-Allow-Credentials: true`; cookie còn chịu Fetch credentials mode và policy browser.
- Với rich text chỉ bật tập khả năng sản phẩm cần. Triển khai CSP Report-Only để quan sát rồi chuyển sang enforcement sau khi kiểm script hợp lệ. [W3C, Content Security Policy Level 3](https://www.w3.org/TR/CSP3/)

### Hiểu lầm thường gặp

- CORS không phải cơ chế chống CSRF tổng quát. Request đủ điều kiện gửi không qua preflight vẫn có thể tới server khi browser không cho JavaScript đọc response. CORS cũng không giới hạn HTTP client ngoài browser.
- Dùng ORM không đảm bảo mọi raw query đã bind tham số. Input validation kiểm shape, độ dài và miền giá trị; parameterization giữ ranh giới cú pháp.
- Secret trong biến môi trường vẫn có thể xuất hiện khi ứng dụng log cả cấu hình hoặc đóng gói vào bundle. Kiểm đầu ra build và telemetry cùng với cấu hình runtime.

## internals

| Bước | Ai thực hiện | Điều cần kiểm |
|---|---|---|
| 1. Xác định origin | Browser | Scheme, host và port xác định origin nguồn và đích |
| 2. Xét preflight | Browser | Method hoặc header ngoài diện safelist có thể cần OPTIONS; cache preflight có thể đáp ứng |
| 3. Trả quyết định CORS | Server | Origin được phép, method/header cần thiết và credentials theo hợp đồng |
| 4. Gửi request chính | Browser | Cookie còn tùy credentials mode, scope, SameSite và policy browser |
| 5. Xử lý thao tác | API | Kiểm authentication, authorization, CSRF nếu dùng credential tự động, và validate input |
| 6. Ghi dữ liệu và log | API, DB | Bind giá trị vào SQL, dùng quyền tối thiểu và không ghi credential |
| 7. Cho script đọc | Browser | Kiểm CORS trên response chính sau khi API có thể đã ghi dữ liệu |

Preflight CORS thông thường không gửi cookie cross-origin. Vì vậy lớp xử lý OPTIONS cần trả policy CORS phù hợp trước yêu cầu session của request chính. Nếu preflight bị từ chối, browser không gửi request chính phụ thuộc preflight đó. Nếu request không cần preflight, việc thiếu header CORS trên response thường làm Fetch báo lỗi cho script sau khi request đã đi. Khi phản hồi origin động từ allowlist, thêm `Vary: Origin` để cache xét đúng biến thể. [Fetch Standard, CORS-preflight fetch](https://fetch.spec.whatwg.org/#cors-preflight-fetch)

Với cookie session, synchronizer token là giá trị server sinh và ràng buộc với phiên. Client gửi token qua header hoặc field thích hợp của thao tác ghi. Server so token trước side effect. Nếu dùng double-submit, chọn biến thể ký và gắn với phiên. Chính sách Origin có thể từ chối origin ngoài tập tin cậy và xử lý trường hợp thiếu Origin bằng Referer hoặc từ chối theo hợp đồng. Các biện pháp này có giả định rằng origin hợp lệ không bị XSS. [OWASP, CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

### Mô hình đơn giản hóa và implementation thực tế

Bảng mô tả credentialed Fetch giữa hai origin. Điều hướng tài liệu, tải subresource và request gửi từ service không cùng hành xử với Fetch ở trang. Chính sách browser và loại request quyết định có cookie hay preflight. Ở phía server, tách lớp CORS khỏi gate xác thực và phân quyền. Phạm vi authorization theo tài nguyên xem bài 8.3. Secure API còn cần HTTPS, xác minh schema, giới hạn tải hoặc tần suất theo endpoint, mã lỗi phù hợp và cấu hình cache cho dữ liệu nhạy cảm. Thiết kế DTO và logging xem bài 4.6.

## workflow

```seq
title: Một thao tác ghi có cookie qua hai origin
actors: Browser | API | DB
Browser -> API: OPTIONS kiểm origin, method và headers
API --> Browser: Trả policy CORS cho origin đã cấu hình
Browser -> API: POST kèm cookie và CSRF token
API -> DB: Ghi sau khi kiểm phiên, quyền và CSRF
DB --> API: Xác nhận cập nhật
API --> Browser: Trả trạng thái và header CORS
```

Đọc từ trên xuống với web `app.example.test` và API `api.example.test` cùng HTTPS. Browser chỉ gửi POST trong ví dụ sau khi policy preflight cho phép. Dù request tới server, API vẫn kiểm phiên, quyền tài nguyên và CSRF trước khi ghi. Khi debug, đối chiếu Network với audit của API theo request ID để biết request dừng trước server, bị từ chối tại gate hay chỉ lỗi đọc phản hồi trên browser.

## code

### Ví dụ 1: Hiển thị dữ liệu nhập như văn bản

Tên nhãn cần hiện nguyên văn, có ký tự dấu ngoặc nhọn. Đoạn sau chạy trong tài liệu browser.

```js
const label = document.createElement("span");
label.textContent = "Ký hiệu <b> trong hướng dẫn";
document.body.append(label);
console.log(label.textContent, label.childElementCount);
```

Kết quả mong đợi là text giữ nguyên dấu ngoặc và `childElementCount` bằng 0. DOM tạo text node thay vì chuyển dữ liệu thành cây HTML. Nếu sản phẩm cần một liên kết, tạo cấu trúc link rồi đặt text và kiểm URL theo policy.

**Lỗi thường gặp** Dùng HTML sink cho toàn chuỗi để hiển thị một phần định dạng, khiến nội dung nhập được parser diễn giải.

**Ứng dụng production** Review các vị trí render HTML ngoài cơ chế escape mặc định, rồi dùng sanitizer cho những nơi thực sự hỗ trợ rich text. [OWASP, XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)

### Ví dụ 2: Trả preflight cho frontend đã đăng ký

Ứng dụng gửi JSON và header CSRF nên request trong ví dụ cần preflight nếu chưa có kết quả cache hợp lệ. Đây là response OPTIONS cho origin đã khớp allowlist.

```http
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: https://app.example.test
Access-Control-Allow-Credentials: true
Access-Control-Allow-Methods: POST
Access-Control-Allow-Headers: Content-Type, X-CSRF-Token
Vary: Origin
```

Kết quả mong đợi là Fetch có thể tiếp tục gửi POST nếu các kiểm tra khác đạt. Request chính cần credentials mode `include` với cookie cross-origin, và response chính vẫn cần các header CORS tương ứng để script đọc được. Nếu policy OPTIONS thay đổi theo method hoặc headers được yêu cầu, cấu hình cache cũng phải phản ánh các chiều đó.

**Lỗi thường gặp** Đặt wildcard origin cho response cần credential hoặc yêu cầu session cookie ngay từ OPTIONS.

**Ứng dụng production** Trả policy chỉ cho origin đã đăng ký và kiểm riêng authentication, authorization, CSRF ở POST.

### Ví dụ 3: Bind giá trị tìm kiếm và giới hạn cột sắp xếp

Fixture tạo hai trường mà driver như node-postgres nhận qua `query(text, values)`. Đoạn chạy offline in dữ liệu chuyển cho driver.

```js run
const columns = new Map([["recent", "created_at"], ["name", "display_name"]]);
function buildSearch(orgId, name, sort) {
  const column = columns.get(sort) ?? "created_at";
  const text = "SELECT id FROM contacts WHERE org_id = $1 AND display_name = $2 ORDER BY " + column;
  return { text, values: [orgId, name] };
}

const query = buildSearch("org-a", "O'Neil", "name");
console.log(query.text);
console.log(JSON.stringify(query.values));
```
```output
SELECT id FROM contacts WHERE org_id = $1 AND display_name = $2 ORDER BY display_name
["org-a","O'Neil"]
```

`orgId` là tenant đã được xác minh ở bước quyền trước ví dụ. Driver bind nó cùng tên. Tên cột đi từ map do code kiểm soát, vì placeholder dành cho giá trị. [node-postgres, Parameterized query](https://node-postgres.com/features/queries#parameterized-query), [OWASP, SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)

**Lỗi thường gặp** Dùng chuỗi sort raw từ client, hoặc đặt placeholder với kỳ vọng nó trở thành tên cột.

**Ứng dụng production** Tách giá trị truy vấn, cú pháp động và phạm vi dữ liệu. Kiểm quyền DB và test tên hợp lệ có dấu nháy.

### Ví dụ 4: Dựng header CSP với nonce mới cho tài liệu HTML

Tạo nonce riêng cho mỗi lần dựng response. Block kiểm hình dạng policy mà không in giá trị sinh ngẫu nhiên.

```js run
import { randomBytes } from "node:crypto";

const nonce = randomBytes(16).toString("base64");
const policy = [
  "default-src 'self'",
  "script-src 'nonce-" + nonce + "'",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");
console.log(nonce.length);
console.log(policy.includes("'unsafe-inline'"));
```
```output
24
false
```

Server trả chuỗi qua header `Content-Security-Policy` và gán cùng nonce vào các script element mà response tin cậy. Nonce dùng ngẫu nhiên đủ mạnh và phải thay giữa các response. Với tài liệu cache, phối hợp cache và cách sinh nonce; CSP dựa trên hash có thể phù hợp hơn cho script tĩnh.

**Lỗi thường gặp** Dùng một nonce cố định cho mọi response hoặc nghĩ CSP Report-Only thực thi chặn script.

**Ứng dụng production** Đo lỗi policy bằng report đã lọc dữ liệu, rồi bật enforcement. CSP bổ sung cho render an toàn và sanitizer đúng ngữ cảnh. [W3C, Content Security Policy Level 3](https://www.w3.org/TR/CSP3/)

## comparison

| Kiểm soát | Ưu điểm | Giới hạn hoặc chi phí | Khi dùng |
|---|---|---|---|
| Text rendering hoặc sanitizer đúng ngữ cảnh | Xử lý dữ liệu ở điểm browser diễn giải | Rich text cần policy và cập nhật sanitizer | Dữ liệu người dùng xuất hiện trong DOM |
| CSP | Giảm các đường thực thi script ngoài policy | Phải quản lý nonce hoặc hash và tương thích script hợp lệ | Document responses của web app |
| CSRF token + Origin check | API xác minh thao tác từ ngữ cảnh tin cậy | Cần hợp đồng token và xử lý header vắng mặt | Thao tác dùng cookie hoặc credential gửi tự động |
| CORS allowlist | Giới hạn các origin được đọc qua browser | Chỉ thực thi ở browser; phải quản lý preflight và cache | API có frontend cross-origin đã biết |
| Bind parameters + allowlist cấu trúc | Giá trị đầu vào giữ nguyên vai trò dữ liệu | Identifier động cần map riêng | Query theo filter và sort từ client |

## questions

### Q: XSS là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: javascript | project: -

**Ngắn:** XSS xảy ra khi dữ liệu không tin cậy biến thành code chạy trong ngữ cảnh trang. Tôi sẽ lần từ nguồn dữ liệu đến sink rồi sửa đúng ngữ cảnh render.

**Sâu:** Với text, dùng text node hoặc rendering có escape mặc định. Với rich text, dùng sanitizer được duy trì và giới hạn các tag, attribute, URL. **Bẫy follow-up.** Dữ liệu có thể đi qua API hợp lệ về schema rồi vẫn gặp HTML sink ở frontend.

### Q: CSRF là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: rest-api | project: -

**Ngắn:** CSRF là việc browser của người dùng gửi một yêu cầu ngoài ý định của họ cùng credential có sẵn, như cookie phiên. API nên xác minh ngữ cảnh của thao tác ghi.

**Sâu:** Synchronizer token do server ràng buộc theo phiên và kiểm trước side effect. Origin checks và SameSite bổ sung tùy flow. **Bẫy follow-up.** Một endpoint cập nhật qua GET có thể làm yếu giả định bảo vệ của Lax.

### Q: CORS là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: rest-api | project: -

**Ngắn:** CORS là cách browser và server thỏa thuận cho JavaScript ở origin khác đọc response. Với một số request, browser hỏi trước qua OPTIONS rồi mới gửi request chính.

**Sâu:** Fetch xét method, headers và credentials mode theo protocol. Response của request chính cũng cần header CORS phù hợp. **Bẫy follow-up.** HTTP client ngoài browser không dựa vào lớp thực thi CORS để áp giới hạn.

### Q: SQL injection là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: rest-api | project: -

**Ngắn:** SQL injection xảy ra khi dữ liệu đầu vào bị đưa vào cú pháp SQL. Tôi bind giá trị bằng tham số và dùng allowlist cho phần cấu trúc như tên cột sort.

**Sâu:** Validation kiểm dữ liệu hợp lệ theo nghiệp vụ. Driver xử lý giá trị bind riêng với nội dung câu lệnh. Raw query trong ORM vẫn cần xem cách truyền tham số. **Bẫy follow-up.** Placeholder không thay cho identifier trong `ORDER BY`.

### Q: CSP là gì?
> type: fundamental | difficulty: middle | priority: P1 | skills: javascript | project: -

**Ngắn:** CSP là policy phản hồi mà browser áp để giới hạn nguồn và cách nội dung chạy. Ví dụ server dùng nonce mới cho HTML response và chỉ đánh dấu các script đã tin cậy.

**Sâu:** `script-src` điều khiển script; `object-src` và `base-uri` chặn các khả năng riêng. Report-Only tạo tín hiệu quan sát mà không chặn theo policy đó. **Bẫy follow-up.** CSP không thay thế cách render an toàn ở sink.

### Q: Browser báo lỗi CORS thì server đã chạy thao tác ghi chưa?
> type: mechanism | difficulty: middle | priority: P1 | skills: rest-api | project: -

**Ngắn:** Phải xem Network. Nếu preflight thất bại, POST phụ thuộc nó chưa được browser gửi. Nếu POST đã đi và response thiếu header CORS, server vẫn có thể đã xử lý thao tác.

**Sâu:** So log theo request ID và trạng thái OPTIONS với POST. Khi thao tác ghi đã đến backend, kiểm audit side effect trước khi retry. **Bẫy follow-up.** Refresh trang hoặc thử lại ngay có thể gửi thêm một thao tác ghi.

### Q: SameSite=Lax có đủ để chặn mọi CSRF không?
> type: follow-up | difficulty: middle | priority: P1 | skills: rest-api | project: -

**Ngắn:** Tôi xem Lax như một lớp giảm gửi cookie cross-site. Điều hướng top-level bằng GET vẫn có ngoại lệ, và origin khác có thể cùng site. Tôi vẫn bảo vệ thao tác ghi ở server.

**Sâu:** Xét schemeful site khác với origin và giữ GET an toàn. CSRF token ràng buộc phiên hoặc kiểm origin tin cậy theo hợp đồng giúp chống request ngoài ý định. **Bẫy follow-up.** Nếu thiếu SameSite, mặc định của browser có thể có ngoại lệ khác với Lax tường minh.

### Q: Cấu hình CORS thế nào cho frontend ở subdomain riêng?
> type: practical | difficulty: middle | priority: P1 | skills: rest-api | project: -

**Ngắn:** Tôi cho phép chính xác origin frontend và những method, headers cần dùng. Nếu gửi cookie, client cần bật credentials và server trả origin cụ thể cùng header cho phép credentials.

**Sâu:** Cấu hình OPTIONS và response chính, tính cả `Vary: Origin` với reflection có allowlist. Cookie còn phụ thuộc domain, path và policy browser. **Bẫy follow-up.** Cho phép đọc response không thay phép kiểm quyền tài nguyên.

### Q: Nếu phát hiện secret xuất hiện trong artifact build thì xử lý thế nào?
> type: production | difficulty: senior | priority: P1 | skills: javascript, rest-api | project: -

**Ngắn:** Tôi sẽ coi secret đó có thể đã lộ, thu hồi hoặc xoay credential tại nơi cấp, rồi thay luồng build để secret chỉ vào runtime server. Tôi cũng rà log và artifact đã phát hành theo quy trình sự cố.

**Sâu:** Xác định consumer, quyền và thời gian ảnh hưởng; cấp secret mới với phạm vi tối thiểu và kiểm canary. Sau khi chuyển consumer, thu hồi giá trị cũ, hoặc thu hồi ngay nếu rủi ro yêu cầu. **Bẫy follow-up.** Xóa file build hiện tại không ngăn bản sao cũ tiếp tục tồn tại.

### Q: API tạo hóa đơn cần những kiểm tra nào ngoài schema?
> type: production | difficulty: middle | priority: P1 | skills: rest-api | project: -

**Ngắn:** Tôi kiểm danh tính, quyền tạo trong tenant, CSRF nếu dùng cookie và hạn mức của endpoint. Khi ghi DB, tôi dùng tham số bind và lọc dữ liệu nhạy cảm khỏi log.

**Sâu:** Schema kiểm kiểu dữ liệu và field hợp lệ; policy kiểm resource đang tham chiếu và quyền được đặt từng trường. Các thao tác retry cần hợp đồng idempotency phù hợp, xem bài 4.7. **Bẫy follow-up.** Một `organizationId` đúng định dạng không chứng minh user thuộc organization đó.

## cases

### Case: Nhãn chứa ký hiệu HTML hiển thị sai trên giao diện
> group: rendering | tech: javascript | priority: P1 | project: -

#### Scenario
Case minh họa: Nhãn hướng dẫn nhập chuỗi có dấu ngoặc nhọn, và hợp đồng UI yêu cầu giữ nguyên ký tự.

#### Symptom
Browser hiển thị một phần nội dung thành chữ đậm trong fixture thay vì hiện nguyên văn tag.

#### Root Cause
Đường render dùng sink HTML cho trường plain text.

#### Reproduction
Chạy từng block trong một trang fixture. Mẫu chỉ chứa markup định dạng vô hại. So `childElementCount` và chuỗi hiển thị.

#### Debugging
Xem cây DOM sau bước render để xác định browser tạo element hay text node.

#### Tools
DevTools Elements và browser test khẳng định text và số child element.

#### Solution
Dùng `textContent` tại đúng sink. Giữ nguyên dữ liệu nhãn.

#### Code Before
```js
const node = document.createElement("span");
node.innerHTML = "Ký hiệu <b>mẫu</b>";
document.body.append(node);
console.log(node.textContent, node.childElementCount);
```

#### Code After
```js
const node = document.createElement("span");
node.textContent = "Ký hiệu <b>mẫu</b>";
document.body.append(node);
console.log(node.textContent, node.childElementCount);
```

#### Trade-off
Plain text hiển thị nguyên văn ký hiệu. Nếu sản phẩm cần rich text, sẽ cần sanitizer theo hợp đồng khác.

#### Prevention
Test nội dung nhập gồm dấu ngoặc nhọn, dấu nháy và Unicode; review các sink HTML.

#### Interview Answer
Tôi sẽ xem node chứa text hay element do parser tạo. Trường này được định nghĩa là plain text, nên tôi đổi sang `textContent` và kiểm lại browser giữ nguyên chuỗi.

### Case: Gate ghi dữ liệu bỏ sót kiểm tra token ràng buộc với phiên
> group: security | tech: rest-api | priority: P1 | project: -

#### Scenario
Case minh họa: Endpoint dùng cookie session. Unit test của gate truyền kết quả đã xác thực phiên và kết quả đối chiếu CSRF.

#### Symptom
Assertion mong từ chối khi thiếu CSRF token, nhưng gate trả cho phép.

#### Root Cause
Nhánh quyết định chỉ dùng trạng thái phiên và bỏ kết quả kiểm token. CORS middleware của API xử lý nhiệm vụ riêng.

#### Reproduction
Chạy hai block mô phỏng kết quả của gate bằng boolean, không cần browser hay endpoint. Fixture cuối có cả hai điều kiện hợp lệ.

#### Debugging
Trace quyết định auth và CSRF riêng trước lúc handler ghi dữ liệu.

#### Tools
Unit test của gate và integration test kiểm handler không ghi khi quyết định từ chối.

#### Solution
Yêu cầu phiên hợp lệ và kết quả kiểm token ràng buộc với phiên cùng đạt.

#### Code Before
```js run
function canWrite(sessionValid, csrfValid) {
  return sessionValid;
}
console.log(canWrite(true, false), canWrite(true, true));
```
```output
true true
```

#### Code After
```js run
function canWrite(sessionValid, csrfValid) {
  return sessionValid && csrfValid;
}
console.log(canWrite(true, false), canWrite(true, true));
```
```output
false true
```

#### Trade-off
Client hợp lệ cần lấy và gửi token đúng phiên. Quy định rõ cách làm mới token khi phiên đổi để tránh lỗi trong tab vẫn đang mở.

#### Prevention
Test token thiếu, token của phiên khác và token hợp lệ. Kiểm cả trạng thái ghi trong DB.

#### Interview Answer
Tôi sẽ kiểm thao tác ghi có đi qua CSRF guard hay không. Cookie hợp lệ cho biết phiên, còn token giúp xác minh thao tác đến qua luồng được dự kiến. Tôi sửa gate và kiểm trường hợp thiếu token không tạo cập nhật.

### Case: Bộ lọc danh bạ báo lỗi với tên có dấu nháy
> group: database | tech: rest-api | priority: P1 | project: -

#### Scenario
Case minh họa: API tìm theo tên đầy đủ và bộ test dùng tên hợp lệ `O'Neil`.

#### Symptom
Trong đường cũ, truy vấn nối chuỗi tạo cú pháp SQL sai thay vì tìm đúng tên.

#### Root Cause
Giá trị được nội suy vào literal SQL. Dấu nháy trong tên làm thay đổi chuỗi lệnh gửi tới parser.

#### Reproduction
Giả sử DB test có bảng `contacts` và một dòng `O'Neil`. Với driver node-postgres, dùng cùng tên fixture để kiểm lỗi cũ và kiểm bản sửa trả đúng dòng.

#### Debugging
Kiểm ở môi trường test xem tên xuất hiện trong SQL text hay trong mảng values của driver. Che dữ liệu người dùng trong log ngoài fixture.

#### Tools
Integration test với database dùng riêng và API `query` của driver.

#### Solution
Bind tên vào tham số `$1`. Giữ nguyên cột và phép so bằng.

#### Code Before
```js
await db.query("SELECT id FROM contacts WHERE display_name = '" + name + "'");
```

#### Code After
```js
await db.query("SELECT id FROM contacts WHERE display_name = $1", [name]);
```

#### Trade-off
Bind giữ đúng kiểu dữ liệu theo hợp đồng driver. Khi có wildcard tìm kiếm theo pattern, vẫn cần quyết định nghiệp vụ về ký tự wildcard.

#### Prevention
Test tên có dấu nháy và ký tự Unicode. Review raw query theo text và danh sách giá trị.

#### Interview Answer
Tôi sẽ kiểm tên được đưa vào text SQL hay bind riêng. Ở đây dấu nháy là ký tự hợp lệ trong tên. Bind tham số giúp DB nhận nguyên giá trị và giữ cú pháp cố định.

### Case: Log lúc khởi động lộ credential của kết nối dịch vụ
> group: deployment | tech: rest-api, javascript | priority: P1 | project: -

#### Scenario
Case minh họa: Bootstrap đọc secret ở runtime và ghi toàn bộ object config để QA xem khi startup.

#### Symptom
Test phát hiện sentinel của secret xuất hiện trong log khởi động.

#### Root Cause
Lệnh log serialize cả config, gồm trường credential cần giới hạn quyền đọc.

#### Reproduction
Chạy hai phiên bản với marker giả. Test kiểm marker có xuất hiện trong log và chỉ in kết quả boolean.

#### Debugging
Lần đường đi của trường credential từ config loader tới logger và các đầu nhận telemetry.

#### Tools
Unit test logger dùng sentinel giả và cấu hình redaction ở nơi thu log.

#### Solution
Chỉ ghi tên môi trường cần cho chẩn đoán. Secret vẫn tồn tại trong runtime để tạo kết nối.

#### Code Before
```js run
const config = { environment: "test", apiKey: "fixture-marker" };
const startupLog = JSON.stringify(config);
console.log(startupLog.includes(config.apiKey));
```
```output
true
```

#### Code After
```js run
const config = { environment: "test", apiKey: "fixture-marker" };
const startupLog = JSON.stringify({ environment: config.environment });
console.log(startupLog.includes(config.apiKey));
```
```output
false
```

#### Trade-off
Log theo allowlist bỏ bớt tín hiệu cấu hình, đổi lại giảm phụ thuộc vào việc nhớ che từng trường mới. Có thể giữ mã phiên bản cấu hình công khai để đối soát.

#### Prevention
Quét log và artifact với sentinel test, kiểm redaction cho headers và config lồng. Với sự cố thật, xử lý thu hồi và xoay credential theo vòng đời. [OWASP, Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)

#### Interview Answer
Tôi sẽ theo trường secret từ runtime tới logger và thu hẹp dữ liệu được ghi. Nếu giá trị thật đã đi vào hệ thống log, tôi xử lý thu hồi và xoay credential cùng với sửa logging.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| REST APIs | Technical Skills + Experience | Attainia | Mở rộng REST API cho approval workflows, gồm validation khi sửa và xóa. | Có minh chứng dự án | Trình bày phần API đã làm. Kiến thức bổ trợ phỏng vấn về CSRF, CORS, SQL parameterization và bảo vệ endpoint. |
| JavaScript | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc phong cách JavaScript/TypeScript. | Có minh chứng dự án | Dùng kinh nghiệm viết rule làm điểm xuất phát. Kiến thức bổ trợ phỏng vấn về DOM sinks, CSP và dữ liệu build. |

## english

### EN: How do you display untrusted text in the DOM?
**VI:** Bạn hiển thị văn bản không tin cậy trong DOM thế nào?
**Answer:** I use a text node for plain text. If the feature needs rich HTML, I use a sanitizer with a clear policy.
**Answer VI:** Tôi dùng text node cho văn bản thường. Nếu tính năng cần rich HTML, tôi dùng sanitizer có policy rõ ràng.
**Vocabulary:** untrusted /ʌnˈtrʌstɪd/ không tin cậy; plain /pleɪn/ dạng thường
**Grammar:** `If + hiện tại đơn` diễn tả điều kiện chọn cách xử lý.

### EN: What does a CORS preflight check?
**VI:** CORS preflight kiểm tra gì?
**Answer:** The browser asks whether the server allows the request from that origin. It checks the planned method and headers before sending the main request.
**Answer VI:** Browser hỏi server có cho phép request từ origin đó hay không. Nó kiểm method và headers dự kiến trước khi gửi request chính.
**Vocabulary:** planned /plænd/ dự kiến; main /meɪn/ chính
**Grammar:** `Before + V-ing` nêu việc xảy ra trước một hành động.

### EN: Why do cookie-based writes need CSRF protection?
**VI:** Vì sao thao tác ghi dùng cookie cần bảo vệ CSRF?
**Answer:** A browser can send the session cookie automatically. The server should check that the write came through the expected flow.
**Answer VI:** Browser có thể tự gửi cookie phiên. Server nên kiểm thao tác ghi có đi qua luồng được dự kiến hay không.
**Vocabulary:** automatically /ˌɔtəˈmætɪkli/ tự động; expected /ɪkˈspɛktɪd/ dự kiến
**Grammar:** `Should + động từ` diễn tả hành động nên thực hiện.

### EN: Why should a SQL query bind user input?
**VI:** Vì sao truy vấn SQL nên bind đầu vào của người dùng?
**Answer:** Binding keeps the value separate from the SQL command. A name with a quote can stay a normal search value.
**Answer VI:** Bind giữ giá trị tách khỏi lệnh SQL. Tên có dấu nháy vẫn là giá trị tìm kiếm bình thường.
**Vocabulary:** separate /ˈsɛpərət/ tách biệt; quote /kwoʊt/ dấu nháy
**Grammar:** `Keep A separate from B` mô tả việc giữ hai phần tách rời.

### EN: What does a script nonce do in a CSP header?
**VI:** Script nonce trong header CSP có tác dụng gì?
**Answer:** It allows a script with the matching nonce under that policy. The server creates a fresh nonce for each HTML response.
**Answer VI:** Nó cho phép script có nonce tương ứng theo policy đó. Server tạo nonce mới cho mỗi HTML response.
**Vocabulary:** nonce /nɑns/ giá trị dùng một lần; fresh /frɛʃ/ mới
**Grammar:** `Each + danh từ số ít` nhấn mạnh từng response riêng.

### EN: What would you do if an API secret appeared in logs?
**VI:** Bạn sẽ làm gì nếu API secret xuất hiện trong log?
**Answer:** I would rotate the credential and check which services use it. I would change the logger so it records only the fields we need.
**Answer VI:** Tôi sẽ xoay credential và kiểm dịch vụ nào dùng nó. Tôi sẽ sửa logger để chỉ ghi trường cần thiết.
**Vocabulary:** rotate /ˈroʊteɪt/ xoay vòng; record /rɪˈkɔrd/ ghi lại
**Grammar:** `So + mệnh đề` chỉ kết quả mong muốn của thay đổi.

## quick-review

### Key concepts

- XSS liên quan đến cách browser diễn giải dữ liệu. CSRF liên quan đến credential browser gửi tự động. CORS điều phối quyền đọc response cross-origin.
- Origin gồm scheme, host và port. Schemeful site dùng scheme và registrable domain đối với các host ví dụ. Hai origin khác nhau có thể cùng site.

### Mechanisms

- OPTIONS xác nhận policy cho một số request trước khi gửi request chính. API vẫn kiểm quyền và CSRF trước khi ghi.
- Bind parameters tách dữ liệu khỏi câu lệnh. Allowlist chọn phần cú pháp được phép. CSP nonce mới cho mỗi HTML response và gắn vào script tin cậy.

### Common mistakes

- Cho rằng lỗi CORS nghĩa là API chưa xử lý. Dùng wildcard origin với credentials. Dựa riêng vào SameSite khi có sibling origin cùng site.
- Dùng một kiểu escaping cho mọi sink. Ghi cả config vào log hoặc để secret vào artifact frontend.

### Production solutions

- Kiểm browser Network cùng audit ở API. Test thiếu CSRF token, scope sai, tên có dấu nháy và UI render plain text.
- Cấp secret riêng theo service identity, lọc telemetry và diễn tập xoay credential. Kiểm CSP report trước khi bật enforcement.

### Interview keywords

- DOM sink, synchronizer token, schemeful site, CORS preflight, `Vary: Origin`, bind parameters, CSP nonce, redaction.

### Câu hỏi đào sâu

- Nếu POST trả thành công ở log backend nhưng frontend nhận lỗi CORS, bạn sẽ xem những header nào và kiểm gì trước khi retry?
- Khi phải thêm rich text và dynamic sort, mỗi tính năng cần giữ dữ liệu trong ngữ cảnh nào và kiểm phần cấu trúc ở đâu?
