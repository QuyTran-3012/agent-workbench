import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import { type PrismaClient } from "@/generated/prisma/client"
import {
  DEFAULT_ARTIFACTS_ROOT,
  assertSafeArtifactPath,
  assertNoSymlinks,
} from "./artifacts"
import { isTerminalTaskState } from "./state-machine"
import { type TaskState } from "./types"

export interface RetentionItem {
  taskId: string
  taskRunId?: string
  filePath: string
  relativePath: string
  sizeBytes?: number
  reason: string
}

export interface PlanRetentionOptions {
  artifactsRoot?: string
  now?: Date
  keepDays?: number
}

export interface ApplyRetentionOptions {
  confirm: boolean
  artifactsRoot?: string
}

export interface ApplyRetentionResult {
  deletedCount: number
  freedBytes: number
  items: RetentionItem[]
}

/**
 * Plans log artifact cleanup for terminal tasks older than keepDays.
 * Strictly adheres to safety constraints:
 * - Only selects stdout.log and stderr.log under runs/RUN-* directories.
 * - Never touches running/active tasks.
 * - Never touches artifacts or tasks referenced by approvals, releases, or handoffs.
 * - Rejects any symlinked or path-traversal candidates.
 * - Never deletes event or audit log records.
 */
export async function planRetention(
  db: PrismaClient,
  options?: PlanRetentionOptions
): Promise<RetentionItem[]> {
  const artifactsRoot = options?.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT
  const now = options?.now ?? new Date()
  const keepDays = options?.keepDays ?? 30
  const cutoff = new Date(now.getTime() - keepDays * 24 * 60 * 60 * 1000)

  if (!fs.existsSync(artifactsRoot)) {
    return []
  }

  // 1. Fetch all terminal tasks
  const tasks = await db.aiOfficeCloneTask.findMany({
    where: {
      state: { in: ["COMPLETED", "CANCELLED"] },
      updatedAt: { lt: cutoff },
    },
    select: { id: true, state: true, updatedAt: true },
  })

  // 2. Fetch protected references (approvals, releases, handoffs)
  const [approvals, releases, handoffs] = await Promise.all([
    db.aiOfficeCloneApproval.findMany({ select: { targetId: true, taskIds: true } }),
    db.aiOfficeCloneRelease.findMany({ select: { taskId: true } }),
    db.aiOfficeCloneHandoff.findMany({ select: { taskId: true, artifacts: true } }),
  ])

  const protectedTaskIds = new Set<string>()
  const protectedArtifacts = new Set<string>()

  for (const app of approvals) {
    if (app.targetId) protectedTaskIds.add(app.targetId)
    if (Array.isArray(app.taskIds)) {
      for (const tid of app.taskIds) {
        if (typeof tid === "string") protectedTaskIds.add(tid)
      }
    }
  }

  for (const rel of releases) {
    if (rel.taskId) protectedTaskIds.add(rel.taskId)
  }

  for (const ho of handoffs) {
    if (ho.taskId) protectedTaskIds.add(ho.taskId)
    if (Array.isArray(ho.artifacts)) {
      for (const art of ho.artifacts) {
        if (typeof art === "string") protectedArtifacts.add(art)
        else if (art && typeof art === "object" && "path" in art && typeof art.path === "string") {
          protectedArtifacts.add(art.path)
        }
      }
    }
  }

  // Filter tasks that are strictly terminal, older than cutoff, and not referenced by approvals/releases/handoffs
  const candidateTasks = tasks.filter((t) => {
    if (!isTerminalTaskState(t.state as TaskState)) return false
    if (t.updatedAt >= cutoff) return false
    if (protectedTaskIds.has(t.id)) return false
    return true
  })

  const candidateTaskIds = new Set(candidateTasks.map((t) => t.id))
  const plannedItems: RetentionItem[] = []

  // Helper to scan a task directory for runs/RUN-*/{stdout,stderr}.log
  async function scanDirectoryForLogs(taskDir: string, taskId: string): Promise<void> {
    const runsDir = path.join(taskDir, "runs")
    if (!fs.existsSync(runsDir)) return

    try {
      await assertNoSymlinks(runsDir, artifactsRoot)
    } catch {
      return
    }

    const runEntries = await fs.promises.readdir(runsDir, { withFileTypes: true })
    for (const runEntry of runEntries) {
      if (!runEntry.isDirectory() || !runEntry.name.startsWith("RUN-")) {
        continue
      }

      const runDir = path.join(runsDir, runEntry.name)
      try {
        await assertNoSymlinks(runDir, artifactsRoot)
      } catch {
        continue
      }

      const logFiles = ["stdout.log", "stderr.log"]
      for (const logFile of logFiles) {
        const fullPath = path.join(runDir, logFile)
        if (!fs.existsSync(fullPath)) continue

        try {
          const relativePath = path.relative(artifactsRoot, fullPath).replace(/\\/g, "/")
          // Check safety and symlinks
          assertSafeArtifactPath(artifactsRoot, relativePath)
          await assertNoSymlinks(fullPath, artifactsRoot)

          if (protectedArtifacts.has(relativePath) || protectedArtifacts.has(logFile)) {
            continue
          }

          const stats = await fs.promises.lstat(fullPath)
          if (stats.isSymbolicLink() || !stats.isFile()) {
            continue
          }

          plannedItems.push({
            taskId,
            taskRunId: runEntry.name,
            filePath: fullPath,
            relativePath,
            sizeBytes: stats.size,
            reason: "old_terminal_task_run_log",
          })
        } catch {
          // Ignore unsafe or symlinked paths
        }
      }
    }
  }

  for (const taskId of candidateTaskIds) {
    const taskDir = path.join(artifactsRoot, taskId)
    if (fs.existsSync(taskDir)) {
      await scanDirectoryForLogs(taskDir, taskId)
    }
  }

  return plannedItems
}

/**
 * Applies retention by deleting the planned items.
 * Strictly requires options.confirm === true to execute deletions.
 */
export async function applyRetention(
  items: RetentionItem[],
  options: ApplyRetentionOptions
): Promise<ApplyRetentionResult> {
  if (!options || options.confirm !== true) {
    throw new Error(
      "Confirmation required: applyRetention must be called with { confirm: true }"
    )
  }

  const artifactsRoot = options.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT
  const resolvedRoot = path.resolve(artifactsRoot)

  let deletedCount = 0
  let freedBytes = 0

  for (const item of items) {
    try {
      if (!fs.existsSync(item.filePath)) {
        continue
      }

      // Re-check with lstat (not stat) to avoid following symlinks
      const stats = await fs.promises.lstat(item.filePath).catch(() => null)
      if (!stats) continue

      // Ignore if it is a symbolic link or not a regular file
      if (stats.isSymbolicLink() || !stats.isFile()) {
        continue
      }

      // Ensure realpath is still within resolvedRoot
      const real = await fs.promises.realpath(item.filePath).catch(() => null)
      if (!real) continue
      const relative = path.relative(resolvedRoot, real)
      if (relative.startsWith("..") || path.isAbsolute(relative)) {
        continue
      }

      await fs.promises.unlink(item.filePath)
      deletedCount++
      freedBytes += stats.size
    } catch (err) {
      console.warn(`[retention] Failed to delete file ${item.filePath}:`, err)
    }
  }

  return {
    deletedCount,
    freedBytes,
    items,
  }
}
