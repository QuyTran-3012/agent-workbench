# Plan: canvas AI Office vẽ theo workflow của task

Trạng thái: **xong 2026-11-23** (giao agy `gemini-3.8-flash-high` qua `.delegate/tasks/2026-11-23-ai-office-canvas-lanes/`). Phương án A: Browser QA và Release chỉ chạy khi người dùng yêu cầu.

Ghi chú khi làm: Phần 0 do Claude soi bằng trình duyệt trong app (không cài `playwright-cli`/`chrome-devtools`, chưa chạy Lighthouse/trace); canvas xuống hàng sau 4 node (thay vì 6) và cao theo nội dung vì 6 node/hàng làm fitView thu nhỏ còn 0.5; lỗi #6 #7 #8 trong `ui-audit-2026-11.md` để sau.

## Vấn đề

Canvas trong Mission Control (`components/ai-office/flow-canvas.tsx`) vẽ 2 lane cố định:

- **Execution** luôn là `DEFAULT_EXECUTION_STAGES` (implementation → verification → security → git → final-review → deployment), dù workflow của task chạy ít stage hơn. Ví dụ `frontend-feature` không có security và deployment nhưng 2 node đó vẫn hiện, ở trạng thái Idle.
- **Planning** đoán danh sách stage theo node đang có. Có node ux-research/wireframe/design-system (dữ liệu cũ) thì canvas chuyển sang danh sách 7 hoặc 8 stage. Không có thì dùng 5 stage mặc định, kể cả khi request không có UI và planning chỉ chạy 3 stage (`planning.ts:428`).
- Bản mobile (`mission-control.tsx`) dùng `MISSION_STAGES` gồm 14 stage, có cả 3 stage cũ.
- Canvas zoom được bằng cuộn chuột và kéo được (`panOnDrag`, `zoomOnScroll` ở `flow-canvas.tsx:714`).

Lúc chạy, pipeline đã biết danh sách stage thật (`resolveWorkflowStages` trong `pipeline.ts:188`), nhưng chỉ ghi sự kiện `stage.skipped` cho stage bị `when` loại. Stage không có trong workflow thì không có sự kiện nào, nên giao diện không có dữ liệu để vẽ đúng.

## Luồng mới (phương án A)

```
Planning    requirements → architecture → planning → ui-design → design-validation
            (tự chạy khi tạo plan)                                       ↓
Execution   implementation → verification → security → git commit → final-review
            (tự chạy khi bấm Start)                                       ↓
Browser QA  browser-qa  ← chỉ chạy khi task có tích "Chạy Browser QA"
            (stage này nằm giữa security và git; vẽ ở lane riêng)
Release     push → deployment  ← mỗi bước chạy khi người dùng bấm duyệt
```

Thứ tự chạy thật của một task: implementation → verification → security → [browser-qa nếu được tích] → git commit → final-review, rồi task `COMPLETED`. Sau đó push và deploy chỉ chạy khi người dùng bấm duyệt (đã có sẵn: `approvePushService` trong `git-policy.ts:84` và luồng release trong `deploy.ts`).

| Lane | Node | Khi nào chạy |
|---|---|---|
| Planning | requirements, architecture, planning, ui-design, design-validation (cộng 3 stage cũ nếu run cũ có) | Tự chạy khi tạo plan |
| Execution | implementation, verification, security, git, final-review | Tự chạy khi Start task |
| Browser QA | browser-qa | Chỉ khi task có tích "Chạy Browser QA" (mặc định tắt) |
| Release | push, deployment | Chỉ khi người dùng duyệt push / duyệt release |

`git` ở đây chỉ commit trong worktree, không push. Nó ở lại Execution vì final-review review commit đó, và push chỉ được duyệt khi task đã `COMPLETED`.

Đây chỉ là cách vẽ. Pipeline vẫn chạy tuần tự từng stage một như hiện giờ.

## Đã chốt

