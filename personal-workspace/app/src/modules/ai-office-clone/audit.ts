import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { type PrismaTransactionClient } from "./events"
import { type AuditLogEntry } from "./types"

export interface RecordAuditLogParams {
  actor: string
  action: string
  target: string
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
}

export function formatAuditLogRecord(row: {
  id: string
  actor: string
  action: string
  target: string
  before: unknown
  after: unknown
  createdAt: Date
}): AuditLogEntry {
  return {
    id: row.id,
    actor: row.actor,
    action: row.action,
    target: row.target,
    before:
      typeof row.before === "object" && row.before !== null
        ? (row.before as Record<string, unknown>)
        : null,
    after:
      typeof row.after === "object" && row.after !== null
        ? (row.after as Record<string, unknown>)
        : null,
    createdAt: row.createdAt,
  }
}

/**
 * Append-only audit logger. Records an audit entry in the same transaction.
 * Does not permit update or deletion.
 */
export async function recordAuditLog(
  tx: PrismaTransactionClient,
  params: RecordAuditLogParams
): Promise<AuditLogEntry> {
  const beforeJson = (params.before ?? Prisma.DbNull) as Prisma.InputJsonValue
  const afterJson = (params.after ?? Prisma.DbNull) as Prisma.InputJsonValue

  const created = await tx.aiOfficeCloneAuditLog.create({
    data: {
      actor: params.actor,
      action: params.action,
      target: params.target,
      before: beforeJson,
      after: afterJson,
    },
  })

  return formatAuditLogRecord(created)
}

export async function listAuditLogs(params?: {
  target?: string
  action?: string
  limit?: number
}): Promise<AuditLogEntry[]> {
  const where: Prisma.AiOfficeCloneAuditLogWhereInput = {}
  if (params?.target) where.target = params.target
  if (params?.action) where.action = params.action

  const rows = await prisma.aiOfficeCloneAuditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: params?.limit ?? 100,
  })

  return rows.map(formatAuditLogRecord)
}
