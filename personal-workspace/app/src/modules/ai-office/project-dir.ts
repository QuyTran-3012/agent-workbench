import type { HostCommandRunner } from "./process"
import { resolveTaskDirectory } from "./task-execution"

/**
 * Resolves the project's path prefix relative to the git repository root
 * (with trailing `/`, or `""` when `repoRoot` is the repository root itself).
 */
export async function resolveProjectDir(repoRoot: string, run: HostCommandRunner): Promise<string> {
  if (!repoRoot) {
    throw new Error(`repo_root không tồn tại hoặc không phải repo git: ${repoRoot}`)
  }
  const res = await run("git", ["-C", repoRoot, "rev-parse", "--show-prefix"], { cwd: repoRoot })
  if (res.exitCode !== 0) {
    throw new Error(`repo_root không tồn tại hoặc không phải repo git: ${repoRoot}`)
  }
  const trimmed = res.stdout.trim()
  if (!trimmed) return ""
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`
}

/** Resolves the project directory inside a worktree, validating path safety and symlinks. */
export function projectPathIn(worktreePath: string, projectDir: string): Promise<string> {
  return resolveTaskDirectory(worktreePath, projectDir || ".")
}
