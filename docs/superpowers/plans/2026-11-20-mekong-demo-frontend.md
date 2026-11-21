# Demo frontend Nhà Thầu Miền Tây — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Job này được giao qua `delegate-plan` → `agy-delegate`**: mỗi Task bên dưới là một brief `Tn.brief.md` trong `.delegate/tasks/2026-11-20-mekong-demo/`; người điều phối review và commit, agy chỉ sửa working tree.

**Goal:** Dựng demo frontend tương tác (dữ liệu và đăng nhập mô phỏng, lưu trong trình duyệt) để khách bấm thử 9 nhóm màn hình của Nhà Thầu Miền Tây.

**Architecture:** Một app Next.js độc lập trong `mekong-contractors/demo/`, toàn bộ trang là client component đọc/ghi một `DemoState` trong localStorage. Mọi quy tắc (trần media, xác thực đúng bài/revision, yêu thích riêng từng tài khoản, chặn nhà thầu chờ duyệt) nằm trong các hàm thuần `actions.ts`/`queries.ts` có test; UI chỉ gọi các hàm đó qua `useDemo()`.

**Tech Stack:** Next.js 16.4.6, React 19.3.1, TypeScript ^5, Tailwind ^4 (`@tailwindcss/postcss`), ESLint ^9 + `eslint-config-next` 16.4.6, Vitest 5.1.0 (môi trường node), Node 22. Phiên bản lấy từ `personal-workspace/app/package.json` (kiểm 2026-11-20). Không shadcn CLI, không thư viện UI, không icon lib.

**Spec:** `mekong-contractors/plan-demo.md` (phạm vi và 5 phần việc); nguồn nghiệp vụ `mekong-contractors/docs/business-flow.md`; UI `mekong-contractors/docs/ui-ux.md` (route G01–A04); token `mekong-contractors/docs/design-system.md`.

## Global Constraints

- Nhánh và worktree: làm trên nhánh `feat/mekong-demo` cắt từ `main`, trong worktree `D:/claude-storage-local/worktrees/mekong-demo`; mọi lệnh "Commit" bên dưới chạy ở đó (do người điều phối), không commit lên nhánh khác. Agy sửa trong slot `worktree-task-1`, người điều phối chép file đã duyệt sang worktree này.
- Thư mục app: `mekong-contractors/demo/` (có `package.json` riêng, không phải workspace của `personal-workspace/`). Không đụng `personal-workspace/`.
- Chạy bằng Node 22: `export PATH="/c/Users/yukit/AppData/Roaming/nvm/v22.23.4:$PATH"` (Node mặc định của máy là 20).
- Mọi trang hiện nhãn **“Demo — dữ liệu và đăng nhập mô phỏng”** (DemoBar cố định, có nút “Khôi phục dữ liệu mẫu”).
- Trần media: **bài nhà thầu 10 ảnh + 2 video; mỗi comment 5 ảnh + 1 video**; hai bộ đếm ảnh/video riêng, thông báo vượt trần nói rõ loại nào.
- Comment không cần login; yêu thích và xác thực cần login mô phỏng; sau login quay lại đúng đối tượng và **không tự thực hiện** thao tác.
- Khách (kể cả đã login) **không có** nút chọn báo giá, sửa mốc hay nghiệm thu. Tiến độ công khai không hiện giá, địa chỉ riêng.
- Contact = số điện thoại hoặc link Zalo. Không chat, ký điện tử, thanh toán.
- Video chỉ là placeholder bấm để xem (poster SVG, không file mp4, không autoplay). File chọn từ máy chỉ xem trước trong phiên (`URL.createObjectURL`), không lưu vào localStorage.
- Không đăng nhập thật: ô mật khẩu không tồn tại; chọn tài khoản mẫu. Phân quyền chỉ minh họa.
- Dữ liệu mẫu tiếng Việt, hư cấu: không tên người/công ty/số điện thoại thật (số dạng `0900 000 00x`).
- UI tiếng Việt; tên file/folder/route tiếng Anh kebab-case. Màu và cỡ chữ lấy từ token trong `docs/design-system.md` mục 3–4, không hex cục bộ ở trang.
- `localStorage` keys: `mekong-demo:state:v1` (DemoState) và `mekong-demo:session:v1` (`{ accountId: string | null }`).
- Agy không chạy được `npm`/`node` ở chế độ headless nếu không có allow-rule: người điều phối chạy `npm install` và các gate trong worktree sau mỗi task.

## Review Focus

Spec nói “vision” nhưng im lặng về các đầu vào sau; mỗi dòng có test ở task sở hữu:

