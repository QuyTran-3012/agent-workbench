# Memory: personal-workspace

Bài học kỹ thuật riêng của dự án, ghi theo ngày. Không ghi dữ liệu cá nhân hoặc secret; giữ dưới 100 dòng. Quyết định kiến trúc và phạm vi xem trong roadmap.

## 2026-11-08: chạy UI UX Pro Max từ bản copy

- Biến `CLAUDE_PLUGIN_ROOT` trong ví dụ upstream thuộc cách cài plugin, không mặc định có khi chép skill vào repo. Gọi `scripts/search.py` bằng đường dẫn tuyệt đối đến bản copy đang dùng.
- Công cụ sinh design system có thể trả bố cục landing page cho truy vấn dashboard. Kiểm tra loại sản phẩm và tìm lại bằng domain/stack cụ thể trước khi lưu; lượt kiểm tra cài đặt không lưu design system vào dự án.

## 2026-11-08: Graphify và hai nguồn thiết kế

- Graphify Labs mặc định nhánh `v8` ở lần kiểm tra này; nhánh `main` còn README/hướng dẫn cũ. Lấy default_branch và khóa commit trước khi cài, không đoán nhánh.
- Gói Python tên `graphifyy`, CLI tên `graphify`. Cài venv riêng tránh làm lệch dependency của pipeline video dùng Python chung.
- Bản hướng dẫn có biến thể Windows và Codex với references riêng. Đổi tên entrypoint thành SKILL.md khi chép thủ công; không chạy installer global để cài một skill riêng dự án.

## 2026-11-08: Archify và Paperclip trên Windows

- Archify đóng gói tự chứa ở thư mục `archify/`, runtime không cần cài dependency để chạy doctor. Giữ đủ template/schema/reference thay vì chỉ lấy SKILL.md.
- Paperclip 2026.1106.0 yêu cầu Node >=24.11; có thể dùng Node portable và npm --prefix, không đổi Node chung của máy. Gói npm có cả static UI và PostgreSQL embedded hoạt động trên Windows.
- `onboard --yes --no-install-service --bind loopback --data-dir <thư-mục-riêng>` khởi tạo và chạy ngay; đừng gọi thêm `run` cùng lúc. Chỉ đọc health/HTML để kiểm tra cài đặt, không cần tạo agent hoặc dùng quota AI.
- Onboarding bản 2026.1106.0 tự tạo một công ty và hai agent mẫu Claude/Codex ở trạng thái paused, chưa có task. Không kết luận “không có agent” chỉ vì không tự tạo bằng API; kiểm tra trạng thái thực tế sau cài.

## 2026-11-08: khung app Next.js bằng shadcn init

