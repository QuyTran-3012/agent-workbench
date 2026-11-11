import {
  CRAWL_MODES,
  type CrawlMode,
  type PromptSourceKey,
} from "../contracts"
import {
  type DayOfWeek,
  type ScheduledSlotInfo,
  type ScheduleRule,
  VIETNAM_OFFSET_MINUTES,
  VIETNAM_OFFSET_STRING,
  VIETNAM_TIMEZONE,
} from "./types"

export interface ZonedDateParts {
  year: number
  month: number // 1 - 12
  day: number // 1 - 31
  hour: number // 0 - 23
  minute: number // 0 - 59
  second: number // 0 - 59
  dayOfWeek: DayOfWeek // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  offsetMinutes: number
}

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

/**
 * Extracts calendar date parts for a given instant in a target timezone.
 * Defaults to Vietnam timezone (Asia/Ho_Chi_Minh, UTC+7).
 */
export function getZonedDateParts(
  date: Date,
  timezone: string = VIETNAM_TIMEZONE
): ZonedDateParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    weekday: "short",
    hourCycle: "h23",
  })

  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value])
  )

  const year = parseInt(parts.year ?? "1970", 10)
  const month = parseInt(parts.month ?? "1", 10)
  const day = parseInt(parts.day ?? "1", 10)
  const hour = parseInt(parts.hour ?? "0", 10)
  const minute = parseInt(parts.minute ?? "0", 10)
  const second = parseInt(parts.second ?? "0", 10)
  const dayOfWeek = WEEKDAY_MAP[parts.weekday ?? "Sun"] ?? 0

  // For Asia/Ho_Chi_Minh, offset is constant +07:00 (+420 minutes) without DST.
  let offsetMinutes = VIETNAM_OFFSET_MINUTES
  if (timezone !== VIETNAM_TIMEZONE) {
    const utcVal = Date.UTC(year, month - 1, day, hour, minute, second)
    offsetMinutes = Math.round((utcVal - date.getTime()) / 60000)
  }

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayOfWeek,
    offsetMinutes,
  }
}

/**
 * Converts local calendar date components in a given timezone into a UTC Date.
 */
export function zonedDateToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0,
  timezone: string = VIETNAM_TIMEZONE
): Date {
  if (timezone === VIETNAM_TIMEZONE) {
    // Constant +07:00 (subtract 7 hours to get UTC)
    return new Date(Date.UTC(year, month - 1, day, hour - 7, minute, second))
  }

  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second)
  const parts = getZonedDateParts(new Date(utcGuess), timezone)
  return new Date(utcGuess - parts.offsetMinutes * 60000)
}

/**
 * Formats a Date into ISO 8601 string with timezone offset:
 * e.g. "2026-11-11T06:00:00+07:00"
 */
export function formatSlotDate(
  date: Date,
  timezone: string = VIETNAM_TIMEZONE
): string {
  const parts = getZonedDateParts(date, timezone)
  const y = String(parts.year).padStart(4, "0")
  const m = String(parts.month).padStart(2, "0")
  const d = String(parts.day).padStart(2, "0")
  const hh = String(parts.hour).padStart(2, "0")
  const mm = String(parts.minute).padStart(2, "0")
  const ss = String(parts.second).padStart(2, "0")

  let offsetStr = VIETNAM_OFFSET_STRING
  if (timezone !== VIETNAM_TIMEZONE) {
    const sign = parts.offsetMinutes >= 0 ? "+" : "-"
    const absMin = Math.abs(parts.offsetMinutes)
    const offH = String(Math.floor(absMin / 60)).padStart(2, "0")
    const offM = String(absMin % 60).padStart(2, "0")
    offsetStr = `${sign}${offH}:${offM}`
  }

  return `${y}-${m}-${d}T${hh}:${mm}:${ss}${offsetStr}`
}

/**
 * Formats canonical slot identifier:
 * `${sourceKey}-${mode}-${slotDateStr}`
 * e.g. "meigen-incremental_sync-2026-11-11T06:00:00+07:00"
 */
