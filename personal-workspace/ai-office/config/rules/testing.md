# testing rules

- Write the failing test first, then implement.
- Never weaken, skip, delete or special-case an existing test, assertion or check to make it pass (no `.skip`, `.only`, loosened expectations, environment checks that bypass the code under test). If an existing test is wrong, say so in the report instead of changing it.
- Reviewers: checks the pipeline already ran and recorded are evidence; do not re-run the whole suite. Fail the review if a change weakened, skipped or special-cased any existing test.
- Report real test output in test-report.json; never fabricate results.
- In test-report.json, give every failure entry a `"type"` field set to one of `docs`, `code`, `ui`, or `security`.
- For retries and recovery, verify the final side effects after a timeout, duplicate delivery or restart.
- For performance changes, compare before and after using representative data and the same workload.
- Follow `tests/common.md` for all tests, `tests/frontend.md` for React/UI (`*.test.tsx` in Node vs `tests/e2e/browser-qa/**/*.spec.ts` in Playwright), and `tests/backend.md` for server/module/DB tests.
