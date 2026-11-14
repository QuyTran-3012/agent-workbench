import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { createCrawlBatchWithRuns } from "../data/crawl-repo"
import {
  getSourceScheduleRules,
  isRuleDueAt,
  PromptScheduler,
  runSchedulerCatchUp,
  runSchedulerTick,
} from "./scheduler"
import {
  computeNextScheduledSlot,
  detectMissedSlots,
  formatScheduledSlot,
  formatSlotDate,
  getZonedDateParts,
  parseScheduledSlot,
  tryParseScheduledSlot,
  zonedDateToUtc,
} from "./slots"
import {
  DEFAULT_SOURCE_SCHEDULES,
  type ScheduleRule,
  VIETNAM_OFFSET_STRING,
  VIETNAM_TIMEZONE,
} from "./types"

describe("Scheduler: slots & Vietnam timezone (Unit)", () => {
  it("formats slot date accurately in Asia/Ho_Chi_Minh (+07:00)", () => {
    // 2026-11-10T23:00:00.000Z is 2026-11-11T06:00:00+07:00 in VN
    expect(VIETNAM_OFFSET_STRING).toBe("+07:00")
    const date1 = new Date("2026-11-10T23:00:00.000Z")
    expect(formatSlotDate(date1)).toBe("2026-11-11T06:00:00+07:00")

    // Midnight in VN (17:00 UTC previous day)
    const dateMidnight = new Date("2026-11-10T17:00:00.000Z")
    expect(formatSlotDate(dateMidnight)).toBe("2026-11-11T00:00:00+07:00")

    // Noon in VN (05:00 UTC)
    const dateNoon = new Date("2026-11-11T05:00:00.000Z")
    expect(formatSlotDate(dateNoon)).toBe("2026-11-11T12:00:00+07:00")
  })

  it("formats canonical slot identifier matching specification", () => {
    const date = new Date("2026-11-10T23:00:00.000Z")

    // MeiGen daily
    expect(formatScheduledSlot("meigen", "incremental_sync", date)).toBe(
      "meigen-incremental_sync-2026-11-11T06:00:00+07:00"
    )

    // PromptHero daily
    const heroDate = new Date("2026-11-10T23:15:00.000Z")
    expect(formatScheduledSlot("prompthero", "incremental_sync", heroDate)).toBe(
      "prompthero-incremental_sync-2026-11-11T06:15:00+07:00"
    )

    // prompts-chat (hyphenated source key)
    const chatDate = new Date("2026-11-10T23:30:00.000Z")
    expect(formatScheduledSlot("prompts-chat", "incremental_sync", chatDate)).toBe(
      "prompts-chat-incremental_sync-2026-11-11T06:30:00+07:00"
    )

    // YouMind
    const youmindDate = new Date("2026-11-10T23:45:00.000Z")
    expect(formatScheduledSlot("youmind", "incremental_sync", youmindDate)).toBe(
      "youmind-incremental_sync-2026-11-11T06:45:00+07:00"
    )

    // Weekly reconcile scan
    const reconcileDate = new Date("2026-11-14T20:00:00.000Z") // 03:00 VN Nov 15
    expect(formatScheduledSlot("meigen", "reconcile_scan", reconcileDate)).toBe(
      "meigen-reconcile_scan-2026-11-15T03:00:00+07:00"
    )
  })

  it("parses slot identifiers back to components accurately", () => {
    const slotId = "meigen-incremental_sync-2026-11-11T06:00:00+07:00"
    const parsed = parseScheduledSlot(slotId)

    expect(parsed.slotId).toBe(slotId)
    expect(parsed.sourceKey).toBe("meigen")
    expect(parsed.mode).toBe("incremental_sync")
    expect(parsed.slotDate.toISOString()).toBe("2026-11-10T23:00:00.000Z")
    expect(parsed.slotDateIso).toBe("2026-11-11T06:00:00+07:00")

    // Hyphenated sourceKey
    const chatSlotId = "prompts-chat-reconcile_scan-2026-11-15T03:40:00+07:00"
    const chatParsed = parseScheduledSlot(chatSlotId)
    expect(chatParsed.sourceKey).toBe("prompts-chat")
    expect(chatParsed.mode).toBe("reconcile_scan")
    expect(chatParsed.slotDate.toISOString()).toBe("2026-11-14T20:40:00.000Z")

    // Safe parse
    expect(tryParseScheduledSlot(slotId)).not.toBeNull()
    expect(tryParseScheduledSlot("invalid-slot-format")).toBeNull()
    expect(() => parseScheduledSlot("invalid-slot-format")).toThrowError(
      "INVALID_SCHEDULED_SLOT_FORMAT"
    )
  })

  it("handles round-trip date conversions and timezone consistency", () => {
    // Round-trip test: local parts -> zonedDateToUtc -> formatSlotDate
    const utcDate = zonedDateToUtc(2026, 11, 11, 6, 0, 0, VIETNAM_TIMEZONE)
    expect(utcDate.toISOString()).toBe("2026-11-10T23:00:00.000Z")

    const formatted = formatSlotDate(utcDate, VIETNAM_TIMEZONE)
    expect(formatted).toBe("2026-11-11T06:00:00+07:00")

    const parts = getZonedDateParts(utcDate, VIETNAM_TIMEZONE)
    expect(parts.year).toBe(2026)
    expect(parts.month).toBe(11)
    expect(parts.day).toBe(11)
    expect(parts.hour).toBe(6)
    expect(parts.minute).toBe(0)
    expect(parts.second).toBe(0)
    expect(parts.dayOfWeek).toBe(3) // Wednesday
    expect(parts.offsetMinutes).toBe(420)
  })

  it("computes next scheduled slot for daily default schedules", () => {
    // Base: 2026-11-11T05:00:00+07:00 (5am VN on Wednesday)
    const baseDate = new Date("2026-11-10T22:00:00.000Z")

    // MeiGen daily 06:00
    const meigenRule: ScheduleRule = { hour: 6, minute: 0, mode: "incremental_sync" }
    const meigenSlot = computeNextScheduledSlot("meigen", "incremental_sync", meigenRule, baseDate)
    expect(meigenSlot.slotId).toBe("meigen-incremental_sync-2026-11-11T06:00:00+07:00")

    // PromptHero daily 06:15
    const heroRule: ScheduleRule = { hour: 6, minute: 15, mode: "incremental_sync" }
    const heroSlot = computeNextScheduledSlot("prompthero", "incremental_sync", heroRule, baseDate)
    expect(heroSlot.slotId).toBe("prompthero-incremental_sync-2026-11-11T06:15:00+07:00")

    // prompts.chat daily 06:30
    const chatRule: ScheduleRule = { hour: 6, minute: 30, mode: "incremental_sync" }
    const chatSlot = computeNextScheduledSlot("prompts-chat", "incremental_sync", chatRule, baseDate)
    expect(chatSlot.slotId).toBe("prompts-chat-incremental_sync-2026-11-11T06:30:00+07:00")

    // YouMind daily 06:45
    const youmindRule: ScheduleRule = { hour: 6, minute: 45, mode: "incremental_sync" }
    const youmindSlot = computeNextScheduledSlot("youmind", "incremental_sync", youmindRule, baseDate)
    expect(youmindSlot.slotId).toBe("youmind-incremental_sync-2026-11-11T06:45:00+07:00")

    // If fromDate is at 06:00:00, next slot is tomorrow 06:00:00 (strictly after)
    const atSix = new Date("2026-11-10T23:00:00.000Z")
    const tomorrowSlot = computeNextScheduledSlot("meigen", "incremental_sync", meigenRule, atSix)
    expect(tomorrowSlot.slotId).toBe("meigen-incremental_sync-2026-11-12T06:00:00+07:00")
  })

  it("computes next scheduled slot for weekly Sunday reconcile scan", () => {
    // Wednesday 2026-11-11 10:00:00 VN
    const wednesday = new Date("2026-11-11T03:00:00.000Z")

    // MeiGen weekly Sunday 03:00
    const meigenSunday: ScheduleRule = {
      hour: 3,
      minute: 0,
      dayOfWeek: 0,
      mode: "reconcile_scan",
    }
    const nextMeigen = computeNextScheduledSlot("meigen", "reconcile_scan", meigenSunday, wednesday)
    expect(nextMeigen.slotId).toBe("meigen-reconcile_scan-2026-11-15T03:00:00+07:00")

    // PromptHero weekly Sunday 03:20
    const heroSunday: ScheduleRule = {
      hour: 3,
      minute: 20,
      dayOfWeek: 0,
      mode: "reconcile_scan",
    }
    const nextHero = computeNextScheduledSlot("prompthero", "reconcile_scan", heroSunday, wednesday)
    expect(nextHero.slotId).toBe("prompthero-reconcile_scan-2026-11-15T03:20:00+07:00")

    // On Sunday before 03:00 (e.g. 02:00 VN)
    const sundayEarly = new Date("2026-11-14T19:00:00.000Z")
    const sameDaySlot = computeNextScheduledSlot("meigen", "reconcile_scan", meigenSunday, sundayEarly)
    expect(sameDaySlot.slotId).toBe("meigen-reconcile_scan-2026-11-15T03:00:00+07:00")

    // On Sunday after 03:00 (e.g. 04:00 VN)
    const sundayLate = new Date("2026-11-14T21:00:00.000Z")
    const nextWeekSlot = computeNextScheduledSlot("meigen", "reconcile_scan", meigenSunday, sundayLate)
    expect(nextWeekSlot.slotId).toBe("meigen-reconcile_scan-2026-11-22T03:00:00+07:00")
  })

  it("computes next scheduled slot from cron expression strings", () => {
    // 5-field cron: "0 6 * * *" (daily 06:00)
    const from = new Date("2026-11-10T22:00:00.000Z")
    const slot = computeNextScheduledSlot("meigen", "incremental_sync", "0 6 * * *", from)
    expect(slot.slotId).toBe("meigen-incremental_sync-2026-11-11T06:00:00+07:00")

    // Weekly Sunday: "0 3 * * 0"
    const sundaySlot = computeNextScheduledSlot("meigen", "reconcile_scan", "0 3 * * 0", from)
    expect(sundaySlot.slotId).toBe("meigen-reconcile_scan-2026-11-15T03:00:00+07:00")
  })

  it("computes slots accurately for cron with multiple slots per day and preserves distinct slot identities", () => {
    // 5-field cron: "0 6,18 * * *" (runs at 06:00 and 18:00 daily)
    // 2026-11-10T17:00:00.000Z is 2026-11-11 00:00:00 VN
    const fromMidnight = new Date("2026-11-10T17:00:00.000Z")

    // Slot 1: 06:00 VN today
    const slot1 = computeNextScheduledSlot("meigen", "incremental_sync", "0 6,18 * * *", fromMidnight)
    expect(slot1.slotId).toBe("meigen-incremental_sync-2026-11-11T06:00:00+07:00")
    expect(slot1.slotDate.toISOString()).toBe("2026-11-10T23:00:00.000Z")

    // Slot 2: 18:00 VN today (computed from 06:00)
    const slot2 = computeNextScheduledSlot("meigen", "incremental_sync", "0 6,18 * * *", slot1.slotDate)
    expect(slot2.slotId).toBe("meigen-incremental_sync-2026-11-11T18:00:00+07:00")
    expect(slot2.slotDate.toISOString()).toBe("2026-11-11T11:00:00.000Z")

    // Slot 3: 06:00 VN tomorrow (computed from 18:00)
    const slot3 = computeNextScheduledSlot("meigen", "incremental_sync", "0 6,18 * * *", slot2.slotDate)
    expect(slot3.slotId).toBe("meigen-incremental_sync-2026-11-12T06:00:00+07:00")
    expect(slot3.slotDate.toISOString()).toBe("2026-11-11T23:00:00.000Z")

    // Verify all 3 slots have unique identities and distinct timestamps
    const slotIds = new Set([slot1.slotId, slot2.slotId, slot3.slotId])
    expect(slotIds.size).toBe(3)
  })

  it("detects multiple missed slots per day accurately when cron runs multiple times", () => {
    // Cron runs at 06:00 and 18:00 VN
    const cron = "0 6,18 * * *"

    // Worker was offline from 2026-11-11 00:00 VN to 2026-11-11 20:00 VN
    const lastRunMidnight = new Date("2026-11-10T17:00:00.000Z")
    const now2000 = new Date("2026-11-11T13:00:00.000Z") // 20:00 VN

    const missed = detectMissedSlots("meigen", "incremental_sync", cron, lastRunMidnight, now2000)

    expect(missed.length).toBe(2)
    expect(missed[0]!.slotId).toBe("meigen-incremental_sync-2026-11-11T06:00:00+07:00")
    expect(missed[0]!.slotDate.toISOString()).toBe("2026-11-10T23:00:00.000Z")
    expect(missed[1]!.slotId).toBe("meigen-incremental_sync-2026-11-11T18:00:00+07:00")
    expect(missed[1]!.slotDate.toISOString()).toBe("2026-11-11T11:00:00.000Z")
  })

  it("detects missed slots over offline duration", () => {
    const dailyRule: ScheduleRule = { hour: 6, minute: 0, mode: "incremental_sync" }

    // Last run: Monday 2026-11-09 06:00:00 VN
    const lastRunSlot = new Date("2026-11-08T23:00:00.000Z")
    // Now: Wednesday 2026-11-11 12:00:00 VN (worker was offline for ~2.5 days)
    const now = new Date("2026-11-11T05:00:00.000Z")

    const missed = detectMissedSlots("meigen", "incremental_sync", dailyRule, lastRunSlot, now)

    // Expected missed slots: Tuesday 06:00, Wednesday 06:00
    expect(missed.length).toBe(2)
    expect(missed[0]!.slotId).toBe("meigen-incremental_sync-2026-11-10T06:00:00+07:00")
    expect(missed[1]!.slotId).toBe("meigen-incremental_sync-2026-11-11T06:00:00+07:00")

    // If now is before today's 06:00 run (e.g. Wednesday 05:30 VN), today's slot is NOT missed yet
    const earlyNow = new Date("2026-11-10T22:30:00.000Z") // 05:30 VN
    const earlyMissed = detectMissedSlots("meigen", "incremental_sync", dailyRule, lastRunSlot, earlyNow)
    expect(earlyMissed.length).toBe(1)
    expect(earlyMissed[0]!.slotId).toBe("meigen-incremental_sync-2026-11-10T06:00:00+07:00")

    // If last run is today's 06:00 and now is 12:00, zero missed slots
    const todayRan = new Date("2026-11-10T23:00:00.000Z")
    const zeroMissed = detectMissedSlots("meigen", "incremental_sync", dailyRule, todayRan, now)
    expect(zeroMissed.length).toBe(0)
  })
})

