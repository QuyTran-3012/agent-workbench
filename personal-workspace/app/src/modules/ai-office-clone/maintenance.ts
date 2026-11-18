import "server-only"

import { type PrismaClient } from "@/generated/prisma/client"
import { recordAuditLog } from "./audit"
import { planRetention, type RetentionItem } from "./retention"

export const AI_OFFICE_CLONE_MAINTENANCE_QUEUE = "ai-office-clone-maintenance"

export interface MaintenanceJobPayload {
  payloadVersion: 1
  jobId: string
  createdAt: string
  action: "retention_dry_run"
}

export interface MaintenanceJobResult {
  plannedCount: number
  items: RetentionItem[]
  auditLogId?: string
}

/**
 * Executes a maintenance pass for AI Office Clone.
 * In accordance with system policy, maintenance jobs ONLY perform dry-run retention planning
 * and record the audit log of planned actions without deleting files.
 */
export async function runMaintenancePass(
  db: PrismaClient,
  options?: {
    artifactsRoot?: string
    now?: Date
    keepDays?: number
  }
): Promise<MaintenanceJobResult> {
  const items = await planRetention(db, options)

  const auditParams = {
    actor: "system",
    action: "maintenance.retention_dry_run",
    target: "retention",
    after: {
      dryRun: true,
      plannedCount: items.length,
      items: items.map((i) => ({
        taskId: i.taskId,
        taskRunId: i.taskRunId,
        relativePath: i.relativePath,
        sizeBytes: i.sizeBytes,
      })),
    },
  }

  const entry = await recordAuditLog(db, auditParams)

  return {
    plannedCount: items.length,
    items,
    auditLogId: entry?.id,
  }
}
