# Thư viện, runtime và dịch vụ

[← Tổng quan](README.md) · Nhãn bằng chứng: xem [README](README.md#nhãn-bằng-chứng)

Hiện trạng: repo có 2 manifest npm (`personal-workspace/app`, `youtube-channel/remotion`) và 2 file pin Python (`personal-workspace/crawlers/requirements.lock`, `personal-workspace/tools/graphify-requirements.txt`) **[Code]**. Các project học tập không có manifest. Bảng dưới chỉ ghi phụ thuộc trực tiếp; phiên bản khóa lấy từ `package-lock.json` (`packages["node_modules/<tên>"].version`). Không ghi lỗ hổng hay "lỗi thời" vì chưa chạy `npm audit`/`npm outdated` và không có nguồn.

Cách đếm "bằng chứng sử dụng": số file trong `src/`, `worker/`, `scripts/`, `tests/` có chuỗi import (grep, bỏ `src/generated/`). Đây là đếm thô, không phải phân tích import graph.

## personal-workspace/app

### dependencies

| Tên | Project | Phiên bản khai báo / phiên bản khóa nếu xác minh được | Nhóm | Để làm gì trong project | Bằng chứng sử dụng |
|---|---|---|---|---|---|
| next | personal-workspace/app | 16.4.4 / 16.4.4 | framework | App Router, server action, route handler, proxy | Toàn bộ `src/app/`; `next.config.ts` |
| react | personal-workspace/app | 19.3.1 / 19.3.1 | framework | UI | Toàn bộ component |
| react-dom | personal-workspace/app | 19.3.1 / 19.3.1 | framework | Render; test `.tsx` dùng `react-dom/server` | 7 file test `.tsx` |
| @prisma/client | personal-workspace/app | 7.10.1 / 7.10.1 | database | Runtime cho client sinh ra ở `src/generated/prisma` | 0 import trực tiếp; 47 file import `@/generated/prisma` **[Suy luận]** client sinh ra cần runtime này |
| @prisma/adapter-pg | personal-workspace/app | 7.10.1 / 7.10.1 | database | Driver adapter `PrismaPg` | `src/server/db.ts` |
| pg | personal-workspace/app | 8.23.1 / 8.23.1 | database | Client LISTEN riêng cho realtime | `src/modules/realtime/event-hub.ts`; `serverExternalPackages` trong `next.config.ts` |
| better-auth | personal-workspace/app | 1.7.18 / 1.7.18 | auth | Email/mật khẩu, phiên, plugin admin | 4 file, chính là `src/server/auth.ts` |
| zod | personal-workspace/app | 4.6.7 / 4.6.7 | validation | Schema đầu vào API Tasks, script AI | 4 file, gồm `src/modules/tasks/` |
| @base-ui/react | personal-workspace/app | ^1.9.0 / 1.9.0 | UI | Primitive cho shadcn style `base-nova` | 10 file, phần lớn `src/components/ui/` |
| shadcn | personal-workspace/app | ^4.23.0 / 4.23.0 | UI | CSS `shadcn/tailwind.css` và CLI thêm component | `@import "shadcn/tailwind.css"` trong `src/app/globals.css` |
| class-variance-authority | personal-workspace/app | ^0.7.1 / 0.7.1 | UI | Biến thể component (`cva`) | 4 file |
| cn | personal-workspace/app | ^0.5.2 / 0.5.2 | UI | **[Chưa xác minh]** vai trò; `src/lib/utils.ts` có hàm `cn` riêng | 14 file dùng `cn(` (có thể là hàm nội bộ, không phải package) |
| lucide-react | personal-workspace/app | ^1.70.0 / 1.70.0 | UI | Icon | 90 file |
| next-themes | personal-workspace/app | ^0.4.6 / 0.4.6 | UI | Light/Dark | 3 file (`theme-provider`, `theme-toggle`) |
| tw-animate-css | personal-workspace/app | ^1.4.0 / 1.4.0 | UI | Animation cho Tailwind | `@import "tw-animate-css"` trong `globals.css` |
| @xyflow/react | personal-workspace/app | 12.12.1 / 12.12.1 | UI | Sơ đồ AI Office | `src/components/ai-office-flow.tsx`; CSS import trong `globals.css` (import **hai lần**, dòng 2–3) |
| remotion | personal-workspace/app | 4.0.541 / 4.0.541 | other (video) | Composition ghép clip Muse | 4 file trong `src/modules/studio/remotion/` |
| @remotion/bundler | personal-workspace/app | 4.0.541 / 4.0.541 | other (video) | Bundle composition trước khi render | `src/modules/studio/render-job.ts` |
| @remotion/renderer | personal-workspace/app | 4.0.541 / 4.0.541 | other (video) | Render demo, đọc metadata media | 3 file (`render-job.ts`, `media-metadata`...) |
| @remotion/player | personal-workspace/app | 4.0.541 / 4.0.541 | other (video) | Xem trước video trong trình duyệt | dynamic import tại `src/components/studio/video-player-card.tsx:35` |
| dotenv | personal-workspace/app | 18.0.9 / 18.0.9 | other | Nạp `.env` cho script, worker, test | 9 file (`tests/setup.ts`, `worker/`, `scripts/`) |
| server-only | personal-workspace/app | 0.0.1 / 0.0.1 | build | Chặn module server lọt vào bundle client | 31 file; alias test trong `vitest.config.ts` |
| playwright-core | personal-workspace/app | 1.64.1 / 1.64.1 | other | **Khai báo nhưng không thấy dùng** | 0 import trong `src/`, `worker/`, `scripts/`, `tests/` **[Code]**. Playwright hiện chỉ dùng ở Python (`automation/browser/runtime.py`). Có thể là di sản từ driver Muse cũ **[Suy luận]** |

### devDependencies

| Tên | Project | Phiên bản khai báo / phiên bản khóa nếu xác minh được | Nhóm | Để làm gì trong project | Bằng chứng sử dụng |
|---|---|---|---|---|---|
| typescript | personal-workspace/app | ^5 / 5.9.3 | build | Kiểm kiểu (`strict: true`, target ES2017) | `tsconfig.json`; script `typecheck` |
| tsx | personal-workspace/app | 4.23.15 / 4.23.15 | build | Chạy worker và script TS | script `worker`, `worker:prompts`, `admin:promote`, `studio:*` |
| prisma | personal-workspace/app | 7.10.1 / 7.10.1 | database | CLI migrate/generate/seed | script `db:*`; `prisma.config.ts` |
| tailwindcss | personal-workspace/app | ^4 / 4.3.5 | UI | CSS utility | `@import "tailwindcss"` |
| @tailwindcss/postcss | personal-workspace/app | ^4 / 4.3.5 | build | Plugin PostCSS | `postcss.config.mjs` |
| eslint | personal-workspace/app | ^9 / 9.39.5 | lint | Lint | script `lint`; `eslint.config.mjs` |
| eslint-config-next | personal-workspace/app | 16.4.4 / 16.4.4 | lint | Rule core-web-vitals + typescript | `eslint.config.mjs` |
| prettier | personal-workspace/app | ^3.9.10 / 3.9.10 | lint | Định dạng | script `format`; `.prettierrc` |
| prettier-plugin-tailwindcss | personal-workspace/app | ^0.8.1 / 0.8.1 | lint | Sắp xếp class Tailwind | `.prettierrc` **[Suy luận]** (chưa mở file) |
| vitest | personal-workspace/app | 5.1.0 / 5.1.0 | testing | Unit + integration test | `vitest.config.ts`; 87 file test |
| @types/node | personal-workspace/app | 22.20.5 / 22.20.5 | build | Kiểu Node 22 | — |
| @types/pg | personal-workspace/app | 8.23.1 / 8.23.1 | build | Kiểu cho `pg` | — |
| @types/react | personal-workspace/app | ^19 / 19.3.0 | build | Kiểu React | — |
| @types/react-dom | personal-workspace/app | ^19 / 19.3.0 | build | Kiểu React DOM | — |

Ghi chú **[Code]**: `package.json` không có trường `engines`, dù rule yêu cầu Node 22. Phiên bản Node chỉ được ghi trong `AGENTS.md` và `Dockerfile` (`node:22.23-slim`).

## youtube-channel/remotion

| Tên | Project | Phiên bản khai báo / phiên bản khóa nếu xác minh được | Nhóm | Để làm gì trong project | Bằng chứng sử dụng |
|---|---|---|---|---|---|
| remotion | youtube-channel/remotion | ^4.0.0 / 4.0.541 | other (video) | Dựng video bằng React | `src/` |
| @remotion/cli | youtube-channel/remotion | ^4.0.0 / 4.0.541 | build | `remotion studio`, `render` | script `dev`, `build`, `upgrade` |
| react | youtube-channel/remotion | 19.3.1 / 19.3.1 | framework | Composition | `src/` |
| react-dom | youtube-channel/remotion | 19.3.1 / 19.3.1 | framework | Render | — |
| @remotion/eslint-config-flat (dev) | youtube-channel/remotion | ^4.0.0 / 4.0.541 | lint | Rule ESLint của Remotion | `eslint.config.mjs` |
| eslint (dev) | youtube-channel/remotion | 10.12.0 / 10.12.0 | lint | Lint | script `lint` |
| prettier (dev) | youtube-channel/remotion | 3.8.1 / 3.8.1 | lint | Định dạng | — |
| typescript (dev) | youtube-channel/remotion | 5.9.3 / 5.9.3 | build | Kiểm kiểu | `tsconfig.json` |
| @types/react (dev) | youtube-channel/remotion | 19.3.0 / 19.3.0 | build | Kiểu React | — |
| @types/web (dev) | youtube-channel/remotion | 0.0.166 / 0.0.166 | build | Kiểu Web API | — |

`engines`: `node ^20.19 || ^22.13 || >=24` **[Code]**. Pipeline Python trong `remotion/pipeline/` không có manifest **[Code]**. Hai manifest dùng ESLint khác major (9 ở app, 10 ở remotion) và Prettier khác bản (3.9.10 / 3.8.1); không gây lỗi vì độc lập nhau **[Suy luận]**.

## Python

`crawlers/requirements.lock` là lockfile có hash cho Python 3.12, cài trong venv riêng `D:\claude-storage-local\prompt-crawler\.venv` theo chú thích đầu file **[Code]**. File gồm cả gói gián tiếp; bảng dưới chỉ ghi gói được import trực tiếp.

| Tên | Project | Phiên bản khai báo / phiên bản khóa nếu xác minh được | Nhóm | Để làm gì trong project | Bằng chứng sử dụng |
|---|---|---|---|---|---|
| requests | personal-workspace/crawlers | ==2.34.2 (lock) | other (HTTP) | Gọi nguồn prompt | `adapters/chat.py`, `meigen.py`, `youmind.py`, `common/http.py` |
| curl-cffi | personal-workspace/crawlers | ==0.17.0 | other (HTTP) | Giả lập TLS trình duyệt | `adapters/meigen.py` |
| beautifulsoup4 | personal-workspace/crawlers | ==4.15.0 | other (parse) | Phân tích HTML | `adapters/prompthero.py`, `youmind.py` |
| opencv-python-headless | personal-workspace/crawlers | ==5.0.0.93 | other (media) | Xử lý ảnh/video | `adapters/chat.py`, `meigen.py`, `common/http.py` |
| pillow | personal-workspace/crawlers | ==13.0.0 | other (media) | Ảnh | `adapters/meigen.py`, `common/http.py` |
| numpy | personal-workspace/crawlers | ==2.5.4 | testing | Chỉ thấy trong test | `tests/test_chat.py`, `tests/test_http.py` |
| playwright | personal-workspace/automation | ==1.64.1 (trong lock của crawlers) | testing/automation | Điều khiển trình duyệt cho Muse | `automation/browser/runtime.py`. `automation/` không có manifest riêng; dùng venv nào: **[Chưa xác minh]** |

`tools/graphify-requirements.txt` pin môi trường Graphify (`graphifyy==0.9.104`, `networkx==3.6.1`, `numpy==2.4.6`, `PyYAML`, `RapidFuzz`, `tree-sitter` và khoảng 25 grammar) **[Code]**. Là công cụ dev, không phải phụ thuộc của app.

## Runtime

| Tên | Project | Phiên bản khai báo / phiên bản khóa nếu xác minh được | Nhóm | Để làm gì trong project | Bằng chứng sử dụng |
|---|---|---|---|---|---|
| Node.js | personal-workspace/app | 22 (`v22.23.4` qua nvm; Docker `node:22.23-slim`) | runtime | Chạy Next, worker | `personal-workspace/AGENTS.md`; `app/Dockerfile` |
| Node.js | youtube-channel/remotion | `^20.19 \|\| ^22.13 \|\| >=24` | runtime | Remotion | `remotion/package.json` |
| Python | personal-workspace/crawlers | 3.12 | runtime | Adapter crawl | Đầu `requirements.lock`; [memory.md](../../memory.md) 2026-11-10 |
| Python | Graphify | Theo venv `.tools/graphify/.venv` | runtime | Graph code | `tools/graphify.ps1` |
| PostgreSQL | personal-workspace | 17 (service Windows, cổng 5432; Docker `postgres:17`) | database | Dữ liệu app | `AGENTS.md`; `app/docker-compose.yml` |
| Bun | youtube-channel skill | 1.4.4 | runtime | `baoyu-url-to-markdown` | [memory.md](../../memory.md) 2026-11-08 |

## CLI và công cụ ngoài

| Tên | Project | Phiên bản khai báo / phiên bản khóa nếu xác minh được | Nhóm | Để làm gì trong project | Bằng chứng sử dụng |
|---|---|---|---|---|---|
| codex CLI | repo | 0.167.0 (theo memory) | AI | Implementer giao việc | [memory.md](../../memory.md); `.delegate/config.json` |
| agy (Antigravity CLI) | repo | **[Chưa xác minh]** | AI | Implementer giao việc | `.delegate/config.json` lane `fast` |
| Graphify | personal-workspace | graphifyy 0.9.104 | other | Graph code | `tools/graphify.ps1` |
| Archify | personal-workspace | theo `skill-release.json` của skill | other | Sơ đồ | `tools/archify.ps1` |
| Paperclip | personal-workspace | **[Chưa xác minh]** (cài ngoài repo) | AI | Điều phối agent, đang tắt | `tools/paperclip.ps1` |
| markitdown, notebooklm, yt-dlp, ffmpeg, whisper | skill | Xem memory | other | Công cụ của skill | [skills.md](skills.md) |
| psql | personal-workspace | PostgreSQL 17 | database | Truy vấn tay | `AGENTS.md` |
| Blender | youtube-channel | 5.2.3 LTS | other | Dựng 3D bằng script | [memory.md](../../memory.md) 2026-11-08 |

## Dịch vụ ngoài

| Tên | Project | Phiên bản khai báo / phiên bản khóa nếu xác minh được | Nhóm | Để làm gì trong project | Bằng chứng sử dụng |
|---|---|---|---|---|---|
| Nhà cung cấp AI tương thích OpenAI (DeepSeek, OpenAI, OpenRouter...) | personal-workspace | — | AI | Viết kịch bản Studio, demo AI Office | `src/modules/api-keys/registry.ts`, test `validateAndNormalizeBaseUrl` |
| YouTube Data API v3 | personal-workspace | — | other | Provider kiểu `youtube`, base URL khóa cứng `https://www.googleapis.com/youtube/v3` | `src/modules/api-keys/actions.test.ts` |
| Muse AI (web) | personal-workspace | — | AI | Sinh clip qua trình duyệt tự động | `src/modules/studio/muse/python-bridge.ts`, `automation/muse/` |
| Nguồn prompt: meigen, prompthero, prompts-chat, youmind | personal-workspace | — | other | Crawl kho prompt | CHECK constraint `key IN (...)` trong migration prompt crawl; `crawlers/adapters/` |
| Telegram Bot API | repo | — | other | Kênh trạng thái, đang tắt | `tg-bot/` |
| GitHub | repo | — | other | Remote `origin` | `AGENTS.md` mục Git |

## Manifest của skill và vendor

Các manifest này thuộc skill tải về, không phải phụ thuộc của project; không gộp vào bảng trên:

- `personal-workspace/.claude/skills/archify/package.json` (+ `package-lock.json`) **[Code]**.
- `.claude/skills/humanizer/.github/workflows/` (CI của upstream) **[Code]**.
- `skill-release.json`, `metadata.json` trong một số skill.
- `docs/skills/web-skills-sources.json`: nguồn và commit của 13 skill.

## Đáng chú ý

- `playwright-core` khai báo trong app nhưng không có import **[Code]**. Đề xuất ở [optimization.md](optimization.md).
- `cn` (package) có thể trùng với hàm `cn` trong `src/lib/utils.ts` **[Chưa xác minh]**: cần xem `utils.ts` import gì trước khi kết luận.
- `@xyflow/react/dist/style.css` import hai lần trong `globals.css` dòng 2–3 **[Code]**.
- Phần lớn phụ thuộc pin chính xác, một số dùng `^` (`@base-ui/react`, `shadcn`, `cva`, `cn`, `lucide-react`, `next-themes`, `tw-animate-css`, `prettier`, `tailwindcss`, `eslint`, `typescript`). Lockfile vẫn cố định bản cài; rule "pin them" trong `personal-workspace/AGENTS.md` mới áp dụng một phần **[Code]**.
