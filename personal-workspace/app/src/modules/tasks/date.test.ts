import { describe, expect, test } from "vitest"

import {
  compareDateOnly,
  dateOnlyToDbDate,
  dbDateToDateOnly,
  formatDateOnlyForLocale,
  formatDateTimeInVietnam,
  formatTodayHeaderDate,
  getTodayDateOnly,
  isTaskDueToday,
  isTaskOverdue,
  isValidDateOnly,
  parseDateOnly,
} from "./date"
import { formatTicketKey, normalizeTicketKey } from "./types"
import {
  CreateTaskInputSchema,
  sanitizeTaskListQuery,
  validateWithSchema,
} from "./validation"

describe("tasks date utilities (Asia/Ho_Chi_Minh date-only)", () => {
  test("crosses midnight accurately in Asia/Ho_Chi_Minh (UTC+7)", () => {
    // 2026-11-10T16:59:59.999Z === 2026-11-10 23:59:59.999 +07:00
    const beforeMidnight = new Date("2026-11-10T16:59:59.999Z")
    expect(getTodayDateOnly(beforeMidnight)).toBe("2026-11-10")

    // 2026-11-10T17:00:00.000Z === 2026-11-11 00:00:00.000 +07:00
    const atMidnight = new Date("2026-11-10T17:00:00.000Z")
    expect(getTodayDateOnly(atMidnight)).toBe("2026-11-11")

    // Year boundary in UTC+7
    expect(getTodayDateOnly(new Date("2026-12-31T16:59:59.000Z"))).toBe(
      "2026-12-31"
    )
    expect(getTodayDateOnly(new Date("2026-12-31T17:00:00.000Z"))).toBe(
      "2027-01-01"
    )
  })

  test("validates leap years and calendar days strictly", () => {
    expect(isValidDateOnly("2024-02-29")).toBe(true)
    expect(isValidDateOnly("2000-02-29")).toBe(true)
    expect(isValidDateOnly("2025-02-29")).toBe(false)
    expect(isValidDateOnly("2100-02-29")).toBe(false)
    expect(isValidDateOnly("2026-04-31")).toBe(false)
    expect(isValidDateOnly("2026-00-10")).toBe(false)
    expect(isValidDateOnly("2026-13-01")).toBe(false)
    expect(isValidDateOnly("2026-11-00")).toBe(false)
    expect(isValidDateOnly("2026-2-5")).toBe(false)
    expect(isValidDateOnly("2026-11-11T00:00:00Z")).toBe(false)

    expect(parseDateOnly("2024-02-29")).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    })
    expect(parseDateOnly("2025-02-29")).toBeNull()
  })

  test("preserves years below 100 and rejects year zero", () => {
    expect(isValidDateOnly("0000-01-01")).toBe(false)
    expect(() => dateOnlyToDbDate("0000-01-01")).toThrow("INVALID_DATE_ONLY")
    expect(
      CreateTaskInputSchema.safeParse({ title: "Test", dueDate: "0000-01-01" })
        .success
    ).toBe(false)
    for (const sample of [
      "0001-01-01",
      "0004-02-29",
      "0099-12-31",
      "0100-01-01",
      "9999-12-31",
    ]) {
      expect(dbDateToDateOnly(dateOnlyToDbDate(sample))).toBe(sample)
      for (const locale of ["vi", "en"] as const) {
        const formatted = formatDateOnlyForLocale(sample, locale, "numeric")
        expect(formatted).toContain(String(Number(sample.slice(0, 4))))
        expect(formatted).not.toContain("1901")
        expect(formatted).not.toContain("1999")
      }
    }
  })

  test("round-trips date-only through DB Date UTC midnight without day shift", () => {
    const samples = ["2024-02-29", "2026-01-01", "2026-11-11", "2026-12-31"]
    for (const sample of samples) {
      const dbDate = dateOnlyToDbDate(sample)
      expect(dbDateToDateOnly(dbDate)).toBe(sample)
    }
    expect(dbDateToDateOnly(null)).toBeNull()
    expect(dbDateToDateOnly(undefined)).toBeNull()
  })

  test("evaluates overdue and due-today without treating done tickets as overdue", () => {
    const today = "2026-11-11"
    expect(compareDateOnly("2026-11-10", today)).toBe(-1)
    expect(compareDateOnly("2026-11-11", today)).toBe(0)
    expect(compareDateOnly("2026-11-12", today)).toBe(1)

    expect(isTaskOverdue("2026-11-10", "to_do", today)).toBe(true)
    expect(isTaskOverdue("2026-11-10", "done", today)).toBe(false)
    expect(isTaskOverdue("2026-11-11", "to_do", today)).toBe(false)
    expect(isTaskOverdue(null, "to_do", today)).toBe(false)

    expect(isTaskDueToday("2026-11-11", "in_progress", today)).toBe(true)
    expect(isTaskDueToday("2026-11-11", "done", today)).toBe(false)
    expect(isTaskDueToday("2026-11-10", "in_progress", today)).toBe(false)
  })

  test("formats date-only without timezone drift", () => {
    const viNumeric = formatDateOnlyForLocale("2026-11-05", "vi", "numeric")
    const enNumeric = formatDateOnlyForLocale("2026-11-05", "en", "numeric")
    expect(viNumeric).toContain("05")
    expect(viNumeric).toContain("11")
    expect(viNumeric).toContain("2026")
    expect(enNumeric).toContain("05")
    expect(enNumeric).toContain("11")
    expect(enNumeric).toContain("2026")

    const headerEn = formatTodayHeaderDate(
      new Date("2026-11-10T17:30:00.000Z"),
      "en"
    )
    expect(headerEn).toContain("11")
    expect(headerEn).toContain("2026")

    const dtVi = formatDateTimeInVietnam("2026-11-10T17:30:00.000Z", "vi")
    expect(dtVi).toContain("11")
    expect(dtVi).toContain("00:30")
  })
})

