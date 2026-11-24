# AI Office · Đầu vào, đầu ra và thay đổi từng stage

Tài liệu này mô tả pipeline AI Office. Cột **Đầu vào** ghi file hoặc dữ liệu worker chuyển cho stage và nguồn stage cần đối chiếu. Đó là hợp đồng của stage, không phải danh sách file mà một CLI thực tế đã mở. Hiệu quả được ghi theo kết quả test hoặc mục tiêu chưa đo.

## 1. Lập và duyệt plan

| Stage | Đầu vào | Đầu ra | Mình đã sửa gì | Hiệu quả |
|---|---|---|---|---|
| **Requirements** | Request trong DB, mã nguồn trên worktree lập plan | `requirements.md`, `acceptance.md` khi chạy riêng | Với request `small-change` hoặc `hotfix` **không có UI**, đưa yêu cầu và tiêu chí nghiệm thu vào `plan.md` và mô tả task trong lượt Planning. | Bớt một lượt gọi AI trong nhánh này. |
| **Architecture** | Request, worktree, `requirements.md` và `acceptance.md` nếu đã sinh | `architecture.md` khi chạy riêng | Cùng hai workflow trên, đưa phần kiến trúc bị ảnh hưởng vào lượt Planning. | Bớt thêm một lượt gọi AI trong nhánh này. |
| **Planning** | Request, worktree, artifact từ các stage trước nếu có, danh sách workflow | `plan.md`, `tasks.json`. Backend tạo thêm `<task-key>.brief.md` theo cơ chế sẵn có. | Thêm `stageContext`, `verificationScripts`, `browserQa` vào schema task. Planner kiểm tên tài liệu tham chiếu có trong luồng sinh plan. Plan mới lưu ở `projects/<project>/plans/<request-id>/PLAN-<version>/`. | Test xác nhận `small-change` không UI chạy **một lượt Planning thay cho ba lượt**. Tách thư mục giúp hai request có cùng số version giữ artifact riêng. Chưa đo token thực tế. |
| **UI Design** | Request, `requirements.md`, `acceptance.md`, `architecture.md`, `plan.md` và `tasks.json` đã sinh | `ux-spec.md`, `design-spec.md`, `tokens.json`, `component-spec.md` | — | Test kiểm luồng sinh đủ bốn file UI. |
| **Design Validation** | Artifact UI Design và các file lập plan trước đó | `design-validation.md`, kết luận `PASSED` hoặc `CHANGES` | — | — |
| **Approval / Design Approval** | Plan version, digest, task được chọn và design artifact khi workflow yêu cầu | Quyết định duyệt trong DB | — | — |

`UX Research`, `Wireframe` và `Design System` có tên trong cấu hình stage/handoff, nhưng không nằm trong danh sách stage của trình Generate Plan hiện tại. Handoff khai báo lần lượt `ux-spec.md`, `design-spec.md` và cặp `tokens.json` / `component-spec.md` cho các stage này.

[Nguồn lập plan và danh sách file](../app/src/modules/ai-office/planning.ts) · [Schema tasks.json](../app/src/modules/ai-office/validation.ts) · [Tạo brief](../app/src/modules/ai-office/plan-docs.ts) · [Hợp đồng handoff](../app/src/modules/ai-office/handoffs.ts)

## 2. Chạy task

