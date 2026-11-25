import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import { EXECUTION_STAGES, type StageRunRequest } from "./types"
import { spawn } from "node:child_process"

export const CLAUDE_CLI_NAME = "claude" as const
export const CLAUDE_PINNED_VERSION = "2.1.319"

export type CliKind = "quick" | "smoke"
export type CliStatus = "ok" | "warn" | "fail"

export interface CliHealthCheckResult {
  cli: "claude" | "agy" | "codex"
  kind: CliKind
  binaryPath: string | null
  version: string | null
  expectedVersion: string
  authOk: boolean | null
  status: CliStatus
  durationMs: number
  error: string | null
  checkedAt: string
}

export type ProcessExecutor = (
  command: string,
  args: string[],
  options?: {
    timeoutMs?: number
    cwd?: string
    env?: NodeJS.ProcessEnv
    shell?: boolean
  }
) => Promise<{ exitCode: number; stdout: string; stderr: string; error?: string }>

/**
 * Mask sensitive tokens, keys, and credentials in log and error strings.
 */
export function redactSecrets(text: string): string {
  if (!text) return text
  return text
    .replace(/sk-[a-zA-Z0-9_\-]{16,}/g, "sk-***REDACTED***")
    .replace(/Bearer\s+[a-zA-Z0-9_\-\.]+/gi, "Bearer ***REDACTED***")
    .replace(/(api[_-]?key|token|secret|password)\s*[:=]\s*["']?[^\s,"';]+["']?/gi, "$1=***REDACTED***")
    .replace(/(AIzaSy[a-zA-Z0-9_\-]{33})/g, "AIzaSy***REDACTED***")
}

/**
 * Default process runner using child_process.spawn.
 */
export const defaultProcessExecutor: ProcessExecutor = async (command, args, options = {}) => {
  const timeoutMs = options.timeoutMs ?? 15_000
  const isWindows = process.platform === "win32"
  const needsShell = options.shell ?? (isWindows && (command.endsWith(".cmd") || command.endsWith(".bat")))

  return new Promise((resolve) => {
    let stdout = ""
    let stderr = ""
    let timedOut = false

    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      shell: needsShell,
      windowsHide: true,
    })

    const timer = setTimeout(() => {
      timedOut = true
      child.kill("SIGKILL")
    }, timeoutMs)

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8")
    })

    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8")
    })

    child.on("error", (err) => {
      clearTimeout(timer)
      resolve({
        exitCode: 1,
        stdout,
        stderr,
        error: redactSecrets(err.message),
      })
    })

    child.on("close", (exitCode) => {
      clearTimeout(timer)
      if (timedOut) {
        resolve({
          exitCode: 124,
          stdout,
          stderr,
          error: `Process timed out after ${timeoutMs}ms`,
        })
        return
      }
      resolve({
        exitCode: exitCode ?? 0,
        stdout,
        stderr,
      })
    })
  })
}

/**
 * Locate absolute path of the Claude Code binary.
 */
export async function resolveClaudeBinary(
  customPath?: string,
  executor: ProcessExecutor = defaultProcessExecutor
): Promise<string | null> {
  if (customPath) {
    return fs.existsSync(customPath) ? path.resolve(customPath) : null
  }

  const isWindows = process.platform === "win32"
  if (isWindows) {
    const appData = process.env.APPDATA
    const candidates = [
      appData ? path.join(appData, "npm", "claude.cmd") : null,
      appData ? path.join(appData, "Roaming", "npm", "claude.cmd") : null,
      path.join("C:", "Program Files", "nodejs", "claude.cmd"),
    ].filter(Boolean) as string[]

    for (const c of candidates) {
      if (fs.existsSync(c)) {
        return path.resolve(c)
      }
    }

    // Try where.exe
    try {
      const res = await executor("where.exe", ["claude"], { timeoutMs: 3000, shell: true })
      if (res.exitCode === 0 && res.stdout.trim()) {
        const lines = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
        const cmdLine = lines.find((l) => l.toLowerCase().endsWith(".cmd")) ?? lines[0]
        if (cmdLine && fs.existsSync(cmdLine)) {
          return path.resolve(cmdLine)
        }
      }
    } catch {
      // ignore
    }
  } else {
    try {
      const res = await executor("which", ["claude"], { timeoutMs: 3000 })
      if (res.exitCode === 0 && res.stdout.trim()) {
        const p = res.stdout.trim().split("\n")[0].trim()
        if (fs.existsSync(p)) return path.resolve(p)
      }
    } catch {
      // ignore
    }
  }

  return null
}

export interface CheckClaudeOptions {
  kind?: CliKind
  timeoutMs?: number
  customBinaryPath?: string
  executor?: ProcessExecutor
}

/**
 * Health check for Claude Code adapter.
 * Performs zero-quota checks for kind === "quick":
 * - binary exists
 * - version probe: claude --version
 * - auth probe: claude auth status --json
 */
