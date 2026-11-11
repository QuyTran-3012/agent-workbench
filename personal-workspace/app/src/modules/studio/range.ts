/**
 * Parse an HTTP Range header for a single byte range.
 *
 * Rules:
 * - Returns null (serve whole file) when:
 *   - header is null/undefined/empty
 *   - header does not start with "bytes="
 *   - header specifies multiple ranges (contains comma ",")
 *   - header has invalid format (e.g. "items=0-1") or a > b (invalid per RFC 9110)
 * - Handles single range:
 *   - bytes=a-b:
 *     - a and b are non-negative integers with a <= b. If a >= size -> "unsatisfiable".
 *     - end = Math.min(b, size - 1), start = a -> { start, end }.
 *   - bytes=a-:
 *     - a is non-negative integer. If a >= size -> "unsatisfiable".
 *     - start = a, end = size - 1 -> { start, end }.
 *   - bytes=-n:
 *     - n is positive integer. If n <= 0 -> "unsatisfiable".
 *     - start = Math.max(0, size - n), end = size - 1 -> { start, end }.
 */
export function parseRange(
  header: string | null | undefined,
  size: number
): { start: number; end: number } | "unsatisfiable" | null {
  if (!header || typeof header !== "string") {
    return null
  }

  const trimmed = header.trim()
  if (!trimmed.startsWith("bytes=")) {
    return null
  }

  const spec = trimmed.slice(6).trim()
  if (!spec || spec.includes(",")) {
    return null
  }

  if (size <= 0) {
    return "unsatisfiable"
  }

  // Suffix byte range: bytes=-n
  const suffixMatch = /^-(\d+)$/.exec(spec)
  if (suffixMatch) {
    const n = parseInt(suffixMatch[1], 10)
    if (n <= 0) {
      return "unsatisfiable"
    }
    const start = Math.max(0, size - n)
    const end = size - 1
    return { start, end }
  }

  // Open-ended byte range: bytes=a-
  const fromMatch = /^(\d+)-$/.exec(spec)
  if (fromMatch) {
    const a = parseInt(fromMatch[1], 10)
    if (a >= size) {
      return "unsatisfiable"
    }
    return { start: a, end: size - 1 }
  }

  // Closed byte range: bytes=a-b
  const rangeMatch = /^(\d+)-(\d+)$/.exec(spec)
  if (rangeMatch) {
    const a = parseInt(rangeMatch[1], 10)
    const b = parseInt(rangeMatch[2], 10)
    if (a > b) {
      return null
    }
    if (a >= size) {
      return "unsatisfiable"
    }
    const end = Math.min(b, size - 1)
    return { start: a, end }
  }

  return null
}
