import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { runHostCommand } from "./process"
import { NonRuntimeBranchError, ProtectedBranchError, assertRuntimeBranch, commitTaskBranch } from "./git-policy"

let repo: string
const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, stdio: "pipe" }).toString().trim()

beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-gp-"))
  git("init", "-b", "main")
  git("config", "user.email", "qa@example.test")
  git("config", "user.name", "qa")
  fs.writeFileSync(path.join(repo, "a.txt"), "a")
  git("add", ".")
  git("commit", "-m", "init")
})
afterEach(() => fs.rmSync(repo, { recursive: true, force: true }))

const base = () => ({ worktreePath: repo, protectedBranches: ["main"], run: runHostCommand })

describe("git policy", () => {
  it("assertRuntimeBranch distinguishes protected and non-runtime branches", () => {
    expect(() => assertRuntimeBranch("main", ["main"])).toThrow(ProtectedBranchError)
    expect(() => assertRuntimeBranch("feature/x", ["main"])).toThrow(NonRuntimeBranchError)
    expect(() => assertRuntimeBranch("ai-office-clone/", ["main"])).toThrow(NonRuntimeBranchError)
    expect(() => assertRuntimeBranch("ai-office-clone/TASK-1", ["main"])).not.toThrow()
  })

  it("refuses to commit on main or any protected branch", async () => {
    fs.writeFileSync(path.join(repo, "b.txt"), "b")
    await expect(commitTaskBranch({ ...base(), branch: "main", message: "x" })).rejects.toThrow(ProtectedBranchError)
    git("checkout", "-b", "release")
    await expect(
      commitTaskBranch({ ...base(), branch: "release", message: "x", protectedBranches: ["main", "release"] })
    ).rejects.toThrow(ProtectedBranchError)
    expect(git("log", "--oneline")).not.toContain("x")
  })

  it("refuses when the worktree is on a different branch than claimed", async () => {
    await expect(commitTaskBranch({ ...base(), branch: "ai-office-clone/TASK-1", message: "x" })).rejects.toThrow(
      /expected/
    )
  })

  it("commits on ai-office-clone/TASK-1 and returns the HEAD sha", async () => {
    git("checkout", "-b", "ai-office-clone/TASK-1")
    fs.writeFileSync(path.join(repo, "b.txt"), "b")
    const msg = 'feat: "quoted" $(not run)\n\nbody'
    const { sha } = await commitTaskBranch({ ...base(), branch: "ai-office-clone/TASK-1", message: msg })
    expect(sha).toBe(git("rev-parse", "HEAD"))
    expect(git("log", "-1", "--format=%B")).toContain("$(not run)")
    // second call with nothing to commit returns the same HEAD
    expect((await commitTaskBranch({ ...base(), branch: "ai-office-clone/TASK-1", message: "y" })).sha).toBe(sha)
  })
})
