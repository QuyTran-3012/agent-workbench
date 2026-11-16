import { describe, it, expect, vi } from "vitest"
import {
  runCliHealthCheck,
  runAllCliHealthChecks,
  pruneCliCheckHistory,
  isCliReadyForExecution,
  assertCliReady,
  CliNotReadyError,
  MAX_CLI_CHECKS_RETENTION,
} from "./cli-health"
import type { ProcessExecutor } from "./adapters/claude"
import type { PrismaClient } from "@/generated/prisma/client"

describe("CLI Health Module", () => {
  const successfulExecutor: ProcessExecutor = async (_cmd, args) => {
    if (args.includes("--version")) {
      return { exitCode: 0, stdout: "2.1.319", stderr: "" }
    }
    if (args.includes("auth") || args.includes("models") || args.includes("login")) {
      return { exitCode: 0, stdout: JSON.stringify({ loggedIn: true }) || "Logged in", stderr: "" }
    }
    return { exitCode: 0, stdout: "ok", stderr: "" }
  }

  it("evaluates readiness with fail-closed policy", () => {
    // Missing binary -> not ready
    expect(
      isCliReadyForExecution({
        binaryPath: null,
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
      })
    ).toBe(false)

    // Unauthenticated -> not ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: false,
        status: "ok",
      })
    ).toBe(false)

    // Status fail -> not ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "fail",
      })
    ).toBe(false)

    // Auth null (unverified) -> not ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: null,
        status: "ok",
      })
    ).toBe(false)

    // Status warn (e.g. warning during probe) -> fail closed, NOT ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "warn",
      })
    ).toBe(false)

    // Version mismatch -> fail closed, NOT ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.2.0",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
      })
    ).toBe(false)

    // Version missing -> fail closed, NOT ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: null,
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
      })
    ).toBe(false)

    // Expected version missing -> fail closed, NOT ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: null,
        authOk: true,
        status: "ok",
      })
    ).toBe(false)

    // Expected version empty or blank -> fail closed, NOT ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: "",
        authOk: true,
        status: "ok",
      })
    ).toBe(false)
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: "   ",
        authOk: true,
        status: "ok",
      })
    ).toBe(false)

    // All conditions strictly met -> ready
    expect(
      isCliReadyForExecution({
        binaryPath: "C:\\bin\\cli.exe",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
      })
    ).toBe(true)
  })

  it("assertCliReady throws CliNotReadyError with specific reason when not ready", () => {
    // Missing check
    expect(() => assertCliReady("claude", null)).toThrow(CliNotReadyError)

    // Missing binary
    expect(() =>
      assertCliReady("claude", {
        cli: "claude",
        kind: "quick",
        binaryPath: null,
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "fail",
        durationMs: 10,
        error: "Missing binary",
        checkedAt: new Date().toISOString(),
      })
    ).toThrow(CliNotReadyError)

    // Unauthenticated
    expect(() =>
      assertCliReady("codex", {
        cli: "codex",
        kind: "quick",
        binaryPath: "/path/to/codex",
        version: "0.167.0",
        expectedVersion: "0.167.0",
        authOk: false,
        status: "fail",
        durationMs: 10,
        error: "Not logged in",
        checkedAt: new Date().toISOString(),
      })
    ).toThrow(CliNotReadyError)

    // Version mismatch
    expect(() =>
      assertCliReady("claude", {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.2.0",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "warn",
        durationMs: 10,
        error: "Version mismatch",
        checkedAt: new Date().toISOString(),
      })
    ).toThrow(/version mismatch/i)

    // Status is warn (not strictly ok)
    expect(() =>
      assertCliReady("agy", {
        cli: "agy",
        kind: "quick",
        binaryPath: "/path/to/agy.exe",
        version: "1.5.9",
        expectedVersion: "1.5.9",
        authOk: true,
        status: "warn",
        durationMs: 10,
        error: "Warning",
        checkedAt: new Date().toISOString(),
      })
    ).toThrow(CliNotReadyError)

    // Expected version missing or blank
    expect(() =>
      assertCliReady("claude", {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: null,
        authOk: true,
        status: "ok",
        durationMs: 10,
        error: null,
        checkedAt: new Date().toISOString(),
      })
    ).toThrow(/expected version is missing or blank/i)

    expect(() =>
      assertCliReady("claude", {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "",
        authOk: true,
        status: "ok",
        durationMs: 10,
        error: null,
        checkedAt: new Date().toISOString(),
      })
    ).toThrow(/expected version is missing or blank/i)

    expect(() =>
      assertCliReady("claude", {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "   ",
        authOk: true,
        status: "ok",
        durationMs: 10,
        error: null,
        checkedAt: new Date().toISOString(),
      })
    ).toThrow(/expected version is missing or blank/i)

    // Ready strictly matches all conditions and does not throw
    expect(() =>
      assertCliReady("agy", {
        cli: "agy",
        kind: "quick",
        binaryPath: "/path/to/agy.exe",
        version: "1.5.9",
        expectedVersion: "1.5.9",
        authOk: true,
        status: "ok",
        durationMs: 10,
        error: null,
        checkedAt: new Date().toISOString(),
      })
    ).not.toThrow()
  })

  it("runs quick health check without persisting when skipPersist is set", async () => {
    const result = await runCliHealthCheck("claude", "quick", {
      skipPersist: true,
      customBinaryPath: process.execPath,
      executor: successfulExecutor,
    })

    expect(result.cli).toBe("claude")
    expect(result.kind).toBe("quick")
    expect(result.status).toBe("ok")
  })

  it("runs all CLI health checks across all 3 supported CLIs", async () => {
    const results = await runAllCliHealthChecks("quick", {
      skipPersist: true,
      customBinaryPath: process.execPath,
      executor: successfulExecutor,
    })

    expect(results).toHaveProperty("claude")
    expect(results).toHaveProperty("agy")
    expect(results).toHaveProperty("codex")
    expect(results.claude.cli).toBe("claude")
    expect(results.agy.cli).toBe("agy")
    expect(results.codex.cli).toBe("codex")
  })

  it("prunes check history to keep at most 50 items", async () => {
    const fakeRecords = Array.from({ length: 60 }, (_, i) => ({ id: `rec-${i}` }))

    const mockDb = {
      aiOfficeCloneCliCheck: {
        findMany: vi.fn().mockResolvedValue(fakeRecords.slice(0, MAX_CLI_CHECKS_RETENTION)),
        deleteMany: vi.fn().mockResolvedValue({ count: 10 }),
      },
    } as unknown as PrismaClient

    const count = await pruneCliCheckHistory(mockDb, "claude", MAX_CLI_CHECKS_RETENTION)

    expect(mockDb.aiOfficeCloneCliCheck.findMany).toHaveBeenCalledWith({
      where: { cli: "claude" },
      orderBy: { checkedAt: "desc" },
      take: MAX_CLI_CHECKS_RETENTION,
      select: { id: true },
    })

    expect(mockDb.aiOfficeCloneCliCheck.deleteMany).toHaveBeenCalled()
    expect(count).toBe(10)
  })
})
