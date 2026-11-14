# Bảo mật

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

> Đây là review tĩnh: đọc code, schema, cấu hình trong repo. Không chạy app, không thử khai thác, không đọc file `.env` thật. `.env.example` bị deny rule của harness chặn nên không đọc được; tên biến bên dưới lấy từ code.

## Hiện trạng ngắn

- Đăng nhập email/mật khẩu bằng Better Auth 1.7.18, đăng ký công khai (spec `docs/superpowers/specs/2026-11-08-personal-workspace-auth-database-design.md`) **[Tài liệu]** **[Code]**.
- Phân quyền theo module (`canAccess`), một admin duy nhất, kiểm ở từng server action và route; proxy chỉ chuyển hướng khi thiếu cookie **[Code]**.
- Dữ liệu tách theo owner bằng `userId`/`ownerId` trong truy vấn. Không dùng Row Level Security của PostgreSQL **[Code]**.
- Key AI mã hóa AES-256-GCM. Không thấy `dangerouslySetInnerHTML`, không thấy SQL ghép chuỗi từ input người dùng **[Code]**.
- App chỉ chạy local/LAN; chưa có production **[Tài liệu]** (`context.md`).

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Authentication | Xác định bạn là ai (đăng nhập). |
| Authorization | Bạn được làm gì (quyền). |
| IDOR | Đổi id trong URL để xem dữ liệu người khác. Chặn bằng lọc theo owner. |
| CSRF | Trang khác lừa trình duyệt gửi request kèm cookie của bạn. |
| XSS | Chèn script vào trang người khác xem. |
| SSRF | Bắt server gọi tới địa chỉ nội bộ do kẻ tấn công chọn. |
| Trust boundary | Chỗ dữ liệu không tin cậy đi vào hệ thống. |

## Xác thực và phiên

| Thiết lập | Giá trị | Nguồn |
|---|---|---|
| Mật khẩu | 8–128 ký tự | `server/auth.ts` `emailAndPassword` |
| Rate limit | Bật ngoài test, lưu trong bộ nhớ, 100 req/60 s; `sign-in/email` 10, `sign-up/email` 5, `change-password` 5 | `server/auth.ts` |
| Cookie cache phiên | Tắt: mỗi request đọc phiên từ DB | `server/auth.ts` |
| User mới | Hook ép `role = "user"`, `banned = false`, email chữ thường | `databaseHooks.user.create.before` |
| Origin tin cậy | `trustedOrigins: trustedLanOrigins` (đang sửa trong working tree) | `server/auth.ts` |
| Proxy | Chỉ kiểm có cookie phiên (`getSessionCookie`), không kiểm phiên hợp lệ; bỏ qua `/api/*` | `src/proxy.ts` |

Tất cả **[Code]**.

- `personal-workspace/memory.md` (2026-11-08) ghi "proxy xác thực phiên thật thay vì chỉ xem cookie" **[Tài liệu]**, còn `proxy.ts` hiện chỉ xem cookie **[Code]**. Phiên thật được kiểm ở layout và từng action (`getSessionUser`), nên không thành lỗ hổng. Đã sửa câu trong memory ngày 2026-11-14.
- Rate limit lưu trong bộ nhớ: khởi động lại server là mất bộ đếm, và chạy nhiều instance thì mỗi instance đếm riêng **[Suy luận]**.

## Phân quyền

1. **Vai trò**: `admin` hoặc `user` (CHECK), tối đa một admin (partial unique `users_single_admin`). Chỉ cấp admin bằng `npm run admin:promote -- <email>`, lệnh này từ chối khi đã có admin. Không có UI đổi vai trò **[Code]** **[Tài liệu]**.
2. **Module**: `canAccess(user, slug)` (`modules/access/can-access.ts`). Route admin chỉ cho admin; `ALWAYS_ON` (Today, Settings) cho mọi người; module bật được (roadmap, tasks, youtube, resources) cho admin hoặc user có dòng `UserModule` **[Code]**.
3. **Guard theo khu**: `getStudioUser()` (`studio/access.ts:10`), `getTasksUser()` (`tasks/access.ts:21`), `authorizePromptsRead()` và quyền admin prompts (`prompts/access.ts`). Trả `null` hoặc Result lỗi **[Code]**.
4. **Owner**: mọi truy vấn Studio, Tasks, API key lọc theo `userId`/`ownerId`, ví dụ `findFirst({ where: { id, userId } })`. Route file trả **404** khi không phải owner để không lộ id **[Code]**.
5. **Kho prompt** là dữ liệu chung, không theo owner; quyền đọc theo module `resources`, quyền chạy crawl/sửa theo admin **[Code]** **[Suy luận]** cho chi tiết từng action.

