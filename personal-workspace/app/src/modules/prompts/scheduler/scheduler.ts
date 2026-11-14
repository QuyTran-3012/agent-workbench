import type { PrismaClient } from "@/generated/prisma/client"
import type { PromptSourceKey } from "../contracts"
import { createCrawlBatchWithRuns } from "../data/crawl-repo"
import {
  computeNextScheduledSlot,
  detectMissedSlots,
  formatScheduledSlot,
  formatSlotDate,
  getZonedDateParts,
  zonedDateToUtc,
} from "./slots"
import {
  DEFAULT_SOURCE_SCHEDULES,
  type ScheduledBatchCreated,
  type ScheduledSlotInfo,
  type ScheduledSlotSkipped,
  type ScheduleRule,
  type SchedulerCatchUpResult,
  type SchedulerTickResult,
  VIETNAM_TIMEZONE,
} from "./types"

export interface PromptSchedulerOptions {
  timezone?: string
  lookbackHours?: number
  checkIntervalMs?: number
}

/**
 * Represents the source fields needed by the scheduler.
 */
export interface SchedulablePromptSource {
  id: string
  key: string
  name: string
  enabled: boolean
  scheduleEnabled: boolean
  scheduleCron?: string | null
  scheduleHour?: number | null
  scheduleMinute?: number | null
  scheduleTimezone?: string | null
  downloadImagesOnSync?: boolean
}

/**
 * Resolves all active schedule rules for a prompt source.
 * If source is disabled, returns empty array.
 */
export function getSourceScheduleRules(
  source: SchedulablePromptSource
): ScheduleRule[] {
  if (!source.enabled || !source.scheduleEnabled) {
    return []
  }

  const timezone = source.scheduleTimezone || VIETNAM_TIMEZONE
  const sourceKey = source.key as PromptSourceKey

  // Check if source has custom configuration in DB
  const rules: ScheduleRule[] = []

  if (source.scheduleCron) {
    rules.push({
      hour: 0,
      minute: 0,
      mode: "incremental_sync",
      timezone,
      downloadImagesOnSync: source.downloadImagesOnSync ?? false,
      enabled: true,
    })
  } else if (
    source.scheduleHour !== null &&
    source.scheduleHour !== undefined &&
    source.scheduleMinute !== null &&
    source.scheduleMinute !== undefined
  ) {
    rules.push({
      hour: source.scheduleHour,
      minute: source.scheduleMinute,
      mode: "incremental_sync",
      timezone,
      downloadImagesOnSync: source.downloadImagesOnSync ?? false,
      enabled: true,
    })
  } else {
    // Fall back to default daily schedule for this source
    const defaults = DEFAULT_SOURCE_SCHEDULES[sourceKey]
    if (defaults) {
      const daily = defaults.find((r) => r.mode === "incremental_sync")
      if (daily) {
        rules.push({
          ...daily,
          timezone,
          downloadImagesOnSync: source.downloadImagesOnSync ?? false,
        })
      }
    }
  }

  // Always include the weekly reconciliation scan rule (Sunday staggered)
  const defaults = DEFAULT_SOURCE_SCHEDULES[sourceKey]
  if (defaults) {
    const weeklyReconcile = defaults.find((r) => r.mode === "reconcile_scan")
    if (weeklyReconcile) {
      rules.push({
        ...weeklyReconcile,
        timezone,
        downloadImagesOnSync: source.downloadImagesOnSync ?? false,
      })
    }
  }

  return rules
}

/**
 * Checks whether a given schedule rule is due at the specified instant.
 */
export function isRuleDueAt(
  rule: ScheduleRule,
  now: Date,
  timezone: string = VIETNAM_TIMEZONE
): boolean {
  if (rule.enabled === false) return false

  const targetTimezone = rule.timezone || timezone
  const parts = getZonedDateParts(now, targetTimezone)

  if (parts.hour !== rule.hour || parts.minute !== rule.minute) {
    return false
  }

  if (rule.dayOfWeek !== undefined) {
    const allowed = Array.isArray(rule.dayOfWeek)
      ? rule.dayOfWeek
      : [rule.dayOfWeek]
    if (!allowed.includes(parts.dayOfWeek)) {
      return false
    }
  }

  return true
}

