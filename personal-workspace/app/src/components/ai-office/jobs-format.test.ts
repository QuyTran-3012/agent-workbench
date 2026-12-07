import { describe, expect, it } from "vitest"
import {
  formatAiCost,
  formatDateTime,
  formatDuration,
  formatFirstLine,
  formatProgress,
  formatTokens,
} from "./jobs-format"

describe("jobs-format helpers", () => {
  describe("formatDuration", () => {
    it("returns dash for null, undefined, NaN, and negative values", () => {
      expect(formatDuration(null)).toBe("—")
      expect(formatDuration(undefined)).toBe("—")
      expect(formatDuration(NaN)).toBe("—")
      expect(formatDuration(-100)).toBe("—")
    })

    it("formats seconds correctly for diff < 60s", () => {
      expect(formatDuration(0)).toBe("0s")
      expect(formatDuration(45_000)).toBe("45s")
      expect(formatDuration(59_999)).toBe("59s")
    })

    it("formats minutes and padded seconds correctly for diff < 1h", () => {
      expect(formatDuration(65_000)).toBe("1m 05s")
      expect(formatDuration(120_000)).toBe("2m 00s")
      expect(formatDuration(15 * 60 * 1000 + 42 * 1000)).toBe("15m 42s")
    })

    it("formats hours, minutes, and seconds correctly for diff < 24h", () => {
      expect(formatDuration(3600_000)).toBe("1h 00m 00s")
      expect(formatDuration(3665_000)).toBe("1h 01m 05s")
      expect(formatDuration((2 * 3600 + 30 * 60 + 5) * 1000)).toBe("2h 30m 05s")
    })

    it("formats days and hours correctly for diff >= 24h", () => {
      expect(formatDuration(24 * 3600 * 1000)).toBe("1d 0h")
      expect(formatDuration((2 * 86400 + 5 * 3600) * 1000)).toBe("2d 5h")
    })
  })

  describe("formatDateTime", () => {
    it("returns dash for null, undefined, and invalid ISO strings", () => {
      expect(formatDateTime(null)).toBe("—")
      expect(formatDateTime(undefined)).toBe("—")
      expect(formatDateTime("invalid-date")).toBe("—")
    })

    it("formats valid ISO timestamp into localized datetime", () => {
      const iso = "2026-11-22T10:30:00.000Z"
      const res = formatDateTime(iso, "en")
      expect(res).not.toBe("—")
      expect(res.length).toBeGreaterThan(5)
    })
  })

  describe("formatProgress", () => {
    it("returns dash when progress is null or undefined", () => {
      expect(formatProgress(null)).toBe("—")
      expect(formatProgress(undefined)).toBe("—")
    })

    it("formats done/total when failed is 0", () => {
      expect(formatProgress({ done: 5, total: 10, failed: 0 })).toBe("5/10")
    })

    it("includes failed count when failed > 0", () => {
      expect(formatProgress({ done: 5, total: 10, failed: 2 }, "failed")).toBe(
        "5/10 (2 failed)"
      )
      expect(formatProgress({ done: 3, total: 3, failed: 1 }, "lỗi")).toBe(
        "3/3 (1 lỗi)"
      )
    })
  })

  describe("formatFirstLine", () => {
    it("returns empty string for null, undefined, or empty text", () => {
      expect(formatFirstLine(null)).toBe("")
      expect(formatFirstLine(undefined)).toBe("")
      expect(formatFirstLine("")).toBe("")
    })

    it("extracts only the first line of multiline text", () => {
      const multiline = "First line of error\nSecond line\nThird line"
      expect(formatFirstLine(multiline)).toBe("First line of error")
    })

    it("truncates with ellipsis when first line exceeds max length", () => {
      const longLine = "A".repeat(100)
      const res = formatFirstLine(longLine, 20)
      expect(res.length).toBe(21)
      expect(res.endsWith("…")).toBe(true)
    })
  })

  describe("formatAiCost", () => {
    it("returns dash for null, undefined, or NaN", () => {
      expect(formatAiCost(null)).toBe("—")
      expect(formatAiCost(undefined)).toBe("—")
      expect(formatAiCost(NaN)).toBe("—")
    })

    it("formats cost in USD with 4 decimal places", () => {
      expect(formatAiCost(0)).toBe("$0.0000")
      expect(formatAiCost(0.01234)).toBe("$0.0123")
      expect(formatAiCost(1.5)).toBe("$1.5000")
    })
  })

  describe("formatTokens", () => {
    it("returns dash when both inputs are null or undefined", () => {
      expect(formatTokens(null, null)).toBe("—")
      expect(formatTokens(undefined, undefined)).toBe("—")
    })

    it("formats token input and output counts", () => {
      expect(formatTokens(1250, 450)).toBe("1,250 in / 450 out")
      expect(formatTokens(null, 500)).toBe("0 in / 500 out")
      expect(formatTokens(1000, null)).toBe("1,000 in / 0 out")
    })
  })
})
