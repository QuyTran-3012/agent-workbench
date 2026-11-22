# Bài 30 — Architecture Trade-offs & Architecture Decision Records

> **Đợt 3 · Bài 30/46 · Bản mở rộng để học và thực hành.** Tình huống production là kịch bản mô phỏng, không phải incident report thực tế.

**Bài toán xuyên suốt:** Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job.

## 1. Mục tiêu và điều kiện tiên quyết

Sau bài này bạn có thể:
- Thiết kế và giải thích giải pháp cho: Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job.
- Hiểu các khái niệm: Decision drivers, Constraints và assumptions, Options và consequences, Cost of change, Reversibility, Evolutionary architecture, Fitness functions.
- Tạo test có thể tái hiện lỗi, thu thập bằng chứng và viết ADR.
- Đưa trạng thái bài lab lên React Flow và realtime logs.

**Tiên quyết:** TypeScript/Node.js cơ bản, Git, Docker, PostgreSQL, HTTP; riêng bài Linux cần terminal Ubuntu.

## 2. Lý thuyết cốt lõi và deep internals

Đặt hệ thống trong 4 ranh giới: **input contract → xử lý/điều phối → trạng thái bền vững → quan sát và phục hồi**. Cần phân biệt cơ chế thực tế với giả định thiết kế.

| Khái niệm | Cần hiểu cơ chế nào | Câu hỏi khi thiết kế |
|---|---|---|
| **Decision drivers** | Vị trí trong data flow, ai sở hữu state, hành vi khi timeout/failure và mức nhất quán | Nếu thành phần này lỗi hoặc bị chạy hai lần, hệ thống có còn đúng không? |
| **Constraints và assumptions** | Vị trí trong data flow, ai sở hữu state, hành vi khi timeout/failure và mức nhất quán | Nếu thành phần này lỗi hoặc bị chạy hai lần, hệ thống có còn đúng không? |
| **Options và consequences** | Vị trí trong data flow, ai sở hữu state, hành vi khi timeout/failure và mức nhất quán | Nếu thành phần này lỗi hoặc bị chạy hai lần, hệ thống có còn đúng không? |
| **Cost of change** | Vị trí trong data flow, ai sở hữu state, hành vi khi timeout/failure và mức nhất quán | Nếu thành phần này lỗi hoặc bị chạy hai lần, hệ thống có còn đúng không? |
| **Reversibility** | Vị trí trong data flow, ai sở hữu state, hành vi khi timeout/failure và mức nhất quán | Nếu thành phần này lỗi hoặc bị chạy hai lần, hệ thống có còn đúng không? |
| **Evolutionary architecture** | Vị trí trong data flow, ai sở hữu state, hành vi khi timeout/failure và mức nhất quán | Nếu thành phần này lỗi hoặc bị chạy hai lần, hệ thống có còn đúng không? |
| **Fitness functions** | Vị trí trong data flow, ai sở hữu state, hành vi khi timeout/failure và mức nhất quán | Nếu thành phần này lỗi hoặc bị chạy hai lần, hệ thống có còn đúng không? |

### Quy trình đào sâu từng cơ chế

1. **Input:** định nghĩa type/schema, authentication, tenant boundary và giá trị không hợp lệ.
2. **State:** xác định state nằm trong process, DB, queue hay cache; nguồn sự thật là gì.
3. **Concurrency:** phân tích hai tác vụ chạy đồng thời, retry và event đến sai thứ tự.
4. **Failure:** kiểm tra crash giữa hai thao tác, timeout, mất kết nối và partial commit.
5. **Recovery:** xác định checkpoint, idempotency, reconciliation và rollback.
6. **Evidence:** chỉ công nhận cải thiện khi có benchmark, test và log đối chiếu.

## 3. Kiến trúc minh họa

```mermaid
flowchart LR
    U[React Learning Studio] --> API[API / Auth / Tenant Context]
    API --> DB[(PostgreSQL)]
    API --> Q[pg-boss Queue]
    Q --> W[Sandbox / AI CLI Worker]
    W --> DB
    DB --> O[Durable Events / Outbox]
    O --> SSE[SSE Gateway]
    SSE --> U
    W --> L[Structured Logs & Metrics]
    L --> U
```

