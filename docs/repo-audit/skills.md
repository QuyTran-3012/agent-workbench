# Skill trong repo

[← Tổng quan](README.md) · Nhãn bằng chứng: xem [README](README.md#nhãn-bằng-chứng)

Hiện trạng: 15 skill dùng chung, 21 skill riêng của 3 project (11 personal-workspace, 8 youtube-channel, 2 cv-job-search) và 3 plugin bật trong `.claude/settings.json` **[Code]**. Danh mục tiếng Việt chính thức: [docs/skills/README.md](../skills/README.md); file này không thay nó, chỉ thêm cách kích hoạt, phụ thuộc và chỗ chồng lấn.

## Cách skill được tìm thấy

- **Nguồn chuẩn**: `.claude/skills/<tên>/SKILL.md` ở gốc. `.agents/skills` là symlink `-> ../.claude/skills` **[Code]** (`git ls-files -s` ghi mode 120000), nên Codex (tự tìm ở `.agents/skills`, theo [memory.md](../../memory.md) mục 2026-11-10) và Antigravity đọc cùng một bộ với Claude Code. Chỉ sửa trong `.claude/skills/`.
- **Skill riêng project**: `<project>/.claude/skills/`. Trong phiên Claude Code dùng để khảo sát, danh sách skill hiện cả skill lồng (ví dụ `archify`, `graphify`, `shadcn` kèm ghi chú "from personal-workspace/.claude/skills") **[Code]** (quan sát trong phiên). Codex và Antigravity có tự tìm skill lồng không: **[Chưa xác minh]**; `AGENTS.md` yêu cầu agent không tự tìm thì đọc `SKILL.md` bằng tay **[Tài liệu]**.
- **Plugin**: `superpowers`, `claude-code-setup`, `ponytail` được bật trong `enabledPlugins` **[Code]**. Bật trong cấu hình không chứng minh đã cài; trên máy khảo sát, các skill `superpowers:*`, `ponytail:*`, `claude-code-setup:*` có trong danh sách của phiên, nên ít nhất máy này đã cài **[Code]** (quan sát). Máy khác: **[Chưa xác minh]**.
- **Lệnh "/" và lệnh CLI là hai thứ khác nhau.** `/<tên-skill>` (hoặc `/<plugin>:<skill>`) là cách gọi skill trong Claude Code; mô hình cũng tự chọn skill theo `description`. Lệnh CLI (như `markitdown`, `codex exec`) là chương trình mà skill hướng dẫn chạy, phải cài riêng. Cột "Phụ thuộc" dưới đây liệt kê lệnh CLI xuất hiện trong `SKILL.md`, đếm bằng grep **[Code]**; chưa kiểm từng lệnh có trong PATH.
- Frontmatter đặc biệt **[Code]**: `last30days` có `user-invocable: true` và `argument-hint`; `shadcn` có `user-invocable: false` (không gọi bằng `/shadcn`, chỉ mô hình tự nạp); `markitdown` khai báo thêm trường frontmatter.

## Skill dùng chung (`.claude/skills/`)

| Tên skill | Lệnh "/" hoặc cách kích hoạt | Project/phạm vi | Skill để làm gì | Khi nên dùng | Nguồn bằng chứng |
|---|---|---|---|---|---|
| agy-delegate | `/agy-delegate`; tự nạp khi "giao cho Antigravity/agy". CLI: `agy`, `node` | Mọi project | Giao việc code cho Antigravity CLI, rồi review diff và tự commit | Người dùng yêu cầu giao cho agy | `.claude/skills/agy-delegate/SKILL.md`, `scripts/`; [doc](../skills/shared/agy-delegate.md) |
| api-design-principles | `/api-design-principles`; tự nạp khi thiết kế REST/GraphQL | Mọi project; `personal-workspace/AGENTS.md` chỉ định cho API | Nguyên tắc thiết kế API | Thiết kế/review route API | `SKILL.md`, `references/`; [doc](../skills/shared/api-design-principles.md) |
| codex-delegate | `/codex-delegate`. CLI: `codex`, `node`, `curl` | Mọi project | Giao việc code cho Codex CLI, review diff, tự commit | Người dùng yêu cầu giao cho Codex | `SKILL.md`, `scripts/`; [doc](../skills/shared/codex-delegate.md) |
| delegate-handoff | `/delegate-handoff`. Không chạy CLI, in prompt | Mọi project, cần job `.delegate/tasks/...` | In prompt bàn giao một task cho agent trong IDE, đánh dấu `running` | Task có `Giao qua: ide` | `SKILL.md`, `assets/`; [doc](../skills/shared/delegate-handoff.md) |
| delegate-plan | `/delegate-plan` | Mọi project | Chia việc, chấm độ phức tạp, đề xuất agent/model, tạo thư mục task; dừng chờ duyệt | Chỉ khi người dùng yêu cầu lên plan giao việc | `SKILL.md`, `assets/`; [doc](../skills/shared/delegate-plan.md) |
| delegate-quota | `/delegate-quota`. CLI: `codex`, `agy`, `node` | Mọi project | Xem quota còn lại của Codex/agy | Trước khi giao nhiều task | `SKILL.md`, `scripts/`; [memory.md](../../memory.md): không chạy `agy -p /usage` |
| delegate-setup | `/delegate-setup`. CLI: `node` | Mọi project | Cấu hình lane giao việc, ghi `.delegate/config.json` sau khi người dùng đồng ý | Đổi lane | `SKILL.md`; [.delegate/config.json](../../.delegate/config.json) |
| find-skills | `/find-skills`. CLI: `npx skills` | Mọi project | Tìm skill mới | Thiếu năng lực; cài vào `.claude/skills/` (rule `CLAUDE.md`) | `SKILL.md`; [memory.md](../../memory.md): `npx skills` lỗi trên Node 20.3.1 |
| grilling | `/grilling` | Mọi project | Chất vấn kế hoạch/quyết định | Chỉ khi người dùng yêu cầu | `SKILL.md`, `agents/` |
| humanizer | `/humanizer` | Mọi project | Viết lại văn bản bớt giọng AI | Chỉnh README, docs, blog | `SKILL.md` (32 KB), có `.github/workflows` riêng của bản vendor |
| last30days | `/last30days <chủ đề>` (`user-invocable: true`). CLI: `python3` 3.12, `yt-dlp` | Mọi project | Tổng hợp thảo luận 30 ngày trên Reddit, X, YouTube, HN... | Nghiên cứu xu hướng | `SKILL.md`, `scripts/`; [memory.md](../../memory.md) 2026-11-10 |
| markitdown | `/markitdown`. CLI: `markitdown`, `python`, `pip` | Mọi project; **bắt buộc** cho PDF/DOCX theo `AGENTS.md` | Chuyển file văn phòng, PDF, ảnh, audio sang Markdown | Trước khi đọc PDF/DOCX | `SKILL.md`, `scripts/` |
| notebooklm | `/notebooklm`. CLI: `notebooklm` (notebooklm-py), `uv`/`pip` | Mỗi project một notebook, ID ghi trong `AGENTS.md` | Quản lý notebook, nguồn, hỏi đáp | Khi project có notebook; luôn `-n <id>` | `SKILL.md`; rule NotebookLM trong `AGENTS.md` |
| prompt-master | `/prompt-master` | Mọi project | Viết/sửa prompt cho công cụ AI | Chỉ khi được nhờ viết prompt | `SKILL.md` (34 KB) |
| supabase-postgres-best-practices | `/supabase-postgres-best-practices` | Mọi project; chỉ định cho PostgreSQL trong personal-workspace | Thực hành tốt PostgreSQL: schema, index, migration, khóa | Trước khi sửa schema/migration/query | `SKILL.md`, `references/` |

Nguồn upstream và commit của 13 skill cài từ web: [docs/skills/web-skills-sources.json](../skills/web-skills-sources.json) **[Code]**.

## Skill riêng của personal-workspace

`personal-workspace/AGENTS.md` mục Skills có bảng chọn **[Tài liệu]**; doc tiếng Việt ở [docs/skills/personal-workspace/](../skills/personal-workspace/).

| Tên skill | Lệnh "/" hoặc cách kích hoạt | Project/phạm vi | Skill để làm gì | Khi nên dùng | Nguồn bằng chứng |
|---|---|---|---|---|---|
| archify | `/archify`. CLI: `./tools/archify.ps1`, `node` | personal-workspace | Sơ đồ kiến trúc/luồng dạng HTML | Khi cần sơ đồ; tài liệu thiết kế vẫn là nguồn | `SKILL.md`, `package.json` riêng; `.archify/` có 2 sơ đồ |
| frontend-design | `/frontend-design` | personal-workspace | Định hướng thị giác, đánh bóng màn hình | Trong chuẩn đã thống nhất | `SKILL.md` |
| graphify | `/graphify`. CLI: `powershell -NoProfile -File tools/graphify.ps1` (venv `.tools/graphify/.venv`) | personal-workspace | Graph code để query/path/explain | Trước grep đầu tiên; `update .` sau khi sửa code | `SKILL.md` (52 KB; rule bảo không cần nạp cho query); `tools/graphify-requirements.txt` |
| paperclip | `/paperclip`. CLI: `./tools/paperclip.ps1`, `npx paperclipai` | personal-workspace | Task và heartbeat Paperclip | Khi được giao; Paperclip đang tắt | `SKILL.md` (75 KB); [doc](../skills/personal-workspace/paperclip.md) |
| prisma-cli | `/prisma-cli`. CLI: `prisma` | personal-workspace | migrate, generate, seed | Hỏi trước lệnh xóa dữ liệu | `SKILL.md` |
| prisma-client-api | `/prisma-client-api` | personal-workspace | CRUD, quan hệ, transaction | Viết query Prisma | `SKILL.md` |
| prisma-orm-setup | `/prisma-orm-setup` | personal-workspace | Cài Prisma, nối PostgreSQL, sửa lỗi kết nối | Cài đặt/lỗi kết nối | `SKILL.md` |
| shadcn | Không gọi bằng "/" (`user-invocable: false`); tự nạp khi có `components.json`. CLI: `npx shadcn@latest` | personal-workspace | Thêm, ghép, sửa component shadcn | Việc UI liên quan | `SKILL.md`, `app/components.json` |
| ui-ux-pro-max | `/ui-ux-pro-max`. CLI: `python3 .../scripts/search.py` | personal-workspace | Thiết kế chính: chuẩn chung, UX, responsive | Việc thiết kế | `SKILL.md`, `data/`, `scripts/` |
| vercel-react-best-practices | `/vercel-react-best-practices` | personal-workspace | Viết/review React, Next, hiệu năng | Code React/Next | `SKILL.md`, `rules/` |
| web-design-guidelines | `/web-design-guidelines` | personal-workspace | Review UI và accessibility, tải guideline mới khi dùng | Chỉ khi người dùng yêu cầu | `SKILL.md` (1.2 KB) |

## Skill riêng của youtube-channel

| Tên skill | Lệnh "/" hoặc cách kích hoạt | Project/phạm vi | Skill để làm gì | Khi nên dùng | Nguồn bằng chứng |
|---|---|---|---|---|---|
| baoyu-url-to-markdown | `/baoyu-url-to-markdown`. CLI: `bun` | youtube-channel | Lấy nội dung URL thành Markdown | Lấy bài báo làm tư liệu | `SKILL.md`, `scripts/`; [memory.md](../../memory.md) 2026-11-08 (`BAOYU_EXTRACTOR=readability`) |
| hyperframes | `/hyperframes`. CLI: `npx hyperframes` | youtube-channel | Dựng video bằng HyperFrames | Video kiểu HyperFrames | `SKILL.md`; [doc](../skills/youtube-channel/hyperframes.md) |
| hyperframes-cli | `/hyperframes-cli` | youtube-channel | Tra lệnh CLI HyperFrames | Khi gõ lệnh CLI | `SKILL.md` |
| remotion-best-practices | `/remotion-best-practices`. CLI: `npx remotion` | youtube-channel | Thực hành Remotion; chứa 13 thư mục chủ đề con | Code Remotion | `SKILL.md` + thư mục con |
| remotion-captions | `/remotion-captions` | youtube-channel | Phụ đề Remotion | Thêm phụ đề | `SKILL.md` |
| remotion-create | `/remotion-create`. CLI: `npx create-video@latest` | youtube-channel | Tạo dự án Remotion | Dự án mới | `SKILL.md` |
| remotion-render | `/remotion-render` | youtube-channel | Render video | Xuất video | `SKILL.md` |
| watch-video | `/watch-video`. CLI: `yt-dlp`, `whisper`, `ffmpeg` | youtube-channel | Xem/nghe video để phân tích | Phân tích video mẫu | `SKILL.md`; [memory.md](../../memory.md) về ffmpeg, yt-dlp |

## Skill riêng của cv-job-search

| Tên skill | Lệnh "/" hoặc cách kích hoạt | Project/phạm vi | Skill để làm gì | Khi nên dùng | Nguồn bằng chứng |
|---|---|---|---|---|---|
| linkedin-profile-optimizer | `/linkedin-profile-optimizer` | cv-job-search | Tối ưu hồ sơ LinkedIn | Sửa hồ sơ LinkedIn | `SKILL.md`; [doc](../skills/cv-job-search/linkedin-profile-optimizer.md) |
| tech-resume-optimizer | `/tech-resume-optimizer` | cv-job-search | Tối ưu CV kỹ thuật | Sửa CV | `SKILL.md`; [doc](../skills/cv-job-search/tech-resume-optimizer.md) |

## Plugin

| Tên skill | Lệnh "/" hoặc cách kích hoạt | Project/phạm vi | Skill để làm gì | Khi nên dùng | Nguồn bằng chứng |
|---|---|---|---|---|---|
| superpowers (`brainstorming`, `writing-plans`, `executing-plans`, `systematic-debugging`, `verification-before-completion`, ...) | `/superpowers:<skill>` | Claude Code, mọi project | Quy trình: brainstorm → plan → làm; debug; kiểm trước khi xong | Theo bảng Skills trong `CLAUDE.md` | `enabledPlugins` trong `.claude/settings.json`; [doc](../skills/plugins/superpowers.md) |
| ponytail (`ponytail`, `ponytail-review`, `ponytail-audit`, ...) | `/ponytail:<skill>` | Claude Code | Thay đổi nhỏ nhất; review; audit cả repo | Review một thay đổi / cả repo | `.claude/settings.json`; [doc](../skills/plugins/ponytail.md) |
| claude-code-setup (`claude-automation-recommender`) | `/claude-code-setup:claude-automation-recommender` | Claude Code | Đề xuất tự động hóa Claude Code | Khi cấu hình harness | `.claude/settings.json`; [doc](../skills/plugins/claude-code-setup.md) |

Plugin chỉ có ở Claude Code, nên Codex và Antigravity không dùng được các quy trình trên **[Tài liệu]** (`CLAUDE.md`).

## Cách dùng nhóm delegate

Nhóm delegate cho Claude (hoặc Codex) làm **người điều phối**: chia việc, giao cho agent khác code, rồi tự review diff và commit. Agent nhận việc chỉ sửa file, không commit **[Tài liệu]** ([codex-delegate](../skills/shared/codex-delegate.md), [agy-delegate](../skills/shared/agy-delegate.md)).

### Sáu skill và vai trò

| Skill | Vai trò | Cách nói / lệnh | Nhãn |
|---|---|---|---|
| `delegate-setup` | Soạn bảng lane: loại việc nào giao CLI nào, model và effort nào. Chỉ ghi file khi bạn nói "yes" | "thiết lập lane cho repo này" | **[Tài liệu]** ([doc](../skills/shared/delegate-setup.md)) |
| `delegate-quota` | Xem quota Codex và agy trước khi giao nhiều task, hoặc sau lỗi 429 | "kiểm tra quota codex và agy", `/delegate-quota` | **[Tài liệu]** ([doc](../skills/shared/delegate-quota.md)) |
| `delegate-plan` | Chia việc thành task, chấm L1–L4, đề xuất agent và model, tạo thư mục task, **dừng chờ duyệt** | "lên plan giao việc", "chia việc cho các agent", "việc nào giao cho con nào" | **[Tài liệu]** ([doc](../skills/shared/delegate-plan.md)) |
| `codex-delegate` | Giao **một** task cho Codex CLI chạy nền qua `scripts/relay.mjs` | "giao cho Codex viết X, mình review" | **[Tài liệu]** |
| `agy-delegate` | Giao **một** task cho Antigravity CLI (`agy`) chạy nền | "giao cho agy viết X, mình review" | **[Tài liệu]** |
| `delegate-handoff` | In prompt để bạn dán sang IDE (Claude, Codex, Antigravity) cho task có `Giao qua` = `ide` | `delegate-handoff codex T2`, "handoff T3 cho agy" | **[Tài liệu]** ([doc](../skills/shared/delegate-handoff.md)) |

### Luồng đầy đủ

1. **Một lần mỗi máy:** `delegate-setup` ghi lane vào `.delegate/config.json`. Lane lấy từ repo phải được duyệt lại trên máy mới (dấu duyệt nằm trong `.git/`), nếu không sẽ hiện **untrusted** **[Tài liệu]**.
2. **Trước khi giao nhiều task:** `delegate-quota` (Codex qua `codex-quota.mjs`, agy qua `agy-quota.mjs`) **[Tài liệu]**.
3. **Lập plan:** `delegate-plan` viết `plan.md` và `Tn.brief.md`, rồi dừng. Bạn duyệt, chọn model và cách giao (`cli` / `ide`) cho từng task ở bước này **[Tài liệu]**.
4. **Giao từng task** theo thứ tự phụ thuộc, mặc định tuần tự:
   - `cli` → `codex-delegate` / `agy-delegate`. Relay lấy báo cáo cuối của agent, người lập plan ghi `Tn.report.md`.
   - `ide` → `delegate-handoff` in prompt; bạn dán sang IDE; agent nhận việc tự ghi `Tn.report.md` (file duy nhất nó được ghi trong `.delegate/`). Task giao Claude luôn là `ide` **[Tài liệu]**.
5. **Review mỗi task:** đọc báo cáo, chạy lại lệnh kiểm tra, đọc diff, so file đã sửa với danh sách brief cho phép, commit riêng. Skill không tự push **[Tài liệu]**.

Chỉ có một task và đã biết giao cho ai thì bỏ bước 3, gọi thẳng `codex-delegate` hoặc `agy-delegate` **[Tài liệu]** ([delegate-plan](../skills/shared/delegate-plan.md)).

### Lane hiện có

| Lane | CLI | Model | Effort | Nhãn |
|---|---|---|---|---|
| `fast` | agy | `gemini-3.8-flash-medium` | — | **[Code]** |
| `tests` | codex | `gpt-6-luna` | medium | **[Code]** |
| `feature` | codex | `gpt-6.1-sol` | medium | **[Code]** |
| `complex` | codex | `gpt-6.1-sol` | high | **[Code]** |

Nguồn: [`.delegate/config.json`](../../.delegate/config.json). Quy ước mức độ L1–L4 và model nằm ở `.delegate/model-conventions.md`, file này thắng bảng mặc định trong skill **[Tài liệu]**.

### Thư mục task

`.delegate/tasks/YYYY-MM-DD-<slug>/` gồm `plan.md` (bảng giao việc, trạng thái), `Tn.brief.md` (toàn bộ đề bài agent nhận), `Tn.report.md` (báo cáo cộng ghi chú review) và `runs/Tn/` (`result.json`, log của relay, không commit) **[Tài liệu]**.

### Luật đi kèm

- `delegate-plan`, `codex-delegate`, `agy-delegate` chỉ chạy **khi bạn yêu cầu** **[Tài liệu]** (`CLAUDE.md`).
- Việc L1–L2 (sửa bug, vài file, một thay đổi rõ ràng) làm luôn, không viết plan, brief hay handoff trừ khi bạn gọi tên **[Tài liệu]** (`AGENTS.md`).
- Song song tối đa 3 agent, chỉ khi các phần không chung file **[Tài liệu]** (`AGENTS.md`).
- Agent được giao không `git add`, không `git commit`, không sửa `.delegate/` (trừ file report được chỉ định) **[Tài liệu]** (`AGENTS.md`).
- Ticket kiểu `TASK-123` của app Tasks đi đường khác: `tools/delegate-tasks.mjs`, claim trước khi làm, xong thì nộp review chứ không tự Done **[Tài liệu]** ([delegate-tasks-tool.md](../delegate-tasks-tool.md)).

### Bẫy đã gặp

- Không chạy `agy -p /usage` bằng tay trong phiên thường: ngày 2026-11-08 lệnh này tốn ~49k token mà không ra số. Dùng `agy-quota.mjs` của `delegate-quota` **[Tài liệu]** (`memory.md`, doc delegate-quota). Hai nguồn này mô tả khác nhau về cùng lệnh; chưa thử lại nên **[Chưa xác minh]** bản nào đúng với agy hiện tại.
- `touchedFiles` của relay liệt kê mọi file đang đổi trong git, kể cả thay đổi có từ trước; so mtime để biết agent sửa gì **[Tài liệu]** (`memory.md`).
- Report Codex ghi trên Windows có BOM ở dòng đầu **[Tài liệu]** (`memory.md`).
- Máy này chưa có `codex` trên PATH theo doc codex-delegate **[Chưa xác minh]** (không chạy lại để kiểm).

## Thứ tự ưu tiên khi tự chọn skill

### Agent chọn thế nào

Bạn không phải gọi tên skill. Với mỗi yêu cầu, agent làm theo `AGENTS.md` (mục *Picking skills*) **[Tài liệu]**:

1. **So khớp theo thứ tự:** skill của project (`<project>/.claude/skills/`, khi đang làm trong thư mục đó) → skill dùng chung (`.claude/skills/`) → plugin trong `CLAUDE.md` (chỉ Claude Code). Danh mục để so là `docs/skills/README.md`.
2. **Mở đầu câu trả lời** bằng skill sẽ dùng, hoặc "không skill nào khớp", trong một dòng.
3. **Chỉ hiện bảng** (skill | vì sao hợp | có nên dùng) khi nhiều skill cùng khớp **và** chọn khác nhau thì cách làm khác nhau; khi đó agent dừng chờ bạn chọn.
4. **Khi trùng:** skill project thắng skill dùng chung; skill quy trình (brainstorming, debugging) đi trước skill chuyên môn; chỉ nạp skill task cần.
5. **Không khớp gì:** làm luôn. Thiếu hẳn một năng lực thì đề xuất tìm bằng `find-skills`, chỉ cài khi bạn đồng ý.

Ở Claude Code, description của skill tự nạp nên skill có thể tự kích hoạt theo câu bạn nói. Codex tìm skill qua `.agents/skills` nhưng không đọc `CLAUDE.md` và không có plugin; Antigravity đọc `SKILL.md` bằng tay **[Tài liệu]** (`memory.md`, `AGENTS.md`). Vì vậy bảng định tuyến dưới đây (từ `CLAUDE.md`) chỉ ràng buộc Claude Code.

### Bảng định tuyến (`CLAUDE.md`)

| Tình huống | Skill | Tự dùng? |
|---|---|---|
| App mới, tính năng/module mới, tái cấu trúc | `superpowers:brainstorming` → `writing-plans` → `executing-plans` | Có |
| Sửa bug, thay đổi nhỏ, sửa trong tính năng có sẵn | Không chuỗi trên, code luôn | Có |
| Bug hoặc test fail | `superpowers:systematic-debugging` | Có |
| Review một thay đổi / cả repo | `ponytail-review` / `ponytail-audit` | Có |
| Phản biện plan hay quyết định | `grilling` | **Chỉ khi bạn yêu cầu** |
| Giao code cho Antigravity / Codex | `agy-delegate` / `codex-delegate` | **Chỉ khi bạn yêu cầu** |
| Chia việc cho nhiều agent | `delegate-plan` | **Chỉ khi bạn yêu cầu** |
| Xem quota trước đợt giao lớn | `delegate-quota` | Có |
| Trước khi báo "xong" | `superpowers:verification-before-completion` | Có |

Nhãn: **[Tài liệu]** (`CLAUDE.md`, mục Skills).

### Ví dụ: bạn nói "lên plan"

"Lên plan" một mình không đủ để agent tự dùng `delegate-plan` hay `grilling`, vì cả hai đều ghi "chỉ khi bạn yêu cầu". Agent nhìn phần còn lại của câu **[Suy luận]** (từ bảng trên và description của từng skill):

| Bạn nói | Skill agent chọn | Vì sao |
|---|---|---|
| "lên plan làm tính năng X" / "lên plan app mới" | `superpowers:brainstorming` → `superpowers:writing-plans` (rồi `executing-plans` khi bạn duyệt) | Tính năng mới đi chuỗi brainstorming; skill quy trình đi trước |
| "lên plan giao việc", "chia việc cho Codex với agy", "việc nào giao cho con nào" | `delegate-plan` | Câu chứa đúng cụm kích hoạt trong description; đây chính là "bạn yêu cầu" |
| "grill plan này", "phản biện giúp", "soi lỗ hổng plan" | `grilling` | Có cụm kích hoạt; thường dùng **sau** khi đã có plan |
| "lên plan sửa lỗi Y" (một bug, vài file) | `superpowers:systematic-debugging`, không viết plan | Việc L1–L2 làm luôn; bug đi debugging |
| "lên plan cho X" mà X mơ hồ (không rõ mới hay nhỏ, có giao agent khác không) | Hiện bảng 2–3 skill, chờ bạn chọn | Chọn khác nhau thì cách làm khác nhau (bước 3 ở trên) |

Có thể nối nhiều skill trong một việc lớn: `brainstorming` → `writing-plans` → (bạn yêu cầu) `grilling` để phản biện plan → (bạn yêu cầu) `delegate-plan` để chia plan cho các agent → `delegate-quota` → giao task → `verification-before-completion` **[Suy luận]**.

Muốn chắc agent dùng đúng skill thì gõ thẳng lệnh, ví dụ `/delegate-plan`, `/grilling`, `/superpowers:brainstorming` **[Đề xuất]**.

## Chồng lấn

| Nhóm | Skill | Hiện trạng | Nhãn |
|---|---|---|---|
| Remotion | `remotion-captions`, `remotion-create`, `remotion-render` ở cấp ngoài **và** thư mục cùng tên trong `remotion-best-practices/` | `diff -rq` cho thấy hai bản **khác nhau**; không rõ bản nào mới hơn | **[Code]** |
| Giao việc | `delegate-plan` → `codex-delegate` / `agy-delegate` / `delegate-handoff` | Phân vai rõ trong description (plan, CLI, IDE) | **[Tài liệu]** |
| Thiết kế UI | `ui-ux-pro-max`, `frontend-design`, `web-design-guidelines` | `personal-workspace/AGENTS.md` ghi hai skill đầu không đè chuẩn của nhau | **[Tài liệu]** |
| Prisma | `prisma-cli`, `prisma-client-api`, `prisma-orm-setup`, `supabase-postgres-best-practices` | Ba skill Prisma chia theo việc; supabase lo PostgreSQL | **[Tài liệu]** |
| Review | `ponytail-review`, `superpowers:requesting-code-review`, lệnh có sẵn `code-review` | `CLAUDE.md` chọn `ponytail-review` | **[Tài liệu]** |
| Chuyển sang Markdown | `markitdown` (file), `baoyu-url-to-markdown` (URL) | Khác đầu vào, không trùng thật | **[Suy luận]** |
| HyperFrames | `hyperframes`, `hyperframes-cli` | Một dựng video, một tra lệnh | **[Suy luận]** |

Đề xuất xử lý: [optimization.md](optimization.md).