describe("Scheduler: source rules & due checks (Unit)", () => {
  it("resolves default rules and staggerings for all 4 sources", () => {
    expect(DEFAULT_SOURCE_SCHEDULES.meigen).toHaveLength(2)
    const sources = [
      { id: "s1", key: "meigen", name: "MeiGen", enabled: true, scheduleEnabled: true },
      { id: "s2", key: "prompthero", name: "PromptHero", enabled: true, scheduleEnabled: true },
      { id: "s3", key: "prompts-chat", name: "prompts.chat", enabled: true, scheduleEnabled: true },
      { id: "s4", key: "youmind", name: "YouMind", enabled: true, scheduleEnabled: true },
    ]

    for (const src of sources) {
      const rules = getSourceScheduleRules(src)
      expect(rules.length).toBe(2)

      const daily = rules.find((r) => r.mode === "incremental_sync")
      const weekly = rules.find((r) => r.mode === "reconcile_scan")

      expect(daily).toBeDefined()
      expect(weekly).toBeDefined()
      expect(weekly?.dayOfWeek).toBe(0) // Sunday
    }

    // Check specific staggered hours
    const meigenRules = getSourceScheduleRules(sources[0]!)
    expect(meigenRules[0]?.hour).toBe(6)
    expect(meigenRules[0]?.minute).toBe(0)
    expect(meigenRules[1]?.hour).toBe(3)
    expect(meigenRules[1]?.minute).toBe(0)

    const heroRules = getSourceScheduleRules(sources[1]!)
    expect(heroRules[0]?.hour).toBe(6)
    expect(heroRules[0]?.minute).toBe(15)
    expect(heroRules[1]?.hour).toBe(3)
    expect(heroRules[1]?.minute).toBe(20)

    const chatRules = getSourceScheduleRules(sources[2]!)
    expect(chatRules[0]?.hour).toBe(6)
    expect(chatRules[0]?.minute).toBe(30)
    expect(chatRules[1]?.hour).toBe(3)
    expect(chatRules[1]?.minute).toBe(40)

    const youmindRules = getSourceScheduleRules(sources[3]!)
    expect(youmindRules[0]?.hour).toBe(6)
    expect(youmindRules[0]?.minute).toBe(45)
    expect(youmindRules[1]?.hour).toBe(4)
    expect(youmindRules[1]?.minute).toBe(0)
  })

  it("returns no rules when source or schedule is disabled", () => {
    // enabled === false
    const disabledSource = {
      id: "s1",
      key: "meigen",
      name: "MeiGen",
      enabled: false,
      scheduleEnabled: true,
    }
    expect(getSourceScheduleRules(disabledSource)).toEqual([])

    // scheduleEnabled === false
    const scheduleDisabledSource = {
      id: "s1",
      key: "meigen",
      name: "MeiGen",
      enabled: true,
      scheduleEnabled: false,
    }
    expect(getSourceScheduleRules(scheduleDisabledSource)).toEqual([])
  })

  it("checks whether rule is due at exact minute and weekday", () => {
    const dailyRule: ScheduleRule = { hour: 6, minute: 15, mode: "incremental_sync" }
    const sundayRule: ScheduleRule = {
      hour: 3,
      minute: 20,
      dayOfWeek: 0,
      mode: "reconcile_scan",
    }

    // Wednesday 2026-11-11 06:15:00 VN
    const wednesday615 = new Date("2026-11-10T23:15:00.000Z")
    expect(isRuleDueAt(dailyRule, wednesday615)).toBe(true)

    // Wednesday 2026-11-11 06:16:00 VN (minute mismatch)
    const wednesday616 = new Date("2026-11-10T23:16:00.000Z")
    expect(isRuleDueAt(dailyRule, wednesday616)).toBe(false)

    // Wednesday 03:20:00 VN (hour/minute matches Sunday rule, but weekday is Wednesday!)
    const wednesday320 = new Date("2026-11-10T20:20:00.000Z")
    expect(isRuleDueAt(sundayRule, wednesday320)).toBe(false)

    // Sunday 2026-11-15 03:20:00 VN (Sunday rule matches!)
    const sunday320 = new Date("2026-11-14T20:20:00.000Z")
    expect(isRuleDueAt(sundayRule, sunday320)).toBe(true)
  })
})

