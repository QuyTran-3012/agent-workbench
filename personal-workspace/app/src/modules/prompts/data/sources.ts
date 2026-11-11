import "server-only"

import { Prisma, type PrismaClient } from "@/generated/prisma/client"

import { redactLogMessage } from "../contracts"
import {
  DEFAULT_PROMPT_SOURCES,
  PROMPT_SOURCE_KEYS,
  type PromptSourceKey,
} from "./types"

type DbOrTx = PrismaClient | Prisma.TransactionClient

export type PromptSourceDTO = {
  id: string
  key: PromptSourceKey
  name: string
  baseUrl: string
  enabled: boolean
  scheduleEnabled: boolean
  scheduleCron: string | null
  scheduleHour: number | null
  scheduleMinute: number | null
  scheduleTimezone: string
  downloadImagesOnSync: boolean
  cursorUpdatedAt: string | null
  lastCheckedAt: string | null
  lastSuccessfulSyncAt: string | null
  lastNewFoundAt: string | null
  nextRunAt: string | null
  lastErrorSummary: string | null
  updatedAt: string
}

export type UpdatePromptSourceConfigInput = {
  enabled?: boolean
  scheduleEnabled?: boolean
  scheduleCron?: string | null
  scheduleHour?: number | null
  scheduleMinute?: number | null
  scheduleTimezone?: string
  downloadImagesOnSync?: boolean
  nextRunAt?: Date | null
  configJson?: Record<string, unknown> | null
}

