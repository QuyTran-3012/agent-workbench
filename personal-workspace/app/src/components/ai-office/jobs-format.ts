export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms) || ms < 0) return "—"
  const sec = Math.floor(ms / 1000)
  if (sec < 60) return `${sec}s`
  if (sec < 3600) {
    const min = Math.floor(sec / 60)
    const s = sec % 60
    return `${min}m ${String(s).padStart(2, "0")}s`
  }
  if (sec < 86400) {
    const hours = Math.floor(sec / 3600)
    const remMin = Math.floor((sec % 3600) / 60)
    const remSec = sec % 60
    return `${hours}h ${String(remMin).padStart(2, "0")}m ${String(remSec).padStart(2, "0")}s`
  }
  const days = Math.floor(sec / 86400)
  const remHours = Math.floor((sec % 86400) / 3600)
  return `${days}d ${remHours}h`
}

export function formatDateTime(
  iso: string | null | undefined,
  locale?: string
): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString(locale === "vi" ? "vi-VN" : "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
}

export function formatProgress(
  progress: { done: number; total: number; failed: number } | null | undefined,
  failedLabel = "failed"
): string {
  if (!progress) return "—"
  let str = `${progress.done}/${progress.total}`
  if (progress.failed > 0) {
    str += ` (${progress.failed} ${failedLabel})`
  }
  return str
}

export function formatFirstLine(
  text: string | null | undefined,
  maxLength = 80
): string {
  if (!text) return ""
  const first = text.split("\n")[0]?.trim() ?? ""
  if (first.length > maxLength) {
    return `${first.slice(0, maxLength)}…`
  }
  return first
}

export function formatAiCost(costUsd: number | null | undefined): string {
  if (costUsd === null || costUsd === undefined || Number.isNaN(costUsd)) {
    return "—"
  }
  return `$${costUsd.toFixed(4)}`
}

export function formatTokens(
  inputTokens: number | null | undefined,
  outputTokens: number | null | undefined
): string {
  if (inputTokens === null && outputTokens === null) return "—"
  if (inputTokens === undefined && outputTokens === undefined) return "—"
  const inStr = (inputTokens ?? 0).toLocaleString()
  const outStr = (outputTokens ?? 0).toLocaleString()
  return `${inStr} in / ${outStr} out`
}
