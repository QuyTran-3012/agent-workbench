import "server-only"

import fs from "node:fs"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  runSecureProcess,
  type HostCommandRunner,
  type ProcessExecutionOptions,
  type ProcessExecutionResult,
} from "./process"

export interface GraphFs {
  existsSync: (targetPath: string) => boolean
  readFileSync?: (targetPath: string, encoding: BufferEncoding) => string
}

const defaultFs: GraphFs = {
  existsSync: fs.existsSync,
  readFileSync: fs.readFileSync,
}

export interface GraphInfo {
  available: boolean
  commit?: string
  wrapperPath?: string
}

export const GRAPH_ENABLED_STAGES = new Set<string>([
  "requirements",
  "architecture",
  "planning",
  "implementation",
  "final-review",
])

export function isGraphStage(stage: string): boolean {
  return GRAPH_ENABLED_STAGES.has(stage)
}

/** The wrapper script is chosen by its extension: .ps1 runs in PowerShell (Windows), anything else in bash. */
function wrapperCommand(wrapperPath: string): { command: string; args: string[] } {
  return wrapperPath.endsWith(".ps1")
    ? { command: "powershell", args: ["-NoProfile", "-File", wrapperPath] }
    : { command: "bash", args: [wrapperPath] }
}

/**
 * Detects whether graphify is available for the given repository checkout.
 * Available only when both graphify-out/graph.json and the wrapper exist
 * (tools/graphify.ps1 on Windows, tools/graphify.sh elsewhere).
 * The commit is parsed from graphify-out/GRAPH_REPORT.md ("Built from commit <sha>").
 */
export function detectGraph(
  mainRepoDir: string,
  fsDeps: GraphFs = defaultFs,
  platform: NodeJS.Platform = process.platform
): GraphInfo {
  if (!mainRepoDir || typeof mainRepoDir !== "string") {
    return { available: false }
  }

  const graphJsonPath = path.join(mainRepoDir, "graphify-out", "graph.json")
  const wrapperPath = path.join(
    mainRepoDir,
    "tools",
    platform === "win32" ? "graphify.ps1" : "graphify.sh"
  )
  const reportPath = path.join(mainRepoDir, "graphify-out", "GRAPH_REPORT.md")

  if (!fsDeps.existsSync(graphJsonPath) || !fsDeps.existsSync(wrapperPath)) {
    return { available: false }
  }

  let commit: string | undefined
  if (fsDeps.existsSync(reportPath) && typeof fsDeps.readFileSync === "function") {
    try {
      const content = fsDeps.readFileSync(reportPath, "utf-8")
      const match = content.match(/Built from commit:?\s*`?([a-zA-Z0-9]+)`?/i)
      if (match) {
        commit = match[1]
      }
    } catch {
      // Ignore read errors; commit remains undefined
    }
  }

  return {
    available: true,
    commit,
    wrapperPath,
  }
}

/**
 * Returns prompt guidance lines directing agents to query graphify before opening source files.
 * Returns empty array when graphify is unavailable.
 */
export function graphPromptLines(info: GraphInfo): string[] {
  if (!info.available || !info.wrapperPath) {
    return []
  }

  const sha = info.commit ?? "unknown"
  const { command, args } = wrapperCommand(info.wrapperPath)
  return [
    `Before reading source files, run: ${[command, ...args].join(" ")} query "<question>"`,
    `(also: path "<A>" "<B>", explain "<concept>"). Graph built from commit ${sha}; it is a map only, read the real file before editing. Never run graphify update.`,
  ]
}

export function isCommitMatch(reportCommit?: string, headCommit?: string): boolean {
  if (!reportCommit || !headCommit) return false
  const r = reportCommit.trim().toLowerCase()
  const h = headCommit.trim().toLowerCase()
  return h === r || h.startsWith(r) || r.startsWith(h)
}

export interface UpdateGraphBeforePlanningParams {
  mainRepoDir: string
  info: GraphInfo
  db?: PrismaClient
  run?: HostCommandRunner
  runProcess?: (options: ProcessExecutionOptions) => Promise<ProcessExecutionResult>
  signal?: AbortSignal
  fsDeps?: GraphFs
  emitWarning?: (reason: string) => Promise<void>
}

/**
 * Runs graphify update before planning when report commit != git rev-parse HEAD.
 * Guarded by a Postgres advisory lock (or unblocked if lock unsupported).
 * Failure never blocks: emits a warning event and continues with the old graph.
 */
export async function updateGraphBeforePlanning(
  params: UpdateGraphBeforePlanningParams
): Promise<GraphInfo> {
  const { mainRepoDir, info, db, run, runProcess = runSecureProcess, signal, fsDeps, emitWarning } = params

  if (!info.available || !info.wrapperPath) {
    return info
  }

  // 1. Check HEAD commit via git rev-parse HEAD
  let headCommit: string | undefined
  try {
    if (run) {
      const res = await run("git", ["rev-parse", "HEAD"], { cwd: mainRepoDir, signal })
      if (res.exitCode === 0) {
        headCommit = res.stdout.trim()
      }
    } else {
      const res = await runProcess({
        command: "git",
        args: ["rev-parse", "HEAD"],
        cwd: mainRepoDir,
        signal,
      })
      if (res.exitCode === 0) {
        headCommit = res.stdout.trim()
      }
    }
  } catch {
    // If git fails, continue with update check or skip
  }

  // If headCommit is known and matches the report commit, skip update
  if (headCommit && isCommitMatch(info.commit, headCommit)) {
    return info
  }

  // 2. Perform update guarded by Postgres advisory lock if db client supports it
  const lockKey = `graphify-update-${mainRepoDir}`
  const toolsDirParent = path.dirname(path.dirname(info.wrapperPath))

  const doUpdate = async (): Promise<void> => {
    // Another job may have updated while we waited for the lock.
    if (headCommit && isCommitMatch(detectGraph(mainRepoDir, fsDeps).commit, headCommit)) return
    const wrapper = wrapperCommand(info.wrapperPath!)
    const updateRes = await runProcess({
      command: wrapper.command,
      args: [...wrapper.args, "update", "."],
      cwd: toolsDirParent,
      timeoutMs: 180_000,
      signal,
    })

    if (updateRes.exitCode !== 0) {
      const detail = (updateRes.stderr || updateRes.stdout || `exit code ${updateRes.exitCode}`).trim()
      throw new Error(`graphify update failed (${updateRes.exitCode}): ${detail}`)
    }
  }

  try {
    if (db && typeof db.$transaction === "function" && typeof db.$executeRaw === "function") {
      await db.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`
          await doUpdate()
        },
        { timeout: 180_000, maxWait: 30_000 }
      )
    } else {
      await doUpdate()
    }

    // Refresh graph info after successful update
    const refreshed = detectGraph(mainRepoDir, fsDeps)
    return refreshed.available ? refreshed : info
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    if (emitWarning) {
      try {
        await emitWarning(`Graph update failed: ${reason}`)
      } catch {
        // Warning emission must never crash planning
      }
    }
    return info
  }
}
