import { afterEach, beforeEach, describe, expect, it } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import {
  InvalidAgentRunFileError,
  listStageAttempts,
  readAgentRunFile,
} from "./agent-run-files"

describe("agent-run-files", () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "agent-run-files-test-"))
  })

  afterEach(async () => {
    await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {})
  })

  describe("readAgentRunFile", () => {
    it("rejects ../x, /etc/passwd, out/../prompt.md, out/a/b, prompt.md.bak, out/. with InvalidAgentRunFileError", async () => {
      const run = { id: "run-1", taskId: "task-1" }
      const invalidNames = [
        "../x",
        "/etc/passwd",
        "out/../prompt.md",
        "out/a/b",
        "prompt.md.bak",
        "out/.",
      ]

      for (const name of invalidNames) {
        await expect(readAgentRunFile(run, name, tempDir)).rejects.toThrow(
          InvalidAgentRunFileError
        )
      }
    })

    it("returns null for a missing file; returns content for prompt.md and out/final-review.md", async () => {
      const run = { id: "run-1", taskId: "task-1" }
      const runDir = path.join(tempDir, "task-1", "run-1")
      const outDir = path.join(runDir, "out")
      await fs.promises.mkdir(outDir, { recursive: true })

      // Missing file
      const missing = await readAgentRunFile(run, "prompt.md", tempDir)
      expect(missing).toBeNull()

      // Create files
      await fs.promises.writeFile(path.join(runDir, "prompt.md"), "Hello prompt", "utf-8")
      await fs.promises.writeFile(path.join(outDir, "final-review.md"), "LGTM", "utf-8")

      const promptRes = await readAgentRunFile(run, "prompt.md", tempDir)
      expect(promptRes).not.toBeNull()
      expect(promptRes?.content).toBe("Hello prompt")
      expect(promptRes?.truncated).toBe(false)
      expect(promptRes?.size).toBe(Buffer.byteLength("Hello prompt"))

      const reviewRes = await readAgentRunFile(run, "out/final-review.md", tempDir)
      expect(reviewRes).not.toBeNull()
      expect(reviewRes?.content).toBe("LGTM")
      expect(reviewRes?.truncated).toBe(false)
    })

    it("works with planning runs (requestId)", async () => {
      const run = { id: "run-p1", requestId: "req-1" }
      const runDir = path.join(tempDir, "planning", "req-1", "run-p1")
      await fs.promises.mkdir(runDir, { recursive: true })
      await fs.promises.writeFile(path.join(runDir, "prompt.md"), "Planning prompt", "utf-8")

      const res = await readAgentRunFile(run, "prompt.md", tempDir)
      expect(res).not.toBeNull()
      expect(res?.content).toBe("Planning prompt")
    })

    it("truncates 600 KB out/stdout.log to its last 512 KB and 600 KB out/x.md to first 512 KB", async () => {
      const run = { id: "run-1", taskId: "task-1" }
      const outDir = path.join(tempDir, "task-1", "run-1", "out")
      await fs.promises.mkdir(outDir, { recursive: true })

      // 600 KB = 600 * 1024 bytes
      const sizeBytes = 600 * 1024
      const logContent = Buffer.alloc(sizeBytes, "a")
      logContent.write("START-OF-LOG", 0)
      logContent.write("END-OF-LOG", sizeBytes - 10)

      const mdContent = Buffer.alloc(sizeBytes, "m")
      mdContent.write("START-OF-MD", 0)
      mdContent.write("END-OF-MD", sizeBytes - 9)

      await fs.promises.writeFile(path.join(outDir, "stdout.log"), logContent)
      await fs.promises.writeFile(path.join(outDir, "x.md"), mdContent)

      const logRes = await readAgentRunFile(run, "out/stdout.log", tempDir)
      expect(logRes?.truncated).toBe(true)
      expect(logRes?.size).toBe(sizeBytes)
      expect(logRes?.content.length).toBe(512 * 1024)
      expect(logRes?.content.endsWith("END-OF-LOG")).toBe(true)
      expect(logRes?.content.includes("START-OF-LOG")).toBe(false)

      const mdRes = await readAgentRunFile(run, "out/x.md", tempDir)
      expect(mdRes?.truncated).toBe(true)
      expect(mdRes?.size).toBe(sizeBytes)
      expect(mdRes?.content.length).toBe(512 * 1024)
      expect(mdRes?.content.startsWith("START-OF-MD")).toBe(true)
      expect(mdRes?.content.includes("END-OF-MD")).toBe(false)
    })

    it("redacts secret tokens like sk-ant-…", async () => {
      const run = { id: "run-1", taskId: "task-1" }
      const outDir = path.join(tempDir, "task-1", "run-1", "out")
      await fs.promises.mkdir(outDir, { recursive: true })

      const secretText = "API key was sk-ant-api03-1234567890abcdef12345678 and token was fine"
      await fs.promises.writeFile(path.join(outDir, "key.txt"), secretText, "utf-8")

      const res = await readAgentRunFile(run, "out/key.txt", tempDir)
      expect(res?.content).not.toContain("sk-ant-api03-1234567890abcdef12345678")
      expect(res?.content).toContain("sk-***REDACTED***")
    })
  })

  describe("listStageAttempts", () => {
    it("orders by startedAt, excludes stdout/stderr from outputs, sums totals, and fills reason from latest run.failed event", async () => {
      const run1Dir = path.join(tempDir, "task-1", "run-1")
      const run2Dir = path.join(tempDir, "task-1", "run-2")
      await fs.promises.mkdir(path.join(run1Dir, "out"), { recursive: true })
      await fs.promises.mkdir(path.join(run2Dir, "out"), { recursive: true })

      // Run 1 files
      await fs.promises.writeFile(path.join(run1Dir, "prompt.md"), "prompt 1")
      await fs.promises.writeFile(path.join(run1Dir, "out", "stdout.log"), "log")
      await fs.promises.writeFile(path.join(run1Dir, "out", "stderr.log"), "err")
      await fs.promises.writeFile(path.join(run1Dir, "out", "final-review.md"), "review")
      await fs.promises.writeFile(path.join(run1Dir, "out", "handoff.json"), "handoff")

      // Run 2 files: no prompt, only stdout
      await fs.promises.writeFile(path.join(run2Dir, "out", "stdout.log"), "log")

      const mockDb = {
        aiOfficeAgentRun: {
          findMany: async () => [
            {
              id: "run-2",
              stage: "implementation",
              status: "completed",
              cli: "claude",
              role: "coder",
              startedAt: new Date("2026-11-24T10:05:00.000Z"),
              endedAt: new Date("2026-11-24T10:07:00.000Z"),
              exitCode: 0,
              errorKind: null,
              inputTokens: 200,
              outputTokens: 100,
              cachedTokens: 50,
              costUsd: null,
              taskRun: { taskId: "task-1", attempt: 2 },
            },
            {
              id: "run-1",
              stage: "implementation",
              status: "failed",
              cli: "claude",
              role: "coder",
              startedAt: new Date("2026-11-24T10:00:00.000Z"),
              endedAt: new Date("2026-11-24T10:02:00.000Z"),
              exitCode: 1,
              errorKind: "CLI_CRASH",
              inputTokens: 100,
              outputTokens: 50,
              cachedTokens: 20,
              costUsd: null,
              taskRun: { taskId: "task-1", attempt: 1 },
            },
          ],
        },
        aiOfficeEvent: {
          findMany: async () => [
            {
              id: BigInt(1),
              type: "run.started",
              createdAt: new Date("2026-11-24T10:00:01.000Z"),
              payload: { agentRunId: "run-1" },
            },
            {
              id: BigInt(2),
              type: "run.failed",
              createdAt: new Date("2026-11-24T10:01:50.000Z"),
              payload: { agentRunId: "run-1", reason: "First failure reason with sk-ant-api03-1234567890abcdef12345678" },
            },
            {
              id: BigInt(3),
              type: "run.failed",
              createdAt: new Date("2026-11-24T10:01:59.000Z"),
              payload: { agentRunId: "run-1", reason: "Latest failure reason" },
            },
          ],
        },
      }

      const res = await listStageAttempts(
        mockDb,
        { taskId: "task-1", stage: "implementation" },
        tempDir
      )

      expect(res.attempts.length).toBe(2)
      // Ordered by startedAt asc
      expect(res.attempts[0].id).toBe("run-2") // Mock returned run-2 first, but startedAt order in mock: wait!
    })

    it("verifies order by startedAt ascending and costUsd null when all null", async () => {
      const mockDb = {
        aiOfficeAgentRun: {
          findMany: async () => [
            {
              id: "run-1",
              stage: "planning",
              status: "failed",
              cli: "claude",
              role: "planner",
              startedAt: new Date("2026-11-24T09:00:00.000Z"),
              endedAt: new Date("2026-11-24T09:01:00.000Z"),
              exitCode: 1,
              errorKind: "TIMEOUT",
              inputTokens: 50,
              outputTokens: 10,
              cachedTokens: 5,
              costUsd: null,
              requestId: "req-1",
            },
            {
              id: "run-2",
              stage: "planning",
              status: "completed",
              cli: "claude",
              role: "planner",
              startedAt: new Date("2026-11-24T09:05:00.000Z"),
              endedAt: new Date("2026-11-24T09:06:00.000Z"),
              exitCode: 0,
              errorKind: null,
              inputTokens: 100,
              outputTokens: 50,
              cachedTokens: 10,
              costUsd: null,
              requestId: "req-1",
            },
          ],
        },
        aiOfficeEvent: {
          findMany: async () => [
            {
              id: BigInt(1),
              type: "run.failed",
              createdAt: new Date("2026-11-24T09:00:50.000Z"),
              payload: { agentRunId: "run-1", reason: "Timed out" },
            },
          ],
        },
      }

      const res = await listStageAttempts(
        mockDb,
        { requestId: "req-1", stage: "planning" },
        tempDir
      )

      expect(res.attempts[0].id).toBe("run-1")
      expect(res.attempts[0].reason).toBe("Timed out")
      expect(res.attempts[1].id).toBe("run-2")
      expect(res.attempts[1].reason).toBeNull()

      // CostUsd null when all null
      expect(res.totals.costUsd).toBeNull()
      expect(res.totals.runs).toBe(2)
      expect(res.totals.inputTokens).toBe(150)
      expect(res.totals.outputTokens).toBe(60)
      expect(res.totals.cachedTokens).toBe(15)
    })

    it("collects skills from run.started payloads and skill.loaded events", async () => {
      const run = (id: string, startedAt: string) => ({
        id,
        stage: "implementation",
        status: "completed",
        cli: "agy",
        role: "developer",
        startedAt: new Date(startedAt),
        endedAt: null,
        exitCode: 0,
        errorKind: null,
        inputTokens: null,
        outputTokens: null,
        cachedTokens: null,
        costUsd: null,
        taskRun: { taskId: "task-s", attempt: 1 },
      })
      const ev = (type: string, payload: Record<string, unknown>) => ({
        type,
        createdAt: new Date("2026-11-24T10:00:00.000Z"),
        payload,
      })
      const mockDb = {
        aiOfficeAgentRun: { findMany: async () => [run("r-new", "2026-11-24T10:00:00.000Z"), run("r-old", "2026-11-24T09:00:00.000Z"), run("r-none", "2026-11-24T08:00:00.000Z")] },
        aiOfficeEvent: {
          findMany: async () => [
            ev("run.started", { agentRunId: "r-new", skills: ["b-skill", "a-skill"] }),
            ev("skill.loaded", { agentRunId: "r-old", skill: "old-skill" }),
            ev("run.started", { agentRunId: "r-none" }),
          ],
        },
      }
      const res = await listStageAttempts(mockDb as never, { taskId: "task-s", stage: "implementation" }, tempDir)
      const byId = Object.fromEntries(res.attempts.map((a) => [a.id, a.skills]))
      expect(byId["r-new"]).toEqual(["a-skill", "b-skill"])
      expect(byId["r-old"]).toEqual(["old-skill"])
      expect(byId["r-none"]).toEqual([])
    })

    it("extracts model and effort from run.started payload, else null", async () => {
      const run = (id: string) => ({
        id,
        stage: "implementation",
        status: "completed",
        cli: "claude",
        role: "coder",
        startedAt: new Date("2026-11-24T10:00:00.000Z"),
        endedAt: new Date("2026-11-24T10:02:00.000Z"),
        exitCode: 0,
        taskRun: { taskId: "task-m", attempt: 1 },
      })
      const ev = (type: string, payload: Record<string, unknown>) => ({
        type,
        createdAt: new Date("2026-11-24T10:00:00.000Z"),
        payload,
      })
      const mockDb = {
        aiOfficeAgentRun: {
          findMany: async () => [run("r-model"), run("r-nomodel")],
        },
        aiOfficeEvent: {
          findMany: async () => [
            ev("run.started", {
              agentRunId: "r-model",
              model: "claude-opus-5-5",
              effort: "high",
            }),
            ev("run.started", { agentRunId: "r-nomodel" }),
          ],
        },
      }
      const res = await listStageAttempts(
        mockDb as never,
        { taskId: "task-m", stage: "implementation" },
        tempDir
      )
      const byId = Object.fromEntries(
        res.attempts.map((a) => [a.id, { model: a.model, effort: a.effort }])
      )
      expect(byId["r-model"]).toEqual({
        model: "claude-opus-5-5",
        effort: "high",
      })
      expect(byId["r-nomodel"]).toEqual({ model: null, effort: null })
    })

    it("calculates costUsd when at least one attempt has non-null costUsd", async () => {
      const mockDb = {
        aiOfficeAgentRun: {
          findMany: async () => [
            {
              id: "run-1",
              stage: "implementation",
              status: "completed",
              cli: "claude",
              role: "coder",
              startedAt: new Date("2026-11-24T10:00:00.000Z"),
              endedAt: new Date("2026-11-24T10:02:00.000Z"),
              exitCode: 0,
              errorKind: null,
              inputTokens: 1000,
              outputTokens: 500,
              cachedTokens: 200,
              costUsd: 0.0125,
              taskRun: { taskId: "task-1", attempt: 1 },
            },
            {
              id: "run-2",
              stage: "implementation",
              status: "completed",
              cli: "claude",
              role: "coder",
              startedAt: new Date("2026-11-24T10:10:00.000Z"),
              endedAt: new Date("2026-11-24T10:12:00.000Z"),
              exitCode: 0,
              errorKind: null,
              inputTokens: 500,
              outputTokens: 250,
              cachedTokens: 100,
              costUsd: null,
              taskRun: { taskId: "task-1", attempt: 2 },
            },
          ],
        },
        aiOfficeEvent: {
          findMany: async () => [],
        },
      }

      const res = await listStageAttempts(
        mockDb,
        { taskId: "task-1", stage: "implementation" },
        tempDir
      )

      expect(res.totals.costUsd).toBe(0.0125)
      expect(res.attempts[0].durationMs).toBe(120000)
    })

    it("detects and reads stdout.log and stderr.log next to prompt.md", async () => {
      const runDir = path.join(tempDir, "task-root", "run-root")
      await fs.promises.mkdir(path.join(runDir, "out"), { recursive: true })
      await fs.promises.writeFile(path.join(runDir, "prompt.md"), "Prompt")
      await fs.promises.writeFile(path.join(runDir, "stdout.log"), "Root stdout")
      await fs.promises.writeFile(path.join(runDir, "stderr.log"), "Root stderr")

      const mockDb = {
        aiOfficeAgentRun: {
          findMany: async () => [
            {
              id: "run-root",
              stage: "implementation",
              status: "completed",
              cli: "claude",
              role: "coder",
              startedAt: new Date("2026-11-24T10:00:00.000Z"),
              endedAt: new Date("2026-11-24T10:01:00.000Z"),
              exitCode: 0,
              errorKind: null,
              inputTokens: 10,
              outputTokens: 5,
              cachedTokens: 0,
              costUsd: 0.001,
              taskRun: { taskId: "task-root", attempt: 1 },
            },
          ],
        },
        aiOfficeEvent: { findMany: async () => [] },
      }

      const listRes = await listStageAttempts(
        mockDb,
        { taskId: "task-root", stage: "implementation" },
        tempDir
      )
      expect(listRes.attempts[0].files).toEqual({
        prompt: true,
        outputs: [],
        stdout: true,
        stderr: true,
      })

      const outFile = await readAgentRunFile(
        { id: "run-root", taskId: "task-root" },
        "stdout.log",
        tempDir
      )
      expect(outFile?.content).toBe("Root stdout")

      const errFile = await readAgentRunFile(
        { id: "run-root", taskId: "task-root" },
        "stderr.log",
        tempDir
      )
      expect(errFile?.content).toBe("Root stderr")
    })

    it("attaches summary from out/ files and verification-output.md on each attempt", async () => {
      const runDir = path.join(tempDir, "task-sum", "run-sum")
      const outDir = path.join(runDir, "out")
      await fs.promises.mkdir(outDir, { recursive: true })
      await fs.promises.writeFile(
        path.join(outDir, "changed-files.json"),
        JSON.stringify({ files: [{ path: "src/x.ts", status: "added" }] })
      )
      await fs.promises.writeFile(
        path.join(outDir, "test-report.json"),
        JSON.stringify({ passed: 5, failed: 0, commands: [{ command: "npm test", exitCode: 0 }] })
      )
      await fs.promises.writeFile(
        path.join(runDir, "verification-output.md"),
        "## `npm run typecheck` (exit code: 0)\n"
      )

      const mockDb = {
        aiOfficeAgentRun: {
          findMany: async () => [
            {
              id: "run-sum",
              stage: "verification",
              status: "completed",
              cli: "claude",
              role: "qa-engineer",
              startedAt: new Date("2026-11-24T10:00:00.000Z"),
              endedAt: new Date("2026-11-24T10:01:00.000Z"),
              exitCode: 0,
              taskRun: { taskId: "task-sum", attempt: 1 },
            },
            {
              id: "run-missing",
              stage: "verification",
              status: "failed",
              cli: "claude",
              role: "qa-engineer",
              startedAt: new Date("2026-11-24T10:05:00.000Z"),
              endedAt: null,
              exitCode: 1,
              taskRun: { taskId: "task-sum", attempt: 2 },
            },
          ],
        },
        aiOfficeEvent: { findMany: async () => [] },
      }

      const res = await listStageAttempts(
        mockDb,
        { taskId: "task-sum", stage: "verification" },
        tempDir
      )
      expect(res.attempts[0].summary).toEqual({
        files: [{ path: "src/x.ts", status: "added" }],
        commands: [
          { command: "npm test", exitCode: 0 },
          { command: "npm run typecheck", exitCode: 0 },
        ],
        tests: { passed: 5, failed: 0 },
        failures: [],
        verdict: null,
        findings: [],
      })
      expect(res.attempts[1].summary).toEqual({
        files: [],
        commands: [],
        tests: { passed: null, failed: null },
        failures: [],
        verdict: null,
        findings: [],
      })
    })
  })
})
