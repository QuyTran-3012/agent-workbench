---
name: delegate-plan
description: >-
  Turn a rough request into a written assignment plan: split the work into tasks, score each task's
  complexity, propose which agent (Claude, Codex, Antigravity/Gemini) and model should do it, and create a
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

## Optional repository task tool

If `<git-root>/.delegate/tasks-tool.json` exists, read its `instructions` file and call its
configured `command` to mirror tasks for the agents supported by that repository tool while writing
the plan and on later status changes.
Treat command paths as relative to that repository; inspect the tool before executing it. No config:
keep the normal file workflow. Do not embed any application's URLs, API contract or authentication
logic in this shared skill, and do not install an integration into other repositories.

Create draft tickets while the plan awaits approval; approval permits dispatch, not merely recording
the plan. Record returned ticket IDs, links and versions in a `Tasks sync` section of `plan.md`.
Follow the repository tool's prompt and assignment contract: the task Description must contain the
complete receiving-agent prompt (context, scope, gates, dependencies and report), not just a summary
or a path to a brief. Keep the assignee in the tool's dedicated assignment field. The prompt may
reference the brief for detailed file boundaries, but must explain how to begin on its own.
Use the tool's stable job/task reference for updates, not a new ticket on each handoff. Sync review,
blocked and done after the corresponding local transition; only verified completion qualifies as done.
An implementer's report alone does not. If sync fails, preserve plan/briefs, record `sync pending`
with the error code, and report the failure without claiming success or bypassing authentication.
Never automatically repeat an uncertain create; reconcile through the tool first. Sync does not
authorize executing tasks, changing unrelated tickets, or publishing the repository.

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
4. **Propose an agent and model.** Take them from the task's lane, or from the convention file. These
   are proposals, because the user chooses the model at approval. Use only labels found in the config,
   the convention file or `agy models`. If the CLI is missing or a label is unverified, say so in the
   table instead of presenting it as fact.

   Roles: the planner is Claude or Codex. The receiving agent is Codex or Antigravity (`cli` or `ide`) or
   Claude (`ide` only); Antigravity does not plan. Propose `cli` for Codex/Antigravity; the user can
   change it at approval.
5. **Create the folder.** Fill [assets/plan-template.md](assets/plan-template.md) and
   [assets/brief-template.md](assets/brief-template.md). Add `.delegate/tasks/*/runs/` to `.gitignore` if
   it is not covered.
6. **Check the plan before showing it.** Tasks meant to run in parallel must have disjoint files.
   Dependencies must have no cycles. Each brief must make sense read alone, since the implementer has no
   chat history: goal, current state, allowed files, what to leave alone, real gate commands.

## Phase 2: Stop for approval

Show the assignment table and ask the user to approve it or change it, including the model and the
`Giao qua` value (`cli` or `ide`) for each task. Do not dispatch until they answer. A wrong dispatch
spends their quota and can edit the wrong files, while waiting costs one message. Record the approved
agent, model and `Giao qua` in `plan.md`, and set `Trạng thái plan` to `đã duyệt <date>`.

## Phase 3: Dispatch and collect

Run this only after approval.

### `cli` tasks

Steps 0-6 below. Follow `codex-delegate` or `agy-delegate` for each task, reading that skill
for flags and review steps rather than relying on this summary.

0. Check quota with `delegate-quota` when the plan has several L3/L4 tasks. If a window is mostly used,
   tell the user and let them choose between waiting, moving work to the other CLI, or going ahead.
1. Commit the task folder first, so each task starts from a clean tree and `touchedFiles` shows only
   that task's work.
2. Run tasks **one at a time in dependency order**, passing `--brief T1.brief.md`,
   `--out-dir .delegate/tasks/<job>/runs/T1`, and the approved `--model` and `--effort`. Use your
   orchestrator's background mode so you are notified on completion rather than polling. Run in parallel
   only if the user asks and the files are disjoint; a shared tree cannot tell you who changed what.
3. When a run ends, write `T1.report.md` from `result.json`, then verify: re-run the gates and read the
   diff against the brief. The implementer's self-report is a claim, not evidence.
4. Commit the verified work yourself, one commit per task, then update the status and commit hash in
   `plan.md`. If it needs changes, send a delta brief with `--resume-last`.
5. Carry forward what later tasks need. A fresh run has no memory of earlier ones, so add newly named
   helpers or interfaces to the next brief before dispatching it.
6. After the last task, run the full gates once more on the final tree and report to the user: what
   landed, what was verified, and what needs their decision. Then set `Trạng thái plan` to `xong`.

### `ide` tasks

a. Commit the job folder first, as in step 1.
b. Call `delegate-handoff <agent> <Tn>`; the skill prints the prompt and sets the task to `running`.
c. When the user says it is done, or `Tn.report.md` appears, read the report (its first line may start
   with a UTF-8 BOM; ignore it), set the task to `review`, and re-check as in step 3: re-run the gates,
   read the diff, compare the changed files with the brief's allowed list. `plan.md` and `Tn.report.md`
   are expected and not part of that comparison.
d. Other files outside the allowed list: tell the user the file names, then revert them (`git checkout --
   <file>` for tracked files, delete new untracked ones). If the remaining work is unusable without
   them, fix the brief and hand the task out again.
e. Commit as in step 4 and set `done` with the hash. If it needs changes, fix the brief and call
   `delegate-handoff` again (there is no `--resume-last` here). A `blocked` report: mark `blocked` and tell
   the user why; a brief problem → fix the brief and hand it out again; a plan problem → "Stop and ask".
f. Steps 5 and 6 apply to `ide` tasks too.

**Stop and ask** when a task cannot be finished within its brief, when a review calls the plan itself
into question, or when a run fails twice. Mark the task `blocked` in `plan.md` and say what you need.

Report anything the implementer decided on its own, rather than silently keeping it. Pushing is not part
of this skill, so leave it to the user's normal flow.

## Status values

`pending` → `running` → `review` → `done`, plus `blocked`. A task is `done` only once its work is
committed and verified.

## Example

Input: "Thêm trang đăng nhập, có test, lên plan giao việc cho Codex với Gemini."

Output, after reading the code:

| ID | Việc | Mức | Lane | Agent | Model / effort | Giao qua | File được sửa | Phụ thuộc |
|---|---|---|---|---|---|---|---|---|
| T1 | Form đăng nhập theo thiết kế đã chốt | L4 (auth) | `complex` | Codex | gpt-6.1-sol / high | cli | `src/pages/login.tsx`, `src/api/auth.ts` | – |
| T2 | Test cho form đăng nhập | L2 | `tests` | Codex | gpt-6-luna | cli | `tests/login.test.tsx` | T1 |

Then: "Bạn duyệt hay đổi model cho task nào?" and no dispatch until the answer.
