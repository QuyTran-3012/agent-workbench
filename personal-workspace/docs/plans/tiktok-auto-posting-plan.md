# Kế hoạch đăng video TikTok từ Philosophy Pipeline

Ngày lập: 2026-11-17. Trạng thái: đề xuất, chưa triển khai.

Nguồn cần đối chiếu khi triển khai:

- `design-system.md` và `design-architecture.md` là nguồn chuẩn UI/kiến trúc.
- Mẫu account/session Muse: `app/src/modules/studio/muse-accounts.ts`, `muse-account-actions.ts`, `muse/storage.ts`, `app/worker/studio-muse-session.ts` và `automation/muse/`.
- Mẫu video Philosophy: `app/src/modules/studio/philosophy/snapshot.ts`, `demo-actions.ts`, `render-job.ts` và `StudioDemoRender`.
- Playwright là phương án đăng duy nhất trong phạm vi plan này; không triển khai TikTok Content Posting API trong đợt này.

## 1. Mục tiêu và phạm vi

Cho phép người dùng:

1. Kết nối nhiều tài khoản TikTok trong Settings, mỗi tài khoản có session/profile riêng.
2. Kiểm tra, đăng nhập lại, đặt mặc định và xóa từng tài khoản giống UX của Muse.
3. Từ video Philosophy đã render thành công, chọn một tài khoản TikTok và bấm đăng.
4. Đăng đúng file MP4 đã render và caption đã hoàn thiện; theo dõi queued/running/succeeded/failed.
5. Thử lại an toàn, không tạo bài trùng khi worker retry hoặc người dùng bấm nhiều lần.

Không nằm trong đợt đầu:

- Lên lịch đăng, đăng hàng loạt, tự tương tác, comment, follow hoặc đọc dữ liệu TikTok.
- Cơ chế né CAPTCHA, né phát hiện tự động hóa, giả lập hành vi để vượt giới hạn nền tảng.
- Đăng video chưa qua bước render/kiểm tra hoặc tự sửa caption ngoài ý muốn.

## 2. Quyết định kiến trúc cần chốt

### 2.1. Playwright là phương án duy nhất

Thiết kế adapter `TikTokPublisher` chỉ cho `playwright`:

- Chromium persistent context/profile riêng cho từng `userId/accountId`.
- Login lần đầu do người dùng thực hiện trong cửa sổ trình duyệt; session/profile lưu ngoài Git và ngoài public directory.
- Worker dùng lại đúng profile của account đã chọn để mở TikTok Studio và đăng video/caption.
- Khi TikTok yêu cầu CAPTCHA, 2FA hoặc security challenge, job chuyển `awaiting_user` và chờ người dùng xử lý thủ công.
- Không tự động né CAPTCHA, anti-bot, rate limit hoặc cơ chế bảo vệ của TikTok.

### 2.2. Tách account TikTok khỏi account Muse

Không dùng chung `StudioMuseAccount`: session format, lifecycle và quyền của TikTok khác Muse. Tạo module `studio/tiktok/`, nhưng tái sử dụng các pattern đã được kiểm chứng:

- account thuộc `userId`;
- tên gợi nhớ, `position`, `isDefault`;
- một profile directory cho mỗi account;
- job login/check có lock theo account;
- server action luôn kiểm user ownership;
- credential không đi vào payload job, log, URL hoặc response client.

### 2.3. Tách bản render khỏi lần đăng

Mỗi lần đăng tham chiếu `StudioDemoRender` và `StudioVideoSnapshot` cụ thể. Không lấy “latest file” bằng glob và không đăng lại file đã stale. Caption lưu thành snapshot của lần đăng để sau này caption video bị sửa cũng không làm thay đổi lịch sử.

## 3. Dữ liệu đề xuất

Tên model/cột chỉ là đề xuất, cần đối chiếu Prisma 7 và PostgreSQL trước migration.

### `StudioTikTokAccount`

- `id`, `userId`, `name`, `position`, `isDefault`.
- `sessionState`: `unknown | ok | expired | restricted`.
- `profileState` hoặc định danh phiên không nhạy cảm nếu cần; không dùng nickname làm khóa.
- `checkedAt`, `lastErrorCode`, `lockedByJobId`, `lockedByAttemptToken`, `lockedAt`.
- unique `(userId, name)` và index `(userId, position)`.

### `StudioTikTokPublish`

