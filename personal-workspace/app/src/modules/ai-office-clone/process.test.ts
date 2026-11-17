import { describe, it, expect, vi } from "vitest"
import type { spawn } from "node:child_process"
import {
  buildSanitizedEnvironment,
  runSecureProcess,
  SandboxUnverifiedError,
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
