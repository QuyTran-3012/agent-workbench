# Đăng nhập, phân quyền và database: kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đăng ký/đăng nhập email + mật khẩu, một admin duy nhất bật/tắt module cho từng user, Cài đặt có Tài khoản của tôi, dữ liệu trong PostgreSQL qua Prisma.

**Architecture:** Better Auth (Prisma adapter, plugin `admin`) lo mật khẩu, phiên, khóa tài khoản; route `/api/auth/[...all]`. Quyền module là code của dự án ở `src/modules/access/` (bảng `user_modules` + hàm thuần `canAccess`), được gọi từ layout `(app)`, trang module và server action. Hook `before` của Better Auth chặn mọi endpoint admin có thể tạo admin thứ hai hoặc đụng tới tài khoản admin.

**Tech Stack:** Next.js 16.4.4 (App Router, `src/`), React 19, TypeScript, Prisma ORM 8 (dự phòng 7), Better Auth, PostgreSQL 17.11 local, Vitest, shadcn base-nova.

**Spec:** `docs/superpowers/specs/2026-11-08-personal-workspace-auth-database-design.md`

**Kết quả thực hiện 2026-11-08:** đã triển khai theo subagent-driven, dùng fallback Prisma7.10.1 + Better Auth1.7.18. Xem [báo cáo triển khai và kiểm chứng](2026-11-08-personal-workspace-auth-progress.md). Checklist dưới đây giữ bước kế hoạch chi tiết; trạng thái nghiệm thu thực tế theo báo cáo, không đồng nghĩa đã commit hoặc được người dùng xác nhận từng mục roadmap.

## Global Constraints

- Mọi lệnh chạy trong `personal-workspace/app/`, Git Bash, sau `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"`.
- Khóa phiên bản chính xác mọi gói mới (`npm i -E`); không dùng `latest` trôi.
- Bảng/cột snake_case qua `@@map`/`@map`; `timestamptz` (`@db.Timestamptz(6)`); index mọi khóa ngoại.
- Module luôn mở: `""` (Hôm nay) và `settings`. Module bật/tắt được: `ai-engineer`, `youtube`, `ai-studio`, `calendar`, `resources`.
- Chỉ một admin; không có giao diện đổi vai trò.
- Mật khẩu tối thiểu 8 ký tự. Đăng nhập sai chỉ báo "Email hoặc mật khẩu không đúng" / "Incorrect email or password".
- Mọi chữ hiển thị mới có cả vi và en trong `src/lib/i18n.ts`.
- Trang module bị tắt hoặc không tồn tại → `notFound()`.
- Không in, không commit `.env`, mật khẩu, secret. Không đọc `D:\claude-storage-local\postgres\superuser.secret` ra màn hình.
- **Không commit/push khi người dùng chưa yêu cầu.** Mỗi task kết thúc bằng bước "Checkpoint": chạy kiểm tra, báo kết quả, không commit. Trước lần commit đầu tiên phải xử lý `.git` lồng trong `app/` (hỏi người dùng).
- Hỏi người dùng trước mọi lệnh xóa dữ liệu (`prisma migrate reset`, `db push --force-reset`, `drop`).
- Import thẳng từng file, không tạo `index.ts` gom export.

## Review Focus

- Email khác hoa/thường hoặc có khoảng trắng khi đăng ký và đăng nhập (`" A@x.com"` rồi `"a@x.com"`) → cùng một tài khoản, đăng nhập được. Test ở Task 5.
- User thường gọi thẳng server action admin (không qua giao diện) → bị từ chối `FORBIDDEN`, dữ liệu không đổi. Test ở Task 7.
- Giá trị module lạ (`"admin"`, `""`, `"settings"`) gửi vào thao tác bật/tắt → bị từ chối, không ghi dòng nào. Test ở Task 2.
- User bị khóa khi đang mở app → lần tải trang kế tiếp bị chuyển về `/sign-in`, không đăng nhập lại được. Test ở Task 7 (kiểm tra tay).
- Đổi mật khẩu với mật khẩu hiện tại sai → báo lỗi dưới ô, mật khẩu cũ vẫn dùng được. Test ở Task 6.

