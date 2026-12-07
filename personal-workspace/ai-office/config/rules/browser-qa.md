# browser qa rules

- Read the task brief and check the approved routes in the prompt. If routes are unspecified, identify affected routes from the task diff.
- Use the app directory named in the prompt, or locate the app in this task worktree from its manifest. Use that app's dev script on port `$BROWSER_QA_PORT` (default 3100). If `$BROWSER_QA_BASE_URL` is set, use that URL and start nothing.
- Drive the affected flows with `playwright-cli`. Check accessibility of a changed page with `a11y-debugging` when the available tool supports it.
- Write or update a Playwright spec only when its path is within the task's approved file scope. Otherwise run the flows with the CLI and record the steps in the report.
- Use local test credentials and limit navigation to localhost or the configured test base URL.
- Stop any dev server started by this stage before completing.
- Write `browser-report.json` and `browser-qa.md` to the output directory with flows tried, failures, and any screenshot paths.
- If the app cannot start or required test credentials are unavailable, record `{ "passed": 0, "failed": 0, "skipped": true, "reason": "<why>" }`. Include the reason in the handoff so Final Review can see which flows remain unverified.
