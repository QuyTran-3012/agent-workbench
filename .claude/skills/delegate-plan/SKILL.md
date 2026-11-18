---
name: delegate-plan
description: >-
  Turn a rough request into a written assignment plan: split the work into tasks, score each task's
  complexity, propose one execution target — Antigravity CLI, Antigravity Desktop, or Codex CLI — and model per task, then create a
  shared task folder the agents work from. The planner can be Claude or Codex. After the user approves,
  dispatch each task through codex-delegate or agy-delegate (CLI), or hand it to an IDE agent with
  delegate-handoff, and collect the reports. Use this whenever the user wants to plan who does what across
  several agents, in phrasings like "lên plan giao việc", "chia việc cho các agent", "việc nào giao cho
  con nào", "tạo file plan giao việc", "assign this across Codex and Gemini", or "plan the delegation".
  DO NOT USE for one task the user has already assigned to a named agent (go straight to agy-delegate or
  codex-delegate), for work Claude should simply do inline, or for configuring lanes (delegate-setup).
license: MIT
compatibility: Requires git. Dispatching requires the `codex` or `agy` CLI installed and authenticated; writing the plan does not.
---

# Delegate Plan

You are the **orchestrator**. You turn a request into `plan.md` and one brief per task, stop for the
user's approval, then run the approved tasks through the delegate skills. You keep the judgment: design,
review and commits stay with you, and implementers only edit the working tree.

Write `plan.md` and reports in the user's language. Briefs may be in English when that serves the
implementer better.

## The shared workspace

Everything for one job lives in one git-tracked folder, so any agent can pick it up without chat history:

```
.delegate/tasks/YYYY-MM-DD-<slug>/
  plan.md        status board; only the orchestrator edits it
  T1.brief.md    all the implementer gets; one task per brief
  T1.report.md   the implementer's report plus your review notes; for `ide` tasks the implementer writes it
  runs/T1/       relay artifacts (result.json, logs); gitignored
```

For `cli` tasks the orchestrator writes each report from the relay's `finalMessage`. Those implementers
do not write it themselves because read-only runs discard their writes and a report file would pollute
the diff under review. For `ide` tasks there is no relay, so the receiving agent writes `Tn.report.md`
itself.

## Execution targets and worktree pool

| Target | Dispatch |
|---|---|
| `agy-cli` | `agy-delegate` |
| `antigravity-desktop` | `delegate-handoff` prompt for Antigravity Desktop |
| `codex-cli` | `codex-delegate` |

These targets are distinct. Only CLI targets use the `.delegate/config.json` lane implementers (`agy` or `codex`); Antigravity Desktop is a manual IDE handoff. `delegate-setup` provisions three shared worktrees, `worktree-task-1`, `worktree-task-2` and `worktree-task-3`, under `<repo-parent>/<repo-name>-local/worktrees/` (for `D:\Claude-storage`: `D:\claude-storage-local\worktrees`). Slots are not tied to an agent or target: any task can use any slot. To pick one, run `git worktree list --porcelain`, check each slot with `git -C <path> status --short`, and scan every unfinished plan in `.delegate/tasks/*/plan.md` for a task in `running` or `review` that records that path. A slot is busy if such a task holds it, and dirty if it has changes; use the lowest-numbered slot that is free and clean. Never assign a busy or dirty slot, and never reset it to make it free. Parallel tasks need different free slots and disjoint files. Before dispatch, verify the slot is clean and at the current default-branch commit; if a free clean slot is behind, move it with `git -C <path> checkout --detach <commit>`. Record each task's exact absolute worktree path in `plan.md`. After review and commit, recreate the used slot at the new commit and verify it is clean before marking it free. Delegated work runs ONLY in `worktree-task-1`, `worktree-task-2` or `worktree-task-3`: never the main worktree, never another or ad-hoc worktree (the user must ask for that). If the chosen slot is busy or dirty, the task stays `pending` (no dispatch, no handoff) until the slot is freed; if all three are busy, tell the user and wait.

## Phase 1: Write the plan

1. **Read the inputs.**
   - The lanes: `<git-root>/.delegate/config.json` overrides the global
     `~/.config/delegate-skills/config.json`. No lanes anywhere: still write the plan, name the agent
     as "chưa gán", and suggest `delegate-setup`.
   - The convention: `.delegate/model-conventions.md`, if present, overrides the default rubric below.
   - The repo's real gate commands, from its `AGENTS.md`, `CLAUDE.md` or package files.
   - Enough of the code to know which files each task touches. A plan that guesses paths produces
     tasks that collide.
2. **Split the work.** Each task gets one bounded job, an explicit list of files it may change, and its
   dependencies. Keep design and architecture decisions for yourself and hand out only the execution;
   an implementer that has to invent the design produces something you then have to review as a design.
3. **Score complexity.** When torn between two levels, take the higher one: rework costs more than the
   difference in quota.

   | Level | Lane | Signs |
   |---|---|---|
   | L1 | `fast` | One file, an obvious change (text, rename, format, a 1-2 line fix) |
   | L2 | `tests` | Tests for existing code, repetitive edits following a pattern, 1-3 files |
   | L3 | `feature` | 3-8 files, a feature whose design is already settled |
   | L4 | `complex` | Many modules, large refactors, hard bugs, security or data at stake |

   Anything touching secrets, auth, payments or data deletion is at least L4.
