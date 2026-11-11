import type { TaskStatus } from "./types"

export const TASKS_TIMEZONE = "Asia/Ho_Chi_Minh" as const

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export type ParsedDateOnly = {
  year: number
  month: number
  day: number
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31
    case 4:
    case 6:
    case 9:
    case 11:
      return 30
    case 2:
      return isLeapYear(year) ? 29 : 28
    default:
      return 0
  }
}

export function parseDateOnly(value: string): ParsedDateOnly | null {
  if (typeof value !== "string") return null
  const match = DATE_ONLY_PATTERN.exec(value)
  if (!match) return null

  const year = Number(match[1])
  if (year < 1) return null
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12) return null

  const maxDay = daysInMonth(year, month)
  if (day < 1 || day > maxDay) return null

  return { year, month, day }
}

export function isValidDateOnly(value: string): boolean {
  return parseDateOnly(value) !== null
}

/**
 * Returns the calendar date (YYYY-MM-DD) in Asia/Ho_Chi_Minh for the given instant.
 */
export function getTodayDateOnly(now: Date = new Date()): string {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error("INVALID_DATE")
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TASKS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)

  const year = parts.find((p) => p.type === "year")?.value
  const month = parts.find((p) => p.type === "month")?.value
  const day = parts.find((p) => p.type === "day")?.value

  if (!year || !month || !day) {
    throw new Error("FAILED_TO_FORMAT_VIETNAM_DATE")
  }

  return `${year}-${month}-${day}`
}

export function compareDateOnly(a: string, b: string): -1 | 0 | 1 {
  if (!isValidDateOnly(a) || !isValidDateOnly(b)) {
    throw new Error("INVALID_DATE_ONLY")
  }
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

export function isTaskOverdue(
  dueDate: string | null,
  status: TaskStatus,
  today: string
): boolean {
  if (!dueDate || status === "done") return false
  return compareDateOnly(dueDate, today) < 0
}

export function isTaskDueToday(
  dueDate: string | null,
  status: TaskStatus,
  today: string
): boolean {
  if (!dueDate || status === "done") return false
  return compareDateOnly(dueDate, today) === 0
}

/**
 * Converts a validated YYYY-MM-DD calendar date to a UTC midnight Date solely
 * for binding Prisma `@db.Date` / `@prisma/adapter-pg` date parameters.
 */
export function dateOnlyToDbDate(dateOnly: string): Date {
  const parsed = parseDateOnly(dateOnly)
  if (!parsed) {
    throw new Error("INVALID_DATE_ONLY")
  }
  const result = new Date(0)
  result.setUTCFullYear(parsed.year, parsed.month - 1, parsed.day)
  return result
}

/**
 * Extracts YYYY-MM-DD from a Date returned for a PostgreSQL DATE column.
 */
export function dbDateToDateOnly(
  dbDate: Date | null | undefined
): string | null {
  if (!dbDate) return null
  const year = String(dbDate.getUTCFullYear()).padStart(4, "0")
  const month = String(dbDate.getUTCMonth() + 1).padStart(2, "0")
  const day = String(dbDate.getUTCDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/**
 * Formats a date-only string for display without shifting days across timezones.
 */
export function formatDateOnlyForLocale(
  dateOnly: string,
  locale: "vi" | "en",
  style: "short" | "numeric" = "short"
): string {
  const parsed = parseDateOnly(dateOnly)
  if (!parsed) return dateOnly

  const utcDate = dateOnlyToDbDate(dateOnly)
  const tag = locale === "vi" ? "vi-VN" : "en-US"
  if (style === "numeric") {
    return new Intl.DateTimeFormat(tag, {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(utcDate)
  }

  return new Intl.DateTimeFormat(tag, {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(utcDate)
}

export function formatTodayHeaderDate(
  now: Date = new Date(),
  locale: "vi" | "en"
): string {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error("INVALID_DATE")
  }
  const tag = locale === "vi" ? "vi-VN" : "en-US"
  return new Intl.DateTimeFormat(tag, {
    timeZone: TASKS_TIMEZONE,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(now)
}

export function formatDateTimeInVietnam(
  value: string | Date,
  locale: "vi" | "en"
): string {
  const date = typeof value === "string" ? new Date(value) : value
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : ""
  }
  const tag = locale === "vi" ? "vi-VN" : "en-US"
  return new Intl.DateTimeFormat(tag, {
    timeZone: TASKS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date)
}
