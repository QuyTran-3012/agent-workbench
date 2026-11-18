<task>
<The concrete job and where it lives. Current state, what to change.>

Files you may change: <list>
Leave untouched: <list>
Follow these repo rules: <the load-bearing rules from AGENTS.md / CLAUDE.md>
</task>

<verification_loop>
Run only these, synchronously, and fix what they surface. They cover the files this task touches:
  <test command for the touched test files only, e.g. npx vitest run <paths>>
  <typecheck command>
  <lint on the touched files only, e.g. npx eslint <paths>>
Do NOT run the full test suite, the production build, the full lint, or Graphify (query or update);
the orchestrator runs those after review. Confirm the working tree shows only the intended changes.
</verification_loop>

<action_safety>
Stay within the files listed above. No unrelated refactors, renames or cleanup. Do NOT run git add or
git commit; leave the work uncommitted for the orchestrator to review. Do not edit anything under
.delegate/, except the report file the handoff prompt names (only in `ide` tasks). If the task cannot be finished within this scope, stop and say so in your report.
</action_safety>

<subagents>
Use subagents only when parts of the task are independent (no shared files, no dependency on each
other's results), at most 3 at once. Subagents edit only files this brief allows. You merge their
results into one report.
</subagents>

<structured_output_contract>
Write the report in this exact shape:
  1. What changed and why
  2. Files touched
  3. Gate outcomes (paste the test/lint counts)
  4. Anything you deviated on, left open, or want a decision on
For an `ide` task, write it to the report file the handoff prompt names, with the first line
`Trạng thái: xong` or `Trạng thái: blocked — <lý do>` above part 1. For a `cli` task, end your reply with it.
</structured_output_contract>