4. **Choose target and model.** For each task compare `agy-cli`, `antigravity-desktop`, and `codex-cli`. Prefer a CLI relay for bounded work with clear gates and an available authenticated CLI; prefer Desktop for interactive IDE work or a user-steered session. This is a recommendation, not a fixed ranking. Use only verified model labels; for Desktop, ask the user to choose from models available in its UI if unknown. State missing CLIs and unverified models.
5. **Create the folder.** Fill [assets/plan-template.md](assets/plan-template.md) and
   [assets/brief-template.md](assets/brief-template.md). Add `.delegate/tasks/*/runs/` to `.gitignore` if
   it is not covered.
6. **Check the plan before showing it.** Tasks meant to run in parallel must have disjoint files.
   Dependencies must have no cycles. Each brief must make sense read alone, since the implementer has no
   chat history: goal, current state, allowed files, what to leave alone, real gate commands. Gates are
   scoped to the task: tests for the touched files, typecheck, lint on the touched files. Never put the
   full test suite, the production build or Graphify in a brief; name the files to read so the
   implementer doesn't have to explore.

## Phase 2: Stop for approval

First list every registered worktree from `git worktree list --porcelain` (main, `worktree-task-1..3` and any other worktree) in a table: absolute path, branch or detached HEAD commit, clean/dirty, and the plan task that holds it (`running`/`review`) or `free`. Propose a free clean slot for each task by the rule above; a task with no free slot is listed as `pending` and waits. Then show the assignment table and ask the user to approve or change the model, target, and exact worktree path for each task. Targets: `agy-cli`, `antigravity-desktop`, or `codex-cli`. Do not dispatch before approval. Reserve a slot while its task is `running` or `review`; parallel tasks need distinct slots. Record approved choices and set plan status to `đã duyệt <date>`.

## Phase 3: Dispatch and collect

### CLI targets

For `agy-cli`, follow `agy-delegate`; for `codex-cli`, follow `codex-delegate`. Check quota for several L3/L4 tasks. Commit the job folder in the main worktree, then pass the exact assigned path with `--cd <worktree-path>`, plus the brief, output directory, and approved model/effort. Never dispatch from the main worktree. Parallelize only when requested, files are disjoint, and slots are distinct and free.

After a run, write the report from the relay result; for Desktop, read its report from the assigned worktree. Re-run the brief's scoped gates and review the diff against the brief in that worktree. Copy only reviewed, allowlisted files and the task report into the main worktree; do not merge the whole task worktree because plan status is orchestrator-managed. If the main worktree changed the same files, stop and resolve the overlap without overwriting user edits. Commit accepted work in the main worktree. Recreate the slot at the new commit and verify it is clean before marking it free and recording commit/status. Only after the task is `done`, run the Graphify update in the main worktree (for `personal-workspace`: `./tools/graphify.ps1 update .`). For an independent review, Codex may inspect the same assigned path read-only; do not allocate a second writable slot for review. If it needs changes, send a delta brief.

### Antigravity Desktop

a. Commit the job folder in the main worktree. Verify the assigned slot is registered, clean, current, and not reserved.
b. Call `delegate-handoff antigravity-desktop <Tn>`; the prompt names the exact path.
c. When the user reports completion, read the report in the assigned worktree, set status to `review`, re-run the brief's scoped gates, and inspect the diff against the brief. Copy the report to the matching job folder in main after review.
d. Report out-of-scope files and preserve unrelated user changes. Do not clear unreviewed work.
e. Copy only reviewed, allowlisted files from the task worktree into the main worktree; do not merge the entire worktree. Stop if main has overlapping edits. Commit accepted work in the main worktree. Inspect untracked/ignored contents, remove and recreate the task slot at the new commit, verify clean state, then free the slot and set `done` with the commit hash. Then run the Graphify update in the main worktree. Codex may review this same task path read-only. Re-handoff for fixes; stop on a scope/plan issue or a second failed run.

For every target, carry forward interfaces later tasks need. After the last task, run the full gates once in the main worktree (full lint, full test suite, build), report what landed and any decision needed, then mark the plan `xong`.
## Status values

`pending` → `running` → `review` → `done`, plus `blocked`. A task is `done` only once its work is
committed and verified.

## Example

| ID | Việc | Mức | Lane | Agent / target | Model / effort | Worktree slot | Worktree path | Phụ thuộc |
|---|---|---|---|---|---|---|---|---|
| T1 | Implement API theo spec đã duyệt | L3 | feature | Antigravity CLI (`agy-cli`) | model đã xác minh | `worktree-task-1` | `<absolute path>` | – |
| T2 | Viết test độc lập | L2 | tests | Codex CLI (`codex-cli`) | model đã xác minh | `worktree-task-1` (sau khi T1 xong) | `<absolute path>` | T1 |

Task cần tương tác IDE có thể dùng `antigravity-desktop` với bất kỳ slot sạch nào. Người dùng duyệt target/model trước khi dispatch.
