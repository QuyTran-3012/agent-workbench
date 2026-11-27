export interface AuditKeyValueLine {
  key: string
  value: string
}

function formatScalar(value: unknown): string {
  if (value === null) return "null"
  if (value === undefined) return "—"
  if (typeof value === "boolean") return value ? "true" : "false"
  if (typeof value === "number" || typeof value === "bigint") return String(value)
  if (typeof value === "string") return value
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]"
    const allScalar = value.every(
      (item) => item === null || ["string", "number", "boolean"].includes(typeof item)
    )
    if (allScalar) {
      return value.map((item) => (item === null ? "null" : String(item))).join(", ")
    }
    return `${value.length} mục`
  }
  return "[object]"
}

/**
 * Flattens sanitized audit payload into readable key-value lines without raw JSON dumps.
 */
export function formatAuditKeyValueLines(
  data: unknown,
  prefix = "",
  depth = 0
): AuditKeyValueLine[] {
  if (data === null || data === undefined) return []

  if (typeof data !== "object" || Array.isArray(data) || data instanceof Date) {
    return [{ key: prefix || "value", value: formatScalar(data) }]
  }

  const lines: AuditKeyValueLine[] = []
  for (const [rawKey, val] of Object.entries(data as Record<string, unknown>)) {
    if (val === undefined) continue
    const key = prefix ? `${prefix}.${rawKey}` : rawKey
    if (
      val !== null &&
      typeof val === "object" &&
      !Array.isArray(val) &&
      !(val instanceof Date) &&
      depth < 2
    ) {
      const nested = formatAuditKeyValueLines(val, key, depth + 1)
      if (nested.length > 0) {
        lines.push(...nested)
      } else {
        lines.push({ key, value: "{}" })
      }
    } else {
      lines.push({ key, value: formatScalar(val) })
    }
  }
  return lines
}
