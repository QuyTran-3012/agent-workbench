import { describe, it, expect, vi, beforeEach } from "vitest"
import path from "node:path"

const run = vi.fn()
const resolveCodex = vi.fn()
vi.mock("../planning", () => ({ isRealSandboxIsolationVerified: () => true }))
vi.mock("../process", async (orig) => ({ ...(await orig<object>()), runSecureProcess: (o: unknown) => run(o) }))
vi.mock("./codex", async (orig) => ({ ...(await orig<object>()), resolveCodexBinary: () => resolveCodex() }))
const resolveAgy = vi.fn()
vi.mock("./agy", async (orig) => ({ ...(await orig<object>()), resolveAgyBinary: () => resolveAgy() }))

import { createRealStageRunner } from "./real-runner"
import type { StageRunRequest } from "./types"
import fs from "node:fs"
import os from "node:os"

let promptFile: string
const req = (): StageRunRequest => ({
  taskId: "t", taskRunId: "tr", agentRunId: "ar", stage: "implementation", role: "dev", cli: "codex",
  cwd: os.tmpdir(), promptFile, outputDir: os.tmpdir(), timeoutMs: 1000, signal: new AbortController().signal,
})

beforeEach(() => {
  run.mockReset()
  resolveCodex.mockReset()
  promptFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rr-")), "p.md")
  fs.writeFileSync(promptFile, "prompt")
})

describe("real runner (sandbox mocked verified)", () => {
  it("spawns by absolute path and redacts stdout tail", async () => {
    const abs = path.resolve("/opt/codex.cmd")
    resolveCodex.mockResolvedValue(abs)
    run.mockResolvedValue({ exitCode: 0, timedOut: false, stdout: "ok token=abc123secret sk-abcdefghijklmnopqrstuv", stderr: "" })
    const out = await createRealStageRunner()(req())
    expect(run.mock.calls[0][0].command).toBe(abs)
    expect(path.isAbsolute(run.mock.calls[0][0].command)).toBe(true)
    expect(out.stdoutTail).not.toContain("abc123secret")
    expect(out.stdoutTail).not.toContain("abcdefghijklmnopqrstuv")
  })
  it("wraps the agy prompt as one stream-json user event", async () => {
    resolveAgy.mockResolvedValue(path.resolve("/opt/agy.exe"))
    run.mockResolvedValue({ exitCode: 0, timedOut: false, stdout: "", stderr: "" })
    await createRealStageRunner()({ ...req(), cli: "agy" })
    expect(JSON.parse(run.mock.calls[0][0].stdin)).toEqual({ event: "user", message: { content: "prompt" } })
  })
  it("rejects a non-absolute or unresolved binary", async () => {
    resolveCodex.mockResolvedValue("codex")
    await expect(createRealStageRunner()(req())).rejects.toThrow(/absolute/)
    resolveCodex.mockResolvedValue(null)
    await expect(createRealStageRunner()(req())).rejects.toThrow(/absolute/)
    expect(run).not.toHaveBeenCalled()
  })
})