**Phân tích luồng:** HTTP chỉ xác nhận đã nhận yêu cầu; worker có thể hoàn tất sau. DB giữ trạng thái cuối cùng, SSE chỉ là kênh truyền cập nhật, không phải nguồn sự thật. Với bài không cần queue/DB, sơ đồ là kiến trúc lab tích hợp chứ không bắt buộc cho thuật toán đơn lẻ.

## 4. Code minh họa và hướng dẫn thực hành

```markdown
# ADR-007: Realtime job updates
Status: Accepted (review after 30 days)
Context: UI only needs server-to-client status events.
Options: SSE + PostgreSQL outbox; WebSocket; Redis Streams.
Decision: Start with SSE + durable DB event log.
Consequences: Simple client; must handle replay and proxy buffering.
Revisit when: p95 delivery > 2s or fan-out exceeds tested capacity.
```

**Bài kiểm chứng:** Viết ADR 2 phương án, thiết kế benchmark và ngưỡng thay đổi; review với một người phản biện.

**Số liệu cần thu thập:** Decision lead time, rollback time, measured SLO delta.

**Giới hạn:** code là một phần độc lập/minh họa, không tự động trở thành ứng dụng production. Hãy dùng dữ liệu giả và môi trường sandbox khi tạo lỗi.

## 5. Mười production debugging cases

Mỗi case có hướng điều tra cụ thể. Đây là bài tập giả lập để bạn triển khai reproduction; chưa có code tái hiện riêng cho toàn bộ 10 case.

