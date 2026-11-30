# Frontend Testing Rules

- **Applicability:** `**/*.test.tsx`, `app/src/components/**`, `app/src/app/**`, and `tests/e2e/browser-qa/**/*.spec.ts`.
- **Owner:** `qa-engineer`
- **Source:** `app/vitest.config.ts`, `app/playwright.config.ts`, `app/src/components/ai-office/intake-form.test.tsx`, Engineering Studio lessons 7, 9, 13, 18, 61.

## Environment Constraint

- **MUST NOT** assume `jsdom` or `@testing-library/react` is installed. `app/vitest.config.ts` runs in `environment: "node"`. Component unit tests use `react-dom/server` (`renderToString`) and pure helper calls; real DOM interaction, focus, and layout require Playwright (`tests/e2e/browser-qa/**/*.spec.ts`).

## Rules

1. **Distinguish Static Markup, Helper Logic, and Browser E2E — MUST**
   Use `renderToString` in `*.test.tsx` to verify rendered markup, conditional branches, and absence of forbidden fields. Never claim `renderToString` proves click, submit, focus, keyboard navigation, or responsive layout behavior — verify interactive flows in Playwright.
   - Bad: Reporting "form submission and focus tested" from a `renderToString` test alone
   - Good: Testing initial HTML + request payload builder in `intake-form.test.tsx`, and testing interactive submit/focus/error UI in Playwright `browser-qa/*.spec.ts`.

2. **Accessible Role & Label Queries in Browser Tests — SHOULD**
   In Playwright specs, locate controls by accessible role and label (`getByRole`, `getByLabel`, `getByText`) rather than brittle CSS classes or DOM structure.
   - Bad: `page.locator("div.mt-4 > button.btn-primary")`
   - Good: `page.getByRole("button", { name: "Submit Request" })`

3. **Form Pending, Error, and Draft States — MUST**
   For forms and mutations, test validation errors, server failure states, pending/disabled submit state (preventing double submit), and preservation of user draft input on error.
   - Bad: Only testing the happy-path 200 response
   - Good: Testing disabled button during in-flight request, inline error banner on 400/500, and retained input values.

4. **Async Races and Stale Responses — MUST**
   When a UI triggers async fetches on filter/tab/input change, test that an older slower response resolving after a newer request does not overwrite current UI state.
   - Bad: Assuming network responses always arrive in request order
   - Good: Resolving request #1 after request #2 with deferred promises and asserting state reflects #2.

5. **UI States, Keyboard/Focus, and Responsive Layout — SHOULD**
   Cover loading, empty, error, and refresh-with-existing-data states. In Playwright `browser-qa`, check keyboard navigation (`Tab`, `Enter`, `Escape`), focus visibility/restoration, and mobile/desktop viewports.
   - Bad: Testing only populated desktop view
   - Good: Checking empty state message, error retry button, keyboard submit, and no horizontal overflow at mobile width.

## Evidence & Verification

- **Automated:** `npx vitest run <component.test.tsx>` for SSR/helper tests; `npx playwright test` (when `BROWSER_QA_BASE_URL` target app is running) for `browser-qa/**/*.spec.ts`.
- **Manual Review:** Ensuring static `renderToString` tests are not overstated as browser interaction evidence.
