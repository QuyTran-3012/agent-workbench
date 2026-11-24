import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { runHostCommand } from "./process"
import {
  NonRuntimeBranchError,
  ProtectedBranchError,
  PushNotApprovedError,
  approvePushService,
  assertRuntimeBranch,
  commitTaskBranch,
  pushTaskBranch,
} from "./git-policy"

vi.mock("@/server/db", () => ({ prisma: {} }))
vi.mock("./audit", () => ({ recordAuditLog: vi.fn() }))
const recordEvent = vi.hoisted(() => vi.fn())
vi.mock("./events", () => ({ recordEvent }))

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
    expect(() => assertRuntimeBranch("ai-office/", ["main"])).toThrow(NonRuntimeBranchError)
    expect(() => assertRuntimeBranch("ai-office/TASK-1", ["main"])).not.toThrow()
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
    await expect(commitTaskBranch({ ...base(), branch: "ai-office/TASK-1", message: "x" })).rejects.toThrow(
      /expected/
    )
  })

  it("rejects changes outside the approved scope before staging them", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.mkdirSync(path.join(repo, "src"))
    fs.writeFileSync(path.join(repo, "src", "ok.txt"), "ok")
    fs.writeFileSync(path.join(repo, "outside.txt"), "outside")
    const options = { ...base(), branch: "ai-office/TASK-1", message: "scope", allowedFiles: ["src/"] }
    await expect(commitTaskBranch(options)).rejects.toThrow("outside.txt")
    expect(git("diff", "--cached", "--name-only")).toBe("")
    fs.unlinkSync(path.join(repo, "outside.txt"))
    await commitTaskBranch(options)
    expect(git("show", "--format=", "--name-only", "HEAD")).toBe("src/ok.txt")
  })

  it("rejects out-of-scope files the agent already committed itself", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.writeFileSync(path.join(repo, "outside.txt"), "outside")
    git("add", ".")
    git("commit", "-m", "agent commit")
    const options = { ...base(), branch: "ai-office/TASK-1", message: "scope", allowedFiles: ["src/"], baseBranch: "main" }
    await expect(commitTaskBranch(options)).rejects.toThrow("outside.txt")
  })

  it("commits on ai-office/TASK-1 and returns the HEAD sha", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.writeFileSync(path.join(repo, "b.txt"), "b")
    const msg = 'feat: "quoted" $(not run)\n\nbody'
    const { sha } = await commitTaskBranch({ ...base(), branch: "ai-office/TASK-1", message: msg })
    expect(sha).toBe(git("rev-parse", "HEAD"))
    expect(git("log", "-1", "--format=%B")).toContain("$(not run)")
    // second call with nothing to commit returns the same HEAD
    expect((await commitTaskBranch({ ...base(), branch: "ai-office/TASK-1", message: "y" })).sha).toBe(sha)
  })
})