export async function checkClaudeHealth(
  options: CheckClaudeOptions = {}
): Promise<CliHealthCheckResult> {
  const startTime = Date.now()
  const kind = options.kind ?? "quick"
  const timeoutMs = options.timeoutMs ?? (kind === "smoke" ? 45_000 : 8_000)
  const exec = options.executor ?? defaultProcessExecutor

  const binaryPath = await resolveClaudeBinary(options.customBinaryPath, exec)

  if (!binaryPath) {
    return {
      cli: CLAUDE_CLI_NAME,
      kind,
      binaryPath: null,
      version: null,
      expectedVersion: CLAUDE_PINNED_VERSION,
      authOk: null,
      status: "fail",
      durationMs: Date.now() - startTime,
      error: "Claude Code CLI binary not found in standard paths or PATH",
      checkedAt: new Date().toISOString(),
    }
  }

  let detectedVersion: string | null = null
  let authOk: boolean | null = null
  const errorMessages: string[] = []

  // 1. Version Probe: claude --version
  try {
    const versionRes = await exec(binaryPath, ["--version"], {
      timeoutMs: Math.min(timeoutMs, 5000),
      shell: process.platform === "win32",
    })

    if (versionRes.exitCode === 0 && versionRes.stdout.trim()) {
      const match = versionRes.stdout.match(/(\d+\.\d+\.\d+)/)
      detectedVersion = match ? match[1] : versionRes.stdout.trim().split(/\s+/)[0]
    } else {
      errorMessages.push(`Version probe failed with exit code ${versionRes.exitCode}: ${redactSecrets(versionRes.stderr || versionRes.error || "")}`)
    }
  } catch (err) {
    errorMessages.push(`Version probe exception: ${redactSecrets(err instanceof Error ? err.message : String(err))}`)
  }

  // 2. Auth Probe (zero-quota): claude auth status --json
  try {
    const authRes = await exec(binaryPath, ["auth", "status", "--json"], {
      timeoutMs: Math.min(timeoutMs, 6000),
      shell: process.platform === "win32",
    })

    const raw = (authRes.stdout || authRes.stderr).trim()
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        authOk = Boolean(parsed.loggedIn)
        if (!authOk) {
          errorMessages.push("Claude Code is not logged in (auth status returned loggedIn: false)")
        }
      } catch {
        // Fallback text check
        if (raw.includes('"loggedIn": true') || raw.includes('"loggedIn":true')) {
          authOk = true
        } else if (raw.includes('"loggedIn": false') || raw.includes('"loggedIn":false')) {
          authOk = false
          errorMessages.push("Claude Code is not logged in")
        } else {
          authOk = false
          errorMessages.push(`Unable to parse auth status JSON: ${redactSecrets(raw.slice(0, 150))}`)
        }
      }
    } else {
      authOk = false
      errorMessages.push("Auth status probe returned empty output")
    }
  } catch (err) {
    authOk = false
    errorMessages.push(`Auth probe exception: ${redactSecrets(err instanceof Error ? err.message : String(err))}`)
  }

  // 3. Smoke Test (Only when explicitly requested by user)
  if (kind === "smoke") {
    try {
      const smokeRes = await exec(
        binaryPath,
        ["-p", "respond with strictly the single word OK and nothing else"],
        {
          timeoutMs: Math.min(timeoutMs, 35_000),
          shell: process.platform === "win32",
        }
      )

      if (smokeRes.exitCode !== 0) {
        errorMessages.push(`Smoke test failed with exit code ${smokeRes.exitCode}: ${redactSecrets(smokeRes.stderr || smokeRes.error || "")}`)
      } else if (!smokeRes.stdout.toLowerCase().includes("ok")) {
        errorMessages.push(`Smoke test output did not contain expected confirmation: ${redactSecrets(smokeRes.stdout.slice(0, 100))}`)
      }
    } catch (err) {
      errorMessages.push(`Smoke test exception: ${redactSecrets(err instanceof Error ? err.message : String(err))}`)
    }
  }

  // Determine overall status
  let status: CliStatus = "ok"
  if (authOk === false || errorMessages.some((msg) => msg.includes("failed with exit code") || msg.includes("not found"))) {
    status = "fail"
  } else if (!detectedVersion || detectedVersion !== CLAUDE_PINNED_VERSION || errorMessages.length > 0) {
    status = "warn"
  }

  return {
    cli: CLAUDE_CLI_NAME,
    kind,
    binaryPath,
    version: detectedVersion,
    expectedVersion: CLAUDE_PINNED_VERSION,
    authOk,
    status,
    durationMs: Date.now() - startTime,
    error: errorMessages.length > 0 ? errorMessages.join("; ") : null,
    checkedAt: new Date().toISOString(),
  }
}

/**
 * Prompt is piped via stdin, never argv. Verified live 2026-11-19: `-p` + stream-json exits
 * without `--verbose`, and without a permission mode every Write is denied. Planning stages use
 * acceptEdits (edits in cwd and outputDir only; Bash stays denied). Execution stages get the same
 * full access as agy and codex (user decision 2026-11-19: worker runs on the host without an OS
 * sandbox): without it claude cannot run npm/tests or read the brief and skills in contextDir.
 */
export function buildClaudeArgv(req: StageRunRequest): string[] {
  const argv = ["claude", "-p", "--output-format", "stream-json", "--verbose", "--add-dir", req.outputDir]
  if (req.contextDir) argv.push("--add-dir", req.contextDir)
  if (EXECUTION_STAGES.some((stage) => stage === req.stage)) {
    argv.push("--dangerously-skip-permissions")
  } else {
    argv.push("--permission-mode", "acceptEdits")
  }
  if (req.model) argv.push("--model", req.model)
  if (req.effort) argv.push("--effort", req.effort)
  return argv
}
