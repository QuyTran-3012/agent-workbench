# Case: CRUD & Form Flows

- **Applicability:** Tasks with `productCases: [crud-form, crud, form]` or `tags: [crud, form, intake, ui]`.
- **Owner:** `developer`
- **Source:** `personal-workspace/memory.md` (2026-11-16 intake lifecycle), `app/src/components/ai-office/intake-form.test.tsx`, Engineering Studio lessons 7, 9, 18, 19.

## Rules

1. **Server-Owned Lifecycle & Validation — MUST**
   Validate all form/API inputs at the server boundary (Zod/schema) and force server-owned fields (initial lifecycle state, `createdBy`, `projectId` ownership) on the server after validation.

2. **Authorization at Every Mutation — MUST**
   Verify session authentication and project/resource permissions in the route handler or server action, never relying solely on UI visibility or proxy cookie checks.

3. **Pending, Error, and Draft Preservation — MUST**
   Disable or guard submit actions while a request is in flight, surface server validation errors inline, and preserve user-entered form draft state when submission fails.

4. **Concurrent Filter / Search Races — MUST**
   Cancel or ignore stale async responses when form inputs, filters, or route params change while a request is pending.

## Failure Cases to Test & Review

- **Forged lifecycle or owner field:** Client sends `{ state: "COMPLETED" }` or another user's ID on create; server must ignore/reject it and assert initial state (`DRAFT`) is forced.
- **Double submit / duplicate record:** Rapid double-click or retry sends two POSTs; UI guards in-flight submit and server enforces uniqueness or idempotency.
- **Unauthorized or cross-project access:** Unauthenticated caller or user without project access calls the endpoint directly and must receive 401/403.
- **Failed submit wipes draft:** Server returns 400/500 and the form resets inputs instead of keeping user draft and showing the error.
- **Client/server schema drift:** Form allows a value that the server rejects without a clear field-level error message.
