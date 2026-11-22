> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 14. SENIOR FRONTEND SYSTEM DESIGN & ENGINEERING LEADERSHIP

## 1. Lý thuyết cốt lõi

**Senior engineer** chuyển từ triển khai yêu cầu sang làm rõ bài toán, đánh giá trade-offs, thiết kế boundaries, dự báo failure modes, xác minh bằng metrics và dẫn dắt team. Framework 7 bước: (1) Clarify requirements; (2) Estimate scale; (3) Define data/contracts; (4) Design architecture; (5) Handle failures; (6) Evaluate trade-offs; (7) Validate and roll out.

**Functional requirements:** Task CRUD, workflow editor, realtime monitoring, search, execution history. **Non-functional:** latency, availability, scalability, security, accessibility, maintainability, observability. Trước khi chọn SSE/WebSocket phải hỏi freshness requirement, concurrent users, event rate và replay needs.

**Capacity planning:** Với 1.000 jobs × 2 events/s = 2.000 events/s. Payload 500 bytes → ~1 MB/s raw trước overhead. Nếu broadcast tới 100 clients → 200.000 deliveries/s. Targeted subscriptions và authorization-aware fan-out giảm tải.

**Frontend architecture:** Feature-based modules (`app`, `features`, `entities`, `shared`), public module APIs, dependency direction, ADRs. **State ownership:** local UI state → useState; shared UI → Zustand; server state → TanStack Query; filters → URL; drafts → IndexedDB; authoritative business state → backend. Tránh nhân bản `task.status` ở nhiều stores không có reconciliation.

**API design:** cursor pagination, explicit response schema, versioned events, Zod validation, contract testing. **Realtime:** SSE gateway + durable outbox/history + replay/snapshot + versioned reducer + coalescing. Transactional outbox lưu business state và outbox event trong cùng transaction nhưng không mặc nhiên bảo đảm exactly-once delivery.

**Concurrency:** AbortSignal/query keys chống stale search; optimistic concurrency với expectedVersion/ETag chống lost updates. **Performance:** Network → JS → React → DOM → backend → event-to-UI; React Flow cần selective updates và worker-based graph layout khi cần. **Security:** Browser là untrusted; API backend enforce object-level authorization. **Leadership:** Workstreams, Definition of Done, code review, ADR, observability, rollout và incident response.

## 2. Kiến trúc capstone AI Agent Office

```text
Users / Browser
  └── React + React Flow
       ├── TanStack Query: server state
       ├── Zustand: UI state
       ├── IndexedDB: optional drafts
       └── SSE event adapter: version/dedup/coalescing
                 │
          REST API + SSE Gateway
                 │
       Node.js services / pg-boss workers
                 │
       PostgreSQL (jobs, tasks, outbox)
                 │
       Dispatcher → filtered event streams
```

```text
src/
├── app/{providers,router,bootstrap}/
├── features/{agents,tasks,workflows,executions,notifications}/
├── entities/{agent,task,workflow}/
├── shared/{api,ui,hooks,lib,config}/
└── main.tsx
```

```sql
-- Optimistic concurrency: caller sends expected version.
UPDATE workflows
SET name = $1, version = version + 1
WHERE id = $2 AND version = $3
RETURNING id, version;
-- Zero rows: inspect not-found vs version conflict.
```

```sql
-- Transactional outbox (simplified)
BEGIN;
UPDATE jobs SET status='completed', version=version+1 WHERE id=$1;
INSERT INTO outbox_events(aggregate_id, event_type, payload)
VALUES ($1, 'job.completed', $2);
COMMIT;
-- Dispatcher publishes asynchronously; consumers must handle duplicates.
```

## 3. 15 Production Cases

