# AI Office Clone — Báo Cáo Nghiệm Thu (Acceptance)

Báo cáo nghiệm thu các mốc tính năng M1–M6 của hệ sinh thái AI Office Clone, ghi nhận mức độ chứng minh bằng adapter giả lập (fake runner) và các phụ thuộc ngoại vi đang chờ tích hợp môi trường thực tế.

---

## 1. Bảng nghiệm thu các mốc tính năng (M1–M6)

| Mốc (Milestone) | Nội dung | Đã chứng minh bằng fake | Chờ CLI thật / sandbox | Chờ deploy target D11 | Chờ Telegram live D12 |
|---|---|---|---|---|---|
| **M1: Intake & Planning** | Tiếp nhận yêu cầu, phân loại workflow, lập kế hoạch nhiệm vụ nhiều giai đoạn, snapshot profile và policy. | **Xong** (100% qua FakeStageRunner, unit test luồng lập kế hoạch và phê duyệt) | Chờ sandbox cô lập thực tế để chạy planning prompt bằng agent thật | — | — |
| **M2: Lifecycle & State Machine** | Máy trạng thái bất biến, chuyển đổi luồng hợp lệ, kiểm soát phân quyền optimistic locking (`version`). | **Xong** (Đầy đủ test ma trận chuyển trạng thái, chặn các bước chuyển trái phép) | — | — | — |
| **M3: Implementation & Verification** | Thực thi tác vụ code, chu kỳ kiểm thử tự động (verification), cơ chế retry và tối đa fix cycles khi phát hiện lỗi. | **Xong** (Mô phỏng 1 lần lỗi verification -> tự động sửa -> pass -> security gate) | Chờ chuỗi CLI thực (`claude`, `agy`, `codex`) và môi trường sandbox an toàn | — | — |
| **M4: Git Policy & Staging Review** | Quản lý worktree, kiểm tra SHA nhánh, chính sách bảo vệ branch, review trước khi hoàn thành task. | **Xong** (Test git-policy, mock ref SHA mismatch, xác nhận phê duyệt push) | Chờ môi trường git repo QA thực tế với remote SSH | — | — |
| **M5: Release & Deployment** | Tạo bản phát hành (release), cơ chế phê duyệt nhiều cấp (staging / production), reaper deployment treo. | **Xong** (Xác thực idempotencyKey, tính config digest, mô phỏng deploy script) | — | Chờ cấu hình hạ tầng staging / production target D11 | — |
| **M6: Backup, Retention & Audit** | Sao lưu JSONL nhất quán trong RepeatableRead, kiểm tra an toàn DB test khi restore, khảo sát dọn dẹp log cũ, nhật ký kiểm toán bất biến. | **Xong** (Unit tests backup SHA-256, retention an toàn, API audit có lọc và phân trang) | — | — | Telegram đã gộp vào T1 (`ac9cfef`), có code, mặc định tắt, đã test với fake transport. Chờ bot live D12. |

---

## 2. Chi tiết các hạng mục phụ thuộc ngoại vi

### 2.1. Chờ CLI thật / sandbox cô lập (R1)
- Các adapter thực thi hiện đang chạy qua `createFakeStageRunner(DEFAULT_FAKE_SCRIPT)`.
- Quyết định của người dùng 2026-11-19: không dùng sandbox OS. `isRealSandboxIsolationVerified()` trả true và `runSecureProcess` chạy CLI thật ngay trong git worktree của task với env đã lọc secret (`shell:false`, cwd bắt buộc). Quyền truy cập file và mạng của máy host vẫn còn; chưa chạy thử đầu-cuối với CLI thật.

### 2.2. Chờ Deploy Target D11
- Các release đã được chứng minh qua máy trạng thái và quy trình phê duyệt (`release.approve.staging`, `release.deploy.staging`). Việc đẩy lên môi trường đích thực tế đang chờ thiết lập endpoint D11.

### 2.3. Tích hợp Telegram (T7) & Chờ Telegram Live D12
- T7 Telegram đã được gộp vào T1 và commit (`ac9cfef`) trên nhánh hiện tại (`ai-office-clone/remaining-t8`).
- Mã nguồn tích hợp Telegram (`TelegramPoller`, `FakeTelegramTransport`, `HttpTelegramTransport`, router xử lý lệnh bot và UI `/ai-office-clone/settings/telegram`) đã hoàn chỉnh, mặc định tắt (`AI_OFFICE_CLONE_TELEGRAM_DISABLED=1`), và đã được kiểm thử đầy đủ bằng transport giả lập (`FakeTelegramTransport`).
- Lưu ý về deploy qua Telegram: Lệnh `/deploy` qua Telegram hiện tại mới chỉ ghi nhận kiểm toán (`audit log`) phê duyệt/yêu cầu deploy, chưa nối trực tiếp vào deploy service.
- Việc kích hoạt bot live trên môi trường thực tế đang chờ cấp bot token chính thức và cấu hình webhook/polling tại mốc D12.

### 2.4. Môi trường kiểm thử cơ sở dữ liệu `personal_workspace_test`
- Database test `personal_workspace_test` trong worktree hiện đang lệch migration (do Task 0 đang được giữ).
- Các bộ kiểm thử tích hợp thực tế (`backup.test.ts` round-trip integration, `e2e.integration.test.ts` full lifecycle DB run) được viết hoàn chỉnh theo đặc tả và bọc bởi `describe.skipIf(!process.env.DATABASE_URL_TEST)` nhằm đảm bảo sẵn sàng chạy ngay khi migration test DB được đồng bộ trên main repo.
