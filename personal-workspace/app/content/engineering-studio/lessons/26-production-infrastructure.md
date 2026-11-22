# Bài 26 — Production Infrastructure

> **Phiên bản biên soạn mở rộng — Đợt 2.** Các production cases là bài tập mô phỏng, không phải sự cố đã xác minh. Ví dụ code minh họa cần tích hợp và kiểm thử theo môi trường thực tế.

**Bài toán xuyên suốt:** Ubuntu dual Xeon chạy nhiều worker và SSE.

## 1. Mục tiêu và kiến thức tiên quyết

- Mô tả chính xác: Docker, reverse proxy, TLS, volumes, deployments, backups, health checks.
- Xây dựng một reproduction nhỏ, đo baseline và kiểm chứng thay đổi bằng cùng workload.
- Phân biệt symptom, hypothesis, evidence và root cause đã xác nhận.
- Viết ADR cho ít nhất hai phương án kiến trúc.

## 2. Lý thuyết cốt lõi và cơ chế nội bộ

### 2.1 Docker
**Khái niệm:** Docker là một thành phần hoặc kỹ thuật cần xem xét trong bài toán **ubuntu dual xeon chạy nhiều worker và sse**. Không nên tối ưu hoặc cấu hình nó chỉ dựa trên cảm giác.
**Cơ chế và ranh giới:** xác định thành phần nào sở hữu trạng thái, luồng dữ liệu đầu vào/đầu ra, các điều kiện cạnh tranh, và hành vi khi lỗi. Phân biệt xử lý đồng bộ, bất đồng bộ và thao tác I/O nếu có.
**Phương pháp chứng minh:** tái hiện với dữ liệu đại diện; ghi trace/log/metric trước khi thay đổi; giữ các biến khác cố định; so sánh p50/p95, correctness và mức tiêu thụ tài nguyên.
**Trade-off:** giảm latency có thể tăng memory, giảm số request có thể tăng độ trễ cập nhật, tăng retry có thể làm quá tải downstream. Chỉ chọn phương án dựa trên mục tiêu SLO và chi phí vận hành.

### 2.2 reverse proxy
**Khái niệm:** reverse proxy là một thành phần hoặc kỹ thuật cần xem xét trong bài toán **ubuntu dual xeon chạy nhiều worker và sse**. Không nên tối ưu hoặc cấu hình nó chỉ dựa trên cảm giác.
**Cơ chế và ranh giới:** xác định thành phần nào sở hữu trạng thái, luồng dữ liệu đầu vào/đầu ra, các điều kiện cạnh tranh, và hành vi khi lỗi. Phân biệt xử lý đồng bộ, bất đồng bộ và thao tác I/O nếu có.
**Phương pháp chứng minh:** tái hiện với dữ liệu đại diện; ghi trace/log/metric trước khi thay đổi; giữ các biến khác cố định; so sánh p50/p95, correctness và mức tiêu thụ tài nguyên.
**Trade-off:** giảm latency có thể tăng memory, giảm số request có thể tăng độ trễ cập nhật, tăng retry có thể làm quá tải downstream. Chỉ chọn phương án dựa trên mục tiêu SLO và chi phí vận hành.

### 2.3 TLS
**Khái niệm:** TLS là một thành phần hoặc kỹ thuật cần xem xét trong bài toán **ubuntu dual xeon chạy nhiều worker và sse**. Không nên tối ưu hoặc cấu hình nó chỉ dựa trên cảm giác.
**Cơ chế và ranh giới:** xác định thành phần nào sở hữu trạng thái, luồng dữ liệu đầu vào/đầu ra, các điều kiện cạnh tranh, và hành vi khi lỗi. Phân biệt xử lý đồng bộ, bất đồng bộ và thao tác I/O nếu có.
**Phương pháp chứng minh:** tái hiện với dữ liệu đại diện; ghi trace/log/metric trước khi thay đổi; giữ các biến khác cố định; so sánh p50/p95, correctness và mức tiêu thụ tài nguyên.
**Trade-off:** giảm latency có thể tăng memory, giảm số request có thể tăng độ trễ cập nhật, tăng retry có thể làm quá tải downstream. Chỉ chọn phương án dựa trên mục tiêu SLO và chi phí vận hành.

