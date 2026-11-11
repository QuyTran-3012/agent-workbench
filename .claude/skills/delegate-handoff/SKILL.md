---
name: delegate-handoff
description: >-
  Print a copy-paste prompt that hands one task of an approved delegate-plan job to an IDE agent (Claude Code,
  Codex or Antigravity), and mark the task `running`. Use this whenever the user wants to hand a planned task
  to an agent in its IDE, in phrasings like "giao task qua IDE", "in prompt cho codex T2", "handoff T3 cho agy",
  "delegate-handoff codex T2", or when delegate-plan reaches a task whose `Giao qua` is `ide`. DO NOT USE to
  write the plan (delegate-plan) or to dispatch through the CLI (codex-delegate / agy-delegate).
license: MIT
compatibility: Requires git.
---

# Delegate Handoff

Usage: `delegate-handoff <agent> <Tn> [job]`. `agent` is `claude`, `codex` or `agy` (`antigravity` = `agy`),
case-insensitive. `job` is a folder name under `.delegate/tasks/`.

This skill runs in the planner's session (Claude or Codex), never in the session of the agent receiving the
work. It prints a prompt and edits only `plan.md` (the task's status cell, old review notes on a
re-hand, and task-tool sync metadata). It writes no other file itself; an optional repository tool
may mirror the task to the repository's task application as described below.

## Optional repository task tool

If `<git-root>/.delegate/tasks-tool.json` exists and its tool supports the target agent, read the configured
`instructions` file and invoke its `command`, using the existing job/task reference. Keep application
URLs, endpoints, credentials and sync implementation in the repository tool, not this shared skill.
No config: use the ordinary file workflow. Follow the repository tool's claim protocol: when it has
an explicit receiver claim step, handoff makes the ticket ready and the receiver's successful claim
moves it to running. Otherwise mirror running at handoff. Reconcile or create through the tool if
the plan has no ticket yet. Never reset an already running ticket just to let a second agent claim
it; resolve the active run first. Record returned ID/link/version in the
`Tasks sync` section of `plan.md`. Never create a second ticket for a re-handoff.

Keep the receiving implementer's prompt focused on its brief/report: only the orchestrator invokes
the general synchronization operations of the task tool. If the repository tool supports receiving
agents, include its get/claim/report instructions and ticket key in the handoff; those bounded calls
are allowed for the implementer. The ticket Description holds the complete execution prompt, and the
assignment is a separate tool field. The orchestrator later syncs blocked and verified done under
delegate-plan's review rules; an implementer may submit for review, never self-approve Done.
On failure keep the handoff and report `sync pending`; do not report remote success, read credential
files, bypass ownership, or retry an uncertain create without reconciliation. Existing dispatch and
dependency approvals still apply; syncing a ticket does not approve implementation.

## Steps

0. **Ask first when not typed.** If the user did not type `/delegate-handoff` themselves (you picked this
   skill from their wording, or `delegate-plan` led here), ask before anything else: "Bạn có cần tôi lập
   plan giao việc cho agent khác (delegate-plan) trước không?" Yes: run `delegate-plan` and stop here.
   No: continue with step 1.
1. **Find the job.** With `job`, use `.delegate/tasks/<job>/`. Without it, take the folders whose `plan.md`
   has a row `<Tn>` with `Giao qua` = `ide`. Skip plans whose `Trạng thái plan` is `xong`. Exactly one: use
   it. None or several: list them and ask.
2. **Check before printing.** Stop on the first failure, say why, and say what the user must do:
   - `- Trạng thái plan:` does not start with `đã duyệt`: the plan is not approved.
   - The `Agent` column of `<Tn>` is not the agent asked for (`codex` = `Codex`, `agy` = `Antigravity`,
     `claude` = `Claude`). Name both: the agent asked for and the one in the plan.
   - `Giao qua` is not `ide`: that task runs through `codex-delegate` / `agy-delegate`.
   - `<Tn>.brief.md` is missing in the job folder.

   Also:
   - `Phụ thuộc` lists a task that is not `done` (`–` or empty means none): name that task and its status,
     and ask whether to hand off anyway. Continue only on an explicit yes.
   - If `<Tn>.report.md` exists, copy the review notes at its end into "Nhật ký review" of `plan.md`
     first (re-handing overwrites the report), then continue whatever the status is. A task already `done`
     needs an explicit yes before re-handing.
3. **Clean tree.** Commit the job folder if it has uncommitted changes (as in the `ide` part of Phase 3
   of `delegate-plan`, step a). If a file in the brief's allowed list already has uncommitted changes,
   stop and ask, since the later diff would mix them with the agent's work.
4. **Print the prompt.** Fill `assets/prompt-template.md` from `plan.md` and print it in one code block in
   the chat. First-line name: `claude` = Claude Code, `codex` = Codex, `agy` = Antigravity. Create no file.
5. **Mark `running`.** Set the `Trạng thái` cell of `<Tn>` in `plan.md` to `running`, then synchronize through the optional repository tool above. Apart from sync metadata and the review-notes copy in step 2, change nothing else in `plan.md`.
6. **Tell the user** in one line which IDE to paste the prompt into, and to report back when the agent is
   done so you can review it as in the `ide` part of Phase 3 in `delegate-plan`.

Status values: `pending` → `running` → `review` → `done`, plus `blocked`; a re-hand moves the task back to `running`. Only the planner edits `plan.md`.
Implementers never `git add` or `git commit`; under `.delegate/` they write only
`.delegate/tasks/<job>/<Tn>.report.md`, and only for `ide` tasks.
