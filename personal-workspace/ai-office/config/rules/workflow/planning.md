# Planning Workflow Rules

- **Applicability:** `planning` stage (`tasks.json`, `plan.md`, `acceptance.md`, `design-validation.md`).
- **Owner:** `system-architect`
- **Source:** `personal-workspace/docs/plans/ai-office-rules-hooks-handoff-plan.md` (Section 3.3), `personal-workspace/memory.md`.

## Rules

1. **Declare Scope & Selection Metadata — MUST**
   Every planned task item must specify `allowedFiles` (project-relative paths; trailing `/` for directories), `requiresUi`, `touchesBackend`, `tags`, `productCases`, and `risk` (`low | medium | high`, default `medium`). Never leave `allowedFiles` empty for a new implementation task.

2. **Resolve Design Ambiguities Upfront — MUST**
   Lock down schema, API contracts, and ownership decisions in the plan before implementation starts so reviewers do not oscillate on design preferences across rework cycles.

3. **Verifiable Acceptance Criteria — MUST**
   Write acceptance criteria that map to concrete checks (unit/integration tests, typecheck, lint, or Playwright flows). Do not require checks that the target environment cannot run without noting the prerequisite.

4. **No Embedded Approval Gates in Task Prompts — MUST NOT**
   Do not write "only start after user approval" inside `plan.md` or task descriptions; approval state is tracked by `ai_office_approvals` in the platform.

5. **Respect Project & Stack Boundaries — MUST**
   Keep plans within the target project's `repoRoot`, existing dependencies, and `AGENTS.md` rules unless an explicit dependency/schema change is approved.

## Evidence & Verification

- **Automated:** `plan-import` and schema validation verify `tasks.json` fields, `allowedFiles` paths, and `design-validation.md` (`Verdict: PASSED`).
- **Manual Review:** Checking that acceptance criteria are testable and design ambiguities are resolved before dispatch.