### 2.4 volumes
**Khái niệm:** volumes là một thành phần hoặc kỹ thuật cần xem xét trong bài toán **ubuntu dual xeon chạy nhiều worker và sse**. Không nên tối ưu hoặc cấu hình nó chỉ dựa trên cảm giác.
**Cơ chế và ranh giới:** xác định thành phần nào sở hữu trạng thái, luồng dữ liệu đầu vào/đầu ra, các điều kiện cạnh tranh, và hành vi khi lỗi. Phân biệt xử lý đồng bộ, bất đồng bộ và thao tác I/O nếu có.
**Phương pháp chứng minh:** tái hiện với dữ liệu đại diện; ghi trace/log/metric trước khi thay đổi; giữ các biến khác cố định; so sánh p50/p95, correctness và mức tiêu thụ tài nguyên.
**Trade-off:** giảm latency có thể tăng memory, giảm số request có thể tăng độ trễ cập nhật, tăng retry có thể làm quá tải downstream. Chỉ chọn phương án dựa trên mục tiêu SLO và chi phí vận hành.

### 2.5 deployments
**Khái niệm:** deployments là một thành phần hoặc kỹ thuật cần xem xét trong bài toán **ubuntu dual xeon chạy nhiều worker và sse**. Không nên tối ưu hoặc cấu hình nó chỉ dựa trên cảm giác.
**Cơ chế và ranh giới:** xác định thành phần nào sở hữu trạng thái, luồng dữ liệu đầu vào/đầu ra, các điều kiện cạnh tranh, và hành vi khi lỗi. Phân biệt xử lý đồng bộ, bất đồng bộ và thao tác I/O nếu có.
**Phương pháp chứng minh:** tái hiện với dữ liệu đại diện; ghi trace/log/metric trước khi thay đổi; giữ các biến khác cố định; so sánh p50/p95, correctness và mức tiêu thụ tài nguyên.
**Trade-off:** giảm latency có thể tăng memory, giảm số request có thể tăng độ trễ cập nhật, tăng retry có thể làm quá tải downstream. Chỉ chọn phương án dựa trên mục tiêu SLO và chi phí vận hành.

### 2.6 backups
**Khái niệm:** backups là một thành phần hoặc kỹ thuật cần xem xét trong bài toán **ubuntu dual xeon chạy nhiều worker và sse**. Không nên tối ưu hoặc cấu hình nó chỉ dựa trên cảm giác.
**Cơ chế và ranh giới:** xác định thành phần nào sở hữu trạng thái, luồng dữ liệu đầu vào/đầu ra, các điều kiện cạnh tranh, và hành vi khi lỗi. Phân biệt xử lý đồng bộ, bất đồng bộ và thao tác I/O nếu có.
**Phương pháp chứng minh:** tái hiện với dữ liệu đại diện; ghi trace/log/metric trước khi thay đổi; giữ các biến khác cố định; so sánh p50/p95, correctness và mức tiêu thụ tài nguyên.
**Trade-off:** giảm latency có thể tăng memory, giảm số request có thể tăng độ trễ cập nhật, tăng retry có thể làm quá tải downstream. Chỉ chọn phương án dựa trên mục tiêu SLO và chi phí vận hành.

### 2.7 health checks
**Khái niệm:** health checks là một thành phần hoặc kỹ thuật cần xem xét trong bài toán **ubuntu dual xeon chạy nhiều worker và sse**. Không nên tối ưu hoặc cấu hình nó chỉ dựa trên cảm giác.
**Cơ chế và ranh giới:** xác định thành phần nào sở hữu trạng thái, luồng dữ liệu đầu vào/đầu ra, các điều kiện cạnh tranh, và hành vi khi lỗi. Phân biệt xử lý đồng bộ, bất đồng bộ và thao tác I/O nếu có.
**Phương pháp chứng minh:** tái hiện với dữ liệu đại diện; ghi trace/log/metric trước khi thay đổi; giữ các biến khác cố định; so sánh p50/p95, correctness và mức tiêu thụ tài nguyên.
**Trade-off:** giảm latency có thể tăng memory, giảm số request có thể tăng độ trễ cập nhật, tăng retry có thể làm quá tải downstream. Chỉ chọn phương án dựa trên mục tiêu SLO và chi phí vận hành.