/**
 * Evaluates and executes due scheduled runs across all enabled prompt sources.
 * Idempotent: Skips any slot that already exists or source that currently has an active run.
 */
export async function runSchedulerTick(
  db: PrismaClient,
  now: Date = new Date(),
  options?: { timezone?: string }
): Promise<SchedulerTickResult> {
  const timezone = options?.timezone ?? VIETNAM_TIMEZONE

  // 1. Query all prompt sources
  const allSources = await db.promptSource.findMany({
    select: {
      id: true,
      key: true,
      name: true,
      enabled: true,
      scheduleEnabled: true,
      scheduleCron: true,
      scheduleHour: true,
      scheduleMinute: true,
      scheduleTimezone: true,
      downloadImagesOnSync: true,
    },
  })

  const dueSlots: ScheduledSlotInfo[] = []
  const createdBatches: ScheduledBatchCreated[] = []
  const skippedSlots: ScheduledSlotSkipped[] = []

  for (const source of allSources) {
    const sourceKey = source.key as PromptSourceKey

    // Strictly enforce enabled flags
    if (!source.enabled) {
      continue
    }
    if (!source.scheduleEnabled) {
      continue
    }

    const rules = getSourceScheduleRules(source)

    for (const rule of rules) {
      let isDue = false
      let slotDate: Date | null = null
      const ruleTimezone = rule.timezone ?? timezone
      const isCron = Boolean(source.scheduleCron && rule.mode === "incremental_sync")

      if (isCron) {
        // If custom cron is defined for incremental_sync, check if current minute matches
        // Compute next slot from 1 minute ago inclusive
        const oneMinuteAgo = new Date(now.getTime() - 60000)
        try {
          const nextSlot = computeNextScheduledSlot(
            sourceKey,
            rule.mode,
            source.scheduleCron!,
            oneMinuteAgo,
            { inclusive: false, timezone: ruleTimezone }
          )
          if (
            Math.floor(nextSlot.slotDate.getTime() / 60000) ===
            Math.floor(now.getTime() / 60000)
          ) {
            isDue = true
            // Persist the actual computed due instant for multiple slots per day
            slotDate = nextSlot.slotDate
          }
        } catch {
          isDue = false
        }
      } else if (isRuleDueAt(rule, now, ruleTimezone)) {
        isDue = true
        // Compute slot instant for static schedule rule (including weekly reconcile_scan)
        const parts = getZonedDateParts(now, ruleTimezone)
        slotDate = zonedDateToUtc(
          parts.year,
          parts.month,
          parts.day,
          rule.hour,
          rule.minute,
          0,
          ruleTimezone
        )
      }

      if (!isDue || !slotDate) {
        continue
      }

      const slotDateIso = formatSlotDate(slotDate, ruleTimezone)
      const slotId = formatScheduledSlot(
        sourceKey,
        rule.mode,
        slotDate,
        ruleTimezone
      )

      const slotInfo: ScheduledSlotInfo = {
        slotId,
        sourceKey,
        mode: rule.mode,
        slotDate,
        slotDateIso,
      }

      dueSlots.push(slotInfo)

      // 2. Check if this (sourceId, scheduledSlot) already exists in DB
      const existingRun = await db.crawlSourceRun.findUnique({
        where: {
          sourceId_scheduledSlot: {
            sourceId: source.id,
            scheduledSlot: slotDate,
          },
        },
        select: { id: true, batchId: true },
      })

      if (existingRun) {
        skippedSlots.push({
          slot: slotInfo,
          reason: "already_exists",
          existingRunId: existingRun.id,
          existingBatchId: existingRun.batchId,
        })
        continue
      }

      // 3. Check if source currently has an active run in progress
      // (prevents parallel runs overwriting checkpoints or violating source lease)
      const activeRun = await db.crawlSourceRun.findFirst({
        where: {
          sourceId: source.id,
          status: { in: ["queued", "running", "waiting_for_user"] },
        },
        select: { id: true, batchId: true },
      })

      if (activeRun) {
        skippedSlots.push({
          slot: slotInfo,
          reason: "active_run_in_progress",
          existingRunId: activeRun.id,
          existingBatchId: activeRun.batchId,
        })
        continue
      }

      // 4. Atomically create crawl batch and source run
      const result = await createCrawlBatchWithRuns(db, {
        mode: rule.mode,
        triggerType: "scheduler",
        sourceIds: [source.id],
        idempotencyKey: slotId,
        scheduledSlot: slotDate,
        requestJson: {
          slotId,
          sourceKey,
          downloadImagesOnSync: rule.downloadImagesOnSync ?? false,
        },
      })

      if (result.status === "created") {
        createdBatches.push({
          batchId: result.batchId,
          sourceRunIds: result.sourceRunIds,
          slot: slotInfo,
          triggerType: "scheduled",
        })

        // Update prompt source status
        const nextSlot = computeNextScheduledSlot(
          sourceKey,
          rule.mode,
          isCron ? source.scheduleCron! : rule,
          now,
          { inclusive: false, timezone: ruleTimezone }
        )

        const updateData: { lastCheckedAt: Date; nextRunAt?: Date } = {
          lastCheckedAt: now,
        }
        if (rule.mode === "incremental_sync") {
          updateData.nextRunAt = nextSlot.slotDate
        }

        await db.promptSource.update({
          where: { id: source.id },
          data: updateData,
        })
      } else {
        // duplicate_scheduled_slot or duplicate_idempotency
        skippedSlots.push({
          slot: slotInfo,
          reason: "already_exists",
          existingBatchId:
            "existingBatchId" in result ? result.existingBatchId : undefined,
          existingRunId:
            "existingSourceRunId" in result
              ? result.existingSourceRunId
              : undefined,
        })
      }
    }
  }

  return {
    evaluatedAt: now,
    dueSlots,
    createdBatches,
    skippedSlots,
  }
}

