# Common Testing Rules

- **Applicability:** All test files (`**/*.test.ts`, `**/*.test.tsx`, `tests/e2e/browser-qa/**/*.spec.ts`).
- **Owner:** `qa-engineer`
- **Source:** `app/vitest.config.ts`, `app/playwright.config.ts`, `app/src/components/ai-office/intake-form.test.tsx`, Engineering Studio lessons 13, 61.

## Test Runners & File Naming

- **MUST** use `*.test.ts` or `*.test.tsx` for Vitest unit/integration tests (Node environment, `fileParallelism: false`, `tests/e2e/**` excluded).
- **MUST** use `tests/e2e/browser-qa/**/*.spec.ts` for Playwright end-to-end browser tests (`app/playwright.config.ts`). Do not rename `.test.*` and `.spec.ts` across each other, and do not confuse `.spec.ts` with `spec.md` documents.

## Rules

1. **Structure (`describe` / `it` + Arrange–Act–Assert) — SHOULD**
   Group tests by behavior with `describe` and clear `it("does X when Y")` titles. Keep Arrange, Act, and Assert visually distinct.
   - Bad: `it("works", () => { ... })`
   - Good: `it("rejects forged terminal state on intake creation", async () => { ... })`

2. **Fixtures and Isolation — MUST**
   Build minimal, self-contained fixtures per test or `beforeEach`; never rely on shared mutable state or execution order across files/tests.
   - Bad: Mutating a module-level `const sample = { ... }` across multiple `it` blocks
   - Good: Factory helper `makeSampleProject()` returning a fresh object per test.

3. **Mock at External Boundaries Only — SHOULD**
   Mock or fake external boundaries (HTTP `fetch`, CLI runner, clock, provider SDK), not the internal helper under test.
   - Bad: Mocking internal validation helpers so a test only asserts your mock returns what you configured
   - Good: Passing a fake `StageRunner` or mocking `globalThis.fetch` while running the real module logic.

4. **Restore Globals, Mocks, and Timers — MUST**
   Always restore patched globals (`globalThis.fetch`, `process.env`), spies, and fake timers in `try/finally` or `afterEach` (`vi.restoreAllMocks()`, `vi.useRealTimers()`).
   - Bad: `globalThis.fetch = vi.fn()` without restoring `originalFetch`
   - Good: `try { ... } finally { globalThis.fetch = originalFetch }` (see `intake-form.test.tsx`).

5. **Await Async Assertions — MUST**
   Always `await` promises and `expect(...).rejects...` assertions so unhandled rejections or late failures are not missed.
   - Bad: `expect(run()).rejects.toThrow()` (missing `await`)
   - Good: `await expect(run()).rejects.toThrow("...")`

6. **Deterministic Behavior (No Arbitrary Sleeps or Tautologies) — MUST**
   Never use arbitrary `setTimeout` sleeps to wait for async work, never use broad snapshots in place of behavioral assertions, and never write tests that merely mirror implementation steps without asserting an outcome.
   - Bad: `await new Promise((r) => setTimeout(r, 500))`
   - Good: Await explicit promise handles, deferred barriers, or deterministic fake clocks (`vi.advanceTimersByTimeAsync`).

## Evidence & Verification

- **Automated:** `npx vitest run <path>` for touched tests; `npm test` for full Vitest run (orchestrator gate).
- **Manual Review:** Checking for missing `finally` restores, unawaited `rejects`, arbitrary sleeps, and implementation-mirroring assertions.