- `npx shadcn@latest init --template next --preset nova` cần Node >=20.18.1; dùng Node 22 qua `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"` (đường dẫn Windows có `\` thì PATH không nhận).
- Template tạo `.git` riêng trong `app/` và AGENTS.md/CLAUDE.md của Next (`next dev` tự ghi lại khối agent-rules). Xử lý `.git` lồng trước khi commit vào repo gốc.
- Style base-nova dùng `@base-ui/react`: truyền link qua prop `render={<Link .../>}`, không có `asChild`. `cn` lấy từ gói `cn` thay cho clsx + tailwind-merge.
- Hook `use-mobile.ts` của template lỗi lint `react-hooks/set-state-in-effect`; đã viết lại bằng `useSyncExternalStore`.
- Công cụ preview của Claude Desktop chỉ đọc `.claude/launch.json` ở gốc repo; chạy dev server nền rồi mở bằng URL thay vì tạo file ngoài dự án.
- Song ngữ dùng cookie `locale` + `cookies()` thay cho route `/[lang]`: URL giữ nguyên nhưng mọi trang thành render động. Cần SEO theo ngôn ngữ thì chuyển sang `/[lang]` như `node_modules/next/dist/docs/01-app/02-guides/internationalization.md`.
- `devIndicators.position` trong next.config bị file `.next/dev/cache/next-devtools-config.json` (lưu từ lần chạy trước) đè lên; xóa file đó rồi tải lại trang. `TaskStop` dừng bash nhưng có thể để lại tiến trình node giữ cổng; kiểm tra bằng `netstat -ano`.

## 2026-11-08: PostgreSQL trên Windows

- Lúc đó máy chưa có Docker/WSL (nay đã có, xem mục 2026-11-09). Cài PostgreSQL bằng `winget install --id PostgreSQL.PostgreSQL.17 --exact --override "--mode unattended --unattendedmodeui none --superpassword <pw> --datadir <D:\...> --servicename postgresql-17 --enable-components server,commandlinetools --disable-components pgAdmin,stackbuilder"`: chạy nền, không cần khởi động lại, dữ liệu để được trên ổ D.
- `.gitignore` của template Next bỏ qua `.env*`, kể cả `.env.example`; thêm `!.env.example`.

## 2026-11-08: Better Auth, Prisma và kiểm tra quyền

- Better Auth 1.7.18 Prisma adapter chưa hỗ trợ Prisma8; fallback7.10.1 đã duyệt. Dùng adapter-pg và cấu hình Prisma explicit; khóa exact phiên bản khi cài.
- `hooks.before` thấy body chưa validate: chọn đối tượng theo endpoint. `/admin/revoke-user-session` dùng sessionToken; không để userId dư làm bỏ qua bảo vệ admin.
- Lỗi khóa tài khoản của Better Auth là `BANNED_USER`, không phải `USER_BANNED`. APIError có mã ổn định ở body.code dù message đã dịch.
- Proxy chỉ xem cookie không đủ để xác thực. Chuyển từ trang login về home chỉ sau kiểm tra phiên thật, tránh vòng lặp khi cookie bị thu hồi/hết hạn. Tắt cookie cache và đọc trạng thái user hiện tại để ban áp dụng ngay.
- Test setup phải đổi URL sang DB test trước import db/auth, không fallback dev. Vitest5 cần @types/node22; chạy tuần tự các suite dùng chung test database.
- Sau khi chuyển route groups, chạy `next typegen` để thay validator cũ. Next16 giữ dev lock theo thư mục app; dùng bản build + next start ở cổng khác để QA không dừng dev server đang có.
- Bảng có caption/legend sr-only tuyệt đối nên đặt vùng overflow-x-auto thành relative: nếu containing block nằm ngoài vùng cuộn, phần tử ẩn vẫn có thể làm document tràn ngang trên mobile.

## 2026-11-08: theme và ngôn ngữ

- Khi dùng next-themes, forcedTheme khóa giao diện dù setTheme cập nhật lựa chọn. Muốn toggle thật phải bỏ forcedTheme; icon sáng/tối có thể chọn bằng CSS để tránh hydration mismatch với localStorage.
- Ngôn ngữ mặc định là English khi thiếu cookie hoặc giá trị không hợp lệ; cookie vi vẫn được giữ khi người dùng đã chọn tiếng Việt. Theme mặc định light và lưu lựa chọn qua next-themes.

## 2026-11-08: chạy Graphify lần đầu

- Bỏ `.claude/` (skill chép từ ngoài, ~1,8 triệu chữ) bằng `.graphifyignore`, còn ~79 file. Graphify tự đọc `.gitignore` nên `node_modules`, `.next`, `.env` đã bị loại sẵn.
- Windows PowerShell 5.1 không đọc được file .ps1 UTF-8 không BOM nếu có dấu tiếng Việt. Đã chuyển chuỗi thông báo trong `tools/graphify.ps1` sang ASCII không dấu để script gọi được trực tiếp từ PowerShell mà không lỗi cú pháp.

## 2026-11-08: diễn giải chỉ số Graphify

- Cohesion của Graphify là mật độ cạnh nội bộ, không phải điểm chất lượng module. Nó tính cả node phụ trong community, trong khi báo cáo chỉ hiện node sau lọc; không lấy số node hiển thị để tính lại điểm.
- Node dependency như next gom các import subpath thành một điểm chung nên dễ thành cầu nối; cần tách phụ thuộc framework khỏi liên kết nghiệp vụ khi đọc graph.
- Weakly connected nghĩa là degree <=1, không khẳng định thiếu tài liệu. Kiểm tra cạnh trích xuất, phạm vi corpus và trạng thái planned/implemented trước khi đề nghị viết tài liệu hoặc refactor.

## 2026-11-08: avatar
- `authClient.updateUser` của Better Auth cho client tự ghi `image` bất kỳ (URL ngoài, svg). Đã chặn `image` ở hook `/update-user`; avatar chỉ lưu qua action `setAvatar` (data URL png/jpeg/webp ≤ 300k ký tự, trình duyệt cắt vuông 256px), nằm ở cột `users.image` có sẵn nên không cần migration.

## 2026-11-09: Docker Compose
- `app/docker-compose.yml` chạy web (cổng 3000) + Postgres 17 riêng trong volume `app_db-data`; db không mở cổng ra host để khỏi đụng `postgresql-17` ở 5432. Compose tự đọc `app/.env` để lấy `BETTER_AUTH_SECRET`; `.dockerignore` chặn `.env*` vào image.
- `prisma.config.ts` gọi `env("DATABASE_URL")` nên `prisma generate`/`next build` trong Dockerfile cần một URL giả. Web chạy `db:deploy` trước `next start` mỗi lần khởi động.

## 2026-11-09: tùy biến thanh cuộn (scrollbar) và gộp form tài khoản
- Tắt mũi tên trên Chromium bằng `::-webkit-scrollbar-button { display: none !important; }`; tạo thanh cuộn mỏng 8px bằng `background-clip: padding-box` + `border: 2px solid transparent`. Tách `scrollbar-width: thin` vào `@supports not selector(::-webkit-scrollbar)` cho Firefox để không vô hiệu hóa `::-webkit-scrollbar*` trên Chrome >=121.
- Gộp ảnh đại diện và hồ sơ vào một Card, nút lưu ở CardFooter (`bg-muted/20`); thêm `Switch` ẩn/hiện form đổi mật khẩu, lưới 2 cột `sm:grid-cols-2`, input `h-9` và sub-nav mobile dạng tab pill.

## 2026-11-09: đồng bộ theme vào iframe sandbox (Knowledge Graph)
- Iframe sandbox của `graph.html` không có `allow-same-origin` nên truyền `?theme=light|dark|system` qua query param lúc khởi tạo và gửi `postMessage` `{ type: 'THEME_CHANGE', theme }` khi bấm toggle ở header.
- Thay thế theme trên thẻ `<html>` phải khớp đúng `/<html\b([^>]*)>/i` (tránh khớp nhầm `[data-theme="light"]` trong `<style>`); khóa `initialTheme` ở `useState` cho `src` để toggle không reload iframe. Dùng `useSyncExternalStore` thay cho `useEffect` + `setState` để tránh lỗi lint `react-hooks/set-state-in-effect`.

## 2026-11-10: YouTube Studio phần 1 (Turbopack, Prisma JSON, hàng đợi)
- Client Component (`"use client"`) không được import giá trị runtime từ module có top-level `import { prisma } from "@/server/db"`: Turbopack sẽ lần theo đồ thị import kéo `pg` (`dns`, `fs`, `net`, `tls`) vào bundle trình duyệt. Chỉ dùng `import type` hoặc tách hằng số thuần client, kết hợp `serverExternalPackages: ["pg"]` trong `next.config.ts`.
- Cột JSON nullable của Prisma 7 (`scriptIssues`) không nhận `null` thuần của TypeScript khi `update`; phải truyền `Prisma.DbNull`.
- Khi cần reset state của dialog theo `item` đang chọn trong React 19 mà không vi phạm `react-hooks/set-state-in-effect`, khởi tạo state trực tiếp từ prop và truyền `key` phụ thuộc `item.id` + `open` ở component cha.
- Trong script/worker ESM (`worker/main.ts`, `scripts/test-ai-key.ts`) có import `@/server/db`, phải đặt `import "dotenv/config"` ở dòng đầu tiên thay vì gọi `config()` sau `import`, vì static import được đánh giá trước code thực thi. Tác vụ `ai_check` chạy trực tiếp ngay trong `checkAiConnection` (và tự lưu bản nháp form nếu có) để phản hồi trong 1 request mà không spam polling `pollAiCheckJob`.

## 2026-11-10: Muse AI review UI & schema (5/10/15s, popup thoại, Remotion JSON)
- Muse AI giới hạn thời lượng cảnh là 5s, 10s hoặc 15s (`thoi_luong`); prompt sinh cảnh cần kèm yêu cầu thời lượng cụ thể, lời thoại phải ràng buộc mốc `start`/`end` nằm gọn trong clip.
- Định dạng Remotion AI Muse (`leaf-picnic.json`) dùng schema `{ ten, phong_cach, canh: [{ id, nhan_vat, boi_canh, hanh_dong, thoi_luong, noi_tiep, thoai: [{ nguoi_noi, noi_dung, bat_dau, ket_thuc }] }] }`.
- Chọn dàn nhân vật & bối cảnh chính ở cấp video (`characterIds`, `settingIds`) giúp AI ưu tiên nhất quán ngoại hình nhân vật xuyên suốt các cảnh.

## 2026-11-11: giấy phép Remotion và HyperFrames
- Remotion Free License (remotion.dev/docs/license/faq, đọc 2026-11-11): cá nhân, công ty ≤ 3 người, tổ chức phi lợi nhuận được dùng miễn phí, kể cả thương mại và automation (`<Player>`, `renderMedia()`). Lớn hơn thì phải mua Company License, và nếu làm sản phẩm video tự động thì thuộc gói "Automators" ($0.01/render, tối thiểu $100/tháng). Cấm bán Remotion như một sản phẩm, hoặc nhận render video Remotion bất kỳ do người dùng gửi lên; cho người dùng dựng video từ template của mình thì được. Remotion 5.0 sẽ đổi giấy phép: đọc lại trước khi nâng lên.
- HyperFrames dùng Apache-2.0, không thu phí theo lượt render. Repo `remotion-dev/skills` không có file LICENSE.

## 2026-11-11: review 2 vòng YouTube Studio phần 2 Muse (transaction Prisma 7, khóa video, dọn profile)
- Prisma 7 + `@prisma/adapter-pg`: không gọi truy vấn có nhiều nhánh `include` lồng nhau trong `$transaction(async (tx) => ...)` — các nhánh include chạy song song trên cùng `PgClient`, ra `DeprecationWarning` của `pg`. Viết tuần tự trên `tx`.
- Mọi action phải khóa theo video (gửi Muse, tạo lại, xóa, chọn phiên bản) dùng chung một helper (`pg_advisory_xact_lock(hashtext(id))` trong transaction, timeout/maxWait dài hơn mặc định, bắt `P2028` trả `BUSY`); UI "đang xử lý" suy từ `job.status` (`queued`/`running`), không suy từ `job.type`.
- Playwright: chỉ map đúng timeout đang chờ cụ thể (vd. chờ UI chat xuất hiện) thành lỗi domain; map luôn mọi timeout (kể cả `page.goto` do mạng chậm) sẽ đánh sai tài khoản còn tốt thành hết phiên.
- Xóa thư mục theo ID trên Windows (dọn profile mồ côi...): `lstat().isSymbolicLink()` rồi `fs.realpath()` xác nhận đúng là con trực tiếp của thư mục gốc trước khi `fs.rm`, tránh đi theo symlink/NTFS junction ra ngoài phạm vi.
## 2026-11-11: chuyển đổi ngày date-only
- `Date.UTC(year, ...)` đổi năm0–99 thành1900–1999: dùng `setUTCFullYear` để giữ năm; validate range và test cả năm nhỏ. Bình luận trong DTO chi tiết phải phân trang, kể cả khi đọc trả về từ transaction lưu ticket.
