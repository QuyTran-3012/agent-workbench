# Cache

- Define the cache scope, source of truth and acceptable staleness before caching mutable data.
- Invalidate after commit and verify that a concurrent stale read cannot break required read-after-write behavior.
- For expensive shared entries, test cold starts and expiry bursts, and limit concurrent recomputations if they overload the source.
