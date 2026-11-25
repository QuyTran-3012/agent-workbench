# System Design Interview Prompts

1. Design a realtime workflow dashboard.
2. Design a multi-tenant task management system.
3. Design a distributed job scheduler with retry and replay.
4. Design a secure AI agent execution platform.

## Senior Full-stack (System Design)

1. Chọn SSR, SSG hay CSR cho một trang thế nào? (Cân nhắc SEO, cá nhân hóa, TTFB và chi phí server).
2. Thiết kế API để client retry an toàn thế nào? (Idempotency key, phân loại lỗi tạm/vĩnh viễn, jitter).
3. Hai người cùng sửa một bản ghi thì xử lý sao? (OCC version/ETag vs CRDT/OT).
4. Khi nào nên tách Microservice? (Ranh giới nghiệp vụ, team độc lập vs chi phí duy trì).
5. Đổi schema bảng lớn mà không downtime thế nào? (Expand/Contract 4 bước).
6. Cache Invalidation: làm sao để không trả dữ liệu cũ? (Event-driven purge, TTL, stampede lock).
7. Đảm bảo một message chỉ có tác dụng một lần thế nào? (At-least-once + Idempotent consumer).
8. Session hay JWT? (Đánh đổi thu hồi phiên tức thì vs stateless mở rộng).
9. Tách dữ liệu Multi-tenant thế nào? (Shared DB with RLS vs Separate Schema vs Separate DB).
10. Trang chậm ở production thì điều tra thế nào? (RUM, APM trace, phân tách Network, Server, DB).
11. Deploy làm hỏng production thì làm gì? (Rollback ngay lập tức -> Điều tra sau -> Postmortem).
12. Thuyết phục team trả nợ kỹ thuật thế nào? (Gắn với số liệu kinh doanh, trích 20% mỗi sprint).

### Gợi ý cách trả lời

#### Bộ câu hỏi 1–6: Rendering, Idempotency, Concurrency, Microservices, Migration, Cache Invalidation

Bộ câu hỏi kiểm tra chiều sâu kiến thức thực chiến. Trả lời xuất sắc là nêu được bản chất kỹ thuật, các giải pháp thay thế và nói rõ lý do chọn kèm ví dụ thực tế.

- Không bao giờ đưa ra câu trả lời 'tuyệt đối'; luôn mở đầu bằng 'Tùy thuộc vào bối cảnh (It depends)...' và nêu rõ các biến số phụ thuộc.

Tự kiểm tra:

- Tự trả lời câu 2: Thiết kế bảng Idempotency Key trong PostgreSQL và vẽ luồng kiểm tra của middleware.

#### Bộ câu hỏi 7–12: Message Queue, Session vs JWT, Multi-tenant, Debug Latency, Rollback, Nợ Kỹ Thuật

Tập trung vào khía cạnh vận hành, bảo mật và khả năng lãnh đạo kỹ thuật của ứng viên cấp Senior.

- Senior Engineer chịu trách nhiệm trọn vẹn cho sản phẩm từ khâu ý tưởng đến khi vận hành ổn định trên production.

Tự kiểm tra:

- Tự trả lời câu 10: Giả sử TTFB tăng từ 100ms lên 3000ms sau một đợt deploy, bạn sẽ dùng công cụ nào và kiểm tra các log/metric gì đầu tiên?

## Senior Frontend (Design System)

1. Design System khác Component Library thế nào? (Foundations, tokens, patterns, a11y, governance, adoption vs pure code).
2. Khi nào chọn headless component thay vì styled component? (Độc lập giao diện, dùng cho nhiều app khác thương hiệu).
3. Thiết kế Button API thế nào để tránh boolean props explosion? (variant, tone, size, discriminated unions).
4. Triển khai multi-brand theming cho 10 ứng dụng thế nào? (Phân lớp token, tách theme package, visual regression test).
5. Tree shaking không hoạt động thì kiểm tra gì? (ESM exports, sideEffects, barrel files, bundler config).
6. Tránh hydration mismatch với theme và Dialog thế nào? (Inline script khởi tạo theme, ID ổn định, portal client-only).
7. Nâng cấp component có hơn 100 nơi dùng thế nào? (RFC, tương thích ngược, deprecation warning, codemod tự động, rollout từng đợt).
8. Vì sao không nên tự xây mọi component từ đầu? (Độ phức tạp khổng lồ của bàn phím, screen reader và các bug riêng của từng trình duyệt).
9. Context làm DataTable re-render hàng loạt thì xử lý sao? (Tách context, ổn định provider value, selector/external store, virtualization).
10. Hai team cần hai behavior trái ngược cho Select thì giải quyết sao? (Phân tích use case, điểm mở rộng, ghi nhận bằng ADR).
11. Đo hiệu quả Design System bằng chỉ số nào? (Adoption rate, UI duplication, a11y bugs, dev velocity, developer satisfaction).
12. Khi nào không nên xây Design System riêng? (Sản phẩm nhỏ, thiếu nhân sự duy trì; giải pháp: bắt đầu từ tokens và thư viện có sẵn).

### Gợi ý cách trả lời

#### Bộ câu hỏi 1–6: DS vs UI Kit, Headless, Button API, Theming, Tree-shaking, Hydration

Bộ câu hỏi phân loại rõ ràng giữa một lập trình viên biết dùng thư viện có sẵn với một kỹ sư có khả năng tự tay kiến thiết một hệ thống thiết kế quy mô lớn.

- Câu trả lời hay luôn so sánh các giải pháp khác nhau và nêu bật cái giá phải trả của từng phương án.

Tự kiểm tra:

- Tự trả lời câu 3: Viết định nghĩa TypeScript cho một `ButtonProps` an toàn tuyệt đối, không cho phép kết hợp sai giữa các trạng thái.

#### Bộ câu hỏi 7–12: Nâng cấp 100 màn hình, Build vs Buy, Re-render, Bất đồng ý kiến, Adoption, Khi nào không nên làm DS

Đánh giá năng lực lãnh đạo, khả năng giải quyết xung đột kỹ thuật và tầm nhìn kinh doanh của Senior Frontend Engineer.

- Kỹ sư xuất sắc biết khi nào KHÔNG NÊN làm một việc gì đó để tiết kiệm tài nguyên cho công ty.

Tự kiểm tra:

- Tự trả lời câu 12: Đưa ra 3 lý do thuyết phục một startup mới thành lập không nên dành thời gian xây Design System riêng.
