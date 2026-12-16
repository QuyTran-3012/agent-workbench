Vì sao đăng nhập ở App A có thể mở App B, nhưng khi đăng xuất hai ứng dụng lại có trạng thái khác nhau? Bài này theo luồng SSO từ redirect, đổi code đến logout, rồi đi vào cách xác minh và reset TOTP. CV ghi nhận phạm vi tích hợp portal, coordinated logout và TOTP reset tại Smart Exchange.

## objectives

- Vẽ được luồng Authorization Code + PKCE và phân biệt access token với ID token.
- Chỉ đúng nơi tạo và kiểm `state`, `nonce` và `code_verifier`.
- Giải thích được cách tìm và thu hồi phiên RP qua front-channel hoặc back-channel.
- Tính được mã TOTP từ test vector, chọn cửa sổ thời gian và mô tả cách chặn dùng lại counter.
- Lập được các bước reset TOTP có xác minh lại và kế hoạch kiểm thử.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| single sign-on | /ˈsɪŋɡəl ˈsaɪn ˌɑn/ | đăng nhập một lần | Nhiều ứng dụng dựa trên phiên tại bên cung cấp danh tính |
| identity provider | /aɪˈdɛntəti prəˈvaɪdɚ/ | bên cung cấp danh tính | Xác thực người dùng và xác nhận danh tính cho client |
| relying party | /rɪˈlaɪɪŋ ˈpɑrti/ | bên tin cậy | Ứng dụng OIDC dùng thông tin do OpenID Provider cấp |
| authorization code | /ˌɔθərəˈzeɪʃən koʊd/ | mã ủy quyền | Mã ngắn hạn, dùng một lần tại token endpoint |
| verifier | /ˈvɛrəˌfaɪɚ/ | giá trị đối chứng | Chuỗi ngẫu nhiên giữ ở client trong giao dịch PKCE |
| challenge | /ˈtʃælɪndʒ/ | thử thách | Giá trị dẫn xuất từ verifier gửi trong authorization request |
| nonce | /nɑns/ | giá trị dùng một lần | Ràng buộc ID token với một giao dịch xác thực |
| front-channel | /ˈfrʌnt ˌtʃænəl/ | kênh qua browser | Thông điệp đi qua user agent |
| back-channel | /ˈbæk ˌtʃænəl/ | kênh server trực tiếp | Server của provider trao đổi trực tiếp với server ứng dụng |
| time step | /ˈtaɪm ˌstɛp/ | bước thời gian | Khoảng thời gian dùng cùng counter trong TOTP |
| clock drift | /ˈklɑk ˌdrɪft/ | lệch đồng hồ | Chênh lệch thời gian giữa authenticator và verifier |
| replay | /ˈriˌpleɪ/ | dùng lại | Gửi lại thông điệp hoặc mã đã được chấp nhận |

## fundamentals

### WHAT: SSO là hành vi, OAuth và OIDC là giao thức

SSO cho phép nhiều ứng dụng hưởng lợi từ một phiên đăng nhập tại provider. Mỗi ứng dụng, hay RP, có thể có phiên cục bộ riêng. Khi mở App B, browser quay qua OpenID Provider (OP). Nếu phiên OP còn hiệu lực và policy cho phép, OP có thể hoàn tất yêu cầu mà không hỏi lại mật khẩu.

OAuth 2.0 là khung ủy quyền để client lấy access token dùng với resource server. OIDC thêm lớp danh tính bằng scope `openid` và ID token để RP xác minh lần xác thực. ID token dành cho RP và chứa thông tin như issuer, subject, audience. Access token dành cho resource server. Các kiểm tra JWT chung xem bài 8.1. [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749), [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html)

### WHY: Code đi qua browser, token được đổi ở endpoint riêng

