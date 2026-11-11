# YouTube Studio Muse: Playwright Python Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Node/`playwright-core` Muse automation (`personal-workspace/app/src/modules/studio/muse/driver.ts` + `page-scripts.ts`) with a Python implementation built on the shared `personal-workspace/automation/browser/` engine, so Muse shares one Playwright runtime and one pinned `playwright` version with the `prompt-crawl` feature, bridged into the existing Node job queue through a subprocess.

**Architecture:** A new `personal-workspace/automation/muse/` Python package implements the browser-interaction logic (ported 1:1 from `page-scripts.ts`'s JS snippets and `driver.ts`'s control flow, including the `museBrowserHidden`-driven hidden mode and the quick login-pane detection) on top of `automation.browser.launch_browser_session`, exposed as a CLI (`python -m automation.muse.cli <command>`) that reads one JSON request from stdin and emits newline-delimited JSON frames to stdout — a `log` frame per progress line, carrying forward the existing `onLog` streamed-progress feature. A new Node file, `src/modules/studio/muse/python-bridge.ts`, spawns that CLI and implements the existing `MuseBrowser` interface from `types.ts` unchanged, so `clips-job.ts`, `login-job.ts`, and `lock.ts` need no logic changes — only an import swap. `driver.ts`, `page-scripts.ts`, and their two TS test files are deleted once parity is proven.

**Note on repo state:** commit `1889616` (2026-11-11) landed a `museBrowserHidden` per-user setting (migration `20261111110500_add_muse_browser_hidden`, `ai-settings.ts`, threaded through `login-job.ts`/`clips-job.ts` into `MuseBrowser.open()`/`check()`) alongside a `generate()` `onLog` streaming callback — both real, intentional, already-shipped features, not throwaway work. That same commit also carries the live-discovered regression this plan exists to fix: `driver.ts`'s hidden-mode launch options use literal `headless: true` for `channel: "chrome"` + `launchPersistentContext`, which still shows a visible window/taskbar icon on Windows. This plan ports the current (committed) `driver.ts` faithfully — settings threading and `onLog` included — fixing only the launch-options bug, per Global Constraints below.