## 3. Sơ đồ hệ thống và data flow

```mermaid
flowchart LR
    A[Input / Request] --> B[Validation & Boundary]
    B --> C[Core Processing]
    C --> D[State / Persistence]
    C --> E[Telemetry]
    D --> F[UI / Consumer]
    E --> G[Debugging & Review]
```

**Cách đọc sơ đồ:** mỗi mũi tên là một điểm cần có contract, timeout/error handling, observability và test. Sơ đồ là mô hình khái niệm, không ngụ ý mọi bài đều có database.

## 4. Code mẫu tối thiểu và cách chạy

```yaml
services:
  api:
    image: node:22-alpine
    working_dir: /app
    command: ["node", "server.js"]
    volumes: ["./app:/app:ro"]
    restart: unless-stopped
# Demo compose fragment; add healthcheck, limits, secrets and network policy.
```

**Quan sát:** dùng docker logs + health checks. Ghi output dự kiến, điều kiện lỗi và cách rollback.
**Giới hạn:** snippet là minh họa một phần; không phải production-ready service hoàn chỉnh.

## 5. Mười tình huống production debugging

### Case 01 — container localhost mistake
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `container localhost mistake` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `container localhost mistake` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 02 — reverse proxy SSE buffering
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `reverse proxy SSE buffering` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `reverse proxy SSE buffering` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 03 — missing volume
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `missing volume` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `missing volume` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 04 — disk full
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `disk full` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `disk full` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 05 — bad secrets
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `bad secrets` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `bad secrets` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 06 — unhealthy deployment
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `unhealthy deployment` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `unhealthy deployment` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 07 — backup restore failure
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `backup restore failure` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `backup restore failure` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 08 — OOMKilled
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `OOMKilled` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `OOMKilled` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 09 — DB pool exhaustion
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `DB pool exhaustion` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `DB pool exhaustion` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

### Case 10 — unsafe migration
**Bối cảnh:** Ubuntu dual Xeon chạy nhiều worker và SSE. Một thành phần liên quan đến `unsafe migration` tạo hành vi bất thường dưới tải hoặc khi dữ liệu thay đổi.
**Triệu chứng cần tái hiện:** tạo workload lặp lại có cả happy path và failure path; đo độ trễ, trạng thái cuối, error count và tài nguyên. Không kết luận nguyên nhân từ triệu chứng đơn lẻ.
**Giả thuyết:** `unsafe migration` có thể làm sai contract, tăng độ trễ, giữ tài nguyên hoặc tạo kết quả không nhất quán. Đây là giả thuyết để kiểm tra, không phải root cause đã được chứng minh.
**Điều tra:** dùng docker logs + health checks; ghi request/run ID, timestamp, dữ liệu đầu vào, before/after trace. So sánh một run tốt với một run lỗi.
**Thử sửa:** cô lập phần xử lý, thêm guard/boundary hoặc thay đổi thuật toán có kiểm soát; cân nhắc memory, throughput, complexity và backward compatibility.
**Regression:** viết test tái hiện trước fix, chạy lại sau fix; thêm test cho concurrency, timeout, invalid input và rollback.
**Lab deliverable:** một reproduction, một trace/log có chú thích, một ADR 5 dòng, một assertion kiểm chứng.

## 6. Patterns, anti-patterns và trade-offs

| Lựa chọn | Ưu điểm | Rủi ro | Khi chọn |
|---|---|---|---|
| Simple synchronous path | Dễ debug, ít thành phần | Có thể chặn xử lý | Workload nhỏ, latency ổn định |
| Async/background processing | Cách ly workload dài | Retry, ordering, monitoring phức tạp | Có job lâu hoặc burst |
| Cache / batching | Giảm lặp thao tác | Staleness, invalidation | Khi có bằng chứng lặp công việc |
| Aggressive optimization | Có thể cải thiện tail latency | Tăng complexity và rủi ro regression | Sau profiling và benchmark |

