import { describe, expect, it } from "vitest"
import { compareOutput } from "./compare-output"

describe("compareOutput", () => {
  it("matches all lines when actual matches expected perfectly", () => {
    const actual = ["line 1", "line 2", "line 3"]
    const expected = ["line 1", "line 2", "line 3"]

    const result = compareOutput(actual, expected)
    expect(result.matchedCount).toBe(3)
    expect(result.totalExpected).toBe(3)
    expect(result.isAllMatched).toBe(true)
    expect(result.lines).toEqual([
      { index: 0, actual: "line 1", expected: "line 1", status: "match" },
      { index: 1, actual: "line 2", expected: "line 2", status: "match" },
      { index: 2, actual: "line 3", expected: "line 3", status: "match" },
    ])
  })

  it("identifies mismatches", () => {
    const actual = ["line 1", "wrong", "line 3"]
    const expected = ["line 1", "line 2", "line 3"]

    const result = compareOutput(actual, expected)
    expect(result.matchedCount).toBe(2)
    expect(result.totalExpected).toBe(3)
    expect(result.isAllMatched).toBe(false)
    expect(result.lines[1]).toEqual({
      index: 1,
      actual: "wrong",
      expected: "line 2",
      status: "mismatch",
    })
  })

  it("identifies missing lines when actual has fewer lines than expected", () => {
    const actual = ["line 1"]
    const expected = ["line 1", "line 2", "line 3"]

    const result = compareOutput(actual, expected)
    expect(result.matchedCount).toBe(1)
    expect(result.totalExpected).toBe(3)
    expect(result.isAllMatched).toBe(false)
    expect(result.lines).toEqual([
      { index: 0, actual: "line 1", expected: "line 1", status: "match" },
      { index: 1, expected: "line 2", status: "missing" },
      { index: 2, expected: "line 3", status: "missing" },
    ])
  })

  it("identifies extra lines when actual has more lines than expected", () => {
    const actual = ["line 1", "line 2", "extra line"]
    const expected = ["line 1", "line 2"]

    const result = compareOutput(actual, expected)
    expect(result.matchedCount).toBe(2)
    expect(result.totalExpected).toBe(2)
    expect(result.isAllMatched).toBe(false)
    expect(result.lines).toEqual([
      { index: 0, actual: "line 1", expected: "line 1", status: "match" },
      { index: 1, actual: "line 2", expected: "line 2", status: "match" },
      { index: 2, actual: "extra line", status: "extra" },
    ])
  })

  it("handles empty outputs gracefully", () => {
    const result = compareOutput([], [])
    expect(result.matchedCount).toBe(0)
    expect(result.totalExpected).toBe(0)
    expect(result.isAllMatched).toBe(false)
    expect(result.lines).toEqual([])
  })
})
