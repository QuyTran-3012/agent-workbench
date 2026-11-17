import { describe, it, expect } from "vitest"
import {
  CODEX_CLI_NAME,
  CODEX_PINNED_VERSION,
  checkCodexHealth,
} from "./codex"
import type { ProcessExecutor } from "./claude"

describe("OpenAI Codex Adapter Health Check", () => {
  it("returns fail status when binary is not found", async () => {
    const customExecutor: ProcessExecutor = async () => ({
      exitCode: 1,
      stdout: "",
      stderr: "not found",
    })

    const result = await checkCodexHealth({
      customBinaryPath: "/non/existent/codex.cmd",
      executor: customExecutor,
    })

    expect(result.cli).toBe(CODEX_CLI_NAME)
    expect(result.status).toBe("fail")
    expect(result.binaryPath).toBeNull()
    expect(result.error).toContain("OpenAI Codex CLI binary not found")
  })

  it("returns ok when version matches 0.167.0 and login status succeeds", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return {
          exitCode: 0,
          stdout: "codex-cli 0.167.0\n",
          stderr: "",
        }
      }
      if (args.includes("login") && args.includes("status")) {
        return {
          exitCode: 0,
          stdout: "Logged in using ChatGPT\n",
          stderr: "",
        }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkCodexHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.status).toBe("ok")
    expect(result.version).toBe(CODEX_PINNED_VERSION)
    expect(result.authOk).toBe(true)
    expect(result.error).toBeNull()
  })

  it("returns fail when codex login status fails", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return { exitCode: 0, stdout: "codex-cli 0.167.0", stderr: "" }
      }
      if (args.includes("login")) {
        return {
          exitCode: 1,
          stdout: "",
          stderr: "Not logged in. Please run codex login.",
        }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkCodexHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.status).toBe("fail")
    expect(result.authOk).toBe(false)
    expect(result.error).toContain("not logged in")
  })

  it("returns warn when version does not match 0.167.0", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return { exitCode: 0, stdout: "codex-cli 0.168.0", stderr: "" }
      }
      if (args.includes("login")) {
        return { exitCode: 0, stdout: "Logged in using ChatGPT", stderr: "" }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkCodexHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.status).toBe("warn")
    expect(result.version).toBe("0.168.0")
    expect(result.authOk).toBe(true)
  })

  it("handles smoke test execution", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return { exitCode: 0, stdout: "0.167.0", stderr: "" }
      }
      if (args.includes("login")) {
        return { exitCode: 0, stdout: "Logged in using ChatGPT", stderr: "" }
      }
      if (args.includes("exec")) {
        return { exitCode: 0, stdout: "OK", stderr: "" }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkCodexHealth({
      kind: "smoke",
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.kind).toBe("smoke")
    expect(result.status).toBe("ok")
  })
})
