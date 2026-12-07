# AI Office: chọn skill theo phạm vi task (UI / backend)

Ngày: 2026-11-24. Trạng thái: người dùng đã duyệt cách A (2026-11-24).

## Vì sao

- Profile `implementation` có 5 skill trộn cả frontend lẫn backend (`vercel-react-best-practices`, `shadcn`, `prisma-client-api`, `incremental-implementation`, `test-driven-development`), nên task nào cũng phải đọc đủ 5 skill và tốn token.
- Planner tự gõ tên skill vào `stageContext.skills` nhưng prompt không có danh sách ID. Gõ sai tên thì `tasks.json` vẫn qua bước kiểm, tới lúc start task mới bị BLOCKED, khi plan đã được duyệt.
- Lỗ hổng có từ trước: `small-change` và `bugfix` chỉ chạy Security khi `requires_ui: false`. Task sửa cả form lẫn API (`requiresUi: true`) bị bỏ qua Security.

## Mục tiêu

- Skill lấy từ cấu hình cố định (profile + nhãn trong registry), không để planner chọn tên skill.
- Mỗi task chỉ nhận skill hợp với phạm vi của nó: chỉ UI, chỉ backend, hoặc cả hai.
- Task có đụng backend luôn chạy Security, kể cả khi task có UI.
- Khi thiếu thông tin, chọn hướng an toàn: thừa skill hoặc thừa bước kiểm, không bỏ sót.

## Ngoài phạm vi

- Không đổi cách chọn skill của các stage lập plan (requirements, architecture, planning, ui-design...): vẫn theo profile.
- Không thêm cột DB, không có migration.
- Không chỉnh nhãn riêng cho từng stage (nhãn là chung cho cả hệ thống).
- Không đụng `stageContext.documents` (vẫn giữ, đã được kiểm khi lập plan).

## Không được xảy ra

- Task có đụng backend mà bỏ qua Security.
- Task chạy với skill không có trong registry mà không báo (bước kiểm skill trước khi chạy vẫn giữ, fail-closed).
- Task cũ (plan đã duyệt trước bản này) đổi hành vi: phải chạy như hiện nay.

## Cách đã cân nhắc

- **A. Gắn nhãn `appliesTo` trong registry (đã chọn).** Không cần migration, gắn nhãn một lần là áp dụng cho mọi stage, ít chỗ có thể sai.
- B. Thêm cột `uiSkills`, `backendSkills` vào profile. Chỉnh riêng từng stage được, nhưng cần migration cho DB dev và DB test, phải đổi snapshot profile, seed và màn Roles; nhiều chỗ dễ lệch hơn.
- C. Tách skill theo workflow. Loại, vì không xử lý được task làm cả frontend lẫn backend (`small-change`, `bugfix` dùng cho cả hai).

## Thiết kế

1. **Nhãn skill.** `registry.yaml` thêm trường tùy chọn `appliesTo: ui | backend` cho từng skill (schema registry đang `.strict()`, phải thêm trường vào schema). Skill không có nhãn thì luôn dùng. Gắn nhãn bước đầu: `ui` cho `vercel-react-best-practices`, `shadcn`, `frontend-design`, `ui-ux-pro-max`, `web-design-guidelines`, `playwright-cli`, `a11y-debugging`; `backend` cho `prisma-client-api`, `supabase-postgres-best-practices`, `api-design-principles`. Người thực hiện kiểm lại danh sách theo registry thật.
2. **Cờ `touchesBackend`.** Thêm vào `TaskPlanItemSchema` (boolean, tùy chọn) và vào hướng dẫn `tasks.json` trong prompt planning, cạnh `requiresUi`. Đọc từ `tasks.json` lúc chạy (qua `loadTaskExecution`), không lưu cột DB.
3. **Giá trị mặc định an toàn.** `touchesBackend` thiếu thì:
   - task cũ (không có `tasks.json` item): `touchesBackend = !requiresUi`, giữ đúng hành vi hiện nay;
   - task mới có `tasks.json` mà thiếu cờ: `touchesBackend = true` (vẫn chạy Security, vẫn nhận skill backend).
   Người thực hiện quyết định cách phân biệt hai trường hợp này và ghi lại trong code.
4. **Lọc skill lúc chạy.** Ở các stage thực thi, danh sách skill = `profile.skills` bỏ đi skill nhãn `ui` khi task không có `requiresUi`, và skill nhãn `backend` khi task không có `touchesBackend`. Dùng một hàm chung cho cả `pipeline.ts` (chạy stage) và `service.ts` (kiểm skill trước khi start), để hai chỗ không lệch nhau.
5. **Bỏ `stageContext.skills`.** Xóa khỏi schema và prompt. Plan cũ có trường này vẫn đọc được (key lạ bị bỏ qua), chỉ là không dùng nữa.
6. **Điều kiện Security.** `WorkflowWhenSchema` thêm `touches_backend`; `small-change.yaml` và `bugfix.yaml` đổi Security từ `requires_ui: false` sang `touches_backend: true`. Context truyền vào `resolveWorkflowStages` (ở `service.ts` và `pipeline.ts`) thêm `touchesBackend`.
7. **Hiển thị.** Plan viewer hiện một nhãn phạm vi cho mỗi task: "UI", "Backend" hoặc "UI + Backend". Màn Settings → Roles hiện badge nhãn cạnh skill có `appliesTo`.
8. **Tài liệu.** Cập nhật `personal-workspace/ai-office/ai-office-stage-input-output.md`.

## Kiểm chứng

Bảng thử 4 trường hợp: chỉ UI / chỉ backend / cả hai / task cũ không có cờ. Mỗi trường hợp kiểm (a) danh sách skill trong prompt của stage `implementation`, (b) Security có chạy hay không với workflow `small-change`. Thêm test: registry từ chối giá trị `appliesTo` lạ.

## Để người thực hiện quyết định

- Tên và vị trí hàm lọc skill chung.
- Cách lấy nhãn trong lúc chạy (đọc registry file hay bảng `ai_office_skill_registry`; nếu dùng bảng mà cần thêm cột thì dừng lại báo, vì thiết kế này không có migration).
- Cách hiển thị nhãn trong plan viewer (cần truyền `touchesBackend` từ `tasks.json` xuống page).
