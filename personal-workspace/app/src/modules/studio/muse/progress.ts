export type MuseProgress = {
  done: number
  total: number
  failed: number
}

const PROGRESS_REGEX = /^Tiến độ: (\d+)\/(\d+), lỗi (\d+)$/

/**
 * Phân tích dòng tiến độ mới nhất trong mảng log của tác vụ muse_clips.
 * Dòng tiến độ có định dạng chuẩn: `Tiến độ: <done>/<total>, lỗi <failed>`.
 */
export function parseMuseProgress(log: unknown): MuseProgress | null {
  if (!log) return null

  let entries: unknown[]
  if (Array.isArray(log)) {
    entries = log
  } else if (typeof log === "string") {
    try {
      const parsed = JSON.parse(log)
      if (Array.isArray(parsed)) {
        entries = parsed
      } else {
        entries = [log]
      }
    } catch {
      entries = [log]
    }
  } else {
    return null
  }

  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]
    let msg = ""
    if (typeof entry === "string") {
      msg = entry.trim()
    } else if (
      entry &&
      typeof entry === "object" &&
      "msg" in entry &&
      typeof (entry as { msg: unknown }).msg === "string"
    ) {
      msg = (entry as { msg: string }).msg.trim()
    }

    const match = msg.match(PROGRESS_REGEX)
    if (match) {
      const done = parseInt(match[1], 10)
      const total = parseInt(match[2], 10)
      const failed = parseInt(match[3], 10)
      if (!Number.isNaN(done) && !Number.isNaN(total) && !Number.isNaN(failed)) {
        return { done, total, failed }
      }
    }
  }

  return null
}
