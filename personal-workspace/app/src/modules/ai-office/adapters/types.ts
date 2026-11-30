import type { PermissionSnapshot } from "../execution-permissions"
import type { ValidCli } from "../roles"
import type { ErrorKind } from "../types"
import type { CliUsage } from "./usage"

export const EXECUTION_STAGES = [
  "implementation",
  "verification",
  "security",
  "browser-qa",
  "final-review",
  "git",
] as const
export type ExecutionStage = (typeof EXECUTION_STAGES)[number]

export interface StageRunRequest {
  taskId: string
  taskRunId: string
  agentRunId: string
  stage: string
  role: string
  cli: ValidCli
  model?: string
  effort?: string
  cwd: string
  /** File holding the prompt; it is piped via stdin, never put in argv. */
  promptFile: string
  outputDir: string
  /** Private directory of input copies for this agent run. */
  contextDir?: string
  /** Backend-owned authorization; it does not imply native CLI filesystem/network isolation. */
  permissionSnapshot?: PermissionSnapshot
  timeoutMs: number
  signal: AbortSignal
  /** Called once with the child pid right after spawn, so the caller can record it for kill/pause/cancel. */
  onSpawn?: (pid: number) => void
}

export interface StageRunOutcome {
  exitCode: number
  timedOut: boolean
  pid?: number
  sessionId?: string
  errorKind?: ErrorKind
  failureDetail?: string
  stdoutTail: string
  usage?: CliUsage | null
}

export type StageRunner = (req: StageRunRequest) => Promise<StageRunOutcome>

export const STDOUT_TAIL_MAX = 4000
export const tailOf = (s: string): string => s.slice(-STDOUT_TAIL_MAX)