| # | Sự cố | Nguyên nhân | Giải pháp |
|---|---|---|---|
| 1 | Dashboard không đủ realtime | Không làm rõ latency | Freshness SLO |
| 2 | Circular dependencies | Thiếu boundaries | Public APIs/architecture lint |
| 3 | Task list khác task detail | Nhiều source of truth | Ownership/reconciliation |
| 4 | API schema đổi làm crash | Breaking contract | Contract testing |
| 5 | Job complete nhưng mất event | Publish không bền vững | Transactional outbox |
| 6 | Hai users sửa mất dữ liệu | Concurrent writes | Version check |
| 7 | Một node update, cả graph render | Broad subscriptions | Selective updates |
| 8 | User xem task người khác | BOLA | Backend authorization |
| 9 | Feature khó bảo trì | Thiếu architecture review | ADR/code review |
| 10 | Search chậm trên 5M rows | Client filtering/DB scan | Indexed server search |
| 11 | Reconnect mất events | Không recovery | Replay/snapshot |
| 12 | Worker tạo duplicate outputs | Retry không idempotent | Idempotency keys |
| 13 | Release làm app lỗi | Thiếu rollout strategy | Canary/rollback |
| 14 | UI chỉ lag trên máy yếu | Không đo real users | RUM/profiling |
| 15 | Team phát triển chậm | Cross-feature coupling | Domain ownership/contracts |

**Case chuyên sâu — fan-out:** Broadcast 2.000 events/s cho 100 users có thể tạo 200.000 deliveries/s. Filter theo workflow/user authorization, coalesce display-only progress, đo CPU/memory/network ở gateway.

**Case chuyên sâu — lost updates:** User A và B cùng sửa workflow version 8. A commit thành version 9; B gửi expectedVersion 8 → backend trả conflict, UI đề nghị merge/reload. Không âm thầm ghi đè.

**Case chuyên sâu — engineering leadership:** Feature realtime chỉ hoàn thành khi có acceptance criteria, error/empty/loading states, tests, authorization, disconnect recovery, observability, performance budget và rollout plan.

## 4. Từ vựng liên quan lý thuyết (IPA Mỹ)

| Từ | IPA Mỹ | Nghĩa / ngữ cảnh |
|---|---|---|
| Requirement | /rɪˈkwaɪɚ.mənt/ | Yêu cầu |
| Constraint | /kənˈstreɪnt/ | Ràng buộc |
| Assumption | /əˈsʌmp.ʃən/ | Giả định |
| Estimate | /ˈes.tə.meɪt/ | Ước lượng |
| Architecture | /ˈɑːr.kə.tek.tʃɚ/ | Kiến trúc |
| Scalability | /ˌskeɪ.ləˈbɪl.ə.ti/ | Khả năng mở rộng |
| Reliability | /rɪˌlaɪ.əˈbɪl.ə.ti/ | Độ tin cậy |
| Maintainability | /meɪnˌteɪ.nəˈbɪl.ə.ti/ | Khả năng bảo trì |
| Availability | /əˌveɪ.ləˈbɪl.ə.ti/ | Tính sẵn sàng |
| Consistency | /kənˈsɪs.tən.si/ | Tính nhất quán |
| Concurrency | /kənˈkɝː.ən.si/ | Đồng thời |
| Trade-off | /ˈtreɪd.ɔːf/ | Đánh đổi |
| Bottleneck | /ˈbɑː.təl.nek/ | Điểm nghẽn |
| Dependency | /dɪˈpen.dən.si/ | Sự phụ thuộc |
| Abstraction | /æbˈstræk.ʃən/ | Sự trừu tượng |
| Boundary | /ˈbaʊn.dɚ.i/ | Ranh giới |
| Ownership | /ˈoʊ.nɚ.ʃɪp/ | Trách nhiệm sở hữu |
| Reconciliation | /ˌrek.ənˌsɪl.iˈeɪ.ʃən/ | Đối chiếu đồng bộ |
| Observability | /əbˌzɝː.vəˈbɪl.ə.ti/ | Khả năng quan sát |
| Idempotency | /ˌaɪ.demˈpoʊ.tən.si/ | An toàn khi lặp |
| Throughput | /ˈθruː.pʊt/ | Thông lượng |
| Latency | /ˈleɪ.tən.si/ | Độ trễ |
| Resilience | /rɪˈzɪl.jəns/ | Khả năng phục hồi |
| Governance | /ˈɡʌv.ɚ.nəns/ | Quản trị |
| Mitigation | /ˌmɪt.əˈɡeɪ.ʃən/ | Giảm thiểu rủi ro |

