# Backend Testing Rules

- **Applicability:** `app/src/modules/**`, `app/src/server/**`, `app/src/app/api/**`, `app/worker/**`, and `**/*.test.ts`.
- **Owner:** `qa-engineer`
- **Source:** `app/vitest.config.ts`, `personal-workspace/AGENTS.md`, `personal-workspace/memory.md`, Engineering Studio lessons 19, 20, 21, 32, 39, 49, 50, 51.

## Rules

1. **Test Boundary Contracts (Service / Route / Action) — MUST**
   Test server actions, API routes, and service functions at their boundary: valid input, malformed payload, missing required fields, and forged server-owned fields (e.g. client attempting to set terminal lifecycle state).
   - Bad: Testing only valid input on an internal helper while skipping the route/action boundary
   - Good: Asserting creation endpoints force initial state (e.g. `DRAFT`) even when payload passes a terminal state.

2. **Authentication and Resource Authorization — MUST**
   Verify unauthenticated requests are rejected (401/redirect), wrong-role actors are denied (403), and cross-user/cross-project resource IDs cannot be read or mutated.
   - Bad: Checking auth only in middleware/proxy tests
   - Good: Calling the server action or route handler directly with unauthenticated and non-owner sessions.

3. **Transactions, Constraints, and Conditional Transitions — MUST**
   For DB-backed workflows, test unique constraints, foreign keys, and conditional state transitions (`updateMany` / version or expected-state checks) so invalid transitions fail cleanly.
   - Bad: Testing state transition only with an in-memory mock that ignores `where` conditions
   - Good: Integration test against `personal_workspace_test` verifying concurrent or stale-state transitions fail/conflict.

4. **Duplicates, Concurrency, and Idempotency — MUST**
   For retryable writes, intake, webhooks, or queue claims, test duplicate delivery and payload mismatch on the same idempotency key (reject mismatch, return consistent outcome on replay).
   - Bad: Testing single-shot `create()` only
   - Good: Sending the same idempotency key twice (once matching, once with a mutated payload) and asserting one record + 409/rejection on mismatch.

5. **Timeouts, Retries, and Lease Ownership — MUST**
   For workers and external runners, test timeout handling, retry bounds, and lease expiration: an expired worker run must not overwrite a newer active run's terminal state.
   - Bad: Assuming a timed-out job always exits before writing to DB
   - Good: Simulating lease expiry before late completion and asserting the stale write is rejected.

6. **Isolated Test Database (`DATABASE_URL_TEST`) — MUST**
   Integration tests must run only against `personal_workspace_test` via `DATABASE_URL_TEST`, never against `*_dev`. If `DATABASE_URL_TEST` is missing, mark integration tests skipped/blocked with the exact reason — never fall back to dev DB and never claim mocked unit tests prove DB integration.
   - Bad: `process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL`
   - Good: Guarding integration suite on `DATABASE_URL_TEST` and reporting `skipped`/`blocked` honestly if unset.

7. **External Fakes vs Real Integration — MUST**
   Keep unit tests fast with explicit interface fakes (e.g. fake CLI runner, fake HTTP provider), and clearly label which checks used fakes vs real PostgreSQL/services.
   - Bad: Claiming "external provider integration verified" when only a fake adapter ran
   - Good: Reporting unit pass with fake adapter separately from real DB/service verification.

## Evidence & Verification

- **Automated:** `npx vitest run <module.test.ts>` (with `DATABASE_URL_TEST` set for DB integration tests).
- **Manual Review:** Verifying auth/permission negative tests, idempotency/lease tests, and honest separation of mocked vs real DB evidence.
