import { afterEach, beforeEach, describe, expect, it } from "vitest"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { emptyStageSummary, readStageSummary } from "./stage-summary"

describe("stage-summary", () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "stage-summary-test-"))
  })

  afterEach(async () => {
    await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {})
  })

  it("parses a full verification run with test-report.json and verification-output.md", async () => {
    const outDir = path.join(tempDir, "out")
    await fs.promises.mkdir(outDir, { recursive: true })

    await fs.promises.writeFile(
      path.join(tempDir, "verification-output.md"),
      [
        "# Scripted Verification Output",
        "",
        "## `npm run lint` (exit code: 0)",
        "```",
        "0 errors",
        "```",
        "",
        "## `npm run typecheck` (exit code: 0)",
        "_No error or failure output._",
        "",
        "## `npm run build` (exit code: 1, timedOut: true)",
        "```",
        "Build failed",
        "```",
      ].join("\n"),
      "utf-8"
    )

    await fs.promises.writeFile(
      path.join(outDir, "test-report.json"),
      JSON.stringify({
        task: "TASK-302",
        passed: 131,
        failed: 1,
        baseCommit: "abc123",
        worktreeState: "clean",
        commands: [
          { command: "npm run lint", exitCode: 0, output: "0 errors" },
          { command: "npm run test", exitCode: 1, output: "1 failed" },
        ],
        failures: [
          {
            type: "code",
            test: "tests/smoke.test.ts > renders HomePage",
            command: "npm run test",
            exitCode: 1,
            output: "AssertionError: expected undefined to be 'Home'\nsecond line detail",
            analysis: "Stale test",
          },
        ],
      }),
      "utf-8"
    )

    const summary = await readStageSummary(tempDir)
    expect(summary.tests).toEqual({ passed: 131, failed: 1 })
    // Deduplicates "npm run lint" and merges "npm run typecheck" + "npm run build"
    expect(summary.commands).toEqual([
      { command: "npm run lint", exitCode: 0 },
      { command: "npm run test", exitCode: 1 },
      { command: "npm run typecheck", exitCode: 0 },
      { command: "npm run build", exitCode: 1 },
    ])
    expect(summary.failures).toEqual([
      {
        name: "tests/smoke.test.ts > renders HomePage",
        message: "AssertionError: expected undefined to be 'Home'\nsecond line detail",
      },
    ])
    expect(summary.files).toEqual([])
    expect(summary.verdict).toBeNull()
    expect(summary.findings).toEqual([])
  })

  it("parses an implementation run with only out/changed-files.json (both status and action)", async () => {
    const outDir = path.join(tempDir, "out")
    await fs.promises.mkdir(outDir, { recursive: true })

    await fs.promises.writeFile(
      path.join(outDir, "changed-files.json"),
      JSON.stringify({
        task: "TASK-302",
        files: [
          { path: "src/a.ts", status: "added" },
          { path: "src/b.ts", action: "created" },
          { path: "src/c.ts", status: "modified" },
          { path: "src/d.ts", status: "deleted" },
        ],
      }),
      "utf-8"
    )

    const summary = await readStageSummary(tempDir)
    expect(summary.files).toEqual([
      { path: "src/a.ts", status: "added" },
      { path: "src/b.ts", status: "created" },
      { path: "src/c.ts", status: "modified" },
      { path: "src/d.ts", status: "deleted" },
    ])
    expect(summary.commands).toEqual([])
    expect(summary.tests).toEqual({ passed: null, failed: null })
    expect(summary.failures).toEqual([])
    expect(summary.verdict).toBeNull()
    expect(summary.findings).toEqual([])
  })

  it("parses out/final-review.md verdict and findings", async () => {
    const outDir = path.join(tempDir, "out")
    await fs.promises.mkdir(outDir, { recursive: true })

    await fs.promises.writeFile(
      path.join(outDir, "final-review.md"),
      [
        "# Final review — TASK-103",
        "",
        "Verdict: changes",
        "",
        "## Findings",
        "",
        "File: app/playwright.config.ts",
        "Problem: Base URL is not validated against localhost.",
        "Fix: Parse baseURL and throw if host is not loopback.",
        "Owner: developer",
        "",
        "File: app/package.json",
        "Problem: Caret version range used.",
        "Fix: Pin exact version.",
        "Owner: developer",
        "",
        "Not checked: e2e suite.",
      ].join("\n"),
      "utf-8"
    )

    const summary = await readStageSummary(tempDir)
    expect(summary.verdict).toBe("changes")
    expect(summary.findings).toEqual([
      {
        file: "app/playwright.config.ts",
        problem: "Base URL is not validated against localhost.",
        fix: "Parse baseURL and throw if host is not loopback.",
      },
      {
        file: "app/package.json",
        problem: "Caret version range used.",
        fix: "Pin exact version.",
      },
    ])
  })

  it("handles malformed JSON gracefully without throwing", async () => {
    const outDir = path.join(tempDir, "out")
    await fs.promises.mkdir(outDir, { recursive: true })

    await fs.promises.writeFile(path.join(outDir, "changed-files.json"), "{broken json", "utf-8")
    await fs.promises.writeFile(path.join(outDir, "test-report.json"), "not json at all", "utf-8")

    const summary = await readStageSummary(tempDir)
    expect(summary).toEqual(emptyStageSummary())
  })

  it("returns empty summary when files or run directory are missing", async () => {
    const missingDir = path.join(tempDir, "does-not-exist")
    expect(await readStageSummary(missingDir)).toEqual(emptyStageSummary())
    expect(await readStageSummary("")).toEqual(emptyStageSummary())
  })

  it("caps files at 200, failures at 50, findings at 50, messages at 500 chars, and redacts secrets", async () => {
    const outDir = path.join(tempDir, "out")
    await fs.promises.mkdir(outDir, { recursive: true })

    const files = Array.from({ length: 250 }, (_, i) => ({
      path: `src/file-${i}.ts`,
      status: "modified",
    }))
    await fs.promises.writeFile(
      path.join(outDir, "changed-files.json"),
      JSON.stringify({ files }),
      "utf-8"
    )

    const longMsg = "X".repeat(650) + " sk-ant-api03-1234567890abcdef12345678"
    const failures = Array.from({ length: 65 }, (_, i) => ({
      test: `test-${i}`,
      output: i === 0 ? "secret sk-ant-api03-1234567890abcdef12345678 " + "a".repeat(600) : longMsg,
    }))
    await fs.promises.writeFile(
      path.join(outDir, "test-report.json"),
      JSON.stringify({ passed: 10, failed: 65, failures }),
      "utf-8"
    )

    const findingsBlock = Array.from({ length: 60 }, (_, i) =>
      [
        `File: src/f-${i}.ts`,
        `Problem: ${"P".repeat(600)}`,
        `Fix: ${"F".repeat(600)}`,
        "Owner: developer",
      ].join("\n")
    ).join("\n\n")
    await fs.promises.writeFile(
      path.join(outDir, "final-review.md"),
      `Verdict: approved\n\n${findingsBlock}`,
      "utf-8"
    )

    const summary = await readStageSummary(tempDir)
    expect(summary.files).toHaveLength(200)
    expect(summary.failures).toHaveLength(50)
    expect(summary.failures[0].message).not.toContain("sk-ant-api03-1234567890abcdef12345678")
    expect(summary.failures[0].message).toContain("sk-***REDACTED***")
    expect(summary.failures[0].message.length).toBeLessThanOrEqual(500)
    expect(summary.verdict).toBe("approved")
    expect(summary.findings).toHaveLength(50)
    expect(summary.findings[0].problem.length).toBeLessThanOrEqual(500)
    expect(summary.findings[0].fix!.length).toBeLessThanOrEqual(500)
  })

  it("ignores symlinked files inside runDir instead of reading outside", async () => {
    const outDir = path.join(tempDir, "out")
    const outsideFile = path.join(os.tmpdir(), `outside-secret-${Date.now()}.json`)
    await fs.promises.mkdir(outDir, { recursive: true })
    await fs.promises.writeFile(
      outsideFile,
      JSON.stringify({ files: [{ path: "secret.ts", status: "added" }] }),
      "utf-8"
    )
    try {
      await fs.promises.symlink(outsideFile, path.join(outDir, "changed-files.json"))
      const summary = await readStageSummary(tempDir)
      expect(summary.files).toEqual([])
    } finally {
      await fs.promises.rm(outsideFile, { force: true }).catch(() => {})
    }
  })
})
