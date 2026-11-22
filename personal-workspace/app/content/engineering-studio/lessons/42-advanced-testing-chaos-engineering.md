# Bài 42 — Advanced Testing, Load Testing & Chaos Engineering

> **Đợt 4 · Bài 42/46 · Bản mở rộng.** Các case là tình huống mô phỏng, không phải incident thực tế.

**Bài toán xuyên suốt:** Kiểm thử API, queue, SSE và sandbox trước khi production.

## 1. Mục tiêu và điều kiện tiên quyết

- Giải thích được Advanced Testing, Load Testing & Chaos Engineering và áp dụng vào kiểm thử api, queue, sse và sandbox trước khi production.
- Phân tích cơ chế, failure mode, ranh giới bảo mật, và trade-off.
- Thiết kế lab, test, metric và giải pháp có rollback.
- Đưa trạng thái lab lên React Flow và logs realtime.

**Tiên quyết:** TypeScript, Node.js, HTTP, SQL, Docker, Git; với Kubernetes cần cluster thử nghiệm; với RAG cần nền tảng vector search.

## 2. Lý thuyết cốt lõi và deep internals

| Khái niệm | Cơ chế cần khảo sát | Điều kiện kiểm chứng |
|---|---|---|
| **Test pyramid và contract tests** | Xác định input/output, boundary, state, failure modes và ownership của test pyramid và contract tests | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Property-based testing** | Xác định input/output, boundary, state, failure modes và ownership của property-based testing | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Load profiles và k6** | Xác định input/output, boundary, state, failure modes và ownership của load profiles và k6 | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **p95/p99 và coordinated omission** | Xác định input/output, boundary, state, failure modes và ownership của p95/p99 và coordinated omission | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Fault injection** | Xác định input/output, boundary, state, failure modes và ownership của fault injection | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Chaos experiments và blast radius** | Xác định input/output, boundary, state, failure modes và ownership của chaos experiments và blast radius | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Recovery verification và SLO** | Xác định input/output, boundary, state, failure modes và ownership của recovery verification và slo | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |

**Phương pháp phân tích:** (1) xác định invariant; (2) lập threat/failure model; (3) mô tả dữ liệu đi qua các ranh giới; (4) thử duplicate, timeout và crash; (5) đo kết quả; (6) ghi ADR với rollback.

## 3. Sơ đồ kiến trúc Mermaid

```mermaid
flowchart LR
    A[Client / Lesson 42] --> B[API Contract]
    B --> C[Auth & Validation]
    C --> D[Domain / Execution]
    D --> E[(Durable State)]
    D --> F[Observability]
    E --> G[SSE / Events]
    G --> A
    F --> H[Logs + Metrics + Traces]
```

Sơ đồ mô tả kiến trúc lab tích hợp; không khẳng định tất cả thành phần là bắt buộc cho mọi ví dụ.

## 4. Code minh họa

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';
export const options={stages:[{duration:'30s',target:10},{duration:'1m',target:50},{duration:'30s',target:0}],thresholds:{http_req_failed:['rate<0.01'],http_req_duration:['p(95)<500']}};
export default function(){
  const r=http.get('http://localhost:3000/health');
  check(r,{'healthy':res=>res.status===200});
  sleep(1);
}
// Only run against an environment you own; thresholds are examples, not an SLO.
```

**Kiểm chứng:** Run baseline and fault test against local stack; capture p95, error rate, queue depth and recovery time; stop if safety thresholds exceeded.

**Giới hạn:** ví dụ cần tích hợp với dự án thật, các adapter, quyền truy cập và cấu hình môi trường; không coi snippet là production-ready.

## 5. Mười production debugging cases

Mỗi case là một đề bài điều tra giả lập. Phải tạo fixture, log và regression test trước khi coi case đã được giải.

### Case 01: Unit tests mock hết logic nên bỏ sót lỗi thật

**Triệu chứng:** Unit tests mock hết logic nên bỏ sót lỗi thật.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_01`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 02: Load test không có think time

**Triệu chứng:** Load test không có think time.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_02`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 03: Chỉ đo average latency bỏ qua p99

**Triệu chứng:** Chỉ đo average latency bỏ qua p99.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_03`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 04: Test SSE không kiểm tra reconnect

