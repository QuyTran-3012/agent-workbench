import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { runHostCommand } from "./process"
import {
  IntegrationChecksFailedError,
  IntegrationConflictError,
  ensureIntegrationWorktree,
  integrateTask,
  integrationBranchOf,
  syncTaskWithIntegration,
} from "./integration-branch"

vi.mock("server-only", () => ({}))

let root: string
let repo: string
let remote: string
let worktrees: string
const g = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, stdio: "pipe" }).toString().trim()

function commitFile(cwd: string, file: string, content: string, msg: string) {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true })
  fs.writeFileSync(path.join(cwd, file), content)
  g(cwd, "add", ".")
  g(cwd, "commit", "-m", msg)
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-int-"))
  repo = path.join(root, "repo")
  remote = path.join(root, "remote.git")
  worktrees = path.join(root, "wts")
  fs.mkdirSync(repo)
  g(repo, "init", "-b", "main")
  g(repo, "config", "user.email", "qa@example.test")
  g(repo, "config", "user.name", "qa")
  commitFile(repo, "base.txt", "base", "base")
  g(root, "init", "--bare", "-b", "main", remote)
  g(repo, "remote", "add", "origin", remote)
  g(repo, "branch", "shared")
})

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe("integrationBranchOf", () => {
  it("reads the branch from deployConfig and rejects protected, task and malformed names", () => {
    expect(integrationBranchOf({ deployConfig: null })).toBeNull()
    expect(integrationBranchOf({ deployConfig: { integrationBranch: " mekong-contractors " } })).toBe("mekong-contractors")
    expect(() => integrationBranchOf({ deployConfig: { integrationBranch: "main" }, protectedBranches: ["main"] })).toThrow(/bảo vệ/)
    expect(() => integrationBranchOf({ deployConfig: { integrationBranch: "ai-office/TASK-1" } })).toThrow(/nhánh của task/)
    expect(() => integrationBranchOf({ deployConfig: { integrationBranch: "-x" } })).toThrow(/không hợp lệ/)
    expect(() => integrationBranchOf({ deployConfig: { integrationBranch: "a..b" } })).toThrow(/không hợp lệ/)
  })
})

describe("ensureIntegrationWorktree", () => {
  it("checks the shared branch out in its own worktree and reuses it; fails when the branch is missing", async () => {
    const p = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    expect(g(p, "rev-parse", "--abbrev-ref", "HEAD")).toBe("shared")
    const again = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    expect(again).toBe(p)
    await expect(
      ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "other", branch: "nope", run: runHostCommand })
    ).rejects.toThrow(/chưa tồn tại/)
  })
})

