> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 4. HTTP & WEB SECURITY

## Lý thuyết trọng tâm
**HTTP request/response:** method, URL, headers, body, status. `GET` đọc, `POST` thường tạo/thực hiện hành động, `PUT` thay thế, `PATCH` cập nhật một phần, `DELETE` xóa. Idempotency nói về hiệu ứng của request lặp, không phải response giống hệt.

**HTTPS/TLS** bảo vệ dữ liệu trên đường truyền và xác thực endpoint dựa trên chứng chỉ, không tự loại bỏ mọi lỗ hổng ứng dụng.

**CORS** là cơ chế browser kiểm soát truy cập response cross-origin; preflight `OPTIONS` xuất hiện trong những trường hợp nhất định. CORS không phải lớp authorization.

**Authentication** xác minh danh tính; **authorization** quyết định quyền. Session cookies có thể dùng `HttpOnly`, `Secure`, `SameSite`; token trong JavaScript-accessible storage có rủi ro nếu XSS. CSRF chủ yếu liên quan việc browser tự gửi credentials; XSS cho phép attacker script chạy trong origin.

**Cache-Control** điều khiển cache; `ETag`/`If-None-Match` hỗ trợ conditional requests. **CSP** giảm một số rủi ro XSS nhưng không thay thế output encoding/sanitization.

## Production cases
### Case 1 — CORS bị hiểu nhầm là backend lỗi
- **Triệu chứng:** Postman chạy, browser bị chặn.
- **Nguyên nhân:** Browser enforcement, origin/credentials/preflight config.
- **Debug:** Network tab kiểm tra `OPTIONS`, `Access-Control-Allow-Origin`, credentials.
- **Sửa:** Cấu hình CORS theo allowlist cụ thể; không dùng wildcard origin cùng credentialed requests.

### Case 2 — Stored XSS qua user content
- **Triệu chứng:** Nội dung người dùng làm chạy script trong trang.
- **Nguyên nhân:** Render HTML không được sanitize/escape đúng context.
- **Sửa:** Render text mặc định, sanitize HTML khi bắt buộc, CSP defense-in-depth.

### Case 3 — Refresh-token storm
- **Triệu chứng:** Hàng loạt request 401 gọi refresh cùng lúc.
- **Nguyên nhân:** Mỗi request tự refresh độc lập.
- **Sửa:** Single-flight refresh; retry giới hạn; logout khi refresh thất bại.
- **Trade-off:** Phải xử lý refresh fail và requests chờ chung đúng cách.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Request** | /rɪˈkwest/ | Yêu cầu |
| **Response** | /rɪˈspɑːns/ | Phản hồi |
| **Authentication** | /ɔːˌθen.tɪˈkeɪ.ʃən/ | Xác thực danh tính |
| **Authorization** | /ˌɔː.θɚ.əˈzeɪ.ʃən/ | Phân quyền |
| **Encryption** | /ɪnˈkrɪp.ʃən/ | Mã hóa |
| **Vulnerability** | /ˌvʌl.nɚ.əˈbɪl.ə.ti/ | Lỗ hổng |
| **Cookie** | /ˈkʊk.i/ | Cookie |
| **Preflight** | /ˈpriː.flaɪt/ | Yêu cầu kiểm tra trước |
| **Idempotent** | /ˌaɪ.demˈpoʊ.tənt/ | Lặp lại không đổi hiệu ứng |
| **Origin** | /ˈɔːr.ə.dʒɪn/ | Nguồn |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “The response is blocked by the browser's CORS policy.”

**Dịch:** Response bị browser chặn theo chính sách CORS.

**Ngữ pháp:** Passive Voice. **Cấu trúc:** `Subject + be + past participle + by + agent`.


---

<a id="bài-5"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — CORS preflight thất bại
- **Tín hiệu:** CORS preflight thất bại.
- **Giả thuyết nguyên nhân:** Headers/method không được phép.
- **Cách điều tra:** Inspect OPTIONS; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cấu hình CORS đúng origin.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — CSRF với cookie auth
- **Tín hiệu:** CSRF với cookie auth.
- **Giả thuyết nguyên nhân:** Thiếu anti-CSRF.
- **Cách điều tra:** Cross-site reproduction; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** SameSite + CSRF token.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — XSS qua HTML injection
- **Tín hiệu:** XSS qua HTML injection.
- **Giả thuyết nguyên nhân:** Unsanitized HTML.
- **Cách điều tra:** Payload test an toàn; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Escape/sanitize + CSP.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Refresh token bị lộ
- **Tín hiệu:** Refresh token bị lộ.
- **Giả thuyết nguyên nhân:** Lưu token ở client không an toàn.
- **Cách điều tra:** Storage audit; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** HttpOnly cookie phù hợp.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — 401 retry loop
- **Tín hiệu:** 401 retry loop.
- **Giả thuyết nguyên nhân:** Interceptor đệ quy.
- **Cách điều tra:** Network waterfall; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Single-flight refresh + stop condition.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — HTTP cache dữ liệu nhạy cảm
- **Tín hiệu:** HTTP cache dữ liệu nhạy cảm.
- **Giả thuyết nguyên nhân:** Cache-Control sai.
- **Cách điều tra:** Response headers; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** no-store khi cần.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — IDOR/BOLA
- **Tín hiệu:** IDOR/BOLA.
- **Giả thuyết nguyên nhân:** Thiếu object-level auth.
- **Cách điều tra:** Cross-user API test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Server authorization.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Rate limit bypass
- **Tín hiệu:** Rate limit bypass.
- **Giả thuyết nguyên nhân:** Chỉ giới hạn UI.
- **Cách điều tra:** API load test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Server rate limits.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Mixed content
- **Tín hiệu:** Mixed content.
- **Giả thuyết nguyên nhân:** HTTP asset trên HTTPS.
- **Cách điều tra:** Console warnings; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** HTTPS tất cả assets.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Cookie không gửi
- **Tín hiệu:** Cookie không gửi.
- **Giả thuyết nguyên nhân:** SameSite/credentials sai.
- **Cách điều tra:** Cookie tab; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cấu hình cookie và fetch đúng.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 04; viết một minimal reproduction và lưu bước tái hiện.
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