| Stage | Đầu vào | Đầu ra | Mình đã sửa gì | Hiệu quả |
|---|---|---|---|---|
| **Start / Retry** | Workflow, profile CLI/skill, `tasks.json` trong thư mục artifact của plan, thông tin checkpoint khi retry | Cấu hình task được lưu trong snapshot của lần chạy trong DB | Đọc `tasks.json` đã đăng ký và đối chiếu SHA-256. Chỉ kiểm skill của các stage có thể chạy từ vị trí bắt đầu. | Bỏ kiểm skill của stage bị loại khỏi lượt chạy. Chưa thêm quy tắc tự xác định skill đúng hoặc đủ theo loại việc. |
| **Implementation** | Worktree, `<task-key>.brief.md` nếu có, file plan và `SKILL.md` theo cấu hình stage. Có thể nhận báo cáo lỗi từ lần kiểm trước khi quay lại sửa. | Mã nguồn thay đổi trong worktree, `implementation.md`, `changed-files.json`, tùy chọn `commit-message.md` | Dùng tài liệu trong `stageContext.implementation` (bỏ trường `skills`; skill lấy từ profile lọc theo nhãn `appliesTo` phù hợp phạm vi task). Prompt yêu cầu bắt đầu từ brief và file được nêu, mở rộng khi gặp phụ thuộc cụ thể. | Giảm context được yêu cầu đọc **theo đúng phạm vi task (UI / backend)**. Khi thiếu cấu hình riêng, vẫn dùng tài liệu mặc định và skill phù hợp của profile. |
| **Verification** | Worktree đã sửa, brief, lệnh trong `verification` hoặc `appDir` và npm script trong `verificationScripts` | `test-report.json` với số `passed` / `failed`; prompt yêu cầu ghi lệnh, mã thoát và output | Truyền lệnh kiểm đã duyệt trực tiếp vào prompt, kèm thư mục app nếu khai báo. Yêu cầu chạy mỗi lệnh một lần và ghi kết quả. | Test xác nhận lệnh đã duyệt xuất hiện trong prompt. CLI được gán vẫn chạy lệnh. Chưa đo số lượt lệnh hoặc thời gian thực tế. |
| **Security** | Worktree và diff của task, brief, `test-report.json` nếu worker tìm được bản handoff hợp lệ | `security-report.md` | Chạy theo điều kiện `touches_backend: true` trong `small-change` và `bugfix`. Thu hẹp prompt vào diff và phần code liên quan đến quyền truy cập, đầu vào hoặc dữ liệu. Kèm báo cáo Verification có SHA-256 khớp. | Đảm bảo task đụng backend luôn chạy Security kể cả khi có UI. Kèm báo cáo Verification có SHA-256 khớp. |
| **Browser QA** | Worktree và diff, brief, `browserQa.appDir` và `browserQa.routes` nếu có. Khi thiếu cấu hình, rule hướng dẫn tìm app từ manifest và route từ diff. | `browser-report.json`, `browser-qa.md`; ảnh nếu agent tạo. Playwright spec chỉ được ghi khi đường dẫn nằm trong phạm vi file được duyệt. | Bỏ đường dẫn app Personal Workspace cố định trong rule. Dùng thư mục app và route của từng task. | Có thể chỉ định đúng app và màn hình cho từng project. Chưa xác minh bằng lượt Browser QA thật sau bản sửa. |
| **Git** | File sửa và file mới trong worktree, nhánh task, `allowedFiles` khi task dùng `stageContext`, `commit-message.md` nếu có | Commit trên nhánh task và `git-receipt.json` gồm nhánh và SHA | Kiểm file ngoài phạm vi trước khi staging. Nếu phát hiện file ngoài danh sách, bước Git thất bại và trả tên file. | Test xác nhận file ngoài phạm vi bị chặn trước khi stage. Git đã chạy bằng backend từ trước, nên thay đổi này không giảm lượt gọi AI. |
| **Final Review** | Brief, diff, bản ghi duyệt plan trong DB (`ai_office_approvals`, đưa vào prompt như bằng chứng), `test-report.json`, `security-report.md`, `browser-report.json` và `browser-qa.md` nếu có handoff hợp lệ | `final-review.md` với `Verdict: approve` hoặc `Verdict: changes` | Worker đối chiếu SHA-256 rồi đưa đường dẫn báo cáo vào prompt. Khi retry, có thể lấy báo cáo qua chuỗi checkpoint. Gặp lượt Implementation mới thì dừng lấy báo cáo cũ hơn lượt đó. `Verdict: changes` chỉ được một vòng sửa tự động (`MAX_REVIEW_FIX_CYCLES`); lần thứ hai task FAILED chờ người xử lý. Mỗi mục `changes` phải có `File:` (trong phạm vi file được duyệt), `Problem:`, `Fix:` và `Owner: developer|human`; reviewer thấy danh sách file được duyệt. Retry thủ công đưa lời chê còn hiệu lực của lần chạy trước (review `changes` hoặc test fail) vào prompt Implementation. nếu mọi mục là `human` thì task FAILED ngay, không chạy lại Implementation (mục không gắn nhãn tính là developer). | Test xác nhận reviewer nhận được báo cáo Security và Browser QA. Chưa đo số lượt test reviewer tránh chạy lại. |
| **Deployment** | SHA đã duyệt, môi trường đích và cấu hình lệnh deploy của project từ DB | `deployment-report.md` theo lần triển khai; kết quả deploy trong DB | — | — |

