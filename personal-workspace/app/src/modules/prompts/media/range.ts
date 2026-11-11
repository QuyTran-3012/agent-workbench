/**
 * HTTP Range Request parser compliant with RFC 7233.
 */

export interface HttpByteRange {
  start: number
  end: number
}

export type HttpRangeResult = HttpByteRange | "unsatisfiable" | null

/**
 * Parses an HTTP `Range` request header for a resource of known byte size.
 * Supports standard RFC 7233 syntax:
 *   - Closed range: `bytes=start-end`
 *   - Open-ended range: `bytes=start-`
 *   - Suffix range: `bytes=-suffix`
 *
 * Returns:
 *   - `{ start, end }`: valid byte range [start, end] inclusive.
 *   - `"unsatisfiable"`: when range cannot be satisfied or syntax is invalid.
 *   - `null`: when no Range header is supplied or header is empty (serve full 200 representation).
 */
export function parseHttpRange(
  rangeHeader: string | null | undefined,
  size: number
): HttpRangeResult {
  if (rangeHeader === null || rangeHeader === undefined) {
    return null
  }

  const trimmed = rangeHeader.trim()
  if (trimmed === "") {
    return null
  }

  // Size must be a non-negative integer
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) {
    return "unsatisfiable"
  }

  // Range unit must be bytes
  if (!trimmed.toLowerCase().startsWith("bytes=")) {
    return "unsatisfiable"
  }

  const rangeSpec = trimmed.slice(6).trim()
  // Reject multiple ranges (comma-separated) or empty specifier
  if (!rangeSpec || rangeSpec.includes(",")) {
    return "unsatisfiable"
  }

  const match = /^\s*(\d*)\s*-\s*(\d*)\s*$/.exec(rangeSpec)
  if (!match) {
    return "unsatisfiable"
  }

  const [, startStr, endStr] = match
  if (!startStr && !endStr) {
    // Both missing: bytes=-
    return "unsatisfiable"
  }

  // For size === 0, no byte range can be satisfied (RFC 7233 Section 4.4)
  if (size === 0) {
    return "unsatisfiable"
  }

  // Case 1: Suffix byte range: bytes=-suffix
  if (!startStr && endStr) {
    const suffix = Number(endStr)
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      return "unsatisfiable"
    }
    if (suffix > size) {
      return { start: 0, end: size - 1 }
    }
    return { start: size - suffix, end: size - 1 }
  }

  // Case 2: Open-ended byte range: bytes=start-
  if (startStr && !endStr) {
    const start = Number(startStr)
    if (!Number.isSafeInteger(start) || start < 0 || start >= size) {
      return "unsatisfiable"
    }
    return { start, end: size - 1 }
  }

  // Case 3: Closed byte range: bytes=start-end
  if (startStr && endStr) {
    const start = Number(startStr)
    let end = Number(endStr)
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end < 0 ||
      start > end ||
      start >= size
    ) {
      return "unsatisfiable"
    }
    if (end >= size) {
      end = size - 1
    }
    return { start, end }
  }

  return "unsatisfiable"
}

/**
 * Formats standard Content-Range response header value (RFC 7233 Section 4.2).
 * Example: `bytes 0-499/1000`
 */
export function formatContentRange(
  range: HttpByteRange,
  totalSize: number
): string {
  return `bytes ${range.start}-${range.end}/${totalSize}`
}

/**
 * Returns number of bytes in an inclusive range [start, end].
 */
export function getHttpRangeContentLength(range: HttpByteRange): number {
  return range.end - range.start + 1
}