---

### Task 1: Prisma, Better Auth và schema

**Files:**
- Modify: `package.json` (gói, script `db:*`, khối `prisma.seed` nếu bản Prisma dùng)
- Create: `prisma/schema.prisma` (hoặc vị trí `prisma orm init` tạo), `prisma/migrations/*`, `prisma.config.ts` nếu Prisma 8 cần
- Create: `src/server/db.ts`, `src/server/auth.ts`, `src/app/api/auth/[...all]/route.ts`
- Modify: `.env` (thêm `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=http://localhost:3010`), `.env.example` (tên biến, không giá trị thật)

**Interfaces:**
- Produces: `prisma` (PrismaClient dùng chung, một instance, giữ trên `globalThis` khi dev) từ `@/server/db`; `auth` (instance `betterAuth`) từ `@/server/auth`; type `SessionUser = { id: string; name: string; email: string; role: "admin" | "user"; banned: boolean | null }`.
- Prisma models: `User` (`@@map("users")`), `Session`, `Account`, `Verification`, `UserModule { userId String; module String; createdAt DateTime; @@id([userId, module]); @@map("user_modules") }`.

- [ ] **Step 1:** Đọc `personal-workspace/.claude/skills/prisma-orm-setup/SKILL.md` mục 3–4. Kiểm tra Better Auth (bản ổn định mới nhất, ghi số bản) có hỗ trợ Prisma 8 trong tài liệu adapter. Không hỗ trợ → chọn Prisma 7 mới nhất, ghi lý do vào `personal-workspace/memory.md`.
- [ ] **Step 2:** Cài `prisma`, `@prisma/client` (cùng bản), `better-auth` bằng `npm i -E`. Prisma 8: `npx prisma orm init --yes --target postgres --authoring psl`, giữ `DATABASE_URL` hiện có; `npx prisma skills sync`; đọc `prisma-8/SKILL.md` vừa sync.
- [ ] **Step 3:** Viết `src/server/auth.ts`: `betterAuth({ database: prismaAdapter(prisma, { provider: "postgresql" }), emailAndPassword: { enabled: true, minPasswordLength: 8 }, plugins: [admin(), nextCookies()] })` (`nextCookies` để cuối). Route handler: `export const { GET, POST } = toNextJsHandler(auth)`.
- [ ] **Step 4:** Sinh model bằng `npx @better-auth/cli@<bản khớp better-auth> generate`, rồi sửa schema: `@@map`/`@map` snake_case, `@db.Timestamptz(6)`, `@@index([userId])` cho Session/Account, thêm `UserModule` (quan hệ `onDelete: Cascade`, `@@index` không cần vì `userId` đứng đầu khóa chính).
- [ ] **Step 5:** `npx prisma migrate dev --name auth_init --create-only`. Thêm cuối file SQL:
  ```sql
  alter table users add constraint users_role_check check (role in ('admin', 'user'));
  create unique index users_single_admin on users (role) where role = 'admin';
  ```
  Rồi `npx prisma migrate dev`.
- [ ] **Step 6: Kiểm tra.** `npx prisma migrate status` → "Database schema is up to date". `"/c/Program Files/PostgreSQL/17/bin/psql.exe" "$DATABASE_URL" -c '\dt'` (đọc URL từ `.env` không in ra) liệt kê `users, sessions, accounts, verifications, user_modules, _prisma_migrations`. `npm run typecheck && npm run build` qua.
- [ ] **Step 7: Checkpoint.**

### Task 2: Vitest và quyền module

**Files:**
- Modify: `package.json` (`vitest` bản khóa, script `"test": "vitest run"`)
- Create: `vitest.config.ts` (alias `@` → `./src`), `src/modules/access/modules.ts`, `src/modules/access/can-access.ts`, `src/modules/access/user-modules.ts`
- Test: `src/modules/access/can-access.test.ts`

