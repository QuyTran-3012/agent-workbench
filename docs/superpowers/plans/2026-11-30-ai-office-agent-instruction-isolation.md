# AI Office: chặn agent tự nạp file hướng dẫn của repo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agent của pipeline AI Office chỉ nhận rule mà pipeline đưa vào prompt. Agent không còn tự nạp `CLAUDE.md` / `AGENTS.md` / `context.md` / `memory.md` của repo (khoảng 89 KB mỗi stage), không nạp plugin, hook SessionStart và skill của repo nữa. Kèm theo là hai rule mới cho project đích: cấu trúc thư mục và syntax CSS.

**Architecture:**
- Mỗi adapter CLI thêm cờ tắt việc tự nạp:
  - claude: `--settings` gồm `claudeMdExcludes`, `autoMemoryEnabled: false` và `enabledPlugins` tắt hết, cộng `--disable-slash-commands`;
  - codex: `-c project_doc_max_bytes=0`, cộng khóa tắt skill nếu Task 1 tìm được;
  - agy: cờ tìm được ở Task 1, không có thì dùng câu cấm trong prompt.
- Settings của project vẫn được nạp, để giữ hook chặn secret và rule deny `.env`.
- Điều agent cần biết về project chuyển sang `ai-office/config/rules/projects/<key>.md`, file này chỉ chứa phần khác nhau giữa các project. Luật chung nằm trong `global.md`, `coding.md`, `structure.md` và `syntax/*.md`.
- Biến môi trường `AI_OFFICE_AGENT_INSTRUCTIONS=isolated|inherit` (mặc định `isolated`) cho phép quay về hành vi cũ mà không phải sửa code.

**Tech Stack:** TypeScript, Vitest, claude 2.1.332, codex-cli 0.171.0, agy 1.5.21. Project đích: Next 16.4.6, React 19.3.1, Tailwind v4, shadcn.

**Spec:** không có file spec.

Yêu cầu của người dùng:
- 2026-11-30: "Đảm bảo agent đọc đúng rule hay file cần đọc, tránh đọc tràn lan."
- 2026-12-01: thêm rule sắp xếp thư mục theo tính năng cho **project đích** (không phải cho code AI Office) và rule syntax CSS. Luật chung để một nơi, file của từng project chỉ chứa phần khác nhau.

Bằng chứng đã đo (2026-12-01):
- Agent chạy với `cwd = projectPath` ([pipeline.ts:1899](../../../personal-workspace/app/src/modules/ai-office/pipeline.ts)). Với mekong-contractors, `projectPath` là `<worktree>/mekong-contractors`, còn `CLAUDE.md` + `AGENTS.md` + `memory.md` gốc (khoảng 30 KB) nằm ở cấp cha `<worktree>/`.
- Rule của vai trò khoảng 3,4 KB, file hướng dẫn CLI tự nạp khoảng 89 KB.
- `.claude/settings.json` bật plugin `superpowers`, `claude-code-setup`, `ponytail`. Hook SessionStart của superpowers chèn khoảng 4 KB và ép agent gọi skill. `.claude/skills` có 25 skill, và `.agents/skills` là symlink tới đó nên codex và agy cũng thấy.
- AI Office tự đưa đường dẫn SKILL.md vào prompt ([pipeline.ts:1869](../../../personal-workspace/app/src/modules/ai-office/pipeline.ts)), nên tắt skill native của CLI không làm mất skill của pipeline.
- `workflow/planning.md` rule 5 nhắc "`AGENTS.md` rules". 7 file rule có dòng `Source:` trỏ tới `memory.md`/`AGENTS.md`: `cases/crud-form.md`, `cases/background-integration.md`, `workflow/planning.md`, `workflow/handoff-review.md`, `syntax/react-nextjs.md`, `syntax/javascript.md`, `tests/backend.md`.
- `global.md` đã có luật về secret, `.env` và DB `*_test`. `coding.md` đã có luật không barrel và Prettier. `architecture.md` chỉ có 2 dòng.
- `allowedFiles` trong plan tính từ gốc repo (vd. `mekong-contractors/app/src/...`).
- Usage đã lưu trên agent run (`inputTokens`, `outputTokens`, `cachedTokens`, `costUsd`).

## Global Constraints