Có test chặn rò dữ liệu chéo user ở Studio (`studio/isolation.integration.test.ts`) và chặn rò key (`no-key-leak` test) **[Code]**. Chưa có test quét mọi server action để chắc mỗi cái đều có guard.

## Secret và biến môi trường

Chỉ ghi tên và vai trò, không có giá trị.

| Biến | Vai trò | Nguồn |
|---|---|---|
| `DATABASE_URL` | Chuỗi kết nối DB dev/prod | `server/db.ts`, `prisma.config.ts` |
| `DATABASE_URL_TEST` | DB test `personal_workspace_test` | `tests/setup.ts` |
| `BETTER_AUTH_SECRET` | Ký phiên; ít nhất 32 ký tự | `server/auth.ts`, compose (`:?` bắt buộc) |
| `BETTER_AUTH_URL` | URL gốc của app | `server/auth.ts`, compose |
| `API_SECRET_KEY`, `STUDIO_SECRET_KEY` | Khóa chủ mã hóa key AI (base64, kiểm độ dài); dùng `API_SECRET_KEY` trước | `api-keys/secret.ts:10`, `studio/secret.ts` |
| `STUDIO_AI_API_KEY`, `OPENAI_API_KEY` | Chỉ trong script thử `scripts/test-ai-key.ts` | script |
| `SEED_USER_PASSWORD` | Mật khẩu user seed local | `prisma/seed.ts` |
| `STUDIO_STORAGE_DIR` | Thư mục file Studio ngoài git | `studio/storage.ts` |
| `MUSE_PYTHON_BIN`, `PYTHON_BIN` | Python chạy Muse CLI | `studio/muse/python-bridge.ts` |
| `PROMPT_*` (khoảng 13 biến: data root, media root, crawler Python, poll interval, concurrency, scheduler, browser profile, worker disabled…) | Cấu hình crawl | `modules/prompts/`, `worker/prompts-main.ts`, `dev-local.bat` |
| `NEXT_BUILD_DIR`, `NODE_ENV` | Build, chế độ chạy | `next.config.ts`, seed |

**[Code]**. `personal-workspace/AGENTS.md` chỉ liệt kê năm biến đầu (DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, DATABASE_URL_TEST, SEED_USER_PASSWORD) **[Tài liệu]**; khóa mã hóa và các biến `PROMPT_*` chưa có trong tài liệu, và `.env.example` chưa xác minh được.

Rủi ro đã thấy:

- **Tiến trình con nhận toàn bộ env.** `buildSubprocessEnv` (`studio/muse/python-bridge.ts:109-125`) trả `{ ...process.env, PYTHONPATH… }`, nên Python Muse thấy `DATABASE_URL`, `BETTER_AUTH_SECRET`, khóa chủ mã hóa **[Code]**. Python Muse là code của repo, không phải code AI sinh, nên chưa trái rule "AI-generated code runs … with no secrets", nhưng một dependency Python bị chiếm quyền sẽ đọc được hết **[Suy luận]**. **[Đề xuất]** chỉ truyền danh sách biến cần (PATH, SYSTEMROOT, TEMP, PYTHON*).
- **Compose** đặt sẵn mật khẩu DB mặc định có ghi chú là lối tắt local; cổng DB không publish ra ngoài **[Code]**. Không dùng file này cho máy có người khác truy cập.
- **Đổi khóa chủ** làm mọi key đã lưu không giải mã được; chưa có luồng xoay khóa **[Suy luận]**.

## Ranh giới tin cậy và kiểm input

