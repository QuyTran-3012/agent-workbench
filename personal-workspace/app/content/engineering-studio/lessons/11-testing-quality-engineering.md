> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 11. TESTING & QUALITY ENGINEERING

## 1. Lý thuyết cốt lõi

**Testing pyramid/trophy:** Unit tests kiểm tra logic cô lập; integration tests kiểm tra các thành phần phối hợp; component tests kiểm tra UI và hành vi; E2E tests kiểm tra user journey trên browser thật; contract tests xác minh sự tương thích consumer/provider. Không có một tỷ lệ test cố định cho mọi ứng dụng: phân bổ dựa trên rủi ro, tốc độ và độ tin cậy.

**Behavior-based testing:** Kiểm tra những gì người dùng nhìn thấy và thực hiện thay vì state/implementation details. React Testing Library ưu tiên `getByRole`, `getByLabelText`, `userEvent`. Vitest phù hợp unit/integration; MSW mô phỏng network boundary; Playwright phù hợp E2E. **Mock** thay thế dependency; **stub** cung cấp response cố định; **fixture** chuẩn bị dữ liệu và môi trường; **assertion** xác nhận kết quả.

**Async testing:** Tránh `waitForTimeout` cố định. Dùng `findByRole`, `waitFor`, Playwright auto-retrying assertions; quản lý test isolation, fake timers và network determinism. Với TanStack Query, kiểm tra loading/error/success, retries và invalidation. Với Zustand, kiểm tra selector subscriptions và reset store giữa tests.

**Contract testing:** OpenAPI/JSON Schema kiểm tra shape; Pact có thể dùng consumer-driven contracts. TypeScript types không kiểm tra JSON tại runtime; Zod có thể validate network boundary nhưng tự nó không phải full contract testing.

**Accessibility testing:** semantic HTML, accessible name, focus management, keyboard navigation, automated axe checks và kiểm thử thủ công với screen reader. Không có axe violations không đồng nghĩa đạt toàn bộ WCAG.

**Realtime testing:** kiểm tra duplicate events, out-of-order versions, reconnect, replay/snapshot resync, cleanup subscriptions và high-frequency event floods. **Performance regression:** bundle size, Core Web Vitals, event-to-UI latency, render cost, memory và CI budgets. **TDD:** Red → Green → Refactor; hữu ích với business rules, state machines và parsers.

## 2. Code thực hành

```ts
import { describe, expect, it } from 'vitest';

type Job = { status: 'running' | 'completed'; version: number };
type Event = Job;

function reconcile(current: Job, event: Event): Job {
  return event.version > current.version ? event : current;
}

describe('realtime reconciliation', () => {
  it('ignores stale event', () => {
    expect(reconcile({ status: 'completed', version: 5 },
      { status: 'running', version: 3 }))
      .toEqual({ status: 'completed', version: 5 });
  });
});
```

```ts
import { test, expect } from '@playwright/test';
test('task creation', async ({ page }) => {
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'New task' }).click();
  await page.getByLabel('Title').fill('Review workflow');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Review workflow')).toBeVisible();
});
```

## 3. 15 Production Cases

| # | Sự cố | Nguyên nhân | Giải pháp |
|---|---|---|---|
| 1 | Unit pass nhưng API thật lỗi | Mock khác contract | Contract tests |
| 2 | Test lúc pass lúc fail | Timing/race | Auto-retry assertion, isolation |
| 3 | E2E pass local, fail CI | Environment mismatch | Reproducible test env |
| 4 | Modal không dùng keyboard được | Thiếu a11y | Focus/keyboard tests |
| 5 | Job completion bị đếm hai lần | Duplicate events | Dedup/idempotency |
| 6 | Completed quay về running | Out-of-order events | Server version |
| 7 | Memory leak khi đổi trang | Subscription không cleanup | Unmount test |
| 8 | HTTP 500 làm crash UI | Không có error states | Integration failure tests |
| 9 | UI ẩn nút nhưng API vẫn cho xóa | Authorization ở UI | Backend auth tests |
| 10 | React Flow lag khi nhiều updates | Render storm | Profiling/load tests |
| 11 | Search hiện kết quả cũ | Request race | Abort/query-key tests |
| 12 | Optimistic update không rollback | Thiếu failure path | Mutation failure tests |
| 13 | Dialog mất focus | Focus management sai | Keyboard + axe |
| 14 | Snapshot tests thay đổi liên tục | Test implementation details | Behavior assertions |
| 15 | Suite quá chậm | E2E cho mọi logic | Risk-based test distribution |

**Case chuyên sâu — SSE recovery:** Ngắt SSE giữa các versions 2–4, reconnect, yêu cầu snapshot hoặc replay, rồi assert UI phản ánh version mới nhất. Đừng chỉ assert event được nhận: phải assert kết quả nghiệp vụ cuối cùng.