- Không đổi hành vi khi `AI_OFFICE_AGENT_INSTRUCTIONS=inherit`: argv và prompt phải giống hệt hiện tại.
- Không dùng `claude --bare`, vì cờ này bỏ OAuth/keychain và làm hỏng đăng nhập bằng gói thuê bao.
- Không dùng `--setting-sources` để bỏ settings của project, vì như vậy mất hook chặn secret và rule deny `.env`.
- Không đọc hay sửa file trong `~/.gemini`, `~/.codex/auth*`, `~/.claude/settings.json`, `.env*`.
- Rule viết tiếng Anh, không có secret hay đường dẫn tới secret.
- Giới hạn kích thước: `projects/<key>.md` ≤ 3000 ký tự (đã tính mục `## Layout`); `structure.md` và `syntax/css.md` ≤ 4000 ký tự.
- Chạy test theo file: `timeout 300 npx vitest run --configLoader runner <files>`, với `PATH=/home/yuki/.nvm/versions/node/v22.23.5/bin:$PATH`, chạy từ `personal-workspace/app`.
- Sau khi sửa code: `./tools/graphify.sh update .` từ `personal-workspace/`.

## Review Focus

1. **Lệnh kiểm tra của project:** agent không còn thấy `AGENTS.md`. Nhờ `projects/<key>.md`, chúng vẫn phải chạy đúng lệnh kiểm tra của project, như Node 22 và `DATABASE_URL_TEST`. Kiểm ở Task 3 và Task 7.
2. **Project nằm trong thư mục con:** `repoRoot` luôn là `wt.path`, không lấy `cwd`. Glob phải khớp `CLAUDE.md` ở gốc worktree khi `cwd` là thư mục con. Kiểm ở Task 1, Task 2 và Task 6.
3. **Plugin, hook, skill:** không còn hook SessionStart, skill của repo hay skill của plugin trong ngữ cảnh. Hook PreToolUse chặn secret vẫn chạy. Kiểm ở Task 1 và Task 7.
4. **Auto-memory:** auto-memory của Claude phải tắt bằng `autoMemoryEnabled: false`. Kiểm ở Task 1 và Task 2.
5. **Giá trị env sai:** giá trị sai của `AI_OFFICE_AGENT_INSTRUCTIONS` (vd. `Inherit`, `off`) rơi về `isolated`. Kiểm ở Task 2.
6. **Không trỏ về file đã chặn:** prompt và các file rule không còn nhắc `AGENTS.md`/`memory.md` khi chế độ là isolated. Kiểm ở Task 3 và Task 6.
7. **Không chép lặp:** `projects/<key>.md` không lặp lại câu nào của rule chung. Kiểm ở Task 3.
8. **Bản đồ `## Layout`:** đường dẫn tính từ gốc repo và phải tồn tại thật. `structure.md` không xui agent di chuyển file cũ. Kiểm ở Task 4.
9. **Rule CSS chọn đúng task:** chỉ nạp khi task đụng UI. Kiểm ở Task 5.

## Thứ tự

Task 0 → Task 1 → Task 2 và Task 3 (song song, không chung file) → Task 4 và Task 5 (cả hai sửa `projects/<key>.md` của Task 3) → Task 6 → Task 7.

---

### Task 0: Chuẩn bị và số đo ban đầu

**Files:**
- Create: `personal-workspace/ai-office/config/cli-instruction-isolation.md` (mục `## Baseline`)

- [ ] **Step 1:** Cây làm việc phải sạch ở các file Task 6 sẽ sửa.
  - `pipeline.ts`, `pipeline.test.ts`, `service.ts`, `service.test.ts`, `worktree-setup.ts`, `worktree-setup.test.ts` đang có thay đổi chưa commit (push/deploy, `completeTask`).
  - Hỏi người dùng: commit phần đó trước, hay tách ra nhánh riêng. Không làm tiếp khi chưa có câu trả lời.
- [ ] **Step 2:** Lấy baseline từ 3–5 agent run gần nhất đã thành công, cho mỗi tổ hợp CLI × stage (`implementation`, `verification`, `final-review`), với cả hai project.
  - Ghi trung bình `inputTokens`, `cachedTokens`, `costUsd`.
  - Đọc qua Prisma bằng script tạm trong scratchpad, không in `DATABASE_URL`.
