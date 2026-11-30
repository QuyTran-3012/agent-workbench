# JavaScript Syntax Rules

- **Applicability:** All `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, and `.tsx` files in `app/`.
- **Owner:** `developer`
- **Source:** `app/.prettierrc`, `app/eslint.config.mjs`, `AGENTS.md`, Engineering Studio lessons 7, 19.

## Formatting vs Convention

- **MUST** let `app/.prettierrc` own formatting (LF, `semi: false`, `singleQuote: false`, `tabWidth: 2`, `trailingComma: "es5"`, `printWidth: 80`). Do not invent or enforce conflicting style rules.

## Rules

1. **Bindings (`const` / `let`) — MUST**
   Use `const` by default and `let` only when reassignment is required; never use `var`.
   - Bad: `var count = 0`
   - Good: `const maxRetries = 3; let attempt = 0`

2. **Strict Equality (`===` / `!==`) — MUST**
   Always use `===` and `!==` instead of `==` and `!=` (including `null` checks unless intentionally checking both `null` and `undefined`, which should be written explicitly).
   - Bad: `if (status == 200)`
   - Good: `if (status === 200)`

3. **Optional Chaining and Nullish Coalescing (`?.` / `??`) — SHOULD**
   Use `??` when `0`, `""`, or `false` are valid values; reserve `||` for boolean fallback or empty-string fallback when intentional.
   - Bad: `const timeout = config.timeoutMs || 5000` (overrides `0`)
   - Good: `const timeout = config.timeoutMs ?? 5000`

4. **Promises and `async`/`await` — MUST**
   Await or explicitly return every promise. Use `Promise.all` for independent async operations instead of sequential `await` waterfalls.
   - Bad: `const a = await fetchA(); const b = await fetchB()` (when independent)
   - Good: `const [a, b] = await Promise.all([fetchA(), fetchB()])`

5. **Error Handling and Rejections — MUST**
   Never swallow errors with an empty `catch {}`. Handle, wrap with context (`{ cause }`), or rethrow; do not leak secrets or raw stack traces to clients.
   - Bad: `try { await save() } catch {}`
   - Good: `try { await save() } catch (err) { throw new Error("Save failed", { cause: err }) }`

6. **Resource Cleanup — MUST**
   Release timers, listeners, file handles, and abort controllers in `finally` or cleanup callbacks.
   - Bad: `const timer = setTimeout(fn, 1000)` without clearing on abort/unmount
   - Good: `try { await work(signal) } finally { clearTimeout(timer) }`

7. **Direct Imports and Exports — MUST**
   Import modules directly by file path. Never create or import barrel `index.ts` files.
   - Bad: `import { resolvePolicy } from "@/modules/ai-office"`
   - Good: `import { resolvePolicy } from "@/modules/ai-office/policy"`

## Evidence & Verification

- **Automated (ESLint / Prettier):** `npm run lint` (via `eslint-config-next/core-web-vitals` + `typescript`) catches unused vars and several hook/import issues; Prettier checks formatting.
- **Manual Review:** `==` vs `===`, `??` vs `||`, sequential `await` waterfalls, swallowed rejections, missing `finally` cleanup, and barrel imports are verified by code review and targeted tests.
