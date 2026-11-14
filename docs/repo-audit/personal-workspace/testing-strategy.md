# Chiến lược kiểm thử

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

> Tài liệu này đọc cấu hình và file test. Không chạy test nào, không có số coverage. Số đếm lấy bằng `git ls-files` và grep ngày 2026-11-14, gồm cả file test chưa commit trong working tree.

## Hiện trạng ngắn

- Một công cụ: **Vitest** (`npm test` = `vitest run`), môi trường `node`. Không có jsdom, Testing Library hay trình duyệt trong test thường **[Code]**.
- **87 file test** (`*.test.ts`, `*.test.tsx`), trong đó **12 file** tên `*.integration.test.ts`. Thêm hai bộ riêng: `tests/e2e/prompts/` (config riêng) và `tests/prompts-acceptance/` **[Code]**.
- Integration test chạy trên DB thật `personal_workspace_test` khi có `DATABASE_URL_TEST`, không có thì skip **[Code]** **[Tài liệu]**.
- Không có CI: repo không có `.github/workflows/` **[Code]**. Test chỉ chạy khi agent hoặc người dùng tự gọi.
- Python (`automation/`, crawler) có test riêng; tài liệu này chỉ nói phần TypeScript **[Code]**.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Unit test | Kiểm một hàm, thay phụ thuộc ngoài bằng giả. |
| Integration test | Kiểm nhiều phần cùng chạy, ở đây là code + PostgreSQL thật. |
| E2E | Kiểm cả luồng từ giao diện tới DB. |
| Mock | Đồ giả thay module thật (`vi.mock`). |
| Fixture | Dữ liệu chuẩn bị sẵn cho test. |
| Flaky | Test lúc qua lúc trượt dù code không đổi. |

## Công cụ và cấu hình

`app/vitest.config.ts` **[Code]**:

| Thiết lập | Giá trị | Vì sao |
|---|---|---|
| `environment` | `node` | Test chạy server-side; component test render bằng `renderToString` (ví dụ `components/api-keys/ai-provider-model-picker.test.tsx`) |
| `setupFiles` | `tests/setup.ts` | Đổi `DATABASE_URL` sang DB test trước mọi import |
| `fileParallelism` | `false` | Các file integration dùng chung một DB (comment trong config) |
| `testTimeout` / `hookTimeout` | 20 s / 30 s | Có test chạy Python, Playwright, transaction |
| `exclude` | `tests/e2e/**` | E2E chạy bằng config riêng |
| alias `server-only` | `tests/server-only.ts` | Cho import module `server-only` trong test |

`tests/e2e/prompts/vitest.config.ts` dùng cùng setup, chỉ `include` thư mục e2e **[Code]**. Chưa có script npm cho bộ này; cách chạy **[Chưa xác minh]** (có thể ghi trong `docs/prompt-crawl/prompt-crawl-acceptance.md`).

## Các lớp test

| Lớp | Ví dụ | Kiểm gì |
|---|---|---|
| Unit thuần | `studio/range.test.ts`, `modules/realtime/sse-stream.test.ts`, `access/can-access.test.ts` | Hàm không I/O: parse Range, khung SSE, quyền |
| Unit có mock | 32 file dùng `vi.mock` (DB, session, `next/cache`, `next/navigation`) | Logic action mà không cần DB |
| Route handler | `app/api/studio/demos/[id]/route.test.ts`, `app/api/resources/.../events/route.test.ts` | Mã HTTP, header, quyền |
| Component (SSR) | 6 file `*.test.tsx` trong `src/` | HTML render ra, không tương tác |
| Integration DB | 12 file `*.integration.test.ts`, ví dụ `studio/isolation.integration.test.ts`, `studio/demo-actions.integration.test.ts` | Ràng buộc, transaction, cô lập user |
| E2E/nghiệm thu | `tests/e2e/prompts/prompts-ui-e2e.test.tsx`, `tests/prompts-acceptance/prompts-acceptance.test.ts` | Luồng kho prompt từ đầu tới cuối |

Tất cả **[Code]**. Không có test click trong trình duyệt thật cho Studio hay Tasks.

## Cơ sở dữ liệu test

Cơ chế **[Code]**:

1. `tests/setup.ts` nạp `.env`, rồi gán `process.env.DATABASE_URL = DATABASE_URL_TEST ?? "postgresql://test:test@127.0.0.1:1/personal_workspace_test"`. Thiếu biến thì URL trỏ cổng 1, kết nối sẽ hỏng chứ không rơi về DB dev.
2. Mỗi file integration tự quyết có chạy không bằng `describe.skipIf(!enabled)`.
3. Cách tính `enabled` không thống nhất:
   - 22 file kiểm tên DB `personal_workspace_test` trong URL.
   - Nhiều file khác (29 file nhắc `DATABASE_URL_TEST`) chỉ kiểm `Boolean(process.env.DATABASE_URL_TEST)`, ví dụ `prompts/jobs/runner.test.ts:54`.
