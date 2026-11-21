# AI Office: lập plan thật bằng AI

Ngày: 2026-11-19. Trạng thái: đã triển khai 2026-11-19 (chưa chạy thật end-to-end). Giai đoạn requirements ghi `acceptance.md`, không phải `acceptance-criteria.md`, cho khớp template và test cũ.

## Vì sao

Hiện nay `runPlanningPipeline` (`app/src/modules/ai-office/planning.ts`) chỉ ghi file mẫu cố định. Mô tả dài đến đâu, plan vẫn chỉ có hai task: "Implement <tiêu đề>" và "Verify <tiêu đề>". Developer chỉ nhận tiêu đề task, nên agent viết code gần như mù. Các thẻ giai đoạn trên trang AI Office (Yêu cầu, Lập kế hoạch, Kiến trúc, 4 thẻ thiết kế) đứng ở "Chờ" vì planning không ghi event `run.*`.

Mục tiêu là đi được trọn luồng: mô tả từ Telegram hoặc web → claude đọc mô tả và code → plan và task chia theo nội dung thật → người dùng duyệt → agent viết code, có plan trong tay. Cách làm giống `delegate-plan`.

## Mục tiêu

- Mỗi giai đoạn planning gọi CLI thật theo `ai-office/config/agents/profiles.yaml`. Cả 3 giai đoạn đầu dùng `claude` opus/high.
- Planning chạy nền trong worker AI Office. Telegram và web trả lời ngay, worker báo kết quả về Telegram khi xong.
- `tasks.json` do AI viết, chia task theo nội dung, có phụ thuộc và vai trò. File được kiểm bằng `parseAndValidateTasksJson` có sẵn.
- Mỗi giai đoạn ghi agent run và event `run.started` / `run.completed` / `run.failed`, để các thẻ sáng đúng trạng thái.
- Prompt developer gửi kèm mô tả yêu cầu, mô tả task và đường dẫn các file plan.
- Telegram hỏi "Cần thiết kế giao diện?" sau `/new` để đặt `requiresUi`.

## Không làm lần này

- Claude hỏi lại người dùng khi mô tả mơ hồ. Lần này nó ghi giả định vào `requirements.md`; người dùng đọc trước khi duyệt.
- Chọn workflow từ Telegram. Telegram giữ workflow mặc định.
- Sandbox hệ điều hành cho planning. Theo quyết định 2026-11-19, agent CLI chạy trên host với env đã lọc secret.

## Không được xảy ra

- Plan thất bại nhưng vẫn rơi về template. Lỗi phải hiện rõ, không có plan giả.
- Planning sửa repo thật hoặc branch chính.
- Một request bị lập plan hai lần song song.
- Bot Telegram treo trong lúc claude chạy.

## Các hướng đã cân nhắc

- **A. Job nền trong worker `ai-office`. Người dùng đã chọn.** Lệnh đưa job vào hàng đợi rồi trả lời ngay; restart web không mất việc; tái dùng runner, timeout và kill process có sẵn. Đổi lại phải thêm một loại job.
- **B. Promise chạy ngầm trong tiến trình web.** Ít code hơn, nhưng restart web là mất plan, không retry được, và web phải giữ process claude chạy vài phút.
- **Một lần gọi ghi cả 4 file, hay mỗi giai đoạn một lần gọi:** chọn mỗi giai đoạn một lần (quyết định của Claude). Mỗi giai đoạn dùng role, rule và skill của nó, và thẻ trên trang có trạng thái thật. Đổi lại chậm hơn, khoảng 3 lần gọi claude.

## Thiết kế

### 1. Đưa job vào hàng đợi

- Thêm `enqueuePlanningJob(boss, { requestId, rewrite })` trong `queue.ts`. Payload là `{ payloadVersion: 1, kind: "planning", requestId, rewrite }`, gửi vào `AI_OFFICE_QUEUE`.
- Đặt `singletonKey: planning-<requestId>` để không bị lập plan hai lần. `retryLimit: 0`: không tự chạy lại CLI. `expireInSeconds` đủ cho mọi giai đoạn (ví dụ 3600).
- Các nơi gọi `runPlanningPipeline` chuyển sang enqueue:
  - Telegram `/approve_draft_plan`, `/rewrite_plan`: trả lời "⏳ Đang lập plan cho …, xong sẽ báo".
  - Web `POST /api/ai-office/requests/[id]/plan`: trả `202` cùng jobId.
  - `intake-form.tsx`: hiện "đang lập plan".
- Kiểm tra trước khi enqueue giữ nguyên: request chưa có plan; hoặc khi rewrite, plan chưa được duyệt. Thêm một kiểm tra: không có agent run planning nào `running` cho request này.
- Bỏ cờ `useRealCli`. Job trong worker luôn dùng runner thật; test truyền runner giả.

### 2. Worker