**Interfaces:**
- Consumes: `prisma` từ `@/server/db`; `navItems` từ `@/lib/nav`.
- Produces:
  - `ALWAYS_ON: readonly string[] = ["", "settings"]`, `TOGGLEABLE: readonly string[]` (các slug còn lại trong `navItems`), `isToggleable(slug: string): boolean` trong `modules.ts`.
  - `canAccess(user: { role: string; modules: string[] }, slug: string): boolean` trong `can-access.ts` (thuần, không gọi DB).
  - `getEnabledModules(userId: string): Promise<string[]>`, `setModule(userId: string, slug: string, enabled: boolean): Promise<void>` (ném `Error("INVALID_MODULE")` khi `!isToggleable(slug)`) trong `user-modules.ts`.

- [ ] **Step 1: Test thất bại**
  ```ts
  test("user mới chỉ vào được Hôm nay và Cài đặt", () => {
    const u = { role: "user", modules: [] };
    expect(canAccess(u, "")).toBe(true);
    expect(canAccess(u, "settings")).toBe(true);
    expect(canAccess(u, "youtube")).toBe(false);
  });
  test("user vào được module đã bật", () => expect(canAccess({ role: "user", modules: ["youtube"] }, "youtube")).toBe(true));
  test("admin vào mọi module", () => expect(canAccess({ role: "admin", modules: [] }, "ai-studio")).toBe(true));
  test("slug lạ luôn bị chặn, kể cả admin", () => expect(canAccess({ role: "admin", modules: [] }, "khong-co")).toBe(false));
  test("chỉ module bật/tắt được mới hợp lệ", () => {
    expect(isToggleable("youtube")).toBe(true);
    for (const s of ["", "settings", "admin", "user-management"]) expect(isToggleable(s)).toBe(false);
  });
  ```
- [ ] **Step 2:** `npm test` → FAIL (chưa có module).
- [ ] **Step 3:** Viết `modules.ts`, `can-access.ts`, `user-modules.ts` theo Interfaces. `setModule` dùng `upsert` khi bật, `deleteMany` khi tắt.
- [ ] **Step 4:** `npm test` → PASS. `npm run typecheck && npm run lint` qua.
- [ ] **Step 5: Checkpoint.**

### Task 3: Chặn admin thứ hai và bảo vệ tài khoản admin

**Files:**
- Create: `src/modules/access/admin-guard.ts`
- Modify: `src/server/auth.ts` (thêm `hooks.before`)
- Test: `src/modules/access/admin-guard.test.ts`

**Interfaces:**
- Produces: `guardAdminEndpoint(path: string, body: { role?: unknown; userId?: unknown }, targetRole: string | null): "OK" | "ROLE_CHANGE_FORBIDDEN" | "ADMIN_PROTECTED"` (thuần). `targetRole` là vai trò hiện tại của `body.userId` (hook tra DB rồi truyền vào; `null` khi không có `userId`).
- Quy tắc: `/admin/set-role` → luôn `ROLE_CHANGE_FORBIDDEN`. `/admin/create-user` hoặc `/admin/update-user` mà `body.role` hay `body.data?.role` có giá trị và khác `"user"` → `ROLE_CHANGE_FORBIDDEN`. Các path `/admin/ban-user`, `/admin/remove-user`, `/admin/set-user-password`, `/admin/impersonate-user`, `/admin/revoke-user-session`, `/admin/revoke-user-sessions`, `/admin/update-user` với `targetRole === "admin"` → `ADMIN_PROTECTED`. Còn lại `OK`.

