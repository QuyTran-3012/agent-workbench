> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 10. FRONTEND ARCHITECTURE & DESIGN PATTERNS

## Lý thuyết trọng tâm
**Frontend Architecture** tổ chức module boundaries, dependencies, data flow, component responsibilities và quy tắc thay đổi.

**Layer-based** dễ khởi đầu nhưng phân tán một feature qua nhiều folders. **Feature-based** gom code theo nghiệp vụ (`agents`, `tasks`, `workflows`, `executions`). **Modular monolith** giữ deploy chung nhưng ranh giới module rõ; microfrontends chỉ có lợi khi cần độc lập triển khai và chấp nhận integration cost.

**SOLID:**
- **S** Single Responsibility: một lý do chính để thay đổi.
- **O** Open/Closed: mở rộng mà hạn chế sửa core logic.
- **L** Liskov Substitution: implementation thay thế giữ đúng contract.
- **I** Interface Segregation: interface vừa đủ.
- **D** Dependency Inversion: business rules phụ thuộc abstractions, không phụ thuộc implementations.

**Clean Architecture:** domain policies không phụ thuộc trực tiếp React/HTTP; application use cases gọi interfaces; infrastructure adapters hiện thực interfaces; presentation render và xử lý UI.

**Dependency Injection:** inject `TaskRepository` qua constructor hoặc Context thay vì tạo HTTP implementation trực tiếp. **Component Composition** tái sử dụng UI bằng children/compound components. **Design Patterns:** Adapter, Strategy, Factory, Observer, Repository, Facade, State Machine, Command. Không dùng pattern chỉ vì tên hay.

**State Machine:** định nghĩa states/transitions hợp lệ, ví dụ `pending → assigned → running → completed|failed`. Backend phải enforce business invariants.

**ADR (Architecture Decision Record):** context → decision → alternatives → consequences; lưu lý do chọn kiến trúc.

## Ví dụ cấu trúc feature-based
```text
src/
├── app/{providers,router,layouts}
├── features/
│   ├── agents/{api,components,hooks,model,index.ts}
│   ├── tasks/
│   ├── workflows/
│   └── executions/
├── entities/{agent,task,execution}
├── shared/{api,ui,lib,config}
└── main.tsx
```
Không nhất thiết có `entities` nếu chưa cần shared domain models.

## 8 Production Cases
| # | Case | Root cause | Debug / giải pháp | Trade-off |
|---|---|---|---|---|
| 1 | God Component 2.000 dòng | Trộn UI/API/domain | Tách feature hooks, components, services | Tách quá nhỏ khó theo dõi |
| 2 | Circular dependencies | Module import nội bộ lẫn nhau | Dependency graph, public APIs, abstractions | Thêm indirection |
| 3 | Business logic trong JSX | Không có domain boundary | Pure functions/use cases | Không cần class cho logic nhỏ |
| 4 | `shared/` phình to | Abstract quá sớm | Giữ code trong feature trước | Chấp nhận ít duplication |
| 5 | Backend đổi field làm vỡ UI | DTO lộ tới components | Adapter DTO → domain | Mapping maintenance |
| 6 | Microfrontend quá sớm | Overengineering | Modular monolith trước | Deploy không độc lập |
| 7 | Zustand và Query cache bất đồng | Trùng source of truth | Quy định ownership/reconciliation | Cần derived views |
| 8 | Kiến trúc mỗi người một kiểu | Thiếu conventions | ADR, ESLint boundaries, code review | Rules quá cứng cản đổi mới |

### Case chuyên sâu — Dependency inversion
```ts
interface TaskRepository {
  findById(id: string): Promise<Task | null>;
  assign(taskId: string, agentId: string): Promise<Task>;
}
class AssignTask {
  constructor(private repository: TaskRepository) {}
  async execute(taskId: string, agentId: string) {
    const task = await this.repository.findById(taskId);
    if (!task) throw new Error("Task not found");
    return this.repository.assign(taskId, agentId);
  }
}
```
Production cần backend authorization, optimistic locking/idempotency khi nhiều workers và runtime validation.

