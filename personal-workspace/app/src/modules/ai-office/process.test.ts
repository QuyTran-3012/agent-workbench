import { EventEmitter } from "node:events"
import { describe, it, expect, vi } from "vitest"
import { spawn as realSpawn, execFile } from "node:child_process"
import { CAPABILITIES, actionDigest, buildPermissionSnapshot, type PermissionGuard, type PermissionState, type PlatformAction } from "./execution-permissions"

vi.mock("node:child_process", async (original) => {
  const actual = await original<typeof import("node:child_process")>()
  return { ...actual, spawn: vi.fn(actual.spawn), execFile: vi.fn(actual.execFile) }
})
import fs from "node:fs"
import os from "node:os"
import {
  buildSanitizedEnvironment,
  runSecureProcess,
  withStageProcessPermission,
  runHostCommand,
  runNodeScript,
  killOwnedProcessTree,
} from "./process"

describe("ai-office process wrapper", () => {
  it("sanitizes environment variables, strips secrets, and rejects arbitrary custom vars", () => {
    const originalEnv = { ...process.env }
    process.env.DATABASE_URL = "postgres://user:password@localhost:5432/mydb"
    process.env.OPENAI_API_KEY = "sk-test1234567890abcdef"
    process.env.AUTH_SECRET = "super-secret-auth-key"
    process.env.MY_SECRET_TOKEN = "token123"

    try {
      const sanitized = buildSanitizedEnvironment({
        DATABASE_URL: "postgres://injected@localhost/db",
        CUSTOM_API_KEY: "secret-key",
        EVIL_ARBITRARY_VAR: "malicious_payload",
        NODE_ENV: "production",
      })

      // Sensitive host variables must be stripped
      expect(sanitized.DATABASE_URL).toBeUndefined()
      expect(sanitized.OPENAI_API_KEY).toBeUndefined()
      expect(sanitized.AUTH_SECRET).toBeUndefined()
      expect(sanitized.MY_SECRET_TOKEN).toBeUndefined()

      // Sensitive customEnv variables must be rejected
      expect(sanitized.CUSTOM_API_KEY).toBeUndefined()

      // Arbitrary non-allowlisted variables must be rejected
      expect((sanitized as Record<string, string | undefined>).EVIL_ARBITRARY_VAR).toBeUndefined()

      // Allowed safe variables must be preserved/updated
      expect(sanitized.NODE_ENV).toBe("production")
      expect(sanitized.PATH).toBeDefined()
    } finally {
      process.env = originalEnv
    }
  })

  it("passes BROWSER_QA_BASE_URL and BROWSER_QA_PORT, while stripping names containing SECRET", () => {
    const originalEnv = { ...process.env }
    process.env.BROWSER_QA_BASE_URL = "http://localhost:3000"
    process.env.BROWSER_QA_PORT = "3000"
    process.env.BROWSER_QA_PORT_SECRET = "leak-1"

    try {
      const sanitized = buildSanitizedEnvironment({
        BROWSER_QA_BASE_URL: "http://localhost:4000",
        BROWSER_QA_PORT: "4000",
        BROWSER_QA_SECRET_TOKEN: "leak-2",
      })

      expect(sanitized.BROWSER_QA_BASE_URL).toBe("http://localhost:4000")
      expect(sanitized.BROWSER_QA_PORT).toBe("4000")
      expect(sanitized.BROWSER_QA_PORT_SECRET).toBeUndefined()
      expect(sanitized.BROWSER_QA_SECRET_TOKEN).toBeUndefined()
    } finally {
      process.env = originalEnv
    }
  })

  it("requires an explicit cwd", async () => {
    await expect(runSecureProcess({ command: "node", args: ["-v"] })).rejects.toThrow(/cwd/)
  })

  it("runs in the given cwd with a sanitized env and pipes stdin", async () => {
    process.env.MY_SECRET_TOKEN = "leak-me"
    try {
      const r = await runSecureProcess({
        command: process.execPath,
        args: [
          "-e",
          "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.stringify({cwd:process.cwd(),t:process.env.MY_SECRET_TOKEN??null,d})))",
        ],
        cwd: os.tmpdir(),
        stdin: "hello",
      })
      expect(r.exitCode).toBe(0)
      const out = JSON.parse(r.stdout)
      expect(fs.realpathSync(out.cwd)).toBe(fs.realpathSync(os.tmpdir()))
      expect(out.t).toBeNull()
      expect(out.d).toBe("hello")
    } finally {
      delete process.env.MY_SECRET_TOKEN
    }
  })

  it("kills the process and reports timedOut", async () => {
    const r = await runSecureProcess({
      command: process.execPath,
      args: ["-e", "setTimeout(()=>{},30000)"],
      cwd: os.tmpdir(),
      timeoutMs: 300,
    })
    expect(r.timedOut).toBe(true)
  })
})