function mapPromptSourceRow(row: {
  id: string
  key: string
  name: string
  baseUrl: string
  enabled: boolean
  scheduleEnabled: boolean
  scheduleCron: string | null
  scheduleHour: number | null
  scheduleMinute: number | null
  scheduleTimezone: string
  downloadImagesOnSync: boolean
  cursorUpdatedAt: Date | null
  lastCheckedAt: Date | null
  lastSuccessfulSyncAt: Date | null
  lastNewFoundAt: Date | null
  nextRunAt: Date | null
  lastErrorSummary: string | null
  updatedAt: Date
}): PromptSourceDTO {
  return {
    id: row.id,
    key: row.key as PromptSourceKey,
    name: row.name,
    baseUrl: row.baseUrl,
    enabled: row.enabled,
    scheduleEnabled: row.scheduleEnabled,
    scheduleCron: row.scheduleCron,
    scheduleHour: row.scheduleHour,
    scheduleMinute: row.scheduleMinute,
    scheduleTimezone: row.scheduleTimezone,
    downloadImagesOnSync: row.downloadImagesOnSync,
    cursorUpdatedAt: row.cursorUpdatedAt
      ? row.cursorUpdatedAt.toISOString()
      : null,
    lastCheckedAt: row.lastCheckedAt ? row.lastCheckedAt.toISOString() : null,
    lastSuccessfulSyncAt: row.lastSuccessfulSyncAt
      ? row.lastSuccessfulSyncAt.toISOString()
      : null,
    lastNewFoundAt: row.lastNewFoundAt
      ? row.lastNewFoundAt.toISOString()
      : null,
    nextRunAt: row.nextRunAt ? row.nextRunAt.toISOString() : null,
    lastErrorSummary: row.lastErrorSummary,
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Ensures the four fixed prompt sources exist with safe disabled defaults
 * so workers/schedulers never crawl until explicitly validated and enabled.
 */
export async function ensurePromptSources(
  db: DbOrTx
): Promise<PromptSourceDTO[]> {
  const results: PromptSourceDTO[] = []
  for (const key of PROMPT_SOURCE_KEYS) {
    const def = DEFAULT_PROMPT_SOURCES[key]
    const row = await db.promptSource.upsert({
      where: { key },
      create: {
        key: def.key,
        name: def.name,
        baseUrl: def.baseUrl,
        enabled: false,
        scheduleEnabled: false,
        scheduleHour: def.scheduleHour,
        scheduleMinute: def.scheduleMinute,
        scheduleTimezone: def.scheduleTimezone,
        downloadImagesOnSync: false,
      },
      update: {},
    })
    results.push(mapPromptSourceRow(row))
  }
  return results
}

export async function listPromptSources(
  db: DbOrTx
): Promise<PromptSourceDTO[]> {
  const rows = await db.promptSource.findMany({
    orderBy: [{ key: "asc" }],
  })
  return rows.map(mapPromptSourceRow)
}

export async function getPromptSourceByKey(
  db: DbOrTx,
  key: PromptSourceKey
): Promise<PromptSourceDTO | null> {
  const row = await db.promptSource.findUnique({ where: { key } })
  return row ? mapPromptSourceRow(row) : null
}

export async function updatePromptSourceConfig(
  db: DbOrTx,
  key: PromptSourceKey,
  input: UpdatePromptSourceConfigInput
): Promise<PromptSourceDTO> {
  if (
    input.scheduleHour !== undefined &&
    input.scheduleHour !== null &&
    (!Number.isInteger(input.scheduleHour) ||
      input.scheduleHour < 0 ||
      input.scheduleHour > 23)
  ) {
    throw new Error("INVALID_SCHEDULE_HOUR")
  }
  if (
    input.scheduleMinute !== undefined &&
    input.scheduleMinute !== null &&
    (!Number.isInteger(input.scheduleMinute) ||
      input.scheduleMinute < 0 ||
      input.scheduleMinute > 59)
  ) {
    throw new Error("INVALID_SCHEDULE_MINUTE")
  }

  const data: Prisma.PromptSourceUpdateInput = {}
  if (input.enabled !== undefined) data.enabled = input.enabled
  if (input.scheduleEnabled !== undefined) {
    data.scheduleEnabled = input.scheduleEnabled
  }
  if (input.scheduleCron !== undefined) data.scheduleCron = input.scheduleCron
  if (input.scheduleHour !== undefined) data.scheduleHour = input.scheduleHour
  if (input.scheduleMinute !== undefined) {
    data.scheduleMinute = input.scheduleMinute
  }
  if (input.scheduleTimezone !== undefined) {
    const tz = input.scheduleTimezone.trim()
    if (!tz) throw new Error("INVALID_TIMEZONE")
    data.scheduleTimezone = tz
  }
  if (input.downloadImagesOnSync !== undefined) {
    data.downloadImagesOnSync = input.downloadImagesOnSync
  }
  if (input.nextRunAt !== undefined) data.nextRunAt = input.nextRunAt
  if (input.configJson !== undefined) {
    data.configJson =
      input.configJson === null
        ? Prisma.DbNull
        : (input.configJson as Prisma.InputJsonValue)
  }

  const row = await db.promptSource.update({
    where: { key },
    data,
  })
  return mapPromptSourceRow(row)
}

/**
 * Updates independent source sync health timestamps (`lastCheckedAt`,
 * `lastSuccessfulSyncAt`, `lastNewFoundAt`) without conflating failure checks
 * with successful syncs or empty discoveries.
 */
export async function recordPromptSourceSyncOutcome(
  db: DbOrTx,
  sourceId: string,
  outcome: {
    checkedAt: Date
    succeeded: boolean
    newPromptsFoundCount?: number
    cursorJson?: Record<string, unknown> | null
    errorSummary?: string | null
    nextRunAt?: Date | null
  }
): Promise<void> {
  const data: Prisma.PromptSourceUpdateInput = {
    lastCheckedAt: outcome.checkedAt,
  }
  if (outcome.succeeded) {
    data.lastSuccessfulSyncAt = outcome.checkedAt
    data.lastErrorSummary = null
    if ((outcome.newPromptsFoundCount ?? 0) > 0) {
      data.lastNewFoundAt = outcome.checkedAt
    }
    if (outcome.cursorJson !== undefined) {
      data.cursorJson =
        outcome.cursorJson === null
          ? Prisma.DbNull
          : (outcome.cursorJson as Prisma.InputJsonValue)
      data.cursorUpdatedAt = outcome.checkedAt
    }
  } else if (outcome.errorSummary !== undefined) {
    data.lastErrorSummary = outcome.errorSummary
      ? redactLogMessage(outcome.errorSummary)
      : null
  }
  if (outcome.nextRunAt !== undefined) {
    data.nextRunAt = outcome.nextRunAt
  }
  await db.promptSource.update({
    where: { id: sourceId },
    data,
  })
}