describe("push gate", () => {
  let remote: string
  const BR = "ai-office/TASK-1"
  const approvals: Array<{ action: string; digest: string }> = []
  let state = "COMPLETED"
  let activeRuns = 0
  const db = (branch = BR, protectedBranches = ["main"]) => {
    const row = { id: "t1", projectId: "p1", branch, state, worktreePath: repo, project: { protectedBranches } }
    return ({
      aiOfficeAgentRun: { count: async () => activeRuns },
      aiOfficeTask: {
        findUniqueOrThrow: async () => row,
        findUnique: async () => row,
      },
      aiOfficeApproval: {
        findFirst: async () => approvals[approvals.length - 1] ?? null,
        create: async ({ data }: { data: { action: string; digest: string } }) => {
          approvals.push(data)
          return data
        },
      },
      $transaction: async (fn: (tx: unknown) => unknown) => fn(db(branch, protectedBranches)),
    }) as never
  }

  beforeEach(() => {
    approvals.length = 0
    state = "COMPLETED"
    activeRuns = 0
    recordEvent.mockClear()
    remote = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-remote-"))
    execFileSync("git", ["init", "--bare", "-b", "main", remote], { stdio: "pipe" })
    git("checkout", "-b", BR)
    fs.writeFileSync(path.join(repo, "b.txt"), "b")
    git("add", ".")
    git("commit", "-m", "work")
    git("remote", "add", "origin", remote)
  })
  afterEach(() => fs.rmSync(remote, { recursive: true, force: true }))

  const remoteRefs = () => execFileSync("git", ["for-each-ref", "--format=%(refname)"], { cwd: remote }).toString().trim()

  it("pushes the approved sha to the same-named runtime branch only", async () => {
    const sha = git("rev-parse", "HEAD")
    await approvePushService({ taskId: "t1", sha, actorId: "u1", channel: "web" }, db())
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run: runHostCommand })).resolves.toEqual({ sha })
    expect(remoteRefs()).toBe("refs/heads/" + BR)
  })

  it("refuses without approval and after a revoke", async () => {
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run: runHostCommand })).rejects.toThrow(PushNotApprovedError)
    approvals.push({ action: "revoke", digest: git("rev-parse", "HEAD") })
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run: runHostCommand })).rejects.toThrow(PushNotApprovedError)
    expect(remoteRefs()).toBe("")
  })

  it("push of a sha different from the approved one is refused", async () => {
    await approvePushService({ taskId: "t1", sha: git("rev-parse", "HEAD"), actorId: "u1", channel: "web" }, db())
    fs.writeFileSync(path.join(repo, "c.txt"), "c")
    git("add", ".")
    git("commit", "-m", "more")
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run: runHostCommand })).rejects.toThrow(PushNotApprovedError)
    expect(remoteRefs()).toBe("")
  })

  it("push to main or any protected branch is always refused, even with approval", async () => {
    git("checkout", "main")
    const sha = git("rev-parse", "HEAD")
    approvals.push({ action: "approve", digest: sha })
    await expect(pushTaskBranch({ db: db("main"), taskId: "t1", remote: "origin", run: runHostCommand })).rejects.toThrow(ProtectedBranchError)
    await expect(
      pushTaskBranch({ db: db(BR, ["main", BR]), taskId: "t1", remote: "origin", run: runHostCommand })
    ).rejects.toThrow(ProtectedBranchError)
    expect(remoteRefs()).toBe("")
  })

  it("never passes --force and rejects option-like remotes", async () => {
    const calls: string[][] = []
    const run = (async (bin: string, args: string[], o: { cwd: string }) => {
      calls.push(args)
      return runHostCommand(bin as "git", args, o)
    }) as never
    await approvePushService({ taskId: "t1", sha: git("rev-parse", "HEAD"), actorId: "u1", channel: "web" }, db())
    await pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run })
    const push = calls.find((a) => a[0] === "push")!
    expect(push).toEqual(["push", "origin", `refs/heads/${BR}:refs/heads/${BR}`])
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "--force", run })).rejects.toThrow(/remote/)
    for (const bad of [remote, "https://x.test/r.git", "../r"]) {
      await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: bad, run })).rejects.toThrow(/remote/)
    }
  })

  it("records task.pushed with branch and sha after a verified push", async () => {
    const sha = git("rev-parse", "HEAD")
    await approvePushService({ taskId: "t1", sha, actorId: "u1", channel: "web" }, db())
    recordEvent.mockClear()
    await pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run: runHostCommand })
    expect(recordEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ type: "task.pushed", payload: { branch: BR, sha } }))
  })

  it("refuses to approve or push a task that is not COMPLETED or still has an active agent run", async () => {
    const sha = git("rev-parse", "HEAD")
    state = "RUNNING"
    await expect(approvePushService({ taskId: "t1", sha, actorId: "u1", channel: "web" }, db())).rejects.toThrow(/COMPLETED/)
    approvals.push({ action: "approve", digest: sha })
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run: runHostCommand })).rejects.toThrow(/COMPLETED/)
    state = "COMPLETED"
    activeRuns = 1
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run: runHostCommand })).rejects.toThrow(/active agent run/)
    expect(remoteRefs()).toBe("")
  })

  it("throws and writes no task.pushed when the remote ref differs from the approved sha", async () => {
    const sha = git("rev-parse", "HEAD")
    approvals.push({ action: "approve", digest: sha })
    const run = (async (bin: string, args: string[], o: { cwd: string }) =>
      args[0] === "ls-remote"
        ? { exitCode: 0, stdout: "f".repeat(40) + "	refs/heads/" + BR, stderr: "", durationMs: 1, timedOut: false }
        : runHostCommand(bin as "git", args, o)) as never
    await expect(pushTaskBranch({ db: db(), taskId: "t1", remote: "origin", run })).rejects.toThrow(/does not match/)
    expect(recordEvent).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ type: "task.pushed" }))
  })
})
