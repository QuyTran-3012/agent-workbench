import { describe, it, expect, vi } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { MAX_FIX_CYCLES, fixCyclesUsed, readTestReport, verificationPassed, readBrowserReport, browserQaPassed } from "./verification"

describe("verification", () => {
  it("passes only when exit 0, no failures and at least one test", () => {
    expect(verificationPassed({ passed: 3, failed: 0 }, { exitCode: 0 })).toBe(true)
    expect(verificationPassed({ passed: 3, failed: 1 }, { exitCode: 0 })).toBe(false)
    expect(verificationPassed({ passed: 0, failed: 0 }, { exitCode: 0 })).toBe(false)
    expect(verificationPassed({ passed: 3, failed: 0 }, { exitCode: 1 })).toBe(false)
  })
  it("reads test-report.json and rejects malformed", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "vr-"))
    fs.writeFileSync(path.join(d, "test-report.json"), JSON.stringify({ passed: 2, failed: 1 }))
    expect(await readTestReport(d)).toEqual({ passed: 2, failed: 1 })
    fs.writeFileSync(path.join(d, "test-report.json"), "{}")
    await expect(readTestReport(d)).rejects.toThrow()
    fs.rmSync(d, { recursive: true, force: true })
  })
  it("readTestReport rejects an oversize report", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "vr-"))
    const f = path.join(d, "test-report.json")
    fs.closeSync(fs.openSync(f, "w"))
    fs.truncateSync(f, 10 * 1024 * 1024 + 1)
    await expect(readTestReport(d)).rejects.toThrow(/exceeds/)
    fs.rmSync(d, { recursive: true, force: true })
  })
  it("fixCyclesUsed is real implementation runs (excluding paused/cancelled) minus one", async () => {
    const count = vi.fn().mockResolvedValue(3)
    expect(await fixCyclesUsed({ aiOfficeAgentRun: { count } } as never, "tr")).toBe(2)
    count.mockResolvedValue(0)
    expect(await fixCyclesUsed({ aiOfficeAgentRun: { count } } as never, "tr")).toBe(0)
    expect(MAX_FIX_CYCLES).toBe(3)
  })

  describe("browser-qa verification", () => {
    it("browserQaPassed passes only when exit 0, no failures and passed > 0 or skipped with reason", () => {
      // pass
      expect(browserQaPassed({ passed: 3, failed: 0 }, { exitCode: 0 })).toBe(true)
      // failed > 0
      expect(browserQaPassed({ passed: 3, failed: 1 }, { exitCode: 0 })).toBe(false)
      // exit code != 0
      expect(browserQaPassed({ passed: 3, failed: 0 }, { exitCode: 1 })).toBe(false)
      // passed = 0 without skipped
      expect(browserQaPassed({ passed: 0, failed: 0 }, { exitCode: 0 })).toBe(false)
      expect(browserQaPassed({ passed: 0, failed: 0, skipped: false }, { exitCode: 0 })).toBe(false)

      // skipped with reason
      expect(browserQaPassed({ passed: 0, failed: 0, skipped: true, reason: "No dev server running" }, { exitCode: 0 })).toBe(true)
      expect(browserQaPassed({ passed: 0, failed: 0, skipped: true, reason: "   trimmed reason   " }, { exitCode: 0 })).toBe(true)

      // skipped without reason
      expect(browserQaPassed({ passed: 0, failed: 0, skipped: true }, { exitCode: 0 })).toBe(false)
      expect(browserQaPassed({ passed: 0, failed: 0, skipped: true, reason: "" }, { exitCode: 0 })).toBe(false)
      expect(browserQaPassed({ passed: 0, failed: 0, skipped: true, reason: "   " }, { exitCode: 0 })).toBe(false)

      // skipped with failures or non-zero exit code
      expect(browserQaPassed({ passed: 0, failed: 2, skipped: true, reason: "failed tests" }, { exitCode: 0 })).toBe(false)
      expect(browserQaPassed({ passed: 0, failed: 0, skipped: true, reason: "crash" }, { exitCode: 1 })).toBe(false)
    })

    it("readBrowserReport reads valid, missing file, and malformed JSON", async () => {
      const d = fs.mkdtempSync(path.join(os.tmpdir(), "bvr-"))
      // missing file
      await expect(readBrowserReport(d)).rejects.toThrow()

      // valid
      fs.writeFileSync(path.join(d, "browser-report.json"), JSON.stringify({ passed: 2, failed: 0 }))
      expect(await readBrowserReport(d)).toEqual({ passed: 2, failed: 0 })

      // valid with skipped and reason
      fs.writeFileSync(
        path.join(d, "browser-report.json"),
        JSON.stringify({ passed: 0, failed: 0, skipped: true, reason: "skipped reason" })
      )
      expect(await readBrowserReport(d)).toEqual({ passed: 0, failed: 0, skipped: true, reason: "skipped reason" })

      // malformed JSON
      fs.writeFileSync(path.join(d, "browser-report.json"), "invalid json {")
      await expect(readBrowserReport(d)).rejects.toThrow()

      // invalid schema
      fs.writeFileSync(path.join(d, "browser-report.json"), JSON.stringify({ passed: -1, failed: 0 }))
      await expect(readBrowserReport(d)).rejects.toThrow()

      fs.rmSync(d, { recursive: true, force: true })
    })
  })
})
