# Capstone 11 — Personal Workspace ở Quy mô SaaS (100k Users)

Bản thiết kế toàn diện nâng cấp Personal Workspace thành nền tảng SaaS Multi-tenant cho 100.000 người dùng.

## Mục tiêu

- Vận dụng toàn bộ kiến thức của 11 phần để thiết kế một hệ thống SaaS hoàn chỉnh cho Personal Workspace.
- Quy mô: 100.000 người dùng thuộc nhiều tổ chức (Multi-tenant), có module Tasks, YouTube Studio (render video dài) và AI Agent.
- Trình bày design doc trong 45 phút đóng vai Staff Engineer và trả lời các câu hỏi phản biện sâu sắc.

## Yêu cầu đề bài (Checklist)

- [ ] Yêu cầu chức năng, phi chức năng và SLO
- [ ] Ước lượng QPS, dung lượng, chi phí mỗi tháng
- [ ] Hợp đồng API cho các module chính
- [ ] Mô hình dữ liệu multi-tenant và cách tách dữ liệu
- [ ] Sơ đồ kiến trúc tổng thể, chỗ cache, hàng đợi, job nền
- [ ] Xác thực, phân quyền và threat model
- [ ] Chiến lược deploy, observability, backup và khôi phục
- [ ] Migration plan từ hệ thống hiện tại, theo từng đợt
- [ ] Các ADR cho quyết định chính và mục 'nếu tải gấp 10'

## Tổng quan kiến trúc

Bản thiết kế Capstone cần thể hiện các phần sau. Các con số là giả định bài tập để kiểm chứng, không phải số đo của Personal Workspace hiện tại.

1. Yêu cầu FR, NFR và mục tiêu SLO (ví dụ 99.9% uptime, p95 < 200ms).
2. Bảng ước lượng tài nguyên: ví dụ 2000 QPS peak, 5TB storage/năm, kèm cách tính.
3. Hợp đồng API REST/gRPC.
4. Data model multi-tenant với PostgreSQL RLS.
5. Sơ đồ kiến trúc tổng thể kèm Redis Cache, RabbitMQ/Kafka và worker pool; giải thích lý do chọn từng thành phần.
6. Threat model và RBAC.
7. Kế hoạch deploy canary, observability và disaster recovery.

## Điểm cốt lõi

- Hệ thống xuất sắc là hệ thống đơn giản nhất có thể đáp ứng trọn vẹn yêu cầu và có lộ trình tiến hóa rõ ràng khi tải tăng gấp 10.

## Cạm bẫy & Đánh đổi

- Đưa vào quá nhiều công nghệ phức tạp (Kubernetes, Kafka, Cassandra, Elasticsearch) khi bài toán chỉ cần PostgreSQL + Redis + Docker Swarm.

## Câu hỏi tự đánh giá

1. Nếu người dùng tải video tăng đột biến gấp 10 lần trong 1 tuần (10x spike), thành phần nào sẽ bị nghẽn đầu tiên và bạn xử lý thế nào?