1. localStorage hỏng, thiếu, sai version hoặc bị chặn (chế độ riêng tư) → app rơi về dữ liệu mẫu, không crash (Task 2: `demo-store.test.ts`).
2. `returnTo` là URL ngoài (`https://…`, `//…`, `/\…`, `javascript:`) → không bao giờ redirect ra ngoài (Task 2: `safe-redirect.test.ts`).
3. Comment chỉ có khoảng trắng bị từ chối; bấm gửi hai lần cùng `id` không tạo hai comment (Task 3: `actions.test.ts`).
4. Đề nghị xác thực trỏ revision cũ của bài đã sửa: không cho phản hồi, không hiện nhãn “Công trình được khách xác nhận”; phản hồi của tài khoản khác không đổi gì (Task 3).
5. Nhà thầu bị đình chỉ/chờ duyệt: không vào khu vực quản lý, không hiện ở danh sách công khai, mục yêu thích hiện “Không còn khả dụng” (Task 3 + Task 7).

## File Structure (`mekong-contractors/demo/`)

| Nhóm | File | Trách nhiệm |
|---|---|---|
| Cấu hình | `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `.gitignore` | Scripts `dev/build/typecheck/lint/test` |
| Style/token | `src/app/globals.css` | `@theme` token từ design-system |
| Primitive | `src/components/ui/{button,badge,form-field,banner,empty-state,skeleton}.tsx`, `src/lib/cn.ts` | Component cơ bản có state |
| Asset | `public/media/{site-1..4,video-poster}.svg` | Ảnh/poster placeholder |
| Logic | `src/lib/{types,media-limits,safe-redirect,demo-store,actions,queries}.ts`, `src/data/seed.ts` | Dữ liệu, lưu trữ, quy tắc nghiệp vụ (có test cạnh file) |
| Khung | `src/lib/demo-provider.tsx`, `src/components/shell/*` | `useDemo()`, header, DemoBar, chuyển tài khoản |
| Trang | `src/app/**/page.tsx` theo bảng route ở Task 4–8 | Màn hình |

## Interfaces dùng chung (Task 2–3 tạo, Task 4–8 dùng)

```ts
// src/lib/types.ts
export type MediaKind = "image" | "video";
export interface MediaItem { id: string; kind: MediaKind; src: string; poster?: string; alt: string; name?: string } // src "" = tệp người dùng chọn, không lưu
export type ApprovalStatus = "pending" | "approved" | "suspended";
export interface Contractor { id: string; name: string; area: string; services: string[]; phone: string; zaloUrl: string; summary: string; approval: ApprovalStatus }
export interface Post { id: string; contractorId: string; title: string; detail: string; media: MediaItem[]; revision: number; createdAt: string }
export interface Comment { id: string; postId: string; author: string; text: string; media: MediaItem[]; createdAt: string }
export type VerificationStatus = "pending" | "confirmed" | "declined";
export interface VerificationRequest { id: string; postId: string; revision: number; customerId: string; status: VerificationStatus }
export interface Milestone { id: string; label: string; date: string; done: boolean; note: string }
export interface PublicProgress { publicId: string; projectName: string; contractorId: string; milestones: Milestone[] }
export interface Demand { id: string; title: string; area: string; status: "new" | "assigned" | "quoted"; assignedContractorId?: string; quoteTotal?: number }
export type Role = "customer" | "contractor" | "admin";
export interface DemoAccount { id: string; role: Role; name: string; contractorId?: string }
export interface DemoState { version: 1; contractors: Contractor[]; posts: Post[]; comments: Comment[]; verifications: VerificationRequest[]; progress: PublicProgress[]; demands: Demand[]; favoritesByAccount: Record<string, string[]> }

// src/lib/actions.ts — hàm thuần, không đổi state đầu vào
export type ActionError = "EMPTY_TEXT" | "MEDIA_LIMIT" | "NOT_FOUND" | "NOT_ALLOWED" | "REVISION_CHANGED" | "ALREADY_ANSWERED";
export type ActionResult = { ok: true; state: DemoState } | { ok: false; error: ActionError; message: string }; // message tiếng Việt cho UI

