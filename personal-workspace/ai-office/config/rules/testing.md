# testing rules

- Write the failing test first, then implement.
- Report real test output in test-report.json; never fabricate results.
- In test-report.json, give every failure entry a `"type"` field set to one of `docs`, `code`, `ui`, or `security`.
- For retries and recovery, verify the final side effects after a timeout, duplicate delivery or restart.
- For performance changes, compare before and after using representative data and the same workload.