### Case chuyên sâu — Workflow state machine
```ts
type Status = "pending" | "assigned" | "running" | "completed" | "failed";
const allowed: Record<Status, Status[]> = {
  pending: ["assigned"], assigned: ["running"],
  running: ["completed", "failed"], completed: [], failed: []
};
const canTransition = (from: Status, to: Status) => allowed[from].includes(to);
```
Frontend có thể kiểm tra để cải thiện UX; backend là nơi thực thi có thẩm quyền.

## Từ vựng kỹ thuật và từ liên quan (IPA Mỹ)

| English | IPA (US, gần đúng) | Nghĩa tiếng Việt |
|---|---|---|
| **Architecture** | /ˈɑːr.kə.tek.tʃɚ/ | Kiến trúc |
| **Dependency** | /dɪˈpen.dən.si/ | Sự phụ thuộc |
| **Abstraction** | /æbˈstræk.ʃən/ | Trừu tượng hóa |
| **Composition** | /ˌkɑːm.pəˈzɪʃ.ən/ | Kết hợp thành phần |
| **Coupling** | /ˈkʌp.lɪŋ/ | Mức độ liên kết |
| **Cohesion** | /koʊˈhiː.ʒən/ | Tính gắn kết |
| **Interface** | /ˈɪn.tɚ.feɪs/ | Hợp đồng/giao diện |
| **Repository** | /rɪˈpɑː.zə.tɔːr.i/ | Kho truy cập dữ liệu |
| **Strategy** | /ˈstræt.ə.dʒi/ | Chiến lược |
| **Maintainability** | /meɪnˌteɪ.nəˈbɪl.ə.ti/ | Khả năng bảo trì |
| **Scalability** | /ˌskeɪ.ləˈbɪl.ə.ti/ | Khả năng mở rộng |
| **Trade-off** | /ˈtreɪd.ɔːf/ | Đánh đổi |

## Cấu trúc câu tiếng Anh theo chủ đề

**Ví dụ:** “If we reduce coupling, the system will be easier to maintain.”

**Dịch:** Nếu giảm coupling, hệ thống sẽ dễ bảo trì hơn.

**Ngữ pháp:** First Conditional. **Cấu trúc:** `If + Present Simple, Subject + will + base verb`.

---
# PHỤ LỤC A. CẤU TRÚC CÂU TIẾNG ANH DÀNH CHO FRONTEND DEVELOPER

| Cấu trúc | Công thức | Ví dụ | Dịch |
|---|---|---|---|
| Present Simple | S + V(s/es) + O | React updates the UI. | React cập nhật UI. |
| Present Continuous | S + am/is/are + V-ing | The worker is processing a job. | Worker đang xử lý job. |
| Past Simple | S + V2/ed | The request failed yesterday. | Request đã lỗi hôm qua. |
| Present Perfect | S + have/has + V3 | We have fixed the race condition. | Chúng tôi đã sửa race condition. |
| Future Simple | S + will + V | The client will retry the request. | Client sẽ thử lại request. |
| Passive Voice | S + be + V3 | The cache is invalidated. | Cache được invalidate. |
| Modal verbs | S + should/must/can + V | We should validate responses. | Chúng ta nên validate responses. |
| Modal Passive | S + must/should + be + V3 | Tokens must be protected. | Token phải được bảo vệ. |
| First Conditional | If + present, S + will + V | If the API fails, we will retry. | Nếu API lỗi, chúng ta sẽ thử lại. |
| Second Conditional | If + past, S + would + V | If we used virtualization, the page would render fewer nodes. | Nếu dùng virtualization, trang sẽ render ít nodes hơn. |
| Comparative | S + be + more + adj + than | This approach is more scalable than the old one. | Cách này dễ mở rộng hơn cách cũ. |
| Cause & Effect | Because + clause, clause | Because the key changed, the component remounted. | Vì key đổi, component bị remount. |
| Purpose | To + V, clause | To reduce latency, we cache responses. | Để giảm độ trễ, chúng ta cache responses. |
| Contrast | Although + clause, clause | Although the API is fast, rendering is slow. | Dù API nhanh, rendering vẫn chậm. |
| Relative clause | Noun + that/which + verb | The hook that fetches data needs cleanup. | Hook lấy dữ liệu cần cleanup. |
| Recommendation | It is better to + V | It is better to profile before optimizing. | Nên profile trước khi tối ưu. |
| Obligation | S + need(s) to + V | The backend needs to enforce transitions. | Backend cần thực thi quy tắc chuyển trạng thái. |
| Possibility | S + may/might + V | The request may arrive out of order. | Request có thể đến sai thứ tự. |