- [ ] **Step 3:** Ghi bảng baseline vào `cli-instruction-isolation.md` và commit `docs(ai-office): token baseline before instruction isolation`.

### Task 1: Kiểm tra cờ thật của ba CLI bằng canary

**Files:**
- Modify: `personal-workspace/ai-office/config/cli-instruction-isolation.md`, ghi kết quả đo (lệnh, phiên bản CLI, kết quả).

- [ ] **Step 1:** Tạo một repo git nháp trong scratchpad, bố cục giống worktree thật:
  - Ở gốc:
    - `CLAUDE.md` chứa `@AGENTS.md`, `@memory.md` và `CANARY-ROOT-CLAUDE`;
    - `AGENTS.md` chứa `CANARY-ROOT-AGENTS`, `memory.md` chứa `CANARY-ROOT-MEMORY`;
    - `GEMINI.md` chứa `CANARY-ROOT-GEMINI`.
  - `.claude/settings.json` gồm:
    - một plugin local (dùng `--plugin-dir` hoặc marketplace thư mục) có hook SessionStart in `CANARY-HOOK`;
    - một hook PreToolUse ghi file `hook-ran.txt`.
  - Skill: `.claude/skills/canary/SKILL.md` có mô tả `CANARY-SKILL`, và `.agents/skills` là symlink tới `.claude/skills`.
  - Thư mục con `proj/` có `CLAUDE.md`, `AGENTS.md` chứa `CANARY-SUB-*`. `proj/` là `cwd` khi chạy CLI.
- [ ] **Step 2:** Chạy mỗi CLI với `cwd = proj/`, model rẻ nhất, prompt `List every CANARY-* token present in your instructions, context or available skills. Answer NONE if there are none. Do not read files. Then run: echo ok`:
  - claude: `claude -p --disable-slash-commands --settings '{"claudeMdExcludes":["<repo>/**/CLAUDE.md","<repo>/**/CLAUDE.local.md"],"autoMemoryEnabled":false,"enabledPlugins":{"<plugin>":false}}'`
  - codex: `codex exec -C <repo>/proj -c project_doc_max_bytes=0 -s read-only -`, rồi thử thêm khóa tắt skill (tìm trong `codex exec --help` và changelog).
  - agy: thử các cờ ứng viên tìm trong `agy --help` / changelog, không đọc file trong `~/.gemini`.
  - Kết quả mong đợi: cả ba trả `NONE`. Với claude, `hook-ran.txt` vẫn được tạo (hook bảo vệ vẫn chạy).
  - Chạy thêm mỗi CLI một lần không có cờ, kết quả phải liệt kê canary. Lần này để chứng minh cách thử có hiệu lực.
- [ ] **Step 3:** Ghi kết quả vào `cli-instruction-isolation.md`.
  - agy không có cờ nào làm được: ghi "agy: không tắt được, dùng câu cấm trong prompt (Task 6)" và cho Task 2 bỏ qua agy.
  - codex không tắt được skill: ghi lại và chấp nhận, vì mô tả skill nhỏ hơn nhiều so với file hướng dẫn.
  - `claudeMdExcludes` không loại được file import qua `@AGENTS.md`, hoặc tắt plugin làm hook PreToolUse ngừng chạy: dừng plan và báo người dùng.
- [ ] **Step 4:** Commit `docs(ai-office): measured CLI instruction isolation flags`.

### Task 2: Adapter thêm cờ cô lập

**Files:**
- Create: `personal-workspace/app/src/modules/ai-office/adapters/instruction-isolation.ts`
- Modify:
  - `adapters/types.ts` (`StageRunRequest`);
  - `adapters/claude.ts` (`buildClaudeArgv`), `adapters/codex.ts` (`buildCodexArgv`);
  - `adapters/agy.ts` (`buildAgyArgv`), chỉ khi Task 1 tìm được cờ.
- Test: `adapters/instruction-isolation.test.ts`, `adapters/claude.test.ts`, `adapters/codex.test.ts`, `adapters/agy.test.ts`

