import "server-only"

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { recordAuditLog } from "./audit"
import { recordEvent } from "./events"
import {
  applyIgnore,
  classifyChanges,
  listTrackedIgnorable,
  type HeldFile,
  type IgnoreHit,
} from "./ignore-check"
import type { HostCommandRunner } from "./process"
import type { Channel } from "./types"
import { RUNTIME_BRANCH_PREFIX } from "./worktrees"

export class ProtectedBranchError extends Error {
  constructor(branch: string) {
    super(`Refusing to commit on protected branch '${branch}'`)
    this.name = "ProtectedBranchError"
  }
}

export class NonRuntimeBranchError extends Error {
  constructor(branch: string) {
    super(`Refusing to commit on '${branch}': not a runtime branch (${RUNTIME_BRANCH_PREFIX}*)`)
    this.name = "NonRuntimeBranchError"
  }
}

export class OutsideProjectError extends Error {
  constructor(files: string[]) {
    super(`Changes outside project folder: ${files.slice(0, 10).join(", ")}`)
    this.name = "OutsideProjectError"
  }
}

export function assertRuntimeBranch(branch: string, protectedBranches: string[]): void {
  if (protectedBranches.includes(branch)) throw new ProtectedBranchError(branch)
  if (!branch.startsWith(RUNTIME_BRANCH_PREFIX) || branch.length === RUNTIME_BRANCH_PREFIX.length)
    throw new NonRuntimeBranchError(branch)
}

export interface CommitTaskReport {
  ignored: IgnoreHit[]
  held: HeldFile[]
  outsidePlan: string[]
  deleted: string[]
}

/** Backend-only commit in a task worktree. The message goes through a file (-F), never argv. */
export async function commitTaskBranch(opts: {
  worktreePath: string
  branch: string
  message: string
  projectDir: string
  generated: string[]
  /** Branches of prerequisite tasks merged into this worktree: their files are not this task's own changes. */
  dependencyBranches?: string[]
  allowedFiles?: string[]
  /** Branch the task branched from; the scope check covers commits made since then. */
  baseBranch?: string
  protectedBranches: string[]
  run: HostCommandRunner
}): Promise<{ sha: string; report: CommitTaskReport }> {
  const { worktreePath: cwd, run } = opts
  assertRuntimeBranch(opts.branch, opts.protectedBranches)

  const git = async (args: string[]) => {
    const r = await run("git", args, { cwd })
    if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
    return args.includes("-z") ? r.stdout : r.stdout.trim()
  }

  // Check the real branch of the worktree, not what the caller claims.
  const current = await git(["rev-parse", "--abbrev-ref", "HEAD"])
  if (current !== opts.branch) throw new Error(`Worktree is on '${current}', expected '${opts.branch}'`)
  assertRuntimeBranch(current, opts.protectedBranches)

  const normalizedProjectDir = opts.projectDir
    ? `${opts.projectDir.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "")}/`
    : ""
  const projectPath = normalizedProjectDir
    ? path.join(cwd, normalizedProjectDir.slice(0, -1))
    : cwd

  // Diff from the branch point, not HEAD: an agent may have committed out-of-scope files itself.
  const from = opts.baseBranch ? await git(["merge-base", "HEAD", opts.baseBranch]) : "HEAD"
  const changed = await git(["diff", "--name-only", "-z", "--no-renames", from])
  const untracked = await git(["ls-files", "--others", "--exclude-standard", "-z"])
  const deletedRaw = await git(["diff", "--name-only", "--diff-filter=D", "-z", "--no-renames", from])
  const deleted = [...new Set(deletedRaw.split("\0").filter(Boolean))]
  // Test runners started from the repo root leave cache folders there (node_modules/.vite, .vitest-cache); they are
  // never part of a task's change set, so they must not fail the scope check below.
  const isRootToolCache = (file: string) =>
    !!normalizedProjectDir && !file.startsWith(normalizedProjectDir) && /^(node_modules|\.vite|\.vitest-cache)\//.test(file)
  const allFiles = [...new Set([...changed.split("\0"), ...untracked.split("\0")].filter(Boolean))].filter(
    (file) => !isRootToolCache(file)
  )

  if (normalizedProjectDir) {
    const outsideProject = allFiles.filter((file) => !file.startsWith(normalizedProjectDir))
    if (outsideProject.length) throw new OutsideProjectError(outsideProject)
  }

  const toProjectRel = (repoRel: string) =>
    normalizedProjectDir ? repoRel.slice(normalizedProjectDir.length) : repoRel
  const toRepoRel = (projRel: string) =>
    normalizedProjectDir ? `${normalizedProjectDir}${projRel}` : projRel

  const trackedIgnorable = await listTrackedIgnorable(projectPath, run)
  const candidates = [...new Set([...allFiles.map(toProjectRel), ...trackedIgnorable])]
  const { ignore, hold } = await classifyChanges({
    projectPath,
    files: candidates,
    generated: opts.generated,
  })
  await applyIgnore({ projectPath, hits: ignore, run })

  const ignoredRepoSet = new Set(ignore.map((hit) => toRepoRel(hit.file)))
  // Files that came in with a merged prerequisite are not this task's own work: report only what differs from every one.
  let ownFiles = new Set(allFiles)
  if (opts.dependencyBranches?.length) {
    const untrackedSet = new Set(untracked.split("\0").filter(Boolean))
    const sets: Set<string>[] = []
    for (const branch of opts.dependencyBranches) {
      const diff = await git(["diff", "--name-only", "-z", "--no-renames", `refs/heads/${branch}`])
      sets.push(new Set(diff.split("\0").filter(Boolean)))
    }
    ownFiles = new Set(allFiles.filter((file) => untrackedSet.has(file) || sets.every((set) => set.has(file))))
  }
  const outsidePlan = opts.allowedFiles?.length
    ? allFiles.filter(
        (file) =>
          ownFiles.has(file) &&
          !ignoredRepoSet.has(file) &&
          !opts.allowedFiles!.some((allowed) => file === allowed || (allowed.endsWith("/") && file.startsWith(allowed)))
      )
    : []

  const addArgs = [
    "add",
    "-A",
    "--",
    normalizedProjectDir || ".",
    ...hold.map((item) => `:(exclude)${toRepoRel(item.file)}`),
  ]
  await git(addArgs)

  // Nothing staged (e.g. redelivery after a crash post-commit): report the existing HEAD.
  const staged = await run("git", ["diff", "--cached", "--quiet"], { cwd })
  if (staged.exitCode !== 0) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-commit-"))
    try {
      const file = path.join(dir, "message.txt")
      fs.writeFileSync(file, opts.message)
      await git(["commit", "-F", file])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
  return {
    sha: await git(["rev-parse", "HEAD"]),
    report: { ignored: ignore, held: hold, outsidePlan, deleted },
  }
}

export class PushNotApprovedError extends Error {
  constructor(message = "Push is not approved for the current HEAD sha") {
    super(message)
    this.name = "PushNotApprovedError"
  }
}

const SHA_REGEX = /^[a-f0-9]{40}$/i
// A configured remote name only: no URLs, paths or option-like values.
const REMOTE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** Records a push approval whose digest is the exact commit sha to push. */
export async function approvePushService(
  input: { taskId: string; sha: string; actorId: string; channel: Channel },
  client?: PrismaClient
) {
  if (!SHA_REGEX.test(input.sha)) throw new Error("sha must be a 40-character git sha")
  const db = client ?? prisma
  return db.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({ where: { id: input.taskId } })
    if (task.state !== "COMPLETED") throw new Error(`Task must be COMPLETED to approve a push (current: '${task.state}')`)
    const approval = await tx.aiOfficeApproval.create({
      data: {
        scope: "push",
        targetId: task.id,
        digest: input.sha.toLowerCase(),
        taskIds: [task.id],
        actorId: input.actorId,
        channel: input.channel,
        action: "approve",
      },
    })
    await recordAuditLog(tx, { actor: input.actorId, action: "push.approve", target: task.id, after: { sha: input.sha } })
    await recordEvent(tx, {
      projectId: task.projectId,
      taskId: task.id,
      type: "approval.recorded",
      payload: { approvalId: approval.id, scope: "push", digest: input.sha },
    })
    return approval
  })
}

