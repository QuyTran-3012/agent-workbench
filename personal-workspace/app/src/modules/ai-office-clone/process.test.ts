import { describe, it, expect, vi } from "vitest"
import { spawn as realSpawn, type spawn } from "node:child_process"
import {
  buildSanitizedEnvironment,
  runSecureProcess,
  SandboxUnverifiedError,
  runHostCommand,
  killOwnedProcessTree,
} from "./process"

describe("ai-office-clone process wrapper", () => {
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

  it("fails closed and throws SandboxUnverifiedError without spawning host process when sandbox is unverified", async () => {
    const spawnSpy = vi.fn()

    await expect(
      runSecureProcess({
        command: "node",
        args: ["-v"],
        spawnFn: spawnSpy as unknown as typeof spawn,
      })
    ).rejects.toThrow(SandboxUnverifiedError)

    // Critical invariant: host spawn must NEVER be invoked
    expect(spawnSpy).not.toHaveBeenCalled()
  })

  it("fails closed and rejects environment boolean variable as proof of isolation without spawning host process", async () => {
    const originalEnv = process.env.AI_OFFICE_CLONE_REAL_SANDBOX_VERIFIED
    process.env.AI_OFFICE_CLONE_REAL_SANDBOX_VERIFIED = "true"

    try {
      const spawnSpy = vi.fn()

      await expect(
        runSecureProcess({
          command: "cmd.exe",
          args: ["/c", "dir"],
          spawnFn: spawnSpy as unknown as typeof spawn,
        })
      ).rejects.toThrow(SandboxUnverifiedError)

      // An env variable boolean alone cannot establish sandbox proof
      expect(spawnSpy).not.toHaveBeenCalled()
    } finally {
      process.env.AI_OFFICE_CLONE_REAL_SANDBOX_VERIFIED = originalEnv
    }
  })

  it("fails closed when caller passes a spoofed executor with isIsolated: true, refusing to call executor or spawn", async () => {
    const spawnSpy = vi.fn()
    const fakeExecuteSpy = vi.fn()
    const spoofedExecutor = {
      kind: "container" as const,
      containerId: "spoofed-container-1",
      isIsolated: true,
      execute: fakeExecuteSpy,
    }

    await expect(
      runSecureProcess({
        command: "sh",
        args: ["-c", "whoami"],
        sandboxExecutor: spoofedExecutor,
        spawnFn: spawnSpy as unknown as typeof spawn,
      })
    ).rejects.toThrow(SandboxUnverifiedError)

    // Critical invariants:
    // 1. Caller-supplied isIsolated: true must NOT be trusted as proof of sandbox
    expect(fakeExecuteSpy).not.toHaveBeenCalled()
    // 2. Host spawn must NEVER be called
    expect(spawnSpy).not.toHaveBeenCalled()
  })

  it("fails closed unconditionally because real container sandbox is not integrated in T6", async () => {
    const spawnSpy = vi.fn()
    const fakeExecute = vi.fn().mockImplementation(() => {
      throw new Error("Should never execute")
    })

    const customExecutor = {
      isIsolated: true,
      execute: fakeExecute,
    }

    await expect(
      runSecureProcess({
        command: "cmd.exe",
        args: ["/c", "echo", "unsafe"],
        sandboxExecutor: customExecutor,
        spawnFn: spawnSpy as unknown as typeof spawn,
      })
    ).rejects.toThrow(SandboxUnverifiedError)

    expect(fakeExecute).not.toHaveBeenCalled()
    expect(spawnSpy).not.toHaveBeenCalled()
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
      aiOfficeCloneAgentRun: {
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
      aiOfficeCloneAgentRun: {
        findUnique: vi.fn().mockResolvedValue({ status: "succeeded", pid: 4242 }),
      },
    }
    expect(await killOwnedProcessTree(db, "run-2")).toBe("not_running")
    expect(killSpy).not.toHaveBeenCalled()
    killSpy.mockRestore()
  })

  it("returns not_running when the run has no pid", async () => {
    const db = { aiOfficeCloneAgentRun: { findUnique: vi.fn().mockResolvedValue({ status: "running", pid: null }) } }
    expect(await killOwnedProcessTree(db, "r")).toBe("not_running")
  })

  it("returns killed when the pid is already gone", async () => {
    const db = { aiOfficeCloneAgentRun: { findUnique: vi.fn().mockResolvedValue({ status: "running", pid: 2147483000 }) } }
    expect(await killOwnedProcessTree(db, "r")).toBe("killed")
  })

  it("returns not_owned for an unknown run", async () => {
    const db = { aiOfficeCloneAgentRun: { findUnique: vi.fn().mockResolvedValue(null) } }
    expect(await killOwnedProcessTree(db, "nope")).toBe("not_owned")
  })
})