/**
 * Runs catch-up after worker restart or offline period.
 * Strictly adheres to rule: Enqueues at most 1 most recent missed slot per source,
 * using `triggerType: "catch_up"`, to prevent overloading the system.
 */
export async function runSchedulerCatchUp(
  db: PrismaClient,
  options?: {
    now?: Date
    lookbackHours?: number
    timezone?: string
  }
): Promise<SchedulerCatchUpResult> {
  const now = options?.now ?? new Date()
  const timezone = options?.timezone ?? VIETNAM_TIMEZONE

  // Query enabled prompt sources
  const sources = await db.promptSource.findMany({
    where: {
      enabled: true,
      scheduleEnabled: true,
    },
    select: {
      id: true,
      key: true,
      name: true,
      enabled: true,
      scheduleEnabled: true,
      scheduleCron: true,
      scheduleHour: true,
      scheduleMinute: true,
      scheduleTimezone: true,
      downloadImagesOnSync: true,
    },
  })

  let totalMissedCount = 0
  const enqueuedBatches: ScheduledBatchCreated[] = []
  const skippedSlots: ScheduledSlotSkipped[] = []

  for (const source of sources) {
    const sourceKey = source.key as PromptSourceKey

    // Check if source currently has an active run in progress
    const activeRun = await db.crawlSourceRun.findFirst({
      where: {
        sourceId: source.id,
        status: { in: ["queued", "running", "waiting_for_user"] },
      },
      select: { id: true, batchId: true },
    })

    if (activeRun) {
      skippedSlots.push({
        slot: {
          slotId: `${sourceKey}-catch_up-active`,
          sourceKey,
          mode: "incremental_sync",
          slotDate: now,
          slotDateIso: formatSlotDate(now, timezone),
        },
        reason: "active_run_in_progress",
        existingRunId: activeRun.id,
        existingBatchId: activeRun.batchId,
      })
      continue
    }

    const rules = getSourceScheduleRules(source)
    const missedCandidates: ScheduledSlotInfo[] = []

    for (const rule of rules) {
      const isCron = Boolean(source.scheduleCron && rule.mode === "incremental_sync")
      const scheduleDef = isCron ? source.scheduleCron! : rule
      const ruleTimezone = rule.timezone ?? timezone

      // Find the last scheduled run for this specific source and mode
      const lastRun = await db.crawlSourceRun.findFirst({
        where: {
          sourceId: source.id,
          mode: rule.mode,
          scheduledSlot: { not: null },
        },
        orderBy: { scheduledSlot: "desc" },
        select: { scheduledSlot: true },
      })

      const missed = detectMissedSlots(
        sourceKey,
        rule.mode,
        scheduleDef,
        lastRun?.scheduledSlot ?? null,
        now,
        {
          timezone: ruleTimezone,
          lookbackHours: options?.lookbackHours,
        }
      )

      // Filter out slots that already exist in DB
      for (const slot of missed) {
        const existing = await db.crawlSourceRun.findUnique({
          where: {
            sourceId_scheduledSlot: {
              sourceId: source.id,
              scheduledSlot: slot.slotDate,
            },
          },
          select: { id: true },
        })

        if (!existing) {
          missedCandidates.push(slot)
        }
      }
    }

    totalMissedCount += missedCandidates.length

    if (missedCandidates.length === 0) {
      continue
    }

    // Sort ascending by slotDate so the last element is the single latest missed slot
    missedCandidates.sort((a, b) => a.slotDate.getTime() - b.slotDate.getTime())
    const latestMissedSlot = missedCandidates[missedCandidates.length - 1]!

    // Create single catch-up batch for this source
    const result = await createCrawlBatchWithRuns(db, {
      mode: latestMissedSlot.mode,
      triggerType: "catch_up",
      sourceIds: [source.id],
      idempotencyKey: latestMissedSlot.slotId,
      scheduledSlot: latestMissedSlot.slotDate,
      requestJson: {
        slotId: latestMissedSlot.slotId,
        sourceKey,
        downloadImagesOnSync: source.downloadImagesOnSync ?? false,
        missedSlotsCount: missedCandidates.length,
      },
    })

    if (result.status === "created") {
      enqueuedBatches.push({
        batchId: result.batchId,
        sourceRunIds: result.sourceRunIds,
        slot: latestMissedSlot,
        triggerType: "catch_up",
      })

      await db.promptSource.update({
        where: { id: source.id },
        data: {
          lastCheckedAt: now,
        },
      })
    } else {
      skippedSlots.push({
        slot: latestMissedSlot,
        reason: "already_exists",
        existingBatchId:
          "existingBatchId" in result ? result.existingBatchId : undefined,
        existingRunId:
          "existingSourceRunId" in result
            ? result.existingSourceRunId
            : undefined,
      })
    }
  }

  return {
    evaluatedAt: now,
    missedSlotsDetected: totalMissedCount,
    enqueuedBatches,
    skippedSlots,
  }
}