**Anti-pattern:** không thêm queue, cache, worker, memoization hoặc retry nếu chưa xác định bottleneck và điều kiện nhất quán.

## 7. Hands-on labs có tiêu chí nghiệm thu

1. **Lab A — Baseline:** dựng workload mô phỏng, ghi ít nhất 30 lần chạy; đo p50/p95 và error rate.
2. **Lab B — Failure injection:** cố ý tạo một case ở mục 5; lưu logs, giả thuyết và trace.
3. **Lab C — Fix:** áp dụng một thay đổi, so sánh số liệu cùng workload; nếu không cải thiện thì rollback.
4. **Lab D — Integration:** mô hình hóa node trong React Flow: queued → running → failed/completed; gắn log theo runId.
5. **Lab E — ADR:** mô tả context, 2 options, decision, consequences, revisit date.

**Definition of Done:** có source, README chạy, dữ liệu đầu vào, output mong đợi, bằng chứng before/after, ít nhất 1 regression test và giới hạn đã biết.

## 8. Technical English — 20 từ có IPA Mỹ

| Term | US IPA | Nghĩa | Ví dụ |
|---|---|---|---|
| architecture | /ˈɑːr.kə.tek.tʃɚ/ | kiến trúc | We measured architecture before changing the system. |
| latency | /ˈleɪ.tən.si/ | độ trễ | We measured latency before changing the system. |
| throughput | /ˈθruː.pʊt/ | thông lượng | We measured throughput before changing the system. |
| bottleneck | /ˈbɑː.təl.nek/ | điểm nghẽn | We measured bottleneck before changing the system. |
| reliability | /rɪˌlaɪ.əˈbɪl.ə.ti/ | độ tin cậy | We measured reliability before changing the system. |
| failure | /ˈfeɪ.ljɚ/ | sự cố | We measured failure before changing the system. |
| deployment | /dɪˈplɔɪ.mənt/ | triển khai | We measured deployment before changing the system. |
| monitoring | /ˈmɑː.nə.tɚ.ɪŋ/ | giám sát | We measured monitoring before changing the system. |
| performance | /pɚˈfɔːr.məns/ | hiệu năng | We measured performance before changing the system. |
| consistency | /kənˈsɪs.tən.si/ | tính nhất quán | We measured consistency before changing the system. |
| transaction | /trænˈzæk.ʃən/ | giao dịch | We measured transaction before changing the system. |
| concurrency | /kənˈkɝː.ən.si/ | tính đồng thời | We measured concurrency before changing the system. |
| validation | /ˌvæl.əˈdeɪ.ʃən/ | xác thực dữ liệu | We measured validation before changing the system. |
| dependency | /dɪˈpen.dən.si/ | phụ thuộc | We measured dependency before changing the system. |
| scalability | /ˌskeɪ.ləˈbɪl.ə.ti/ | khả năng mở rộng | We measured scalability before changing the system. |
| debugging | /diːˈbʌɡ.ɪŋ/ | gỡ lỗi | We measured debugging before changing the system. |
| profiling | /ˈproʊ.faɪ.lɪŋ/ | đo profiling | We measured profiling before changing the system. |
| regression | /rɪˈɡreʃ.ən/ | lỗi tái phát | We measured regression before changing the system. |
| rollback | /ˈroʊl.bæk/ | quay lui | We measured rollback before changing the system. |
| resilience | /rɪˈzɪl.jəns/ | khả năng phục hồi | We measured resilience before changing the system. |

## 9. English grammar thực hành

- **Cause and effect:** “The incident occurred because the worker did not release the resource.”
- **Contrast:** “Although batching reduces overhead, it can increase response latency.”
- **Conditional:** “If the queue grows, we will inspect consumer throughput.”
- **Recommendation:** “Given the evidence, I recommend a bounded retry policy.”
- **Past incident:** “We observed the failure, reproduced it, and verified the fix.”

