# Kế hoạch: Playwright CLI của Mekong, kiểm UI theo role ngay ở bước Implementation và ở Browser QA

Trạng thái: **nháp chờ duyệt** (2026-11-27). Chưa có task nào được giao.

## 1. Mục tiêu

1. Agent viết UI (stage `implementation`) tự mở app, đi các route của task ở 1440 px và 390 px, so với wireframe và sửa đến khi khớp. Không còn chờ đến Browser QA mới thấy lỗi hiển thị.
2. Browser QA (stage độc lập) kiểm lại bằng cùng bộ account, và **không được `skipped` âm thầm** khi route cần đăng nhập.
3. Ba nhóm account test: **khách (customer)**, **nhà thầu (contractor)**, **Admin**. Mỗi nhóm có một phiên đăng nhập lưu sẵn, dùng lại cho mọi task.
4. Công cụ nằm trong `mekong-contractors/` (Playwright CLI của Mekong là riêng, không dùng chung với Personal Workspace).

## 2. Quyết định đã chốt (người dùng, 2026-11-27)

- Chạy **trực tiếp trên dev**: app Mekong dev và DB dev của Mekong, không dựng DB test riêng cho việc này.
- Công cụ, script, state và skill của Playwright CLI Mekong để trong `mekong-contractors/`.

## 3. Thiết kế đề xuất (cần duyệt)

### 3.1 Account và dữ liệu trên DB dev

- Fixtures role đã có sẵn: `app/tests/e2e/fixtures/roles.ts` (customer, contractor đã duyệt / chờ duyệt / bị khóa, admin; email đuôi `@mekong-test.local`, id tiền tố `fixture-`). Dùng lại danh tính này, không đặt thêm.
- Script seed **idempotent**, chỉ đụng các dòng có email đuôi `@mekong-test.local` hoặc id tiền tố `fixture-`. Không xóa, không sửa dòng nào khác. Mỗi lần chạy in danh sách dòng đã tạo hoặc cập nhật.
- Mật khẩu sinh ngẫu nhiên, ghi vào `mekong-contractors/.qa/accounts.json` (quyền 0600, git-ignore). Không vào chat, log, report hay git.
- Tạo user qua đường đăng ký của app (Better Auth, P02-A) khi có, để hash mật khẩu đúng chuẩn. Gán role contractor/admin bằng script DB giới hạn trong các dòng fixture. **Trước khi P02-A (TASK-201) xong chưa có đăng nhập, nên chỉ role guest dùng được.**

### 3.2 Phiên đăng nhập (state)

- Script `tools/qa/login.sh <role>`: đăng nhập bằng playwright-cli rồi `state-save` vào `mekong-contractors/.qa/state/<role>.json` (git-ignore, quyền 0600).
- Script `tools/qa/refresh-states.sh`: tạo lại cả ba file bằng một lệnh khi phiên hết hạn.
- Wrapper `tools/qa/pw.sh -r <role> <lệnh playwright-cli…>`: mở session riêng theo role, `state-load` đúng file, chặn host ngoài `localhost`/`127.0.0.1` và chặn các lệnh đổi dữ liệu thật khi chạy ở chế độ chỉ đọc (cờ `--readonly` dùng cho Browser QA).
- Skill riêng của dự án: `mekong-contractors/.claude/skills/mekong-playwright-qa/SKILL.md` (cách dùng wrapper, ba role, ngưỡng 1440/390, cách so wireframe, cách ghi báo cáo). Liệt kê trong `mekong-contractors/AGENTS.md` và `docs/skills/`.

### 3.3 Dev server cho task đang làm

Task chạy trong worktree riêng, worktree không có `.env`. Đề xuất: worker khởi động `next dev` từ worktree của task trên cổng riêng (ví dụ 3300 + số thứ tự slot), `DATABASE_URL` của DB dev Mekong truyền qua biến môi trường của tiến trình (không ghi ra file, không in). Dừng server khi task kết thúc. **Chưa rõ worker hiện có thể truyền biến này không: kiểm ở Q2.**

### 3.4 Thay đổi trong AI Office (Personal Workspace)

