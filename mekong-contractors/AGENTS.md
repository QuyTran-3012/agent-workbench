# AGENTS.md: mekong-contractors

Rules for `mekong-contractors/`. The repo-root `AGENTS.md` applies; this file only adds project-specific rules.

Read `context.md` and `memory.md` before project work. Use the skill catalogue in `../docs/skills/README.md` and the project-local skills listed below.

## Project rules

- The target platform is a responsive web application for customers, contractors and Admin, used in desktop and phone browsers. Do not add native apps, Expo or app-store work without a new user request.
- Application code lives in `app/` and is built through AI Office plans (see `ai-office-plan.md`); the integration branch is `mekong-contractors`. Only what a completed, reviewed AI Office task delivered counts as implemented. Do not treat other proposed technology, workflow details, estimates or security controls as implemented or approved.
- `docs/business-flow.md` is the user-approved business baseline. `business-features.md` and `docs/access-and-content.md` summarize it. `project-definition.md` is an index; historical proposals/estimates live under `docs/archive/` and must not override current scope.
- Customers may browse public contractor content without signing in. They need an account and sign-in to verify a specific house/project for a contractor or save favorites. Customer project verification is distinct from Admin approval of contractor login and from construction completion acceptance. Do not restore the superseded assumption that customer accounts are entirely out of scope.
- Public comments remain available without login, capped at 5 images and 1 video per submission. Contractor showcase posts allow at most 10 images and 2 videos each. Customer confirmation targets a specific post/revision; favorites are private per customer.
- Customers cannot accept quotations, update/approve milestones or confirm construction completion through the current website, even after login or project verification. Internal work and curated public progress are distinct from showcase posts and public comments.
- Contact means a phone number or a Zalo link. Do not add in-app chat, electronic contract signing, in-app payments, escrow or material transactions without an explicit new user request.
- Do not infer a payment integration from the business revenue model, or an electronic signing feature from the external contracting step.
- `project-plan.md` is the checklist. Tick items only when actually complete; preserve unfinished items and the user-filled tracking tables.
- Reuse patterns from `../personal-workspace/` only after checking its current implementation and applicable rules. Keep this project's future application, database, credentials and user data separate.
- Recalculate effort, schedule and commercial estimates for the responsive web scope. Previous native-app estimates are superseded and must not be used as the current quote.
- Update `context.md` when adding, moving or removing project documents. Write documents in Vietnamese and rule files in English.
- The four design documents and drawings under `docs/` are synchronized with the approved business baseline, but technical/UI proposals still await review. D-01–D-03 remain explicitly unresolved details in Business Flow; do not invent their resolution. Code, migrations and deployment happen only through an approved AI Office plan task; do not start them from a documentation request.

## Project skills

Read the matching local SKILL.md before use; agents that do not discover nested skills must read it manually. Installation sources and hashes are in `docs/skill-sources.json`. Vietnamese usage docs are in `../docs/skills/mekong-contractors/`.

| Skill | Path | Purpose |
|---|---|---|
| architecture-patterns | `.claude/skills/architecture-patterns/SKILL.md` | Module boundaries, layers and dependency rules |
| senior-architect | `.claude/skills/senior-architect/SKILL.md` | System design, estimates, technology trade-offs and operations |
| ui-ux-pro-max | `.claude/skills/ui-ux-pro-max/SKILL.md` | UX flows, screen structure, wireframes and accessibility |
| design-system-patterns | `.claude/skills/design-system-patterns/SKILL.md` | Token hierarchy, component states and governance |

For documentation requests, use skills to author documents and static diagrams only. Upstream implementation examples or optional automation do not authorize application code, migrations, provisioning or deployment outside an approved AI Office task. Keep `docs/design-system.md` as the single design-system proposal; do not generate a duplicate MASTER.md.

## NotebookLM

No notebook has been created for this project. Ask before creating one, record the approved ID here, and use `-n <id>` on every project notebook command. Never use `notebooklm use` or another project's notebook.
