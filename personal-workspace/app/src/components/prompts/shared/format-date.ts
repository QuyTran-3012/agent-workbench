const VN_OFFSET_MS = 7 * 60 * 60 * 1000

const EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

function toVnParts(isoStr: string | null | undefined) {
  if (!isoStr) return null
  const ms = Date.parse(isoStr)
  if (!Number.isFinite(ms)) return null
  const vn = new Date(ms + VN_OFFSET_MS)
  return {
    year: vn.getUTCFullYear(),
    monthIndex: vn.getUTCMonth(),
    month: vn.getUTCMonth() + 1,
    day: vn.getUTCDate(),
    hour: vn.getUTCHours(),
    minute: vn.getUTCMinutes(),
    second: vn.getUTCSeconds(),
  }
}

/**
 * Deterministic SSR/client-identical integer grouping (avoids Node vs Browser Intl hydration #418).
 */
export function formatPromptNumber(value: number, isVi: boolean): string {
  const sep = isVi ? "." : ","
  const [intPart, fracPart] = String(value).split(".")
  const grouped = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, sep)
  return fracPart !== undefined ? `${grouped}.${fracPart}` : grouped
}

/**
 * Formats date only in fixed Asia/Ho_Chi_Minh (UTC+7), identical across SSR & Client.
 */
export function formatPromptDate(
  isoStr: string | null | undefined,
  isVi: boolean
): string {
  const p = toVnParts(isoStr)
  if (!p) return "—"
  if (isVi) {
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`
  }
  return `${EN_MONTHS[p.monthIndex]} ${p.day}, ${p.year}`
}

/**
 * Formats compact month/day + HH:mm in fixed Asia/Ho_Chi_Minh (UTC+7).
 */
export function formatPromptShortDateTime(
  isoStr: string | null | undefined,
  isVi: boolean
): string {
  const p = toVnParts(isoStr)
  if (!p) return "—"
  const hhmm = `${pad2(p.hour)}:${pad2(p.minute)}`
  if (isVi) {
    return `${pad2(p.day)}/${pad2(p.month)} ${hhmm}`
  }
  return `${EN_MONTHS[p.monthIndex]} ${p.day}, ${hhmm}`
}

/**
 * Formats full date and time with seconds in fixed Asia/Ho_Chi_Minh (UTC+7).
 */
export function formatPromptDateTime(
  isoStr: string | null | undefined,
  isVi: boolean
): string {
  const p = toVnParts(isoStr)
  if (!p) return "—"
  const timeStr = `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`
  if (isVi) {
    return `${timeStr} ${pad2(p.day)}/${pad2(p.month)}/${p.year}`
  }
  return `${EN_MONTHS[p.monthIndex]} ${p.day}, ${p.year}, ${timeStr}`
}

/**
 * Formats HH:mm:ss in fixed Asia/Ho_Chi_Minh (UTC+7).
 */
export function formatPromptTime(isoStr: string | null | undefined): string {
  const p = toVnParts(isoStr)
  if (!p) return "—"
  return `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`
}

/**
 * Deterministic duration label between startedAt and finishedAt (avoids Date.now() SSR drift).
 */
export function formatDurationRange(
  startedAt: string | null | undefined,
  finishedAt: string | null | undefined,
  isVi: boolean
): string {
  if (!startedAt) return "—"
  if (!finishedAt) return isVi ? "Đang chạy" : "Running"
  const start = Date.parse(startedAt)
  const end = Date.parse(finishedAt)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "—"
  const sec = Math.max(0, Math.round((end - start) / 1000))
  if (sec < 60) return `${sec}s`
  const min = Math.floor(sec / 60)
  const remSec = sec % 60
  return `${min}m ${remSec}s`
}
