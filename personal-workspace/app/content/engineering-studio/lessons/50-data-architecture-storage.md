# Phần 4: Dữ liệu

Mô hình hóa dữ liệu quan hệ và NoSQL, indexing, transaction isolation, replication, sharding và migration không downtime.

> **Thời gian:** Tuần 6–8

## Mục tiêu

- Hiểu sâu về B-Tree Index, Composite Index, Partial Index và cách đọc `EXPLAIN (ANALYZE, BUFFERS)`.
- Nắm vững các mức cô lập giao dịch (Read Committed, Repeatable Read, Serializable) và các hiện tượng Dirty Read, Non-repeatable Read, Phantom Read.
- Replication: Leader-Follower, Replication Lag và giải pháp Read-Your-Writes.
- Sharding: Sharding theo Range, Hash và Consistent Hashing.
- Định lý CAP và PACELC trong hệ thống lưu trữ phân tán.
- Kế hoạch Migration Expand & Contract không dừng dịch vụ.
- Tìm và tối ưu một câu query N+1 bằng EXPLAIN ANALYZE.
- Lập kế hoạch migration Expand/Contract chi tiết cho bảng lưu trữ lớn nhất.

## Kỹ nghệ Dữ liệu: SQL vs NoSQL, Index, Sharding, CAP & Zero-Downtime Migration

> **Thời lượng:** 5 giờ

Database giữ trạng thái bền vững và thường khó mở rộng ngang hơn tầng ứng dụng stateless. Một index sai có thể biến một truy vấn vài mili-giây thành Full Table Scan làm nghẽn toàn bộ I/O ổ đĩa. Khi hệ thống lớn, ta tách đọc ra các Read Replicas, nhưng phải đối mặt với Replication Lag (người dùng vừa cập nhật xong nhưng F5 lại thấy dữ liệu cũ). Khi một bảng đạt hàng chục triệu bản ghi, cần đánh giá index, workload và khả năng vận hành trước khi quyết định partition hoặc shard theo khóa phân tán.

### Danh mục trọng tâm
- [ ] Mô hình hóa dữ liệu SQL: chuẩn hóa, khi nào phi chuẩn hóa
- [ ] Index, đọc EXPLAIN, transaction, mức cô lập, khóa
- [ ] NoSQL: key-value, document, wide-column, graph; khi nào chọn thay cho SQL
- [ ] Replication: leader-follower, multi-leader, độ trễ replication, read-your-writes
- [ ] Partitioning/sharding: theo khóa, theo hash, consistent hashing, điểm nóng
- [ ] CAP, PACELC, các mức nhất quán (strong, eventual, causal)
- [ ] Migration schema không downtime: expand/contract, backfill
- [ ] Object storage cho file, ảnh, video; URL ký sẵn
- [ ] Tìm kiếm full-text: trong PostgreSQL hay tách công cụ riêng

### Ví dụ thực tế: Transaction & Khóa Advisory trong Personal Workspace

Trong YouTube Studio của Personal Workspace (`src/modules/studio/video-lock.ts`): Khi gửi job tạo clip hoặc render sang Muse AI, hệ thống sử dụng khóa transaction cấp ứng dụng `pg_advisory_xact_lock(hashtext(videoId))` trong PostgreSQL để tuần tự hóa đoạn thao tác được bảo vệ trên cùng một video trong transaction. Khóa transaction được nhả khi transaction kết thúc; worker chạy ngoài transaction vẫn cần claim/lease và idempotency để tránh tác dụng trùng.

### Điểm cốt lõi
- Thêm Index làm tăng tốc độ đọc nhưng làm chậm tốc độ ghi (INSERT/UPDATE/DELETE) do phải bảo trì cây B-Tree.
- Để giải quyết Replication Lag cho người vừa thao tác, có thể định tuyến đọc từ Primary DB trong một cửa sổ minh họa 5–10 giây sau thao tác ghi; nếu cần bảo đảm chắc chắn phải theo dõi replica đã phát lại tới vị trí ghi hoặc tiếp tục đọc primary (Read-Your-Writes consistency).

### Cạm bẫy & Đánh đổi
- Chạy `ALTER TABLE ADD COLUMN ... DEFAULT 'val'` trên bảng hàng triệu dòng ở các bản PostgreSQL cũ gây khóa toàn bảng (AccessExclusiveLock) dẫn đến downtime hệ thống.

## Thiết kế Schema x100 Quy mô & Expand/Contract Plan

> **Thời lượng:** 4 giờ

Thiết kế schema cho trường hợp dữ liệu tăng gấp 100 lần: thiết kế lại index, phân vùng partition bảng theo thời gian (`created_at`) hoặc theo tổ chức (`tenant_id`), và viết kịch bản migration không gián đoạn.

### Điểm cốt lõi
- Khi có nhiều phiên bản ứng dụng cùng chạy, dùng Expand & Contract để đổi tên cột mà vẫn tương thích. Chỉ đổi tên trực tiếp nếu đã chứng minh không còn consumer dùng tên cũ và chấp nhận được thời gian khóa.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Expand & Contract Migration (Parallel Run)** | Nâng cấp cơ sở dữ liệu không gián đoạn dịch vụ | Kỹ thuật 4 bước để sửa hoặc đổi tên cột/bảng lớn: 1. Expand: Thêm cột mới nullable. 2. Dual Write: Ứng dụng ghi song song cả cột cũ và mới. 3. Backfill: Chạy worker nền sao chép dữ liệu cũ sang mới theo lô, có checkpoint và kiểm tra đối soát. 4. Contract: Chuyển code đọc sang cột mới, sau đó xóa an toàn cột cũ. |

## Thực hành

### Sản phẩm bàn giao: Bản thiết kế schema quy mô x100 và kế hoạch Expand/Contract
Tài liệu kỹ thuật bao gồm cấu trúc bảng mới, phân vùng partition, chỉ mục index và mã migration an toàn.

## Kiểm tra tự đánh giá

1. Phân biệt `Index Scan` và `Index Only Scan`. Điều kiện nào giúp một câu query đạt được Index Only Scan?
2. Khi backfill 10 triệu dòng, tại sao phải chia theo lô (batch of 1000) kèm sleep ngắn thay vì chạy 1 câu UPDATE duy nhất?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 4: Dữ liệu (tuần 6–8))
- Nguồn: system-design-study-plan.md (## Phần 4: Dữ liệu (tuần 6–8) - Việc cần xong)

## Liên quan

- [Bài 20: PostgreSQL Engineering](/engineering-studio/lessons/20)
- [Bài 21: Distributed Systems Fundamentals](/engineering-studio/lessons/21)
- [Bài 28: System Design at Scale](/engineering-studio/lessons/28)
- [Bài 38: Redis, Caching & Database Scaling](/engineering-studio/lessons/38)
