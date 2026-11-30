# Handoff & Review Workflow Rules

- **Applicability:** `implementation`, `verification`, `security`, `browser-qa`, and `final-review` stages.
- **Owner:** `system-architect`
- **Source:** `personal-workspace/ai-office/config/rules/global.md`, `personal-workspace/memory.md`, `personal-workspace/docs/plans/ai-office-rules-hooks-handoff-plan.md`.

## Rules

1. **Summary First in Markdown Artifacts — MUST**
   Start every Markdown report, review, or handoff with `## Summary` (3–5 bullets readable in ten seconds) before any other content, keeping required lines such as `Verdict:` in the body.

2. **Stay Within `allowedFiles` — MUST**
   Only modify files within the task's approved `allowedFiles`. If a fix requires touching a file outside scope, stop and report it as a blocker (`Owner: human` with `Scope: <path>` in review) instead of widening scope silently.

3. **Truthful Evidence & Receipts — MUST**
   Report exact commands, exit codes, and counts from actual runs. Never present static `renderToString` tests as browser interaction evidence, mocked unit tests as real DB integration, or skipped checks as passed.

4. **Actionable Review Findings — MUST**
   In `final-review.md` and `security-report.md`, separate **Must fix** (blocking acceptance/correctness/security) from **Follow-up** (non-blocking). Under `Verdict: changes`, every finding must include `File:`, `Problem:`, `Fix:`, `Type: docs|code|ui|security`, and `Owner: developer|human`.

5. **Do Not Re-run Passed Pipeline Suites or Accept Weakened Tests — MUST**
   Reviewers must treat pipeline-recorded verification receipts as evidence rather than re-running the whole suite, and must fail the review (`Verdict: changes`) if any existing test, assertion, or check was weakened, skipped, or special-cased.

## Evidence & Verification

- **Automated:** Handoff validation checks required artifacts, file hashes, and `Verdict:` lines; git scope checks compare touched files against `allowedFiles`.
- **Manual Review:** Verifying Must-fix vs Follow-up separation and truthful separation of mocked vs real checks.