- `processJob` trong `worker.ts` nhận payload `kind: "planning"` và gọi `runPlanningPipeline(requestId, { runner, artifactsRoot, actorId, signal })`.
- Xong việc: gửi Telegram qua transport worker đang có:
  - Thành công: "✅ Plan vN cho <tiêu đề>", danh sách task và gợi ý `/approve`.
  - Thất bại: "❌ Lập plan lỗi ở giai đoạn X: <lý do>" và gợi ý `/approve_draft_plan <id>` để chạy lại.
- Chat nhận tin: người tạo request (`createdBy` dạng `telegram:<id>`) nếu có trong allowlist; nếu không, gửi tới allowlist như các thông báo khác.

### 3. Mỗi giai đoạn planning

Thứ tự lấy theo workflow của request, như hiện nay: requirements → planning → architecture. Khi `requiresUi` bật, thêm ux-research → wireframe → design-system → design-validation. Với mỗi giai đoạn:

1. Tạo `AiOfficeAgentRun` với `requestId` (cột đã có), stage, cli, role, `status: running`. Ghi event `run.started` gồm `projectId`, `requestId`, `stage`, `cli`, `role`. Mission control đọc event theo project, nên thẻ sẽ sáng mà không phải sửa UI.
2. Viết `prompt.md` gồm:
   - tiêu đề, mô tả, `requiresUi`;
   - đường dẫn file của các giai đoạn trước;
   - danh sách file phải ghi vào `outputDir`;
   - rule của role (lấy như `pipeline.ts` đang làm) và đường dẫn `SKILL.md`;
   - với giai đoạn planning: schema `tasks.json`, kèm danh sách `phase` và `assignedRole` hợp lệ, và lời dặn chia task theo nội dung, mỗi task một mô tả đủ để developer làm.
3. Gọi runner (`createRealStageRunner`) với `cwd` là một worktree tách riêng (detached) tại HEAD của branch mặc định. Claude đọc được code thật; mọi ghi chép vào worktree bị bỏ khi xong. Worktree bị xóa sau job, kể cả khi lỗi. Không chạy `npm ci`.
4. Kiểm tra file bắt buộc có trong `outputDir`, rồi chép vào `planDir` bằng `writeArtifactAtomic`.
5. Ghi `run.completed` và cập nhật agent run (`succeeded`, `endedAt`). Nếu lỗi (thoát khác 0, timeout, thiếu file, `tasks.json` sai schema): ghi `run.failed` và event `plan.failed` kèm lý do, rồi dừng. Không ghi plan nào vào DB.

| Giai đoạn | File bắt buộc |
|---|---|
| requirements | `requirements.md`, `acceptance-criteria.md` |
| planning | `plan.md`, `tasks.json` |
| architecture | `architecture.md` |
| ux-research / wireframe / design-system / design-validation | như template hiện nay: `ux-spec.md`, `design-spec.md`, `tokens.json` + `component-spec.md`, `design-validation.md` |

Sau mọi giai đoạn, phần digest, `submitPlanService` và transaction tạo task giữ nguyên.

### 4. Task mang mô tả, developer đọc plan

- Thêm cột `description` (text, nullable) vào `AiOfficeTask`. Migration chỉ cộng thêm. `createTask` lưu `item.description` từ `tasks.json`.
- Prompt developer trong `pipeline.ts` thêm:
  - mô tả request;
  - mô tả task;
  - "Plan: đọc `<planDir>/requirements.md`, `plan.md`, `architecture.md` trước khi làm";
  - với task phụ thuộc: key và tiêu đề các task trước.

### 5. Telegram `/new` hỏi về UI

Sau khi tạo request, bot gửi nút "🎨 Cần thiết kế giao diện" / "Không cần". Nút dùng callback `do:` có sẵn, gọi lệnh nội bộ `set_ui <id> on|off` để cập nhật `requiresUi` khi request còn `DRAFT`. Không bấm thì giữ false.

### 6. Trạng thái "đang lập plan"

Không thêm trạng thái mới cho request. "Đang lập plan" nghĩa là có agent run planning `running` cho request đó. `/draft_list` và trang intake hiện nhãn này. Reaper hiện có đã thu hồi agent run mất heartbeat; cần kiểm tra nó xử lý được run gắn `requestId` (`taskRunId` null).

## Kiểm thử

- Unit, dùng runner giả ghi file mẫu: đủ file → tạo plan và task có mô tả; thiếu file hoặc `tasks.json` sai → `plan.failed`, không có plan; event `run.*` đủ cho từng giai đoạn; worktree bị xóa cả khi lỗi.
- Telegram: lệnh enqueue và trả lời ngay; worker gửi tin thành công hoặc thất bại; nút UI cập nhật `requiresUi`.
- Prompt developer có mô tả và đường dẫn plan.
- Chạy thật một lần: mô tả "tạo menu demo-tracking" qua Telegram → plan có task cụ thể → các thẻ Yêu cầu, Lập kế hoạch, Kiến trúc sáng "Xong".

## Để người triển khai quyết

- Lời văn cụ thể của prompt từng giai đoạn.
- Timeout mỗi giai đoạn (đề xuất 15 phút) và `expireInSeconds` của job.
- Tên hàm và cách tách file, miễn giữ module `ai-office` như hiện nay.
