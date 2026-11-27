import { afterEach, beforeEach, describe, expect, it } from "vitest"
import * as fs from "node:fs/promises"
import * as os from "node:os"
import * as path from "node:path"
import {
  RUN_LOG_MAX_BYTES,
  tailAndRedactLog,
  writeStageRunLogs,
} from "./run-log-writer"

describe("run-log-writer", () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "run-log-writer-test-"))
  })

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {})
  })

  describe("tailAndRedactLog", () => {
    it("truncates logs larger than 256 KB to the last 256 KB", () => {
      const size = 320 * 1024
      const head = "HEAD-SHOULD-BE-DROPPED-"
      const tail = "-TAIL-MUST-BE-KEPT"
      const filler = "x".repeat(size - head.length - tail.length)
      const input = head + filler + tail

      const result = tailAndRedactLog(input)
      expect(Buffer.byteLength(result, "utf8")).toBe(RUN_LOG_MAX_BYTES)
      expect(result.endsWith(tail)).toBe(true)
      expect(result.includes("HEAD-SHOULD-BE-DROPPED")).toBe(false)
    })

    it("redacts API keys, tokens, and Bearer authorization headers", () => {
      const raw = [
        "Authorization: Bearer super-secret-jwt-token.12345",
        "ANTHROPIC_API_KEY=sk-ant-api03-abcdef1234567890abcdef",
        "api_key: my-secret-api-key-999",
        "token=my-secret-token-value",
        "google_key=AIzaSyDummyKey1234567890123456789012345",
      ].join("\n")

      const result = tailAndRedactLog(raw)
      expect(result).not.toContain("super-secret-jwt-token.12345")
      expect(result).not.toContain("sk-ant-api03-abcdef1234567890abcdef")
      expect(result).not.toContain("my-secret-api-key-999")
      expect(result).not.toContain("my-secret-token-value")
      expect(result).not.toContain("AIzaSyDummyKey1234567890123456789012345")
      expect(result).toContain("Bearer ***REDACTED***")
      expect(result).toContain("ANTHROPIC_API_KEY=***REDACTED***")
    })
  })

  describe("writeStageRunLogs", () => {
    it("writes redacted last-256KB stdout.log and stderr.log next to prompt.md", async () => {
      const runDir = path.join(tempDir, "task-1", "run-1")
      const outputDir = path.join(runDir, "out")
      await fs.mkdir(outputDir, { recursive: true })

      const bigStdout =
        "OLD-PREFIX-" + "a".repeat(300 * 1024) + "\nBearer secret-abc-123\nDONE"
      await fs.writeFile(path.join(outputDir, "stdout.log"), bigStdout, "utf8")
      await fs.writeFile(
        path.join(outputDir, "stderr.log"),
        "Err token=secret-xyz-789",
        "utf8"
      )

      await writeStageRunLogs({ runDir, outputDir })

      const writtenOut = await fs.readFile(path.join(runDir, "stdout.log"), "utf8")
      const writtenErr = await fs.readFile(path.join(runDir, "stderr.log"), "utf8")

      expect(Buffer.byteLength(writtenOut, "utf8")).toBeLessThanOrEqual(
        RUN_LOG_MAX_BYTES
      )
      expect(writtenOut.endsWith("DONE")).toBe(true)
      expect(writtenOut.includes("OLD-PREFIX")).toBe(false)
      expect(writtenOut).not.toContain("secret-abc-123")
      expect(writtenOut).toContain("Bearer ***REDACTED***")

      expect(writtenErr).not.toContain("secret-xyz-789")
      expect(writtenErr).toContain("***REDACTED***")
    })

    it("falls back to stdoutFallback and stderrFallback when outputDir logs are absent", async () => {
      const runDir = path.join(tempDir, "task-1", "run-2")
      const outputDir = path.join(runDir, "out")
      await fs.mkdir(outputDir, { recursive: true })

      await writeStageRunLogs({
        runDir,
        outputDir,
        stdoutFallback: "tail output",
        stderrFallback: "Process timed out with token=abc123",
      })

      const writtenOut = await fs.readFile(path.join(runDir, "stdout.log"), "utf8")
      const writtenErr = await fs.readFile(path.join(runDir, "stderr.log"), "utf8")
      expect(writtenOut).toBe("tail output")
      expect(writtenErr).toBe("Process timed out with token=***REDACTED***")
    })
  })
})
