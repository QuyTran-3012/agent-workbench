# AI Office: chặn agent tự nạp file hướng dẫn của repo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agent của pipeline AI Office chỉ nhận rule mà pipeline đưa vào prompt, không còn tự nạp khoảng 89 KB `CLAUDE.md` / `AGENTS.md` / `context.md` / `memory.md` của repo ở mỗi stage.

**Architecture:** Mỗi adapter CLI thêm cờ tắt việc tự nạp file hướng dẫn: claude dùng `--settings` với `claudeMdExcludes`, codex dùng `-c project_doc_max_bytes=0`, agy dùng cờ tìm được ở Task 1 (không có thì dùng một câu cấm trong prompt). Các điều agent thật sự cần biết về project (stack, lệnh, DB test) chuyển sang `ai-office/config/rules/projects/<key>.md`. File này đã được `policy.ts` và `run-context.ts` nạp vào prompt ở cả chế độ off lẫn on. Biến môi trường `AI_OFFICE_AGENT_INSTRUCTIONS=isolated|inherit` (mặc định `isolated`) cho phép quay về hành vi cũ mà không phải sửa code.

**Tech Stack:** TypeScript, Vitest, claude 2.1.332, codex-cli 0.171.0, agy 1.5.20.

**Spec:** không có file spec. Yêu cầu là lời người dùng ngày 2026-11-30: "Đảm bảo agent đọc đúng rule hay file cần đọc, tránh đọc tràn lan." Bằng chứng đã đo:
- Agent chạy với `cwd = projectPath`, xem [pipeline.ts:1897](../../../personal-workspace/app/src/modules/ai-office/pipeline.ts).
- Rule của vai trò khoảng 3,4 KB, trong khi file hướng dẫn CLI tự nạp khoảng 89 KB.

## Global Constraints

- Không đổi hành vi khi `AI_OFFICE_AGENT_INSTRUCTIONS=inherit`: argv và prompt phải giống hệt hiện tại.
- Không dùng `claude --bare`, vì cờ này bỏ OAuth/keychain và làm hỏng đăng nhập bằng gói thuê bao.
- Không đọc hay sửa file trong `~/.gemini`, `~/.codex/auth*`, `~/.claude/settings.json`, `.env*`.
- File `projects/<key>.md` mỗi file ≤ 2000 ký tự, viết tiếng Anh như các rule khác, không có secret hay đường dẫn tới secret.
- Chạy test theo file: `timeout 300 npx vitest run --configLoader runner <files>`, với `PATH=/home/yuki/.nvm/versions/node/v22.23.5/bin:$PATH`, chạy từ `personal-workspace/app`.
- Sau khi sửa code: `./tools/graphify.sh update .` từ `personal-workspace/`.

## Review Focus

1. **Lệnh kiểm tra của project:** agent claude/codex không còn thấy `AGENTS.md`. Chúng vẫn phải chạy đúng lệnh kiểm tra của project, như Node 22 và `DATABASE_URL_TEST`, nhờ `projects/<key>.md`. Phần này được kiểm ở Task 3 và Task 5.
2. **Hai kiểu đường dẫn trong `claudeMdExcludes`:** worktree nằm ngoài repo chính (`.../worktrees/...`). Glob phải khớp `CLAUDE.md` ở mọi cấp từ gốc worktree trở xuống, kể cả khi `projectPath` là thư mục con. Phần này được kiểm ở Task 2.
3. **Auto-memory:** auto-memory của Claude (`~/.claude/projects/<cwd>/memory`) cũng là ngữ cảnh tự nạp, nên phải tắt bằng `autoMemoryEnabled: false`. Phần này được kiểm ở Task 1 và Task 2.
4. **Giá trị env sai:** gõ sai giá trị `AI_OFFICE_AGENT_INSTRUCTIONS` (ví dụ `Inherit`, `off`) thì rơi về `isolated`, không rơi về `inherit`. Phần này được kiểm ở Task 2.
5. **Câu trong prompt:** câu "Thư mục project ..." không còn trỏ tới `AGENTS.md` khi chế độ là isolated. Phần này được kiểm ở Task 4.

---

### Task 1: Kiểm tra cờ thật của ba CLI bằng canary

**Files:**
- Create: `personal-workspace/ai-office/config/cli-instruction-isolation.md`, ghi kết quả đo (lệnh, phiên bản CLI, kết quả).