export function formatScheduledSlot(
  sourceKey: PromptSourceKey,
  mode: CrawlMode,
  date: Date,
  timezone: string = VIETNAM_TIMEZONE
): string {
  const slotDateIso = formatSlotDate(date, timezone)
  return `${sourceKey}-${mode}-${slotDateIso}`
}

/**
 * Parses a slot identifier string into its components.
 * Example input: "meigen-incremental_sync-2026-11-11T06:00:00+07:00"
 * Handles hyphenated source keys such as "prompts-chat".
 */
export function parseScheduledSlot(slotId: string): ScheduledSlotInfo {
  const modePatterns = CRAWL_MODES.join("|")
  const regex = new RegExp(
    `^(.+?)-(${modePatterns})-(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(?::\\d{2})?(?:[+-]\\d{2}:\\d{2}|Z))$`
  )

  const match = slotId.match(regex)
  if (!match) {
    throw new Error(`INVALID_SCHEDULED_SLOT_FORMAT: "${slotId}"`)
  }

  const sourceKey = match[1] as PromptSourceKey
  const mode = match[2] as CrawlMode
  let slotDateIso = match[3]!

  // Ensure seconds are included if missing (e.g. 06:00+07:00 -> 06:00:00+07:00)
  if (!slotDateIso.includes(":", 14)) {
    const offsetIndex = slotDateIso.search(/[+-]|Z/)
    if (offsetIndex > 0) {
      slotDateIso = `${slotDateIso.slice(0, offsetIndex)}:00${slotDateIso.slice(offsetIndex)}`
    }
  }

  const slotDate = new Date(slotDateIso)
  if (isNaN(slotDate.getTime())) {
    throw new Error(`INVALID_SCHEDULED_SLOT_DATE: "${slotDateIso}"`)
  }

  return {
    slotId,
    sourceKey,
    mode,
    slotDate,
    slotDateIso,
  }
}

/**
 * Safely parses a slot identifier, returning null if invalid.
 */
export function tryParseScheduledSlot(slotId: string): ScheduledSlotInfo | null {
  try {
    return parseScheduledSlot(slotId)
  } catch {
    return null
  }
}

interface ParsedCron {
  minutes: Set<number>
  hours: Set<number>
  doms: Set<number>
  months: Set<number>
  dows: Set<number>
}

function parseCronField(field: string, min: number, max: number): Set<number> {
  const result = new Set<number>()
  const items = field.split(",")
  for (const item of items) {
    if (item === "*") {
      for (let i = min; i <= max; i++) result.add(i)
    } else if (item.startsWith("*/")) {
      const step = parseInt(item.slice(2), 10)
      if (isNaN(step) || step <= 0) throw new Error(`Invalid cron step: ${item}`)
      for (let i = min; i <= max; i += step) result.add(i)
    } else if (item.includes("-")) {
      const [startStr, endPart] = item.split("-")
      const [endStr, stepStr] = endPart!.split("/")
      const start = parseInt(startStr!, 10)
      const end = parseInt(endStr!, 10)
      const step = stepStr ? parseInt(stepStr, 10) : 1
      if (isNaN(start) || isNaN(end) || isNaN(step) || step <= 0) {
        throw new Error(`Invalid cron range: ${item}`)
      }
      for (let i = start; i <= end; i += step) {
        if (i >= min && i <= max) result.add(i)
      }
    } else {
      const num = parseInt(item, 10)
      if (isNaN(num) || num < min || num > max) {
        throw new Error(`Invalid cron number: ${item} (expected ${min}-${max})`)
      }
      result.add(num)
    }
  }
  return result
}