/**
 * Pushes a task branch to its same-named remote branch. Never forces, never touches protected
 * branches, and only pushes the sha that was approved.
 */
export async function pushTaskBranch(opts: {
  db: PrismaClient
  taskId: string
  remote: string
  run: HostCommandRunner
}): Promise<{ sha: string }> {
  if (!REMOTE_NAME.test(opts.remote)) throw new Error("Invalid push remote")
  const task = await opts.db.aiOfficeTask.findUnique({
    where: { id: opts.taskId },
    include: { project: { select: { protectedBranches: true } } },
  })
  if (!task?.branch || !task.worktreePath) throw new Error("Task has no branch/worktree to push")
  if (task.state !== "COMPLETED") throw new Error(`Task must be COMPLETED to push (current: '${task.state}')`)
  const active = await opts.db.aiOfficeAgentRun.count({
    where: { taskRun: { taskId: task.id }, status: { in: ["running", "queued"] } },
  })
  if (active > 0) throw new Error("Task still has an active agent run; refusing to push")
  const protectedBranches = (task.project.protectedBranches as string[]) ?? []
  assertRuntimeBranch(task.branch, protectedBranches)

  const cwd = task.worktreePath
  const git = async (args: string[]) => {
    const r = await opts.run("git", args, { cwd })
    if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
    return r.stdout.trim()
  }
  const current = await git(["rev-parse", "--abbrev-ref", "HEAD"])
  if (current !== task.branch) throw new Error(`Worktree is on '${current}', expected '${task.branch}'`)
  assertRuntimeBranch(current, protectedBranches)

  const sha = (await git(["rev-parse", "HEAD"])).toLowerCase()
  const latest = await opts.db.aiOfficeApproval.findFirst({
    where: { targetId: task.id, scope: "push" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  })
  if (!latest || latest.action !== "approve" || latest.digest.toLowerCase() !== sha) throw new PushNotApprovedError()

  const refspec = `refs/heads/${task.branch}:refs/heads/${task.branch}`
  await git(["push", opts.remote, refspec])

  // The branch may have moved between the sha check and the push (refspec is plan-mandated): verify what the remote now holds.
  const remoteSha = (await git(["ls-remote", opts.remote, `refs/heads/${task.branch}`])).split(/\s+/)[0]?.toLowerCase()
  if (remoteSha !== sha) {
    await opts.db.$transaction((tx) =>
      recordAuditLog(tx, { actor: "system", action: "push.mismatch", target: task.id, after: { branch: task.branch, approved: sha, remote: remoteSha ?? null } })
    )
    throw new Error("Remote branch does not match the approved sha after push")
  }
  await opts.db.$transaction(async (tx) => {
    await recordAuditLog(tx, { actor: "system", action: "task.push", target: task.id, after: { branch: task.branch, sha } })
    await recordEvent(tx, { projectId: task.projectId, taskId: task.id, type: "task.pushed", payload: { branch: task.branch, sha } })
  })
  return { sha }
}
