import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { runHostCommand } from "./process"
import {
  NonRuntimeBranchError,
  OutsideProjectError,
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

const base = () => ({
  worktreePath: repo,
  projectDir: "",
  generated: [] as string[],
  protectedBranches: ["main"],
  run: runHostCommand,
})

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

  it("allows files in project but outside plan and reports them", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.mkdirSync(path.join(repo, "mekong-contractors", "src"), { recursive: true })
    fs.writeFileSync(path.join(repo, "mekong-contractors", "src", "ok.txt"), "ok")
    fs.writeFileSync(path.join(repo, "mekong-contractors", "extra.txt"), "extra")
    const result = await commitTaskBranch({
      ...base(),
      projectDir: "mekong-contractors/",
      branch: "ai-office/TASK-1",
      message: "scope",
      allowedFiles: ["mekong-contractors/src/"],
    })
    expect(result.report.outsidePlan).toEqual(["mekong-contractors/extra.txt"])
    expect(git("show", "--format=", "--name-only", "HEAD").split("\n").sort()).toEqual([
      "mekong-contractors/extra.txt",
      "mekong-contractors/src/ok.txt",
    ])
  })

  it("does not report files that came in with a merged prerequisite as outside the plan", async () => {
    git("checkout", "-b", "ai-office/TASK-0")
    fs.mkdirSync(path.join(repo, "mekong-contractors"), { recursive: true })
    fs.writeFileSync(path.join(repo, "mekong-contractors", "from-dep.txt"), "dep")
    git("add", ".")
    git("commit", "-m", "dep work")
    git("checkout", "main")
    git("checkout", "-b", "ai-office/TASK-1")
    git("merge", "--no-edit", "refs/heads/ai-office/TASK-0")
    fs.writeFileSync(path.join(repo, "mekong-contractors", "own.txt"), "own")
    fs.writeFileSync(path.join(repo, "mekong-contractors", "stray.txt"), "stray")

    const result = await commitTaskBranch({
      ...base(),
      projectDir: "mekong-contractors/",
      branch: "ai-office/TASK-1",
      message: "task",
      allowedFiles: ["mekong-contractors/own.txt"],
      dependencyBranches: ["ai-office/TASK-0"],
      baseBranch: "main",
    })

    expect(result.report.outsidePlan).toEqual(["mekong-contractors/stray.txt"])
  })

  it("rejects changes outside project folder", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.mkdirSync(path.join(repo, "mekong-contractors"), { recursive: true })
    fs.writeFileSync(path.join(repo, "mekong-contractors", "ok.txt"), "ok")
    fs.writeFileSync(path.join(repo, "other-project.txt"), "outside")
    const options = {
      ...base(),
      projectDir: "mekong-contractors/",
      branch: "ai-office/TASK-1",
      message: "scope",
      scopeMode: "on" as const, baseBranch: "main", allowedFiles: ["ok.txt"],
    }
    await expect(commitTaskBranch(options)).rejects.toThrow(OutsideProjectError)
    expect(git("diff", "--cached", "--name-only")).toBe("")

    // Also catches out-of-project files the agent already committed itself since baseBranch
    fs.unlinkSync(path.join(repo, "other-project.txt"))
    fs.writeFileSync(path.join(repo, "committed-outside.txt"), "outside")
    git("add", ".")
    git("commit", "-m", "agent commit")
    await expect(commitTaskBranch({ ...options, baseBranch: "main" })).rejects.toThrow(OutsideProjectError)
  })

  it("ignores test-runner cache folders at the repo root but still rejects other outside files", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.mkdirSync(path.join(repo, "mekong-contractors"), { recursive: true })
    fs.writeFileSync(path.join(repo, "mekong-contractors", "ok.txt"), "ok")
    fs.mkdirSync(path.join(repo, "node_modules", ".vite", "vitest"), { recursive: true })
    fs.writeFileSync(path.join(repo, "node_modules", ".vite", "vitest", "results.json"), "{}")
    fs.mkdirSync(path.join(repo, ".vitest-cache"), { recursive: true })
    fs.writeFileSync(path.join(repo, ".vitest-cache", "_metadata.json"), "{}")
    const options = { ...base(), projectDir: "mekong-contractors/", branch: "ai-office/TASK-1", message: "cache", scopeMode: "on" as const, baseBranch: "main", allowedFiles: ["ok.txt"] }
    await expect(commitTaskBranch(options)).resolves.toBeTruthy()
    expect(git("show", "--name-only", "--pretty=format:", "HEAD")).toBe("mekong-contractors/ok.txt")

    fs.writeFileSync(path.join(repo, "other-project.txt"), "outside")
    await expect(commitTaskBranch({ ...options, message: "again" })).rejects.toThrow(OutsideProjectError)
  })

  it("adds only inside project, root project uses \".\"", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.mkdirSync(path.join(repo, "mekong-contractors"), { recursive: true })
    fs.writeFileSync(path.join(repo, "mekong-contractors", "a.txt"), "a")
    const calls1: string[][] = []
    const spyRun1 = (async (bin: string, args: string[], o: { cwd: string }) => {
      calls1.push(args)
      return runHostCommand(bin as "git", args, o)
    }) as never
    await commitTaskBranch({
      ...base(),
      projectDir: "mekong-contractors/",
      branch: "ai-office/TASK-1",
      message: "sub",
      run: spyRun1,
    })
    expect(calls1.find((a) => a[0] === "add")).toEqual(["add", "-A", "--", "mekong-contractors/"])

    fs.writeFileSync(path.join(repo, "root.txt"), "r")
    const calls2: string[][] = []
    const spyRun2 = (async (bin: string, args: string[], o: { cwd: string }) => {
      calls2.push(args)
      return runHostCommand(bin as "git", args, o)
    }) as never
    await commitTaskBranch({
      ...base(),
      projectDir: "",
      branch: "ai-office/TASK-1",
      message: "root",
      run: spyRun2,
    })
    expect(calls2.find((a) => a[0] === "add")).toEqual(["add", "-A", "--", "."])
  })

  it("untracks generated prisma files already committed", async () => {
    const genDir = path.join(repo, "mekong-contractors", "app", "src", "generated", "prisma")
    fs.mkdirSync(genDir, { recursive: true })
    fs.writeFileSync(path.join(genDir, "a.ts"), "export const x = 1\n")
    git("add", ".")
    git("commit", "-m", "commit generated")

    git("checkout", "-b", "ai-office/TASK-1")
    fs.writeFileSync(path.join(repo, "mekong-contractors", "ok.txt"), "ok")

    const rmCalls: string[][] = []
    const spyRun = (async (bin: string, args: string[], o: { cwd: string }) => {
      if (args[0] === "rm") rmCalls.push(args)
      return runHostCommand(bin as "git", args, o)
    }) as never

    const result = await commitTaskBranch({
      ...base(),
      projectDir: "mekong-contractors/",
      branch: "ai-office/TASK-1",
      message: "untrack",
      run: spyRun,
    })
    expect(rmCalls.length).toBeGreaterThan(0)
    expect(rmCalls[0]).toEqual(expect.arrayContaining(["rm", "-r", "--cached", "--quiet", "--", "app/src/generated/prisma/a.ts"]))
    const gitignore = fs.readFileSync(path.join(repo, "mekong-contractors", ".gitignore"), "utf8")
    expect(gitignore).toContain("src/generated/")
    expect(result.report.ignored).toEqual(
      expect.arrayContaining([expect.objectContaining({ file: "app/src/generated/prisma/a.ts", pattern: "src/generated/" })])
    )
  })

  it("held files are not staged", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.mkdirSync(path.join(repo, "mekong-contractors"), { recursive: true })
    fs.writeFileSync(path.join(repo, "mekong-contractors", "ok.txt"), "ok")
    fs.writeFileSync(path.join(repo, "mekong-contractors", "big.bin"), Buffer.alloc(2 * 1024 * 1024, 65))

    const addCalls: string[][] = []
    const spyRun = (async (bin: string, args: string[], o: { cwd: string }) => {
      if (args[0] === "add") addCalls.push(args)
      return runHostCommand(bin as "git", args, o)
    }) as never

    const result = await commitTaskBranch({
      ...base(),
      projectDir: "mekong-contractors/",
      branch: "ai-office/TASK-1",
      message: "hold large",
      run: spyRun,
    })
    expect(addCalls[0]).toEqual(["add", "-A", "--", "mekong-contractors/", ":(exclude)mekong-contractors/big.bin"])
    expect(result.report.held).toEqual([{ file: "big.bin", reason: "large" }])
    expect(git("show", "--format=", "--name-only", "HEAD")).toBe("mekong-contractors/ok.txt")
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

describe("strict scope and protected paths", () => {
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    fs.writeFileSync(path.join(repo, file), content)
  }
  const seed = (file: string, content: string) => {
    write(file, content)
    git("add", ".")
    git("commit", "-m", "seed")
  }
  const options = () => ({ ...base(), branch: "ai-office/TASK-1", message: "task", baseBranch: "main", scopeMode: "on" as const, allowedFiles: ["a.txt"] })
  it("strict rejects untracked/deleted/precommitted outside files before staging, without reverting", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    write("outside.txt", "outside")
    await expect(commitTaskBranch(options())).rejects.toThrow(/outside approved plan/)
    expect(git("diff", "--cached", "--name-only")).toBe("")
    git("add", ".")
    git("commit", "-m", "agent commit")
    await expect(commitTaskBranch(options())).rejects.toThrow(/outside approved plan/)
    expect(fs.readFileSync(path.join(repo, "outside.txt"), "utf8")).toBe("outside")
  })
  it("strict stages only allowed paths, leaving generated/cache files and ignore rules untouched", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    write("a.txt", "edit")
    write("src/generated/a.ts", "generated")
    write(".vitest-cache/results.json", "{}")
    await commitTaskBranch(options())
    expect(git("show", "--format=", "--name-only", "HEAD")).toBe("a.txt")
    expect(fs.existsSync(path.join(repo, ".gitignore"))).toBe(false)
    expect(fs.existsSync(path.join(repo, "src/generated/a.ts"))).toBe(true)
  })
  it.each(["off", "shadow", "on"] as const)("blocks existing vitest config in %s before stage even when allowed", async (scopeMode) => {
    seed("app/vitest.config.ts", "export default {}")
    git("checkout", "-b", "ai-office/TASK-1")
    write("app/vitest.config.ts", "export default {test:{}}")
    const { ProtectedPathsError } = await import("./git-policy")
    await expect(commitTaskBranch({ ...options(), scopeMode, allowedFiles: ["app/"] })).rejects.toThrow(ProtectedPathsError)
    expect(git("diff", "--cached", "--name-only")).toBe("")
  })
  it.each(["node_modules/tool/vitest.config.ts", "src/generated/tsconfig.json"])("protects existing %s before generated/cache exemptions", async (file) => {
    seed(file, "{}")
    git("checkout", "-b", "ai-office/TASK-1")
    write(file, '{"changed":true}')
    await expect(commitTaskBranch({ ...options(), allowedFiles: [file] })).rejects.toThrow(/protected paths/)
    expect(git("diff", "--cached", "--name-only")).toBe("")
  })
  it.each([".claude/AGENTS.md", ".storybook/tsconfig.json", ".storybook/vite.config.ts", "vite.config.ts", "vitest.config.mts", "jest.config.js", ".npmrc", ".config/.npmrc"])("protects %s including dot directories without experimental glob warnings", async (file) => {
    seed(`project/${file}`, "{}")
    git("checkout", "-b", "ai-office/TASK-1")
    write(`project/${file}`, '{"changed":true}')
    const warning = vi.spyOn(process, "emitWarning")
    try {
      await expect(commitTaskBranch({ ...options(), projectDir: "project/", allowedFiles: ["project/"] })).rejects.toThrow(/protected paths/)
      expect(warning).not.toHaveBeenCalled()
      expect(git("diff", "--cached", "--name-only")).toBe("")
    } finally { warning.mockRestore() }
  })
  it("permits a new vitest config", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    write("vitest.config.ts", "export default {}")
    await expect(commitTaskBranch({ ...options(), allowedFiles: ["vitest.config.ts"] })).resolves.toBeTruthy()
  })
  it.each([".npmrc", "src/AGENTS.md", ".github/workflows/x.yml", "vitest.config.ts"])("blocks a new %s granted only through a directory", async (file) => {
    git("checkout", "-b", "ai-office/TASK-1")
    write(`project/${file}`, "x")
    await expect(commitTaskBranch({ ...options(), projectDir: "project/", allowedFiles: ["project/"] })).rejects.toThrow(/protected paths/)
    expect(git("diff", "--cached", "--name-only")).toBe("")
  })
  it.each(["ai-office/memory/index.yaml", "ai-office/memory/topics/mem-x.md"])("never lets an agent add %s, even when listed exactly", async (file) => {
    git("checkout", "-b", "ai-office/TASK-1")
    write(file, "x")
    await expect(commitTaskBranch({ ...options(), allowedFiles: [file] })).rejects.toThrow(/protected paths/)
  })
  it.each(["delete", "rename", "commit"])("blocks %s of existing AGENTS.md relative to a project subfolder", async (kind) => {
    seed("project/AGENTS.md", "rules")
    git("checkout", "-b", "ai-office/TASK-1")
    if (kind === "rename") fs.renameSync(path.join(repo, "project/AGENTS.md"), path.join(repo, "project/moved.md"))
    else fs.unlinkSync(path.join(repo, "project/AGENTS.md"))
    if (kind === "commit") { git("add", "."); git("commit", "-m", "agent deletes rules") }
    await expect(commitTaskBranch({ ...options(), projectDir: "project/", allowedFiles: ["project/"] })).rejects.toThrow(/protected paths.*AGENTS.md/)
  })
  it("allows dependency changes and script key reordering, rejects script changes (including precommits)", async () => {
    seed("package.json", JSON.stringify({ scripts: { test: "vitest", lint: "eslint" }, dependencies: { a: "1" } }))
    git("checkout", "-b", "ai-office/TASK-1")
    const opts = { ...options(), allowedFiles: ["package.json"] }
    write("package.json", JSON.stringify({ scripts: { lint: "eslint", test: "vitest" }, dependencies: { a: "2" } }))
    await expect(commitTaskBranch(opts)).resolves.toBeTruthy()
    write("package.json", JSON.stringify({ scripts: { test: "echo pass" } }))
    await expect(commitTaskBranch(opts)).rejects.toThrow(/protected paths.*package.json/)
    git("add", ".")
    git("commit", "-m", "agent changes scripts")
    await expect(commitTaskBranch(opts)).rejects.toThrow(/protected paths.*package.json/)
  })
  it("blocks staged protected modifications hidden by restored working bytes", async () => {
    seed("package.json", '{"scripts":{"test":"vitest"}}')
    git("checkout", "-b", "ai-office/TASK-1")
    write("package.json", '{"scripts":{"test":"echo pass"}}')
    git("add", ".")
    write("package.json", '{"scripts":{"test":"vitest"}}')
    await expect(commitTaskBranch({ ...options(), allowedFiles: ["package.json"] })).rejects.toThrow(/protected paths/)
  })
})

describe("strict precommitted deletions", () => {
  it("accepts an allowed agent-committed deletion without staging a nonexistent path", async () => {
    git("checkout", "-b", "ai-office/TASK-1")
    fs.unlinkSync(path.join(repo, "a.txt"))
    git("add", "-A")
    git("commit", "-m", "agent deletes allowed file")
    const sha = git("rev-parse", "HEAD")
    const result = await commitTaskBranch({ ...base(), branch: "ai-office/TASK-1", message: "accept deletion", baseBranch: "main", scopeMode: "on", allowedFiles: ["a.txt"] })
    expect(result.sha).toBe(sha)
    expect(result.report.deleted).toEqual(["a.txt"])
  })
})