## Mẫu câu dùng khi debug production

1. **Describe the symptom:** “The dashboard becomes unresponsive when more than 100 events arrive per second.” — Dashboard không phản hồi khi nhận hơn 100 events/giây.
2. **State the hypothesis:** “This might be caused by unnecessary re-renders.” — Điều này có thể do re-render không cần thiết.
3. **Explain the root cause:** “The component subscribes to the entire store instead of selecting a single field.” — Component subscribe toàn store thay vì một field.
4. **Propose the fix:** “We should preserve references for unchanged nodes.” — Nên giữ references cho nodes không đổi.
5. **Explain trade-offs:** “Batching reduces rendering cost, but it may delay visual updates.” — Batching giảm chi phí render nhưng có thể trì hoãn UI.
6. **Verify:** “We measured the render duration before and after the change.” — Chúng tôi đo thời gian render trước và sau thay đổi.

## Phân biệt những từ thường nhầm
- **Concurrency** /kənˈkɝː.ən.si/: nhiều công việc có tiến độ chồng lấp; **parallelism**: chạy thực sự đồng thời.
- **Authentication**: xác thực danh tính; **authorization**: kiểm tra quyền.
- **Render**: React tính UI; **commit**: áp dụng thay đổi cần thiết; **paint**: browser vẽ.
- **Stale**: không còn được coi là fresh; **invalidated**: bị đánh dấu cần cập nhật.
- **Coupling**: mức độ phụ thuộc giữa modules; **cohesion**: mức độ thống nhất trách nhiệm trong module.
- **Type assertion**: khẳng định với compiler; **runtime validation**: kiểm tra dữ liệu thật khi chạy.

---
# PHỤ LỤC B. QUY TRÌNH PHÂN TÍCH SỰ CỐ PRODUCTION

1. **Symptoms:** Thu thập triệu chứng, phạm vi ảnh hưởng, thời điểm, thiết bị/browser, tần suất.
2. **Metrics:** Đo latency, errors, INP/LCP/CLS, render duration, network requests, heap usage.
3. **Reproduction:** Tạo trường hợp tối thiểu có thể tái hiện, xác định điều kiện trigger.
4. **Hypothesis:** Đề xuất nguyên nhân có thể kiểm chứng; tránh đoán chỉ từ triệu chứng.
5. **Root Cause:** Xác nhận bằng profiling, logs, traces, code paths và data.
6. **Fix:** Ưu tiên sửa nguồn gốc; viết regression test; cân nhắc tác động phụ.
7. **Trade-offs:** Đánh giá độ phức tạp, memory, CPU, network, consistency và UX.
8. **Verification:** So sánh trước/sau trong cùng điều kiện; theo dõi metrics sau deploy.