// src/lib/demo-provider.tsx
export interface DemoContextValue {
  ready: boolean;                       // false đến khi đọc xong localStorage (tránh lệch hydration)
  state: DemoState;
  account: DemoAccount | null;
  signIn(accountId: string): void;
  signOut(): void;
  update(fn: (s: DemoState) => DemoState): void; // áp dụng và lưu
  resetDemo(): void;
}
export function useDemo(): DemoContextValue;
```

Tài khoản mẫu (`ACCOUNTS` trong seed, id cố định): `cus-lan`, `cus-minh` (customer); `acc-hoa` → `ct-hoa`, `acc-nam` → `ct-nam`, `acc-moi` → `ct-moi` (contractor, `ct-moi` ở `pending`); `acc-admin` (admin). Có 4 nhà thầu (3 `approved` hiện công khai + `ct-moi` pending), 6 bài (`p1`–`p6`, mỗi nhà thầu approved 2 bài; `p5` có `revision: 2`).

## Tasks

### Task 1: Scaffold, token và primitive (Part 1)

**Files:** Create toàn bộ nhóm *Cấu hình*, *Style/token*, *Primitive*, *Asset* ở bảng trên, cộng `src/app/layout.tsx` (html `lang="vi"`, import globals.css, chưa có khung) và `src/app/page.tsx` (`redirect("/contractors")`). Test: `src/lib/cn.test.ts`.

**Interfaces:**
- Produces: `cn(...parts: (string | false | null | undefined)[]): string`; `Button({variant: "primary"|"secondary"|"ghost"|"destructive", loading?: boolean, ...ButtonHTMLAttributes})` (loading ⇒ disabled + `aria-busy`); `Badge({tone: "neutral"|"success"|"warning"|"danger"|"info", children})`; `FormField({label, htmlFor, helper?, error?, optional?, children})`; `Banner({tone, title?, children})` (`role="status"` hoặc `role="alert"` khi tone danger); `EmptyState({title, description?, action?})`; `Skeleton({className?})`. Token `@theme` đủ cho bảng màu mục 3 design-system (tên kebab-case, ví dụ `--color-action-primary`).

- [ ] **Step 1: Viết `cn.test.ts`**: `cn("a", false, "b", null)` → `"a b"`; `cn()` → `""`.
- [ ] **Step 2: Chạy** `npx vitest run src/lib/cn.test.ts` → FAIL (chưa có file).
- [ ] **Step 3: Tạo cấu hình** theo cấu hình tham chiếu `personal-workspace/app/{eslint.config.mjs,postcss.config.mjs,vitest.config.ts}` (alias `@` → `src`, bỏ `server-only`/setupFiles/db), `package.json` với đúng phiên bản ở Tech Stack và scripts `dev`, `build`, `typecheck` (`tsc --noEmit`), `lint` (`eslint`), `test` (`vitest run`).
- [ ] **Step 4: Tạo `globals.css`** với `@import "tailwindcss"` và `@theme` map đúng giá trị mục 3 (surface, text, border, action, status), radius 8/12px, font stack system; focus ring 2px offset.
- [ ] **Step 5: Tạo primitive** theo Interfaces; nút cao tối thiểu 44px; focus-visible rõ; không hex ngoài `@theme`. Tạo 5 SVG placeholder (nền trơn khác màu, chữ “Ảnh mẫu n” / “Video mẫu”, viewBox 800×600).
- [ ] **Step 6 (người điều phối):** `npm install` trong `demo/`, rồi `npm run typecheck`, `npx eslint src`, `npx vitest run` → xanh; `npx next build` chỉ chạy ở Task cuối.
- [ ] **Step 7: Commit** (người điều phối) `feat(mekong-demo): scaffold Next.js demo, tokens, UI primitives`.

### Task 2: Kiểu dữ liệu, dữ liệu mẫu, trần media, redirect an toàn, lưu trữ (Part 1)

**Files:** Create `src/lib/types.ts`, `src/lib/media-limits.ts`, `src/lib/safe-redirect.ts`, `src/lib/demo-store.ts`, `src/data/seed.ts`; Test `src/lib/media-limits.test.ts`, `src/lib/safe-redirect.test.ts`, `src/lib/demo-store.test.ts`, `src/data/seed.test.ts`.

**Interfaces:**
- Consumes: kiểu ở mục *Interfaces dùng chung*.
- Produces:
  - `LIMITS = { comment: { image: 5, video: 1 }, post: { image: 10, video: 2 } } as const`
  - `checkMediaLimit(scope: "comment" | "post", kinds: MediaKind[]): { ok: true } | { ok: false; message: string }` (message nêu loại vượt trần và số tối đa, ví dụ “Mỗi bình luận tối đa 5 ảnh”)
  - `countMedia(kinds: MediaKind[]): { image: number; video: number }`
  - `safeReturnTo(input: string | null | undefined, fallback?: string): string` (fallback mặc định `"/contractors"`)
  - `ACCOUNTS: DemoAccount[]`, `createSeedState(): DemoState` (bản sao mới mỗi lần gọi)
  - `type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">`; `loadState(storage?: StorageLike): DemoState`; `saveState(state: DemoState, storage?: StorageLike): void`; `clearState(storage?: StorageLike): void`; `loadSession(storage?): string | null`; `saveSession(accountId: string | null, storage?): void`. `storage` mặc định `window.localStorage` khi có, và mọi lỗi truy cập storage bị nuốt (trả seed / bỏ qua).

