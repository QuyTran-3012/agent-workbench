# browser qa rules

- Read the task brief and the plan files named in the prompt.
- Identify which pages or flows the task changed by inspecting the changed files.
- Start the app from this worktree on port `$BROWSER_QA_PORT` (default 3100) with `npx next dev -p <port>` from `personal-workspace/app/` unless `$BROWSER_QA_BASE_URL` is set, in which case use that URL and start nothing.
- Drive the changed flows with `playwright-cli` and check accessibility of the main page with `a11y-debugging`.
- Write or update the Playwright spec `personal-workspace/app/tests/e2e/browser-qa/<task-key>.spec.ts` from the verified actions and run it.
- Never use real credentials, never sign up on external services, never open anything but localhost or `$BROWSER_QA_BASE_URL`.
- Do not edit any source file except the Playwright spec `personal-workspace/app/tests/e2e/browser-qa/<task-key>.spec.ts`.
- Stop the dev server you started before completing the stage.
- Write `browser-report.json` and `browser-qa.md` (flows tried, failures with the exact URL and message, screenshot paths kept in the output directory, never committed) to the output directory.
- If the app cannot be started or the flow needs a login that is not available, write `{ "passed": 0, "failed": 0, "skipped": true, "reason": "<why>" }` instead of guessing a pass.