- [ ] **Step 1: Test thất bại**
  ```ts
  test("không đổi vai trò được", () => expect(guardAdminEndpoint("/admin/set-role", { userId: "u1", role: "admin" }, "user")).toBe("ROLE_CHANGE_FORBIDDEN"));
  test("không tạo user admin", () => expect(guardAdminEndpoint("/admin/create-user", { role: "admin" }, null)).toBe("ROLE_CHANGE_FORBIDDEN"));
  test("tạo user thường được", () => expect(guardAdminEndpoint("/admin/create-user", { role: "user" }, null)).toBe("OK"));
  test("không khóa admin", () => expect(guardAdminEndpoint("/admin/ban-user", { userId: "a" }, "admin")).toBe("ADMIN_PROTECTED"));
  test("không đặt mật khẩu hộ admin", () => expect(guardAdminEndpoint("/admin/set-user-password", { userId: "a" }, "admin")).toBe("ADMIN_PROTECTED"));
  test("khóa user thường được", () => expect(guardAdminEndpoint("/admin/ban-user", { userId: "u" }, "user")).toBe("OK"));
  test("endpoint khác không bị ảnh hưởng", () => expect(guardAdminEndpoint("/sign-in/email", {}, null)).toBe("OK"));
  ```
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết `guardAdminEndpoint`. Trong `auth.ts`: `hooks: { before: createAuthMiddleware(async (ctx) => { if (!ctx.path.startsWith("/admin/")) return; ... targetRole từ prisma.user.findUnique; kết quả khác "OK" → throw new APIError("FORBIDDEN", { message: code }) }) }`.
- [ ] **Step 4:** `npm test` → PASS; typecheck, lint qua.
- [ ] **Step 5: Checkpoint.**

### Task 4: Script admin:promote và seed

**Files:**
- Create: `scripts/promote-admin.ts`, `src/modules/access/promote.ts`, `prisma/seed.ts`
- Modify: `package.json` (`tsx` bản khóa; `"admin:promote": "tsx scripts/promote-admin.ts"`; seed theo cách bản Prisma đã chọn), `.env` (`DATABASE_URL_TEST`, `SEED_USER_PASSWORD`), `.env.example`
- Test: `src/modules/access/promote.test.ts` (chạy trên database `personal_workspace_test`)

**Interfaces:**
- Produces: `promoteToAdmin(db: PrismaClient, email: string): Promise<"OK" | "NOT_FOUND" | "ADMIN_EXISTS">` (chuẩn hóa `email.trim().toLowerCase()`; có admin rồi → `ADMIN_EXISTS`, kể cả khi chính email đó). Script in thông báo tiếng Việt theo kết quả, mã thoát 0 chỉ khi `OK`.

- [ ] **Step 1:** Tạo database test: dùng psql với superuser (đọc mật khẩu từ file secret vào `PGPASSWORD`, không in) `create database personal_workspace_test owner personal_workspace;`, thêm `DATABASE_URL_TEST` vào `.env`, chạy `DATABASE_URL=$DATABASE_URL_TEST npx prisma migrate deploy`.
- [ ] **Step 2: Test thất bại** (mỗi test xóa sạch `users` của DB test trong `beforeEach`; file test tự bỏ qua nếu thiếu `DATABASE_URL_TEST`):
  ```ts
  test("nâng user thành admin", async () => { await mkUser("a@x.com"); expect(await promoteToAdmin(db, " A@x.com ")).toBe("OK"); expect((await db.user.findUnique({ where: { email: "a@x.com" } }))?.role).toBe("admin"); });
  test("email không tồn tại", async () => expect(await promoteToAdmin(db, "none@x.com")).toBe("NOT_FOUND"));
  test("đã có admin thì từ chối", async () => { await mkUser("a@x.com", "admin"); await mkUser("b@x.com"); expect(await promoteToAdmin(db, "b@x.com")).toBe("ADMIN_EXISTS"); });
  test("database chặn admin thứ hai", async () => { await mkUser("a@x.com", "admin"); await expect(mkUser("b@x.com", "admin")).rejects.toThrow(); });
  ```
- [ ] **Step 3:** `npm test` → FAIL.
- [ ] **Step 4:** Viết `promote.ts` (đọc + update trong `db.$transaction`), `scripts/promote-admin.ts`, `prisma/seed.ts` (tạo user thường `user@example.test` qua `auth.api.signUpEmail` với `SEED_USER_PASSWORD`; bỏ qua nếu đã có).
- [ ] **Step 5:** `npm test` → PASS. Chạy seed một lần trên DB dev; `npm run admin:promote -- khong-co@x.com` → báo không tìm thấy, mã thoát khác 0.
- [ ] **Step 6: Checkpoint.**