- [ ] **Step 1: Viết test (tên + assert):**
  - `media-limits.test.ts`: `checkMediaLimit("comment", 5×image+1×video).ok === true`; 6 ảnh → `ok:false`, message chứa “5 ảnh”; 2 video → message chứa “1 video”; post 10 ảnh+2 video ok, 11 ảnh → “10 ảnh”, 3 video → “2 video”; mảng rỗng ok.
  - `safe-redirect.test.ts`: `"/contractors/ct-hoa"` giữ nguyên; `"/customer/verifications/v1?x=1"` giữ nguyên; `"https://evil.com"`, `"//evil.com"`, `"/\\evil.com"`, `"javascript:alert(1)"`, `""`, `null`, `undefined` → `"/contractors"`; `fallback` tùy chỉnh được dùng.
  - `demo-store.test.ts` với `StorageLike` giả: không có key → seed; JSON hỏng → seed; `version: 2` → seed; `getItem` ném lỗi → seed (không throw); `saveState` rồi `loadState` trả cùng dữ liệu; `setItem` ném lỗi → `saveState` không throw; `clearState` rồi `loadState` → seed; session round-trip và `saveSession(null)` xóa.
  - `seed.test.ts`: 4 contractor, đúng 3 `approved`; 6 post, mỗi post ≤10 ảnh và ≤2 video, `p5.revision === 2`; mỗi comment ≤5 ảnh và ≤1 video; mọi `postId/contractorId/customerId` tham chiếu tồn tại; có ≥1 verification mỗi trạng thái `pending/confirmed/declined` và một request trỏ `p5` với `revision: 1`; `ACCOUNTS` có đúng 6 id đã liệt kê; `createSeedState()` hai lần không chia sẻ tham chiếu.
