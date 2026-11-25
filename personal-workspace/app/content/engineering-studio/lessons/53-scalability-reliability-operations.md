# Phần 7: Mở rộng, tin cậy và vận hành

Scale dọc/ngang, Monolith vs Microservices, Circuit Breaker, Chiến lược Deploy, Observability và SRE Runbook.

> **Thời gian:** Tuần 12–14

## Mục tiêu

- Hiểu bản chất Scale Up (Dọc) vs Scale Out (Ngang), thiết kế dịch vụ không trạng thái (Stateless Services).
- Khi nào nên tách Microservices và cái giá khổng lồ của sự phân tán dữ liệu.
- Các mẫu thiết kế chống chịu lỗi: Timeout, Retry with Exponential Backoff + Jitter, Circuit Breaker, Bulkhead, Backpressure.
- Chiến lược triển khai: Rolling Update, Blue-Green Deployment, Canary Release kết hợp Feature Flags.
- Ba trụ cột của Observability: Structured Logs, Metrics (Prometheus), Distributed Tracing (OpenTelemetry).
- Quy trình xử lý sự cố (Incident Management), On-call và văn hóa Postmortem không đổ lỗi (Blameless Postmortem).
- Liệt kê toàn bộ các Single Point of Failure của hệ thống và giải pháp khử trừ.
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

Hiện tại Personal Workspace chạy trên một máy chủ đơn lẻ (Single VPS) chạy Docker Compose. Điểm lỗi đơn lẻ (SPOF) lớn nhất là PostgreSQL chạy local. Kế hoạch mở rộng: Tách database sang Managed PostgreSQL (AWS RDS / Neon) có Multi-AZ replication, file media chuyển sang Cloudflare R2 để web app trở thành hoàn toàn stateless.

### Điểm cốt lõi
- Bắt đầu với Modular Monolith; chỉ tách Microservices khi nhóm phát triển vượt quá 30-50 kỹ sư hoặc các module có đặc tính chịu tải hoàn toàn trái ngược nhau.
- Một postmortem xuất sắc tập trung vào lỗ hổng quy trình và hệ thống, không bao giờ nhắm vào cá nhân lập trình viên.

### Cạm bẫy & Đánh đổi
- Cấu hình retry không có Backoff và Jitter: khi một dịch vụ đang phục hồi, hàng nghìn client cùng retry đồng thanh sẽ ngay lập tức dìm chết dịch vụ đó lần nữa (Retry Storm).

## Danh mục SPOF & Kế hoạch Rollback

> **Thời lượng:** 3 giờ

Lập danh sách chi tiết: Thành phần SPOF, Xác suất xảy ra, Mức độ ảnh hưởng (RTO/RPO), Giải pháp dự phòng và Kịch bản Rollback tự động qua CI/CD khi kiểm tra health check thất bại.

### Điểm cốt lõi
- Khả năng Rollback nhanh quan trọng hơn tốc độ triển khai tính năng mới.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Strangler Fig Pattern** | Mô hình Cây đa bóp cổ trong Tái cấu trúc Hệ thống | Chiến lược thay thế từng phần một hệ thống cũ (Monolith) bằng hệ thống mới (Modular/Microservices) thông qua một Reverse Proxy/API Gateway định tuyến từng endpoint, thay vì đập đi xây lại toàn bộ (Big Bang Rewrite). |

## Thực hành

### Sản phẩm bàn giao: Danh sách điểm lỗi đơn lẻ (SPOF) và Chiến lược Deploy / Rollback
Tài liệu vận hành hệ thống chuẩn SRE kèm kịch bản ứng phó sự cố cạn kiệt tài nguyên.

## Kiểm tra tự đánh giá

1. Vẽ trạng thái của Circuit Breaker: Closed -> Open -> Half-Open. Điều kiện nào giúp nó chuyển từ Half-Open về Closed?
2. Phân biệt RTO (Recovery Time Objective) và RPO (Recovery Point Objective). Cho ví dụ thực tế.

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 7: Mở rộng, tin cậy và vận hành (tuần 12–14))
- Nguồn: system-design-study-plan.md (## Phần 7: Mở rộng, tin cậy và vận hành (tuần 12–14) - Việc cần xong)
