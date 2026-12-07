<task>
Implement the plan at docs/superpowers/plans/2026-11-24-ai-office-skill-scope.md (Tasks 1-4, in order).
The design it follows is docs/superpowers/specs/2026-11-24-ai-office-skill-scope-design.md. Read both
files fully before writing any code. Both are in Vietnamese; the code, test names and comments stay in English.

Repo root: /home/yuki/Projects/Claude-storage. The app is personal-workspace/app/ (Next.js 16, TypeScript,
zod 4, Vitest). Run every npm/npx command from personal-workspace/app/ with Node 22 (`node -v` must print v22.x).

Summary of the job: execution stages get skills from the stage profile, filtered by a new `appliesTo: ui|backend`
tag in personal-workspace/ai-office/config/skills/registry.yaml and by the task's scope (requiresUi + new
touchesBackend flag in tasks.json). The planner no longer chooses skills (`stageContext.skills` is removed).
Security in small-change and bugfix runs on a new `touches_backend: true` condition. Plan viewer and the
Roles settings page show the scope labels.

The working tree already has uncommitted changes by the orchestrator in the same files
(pipeline.ts, service.ts, validation.ts, git-policy.ts and their tests). Build on top of them. Never revert,
reset, stash or checkout any file.

Files you may change (nothing else):
- personal-workspace/app/src/modules/ai-office/skills.ts, skills.test.ts
- personal-workspace/app/src/modules/ai-office/skill-scope.ts, skill-scope.test.ts (new)
- personal-workspace/app/src/modules/ai-office/validation.ts, validation.test.ts
- personal-workspace/app/src/modules/ai-office/planning.ts, planning.test.ts
- personal-workspace/app/src/modules/ai-office/workflows.ts, workflows.test.ts
- personal-workspace/app/src/modules/ai-office/service.ts, service.test.ts
- personal-workspace/app/src/modules/ai-office/pipeline.ts, pipeline.test.ts
- personal-workspace/app/src/app/(app)/ai-office/work/page.tsx
- personal-workspace/app/src/app/(app)/ai-office/settings/roles/page.tsx
- personal-workspace/app/src/components/ai-office/plan-viewer.tsx (+ its .test.tsx, create if missing)
- personal-workspace/app/src/components/ai-office/role-assignment-table.tsx (+ its .test.tsx if present)
- personal-workspace/ai-office/config/skills/registry.yaml (add appliesTo lines only; keep CRLF line endings; do not change any sha256)
- personal-workspace/ai-office/config/workflows/small-change.yaml, bugfix.yaml (security `when` only)
- personal-workspace/ai-office/ai-office-stage-input-output.md (Task 4 doc update)

Do not touch: prisma/schema.prisma or any migration, any memory.md, AGENTS.md, CLAUDE.md, context.md,
anything under .delegate/, .claude/, profiles.yaml, other workflow yaml files, any .env file
(never read or print .env files).

If a step in the plan turns out to need a DB column, a migration, or a file outside the list above, stop
and say so in the report instead of doing it.
</task>

<verification_loop>
Follow the plan's TDD steps: write the failing test, run it, implement, run it again.
Run commands synchronously and wait for each to finish; never end your reply while a command is still running.
Gates, from personal-workspace/app/:
  npx vitest run src/modules/ai-office/skill-scope.test.ts src/modules/ai-office/skills.test.ts src/modules/ai-office/validation.test.ts src/modules/ai-office/planning.test.ts src/modules/ai-office/workflows.test.ts src/modules/ai-office/service.test.ts src/modules/ai-office/pipeline.test.ts src/components/ai-office/plan-viewer.test.tsx
  npm run typecheck
Known pre-existing failure, not yours: "a runner that settles after abort ends CANCELLED" in pipeline.test.ts.
Every other test must pass. Do NOT run npm run build, the full npm test, npm run lint, prisma commands or graphify.
Afterwards run `git status --short` from the repo root and confirm only files from the allowed list changed.
</verification_loop>

<action_safety>
Scope strictly to the plan. No unrelated refactors or renames. Do NOT run git add, git commit, git stash,
git checkout or git reset; leave all work uncommitted in the working tree for the orchestrator to review.
Do not start dev servers, Docker or the AI Office worker.
</action_safety>

<structured_output_contract>
End with a report in this exact shape:
  1. What changed and why, per plan task (1-4)
  2. Files touched
  3. Gate outcomes (vitest pass/fail counts, typecheck result)
  4. Deviations from the plan, open questions, and decisions you made (for example where the registry is loaded in pipeline.ts and how tests inject it)
</structured_output_contract>
