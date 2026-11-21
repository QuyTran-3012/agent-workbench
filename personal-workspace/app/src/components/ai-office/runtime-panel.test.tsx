import { describe, expect, it } from "vitest"

import { formatUptime } from "./runtime-panel"

describe("formatUptime", () => {
  it("returns dash for null or undefined or invalid date", () => {
    expect(formatUptime(null)).toBe("—")
    expect(formatUptime(undefined)).toBe("—")
    expect(formatUptime("not-a-date")).toBe("—")
  })

  it("returns dash for future dates", () => {
    const now = 1_000_000
    const future = new Date(now + 10_000).toISOString()
    expect(formatUptime(future, now)).toBe("—")
  })

  it("formats seconds correctly for diff < 60s", () => {
    const now = 1_000_000
    const start = new Date(now - 45_000).toISOString()
    expect(formatUptime(start, now)).toBe("45s")
  })

  it("formats minutes correctly for diff < 1 hour", () => {
    const now = 1_000_000
    const start = new Date(now - 15 * 60 * 1000).toISOString()
    expect(formatUptime(start, now)).toBe("15m")
  })

  it("formats hours and minutes correctly for diff < 24 hours", () => {
    const now = 10_000_000
    const start = new Date(now - (3 * 3600 + 12 * 60) * 1000).toISOString()
    expect(formatUptime(start, now)).toBe("3h 12m")

    const startExactHour = new Date(now - 4 * 3600 * 1000).toISOString()
    expect(formatUptime(startExactHour, now)).toBe("4h")
  })

  it("formats days and hours correctly for diff >= 24 hours", () => {
    const now = 100_000_000
    const start = new Date(now - (2 * 86400 + 5 * 3600) * 1000).toISOString()
    expect(formatUptime(start, now)).toBe("2d 5h")

    const startExactDay = new Date(now - 3 * 86400 * 1000).toISOString()
    expect(formatUptime(startExactDay, now)).toBe("3d")
  })
})
