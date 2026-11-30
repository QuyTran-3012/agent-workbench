# Case: Background Jobs & External Integrations

- **Applicability:** Tasks with `productCases: [background-integration, worker, webhook, integration]` or `tags: [worker, background, integration, queue, webhook]`.
- **Owner:** `developer`
- **Source:** `personal-workspace/ai-office/config/rules/topics/workers.md`, `topics/api.md`, `personal-workspace/memory.md`, Engineering Studio lessons 21, 32, 49, 51.

## Rules

1. **Idempotency & Safe Replay — MUST**
   Preserve one business outcome per logical request/event. Reject reuse of an idempotency key with a different payload, and make crash-recovery steps safe to replay from durable checkpoints.

2. **Lease Ownership & Short Transactions — MUST**
   Keep external HTTP/CLI calls outside database transactions. Before writing a terminal job result, verify the worker still holds a valid lease and the row is in the expected state.

3. **Timeouts, Bounded Retries & Shutdown — MUST**
   Set explicit timeouts on external calls and subprocesses, bound retry attempts and backoff, attach error listeners to queue clients, and handle shutdown signals before claiming new work.

4. **Boundary Security — MUST**
   Validate webhook signatures, enforce allowlisted/pinned base URLs (prevent SSRF), and redact secrets/tokens from logs, events, and receipts.

## Failure Cases to Test & Review

- **Duplicate delivery / lost response after commit:** Webhook or retry arrives after DB commit succeeded; handler returns the existing outcome without duplicating side effects.
- **Idempotency key payload mismatch:** Caller reuses the same key with a different body; server rejects with conflict (409/422) rather than returning stale success.
- **Expired lease late write:** Worker A stalls past lease expiry, Worker B claims and completes the job, then Worker A attempts to write a terminal status — conditional update must reject Worker A.
- **Timeout or partial external failure:** External API times out mid-step; no DB transaction is held open across the call, and retry/reconcile leaves consistent state.
- **Unhandled queue/client error:** Queue client emits an `error` event on transient DB disconnect without a listener, crashing the worker process.
