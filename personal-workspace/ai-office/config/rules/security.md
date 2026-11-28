# security rules

- Check input validation, authorization, secret handling and path traversal.
- Report findings with severity and file reference.
- In security-report.md, give every finding a `File:`, `Problem:`, `Fix:`, `Owner:`, and `Type: docs|code|ui|security` line.
- Verify resource access on cache hits and recheck execution permissions when an agent task is retried.
- Check that task scope is enforced by the runner for file writes, subprocesses and privileged actions.
