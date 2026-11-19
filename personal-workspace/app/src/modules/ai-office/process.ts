import "server-only"

import { execFile, spawn, type ChildProcess } from "node:child_process"
import path from "node:path"

export const DEFAULT_PROCESS_TIMEOUT_MS = 60_000

export class SandboxUnverifiedError extends Error {
  constructor(
    message = "Host process execution is blocked: container/executor sandbox isolation has not been verified."
  ) {
    super(message)
    this.name = "SandboxUnverifiedError"
  }
}

export interface VerifiedSandboxExecutor {
  kind: "container" | "microvm"
  containerId: string
  isIsolated: true
  execute: (options: ProcessExecutionOptions) => Promise<ProcessExecutionResult>
}

export interface ProcessExecutionOptions {
  command: string
  args: string[]
  cwd?: string
  timeoutMs?: number
  env?: Record<string, string | undefined>
  stdin?: string | Buffer
  signal?: AbortSignal
  sanitizeEnv?: boolean
  shell?: boolean
  sandboxExecutor?: unknown
  spawnFn?: typeof spawn
  /** Called with the child pid after spawn (unused while runSecureProcess is fail-closed). */
  onSpawn?: (pid: number) => void
}

export interface ProcessExecutionResult {
  exitCode: number
  stdout: string
  stderr: string
  durationMs: number
  timedOut: boolean
  error?: string
}

export class ProcessTimeoutError extends Error {
  constructor(public readonly command: string, public readonly timeoutMs: number) {
    super(`Process '${command}' timed out after ${timeoutMs}ms`)
    this.name = "ProcessTimeoutError"
  }
}

/**
 * Filter and sanitize environment variables to isolate CLI subprocesses
 * and prevent credentials, tokens, or DB passwords from leaking.
 */
export function buildSanitizedEnvironment(
  customEnv?: Record<string, string | undefined>
): NodeJS.ProcessEnv {
  const allowedKeys = new Set([
    "PATH",
    "PATHEXT",
    "SYSTEMROOT",
    "WINDIR",
    "APPDATA",
    "LOCALAPPDATA",
    "USERPROFILE",
    "HOME",
    "HOMEDRIVE",
    "HOMEPATH",
    "TEMP",
    "TMP",
    "COMSPEC",
    "SHELL",
    "TERM",
    "LANG",
    "LC_ALL",
    "NODE_ENV",
    "PUBLIC_URL",
  ])

  const sanitized: NodeJS.ProcessEnv = {
    NODE_ENV: (process.env.NODE_ENV as "development" | "production" | "test") || "development",
  }

  // Copy only allowed safe host variables
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue
    const upperKey = key.toUpperCase()

    // Explicitly reject any variable that might contain sensitive data
    if (
      upperKey.includes("TOKEN") ||
      upperKey.includes("SECRET") ||
      upperKey.includes("KEY") ||
      upperKey.includes("AUTH") ||
      upperKey.includes("PASS") ||
      upperKey.includes("COOKIE") ||
      upperKey.includes("DATABASE") ||
      upperKey.includes("CREDENTIAL") ||
      upperKey.includes("SUPERUSER")
    ) {
      continue
    }

    if (allowedKeys.has(upperKey)) {
      sanitized[key] = value
    }
  }

  // Merge custom additions if provided, but enforce allowlist and secret stripping
  if (customEnv) {
    for (const [key, value] of Object.entries(customEnv)) {
      if (value === undefined) continue
      const upperKey = key.toUpperCase()

      // Explicitly reject any variable that might contain sensitive data
      if (
        upperKey.includes("TOKEN") ||
        upperKey.includes("SECRET") ||
        upperKey.includes("KEY") ||
        upperKey.includes("AUTH") ||
        upperKey.includes("PASS") ||
        upperKey.includes("COOKIE") ||
        upperKey.includes("DATABASE") ||
        upperKey.includes("CREDENTIAL") ||
        upperKey.includes("SUPERUSER")
      ) {
        continue
      }

      // Reject arbitrary keys not in allowlist
      if (allowedKeys.has(upperKey)) {
        sanitized[key] = value
      }
    }
  }

  return sanitized
}

