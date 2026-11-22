import type {
  JobCursor,
  JobRow,
  JobSource,
  JobStatus,
  JobView,
} from "./types"

export const STALE_HEARTBEAT_MS = 180_000

export const STALE_OVERRIDES_MS: Record<string, number> = {
  muse_login: 660_000,
  tiktok_login: 660_000,
}

export function staleThresholdMs(type: string): number {
  return STALE_OVERRIDES_MS[type] ?? STALE_HEARTBEAT_MS
}

export function sourceOfStudioType(type: string): "studio" | "muse" | "tiktok" {
  if (type.startsWith("muse_")) {
    return "muse"
  }
  if (type.startsWith("tiktok_")) {
    return "tiktok"
  }
  return "studio"
}

export function normalizeStatus(source: JobSource, raw: string): JobStatus {
  switch (source) {
    case "studio":
    case "muse":
    case "tiktok": {
      switch (raw) {
        case "queued":
          return "queued"
        case "running":
          return "running"
        case "succeeded":
          return "succeeded"
        case "failed":
          return "failed"
        case "cancelled":
          return "cancelled"
        default:
          return "unknown"
      }
    }
    case "crawl": {
      switch (raw) {
        case "queued":
          return "queued"
        case "running":
          return "running"
        case "succeeded":
          return "succeeded"
        case "partial":
          return "partial"
        case "failed":
          return "failed"
        case "cancelled":
          return "cancelled"
        default:
          return "unknown"
      }
    }
    case "ai-office": {
      switch (raw) {
        case "running":
          return "running"
        case "succeeded":
          return "succeeded"
        case "failed":
          return "failed"
        case "cancelled":
          return "cancelled"
        default:
          return "unknown"
      }
    }
    default:
      return "unknown"
  }
}

export function normalizeBossState(raw: string): JobStatus {
  switch (raw) {
    case "created":
    case "retry":
      return "queued"
    case "active":
      return "running"
    case "completed":
      return "succeeded"
    case "failed":
      return "failed"
    case "cancelled":
      return "cancelled"
    default:
      return "unknown"
  }
}

export function isTerminal(status: JobStatus): boolean {
  return (
    status === "succeeded" ||
    status === "partial" ||
    status === "failed" ||
    status === "cancelled"
  )
}

export function viewOf(row: Pick<JobRow, "status" | "stale">): JobView[] {
  const views: JobView[] = []
  if (row.status === "running" || row.status === "unknown" || row.stale != null) {
    views.push("running")
  }
  if (row.status === "queued") {
    views.push("queue")
  }
  if (isTerminal(row.status)) {
    views.push("history")
  }
  return views
}

export function sortTimeOf(
  row: Pick<JobRow, "createdAt" | "startedAt" | "finishedAt">,
  view: JobView,
): string {
  switch (view) {
    case "running":
      return row.startedAt ?? row.createdAt
    case "queue":
      return row.createdAt
    case "history":
      return row.finishedAt ?? row.createdAt
  }
}

export function compareRows(
  a: Pick<JobRow, "id" | "createdAt" | "startedAt" | "finishedAt">,
  b: Pick<JobRow, "id" | "createdAt" | "startedAt" | "finishedAt">,
  view: JobView,
): number {
  const timeA = sortTimeOf(a, view)
  const timeB = sortTimeOf(b, view)
  if (timeA !== timeB) {
    return timeA > timeB ? -1 : 1
  }
  if (a.id !== b.id) {
    return a.id > b.id ? -1 : 1
  }
  return 0
}

export function encodeCursor(c: JobCursor): string {
  const json = JSON.stringify(c)
  if (typeof Buffer !== "undefined") {
    return Buffer.from(json, "utf-8").toString("base64url")
  }
  const bytes = new TextEncoder().encode(json)
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function decodeCursor(raw: string | null | undefined): JobCursor | null {
  if (!raw || typeof raw !== "string") {
    return null
  }
  const trimmed = raw.trim()
  if (!trimmed || !/^[A-Za-z0-9_-]+={0,2}$/.test(trimmed)) {
    return null
  }
  try {
    let json: string
    if (typeof Buffer !== "undefined") {
      json = Buffer.from(trimmed, "base64url").toString("utf-8")
    } else {
      const padded = trimmed.replace(/-/g, "+").replace(/_/g, "/")
      const padLen = (4 - (padded.length % 4)) % 4
      const full = padded + "=".repeat(padLen)
      const binary = atob(full)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i)
      }
      json = new TextDecoder().decode(bytes)
    }
    const parsed = JSON.parse(json) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null
    }
    const obj = parsed as Record<string, unknown>
    if (typeof obj.t !== "string" || !obj.t.trim()) {
      return null
    }
    if (typeof obj.id !== "string" || !obj.id.trim()) {
      return null
    }
    return {
      t: obj.t,
      id: obj.id,
    }
  } catch {
    return null
  }
}

const STUDIO_TITLES: Record<string, string> = {
  ai_check: "AI key check",
  ai_script: "AI script",
  muse_check: "Muse session check",
  muse_login: "Muse login",
  muse_clips: "Muse clips",
  muse_demo_render: "Muse demo render",
  philo_image: "Philosophy image",
  philo_script: "Philosophy script",
  philo_tts: "Philosophy voice",
  tiktok_check: "TikTok session check",
  tiktok_login: "TikTok login",
  tiktok_publish: "TikTok publish",
}

export function jobTitle(source: JobSource, type: string): string {
  if (source === "crawl") {
    return `Crawl: ${type}`
  }
  if (source === "ai-office") {
    if (!type) return ""
    return type.charAt(0).toUpperCase() + type.slice(1)
  }
  return STUDIO_TITLES[type] ?? type
}

export const QUEUE_SERVICE: Record<string, string> = {
  "studio-muse-session": "worker-muse-session",
  "studio-muse-clips": "worker-muse-clips",
  "studio-render": "worker-render",
  "studio-ai": "worker-studio-ai",
  "studio-tts": "worker-tts",
  login: "worker-main",
  main: "worker-main",
  "ai-office": "ai-office",
  crawl: "worker-prompts",
}
