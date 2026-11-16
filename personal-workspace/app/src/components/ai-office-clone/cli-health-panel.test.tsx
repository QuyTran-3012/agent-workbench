import { describe, it, expect, vi } from "vitest"
import { renderToString } from "react-dom/server"
import {
  CliHealthPanel,
  isNewCheckResult,
  pollCliCheckResult,
} from "./cli-health-panel"
import type { CliName, CliHealthCheckResult } from "@/modules/ai-office-clone/cli-health"

describe("CliHealthPanel Component", () => {
  it("renders correctly with empty initial checks", () => {
    const initialChecks: Record<CliName, CliHealthCheckResult | null> = {
      claude: null,
      agy: null,
      codex: null,
    }

    const html = renderToString(
      <CliHealthPanel initialChecks={initialChecks} locale="vi" />
    )

    expect(html).toContain("Cấu hình CLI")
    expect(html).toContain("Claude Code")
    expect(html).toContain("Antigravity CLI (agy)")
    expect(html).toContain("OpenAI Codex")
    expect(html).toContain("Chưa kiểm tra")
    expect(html).toContain("Kiểm tra tất cả nhanh")
  })

  it("renders status badges, versions, and paths when checks exist", () => {
    const initialChecks: Record<CliName, CliHealthCheckResult | null> = {
      claude: {
        cli: "claude",
        kind: "quick",
        binaryPath: "C:\\Users\\test\\npm\\claude.cmd",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 42,
        error: null,
        checkedAt: "2026-11-16T12:00:00.000Z",
      },
      agy: {
        cli: "agy",
        kind: "quick",
        binaryPath: "C:\\Users\\test\\.gemini\\bin\\agy.exe",
        version: "1.6.0",
        expectedVersion: "1.5.9",
        authOk: true,
        status: "warn",
        durationMs: 38,
        error: "Version mismatch",
        checkedAt: "2026-11-16T12:00:00.000Z",
      },
      codex: {
        cli: "codex",
        kind: "quick",
        binaryPath: null,
        version: null,
        expectedVersion: "0.167.0",
        authOk: false,
        status: "fail",
        durationMs: 15,
        error: "Binary missing",
        checkedAt: "2026-11-16T12:00:00.000Z",
      },
    }

    const html = renderToString(
      <CliHealthPanel initialChecks={initialChecks} locale="vi" />
    )

    expect(html).toContain("Hoạt động")
    expect(html).toContain("Cảnh báo")
    expect(html).toContain("Thất bại")
    expect(html).toContain("2.1.319")
    expect(html).toContain("1.6.0")
    expect(html).toContain("Version mismatch")
    expect(html).toContain("Binary missing")
  })

  describe("isNewCheckResult helper", () => {
    const preEnqueueTimeMs = new Date("2026-11-16T12:00:00.000Z").getTime()
    const baselineCheckedAt = "2026-11-16T10:00:00.000Z"

    it("rejects candidate when null, undefined, or missing checkedAt", () => {
      expect(isNewCheckResult(null, "quick", preEnqueueTimeMs)).toBe(false)
      expect(isNewCheckResult(undefined, "quick", preEnqueueTimeMs)).toBe(false)
      expect(
        isNewCheckResult(
          {
            cli: "claude",
            kind: "quick",
            binaryPath: null,
            version: null,
            expectedVersion: "2.1.319",
            authOk: null,
            status: "fail",
            durationMs: 0,
            error: null,
            checkedAt: "",
          },
          "quick",
          preEnqueueTimeMs
        )
      ).toBe(false)
    })

    it("rejects candidate when check kind does not match expected kind (regression)", () => {
      const quickCheckResult: CliHealthCheckResult = {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 50,
        error: null,
        checkedAt: "2026-11-16T12:00:05.000Z",
      }

      // If expecting a smoke check, a quick check result must be rejected
      expect(isNewCheckResult(quickCheckResult, "smoke", preEnqueueTimeMs, baselineCheckedAt)).toBe(false)

      const smokeCheckResult: CliHealthCheckResult = {
        ...quickCheckResult,
        kind: "smoke",
      }

      // If expecting a quick check, a smoke check result must be rejected
      expect(isNewCheckResult(smokeCheckResult, "quick", preEnqueueTimeMs, baselineCheckedAt)).toBe(false)
    })

    it("rejects old candidate record when checkedAt is <= baselineCheckedAt", () => {
      const oldCheck: CliHealthCheckResult = {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 50,
        error: null,
        checkedAt: "2026-11-16T10:00:00.000Z",
      }

      expect(isNewCheckResult(oldCheck, "quick", preEnqueueTimeMs, baselineCheckedAt)).toBe(false)
      expect(
        isNewCheckResult(
          { ...oldCheck, checkedAt: "2026-11-16T09:59:59.000Z" },
          "quick",
          preEnqueueTimeMs,
          baselineCheckedAt
        )
      ).toBe(false)
    })

    it("strictly rejects candidate recorded before preEnqueueTimeMs, including right before enqueue (regression)", () => {
      // 1 millisecond before enqueue
      const checkJustBefore: CliHealthCheckResult = {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 50,
        error: null,
        checkedAt: new Date(preEnqueueTimeMs - 1).toISOString(),
      }
      expect(isNewCheckResult(checkJustBefore, "quick", preEnqueueTimeMs, null)).toBe(false)

      // 500 milliseconds before enqueue (previously would pass with 2000ms grace window)
      const check500msBefore: CliHealthCheckResult = {
        ...checkJustBefore,
        checkedAt: new Date(preEnqueueTimeMs - 500).toISOString(),
      }
      expect(isNewCheckResult(check500msBefore, "quick", preEnqueueTimeMs, null)).toBe(false)

      // 1999 milliseconds before enqueue
      const check1999msBefore: CliHealthCheckResult = {
        ...checkJustBefore,
        checkedAt: new Date(preEnqueueTimeMs - 1999).toISOString(),
      }
      expect(isNewCheckResult(check1999msBefore, "quick", preEnqueueTimeMs, null)).toBe(false)
    })

    it("accepts candidate when kind matches, checkedAt is strictly newer than baseline and at/after enqueue", () => {
      const newCheck: CliHealthCheckResult = {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 50,
        error: null,
        checkedAt: "2026-11-16T12:00:05.000Z",
      }

      expect(isNewCheckResult(newCheck, "quick", preEnqueueTimeMs, baselineCheckedAt)).toBe(true)

      // Exactly at preEnqueueTimeMs
      expect(
        isNewCheckResult(
          { ...newCheck, checkedAt: new Date(preEnqueueTimeMs).toISOString() },
          "quick",
          preEnqueueTimeMs,
          null
        )
      ).toBe(true)
    })
  })

  describe("pollCliCheckResult polling loop", () => {
    const preEnqueueTimeMs = new Date("2026-11-16T12:00:00.000Z").getTime()
    const baselineCheckedAt = "2026-11-16T10:00:00.000Z"

    const oldRecord: CliHealthCheckResult = {
      cli: "claude",
      kind: "quick",
      binaryPath: "/path/to/claude",
      version: "2.1.319",
      expectedVersion: "2.1.319",
      authOk: true,
      status: "ok",
      durationMs: 40,
      error: null,
      checkedAt: "2026-11-16T10:00:00.000Z",
    }

    const newRecord: CliHealthCheckResult = {
      cli: "claude",
      kind: "quick",
      binaryPath: "/path/to/claude",
      version: "2.1.319",
      expectedVersion: "2.1.319",
      authOk: true,
      status: "ok",
      durationMs: 45,
      error: null,
      checkedAt: "2026-11-16T12:00:05.000Z",
    }

    it("ignores old DB record on initial polls and waits until new record arrives", async () => {
      let callCount = 0
      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++
        // First 3 polls return old record from DB
        if (callCount <= 3) {
          return {
            ok: true,
            json: async () => ({ ok: true, data: oldRecord }),
          }
        }
        // 4th poll returns new record
        return {
          ok: true,
          json: async () => ({ ok: true, data: newRecord }),
        }
      })

      const outcome = await pollCliCheckResult({
        cli: "claude",
        kind: "quick",
        preEnqueueTimeMs,
        baselineCheckedAt,
        maxAttempts: 10,
        pollIntervalMs: 1, // fast unit test
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(outcome.ok).toBe(true)
      expect(outcome.data?.checkedAt).toBe("2026-11-16T12:00:05.000Z")
      expect(callCount).toBe(4)
    })

    it("ignores candidate with mismatched check kind and waits for correct kind (regression)", async () => {
      let callCount = 0
      const interveningQuickRecord: CliHealthCheckResult = {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 50,
        error: null,
        checkedAt: "2026-11-16T12:00:02.000Z",
      }

      const expectedSmokeRecord: CliHealthCheckResult = {
        cli: "claude",
        kind: "smoke",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 8000,
        error: null,
        checkedAt: "2026-11-16T12:00:08.000Z",
      }

      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++
        // First 2 polls return an intervening quick check completed after enqueue
        if (callCount <= 2) {
          return {
            ok: true,
            json: async () => ({ ok: true, data: interveningQuickRecord }),
          }
        }
        // 3rd poll returns the expected smoke check
        return {
          ok: true,
          json: async () => ({ ok: true, data: expectedSmokeRecord }),
        }
      })

      const outcome = await pollCliCheckResult({
        cli: "claude",
        kind: "smoke",
        preEnqueueTimeMs,
        baselineCheckedAt,
        maxAttempts: 10,
        pollIntervalMs: 1,
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(outcome.ok).toBe(true)
      expect(outcome.data?.kind).toBe("smoke")
      expect(outcome.data?.checkedAt).toBe("2026-11-16T12:00:08.000Z")
      expect(callCount).toBe(3)
    })

    it("ignores candidate right before enqueue time even with no baseline (regression)", async () => {
      let callCount = 0
      const recordJustBeforeEnqueue: CliHealthCheckResult = {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 40,
        error: null,
        checkedAt: new Date(preEnqueueTimeMs - 50).toISOString(), // 50ms before enqueue
      }

      const newRecordAfterEnqueue: CliHealthCheckResult = {
        cli: "claude",
        kind: "quick",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 45,
        error: null,
        checkedAt: new Date(preEnqueueTimeMs + 500).toISOString(),
      }

      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++
        if (callCount <= 2) {
          return {
            ok: true,
            json: async () => ({ ok: true, data: recordJustBeforeEnqueue }),
          }
        }
        return {
          ok: true,
          json: async () => ({ ok: true, data: newRecordAfterEnqueue }),
        }
      })

      const outcome = await pollCliCheckResult({
        cli: "claude",
        kind: "quick",
        preEnqueueTimeMs,
        baselineCheckedAt: null, // baseline absent
        maxAttempts: 10,
        pollIntervalMs: 1,
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(outcome.ok).toBe(true)
      expect(outcome.data?.checkedAt).toBe(newRecordAfterEnqueue.checkedAt)
      expect(callCount).toBe(3)
    })

    it("continues polling past 10 seconds and succeeds when job completes after 10 iterations", async () => {
      let callCount = 0
      const lateRecord: CliHealthCheckResult = {
        cli: "claude",
        kind: "smoke",
        binaryPath: "/path/to/claude",
        version: "2.1.319",
        expectedVersion: "2.1.319",
        authOk: true,
        status: "ok",
        durationMs: 14000,
        error: null,
        checkedAt: "2026-11-16T12:00:15.000Z",
      }

      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++
        // Iterations 1 to 12 return old record (worker still processing smoke test)
        if (callCount <= 12) {
          return {
            ok: true,
            json: async () => ({ ok: true, data: oldRecord }),
          }
        }
        // At iteration 13 (> 10 iterations / simulated 10+ seconds), worker completes smoke test
        return {
          ok: true,
          json: async () => ({ ok: true, data: lateRecord }),
        }
      })

      const outcome = await pollCliCheckResult({
        cli: "claude",
        kind: "smoke",
        preEnqueueTimeMs,
        baselineCheckedAt,
        maxAttempts: 20, // smoke test allows up to 60 attempts
        pollIntervalMs: 1,
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(outcome.ok).toBe(true)
      expect(outcome.data?.durationMs).toBe(14000)
      expect(callCount).toBe(13)
      expect(callCount).toBeGreaterThan(10) // Explicitly verified completion after 10 seconds/iterations
    })

    it("reports timeout when polling exceeds maxAttempts without new record", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true, data: oldRecord }),
      })

      const outcome = await pollCliCheckResult({
        cli: "claude",
        kind: "quick",
        preEnqueueTimeMs,
        baselineCheckedAt,
        maxAttempts: 5,
        pollIntervalMs: 1,
        fetchFn: mockFetch as unknown as typeof fetch,
      })

      expect(outcome.ok).toBe(false)
      expect(outcome.timeout).toBe(true)
      expect(outcome.error).toBe("TIMED_OUT")
    })
  })
})
