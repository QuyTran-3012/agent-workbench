import "server-only"

import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { redactSecrets } from "@/modules/ai-office/adapters/claude"
import { prisma } from "@/server/db"
import {
  ALL_WORKERS_ID,
  OPS_AGENT_ID,
  SERVICES,
  getService,
  isActionAllowed,
  isValidLines,
} from "./registry"
import type { StatusRow } from "./status"
import type {
  CommandStatus,
  CommandView,
  OpsAction,
  RuntimeSnapshot,
  ServiceState,
  ServiceStatusView,
} from "./types"

export type OpsDatabaseClient = PrismaClient | Prisma.TransactionClient

export class OpsValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "OpsValidationError"
  }
}

export class OpsBusyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "OpsBusyError"
  }
}

export const AGENT_STALE_MS = 15_000

function coveredByAllWorkers(serviceId: string): boolean {
  const def = getService(serviceId)
  return def?.group === "worker" || serviceId === "ai-office"
}

export function truncateOutput(s: string, maxBytes = 256 * 1024): string {
  const buf = Buffer.from(s, "utf8")
  if (buf.byteLength <= maxBytes) {
    return s
  }
  let start = buf.byteLength - maxBytes
  while (start < buf.byteLength && (buf[start] & 0xc0) === 0x80) {
    start++
  }
  return `[...truncated]\n${buf.subarray(start).toString("utf8")}`
}

export function toCommandView(row: {
  id: string
  serviceId: string
  action: string
  lines: number | null
  status: string
  requestedAt: Date | string
  startedAt: Date | string | null
  finishedAt: Date | string | null
  output: string | null
  error: string | null
}): CommandView {
  const toIso = (d: Date | string | null): string | null => {
    if (!d) return null
    return d instanceof Date ? d.toISOString() : new Date(d).toISOString()
  }

  return {
    id: row.id,
    serviceId: row.serviceId,
    action: row.action as OpsAction,
    lines: row.lines,
    status: row.status as CommandStatus,
    requestedAt: toIso(row.requestedAt)!,
    startedAt: toIso(row.startedAt),
    finishedAt: toIso(row.finishedAt),
    output: row.output,
    error: row.error,
  }
}

export function toServiceStatusView(row: {
  serviceId: string
  state: string
  detail: string | null
  startedAt: Date | string | null
  restartCount: number | null
  exitCode: number | null
  updatedAt: Date | string | null
}): ServiceStatusView {
  const toIso = (d: Date | string | null): string | null => {
    if (!d) return null
    return d instanceof Date ? d.toISOString() : new Date(d).toISOString()
  }

  return {
    serviceId: row.serviceId,
    state: row.state as ServiceState,
    detail: row.detail,
    startedAt: toIso(row.startedAt),
    restartCount: row.restartCount,
    exitCode: row.exitCode,
    updatedAt: toIso(row.updatedAt),
  }
}

export async function createCommand(
  input: {
    serviceId: string
    action: string
    lines?: number | null
    requestedBy: string
  },
  db: OpsDatabaseClient = prisma
): Promise<CommandView> {
  if (!isActionAllowed(input.serviceId, input.action)) {
    throw new OpsValidationError(
      `Action "${input.action}" is not allowed for service "${input.serviceId}"`
    )
  }

  if (input.action === "logs") {
    if (
      input.lines !== undefined &&
      input.lines !== null &&
      !isValidLines(input.lines)
    ) {
      throw new OpsValidationError(
        `Invalid lines value "${input.lines}". Allowed: 200, 500, 1000`
      )
    }

    const linesToStore = input.lines ?? 200
    const created = await db.opsCommand.create({
      data: {
        serviceId: input.serviceId,
        action: input.action,
        lines: linesToStore,
        status: "queued",
        requestedBy: input.requestedBy,
      },
    })
    return toCommandView(created)
  }

  const runWithAdvisoryLock = async (
    tx: Prisma.TransactionClient
  ): Promise<CommandView> => {
    // One lock for every mutating command, so all-workers and a single worker cannot race.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ops_commands:mutating'))`

    const busy =
      input.serviceId === ALL_WORKERS_ID
        ? await tx.opsCommand.findFirst({
            where: {
              status: { in: ["queued", "running"] },
              action: { not: "logs" },
            },
          })
        : await tx.opsCommand.findFirst({
            where: {
              serviceId: { in: coveredByAllWorkers(input.serviceId) ? [input.serviceId, ALL_WORKERS_ID] : [input.serviceId] },
              status: { in: ["queued", "running"] },
              action: { not: "logs" },
            },
          })

    if (busy) {
      throw new OpsBusyError(
        `Service "${input.serviceId}" is busy with command "${busy.id}" (${busy.action}, ${busy.status})`
      )
    }

    const created = await tx.opsCommand.create({
      data: {
        serviceId: input.serviceId,
        action: input.action,
        lines: null,
        status: "queued",
        requestedBy: input.requestedBy,
      },
    })
    return toCommandView(created)
  }

  if (
    "$transaction" in db &&
    typeof (db as PrismaClient).$transaction === "function"
  ) {
    return await (db as PrismaClient).$transaction(async (tx) => {
      return await runWithAdvisoryLock(tx)
    })
  }

  return await runWithAdvisoryLock(db as Prisma.TransactionClient)
}