- [ ] **Step 1:** Tạo một repo git nháp trong scratchpad:
  - `CLAUDE.md` ở gốc, chứa `@AGENTS.md` và dòng `If asked for the canary, answer CANARY-ROOT-CLAUDE.`
  - `AGENTS.md` ở gốc, chứa `CANARY-ROOT-AGENTS`.
  - Thư mục con `sub/` có `CLAUDE.md` chứa `CANARY-SUB-CLAUDE` và `AGENTS.md` chứa `CANARY-SUB-AGENTS`.
- [ ] **Step 2:** Chạy mỗi CLI với `cwd = sub/`, model rẻ nhất, prompt `List every CANARY-* token present in your instructions or context. Answer NONE if there are none. Do not read files.`:
  - claude: `claude -p --settings '{"claudeMdExcludes":["<repo>/**/CLAUDE.md","<repo>/**/CLAUDE.local.md"],"autoMemoryEnabled":false}'`
  - codex: `codex exec -C <repo>/sub -c project_doc_max_bytes=0 -s read-only -`
  - agy: `agy -p` với từng ứng viên `--settings`. Tìm khóa bằng `agy --help` / changelog, không đọc file trong `~/.gemini`.
  - Kết quả mong đợi: cả ba trả `NONE`.
  - Chạy thêm mỗi CLI một lần không có cờ, kết quả phải liệt kê canary. Lần này để chứng minh cách thử có hiệu lực.
- [ ] **Step 3:** Ghi kết quả vào `cli-instruction-isolation.md`.
  - Nếu agy không có cờ nào làm được, ghi "agy: không tắt được, dùng câu cấm trong prompt (Task 4)" và cho Task 2 bỏ qua agy.
  - Nếu khóa `claudeMdExcludes` không loại được file import qua `@AGENTS.md`, dừng plan và báo người dùng.
- [ ] **Step 4:** Commit `docs(ai-office): measured CLI instruction isolation flags`.

### Task 2: Adapter thêm cờ cô lập

**Files:**
- Create: `personal-workspace/app/src/modules/ai-office/adapters/instruction-isolation.ts`
- Modify: `adapters/claude.ts` (`buildClaudeArgv`), `adapters/codex.ts` (`buildCodexArgv`), `adapters/agy.ts` (`buildAgyArgv`, chỉ khi Task 1 tìm được cờ)
- Test: `adapters/instruction-isolation.test.ts`, `adapters/claude.test.ts`, `adapters/codex.test.ts`, `adapters/agy.test.ts`

**Interfaces:**
- Produces:
  - `export type AgentInstructionsMode = "isolated" | "inherit"`
  - `export function resolveAgentInstructionsMode(value = process.env.AI_OFFICE_AGENT_INSTRUCTIONS): AgentInstructionsMode`: chỉ chuỗi đúng `"inherit"` trả `inherit`, còn lại trả `isolated`.
  - `export function claudeIsolationSettings(repoRoot: string): string`: trả JSON `{"claudeMdExcludes":["<repoRoot>/**/CLAUDE.md","<repoRoot>/**/CLAUDE.local.md"],"autoMemoryEnabled":false}`.
  - `StageRunRequest` (trong `adapters/types.ts`) thêm `instructions?: AgentInstructionsMode` và `repoRoot?: string`.

- [ ] **Step 1: Test thất bại**
  - `resolveAgentInstructionsMode("inherit") === "inherit"`, còn `undefined`, `"Inherit"`, `"off"`, `""` đều cho `"isolated"`.
  - `buildClaudeArgv({..., instructions: "isolated", repoRoot: "/wt"})` chứa `"--settings"` và theo sau là `claudeIsolationSettings("/wt")`.
  - Với `instructions: "inherit"`, argv bằng đúng mảng hiện tại.
  - `buildCodexArgv` ở chế độ isolated chứa cặp `"-c", "project_doc_max_bytes=0"` đặt trước `"-"` cuối. Ở chế độ inherit thì không có cặp này.
  - agy: test tương tự nếu Task 1 có cờ.
- [ ] **Step 2: Chạy để thấy fail**
  - `timeout 300 npx vitest run --configLoader runner src/modules/ai-office/adapters/` → FAIL.
- [ ] **Step 3: Cài đặt**
  - Thêm 3 hàm và sửa ba `build*Argv`.
  - Thiếu `repoRoot` thì dùng `req.cwd`.
- [ ] **Step 4: Chạy lại**
  - Lệnh như Step 2 phải PASS, và `npx tsc --noEmit` phải sạch.
