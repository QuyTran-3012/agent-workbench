import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import { EXECUTION_STAGES, type StageRunRequest } from "./types"
import {
  type CliKind,
  type CliStatus,
  type CliHealthCheckResult,
  type ProcessExecutor,
  defaultProcessExecutor,
  redactSecrets,
} from "./claude"

export const CODEX_CLI_NAME = "codex" as const
export const CODEX_PINNED_VERSION = "0.167.0"

/**
 * Locate absolute path of the OpenAI Codex CLI binary.
 */
export async function resolveCodexBinary(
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
      appData ? path.join(appData, "npm", "codex.cmd") : null,
      appData ? path.join(appData, "Roaming", "npm", "codex.cmd") : null,
      path.join("C:", "Program Files", "nodejs", "codex.cmd"),
    ].filter(Boolean) as string[]

    for (const c of candidates) {
      if (fs.existsSync(c)) {
        return path.resolve(c)
      }
    }

    try {
      const res = await executor("where.exe", ["codex"], { timeoutMs: 3000, shell: true })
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
      const res = await executor("which", ["codex"], { timeoutMs: 3000 })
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

export interface CheckCodexOptions {
  kind?: CliKind
  timeoutMs?: number
  customBinaryPath?: string
  executor?: ProcessExecutor
}

/**
 * Health check for OpenAI Codex CLI adapter.
 * Performs zero-quota checks for kind === "quick":
 * - binary exists
 * - version probe: codex --version
 * - auth probe: codex login status
 */
export async function checkCodexHealth(
  options: CheckCodexOptions = {}
): Promise<CliHealthCheckResult> {
  const startTime = Date.now()
  const kind = options.kind ?? "quick"
  const timeoutMs = options.timeoutMs ?? (kind === "smoke" ? 45_000 : 8_000)
  const exec = options.executor ?? defaultProcessExecutor

  const binaryPath = await resolveCodexBinary(options.customBinaryPath, exec)

  if (!binaryPath) {
    return {
      cli: CODEX_CLI_NAME,
      kind,
      binaryPath: null,
      version: null,
      expectedVersion: CODEX_PINNED_VERSION,
      authOk: null,
      status: "fail",
      durationMs: Date.now() - startTime,
      error: "OpenAI Codex CLI binary not found in standard paths or PATH",
      checkedAt: new Date().toISOString(),
    }
  }

  let detectedVersion: string | null = null
  let authOk: boolean | null = null
  const errorMessages: string[] = []

  // 1. Version Probe: codex --version
  try {
    const versionRes = await exec(binaryPath, ["--version"], {
      timeoutMs: Math.min(timeoutMs, 5000),
      shell: process.platform === "win32",
    })

    if (versionRes.exitCode === 0 && versionRes.stdout.trim()) {
      const match = versionRes.stdout.match(/(\d+\.\d+\.\d+)/)
      detectedVersion = match ? match[1] : versionRes.stdout.trim().split(/\s+/).pop() ?? null
    } else {
      errorMessages.push(`Version probe failed with exit code ${versionRes.exitCode}: ${redactSecrets(versionRes.stderr || versionRes.error || "")}`)
    }
  } catch (err) {
    errorMessages.push(`Version probe exception: ${redactSecrets(err instanceof Error ? err.message : String(err))}`)
  }

  // 2. Auth Probe (zero-quota): codex login status
  try {
    const authRes = await exec(binaryPath, ["login", "status"], {
      timeoutMs: Math.min(timeoutMs, 6000),
      shell: process.platform === "win32",
    })

    const raw = (authRes.stdout || authRes.stderr).trim()
    if (authRes.exitCode === 0 && raw.toLowerCase().includes("logged in")) {
      authOk = true
    } else {
      authOk = false
      errorMessages.push(`Codex is not logged in: ${redactSecrets(raw || "Non-zero exit code or missing login confirmation")}`)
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
        ["exec", "-s", "read-only", "respond with strictly the single word OK and nothing else"],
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
  } else if (!detectedVersion || detectedVersion !== CODEX_PINNED_VERSION || errorMessages.length > 0) {
    status = "warn"
  }

  return {
    cli: CODEX_CLI_NAME,
    kind,
    binaryPath,
    version: detectedVersion,
    expectedVersion: CODEX_PINNED_VERSION,
    authOk,
    status,
    durationMs: Date.now() - startTime,
    error: errorMessages.length > 0 ? errorMessages.join("; ") : null,
    checkedAt: new Date().toISOString(),
  }
}

/** Pinned T0 flags (codex-capabilities.json). The trailing "-" reads the prompt from stdin. */
export function buildCodexArgv(req: StageRunRequest): string[] {
  const argv = [
    "codex",
    "exec",
    "--json",
    "-o",
    path.join(req.outputDir, "final-message.txt"),
    "-C",
    req.cwd,
  ]
  if (EXECUTION_STAGES.some((stage) => stage === req.stage)) {
    argv.push("--dangerously-bypass-approvals-and-sandbox")
  } else {
    argv.push("-s", "workspace-write", "--add-dir", req.outputDir)
  }
  if (req.model) argv.push("-m", req.model)
  if (req.effort) argv.push("-c", `model_reasoning_effort=${req.effort}`)
  argv.push("-")
  return argv
}
