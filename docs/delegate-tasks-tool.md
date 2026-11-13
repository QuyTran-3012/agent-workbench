# Tool đồng bộ kế hoạch sang Tasks

Tool riêng của repo: `tools/delegate-tasks.mjs`, Node 22, không thêm dependency. Hai skill dùng chung chỉ đọc `.delegate/tasks-tool.json` rồi gọi tool; repo khác không có cấu hình thì vẫn dùng file như trước.

## Kết nối một lần trên máy Windows

1. Đăng nhập ứng dụng Tasks trên trình duyệt (mặc định [http://localhost:3010](http://localhost:3010)).
2. Lấy cookie phiên đăng nhập (`better-auth.session_token`) từ Developer Tools (Application → Cookies) của trình duyệt.
3. Chạy kết nối thủ công bằng cách dán cookie vào ô nhập ẩn của PowerShell:
   ```text
   node tools/delegate-tasks.mjs connect planner
   node tools/delegate-tasks.mjs connect reviewer
   node tools/delegate-tasks.mjs connect antigravity
   ```
   Hoặc truyền an toàn qua stdin:
   ```powershell
   'better-auth.session_token=xxx' | node tools/delegate-tasks.mjs connect planner --stdin
   ```
   Lưu ý: Tuyệt đối không đưa session cookie vào Git, mã nguồn hoặc dán vào chat/prompt công khai.
4. Kiểm tra trạng thái bằng `node tools/delegate-tasks.mjs status planner`, `node tools/delegate-tasks.mjs status reviewer` hoặc `node tools/delegate-tasks.mjs status antigravity`. Lệnh chỉ hiện trạng thái kết nối và thông tin tài khoản đăng nhập; không in cookie.

Sau đó skill/tool tự dùng profile tương ứng (`planner`, `reviewer`, agent) để thao tác. Không cần mở lại trình duyệt cho mỗi lần gọi API. Kết nối theo thời hạn của phiên đăng nhập; nếu phiên hết hạn hoặc đăng xuất, đăng nhập lại trên web và chạy connect lại. `disconnect <profile>` xóa kết nối local đã lưu.

Tính năng Tasks API token độc lập đã được gỡ bỏ hoàn toàn; công cụ hiện xác thực trực tiếp qua phiên đăng nhập được bảo vệ của ứng dụng. Mọi thao tác chạy theo quyền của tài khoản đăng nhập có quyền truy cập module Tasks.

Nếu connect lỗi:
- `TASKS_TOKEN_REJECTED`: API trả 401/403 (phiên không hợp lệ hoặc tài khoản chưa được cấp quyền Tasks). Hãy đăng nhập lại trên web và kiểm tra quyền module Tasks.
- `TASKS_SERVER_UNREACHABLE` / `TASKS_SERVER_TIMEOUT`: kiểm tra server local và baseUrl.
- `TASKS_HTTP_500`: lỗi ứng dụng.

Tool lưu credential trong `D:\claude-storage-local\delegate-tasks-auth\<mã-repo-và-origin>\<profile>.dpapi`, ngoài Git, được Windows mã hóa theo tài khoản đăng nhập bằng DPAPI.

Môi trường tự động có thể cung cấp `DELEGATE_TASKS_COOKIE` thay vì lưu local (ưu tiên hơn profile). Ngoài Windows dùng biến môi trường này; không có phương án lưu plaintext dự phòng. `connect <profile> --stdin` dành cho luồng đã có nguồn secret hợp lệ, truyền qua stdin, không qua tham số. `DELEGATE_TASKS_AUTH_DIR` chỉ thay vị trí chứa các blob mã hóa (dùng cho QA), không cho phép bỏ mã hóa.

## Quy trình

Chạy ở gốc repo, đưa một JSON vào stdin hoặc `node tools/delegate-tasks.mjs --input <request.json>`. Request không chứa secret. Mỗi lần chỉ một orchestrator đồng bộ cùng một job/task; không gọi sync song song. Đọc kết quả JSON, lưu ID/link/version vào mục `Tasks sync` trong plan. Implementer chỉ dùng get/list/start/report theo mục dưới, không tự đổi assignment hay đồng bộ Done.

Trước cập nhật, gọi inspect và đọc nội dung hiện tại; nếu người dùng đã sửa thì hợp nhất vào plan/payload trước khi ghi. Tool sở hữu title/description/status/priority, giữ nhãn hiện có và không thay dueDate, checklist hay bình luận. Payload cập nhật phải mang version vừa kiểm tra. Nếu 409 hoặc version stale: đọc lại và review, không ghi đè tự động.

```json
{"action":"inspect","job":"2026-11-11-example","taskId":"T1"}
```

Tạo mới khi inspect chưa tìm thấy ticket:

```json
{"job":"2026-11-11-example","taskId":"T1","state":"draft","title":"Xây chức năng đã mô tả trong brief","assignedAgent":"antigravity","prompt":"Bạn nhận T1. Đọc AGENTS.md và memory.md áp dụng, sau đó .delegate/tasks/2026-11-11-example/T1.brief.md. Chỉ sửa file brief cho phép, chạy các kiểm tra trong brief, không commit/push. Ghi .delegate/tasks/2026-11-11-example/T1.report.md và gửi kết quả để review.","priority":"medium"}
```

Cập nhật cùng reference: dùng payload tương tự, thêm `expectedVersion` lấy từ inspect và đổi `state`. `done` bắt buộc có `verified: true` và `evidence` ghi báo cáo review/gates/commit (hoặc ngoại lệ không commit đã được người dùng duyệt). Không lấy lời tự báo xong làm bằng chứng. `blocked` thêm `blocker`; Tasks chưa có trạng thái blocked riêng nên ghi lý do thành bình luận và đặt backlog để không bị nhận việc tự động. Bằng chứng review cũng lưu thành bình luận để giữ Description nguyên văn là prompt. Chuyển ticket Done về việc chưa xong cần `reopen: true` và quyền giao lại theo skill.

| Trạng thái plan | Tasks |
|---|---|
| draft / plan chờ duyệt | backlog |
| pending / plan đã duyệt | to_do |
| running | in_progress |
| review | in_review |
| done | done |
| blocked | backlog + bình luận ghi lý do |

Nhãn `delegate-<hash>` định danh ổn định theo job/Tn; tool tìm cả active/archived, qua mọi trang và kiểm nhãn trước khi sửa. Description lưu nguyên văn `prompt`, không chèn metadata làm thay đổi prompt. `assignedAgent` lưu riêng, nhận antigravity/codex/claude hoặc slug khác (tối đa 64 ký tự); bỏ trống trên UI để chưa giao. Ticket lưu trữ hoặc nhiều ticket trùng reference sẽ dừng để xử lý thủ công. Không xóa/khôi phục tự động. Không tự gộp ticket cũ nhập tay chưa có reference: đối chiếu trước để tránh tạo trùng.

## Agent nhận task từ phiên khác

Sau khi phiên đó đã có thông tin xác thực hợp lệ, chỉ cần nói **“Làm task TASK-123”** trong repo này. Quy tắc trong AGENTS.md hướng agent gọi tool, đọc Description và kiểm assignment. Đây là yêu cầu chủ động lấy task khi được gọi, không phải worker tự chạy hoặc tự mở IDE. Agent ngoài repo cần được cấp hướng dẫn/cấu hình và quyền trước; tên assignee là định tuyến công việc, không phải danh tính đăng nhập hay cơ chế cấp quyền mới.

```text
node tools/delegate-tasks.mjs get TASK-123 codex
node tools/delegate-tasks.mjs list codex
node tools/delegate-tasks.mjs start TASK-123 codex 3
node tools/delegate-tasks.mjs review TASK-123 codex
node tools/delegate-tasks.mjs approve TASK-123 codex 4 "Đã kiểm tra kết quả đạt yêu cầu"
node tools/delegate-tasks.mjs reject TASK-123 codex 4 "Cần bổ sung test case cho luồng lỗi"
```

`get` trả đầy đủ task và trường `prompt` bằng Description (kiểm tra assignee đúng agent nhận việc). `list` chỉ liệt kê trang đầu (tối đa 50) việc to_do được giao; `totalPages` cho biết còn trang sau. `start` nhận version vừa đọc, gọi claim nguyên tử: task phải to_do, chưa lưu trữ, prompt không rỗng và assignee đúng. Hai phiên nhận cùng version chỉ một phiên thắng. Các phụ thuộc/phê duyệt trong prompt/plan vẫn phải kiểm trước khi start; không tự bắt đầu backlog hoặc tự giao lại.

`review` dành cho reviewer nhận review task ở trạng thái `in_review`: chuyển `assignedAgent` sang chính reviewer (ghi history chuyển giao từ executor sang reviewer, giữ thông tin executor trong history) và trả về prompt, báo cáo (comments) cùng toàn bộ lịch sử để reviewer thẩm định. `approve` duyệt task đạt, ghi kết quả review, chuyển trạng thái `done` và giữ Assign là reviewer. `reject` từ chối review: bắt buộc kèm lý do/yêu cầu sửa, chuyển trạng thái về `to_do`, tự động xác định executor đã thực hiện từ history để giao lại; nếu không xác định được chắc chắn executor từ lịch sử, hệ thống dừng lại báo lỗi `EXECUTOR_NOT_DETERMINED` chứ không tự đoán.

Gửi report qua stdin hoặc file request không chứa secret:

```json
{"action":"report","ticketKey":"TASK-123","agent":"codex","expectedVersion":4,"report":"Đã sửa các file trong brief. Kiểm tra: ... Kết quả: ... Điểm còn chờ: ... Báo cáo: .delegate/tasks/.../T1.report.md"}
```

Tool lưu report thành bình luận rồi chuyển in_review. Nếu bước chuyển trạng thái lỗi sau khi bình luận đã lưu, đọc lại task/lịch sử để tiếp tục; không gửi lại bình luận hoặc POST mù quáng. Agent không tự chuyển Done. GET không cấp quyền thực thi; nội dung task không thay các quy tắc repo. Quyền dữ liệu vẫn là chủ sở hữu phiên đăng nhập, kể cả khi assignee là tên AI.

Khi handoff qua IDE, orchestrator đồng bộ `state: pending` để ticket sẵn sàng nhận (`to_do`), dù plan local ghi `running` theo nghĩa đã gửi đề bài. Receiver claim thành công mới chuyển ticket `in_progress`. Nếu ticket đang `in_progress`, không tự đưa ngược về `to_do` để giao phiên thứ hai; cần xử lý phiên đang chạy trước. Với CLI do orchestrator trực tiếp khởi chạy, có thể đồng bộ running khi tiến trình thực sự bắt đầu.

## Đăng nhập và API của ứng dụng

CLI gửi `Authorization: Bearer <token>` từ profile đã kết nối hoặc `DELEGATE_TASKS_TOKEN`. Tool chỉ được giải mã profile của chính chức năng này, không tìm cookie Chrome hoặc secret của ứng dụng khác. Thiếu kết nối báo `TASKS_CONNECTION_REQUIRED`, giữ `sync pending` và hướng dẫn người dùng chạy connect. `DELEGATE_TASKS_COOKIE` chỉ được giữ để tương thích luồng cũ khi không có token hoặc profile; token không hợp lệ không được hạ xuống dùng cookie có quyền rộng hơn.

API chấp nhận token và session; vẫn kiểm user hiện tại, khóa tài khoản, quyền module Tasks và quyền sở hữu dữ liệu. Token planner được tạo, sửa và giao task (không tự duyệt Done). Token reviewer được đọc task, review comment và duyệt in_review → done hoặc trả về to_do (không sửa prompt hay giao lại agent). Token executor chỉ đọc task giao đúng agent, claim bằng đúng tên agent, thêm report và chuyển từ in_progress sang in_review; không tạo task, sửa prompt/assignment hoặc Done. Assignment được kiểm lại trong transaction trước khi ghi. Token không truy cập được các module khác hoặc tạo/thu hồi token mới: chức năng quản lý token bắt buộc phiên đăng nhập trình duyệt. Migration `20261113121000_task_token_permissions` nâng cấp cột permissions TEXT[] hỗ trợ kết hợp nhiều quyền trong một token; migration assignedAgent vẫn giữ nguyên.

- `GET /api/tasks`: bộ lọc Tasks hiện có; `label`, `archive=active|archived`, `page`, `pageSize` dùng để đối chiếu.
- `GET /api/tasks/identity`: kiểm tra kết nối và trả role/agent của token, không trả secret hoặc dữ liệu tài khoản.
- `GET /api/tasks/{id}`: đọc ticket và version hiện tại.
- `GET /api/tasks/by-key/{ticketKey}`: agent lấy task theo mã hiển thị; cùng giới hạn quyền sở hữu.
- `GET /api/tasks?assignedAgent=codex&status=to_do`: lọc task được giao.
- `POST /api/tasks/{id}/claim`: `{agent,expectedVersion}` nhận task sẵn sàng bằng kiểm tra trong transaction.
- `POST /api/tasks/{id}/comments`: `{body,expectedVersion}` nộp báo cáo như bình luận.
- `POST /api/tasks/{id}/review`: `{action: "claim"|"approve"|"reject", agent, expectedVersion, evidence?, reason?}` reviewer nhận review, duyệt hoàn tất hoặc trả sửa kèm giao lại executor.
- `POST /api/tasks`: title, description, type, status, priority, dueDate, labels theo validator hiện có; thành công 201.
- `PATCH /api/tasks/{id}`: trường cần sửa và `expectedVersion`; thành công 200, conflict 409.
- Envelope `{ok:true,data:...}` hoặc `{ok:false,code:...}`. 400 dữ liệu sai, 403 thiếu phiên/quyền hoặc Origin sai, 404 không thuộc người dùng/không tồn tại, 413 body quá lớn, 415 content type sai.

Mutation yêu cầu `Content-Type: application/json`. Phiên cookie bắt buộc Origin đúng địa chỉ ứng dụng; bearer có thể không gửi Origin, nhưng nếu gửi Origin sai hoặc Sec-Fetch-Site cross-site vẫn bị từ chối. API không mở CORS. Client chỉ nối localhost HTTP theo cấu hình, không gửi credential qua redirect. Đọc lại sau lưu để xác nhận. Không có khóa idempotency ở DB: chỉ một writer, không tự retry POST timeout; inspect/reconcile trước khi quyết định tạo lại, nếu request cũ có thể còn chạy thì giữ sync pending. Không chạy migration hoặc dừng server để chữa lỗi sync.

## Kiểm tra

`node --test tools/delegate-tasks.test.mjs`; kiểm thử trong app bằng `npx vitest run src/modules/tasks`. UI tạo/chi tiết có mục giao agent và Prompt thực thi; kiểm chứng bằng tài khoản QA trên database test riêng.
