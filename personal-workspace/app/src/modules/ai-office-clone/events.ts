import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { type EventRecord, type EventType } from "./types"

export const NOTIFY_CHANNEL = "ai_office_clone"

export type PrismaTransactionClient = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0]

export interface CreateEventParams {
  projectId: string
  requestId?: string | null
  taskId?: string | null
  runId?: string | null
  type: EventType | string
  payload?: Record<string, unknown>
}

/**
 * Format a raw database event row so BigInt id is safely represented as a string.
 */
export function formatEventRecord(row: {
  id: bigint | number | string
  projectId: string
  requestId: string | null
  taskId: string | null
  runId: string | null
  type: string
  payload: unknown
  createdAt: Date
}): EventRecord {
  return {
    id: row.id.toString(),
    projectId: row.projectId,
    requestId: row.requestId,
    taskId: row.taskId,
    runId: row.runId,
    type: row.type,
    payload:
      typeof row.payload === "object" && row.payload !== null
        ? (row.payload as Record<string, unknown>)
        : {},
    createdAt: row.createdAt,
  }
}

/**
 * Inserts an event in the event store within a transaction, and queues a pg_notify
 * on the 'ai_office_clone' channel. Notification fires when the transaction commits.
 */
export async function recordEvent(
  tx: PrismaTransactionClient,
  params: CreateEventParams
): Promise<EventRecord> {
  const payloadValue = (params.payload ?? {}) as Prisma.InputJsonValue

  const created = await tx.aiOfficeCloneEvent.create({
    data: {
      projectId: params.projectId,
      requestId: params.requestId ?? null,
      taskId: params.taskId ?? null,
      runId: params.runId ?? null,
      type: params.type,
      payload: payloadValue,
    },
  })

  // Safe notification string payload: includes event ID, projectId, taskId, type
  const notifyMessage = JSON.stringify({
    id: created.id.toString(),
    projectId: created.projectId,
    taskId: created.taskId,
    type: created.type,
  })

  // Use pg_notify in SQL: only delivers if tx commits successfully
  await tx.$executeRaw`SELECT pg_notify(${NOTIFY_CHANNEL}, ${notifyMessage})`

  return formatEventRecord(created)
}

/**
 * Query events for a project after a specific event ID for SSE replay.
 * Optionally filters by taskId directly in the database to prevent cursor stalling.
 */
export async function getEventsAfter(
  projectId: string,
  afterId?: bigint | string | null,
  limit = 100,
  taskId?: string | null
): Promise<EventRecord[]> {
  const where: Prisma.AiOfficeCloneEventWhereInput = {
    projectId,
  }

  if (taskId) {
    where.taskId = taskId
  }

  if (afterId !== undefined && afterId !== null) {
    const parsedId = typeof afterId === "bigint" ? afterId : BigInt(afterId)
    where.id = { gt: parsedId }
  }

  const rows = await prisma.aiOfficeCloneEvent.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit,
  })

  return rows.map(formatEventRecord)
}

/**
 * Query task-specific event history.
 */
export async function getTaskEvents(
  taskId: string,
  afterId?: bigint | string | null,
  limit = 100
): Promise<EventRecord[]> {
  const where: Prisma.AiOfficeCloneEventWhereInput = {
    taskId,
  }

  if (afterId !== undefined && afterId !== null) {
    const parsedId = typeof afterId === "bigint" ? afterId : BigInt(afterId)
    where.id = { gt: parsedId }
  }

  const rows = await prisma.aiOfficeCloneEvent.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit,
  })

  return rows.map(formatEventRecord)
}
