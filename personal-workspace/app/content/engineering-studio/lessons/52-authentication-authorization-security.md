# Phần 6: Xác thực, phân quyền và bảo mật

Session vs JWT, OAuth2/OIDC, RBAC/ABAC, Multi-tenant RLS, OWASP Top 10 và quản lý bí mật.

> **Thời gian:** Tuần 11

## Mục tiêu

- So sánh Session (Stateful, dễ thu hồi lập tức) vs JWT (Stateless, khó thu hồi nhưng giảm tải DB).
- OAuth2 và OpenID Connect (OIDC) luồng Authorization Code Flow với PKCE.
- Kiểm tra phân quyền nghiêm ngặt tại Server: RBAC vs ABAC.
- Cách ly dữ liệu Multi-tenant bằng Row-Level Security (RLS).
- Phòng thủ OWASP Top 10: XSS (CSP, HttpOnly cookie), CSRF (SameSite, Anti-CSRF token), SSRF, SQL Injection.
- Mã hóa dữ liệu tại chỗ (At-Rest với AES-256-GCM) và trên đường truyền (In-Transit với TLS 1.3).
- Thực hiện rà soát bảo mật toàn diện trên một module ứng dụng.
- Lập bảng phân tích mô hình đe dọa (Threat Model) theo mô hình STRIDE.

## Bảo mật Toàn diện: Session vs JWT, RBAC, Multi-tenant & OWASP Top 10

> **Thời lượng:** 4 giờ

Bảo mật không phải là tính năng gắn thêm vào sau, mà là tư duy nền tảng. Nguyên tắc cốt lõi: 'Không bao giờ tin tưởng client' (Zero Trust). Mọi kiểm tra quyền ẩn/hiện trên giao diện chỉ mang tính tiện ích cho người dùng (UX); server bắt buộc phải xác thực lại danh tính và quyền hạn trước mọi hành động đọc/ghi dữ liệu.

### Danh mục trọng tâm
- [ ] Session, cookie, JWT, refresh token; đánh đổi giữa chúng
- [ ] OAuth2/OIDC, SSO (đối chiếu Better Auth trong personal-workspace/)
- [ ] Phân quyền: RBAC, ABAC, kiểm tra quyền ở server
- [ ] Multi-tenant: tách dữ liệu theo tenant, row-level security
- [ ] OWASP Top 10: XSS, CSRF, SSRF, injection; CORS, CSP
- [ ] Quản lý secret, mã hóa khi lưu và khi truyền, nguyên tắc quyền tối thiểu
- [ ] Rate limiting và chống lạm dụng

### Ví dụ thực tế: Mô hình Phân quyền & Mã hóa Bí mật trong Personal Workspace

Trong Personal Workspace: Ứng dụng dùng Better Auth với session lưu trong PostgreSQL (`Session.token`). Quyền được kiểm tra chặt chẽ tại server action bằng `canAccess({ role, modules }, slug)`. Các API key AI của YouTube Studio được mã hóa AES-256-GCM trong file `secret.ts`, key mã hóa lấy từ biến môi trường ngoài code.

### Điểm cốt lõi
- JWT không thể thu hồi lập tức nếu không có Blacklist lưu trong Redis (lúc đó JWT mất đi ưu điểm stateless).
- ID dạng số tuần tự (1, 2, 3) tạo lỗ hổng IDOR (Insecure Direct Object Reference); luôn dùng UUIDv4/v7 hoặc NanoID cho public URLs.

### Cạm bẫy & Đánh đổi
- Lưu JWT trong `localStorage` mở toang cửa cho các cuộc tấn công XSS đánh cắp toàn bộ phiên đăng nhập; luôn lưu token trong cookie `HttpOnly, Secure, SameSite=Lax/Strict`.

## Báo cáo Threat Model & Rà Soát Lỗ Hổng

> **Thời lượng:** 3 giờ

Áp dụng khung STRIDE (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege) để phân tích các điểm yếu tiềm tàng và đề xuất biện pháp khắc phục theo thứ tự ưu tiên.

### Điểm cốt lõi
- Nguyên tắc Quyền Tối Thiểu (Principle of Least Privilege): Chỉ cấp đúng quyền cần thiết để thực hiện công việc.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Multi-tenant Row-Level Security (RLS)** | Bảo mật phân lập dữ liệu đa tổ chức ở cấp độ dòng | Tính năng của PostgreSQL cho phép áp đặt chính sách bảo mật tự động: mọi câu lệnh SELECT/UPDATE/DELETE đều tự động bị giới hạn WHERE organization_id = current_setting('app.current_org_id'), ngăn chặn tuyệt đối lỗi rò rỉ dữ liệu chéo tổ chức. |

## Thực hành

### Sản phẩm bàn giao: Báo cáo Threat Model và danh mục lỗ hổng xếp hạng theo mức độ nghiêm trọng
Tài liệu kiểm toán bảo mật chi tiết kèm kịch bản thử nghiệm và giải pháp vá lỗi.

## Kiểm tra tự đánh giá

1. Threat Model tính năng chia sẻ API Token cho các agent AI: rủi ro lớn nhất là gì và giải pháp cô lập phạm vi quyền hạn ra sao?
2. Nếu một token API của agent bị lộ, làm thế nào để thu hồi ngay lập tức mà không làm ảnh hưởng đến các session đăng nhập của người dùng?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 6: Xác thực, phân quyền và bảo mật (tuần 11))
- Nguồn: system-design-study-plan.md (## Phần 6: Xác thực, phân quyền và bảo mật (tuần 11) - Việc cần xong)