Authorization Code + PKCE giữ code ngắn hạn và ràng buộc lần đổi code vào giao dịch đã gửi challenge. Client tạo verifier ngẫu nhiên riêng cho mỗi lượt, giữ nó trong ngữ cảnh giao dịch và gửi challenge `S256`. Khi đổi code, authorization server tính lại challenge từ verifier. Confidential client vẫn phải xác thực client theo cấu hình. Implicit là luồng cũ đưa access token vào authorization response, nên tránh dùng trong thiết kế mới theo RFC 9700. [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636.html#section-4), [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.1)

### HOW: Gắn mỗi giá trị với đúng nơi kiểm tra

`state` liên hệ callback với yêu cầu được khởi tạo từ user agent. Client tạo, lưu theo giao dịch rồi kiểm giá trị trả về trước khi tiếp tục. `nonce` được gửi trong authentication request và kiểm trong ID token nếu đã gửi. PKCE ràng buộc code với verifier và được xác minh ở token endpoint. Có cấu hình PKCE hoặc OIDC hỗ trợ bảo vệ CSRF theo điều kiện của RFC 9700. Bộ ví dụ dùng cả ba để mỗi phép kiểm có vai trò rõ.

TOTP tạo mã từ shared secret và counter theo Unix time. Authenticator và verifier thống nhất `T0`, time step, HMAC và số chữ số. Verifier kiểm quanh counter hiện tại với cửa sổ nhỏ theo policy, rồi ghi nhận time step đã dùng bằng thao tác nguyên tử. Mã đã được chấp nhận trong cửa sổ phải bị từ chối nếu xuất hiện lại. [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238.html#section-5.2)

### Khi nào dùng, khi nào không

- Dùng OIDC cho đăng nhập liên ứng dụng. Nếu mục tiêu là cho client truy cập API với quyền được cấp, chỉ riêng việc có access token chưa đủ để thay hợp đồng xác thực người dùng.
- Dùng back-channel logout khi OP và RP hỗ trợ và RP có kho phiên để vô hiệu hóa trực tiếp. Front-channel đi qua browser nên phụ thuộc việc tải iframe và các chính sách browser.
- Dùng TOTP khi thiết bị tạo mã cần hoạt động offline. Với luồng cần MFA chống phishing, cân nhắc WebAuthn với public-key credential ràng buộc với RP. [W3C, Web Authentication](https://www.w3.org/TR/webauthn-3/)

### Hiểu lầm thường gặp

- Đăng xuất OP và vô hiệu hóa phiên từng RP là hai bước. Hủy phiên ở một RP cũng chưa tự hủy các phiên còn lại.
- Cửa sổ lệch giờ xét số time step. Chấp nhận một step lùi không đồng nghĩa cấp thêm đúng 30 giây cho mọi mã.
- Reset TOTP thay enrollment và cần xác minh danh tính theo luồng recovery. Đồng bộ giờ chỉ giải quyết chênh lệch thời gian.

## internals

| Bước | Bên thực hiện | Điều được kiểm hoặc ràng buộc |
|---|---|---|
| 1. Khởi tạo | RP | Lưu giao dịch ngắn hạn với issuer, redirect URI, state, nonce và verifier |
| 2. Authorize | OP | Khớp client và redirect URI đã đăng ký; dùng phiên OP hoặc yêu cầu xác thực |
| 3. Callback | RP | Khớp state và giao dịch hiện hành; đối chiếu issuer theo cấu hình và bảo vệ mix-up nếu có nhiều issuer |
| 4. Đổi code | RP và OP | Gửi code, redirect URI tương ứng và verifier; OP kiểm client khi áp dụng và đối chiếu challenge |
| 5. Nhận danh tính | RP | Verify ID token theo profile, kiểm issuer, audience, hạn và nonce nếu đã gửi |
| 6. Tạo phiên | RP | Liên kết phiên cục bộ với issuer, subject và `sid` nếu được cung cấp |

Dùng cặp `(iss, sub)` để nhận diện chủ thể tại RP. Với pairwise subject, cùng một người có thể có `sub` khác nhau tại các sector khác nhau. Kiểm `aud` chứa client ID của RP và từ chối audience bổ sung mà RP không tin cậy. Áp yêu cầu `azp` theo extension và profile đã chọn. Email có thể thay đổi. [OpenID Connect Core, ID Token Validation](https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation)

Với RP-initiated logout, RP điều hướng browser tới `end_session_endpoint` của OP. `id_token_hint` giúp OP xác định phiên cần kết thúc. OP gửi thông báo tới các RP theo kênh đã cấu hình. Sau khi gửi xong, OP mới chuyển browser về `post_logout_redirect_uri` đã đăng ký nếu đủ điều kiện. RP có thể dùng `state` để liên kết lượt quay về với yêu cầu logout. Lượt quay về tự nó không chứng minh mọi RP đã thu hồi phiên. [OIDC RP-Initiated Logout](https://openid.net/specs/openid-connect-rpinitiated-1_0.html)

Khi front-channel logout, OP tải URI logout đã đăng ký của RP qua browser bằng iframe. Nếu gửi `iss` hoặc `sid`, OP phải gửi cả hai để RP có thể đối chiếu phiên. Trạng thái RP trong iframe có thể bị hạn chế bởi chính sách third-party. Back-channel dùng HTTP POST từ OP với `logout_token`. RP kiểm chữ ký và thuật toán, `iss`, `aud`, `iat`, `exp` theo đặc tả, và đúng event back-channel logout trong `events`. Token phải có `sid` hoặc `sub` hoặc cả hai, đồng thời phải có `jti` và không có `nonce`. Kiểm `jti` đã nhận gần đây để phát hiện thông báo trùng là tùy chọn. Với `sid`, tìm phiên trong phạm vi issuer; nếu chỉ có `sub`, kết thúc các phiên phù hợp của chủ thể tại RP. [OIDC Front-Channel Logout](https://openid.net/specs/openid-connect-frontchannel-1_0.html), [OIDC Back-Channel Logout](https://openid.net/specs/openid-connect-backchannel-1_0.html)

TOTP tính `T = floor((time - T0) / X)`, encode counter thành 8 byte big-endian, tính HMAC, lấy dynamic offset từ 4 bit thấp của byte cuối, trích 31 bit rồi lấy modulo theo số chữ số. RFC 6238 dùng mặc định 30 giây và khuyên giới hạn độ trễ truyền thông thường ở tối đa một bước. Cửa sổ cho drift phụ thuộc policy, chẳng hạn xét step trước và hiện tại khi phù hợp. Mở rộng cửa sổ làm tăng số mã hợp lệ đồng thời, vì vậy cần rate limit và chống replay. [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238.html)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ coi OP là một dịch vụ và mỗi RP có một kho phiên. Sản phẩm có thể triển khai theo cụm, với nhiều tab, endpoint logout độc lập và lỗi chuyển thông báo. RP nên xử lý logout idempotent và theo dõi cả việc nhận thông báo lẫn kết quả thu hồi phiên. TOTP cần cho verifier sử dụng shared secret, chẳng hạn giải mã từ kho được bảo vệ hoặc thực hiện HMAC trong nơi quản lý khóa. Hạn chế quyền truy cập và cập nhật counter nguyên tử xuyên instance. Khi thay enrollment, tách trạng thái counter của khóa mới với khóa cũ.

## workflow

```seq
title: Tạo phiên RP với Authorization Code và PKCE
actors: Browser | RP | OP
Browser -> RP: Bắt đầu đăng nhập
RP --> Browser: Redirect với state, nonce và challenge S256
Browser -> OP: Authorization request
OP --> Browser: Redirect về RP với code và state
Browser -> RP: Callback
RP -> OP: Đổi code kèm verifier
OP --> RP: ID token và access token
RP --> Browser: Tạo cookie của phiên RP
```

Đọc từ trên xuống. Hai redirect đi qua browser, còn token exchange ở ví dụ này đi từ backend RP. Khi browser trở lại callback, RP kiểm giao dịch trước khi dùng code. Sau đó RP xác minh ID token và thiết lập phiên riêng.

Trong simulator SSO, chọn **Đăng nhập App A** rồi **Bước kế** cho tới khi có phiên. Làm tiếp với **Đăng nhập App B** và theo dõi đoạn dùng lại phiên OP. Chọn **Đăng xuất từ App A** và dừng ở từng bước để nhận diện phiên OP và phiên RP nào đã bị xóa. Dùng bảng cơ chế để đối chiếu với chính sách logout thực tế.

## code

### Ví dụ 1: Tính PKCE S256 bằng test vector

Dùng verifier công khai ở phụ lục RFC 7636 để thấy thách thức chính xác là gì.

```js run
import { createHash } from "node:crypto";

const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
console.log(createHash("sha256").update(verifier, "ascii").digest("base64url"));
```
```output
E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
```

Hash nhận bytes ASCII của chính chuỗi verifier, sau đó digest được encode base64url không padding. Ở authorization request chỉ gửi challenge và phương thức `S256`. Khi đổi code mới gửi verifier. [RFC 7636, Appendix B](https://www.rfc-editor.org/rfc/rfc7636.html#appendix-B)

**Lỗi thường gặp** Decode verifier thành bytes trước khi hash, hoặc gửi digest hex.

**Ứng dụng production** Dùng thư viện giao thức; khi tự tạo giá trị đầu vào cho thư viện, dùng nguồn ngẫu nhiên mật mã cho từng giao dịch, chẳng hạn base64url từ 32 byte ngẫu nhiên. Giá trị cố định chỉ phục vụ test vector.

### Ví dụ 2: Đối chiếu test vector TOTP SHA-1

Dùng secret ASCII công khai trong RFC 6238 với mốc Unix time 59 giây và cấu hình tám chữ số của test vector.

```js run
import { createHmac } from "node:crypto";

const seconds = 59;
const counter = Buffer.alloc(8);
counter.writeBigUInt64BE(BigInt(Math.floor(seconds / 30)));
const hash = createHmac("sha1", "12345678901234567890").update(counter).digest();
const offset = hash[hash.length - 1] & 0x0f;
const value = hash.readUInt32BE(offset) & 0x7fffffff;
console.log(counter.readBigUInt64BE().toString());
console.log(String(value % 100_000_000).padStart(8, "0"));
```
```output
1
94287082
```

Counter bằng 1 vì thời gian nằm trong bước thứ hai tính từ epoch. HMAC dùng 8 byte counter. Sau truncation, modulo lấy tám chữ số và `padStart` giữ các số 0 ở đầu. [RFC 6238, Appendix B](https://www.rfc-editor.org/rfc/rfc6238.html#appendix-B)

**Lỗi thường gặp** Hash chuỗi thập phân của counter hoặc parse mã thành số ngay ở UI rồi làm mất số 0 đầu.

**Ứng dụng production** Dùng thư viện TOTP đã kiểm test vector và cấu hình thống nhất với authenticator. Giữ secret ngoài log và chỉ lưu trữ ở nơi verifier được phép đọc.

### Ví dụ 3: Chọn cửa sổ thời gian trước khi so mã

Mô phỏng chỉ xét step hiện tại và step liền trước để dung nạp việc nhập mã ngay lúc chuyển bước.

```js run
const step = timeSeconds => Math.floor(timeSeconds / 30);
const serverStep = step(61);
const acceptedSteps = [serverStep, serverStep - 1];
for (const generatedAt of [29, 59, 61]) {
  console.log(generatedAt, acceptedSteps.includes(step(generatedAt)));
}
```
```output
29 false
59 true
61 true
```

Server ở giây 61 tính step 2 và thử step 1. Mã sinh ở giây 29 thuộc step 0. `true` ở đây chỉ nghĩa là step nằm trong phạm vi xét. Verifier thật còn phải so mã, kiểm giới hạn lượt và đánh dấu counter đã dùng.

**Lỗi thường gặp** Mở rộng cửa sổ tùy ý để chữa lỗi đồng hồ hoặc nhầm cửa sổ với TTL cố định tính từ lúc mở app.

**Ứng dụng production** Theo dõi sai lệch thời gian và lỗi qua ranh giới step bằng timestamp làm tròn. Lưu kết quả kiểm theo enrollment, không log mã nhập.

## comparison

| Cơ chế | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Logout cục bộ tại RP | Một ứng dụng kiểm soát được phiên của mình | Phiên OP và các RP khác có thể còn | Chức năng kết thúc riêng phiên ứng dụng |
| OIDC front-channel | Dùng browser để chuyển thông báo đến các RP | Iframe, third-party policy và điều hướng có thể ảnh hưởng giao nhận | OP và RP hỗ trợ, có kiểm chứng trên browser cần phục vụ |
| OIDC back-channel | Server RP có thể đổi trạng thái phiên dù browser đã đóng | Cần endpoint, xác minh Logout Token và lập chỉ mục phiên | RP có kho phiên và cần xử lý đồng bộ phía server |
| TOTP | Thiết bị tạo mã offline, dễ tích hợp authenticator | Shared secret, lệch giờ và mã có thể bị phishing | MFA với policy chấp nhận mã nhập tay |

## questions

### Q: SSO là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: sso | project: -

**Ngắn:** SSO là mô hình dùng lại lần đăng nhập tại một provider cho nhiều ứng dụng. Mỗi ứng dụng vẫn có thể tạo và quản lý phiên cục bộ của riêng mình.

**Sâu:** App B gửi authentication request và OP có thể dùng phiên hiện hành nếu đáp ứng policy. Yêu cầu xác thực mới hoặc MFA có thể khiến OP hỏi người dùng. **Bẫy follow-up.** Cookie phiên App A không cần được chia cho App B.

### Q: OAuth 2.0 là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: sso | project: -

**Ngắn:** OAuth 2.0 là khung ủy quyền cho client truy cập tài nguyên bằng access token. Resource server quyết định quyền truy cập dựa trên token và chính sách của nó.

**Sâu:** Authorization server cấp token cho client theo grant; resource server có thể là dịch vụ khác. OAuth 2.0 tự nó không quy định ID token cho client. **Bẫy follow-up.** `client_credentials` có thể đại diện quyền của client mà không xác thực người dùng cuối.

### Q: OpenID Connect là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: sso | project: -

**Ngắn:** OIDC thêm lớp danh tính trên OAuth 2.0. Ứng dụng yêu cầu scope `openid`, rồi xác minh ID token để biết OP đã xác thực chủ thể nào cho ứng dụng.

**Sâu:** RP kiểm issuer, audience, thời hạn, chữ ký theo profile và nonce nếu đã gửi. Nếu dùng UserInfo, subject trả về phải khớp ID token. **Bẫy follow-up.** ID token hướng tới RP; API tài nguyên nhận access token theo hợp đồng riêng.

### Q: PKCE là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: sso | project: -

**Ngắn:** PKCE buộc lượt đổi authorization code chứng minh biết verifier của giao dịch. Client gửi challenge trước, rồi gửi verifier khi đổi code để server kiểm hai giá trị khớp nhau.

**Sâu:** Với `S256`, challenge là base64url không padding của SHA-256 trên chuỗi verifier. Dùng verifier ngẫu nhiên cho mỗi lượt. **Bẫy follow-up.** Confidential client vẫn xác thực tại token endpoint theo cấu hình; PKCE gắn giao dịch, còn client authentication xác thực client.

### Q: State, nonce và PKCE khác nhau ở điểm nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: sso | project: -

**Ngắn:** Client kiểm `state` tại callback để khớp lượt đang mở. Client kiểm `nonce` trong ID token để khớp lần xác thực. Token endpoint kiểm verifier theo PKCE để khớp với code.

**Sâu:** Ba giá trị được so ở các điểm khác nhau và bảo vệ các liên kết khác nhau. Giữ trạng thái ngắn hạn theo từng giao dịch và tiêu thụ đúng lượt. **Bẫy follow-up.** Bắt đầu hai lần đăng nhập không nên ghi đè cùng một slot rồi chờ callback về đúng thứ tự.

### Q: TOTP là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: totp | project: -

**Ngắn:** TOTP là mã dùng một lần tạo từ secret chung và bước thời gian. Authenticator và server tính cùng thuật toán, nên thiết bị có thể sinh mã ngay cả khi offline.

**Sâu:** Mặc định thường là step 30 giây theo RFC 6238. Counter là timestamp đã chia theo step, không phải số lần đăng nhập. **Bẫy follow-up.** Hai mã hiển thị giống nhau ở hai step có thể là trùng do modulo; đánh dấu replay theo enrollment và counter.

### Q: Vì sao nên chọn Authorization Code + PKCE cho ứng dụng mới?
> type: practical | difficulty: middle | priority: P0 | skills: sso | project: -

**Ngắn:** Tôi chọn Code + PKCE vì browser chỉ nhận code trong authorization response, còn đổi code diễn ra ở token endpoint với verifier. Implicit từng đưa access token qua authorization response và đã lỗi thời cho thiết kế mới.

**Sâu:** Code phải ngắn hạn, dùng một lần và gắn với client cùng redirect URI đã dùng. Dùng PKCE với `S256` và redirect URI đăng ký chính xác. **Bẫy follow-up.** Trong public client, nhúng cố định client secret vào bundle không biến nó thành confidential client.

### Q: Front-channel logout và back-channel logout khác nhau thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: sso | project: -

**Ngắn:** Front-channel gửi thông báo qua browser, thường bằng iframe. Back-channel gửi Logout Token từ OP thẳng đến RP, rồi RP xác minh và thu hồi phiên phía server.

**Sâu:** Nếu có `sid`, RP tìm phiên theo issuer và ID phiên OP; khi back-channel chỉ có `sub`, xử lý theo ngữ nghĩa logout đối với chủ thể. **Bẫy follow-up.** Một server nhận thông báo thành công vẫn cần vô hiệu hóa phiên tại kho mà request kế tiếp thực sự đọc.

### Q: Vì sao không nên tăng drift window để giảm lỗi TOTP?
> type: follow-up | difficulty: middle | priority: P1 | skills: totp | project: -

**Ngắn:** Cửa sổ rộng làm nhiều mã cùng được xét hợp lệ. Tôi sẽ kiểm đồng hồ và lỗi ở ranh giới step trước, rồi đặt cửa sổ nhỏ, rate limit và chặn mã đã dùng.

**Sâu:** Policy có thể chọn step hiện tại và một step quá khứ cho độ trễ, hoặc bù drift có giới hạn sau xác minh. Ghi nhận matched counter trong giao dịch nguyên tử. **Bẫy follow-up.** Rate limit không thay cho replay prevention khi hai request hợp lệ đến cùng lúc.

### Q: Quy trình reset TOTP cần kiểm tra những gì?
> type: production | difficulty: senior | priority: P0 | skills: totp | project: -

**Ngắn:** Tôi sẽ yêu cầu xác minh lại qua factor còn hiệu lực hoặc luồng recovery đã kiểm soát. Sau khi xác nhận enrollment mới hoạt động, tôi vô hiệu hóa secret cũ và ghi audit event.

**Sâu:** Giới hạn tuổi và phạm vi của yêu cầu reset. Kích hoạt secret mới và hủy trạng thái cũ một cách nhất quán. Gửi thông báo phù hợp và áp policy cho các phiên có sẵn. **Bẫy follow-up.** Chỉ dựa vào cookie cũ đang đăng nhập có thể hạ mức bảo vệ của MFA.

## cases

### Case: Callback từ hai tab bị ghép nhầm lượt đăng nhập
> group: auth | tech: sso | priority: P0 | project: -

#### Scenario
Case minh họa: Hai tab trong cùng phiên browser khởi tạo hai lượt đăng nhập. Adapter lưu mọi giao dịch callback vào một slot chung.

#### Symptom
Tab mở trước nhận lỗi đối chiếu state sau khi tab thứ hai bắt đầu luồng.

#### Root Cause
Ghi giao dịch mới vào cùng key ghi đè giao dịch cũ.

#### Reproduction
Chạy từng block. Tạo giao dịch A rồi B, sau đó xử lý callback A, callback B và lượt gửi lại callback A.

#### Debugging
Theo correlation ID của giao dịch và xem thời điểm cấu hình ghi đè slot.

#### Tools
Fixture in-memory và browser test mở hai tab; lọc giá trị state, nonce và verifier khỏi log.

#### Solution
Lưu theo state trong namespace của session khởi tạo và tiêu thụ giao dịch khi tìm thấy. Ví dụ chỉ có một session owner.

#### Code Before
```js run
const pending = new Map();
const key = state => "login";
function begin(state, tx) { pending.set(key(state), { state, tx }); }
function match(state) {
  const row = pending.get(key(state));
  if (row?.state !== state) return "missing";
  pending.delete(key(state));
  return row.tx;
}
begin("state-A", "tab-A");
begin("state-B", "tab-B");
console.log(match("state-A"), match("state-B"), match("state-A"));
```
```output
missing tab-B missing
```

#### Code After
```js run
const pending = new Map();
const key = state => state;
function begin(state, tx) { pending.set(key(state), { state, tx }); }
function match(state) {
  const row = pending.get(key(state));
  if (row?.state !== state) return "missing";
  pending.delete(key(state));
  return row.tx;
}
begin("state-A", "tab-A");
begin("state-B", "tab-B");
console.log(match("state-A"), match("state-B"), match("state-A"));
```
```output
tab-A tab-B missing
```

#### Trade-off
Nhiều giao dịch cùng tồn tại, nên cần TTL và giới hạn lưu. Với kho dùng chung, lấy và xóa giao dịch trong một thao tác nguyên tử.

#### Prevention
Kiểm hai callback về theo cả hai thứ tự, callback đã xử lý và giao dịch đã hết hạn.

#### Interview Answer
Tôi sẽ so lượt callback với lượt tạo state. Nếu mỗi tab ghi cùng một slot, lượt mở sau đè lượt trước. Tôi lưu riêng theo giao dịch và kiểm cả hai thứ tự callback.

### Case: Thư viện PKCE tạo challenge khác test vector
> group: auth | tech: sso | priority: P0 | project: -

#### Scenario
Case minh họa: Adapter mới dùng crypto chuẩn nhưng cấu hình định dạng digest sai.

#### Symptom
Fixture test yêu cầu 43 ký tự base64url, còn adapter trả 64 ký tự hex.

#### Root Cause
Digest SHA-256 giống bytes mong đợi, nhưng biểu diễn văn bản không đúng S256.

#### Reproduction
Chạy hai phiên bản với cùng verifier công khai. Kiểm cả độ dài và kết quả so toàn chuỗi với challenge trong ví dụ 1.

#### Debugging
Kiểm chiều dài và cách biểu diễn digest ngay sau hàm băm.

#### Tools
`node:crypto` và test vector RFC 7636 Appendix B.

#### Solution
Đổi đúng định dạng của `digest` sang `base64url`.

#### Code Before
```js run
import { createHash } from "node:crypto";
const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const challenge = createHash("sha256").update(verifier, "ascii").digest("hex");
const expected = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
console.log(challenge.length, challenge === expected);
```
```output
64 false
```

#### Code After
```js run
import { createHash } from "node:crypto";
const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const challenge = createHash("sha256").update(verifier, "ascii").digest("base64url");
const expected = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
console.log(challenge.length, challenge === expected);
```
```output
43 true
```

#### Trade-off
Dùng encoder built-in giảm lỗi padding. Test đủ chuỗi để phát hiện cả digest đúng độ dài nhưng sai dữ liệu.

#### Prevention
Ghim test vector RFC và kiểm một lượt đổi code thành công với OP test.

#### Interview Answer
Tôi sẽ đối chiếu test vector trước. SHA-256 trả 32 byte, nhưng hex và base64url biểu diễn khác nhau. Với S256, tôi dùng đúng base64url không padding.

### Case: RP ghi nhận logout nhưng không tìm thấy phiên cục bộ
> group: auth | tech: sso | priority: P0 | project: -

#### Scenario
Case minh họa: Một Logout Token đã được validate. Handler cần tìm session của đúng issuer và `sid`.

#### Symptom
Handler ghi nhận thông báo nhưng kho phiên vẫn giữ bản ghi cần thu hồi.

#### Root Cause
Index được tạo theo issuer và `sid`, còn handler lookup theo issuer và subject.

#### Reproduction
Chạy từng fixture. Bản ghi thuộc `session-A` và token fixture có cả `sid` lẫn `sub`.

#### Debugging
So cấu trúc index lúc tạo phiên với key handler dùng sau khi verify token.

#### Tools
Test session store và audit log chỉ ghi kết quả lookup và số phiên được thu hồi.

#### Solution
Dùng `sid` đúng với index ở nhánh logout theo phiên. Nhánh logout chỉ theo subject cần index riêng.

#### Code Before
```js run
const key = (iss, value) => JSON.stringify([iss, value]);
const event = { iss: "https://op.example.test", sid: "session-A", sub: "user-A" };
const sessions = new Map([[key(event.iss, event.sid), "local-A"]]);
console.log(sessions.delete(key(event.iss, event.sub)));
```
```output
false
```

#### Code After
```js run
const key = (iss, value) => JSON.stringify([iss, value]);
const event = { iss: "https://op.example.test", sid: "session-A", sub: "user-A" };
const sessions = new Map([[key(event.iss, event.sid), "local-A"]]);
console.log(sessions.delete(key(event.iss, event.sid)));
```
```output
true
```

#### Trade-off
Duy trì index theo phiên giúp thu hồi đúng phạm vi. Khi một `sid` có nhiều phiên cục bộ cần lưu tập ID và xóa tất cả phù hợp.

#### Prevention
Test logout theo `sid` với hai phiên của cùng người dùng và test thông báo trùng.

#### Interview Answer
Tôi sẽ tách bước verify Logout Token khỏi bước tìm phiên. Fixture này lưu theo `sid` nên dùng subject không tìm được bản ghi. Tôi sửa key rồi kiểm phiên khác của cùng người vẫn giữ nguyên.

### Case: Hai lượt xác nhận TOTP cùng tiêu thụ một time step
> group: auth | tech: totp | priority: P0 | project: -

#### Scenario
Case minh họa: Verifier đã so khớp mã và trả cùng counter cho hai lượt trong bài test đồng thời.

#### Symptom
Cả hai lượt đều được ghi nhận là xác minh thành công.

#### Root Cause
Bước ghi nhận matched counter không kiểm nó đã được tiêu thụ trong enrollment hiện tại.

#### Reproduction
Chạy fixture dùng một enrollment và đưa cùng counter đã match vào hai lần. So kết quả thứ hai.

#### Debugging
Theo dõi matched counter dạng số và kết quả ghi atomically, tránh ghi secret hoặc OTP.

#### Tools
Unit test giao kèo tiêu thụ và integration test với hai transaction tại kho thật.

#### Solution
Ghi counter nếu chưa có trong cửa sổ lưu dùng lại. Kho thật dùng ràng buộc duy nhất theo enrollment và counter hoặc cơ chế nguyên tử tương đương.

#### Code Before
```js run
const consumed = new Set();
function accept(matchedCounter) {
  consumed.add(matchedCounter);
  return true;
}
console.log(accept(42), accept(42));
```
```output
true true
```

#### Code After
```js run
const consumed = new Set();
function accept(matchedCounter) {
  if (consumed.has(matchedCounter)) return false;
  consumed.add(matchedCounter);
  return true;
}
console.log(accept(42), accept(42));
```
```output
true false
```

#### Trade-off
Lưu theo counter hỗ trợ các step đến không theo thứ tự nếu cửa sổ cho phép. Chỉ giữ bản ghi đến khi step không còn được xét theo policy, tính cả drift đã cấu hình.

#### Prevention
Test sát ranh giới time step và xác nhận chỉ một transaction ghi được cùng cặp enrollment-counter. Nếu cùng mã khớp nhiều step trong cửa sổ, đừng chọn counter chưa dùng để chấp nhận lại mã đã khớp counter đã dùng. Có thể từ chối trường hợp khớp nhiều step theo policy.

#### Interview Answer
Tôi sẽ so mã trước, rồi coi counter đã match là dữ liệu cần tiêu thụ đúng một lần. Khi có nhiều instance, kho chung phải thắng một lượt ghi và từ chối lượt còn lại.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| SSO, Password Management, Coordinated Logout | Experience | Smart Exchange | Tích hợp portal SSO gồm quản lý mật khẩu và coordinated logout. | Có minh chứng dự án | Kể đúng phạm vi tích hợp. Kiến thức bổ trợ phỏng vấn về IdP, OAuth, OIDC và kênh logout. |
| TOTP Reset | Experience | Smart Exchange | Tích hợp chức năng TOTP reset của portal. | Có minh chứng dự án | Mô tả phần reset đã làm. Kiến thức bổ trợ phỏng vấn về RFC 6238, drift và xử lý counter. |

## english

### EN: Why can a second app sign in without asking for a password?
**VI:** Vì sao ứng dụng thứ hai có thể đăng nhập mà không hỏi mật khẩu?
**Answer:** The identity provider may still have an active session. It can use that session to sign the user in to the second app.
**Answer VI:** Identity provider có thể vẫn còn phiên hoạt động. Nó có thể dùng phiên này để đăng nhập người dùng vào ứng dụng thứ hai.
**Vocabulary:** identity /aɪˈdɛntəti/ danh tính; provider /prəˈvaɪdɚ/ bên cung cấp
**Grammar:** `May + động từ` diễn tả khả năng.

### EN: What does an ID token tell the client?
**VI:** ID token cho client biết điều gì?
**Answer:** It tells the client which user the provider authenticated. The client checks the token before creating a local session.
**Answer VI:** Nó cho client biết provider đã xác thực người dùng nào. Client kiểm token trước khi tạo phiên cục bộ.
**Vocabulary:** authenticate /ɔˈθɛntəˌkeɪt/ xác thực; local /ˈloʊkəl/ cục bộ
**Grammar:** `Before + V-ing` diễn tả việc kiểm token xảy ra trước lúc tạo phiên.

### EN: Where is the PKCE verifier checked?
**VI:** PKCE verifier được kiểm ở đâu?
**Answer:** The token endpoint checks it when the client exchanges the code. It checks whether the verifier matches the original challenge.
**Answer VI:** Token endpoint kiểm verifier lúc client đổi code. Endpoint kiểm verifier có khớp challenge ban đầu hay không.
**Vocabulary:** exchange /ɪksˈtʃeɪndʒ/ trao đổi; original /əˈrɪdʒənəl/ ban đầu
**Grammar:** `When + mệnh đề` xác định thời điểm kiểm tra.

### EN: How does a back-channel logout reach an app?
**VI:** Back-channel logout đến ứng dụng như thế nào?
**Answer:** The provider sends a Logout Token to the app's server. The server checks the token and ends the matching sessions.
**Answer VI:** Provider gửi Logout Token đến server của ứng dụng. Server kiểm token và kết thúc các phiên tương ứng.
**Vocabulary:** reach /ritʃ/ đến; matching /ˈmætʃɪŋ/ tương ứng
**Grammar:** `App's server` dùng sở hữu cách để chỉ server của ứng dụng.

### EN: Why can a TOTP code fail near a time boundary?
**VI:** Vì sao mã TOTP có thể lỗi gần ranh giới thời gian?
**Answer:** The device and server may use different time steps. A small window can allow for a short delay.
**Answer VI:** Thiết bị và server có thể dùng các step khác nhau. Một cửa sổ nhỏ có thể dung nạp độ trễ ngắn.
**Vocabulary:** boundary /ˈbaʊndəri/ ranh giới; delay /dɪˈleɪ/ độ trễ
**Grammar:** `Allow for + danh từ` nghĩa là tính đến một điều kiện.

### EN: What would you verify before replacing a TOTP secret?
**VI:** Bạn sẽ xác minh gì trước khi thay TOTP secret?
**Answer:** I would ask the user to verify their identity again. I would confirm that the new enrollment works before disabling the old one.
**Answer VI:** Tôi sẽ yêu cầu người dùng xác minh lại danh tính. Tôi sẽ xác nhận enrollment mới hoạt động trước khi vô hiệu hóa cái cũ.
**Vocabulary:** replace /rɪˈpleɪs/ thay thế; enrollment /ɪnˈroʊlmənt/ lượt đăng ký
**Grammar:** `The old one` thay cho cụm `the old enrollment`.

## quick-review

### Key concepts

- SSO dựa vào phiên OP và các phiên RP cục bộ. OAuth 2.0 cấp quyền; OIDC thêm danh tính qua ID token.
- Authorization response đi qua browser với code. Với backend RP, token exchange diễn ra giữa RP và OP.

### Mechanisms

- `state` khớp callback, `nonce` khớp ID token, verifier PKCE khớp challenge ở token endpoint.
- Front-channel qua browser. Back-channel xác minh Logout Token và tra phiên theo issuer và `sid`, hoặc chủ thể theo profile.
- TOTP tính counter theo time step, HMAC rồi truncate, sau đó tiêu thụ matched counter nguyên tử.

### Common mistakes

- Xem email là định danh duy nhất xuyên issuer, hoặc dùng ID token làm access token.
- Lẫn kỳ hạn phiên OP với kỳ hạn phiên RP. Mở cửa sổ TOTP quá rộng để bù lỗi đồng hồ.

### Production solutions

- Lưu giao dịch đăng nhập ngắn hạn theo từng lượt. Kiểm callback nhiều tab và lỗi xác thực.
- Test logout bằng trạng thái trong kho RP, gồm lượt gửi trùng và giao nhận không hoàn tất.
- Giới hạn thử mã TOTP, kiểm ranh giới step và yêu cầu xác minh lại khi reset.

### Interview keywords

- Authorization Code, PKCE S256, RP, OP, issuer, state, nonce, Logout Token, `sid`, drift window, matched counter.

### Câu hỏi đào sâu

- Nếu App A gọi logout nhưng App B vẫn truy cập được, bạn kiểm đường thông báo hay kho phiên trước dựa trên dấu hiệu nào?
- Khi đổi TOTP secret, làm sao biết counter đã dùng thuộc enrollment cũ hay mới?
