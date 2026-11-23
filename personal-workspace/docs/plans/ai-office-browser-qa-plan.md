# Plan: stage Browser QA thật trong pipeline AI Office

Trạng thái: **xong phần code và cấu hình 2026-11-23** (chưa chạy thử một task thật, xem Phần 3), giao agy (`gemini-3.8-flash-high`) qua `.delegate/tasks/2026-11-23-ai-office-browser-qa/`.

Nối tiếp `ai-office-canvas-workflow-lanes-plan.md` (đã xong phần vỏ: lane Browser QA trên canvas, ô "Chạy Browser QA" theo task, cột `browser_qa_requested`, điều kiện `when.browser_qa_requested`). Plan này làm phần ruột: stage `browser-qa` chạy thật.

## Mục tiêu

Task có UI và người dùng đã tích "Chạy Browser QA" thì sau verification (và security, nếu workflow có) pipeline chạy thêm một stage do agy làm: mở app bằng `playwright-cli`, đi qua các luồng task vừa sửa, ghi báo cáo, và sinh ra một file test e2e Playwright chạy lại được. Báo cáo lỗi thì quay về implementation như verification đang làm.

## Đã chốt

- **Stage `browser-qa`**, role `browser-qa-engineer`, CLI `agy`, model `gemini-3.8-flash-high`. Skill: `playwright-cli` (điều khiển trình duyệt, sinh test) và `a11y-debugging` (kiểm accessibility trên trang đang chạy). Hai skill này có sẵn trong `personal-workspace/.claude/skills/`; thêm vào `registry.yaml` với sha256.
- **Vị trí trong workflow:** ngay trước `git`, sau `verification` (và sau `security` nếu workflow có). Điều kiện `when: { requires_ui: true, browser_qa_requested: true }`, `on_failure: goto implementation, max_fix_cycles: 3`. Áp cho `full-sdlc`, `frontend-feature`, `backend-feature`, `bugfix`, `small-change`. `hotfix` không có.
- **Kết quả của stage** (artifact trong thư mục output của lần chạy):
  - `browser-report.json`: `{ "passed": n, "failed": n, "skipped"?: true, "reason"?: "..." }`.
  - `browser-qa.md`: tóm tắt các luồng đã thử, lỗi, đường dẫn ảnh chụp (ảnh nằm ngoài git).
  - Test e2e do agent ghi vào worktree: `personal-workspace/app/tests/e2e/browser-qa/<task-key>.spec.ts`. Stage `git` commit nó cùng task.
- **Đậu/rớt:** exit code 0, `failed === 0`, và (`passed > 0` hoặc `skipped === true` có `reason`). Không đậu thì dùng đúng vòng sửa của verification (tính chung ngân sách `MAX_FIX_CYCLES`), file `browser-report.json` đưa vào "bug report" cho lần implementation sau.
- **Báo thẳng khi không test được:** worktree không có `.env`, không có DB, không có tài khoản, nên app trong worktree có thể không đăng nhập được. Khi đó agent ghi `skipped: true` kèm lý do; pipeline ghi sự kiện `browser_qa.skipped` và cho qua, không giả vờ là đã đậu. Muốn test thật cần một bản app đang chạy: biến `BROWSER_QA_BASE_URL` (và `BROWSER_QA_PORT` cho cổng dev server của worktree) đi qua danh sách biến môi trường được phép của agent (`process.ts`); đây là biến không bí mật.
- **Không tự cài gì trên máy trong pipeline:** Chrome dùng `channel: "chrome"` có sẵn; `@playwright/test` cài vào app một lần (O1), không phải agent cài.
- Không đổi schema DB, không đổi canvas (lane Browser QA, nhãn `browser-qa` đã có).

## Giao việc

| ID | Việc | Ai | File chính |
|---|---|---|---|
| T1 | Code: thêm stage vào pipeline (danh sách stage, trạng thái, artifact bắt buộc, đọc `browser-report.json`, vòng sửa, sự kiện skipped, biến môi trường) + test | agy | `adapters/types.ts`, `pipeline.ts`, `verification.ts`, `handoffs.ts`, `workflows.ts`, `process.ts` và test |
| T2 | Cấu hình: 5 workflow YAML, profile + role, 2 skill trong `registry.yaml` (sha256), hướng dẫn stage cho agent | agy | `ai-office/config/**`, chỗ dựng prompt của stage |
| O1 | Cài `@playwright/test` (ghim 1.64.1), `playwright.config.ts`, `.gitignore`, runbook `docs/ai-office/browser-qa.md`; gate đầy đủ; seed lại profile; chạy thử một task thật nếu app chạy được trong worktree | Claude | `package.json`, `playwright.config.ts`, docs |

