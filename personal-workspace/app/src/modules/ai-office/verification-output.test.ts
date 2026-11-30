import { describe, expect, it } from "vitest"
import { formatVerificationOutput, trimCheckOutput } from "./verification-output"

describe("trimCheckOutput", () => {
  it("keeps failed test names, error lines, stack frames, and vitest tail summary while dropping passing noise", () => {
    const raw = [
      "\x1B[32m✓\x1B[39m src/ok.test.ts (12 tests) 5ms",
      "stdout | src/debug.ts: noisy info log",
      " FAIL  src/bad.test.ts > math > adds numbers",
      "   × adds numbers 2ms",
      "AssertionError: expected 3 to be 4",
      "    at Object.<anonymous> (src/bad.test.ts:10:15)",
      " Test Files  1 failed | 1 passed (2)",
      "      Tests  1 failed | 12 passed (13)",
      "   Duration  0.42s",
    ].join("\n")

    const trimmed = trimCheckOutput(raw, { exitCode: 1 })
    expect(trimmed).not.toContain("src/ok.test.ts")
    expect(trimmed).not.toContain("noisy info log")
    expect(trimmed).toContain("FAIL  src/bad.test.ts > math > adds numbers")
    expect(trimmed).toContain("× adds numbers 2ms")
    expect(trimmed).toContain("AssertionError: expected 3 to be 4")
    expect(trimmed).toContain("at Object.<anonymous> (src/bad.test.ts:10:15)")
    expect(trimmed).toContain("Test Files  1 failed | 1 passed (2)")
    expect(trimmed).toContain("Tests  1 failed | 12 passed (13)")
  })

  it("preserves integration skip reasons even when the script exits zero", () => {
    expect(trimCheckOutput("DATABASE_URL_TEST not set, skipping integration tests", { exitCode: 0 })).toContain("DATABASE_URL_TEST")
  })

  it("drops arbitrary pending/skipped/todo logs while retaining Vitest skip summaries", () => {
    const output = trimCheckOutput("pending 2 lint warnings\nskipped 1 optional rule\ntodo 4 tasks\nTests  3 passed | 2 skipped (5)")
    expect(output).toBe("Tests  3 passed | 2 skipped (5)")
  })

  it("keeps tsc errors and tail summary", () => {
    const raw = [
      "src/a.ts(12,3): error TS2322: Type 'string' is not assignable to type 'number'.",
      "Found 1 error in src/a.ts:12",
    ].join("\n")

    const trimmed = trimCheckOutput(raw, { exitCode: 2 })
    expect(trimmed).toContain("error TS2322")
    expect(trimmed).toContain("Found 1 error in src/a.ts:12")
  })

  it("caps lines per script while preserving vitest/tsc tail summary", () => {
    const errorLines = Array.from({ length: 250 }, (_, i) => `Error: failure ${i}`)
    const raw = [...errorLines, "Test Files  1 failed (1)", "Tests  250 failed (250)"].join("\n")
    const trimmed = trimCheckOutput(raw, { exitCode: 1, maxLines: 200 })
    const lines = trimmed.split("\n")
    expect(lines).toHaveLength(200)
    expect(trimmed).toContain("omitted")
    expect(trimmed).toContain("Test Files  1 failed (1)")
    expect(trimmed).toContain("Tests  250 failed (250)")
  })

  it("falls back to tail lines when exitCode is non-zero and no markers match", () => {
    const raw = "step 1\nsomething unexpected happened\nfatal boom"
    expect(trimCheckOutput(raw, { exitCode: 1 })).toContain("fatal boom")
    expect(trimCheckOutput("all good", { exitCode: 0 })).toBe("")
  })
})

describe("formatVerificationOutput", () => {
  it("formats per-script exit codes and caps total markdown output to 16 KB", () => {
    const huge = Array.from({ length: 400 }, (_, i) => `Error: very long diagnostic message ${i} ${"x".repeat(80)}`).join("\n")
    const md = formatVerificationOutput([
      { script: "lint", exitCode: 0, stdout: "", stderr: "" },
      { script: "test", exitCode: 1, stdout: huge, stderr: "Tests  1 failed (1)" },
    ])
    expect(md).toContain("## `npm run lint` (exit code: 0)")
    expect(md).toContain("## `npm run test` (exit code: 1)")
    expect(Buffer.byteLength(md, "utf8")).toBeLessThanOrEqual(16 * 1024)
    expect(md).toContain("[truncated to 16 KB]")
  })
})