### Case 01: ADR chỉ ghi quyết định không có lý do

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **adr chỉ ghi quyết định không có lý do**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_01`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 02: Benchmark trên máy dev thay vì workload thật

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **benchmark trên máy dev thay vì workload thật**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_02`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 03: Chọn Redis dù chưa có nhu cầu durability

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **chọn redis dù chưa có nhu cầu durability**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_03`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 04: Chọn SSE nhưng client cần bidirectional control

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **chọn sse nhưng client cần bidirectional control**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_04`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 05: Không ghi ngưỡng cần thay kiến trúc

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **không ghi ngưỡng cần thay kiến trúc**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_05`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 06: Thay đổi contract không cập nhật ADR

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **thay đổi contract không cập nhật adr**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_06`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 07: Tối ưu latency làm tăng chi phí vận hành

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **tối ưu latency làm tăng chi phí vận hành**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_07`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 08: Thiếu rollback khi migration

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **thiếu rollback khi migration**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_08`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 09: Không đo reliability sau quyết định

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **không đo reliability sau quyết định**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_09`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

### Case 10: Team tranh luận công nghệ thay vì SLO

**Scenario:** trong hệ thống `Chọn PostgreSQL LISTEN/NOTIFY + SSE hay Redis Streams cho realtime job`, xuất hiện dấu hiệu liên quan đến **team tranh luận công nghệ thay vì slo**.
**Cách tái hiện an toàn:** dựng một fixture tối thiểu với 2 luồng xử lý hoặc 2 bộ dữ liệu (normal và fault). Chỉ bật failure injection trong local/test. Đặt tên test `case_30_10`.
**Quan sát:** ghi runId, input, output, trạng thái trước/sau và timestamp. Đo baseline và ít nhất một metric liên quan; phân biệt nguyên nhân với hệ quả.
**Giả thuyết cần bác bỏ:** một ranh giới state, contract, concurrency hoặc resource bị vi phạm. Không khẳng định nguyên nhân trước khi có reproduction và trace.
**Hướng sửa:** đưa validation về đúng boundary, bổ sung idempotency/authorization/limit/cleanup khi phù hợp, hoặc thay đổi thuật toán theo evidence. Không áp dụng mọi kỹ thuật cùng lúc.
**Kiểm thử hồi quy:** assert kết quả cuối đúng trong happy path, failure path, retry và duplicate event; so sánh before/after.
**Trade-off:** đánh giá độ phức tạp, throughput, latency, memory, chi phí và tính dễ rollback.
**Deliverable:** test tái hiện, log minh chứng, một patch nhỏ và đoạn ADR nêu vì sao chọn fix.

## 6. Patterns, anti-patterns, trade-offs

| Pattern | Dùng khi | Cái giá phải trả |
|---|---|---|
| Explicit state machine | Job có nhiều trạng thái và chuyển tiếp | Phải quản lý version và transitions |
| Transactional outbox | Cần nhất quán DB/event | Thêm publisher và cleanup |
| Idempotent command | Có retry hoặc at-least-once delivery | Cần lưu key và xử lý conflict |
| Bounded concurrency | Worker hoặc downstream có hạn mức | Có queue wait, cần fairness |
| Structured telemetry | Cần debug nhiều process | Phải quản lý cardinality và privacy |

**Anti-pattern:** giải quyết lỗi bằng tăng timeout vô hạn; lấy trạng thái SSE làm nguồn sự thật; dùng cache không gắn tenant; chạy code người dùng trực tiếp trên host.

## 7. Hands-on labs

**Lab 1 — Baseline:** chạy snippet và lưu output vào `evidence/baseline.md`; ghi version, máy chạy và workload.

**Lab 2 — Failure injection:** chọn case 01 và 02, tạo reproduction tối thiểu, ghi lỗi và hypothesis.

**Lab 3 — Fix & regression:** viết test trước khi sửa; so sánh kết quả và chỉ giữ fix nếu test pass.

**Lab 4 — React Flow:** tạo 6 nodes `API → DB → Queue → Worker → SSE → UI`; gắn `runId`, `nodeId`, `status`, `sequence`; tô viền node đang chạy và hiển thị lỗi.

**Lab 5 — Design review:** viết ADR có context, 2 options, decision, consequences, revisit threshold.

**Definition of Done:** có README chạy, test script, 2 screenshots flow trước/sau, log liên kết runId, ít nhất 1 case có reproduction hoàn chỉnh.

## 8. Technical English — 20 từ có US IPA

| Word | US IPA | Nghĩa tiếng Việt | Example |
|---|---|---|---|
| architecture | /ˈɑːr.kə.tek.tʃɚ/ | kiến trúc | We measured architecture before deploying the change. |
| latency | /ˈleɪ.tən.si/ | độ trễ | We measured latency before deploying the change. |
| throughput | /ˈθruː.pʊt/ | thông lượng | We measured throughput before deploying the change. |
| bottleneck | /ˈbɑː.təl.nek/ | điểm nghẽn | We measured bottleneck before deploying the change. |
| reliability | /rɪˌlaɪ.əˈbɪl.ə.ti/ | độ tin cậy | We measured reliability before deploying the change. |
| failure | /ˈfeɪ.ljɚ/ | sự cố | We measured failure before deploying the change. |
| deployment | /dɪˈplɔɪ.mənt/ | triển khai | We measured deployment before deploying the change. |
| monitoring | /ˈmɑː.nə.tɚ.ɪŋ/ | giám sát | We measured monitoring before deploying the change. |
| performance | /pɚˈfɔːr.məns/ | hiệu năng | We measured performance before deploying the change. |
| consistency | /kənˈsɪs.tən.si/ | tính nhất quán | We measured consistency before deploying the change. |
| transaction | /trænˈzæk.ʃən/ | giao dịch | We measured transaction before deploying the change. |
| concurrency | /kənˈkɝː.ən.si/ | tính đồng thời | We measured concurrency before deploying the change. |
| validation | /ˌvæl.əˈdeɪ.ʃən/ | kiểm tra hợp lệ | We measured validation before deploying the change. |
| dependency | /dɪˈpen.dən.si/ | phụ thuộc | We measured dependency before deploying the change. |
| scalability | /ˌskeɪ.ləˈbɪl.ə.ti/ | khả năng mở rộng | We measured scalability before deploying the change. |
| debugging | /diːˈbʌɡ.ɪŋ/ | gỡ lỗi | We measured debugging before deploying the change. |
| profiling | /ˈproʊ.faɪ.lɪŋ/ | đo hiệu năng | We measured profiling before deploying the change. |
| regression | /rɪˈɡreʃ.ən/ | lỗi tái phát | We measured regression before deploying the change. |
| rollback | /ˈroʊl.bæk/ | quay lui | We measured rollback before deploying the change. |
| resilience | /rɪˈzɪl.jəns/ | khả năng phục hồi | We measured resilience before deploying the change. |

## 9. English grammar cho engineer

- **Cause and effect:** “The workflow failed because the dependency timed out.”
- **Conditionals:** “If the worker crashes, the scheduler will retry the task.”
- **Contrast:** “Although caching reduces latency, it complicates invalidation.”
- **Passive voice:** “The event was persisted before it was published.”
- **Recommendations:** “We should add a regression test before deployment.”

**Bài tập:** viết 5 câu tiếng Anh giải thích một case ở mục 5 theo cấu trúc *symptom → cause → fix → verification → prevention*.

## 10. Quiz — 10 câu và giải thích

1. Nguồn sự thật của trạng thái job nên là? A. Database bền vững B. CSS class C. SSE connection D. Browser tab
2. Vì sao retry cần idempotency? A. Ngăn side effect trùng B. Giảm kích thước ảnh C. Đổi màu UI D. Tăng số worker vô hạn
3. Khi điều tra lỗi, bằng chứng tốt nhất là? A. Trace + reproduction + regression test B. Phỏng đoán C. Tên framework D. Screenshot không có log
4. Sơ đồ DAG phải kiểm tra gì? A. Cycle B. Font C. Avatar D. CSS padding
5. ADR tối thiểu cần? A. Context/options/decision/consequences B. Chỉ framework C. Chỉ deadline D. Chỉ tên tác giả
6. “Throughput” nghĩa là? A. Thông lượng B. Độ trễ C. Độ phân giải D. Tệp tin
7. Cách viết đúng? A. reliabilty B. reliability C. realibility D. relibility
8. Cách viết đúng? A. concurreny B. concurrency C. concurency D. concurencyy
9. “The worker failed ___ the dependency timed out.” A. because B. although of C. despite of D. unless of
10. Câu nêu trade-off rõ nhất? A. Although batching reduces overhead, it can increase latency. B. Batch good. C. Always batch. D. Never batch.

### Answer key

| Câu | Đáp án | Giải thích |
|---|---|---|
| 1 | A | Database bền vững giữ state; SSE chỉ chuyển event. |
| 2 | A | At-least-once/retry có thể thực thi lại. |
| 3 | A | Reproduction và test giúp xác nhận nguyên nhân. |
| 4 | A | Cycle khiến dependency scheduler không thể chạy hết. |
| 5 | A | ADR lưu bối cảnh và hệ quả của quyết định. |
| 6 | A | Throughput = lượng công việc mỗi đơn vị thời gian. |
| 7 | B | Chính tả chuẩn: reliability. |
| 8 | B | Chính tả chuẩn: concurrency. |
| 9 | A | Because + mệnh đề nguyên nhân. |
| 10 | A | Although biểu đạt đối lập/trade-off. |

**Pass:** ≥8/10 và ≥4/5 câu kỹ thuật.

## 11. Production readiness checklist

- [ ] Input contract, authorization và tenant boundary đã kiểm tra.
- [ ] Có trace/log với runId và timestamp.
- [ ] Có failure injection chỉ trong môi trường test.
- [ ] Có test retry, duplicate, timeout và crash recovery.
- [ ] Có resource limit, graceful shutdown và rollback.
- [ ] Có ngưỡng SLO và metric theo dõi.
- [ ] Có owner và runbook xử lý sự cố.

## 12. Further reading — tài liệu chính thức

- TypeScript Handbook: https://www.typescriptlang.org/docs/
- Node.js API: https://nodejs.org/api/
- PostgreSQL Docs: https://www.postgresql.org/docs/
- React: https://react.dev/
- OpenTelemetry: https://opentelemetry.io/docs/
- Linux kernel docs: https://docs.kernel.org/
- Redis Docs: https://redis.io/docs/

Các URL là điểm bắt đầu tham khảo, chưa được đối chiếu từng luận điểm; chọn nguồn phù hợp với chủ đề của bài.

## 13. Capstone tích hợp

Xây một màn hình Learning Studio cho chủ đề này gồm bài học Markdown, code editor, flow simulator, live logs, nút Inject Failure, retry, đánh giá quiz và lưu progress. Luồng dữ liệu phải có `runId` và chống event cũ ghi đè trạng thái mới.

## 14. Giới hạn và kế hoạch nâng cấp

Đây là **bản mở rộng đợt 3**: có lý thuyết, ví dụ, 10 debugging scenarios, lab, quiz, tiếng Anh. **Chưa đạt mức giáo trình chuyên khảo đầy đủ**: 10 case chưa có reproduction code riêng; deep internals cần sơ đồ và walkthrough chi tiết hơn; một số ví dụ chỉ là snippet. Không dùng làm chứng cứ đã kiểm thử production.