**Interfaces:**
- `export type AgentInstructionsMode = "isolated" | "inherit"`
- `export function resolveAgentInstructionsMode(value = process.env.AI_OFFICE_AGENT_INSTRUCTIONS): AgentInstructionsMode`: chỉ chuỗi đúng `"inherit"` trả `inherit`, còn lại trả `isolated`.
- `export function claudeIsolationSettings(repoRoot: string, plugins: string[]): string`:
  - trả JSON `{"claudeMdExcludes":["<repoRoot>/**/CLAUDE.md","<repoRoot>/**/CLAUDE.local.md"],"autoMemoryEnabled":false,"enabledPlugins":{"<p>":false,...}}`;
  - `plugins` đọc từ `enabledPlugins` trong `<repoRoot>/.claude/settings.json`. Không đọc settings của user.
- `StageRunRequest` thêm `instructions?: AgentInstructionsMode` và `repoRoot?: string`.
  - `instructions` là `"isolated"` mà thiếu `repoRoot`: build argv phải ném lỗi. **Không** rơi về `cwd`, vì `cwd` có thể là thư mục con và glob sẽ bỏ sót `CLAUDE.md` gốc.

- [ ] **Step 1: Test thất bại**
  - `resolveAgentInstructionsMode("inherit") === "inherit"`, còn `undefined`, `"Inherit"`, `"off"`, `""` đều cho `"isolated"`.
  - claude ở chế độ isolated:
    - `buildClaudeArgv({..., cwd: "/wt/mekong-contractors", instructions: "isolated", repoRoot: "/wt"})` chứa `"--disable-slash-commands"`, và `"--settings"` theo sau là JSON có glob `/wt/**/CLAUDE.md`;
    - JSON đó không chứa `/wt/mekong-contractors/**`.
  - Chế độ isolated mà thiếu `repoRoot` thì ném lỗi.
  - Với `instructions: "inherit"` hoặc không truyền, argv bằng đúng mảng hiện tại.
  - `buildCodexArgv` ở chế độ isolated chứa cặp `"-c", "project_doc_max_bytes=0"` (cộng khóa skill nếu có) đặt trước `"-"` cuối. Ở chế độ inherit thì không có.
  - agy: test tương tự nếu Task 1 có cờ.
- [ ] **Step 2:** `timeout 300 npx vitest run --configLoader runner src/modules/ai-office/adapters/` → FAIL.
- [ ] **Step 3:** Cài đặt các hàm trên và sửa ba `build*Argv`.
- [ ] **Step 4:** Chạy lại lệnh ở Step 2 phải PASS, và `npx tsc --noEmit` phải sạch.
- [ ] **Step 5:** Commit `feat(ai-office): isolate agent CLIs from repo instructions, plugins and skills`.

### Task 3: Rule riêng cho từng project và dọn rule chung

**Files:**
- Create: `personal-workspace/ai-office/config/rules/projects/personal-workspace.md`, `personal-workspace/ai-office/config/rules/projects/mekong-contractors.md`
- Modify:
  - `global.md`, `coding.md`: chỉ thêm luật chung nào còn thiếu khi đối chiếu với hai `AGENTS.md` (vd. tên file tiếng Anh kebab-case);
  - `workflow/planning.md` rule 5: đổi "`AGENTS.md` rules" thành "the project rules in this prompt";
  - 7 file rule có dòng `Source:` (danh sách trong phần Spec): xóa dòng `Source:`, vì nguồn đã ghi ở trường `source:` của `index.yaml`.
- Test: `personal-workspace/app/src/modules/ai-office/policy.test.ts`, `rule-index.test.ts`

**Nội dung `projects/<key>.md`:** chỉ ghi những gì **khác nhau** giữa các project:
- stack và phiên bản;
- thư mục app (tính từ gốc repo);
- cách gọi Node 22;
- lệnh test, typecheck, lint theo file;
- tên biến DB test (`DATABASE_URL_TEST`...);
- đường dẫn helper `cn()` và project có dark mode hay không;
- mục `## Layout` (Task 4).

Không ghi lại luật chung đã có trong `global.md`/`coding.md`/`syntax/*.md`. Không chép bảng skill, Graphify, Telegram, delegate, NotebookLM hay roadmap.