**Triệu chứng:** Test SSE không kiểm tra reconnect.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_04`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 05: Chaos test chạy nhầm production

**Triệu chứng:** Chaos test chạy nhầm production.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_05`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 06: Worker retry tạo duplicate side effects

**Triệu chứng:** Worker retry tạo duplicate side effects.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_06`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 07: Contract test không chạy với client cũ

**Triệu chứng:** Contract test không chạy với client cũ.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_07`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 08: Test flakiness do shared DB state

**Triệu chứng:** Test flakiness do shared DB state.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_08`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 09: Không đo recovery time sau failure

**Triệu chứng:** Không đo recovery time sau failure.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_09`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 10: Benchmark chạy trên laptop rồi coi như capacity production

**Triệu chứng:** Benchmark chạy trên laptop rồi coi như capacity production.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_42_10`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

## 6. Patterns, anti-patterns và trade-offs

| Cách làm | Khi phù hợp | Cảnh báo |
|---|---|---|
| Versioned contracts | API hoặc event có nhiều consumer | Phải giữ compatibility trong migration |
| Least privilege | Tool, user, service account | Phải quản lý quyền và audit |
| Idempotent operations | Retry hoặc duplicate delivery | Cần unique key và transaction |
| Observability-first | Lỗi khó tái hiện | Tránh log secrets và label cardinality cao |

**Anti-patterns:** hardcode secrets, bỏ qua failure path, dùng timeout vô hạn, tin mọi output của AI, đánh dấu pass khi chưa chạy test.

## 7. Hands-on labs

1. **Baseline:** chạy ví dụ trong môi trường riêng, ghi phiên bản, input và output.
2. **Failure injection:** tái hiện case 01 và case 02; lưu bằng chứng trước khi sửa.
3. **Regression:** tạo test đỏ → sửa → test xanh; kiểm tra ảnh hưởng phụ.
4. **React Flow:** dựng các node API → Validation → Execution → Persistence → SSE → UI, hiển thị viền sáng node running, failed, retry.
5. **Review:** viết ADR với 2 phương án, security review, performance budget và rollback.

**Definition of Done:** có README chạy lab, evidence, log có runId, test tự động và kết quả review.

## 8. Technical English — 20 từ US IPA

| Word | US IPA | Nghĩa | Example |
|---|---|---|
| architecture | /ˈɑːr.kə.tek.tʃɚ/ | kiến trúc | We reviewed architecture during the incident. |
| latency | /ˈleɪ.tən.si/ | độ trễ | We reviewed latency during the incident. |
| throughput | /ˈθruː.pʊt/ | thông lượng | We reviewed throughput during the incident. |
| bottleneck | /ˈbɑː.təl.nek/ | điểm nghẽn | We reviewed bottleneck during the incident. |
| reliability | /rɪˌlaɪ.əˈbɪl.ə.ti/ | độ tin cậy | We reviewed reliability during the incident. |
| failure | /ˈfeɪ.ljɚ/ | sự cố | We reviewed failure during the incident. |
| deployment | /dɪˈplɔɪ.mənt/ | triển khai | We reviewed deployment during the incident. |
| monitoring | /ˈmɑː.nə.tɚ.ɪŋ/ | giám sát | We reviewed monitoring during the incident. |
| performance | /pɚˈfɔːr.məns/ | hiệu năng | We reviewed performance during the incident. |
| consistency | /kənˈsɪs.tən.si/ | nhất quán | We reviewed consistency during the incident. |
| transaction | /trænˈzæk.ʃən/ | giao dịch | We reviewed transaction during the incident. |
| concurrency | /kənˈkɝː.ən.si/ | đồng thời | We reviewed concurrency during the incident. |
| validation | /ˌvæl.əˈdeɪ.ʃən/ | xác thực hợp lệ | We reviewed validation during the incident. |
| dependency | /dɪˈpen.dən.si/ | phụ thuộc | We reviewed dependency during the incident. |
| scalability | /ˌskeɪ.ləˈbɪl.ə.ti/ | khả năng mở rộng | We reviewed scalability during the incident. |
| debugging | /diːˈbʌɡ.ɪŋ/ | gỡ lỗi | We reviewed debugging during the incident. |
| profiling | /ˈproʊ.faɪ.lɪŋ/ | đo hiệu năng | We reviewed profiling during the incident. |
| regression | /rɪˈɡreʃ.ən/ | lỗi tái phát | We reviewed regression during the incident. |
| rollback | /ˈroʊl.bæk/ | quay lui | We reviewed rollback during the incident. |
| resilience | /rɪˈzɪl.jəns/ | khả năng phục hồi | We reviewed resilience during the incident. |

## 9. English grammar

- **Cause:** The request failed because the service rejected the token.
- **Conditional:** If the worker times out, the scheduler will retry safely.
- **Contrast:** Although this design is faster, it increases operational complexity.
- **Passive:** The event was persisted before publication.
- **Recommendation:** We should verify the migration with contract tests.

**Exercise:** viết 5 câu giải thích một case theo symptom → cause → fix → verification → prevention.

## 10. Quiz — 10 câu và đáp án

1. Trước khi fix lỗi nên làm gì? A. Reproduce và đo B. Tăng timeout vô hạn C. Đổi framework D. Xóa log
2. Cách giảm side effect do retry? A. Idempotency key B. Đổi CSS C. Bỏ database D. Dùng nhiều tab
3. Khi thay API contract nên ưu tiên? A. Compatibility tests B. Xóa client cũ C. Đổi logo D. Tăng CPU
4. Khi chạy code không tin cậy nên? A. Sandbox và giới hạn quyền B. Chạy root C. Mount host secrets D. Tắt audit
5. ADR nên lưu gì? A. Context, options, consequences B. Chỉ tên framework C. Chỉ ngày D. Chỉ author
6. “Latency” nghĩa là? A. Độ trễ B. Thông lượng C. Phân quyền D. Khả năng phục hồi
7. Từ viết đúng? A. reliability B. reliabilty C. realibility D. relibility
8. Từ viết đúng? A. concurrency B. concurency C. concurreny D. concerrency
9. “The task failed ___ the token expired.” A. because B. despite of C. although of D. unless of
10. Câu thể hiện trade-off? A. Although isolation adds overhead, it reduces risk. B. Isolation good. C. Always do everything. D. Never test.

### Answer key

| Câu | Đáp án | Giải thích |
|---|---|---|
| 1 | A | Reproduction + evidence trước khi kết luận nguyên nhân. |
| 2 | A | Idempotency hạn chế side effect trùng. |
| 3 | A | Compatibility tests bảo vệ consumer cũ. |
| 4 | A | Sandbox cô lập code và giới hạn tài nguyên/quyền. |
| 5 | A | ADR giải thích quyết định và hệ quả. |
| 6 | A | Latency là độ trễ. |
| 7 | A | reliability viết đúng. |
| 8 | A | concurrency viết đúng. |
| 9 | A | because nối nguyên nhân. |
| 10 | A | Although biểu đạt đánh đổi. |

**Điều kiện đạt:** ≥8/10 và ≥4/5 câu kỹ thuật.

## 11. Production readiness checklist

- [ ] Contract và authorization đã được kiểm tra.
- [ ] Không có secrets trong source/log.
- [ ] Có test failure/retry/timeout và migration.
- [ ] Có metric, trace, alert, runbook.
- [ ] Có giới hạn tài nguyên và rollback.
- [ ] Có người chịu trách nhiệm và phê duyệt thay đổi.

## 12. Further reading

- https://grafana.com/docs/k6/latest/
- https://www.typescriptlang.org/docs/
- https://nodejs.org/api/
- https://www.postgresql.org/docs/

Nguồn là điểm bắt đầu nghiên cứu; chưa xác minh từng luận điểm của bài bằng trích dẫn riêng.

## 13. Capstone tích hợp

Tạo màn hình Learning Studio có Markdown, Monaco editor, React Flow, log SSE, failure injection, quiz và lưu tiến độ. Luồng event phải có runId, nodeId, sequence và kiểm soát event cũ.

## 14. Giới hạn và hướng nâng cấp

Đây là **bản mở rộng Đợt 4**, không phải giáo trình chuyên khảo đã kiểm chứng. 10 case là kịch bản mô phỏng, chưa có reproduction code riêng cho tất cả; phần lý thuyết và quiz cần được cá thể hóa sâu hơn khi nâng cấp.
