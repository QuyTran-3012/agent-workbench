import "server-only"

import type { HostCommandRunner } from "./process"
import { RUNTIME_BRANCH_PREFIX } from "./worktrees"

export interface DependencyRef {
  key: string
  branch: string | null
  state: string
}

export class DependencyNotReadyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DependencyNotReadyError"
  }
}

/**
 * Brings the finished work of prerequisite tasks into a task's worktree, so a task never starts without the code it
 * depends on. Nothing is merged to the default branch by AI Office, so a worktree cut from it would not have that code.
 * Each prerequisite must be COMPLETED. A branch that is already contained in HEAD is skipped, so a retry is a no-op.
 * A conflict aborts that merge (the worktree is left as it was) and stops the task with the conflicting task's key.
 */
export async function mergeDependencyBranches(opts: {
  worktreePath: string
  dependencies: DependencyRef[]
  run: HostCommandRunner
}): Promise<{ merged: string[]; alreadyIncluded: string[] }> {
  const { worktreePath: cwd, run } = opts
  const merged: string[] = []
  const alreadyIncluded: string[] = []

  for (const dep of opts.dependencies) {
    if (dep.state !== "COMPLETED") {
      throw new DependencyNotReadyError(
        `Task tiền đề ${dep.key} chưa COMPLETED (đang ${dep.state}). Chạy xong task đó trước.`
      )
    }
    const branch = dep.branch ?? ""
    if (!branch.startsWith(RUNTIME_BRANCH_PREFIX) || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch)) {
      throw new DependencyNotReadyError(`Task tiền đề ${dep.key} không có nhánh hợp lệ để gộp (branch: ${branch || "trống"}).`)
    }
    const ref = `refs/heads/${branch}`
    const exists = await run("git", ["rev-parse", "--verify", "--quiet", ref], { cwd })
    if (exists.exitCode !== 0) {
      throw new DependencyNotReadyError(`Nhánh ${branch} của task tiền đề ${dep.key} không còn trong repo.`)
    }
    const ancestor = await run("git", ["merge-base", "--is-ancestor", ref, "HEAD"], { cwd })
    if (ancestor.exitCode === 0) {
      alreadyIncluded.push(dep.key)
      continue
    }
    const res = await run("git", ["merge", "--no-edit", "-m", `Merge ${dep.key} into this task`, ref], { cwd })
    if (res.exitCode !== 0) {
      await run("git", ["merge", "--abort"], { cwd })
      const detail = (res.stdout + res.stderr).trim().slice(-300)
      throw new DependencyNotReadyError(
        `Gộp ${dep.key} (${branch}) vào worktree bị xung đột hoặc lỗi, đã hủy gộp: ${detail || res.exitCode}`
      )
    }
    merged.push(dep.key)
  }
  return { merged, alreadyIncluded }
}