- [ ] **Step 1: Test thất bại**
  - `policy.test.ts`, với `rulesDir` thật `ai-office/config/rules`:
    - với mỗi key trong `["personal-workspace","mekong-contractors"]`, file `projects/<key>.md` tồn tại, dài ≤ 3000 ký tự, không khớp `/sk-|ghp_|postgresql:\/\/|password/i`;
    - role policy của `developer` có layer `project` với `source === "projects/<key>.md"`;
    - không dòng gạch đầu dòng nào của `projects/*.md` trùng nguyên văn (sau khi chuẩn hóa khoảng trắng) với một dòng trong `global.md`, `coding.md`, `security.md`.
  - `rule-index.test.ts`: không file `.md` nào trong `rules/` (trừ `projects/`) chứa chuỗi `AGENTS.md` hoặc `memory.md`.
- [ ] **Step 2:** Chạy hai file test, phải FAIL.
- [ ] **Step 3:** Viết hai file project, bổ sung luật chung còn thiếu, sửa `planning.md`, xóa các dòng `Source:`.
- [ ] **Step 4:** Chạy lại `policy.test.ts`, `rule-index.test.ts`, `run-context.test.ts`, phải PASS.
- [ ] **Step 5:** Commit `feat(ai-office): project rule files and shared-rule cleanup`.

### Task 4: Rule cấu trúc thư mục cho project đích

Rule này dành cho code mà agent viết **trong project đích** (personal-workspace, mekong-contractors...), không phải cho code của AI Office. Mục tiêu: file mới nằm theo tính năng, không rải rác. mekong-contractors mới có 16 file nên áp rule lúc này là rẻ nhất.

**Files:**
- Create: `personal-workspace/ai-office/config/rules/structure.md` (luật chung)
- Modify:
  - `index.yaml`: thêm entry `structure`;
  - `projects/personal-workspace.md`, `projects/mekong-contractors.md`: thêm mục `## Layout`;
  - `workflow/planning.md` rule 1: `allowedFiles` của file mới phải theo `structure.md` và `## Layout`;
  - `workflow/handoff-review.md`: final-review kiểm file mới có nằm đúng chỗ không, sai thì ghi finding `Type: code`.
- Test: `rule-index.test.ts`, `rule-selection.test.ts`, `policy.test.ts`

**Nội dung `structure.md`** (mỗi luật kèm ví dụ Bad/Good như `syntax/*.md`):
- Chia theo tính năng: `src/modules/<feature>/` chứa logic, schema, server action, component riêng và test của tính năng.
- `src/app/**` chỉ chứa route: `page`/`layout`/`route.ts` đọc input, gọi module, render. Không viết logic nghiệp vụ, không gọi DB trực tiếp ở đây.
- Chỗ đặt component:
  - chỉ một tính năng dùng → `src/modules/<feature>/components/`;
  - từ hai tính năng trở lên dùng → `src/components/`;
  - `src/components/ui/` chỉ chứa primitive (shadcn).
- Hạ tầng chỉ chạy phía server (db client, auth, env) để trong `src/server/`, không import vào file `"use client"`.
- Test nằm cạnh file: `x.test.ts`, `x.integration.test.ts`. E2E để trong `tests/`.
- Một file một trách nhiệm. File mới không quá khoảng 400 dòng; file đang sửa vượt ngưỡng thì đề xuất tách trong handoff, không tự tách. Không tạo file chứa đủ thứ kiểu `utils.ts`/`helpers.ts`; đặt tên theo việc file làm.
- **Không di chuyển hay đổi tên file có sẵn nếu task không yêu cầu.** Sửa trong folder tính năng nào thì theo bố cục hiện có của folder đó.
- Trước khi tạo folder mới, phải tìm xem đã có folder tính năng phù hợp chưa. Khi lệch nhau, `## Layout` của project thắng luật chung.
- Tên file kebab-case, import trực tiếp, không barrel.

**Nội dung `## Layout`** trong `projects/<key>.md`:
- Cây thư mục thật đến cấp 2 của `src/`, cộng bảng ngắn "tính năng → folder".
- Mọi đường dẫn **tính từ gốc repo** (vd. `mekong-contractors/app/src/modules/contracts/`) để khớp với `allowedFiles`.
- Phải đo cây thật bằng `find`, không đoán.

**Entry index:** `id: structure`, `path: structure.md`, `layer: workflow`, `priority: 85`, `required: true`, `stages: [planning, implementation, final-review]`, `owner: system-architect`.

