# Phần 5: Cache, hàng đợi và sự kiện

Chiến lược caching đa tầng, message queue, kiến trúc hướng sự kiện, chống stampede và xử lý tác vụ nền.

> **Thời gian:** Tuần 9–10

## Mục tiêu

- Chiến lược lưu đệm: Cache-Aside, Write-Through, Write-Back; các thuật toán eviction: LRU, LFU.
- Xử lý các thảm họa cache: Cache Invalidation, Cache Stampede (Thundering Herd), Cache Penetration, Cache Breakdown.
- Message Broker vs Streaming Log: RabbitMQ (AMQP, routing linh hoạt) vs Apache Kafka (Distributed commit log, thông lượng triệu msg/s).
- Đảm bảo gửi tin cậy: At-least-once delivery, Idempotent Consumer, Dead-Letter Queue (DLQ).
- Mô hình Transactional Outbox và Saga Pattern cho phân tán.
- Thiết kế kiến trúc hàng đợi xử lý tác vụ dài (render video YouTube hoặc crawl prompt đa nguồn).
- Cơ chế báo tiến độ theo thời gian thực về giao diện (SSE/WebSocket/Polling).

## Cache Đa Tầng, Message Queue & Transactional Outbox

> **Thời lượng:** 4 giờ

Cache giảm thời gian truy cập khi có cache hit nhưng có thể trả dữ liệu cũ. Hiệu quả phụ thuộc hit ratio, độ trễ nguồn dữ liệu và chính sách invalidation; mức tăng hàng trăm lần chỉ có thể được kết luận sau khi đo. Message Queue giúp tách rời các dịch vụ: server web nhận việc và trả về ngay 202 Accepted, đẩy tác vụ nặng (render video, gửi email, gọi AI) cho worker nền xử lý bất đồng bộ.

### Danh mục trọng tâm
- [ ] Cache ở các tầng: trình duyệt, CDN, ứng dụng, database
- [ ] Chiến lược cache: cache-aside, write-through, write-back; TTL, invalidation, cache stampede
- [ ] Cache dữ liệu phía client: TanStack Query/SWR, optimistic update, đồng bộ sau khi ghi
- [ ] Redis: cache, rate limit, lock, pub/sub
- [ ] Message queue và log (RabbitMQ, Kafka): at-least-once, idempotency, thứ tự, dead-letter queue
- [ ] Job nền, cron, retry có backoff
- [ ] Outbox pattern, saga, event-driven và cái giá của nó

### Ví dụ thực tế: Hàng đợi Worker trong Personal Workspace

Trong Personal Workspace (`app/worker/main.ts`): Ví dụ tập trung vào hai làn `main` (viết kịch bản AI, tạo clip) và `login` (tự động hóa đăng nhập); kiến trúc còn có làn `render` cho render video. Không xem hai làn minh họa là toàn bộ worker platform. Bảng `studio_jobs` đóng vai trò hàng đợi tác vụ, có cơ chế heartbeat thu hồi các job bị mồ côi (orphaned jobs) khi máy chủ bị khởi động lại đột ngột.

### Điểm cốt lõi
- Hầu hết các Message Queue chỉ đảm bảo `At-least-once` (ít nhất một lần), không phải `Exactly-once`. Do đó mọi Consumer bắt buộc phải được thiết kế Idempotent.
- Giảm cache stampede bằng jitter để phân tán thời điểm hết hạn giữa các khóa; với một hot key, dùng single-flight/mutex để giới hạn số tiến trình nạp lại. Nếu chọn khóa phân tán như Redlock, phải phân tích giả định thời gian, TTL và failure mode; tên thuật toán không tự bảo đảm tính đúng đắn.

### Cạm bẫy & Đánh đổi
- Gửi message sang Kafka trước khi commit transaction database: nếu transaction rollback, consumer vẫn đọc được message và xử lý dữ liệu ma (Phantom Event).

## Thiết kế Hàng Đợi Tác Vụ Dài Hạn

> **Thời lượng:** 3 giờ

Bản thiết kế hoàn chỉnh: Client gửi yêu cầu -> API lưu bảng Jobs & Outbox -> Worker nhận job, cập nhật heartbeat mỗi 10s, có cơ chế tự động thử lại (Retry with Exponential Backoff + Jitter) tối đa 3 lần trước khi đánh dấu Failed và gửi thông báo cho người dùng.

### Điểm cốt lõi
- Với tác vụ dài như render video, ưu tiên trả 202 Accepted cùng job ID và theo dõi tiến độ riêng. Mốc 10 giây là quy ước thiết kế cần cân nhắc timeout proxy và UX; không phải giới hạn cố định của HTTP.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Cache-Aside Pattern (Lazy Loading)** | Mô hình bộ nhớ đệm đứng cạnh | Ứng dụng chủ động đọc từ Redis trước; nếu Cache Miss thì truy vấn PostgreSQL, sau đó ghi kết quả vào Redis kèm TTL. Khi dữ liệu bị thay đổi, ứng dụng xóa khóa tương ứng trong Redis (Cache Invalidation). |
| **Cache Stampede & Thundering Herd** | Sự cố sụp đổ đồng loạt khi hết hạn bộ nhớ đệm | Hiện tượng khi một khóa cache phổ biến (hot key) đột ngột hết hạn, hàng nghìn request đồng thời ập thẳng vào database gốc gây cạn kiệt connection pool và sập hệ thống. Khắc phục bằng Mutex Lock (chỉ 1 tiến trình được phép tải lại DB) hoặc Probabilistic Early Expiration (XFetch). |
| **Transactional Outbox Pattern** | Mô hình Hộp thư gửi đi trong Giao dịch | Đảm bảo tính nhất quán cuối cùng giữa Database và Message Queue/Event Bus. Bản ghi nghiệp vụ và sự kiện gửi đi được lưu chung trong một Database Transaction duy nhất vào bảng 'outbox_events'. Một tiến trình relay riêng đọc bảng này và bắn vào Kafka/RabbitMQ. |

## Thực hành

### Sản phẩm bàn giao: Bản thiết kế hàng đợi tác vụ dài có outbox và progress reporting
Sơ đồ kiến trúc xử lý background job, cấu trúc bảng dữ liệu và luồng cập nhật tiến độ UI.

## Kiểm tra tự đánh giá

1. Giải thích cơ chế hoạt động của Dead-Letter Queue (DLQ). Khi nào một message được đưa vào DLQ?
2. Nếu worker đang render video giữa chừng thì bị OOM (Out of Memory) crash, làm sao hệ thống phát hiện để khôi phục?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 5: Cache, hàng đợi và sự kiện (tuần 9–10))
- Nguồn: system-design-study-plan.md (## Phần 5: Cache, hàng đợi và sự kiện (tuần 9–10) - Việc cần xong)

## Liên quan

- [Bài 21: Distributed Systems Fundamentals](/engineering-studio/lessons/21)
- [Bài 22: Event-Driven Architecture](/engineering-studio/lessons/22)
- [Bài 24: Reliability & Fault Tolerance](/engineering-studio/lessons/24)
- [Bài 38: Redis, Caching & Database Scaling](/engineering-studio/lessons/38)
