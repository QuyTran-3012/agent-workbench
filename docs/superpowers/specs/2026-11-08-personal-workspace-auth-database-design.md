# Thiết kế: đăng nhập, đăng ký, phân quyền và database cho personal-workspace

Ngày: 2026-11-08. Trạng thái: **đã duyệt** 2026-11-08 (kèm các điều chỉnh của người dùng ở mục 2). App: `personal-workspace/app/` (Next.js 16, React 19, shadcn base-nova, song ngữ vi/en bằng cookie `locale`, code trong `app/src/`).

## 1. Mục đích

Hiện app chỉ có side menu 7 mục và các trang placeholder, chưa có bảng dữ liệu. Người dùng cần nhiều người cùng dùng app: ai cũng tự đăng ký được, mỗi người chỉ thấy các module được bật cho mình, một admin duy nhất (chính người dùng) quản lý người dùng và bật/tắt module cho từng người.

## 2. Người dùng đã chốt

- Nhiều người đăng nhập, mỗi người một tài khoản riêng. Ai cũng tự đăng ký được.
- Chỉ đăng nhập bằng email + mật khẩu, không có Google.
- Hai vai trò: **admin** và **user**. **Chỉ có một admin là người dùng**; không có thao tác nâng/hạ vai trò trên giao diện.
- Admin dùng được mọi module và có thêm menu **Quản lý người dùng**.
- User: admin bật/tắt từng module cho từng người. Người mới đăng ký chỉ có **Hôm nay** và **Cài đặt**.
- **Hôm nay** và **Cài đặt** luôn bật cho mọi người, admin không tắt được.
- **Tài khoản của tôi** là một mục nhỏ trong Cài đặt: tự đổi tên và mật khẩu.
- Dùng **Better Auth**.
- Lần này chưa làm xác minh email, quên mật khẩu qua email, đăng nhập Google, Workspace.

## 3. Mục tiêu, ngoài phạm vi, điều không được xảy ra

**Mục tiêu**
- Trang đăng nhập, đăng ký (vi/en, theo `personal-workspace/design-system.md`), đăng xuất.
- Schema PostgreSQL quản lý bằng Prisma migration.
- Sidebar chỉ hiện module được bật; server chặn truy cập module bị tắt, kể cả khi gõ thẳng URL.
- Trang Quản lý người dùng cho admin; trang Tài khoản của tôi trong Cài đặt.

**Ngoài phạm vi (lần này)**
- Đăng nhập Google/OAuth, xác minh email, quên mật khẩu qua email (chưa có hạ tầng gửi mail).
- Workspace/Membership trong `build-roadmap.md`: để sau, khi có dữ liệu nghiệp vụ đầu tiên.
- Nội dung thật của các module (vẫn là placeholder); các mục cài đặt khác ngoài Tài khoản của tôi.
- Triển khai production, CI, Docker.

**Không được xảy ra**
- Người dùng mở được module bị tắt bằng URL trực tiếp, hoặc gọi được hành động admin khi không phải admin.
- Có thêm admin thứ hai, hoặc admin bị khóa/hạ quyền/xóa (qua giao diện hay gọi thẳng API).
- Mật khẩu lưu dạng đọc được; secret hoặc file `.env` vào Git.

## 4. Thay đổi so với roadmap

`build-roadmap.md` Giai đoạn 1 ghi "không tự mở đăng ký đại trà" và "xác định cách khóa đăng ký công khai". Người dùng đã đổi ý: mở đăng ký, kiểm soát bằng việc mặc định chỉ bật Hôm nay và Cài đặt. Đã sửa câu đó trong roadmap (không tick).

## 5. Thiết kế

### 5.1 Công nghệ

- **PostgreSQL 17.11 cài thẳng trên Windows** (người dùng chọn; đã cài 2026-11-08): dịch vụ `postgresql-17`, cổng 5432, dữ liệu ở `D:\claude-storage-local\postgres\17\data`. Database và role `personal_workspace` (có `CREATEDB` cho shadow database của `prisma migrate dev`). `DATABASE_URL` nằm trong `app/.env` (git-ignored); `app/.env.example` không chứa secret. App chỉ phụ thuộc `DATABASE_URL`.
- **Prisma ORM 8** theo skill `prisma-orm-setup` (quyết định của Claude): khóa phiên bản chính xác, chạy `prisma skills sync` rồi đọc `prisma-8/SKILL.md` trước khi viết schema. Nếu Better Auth chưa chạy với Prisma 8 thì dùng Prisma 7 và ghi lý do vào `memory.md`.
- **Better Auth** (người dùng chọn): email + mật khẩu (băm sẵn), phiên lưu trong database, cookie httpOnly, giới hạn tần suất, Prisma adapter, plugin `admin` (khóa tài khoản, đặt mật khẩu hộ). Không tự viết phần mật mã.

### 5.2 Bảng dữ liệu

Tên bảng, cột viết thường snake_case (Prisma `@@map`/`@map`), thời gian `timestamptz`, chuỗi `text`, index mọi khóa ngoại (theo skill `supabase-postgres-best-practices`). ID dạng text do Better Auth sinh (quyết định của Claude: bảng nhỏ; giữ mặc định thư viện để adapter chạy đúng).