describe("tasks types and validation helpers", () => {
  test("formats and normalizes ticket keys", () => {
    expect(formatTicketKey(1)).toBe("TASK-001")
    expect(formatTicketKey(42)).toBe("TASK-042")
    expect(formatTicketKey(999)).toBe("TASK-999")
    expect(formatTicketKey(1000)).toBe("TASK-1000")

    expect(normalizeTicketKey(" task-007 ")).toBe("TASK-007")
    expect(normalizeTicketKey("TASK-1234")).toBe("TASK-1234")
    expect(normalizeTicketKey("TASK-1")).toBeNull()
    expect(normalizeTicketKey("invalid")).toBeNull()
  })

  test("validates create input, date-only, and label deduplication", () => {
    const valid = validateWithSchema(CreateTaskInputSchema, {
      title: "  Fix date bug  ",
      dueDate: "2024-02-29",
      labels: ["Bug", "bug", "  Frontend "],
    })
    expect(valid.ok).toBe(true)
    if (valid.ok) {
      expect(valid.data.title).toBe("Fix date bug")
      expect(valid.data.type).toBe("task")
      expect(valid.data.status).toBe("to_do")
      expect(valid.data.priority).toBe("medium")
      expect(valid.data.dueDate).toBe("2024-02-29")
      expect(valid.data.labels).toEqual(["Bug", "Frontend"])
    }

    const badLeap = validateWithSchema(CreateTaskInputSchema, {
      title: "Bad date",
      dueDate: "2025-02-29",
    })
    expect(badLeap.ok).toBe(false)

    const tooManyLabels = validateWithSchema(CreateTaskInputSchema, {
      title: "Many labels",
      labels: Array.from({ length: 11 }, (_, i) => `tag-${i}`),
    })
    expect(tooManyLabels.ok).toBe(false)
  })

  test("sanitizes invalid URL query parameters to safe defaults", () => {
    const query = sanitizeTaskListQuery({
      q: "  TASK-001  ",
      type: ["bug", "invalid_type", "bug"],
      status: "not_a_status",
      priority: "urgent,high",
      due: "bogus",
      archive: "archived",
      sort: "hacked",
      page: "-2",
      pageSize: "500",
    })

    expect(query).toEqual({
      q: "TASK-001",
      type: ["bug"],
      status: undefined,
      priority: ["urgent", "high"],
      label: undefined,
      due: "all",
      archive: "archived",
      attention: undefined,
      sort: "updated_desc",
      view: "list",
      page: 1,
      pageSize: 20,
    })

    const attentionQuery = sanitizeTaskListQuery({
      archive: "archived",
      attention: "in_progress",
    })
    expect(attentionQuery.attention).toBe("in_progress")
    expect(attentionQuery.archive).toBe("active")
  })
})