function parseCronExpression(cron: string): ParsedCron {
  const tokens = cron.trim().split(/\s+/)
  if (tokens.length !== 5) {
    throw new Error(`CRON_EXPRESSION_REQUIRES_5_FIELDS: "${cron}"`)
  }
  const [minStr, hourStr, domStr, monthStr, dowStr] = tokens

  const dows = parseCronField(dowStr!, 0, 7)
  // Standard cron: 0 and 7 both represent Sunday
  if (dows.has(7)) dows.add(0)
  if (dows.has(0)) dows.add(7)

  return {
    minutes: parseCronField(minStr!, 0, 59),
    hours: parseCronField(hourStr!, 0, 23),
    doms: parseCronField(domStr!, 1, 31),
    months: parseCronField(monthStr!, 1, 12),
    dows,
  }
}

/**
 * Computes the next scheduled slot for a given source and schedule definition.
 * Strictly after `fromDate` unless `options.inclusive` is true.
 */
export function computeNextScheduledSlot(
  sourceKey: PromptSourceKey,
  mode: CrawlMode,
  cronOrSchedule: ScheduleRule | string,
  fromDate: Date = new Date(),
  options?: {
    inclusive?: boolean
    timezone?: string
  }
): ScheduledSlotInfo {
  const timezone =
    typeof cronOrSchedule === "object" && cronOrSchedule.timezone
      ? cronOrSchedule.timezone
      : options?.timezone ?? VIETNAM_TIMEZONE
  const inclusive = options?.inclusive ?? false

  if (typeof cronOrSchedule === "string") {
    // 5-field cron expression
    const cron = parseCronExpression(cronOrSchedule)
    let candidate = new Date(fromDate.getTime())
    if (!inclusive) {
      candidate = new Date(candidate.getTime() + 60000)
    }

    // Reset seconds and milliseconds
    const initialParts = getZonedDateParts(candidate, timezone)
    candidate = zonedDateToUtc(
      initialParts.year,
      initialParts.month,
      initialParts.day,
      initialParts.hour,
      initialParts.minute,
      0,
      timezone
    )

    // Search forward up to 366 days
    const limitMs = fromDate.getTime() + 366 * 24 * 60 * 60 * 1000
    while (candidate.getTime() <= limitMs) {
      const parts = getZonedDateParts(candidate, timezone)

      if (!cron.months.has(parts.month)) {
        // Jump to start of next month
        const nextMonth = parts.month === 12 ? 1 : parts.month + 1
        const nextYear = parts.month === 12 ? parts.year + 1 : parts.year
        candidate = zonedDateToUtc(nextYear, nextMonth, 1, 0, 0, 0, timezone)
        continue
      }

      if (!cron.doms.has(parts.day) || !cron.dows.has(parts.dayOfWeek)) {
        // Jump to start of next day
        candidate = new Date(candidate.getTime() + (24 - parts.hour) * 3600000 - parts.minute * 60000)
        continue
      }

      if (!cron.hours.has(parts.hour)) {
        // Jump to start of next hour
        candidate = new Date(candidate.getTime() + (60 - parts.minute) * 60000)
        continue
      }

      if (cron.minutes.has(parts.minute)) {
        const slotDateIso = formatSlotDate(candidate, timezone)
        const slotId = `${sourceKey}-${mode}-${slotDateIso}`
        return {
          slotId,
          sourceKey,
          mode,
          slotDate: candidate,
          slotDateIso,
        }
      }

      candidate = new Date(candidate.getTime() + 60000)
    }

    throw new Error(`NO_NEXT_SLOT_FOUND_WITHIN_1_YEAR: cron="${cronOrSchedule}"`)
  }

  // ScheduleRule object (hour, minute, optional dayOfWeek)
  const rule = cronOrSchedule
  const allowedDows =
    rule.dayOfWeek !== undefined
      ? Array.isArray(rule.dayOfWeek)
        ? new Set(rule.dayOfWeek)
        : new Set([rule.dayOfWeek])
      : null

  const fromParts = getZonedDateParts(fromDate, timezone)

  // Search day-by-day starting from today in local calendar
  for (let dayOffset = 0; dayOffset <= 366; dayOffset++) {
    // Construct local midnight for dayOffset
    const candidateDay = new Date(
      Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day + dayOffset)
    )
    const cYear = candidateDay.getUTCFullYear()
    const cMonth = candidateDay.getUTCMonth() + 1
    const cDay = candidateDay.getUTCDate()

    const slotInstant = zonedDateToUtc(
      cYear,
      cMonth,
      cDay,
      rule.hour,
      rule.minute,
      0,
      timezone
    )

    // Check weekday filter if specified
    if (allowedDows) {
      const slotParts = getZonedDateParts(slotInstant, timezone)
      if (!allowedDows.has(slotParts.dayOfWeek)) {
        continue
      }
    }

    const matches = inclusive
      ? slotInstant.getTime() >= fromDate.getTime()
      : slotInstant.getTime() > fromDate.getTime()

    if (matches) {
      const slotDateIso = formatSlotDate(slotInstant, timezone)
      const slotId = `${sourceKey}-${mode}-${slotDateIso}`
      return {
        slotId,
        sourceKey,
        mode,
        slotDate: slotInstant,
        slotDateIso,
      }
    }
  }

  throw new Error(`NO_NEXT_SLOT_FOUND_FOR_RULE: ${JSON.stringify(rule)}`)
}

