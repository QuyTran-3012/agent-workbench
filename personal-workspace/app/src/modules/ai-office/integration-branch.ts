import "server-only"

import fs from "node:fs"
import path from "node:path"
import type { HostCommandRunner } from "./process"
import { RUNTIME_BRANCH_PREFIX, taskWorktreePath } from "./worktrees"

const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/
const REMOTE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

export class IntegrationChecksFailedError extends Error {
  constructor(readonly summary: string) {
    super(`checks failed after merge: ${summary}`)
    this.name = "IntegrationChecksFailedError"
  }
}

export class IntegrationConflictError extends Error {
  readonly files: string[]
  constructor(taskKey: string, branch: string, files: string[]) {
    super(
      `Gộp ${taskKey} vào nhánh chung '${branch}' bị xung đột, đã hủy gộp. File xung đột: ${files.slice(0, 10).join(", ") || "(không đọc được)"}`
    )
    this.name = "IntegrationConflictError"
    this.files = files
  }
}

/**
 * The shared branch of a project (`deployConfig.integrationBranch`), or null when none is configured.
 * Tasks are cut from it and merged straight back into it. It can never be a protected branch or a task branch.
 */
export function integrationBranchOf(project: {
  deployConfig?: unknown
  protectedBranches?: unknown
}): string | null {
  const cfg = project.deployConfig
  const raw = cfg && typeof cfg === "object" ? (cfg as { integrationBranch?: unknown }).integrationBranch : undefined
  if (typeof raw !== "string" || !raw.trim()) return null
  const branch = raw.trim()
  if (!REF_RE.test(branch) || branch.includes("..") || branch.endsWith("/") || branch.endsWith(".lock")) {
    throw new Error(`Tên nhánh chung không hợp lệ: '${branch}'`)
  }
  if (branch.startsWith(RUNTIME_BRANCH_PREFIX)) {
    throw new Error(`Nhánh chung không được nằm trong ${RUNTIME_BRANCH_PREFIX} (đó là nhánh của task): '${branch}'`)
  }
  const protectedBranches = Array.isArray(project.protectedBranches) ? (project.protectedBranches as string[]) : ["main"]
  if (protectedBranches.includes(branch)) {
    throw new Error(`Nhánh chung '${branch}' đang nằm trong danh sách nhánh được bảo vệ`)
  }
  return branch
}

async function git(run: HostCommandRunner, cwd: string, args: string[]) {
  const r = await run("git", args, { cwd })
  if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
  return r.stdout.trim()
}

/** Whether the shared branch exists in the repository. */
export async function integrationBranchExists(repoRoot: string, branch: string, run: HostCommandRunner): Promise<boolean> {
  const r = await run("git", ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], { cwd: repoRoot })
  return r.exitCode === 0
}

/** A dedicated worktree that has the shared branch checked out; all merges into the shared branch happen there. */
export async function ensureIntegrationWorktree(opts: {
  repoRoot: string
  worktreesRoot: string
  projectKey: string
  branch: string
  run: HostCommandRunner
}): Promise<string> {
  const wtPath = taskWorktreePath(opts.worktreesRoot, opts.projectKey, "integration")
  if (fs.existsSync(path.join(wtPath, ".git"))) return wtPath
  if (!(await integrationBranchExists(opts.repoRoot, opts.branch, opts.run))) {
    throw new Error(`Nhánh chung '${opts.branch}' chưa tồn tại trong repo`)
  }
  await git(opts.run, opts.repoRoot, ["worktree", "prune"])
  fs.mkdirSync(path.dirname(wtPath), { recursive: true })
  await git(opts.run, opts.repoRoot, ["worktree", "add", "--", wtPath, opts.branch])
  return wtPath
}

/**
 * Makes a task worktree contain everything on the shared branch (a worktree cut earlier may be behind it),
 * and checks that each prerequisite task has already been merged into the shared branch.
 * A conflict aborts the merge and stops the task with a clear message.
 */