| Bảng | Cột chính | Ghi chú |
|---|---|---|
| `users` | `id`, `email` (unique, lưu chữ thường), `name`, `email_verified`, `role` (`admin`/`user`, mặc định `user`, có check constraint), `banned`, `ban_reason`, `ban_expires`, `created_at`, `updated_at` | Bảng user của Better Auth + cột của plugin admin. Thêm unique index một phần `on users (role) where role = 'admin'` để database cũng chặn admin thứ hai |
| `sessions` | `id`, `user_id` → users (cascade), `token` (unique), `expires_at`, `ip_address`, `user_agent`, `impersonated_by`, `created_at`, `updated_at` | Index `user_id` |
| `accounts` | `id`, `user_id` → users (cascade), `provider_id` (`credential`), `account_id`, `password` (hash), `created_at`, `updated_at` | Mật khẩu chỉ nằm ở đây. Index `user_id` |
| `verifications` | `id`, `identifier`, `value`, `expires_at`, … | Better Auth cần; lần này chưa dùng nhiều |
| `user_modules` | `user_id` → users (cascade), `module` (text), `created_at`; khóa chính (`user_id`, `module`) | Có dòng = module được bật. Không có dòng = tắt |

Danh sách module hợp lệ lấy từ `navItems` trong `app/src/lib/nav.ts`. Module bật/tắt được: `ai-engineer`, `youtube`, `ai-studio`, `calendar`, `resources`. Database không giữ bảng danh mục module; server kiểm tra giá trị `module` thuộc danh sách này trước khi ghi.

### 5.3 Quy tắc quyền

- **Hôm nay** (`/`) và **Cài đặt** (`/settings`, gồm Tài khoản của tôi) luôn mở cho mọi người đã đăng nhập; không có dòng trong `user_modules`, admin không tắt được.
- Năm module còn lại mặc định tắt với user mới.
- Admin thấy và mở được mọi module, không cần dòng trong `user_modules`.
- Một hàm server duy nhất (ví dụ `canAccess(user, slug)`) quyết định quyền; sidebar và trang module đều gọi nó. Trang module bị tắt trả 404 (quyết định của Claude).
- Tài khoản bị khóa (`banned`) không đăng nhập được; phiên đang có bị hủy khi khóa.
- **Một admin duy nhất:** không có nâng/hạ vai trò trên giao diện. Chặn bằng hook của Better Auth các endpoint có sẵn `/api/auth/admin/*` có thể đổi vai trò, tạo user admin, hoặc khóa/xóa/đặt lại tài khoản admin; trả mã lỗi ổn định kèm thông báo theo ngôn ngữ đang chọn. Unique index ở mục 5.2 là lớp chặn cuối.

### 5.4 Màn hình và route

| Route | Ai vào | Nội dung |
|---|---|---|
| `/sign-in` | Chưa đăng nhập | Email, mật khẩu, nút đăng nhập, link sang đăng ký |
| `/sign-up` | Chưa đăng nhập | Tên, email, mật khẩu (tối thiểu 8 ký tự), nhập lại mật khẩu |
| `/` và các module | Đã đăng nhập | Như hiện tại, sidebar lọc theo quyền |
| `/settings` | Đã đăng nhập | Trang Cài đặt có menu nhỏ bên trong; lần này chỉ có mục Tài khoản của tôi |
| `/settings/account` | Đã đăng nhập | Đổi tên; đổi mật khẩu (mật khẩu hiện tại, mật khẩu mới, nhập lại) |
| `/user-management` | Admin | Bảng người dùng: tên, email, vai trò, trạng thái, ngày tạo. Mỗi user thường: bật/tắt từng module, khóa/mở khóa, đặt mật khẩu mới hộ |

- Route group: `(auth)` cho đăng nhập/đăng ký (bố cục giữa màn hình, không sidebar, có nút đổi ngôn ngữ); `(app)` cho phần có sidebar. Layout gốc chỉ giữ font, `lang`, provider.
- Chưa đăng nhập vào trang trong `(app)` → chuyển về `/sign-in`. Đã đăng nhập mà vào `/sign-in`, `/sign-up` → về `/`. `proxy.ts` của Next 16 chỉ kiểm tra có cookie phiên để chuyển hướng nhanh; kiểm tra thật nằm ở server (layout/page/server action).
- Footer sidebar: tên người dùng, nút đăng xuất, nút đổi ngôn ngữ đang có.
- Code đặt theo cấu trúc `app/src/` (mục 4 design-architecture.md): quyền và bật/tắt module ở `src/modules/access/`, Prisma client và cấu hình Better Auth ở `src/server/`, schema ở `app/prisma/`.
- Mọi chữ mới thêm vào `src/lib/i18n.ts` cho cả vi và en. Lỗi form hiện dưới ô nhập; khi đăng nhập sai chỉ báo chung "Email hoặc mật khẩu không đúng".

### 5.5 Admin duy nhất

Người dùng tự đăng ký tài khoản của mình rồi chạy `npm run admin:promote -- <email>`. Script từ chối nếu đã có admin (quyết định của Claude). Seed dev (`prisma db seed`) chỉ tạo một user thường mẫu, mật khẩu lấy từ `.env`, chỉ dùng ở local.

## 6. Kiểm tra khi xong

- `npm run typecheck`, `npm run lint`, `npm run build` qua.
- Test tự động cho `canAccess`, quy tắc một admin (hook chặn, script promote) và đổi mật khẩu.
- Kiểm tra tay trên trình duyệt: đăng ký → chỉ thấy Hôm nay và Cài đặt; gõ `/youtube` → 404; admin bật YouTube → user thấy sau khi tải lại; khóa user → bị đăng xuất; đổi tên/mật khẩu trong Tài khoản của tôi; đổi vi/en trên trang đăng nhập; giao diện mobile.
- Ghi lệnh mới (migrate, seed, admin:promote) vào `personal-workspace/AGENTS.md`.

## 7. Để builder tự quyết

Cách chia component, dùng server action hay route handler cho thao tác admin, thư viện validate form (ưu tiên thứ đã có), giao diện chi tiết trong khuôn khổ design-system.md, thời hạn phiên (mặc định của Better Auth), cách bố trí menu nhỏ trong Cài đặt.
