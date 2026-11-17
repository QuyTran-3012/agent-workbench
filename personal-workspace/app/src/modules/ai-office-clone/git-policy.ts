import "server-only"

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { HostCommandRunner } from "./process"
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

export function assertRuntimeBranch(branch: string, protectedBranches: string[]): void {
  if (protectedBranches.includes(branch)) throw new ProtectedBranchError(branch)
  if (!branch.startsWith(RUNTIME_BRANCH_PREFIX) || branch.length === RUNTIME_BRANCH_PREFIX.length)
    throw new NonRuntimeBranchError(branch)
}

/** Backend-only commit in a task worktree. The message goes through a file (-F), never argv. */
export async function commitTaskBranch(opts: {
  worktreePath: string
  branch: string
  message: string
  protectedBranches: string[]
  run: HostCommandRunner
}): Promise<{ sha: string }> {
  const { worktreePath: cwd, run } = opts
  assertRuntimeBranch(opts.branch, opts.protectedBranches)

  const git = async (args: string[]) => {
    const r = await run("git", args, { cwd })
    if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
    return r.stdout.trim()
  }

  // Check the real branch of the worktree, not what the caller claims.
  const current = await git(["rev-parse", "--abbrev-ref", "HEAD"])
  if (current !== opts.branch) throw new Error(`Worktree is on '${current}', expected '${opts.branch}'`)
  assertRuntimeBranch(current, opts.protectedBranches)

  await git(["add", "-A"])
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
  return { sha: await git(["rev-parse", "HEAD"]) }
}