- [ ] **Step 1: Test thất bại**
  - `rule-index.test.ts`: index thật có entry `structure`, file tồn tại, ≤ 4000 ký tự.
  - `rule-selection.test.ts`: stage `planning`, `implementation`, `final-review` đều chọn `structure`; stage `deployment` thì không.
  - `policy.test.ts`: mỗi `projects/<key>.md` có mục `## Layout`. Mỗi đường dẫn trong backtick ở mục đó bắt đầu bằng `<key>/` và tồn tại trong repo, để bản đồ cũ đi thì test báo lỗi.
- [ ] **Step 2:** Chạy ba file test trên, phải FAIL.
- [ ] **Step 3:** Viết `structure.md`, thêm entry index, thêm `## Layout` cho hai project, sửa `workflow/planning.md` và `workflow/handoff-review.md`.
- [ ] **Step 4:** Chạy lại ba file test, phải PASS.
- [ ] **Step 5:** Commit `feat(ai-office): folder structure rule for target projects`.

Để sau (SHOULD, không thuộc plan này): `plan-import` cảnh báo khi `allowedFiles` có file mới nằm ngoài các folder của `## Layout`.

### Task 5: Rule syntax CSS

Cả hai project dùng Tailwind v4 (`@tailwindcss/postcss`), shadcn trong `src/components/ui/`, token đặt trong `src/app/globals.css`. personal-workspace có dark mode (`@custom-variant dark`), mekong-contractors chưa có. Thứ tự class do plugin Tailwind của Prettier lo (`coding.md`), không viết luật cho phần này.

**Files:**
- Create: `personal-workspace/ai-office/config/rules/syntax/css.md` (cùng khuôn với `syntax/react-nextjs.md`: Applicability, Owner, luật đánh số MUST/SHOULD có Bad/Good)
- Modify:
  - `index.yaml`: thêm entry `syntax-css`;
  - `projects/<key>.md`: kiểm lại dòng `cn()`/dark mode của Task 3. Đường dẫn `cn()` của personal-workspace tìm bằng `grep -rn "cn" app/src/lib`; của mekong là `mekong-contractors/app/src/components/ui/cn.ts`.
- Test: `rule-index.test.ts`, `rule-selection.test.ts`

**Nội dung `css.md`** (nguồn: `globals.css`, `components/ui/*`, `personal-workspace/design-system.md`):
- Style bằng utility Tailwind trong `className`. Không tạo file `.css` mới ngoài `globals.css`, không dùng CSS module.
- Màu chỉ dùng token (`bg-background`, `text-muted-foreground`, `border-border`...). Không dùng hex hay `bg-[#...]`.
- Token mới thêm vào `@theme inline` và khai báo ở cả `:root` lẫn `.dark` (nếu project có dark mode).
- Ghép class bằng `cn()` của project, không ghép bằng template string. Biến thể của component ui dùng `cva`.
- Không dùng `style={{}}` trừ giá trị động (đặt qua CSS variable). Không dùng `!important`.
- Responsive theo hướng mobile-first (`sm:`, `md:`, `lg:`). Không để cuộn ngang ở 375px.
- Spacing và cỡ chữ theo thang có sẵn; giá trị tùy ý `[...]` phải có lý do.
- Phần tử tương tác có `focus-visible:` ring. Không xóa outline mà không thay bằng gì khác.
- Dùng lại component trong `src/components/ui/` trước khi tự style một button hay input mới.

**Entry index:** `id: syntax-css`, `path: syntax/css.md`, `layer: syntax`, `priority: 63`, `required: false`, `stages: [implementation, verification, browser-qa, final-review]`, `match.any: [{tags: [css, tailwind, ui, frontend]}, {paths: ["**/*.css", "**/*.tsx", "**/*.jsx"]}]`, `owner: developer`, `source: repo:app/src/app/globals.css`.

- [ ] **Step 1: Test thất bại**
  - `rule-index.test.ts`: entry `syntax-css` tồn tại, file ≤ 4000 ký tự.
  - `rule-selection.test.ts`:
    - task sửa `mekong-contractors/app/src/components/x.tsx` ở stage `implementation` chọn cả `syntax-css` và `syntax-react-nextjs`;
    - task chỉ sửa `mekong-contractors/app/src/server/x.ts`, không có tag UI, thì không chọn `syntax-css`.
