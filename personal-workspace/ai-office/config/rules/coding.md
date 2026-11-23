# coding rules

- Smallest change that fully solves the task; follow existing patterns.
- Import files directly, no barrel index files.
- Add or update tests for new logic.
- For retryable writes, preserve one business outcome per request, including when the first response is lost after commit.
- Keep authorization and lifecycle checks at the server boundary, including on retries.
- Read only the topic files relevant to the change (see topics/README.md).
