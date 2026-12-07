# Bài 44 — RAG, Embeddings & Vector Databases

> **Đợt 4 · Bài 44/46 · Bản mở rộng.** Các case là tình huống mô phỏng, không phải incident thực tế.

**Bài toán xuyên suốt:** Xây trợ lý hỏi đáp theo 46 bài Markdown có trích dẫn nguồn.

## 1. Mục tiêu và điều kiện tiên quyết

- Giải thích được RAG, Embeddings & Vector Databases và áp dụng vào xây trợ lý hỏi đáp theo 46 bài markdown có trích dẫn nguồn.
- Phân tích cơ chế, failure mode, ranh giới bảo mật, và trade-off.
- Thiết kế lab, test, metric và giải pháp có rollback.
- Đưa trạng thái lab lên React Flow và logs realtime.

**Tiên quyết:** TypeScript, Node.js, HTTP, SQL, Docker, Git; với Kubernetes cần cluster thử nghiệm; với RAG cần nền tảng vector search.

## 2. Lý thuyết cốt lõi và deep internals

| Khái niệm | Cơ chế cần khảo sát | Điều kiện kiểm chứng |
|---|---|---|
| **Chunking và document structure** | Xác định input/output, boundary, state, failure modes và ownership của chunking và document structure | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Embeddings và similarity search** | Xác định input/output, boundary, state, failure modes và ownership của embeddings và similarity search | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Vector index HNSW/IVFFlat** | Xác định input/output, boundary, state, failure modes và ownership của vector index hnsw/ivfflat | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Hybrid BM25 + semantic retrieval** | Xác định input/output, boundary, state, failure modes và ownership của hybrid bm25 + semantic retrieval | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Reranking** | Xác định input/output, boundary, state, failure modes và ownership của reranking | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Citation grounding và evaluation** | Xác định input/output, boundary, state, failure modes và ownership của citation grounding và evaluation | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |
| **Versioning, freshness và access controls** | Xác định input/output, boundary, state, failure modes và ownership của versioning, freshness và access controls | Thiết kế một phép đo hoặc test chứng minh lựa chọn đúng |

**Phương pháp phân tích:** (1) xác định invariant; (2) lập threat/failure model; (3) mô tả dữ liệu đi qua các ranh giới; (4) thử duplicate, timeout và crash; (5) đo kết quả; (6) ghi ADR với rollback.

## 3. Sơ đồ kiến trúc Mermaid

```mermaid
flowchart LR
    A[Client / Lesson 44] --> B[API Contract]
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

```typescript
type Chunk={id:string;lesson:number;text:string;source:string};
function chunkByHeadings(markdown:string,lesson:number):Chunk[]{
 const parts=markdown.split(/(?=^##? )/m).filter(x=>x.trim());
 return parts.map((text,i)=>({id:`${lesson}-${i}`,lesson,text,source:`lesson-${lesson}.md#section-${i}`}));
}
// Production: split oversized sections safely, preserve code fences,
// embed versioned chunks, enforce authorization before retrieval.
```

**Kiểm chứng:** Index lesson fixtures; test 20 questions with expected citations; measure recall@k and grounded answer rate; test prompt injection in retrieved text.

**Giới hạn:** ví dụ cần tích hợp với dự án thật, các adapter, quyền truy cập và cấu hình môi trường; không coi snippet là production-ready.

## 5. Mười production debugging cases

Mỗi case là một đề bài điều tra giả lập. Phải tạo fixture, log và regression test trước khi coi case đã được giải.

### Case 01: Chunk cắt ngang code block làm mất ngữ cảnh

**Triệu chứng:** Chunk cắt ngang code block làm mất ngữ cảnh.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_01`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 02: Embedding model đổi mà không reindex

**Triệu chứng:** Embedding model đổi mà không reindex.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_02`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 03: Retriever trả bài học tenant khác

**Triệu chứng:** Retriever trả bài học tenant khác.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_03`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 04: Vector similarity cao nhưng đáp án sai

**Triệu chứng:** Vector similarity cao nhưng đáp án sai.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_04`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 05: Không trích nguồn khi trả lời

**Triệu chứng:** Không trích nguồn khi trả lời.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_05`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 06: Duplicate chunks làm lệch ranking

**Triệu chứng:** Duplicate chunks làm lệch ranking.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_06`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 07: RAG index stale sau sửa lesson

**Triệu chứng:** RAG index stale sau sửa lesson.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_07`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 08: Query đa ngôn ngữ làm recall thấp

**Triệu chứng:** Query đa ngôn ngữ làm recall thấp.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_08`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 09: Context stuffing vượt token budget

**Triệu chứng:** Context stuffing vượt token budget.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_09`.
**Evidence:** ghi input, response, runId, correlationId, timestamp và metric trước/sau.
**Root-cause investigation:** kiểm tra trust boundary, concurrency, schema version, permissions, resource limits và sự khác biệt giữa trạng thái dự kiến/thực tế; chưa kết luận nếu thiếu trace.
**Fix:** đề xuất thay đổi nhỏ nhất có thể kiểm chứng, bổ sung validation hoặc isolation tại đúng boundary; thiết kế rollback.
**Regression:** test happy path, failure path và boundary case; kiểm tra không làm hỏng client cũ.
**Trade-off:** phân tích latency, complexity, security, cost, operability.
**Deliverable:** một reproduction, log, test và ADR ngắn.

### Case 10: Prompt injection nằm trong tài liệu được retrieve

**Triệu chứng:** Prompt injection nằm trong tài liệu được retrieve.
**Reproduction:** tạo hai bộ dữ liệu normal/fault trong môi trường local, tách biệt production; tạo test `case_44_10`.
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

- https://github.com/pgvector/pgvector
- https://www.typescriptlang.org/docs/
- https://nodejs.org/api/
- https://www.postgresql.org/docs/

Nguồn là điểm bắt đầu nghiên cứu; chưa xác minh từng luận điểm của bài bằng trích dẫn riêng.

## 13. Capstone tích hợp

Tạo màn hình Learning Studio có Markdown, Monaco editor, React Flow, log SSE, failure injection, quiz và lưu tiến độ. Luồng event phải có runId, nodeId, sequence và kiểm soát event cũ.

## 14. Giới hạn và hướng nâng cấp

Đây là **bản mở rộng Đợt 4**, không phải giáo trình chuyên khảo đã kiểm chứng. 10 case là kịch bản mô phỏng, chưa có reproduction code riêng cho tất cả; phần lý thuyết và quiz cần được cá thể hóa sâu hơn khi nâng cấp.
