---
name: delegate-handoff
description: >-
  Print a copy-paste prompt handing one approved plan task to Antigravity Desktop on its assigned
  clean worktree, then mark the task running. Use for Antigravity Desktop IDE handoffs only; CLI
  work uses agy-delegate or codex-delegate.
license: MIT
compatibility: Requires git.
---

# Delegate Handoff

Usage: `delegate-handoff antigravity-desktop <Tn> [job]`. This is Antigravity Desktop, not the `agy` CLI. The job folder is under `.delegate/tasks/`.

This skill runs in the planner's session. It prints a prompt and updates the selected task status and review notes in `plan.md`.

## Steps

1. **Find the approved task.** If no job is given, find the unique unfinished plan containing the task. Require `Trạng thái plan` to start with `đã duyệt`, target `antigravity-desktop`, a recorded absolute worktree path, and an existing `Tn.brief.md`. Dependencies must be done; if not, name the dependency and ask before continuing. If a report already exists, copy its review notes into the plan before re-handoff. A task already `done` requires explicit approval to reopen.

2. **Check and reserve the slot.** Commit the job folder in the main worktree. For a first handoff, require the recorded directory to be a registered `worktree-task-N` slot that is clean, current, and not held by another `running`/`review` task in any plan. For a re-handoff of the same task with an existing report and open review findings, allow its slot to remain dirty only when every changed path is within that brief's allowlist and belongs to that task's prior implementation. Preserve that tree as the inherited baseline; do not refresh, reset, clean, or remove it. In either case, stop if another task owns the slot or files are outside the allowlist. Only `worktree-task-1/2/3` are allowed; if the slot is busy or dirty, leave the task `pending` and tell the user, don't hand off.

3. **Print the prompt.** Fill `assets/prompt-template.md` from the plan and print one code block. Include the exact absolute path. For a re-handoff, list the inherited dirty worktree as existing task state and tell Antigravity to preserve it, fix only the reviewed findings, and avoid cleanup/reset. Create no prompt file.

4. **Mark running.** Set the task status to `running` to reserve the slot; preserve other plan content and copy prior review notes as required.

5. **Tell the user** to paste the prompt into Antigravity Desktop, work only in the named worktree, and report when complete so the planner can review. Keep the slot reserved through review. Read `Tn.report.md` from the task worktree and copy it to the job folder in main after review. Copy only reviewed, allowlisted files from the task worktree into the main worktree; do not merge the full task tree because plan status is planner-managed. Stop if main has overlapping edits. After the accepted commit lands in main, inspect untracked/ignored contents, remove and recreate the slot at the new commit, and verify it is clean before releasing it. Codex may review this same path read-only.

The receiving agent writes only the named `.delegate/tasks/<job>/Tn.report.md` under `.delegate/`; it does not stage or commit.