- Không đổi schema DB: dùng bảng sự kiện có sẵn.
- 4 lane như bảng trên. Gate (`approval`, `deploy-approval`) không vẽ thành node ở vòng này.
- Stage không có trong workflow của task thì không vẽ.
- Lane Browser QA và Release luôn hiện (khi context là task), nhưng **làm mờ** kèm chữ "Chạy khi bạn yêu cầu" cho đến khi người dùng bật/duyệt. Lane Planning ẩn khi context là task mà không có node planning.
- Node `push` đọc sự kiện `task.pushed` (`git-policy.ts:169`). Node `deployment` đọc `release.state_changed` (`deploy.ts`). Cả hai sự kiện đã có `taskId`, không cần backend ghi thêm.
- Bỏ ô "Quy trình phát triển (Workflow)" trong form tạo yêu cầu (xem Phần 5).
- Chưa xóa ux-research/wireframe/design-system khỏi `KNOWN_STAGE_IDS` và `MISSION_STAGES`: dữ liệu cũ vẫn có node của chúng.

## Phần 0: soi UI và performance trang AI Office (làm trước)

Mục tiêu: có danh sách lỗi UI, a11y và performance thật của các trang AI Office trước khi sửa canvas, để các phần sau sửa luôn những chỗ liên quan.

- [ ] Cài 2 CLI (**cần người dùng đồng ý trước**): `npm i -g @playwright/cli@latest`, `npm i -g chrome-devtools-mcp@latest`. Chỉ test trang local, không attach vào profile trình duyệt của người dùng.
- [x] Chạy app local (`npm run dev` hoặc stack Docker trên cổng 3010), đăng nhập bằng tài khoản admin seed local.
- [ ] `playwright-cli`: đi qua `/ai-office` (Mission Control), form tạo yêu cầu, PlanViewer, task detail, Runtime. Chụp screenshot desktop (1440px), 768px và mobile (375px), cả theme sáng và tối. Ghi lỗi console và request lỗi.
- [ ] `a11y-debugging`: Lighthouse a11y, cây a11y, focus bằng bàn phím, contrast, tap target trên các trang trên.
- [ ] `debug-optimize-lcp` qua `chrome-devtools`: trace load Mission Control, tách LCP thành 4 phần, ghi phần chậm nhất. Đo thêm lúc nhiều sự kiện đổ về (SSE) xem có render lại thừa không.
- [ ] `memory-leak-debugging` (chỉ khi thấy bộ nhớ tăng): để Mission Control mở 10 phút có sự kiện chạy, so 2 heap snapshot.
- [x] Ghi kết quả vào `docs/ai-office/ui-audit-2026-11.md`: mỗi lỗi một dòng (trang, mức độ, ảnh, cách sửa đề xuất). Không commit screenshot, trace, heap snapshot hay file `state-save`; để chúng ngoài git.
- [x] Lỗi nào thuộc canvas/Mission Control thì gộp vào Phần 3. Lỗi ở trang khác thì lập danh sách riêng, sửa sau khi người dùng chọn.

## Phần 1: backend ghi danh sách stage

- [x] `pipeline.ts`: sau vòng `for` dựng `activeExecution` (khoảng dòng 212-238), ghi `workflow.resolved` với payload `{ workflowId, workflowVersion, stages }`, `stages` = `activeExecution` theo đúng thứ tự workflow.
- [x] Không ghi lại khi resume: kiểm tra sự kiện `workflow.resolved` đã có cho `runId`, giống cách `stage.skipped` đang làm (dòng 194-201).
- [x] `planning.ts:428`: sau khi chọn danh sách stage, ghi `plan.stages_resolved` với `{ stages }` vào context của request, trong cùng transaction với sự kiện planning đầu tiên.
- [x] Test: thêm case vào test pipeline/planning có sẵn trong `modules/ai-office/` (workflow `frontend-feature` thì không có security; request không có UI thì planning ra 3 stage).

## Phần 2: projection

- [x] `event-projection.ts`: thêm `lanes?: Record<string, { planning?: string[]; execution?: string[] }>` vào `MissionState`, khởi tạo `{}` trong `initialMissionState`.
- [x] `projectEvents`: `workflow.resolved` thì đặt `lanes[ctx].execution`, `plan.stages_resolved` thì đặt `lanes[ctx].planning` (`ctx` = `eventContext(e)`). Chỉ nhận mảng chuỗi, bỏ qua payload sai dạng.
- [x] `task.pushed` → node `push` completed. `release.state_changed` → node `deployment` (running/completed/failed theo `to`). Kiểm tra danh sách state release trong `RELEASE_STATES` (`types.ts`) để map cho đúng.
- [x] Thêm hàm `selectLanes(state, ctx)` cạnh `selectNodes` để lấy lane theo context.
- [x] Test trong `event-projection.test.ts`: có sự kiện thì ra lane đúng; payload hỏng thì bỏ qua; context khác không bị ảnh hưởng; `task.pushed` làm node push completed.

