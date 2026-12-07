# Browser QA trong AI Office

Stage `browser-qa` cho task có giao diện: agy (skill `playwright-cli` và `a11y-debugging`) mở app, đi qua các luồng task vừa sửa, ghi báo cáo và sinh một file test Playwright chạy lại được. Thiết kế: `docs/plans/ai-office-browser-qa-plan.md`.

## Khi nào chạy

Chỉ khi **cả hai** điều kiện đúng cho task:

- task có UI (`requires_ui`),
- người dùng tích ô "Chạy Browser QA" của task trong PlanViewer (mặc định tắt, chỉ sửa được lúc task ở `WAITING_APPROVAL`).

Workflow `hotfix` không có stage này. Stage nằm ngay trước `git` (sau `verification`, và sau `security` nếu workflow có). Canvas Mission Control hiện nó ở lane Browser QA.

## Kết quả

Trong thư mục output của lần chạy (không vào git):

- `browser-report.json`: `{ "passed": n, "failed": n, "skipped"?: true, "reason"?: "..." }`.
- `browser-qa.md`: các luồng đã thử, lỗi (URL và thông báo chính xác), đường dẫn ảnh chụp.

Trong worktree của task (vào git cùng task, ở bước `git`): `personal-workspace/app/tests/e2e/browser-qa/<task-key>.spec.ts`.

Đậu khi exit code 0, `failed = 0` và (`passed > 0` hoặc `skipped = true` có `reason`). Không đậu thì quay về implementation, dùng chung ngân sách 3 vòng sửa với verification; báo cáo lỗi được đưa vào bug report của lần implementation sau.

## Khi nào ra `skipped`

Worktree của task không có `.env`, không có DB và không có tài khoản, nên app chạy trong worktree thường **không đăng nhập được**. Khi stage không chạy được app hoặc luồng cần đăng nhập, agent ghi `skipped: true` kèm lý do thay vì đoán là đậu. Pipeline ghi sự kiện `browser_qa.skipped` và cho qua. Hiện trang nào cần phiên đăng nhập sẽ ra `skipped`.

## Biến môi trường (không bí mật)

Đi qua bộ lọc môi trường của agent (`process.ts`):

- `BROWSER_QA_BASE_URL`: dùng một bản app đang chạy thay vì tự bật dev server trong worktree. Đặt trong môi trường của worker AI Office (service `personal-workspace-ai-office`).
- `BROWSER_QA_PORT`: cổng dev server của worktree (mặc định 3100).

## Chạy lại spec bằng tay

Từ `personal-workspace/app/`, Node 22, app đang chạy ở `BROWSER_QA_BASE_URL` (mặc định `http://localhost:3100`):

```bash
BROWSER_QA_BASE_URL=http://localhost:3010 npx playwright test browser-qa/<task-key>.spec.ts
```

Cấu hình: `playwright.config.ts` (Chrome có sẵn qua `channel: "chrome"`, không tải trình duyệt, không tự bật web server). Thư mục `test-results/` và `playwright-report/` nằm ngoài git.

## Giới hạn

- Môi trường QA có DB test và tài khoản test sẵn chưa có (để sau).
- Chưa có nút chạy lại riêng Browser QA cho task đã `COMPLETED`.
- Cài `@playwright/test` chỉ cho phần chạy spec; stage dùng `playwright-cli` do agent gọi.
