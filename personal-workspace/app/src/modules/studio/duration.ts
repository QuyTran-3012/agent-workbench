export const TARGET_SECONDS_MIN = 5
export const TARGET_SECONDS_MAX = 450 // 30 cảnh × 15 giây, khớp AiScriptSchema.max(30)

/**
 * Parses a video length typed by the user: "1p45s", "1m45s", "1:45", "30s", "105", "2p".
 * Returns seconds, or null when the text is not a length in the allowed range.
 */
export function parseTargetDuration(input: string): number | null {
  const text = input.trim().toLowerCase().replace(/\s+/g, "")
  if (!text) return null
  let seconds: number
  const clock = /^(\d{1,3}):([0-5]?\d)$/.exec(text)
  const units = /^(?:(\d{1,3})(?:p|m|ph|phút|min))?(?:(\d{1,4})(?:s|giây|sec)?)?$/.exec(text)
  if (clock) {
    seconds = Number(clock[1]) * 60 + Number(clock[2])
  } else if (units && (units[1] || units[2])) {
    if (units[1] && Number(units[2] ?? 0) > 59) return null
    seconds = Number(units[1] ?? 0) * 60 + Number(units[2] ?? 0)
  } else {
    return null
  }
  if (seconds < TARGET_SECONDS_MIN || seconds > TARGET_SECONDS_MAX) return null
  return seconds
}

export function formatTargetDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return s === 0 ? `${m}p` : `${m}p${s}s`
}