describe("runHostCommand", () => {
  it("refuses binaries outside the allowlist", async () => {
    await expect(runHostCommand("node" as never, [], { cwd: process.cwd() })).rejects.toThrow()
  })

  it("runs git with an absolute path and no shell", async () => {
    const r = await runHostCommand("git", ["--version"], { cwd: process.cwd() })
    expect(r.exitCode).toBe(0)
    expect(r.stdout).toContain("git version")
  })

  it("passes input to child stdin", async () => {
    const r = await runHostCommand("git", ["hash-object", "--stdin"], {
      cwd: process.cwd(),
      input: "hello",
    })
    expect(r.exitCode).toBe(0)
    expect(r.stdout.trim()).toBe("b6fc4c620b67d95f953a5c1c1230aaab5db5a1b0")
  })
})

describe("killOwnedProcessTree", () => {
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }

  it("kills parent and grandchild", async () => {
    const script =
      "const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});" +
      "console.log(c.pid);setInterval(()=>{},1000)"
    const parent = realSpawn(process.execPath, ["-e", script], {
      stdio: ["ignore", "pipe", "ignore"],
      detached: process.platform !== "win32",
    })
    const grandchildPid = await new Promise<number>((resolve) =>
      parent.stdout!.once("data", (d) => resolve(Number(String(d).trim())))
    )
    const db = {
      aiOfficeAgentRun: {
        findUnique: vi.fn().mockResolvedValue({ status: "running", pid: parent.pid }),
      },
    }
    try {
      expect(await killOwnedProcessTree(db, "run-1")).toBe("killed")
      const deadline = Date.now() + 5000
      while ((alive(parent.pid!) || alive(grandchildPid)) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100))
      }
      expect(alive(parent.pid!)).toBe(false)
      expect(alive(grandchildPid)).toBe(false)
    } finally {
      for (const p of [parent.pid!, grandchildPid]) {
        try {
          process.kill(p, "SIGKILL")
        } catch {
          // already dead
        }
      }
    }
  })

  it("refuses to kill a pid whose agent run is not running", async () => {
    const killSpy = vi.spyOn(process, "kill")
    const db = {
      aiOfficeAgentRun: {
        findUnique: vi.fn().mockResolvedValue({ status: "succeeded", pid: 4242 }),
      },
    }
    expect(await killOwnedProcessTree(db, "run-2")).toBe("not_running")
    expect(killSpy).not.toHaveBeenCalled()
    killSpy.mockRestore()
  })

  it("returns not_running when the run has no pid", async () => {
    const db = { aiOfficeAgentRun: { findUnique: vi.fn().mockResolvedValue({ status: "running", pid: null }) } }
    expect(await killOwnedProcessTree(db, "r")).toBe("not_running")
  })

  it("returns killed when the pid is already gone", async () => {
    const db = { aiOfficeAgentRun: { findUnique: vi.fn().mockResolvedValue({ status: "running", pid: 2147483000 }) } }
    expect(await killOwnedProcessTree(db, "r")).toBe("killed")
  })

  it("returns not_owned for an unknown run", async () => {
    const db = { aiOfficeAgentRun: { findUnique: vi.fn().mockResolvedValue(null) } }
    expect(await killOwnedProcessTree(db, "nope")).toBe("not_owned")
  })
})

