# Phần 8: Performance end-to-end

Core Web Vitals gắn với TTFB, Connection Pooling, Request Waterfall, Load Testing với k6 và Profiling.

> **Thời gian:** Tuần 15

## Mục tiêu

- Giải thích mối quan hệ giữa TTFB (Time to First Byte) ở backend với Core Web Vitals (LCP, INP, CLS) ở frontend.
- Phát hiện và loại bỏ truy vấn N+1 trên các luồng đã đo và tối ưu Connection Pooling (PgBouncer).
- Giảm chuỗi chờ dữ liệu nối tiếp (waterfall) ở cả client và server thông qua Prefetching và Streaming.
- Quy trình Load Testing thực tế bằng k6: kịch bản ramp-up, tìm điểm gãy (breaking point) và nút thắt cổ chai.
- Công cụ đo lường chuyên sâu: React Profiler, Chrome Performance Tab, Node.js Clinic.js, và PostgreSQL pg_stat_statements.
- Thực hiện đo lường tải và profiling một luồng chính.
- Tạo báo cáo chi tiết có biểu đồ số đo trước và sau khi tối ưu.

## Tối ưu Hiệu năng Full-stack: Web Vitals, N+1, Connection Pool & Load Test

> **Thời lượng:** 4 giờ

Tối ưu hiệu năng là công việc mang tính khoa học: 'Không phỏng đoán, hãy đo lường'. Một trang web có JavaScript siêu nhẹ vẫn có thể có LCP cao nếu TTFB của server mất 2 giây để hoàn thành truy vấn database. Khi chạy serverless hoặc scale nhiều instances, nếu không có Connection Pooler (như PgBouncer), mỗi instance sẽ mở một kết nối vật lý mới đến PostgreSQL, nhanh chóng làm cạn kiệt max_connections của database.

### Danh mục trọng tâm
- [ ] Core Web Vitals (LCP, INP, CLS) và liên hệ với backend (TTFB)
- [ ] N+1 query, connection pooling, truy vấn song song
- [ ] Waterfall dữ liệu ở client và server; prefetch, streaming
- [ ] Load test (k6 hoặc tương đương): đọc kết quả, tìm nút thắt
- [ ] Profile cả hai phía: React Profiler, tab Performance, profiler của Node, EXPLAIN

### Ví dụ thực tế: Khắc phục Trì hoãn Kết nối Database trong Personal Workspace

Trong ví dụ Personal Workspace, Prisma Client được tái sử dụng qua biến toàn cục `globalThis.prisma` trong môi trường dev để tránh tạo hàng chục instance mới khi Hot Module Replacement (HMR) chạy lại. Khi truy vấn danh sách người dùng kèm modules, hệ thống dùng truy vấn theo lô bằng `findMany` kèm điều kiện `in` thay vì lặp từng user để tránh N+1.

### Điểm cốt lõi
- Tối ưu index và cấu trúc truy vấn database thường có ROI (hiệu quả trên chi phí) cao khi truy vấn là nút thắt đã được xác nhận; so sánh bằng số đo trước và sau thay đổi.
- Streaming SSR cho phép trình duyệt nhận ngay phần đầu trang (Header, Shell) và bắt đầu tải trước font/css trong lúc backend vẫn đang chờ truy vấn database phức tạp.

### Cạm bẫy & Đánh đổi
- Tối ưu hóa sớm (Premature Optimization): bọc mọi hàm trong `useMemo` hoặc áp dụng micro-optimization vô nghĩa trước khi dùng profiler xác định nút thắt thật sự.

## Báo cáo Tối ưu Full-stack Trước / Sau

> **Thời lượng:** 3 giờ

Ghi nhận số đo cụ thể: p95 latency, RPS tối đa, LCP, INP, TTFB, dung lượng bộ nhớ heap và CPU trước và sau khi bổ sung index / tối ưu truy vấn.

### Điểm cốt lõi
- Một kỹ sư Senior luôn giao tiếp bằng dữ liệu định lượng, không bao giờ nói chung chung 'trang đã nhanh hơn'.

## Thực hành

### Sản phẩm bàn giao: Báo cáo tối ưu hóa hiệu năng trước/sau kèm số liệu chứng minh
Báo cáo so sánh định lượng có biểu đồ k6 và Lighthouse audit trước và sau khi tinh chỉnh.

## Kiểm tra tự đánh giá

1. Viết một script kiểm thử tải đơn giản bằng k6 mô phỏng 100 người dùng ảo (VUs) gửi request liên tục trong 1 phút.
2. Làm thế nào để phát hiện Memory Leak trong tiến trình Node.js trên production?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 8: Performance end-to-end (tuần 15))
- Nguồn: system-design-study-plan.md (## Phần 8: Performance end-to-end (tuần 15) - Việc cần xong)

## Liên quan

- [Bài 14: Senior Frontend System Design](/engineering-studio/lessons/14)
- [Bài 25: Observability & SRE](/engineering-studio/lessons/25)
- [Bài 38: Redis, Caching & Database Scaling](/engineering-studio/lessons/38)
- [Bài 39: Advanced API Engineering](/engineering-studio/lessons/39)
