# Bài 46 — Staff Engineer Leadership & Architecture Governance

> **Đợt 4 · Bài 46/46 · Bản mở rộng.** Các case là tình huống mô phỏng, không phải incident thực tế.

**Bài toán xuyên suốt:** Quản trị kiến trúc và tiêu chuẩn kỹ thuật cho nền tảng 46 bài và AI Office.

## 1. Mục tiêu và điều kiện tiên quyết

- Giải thích được Staff Engineer Leadership & Architecture Governance và áp dụng vào quản trị kiến trúc và tiêu chuẩn kỹ thuật cho nền tảng 46 bài và ai office.
- Phân tích cơ chế, failure mode, ranh giới bảo mật, và trade-off.
- Thiết kế lab, test, metric và giải pháp có rollback.
- Đưa trạng thái lab lên React Flow và logs realtime.

**Tiên quyết:** TypeScript, Node.js, HTTP, SQL, Docker, Git; với Kubernetes cần cluster thử nghiệm; với RAG cần nền tảng vector search.

## 2. Lý thuyết cốt lõi và deep internals

| Khái niệm | Cơ chế cần khảo sát | Điều kiện kiểm chứng |
|---|---|---|
| **Architecture governance** | Xác định input/output, boundary, state, failure modes và ownership của architecture governance | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **RFC/ADR lifecycle** | Xác định input/output, boundary, state, failure modes và ownership của rfc/adr lifecycle | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Technical strategy và roadmaps** | Xác định input/output, boundary, state, failure modes và ownership của technical strategy và roadmaps | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Quality gates và fitness functions** | Xác định input/output, boundary, state, failure modes và ownership của quality gates và fitness functions | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Risk register và ownership** | Xác định input/output, boundary, state, failure modes và ownership của risk register và ownership | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Incident reviews và blameless culture** | Xác định input/output, boundary, state, failure modes và ownership của incident reviews và blameless culture | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Mentorship và cross-team alignment** | Xác định input/output, boundary, state, failure modes và ownership của mentorship và cross-team alignment | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |

**Phương pháp phân tích:** (1) xác định invariant; (2) lập threat/failure model; (3) mô tả dữ liệu đi qua các ranh giới; (4) thử duplicate, timeout và crash; (5) đo kết quả; (6) ghi ADR với rollback.

## 3. Sơ đồ kiến trúc Mermaid

```mermaid
flowchart LR
    A[Client / Lesson 46] --> B[API Contract]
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

```markdown
# ADR-046: Standardize Execution Event Contract
Status: Proposed
Owner: Platform Architecture
Context: Web, worker and agents use incompatible job states.
Options: (A) shared versioned schema; (B) per-client translation.
Decision: Pilot A with compatibility tests and dual-publish migration.
Risks: Historical event shape, old clients, rollout coordination.
Measures: 0 cross-client divergence; p95 delivery < 2s (proposed).
Rollback: Keep v1 event stream until consumers migrate.
Review date: after 30 days of measured operation.
```

**Kiểm chứng:** Hold architecture review with product, security and operations; write RFC, migration stages, owner, measurable acceptance and rollback decision.

**Giới hạn:** ví dụ cần tích hợp với dự án thật, các adapter, quyền truy cập và cấu hình môi trường; không coi snippet là production-ready.

## 5. Mười production debugging cases

Mỗi case là một đề bài điều tra giả lập. Phải tạo fixture, log và regression test trước khi coi case đã được giải.

### Case 01: Các team dùng job status khác nhau

**Triệu chứng:** Các team dùng job status khác nhau.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_01`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 02: ADR được chấp thuận nhưng không ai triển khai

**Triệu chứng:** ADR được chấp thuận nhưng không ai triển khai.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_02`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 03: Không có owner cho kiến trúc bảo mật

**Triệu chứng:** Không có owner cho kiến trúc bảo mật.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_03`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 04: Chỉ số thành công không gắn user outcomes

**Triệu chứng:** Chỉ số thành công không gắn user outcomes.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_04`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 05: Breaking change API không có migration plan

**Triệu chứng:** Breaking change API không có migration plan.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_05`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 06: Kiến trúc bị khóa vào một provider

**Triệu chứng:** Kiến trúc bị khóa vào một provider.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_06`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 07: Không có ngân sách technical debt

**Triệu chứng:** Không có ngân sách technical debt.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_07`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 08: Incident review đổ lỗi cá nhân

**Triệu chứng:** Incident review đổ lỗi cá nhân.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_08`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 09: SLO không có error budget policy

**Triệu chứng:** SLO không có error budget policy.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_09`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 10: Không có sunset plan cho legacy flow

**Triệu chứng:** Không có sunset plan cho legacy flow.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_46_10`.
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

- https://adr.github.io/
- https://www.typescriptlang.org/docs/
- https://nodejs.org/api/
- https://www.postgresql.org/docs/

Nguồn là điểm bắt đầu nghiên cứu; chưa xác minh từng luận điểm của bài bằng trích dẫn riêng.

## 13. Capstone tích hợp

Tạo màn hình Learning Studio có Markdown, Monaco editor, React Flow, log SSE, failure injection, quiz và lưu tiến độ. Luồng event phải có runId, nodeId, sequence và kiểm soát event cũ.

## 14. Giới hạn và hướng nâng cấp

Đây là **bản mở rộng Đợt 4**, không phải giáo trình chuyên khảo đã kiểm chứng. 10 case là kịch bản mô phỏng, chưa có reproduction code riêng cho tất cả; phần lý thuyết và quiz cần được cá thể hóa sâu hơn khi nâng cấp.