Các stage thực thi qua CLI trong mục 2 ghi thêm `handoff.json` trong thư mục `<task-id>/<agent-run-id>/out/`. Worker kiểm file bắt buộc và SHA-256 trước khi chấp nhận bàn giao. Git dùng receipt riêng. Deployment thuộc luồng Release.

[Nguồn Start/Retry](../app/src/modules/ai-office/service.ts) · [Prompt và bàn giao theo stage](../app/src/modules/ai-office/pipeline.ts) · [Rule Browser QA](config/rules/browser-qa.md) · [Kiểm phạm vi ở Git](../app/src/modules/ai-office/git-policy.ts) · [Báo cáo Deployment](../app/src/modules/ai-office/deploy.ts)

## 3. Chọn skill cho từng stage

Cột **Skill hiện có** lấy từ profile mặc định trong repo. Cấu hình lưu trong project có thể ghi đè profile mặc định theo cặp stage và role. Cột **Cách chọn** là đề xuất để xét từng đầu việc, chưa phải quy tắc tự động trong hệ thống.

| Stage | Skill hiện có trong profile mặc định | Cách chọn dựa trên việc stage thực hiện |
|---|---|---|
| **Requirements** | `spec-driven-development` | Dùng khi cần biến request thành yêu cầu, phạm vi và tiêu chí nghiệm thu có thể kiểm. |
| **Architecture** | `api-design-principles`, `supabase-postgres-best-practices`, `archify`, `documentation-and-adrs`, `codebase-design` | Chọn theo đầu ra thực tế: hợp đồng API, thiết kế PostgreSQL, sơ đồ, ADR hoặc ranh giới module. Nếu không có đầu ra tương ứng thì bỏ skill đó. |
| **Planning** | `superpowers:writing-plans` | Dùng khi chia task, xếp phụ thuộc, định phạm vi file và lệnh nghiệm thu. Kiểm bản triển khai của skill trong registry có hỗ trợ CLI được gán. |
| **UI Design** | `ui-ux-pro-max`, `frontend-design`, `shadcn` | Lần lượt chọn khi cần xác định luồng và UX, thiết kế giao diện, hoặc đặc tả component shadcn. |
| **Design Validation** | `web-design-guidelines` | Dùng khi rà thiết kế theo tiêu chí UI và accessibility. |
| **UX Research / Wireframe / Design System** | Profile seed đang tắt. UX Research có `ui-ux-pro-max`; Wireframe có `frontend-design`, `ui-ux-pro-max`, `shadcn`; Design System có `ui-ux-pro-max`, `shadcn`. | Chỉ xét nếu luồng thực sự chạy stage đó. Chọn theo đầu ra được giao: nghiên cứu người dùng, bố cục hoặc tokens/component. |
| **Implementation** | `incremental-implementation`, `vercel-react-best-practices`, `shadcn`, `prisma-client-api`, `test-driven-development` | Chọn theo từng đầu việc: triển khai theo bước nhỏ, code React/Next.js, component shadcn, truy vấn/transaction Prisma hoặc phát triển theo test hành vi. Với việc khác như thiết kế API hay sửa index PostgreSQL, xét skill phù hợp trong registry và đúng trách nhiệm của stage. |
| **Verification** | `code-review-and-quality`, `debugging-and-error-recovery` | Dùng skill review khi kiểm chất lượng. Thêm skill debug nếu công việc gồm chẩn đoán lỗi và tái hiện ca fail. |
| **Security** | `security-and-hardening` | Dùng để rà quyền truy cập, đầu vào, dữ liệu và bí mật trong phần thay đổi. |
| **Browser QA** | `playwright-cli`, `a11y-debugging` | Dùng Playwright khi cần chạy luồng trình duyệt. Chọn thêm skill accessibility nếu có tiêu chí cần kiểm. |
| **Final Review** | `ponytail-review` | Dùng để rà diff, tiêu chí nghiệm thu và bằng chứng từ các stage trước. |
| **Approval / Design Approval** | Người duyệt, không có CLI | Duyệt danh sách skill và lý do chọn cùng với phạm vi task. |
| **Git / Deployment** | Git chạy lệnh backend. Deployment có profile seed `shipping-and-launch`, còn luồng Release hiện thực thi lệnh deploy đã cấu hình. | Các bước backend lấy cấu hình từ workflow hoặc Release. Skill checklist chỉ cần khi có phần việc AI riêng để lập hoặc rà kế hoạch phát hành. |