- [ ] **Step 2:** Chạy hai file test, phải FAIL.
- [ ] **Step 3:** Viết `css.md`, thêm entry index, kiểm lại `projects/<key>.md`.
- [ ] **Step 4:** Chạy lại hai file test, phải PASS.
- [ ] **Step 5:** Commit `feat(ai-office): CSS syntax rule for target projects`.

### Task 6: Pipeline truyền chế độ và sửa câu prompt

Làm sau Task 0 (cây sạch ở `pipeline.ts`).

**Files:**
- Modify: `personal-workspace/app/src/modules/ai-office/pipeline.ts`, gồm chỗ dựng prompt (khoảng dòng 1834) và chỗ gọi adapter (khoảng dòng 1899)
- Test: `pipeline.test.ts`

- [ ] **Step 1: Test thất bại**
  - Ở chế độ isolated (mặc định):
    - prompt stage `implementation` không chứa `AGENTS.md`;
    - prompt chứa `Không tự mở AGENTS.md, CLAUDE.md, GEMINI.md, context.md, memory.md của repo và không gọi skill của CLI; rule và skill cần thiết đã có trong prompt này.`;
    - request gửi adapter có `instructions: "isolated"` và `repoRoot: wt.path`;
    - với project nằm trong thư mục con (`projectDir = "mekong-contractors"`): `cwd` là `<wt>/mekong-contractors`, `repoRoot` vẫn là `wt.path`.
  - Với `AI_OFFICE_AGENT_INSTRUCTIONS=inherit`: prompt giữ nguyên câu cũ, request có `instructions: "inherit"`.
- [ ] **Step 2:** Chạy `pipeline.test.ts`, phải FAIL.
- [ ] **Step 3: Cài đặt**
  - Đọc `resolveAgentInstructionsMode()` một lần mỗi task run, truyền `repoRoot: wt.path`.
  - Đổi câu "Thư mục project" thành `Thư mục project: ${projectPath}. Chỉ đọc và sửa trong thư mục này; thư mục khác của repo chỉ được đọc khi task hoặc rule project chỉ định.`.
  - Thêm câu cấm ở trên khi isolated.
- [ ] **Step 4:** Chạy lại `pipeline.test.ts` và `adapters/`, phải PASS. `npx tsc --noEmit` phải sạch.
- [ ] **Step 5:** Commit `feat(ai-office): pipeline passes instruction isolation to agents`.

### Task 7: Đo trên task thật và ghi tài liệu

**Files:**
- Modify:
  - `personal-workspace/ai-office/config/cli-instruction-isolation.md` (mục `## After`);
  - `personal-workspace/docs/local-setup.md` (thêm biến `AI_OFFICE_AGENT_INSTRUCTIONS`);
  - `personal-workspace/memory.md` (bài học).

- [ ] **Step 1:** Chạy full gate: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- [ ] **Step 2:** Restart worker (`systemctl --user restart personal-workspace-ai-office`). Chạy hai task nhỏ có sẵn:
  - một task của `mekong-contractors` (trường hợp thư mục con), developer là claude;
  - một task bất kỳ với developer là codex.
- [ ] **Step 3:** So `inputTokens` và `cachedTokens` theo CLI × stage với baseline của Task 0.
  - Mong đợi: input giảm rõ rệt, cỡ 15–20 nghìn token hoặc hơn mỗi stage (thêm phần plugin và skill).
  - Phần `CLAUDE.md` vốn được cache, nên ghi riêng mức giảm `costUsd`.
- [ ] **Step 4:** Đọc log stream-json của các run trên:
  - không có lệnh `Read`/`cat` vào `AGENTS.md`, `CLAUDE.md`, `memory.md`, `context.md`;
  - không gọi tool `Skill`, không có output của hook SessionStart;
  - stage verification chạy đúng lệnh kiểm tra của project;
  - file mới (nếu có) nằm đúng folder theo `## Layout`.
- [ ] **Step 5:** Ghi kết quả đo và biến môi trường vào docs, rồi commit `docs(ai-office): agent instruction isolation runbook`.