T1 xong trước T2 (T2 cần tên artifact và stage). Cả hai chạy tuần tự trên một worktree slot.

## Phần 1: code (T1)

- [x] `adapters/types.ts`: thêm `"browser-qa"` vào `EXECUTION_STAGES` (sau `security`, trước `git`).
- [x] `pipeline.ts`: `STAGE_STATE["browser-qa"] = "VERIFYING"`, `DEFAULT_ROLE["browser-qa"] = "browser-qa-engineer"`; sau stage `browser-qa`, đọc `browser-report.json` và quyết định như verification (đậu thì tiếp, rớt thì `loopOrFail`); `bugReportFor` đọc `browser-report.json` khi stage vừa chạy là `browser-qa`; ghi `test.failed` cho cả browser-qa; ghi `browser_qa.skipped` khi báo cáo `skipped`.
- [x] `verification.ts`: schema và hàm đọc `browser-report.json`, hàm `browserQaPassed`.
- [x] `handoffs.ts`: `REQUIRED_ARTIFACTS["browser-qa"] = ["browser-report.json", "browser-qa.md"]`.
- [x] `workflows.ts`: thêm `browser-qa` vào `KNOWN_STAGE_IDS`.
- [x] `process.ts`: cho `BROWSER_QA_BASE_URL` và `BROWSER_QA_PORT` đi qua bộ lọc môi trường.
- [x] Test: đọc báo cáo (đậu, rớt, skipped có/không lý do, file hỏng), pipeline (rớt thì quay về implementation, đậu thì sang git, skipped thì sang git), artifact bắt buộc, biến môi trường.

## Phần 2: cấu hình (T2)

- [x] 5 workflow YAML thêm stage `browser-qa` (vị trí và điều kiện như trên).
- [x] `profiles.yaml`: profile `browser-qa` / `browser-qa-engineer`.
- [x] `registry.yaml`: `playwright-cli` và `a11y-debugging`, đủ 3 implementation, đường dẫn từ gốc repo (`personal-workspace/.claude/skills/<id>/SKILL.md`), sha256 của file với LF.
- [x] Hướng dẫn của stage: các bước (đọc brief và plan, mở app, đi các luồng đã đổi, sinh spec e2e, ghi 2 artifact), quy tắc (không đăng nhập bằng thông tin thật, không sửa file nguồn ngoài file spec, ghi `skipped` thay vì đoán khi không chạy được app).
- [x] Test: tải toàn bộ workflow và profile thật không lỗi; registry hợp lệ (sha256 khớp).

## Phần 3: hoàn thiện (O1)

- [x] `npm i -D @playwright/test@1.64.1`; `playwright.config.ts` (thư mục `tests/e2e`, `channel: "chrome"`, `baseURL` từ `BROWSER_QA_BASE_URL`, không tự bật web server); `.gitignore` cho `test-results/` và `playwright-report/`.
- [x] `docs/ai-office/browser-qa.md`: cách hoạt động, biến môi trường, khi nào ra `skipped`, cách chạy lại spec bằng tay.
- [x] `npm run lint`, `npm test`, `npm run build`, Graphify.
- [x] Seed lại profile/role: đã gọi `POST /api/ai-office/roles/seed` (không `force`, chỉ thêm profile `browser-qa`).
- [ ] Khởi động lại worker AI Office để nạp code mới: `systemctl --user restart personal-workspace-ai-office` (người dùng chạy).
- [ ] Chạy thử: tạo task có UI, tích "Chạy Browser QA", Start; ghi kết quả (đậu / skipped / lỗi) vào bảng theo dõi. Chưa làm: cần một lần lập plan bằng Claude (tốn quota) và chạy agy thật.

## Để sau

- Môi trường QA có DB test và tài khoản test sẵn, để stage đăng nhập và test được trang cần phiên (hiện sẽ ra `skipped`).
- Nút chạy lại riêng Browser QA cho task đã `COMPLETED`.
- Chạy `debug-optimize-lcp` / `chrome-devtools-cli` trong stage (cần `chrome-devtools` CLI).

## Theo dõi

| Phần | Ngày xong | Ghi chú |
|---|---|---|
| 1. Code (T1) | 2026-11-23 | 96 test đạt |
| 2. Cấu hình (T2) | 2026-11-23 | sha256 2 skill đã kiểm |
| 3. Hoàn thiện (O1) | 2026-11-23 | gate đạt (lint, 2558 test, build); chưa chạy thử task thật, chưa restart worker |