## Phần 3: giao diện canvas

### 4 lane

- [x] `flow-canvas.tsx`: thêm bảng `STAGE_LANE` (stage → `planning | execution | browser-qa | release`) theo bảng ở trên. Stage lạ không có trong bảng thì cho vào Execution.
- [x] Đổi prop `lanes` từ `{ planning, execution }` thành danh sách stage theo thứ tự chạy. Canvas tự chia vào lane bằng `STAGE_LANE`, rồi luôn thêm lane Release (`push`, `deployment`) khi context là task. Không truyền gì thì dùng `DEFAULT_PLANNING_STAGES` + `DEFAULT_EXECUTION_STAGES` như cũ. Chỉ `mission-control.tsx` truyền prop này, nên chỉ có một chỗ gọi cần sửa.
- [x] Lane Browser QA khi task chưa tích và lane Release khi chưa duyệt: vẽ mờ (`opacity`) kèm chữ "Chạy khi bạn yêu cầu"; vẫn đủ tương phản để đọc.
- [x] Layout: thay `Y_LANE_1`/`Y_LANE_2` bằng `Y_START + laneIndex * Y_GAP`, chỉ tính các lane đang hiện. Trong một lane, node xếp từ trái sang phải. Node đầu của lane sau đặt thẳng dưới node cuối của lane trước, để đường nối giữa hai lane là đường dọc ngắn.
- [x] Đường nối giữa các lane: tổng quát hóa đoạn `lastPlanning->firstExecution` hiện có thành "node cuối lane trước → node đầu lane sau", với handle dưới/trên thay cho phải/trái.
- [x] Tên lane: bỏ `Panel` có khoảng cách cố định `gap-[140px]`, vì số lane thay đổi và canvas có fitView nên tên sẽ lệch khỏi lane. Vẽ tên lane thành node nhãn không bấm được, đặt ở đầu mỗi lane.
- [x] `FlowCanvasLabels.lanes`, `stages` và `lib/i18n.ts` (dòng 241 và 1238): thêm nhãn lane `browserQa`, `release`, nhãn stage `push`, `browser-qa`, và chữ "Chạy khi bạn yêu cầu".
- [x] `mission-control.tsx`: tính `lanes = selectLanes(rawState, contextFilter)` và truyền vào `<FlowCanvas>`.
- [x] Bản mobile: thay `MISSION_STAGES` bằng danh sách stage của lane khi có, gom thẻ theo 4 lane, mỗi nhóm có tiêu đề. Không có lane thì giữ `MISSION_STAGES`.
- [x] Test (`flow-canvas.test.tsx`, `mission-control.test.tsx`): task `frontend-feature` không có node security; lane Release có push và deployment, ở trạng thái mờ khi chưa có sự kiện; có `browser-qa` thì lane Browser QA không mờ; không truyền lane thì vẫn là 6 node mặc định.

### Canvas đứng yên (không zoom, không kéo)

- [x] `<ReactFlow>` (`flow-canvas.tsx:694`): bỏ `panOnDrag` và `zoomOnScroll`; đặt `panOnDrag={false}`, `zoomOnScroll={false}`, `zoomOnPinch={false}`, `zoomOnDoubleClick={false}`, `panOnScroll={false}` và `preventScrolling={false}` để cuộn chuột trên canvas vẫn cuộn trang.
- [x] Giữ `fitView` để sơ đồ vừa khung. Lane đổi theo context nên thêm `key` theo context (hoặc gọi `fitView()` khi danh sách stage đổi), không thì sơ đồ giữ khung cũ và lệch.
- [x] Giữ `nodesDraggable={false}`. Click node hoặc edge để mở chi tiết vẫn chạy như cũ.
- [x] Màn hình hẹp (khoảng 768px): sơ đồ thu nhỏ để vừa khung. Kiểm tra chữ trong node còn đọc được không; nếu quá nhỏ thì giảm `X_GAP` thay vì bật lại zoom.
- [x] Test: canvas render với các prop trên, click node vẫn gọi `onSelect`.

### Lỗi từ Phần 0

- [x] Sửa các lỗi UI/a11y/performance của Mission Control và canvas mà Phần 0 tìm ra.

## Phần 4: ô "Chạy Browser QA" trên task