export async function syncTaskWithIntegration(opts: {
  worktreePath: string
  branch: string
  prerequisites: { key: string; branch: string | null; state: string }[]
  run: HostCommandRunner
}): Promise<{ merged: boolean }> {
  const { worktreePath: cwd, run } = opts
  const shared = `refs/heads/${opts.branch}`
  for (const dep of opts.prerequisites) {
    if (dep.state !== "COMPLETED") {
      throw new Error(`Task tiền đề ${dep.key} chưa COMPLETED (đang ${dep.state}). Chạy xong task đó trước.`)
    }
    const depRef = dep.branch ? `refs/heads/${dep.branch}` : ""
    if (!dep.branch || !REF_RE.test(dep.branch)) {
      throw new Error(`Task tiền đề ${dep.key} không có nhánh hợp lệ (branch: ${dep.branch ?? "trống"}).`)
    }
    const inShared = await run("git", ["merge-base", "--is-ancestor", depRef, shared], { cwd })
    if (inShared.exitCode !== 0) {
      throw new Error(`Task tiền đề ${dep.key} chưa được gộp vào nhánh chung '${opts.branch}'.`)
    }
  }
  const upToDate = await run("git", ["merge-base", "--is-ancestor", shared, "HEAD"], { cwd })
  if (upToDate.exitCode === 0) return { merged: false }
  const res = await run("git", ["merge", "--no-edit", "-m", `Merge ${opts.branch} into this task`, shared], { cwd })
  if (res.exitCode !== 0) {
    await run("git", ["merge", "--abort"], { cwd })
    const detail = (res.stdout + res.stderr).trim().slice(-300)
    throw new Error(`Cập nhật worktree theo nhánh chung '${opts.branch}' bị xung đột, đã hủy gộp: ${detail || res.exitCode}`)
  }
  return { merged: true }
}

export interface IntegrationResult {
  sha: string
  merged: boolean
  pushed: boolean
  pushError?: string
}

/**
 * Merges a finished task branch into the shared branch (no fast-forward, so the task stays visible in history) and
 * pushes the shared branch. Never force-pushes and never touches another branch. A push that fails (network, login)
 * is reported but does not undo the merge: the work is safely on the shared branch locally.
 */
export async function integrateTask(opts: {
  integrationWorktree: string
  branch: string
  taskKey: string
  taskBranch: string
  remote: string
  protectedBranches: string[]
  run: HostCommandRunner
  verify?: (cwd: string) => Promise<{ ok: boolean; summary: string }>
}): Promise<IntegrationResult> {
  const { integrationWorktree: cwd, run } = opts
  if (opts.protectedBranches.includes(opts.branch)) throw new Error(`Nhánh chung '${opts.branch}' là nhánh được bảo vệ`)
  if (!opts.taskBranch.startsWith(RUNTIME_BRANCH_PREFIX) || !REF_RE.test(opts.taskBranch)) {
    throw new Error(`Nhánh task không hợp lệ: '${opts.taskBranch}'`)
  }
  if (!REMOTE_RE.test(opts.remote)) throw new Error("Invalid push remote")

  const current = await git(run, cwd, ["rev-parse", "--abbrev-ref", "HEAD"])
  if (current !== opts.branch) throw new Error(`Worktree chung đang ở '${current}', cần '${opts.branch}'`)
  const dirty = await git(run, cwd, ["status", "--porcelain"])
  if (dirty) throw new Error("Worktree của nhánh chung có thay đổi chưa commit, không gộp")
  const preMergeSha = await git(run, cwd, ["rev-parse", "HEAD"])

  const taskRef = `refs/heads/${opts.taskBranch}`
  const already = await run("git", ["merge-base", "--is-ancestor", taskRef, "HEAD"], { cwd })
  let merged = false
  if (already.exitCode !== 0) {
    const res = await run("git", ["merge", "--no-ff", "--no-edit", "-m", `Merge ${opts.taskKey} into ${opts.branch}`, taskRef], { cwd })
    if (res.exitCode !== 0) {
      const conflicted = await run("git", ["diff", "--name-only", "--diff-filter=U"], { cwd })
      await run("git", ["merge", "--abort"], { cwd })
      throw new IntegrationConflictError(opts.taskKey, opts.branch, conflicted.stdout.split("\n").map((f) => f.trim()).filter(Boolean))
    }
    merged = true
  }
  if (merged && opts.verify) {
    // Roll back on a failed check AND on any throw/abort, so an unchecked merge never stays on the shared branch.
    const rollback = async () => {
      await run("git", ["reset", "--hard", preMergeSha], { cwd })
      await run("git", ["clean", "-fd"], { cwd }) // untracked check output; no -x keeps node_modules and ignored files
    }
    let checks: { ok: boolean; summary: string }
    try {
      checks = await opts.verify(cwd)
    } catch (err) {
      await rollback().catch(() => undefined)
      throw err
    }
    if (!checks.ok) {
      await rollback().catch(() => undefined)
      throw new IntegrationChecksFailedError(checks.summary)
    }
  }
  const sha = (await git(run, cwd, ["rev-parse", "HEAD"])).toLowerCase()

  try {
    await git(run, cwd, ["push", opts.remote, `refs/heads/${opts.branch}:refs/heads/${opts.branch}`])
    const remoteSha = (await git(run, cwd, ["ls-remote", opts.remote, `refs/heads/${opts.branch}`])).split(/\s+/)[0]?.toLowerCase()
    if (remoteSha !== sha) throw new Error("Nhánh chung trên remote không khớp sau khi push")
    return { sha, merged, pushed: true }
  } catch (err) {
    return { sha, merged, pushed: false, pushError: (err as Error).message.slice(0, 400) }
  }
}