/**
 * Detects missed slots between the last run slot and now.
 * Used during catch-up after worker offline or restart.
 *
 * @param sourceKey - Prompt source key
 * @param mode - Crawl mode
 * @param cronOrSchedule - Schedule rule or cron expression
 * @param lastRunSlot - Last run slot instant, slot ID, or null if unknown
 * @param now - Current reference time
 * @param options - Lookback and limit options
 * @returns Array of missed slots in chronological order
 */
export function detectMissedSlots(
  sourceKey: PromptSourceKey,
  mode: CrawlMode,
  cronOrSchedule: ScheduleRule | string,
  lastRunSlot: Date | string | ScheduledSlotInfo | null | undefined,
  now: Date = new Date(),
  options?: {
    lookbackHours?: number
    timezone?: string
    maxSlots?: number
  }
): ScheduledSlotInfo[] {
  const timezone =
    typeof cronOrSchedule === "object" && cronOrSchedule.timezone
      ? cronOrSchedule.timezone
      : options?.timezone ?? VIETNAM_TIMEZONE

  let startDate: Date
  if (lastRunSlot instanceof Date) {
    startDate = lastRunSlot
  } else if (typeof lastRunSlot === "string") {
    const parsed = tryParseScheduledSlot(lastRunSlot)
    startDate = parsed ? parsed.slotDate : new Date(lastRunSlot)
  } else if (lastRunSlot && typeof lastRunSlot === "object" && "slotDate" in lastRunSlot) {
    startDate = lastRunSlot.slotDate
  } else {
    // Determine default lookback window based on whether schedule is weekly or daily
    const isWeekly =
      typeof cronOrSchedule === "object" && cronOrSchedule.dayOfWeek !== undefined
    const defaultHours = isWeekly ? 168 : 48
    const lookbackHours = options?.lookbackHours ?? defaultHours
    startDate = new Date(now.getTime() - lookbackHours * 3600000)
  }

  if (isNaN(startDate.getTime())) {
    throw new Error("INVALID_START_DATE_FOR_MISSED_SLOTS")
  }

  const maxSlots = options?.maxSlots ?? 100
  const missedSlots: ScheduledSlotInfo[] = []
  let cursor = startDate

  while (missedSlots.length < maxSlots) {
    const nextSlot = computeNextScheduledSlot(
      sourceKey,
      mode,
      cronOrSchedule,
      cursor,
      { inclusive: false, timezone }
    )

    if (nextSlot.slotDate.getTime() > now.getTime()) {
      // Slot is in the future; not missed yet
      break
    }

    missedSlots.push(nextSlot)
    cursor = nextSlot.slotDate
  }

  return missedSlots
}
