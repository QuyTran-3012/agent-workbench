import { describe, expect, test } from "vitest"

import { parseRange } from "./range"

describe("parseRange", () => {
  test("parses explicit range bytes=a-b", () => {
    expect(parseRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 })
  })

  test("parses open-ended range bytes=a-", () => {
    expect(parseRange("bytes=900-", 1000)).toEqual({ start: 900, end: 999 })
  })

  test("parses suffix range bytes=-n", () => {
    expect(parseRange("bytes=-100", 1000)).toEqual({ start: 900, end: 999 })
  })

  test("clamps end to size - 1 when b exceeds size", () => {
    expect(parseRange("bytes=0-5000", 1000)).toEqual({ start: 0, end: 999 })
  })

  test("returns unsatisfiable when start is at or beyond size", () => {
    expect(parseRange("bytes=1000-", 1000)).toBe("unsatisfiable")
    expect(parseRange("bytes=1000-1005", 1000)).toBe("unsatisfiable")
    expect(parseRange("bytes=1050-1060", 1000)).toBe("unsatisfiable")
  })

  test("returns null when start > end (invalid syntax per RFC 9110)", () => {
    expect(parseRange("bytes=50-20", 1000)).toBeNull()
  })

  test("returns unsatisfiable when suffix n <= 0", () => {
    expect(parseRange("bytes=-0", 1000)).toBe("unsatisfiable")
  })

  test("clamps start to 0 when suffix n exceeds size", () => {
    expect(parseRange("bytes=-2000", 1000)).toEqual({ start: 0, end: 999 })
  })

  test("returns unsatisfiable when size <= 0", () => {
    expect(parseRange("bytes=0-99", 0)).toBe("unsatisfiable")
  })

  test("returns null for invalid or multi-range headers", () => {
    expect(parseRange("bytes=0-1,5-6", 1000)).toBeNull()
    expect(parseRange("items=0-1", 1000)).toBeNull()
    expect(parseRange(null, 1000)).toBeNull()
    expect(parseRange(undefined, 1000)).toBeNull()
    expect(parseRange("", 1000)).toBeNull()
    expect(parseRange("bytes=", 1000)).toBeNull()
    expect(parseRange("bytes=invalid", 1000)).toBeNull()
  })
})