describe("platform authorization before spawn", () => {
  function guarded(command = process.execPath, args: string[] = ["--version"]) {
    const state: PermissionState = { policy: { schemaVersion: 1, projectId: "p", taskId: "t", actorId: "human", project: [...CAPABILITIES], task: [...CAPABILITIES] }, grants: [], revoked: [] }
    const snapshot = buildPermissionSnapshot({ identity: { projectId: "p", taskId: "t", actorId: "human", stage: "setup", role: "platform" }, requested: [...CAPABILITIES], system: CAPABILITIES, project: CAPABILITIES, role: CAPABILITIES, task: CAPABILITIES, state })
    const action: PlatformAction = { capability: "start", action: "platform.start", target: "/worktree", command, args, cwd: "/worktree" }
    state.grants.push({ schemaVersion: 1, ...snapshot.identity, grantId: "g", capability: action.capability, action: action.action, target: action.target, actionDigest: actionDigest(snapshot, action), expiresAt: "2099-01-01T00:00:00Z" })
    const guard: PermissionGuard = { snapshot, action, readCurrent: vi.fn(async () => state) }
    return { state, guard }
  }
  it.each(["missing", "expired", "revoked", "changed-argv", "changed-cwd", "changed-target"])("does not spawn a %s action", async (kind) => {
    const { state, guard } = guarded()
    if (kind === "missing") state.grants = []
    if (kind === "expired") state.grants[0].expiresAt = "2000-01-01T00:00:00Z"
    if (kind === "revoked") state.revoked.push("g")
    if (kind === "changed-target") guard.action = { ...guard.action, target: "/production" }
    const spawnFn = vi.fn()
    await expect(runSecureProcess({ command: process.execPath, args: kind === "changed-argv" ? ["-e", "evil()"] : ["--version"], cwd: kind === "changed-cwd" ? "/other" : "/worktree", spawnFn, permissionGuard: guard })).rejects.toThrow(/Permission denied/)
    expect(spawnFn).not.toHaveBeenCalled()
  })
  it("blocks host git/docker before binary discovery and blocks node scripts before spawn", async () => {
    vi.mocked(execFile).mockClear()
    vi.mocked(realSpawn).mockClear()
    const { state, guard } = guarded()
    state.grants = []
    for (const binary of ["git", "docker"] as const) {
      await expect(runHostCommand(binary, ["--version"], { cwd: "/worktree", permissionGuard: guard })).rejects.toThrow(/Permission denied/)
    }
    await expect(runNodeScript("npm-cli.js", ["run", "test"], { cwd: "/worktree", permissionGuard: guard })).rejects.toThrow(/Permission denied/)
    expect(execFile).not.toHaveBeenCalled()
    expect(realSpawn).not.toHaveBeenCalled()
  })
  it("rechecks revocation rather than trusting a previously authorized effective array", async () => {
    const { state, guard } = guarded()
    state.revoked.push("g")
    const spawnFn = vi.fn()
    await expect(runSecureProcess({ command: process.execPath, args: ["--version"], cwd: "/worktree", spawnFn, permissionGuard: guard })).rejects.toThrow(/current grant/)
    expect(guard.readCurrent).toHaveBeenCalledOnce()
    expect(spawnFn).not.toHaveBeenCalled()
  })
})

describe("stage permission propagation through unchanged adapters", () => {
  it.each(["active", "revoked", "changed-binary", "changed-argv", "changed-cwd"])("rechecks %s at the actual agent spawn", async (kind) => {
    const state: PermissionState = { policy: { schemaVersion: 1, projectId: "p", taskId: "t", actorId: "human", project: [...CAPABILITIES], task: [...CAPABILITIES] }, grants: [], revoked: [] }
    const snapshot = buildPermissionSnapshot({ identity: { projectId: "p", taskId: "t", actorId: "human", stage: "implementation", role: "developer" }, requested: ["start"], system: CAPABILITIES, project: CAPABILITIES, role: CAPABILITIES, task: CAPABILITIES, state })
    const action: PlatformAction = { capability: "start", action: "stage.start", target: "/worktree", command: "node", args: ["--version"], cwd: "/worktree" }
    state.grants.push({ schemaVersion: 1, ...snapshot.identity, grantId: "g", capability: action.capability, action: action.action, target: action.target, actionDigest: actionDigest(snapshot, action), expiresAt: "2099-01-01T00:00:00Z" })
    const readCurrent = vi.fn(async () => state)
    const spawnFn = vi.fn(() => {
      const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), stdin: { on: vi.fn(), end: vi.fn() } })
      queueMicrotask(() => { child.stdout.emit("data", "mock stdout"); child.emit("close", 0) })
      return child as never
    })
    const result = withStageProcessPermission({ snapshot, action, readCurrent }, "node", async () => {
      await Promise.resolve() // the adapter resolves its binary and reads the prompt here
      if (kind === "revoked") state.revoked.push("g")
      return runSecureProcess({ command: kind === "changed-binary" ? "/bin/docker" : process.execPath,
        args: kind === "changed-argv" ? ["-e", "evil()"] : ["--version"], cwd: kind === "changed-cwd" ? "/other" : "/worktree", spawnFn })
    })
    if (kind === "active") {
      await expect(result).resolves.toMatchObject({ exitCode: 0, stdout: "mock stdout" })
      expect(spawnFn).toHaveBeenCalledExactlyOnceWith(process.execPath, ["--version"], expect.objectContaining({ shell: false, cwd: "/worktree" }))
    } else {
      await expect(result).rejects.toThrow(/Permission denied/)
      expect(spawnFn).not.toHaveBeenCalled()
    }
    if (kind === "revoked") expect(readCurrent).toHaveBeenCalledOnce()
  })
})