- `tasks.json`: `browserQa.routes` hiện chỉ nhận chuỗi đường dẫn. Mở rộng cho phép `{ "path": "/…", "role": "customer|contractor|admin|guest" }` (chuỗi cũ coi là `guest`). Sửa `validation.ts` và test.
- Stage `implementation` của task có `requiresUi=true`: thêm vào prompt và quyền của developer việc dựng dev server, dùng `tools/qa/pw.sh` mở từng route với role khai báo, chụp 1440 và 390, so wireframe, sửa, lặp tối đa 3 vòng, ghi `ui-self-check.md` (ảnh, sai lệch đã sửa, sai lệch còn lại).
- Stage `browser-qa`: dùng cùng wrapper ở chế độ chỉ đọc; route có role mà thiếu file state hoặc dev server không lên → **FAIL**, không `skipped`. `skipped` chỉ còn cho task không có route nào cần role.
- Rule Browser QA theo dự án: `ai-office/config/rules/browser-qa.md` đang trỏ `personal-workspace/app/`; cần luật riêng của Mekong (appDir, spec, state, ngưỡng) chọn theo project.

### 3.5 Ảnh hưởng tới plan P02–P10 đã import

Đổi schema `routes` nghĩa là các `tasks.json` của P02–P07, P09 phải khai báo role cho từng route FE. Cả 8 plan đang `WAITING_APPROVAL` (chưa duyệt, chưa chạy). Nên làm Q1–Q2 trước khi duyệt plan nào, rồi cập nhật `tasks.json` và import lại. **Xóa plan cũ trong DB là thao tác xóa dữ liệu, sẽ hỏi lại trước khi làm.**

## 4. Task đề xuất

| ID | Việc | Nơi sửa | Ai làm | Phụ thuộc |
|---|---|---|---|---|
| Q1 | Bộ công cụ QA của Mekong: `tools/qa/{seed,login,refresh-states,pw}.sh`, `.qa/` vào `.gitignore`, skill `mekong-playwright-qa`, cập nhật AGENTS/docs. Chạy được với role guest ngay; customer/contractor/admin khi TASK-201 xong | `mekong-contractors/` | agy hoặc codex (L3) | – (login thật chờ TASK-201) |
| Q2 | Pipeline: schema `routes` có role, dev server theo task, prompt/quyền implementation tự kiểm UI, Browser QA FAIL khi thiếu state, luật Browser QA theo project | `personal-workspace/app/src/modules/ai-office/`, `ai-office/config/` | Claude (đụng pipeline) | Q1 |
| Q3 | Sửa `tasks.json` P02–P07, P09: role từng route FE; cập nhật `design-spec.md`; import lại plan (hỏi trước khi xóa plan cũ) | `mekong-contractors/ai-office-plans/` | codex (L2) | Q2 |
| Q4 | Chạy thử thật: TASK-203 (P02-C) với customer và TASK-204 với contractor/admin, xem `ui-self-check.md` và báo cáo Browser QA | – | Claude | Q3, TASK-201 đã merge |

Thứ tự: Q1 → Q2 → Q3 → duyệt plan → Q4 (cùng lúc với chuỗi schema P02-A → …).

## 5. Rủi ro và điều cần chốt

1. **Dữ liệu dev lẫn dữ liệu thật:** seed và test có thể tạo bài/bình luận/yêu thích rác. Giảm thiểu: chỉ dùng account fixture, đánh dấu dữ liệu tạo ra bằng tiền tố `qa-` và có script dọn đúng các dòng đó. Có chấp nhận chạy trên dev khi dev có dữ liệu thật không?
2. **Quyền ghi của Implementation:** agent được bấm form, gửi bình luận, tạo bài trên DB dev. Đề xuất cho phép với account fixture trong Implementation, và Browser QA chạy chỉ đọc trừ các luồng task khai báo rõ.
3. **Phiên hết hạn / cookie `Secure`:** state lưu cookie `__Secure-` trên `localhost`; chạy được trên Chrome, cần kiểm khi đổi sang host khác.
4. **Cổng 3200 (compose app)** là bản build của nhánh tích hợp, không thấy code đang sửa trong worktree; vì vậy cần dev server riêng ở 3.3.
5. **Nhập mật khẩu:** tôi không nhập mật khẩu hộ. Dùng đường đăng ký của app qua script (mật khẩu sinh ngẫu nhiên), hoặc người dùng tự đăng nhập một lần mỗi role như đã làm cho AI Office.
