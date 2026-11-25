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

Thiết kế bảo mật ngay từ đầu, tại từng ranh giới tin cậy của hệ thống. Nguyên tắc cốt lõi: 'Không bao giờ tin tưởng client' (Zero Trust). Mọi kiểm tra quyền ẩn/hiện trên giao diện chỉ mang tính tiện ích cho người dùng (UX); server bắt buộc phải xác thực lại danh tính và quyền hạn trước mọi hành động đọc/ghi dữ liệu.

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
- JWT tự chứa, được kiểm tra offline, không thể thu hồi tức thì nếu chỉ kiểm chữ ký và hạn dùng. Có thể thêm denylist, token version hoặc introspection để thu hồi; các cơ chế đó cần trạng thái phía server. Access token sống ngắn giúp giới hạn cửa sổ rủi ro nhưng không phải thu hồi tức thì.
- ID dạng số tuần tự (1, 2, 3) làm tài nguyên dễ bị liệt kê; UUIDv4/v7 hoặc NanoID có thể giảm khả năng đoán public URL. IDOR (Insecure Direct Object Reference) phát sinh khi thiếu kiểm tra quyền trên đối tượng, nên ID khó đoán vẫn phải đi kèm object-level authorization.

### Cạm bẫy & Đánh đổi
- JWT trong `localStorage` có thể bị JavaScript do XSS đọc và đánh cắp. Với phiên web dùng cookie, ưu tiên `HttpOnly, Secure` và chính sách `SameSite=Lax/Strict` phù hợp; đồng thời có biện pháp CSRF. HttpOnly hạn chế đọc token nhưng XSS vẫn có thể gửi hành động dưới phiên của nạn nhân, nên vẫn cần chống XSS bằng encoding và CSP.

## Báo cáo Threat Model & Rà Soát Lỗ Hổng

> **Thời lượng:** 3 giờ

Áp dụng khung STRIDE (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege) để phân tích các điểm yếu tiềm tàng và đề xuất biện pháp khắc phục theo thứ tự ưu tiên.

### Điểm cốt lõi
- Nguyên tắc Quyền Tối Thiểu (Principle of Least Privilege): Chỉ cấp đúng quyền cần thiết để thực hiện công việc.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Multi-tenant Row-Level Security (RLS)** | Bảo mật phân lập dữ liệu đa tổ chức ở cấp độ dòng | Tính năng của PostgreSQL cho phép áp đặt chính sách bảo mật tự động: policy được cấu hình để giới hạn SELECT/UPDATE/DELETE theo tenant context, ví dụ organization_id = current_setting('app.current_org_id'). Cần WITH CHECK cho dữ liệu ghi, role không có BYPASSRLS, xem xét FORCE ROW LEVEL SECURITY cho chủ bảng và đặt context tin cậy theo transaction để tránh rò qua connection pool. RLS là một lớp bảo vệ, không tự ngăn mọi dạng rò rỉ dữ liệu. |

## Thực hành

### Sản phẩm bàn giao: Báo cáo Threat Model và danh mục lỗ hổng xếp hạng theo mức độ nghiêm trọng
Tài liệu kiểm toán bảo mật chi tiết kèm kịch bản thử nghiệm và giải pháp vá lỗi.

## Kiểm tra tự đánh giá

1. Threat Model tính năng chia sẻ API Token cho các agent AI: rủi ro lớn nhất là gì và giải pháp cô lập phạm vi quyền hạn ra sao?
2. Nếu một token API của agent bị lộ, làm thế nào để thu hồi ngay lập tức mà không làm ảnh hưởng đến các session đăng nhập của người dùng?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 6: Xác thực, phân quyền và bảo mật (tuần 11))
- Nguồn: system-design-study-plan.md (## Phần 6: Xác thực, phân quyền và bảo mật (tuần 11) - Việc cần xong)

## Liên quan

- [Bài 04: HTTP & Web Security](/engineering-studio/lessons/04)
- [Bài 23: Advanced Web Security](/engineering-studio/lessons/23)
- [Bài 29: Multi-Tenant SaaS Architecture](/engineering-studio/lessons/29)
- [Bài 43: Threat Modeling & Application Security](/engineering-studio/lessons/43)
- [Bài 45: AI Agent Security, Sandboxing & Tool Permissions](/engineering-studio/lessons/45)