4. Dọn dữ liệu: đa số xóa theo user/id do test tạo. `prompts/jobs/runner.test.ts:132-133` (và `afterEach`) gọi `prisma.crawlBatch.deleteMany()` và `prisma.promptEntry.deleteMany()` **không điều kiện**.

Rủi ro **[Suy luận]**: nếu ai đó đặt `DATABASE_URL_TEST` trỏ nhầm sang DB dev, file chỉ kiểm `Boolean` vẫn chạy và `runner.test.ts` xóa sạch kho prompt và lịch sử crawl. `tests/setup.ts` không chặn việc này vì nó tin giá trị `DATABASE_URL_TEST`.

**[Đề xuất]**: đặt một kiểm tra chung trong `tests/setup.ts`: nếu có `DATABASE_URL_TEST` mà tên DB không phải `personal_workspace_test` thì `throw`. Một chỗ, phủ mọi file.

Schema DB test: phải `prisma migrate deploy` vào DB test trước; chưa thấy script tự làm **[Chưa xác minh]**.

## Mock

- Mock phổ biến: `@/server/db`, `@/server/session`, `next/cache` (`revalidatePath`), `next/navigation` (`redirect`), driver Muse **[Code]**.
- Đánh đổi: mock nhanh và không cần DB, nhưng có thể che lỗi thật. Ví dụ lỗ hổng `apiKeyEnc` ([software-design.md](software-design.md#lỗ-hổng-đã-thấy)) sống sót được vì test action dựng sẵn hàng `studioAiSettings` có `apiKeyEnc`, không đi qua hàm di trú **[Suy luận]**.
- Python không bị mock trong một số test bridge: test cần Python thật, thiếu thì lỗi hoặc skip **[Chưa xác minh]**.

## Khoảng trống

| Khoảng trống | Hậu quả nếu lỗi | Bằng chứng |
|---|---|---|
| Không có CI | Test đỏ vẫn commit được; không ai biết build hỏng | không có `.github/workflows/` |
| Guard tên DB không thống nhất + `deleteMany` không điều kiện | Mất dữ liệu kho prompt nếu cấu hình nhầm | mục trên |
| Chưa có integration test: user chỉ có `ApiProvider` rồi tạo video | Tính năng chính của Studio có thể hỏng âm thầm | `software-design.md` |
| Không có test máy trạng thái video | Chuyển trạng thái sai lọt qua | [domain-model.md](domain-model.md#khoảng-trống-và-đề-xuất) |
| Không có test mọi server action đều có guard | Action mới quên kiểm quyền | [security.md](security.md#phân-quyền) |
| Không có test error boundary/UI lỗi | Người dùng thấy trang lỗi mặc định | `design-system.md` (repo-audit) |
| Worker (`worker/main.ts`) có test xử lý job mới (`worker-job-handling.test.ts`, chưa commit) | Chưa rõ phủ shutdown, requeue | working tree |

## Đề xuất theo rủi ro

| Ưu tiên | Việc | Lý do |
|---|---|---|
| P1 | Kiểm tên DB test ở `tests/setup.ts` | Chặn mất dữ liệu, sửa một file |
| P1 | Integration test cho luồng key mới của Studio | Tái hiện lỗ hổng trước khi sửa |
| P2 | Workflow CI tối thiểu: `typecheck`, `lint`, `test` (không DB), `build` | Stack đã ghi GitHub Actions; hiện chưa có |
| P2 | Bước CI có service Postgres để chạy integration | Sau khi bước trên ổn |
| P3 | Test quét guard cho file `"use server"` | Khi số action tiếp tục tăng |
| P3 | Một E2E trình duyệt cho đăng nhập → tạo video | Khi Studio ổn định giao diện |

## Bài học và câu hỏi tự kiểm tra

Bài học: lớp an toàn của DB test nên nằm ở một chỗ chung, không trông vào từng file nhớ tự kiểm. Một file quên là đủ mất dữ liệu.

1. Vì sao `fileParallelism: false` cần thiết ở đây, và cái giá là gì?
2. Không có `DATABASE_URL_TEST`, integration test làm gì? Unit test có mock DB làm gì?
3. Một test mock dựng sẵn dữ liệu "đúng như mong đợi" có thể che lỗi nào? Lấy ví dụ `apiKeyEnc`.
4. Muốn thêm CI, bạn chạy bước nào trước, bước nào cần Postgres?