- [ ] **Step 2: Chạy** `npx vitest run src/lib src/data` → FAIL.
- [ ] **Step 3: Tạo `types.ts`** đúng nguyên văn mục Interfaces (trừ `ActionResult`, `DemoContextValue`).
- [ ] **Step 4: Cài `media-limits.ts`, `safe-redirect.ts`** (chỉ nhận chuỗi bắt đầu bằng một `/` đơn, không có `\`, không có ký tự điều khiển; còn lại trả fallback).
- [ ] **Step 5: Cài `seed.ts`**: dữ liệu mẫu hư cấu theo Global Constraints; media dùng `/media/site-1..4.svg` và `poster: "/media/video-poster.svg"` cho video (`src: ""`); 3 nhà thầu approved có đủ khu vực khác nhau (ví dụ Cần Thơ, Vĩnh Long, Cà Mau) và ≥2 dịch vụ; 2 comment ở một bài có media; 2 `demands` (một `new`, một `quoted` có `quoteTotal`); 2 `progress` công khai, mỗi cái 4 mốc, không có giá.
- [ ] **Step 6: Cài `demo-store.ts`** đúng chữ ký; `loadState` kiểm `version === 1` và có các mảng/map bắt buộc, không thì seed.
- [ ] **Step 7: Chạy** `npx vitest run src/lib src/data` → PASS; `npm run typecheck` → sạch.
- [ ] **Step 8: Commit** `feat(mekong-demo): seed data, media limits, safe redirect, local storage`.

### Task 3: Hàm nghiệp vụ thuần `actions` và `queries` (Part 2–4)

**Files:** Create `src/lib/actions.ts`, `src/lib/queries.ts`; Test `src/lib/actions.test.ts`, `src/lib/queries.test.ts`.

**Interfaces:**
- Consumes: `types.ts`, `checkMediaLimit`, `createSeedState`, `ACCOUNTS`.
- Produces (`actions.ts`, mọi hàm trả bản mới, không sửa đầu vào):
  - `addComment(state, input: { id: string; postId: string; author: string; text: string; media: MediaItem[]; createdAt: string }): ActionResult`
  - `addPost(state, input: { id: string; contractorId: string; title: string; detail: string; media: MediaItem[]; createdAt: string }): ActionResult` (revision 1)
  - `addFavorite(state, accountId: string, contractorId: string): ActionResult`; `removeFavorite(...)` cùng chữ ký
  - `respondVerification(state, input: { requestId: string; accountId: string; decision: "confirmed" | "declined" }): ActionResult`
  - `setContractorApproval(state, contractorId: string, approval: ApprovalStatus): DemoState`
- Produces (`queries.ts`):
  - `publicContractors(state): Contractor[]` (chỉ `approved`)
  - `filterContractors(list: Contractor[], f: { query: string; area: string; service: string }): Contractor[]` (`""` = không lọc; query khớp tên/tóm tắt không phân biệt hoa thường và dấu)
  - `publishedPostsOf(state, contractorId): Post[]` (rỗng nếu nhà thầu không `approved`)
  - `commentsOf(state, postId): Comment[]` (cũ → mới)
  - `verificationBadgeFor(state, postId): "verified" | "needs-reverify" | "none"`
  - `favoritesOf(state, accountId): { contractor: Contractor; available: boolean }[]` (`available` = còn `approved`)
  - `verificationsOf(state, customerId): VerificationRequest[]`
  - `contractorAreaAccess(account: DemoAccount | null, state): { allowed: true; contractor: Contractor } | { allowed: false; reason: "signed-out" | "wrong-role" | "pending" | "suspended" }`

- [ ] **Step 1: Viết `actions.test.ts`** (state = `createSeedState()`):
  - `addComment`: text `"  "` → `{ok:false,error:"EMPTY_TEXT"}`; 6 ảnh → `MEDIA_LIMIT`, message chứa “5 ảnh”; 5 ảnh + 1 video → ok và comment có đúng `postId`, post khác không đổi số comment; gọi hai lần cùng `id` → số comment tăng đúng 1; `postId` không tồn tại → `NOT_FOUND`; state đầu vào không bị sửa.
  - `addPost`: 11 ảnh → `MEDIA_LIMIT`; 10 ảnh + 2 video ok; nhà thầu `ct-moi` (pending) → `NOT_ALLOWED`; title rỗng → `EMPTY_TEXT`; trùng `id` không nhân đôi.
  - `addFavorite`: hai lần cùng cặp → 1 mục; `cus-lan` thêm không đổi danh sách của `cus-minh`; `removeFavorite` mục chưa có → ok, không đổi; contractor không tồn tại → `NOT_FOUND`.
  - `respondVerification`: đúng chủ + pending → status đổi, request khác không đổi; `accountId` khác `customerId` → `NOT_ALLOWED`; đã trả lời → `ALREADY_ANSWERED`; request trỏ `p5` revision 1 (post đang rev 2) → `REVISION_CHANGED`.
  - `setContractorApproval("ct-moi","approved")` → xuất hiện trong `publicContractors`.
- [ ] **Step 2: Viết `queries.test.ts`**: `publicContractors` = 3; sau `setContractorApproval(ct-hoa,"suspended")` còn 2 và `publishedPostsOf(ct-hoa)` rỗng và `favoritesOf` của tài khoản đã lưu `ct-hoa` có `available:false`; `filterContractors` theo area, theo service, theo query có dấu/không dấu; `verificationBadgeFor`: bài có confirmed rev hiện hành → `verified`, `p5` (confirmed rev 1, post rev 2) → `needs-reverify`, bài chỉ có pending → `none`; `contractorAreaAccess`: `null` → `signed-out`, `cus-lan` → `wrong-role`, `acc-moi` → `pending`, sau suspend `acc-hoa` → `suspended`, `acc-hoa` approved → `allowed`; `acc-admin` → `wrong-role`.
- [ ] **Step 3: Chạy** `npx vitest run src/lib/actions.test.ts src/lib/queries.test.ts` → FAIL.
- [ ] **Step 4: Cài `actions.ts`, `queries.ts`** đúng chữ ký (clone nông các mảng bị đổi). Thông báo lỗi bằng tiếng Việt, nêu loại và con số khi vượt trần.
- [ ] **Step 5: Chạy lại** hai file test → PASS; `npm run typecheck` sạch.
- [ ] **Step 6: Commit** `feat(mekong-demo): pure business actions and queries`.

### Task 4: Provider, khung trang, danh sách và hồ sơ nhà thầu (Part 1–2)

**Files:** Create `src/lib/demo-provider.tsx`, `src/components/shell/{site-header,demo-bar,account-switcher}.tsx`, `src/components/contractors/{contractor-card,contractor-filters,favorite-button,post-card}.tsx`, `src/app/contractors/page.tsx`, `src/app/contractors/[id]/page.tsx`; Modify `src/app/layout.tsx` (bọc `DemoProvider`, thêm `DemoBar` + `SiteHeader`).

**Interfaces:**
- Consumes: `useDemo` contract (Task này tạo), `publicContractors`, `filterContractors`, `publishedPostsOf`, `addFavorite`, `removeFavorite`, `favoritesOf`, `loadState/saveState/loadSession/saveSession`, `safeReturnTo`, primitive Task 1.
- Produces: `DemoProvider({children})`, `useDemo()` (throw nếu thiếu provider); `FavoriteButton({contractorId})`: chưa login → link `/sign-in?returnTo=/contractors/{id}` (nhãn “Lưu yêu thích”), đã login customer → nút “Lưu yêu thích”/“Đã lưu yêu thích” bật/tắt, role khác → ẩn.

- [ ] **Step 1: Cài `demo-provider.tsx`** đúng `DemoContextValue`: lần render đầu dùng `createSeedState()` và `ready:false`, `useEffect` mới đọc storage; `update`/`signOut`/`signIn` ghi storage; `resetDemo` gọi `clearState` + `saveSession(null)` và đặt lại seed.
- [ ] **Step 2: Cài khung**: `DemoBar` (nhãn “Demo — dữ liệu và đăng nhập mô phỏng”, tài khoản hiện tại, nút “Khôi phục dữ liệu mẫu” có xác nhận), `AccountSwitcher` (chọn Khách vãng lai hoặc một trong `ACCOUNTS`; đổi tài khoản không reload), `SiteHeader` (public: Nhà thầu, Tiến độ; customer thêm Yêu thích, Xác thực của tôi; contractor thêm “Khu vực nhà thầu”; admin thêm “Quản trị”; tối đa 5 mục chính, menu gọn ở mobile).
- [ ] **Step 3: `/contractors`**: card theo `publicContractors`, ô tìm kiếm + lọc khu vực + dịch vụ (`filterContractors`), `EmptyState` khi không kết quả, `Skeleton` khi `!ready`.
- [ ] **Step 4: `/contractors/[id]`**: thông tin, link `tel:` và Zalo, `FavoriteButton`, danh sách `PostCard` link sang `/contractors/{id}/posts/{postId}`; id không tồn tại hoặc không `approved` → trang “Không tìm thấy nhà thầu” (không lộ hồ sơ ẩn).
- [ ] **Step 5 (người điều phối):** `npx vitest run`, `npm run typecheck`, `npx eslint src`; mở `next dev` bằng Node 22 và xem `/contractors` ở 360px và 1280px.
- [ ] **Step 6: Commit** `feat(mekong-demo): provider, shell, contractor list and profile`.

### Task 5: Chi tiết công trình, bình luận và tiến độ công khai (Part 2)

**Files:** Create `src/components/media/{media-gallery,video-placeholder,media-quota-counter,attachment-picker}.tsx`, `src/components/posts/{comment-form,comment-card,verification-badge}.tsx`, `src/components/progress/progress-timeline.tsx`, `src/app/contractors/[id]/posts/[postId]/page.tsx`, `src/app/progress/page.tsx`, `src/app/progress/[publicId]/page.tsx`.

**Interfaces:**
- Consumes: `useDemo`, `addComment`, `commentsOf`, `verificationBadgeFor`, `checkMediaLimit`, `LIMITS`, `MediaItem`, `safeReturnTo` không cần.
- Produces: `MediaQuotaCounter({scope: "comment" | "post", kinds: MediaKind[]})` hiện “Ảnh 0/5 · Video 0/1” (hai bộ đếm riêng); `AttachmentPicker({scope, value: {file: File; kind: MediaKind; previewUrl: string}[], onChange, error?})` (chặn file thứ vượt trần tại chỗ, giữ các file hợp lệ, `URL.revokeObjectURL` khi bỏ/unmount; ảnh thì `accept="image/*"`, video `video/*`); `VideoPlaceholder({item})` (poster + nút “Phát video mẫu”, bấm hiện chú thích “Video mẫu — chưa có tệp thật”, không autoplay); `VerificationBadge({state: "verified" | "needs-reverify"})` (“Công trình được khách xác nhận” / “Cần xác nhận lại”; không hiện khi `"none"`).

- [ ] **Step 1: Gallery & video**: `MediaGallery` tách ảnh/video của bài, `src: ""` hiện ô xám có `name`.
- [ ] **Step 2: Trang bài**: tiêu đề, chi tiết, gallery, `VerificationBadge` theo `verificationBadgeFor`, nhà thầu chỉ ở trạng thái `approved` (không thì “Không tìm thấy”), comment từ `commentsOf`. Nếu bài có request `pending`, hiện lối “Tôi được mời xác thực công trình này” → `/customer/verifications/{id}` khi đã là customer, hoặc `/sign-in?returnTo=/customer/verifications/{id}` khi chưa login (không tự xác nhận).
- [ ] **Step 3: `CommentForm`** không cần login: tên hiển thị tùy chọn (mặc định “Khách”), nội dung bắt buộc, `AttachmentPicker`, nút gửi `loading` khi đang xử lý (trễ giả lập 600ms), `id` tạo một lần cho mỗi lần gửi và giữ nguyên khi thử lại, lỗi từ `addComment` hiện bằng `Banner` kèm giữ nguyên chữ và file hợp lệ; thành công thì xóa form, reset bộ đếm, comment mới xuất hiện đúng bài. Media của comment lưu dạng `src: ""` + `name`.
- [ ] **Step 4: Tiến độ**: `/progress` liệt kê `state.progress`; `/progress/[publicId]` dùng `ProgressTimeline` chỉ-xem (không giá, không nút nào), id sai → “Không tìm thấy tiến độ”.
- [ ] **Step 5 (người điều phối):** typecheck, eslint, vitest; thử tay trong `next dev`: 6 ảnh bị chặn, 2 video bị chặn, gửi hai lần liên tiếp chỉ có một comment.
- [ ] **Step 6: Commit** `feat(mekong-demo): post detail, comments with media quotas, public progress`.

### Task 6: Đăng nhập mô phỏng, yêu thích và xác thực (Part 3)

**Files:** Create `src/components/auth/{require-account,sign-in-form}.tsx`, `src/components/verification/{verification-card,verification-response-panel}.tsx`, `src/app/sign-in/page.tsx`, `src/app/customer/favorites/page.tsx`, `src/app/customer/verifications/page.tsx`, `src/app/customer/verifications/[id]/page.tsx`.

**Interfaces:**
- Consumes: `useDemo`, `ACCOUNTS`, `safeReturnTo`, `favoritesOf`, `verificationsOf`, `removeFavorite`, `respondVerification`.
- Produces: `RequireAccount({roles: Role[], children})`: `!ready` ⇒ Skeleton; chưa login ⇒ `EmptyState` có link `/sign-in?returnTo=<đường dẫn hiện tại>`; sai role ⇒ “Không có quyền truy cập” (phân biệt với cần login), không render children. Task 7–8 dùng lại.

- [ ] **Step 1: `/sign-in`** (một trang, tab “Đăng nhập”/“Đăng ký” mô phỏng): không có ô mật khẩu, ghi rõ “Chọn tài khoản mẫu”; liệt kê `ACCOUNTS` (đăng ký mô phỏng chỉ cho tạo tên khách mới → thêm vào `ACCOUNTS` runtime không cần; thay vào đó đăng ký mô phỏng chỉ chọn một customer mẫu và ghi chú). Sau `signIn` chuyển tới `safeReturnTo(searchParams.returnTo)`; nút “Tiếp tục xem công khai” (hủy). Không tự thực hiện yêu thích/xác thực.
- [ ] **Step 2: `/customer/favorites`**: `RequireAccount roles={["customer"]}`; danh sách theo `favoritesOf(state, account.id)`, bỏ lưu, mục `available:false` hiện “Không còn khả dụng” và không có link vào hồ sơ; rỗng ⇒ `EmptyState`.
- [ ] **Step 3: `/customer/verifications`**: danh sách của tài khoản (`verificationsOf`) với nhà thầu/công trình/trạng thái.
- [ ] **Step 4: `/customer/verifications/[id]`**: hiện nhà thầu, công trình, revision, nội dung đang xác nhận; `VerificationResponsePanel` chỉ có hai nút “Xác nhận” / “Từ chối” khi request `pending`, thuộc tài khoản hiện tại và revision khớp bài; ngược lại thông báo đúng tình huống (không đúng tài khoản, đã trả lời, revision đã thay đổi); xác nhận dùng dialog xác nhận có nút hủy; kết quả chỉ đổi đúng request. Văn bản nói rõ đây không phải nghiệm thu.
- [ ] **Step 5 (người điều phối):** gate; thử tay: khách bấm “Lưu yêu thích” → sign-in → về đúng hồ sơ → chưa lưu → bấm lưu; hai lần lưu không nhân đôi; `cus-minh` mở request của `cus-lan` → không có nút.
- [ ] **Step 6: Commit** `feat(mekong-demo): mock sign-in, favorites, project verification`.

### Task 7: Khu vực nhà thầu (Part 4)

**Files:** Create `src/app/contractor/layout.tsx`, `src/app/contractor/profile/page.tsx`, `src/app/contractor/posts/page.tsx`, `src/app/contractor/posts/new/page.tsx`, `src/components/contractor/{contractor-gate,post-editor}.tsx`.

**Interfaces:**
- Consumes: `contractorAreaAccess`, `addPost`, `publishedPostsOf`, `AttachmentPicker`, `MediaQuotaCounter` (scope `"post"`), `RequireAccount`.
- Produces: `ContractorGate({children})` dùng `contractorAreaAccess`: `pending` ⇒ trang giải thích “Tài khoản đang chờ Admin duyệt” (không có editor/nút quản lý), `suspended` ⇒ “Tài khoản đang bị đình chỉ”, `signed-out`/`wrong-role` ⇒ như `RequireAccount`.

- [ ] **Step 1: Layout có sidebar** (từ 1024px, mobile gọn): Hồ sơ, Bài công trình; bọc bằng `ContractorGate`.
- [ ] **Step 2: `/contractor/profile`**: hồ sơ của chính nhà thầu (chỉ xem + link xem trang công khai) kèm nhãn “Nhà thầu được Admin duyệt”; không sửa hồ sơ ở demo.
- [ ] **Step 3: `/contractor/posts`**: danh sách bài của mình và số xác nhận hợp lệ theo bài (`verificationBadgeFor`); nút “Đăng bài mới”.
- [ ] **Step 4: `/contractor/posts/new`**: `PostEditor` title + detail bắt buộc, `AttachmentPicker scope="post"` (0/10 ảnh, 0/2 video, ảnh thứ 11/video thứ 3 bị chặn có thông báo), xem lại → gửi qua `addPost`, lỗi giữ nội dung, `id` tạo một lần/lần gửi, thành công chuyển về danh sách. Không có nút “tự xác nhận”.
- [ ] **Step 5 (người điều phối):** gate; thử tay: `acc-moi` bị chặn; sau khi Admin duyệt (Task 8) vào được; bài mới xuất hiện ở hồ sơ công khai.
- [ ] **Step 6: Commit** `feat(mekong-demo): contractor area with post editor and approval gate`.

### Task 8: Admin (Part 4)

**Files:** Create `src/app/admin/layout.tsx`, `src/app/admin/contractors/page.tsx`, `src/app/admin/requests/page.tsx`, `src/app/admin/projects/page.tsx`, `src/components/admin/{contractor-decision-table,demand-table}.tsx`.

**Interfaces:**
- Consumes: `RequireAccount roles={["admin"]}`, `setContractorApproval`, `state.demands`, `state.progress`.
- Produces: `ContractorDecisionTable()` đổi `approval` từng nhà thầu bằng nút “Duyệt”, “Đình chỉ”, “Mở lại”; `DemandTable()` bảng nhu cầu/báo giá nội bộ chỉ-xem.

- [ ] **Step 1: Layout admin** với `RequireAccount roles={["admin"]}` và điều hướng Nhà thầu, Nhu cầu/báo giá, Tiến độ.
- [ ] **Step 2: `/admin/contractors`**: bảng 4 nhà thầu với `ApprovalBadge` (nhãn tách khỏi “Đã xuất bản” và “Công trình được khách xác nhận”), nút đổi trạng thái gọi `setContractorApproval` qua `update`; mỗi nút có nhãn nêu tên nhà thầu và hậu quả; không có nút “Duyệt tất cả”.
- [ ] **Step 3: `/admin/requests`**: bảng `demands` (tên, khu vực, trạng thái, nhà thầu được giao, tổng báo giá định dạng `vi-VN`, có nhãn “Nội bộ — khách không thấy”); không nút nào cho khách.
- [ ] **Step 4: `/admin/projects`**: danh sách `progress` với các mốc chỉ-xem và link tới trang công khai; chú thích “Demo chưa có quy trình xuất bản thật”.
- [ ] **Step 5 (người điều phối):** gate; thử tay: Admin đình chỉ `ct-hoa` → biến mất khỏi `/contractors`, mục yêu thích của khách hiện “Không còn khả dụng”; duyệt `ct-moi` → vào được khu vực nhà thầu.
- [ ] **Step 6: Commit** `feat(mekong-demo): admin approvals and internal demand tables`.

### Việc của người điều phối sau Task 8 (không giao agy)

- [ ] Viết `demo/README.md`: chạy local bằng Node 22 (`npm install`, `npm run dev`), danh sách tài khoản mẫu, kịch bản trình diễn 5–7 phút (khách xem → comment → login yêu thích → xác thực → nhà thầu đăng bài → Admin duyệt/đình chỉ), giới hạn bàn giao theo mục cuối `plan-demo.md`.
- [ ] Chạy một lần ở thư mục demo: `npm run lint`, `npm run typecheck`, `npm test`, `npx next build`; đi hết luồng Part 5 của `plan-demo.md` trên trình duyệt (360px, 768px, 1280px, nội dung dài, trạng thái rỗng) và ghi kết quả.
- [ ] Cập nhật `plan-demo.md` (tick đúng mục đã xong, ghi bảng theo dõi, đổi dòng “Trạng thái”) và `mekong-contractors/context.md` (thêm dòng `demo/`); thêm bài học vào `mekong-contractors/memory.md`.

## Self-review

- **Phủ spec:** 9 nhóm màn hình → G01/G02 (T4), G03/G04 (T5), C01–C04 + đăng nhập (T6), T01–T03 (T7), Admin + nhu cầu + tiến độ nội bộ (T8). Bộ chuyển ngữ cảnh, nhãn demo, khôi phục dữ liệu (T4). Dữ liệu 3 nhà thầu/6 bài (T2). Part 5 (kiểm tra) = test logic ở T2–T3 + thử tay + build ở bước cuối. Không có tính năng thừa ngoài spec; **bỏ có chủ đích**: shadcn, upload thật, chỉnh sửa hồ sơ nhà thầu, `/forgot-password`, `/customer/account`, T04–T06/A02/A05 (không thuộc phạm vi `plan-demo.md`), giả lập lỗi mạng.
- **Nhất quán kiểu:** các chữ ký ở *Interfaces dùng chung* được dùng nguyên văn trong Task 2–8 (`checkMediaLimit`, `addComment`, `respondVerification`, `contractorAreaAccess`, `RequireAccount`).
- **Tỷ lệ:** plan chủ yếu là chữ ký, tên test và giá trị spec; không có thân hàm.
- **Rủi ro:** quyết định D-01–D-03 chưa chốt nên demo dùng quan hệ khách–công trình dựng sẵn (đúng `plan-demo.md`), không kết luận gì cho bản thật.
