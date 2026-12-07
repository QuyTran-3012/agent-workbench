import { describe, it, expect } from "vitest"
import {
  AGY_CLI_NAME,
  AGY_PINNED_VERSION,
  buildAgyArgv,
  checkAgyHealth,
  agyFailureDetail,
} from "./agy"
import type { ProcessExecutor } from "./claude"

describe("Antigravity CLI (agy) Adapter Health Check", () => {
  it("returns fail status when binary is not found", async () => {
    const customExecutor: ProcessExecutor = async () => ({
      exitCode: 1,
      stdout: "",
      stderr: "not found",
    })

    const result = await checkAgyHealth({
      customBinaryPath: "/non/existent/agy.exe",
      executor: customExecutor,
    })

    expect(result.cli).toBe(AGY_CLI_NAME)
    expect(result.status).toBe("fail")
    expect(result.binaryPath).toBeNull()
    expect(result.error).toContain("Antigravity CLI (agy) binary not found")
  })

  it("returns warn and authOk: null when version matches 1.5.11 but auth is unverified on quick check", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return {
          exitCode: 0,
          stdout: "1.5.11\n",
          stderr: "",
        }
      }
      if (args.includes("models")) {
        return {
          exitCode: 0,
          stdout: "gemini-4-hydrogen-high\ngemini-4-hydrogen-medium\n",
          stderr: "",
        }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkAgyHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    // T0 capability: agy models proves model list, not auth. authOk must be null (unknown)
    expect(result.status).toBe("warn")
    expect(result.version).toBe(AGY_PINNED_VERSION)
    expect(result.authOk).toBeNull()
    expect(result.error).toBeNull()
  })

  it("returns fail when agy models probe fails with non-zero exit code", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return { exitCode: 0, stdout: "1.5.11", stderr: "" }
      }
      if (args.includes("models")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Error: failed to list models",
        }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkAgyHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.status).toBe("fail")
    expect(result.authOk).toBeNull()
    expect(result.error).toContain("agy models")
  })

  it("returns warn when version does not match 1.5.11", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return { exitCode: 0, stdout: "1.6.0", stderr: "" }
      }
      if (args.includes("models")) {
        return { exitCode: 0, stdout: "gemini-4-hydrogen-high", stderr: "" }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkAgyHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.status).toBe("warn")
    expect(result.version).toBe("1.6.0")
    expect(result.authOk).toBeNull()
  })

  it("handles smoke test execution and verifies live auth", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return { exitCode: 0, stdout: "1.5.11", stderr: "" }
      }
      if (args.includes("models")) {
        return { exitCode: 0, stdout: "gemini-4-hydrogen-high", stderr: "" }
      }
      if (args.some((a) => a.includes("--print="))) {
        return { exitCode: 0, stdout: "OK", stderr: "" }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkAgyHealth({
      kind: "smoke",
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.kind).toBe("smoke")
    expect(result.status).toBe("ok")
    expect(result.authOk).toBe(true)
  })
})


it("reports a denied Antigravity tool even when the CLI result says SUCCESS", () => {
  const event = JSON.stringify({ event: "result", result: { status: "SUCCESS", denied_actions: [{ display_name: "Bash" }] } })
  expect(agyFailureDetail(`partial line\n${event}\n`)).toBe("Antigravity từ chối quyền dùng công cụ: Bash")
})

it("agy adapter passes --model gemini-4-hydrogen-medium for a stored gemini-3.8-flash-medium", () => {
  const argv = buildAgyArgv({
    taskId: "t1",
    taskRunId: "r1",
    agentRunId: "a1",
    stage: "implementation",
    role: "developer",
    cli: "agy",
    model: "gemini-3.8-flash-medium",
    cwd: "/tmp/wt",
    promptFile: "/tmp/prompt.md",
    outputDir: "/tmp/out",
    timeoutMs: 60_000,
    signal: new AbortController().signal,
  })
  const modelIdx = argv.indexOf("--model")
  expect(modelIdx).toBeGreaterThan(-1)
  expect(argv[modelIdx + 1]).toBe("gemini-4-hydrogen-medium")
})
