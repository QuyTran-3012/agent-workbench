import { shortId } from "@/modules/ai-office/display-name"

export interface AuditKeyValueLine {
  key: string
  value: string
  rawValue?: string
}

export type AuditEntityKind = "plan" | "request" | "run" | "task" | "project"

const AUDIT_ENTITY_ID_KEYS: Record<string, AuditEntityKind> = {
  planId: "plan",
  requestId: "request",
  runId: "run",
  taskId: "task",
  projectId: "project",
}

export interface AuditEntityIdBuckets {
  taskIds: string[]
  planIds: string[]
  requestIds: string[]
  projectIds: string[]
}

function getEntityKind(key: string): AuditEntityKind | undefined {
  const leafKey = key.split(".").pop() ?? key
  return AUDIT_ENTITY_ID_KEYS[leafKey]
}

function isResolvableIdValue(value: string): boolean {
  return Boolean(value) && value !== "null" && value !== "—" && value !== "undefined"
}

/**
 * Collects unique entity IDs (taskId, planId, requestId, projectId) from formatted detail lines.
 */
export function collectAuditDetailEntityIds(
  linesList: AuditKeyValueLine[][]
): AuditEntityIdBuckets {
  const taskIds = new Set<string>()
  const planIds = new Set<string>()
  const requestIds = new Set<string>()
  const projectIds = new Set<string>()

  for (const lines of linesList) {
    for (const line of lines) {
      if (!isResolvableIdValue(line.value)) continue
      const kind = getEntityKind(line.key)
      if (kind === "task") taskIds.add(line.value)
      else if (kind === "plan") planIds.add(line.value)
      else if (kind === "request") requestIds.add(line.value)
      else if (kind === "project") projectIds.add(line.value)
    }
  }

  return {
    taskIds: Array.from(taskIds),
    planIds: Array.from(planIds),
    requestIds: Array.from(requestIds),
    projectIds: Array.from(projectIds),
  }
}

/**
 * Replaces raw entity UUIDs (planId, requestId, runId, taskId, projectId) in detail lines
 * with resolved names when available, otherwise falls back to a short id.
 */
export function resolveAuditDetailLines(
  lines: AuditKeyValueLine[],
  entityNames: ReadonlyMap<string, string>
): AuditKeyValueLine[] {
  return lines.map((line) => {
    const kind = getEntityKind(line.key)
    if (!kind || !isResolvableIdValue(line.value)) {
      return line
    }
    const resolved =
      kind === "run" ? shortId(line.value) : (entityNames.get(line.value) ?? shortId(line.value))
    return {
      key: line.key,
      value: resolved,
      rawValue: line.value,
    }
  })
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