**Tech Stack:** Python 3.11, `playwright==1.64.1` (already installed globally, matching Node's `playwright-core@1.64.1`), `channel="chrome"`. Node `child_process.spawn`, no new npm dependency.

**Spec:** `docs/superpowers/specs/2026-11-09-youtube-studio-muse-pipeline-design.md` (§8–§12, unchanged by this migration — only the browser-automation layer moves). Prior plan for context: `docs/superpowers/plans/2026-11-10-youtube-studio-muse-part-2-muse.md`.

## Global Constraints

- Never call `sync_playwright()`/`chromium.launch*` directly from `automation/muse/` — only `automation.browser.launch_browser_session` may start a browser (per `automation/browser/README.md` §1.1).
- "Hidden" mode is **headful, off-screen** (`headless=False` + `extra_launch_args=["--window-position=-32000,-32000", "--window-size=1280,800"]`), never `headless=True`. `channel="chrome"` + `launch_persistent_context` + `headless=True` on Windows still shows a visible window/taskbar icon (regression found live 2026-11-11 in the now-superseded uncommitted `driver.ts` edit) — the original lab script (`youtube-channel/remotion/pipeline/ai-muse/muse_video.py`) and the committed TS driver (`git show 5d3cb5d:...driver.ts`) both used off-screen positioning, never literal headless, and that choice carries over unchanged.
- JS strings in `page-scripts.ts` (`CHAT_UI_JS`, `NEW_VIDEO_JS`, `LOADING_JS`, `QUICK_JS`, `SEND_FAILED_JS`, `SWITCHER`, `ROW`, `PLUS`, `PREFIX`, `MARK_JS`, `CONFIRM_TEXT`) port to Python as literal string constants, byte-for-byte unchanged — Playwright Python's `page.evaluate`/`page.wait_for_function` take the same JS source as the Node API.
- The `MuseBrowser` / `MuseSession` / `MuseError` / `GenerateResult` shapes in `types.ts` (current committed state, `1889616`, reproduced below) do not change:
  ```ts
  export type MuseErrorCode = "DELIVERY_NOT_CONFIRMED" | "SESSION_EXPIRED" | "NOT_SENT"
  export interface MuseSession {
    newChat(): Promise<void>
    reload(): Promise<{ freshChat: boolean }>
    generate(input: { prompt: string; images: string[]; delayMs: [number, number]; timeoutMs: number; chatName?: string; onLog?: (msg: string) => Promise<void> | void }): Promise<GenerateResult>
    close(): Promise<void>
  }
  export interface MuseBrowser {
    open(profileDir: string, opts: { hidden: boolean }): Promise<MuseSession>
    login(profileDir: string, opts: { maxMs: number; pollMs?: number; shouldStop?: () => Promise<boolean> | boolean }): Promise<void>
    check(profileDir: string, opts?: { hidden?: boolean }): Promise<"ok" | "expired">
  }
  ```
  `GenerateResult` keeps returning `{ kind: "video"; bytes: Buffer; width: number; height: number; genMs: number } | { kind: "no_video" }` — the bridge reads the video Python wrote to a scratch temp path into a `Buffer` itself and deletes the scratch file, so **`clips-job.ts` and `login-job.ts` need zero code changes**, only their import of `playwrightMuse` → `pythonMuse`. `generate()`'s `onLog` callback must fire on every CLI `{"type":"log",...}` frame the bridge reads while a `generate` command is outstanding — `clips-job.ts` already forwards it to `ctx.log(...)` (the job's progress log, shown in the UI's "Xem nhật ký tiến trình" panel) and that wiring does not change.
- Do not modify `personal-workspace/app/src/modules/prompts/**` or `personal-workspace/crawlers/**` — those are another feature's just-landed, tested code (commit `f3d86a0` and later). Where this plan reuses a technique from `app/src/modules/prompts/jobs/protocol.ts` (Windows process-tree kill via the toolhelp-snapshot Python one-liner, line-length/frame-count guards), it is **copied into a Muse-local file**, not imported from `prompts/`.
- No `.env` reads. Muse profile directories keep using `storage.ts`'s existing `museProfileDir(userId, accountId)` — the path Node passes to Python must be byte-identical to what `storage.ts` already computes; do not recompute it in Python.
- Port `driver.ts` as currently committed (`1889616`), not an older version: this includes `museBrowserHidden`-driven `hidden` resolution (already done by the callers in `login-job.ts`/`clips-job.ts`, nothing for Task 1 to add there), the quick login-pane detection (`LOGIN_PANE_JS`, `detectLoginPaneQuickly`, raced against `CHAT_UI_JS` in `check()`), and the `REPLY_JS`-based streamed reply text in `generate()`. Only the launch-options bug (literal `headless: true`) is a behavior change, not a feature to drop.
- Tests: Node side keeps mocking `python-bridge.ts`'s subprocess call (no real `child_process.spawn` in unit tests); Python side gets `unittest`-style tests under `automation/muse/tests/`, mocking `launch_browser_session` the same way `automation/browser/tests/test_runtime.py` already does. The one "opens a real browser" test stays manual/gated (env var), mirroring today's `driver.browser.test.ts` gate.

## Review Focus

- **Cancel mid-generate must still close the browser and release the profile lock.** A `shouldStop`/cancel signal arriving while Python is mid-`generate()` must close the Playwright context (and `ProfileLock.release()`) before the CLI process exits — a hard `taskkill` as a last resort must not leave Chrome holding the profile lock file.
- **Error-code parity.** Every `MuseErrorCode` the old driver could raise (`SESSION_EXPIRED`, `DELIVERY_NOT_CONFIRMED`, `NOT_SENT`) must come back through the bridge as the exact same `MuseError` so `clips-job.ts`'s account-rotation and retry logic keeps working unchanged — a silently different/missing code stops account rotation or retry.
- **Malformed/oversized stdout must not hang or crash the Node worker.** A truncated JSON line, a line over a size cap, or a Python traceback printed to stdout instead of stderr must produce a clean `MuseError("INTERNAL", ...)`/rejected promise, not an unhandled parse exception that kills the worker process.
- **Video bytes never cross the JSON-lines channel.** `generate()`'s video payload (can be tens of MB) is written by Python straight to a scratch file path and only the path + metadata cross stdout — sending base64 bytes as a JSON frame would blow past any sane line-size guard and is explicitly out of bounds.
- **Headless/off-screen regression gets an explicit test.** Since this exact bug (literal `headless=True` showing a visible window/taskbar icon on Windows with `channel="chrome"`) has already shipped once in this session, Task 1 pins the launch options with a unit test asserting `headless=False` and the off-screen `--window-position` arg are what gets passed to `launch_browser_session`/`launch_persistent_context`, not just "it works when I tried it."

---

### Task 1: Python Muse engine (`automation/muse/`)

**Files:**
- Create: `personal-workspace/automation/muse/__init__.py`
- Create: `personal-workspace/automation/muse/pages.py` (ported JS constants from `page-scripts.ts`, byte-identical strings)
- Create: `personal-workspace/automation/muse/errors.py` (`MuseError(code, message)`, `code` restricted to the three values above)
- Create: `personal-workspace/automation/muse/session.py` (`open_session`, `check_session`, `generate`, mirroring `driver.ts`'s `open`/`check`/`generateVideo`)
- Create: `personal-workspace/automation/muse/tests/test_pages.py`, `test_session.py` (mock `automation.browser.launch_browser_session`)

**Interfaces:**
- Consumes: `automation.browser.launch_browser_session(profile_dir, headless, channel, viewport, user_agent, extra_launch_args, timeout_sec, callbacks) -> BrowserSession` (from Task's dependency, already committed in `f3d86a0`); `BrowserSession.new_page()`, `.close()`.
- Produces (for Task 2's CLI to call):
  - `open_session(profile_dir: str, hidden: bool) -> MuseSession` where `MuseSession` is a small Python class with `.new_chat()`, `.reload() -> {"fresh_chat": bool}`, `.generate(prompt, images, delay_ms, timeout_ms, chat_name=None, out_path=str) -> {"kind": "video", "width": int, "height": int, "gen_ms": int} | {"kind": "no_video"}` (writes the video bytes to `out_path` itself; raises `MuseError` on `DELIVERY_NOT_CONFIRMED`/`SESSION_EXPIRED`/`NOT_SENT`), `.close()`.
  - `check_session(profile_dir: str, hidden: bool = True) -> "ok" | "expired"` — races `wait_for_function(CHAT_UI_JS, ...)` against the quick login-pane poll (`LOGIN_PANE_JS` seen for ≥2.5s), mirroring `driver.ts`'s `detectLoginPaneQuickly`, so an expired session is reported fast rather than waiting out the full chat-UI timeout.

- [ ] **Step 1: Write the failing test for launch-option pinning**

```python
def test_hidden_session_never_uses_literal_headless():
    captured = {}
    def fake_launch(**kwargs):
        captured.update(kwargs)
        return FakeBrowserSession()
    with patch("automation.muse.session.launch_browser_session", fake_launch):
        open_session("D:/fake/profile", hidden=True)
    assert captured["headless"] is False
    assert any("--window-position=-32000" in a for a in captured["extra_launch_args"])
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest automation.muse.tests.test_session -v`
Expected: FAIL — `open_session` not defined.

- [ ] **Step 3: Implement `pages.py`, `errors.py`, `session.py`**

Port `page-scripts.ts`'s exported JS strings verbatim into `pages.py` as module-level `str` constants with the same names (snake_case: `CHAT_UI_JS` stays `CHAT_UI_JS`; include `LOGIN_PANE_JS` and `REPLY_JS`). Port `driver.ts`'s `keepChatPanel`, `newChat`, `generateVideo` (including its `REPLY_JS`-diffing log lines and `QUICK_JS`-driven confirm-prompt retry), `detectLoginPaneQuickly`, and `playwrightMuse.open/check/login` control flow into `session.py` using Playwright Python's sync API (`page.evaluate(js_string)`, `page.wait_for_function(js_string, timeout=...)`) — same polling/timeout/retry structure, same blob-url-vs-direct-url branch for fetching video bytes (Python: `page.evaluate` with an inline `fetch`+base64 script for `blob:` URLs, `context.request.get(src).body()` otherwise), writing the final bytes to `out_path` with `open(out_path, "wb").write(...)` instead of returning them. `generate()` takes an `on_log: Callable[[str], None] | None` parameter forwarding its progress lines (the loading/idle transitions and diffed `REPLY_JS` text) — these become Task 2's CLI `log` frames. `open_session`'s "hidden" branch always passes `headless=False` plus the off-screen `extra_launch_args`, per Global Constraints; `check_session`'s `hidden` parameter (default `True`) does the same.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest automation.muse.tests.test_session -v`
Expected: PASS

- [ ] **Step 5: Port the remaining `driver.ts` test cases as Python unit tests**

Cover (mocking `launch_browser_session`/the page object): `check_session` returns `"expired"` when the chat UI never appears within its timeout; `generate` raises `MuseError("DELIVERY_NOT_CONFIRMED", ...)` when `SEND_FAILED_JS` evaluates true; `generate` returns `{"kind": "no_video"}` after 90s idle with no video src; `reload()` detects `fresh_chat` from the URL the same way `driver.ts` does.

- [ ] **Step 6: Run full Python test suite**

Run: `python -m unittest discover -s personal-workspace/automation -p "test_*.py" -v`
Expected: all pass, including the pre-existing `automation/browser/tests/*` (17 tests) untouched.

- [ ] **Step 7: Commit**

```bash
git add personal-workspace/automation/muse/
git commit -m "feat(muse): port Playwright Muse driver to Python on automation.browser"
```

---

### Task 2: Python CLI + JSON-lines protocol (`automation/muse/cli.py`)

**Files:**
- Create: `personal-workspace/automation/muse/cli.py`
- Create: `personal-workspace/automation/muse/tests/test_cli.py`

**Interfaces:**
- Consumes: Task 1's `open_session`, `check_session`, `MuseError`.
- Produces: an executable entrypoint `python -m automation.muse.cli`, invoked once per `MuseBrowser` call (`open`+session lifetime is one process; `check`/`login` are each their own process). Reads exactly one JSON object from stdin on startup:
  ```json
  {"command": "check" | "login" | "open", "profileDir": "...", "hidden": true, "maxMs": 120000, "pollMs": 2000}
  ```
  For an `"open"` session, after the startup object, reads further newline-delimited command objects from stdin until EOF or `{"cmd": "close"}`:
  `{"cmd": "new_chat"}`, `{"cmd": "reload"}`, `{"cmd": "generate", "prompt": "...", "images": [...], "delayMs": [a,b], "timeoutMs": N, "chatName": "...", "outPath": "..."}`, `{"cmd": "cancel"}`.
  Emits one JSON object per line to stdout for every event: `{"type": "log", "msg": "..."}`, `{"type": "result", "data": {...}}`, `{"type": "error", "code": "SESSION_EXPIRED" | "DELIVERY_NOT_CONFIRMED" | "NOT_SENT" | "INTERNAL", "message": "..."}`. All diagnostic/traceback output goes to **stderr**, never stdout, so a stdout line is always valid JSON.
  A background thread reads stdin for `{"cmd": "cancel"}` while a command is running and calls the session's cancel/close path (reusing `BrowserLifecycle.cancel()` from Task 1's `launch_browser_session` call).

- [ ] **Step 1: Write the failing test**

```python
def test_check_command_emits_ok_result():
    input_json = json.dumps({"command": "check", "profileDir": "D:/fake"}) + "\n"
    with patch("automation.muse.cli.check_session", return_value="ok"):
        output = run_cli_with_stdin(input_json)
    frames = [json.loads(line) for line in output.splitlines()]
    assert frames[-1] == {"type": "result", "data": {"status": "ok"}}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest automation.muse.tests.test_cli -v`
Expected: FAIL — `cli` module/`run_cli_with_stdin` helper not defined.

- [ ] **Step 3: Implement `cli.py`**

A `main()` reading the startup JSON from `sys.stdin.readline()`, dispatching to Task 1's functions, catching `MuseError` to emit `{"type":"error","code":...}`, catching any other `Exception` to emit `{"type":"error","code":"INTERNAL","message": str(e)}` (never leak a raw traceback to stdout — `traceback.print_exc(file=sys.stderr)` instead). For `"open"`, run the command-reading loop described above; `generate`'s `outPath` must resolve under the directory Node passed (reject with `MuseError("INTERNAL", "unsafe outPath")` if it doesn't, mirroring the path-safety pattern in `crawlers/common/protocol.py`'s `is_safe_relative_path` — reimplemented locally, not imported).

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest automation.muse.tests.test_cli -v`
Expected: PASS

- [ ] **Step 5: Add a test for the cancel path and for a malformed command line**

`test_cancel_during_generate_closes_session_and_exits`: send `generate` then `{"cmd":"cancel"}` on stdin while a fake long-running `generate` is patched in; assert the fake session's `close()` was called and the process-level `main()` returns rather than hanging. `test_unknown_command_emits_internal_error_not_crash`: an invalid JSON line on the command stream produces an `INTERNAL` error frame, not an unhandled exception.

- [ ] **Step 6: Run full Python suite + commit**

Run: `python -m unittest discover -s personal-workspace/automation -p "test_*.py" -v` → all pass.

```bash
git add personal-workspace/automation/muse/cli.py personal-workspace/automation/muse/tests/test_cli.py
git commit -m "feat(muse): add JSON-lines CLI for the Python Muse engine"
```

---

### Task 3: Node subprocess bridge (`python-bridge.ts`) + delete the TS driver

**Files:**
- Create: `personal-workspace/app/src/modules/studio/muse/python-bridge.ts`
- Create: `personal-workspace/app/src/modules/studio/muse/python-bridge.test.ts`
- Delete: `personal-workspace/app/src/modules/studio/muse/driver.ts`, `driver.test.ts`, `driver.browser.test.ts`, `page-scripts.ts` (after Step 5's parity check passes)

**Interfaces:**
- Consumes: Task 2's CLI contract (spawns `python -m automation.muse.cli`, writes the startup JSON + command lines to stdin, reads newline JSON frames from stdout). Resolves the Python executable the same way `resolvePythonExecutable()` does in `app/src/modules/prompts/jobs/protocol.ts` (candidate `.venv` paths, env var override) — copy that function's logic into a local `resolveMusePython()` in `python-bridge.ts` rather than importing from `prompts/` (Global Constraints).
- Produces: `export const pythonMuse: MuseBrowser` — same export shape `driver.ts` used to export as `playwrightMuse`, implementing `open`/`login`/`check` from `types.ts` exactly.

- [ ] **Step 1: Write the failing test**

```ts
test("check() resolves 'expired' when the CLI emits an error frame", async () => {
  const fakeSpawn = makeFakeSpawn([
    '{"type":"error","code":"SESSION_EXPIRED","message":"x"}\n',
  ])
  const result = await pythonMuse.check("D:/fake/profile", { spawnImpl: fakeSpawn })
  expect(result).toBe("expired")
})
```

(`spawnImpl` is an injectable override, same pattern as `SpawnAdapterOptions.spawnImpl` in `prompts/jobs/protocol.ts`, so tests never spawn a real process.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- python-bridge`
Expected: FAIL — `python-bridge.ts` not defined.

- [ ] **Step 3: Implement `python-bridge.ts`**

`check`/`login` each spawn one short-lived CLI process, write the startup JSON, read stdout line-by-line (reuse the guard values from `prompts/jobs/protocol.ts` — `DEFAULT_MAX_LINE_BYTES`, a max-frame count — copied as local constants), parse each line as JSON, map `{"type":"error","code":...}` to a thrown `MuseError`, resolve on the first `{"type":"result",...}` frame. `open` spawns one long-lived process for the session's lifetime; the returned `MuseSession` object's `generate()` picks a scratch temp path (`path.join(os.tmpdir(), randomUUID() + ".mp4")`), sends it as `outPath`, and on a `"result"` frame reads that file into a `Buffer` with `fs.readFile`, deletes the scratch file, and returns `{kind: "video", bytes, width, height, genMs}` — matching `GenerateResult` unchanged. `close()`/`MuseSession` teardown (and a worker-level cancel) writes `{"cmd":"cancel"}` to the child's stdin, then SIGTERMs the process tree if it hasn't exited after a grace period (same two-step approach as `BrowserLifecycle.close()` in Task 1's Python side, implemented here with Node's own `process.kill` / a copy of the Windows toolhelp-snapshot technique for finding child PIDs — do not import `terminateOwnedProcessTree` from `prompts/`, per Global Constraints).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- python-bridge`
Expected: PASS

- [ ] **Step 5: Parity check against the deleted driver's tests**

Port every existing scenario from `driver.test.ts` (mocked Playwright calls) into `python-bridge.test.ts` using the mocked-CLI pattern instead: session-expired detection, delivery-not-confirmed, no-video-after-90s, cancel-closes-context. Every one of `driver.test.ts`'s existing assertions must have an equivalent passing here before deleting the old files.

- [ ] **Step 6: Delete the TS Playwright driver**

`git rm personal-workspace/app/src/modules/studio/muse/driver.ts driver.test.ts driver.browser.test.ts page-scripts.ts` and remove `playwright-core` from `package.json` if nothing else in the app still imports it (`grep -rl "playwright-core" personal-workspace/app/src` to confirm).

- [ ] **Step 7: Commit**

```bash
git add -A -- personal-workspace/app/src/modules/studio/muse/
git commit -m "feat(muse): bridge Muse automation to the Python engine via subprocess"
```

---

### Task 4: Rewire callers

**Files:**
- Modify: `personal-workspace/app/src/modules/studio/muse/clips-job.ts`, `clips-job.test.ts`
- Modify: `personal-workspace/app/src/modules/studio/muse/login-job.ts`, `login-job.test.ts`

**Interfaces:**
- Consumes: Task 3's `pythonMuse` (same `MuseBrowser` shape as the old `playwrightMuse`).

- [ ] **Step 1: Swap the import**

In both files, replace `import { playwrightMuse } from "./driver"` with `import { pythonMuse } from "./python-bridge"` and every call site's `playwrightMuse` → `pythonMuse`.

- [ ] **Step 2: Update their test mocks**

Both `.test.ts` files currently mock `./driver`'s `playwrightMuse` — change the mock target to `./python-bridge`'s `pythonMuse`, same mocked method shapes (interface didn't change, so the mock bodies don't need to change, only the module path being mocked).

- [ ] **Step 3: Run the full app test suite**

Run: `npm run typecheck && npm run lint && npm test`
Expected: all pass, same or higher test count than before Task 3 deleted `driver.test.ts`/`driver.browser.test.ts` (those tests' coverage moved into `python-bridge.test.ts` and `automation/muse/tests/`).

- [ ] **Step 4: Commit**

```bash
git add personal-workspace/app/src/modules/studio/muse/clips-job.ts personal-workspace/app/src/modules/studio/muse/clips-job.test.ts personal-workspace/app/src/modules/studio/muse/login-job.ts personal-workspace/app/src/modules/studio/muse/login-job.test.ts
git commit -m "feat(muse): switch job queue to the Python Muse bridge"
```

---

### Task 5: Live verification (needs the user at the keyboard)

**Files:** none (manual run).

- [ ] **Step 1: Confirm no visible Chrome window/taskbar icon for `check`**

Run `dev-local.bat`, trigger "Kiểm tra" on an existing Muse account from Settings. Confirm no Chrome window/taskbar icon appears (the bug this plan exists to fix) and the UI shows the correct ok/expired state within a few seconds.

- [ ] **Step 2: Confirm `open`/login still shows a real window for the user to log in**

Add a new Muse account; the Chrome window that opens for login must be visible and interactive (headful, not off-screen-hidden) exactly like before this migration — only `check`/background polling are hidden.

- [ ] **Step 3: Run a real clip generation**

Create a 1–2 scene video, "Gửi Muse", confirm a clip comes back and plays, and that cancelling a running job leaves no orphaned Chrome process (`tasklist | grep -i chrome` before/after).

- [ ] **Step 4: Report**

File changed, command output, what was seen live (or why Step 1–3 couldn't run), any lesson for `personal-workspace/memory.md`.

---

## Self-Review

**1. Spec coverage:** This plan only moves the browser-automation layer; it implements no new product behavior from §8–§12 of the pipeline spec, so there is nothing new to check against the spec beyond "clip generation still works," covered by Task 5.

**2. Step scan:** Every code step names the exact file, the exact function/class names and signatures from `types.ts`, and what to port from which existing file; no step says "handle edge cases" without naming the case (each is named explicitly in Task 1 Step 5 / Task 3 Step 5).

**3. Type consistency:** `MuseBrowser`/`MuseSession`/`GenerateResult`/`MuseErrorCode` are quoted verbatim from the committed `types.ts` in Global Constraints and referenced by the same names throughout; `pythonMuse` matches `playwrightMuse`'s old export shape exactly so Task 4's caller changes are a one-line import swap, not a rewrite.

**4. Review Focus:** cancel/cleanup (Task 1 Step 3 + Task 2 Step 5 + Task 3 Step 3), error-code parity (Task 3 Step 5's parity check), malformed/oversized stdout (Task 2 Step 5, Task 3 Step 3's reused guards), video bytes off the JSON channel (Task 1/3's `outPath` design, stated in Global Constraints), headless/off-screen regression (Task 1 Step 1's test, explicitly the first thing this plan tests).

**5. Proportion:** five tasks, each independently testable and small relative to the 472-line `driver.ts` + 70-line `page-scripts.ts` they replace; code bodies are left to the implementer except where an exact value (JS constant names, JSON frame shapes, launch args) is pinned.