## 5. Cấu trúc câu tiếng Anh

- **First Conditional:** `If concurrent users increase, we will evaluate horizontal scaling.`
- **Second Conditional:** `If we had independent teams, I would consider microfrontends.`
- **Passive:** `All task transitions are validated by the backend.`
- **Modal:** `We should separate server state from UI state.`
- **Cause:** `We chose keyset pagination because large offsets are expensive.`
- **Contrast:** `Although WebSocket supports bidirectional communication, SSE is simpler for server-to-client updates.`
- **Recommendation:** `Given the requirements, I would recommend a modular monolith.`

## 6. System Design Interview — Khung 45 phút

| Giai đoạn | Phút (tham khảo) | Nội dung |
|---|---:|---|
| Clarify requirements | 7 | Users, goals, constraints, success metrics |
| Estimate scale | 6 | Traffic, data, event fan-out |
| High-level architecture | 10 | Modules, APIs, storage, event flow |
| Deep dive | 12 | State, concurrency, performance, security |
| Failure modes/trade-offs | 7 | Recovery, alternatives, costs |
| Summary | 3 | Decision, validation, next steps |

## 7. Capstone Deliverables

- Functional/non-functional requirements và workload assumptions.
- Capacity estimation và high-level diagram.
- Module boundaries, state ownership và API contracts.
- SSE replay/snapshot, event versioning, outbox, idempotency.
- Pagination/search, React Flow optimization, offline decision.
- Authorization matrix, testing strategy, observability/SLO.
- CI/CD, migrations, rollback và ít nhất ba ADRs.
- Năm trade-offs có lý do và điều kiện xem xét lại.

---

# PHỤ LỤC D. BẢNG ÔN TẬP 14 BÀI

| Bài | Chủ đề | Kỹ năng trọng tâm |
|---|---|---|
| 1 | JavaScript Internals | Scope, closures, prototype, memory |
| 2 | Async JavaScript | Event loop, promises, concurrency |
| 3 | Browser Internals | Rendering pipeline, DOM, storage |
| 4 | HTTP & Security | Caching, auth, CORS, XSS/CSRF |
| 5 | CSS Internals | Cascade, layout, stacking, performance |
| 6 | TypeScript | Types, generics, narrowing, contracts |
| 7 | React Internals | Fiber, rendering, hooks, effects |
| 8 | Performance | Web Vitals, profiling, bundle, realtime |
| 9 | API & State | TanStack Query, Zustand, races, caching |
| 10 | Architecture | Boundaries, SOLID, patterns, ADR |
| 11 | Testing | Vitest, RTL, MSW, Playwright, contracts |
| 12 | Advanced Systems | SSE, large data, offline, SSR, microfrontends |
| 13 | Production & DevOps | Docker, CI/CD, migrations, SLO, recovery |
| 14 | System Design | Requirements, scale, trade-offs, leadership |

## Lộ trình thực hành sau lý thuyết

1. Chọn một feature của AI Agent Office và viết requirements/acceptance criteria.
2. Thiết kế public APIs, data ownership, state transitions và event contracts.
3. Implement feature với React/TypeScript + Node.js + PostgreSQL/pg-boss.
4. Viết unit/integration/E2E/contract tests và chaos cases (disconnect, retry, stale events).
5. Profile React Flow, đo event-to-UI latency và thiết lập performance budgets.
6. Deploy staging bằng Docker/CI, thử migration/rollback và backup restore.
7. Viết ADR và postmortem giả lập, thuyết trình trade-offs bằng tiếng Anh.

## Ghi chú về nguồn và độ đầy đủ