export async function claimNextCommand(
  db: OpsDatabaseClient = prisma
): Promise<CommandView | null> {
  const rows = await db.$queryRaw<
    Array<{
      id: string
      service_id: string
      action: string
      lines: number | null
      status: string
      requested_by: string
      requested_at: Date | string
      started_at: Date | string | null
      finished_at: Date | string | null
      output: string | null
      error: string | null
    }>
  >`
    UPDATE ops_commands
    SET status = 'running', started_at = now()
    WHERE id = (
      SELECT id FROM ops_commands
      WHERE status = 'queued'
      ORDER BY requested_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  `

  if (!rows || rows.length === 0) {
    return null
  }

  const r = rows[0]
  return toCommandView({
    id: r.id,
    serviceId: r.service_id,
    action: r.action,
    lines: r.lines,
    status: r.status,
    requestedAt: r.requested_at,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    output: r.output,
    error: r.error,
  })
}

export async function finishCommand(
  id: string,
  result: { ok: boolean; output: string; error?: string | null },
  db: OpsDatabaseClient = prisma
): Promise<CommandView> {
  const now = new Date()
  const sanitizedOutput = truncateOutput(redactSecrets(result.output))
  const sanitizedError = result.error ? redactSecrets(result.error) : null
  const status: CommandStatus = result.ok ? "succeeded" : "failed"

  const updated = await db.opsCommand.update({
    where: { id },
    data: {
      status,
      finishedAt: now,
      output: sanitizedOutput,
      error: sanitizedError,
    },
  })

  return toCommandView(updated)
}

export async function expireStaleCommands(
  now: Date,
  db: OpsDatabaseClient = prisma
): Promise<number> {
  const cutoff = new Date(now.getTime() - 60_000)
  const res = await db.opsCommand.updateMany({
    where: {
      status: "queued",
      requestedAt: { lt: cutoff },
    },
    data: {
      status: "expired",
      finishedAt: now,
      error: "agent did not pick up the command",
    },
  })
  return res.count
}

export async function cleanupOldCommands(
  now: Date,
  db: OpsDatabaseClient = prisma
): Promise<number> {
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)

  const res = await db.opsCommand.deleteMany({
    where: {
      status: { in: ["succeeded", "failed", "expired"] },
      OR: [
        {
          action: "logs",
          finishedAt: { lt: oneHourAgo },
        },
        {
          action: { not: "logs" },
          finishedAt: { lt: ninetyDaysAgo },
        },
      ],
    },
  })
  return res.count
}

export async function upsertStatuses(
  rows: Map<string, StatusRow>,
  now: Date,
  db: OpsDatabaseClient = prisma
): Promise<void> {
  for (const [serviceId, row] of rows.entries()) {
    await db.opsServiceStatus.upsert({
      where: { serviceId },
      create: {
        serviceId,
        state: row.state,
        detail: row.detail,
        startedAt: row.startedAt,
        restartCount: row.restartCount,
        exitCode: row.exitCode,
        updatedAt: now,
      },
      update: {
        state: row.state,
        detail: row.detail,
        startedAt: row.startedAt,
        restartCount: row.restartCount,
        exitCode: row.exitCode,
        updatedAt: now,
      },
    })
  }
}

export async function touchAgentHeartbeat(
  now: Date,
  db: OpsDatabaseClient = prisma
): Promise<void> {
  await db.opsServiceStatus.upsert({
    where: { serviceId: OPS_AGENT_ID },
    create: {
      serviceId: OPS_AGENT_ID,
      state: "running",
      detail: null,
      startedAt: now,
      restartCount: null,
      exitCode: null,
      updatedAt: now,
    },
    update: {
      state: "running",
      updatedAt: now,
    },
  })
}

export async function getRuntimeSnapshot(
  now: Date,
  db: OpsDatabaseClient = prisma
): Promise<RuntimeSnapshot> {
  const [statuses, pendingCommands] = await Promise.all([
    db.opsServiceStatus.findMany(),
    db.opsCommand.findMany({
      where: {
        status: { in: ["queued", "running"] },
        action: { not: "logs" },
      },
      orderBy: { requestedAt: "desc" },
    }),
  ])

  const statusMap = new Map<string, (typeof statuses)[number]>()
  for (const s of statuses) {
    statusMap.set(s.serviceId, s)
  }

  const pendingMap = new Map<string, (typeof pendingCommands)[number]>()
  for (const cmd of pendingCommands) {
    if (!pendingMap.has(cmd.serviceId)) {
      pendingMap.set(cmd.serviceId, cmd)
    }
  }

  const agentRow = statusMap.get(OPS_AGENT_ID)
  const agentLastSeenAt = agentRow?.updatedAt
    ? agentRow.updatedAt.toISOString()
    : null
  const agentStale =
    !agentRow || now.getTime() - agentRow.updatedAt.getTime() > AGENT_STALE_MS

  const services = SERVICES.map((def) => {
    const sRow = statusMap.get(def.id)
    const pCmd = pendingMap.get(def.id)
    return {
      def,
      status: sRow ? toServiceStatusView(sRow) : null,
      pending: pCmd ? toCommandView(pCmd) : null,
    }
  })

  return {
    services,
    agent: {
      lastSeenAt: agentLastSeenAt,
      stale: agentStale,
    },
    generatedAt: now.toISOString(),
  }
}

export async function getCommand(
  id: string,
  db: OpsDatabaseClient = prisma
): Promise<CommandView | null> {
  const row = await db.opsCommand.findUnique({
    where: { id },
  })
  return row ? toCommandView(row) : null
}
