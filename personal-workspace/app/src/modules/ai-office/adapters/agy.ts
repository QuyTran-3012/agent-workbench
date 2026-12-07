import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import { EXECUTION_STAGES, type StageRunRequest } from "./types"
import { resolveAgyModel } from "../model-catalog"
import {
  type CliKind,
  type CliStatus,
  type CliHealthCheckResult,
  type ProcessExecutor,
  defaultProcessExecutor,
  redactSecrets,
} from "./claude"

export const AGY_CLI_NAME = "agy" as const
export const AGY_PINNED_VERSION = "1.5.11"

/**
 * Locate absolute path of the Antigravity CLI binary.
 */
export async function resolveAgyBinary(
  customPath?: string,
  executor: ProcessExecutor = defaultProcessExecutor
): Promise<string | null> {
  if (customPath) {
    return fs.existsSync(customPath) ? path.resolve(customPath) : null
  }

  const isWindows = process.platform === "win32"
  if (isWindows) {
    const userProfile = process.env.USERPROFILE
    const localAppData = process.env.LOCALAPPDATA
    const candidates = [
      userProfile ? path.join(userProfile, ".gemini", "bin", "agy.exe") : null,
      localAppData ? path.join(localAppData, "agy", "bin", "agy.exe") : null,
      userProfile ? path.join(userProfile, ".gemini", "agy.exe") : null,
    ].filter(Boolean) as string[]

    for (const c of candidates) {
      if (fs.existsSync(c)) {
        return path.resolve(c)
      }
    }

    try {
      const res = await executor("where.exe", ["agy"], { timeoutMs: 3000, shell: true })
      if (res.exitCode === 0 && res.stdout.trim()) {
        const lines = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
        const exeLine = lines.find((l) => l.toLowerCase().endsWith(".exe")) ?? lines[0]
        if (exeLine && fs.existsSync(exeLine)) {
          return path.resolve(exeLine)
        }
      }
    } catch {
      // ignore
    }
  } else {
    try {
      const res = await executor("which", ["agy"], { timeoutMs: 3000 })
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

export interface CheckAgyOptions {
  kind?: CliKind
  timeoutMs?: number
  customBinaryPath?: string
  executor?: ProcessExecutor
}

/**
 * Health check for Antigravity CLI (agy) adapter.
 * Performs zero-quota checks for kind === "quick":
 * - binary exists
 * - version probe: agy --version
 * - auth probe: agy models (zero-quota probe verifying OS keyring credentials)
 */
export async function checkAgyHealth(
  options: CheckAgyOptions = {}
): Promise<CliHealthCheckResult> {
  const startTime = Date.now()
  const kind = options.kind ?? "quick"
  // agy takes 50-80s to answer even a one-word prompt (measured 2026-11-18, v1.5.11).
  const timeoutMs = options.timeoutMs ?? (kind === "smoke" ? 120_000 : 8_000)
  const exec = options.executor ?? defaultProcessExecutor

  const binaryPath = await resolveAgyBinary(options.customBinaryPath, exec)

  if (!binaryPath) {
    return {
      cli: AGY_CLI_NAME,
      kind,
      binaryPath: null,
      version: null,
      expectedVersion: AGY_PINNED_VERSION,
      authOk: null,
      status: "fail",
      durationMs: Date.now() - startTime,
      error: "Antigravity CLI (agy) binary not found in standard paths or PATH",
      checkedAt: new Date().toISOString(),
    }
  }

  let detectedVersion: string | null = null
  let authOk: boolean | null = null
  const errorMessages: string[] = []

  // 1. Version Probe: agy --version
  try {
    const versionRes = await exec(binaryPath, ["--version"], {
      timeoutMs: Math.min(timeoutMs, 5000),
      shell: false,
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

  // 2. Model catalog probe (zero-quota): agy models
  // T0 capability report verifies that 'agy models' lists models, but does NOT verify auth status.
  // In accordance with T0 and the brief ("Không có auth-status thì unknown, không suy diễn đăng nhập"),
  // authOk is set to null (unknown) for quick check.
  try {
    const modelsRes = await exec(binaryPath, ["models"], {
      timeoutMs: Math.min(timeoutMs, 6000),
      shell: false,
    })

    if (modelsRes.exitCode !== 0) {
      errorMessages.push(`Model list probe (agy models) failed with exit code ${modelsRes.exitCode}: ${redactSecrets(modelsRes.stderr || modelsRes.error || "No models returned")}`)
    }
  } catch (err) {
    errorMessages.push(`Model probe exception: ${redactSecrets(err instanceof Error ? err.message : String(err))}`)
  }

  // 3. Smoke Test (Only when explicitly requested by user)
  if (kind === "smoke") {
    try {
      const smokeRes = await exec(
        binaryPath,
        ["--print=respond with strictly the single word OK and nothing else"],
        {
          timeoutMs,
          shell: false,
        }
      )

      if (smokeRes.exitCode !== 0) {
        errorMessages.push(`Smoke test failed with exit code ${smokeRes.exitCode}: ${redactSecrets(smokeRes.stderr || smokeRes.error || "")}`)
      } else if (!smokeRes.stdout.toLowerCase().includes("ok")) {
        errorMessages.push(`Smoke test output did not contain expected confirmation: ${redactSecrets(smokeRes.stdout.slice(0, 100))}`)
      } else {
        // Live smoke test invocation verified active authentication
        authOk = true
      }
    } catch (err) {
      errorMessages.push(`Smoke test exception: ${redactSecrets(err instanceof Error ? err.message : String(err))}`)
    }
  }

  // Determine overall status
  let status: CliStatus = "ok"
  if (errorMessages.some((msg) => msg.includes("failed with exit code") || msg.includes("not found"))) {
    status = "fail"
  } else if (!detectedVersion || detectedVersion !== AGY_PINNED_VERSION || authOk === null || errorMessages.length > 0) {
    status = "warn"
  }

  return {
    cli: AGY_CLI_NAME,
    kind,
    binaryPath,
    version: detectedVersion,
    expectedVersion: AGY_PINNED_VERSION,
    authOk,
    status,
    durationMs: Date.now() - startTime,
    error: errorMessages.length > 0 ? errorMessages.join("; ") : null,
    checkedAt: new Date().toISOString(),
  }
}

/** Pinned T0 flags (agy-capabilities.json). Prompt goes via stdin ndjson, not --print=<prompt>. */
export function buildAgyArgv(req: StageRunRequest): string[] {
  const argv = ["agy", "--add-dir", req.cwd, "--add-dir", req.outputDir]
  if (EXECUTION_STAGES.some((stage) => stage === req.stage)) {
    argv.push("--mode", "auto", "--sandbox", "--dangerously-skip-permissions")
  }
  if (req.contextDir) argv.push("--add-dir", req.contextDir)
  if (req.model) argv.push("--model", resolveAgyModel(req.model))
  // No --effort: agy 1.5.13 rejects it unless it equals the model id's suffix (gemini-4-hydrogen-medium), and for models without a suffix.
  argv.push(
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--log-file", path.join(req.outputDir, "agy.log")
  )
  return argv
}

/** agy stream-json stdin: one NDJSON line per turn; raw text makes it exit 1 ("failed to decode stream input"). Shape verified live 2026-11-19. */
export function encodeAgyStdin(prompt: string): string {
  return JSON.stringify({ event: "user", message: { content: prompt } }) + "\n"
}


/** Print mode can exit 0 even when it denied a tool and cancelled the turn. */
export function agyFailureDetail(stdout: string): string | undefined {
  for (const line of stdout.split("\n").reverse()) {
    let event: { event?: string; result?: { denied_actions?: Array<{ display_name?: string }>; finished_reason?: string } }
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    if (event?.event !== "result" || !event.result) continue
    const denied = event.result.denied_actions
    if (Array.isArray(denied) && denied.length) {
      const names = [...new Set(denied.map((action) =>
        typeof action?.display_name === "string" && /^[a-z0-9 _-]{1,48}$/i.test(action.display_name)
          ? action.display_name : "tool"
      ))]
      return `Antigravity từ chối quyền dùng công cụ: ${names.join(", ")}`
    }
    if (event.result.finished_reason === "print_timeout") return "Antigravity đã hết thời gian chạy ở chế độ print"
    return undefined
  }
}
