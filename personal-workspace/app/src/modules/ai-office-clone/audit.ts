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

export interface ListAuditLogsParams {
  target?: string
  action?: string
  actor?: string
  projectId?: string
  from?: Date | string
  to?: Date | string
  cursor?: string
  limit?: number
}

export async function listAuditLogs(params?: ListAuditLogsParams): Promise<AuditLogEntry[]> {
  const where: Prisma.AiOfficeCloneAuditLogWhereInput = {}
  if (params?.target) where.target = params.target
  if (params?.action) where.action = params.action
  if (params?.actor) where.actor = params.actor

  if (params?.from || params?.to) {
    where.createdAt = {}
    if (params.from) {
      where.createdAt.gte = new Date(params.from)
    }
    if (params.to) {
      where.createdAt.lte = new Date(params.to)
    }
  }

  if (params?.projectId) {
    // Collect entities belonging to this project
    try {
      const [tasks, requests, plans] = await Promise.all([
        prisma.aiOfficeCloneTask.findMany({
          where: { projectId: params.projectId },
          select: { id: true },
        }),
        prisma.aiOfficeCloneRequest.findMany({
          where: { projectId: params.projectId },
          select: { id: true },
        }),
        prisma.aiOfficeClonePlan.findMany({
          where: { request: { projectId: params.projectId } },
          select: { id: true },
        }),
      ])

      const targetIds = [
        params.projectId,
        ...tasks.map((t) => t.id),
        ...requests.map((r) => r.id),
        ...plans.map((p) => p.id),
      ]

      where.OR = [
        { target: { in: targetIds } },
        { after: { path: ["projectId"], equals: params.projectId } },
      ]
    } catch {
      where.target = params.projectId
    }
  }

  const findManyArgs: Prisma.AiOfficeCloneAuditLogFindManyArgs = {
    where,
    orderBy: { createdAt: "desc" },
    take: params?.limit ?? 100,
  }

  if (params?.cursor) {
    findManyArgs.cursor = { id: params.cursor }
    findManyArgs.skip = 1
  }

  const rows = await prisma.aiOfficeCloneAuditLog.findMany(findManyArgs)

  return rows.map(formatAuditLogRecord)
}
