const KEY_CHUNK_RE = /(\d+)/g

/**
 * Natural sort comparator for task keys (e.g. TASK-101 < TASK-1001).
 */
export function compareTaskKeys(a: string, b: string): number {
  const partsA = a.split(KEY_CHUNK_RE)
  const partsB = b.split(KEY_CHUNK_RE)
  const len = Math.min(partsA.length, partsB.length)

  for (let i = 0; i < len; i++) {
    const segA = partsA[i]
    const segB = partsB[i]
    if (segA === segB) continue

    const isNumA = /^\d+$/.test(segA)
    const isNumB = /^\d+$/.test(segB)
    if (isNumA && isNumB) {
      const diff = Number(segA) - Number(segB)
      if (diff !== 0) return diff
      continue
    }

    const cmp = segA.localeCompare(segB)
    if (cmp !== 0) return cmp
  }

  if (partsA.length !== partsB.length) {
    return partsA.length - partsB.length
  }
  return a.localeCompare(b)
}

export const TASK_STATE_LABELS: Record<string, string> = {
  WAITING_APPROVAL: "Chờ duyệt",
  APPROVED: "Sẵn sàng",
  RUNNING: "Đang chạy",
  COMPLETED: "Xong",
  FAILED: "Lỗi",
  CANCELLED: "Đã hủy",
}

/**
 * Map internal task enum states to display labels using provided dictionary
 * (defaulting to Vietnamese); unknown states are returned as is.
 */
export function formatTaskStateLabel(
  state: string,
  labels?: Record<string, string>
): string {
  const map = labels ?? TASK_STATE_LABELS
  return map[state] ?? state
}