- Bài 1–10 giữ nguyên phần nội dung từ bản tổng hợp Markdown đã tạo trước đó (với một số bài 1–7 được biên soạn lại theo đề cương vì không có toàn văn gốc).
- Bài 11–14 được tổng hợp từ nội dung lý thuyết, production cases, code, từ vựng và cấu trúc câu đã trao đổi; **không phải bản chép nguyên văn từng câu**.
- Các ví dụ kiến trúc, ngưỡng, workload, case và cấu hình là **minh họa phục vụ học tập**, không phải báo cáo kiểm thử trên hệ thống thật. Các snippet có thể cần bổ sung imports, schemas, secrets, tests và cấu hình trước khi chạy production.
- Các bài kiểm tra tương tác trong cuộc trò chuyện không được chuyển thành widget chạy trong file Markdown; phần câu hỏi tự kiểm tra được giữ ở cuối từng bài.


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Fan-out explosion
- **Tín hiệu:** Fan-out explosion.
- **Giả thuyết nguyên nhân:** Broadcast to all clients.
- **Cách điều tra:** Delivery metrics; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Targeted subscriptions.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — Conflicting task status
- **Tín hiệu:** Conflicting task status.
- **Giả thuyết nguyên nhân:** Multiple sources of truth.
- **Cách điều tra:** Compare caches; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Single ownership.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Lost update
- **Tín hiệu:** Lost update.
- **Giả thuyết nguyên nhân:** No version checks.
- **Cách điều tra:** Concurrent edit test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Optimistic concurrency.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Missing completion event
- **Tín hiệu:** Missing completion event.
- **Giả thuyết nguyên nhân:** DB commit before publish.
- **Cách điều tra:** Outbox audit; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Transactional outbox.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — API schema break
- **Tín hiệu:** API schema break.
- **Giả thuyết nguyên nhân:** No contract checks.
- **Cách điều tra:** Consumer tests; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Versioned contracts.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Graph rerender storm
- **Tín hiệu:** Graph rerender storm.
- **Giả thuyết nguyên nhân:** Broad subscriptions.
- **Cách điều tra:** React Profiler; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Fine-grained selectors.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Cross-tenant data leak
- **Tín hiệu:** Cross-tenant data leak.
- **Giả thuyết nguyên nhân:** Missing resource authorization.
- **Cách điều tra:** Tenant test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Backend policy checks.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Search at scale slow
- **Tín hiệu:** Search at scale slow.
- **Giả thuyết nguyên nhân:** Client-side full scan.
- **Cách điều tra:** EXPLAIN ANALYZE; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Indexed server search.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — No event recovery
- **Tín hiệu:** No event recovery.
- **Giả thuyết nguyên nhân:** SSE reconnect without resync.
- **Cách điều tra:** Reconnect test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Snapshot/replay.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Architectural erosion
- **Tín hiệu:** Architectural erosion.
- **Giả thuyết nguyên nhân:** No ownership/ADRs.
- **Cách điều tra:** Dependency audit; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Review and ADR process.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 14; viết một minimal reproduction và lưu bước tái hiện.
2. Thu thập logs, metrics hoặc profiler trace phù hợp; ghi giả thuyết và bằng chứng.
3. Đưa ra hai phương án sửa, giải thích vì sao chọn một phương án.
4. Viết regression test và production checklist cho lỗi đã chọn.

## Kiểm tra tự đánh giá
1. Giải thích cơ chế nền tảng bằng sơ đồ hoặc ví dụ.
2. Nêu ba dấu hiệu cho thấy vấn đề là bug logic, không phải vấn đề hạ tầng.
3. Mô tả quy trình tái hiện → quan sát → giả thuyết → thử nghiệm → xác nhận.
4. Trình bày một trade-off bằng tiếng Anh sử dụng “Although ... , ...”.
5. Trình bày root cause bằng tiếng Anh sử dụng “The issue occurred because ...”.

**Lưu ý chất lượng:** Đây là bản mở rộng thực hành của nội dung tổng hợp đã có. Những lab cases là kịch bản hướng dẫn; chưa có đủ 10 bài phân tích dài với code riêng cho từng case, và phần quiz cần tiếp tục phát triển.