### Task 5: Route group, trang đăng nhập/đăng ký, proxy

**Files:**
- Move: `src/app/page.tsx`, `src/app/[module]/` → `src/app/(app)/`; tạo `src/app/(app)/layout.tsx` (sidebar chuyển từ `src/app/layout.tsx` sang)
- Modify: `src/app/layout.tsx` (chỉ font, `lang`, `ThemeProvider`, `TooltipProvider`)
- Create: `src/app/(auth)/layout.tsx`, `src/app/(auth)/sign-in/page.tsx`, `src/app/(auth)/sign-up/page.tsx`, `src/components/auth/sign-in-form.tsx`, `src/components/auth/sign-up-form.tsx`, `src/components/language-switch.tsx` (tách nút đổi ngôn ngữ khỏi sidebar để dùng lại), `src/lib/auth-client.ts`, `src/server/session.ts`, `src/proxy.ts`
- Modify: `src/lib/i18n.ts`, `src/components/app-sidebar.tsx`
- Thêm component shadcn cần (`label`, `card` nếu dùng) bằng CLI shadcn.

**Interfaces:**
- Consumes: `auth` (`@/server/auth`), `prisma`.
- Produces:
  - `authClient = createAuthClient({ plugins: [adminClient()] })` trong `@/lib/auth-client`.
  - `getSessionUser(): Promise<SessionUser | null>` và `requireUser(): Promise<SessionUser>` (không có phiên → `redirect("/sign-in")`) trong `@/server/session`, dùng `auth.api.getSession({ headers: await headers() })`, bọc `cache()` của React.
  - `proxy.ts`: có cookie phiên (`getSessionCookie` của `better-auth/cookies`) mà vào `/sign-in|/sign-up` → `/`; không có cookie mà vào trang khác (trừ `/api/auth`, `_next`, file tĩnh) → `/sign-in`.
  - Khóa i18n mới: `signIn, signUp, signOut, email, password, confirmPassword, name, noAccount, haveAccount, invalidCredentials, passwordTooShort, passwordMismatch, emailTaken, genericError`.

- [ ] **Step 1:** Dời file vào route group, tách layout; `npm run build` → các trang cũ vẫn có route `/` và `/[module]`.
- [ ] **Step 2:** Viết hai form (client component, `authClient.signUp.email` / `signIn.email`, email `trim().toLowerCase()` trước khi gửi, lỗi hiện dưới ô, nút disable khi đang gửi), layout `(auth)` căn giữa có `LanguageSwitch`, theo `personal-workspace/design-system.md`.
- [ ] **Step 3:** `requireUser()` trong `(app)/layout.tsx`; `proxy.ts`.
- [ ] **Step 4: Kiểm tra tay** (dev server cổng 3010, trình duyệt): chưa đăng nhập vào `/` → `/sign-in`; đăng ký `" Test1@Example.test"` → vào `/`; đăng xuất; đăng nhập `test1@example.test` → được; sai mật khẩu → "Email hoặc mật khẩu không đúng"; mật khẩu 7 ký tự → lỗi dưới ô; đổi en → chữ đổi hết; mobile 375px không tràn ngang.
- [ ] **Step 5:** `npm test && npm run typecheck && npm run lint && npm run build` qua.
- [ ] **Step 6: Checkpoint.**

### Task 6: Sidebar theo quyền, chặn module, Cài đặt và Tài khoản của tôi