## Tool mapping
| Vấn đề | Công cụ |
|---|---|
| Re-render quá nhiều | React DevTools Profiler |
| Main thread bị block | Chrome DevTools Performance |
| Memory leak | Heap Snapshot / Allocation Timeline |
| Request race/CORS/HTTP errors | Network tab, server logs |
| Bundle size | Vite/Rollup bundle analyzer |
| Type mismatch | TypeScript compiler + runtime schema validator |
| Circular imports | dependency-cruiser / lint boundaries |
| Realtime mất events | SSE logs, event IDs, server snapshot |
| Accessibility | axe, keyboard test, screen reader |
| Regression | Unit/integration/E2E tests |

---
# PHỤ LỤC C. BẢNG TIẾN ĐỘ HỌC

| Bài | Nội dung | Tiến độ |
|---|---|---|
| 1 | JavaScript Deep Fundamentals | Đã học lý thuyết |
| 2 | Async JavaScript | Đã học lý thuyết |
| 3 | Browser Internals | Đã học, bỏ qua quiz |
| 4 | HTTP & Web Security | Đã đạt quiz 9/10 |
| 5 | CSS Deep Internals | Đã học, bỏ qua quiz |
| 6 | TypeScript Deep Fundamentals | Đã học, bỏ qua quiz |
| 7 | React Deep Internals | Đã học, chưa thi |
| 8 | Frontend Performance Engineering | Đã học, chưa thi |
| 9 | API Integration & State Management | Đã đạt quiz 8/10 (kỹ thuật 4/5, tiếng Anh 4/5) |
| 10 | Frontend Architecture & Design Patterns | Đã học, chưa thi |

**Chủ đề tiếp theo:** Testing & Quality Engineering — Unit, Integration, E2E, Contract Testing, Accessibility, production debugging.

---
*Tài liệu tổng hợp phục vụ học tập và làm việc. Các đoạn code minh họa cần được hoàn thiện (validation, error handling, security, tests) trước khi dùng trực tiếp trong production.*


---

<a id="bài-11"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Feature coupling
- **Tín hiệu:** Feature coupling.
- **Giả thuyết nguyên nhân:** Cross-feature internal imports.
- **Cách điều tra:** Dependency graph; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Public module APIs.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — God component
- **Tín hiệu:** God component.
- **Giả thuyết nguyên nhân:** UI và business logic trộn.
- **Cách điều tra:** Component review; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Extract use cases.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Circular imports
- **Tín hiệu:** Circular imports.
- **Giả thuyết nguyên nhân:** Layer violations.
- **Cách điều tra:** Import lint; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Dependency direction.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Premature microfrontend
- **Tín hiệu:** Premature microfrontend.
- **Giả thuyết nguyên nhân:** Overengineering.
- **Cách điều tra:** Deployment cost review; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Modular monolith first.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Duplicated domain rules
- **Tín hiệu:** Duplicated domain rules.
- **Giả thuyết nguyên nhân:** Logic ở nhiều screens.
- **Cách điều tra:** Search duplicated code; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Domain service.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Shared UI becomes bottleneck
- **Tín hiệu:** Shared UI becomes bottleneck.
- **Giả thuyết nguyên nhân:** Too many feature flags.
- **Cách điều tra:** Ownership review; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Stable primitives.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Breaking shared contracts
- **Tín hiệu:** Breaking shared contracts.
- **Giả thuyết nguyên nhân:** Unversioned change.
- **Cách điều tra:** Consumer tests; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Contract governance.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Untestable side effects
- **Tín hiệu:** Untestable side effects.
- **Giả thuyết nguyên nhân:** Tight coupling to API.
- **Cách điều tra:** Unit test friction; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Ports/adapters.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Routing state lost
- **Tín hiệu:** Routing state lost.
- **Giả thuyết nguyên nhân:** Filters not in URL.
- **Cách điều tra:** Reload test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** URL state.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Config drift
- **Tín hiệu:** Config drift.
- **Giả thuyết nguyên nhân:** Environment scattered.
- **Cách điều tra:** Audit config; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Centralized typed config.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 10; viết một minimal reproduction và lưu bước tái hiện.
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