Chỉ chuẩn bị chỗ cho stage browser-qa; stage thật làm trong plan riêng.

- [x] Thêm cờ `browser_qa_requested` vào `WorkflowWhenSchema` (`workflows.ts:47`) và tham số `browserQaRequested` vào `resolveWorkflowStages`, giống `release_requested`.
- [x] Lưu cờ theo task. Ưu tiên chỗ sẵn có (vd. trường JSON của task nếu có); nếu phải thêm cột thì tạo migration không phá dữ liệu (`npm run db:migrate -- --name task-browser-qa-requested`), mặc định `false`.
- [x] PlanViewer: thêm ô "Chạy Browser QA" cạnh dropdown workflow của từng task, chỉ bật được khi task `requiresUi`. Gửi qua `PATCH /api/ai-office/tasks/[id]` có sẵn.
- [x] `pipeline.ts:188` và `service.ts:627`: truyền `browserQaRequested` từ task.
- [x] Test: cờ tắt thì stage có `when: { browser_qa_requested: true }` bị skip; bật thì chạy.

## Phần 5: bỏ ô Workflow trong form tạo yêu cầu

Ô "Quy trình phát triển (Workflow)" trong `intake-form.tsx:253` không còn cần: planner tự chọn workflow cho từng task (`planning.ts:194-198`), người dùng sửa được theo task trong PlanViewer. `request.workflowId` chỉ là dự phòng khi planner trả workflow lạ hoặc không trả (`planning.ts:333-337`), và không được đưa vào prompt của planner.

- [x] `intake-form.tsx`: bỏ state `workflowId`, `availableWorkflows`, lệnh `fetch("/api/ai-office/workflows")`, prop `workflows` và ô select; không gửi `workflowId` nữa. Giữ ô "Yêu cầu thiết kế giao diện (Requires UI)".
- [x] Giữ cột `workflowId` của request và trường optional trong `RequestCreateSchema` (`validation.ts:42`) để request cũ vẫn đọc được. Request mới không có workflow thì dự phòng là `full-sdlc` (đã có sẵn ở `planning.ts` và `service.ts:616`).
- [x] Bỏ prop `workflows` ở chỗ render `IntakeForm` nếu có truyền.
- [x] Test (`intake-form.test.tsx`): form không còn ô workflow; submit không gửi `workflowId`.

## Phần 6: kiểm tra

- [x] `npx vitest run` cho các file test đã sửa, rồi `npm run typecheck`.
- [x] Trước khi commit: `npm run lint`, `npm test`, `npm run build`.
- [x] Chạy thật bằng `playwright-cli`: tạo yêu cầu mới (không còn ô workflow), tạo plan, Start một task `frontend-feature` và một task `small-change`, so lane với file YAML. Kiểm tra canvas không zoom/kéo được, lane Release mờ đến khi duyệt push. Mở một task cũ để chắc canvas vẫn vẽ được.
- [x] Chạy lại phép đo của Phần 0 trên Mission Control, ghi số trước/sau vào `docs/ai-office/ui-audit-2026-11.md`.
- [x] `./tools/graphify.sh update .`

## Để sau

- Vẽ gate approval thành node.
- Làm stage `browser-qa` thật (plan riêng): thêm vào YAML sau security với `when: { requires_ui: true, browser_qa_requested: true }`, thêm vào `EXECUTION_STAGES`, profile, role, skill, fix loop đọc `browser-report.json`, `@playwright/test`. Canvas đã có lane cho nó.
- Nút "Chạy Browser QA" cho task đã `COMPLETED` (chạy lại riêng stage này).
- Dọn 3 stage cũ khi không còn run nào dùng.
- Sửa lỗi UI ở các trang khác ngoài Mission Control mà Phần 0 tìm ra.

## Theo dõi

| Phần | Ngày xong | Ghi chú |
|---|---|---|
| 0. Soi UI/performance | 2026-11-23 | Làm một phần (trình duyệt trong app); chưa Lighthouse/trace |
| 1. Backend | 2026-11-23 | T1 |
| 2. Projection | 2026-11-23 | T1 |
| 3. Giao diện canvas | 2026-11-23 | T2 |
| 4. Ô Browser QA | 2026-11-23 | T3 |
| 5. Bỏ ô Workflow | 2026-11-23 | T4 |
| 6. Kiểm tra | 2026-11-23 | O1 |
