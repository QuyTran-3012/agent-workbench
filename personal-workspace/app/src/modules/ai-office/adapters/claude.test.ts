import { describe, it, expect } from "vitest"
import {
  CLAUDE_CLI_NAME,
  CLAUDE_PINNED_VERSION,
  checkClaudeHealth,
  redactSecrets,
  type ProcessExecutor,
} from "./claude"

describe("Claude Adapter Health Check", () => {
  it("redacts sensitive tokens, API keys, and bearer strings", () => {
    const raw = "Error: sk-ant-api03-abcdef1234567890abcdef failed with Bearer secrettoken123 and token=mysecretpass"
    const redacted = redactSecrets(raw)
    expect(redacted).not.toContain("sk-ant-api03-abcdef1234567890abcdef")
    expect(redacted).not.toContain("secrettoken123")
    expect(redacted).toContain("***REDACTED***")
  })

  it("returns fail status when binary is not found", async () => {
    const customExecutor: ProcessExecutor = async () => ({
      exitCode: 1,
      stdout: "",
      stderr: "not found",
    })

    const result = await checkClaudeHealth({
      customBinaryPath: "/non/existent/claude.cmd",
      executor: customExecutor,
    })

    expect(result.cli).toBe(CLAUDE_CLI_NAME)
    expect(result.status).toBe("fail")
    expect(result.binaryPath).toBeNull()
    expect(result.error).toContain("Claude Code CLI binary not found")
  })

  it("returns ok when version matches pinned version and loggedIn is true", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return {
          exitCode: 0,
          stdout: "2.1.319 (Claude Code)\n",
          stderr: "",
        }
      }
      if (args.includes("auth") && args.includes("status")) {
        return {
          exitCode: 0,
          stdout: JSON.stringify({
            loggedIn: true,
            authMethod: "oauth",
          }),
          stderr: "",
        }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkClaudeHealth({
      customBinaryPath: process.execPath, // use an existing file as binary path
      executor: mockExecutor,
    })

    expect(result.status).toBe("ok")
    expect(result.version).toBe(CLAUDE_PINNED_VERSION)
    expect(result.authOk).toBe(true)
    expect(result.error).toBeNull()
  })

  it("returns fail when auth probe returns loggedIn: false", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return {
          exitCode: 0,
          stdout: "2.1.319\n",
          stderr: "",
        }
      }
      if (args.includes("auth")) {
        return {
          exitCode: 1,
          stdout: JSON.stringify({
            loggedIn: false,
            authMethod: "none",
          }),
          stderr: "",
        }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkClaudeHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.status).toBe("fail")
    expect(result.authOk).toBe(false)
    expect(result.error).toContain("not logged in")
  })

  it("returns warn when version does not match pinned version", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return {
          exitCode: 0,
          stdout: "2.2.0\n",
          stderr: "",
        }
      }
      if (args.includes("auth")) {
        return {
          exitCode: 0,
          stdout: JSON.stringify({ loggedIn: true }),
          stderr: "",
        }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkClaudeHealth({
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.status).toBe("warn")
    expect(result.version).toBe("2.2.0")
    expect(result.authOk).toBe(true)
  })

  it("executes smoke test and verifies expected response", async () => {
    const mockExecutor: ProcessExecutor = async (_cmd, args) => {
      if (args.includes("--version")) {
        return { exitCode: 0, stdout: "2.1.319", stderr: "" }
      }
      if (args.includes("auth")) {
        return { exitCode: 0, stdout: JSON.stringify({ loggedIn: true }), stderr: "" }
      }
      if (args.includes("-p")) {
        return { exitCode: 0, stdout: "OK\n", stderr: "" }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    }

    const result = await checkClaudeHealth({
      kind: "smoke",
      customBinaryPath: process.execPath,
      executor: mockExecutor,
    })

    expect(result.kind).toBe("smoke")
    expect(result.status).toBe("ok")
  })
})