**Case chuyên sâu — Flaky CI:** Nếu test dùng `waitForTimeout(2000)`, thay bằng assertion chờ điều kiện thật, chuẩn hóa seed data, isolate fixtures và điều tra nguồn race; retry chỉ là biện pháp hỗ trợ chẩn đoán.

## 4. Từ vựng liên quan lý thuyết (IPA Mỹ)

| Từ | IPA Mỹ | Nghĩa / ngữ cảnh |
|---|---|---|
| Assertion | /əˈsɝː.ʃən/ | Phép khẳng định kết quả |
| Coverage | /ˈkʌv.ɚ.ɪdʒ/ | Độ bao phủ |
| Regression | /rɪˈɡreʃ.ən/ | Lỗi tái xuất hiện |
| Integration | /ˌɪn.təˈɡreɪ.ʃən/ | Tích hợp |
| Mock | /mɑːk/ | Đối tượng mô phỏng |
| Stub | /stʌb/ | Phản hồi thay thế định sẵn |
| Fixture | /ˈfɪks.tʃɚ/ | Dữ liệu/thiết lập kiểm thử |
| Flaky | /ˈfleɪ.ki/ | Không ổn định |
| Deterministic | /dɪˌtɝː.məˈnɪs.tɪk/ | Có kết quả xác định |
| Isolation | /ˌaɪ.səˈleɪ.ʃən/ | Cô lập |
| Contract | /ˈkɑːn.trækt/ | Hợp đồng API |
| Verification | /ˌver.ə.fəˈkeɪ.ʃən/ | Xác minh |
| Validation | /ˌvæl.əˈdeɪ.ʃən/ | Kiểm tra hợp lệ |
| Accessibility | /əkˌses.əˈbɪl.ə.ti/ | Khả năng tiếp cận |
| Maintainability | /meɪnˌteɪ.nəˈbɪl.ə.ti/ | Khả năng bảo trì |

## 5. Cấu trúc câu tiếng Anh

- **Present Simple:** `Unit tests verify individual functions.` — S + V(s/es) + O.
- **Passive Voice:** `The response is validated before rendering.` — S + be + V3.
- **Present Perfect:** `We have fixed the flaky test.` — S + have/has + V3.
- **First Conditional:** `If the request fails, an error will be displayed.` — If + present, will + V.
- **Comparative:** `Integration tests are generally slower than unit tests.` — comparative + than.
- **Cause:** `The test fails intermittently because the component updates asynchronously.`

## 6. Tự kiểm tra

1. Unit/integration/E2E/contract khác nhau ở ranh giới nào?
2. Tại sao `getByRole` hữu ích hơn selector theo class?
3. Vì sao runtime Zod validation không thay thế provider contract verification?
4. Cách test out-of-order SSE và duplicate events?
5. Làm sao giảm flaky tests mà không tăng timeout vô hạn?

---

<a id="bài-12"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Flaky E2E
- **Tín hiệu:** Flaky E2E.
- **Giả thuyết nguyên nhân:** Sleep-based waits.
- **Cách điều tra:** Trace viewer; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Wait on observable state.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — False positive mock
- **Tín hiệu:** False positive mock.
- **Giả thuyết nguyên nhân:** Mock không giống backend.
- **Cách điều tra:** Contract compare; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Contract tests.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Coverage cao nhưng lỗi nhiều
- **Tín hiệu:** Coverage cao nhưng lỗi nhiều.
- **Giả thuyết nguyên nhân:** Weak assertions.
- **Cách điều tra:** Mutation test; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Risk-based tests.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Timer tests treo
- **Tín hiệu:** Timer tests treo.
- **Giả thuyết nguyên nhân:** Fake timer không restore.
- **Cách điều tra:** Test logs; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Cleanup timers.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Test pollution
- **Tín hiệu:** Test pollution.
- **Giả thuyết nguyên nhân:** Shared mutable fixtures.
- **Cách điều tra:** Run isolated; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Fresh fixtures.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Accessibility regression
- **Tín hiệu:** Accessibility regression.
- **Giả thuyết nguyên nhân:** No keyboard tests.
- **Cách điều tra:** axe/keyboard audit; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** A11y checks.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Visual diff noise
- **Tín hiệu:** Visual diff noise.
- **Giả thuyết nguyên nhân:** Unstable animations.
- **Cách điều tra:** Screenshot diff; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Disable animations in tests.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — Network race test
- **Tín hiệu:** Network race test.
- **Giả thuyết nguyên nhân:** Uncontrolled responses.
- **Cách điều tra:** Intercept and delay; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Deterministic scenarios.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — Mock auth bỏ sót permissions
- **Tín hiệu:** Mock auth bỏ sót permissions.
- **Giả thuyết nguyên nhân:** Only happy path.
- **Cách điều tra:** Role matrix; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Negative authorization tests.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — CI flakiness
- **Tín hiệu:** CI flakiness.
- **Giả thuyết nguyên nhân:** Parallel resource contention.
- **Cách điều tra:** CI artifacts; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Isolate and retry investigation.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 11; viết một minimal reproduction và lưu bước tái hiện.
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