**Bài tập:** dịch 5 câu trên sang tiếng Việt, rồi viết lại bằng ngữ cảnh bài học.

## 10. Quiz — 5 câu kỹ thuật + 5 câu tiếng Anh

1. Tại sao phải đo baseline trước khi tối ưu? A. Để có bằng chứng so sánh B. Để giảm code C. Để bỏ test D. Để tăng retry
2. Đâu là bằng chứng tốt nhất để xác nhận root cause? A. Phỏng đoán B. Reproduction + trace + fix kiểm chứng C. Tên exception D. Ý kiến số đông
3. Khi retry thao tác không idempotent, rủi ro chính là gì? A. Duplicate side effect B. CSS shift C. Typo D. Cache hit
4. Điều gì phải có trong ADR? A. Context, options, decision, consequences B. Chỉ tên framework C. Chỉ deadline D. Chỉ code
5. Sau khi sửa một bug production cần gì? A. Regression test B. Xóa log C. Tắt alert D. Tăng timeout vô hạn
6. “Latency” nghĩa là gì? A. Độ trễ B. Độ tin cậy C. Dung lượng D. Tính đồng thời
7. Chọn cách viết đúng: A. reliabilty B. reliability C. realibility D. relibility
8. Chọn cách viết đúng: A. concurreny B. concurency C. concurrency D. concurencyy
9. Điền từ: “The issue occurred ___ a stale event.” A. because of B. despite of C. unless D. although of
10. Chọn câu diễn đạt trade-off: A. Although caching improves speed, it adds invalidation complexity. B. Cache fast. C. Always cache. D. Never cache.

### Đáp án có giải thích

1. **A** — baseline tạo phép so sánh định lượng.
2. **B** — chỉ khi có reproduction và kiểm chứng mới tăng độ tin cậy của kết luận.
3. **A** — retry có thể tạo side effect trùng.
4. **A** — ADR lưu quyết định và lý do.
5. **A** — regression test ngăn lỗi quay lại.
6. **A** — latency là độ trễ.
7. **B** — chính tả đúng của reliability.
8. **C** — chính tả đúng của concurrency.
9. **A** — because of + noun phrase.
10. **A** — cấu trúc Although + clause, main clause.

**Điều kiện đạt:** ≥8/10, đồng thời ≥4/5 câu kỹ thuật.

## 11. Production readiness checklist

- [ ] Có workload đại diện và SLO đo được.
- [ ] Có correlation ID / runId trong log và trace.
- [ ] Có test concurrency, retry, timeout, invalid input.
- [ ] Có phương án rollback và backup khi cần.
- [ ] Có kiểm tra bảo mật dữ liệu và phân quyền.
- [ ] Có kiểm soát resource limits, queue depth, error budget.
- [ ] Có runbook và người chịu trách nhiệm khi sự cố.

## 12. Tài liệu tham khảo định hướng

- MDN Web Docs: https://developer.mozilla.org/
- Node.js Documentation: https://nodejs.org/docs/latest/api/
- PostgreSQL Documentation: https://www.postgresql.org/docs/
- React Documentation: https://react.dev/
- OpenTelemetry Documentation: https://opentelemetry.io/docs/

**Lưu ý:** Các link trên là cổng tài liệu chính thức tổng quát; chưa được đối chiếu trực tiếp cho từng khẳng định trong bài.

## 13. Capstone liên kết AI Agent Office

Xây một lab mô phỏng case chính, có API nhận yêu cầu, phát event trạng thái, React Flow cập nhật theo nodeId, bảng logs lọc theo runId và một nút Inject Failure. Đặt tiêu chí đo đúng/sai và thời gian xử lý trước khi chạy.

## 14. Phạm vi và tình trạng biên soạn

Đây là bài **mở rộng có lý thuyết, code minh họa, 10 kịch bản debugging, lab, quiz và tiếng Anh**. Chưa phải 10 incident reports có reproduction code riêng từng case; cần kiểm thử và bổ sung chuyên sâu khi dùng làm giáo trình xuất bản.