- `id`, `userId`, `videoId`, `demoRenderId`, `snapshotId`, `accountId`.
- `captionSnapshot`, `mode` (`playwright`).
- `status`: `queued | uploading | processing | awaiting_user | published | failed | cancelled`.
- `externalPublishId`, `externalPostId` nếu TikTok trả về; `errorCode`, `errorMessage`, `attempts`, timestamps.
- idempotency key/hash theo `(accountId, snapshotId, captionSnapshot, mode)`; quyết định UX khi người dùng cố ý đăng lại cùng render.

Không lưu cookie/session file trong DB. Profile và file tạm nằm ngoài Git/public, theo `STUDIO_STORAGE_DIR`, với path validator tương tự Muse.

## 4. Luồng Settings

Thêm tab “TikTok” trong Settings Studio, cạnh tab Muse:

1. “Thêm tài khoản” → tạo account → enqueue `tiktok_login` hoặc bắt đầu OAuth.
2. Hiển thị nhiều account dạng card: tên, trạng thái, creator nickname nếu được phép, lần kiểm tra cuối, mặc định.
3. Action: `Kiểm tra`, `Đăng nhập lại`, `Đặt mặc định`, `Xóa`.
4. Chặn xóa khi account đang có login/check/publish job; xác nhận rõ việc xóa token/profile.
5. Khi OAuth hết hạn: thông báo “Cần kết nối lại”, không retry vô hạn.
6. Nếu Playwright được bật: cửa sổ login phải hiển thị/hand-off cho người dùng khi cần; không cố tự xử lý CAPTCHA.

UX bắt buộc: trạng thái loading/success/error gần action, focus và keyboard đầy đủ, nút tối thiểu 44px, không thông báo thành công trước khi worker xác nhận. Dùng live status cho thay đổi trạng thái nhưng không tự chuyển focus.

## 5. Luồng Philosophy → TikTok

Trên trang chi tiết Philosophy, chỉ hiển thị nút khi:

- video đúng pipeline `philosophy`;
- `StudioDemoRender.status = completed`;
- render không stale so với snapshot hiện tại;
- MP4 tồn tại, hợp lệ và đúng tỷ lệ/duration đã ghi;
- caption đã hoàn thiện và vượt validation độ dài/ký tự.

Click “Đăng TikTok” mở dialog:

- preview video và caption snapshot;
- dropdown tài khoản TikTok, mặc định chọn account mặc định nhưng cho phép đổi;
- mode `playwright`;
- privacy/interaction lấy từ creator info mới nhất;
- cảnh báo nếu đây là lần đăng lại cùng snapshot;
- xác nhận cuối cùng rồi enqueue job.

Sau khi xác nhận, hiển thị trạng thái ngay trong video detail và lịch sử publish. Cho phép hủy khi còn queued; khi trình duyệt đã gửi bài thì không giả vờ thu hồi được bài đã đăng.

## 6. Worker và adapter

### Job types/lanes

- `tiktok_login`, `tiktok_check`: lane `login`, concurrency theo account.
- `tiktok_publish`: lane `publish` mới hoặc `main` trong đợt đầu nếu registry hiện tại chưa cần tách tiến trình; đề xuất tách lane khi bắt đầu có nhiều job upload.
- Poll status có backoff giới hạn; không dùng vòng lặp vô hạn trong một job.

Handler phải:

1. Claim account lock bằng transaction/fencing token.
2. Re-read publish row, video, demo render, snapshot và quyền sở hữu.
3. Kiểm idempotency trước mỗi side effect.
4. Mở đúng persistent context và upload file từ server-side path vào TikTok Studio; không đưa path máy chủ ra client.
5. Lưu external ID và kết quả trước khi kết thúc job.
6. Phân biệt lỗi tạm thời, token hết hạn, quyền thiếu, video không hợp lệ, rate limit và lỗi cần người dùng.
7. Dọn file tạm; heartbeat, cancel, retry giới hạn và shutdown graceful.

### Playwright adapter

- Dùng Chromium persistent context/profile riêng cho từng `userId/accountId`.
- Không dùng profile mặc định của máy và không truyền cookie qua query/log.
- Page object có selector ổn định, timeout cụ thể, screenshot/log đã redaction.
- Pause để người dùng xử lý CAPTCHA/2FA/challenge; job chuyển `awaiting_user`, không lách challenge.
- Thao tác theo trạng thái UI và wait hợp lý để ổn định; không dùng sleep ngẫu nhiên hay kỹ thuật giả lập để né phát hiện.

## 7. API/server actions

