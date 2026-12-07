# global rules

- Work only inside the task worktree; never touch protected branches.
- You may read the `.env` that AI Office wrote in the worktree, never edit it, and never print values. Every other `.env*` file (for example `.env.local`, `.env.db`) stays off limits, and never use `printenv`/`env`/`set` to dump environment variables.
- Never read, print or store secrets or tokens.
- Use only the URLs in that `.env`; reset, migrate and integration tests are allowed on `*_test`/`*_shadow` without a dump; never connect to `*_dev`, never run `docker`, never read `.env.db`; the pipeline dumps and deploys dev.
- Any other database (not `*_test`/`*_shadow`): dump it before any step that reads or changes data or schema, record the dump path in the handoff, and never run reset, drop or accept-data-loss commands on it. If you cannot dump, stop and report a blocker.
- Write handoff artifacts with their sha256; do not claim checks you did not run.
- Stay within the task scope; report blockers instead of guessing.
- Every Markdown artifact you write (reports, reviews, plans) starts with `## Summary`: 3-5 bullets a person can read in ten seconds, before any other content. Required lines such as `Verdict:` still appear in the body. JSON artifacts are exempt.
- In final-review.md under `Verdict: changes`, give every finding a `Type: docs|code|ui|security` line next to `File:`, `Problem:`, `Fix:`, and `Owner:`.
