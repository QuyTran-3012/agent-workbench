export interface GroupableHandoff {
  id: string
  fromRole: string
  toRole: string
  status: string
  validatedAt?: string | Date | null
}

export interface HandoffGroup<T extends GroupableHandoff = GroupableHandoff> {
  key: string
  fromRole: string
  toRole: string
  latest: T
  older: T[]
  totalCount: number
  isRejected: boolean
}

function toTimestamp(val: string | Date | null | undefined): number {
  if (!val) return Number.NEGATIVE_INFINITY
  const ms = val instanceof Date ? val.getTime() : Date.parse(String(val))
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms
}

/**
 * Group handoffs by `(fromRole -> toRole)` pair, keeping the latest attempt as
 * `latest`, remaining attempts in `older` (newest first), and sorting rejected
 * pairs before non-rejected pairs.
 */
export function groupHandoffs<T extends GroupableHandoff>(items: readonly T[]): HandoffGroup<T>[] {
  if (items.length === 0) return []

  const buckets = new Map<string, Array<{ item: T; index: number }>>()
  items.forEach((item, index) => {
    const key = `${item.fromRole}->${item.toRole}`
    const list = buckets.get(key)
    if (list) {
      list.push({ item, index })
    } else {
      buckets.set(key, [{ item, index }])
    }
  })

  const groups: Array<{ group: HandoffGroup<T>; firstIndex: number }> = []
  for (const [key, entries] of buckets.entries()) {
    const sorted = [...entries].sort((a, b) => {
      const diff = toTimestamp(b.item.validatedAt) - toTimestamp(a.item.validatedAt)
      if (diff !== 0) return diff
      return a.index - b.index
    })

    const latest = sorted[0].item
    const older = sorted.slice(1).map((e) => e.item)
    groups.push({
      firstIndex: entries[0].index,
      group: {
        key,
        fromRole: latest.fromRole,
        toRole: latest.toRole,
        latest,
        older,
        totalCount: sorted.length,
        isRejected: latest.status === "rejected",
      },
    })
  }

  groups.sort((a, b) => {
    if (a.group.isRejected !== b.group.isRejected) {
      return a.group.isRejected ? -1 : 1
    }
    return a.firstIndex - b.firstIndex
  })

  return groups.map((g) => g.group)
}
