import { describe, expect, it } from "vitest"

import { formatTargetDuration, parseTargetDuration } from "./duration"

describe("parseTargetDuration", () => {
  it.each([
    ["1p45s", 105],
    ["1m45s", 105],
    ["1:45", 105],
    ["30s", 30],
    ["30", 30],
    [" 2p ", 120],
    ["2 phút", 120],
    ["7p30s", 450],
    ["7:30", 450],
    ["30p", 1800],
    ["30:00", 1800],
  ])("%s → %d", (input, expected) => {
    expect(parseTargetDuration(input)).toBe(expected)
  })

  it.each(["", "abc", "1p70", "3s", "31p", "1.5p", "30:01", "1801", "31:00"])("rejects %s", (input) => {
    expect(parseTargetDuration(input)).toBeNull()
  })

  it("formats back", () => {
    expect(formatTargetDuration(105)).toBe("1p45s")
    expect(formatTargetDuration(30)).toBe("30s")
    expect(formatTargetDuration(120)).toBe("2p")
  })
})