/**
 * Background PromptScheduler class.
 * Provides periodic timer management, tick evaluation, and startup catch-up.
 */
export class PromptScheduler {
  private db: PrismaClient
  private options: PromptSchedulerOptions
  private timer: NodeJS.Timeout | null = null
  private running = false
  private inflightOps = new Set<Promise<unknown>>()

  constructor(db: PrismaClient, options: PromptSchedulerOptions = {}) {
    this.db = db
    this.options = {
      timezone: VIETNAM_TIMEZONE,
      checkIntervalMs: 60_000,
      ...options,
    }
  }

  public isActive(): boolean {
    return this.running
  }

  private trackOp<T>(promise: Promise<T>): Promise<T> {
    this.inflightOps.add(promise)
    promise.finally(() => {
      this.inflightOps.delete(promise)
    })
    return promise
  }

  public async tick(now: Date = new Date()): Promise<SchedulerTickResult> {
    return this.trackOp(
      runSchedulerTick(this.db, now, {
        timezone: this.options.timezone,
      })
    )
  }

  public async catchUp(now: Date = new Date()): Promise<SchedulerCatchUpResult> {
    return this.trackOp(
      runSchedulerCatchUp(this.db, {
        now,
        timezone: this.options.timezone,
        lookbackHours: this.options.lookbackHours,
      })
    )
  }

  public start(): void {
    if (this.running) return
    this.running = true

    const interval = this.options.checkIntervalMs ?? 60_000

    // Run catch-up once upon startup in background
    this.catchUp().catch((err) => {
      console.error("[prompt-scheduler] Catch-up error on startup:", err)
    })

    this.timer = setInterval(() => {
      if (!this.running) return
      this.tick().catch((err) => {
        console.error("[prompt-scheduler] Tick execution error:", err)
      })
    }, interval)
  }

  public stop(): void {
    if (!this.running && !this.timer) return
    this.running = false
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  public async stopAndWait(): Promise<void> {
    this.stop()
    while (this.inflightOps.size > 0) {
      await Promise.allSettled(Array.from(this.inflightOps))
    }
  }
}