/**
 * Terminate a child process and all of its spawned children (tree kill).
 */
export async function terminateProcessTree(child: ChildProcess): Promise<void> {
  if (!child || child.killed || child.exitCode !== null) return

  const pid = child.pid
  if (!pid) return

  if (process.platform === "win32") {
    // Windows: taskkill /PID <pid> /T /F
    try {
      const killer = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
        windowsHide: true,
        shell: false,
      })
      await new Promise<void>((resolve) => {
        killer.on("close", () => resolve())
        killer.on("error", () => resolve())
      })
    } catch {
      try {
        child.kill("SIGKILL")
      } catch {
        // ignore
      }
    }
  } else {
    // Unix: kill process group if possible, else standard SIGKILL
    try {
      process.kill(-pid, "SIGKILL")
    } catch {
      try {
        child.kill("SIGKILL")
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Subprocess execution wrapper for AI Office.
 *
 * Fail-closed security boundary:
 * T0 established that worktree isolation, environment sanitization, and shell:false do NOT
 * constitute an OS sandbox. Host processes retain ambient access to filesystem files, user credentials,
 * and local network.
 *
 * A verified container/microVM sandbox has NOT been integrated in this repository or in T6.
 * Caller-supplied executors or boolean properties (such as isIsolated: true) do NOT prove
 * container/microVM isolation and must NEVER be trusted.
 *
 * Therefore, runSecureProcess is unconditionally fail-closed: it strictly prohibits spawning
 * processes on the host and refuses arbitrary executor delegation until an official, verified
 * container runtime boundary is established and validated.
 */
export async function runSecureProcess(
  options?: ProcessExecutionOptions
): Promise<ProcessExecutionResult> {
  void options
  throw new SandboxUnverifiedError(
    "Host process execution is blocked: verified container/executor sandbox isolation has not been integrated. " +
    "Worktree isolation, clean environment variables, and caller-provided executor flags alone do NOT establish a secure sandbox."
  )
}

/** Trusted backend-only binaries (git for worktrees). T12 adds the deploy binary. */
export const HOST_COMMAND_ALLOWLIST = ["git"] as const
export type HostBinary = (typeof HOST_COMMAND_ALLOWLIST)[number]

function resolveBinaryPath(binary: string): Promise<string> {
  const finder = process.platform === "win32" ? "where" : "which"
  return new Promise((resolve, reject) => {
    execFile(finder, [binary], { windowsHide: true }, (err, stdout) => {
      const first = stdout?.split(/\r?\n/).find((l) => l.trim())?.trim()
      if (err || !first || !path.isAbsolute(first)) {
        return reject(new Error(`Cannot resolve absolute path for '${binary}'`))
      }
      resolve(first)
    })
  })
}

/**
 * Trusted path for backend git only (separate from the fail-closed runSecureProcess):
 * allowlisted binary, absolute path, shell:false, sanitized env. Never pass user text through a shell.
 */
export async function runHostCommand(
  binary: HostBinary,
  args: string[],
  opts: { cwd: string; timeoutMs?: number; signal?: AbortSignal }
): Promise<ProcessExecutionResult> {
  if (!(HOST_COMMAND_ALLOWLIST as readonly string[]).includes(binary)) {
    throw new Error(`Host binary '${String(binary)}' is not in the allowlist`)
  }
  const exe = await resolveBinaryPath(binary)
  return spawnCapture(exe, args, opts)
}

/** Runs a JS file with the worker's own Node binary (absolute path, no shell, sanitized env). */
export function runNodeScript(
  script: string,
  args: string[],
  opts: { cwd: string; timeoutMs?: number; signal?: AbortSignal; env?: Record<string, string> }
): Promise<ProcessExecutionResult> {
  return spawnCapture(process.execPath, [script, ...args], opts)
}

function spawnCapture(
  exe: string,
  args: string[],
  opts: { cwd: string; timeoutMs?: number; signal?: AbortSignal; env?: Record<string, string> }
): Promise<ProcessExecutionResult> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_PROCESS_TIMEOUT_MS
  const started = Date.now()

  return new Promise((resolve) => {
    const child = spawn(exe, args, {
      cwd: opts.cwd,
      env: { ...buildSanitizedEnvironment(), ...opts.env },
      shell: false,
      windowsHide: true,
    })
    let stdout = ""
    let stderr = ""
    let timedOut = false
    let settled = false
    child.stdout?.on("data", (d) => (stdout += d))
    child.stderr?.on("data", (d) => (stderr += d))

    const timer = setTimeout(() => {
      timedOut = true
      void terminateProcessTree(child)
    }, timeoutMs)
    const onAbort = () => void terminateProcessTree(child)
    opts.signal?.addEventListener("abort", onAbort, { once: true })
    if (opts.signal?.aborted) onAbort()

    const finish = (exitCode: number, error?: string) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      opts.signal?.removeEventListener("abort", onAbort)
      resolve({ exitCode, stdout, stderr, durationMs: Date.now() - started, timedOut, error })
    }
    child.on("error", (e) => finish(-1, e.message))
    child.on("close", (code) => finish(code ?? -1))
  })
}

export type HostCommandRunner = typeof runHostCommand

/** Absolute deploy binaries allowed to run. Empty until decision D11 names them: deploys fail closed. */
export const DEPLOY_BINARY_ALLOWLIST: readonly string[] = []

export class DeployBinaryNotAllowedError extends Error {
  constructor(binary: string) {
    super(`Deploy binary '${binary}' is not an allowlisted absolute path (deploy not configured)`)
    this.name = "DeployBinaryNotAllowedError"
  }
}

export function assertDeployBinaryAllowed(binary: string, allowlist: readonly string[] = DEPLOY_BINARY_ALLOWLIST): void {
  if (!path.isAbsolute(binary) || !allowlist.includes(binary)) throw new DeployBinaryNotAllowedError(binary)
}

export type DeployCommandRunner = (
  argv: string[],
  opts: { cwd: string; timeoutMs?: number; signal?: AbortSignal; env?: Record<string, string> }
) => Promise<ProcessExecutionResult>

/** Real deploy runner: argv[0] must be an allowlisted absolute path; shell:false, sanitized env. */
export const runDeployCommand: DeployCommandRunner = async (argv, opts) => {
  assertDeployBinaryAllowed(argv[0] ?? "")
  return spawnCapture(argv[0], argv.slice(1), opts)
}

export interface AgentRunPidStore {
  aiOfficeAgentRun: {
    findUnique: (args: { where: { id: string } }) => Promise<{ status: string; pid: number | null } | null>
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM"
  }
}

/**
 * Kills the process tree of an agent run, only if the row is still running and owns a pid.
 * "kill_failed" means the process is still alive after the attempt.
 */
export async function killOwnedProcessTree(
  db: AgentRunPidStore,
  agentRunId: string
): Promise<"killed" | "not_running" | "not_owned" | "kill_failed"> {
  const row = await db.aiOfficeAgentRun.findUnique({ where: { id: agentRunId } })
  if (!row) return "not_owned"
  if (row.status !== "running" || row.pid == null) return "not_running"
  const pid = row.pid

  try {
    if (process.platform === "win32") {
      await new Promise<void>((resolve, reject) => {
        const k = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, shell: false })
        k.on("close", () => resolve())
        k.on("error", reject)
      })
    } else {
      try {
        process.kill(-pid, "SIGKILL")
      } catch {
        process.kill(pid, "SIGKILL") // not a group leader
      }
    }
  } catch {
    // fall through to the liveness check
  }
  return isAlive(pid) ? "kill_failed" : "killed"
}