Tạo service chung để cả Server Action và worker gọi, không để component gọi DB/API trực tiếp:

- `listTikTokAccounts`, `addTikTokAccount`, `reloginTikTokAccount`, `checkTikTokAccount`, `setDefaultTikTokAccount`, `deleteTikTokAccount`.
- `getTikTokCreatorInfo(accountId)`.
- `requestTikTokPublish(videoId, input)`.
- `getTikTokPublishHistory(videoId)` và `cancelTikTokPublish(publishId)`.

Mọi endpoint/action kiểm session, module access, `userId`, pipeline, snapshot eligibility, account ownership và trạng thái hợp lệ. Payload client không được tự chọn `status`, `external IDs` hoặc token.

## 8. Thứ tự triển khai

| Mã | Hạng mục | Kết quả nghiệm thu |
|---|---|---|
| T0 | Spike Playwright và chốt luồng đăng | Xác định URL/flow TikTok Studio, selector, yêu cầu login/2FA/CAPTCHA và giới hạn vận hành; không triển khai API |
| T1 | Account model + storage boundary | Migration, encryption/token policy, profile path, ownership và xóa profile có kiểm tra |
| T2 | Login/check adapter | Một account login/check thành công; nhiều account không dùng chung session; expired/restricted có trạng thái đúng |
| T3 | Settings UI | Tab TikTok, add/relogin/check/default/delete, loading/error/a11y và realtime/polling trạng thái |
| T4 | Publish domain + idempotency | Publish row tham chiếu snapshot/render bất biến; chặn stale/invalid/duplicate; test transaction/concurrency |
| T5 | Playwright publisher | Upload video + caption end-to-end bằng profile test, nhận biết thành công/thất bại/challenge, retry có giới hạn và không đăng trùng |
| T6 | Philosophy UI | Nút + dialog account dropdown, preview, caption, creator info/privacy và lịch sử publish |
| T7 | Playwright hardening | Adapter tách biệt, handoff CAPTCHA/2FA, profile isolation, không bypass challenge; test bằng fixture/mock |
| T8 | Vận hành và QA | retry/cancel/restart worker, orphan profile cleanup, log redaction, integration test DB riêng, typecheck/lint/test/build và Graphify update |

## 9. Kiểm thử và tiêu chí hoàn thành

- Unit: caption validation, status mapping, idempotency key, storage path, account rotation/lock, token expiry.
- Integration: ownership, nhiều account, concurrent login/publish cùng account, stale render, retry sau crash, external ID đã tồn tại.
- Contract/mock: selector thay đổi, login hết phiên, CAPTCHA/2FA, upload timeout, browser crash và trạng thái đăng không xác định.
- Browser/component: Settings tab, dialog, keyboard/focus, dark mode, 375/768/1440px, status transitions.
- Manual acceptance với một tài khoản test: login → check → render Philosophy → preview → publish/draft → status/history.
- Không dùng tài khoản cá nhân thật trong automated test; không đưa access token, cookie, MP4 nặng hoặc log nhạy cảm vào Git.

## 10. Rủi ro và điểm cần người dùng chốt

1. Có chấp nhận người dùng phải xử lý CAPTCHA/2FA/security challenge thủ công khi TikTok yêu cầu không?
2. Caption lấy từ trường nào của Philosophy và có cần cho phép sửa trong dialog không?
3. “Đăng video hoàn thành” nghĩa là TikTok Studio xác nhận bài đã đăng hay chỉ upload xong?
4. Có cần lịch sử publish riêng trong video detail hay thêm trang quản lý publish toàn Studio?

## 11. Trạng thái đề xuất

Đã chốt: Playwright là phương án duy nhất; API không nằm trong phạm vi.

Tiến độ triển khai ngày 2026-11-17:

- [x] T1 nền dữ liệu/storage: thêm `StudioTikTokAccount`, `StudioTikTokPublish`, migration additive và thư mục profile riêng.
- [x] T2 login/check: thêm job `tiktok_login`/`tiktok_check`, persistent Chrome profile và trạng thái `unknown/ok/expired/challenge`.
- [x] T3 Settings: thêm tab TikTok, nhiều account, add/login lại/check/default/delete.
- [x] T4 publish intent: kiểm tra render/snapshot/caption, idempotency và nút “Đăng TikTok” chỉ tạo draft intent.
- [ ] T5 Playwright publisher: **chưa làm theo yêu cầu người dùng; dừng tại đây để chốt cách đăng bài**.

Các mục T6–T8 chưa triển khai.
