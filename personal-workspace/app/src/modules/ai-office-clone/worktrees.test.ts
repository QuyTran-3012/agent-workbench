import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { runHostCommand } from "./process"
import { ArtifactPathTraversalError } from "./artifacts"
import {
  RUNTIME_BRANCH_PREFIX,
  ensureTaskWorktree,
  removeTaskWorktree,
  taskWorktreePath,
} from "./worktrees"

let tmp: string
let qa: { repoRoot: string; worktreesRoot: string; projectKey: string; baseBranch: string }

const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, stdio: "pipe" }).toString()

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-wt-"))
  const repoRoot = path.join(tmp, "repo")
  fs.mkdirSync(repoRoot)
  git(repoRoot, "init", "-b", "main")
  git(repoRoot, "config", "user.email", "qa@example.test")
  git(repoRoot, "config", "user.name", "qa")
  fs.writeFileSync(path.join(repoRoot, "a.txt"), "a")
  git(repoRoot, "add", ".")
  git(repoRoot, "commit", "-m", "init")
  qa = { repoRoot, worktreesRoot: path.join(tmp, "wt"), projectKey: "proj", baseBranch: "main" }
})

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe("task worktrees", () => {
  it("uses the runtime branch prefix", () => {
    expect(RUNTIME_BRANCH_PREFIX).toBe("ai-office-clone/")
  })

  it("creates branch ai-office-clone/TASK-1 and is idempotent", async () => {
    const a = await ensureTaskWorktree({ ...qa, taskKey: "TASK-1", run: runHostCommand })
    const b = await ensureTaskWorktree({ ...qa, taskKey: "TASK-1", run: runHostCommand })
    expect(a).toMatchObject({ branch: "ai-office-clone/TASK-1", created: true })
    expect(b).toMatchObject({ path: a.path, created: false })
    expect(fs.existsSync(path.join(a.path, "a.txt"))).toBe(true)
    expect(git(qa.repoRoot, "branch", "--list", "ai-office-clone/TASK-1")).toContain("TASK-1")
  })

  it("rejects task keys that escape the worktrees root", () => {
    expect(() => taskWorktreePath(qa.worktreesRoot, "p", "../x")).toThrow(ArtifactPathTraversalError)
    expect(() => taskWorktreePath(qa.worktreesRoot, "p", "a/b")).toThrow(ArtifactPathTraversalError)
  })

  it("removes a worktree and refuses paths outside the root", async () => {
    const a = await ensureTaskWorktree({ ...qa, taskKey: "TASK-2", run: runHostCommand })
    await removeTaskWorktree({ ...qa, path: a.path, run: runHostCommand })
    expect(fs.existsSync(a.path)).toBe(false)
    await expect(
      removeTaskWorktree({ ...qa, path: qa.repoRoot, run: runHostCommand })
    ).rejects.toThrow()
    expect(fs.existsSync(qa.repoRoot)).toBe(true)
  })

  it("rejects unsafe or unknown base branches", async () => {
    for (const baseBranch of ["--orphan", "-x", "a b", "nope-branch"]) {
      await expect(
        ensureTaskWorktree({ ...qa, baseBranch, taskKey: "TASK-3", run: runHostCommand })
      ).rejects.toThrow()
    }
  })

  it("recovers when the directory was deleted by hand (stale registration, branch exists)", async () => {
    const a = await ensureTaskWorktree({ ...qa, taskKey: "TASK-4", run: runHostCommand })
    fs.rmSync(a.path, { recursive: true, force: true })
    const b = await ensureTaskWorktree({ ...qa, taskKey: "TASK-4", run: runHostCommand })
    expect(b).toMatchObject({ path: a.path, branch: "ai-office-clone/TASK-4", created: true })
    expect(fs.existsSync(path.join(b.path, "a.txt"))).toBe(true)
  })

  it("rejects a symlinked worktree path", async () => {
    fs.mkdirSync(qa.worktreesRoot, { recursive: true })
    const outside = path.join(tmp, "outside")
    fs.mkdirSync(outside)
    try {
      fs.symlinkSync(outside, path.join(qa.worktreesRoot, "proj"), "junction")
    } catch {
      return // cannot create links in this environment
    }
    await expect(
      ensureTaskWorktree({ ...qa, taskKey: "TASK-5", run: runHostCommand })
    ).rejects.toThrow()
  })
})