**Files:**
- Modify: `src/app/(app)/layout.tsx` (truyền `user` và `visibleSlugs` cho sidebar), `src/components/app-sidebar.tsx` (lọc mục, footer có tên + Đăng xuất + đổi ngôn ngữ), `src/app/(app)/[module]/page.tsx` (`canAccess` → `notFound()`; bỏ `settings` khỏi `generateStaticParams`, bỏ `dynamicParams=false` nếu xung đột với render động)
- Modify: `src/lib/nav.ts` (thêm mục `user-management` chỉ admin thấy, icon `Users`, đặt cuối)
- Create: `src/app/(app)/settings/layout.tsx` (menu nhỏ bên trong Cài đặt), `src/app/(app)/settings/page.tsx` (chuyển tới `/settings/account`), `src/app/(app)/settings/account/page.tsx`, `src/components/settings/account-form.tsx`
- Modify: `src/lib/i18n.ts` (`account, saveName, changePassword, currentPassword, newPassword, saved, wrongCurrentPassword, users`)
- Modify: `vitest.config.ts` (`setupFiles` đặt `process.env.DATABASE_URL = process.env.DATABASE_URL_TEST` trước khi import `@/server/db`)
- Test: `src/server/change-password.test.ts` (DB test của Task 4; tự bỏ qua nếu thiếu `DATABASE_URL_TEST`)

**Interfaces:**
- Consumes: `requireUser`, `getEnabledModules`, `canAccess`, `authClient`, `auth`.
- Produces: không có hàm mới cho task sau ngoài mục nav `user-management`.

- [ ] **Step 0: Test đổi mật khẩu** (tạo user bằng `auth.api.signUpEmail`, lấy header phiên từ `auth.api.signInEmail({ returnHeaders: true })`):
  ```ts
  test("mật khẩu hiện tại sai thì không đổi", async () => {
    await expect(auth.api.changePassword({ headers, body: { currentPassword: "sai-mat-khau", newPassword: "moi-12345" } })).rejects.toThrow();
    await expect(auth.api.signInEmail({ body: { email, password: "cu-123456" } })).resolves.toBeTruthy();
  });
  test("đổi đúng thì đăng nhập bằng mật khẩu mới", async () => {
    await auth.api.changePassword({ headers, body: { currentPassword: "cu-123456", newPassword: "moi-12345" } });
    await expect(auth.api.signInEmail({ body: { email, password: "moi-12345" } })).resolves.toBeTruthy();
    await expect(auth.api.signInEmail({ body: { email, password: "cu-123456" } })).rejects.toThrow();
  });
  ```
  `npm test` → PASS ngay (hành vi có sẵn của Better Auth; test giữ cho lần nâng bản sau).
