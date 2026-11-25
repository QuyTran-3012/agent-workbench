# Phụ lục A: 10 Bài thiết kế kinh điển

---

Thực hành thiết kế 10 bài toán kinh điển trong phỏng vấn System Design theo khung chuẩn Senior.

---

## Bài thiết kế 1: Thiết kế Dịch vụ Rút gọn URL (TinyURL / Bitly)

> **Thời lượng:** 2 giờ

> **Nguồn:** system-design-study-plan.md (## Phụ lục A: bài thiết kế kinh điển - Rút gọn URL)

### Mục tiêu
- Thiết kế dịch vụ rút gọn URL có độ trễ đọc cực thấp (p99 < 20ms) và tỷ lệ đọc/ghi 100:1.
- Chọn thuật toán sinh mã: Base62 Encoding vs MD5/SHA-256 vs Range Key Generator Service (KGS).

Hệ thống gồm: API Gateway -> App Server -> Cache (Redis/Memcached) -> NoSQL Key-Value Store (DynamoDB / Cassandra) hoặc SQL có Partition. Sử dụng KGS sinh sẵn các chuỗi Base62 (7 ký tự = 3.5 nghìn tỷ URLs) để loại bỏ xung đột hash.

### Điểm cốt lõi
- Tỷ lệ đọc áp đảo (100:1) khiến việc caching 20% URL hot nhất giải quyết được 80% lưu lượng truy cập.

### Cạm bẫy & Đánh đổi
- Xung đột hash khi dùng MD5 rút gọn chuỗi.

### Câu hỏi tự đánh giá
1. Tại sao nên dùng mã HTTP 302 thay vì 301 khi chuyển hướng URL nếu cần thu thập số liệu phân tích (analytics)?

---

## Bài thiết kế 2: Thiết kế Rate Limiter Phân tán

> **Thời lượng:** 2 giờ

> **Nguồn:** system-design-study-plan.md (## Phụ lục A: bài thiết kế kinh điển - Rate limiter)

### Mục tiêu
- Thiết kế middleware giới hạn tốc độ truy cập API bảo vệ hệ thống khỏi DDOS và lạm dụng.
- So sánh các thuật toán: Token Bucket, Leaky Bucket, Fixed Window, Sliding Window Log, Sliding Window Counter.

Đặt Rate Limiter tại tầng Reverse Proxy / API Gateway. Lưu trữ bộ đếm trên Redis bằng cấu trúc Hash và Sorted Set (ZSET) với Redis Lua Script để đảm bảo tính nguyên tử (Atomic execution) chống Race Condition.

### Điểm cốt lõi
- Token Bucket là thuật toán linh hoạt nhất vì cho phép một lượng truy cập đột biến (burst traffic) vừa phải.

### Cạm bẫy & Đánh đổi
- Race condition giữa lúc đọc bộ đếm và tăng bộ đếm trong Redis nếu không dùng Lua script.

### Câu hỏi tự đánh giá
1. Làm thế nào để đồng bộ Rate Limiter giữa nhiều cụm server phân tán đa vùng (Multi-region)?

---

## Bài thiết kế 3: Thiết kế Hệ thống News Feed (Facebook / Twitter)

> **Thời lượng:** 2 giờ

> **Nguồn:** system-design-study-plan.md (## Phụ lục A: bài thiết kế kinh điển - News feed / timeline)

### Mục tiêu
- So sánh hai mô hình cốt lõi: Fan-out-on-write (Push Model) vs Fan-out-on-read (Pull Model).
- Xử lý bài toán Người nổi tiếng (Celebrity Problem): khi tài khoản có 100 triệu người theo dõi đăng bài.

Áp dụng kiến trúc lai (Hybrid Approach): Với người dùng thông thường, dùng Push Model (fan-out ghi sẵn vào timeline cache của bạn bè). Với Celebrity (nhiều followers), dùng Pull Model (chỉ nạp khi người theo dõi mở app), kết hợp trộn bài viết tại client.

### Điểm cốt lõi
- Mô hình lai giải quyết trọn vẹn điểm nghẽn của cả Push và Pull.

### Cạm bẫy & Đánh đổi
- Push model làm nghẽn hàng đợi khi tài khoản triệu follower đăng bài.

### Câu hỏi tự đánh giá
1. Thiết kế bảng feed trong Redis: cấu trúc dữ liệu nào phù hợp nhất để phân trang feed theo thời gian?

---

## Bài thiết kế 4–10: Chat, Notification, Search, Video, Editor, Offline, Payment

> **Thời lượng:** 6 giờ

> **Nguồn:** system-design-study-plan.md (## Phụ lục A: bài thiết kế kinh điển)

### Mục tiêu
- Chat Realtime: WebSocket Gateway, Redis Pub/Sub, Cassandra lưu lịch sử tin nhắn.
- Notification System: Hàng đợi ưu tiên, Push Notification Services (APNs, FCM), phòng chống spam.
- Search & Autocomplete: Cấu trúc Trie trong RAM kết hợp ElasticSearch / Inverted Index.
- Video Streaming: Transcoding pipeline (DASH/HLS), CDN phân phối video chunks adaptive bitrate.
- Collaborative Editor: CRDT (Conflict-free Replicated Data Types) vs OT (Operational Transformation).
- Offline-first Sync: Client SQLite/IndexedDB, Đồng bộ hai chiều và giải quyết xung đột.
- Payment & Booking: Two-Phase Commit, SAGA pattern, Distributed Lock chống overbooking vé.

Tập hợp 7 bài toán kinh điển hoàn thiện tư duy thiết kế hệ thống Senior. Mỗi bài toán đều tuân thủ khung chuẩn: Yêu cầu -> Ước lượng -> Hợp đồng API -> Mô hình dữ liệu -> Sơ đồ kiến trúc -> Đi sâu vào nút thắt -> Đánh đổi kỹ thuật -> Kế hoạch khi tải gấp 10.

### Điểm cốt lõi
- Mọi hệ thống lớn đều được lắp ghép từ các khối nền tảng cơ bản: Cache, Queue, Database và Gateway.

### Câu hỏi tự đánh giá
1. Chọn 2 bài bất kỳ trong số 7 bài trên, tự thiết kế hoàn chỉnh theo khung chuẩn và lưu vào exercises/.