| Điểm vào | Kiểm | Bằng chứng |
|---|---|---|
| Form/server action | Guard + kiểm trường thủ công hoặc zod | [software-design.md](software-design.md#kiểm-tra-dữ-liệu-validation-nằm-ở-đâu) |
| REST Tasks | zod `.strict()`, `expectedVersion` | `tasks/validation.ts` |
| Upload ảnh | Magic bytes + 5 MB (`studio/assets.ts` `sniffImage`); avatar chỉ data URL png/jpeg/webp có giới hạn độ dài | `studio/assets.ts`, `account/` |
| Base URL provider AI | Provider YouTube khóa cứng endpoint Google để chống SSRF **[Tài liệu]** (`personal-workspace/memory.md` 2026-11-13); test kết nối nằm trong `api-keys/testing.ts` (`node:dns/promises`) | **[Chưa xác minh]** việc chặn IP nội bộ cho provider khác |
| Dữ liệu crawl từ web | zod ở giao thức IPC, chuẩn hóa trước khi lưu | `prompts/jobs/protocol.ts`, `data/normalize.ts` |
| Demo AI Office | admin, giới hạn độ dài, URL cố định `https://modelapi.vn/...` | `access/ai-office-demo-action.ts` |
| Iframe knowledge graph | admin, CSP, `sandbox`, `nosniff` | `app/api/admin/knowledge-graph/route.ts` |

## CSRF, XSS, injection, upload, rate limit

- **CSRF**: server action của Next kiểm `Origin` khớp host; Better Auth kiểm `trustedOrigins` **[Suy luận]** từ hành vi framework, chưa thử. REST Tasks dùng cookie: phụ thuộc thuộc tính `SameSite` của cookie Better Auth **[Chưa xác minh]**.
- **XSS**: React tự escape; không có `dangerouslySetInnerHTML` **[Code]**. Nội dung prompt crawl từ web được hiển thị dạng text **[Suy luận]**. Không có CSP toàn cục (`next.config.ts` không đặt header bảo mật), chỉ route knowledge graph có CSP **[Code]**.
- **SQL injection**: Prisma tham số hóa. SQL thô duy nhất đáng chú ý là `$executeRawUnsafe("SELECT pg_notify($1, $2)", …)` có tham số (`realtime/postgres-notifier.ts`); `LISTEN` dùng hằng `REALTIME_PG_CHANNEL` **[Code]**.
- **Command injection**: Python được spawn với danh sách tham số, không qua shell **[Suy luận]** (chưa đọc hết mọi chỗ spawn).
- **Path traversal**: file phục vụ theo id trong DB, đường dẫn lấy từ bản ghi; dọn profile Muse kiểm đường dẫn con thật trước `fs.rm` **[Tài liệu]** (`memory.md` 2026-11-11).
- **Rate limit**: chỉ cho route auth. Server action tốn tiền (gọi AI, crawl, render) chưa có giới hạn tần suất riêng **[Code]**.
- **LAN**: `allowedDevOrigins` mở cho `192.168.*.*`, `10.*.*.*`, `172.*.*.*` (`next.config.ts`, working tree) **[Code]**. Ai cùng mạng mở được trang đăng nhập; đăng ký công khai nên họ tạo được tài khoản (chỉ thấy Today/Settings cho tới khi admin cấp module).

## Kịch bản đe dọa

| # | Kịch bản | Chặn bởi | Còn hở |
|---|---|---|---|
| 1 | User A đổi id trong `/api/studio/clips/[id]` để xem clip của B | `getStudioUser` + lọc `userId`, trả 404 | — |
| 2 | Người lạ trong LAN đăng ký rồi gọi server action Studio | `canAccess` cần `UserModule` youtube | Phụ thuộc mọi action có guard |
| 3 | Đoán mật khẩu admin | Rate limit 10/60 s cho sign-in | Bộ đếm mất khi restart |
| 4 | Agent giả gọi `/api/tasks` | Cần cookie phiên thật của owner | Cookie bị lộ thì có toàn quyền Tasks của owner |
| 5 | Prompt crawl chứa `<script>` | React escape, không có HTML thô | Không có CSP làm lớp thứ hai |
| 6 | Dependency Python bị chiếm quyền | — | Thấy toàn bộ env (xem trên) |
| 7 | Bấm tạo video liên tục để đốt quota AI | Cần quyền youtube | Không giới hạn tần suất |
| 8 | Lộ backup DB | Key AI mã hóa | Backup chứa hash mật khẩu, phiên, dữ liệu; khóa chủ nằm trong `.env` nên phải cất riêng (runbook có nhắc) |

## Khoảng trống và đề xuất

| Ưu tiên | Việc | Lý do |
|---|---|---|
| P1 | Lọc env cho tiến trình con Python | Giảm thứ bị lộ nếu Python bị chiếm |
| P2 | Header bảo mật toàn cục (CSP cơ bản, `X-Content-Type-Options`, `Referrer-Policy`) trong `next.config.ts` | Lớp thứ hai cho XSS |
| P2 | Test quét: mọi export trong file `"use server"` gọi guard | Bắt action mới quên guard |
| P2 | Ghi đủ biến môi trường vào `personal-workspace/AGENTS.md` | Người mới cài không thiếu khóa mã hóa |
| P3 | Rate limit cho action gọi AI/render | Khi có nhiều người dùng |
| P3 | **[Đã sửa 2026-11-14]** Sửa dòng memory về proxy | Tài liệu lệch code |

## Bài học và câu hỏi tự kiểm tra

Bài học: proxy chỉ là lớp tiện lợi (chuyển hướng sớm). Lớp bảo mật thật là guard và lọc owner trong từng điểm vào, nên mỗi action mới đều phải tự làm việc đó.

1. Vì sao proxy bỏ qua `/api/*`, và điều đó có nguy hiểm không?
2. Nếu bật `session.cookieCache`, admin ban một user thì user đó còn dùng được bao lâu?
3. Kẻ tấn công có `BETTER_AUTH_SECRET` làm được gì? Có `API_SECRET_KEY` thì sao?
4. Thêm một provider AI cho phép nhập base URL tùy ý. Bạn cần chặn gì để tránh SSRF?