### Cách worker lấy skill hiện tại

- Khi lập plan, mỗi stage lập plan lấy skill từ profile của stage đó. Planner không còn chọn skill cho các stage thực thi (`stageContext.skills` đã được gỡ bỏ khỏi `tasks.json`).
- Khi chạy task (Start, Retry và Pipeline), danh sách skill cho các stage thực thi lấy từ profile của stage và được lọc tự động theo phạm vi task: bỏ skill nhãn `ui` khi không có `requiresUi`, bỏ skill nhãn `backend` khi không có `touchesBackend`. Skill không nhãn hoặc không có trong registry được giữ lại.
- AI Office kiểm ID trong registry, bản triển khai cho CLI, file/hash và skill phụ thuộc theo fail-closed.

### Đề xuất để chọn đúng và đủ trước khi chạy

1. **Planning** ghi từng đầu việc và file dự kiến cho từng task. Workflow xác định stage nào chạy. Đầu việc xác định skill nào cần dùng.
2. **Khi duyệt plan**, hiển thị bảng `stage → đầu việc → skill → lý do → CLI`. Mỗi đầu việc phải có skill tương ứng, lý do không cần skill chuyên biệt, hoặc cờ cần người duyệt xác nhận. Task vừa sửa UI vừa viết truy vấn Prisma phải xét cả hai phần.
3. **Tại Start**, đối chiếu lại danh sách đã duyệt. Chặn nếu thiếu skill bắt buộc, có skill ngoài phạm vi hoặc CLI không hỗ trợ skill. Cách đối chiếu theo phạm vi này là phần đề xuất, chưa có trong bản sửa hiện tại.

[Profile mặc định](config/agents/profiles.yaml) · [Registry skill](config/skills/registry.yaml) · [Cách kiểm skill và phụ thuộc](../app/src/modules/ai-office/skills.ts)

## 4. Kết quả kiểm chứng

- **Đã xác nhận:** Build, typecheck, lint và ba test hồi quy mới qua. Ba test kiểm lượt Planning rút gọn, việc đưa báo cáo vào prompt stage sau và chặn file ngoài phạm vi ở Git.
- **Chưa xác nhận:** Token và thời gian trước/sau trên lượt chạy thật, mức độ giảm số file được CLI đọc, và việc chọn skill đúng và đủ cho từng task. Danh sách skill hiện do plan hoặc profile cung cấp. Worker kiểm registry và khả năng hỗ trợ CLI.
- **Bộ test toàn app:** Đã dừng sau khi báo lỗi ở nhóm hủy task, tham số Codex, backup và retry tích hợp. Chưa có kết quả toàn suite.