describe("Scheduler: mock database runner & catch-up logic (Unit)", () => {
  type MockSource = {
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
    lastCheckedAt?: Date | null
    nextRunAt?: Date | null
  }

  type MockRun = {
    id: string
    batchId: string
    sourceId: string
    mode: string
    status: string
    scheduledSlot: Date | null
  }

  type MockBatch = {
    id: string
    mode: string
    triggerType: string
    idempotencyKey?: string | null
    scheduledSlot?: Date | null
  }

  function createMockDb(initialSources: MockSource[]) {
    expect(DEFAULT_SOURCE_SCHEDULES.meigen).toHaveLength(2)
    const sources = [...initialSources]
    const runs: MockRun[] = []
    const batches: MockBatch[] = []

    const mockPrisma = {
      promptSource: {
        findMany: async (args?: { where?: Record<string, unknown> }) => {
          return sources.filter((s) => {
            if (args?.where?.enabled !== undefined && s.enabled !== args.where.enabled) {
              return false
            }
            if (
              args?.where?.scheduleEnabled !== undefined &&
              s.scheduleEnabled !== args.where.scheduleEnabled
            ) {
              return false
            }
            return true
          })
        },
        update: async (args: { where: { id: string }; data: Partial<MockSource> }) => {
          const src = sources.find((s) => s.id === args.where.id)
          if (src) {
            Object.assign(src, args.data)
          }
          return src
        },
      },
      crawlSourceRun: {
        findUnique: async (args: {
          where: {
            sourceId_scheduledSlot?: { sourceId: string; scheduledSlot: Date }
            id?: string
          }
        }) => {
          if (args.where.sourceId_scheduledSlot) {
            const { sourceId, scheduledSlot } = args.where.sourceId_scheduledSlot
            return (
              runs.find(
                (r) =>
                  r.sourceId === sourceId &&
                  r.scheduledSlot?.getTime() === scheduledSlot.getTime()
              ) ?? null
            )
          }
          if (args.where.id) {
            return runs.find((r) => r.id === args.where.id) ?? null
          }
          return null
        },
        findFirst: async (args: {
          where: {
            sourceId: string
            mode?: string
            status?: { in: string[] }
            scheduledSlot?: { not: null }
          }
          orderBy?: { scheduledSlot: "desc" | "asc" }
        }) => {
          let matches = runs.filter((r) => r.sourceId === args.where.sourceId)
          if (args.where.mode) {
            matches = matches.filter((r) => r.mode === args.where.mode)
          }
          if (args.where.status?.in) {
            matches = matches.filter((r) => args.where.status!.in.includes(r.status))
          }
          if (args.where.scheduledSlot) {
            matches = matches.filter((r) => r.scheduledSlot !== null)
          }
          if (args.orderBy?.scheduledSlot === "desc") {
            matches.sort((a, b) => b.scheduledSlot!.getTime() - a.scheduledSlot!.getTime())
          }
          return matches[0] ?? null
        },
      },
      crawlBatch: {
        findUnique: async (args: { where: { idempotencyKey: string } }) => {
          return batches.find((b) => b.idempotencyKey === args.where.idempotencyKey) ?? null
        },
      },
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          crawlBatch: {
            create: async (args: { data: Record<string, unknown> }) => {
              // Enforce idempotency unique constraint
              if (
                args.data.idempotencyKey &&
                batches.some((b) => b.idempotencyKey === args.data.idempotencyKey)
              ) {
                const err = new Error("Unique constraint failed on idempotency_key")
                ;(err as unknown as { code: string }).code = "P2002"
                throw err
              }
              const batch: MockBatch = {
                id: `batch-${randomUUID().slice(0, 8)}`,
                mode: args.data.mode as string,
                triggerType: args.data.triggerType as string,
                idempotencyKey: (args.data.idempotencyKey as string) ?? null,
                scheduledSlot: (args.data.scheduledSlot as Date) ?? null,
              }
              batches.push(batch)
              return batch
            },
          },
          crawlSourceRun: {
            create: async (args: { data: Record<string, unknown> }) => {
              // Enforce unique (sourceId, scheduledSlot) constraint
              if (
                args.data.scheduledSlot &&
                runs.some(
                  (r) =>
                    r.sourceId === args.data.sourceId &&
                    r.scheduledSlot?.getTime() === (args.data.scheduledSlot as Date).getTime()
                )
              ) {
                const err = new Error("Unique constraint failed on source_id + scheduled_slot")
                ;(err as unknown as { code: string }).code = "P2002"
                throw err
              }
              const run: MockRun = {
                id: `run-${randomUUID().slice(0, 8)}`,
                batchId: args.data.batchId as string,
                sourceId: args.data.sourceId as string,
                mode: args.data.mode as string,
                status: (args.data.status as string) ?? "queued",
                scheduledSlot: (args.data.scheduledSlot as Date) ?? null,
              }
              runs.push(run)
              return run
            },
          },
        }
        return cb(tx)
      },
    } as unknown as PrismaClient

    return { mockPrisma, sources, runs, batches }
  }

  it("never creates batches or runs for disabled sources", async () => {
    const { mockPrisma, batches } = createMockDb([
      { id: "s1", key: "meigen", name: "MeiGen", enabled: false, scheduleEnabled: true },
      { id: "s2", key: "prompthero", name: "PromptHero", enabled: true, scheduleEnabled: false },
    ])

    // Run tick at 06:00 VN
    const tickTime = new Date("2026-11-10T23:00:00.000Z")
    const tickResult = await runSchedulerTick(mockPrisma, tickTime)

    expect(tickResult.createdBatches.length).toBe(0)
    expect(batches.length).toBe(0)

    // Run catch-up
    const catchUpResult = await runSchedulerCatchUp(mockPrisma, { now: tickTime })
    expect(catchUpResult.enqueuedBatches.length).toBe(0)
    expect(batches.length).toBe(0)
  })

  it("enforces idempotency: running tick twice for same slot creates exactly 1 batch/run", async () => {
    const { mockPrisma, batches, runs } = createMockDb([
      { id: "s1", key: "meigen", name: "MeiGen", enabled: true, scheduleEnabled: true },
    ])

    // Wednesday 06:00:00 VN
    const wednesday600 = new Date("2026-11-10T23:00:00.000Z")

    // First tick creates batch & run
    const result1 = await runSchedulerTick(mockPrisma, wednesday600)
    expect(result1.createdBatches.length).toBe(1)
    expect(batches.length).toBe(1)
    expect(runs.length).toBe(1)

    // Second tick at same minute skips safely
    const result2 = await runSchedulerTick(mockPrisma, wednesday600)
    expect(result2.createdBatches.length).toBe(0)
    expect(result2.skippedSlots.length).toBe(1)
    expect(result2.skippedSlots[0]?.reason).toBe("already_exists")
    expect(batches.length).toBe(1)
    expect(runs.length).toBe(1)
  })

  it("skips scheduling when source currently has an active run in progress", async () => {
    const { mockPrisma, runs, batches } = createMockDb([
      { id: "s1", key: "meigen", name: "MeiGen", enabled: true, scheduleEnabled: true },
    ])

    // Pre-populate an active running job for MeiGen
    runs.push({
      id: "active-run-1",
      batchId: "batch-manual-1",
      sourceId: "s1",
      mode: "incremental_sync",
      status: "running",
      scheduledSlot: null,
    })

    const wednesday600 = new Date("2026-11-10T23:00:00.000Z")
    const result = await runSchedulerTick(mockPrisma, wednesday600)

    expect(result.createdBatches.length).toBe(0)
    expect(result.skippedSlots.length).toBe(1)
    expect(result.skippedSlots[0]?.reason).toBe("active_run_in_progress")
    expect(batches.length).toBe(0)
  })

  it("catch-up enqueues ONLY the single latest missed slot per source with triggerType 'catch_up'", async () => {
    const { mockPrisma, batches, runs } = createMockDb([
      { id: "s1", key: "meigen", name: "MeiGen", enabled: true, scheduleEnabled: true },
      { id: "s2", key: "prompthero", name: "PromptHero", enabled: true, scheduleEnabled: true },
    ])

    // Pre-populate last run 3 days ago for MeiGen: Monday 06:00 VN
    const mondaySlot = new Date("2026-11-08T23:00:00.000Z")
    runs.push({
      id: "old-run-meigen",
      batchId: "old-batch-meigen",
      sourceId: "s1",
      mode: "incremental_sync",
      status: "succeeded",
      scheduledSlot: mondaySlot,
    })

    // Now is Thursday 10:00 VN (offline across Tuesday and Wednesday)
    const thursdayNow = new Date("2026-11-12T03:00:00.000Z")

    const catchUpResult = await runSchedulerCatchUp(mockPrisma, { now: thursdayNow })

    // MeiGen missed Tuesday 06:00, Wednesday 06:00, Thursday 06:00 (3 missed slots)
    // PromptHero missed several slots as well
    // CRITICAL: Must enqueue EXACTLY 1 batch per source!
    expect(catchUpResult.enqueuedBatches.length).toBe(2)

    const meigenCatchUp = catchUpResult.enqueuedBatches.find(
      (b) => b.slot.sourceKey === "meigen"
    )
    expect(meigenCatchUp).toBeDefined()
    expect(meigenCatchUp?.triggerType).toBe("catch_up")
    // The enqueued slot must be the SINGLE LATEST missed slot (Thursday 06:00 VN)
    expect(meigenCatchUp?.slot.slotDateIso).toBe("2026-11-12T06:00:00+07:00")

    // Check DB records
    expect(batches.filter((b) => b.triggerType === "catch_up").length).toBe(2)

    // Re-running catch-up immediately does not duplicate
    const secondCatchUp = await runSchedulerCatchUp(mockPrisma, { now: thursdayNow })
    expect(secondCatchUp.enqueuedBatches.length).toBe(0)
  })

  it("triggers weekly reconcile scan on Sunday at staggered hours and not on other days", async () => {
    const { mockPrisma, batches } = createMockDb([
      { id: "s1", key: "meigen", name: "MeiGen", enabled: true, scheduleEnabled: true },
      { id: "s2", key: "prompthero", name: "PromptHero", enabled: true, scheduleEnabled: true },
      { id: "s3", key: "prompts-chat", name: "prompts.chat", enabled: true, scheduleEnabled: true },
      { id: "s4", key: "youmind", name: "YouMind", enabled: true, scheduleEnabled: true },
    ])

    // Sunday 2026-11-15 03:00:00 VN -> MeiGen reconcile_scan
    const sunday0300 = new Date("2026-11-14T20:00:00.000Z")
    const res1 = await runSchedulerTick(mockPrisma, sunday0300)
    expect(res1.createdBatches.length).toBe(1)
    expect(res1.createdBatches[0]?.slot.sourceKey).toBe("meigen")
    expect(res1.createdBatches[0]?.slot.mode).toBe("reconcile_scan")

    // Sunday 2026-11-15 03:20:00 VN -> PromptHero reconcile_scan
    const sunday0320 = new Date("2026-11-14T20:20:00.000Z")
    const res2 = await runSchedulerTick(mockPrisma, sunday0320)
    expect(res2.createdBatches.length).toBe(1)
    expect(res2.createdBatches[0]?.slot.sourceKey).toBe("prompthero")
    expect(res2.createdBatches[0]?.slot.mode).toBe("reconcile_scan")

    // Sunday 2026-11-15 03:40:00 VN -> prompts.chat reconcile_scan
    const sunday0340 = new Date("2026-11-14T20:40:00.000Z")
    const res3 = await runSchedulerTick(mockPrisma, sunday0340)
    expect(res3.createdBatches.length).toBe(1)
    expect(res3.createdBatches[0]?.slot.sourceKey).toBe("prompts-chat")
    expect(res3.createdBatches[0]?.slot.mode).toBe("reconcile_scan")

    // Sunday 2026-11-15 04:00:00 VN -> YouMind reconcile_scan
    const sunday0400 = new Date("2026-11-14T21:00:00.000Z")
    const res4 = await runSchedulerTick(mockPrisma, sunday0400)
    expect(res4.createdBatches.length).toBe(1)
    expect(res4.createdBatches[0]?.slot.sourceKey).toBe("youmind")
    expect(res4.createdBatches[0]?.slot.mode).toBe("reconcile_scan")

    // All 4 staggered weekly batches were recorded
    expect(batches.length).toBe(4)

    // Monday 2026-11-16 03:00:00 VN -> NOT Sunday, reconcile scan must NOT trigger!
    const monday0300 = new Date("2026-11-15T20:00:00.000Z")
    const resMon = await runSchedulerTick(mockPrisma, monday0300)
    expect(resMon.createdBatches.length).toBe(0)
  })

  it("persists actual computed due instant for cron with multiple slots per day without collision", async () => {
    // Custom cron: runs at 06:00 and 18:00 daily
    const { mockPrisma, batches, runs } = createMockDb([
      {
        id: "s1",
        key: "meigen",
        name: "MeiGen",
        enabled: true,
        scheduleEnabled: true,
        scheduleCron: "0 6,18 * * *",
      },
    ])

    // Wednesday 06:00:00 VN
    const wednesday0600 = new Date("2026-11-10T23:00:00.000Z")
    const res1 = await runSchedulerTick(mockPrisma, wednesday0600)
    expect(res1.createdBatches.length).toBe(1)
    expect(res1.createdBatches[0]?.slot.slotDate.toISOString()).toBe("2026-11-10T23:00:00.000Z")
    expect(res1.createdBatches[0]?.slot.slotId).toBe("meigen-incremental_sync-2026-11-11T06:00:00+07:00")
    expect(batches.length).toBe(1)
    expect(runs.length).toBe(1)
    expect(runs[0]?.scheduledSlot?.toISOString()).toBe("2026-11-10T23:00:00.000Z")

    // Mark first run as finished so activeRun check doesn't block the next slot
    runs[0]!.status = "succeeded"

    // Wednesday 18:00:00 VN on the same day
    const wednesday1800 = new Date("2026-11-11T11:00:00.000Z")
    const res2 = await runSchedulerTick(mockPrisma, wednesday1800)
    expect(res2.createdBatches.length).toBe(1)
    expect(res2.createdBatches[0]?.slot.slotDate.toISOString()).toBe("2026-11-11T11:00:00.000Z")
    expect(res2.createdBatches[0]?.slot.slotId).toBe("meigen-incremental_sync-2026-11-11T18:00:00+07:00")
    expect(batches.length).toBe(2)
    expect(runs.length).toBe(2)
    expect(runs[1]?.scheduledSlot?.toISOString()).toBe("2026-11-11T11:00:00.000Z")

    // Verify both runs persisted distinct timestamps on the same calendar day
    expect(runs[0]?.scheduledSlot?.toISOString()).not.toBe(runs[1]?.scheduledSlot?.toISOString())

    // Running tick again at 18:00 must detect existing run and skip safely
    const res2Duplicate = await runSchedulerTick(mockPrisma, wednesday1800)
    expect(res2Duplicate.createdBatches.length).toBe(0)
    expect(res2Duplicate.skippedSlots[0]?.reason).toBe("already_exists")
  })

  it.each([0, 29, 30, 45, 59])("runs a due cron slot at second %i of the minute", async (second) => {
    const { mockPrisma } = createMockDb([{
      id: "cron-seconds", key: "meigen", name: "MeiGen", enabled: true,
      scheduleEnabled: true, scheduleCron: "0 6 * * *",
    }])
    const now = new Date("2026-11-10T23:00:00.000Z")
    now.setUTCSeconds(second)
    const result = await runSchedulerTick(mockPrisma, now)
    expect(result.createdBatches).toHaveLength(1)
    expect(result.createdBatches[0]?.slot.slotDate.toISOString()).toBe("2026-11-10T23:00:00.000Z")
  })

  it("triggers weekly reconcile scan on Sunday independently when source has custom cron for incremental_sync", async () => {
    // MeiGen has custom cron for incremental_sync (runs at 06:00 daily),
    // and default weekly reconcile_scan on Sunday at 03:00 VN
    const { mockPrisma, batches, runs } = createMockDb([
      {
        id: "s1",
        key: "meigen",
        name: "MeiGen",
        enabled: true,
        scheduleEnabled: true,
        scheduleCron: "0 6 * * *",
      },
    ])

    // Sunday 03:00:00 VN -> Weekly reconcile scan MUST trigger despite custom cron for incremental_sync
    const sunday0300 = new Date("2026-11-14T20:00:00.000Z")
    const res1 = await runSchedulerTick(mockPrisma, sunday0300)
    expect(res1.createdBatches.length).toBe(1)
    expect(res1.createdBatches[0]?.slot.mode).toBe("reconcile_scan")
    expect(res1.createdBatches[0]?.slot.slotDate.toISOString()).toBe("2026-11-14T20:00:00.000Z")
    expect(res1.createdBatches[0]?.slot.slotId).toBe("meigen-reconcile_scan-2026-11-15T03:00:00+07:00")

    // Mark run as succeeded
    runs[0]!.status = "succeeded"

    // Sunday 06:00:00 VN -> Daily incremental_sync triggers according to custom cron
    const sunday0600 = new Date("2026-11-14T23:00:00.000Z")
    const res2 = await runSchedulerTick(mockPrisma, sunday0600)
    expect(res2.createdBatches.length).toBe(1)
    expect(res2.createdBatches[0]?.slot.mode).toBe("incremental_sync")
    expect(res2.createdBatches[0]?.slot.slotDate.toISOString()).toBe("2026-11-14T23:00:00.000Z")
    expect(res2.createdBatches[0]?.slot.slotId).toBe("meigen-incremental_sync-2026-11-15T06:00:00+07:00")

    expect(batches.length).toBe(2)
  })

  it("catchUp with multiple cron slots per day selects the most recent missed instant", async () => {
    // Custom cron: runs at 06:00 and 18:00 daily
    const { mockPrisma, runs } = createMockDb([
      {
        id: "s1",
        key: "meigen",
        name: "MeiGen",
        enabled: true,
        scheduleEnabled: true,
        scheduleCron: "0 6,18 * * *",
      },
    ])

    // Last recorded run was at 00:00 VN (prior to both slots)
    runs.push({
      id: "run-old",
      batchId: "batch-old",
      sourceId: "s1",
      mode: "incremental_sync",
      status: "succeeded",
      scheduledSlot: new Date("2026-11-10T17:00:00.000Z"),
    })

    // Now is 20:00 VN (both 06:00 and 18:00 were missed today)
    const now2000 = new Date("2026-11-11T13:00:00.000Z")
    const catchUpResult = await runSchedulerCatchUp(mockPrisma, { now: now2000 })

    // Must enqueue exactly 1 batch representing the most recent missed slot (18:00 VN)
    expect(catchUpResult.enqueuedBatches.length).toBe(1)
    const enqueued = catchUpResult.enqueuedBatches[0]!
    expect(enqueued.triggerType).toBe("catch_up")
    expect(enqueued.slot.slotId).toBe("meigen-incremental_sync-2026-11-11T18:00:00+07:00")
    expect(enqueued.slot.slotDate.toISOString()).toBe("2026-11-11T11:00:00.000Z")
  })

  it("starts and stops PromptScheduler class cleanly", async () => {
    const { mockPrisma } = createMockDb([])
    const scheduler = new PromptScheduler(mockPrisma, { checkIntervalMs: 10_000 })

    expect(scheduler.isActive()).toBe(false)
    scheduler.start()
    expect(scheduler.isActive()).toBe(true)
    await scheduler.stopAndWait()
    expect(scheduler.isActive()).toBe(false)
  })

  it("stopAndWait drains active in-flight tick/catchUp promises before resolving", async () => {
    let releaseQuery: () => void = () => {}
    const queryBlocked = new Promise<void>((res) => {
      releaseQuery = res
    })
    let queryFinished = false

    const slowMockDb = {
      promptSource: {
        findMany: async () => {
          await queryBlocked
          queryFinished = true
          return []
        },
      },
    } as unknown as Parameters<typeof runSchedulerTick>[0]

    const scheduler = new PromptScheduler(slowMockDb, { checkIntervalMs: 10_000 })
    const tickPromise = scheduler.tick(new Date("2026-11-10T23:00:00.000Z"))

    let stopResolved = false
    const stopPromise = scheduler.stopAndWait().then(() => {
      stopResolved = true
    })

    await new Promise((r) => setTimeout(r, 25))
    expect(queryFinished).toBe(false)
    expect(stopResolved).toBe(false)

    releaseQuery()
    await stopPromise
    await tickPromise
    expect(queryFinished).toBe(true)
    expect(stopResolved).toBe(true)
  })
})

