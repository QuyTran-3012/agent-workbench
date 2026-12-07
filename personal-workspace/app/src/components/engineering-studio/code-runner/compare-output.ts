export type LineComparisonStatus = "match" | "mismatch" | "missing" | "extra"

export interface LineComparison {
  index: number
  expected?: string
  actual?: string
  status: LineComparisonStatus
}

export interface CompareResult {
  lines: LineComparison[]
  matchedCount: number
  totalExpected: number
  isAllMatched: boolean
}

export function compareOutput(actual: string[], expected: string[]): CompareResult {
  const maxLen = Math.max(actual.length, expected.length)
  const lines: LineComparison[] = []
  let matchedCount = 0

  for (let i = 0; i < maxLen; i++) {
    const hasActual = i < actual.length
    const hasExpected = i < expected.length

    if (hasActual && hasExpected) {
      if (actual[i] === expected[i]) {
        matchedCount++
        lines.push({
          index: i,
          expected: expected[i],
          actual: actual[i],
          status: "match",
        })
      } else {
        lines.push({
          index: i,
          expected: expected[i],
          actual: actual[i],
          status: "mismatch",
        })
      }
    } else if (hasExpected && !hasActual) {
      lines.push({
        index: i,
        expected: expected[i],
        status: "missing",
      })
    } else if (hasActual && !hasExpected) {
      lines.push({
        index: i,
        actual: actual[i],
        status: "extra",
      })
    }
  }

  const isAllMatched =
    expected.length > 0 &&
    matchedCount === expected.length &&
    actual.length === expected.length

  return {
    lines,
    matchedCount,
    totalExpected: expected.length,
    isAllMatched,
  }
}
