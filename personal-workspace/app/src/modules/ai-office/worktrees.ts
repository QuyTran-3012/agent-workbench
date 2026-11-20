import "server-only"

import fs from "node:fs"
import path from "node:path"
import { ArtifactPathTraversalError, assertNoSymlinks, assertSafeArtifactPath } from "./artifacts"
import type { HostCommandRunner } from "./process"

export const RUNTIME_BRANCH_PREFIX = "ai-office/"

const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._\/-]*$/
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

export function taskWorktreePath(worktreesRoot: string, projectKey: string, taskKey: string): string {
  // Keys are single path segments; anything else would nest or escape the root.
  for (const key of [projectKey, taskKey]) {
    if (!KEY_RE.test(key)) throw new ArtifactPathTraversalError(key)
  }
  return assertSafeArtifactPath(worktreesRoot, `${projectKey}/${taskKey}`)
}

async function git(run: HostCommandRunner, cwd: string, args: string[]) {
  const r = await run("git", args, { cwd })
  if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
  return r
}

export async function ensureTaskWorktree(opts: {
  repoRoot: string
  worktreesRoot: string
  projectKey: string
  taskKey: string
  baseBranch: string
  run: HostCommandRunner
}): Promise<{ path: string; branch: string; created: boolean }> {
  const { repoRoot, run } = opts
  const wtPath = taskWorktreePath(opts.worktreesRoot, opts.projectKey, opts.taskKey)
  const branch = `${RUNTIME_BRANCH_PREFIX}${opts.taskKey}`

  await assertNoSymlinks(wtPath, opts.worktreesRoot)
  if (fs.existsSync(path.join(wtPath, ".git"))) return { path: wtPath, branch, created: false }

  // No leading "-", no whitespace/control chars; then it must resolve to a commit.
  if (!REF_RE.test(opts.baseBranch)) throw new Error(`Invalid base branch '${opts.baseBranch}'`)
  await git(run, repoRoot, ["rev-parse", "--verify", "--end-of-options", `${opts.baseBranch}^{commit}`])

  // Drop registrations whose directory was deleted by hand so the add can succeed.
  await git(run, repoRoot, ["worktree", "prune"])
  fs.mkdirSync(path.dirname(wtPath), { recursive: true })
  const exists = await run("git", ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], { cwd: repoRoot })
  if (exists.exitCode === 0) {
    await git(run, repoRoot, ["worktree", "add", "--", wtPath, branch])
  } else {
    await git(run, repoRoot, ["worktree", "add", "-b", branch, "--", wtPath, opts.baseBranch])
  }
  return { path: wtPath, branch, created: true }
}

export async function removeTaskWorktree(opts: {
  repoRoot: string
  worktreesRoot: string
  path: string
  run: HostCommandRunner
}): Promise<void> {
  const root = path.resolve(opts.worktreesRoot)
  const target = path.resolve(opts.path)
  const rel = path.relative(root, target)
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) throw new ArtifactPathTraversalError(opts.path)
  await assertNoSymlinks(target, root)
  await git(opts.run, opts.repoRoot, ["worktree", "remove", "--force", "--", target])
}

/** Detached checkout of `ref` for read-only work (planning); no branch is created. */
export async function addDetachedWorktree(opts: {
  repoRoot: string
  worktreesRoot: string
  path: string
  ref: string
  run: HostCommandRunner
}): Promise<void> {
  if (!REF_RE.test(opts.ref)) throw new Error(`Invalid base branch '${opts.ref}'`)
  await assertNoSymlinks(opts.path, opts.worktreesRoot)
  await git(opts.run, opts.repoRoot, ["rev-parse", "--verify", "--end-of-options", `${opts.ref}^{commit}`])
  await git(opts.run, opts.repoRoot, ["worktree", "prune"])
  fs.mkdirSync(path.dirname(opts.path), { recursive: true })
  await git(opts.run, opts.repoRoot, ["worktree", "add", "--detach", "--", opts.path, opts.ref])
}
