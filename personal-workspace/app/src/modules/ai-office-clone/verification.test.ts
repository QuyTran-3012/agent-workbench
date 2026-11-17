import { describe, it, expect, vi } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { MAX_FIX_CYCLES, fixCyclesUsed, readTestReport, verificationPassed } from "./verification"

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
    expect(await fixCyclesUsed({ aiOfficeCloneAgentRun: { count } } as never, "tr")).toBe(2)
    count.mockResolvedValue(0)
    expect(await fixCyclesUsed({ aiOfficeCloneAgentRun: { count } } as never, "tr")).toBe(0)
    expect(MAX_FIX_CYCLES).toBe(3)
  })
})