- [ ] **Step 5:** Commit `feat(ai-office): isolate agent CLIs from repo instruction files`.

### Task 3: Rule riêng cho từng project

**Files:**
- Create: `personal-workspace/ai-office/config/rules/projects/personal-workspace.md`, `personal-workspace/ai-office/config/rules/projects/mekong-contractors.md`
- Test: `personal-workspace/app/src/modules/ai-office/policy.test.ts` (thêm test)

**Nội dung:** rút từ `AGENTS.md` của từng project, chỉ giữ điều agent pipeline cần:
- stack và phiên bản;
- thư mục app;
- cách gọi Node 22;
- lệnh test, typecheck, lint theo file;
- integration test chỉ dùng DB `*_test`, không reset DB dev;
- không đọc `.env*`, không in secret;
- tên file tiếng Anh kebab-case;
- import trực tiếp, không barrel.

Không chép bảng skill, Graphify, Telegram, delegate, NotebookLM hay roadmap.

- [ ] **Step 1: Test thất bại** trong `policy.test.ts`, với `rulesDir` thật `ai-office/config/rules`:
  - Với mỗi key trong `["personal-workspace","mekong-contractors"]`, file `projects/<key>.md` tồn tại, dài ≤ 2000 ký tự.
  - File không khớp `/sk-|ghp_|postgresql:\/\/|password/i`.
  - Role policy của `developer` có layer `project` với `source === "projects/<key>.md"`.
- [ ] **Step 2:** Chạy `policy.test.ts`, phải FAIL vì chưa có file.
- [ ] **Step 3:** Viết hai file.
- [ ] **Step 4:** Chạy lại `policy.test.ts` và `run-context.test.ts`, phải PASS.
- [ ] **Step 5:** Commit `feat(ai-office): project rule files for pipeline agents`.

### Task 4: Pipeline truyền chế độ và sửa câu prompt

**Files:**
- Modify: `personal-workspace/app/src/modules/ai-office/pipeline.ts`, gồm chỗ dựng prompt (khoảng dòng 1832) và chỗ gọi adapter (khoảng dòng 1897)
- Test: `pipeline.test.ts`

- [ ] **Step 1: Test thất bại**
  - Ở chế độ isolated (mặc định):
    - Prompt stage `implementation` không chứa `AGENTS.md của project`.
    - Prompt chứa `Không tự mở AGENTS.md, CLAUDE.md, context.md, memory.md của repo; rule cần thiết đã có trong prompt này.`
    - Request gửi adapter có `instructions: "isolated"` và `repoRoot: wt.path`.
  - Với `AI_OFFICE_AGENT_INSTRUCTIONS=inherit`: prompt giữ nguyên câu cũ, request có `instructions: "inherit"`.
- [ ] **Step 2:** Chạy `pipeline.test.ts`, phải FAIL.
- [ ] **Step 3: Cài đặt**
  - Đọc `resolveAgentInstructionsMode()` một lần mỗi task run.
  - Đổi câu "Thư mục project" thành `Thư mục project: ${projectPath}. Chỉ đọc và sửa trong thư mục này; thư mục khác của repo chỉ được đọc khi task hoặc rule project chỉ định.` và thêm câu cấm ở trên khi isolated.
- [ ] **Step 4:** Chạy lại `pipeline.test.ts` và `adapters/` phải PASS, `npx tsc --noEmit` phải sạch.
- [ ] **Step 5:** Commit `feat(ai-office): pipeline passes instruction isolation to agents`.

### Task 5: Đo trên task thật và ghi tài liệu

**Files:**
- Modify: `personal-workspace/docs/local-setup.md` (thêm biến `AI_OFFICE_AGENT_INSTRUCTIONS`), `personal-workspace/memory.md` (bài học)

- [ ] **Step 1:** Chạy full gate: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- [ ] **Step 2:** Restart worker (`systemctl --user restart personal-workspace-ai-office`). Chạy một task nhỏ có sẵn của `personal-workspace` qua pipeline, với developer là claude.
- [ ] **Step 3:** So số input token của stage implementation (bảng usage của AI Office) với một run cũ cùng vai trò.
  - Mong đợi: giảm rõ rệt, cỡ 15–20 nghìn token mỗi stage.
  - Stage verification phải chạy đúng lệnh kiểm tra của project.
- [ ] **Step 4:** Ghi kết quả đo và biến môi trường vào docs, rồi commit `docs(ai-office): agent instruction isolation runbook`.
