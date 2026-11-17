# Đề xuất tối ưu

[← Tổng quan](README.md) · Nhãn bằng chứng: xem [README](README.md#nhãn-bằng-chứng)

Hiện trạng: mọi mục dưới đây là **[Đề xuất]**, dựa trên bằng chứng **[Code]** hoặc **[Tài liệu]** ghi ở cột "Bằng chứng". Ngày 2026-11-14 đã sửa toàn bộ Nhóm 1 trừ việc tick roadmap (cần người dùng) và quyền đọc `.env.example` (chọn hướng (b), không đổi `settings.json`); các hàng đã làm có nhãn **[Đã sửa 2026-11-14]**, số dòng trong cột "Bằng chứng" là của bản trước khi sửa. Nhóm 2–4 chưa sửa. Không có mục nào dựa trên đo hiệu năng, `npm audit` hay chạy test, vì lần khảo sát này không chạy những thứ đó.

## Mức ưu tiên

| Mức | Nghĩa |
|---|---|
| P0 | Có thể gây lộ dữ liệu, mất dữ liệu, hoặc làm agent làm sai ngay. Sửa trước. |
| P1 | Rule/tài liệu lệch code làm agent hoặc người đọc hiểu sai; rủi ro bảo mật có điều kiện. |
| P2 | Nợ kỹ thuật, trùng lặp, chi phí context; nên làm khi chạm tới. |
| P3 | Gọn gàng, quy ước; làm khi rảnh. |

Thứ tự nhóm theo yêu cầu: (1) file agent và README, (2) personal-workspace, (3) skill, thư viện, docs chung, (4) dự án khác.

## Nhóm 1: AGENTS, CLAUDE, memory, context, README

| Ưu tiên | Vấn đề | Bằng chứng | Ảnh hưởng | Đề xuất cụ thể | Lợi ích | Công sức/rủi ro | Cách xác minh |
|---|---|---|---|---|---|---|---|
| P1 | **[Đã sửa 2026-11-14 theo (b)]** Deny `Read(./.env.*)` chặn cả `.env.example`, nhưng rule bảo dùng nó làm template | `.claude/settings.json` (deny); `personal-workspace/AGENTS.md` dòng 61; `docs/harness-enforcement.md` dòng 12 chỉ nhắc `.env` | Agent không đọc được template; người dùng tưởng tài liệu đúng | Chọn một: (a) thêm allow `Read(./**/.env.example)` nếu Claude Code ưu tiên allow cụ thể hơn deny **[Chưa xác minh]**, hoặc (b) chuyển danh sách tên biến sang `docs/` và ghi rõ trong `harness-enforcement.md` rằng `.env.*` bị chặn cả template | Hết mâu thuẫn | Thấp; (a) cần kiểm thứ tự ưu tiên deny/allow | Mở phiên mới ở gốc, thử đọc `.env.example` |
| P1 | **[Đã sửa 2026-11-14]** `personal-workspace/AGENTS.md` mô tả module sai | Dòng 12 "Three modules (YouTube, AI Engineer, AI Studio)"; dòng 64 "five modules"; code: 4 module bật/tắt (`modules/access/modules.ts` `TOGGLEABLE`) | Agent đặt code sai chỗ, hiểu sai quyền | Sửa dòng 12 thành danh sách module thật hoặc trỏ tới `modules/access/modules.ts`; sửa dòng 64 thành "4 module" | Agent hiểu đúng ranh giới | Thấp | So với `nav` và `TOGGLEABLE` |
| P1 | **[Đã sửa 2026-11-14]** Stack ghi GitHub Actions và GHCR nhưng chưa có CI | `personal-workspace/AGENTS.md` dòng 13; `git ls-files .github` rỗng | Đọc như tính năng có sẵn | Ghi "Kế hoạch: GitHub Actions/GHCR (chưa có)" | Không nhầm kế hoạch với hiện trạng | Thấp | `git ls-files .github` |
| P1 | **[Đã sửa 2026-11-14]** Danh sách env thiếu biến quan trọng | `personal-workspace/AGENTS.md` dòng 61 thiếu `STUDIO_SECRET_KEY`, `API_SECRET_KEY`, `STUDIO_STORAGE_DIR`, `PROMPT_*` | Máy mới chạy thiếu khóa mã hóa → lỗi lúc lưu API key | Thêm tên và vai trò (không giá trị); hoặc trỏ tới [security.md](personal-workspace/security.md#secret-và-biến-môi-trường) | Cài máy mới đủ | Thấp | `grep -rn "process.env\." app/src app/worker` |
| P1 | **[Đã sửa 2026-11-14]** `memory.md` dự án ghi proxy "xác thực phiên thật" | `personal-workspace/memory.md` mục 2026-11-08; `app/src/proxy.ts` chỉ kiểm cookie | Agent tưởng proxy đủ bảo vệ, bỏ kiểm quyền trong page/action | Sửa thành "proxy chỉ kiểm cookie; phiên thật kiểm ở `server/session.ts`" | Tránh lỗ hổng do hiểu sai | Thấp | Đọc `proxy.ts` |
| P2 | **[Đã sửa 2026-11-14]** `personal-workspace/context.md` lỗi thời | Muse ghi "driver Playwright" (nay `python-bridge.ts`); crawler "adapter ở T3" (đã có); thiếu realtime, api-keys, prompts, roadmap, today, `worker/prompts-main.ts`, `muse_demo_render` | Agent đọc mục lục sai | Viết lại bảng: mỗi module một dòng ngắn, bỏ chi tiết file | Rẻ hơn mỗi phiên, đúng hơn | Trung bình (49 dòng) | So với `ls app/src/modules` |
| P2 | **[Đã sửa 2026-11-14]** `dev-local.bat` mô tả thiếu | `personal-workspace/AGENTS.md` dòng 54 và `context.md` không nhắc `worker:prompts`, `PROMPT_WORKER_DISABLED`; `context.md` ghi "migrate" trong khi script chạy `db:deploy` | Người dùng không biết có worker thứ hai | Sửa một dòng ở `AGENTS.md`; `context.md` chỉ trỏ tới file | Đúng | Thấp | Đọc `dev-local.bat` dòng 30–42 |
| P2 | **[Đã sửa 2026-11-14]** `personal-workspace/memory.md` lệch thứ tự ngày | Mục 2026-11-13 đứng đầu file | Khó gộp/xóa mục cũ | Chuyển mục lên đúng chỗ | Dễ bảo trì | Thấp | Đọc file |
| P2 | **[Đã sửa 2026-11-14: 70 dòng]** `memory.md` gốc gần 100 dòng | 93 dòng (`wc -l`) | Sắp phải gộp | Gộp các mục Windows (Python, cache, PowerShell) thành một; chuyển luồng review task (2026-11-13) sang `personal-workspace/memory.md` | Còn chỗ cho bài học mới | Thấp | `wc -l` < 80 |
| P2 | **[Đã sửa 2026-11-14]** Mục Telegram nạp mỗi phiên dù đã tắt | `CLAUDE.md` mục Telegram ~10 dòng, "Off since 2026-11-07" | Tốn context | Giữ 1 dòng "Telegram tắt; chi tiết `tg-bot/README.md`", chuyển phần còn lại vào `tg-bot/README.md` | Bớt ~9 dòng mỗi phiên | Thấp; nhớ chuyển lại khi bật | Đọc `CLAUDE.md` |
| P2 | **[Chờ người dùng]** `build-roadmap.md` chưa tick mục nào ở giai đoạn 0–6 | Mọi `- [ ]` chưa tick; auth, app, Docker đã có | Không biết tiến độ thật | Người dùng duyệt từng mục và tick mục đã nghiệm thu (rule cấm tick chỉ vì có code) | Roadmap phản ánh thật | Trung bình, cần người dùng | Đếm `[x]` |
| P3 | **[Đã sửa 2026-11-14]** `AGENTS.md` gốc lặp danh sách skill và kế hoạch | Mục "What this repo is" liệt kê 15 skill, 6 kế hoạch; trùng `docs/skills/README.md`, `README.md` | Phải sửa 2–3 chỗ khi đổi | Giữ một câu + link tới `docs/skills/README.md` | Ít chỗ lệch | Thấp, nhưng Codex mất danh sách nếu không mở link | Grep tên skill |
| P3 | **[Đã sửa 2026-11-14]** Mục nhận ticket Tasks dài trong `AGENTS.md` | ~20 dòng ở "Receiving a task from the local Tasks app" | Nạp mỗi phiên | Giữ rule cấm (không đọc credential, không claim việc người khác), chuyển các bước vào `docs/delegate-tasks-tool.md` | Bớt context | Thấp | Đọc lại hai file |

### Từng rule: giữ, rút, chuyển, gộp

Đã làm hết các quyết định dưới đây ngày 2026-11-14.

| Rule (file → mục) | Quyết định | File đích |
|---|---|---|
| `AGENTS.md` → Per-project rules, Picking skills, Lessons, Conventions, Git | Giữ | — |
| `AGENTS.md` → What this repo is (danh sách skill/kế hoạch) | Rút | `docs/skills/README.md`, `README.md` |
| `AGENTS.md` → Receiving a task from the local Tasks app | Rút, giữ phần cấm | `docs/delegate-tasks-tool.md` |
| `AGENTS.md` → `.delegate/tasks/` workspace | Giữ | — |
| `CLAUDE.md` → Harness enforcement, Skills, Delegation | Giữ | — |
| `CLAUDE.md` → Telegram | Chuyển (để lại 1 dòng) | `tg-bot/README.md` |
| `personal-workspace/AGENTS.md` → Project rules | Giữ, sửa dòng 12–13 | — |
| `personal-workspace/AGENTS.md` → Graphify | Giữ | — |
| `personal-workspace/AGENTS.md` → Commands (đường dẫn psql, thư mục data, superuser.secret) | Chuyển phần chi tiết | `personal-workspace/docs/local-setup.md` (runbook mới) |
| `personal-workspace/AGENTS.md` → Paperclip (đang tắt) | Rút còn 1 dòng | `docs/skills/personal-workspace/paperclip.md` |
| `personal-workspace/AGENTS.md` → dòng 17 (comment Playwright) | Xóa | — |
| `personal-workspace/memory.md` → "Default view Tasks đổi sang board" | Xóa cùng các dòng trạng thái tính năng khác (là thay đổi tính năng) | git history |

## Nhóm 2: personal-workspace

| Ưu tiên | Vấn đề | Bằng chứng | Ảnh hưởng | Đề xuất cụ thể | Lợi ích | Công sức/rủi ro | Cách xác minh |
|---|---|---|---|---|---|---|---|
| P1 | `trustedOrigins` mới tin mọi origin http trên IPv4 nội bộ (chưa commit) | `app/src/server/auth.ts` (working tree, `trustedLanOrigins`); `next.config.ts` `allowedDevOrigins`; `dev-local.bat` `-H 0.0.0.0` | Trong mạng LAN chung (quán cà phê, công ty), trang từ máy khác có thể gửi request kèm cookie qua kiểm tra origin **[Suy luận]** | Chỉ bật khi `NODE_ENV=development` và qua biến opt-in (vd. `DEV_LAN_ORIGINS=192.168.1.10`); không dùng wildcard dải IP | Thu hẹp bề mặt CSRF | Thấp | Test `auth.ts` với origin lạ → bị từ chối |
| P1 | API Tasks chấp nhận request không có `Origin` chỉ cần header bắt đầu `Bearer ` | `app/src/modules/tasks/http.ts` dòng 42–50: không kiểm token | Không phải lỗ hổng trực tiếp vì vẫn cần cookie phiên **[Suy luận]**, nhưng tên gợi ý có xác thực Bearer, dễ bị hiểu nhầm. Token API đã bị xóa (memory 2026-11-13) | Bỏ nhánh `Bearer` hoặc đổi thành header riêng (`X-Delegate-Client`) và ghi comment lý do; `tools/delegate-tasks.mjs` đã gửi `Origin` nên không cần nhánh này **[Code]** (dòng 22, 93) | Rõ ràng, ít đường vào | Thấp; kiểm client khác có dựa vào không | `http.test.ts` thêm ca không Origin + Bearer giả |
| P1 | Docker Compose thiếu env và worker | `app/docker-compose.yml`: web không có `STUDIO_SECRET_KEY`/`API_SECRET_KEY`/`STUDIO_STORAGE_DIR`; không có service worker; Dockerfile không có Python | `docker compose up` chạy web nhưng Studio, crawler, API key không hoạt động | Ghi rõ trong `AGENTS.md`: "Compose hiện chỉ cho web + DB"; khi cần, thêm service `worker` dùng cùng image | Không kỳ vọng sai | Thấp (ghi chú) / Trung bình (service) | `docker compose config` |
| P1 | Postgres trong compose có mật khẩu mặc định | `app/docker-compose.yml` | Ổn khi port không publish; nguy hiểm nếu ai đó thêm `ports:` | Đọc mật khẩu từ `app/.env` (`${POSTGRES_PASSWORD:?}`) | Không có mật khẩu cố định trong git | Thấp | `grep POSTGRES_PASSWORD docker-compose.yml` |
| P2 | Rate limit Better Auth trong bộ nhớ | `auth.ts` `rateLimit` (storage mặc định) | Mất khi restart; không chia sẻ nếu chạy nhiều instance | Giữ khi chạy 1 instance tại nhà; chuyển `storage: "database"` khi deploy nhiều instance | — | Thấp | — |
| P2 | Hai module mã hóa AES-GCM gần trùng | `src/modules/studio/secret.ts`, `src/modules/api-keys/secret.ts` | Sửa một quên một | Gộp vào `src/server/secret.ts` (hoặc để api-keys dùng lại studio) | Một chỗ cho crypto | Trung bình; phải giữ format `v1:iv:tag:data` | Test hai module chạy trên cùng vector |
| P1 | Studio chặn bằng cột key cũ `StudioAiSettings.apiKeyEnc`, trong khi key đã chuyển sang `ApiProvider` | **[Code]** `studio/video-actions.ts:86-92`, `studio/scene-actions.ts:315`, `studio/ai-settings-actions.ts:275-282` trả `NO_AI_KEY` nếu cột này rỗng; `api-keys/api-keys-repo.ts:100-150` `migrateLegacyStudioAiSettings` chép key sang `ApiProvider` rồi đặt cột về `null`, được gọi trong `listApiProviders` (trang `/settings/api-keys`, `/youtube/settings`); `saveAiSettings` không còn ghi cột này | **[Suy luận, chưa xác minh]** người dùng mở trang cài đặt key một lần (hoặc chỉ có key mới trong `ApiProvider`) sẽ bị chặn tạo video, sinh lại cảnh, kiểm tra kết nối AI với `NO_AI_KEY` | Viết integration test tái hiện trước; nếu đỏ, đổi ba chỗ kiểm sang `getSelectedScriptwriterAiCredentials(userId)` (đã dùng trong `studio/ai-settings.ts:112`); sau đó mới tính bỏ cột cũ | Mở lại luồng Studio chính | Thấp (3 chỗ, có sẵn hàm) | Test: user chỉ có `ApiProvider` mặc định → `createVideoAction` không trả `NO_AI_KEY` |
| P2 | Cột trạng thái Studio/ApiProvider không có CHECK | Migration có CHECK cho crawl/tasks nhưng không cho `studio_*.status`, `api_providers.status` | Giá trị lạ lọt vào DB nếu có code ghi sai | Thêm CHECK trong migration mới | DB tự chặn | Thấp | `\d+ studio_jobs` |
| P2 | `playwright-core` khai báo nhưng không dùng | [libraries.md](libraries.md#personal-workspaceapp) | Tải và cài thừa | Xóa khỏi `package.json` sau khi grep lại cả `automation/` không cần | Gọn | Thấp | `npm run build` + test sau khi xóa |
| P2 | Không có CI | Không có `.github/workflows/` | Lint/typecheck/test chỉ chạy khi agent nhớ | Workflow tối thiểu: `npm ci`, `typecheck`, `lint`, `test` (bỏ integration hoặc dùng service postgres) | Bắt lỗi sớm | Trung bình | PR thử |
| P2 | Config e2e không có script | `vitest` e2e config riêng cho prompts, `package.json` không có script | Không ai chạy | Thêm `test:e2e` hoặc xóa config | Rõ ràng | Thấp | `npm run test:e2e` |
| P2 | File rất lớn | `tasks/repository.ts` 2232 dòng, `prompts/contracts.ts` 1475, `tasks/messages.ts` 1190 | Khó đọc, xung đột merge | Tách theo nhóm thao tác khi chạm tới, không tách riêng | Dễ review | Trung bình | — |
| P2 | Graphify cũ hơn HEAD và working tree | Graph build từ `3a92fd34`, HEAD `0ce113c`, 19 file đang sửa | Query trả kết quả cũ | Chạy `update .` sau khi commit thay đổi đang dở | Graph đúng | Thấp | Dòng "Built from commit" |
| P3 | `@xyflow/react/dist/style.css` import hai lần | `src/app/globals.css` dòng 2–3 | CSS lặp | Xóa một dòng | Gọn | Rất thấp | `npm run build` |
| P3 | Ba file barrel `index.ts` trái rule "không barrel" | **[Code]** `src/modules/prompts/import/index.ts` (4 `export *`), `prompts/media/index.ts` (2), `prompts/scheduler/index.ts` (3); rule ở `personal-workspace/AGENTS.md` dòng 51 **[Tài liệu]** | Agent đọc rule thấy code trái rule, không biết theo bên nào | Hoặc sửa import trỏ thẳng file rồi xóa barrel, hoặc ghi ngoại lệ vào rule | Rule và code khớp | Thấp | `grep -rn "from \"@/modules/prompts/\(import\|media\|scheduler\)\"" src` rồi `npm run typecheck` |
| P3 | Kiểm phiên chỉ ở page/action, proxy chỉ xem cookie | `proxy.ts`; `session.ts` | Đúng thiết kế ("Permission checks live in server pages and actions"), không phải lỗi | Giữ; chỉ sửa tài liệu (nhóm 1) | — | — | — |

## Nhóm 3: skill, thư viện, docs chung

| Ưu tiên | Vấn đề | Bằng chứng | Ảnh hưởng | Đề xuất cụ thể | Lợi ích | Công sức/rủi ro | Cách xác minh |
|---|---|---|---|---|---|---|---|
| P2 | Skill Remotion trùng | `youtube-channel/.claude/skills/remotion-captions`, `-create`, `-render` khác bản cùng tên trong `remotion-best-practices/` (`diff -rq`) | Hai bản lệch nhau, agent không biết bản nào đúng | Chọn một nguồn; xóa bản còn lại hoặc ghi rõ bản nào là upstream | Một sự thật | Thấp | `diff -rq` rỗng |
| P2 | `SKILL.md` rất lớn | paperclip 75 KB, graphify 52 KB, prompt-master 34 KB, humanizer 32.7 KB, last30days 31.8 KB | Tốn context khi nạp | Đã có rule không nạp graphify cho query; làm tương tự cho paperclip (đang tắt) | Bớt token | Thấp | — |
| P3 | Hai file sai quy ước tên | `demo-labs/AI_Neural_Office_Kien_Thuc_Trien_Khai.md`, `docs/setup/Kien_Truc_AI_Agent_Doanh_Nghiep.md` | Vi phạm `AGENTS.md` Conventions | `git mv` sang kebab-case tiếng Anh, sửa link | Đúng rule | Thấp | `git ls-files \| grep '[A-Z_]'` |
| P3 | `docs/repo-pending-tasks-2026-11-11.md` | Tên có ngày, nội dung là danh sách việc | Dễ lỗi thời | Người dùng xác nhận còn dùng không | — | — | — |

## Nhóm 4: dự án khác

| Ưu tiên | Vấn đề | Bằng chứng | Ảnh hưởng | Đề xuất cụ thể | Lợi ích | Công sức/rủi ro | Cách xác minh |
|---|---|---|---|---|---|---|---|
| P3 | 6 dự án có `memory.md` rỗng | 3–5 dòng, chỉ tiêu đề | Không sao; nạp rẻ | Giữ | — | — | — |
| P3 | `demo-labs/` chưa có thư mục thí nghiệm, chỉ có file rời | `ls demo-labs` | Lệch mô tả "one folder per experiment" | Chuyển file rời vào thư mục thí nghiệm hoặc `docs/` | Đúng cấu trúc | Thấp | `ls` |

## Làm ngay, làm tiếp, khi cần

- **Làm ngay** (mỗi việc < 15 phút, chỉ sửa tài liệu/1 dòng): xóa import CSS trùng; đổi tên hai file sai quy ước. Phần tài liệu của Nhóm 1 đã xong ngày 2026-11-14.
- **Làm tiếp**: quyết định `trustedOrigins` trước khi commit thay đổi LAN; bỏ nhánh `Bearer`; gộp `secret.ts`; CHECK cho cột trạng thái; xóa `playwright-core`; CI tối thiểu.
- **Khi cần**: rate limit bằng DB (khi nhiều instance); worker trong Compose (khi deploy); tách file lớn (khi sửa tới); bỏ cột `StudioAiSettings.apiKeyEnc` (chỉ sau khi ba chỗ kiểm `NO_AI_KEY` đã chuyển sang `ApiProvider`, xem hàng P1 ở Nhóm 2).

## Nợ kỹ thuật: cố ý hay lỗi

| Nợ | Loại | Lý do |
|---|---|---|
| Proxy chỉ kiểm cookie | Cố ý | `personal-workspace/AGENTS.md` đoạn Auth: kiểm quyền ở page/action **[Tài liệu]** |
| Prisma 7.10.1 thay vì bản mới | Cố ý | Adapter Better Auth chưa hỗ trợ Prisma 8 (`personal-workspace/AGENTS.md` mục Commands) **[Tài liệu]** |
| Rate limit trong bộ nhớ | Có vẻ cố ý (mặc định) | Chưa có tài liệu ghi nhận |
| Compose thiếu worker, Python | Chưa xong | `design-architecture.md` mục 8 là kế hoạch **[Tài liệu]** |
| Mật khẩu Postgres mặc định trong compose | Shortcut | Chưa có tài liệu ghi nhận |
| `secret.ts` trùng | Có vẻ do tách module api-keys sau | Chưa có tài liệu ghi nhận |
| `playwright-core` thừa | Có vẻ di sản driver Muse cũ | **[Suy luận]** |
| Studio còn kiểm key ở cột cũ | Có vẻ lỗi (chuyển dữ liệu xong nhưng chưa đổi nơi đọc) | **[Suy luận]**, chưa có tài liệu ghi nhận |
| Barrel `index.ts` trong `prompts/` | Lệch rule | Chưa có tài liệu ghi nhận |
| Roadmap chưa tick | Không rõ | Chưa có tài liệu ghi nhận |

## Thứ tự thực hiện

1. Quyết định về `trustedOrigins` (trước commit kế tiếp, vì đang nằm trong working tree).
2. Sửa tài liệu nhóm 1 (một commit `docs(rules)`): đã sửa 2026-11-14, chưa commit.
3. Bỏ nhánh `Bearer`, CHECK trạng thái, xóa CSS trùng, xóa `playwright-core` (mỗi việc một commit, chạy test liên quan).
4. Gộp `secret.ts`.
5. CI.
6. Các việc "khi cần".

## Tiêu chí xong

- `grep` các câu sai đã nêu (Three modules, five modules, GitHub Actions and GHCR như hiện trạng, "proxy xác thực phiên thật") không còn khớp.
- `personal-workspace/context.md` có một dòng cho mỗi thư mục trong `app/src/modules/`.
- `npm run typecheck`, `npm run lint`, `npm test` qua sau mỗi thay đổi code.
- `git ls-files | grep -E '[A-Z_]' | grep -v -E 'README|AGENTS|CLAUDE|SKILL|LICENSE|Dockerfile'` không còn hai file đã nêu.

## Người dùng cần quyết định

1. Giữ `trustedOrigins` cho LAN không, và nếu giữ thì giới hạn thế nào.
2. Cách xử lý `.env.example`: đã chuyển danh sách biến sang `personal-workspace/docs/local-setup.md`; có mở thêm quyền đọc template trong `settings.json` không là việc của người dùng.
3. Mục nào trong `build-roadmap.md` đã thật sự nghiệm thu.
4. Có cần CI và Compose đầy đủ (worker, Python) không, hay app chỉ chạy local.
5. Bản skill Remotion nào là bản chuẩn.