const dbIntegrationEnabled = Boolean(process.env.DATABASE_URL_TEST)

describe.skipIf(!dbIntegrationEnabled)("Scheduler: database integration (PostgreSQL)", () => {
  let meigenSourceId: string
  const testSourceKey = "meigen" as const
  const createdBatchIds = new Set<string>()
  let originalSchedule: { enabled: boolean; scheduleEnabled: boolean; scheduleCron: string | null; lastCheckedAt: Date | null; nextRunAt: Date | null } | null = null
  const schedulerDb = new Proxy(prisma, {
    get(target, property, receiver) {
      if (property === "promptSource") {
        return new Proxy(target.promptSource, {
          get(delegate, key, delegateReceiver) {
            if (key === "findMany") {
              return (args: Parameters<typeof delegate.findMany>[0]) =>
                delegate.findMany({ ...args, where: { id: meigenSourceId } })
            }
            const value = Reflect.get(delegate, key, delegateReceiver)
            return typeof value === "function" ? value.bind(delegate) : value
          },
        })
      }
      const value = Reflect.get(target, property, receiver)
      return typeof value === "function" ? value.bind(target) : value
    },
  })

  beforeAll(async () => {
    const source = await prisma.promptSource.findUniqueOrThrow({ where: { key: testSourceKey } })
    meigenSourceId = source.id
    originalSchedule = { enabled: source.enabled, scheduleEnabled: source.scheduleEnabled, scheduleCron: source.scheduleCron, lastCheckedAt: source.lastCheckedAt, nextRunAt: source.nextRunAt }
    const existingRuns = await prisma.crawlSourceRun.count({ where: { sourceId: source.id } })
    if (existingRuns > 0) throw new Error("Scheduler integration fixture requires an unused test source; existing runs were preserved")
    await prisma.promptSource.update({ where: { id: source.id }, data: { enabled: true, scheduleEnabled: true, scheduleCron: "0 6 * * *" } })
  })

  afterEach(async () => {
    if (createdBatchIds.size > 0) {
      await prisma.crawlBatch.deleteMany({
        where: { id: { in: Array.from(createdBatchIds) } },
      })
      createdBatchIds.clear()
    }
    await prisma.promptSource.update({
      where: { id: meigenSourceId },
      data: { scheduleCron: "0 6 * * *" },
    })
  })

  afterAll(async () => {
    if (meigenSourceId && originalSchedule) await prisma.promptSource.update({ where: { id: meigenSourceId }, data: originalSchedule })
  })

  it("creates real crawl batch and run in Postgres with scheduledSlot and enforces unique constraint", async () => {
    const slotInstant = new Date("2026-11-10T23:00:00.000Z") // 2026-11-11 06:00:00 VN
    const slotId = formatScheduledSlot(testSourceKey, "incremental_sync", slotInstant)

    // Call createCrawlBatchWithRuns
    const result1 = await createCrawlBatchWithRuns(prisma, {
      mode: "incremental_sync",
      triggerType: "scheduler",
      sourceIds: [meigenSourceId],
      idempotencyKey: slotId,
      scheduledSlot: slotInstant,
      requestJson: { slotId, sourceKey: "meigen" },
    })

    expect(result1.status).toBe("created")
    if (result1.status === "created") {
      createdBatchIds.add(result1.batchId)

      // Verify row in crawlSourceRun table
      const run = await prisma.crawlSourceRun.findUnique({
        where: {
          sourceId_scheduledSlot: {
            sourceId: meigenSourceId,
            scheduledSlot: slotInstant,
          },
        },
      })
      expect(run).not.toBeNull()
      expect(run?.batchId).toBe(result1.batchId)
      expect(run?.scheduledSlot?.toISOString()).toBe(slotInstant.toISOString())
    }

    // Call again with same slot -> must return duplicate_scheduled_slot (enforced by DB unique constraint)
    const result2 = await createCrawlBatchWithRuns(prisma, {
      mode: "incremental_sync",
      triggerType: "scheduler",
      sourceIds: [meigenSourceId],
      idempotencyKey: `${slotId}-retry`,
      scheduledSlot: slotInstant,
    })

    expect(result2.status).toBe("duplicate_scheduled_slot")
  })

  it("executes real scheduler tick and records batch in database", async () => {
    // Wednesday 06:00:00 VN
    const wednesday600 = new Date("2026-11-10T23:00:00.000Z")

    const tickResult = await runSchedulerTick(schedulerDb, wednesday600)
    expect(tickResult.createdBatches.length).toBeGreaterThanOrEqual(1)

    for (const b of tickResult.createdBatches) {
      createdBatchIds.add(b.batchId)
    }

    // Second tick at same time must skip gracefully
    const secondTick = await runSchedulerTick(schedulerDb, wednesday600)
    const skipped = secondTick.skippedSlots.find(
      (s) => s.slot.sourceKey === testSourceKey && s.reason === "already_exists"
    )
    expect(skipped).toBeDefined()
  })

  it("executes real catch-up in database with triggerType 'catch_up'", async () => {
    // Offline simulated to 12:00 VN
    const noonTime = new Date("2026-11-11T05:00:00.000Z")

    const catchUpResult = await runSchedulerCatchUp(schedulerDb, { now: noonTime })
    expect(catchUpResult.enqueuedBatches.length).toBeGreaterThanOrEqual(1)

    for (const b of catchUpResult.enqueuedBatches) {
      createdBatchIds.add(b.batchId)
      expect(b.triggerType).toBe("catch_up")

      const batch = await prisma.crawlBatch.findUnique({
        where: { id: b.batchId },
      })
      expect(batch?.triggerType).toBe("catch_up")
    }
  })

  it("executes real scheduler tick with multiple cron slots per day and persists exact due instants in database", async () => {
    // Configure MeiGen with custom cron running at 06:00 and 18:00 daily
    await prisma.promptSource.update({
      where: { id: meigenSourceId },
      data: { scheduleCron: "0 6,18 * * *" },
    })

    // Tick 1: Wednesday 06:00:00 VN
    const wednesday0600 = new Date("2026-11-10T23:00:00.000Z")
    const res1 = await runSchedulerTick(schedulerDb, wednesday0600)
    expect(res1.createdBatches.length).toBe(1)
    const batch1 = res1.createdBatches[0]!
    createdBatchIds.add(batch1.batchId)
    expect(batch1.slot.slotDate.toISOString()).toBe("2026-11-10T23:00:00.000Z")
    expect(batch1.slot.slotId).toBe(`${testSourceKey}-incremental_sync-2026-11-11T06:00:00+07:00`)

    // Verify persisted record in Postgres
    const run1 = await prisma.crawlSourceRun.findUnique({
      where: {
        sourceId_scheduledSlot: {
          sourceId: meigenSourceId,
          scheduledSlot: wednesday0600,
        },
      },
    })
    expect(run1).not.toBeNull()
    expect(run1?.scheduledSlot?.toISOString()).toBe("2026-11-10T23:00:00.000Z")

    // Mark run1 as finished so activeRun check does not block the evening slot
    await prisma.crawlSourceRun.update({
      where: { id: run1!.id },
      data: { status: "succeeded" },
    })

    // Tick 2: Wednesday 18:00:00 VN on the same day
    const wednesday1800 = new Date("2026-11-11T11:00:00.000Z")
    const res2 = await runSchedulerTick(schedulerDb, wednesday1800)
    expect(res2.createdBatches.length).toBe(1)
    const batch2 = res2.createdBatches[0]!
    createdBatchIds.add(batch2.batchId)
    expect(batch2.slot.slotDate.toISOString()).toBe("2026-11-11T11:00:00.000Z")
    expect(batch2.slot.slotId).toBe(`${testSourceKey}-incremental_sync-2026-11-11T18:00:00+07:00`)

    // Verify both runs are persisted concurrently with distinct scheduledSlot timestamps
    const run2 = await prisma.crawlSourceRun.findUnique({
      where: {
        sourceId_scheduledSlot: {
          sourceId: meigenSourceId,
          scheduledSlot: wednesday1800,
        },
      },
    })
    expect(run2).not.toBeNull()
    expect(run2?.scheduledSlot?.toISOString()).toBe("2026-11-11T11:00:00.000Z")
    expect(run1?.scheduledSlot?.toISOString()).not.toBe(run2?.scheduledSlot?.toISOString())

    // Tick 3: Second tick at 18:00:00 VN must skip gracefully as already_exists
    const res3 = await runSchedulerTick(schedulerDb, wednesday1800)
    expect(res3.createdBatches.length).toBe(0)
    const skipped = res3.skippedSlots.find(
      (s) => s.slot.sourceKey === testSourceKey && s.reason === "already_exists"
    )
    expect(skipped).toBeDefined()
  })
})