describe("integrateTask", () => {
  async function setupTask(key: string, file: string, content: string) {
    g(repo, "checkout", "-q", "-b", `ai-office/${key}`, "shared")
    commitFile(repo, file, content, `${key} work`)
    g(repo, "checkout", "-q", "main")
  }

  it("merges a finished task with --no-ff into the shared branch and pushes it", async () => {
    await setupTask("TASK-1", "a.txt", "a")
    const wt = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    const verify = vi.fn(async (cwd: string) => {
      expect(cwd).toBe(wt)
      expect(fs.readFileSync(path.join(cwd, "a.txt"), "utf8")).toBe("a")
      expect(g(remote, "branch", "--list", "shared")).toBe("")
      return { ok: true, summary: "typecheck=0, test=0" }
    })
    const res = await integrateTask({
      integrationWorktree: wt, branch: "shared", taskKey: "TASK-1", taskBranch: "ai-office/TASK-1",
      remote: "origin", protectedBranches: ["main"], run: runHostCommand, verify,
    })
    expect(verify).toHaveBeenCalledOnce()
    expect(res.merged).toBe(true)
    expect(res.pushed).toBe(true)
    expect(g(wt, "log", "-1", "--format=%P").split(" ")).toHaveLength(2) // a real merge commit
    expect(g(remote, "rev-parse", "refs/heads/shared")).toBe(res.sha)
    expect(g(remote, "branch", "--list", "main")).toBe("") // main was never pushed
  })

  it("is a no-op for a task that is already merged", async () => {
    await setupTask("TASK-1", "a.txt", "a")
    const wt = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    const base = { integrationWorktree: wt, branch: "shared", taskKey: "TASK-1", taskBranch: "ai-office/TASK-1", remote: "origin", protectedBranches: ["main"], run: runHostCommand }
    await integrateTask(base)
    const verify = vi.fn(async () => ({ ok: true, summary: "test=0" }))
    const second = await integrateTask({ ...base, verify })
    expect(second.merged).toBe(false)
    expect(verify).not.toHaveBeenCalled()
  })

  it("resets to the pre-merge HEAD and never pushes when post-merge checks fail", async () => {
    await setupTask("TASK-1", "a.txt", "a")
    const wt = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    const before = g(wt, "rev-parse", "HEAD")
    const taskSha = g(repo, "rev-parse", "ai-office/TASK-1")
    const run = vi.fn(runHostCommand)
    const verify = vi.fn(async (cwd: string) => {
      expect(g(cwd, "rev-parse", "HEAD")).not.toBe(before)
      fs.writeFileSync(path.join(cwd, "base.txt"), "modified by check")
      return { ok: false, summary: "typecheck=0, test=1: assertion failed" }
    })
    const err = await integrateTask({
      integrationWorktree: wt, branch: "shared", taskKey: "TASK-1", taskBranch: "ai-office/TASK-1",
      remote: "origin", protectedBranches: ["main"], run, verify,
    }).catch((e) => e)
    expect(err).toBeInstanceOf(IntegrationChecksFailedError)
    expect(err.summary).toBe("typecheck=0, test=1: assertion failed")
    expect(verify).toHaveBeenCalledExactlyOnceWith(wt)
    expect(g(wt, "rev-parse", "HEAD")).toBe(before)
    expect(g(wt, "status", "--porcelain")).toBe("")
    expect(g(repo, "rev-parse", "ai-office/TASK-1")).toBe(taskSha)
    expect(g(remote, "branch", "--list", "shared")).toBe("")
    expect(run.mock.calls.some(([, args]) => args[0] === "push")).toBe(false)
  })

  it("rolls back and removes untracked check output when verify throws", async () => {
    await setupTask("TASK-1", "a.txt", "a")
    const wt = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    const before = g(wt, "rev-parse", "HEAD")
    const run = vi.fn(runHostCommand)
    const verify = vi.fn(async (cwd: string) => {
      fs.writeFileSync(path.join(cwd, "generated.tmp"), "untracked artifact")
      throw new Error("aborted mid-check")
    })
    const err = await integrateTask({
      integrationWorktree: wt, branch: "shared", taskKey: "TASK-1", taskBranch: "ai-office/TASK-1",
      remote: "origin", protectedBranches: ["main"], run, verify,
    }).catch((e) => e)
    expect(err.message).toBe("aborted mid-check")
    expect(g(wt, "rev-parse", "HEAD")).toBe(before)
    expect(g(wt, "status", "--porcelain")).toBe("")
    expect(run.mock.calls.some(([, args]) => args[0] === "push")).toBe(false)
  })

  it("aborts on a conflict, names the files and leaves the shared branch untouched", async () => {
    await setupTask("TASK-1", "same.txt", "one")
    await setupTask("TASK-2", "same.txt", "two")
    const wt = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    const base = { integrationWorktree: wt, branch: "shared", remote: "origin", protectedBranches: ["main"], run: runHostCommand }
    await integrateTask({ ...base, taskKey: "TASK-1", taskBranch: "ai-office/TASK-1" })
    const before = g(wt, "rev-parse", "HEAD")
    const err = await integrateTask({ ...base, taskKey: "TASK-2", taskBranch: "ai-office/TASK-2" }).catch((e) => e)
    expect(err).toBeInstanceOf(IntegrationConflictError)
    expect(err.message).toContain("same.txt")
    expect(g(wt, "rev-parse", "HEAD")).toBe(before)
    expect(g(wt, "status", "--porcelain")).toBe("")
  })

  it("keeps the merge and reports (does not throw) when the push fails", async () => {
    await setupTask("TASK-1", "a.txt", "a")
    const wt = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    const res = await integrateTask({
      integrationWorktree: wt, branch: "shared", taskKey: "TASK-1", taskBranch: "ai-office/TASK-1",
      remote: "no-such-remote", protectedBranches: ["main"], run: runHostCommand,
    })
    expect(res.merged).toBe(true)
    expect(res.pushed).toBe(false)
    expect(res.pushError).toBeTruthy()
  })

  it("refuses a protected shared branch and a task branch outside ai-office/", async () => {
    const wt = await ensureIntegrationWorktree({ repoRoot: repo, worktreesRoot: worktrees, projectKey: "proj", branch: "shared", run: runHostCommand })
    const base = { integrationWorktree: wt, taskKey: "T", remote: "origin", run: runHostCommand }
    await expect(integrateTask({ ...base, branch: "shared", taskBranch: "ai-office/TASK-1", protectedBranches: ["shared"] })).rejects.toThrow(/bảo vệ/)
    await expect(integrateTask({ ...base, branch: "shared", taskBranch: "main", protectedBranches: ["main"] })).rejects.toThrow(/không hợp lệ/)
  })
})

describe("syncTaskWithIntegration", () => {
  it("requires every prerequisite to be COMPLETED and already on the shared branch", async () => {
    g(repo, "checkout", "-q", "-b", "ai-office/TASK-1", "shared")
    commitFile(repo, "a.txt", "a", "t1")
    g(repo, "checkout", "-q", "-b", "ai-office/TASK-2", "shared")
    const run = runHostCommand
    const dep = { key: "TASK-1", branch: "ai-office/TASK-1", state: "COMPLETED" }
    await expect(syncTaskWithIntegration({ worktreePath: repo, branch: "shared", prerequisites: [{ ...dep, state: "RUNNING" }], run })).rejects.toThrow(/chưa COMPLETED/)
    await expect(syncTaskWithIntegration({ worktreePath: repo, branch: "shared", prerequisites: [dep], run })).rejects.toThrow(/chưa được gộp vào nhánh chung/)
  })

  it("merges newer shared-branch work into a stale task worktree", async () => {
    g(repo, "checkout", "-q", "-b", "ai-office/TASK-9", "shared")
    g(repo, "checkout", "-q", "shared")
    commitFile(repo, "new.txt", "new", "later work on the shared branch")
    g(repo, "checkout", "-q", "ai-office/TASK-9")
    const res = await syncTaskWithIntegration({ worktreePath: repo, branch: "shared", prerequisites: [], run: runHostCommand })
    expect(res.merged).toBe(true)
    expect(fs.existsSync(path.join(repo, "new.txt"))).toBe(true)
    const again = await syncTaskWithIntegration({ worktreePath: repo, branch: "shared", prerequisites: [], run: runHostCommand })
    expect(again.merged).toBe(false)
  })
})
