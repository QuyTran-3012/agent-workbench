# Phần 7: Mở rộng, tin cậy và vận hành

Scale dọc/ngang, Monolith vs Microservices, Circuit Breaker, Chiến lược Deploy, Observability và SRE Runbook.

> **Thời gian:** Tuần 12–14

## Mục tiêu

- Hiểu bản chất mở rộng dọc (Scale Up) và mở rộng ngang (Scale Out), thiết kế dịch vụ không trạng thái (Stateless Services).
- Khi nào nên tách Microservices và chi phí phối hợp và vận hành khi dữ liệu bị phân tán.
- Các mẫu thiết kế chống chịu lỗi: Timeout, Retry with Exponential Backoff + Jitter, Circuit Breaker, Bulkhead, Backpressure.
- Chiến lược triển khai: Rolling Update, Blue-Green Deployment, Canary Release kết hợp Feature Flags.
- Ba trụ cột của Observability: Structured Logs, Metrics (Prometheus), Distributed Tracing (OpenTelemetry).
- Quy trình xử lý sự cố (Incident Management), On-call và văn hóa Postmortem không đổ lỗi (Blameless Postmortem).
- Liệt kê toàn bộ các Single Point of Failure của hệ thống và giải pháp loại bỏ hoặc giảm thiểu.
- Viết tài liệu Runbook ứng cứu sự cố và chiến lược Rollback khẩn cấp dưới 5 phút.

## Độ tin cậy & Vận hành: Scale, Circuit Breaker, Canary & SRE Runbook

> **Thời lượng:** 4 giờ

Hệ thống phân tán chắc chắn sẽ gặp sự cố (Anything that can fail, will fail). Mục tiêu không phải là ngăn chặn 100% sự cố mà là khoanh vùng sự cố để không làm sập toàn bộ hệ thống (Cascading Failure). Circuit Breaker hoạt động như cầu dao điện: khi một dịch vụ bên ngoài bị chậm hoặc lỗi liên tục, cầu dao sẽ 'Open' để trả về lỗi ngay tức thì, giải phóng luồng xử lý và bảo vệ ứng dụng.

### Danh mục trọng tâm
- [ ] Scale dọc, scale ngang, dịch vụ stateless
- [ ] Monolith, modular monolith, microservices: khi nào tách và cái giá phải trả
- [ ] Timeout, retry, circuit breaker, bulkhead, backpressure
- [ ] Container, Docker, orchestration ở mức khái niệm; serverless và giới hạn của nó
- [ ] CI/CD; chiến lược deploy: rolling, blue-green, canary; feature flag
- [ ] Infrastructure as Code ở mức khái niệm
- [ ] Observability: log có cấu trúc, metric, trace; cảnh báo theo SLO; RUM phía trình duyệt
- [ ] Sự cố: on-call, runbook, postmortem không đổ lỗi
- [ ] Backup, khôi phục, nhiều vùng, RPO/RTO

### Ví dụ thực tế: Thiết kế Single Point of Failure (SPOF) trong Personal Workspace

Trong kịch bản triển khai Personal Workspace trên một máy chủ đơn lẻ (Single VPS) với Docker Compose, máy chủ là một điểm lỗi đơn lẻ. Điểm lỗi đơn lẻ (SPOF) lớn nhất là PostgreSQL chạy local. Kế hoạch mở rộng: Tách database sang Managed PostgreSQL (AWS RDS / Neon) có Multi-AZ replication, file media chuyển sang Cloudflare R2 để tách trạng thái bền vững khỏi các instance web; vẫn cần quản lý session, cache và job đúng ranh giới.

### Điểm cốt lõi
- Bắt đầu với Modular Monolith; cân nhắc tách Microservices khi các nhóm cần triển khai độc lập hoặc các module có đặc tính chịu tải khác nhau. Quy mô 30–50 kỹ sư có thể là một tín hiệu cần đánh giá, không phải ngưỡng bắt buộc; cần tính cả chi phí vận hành hệ thống phân tán.
- Một postmortem xuất sắc tập trung vào lỗ hổng quy trình và hệ thống, không bao giờ nhắm vào cá nhân lập trình viên.

### Cạm bẫy & Đánh đổi
- Cấu hình retry không có Backoff và Jitter: khi một dịch vụ đang phục hồi, hàng nghìn client cùng retry có thể làm dịch vụ quá tải trở lại (Retry Storm).

## Danh mục SPOF & Kế hoạch Rollback

> **Thời lượng:** 3 giờ

Lập danh sách chi tiết: thành phần SPOF, xác suất xảy ra, mức độ ảnh hưởng, mục tiêu RTO/RPO, giải pháp dự phòng và kịch bản Rollback tự động qua CI/CD khi kiểm tra health check thất bại.

### Điểm cốt lõi
- Khả năng Rollback nhanh quan trọng hơn tốc độ triển khai tính năng mới.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Strangler Fig Pattern** | Mẫu thay thế dần hệ thống cũ | Chiến lược thay thế từng phần một hệ thống cũ (Monolith) bằng hệ thống mới (Modular/Microservices) thông qua một Reverse Proxy/API Gateway định tuyến từng endpoint, thay vì thay mới toàn bộ trong một lần (Big Bang Rewrite). |

## Thực hành

### Sản phẩm bàn giao: Danh sách điểm lỗi đơn lẻ (SPOF) và Chiến lược Deploy / Rollback
Tài liệu vận hành hệ thống chuẩn SRE kèm kịch bản ứng phó sự cố cạn kiệt tài nguyên.

## Kiểm tra tự đánh giá

1. Vẽ trạng thái của Circuit Breaker: Closed -> Open -> Half-Open. Điều kiện nào giúp nó chuyển từ Half-Open về Closed?
2. Phân biệt RTO (Recovery Time Objective) và RPO (Recovery Point Objective). Cho ví dụ thực tế.

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 7: Mở rộng, tin cậy và vận hành (tuần 12–14))
- Nguồn: system-design-study-plan.md (## Phần 7: Mở rộng, tin cậy và vận hành (tuần 12–14) - Việc cần xong)

## Liên quan

- [Bài 21: Distributed Systems Fundamentals](/engineering-studio/lessons/21)
- [Bài 25: Observability & SRE](/engineering-studio/lessons/25)
- [Bài 28: System Design at Scale](/engineering-studio/lessons/28)