- [ ] **Step 1:** Lọc sidebar bằng `canAccess`; trang module gọi `canAccess`, sai → `notFound()`.
- [ ] **Step 2:** Trang Tài khoản của tôi: đổi tên (`authClient.updateUser({ name })`), đổi mật khẩu (`authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })`), lỗi mật khẩu hiện tại sai hiện dưới ô.
- [ ] **Step 3: Kiểm tra tay:** user seed chỉ thấy Hôm nay + Cài đặt; gõ `/youtube` và `/user-management` → 404; đổi tên → sidebar hiện tên mới sau tải lại; đổi mật khẩu với mật khẩu hiện tại sai → lỗi, đăng nhập bằng mật khẩu cũ vẫn được; đổi đúng → đăng nhập bằng mật khẩu mới được.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run lint && npm run build` qua.
- [ ] **Step 5: Checkpoint.**

### Task 7: Quản lý người dùng

**Files:**
- Create: `src/app/(app)/user-management/page.tsx`, `src/modules/access/admin-actions.ts` (`"use server"`), `src/components/admin/user-table.tsx`
- Modify: `src/lib/i18n.ts` (`role, status, active, banned, createdAt, modules, ban, unban, setPassword, confirmBan, forbidden`)
- Test: `src/modules/access/admin-actions.test.ts`

**Interfaces:**
- Consumes: `requireUser`, `setModule`, `getEnabledModules`, `auth`.
- Produces (server action, mọi hàm gọi `requireAdmin()` đầu tiên; không phải admin → trả `{ ok: false, code: "FORBIDDEN" }`, không ném):
  - `toggleModule(userId: string, slug: string, enabled: boolean): Promise<ActionResult>`
  - `banUser(userId: string): Promise<ActionResult>`, `unbanUser(userId: string)`, `setUserPassword(userId: string, newPassword: string)` (gọi `auth.api.banUser` / `unbanUser` / `setUserPassword` với `headers: await headers()`, nên hook Task 3 vẫn áp dụng)
  - `type ActionResult = { ok: true } | { ok: false; code: "FORBIDDEN" | "INVALID_MODULE" | "ADMIN_PROTECTED" | "ERROR" }`
  - `isAdmin(user: SessionUser | null): boolean` (thuần); mỗi action gọi `isAdmin(await getSessionUser())` đầu tiên.

- [ ] **Step 1: Test thất bại** (mock `@/server/session` và `@/modules/access/user-modules` bằng `vi.mock`):
  ```ts
  test("user thường gọi toggleModule bị từ chối, không ghi DB", async () => {
    mockSession({ role: "user" });
    expect(await toggleModule("u2", "youtube", true)).toEqual({ ok: false, code: "FORBIDDEN" });
    expect(setModule).not.toHaveBeenCalled();
  });
  test("module lạ bị từ chối", async () => {
    mockSession({ role: "admin" }); setModule.mockRejectedValue(new Error("INVALID_MODULE"));
    expect(await toggleModule("u2", "settings", false)).toEqual({ ok: false, code: "INVALID_MODULE" });
  });
  test("chưa đăng nhập bị từ chối", async () => { mockSession(null); expect(await banUser("u2")).toEqual({ ok: false, code: "FORBIDDEN" }); });
  ```
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết `admin-actions.ts`; trang `user-management` (admin, khác → `notFound()`) liệt kê user (tên, email, vai trò, trạng thái, ngày tạo theo locale), mỗi user thường có công tắc cho 5 module, khóa/mở khóa (hộp xác nhận), đặt mật khẩu mới (≥ 8 ký tự); dòng của admin không có thao tác. Khóa user thì thu hồi phiên (`banUser` của Better Auth tự làm; kiểm tra lại).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Kiểm tra tay:** người dùng đăng ký tài khoản của mình và chạy `npm run admin:promote -- <email>` (người dùng tự chạy, không cần Claude biết mật khẩu); admin bật YouTube cho user seed → user thấy sau tải lại; tắt → 404; khóa user đang mở app ở cửa sổ khác → tải lại bị về `/sign-in`, không đăng nhập lại được; mở khóa → đăng nhập được; `curl -X POST localhost:3010/api/auth/admin/set-role` với cookie admin → 403; mobile 375px bảng không tràn trang (cuộn ngang trong bảng).
- [ ] **Step 6:** `npm test && npm run typecheck && npm run lint && npm run build` qua.
- [ ] **Step 7: Checkpoint.**

### Task 8: Tài liệu và kiểm tra cuối

**Files:**
- Modify: `personal-workspace/AGENTS.md` (Commands: `npm test`, `npx prisma migrate dev`, `npx prisma migrate deploy`, seed, `npm run admin:promote -- <email>`, biến cần có trong `.env`), `personal-workspace/context.md` (dòng `app/`: có auth, `src/modules/access`, `src/server`, `prisma/`), `personal-workspace/memory.md` (bài học kỹ thuật mới, giữ < 100 dòng)

- [ ] **Step 1:** Cập nhật ba file trên.
- [ ] **Step 2:** Chạy lại toàn bộ: `npm test && npm run typecheck && npm run lint && npm run build`; `npx prisma migrate status`.
- [ ] **Step 3:** Review cả nhánh (skill `ponytail-review` hoặc reviewer mới), sửa điều cần sửa.
- [ ] **Step 4: Checkpoint cuối:** báo người dùng kết quả, hỏi có commit không và xử lý `.git` lồng trong `app/` thế nào. Không tick roadmap thay người dùng khi chưa được xác nhận.
