import "server-only"

import type {
  JobRow,
  JobsAdapter,
  JobsFilter,
  JobsPage,
  JobSource,
} from "./types"
import { compareRows, encodeCursor, sortTimeOf } from "./registry"
import { studioAdapter } from "./studio"
import { crawlAdapter } from "./crawl"
import { aiOfficeAdapter } from "./ai-office"

function getAdaptersForSource(source: JobSource | null): JobsAdapter[] {
  if (source === "studio" || source === "muse" || source === "tiktok") {
    return [studioAdapter]
  }
  if (source === "crawl") {
    return [crawlAdapter]
  }
  if (source === "ai-office") {
    return [aiOfficeAdapter]
  }
  return [studioAdapter, crawlAdapter, aiOfficeAdapter]
}

export async function listJobs(
  filter: JobsFilter,
  now: Date,
): Promise<JobsPage> {
  const adapters = getAdaptersForSource(filter.source)

  const results = await Promise.all(
    adapters.map((adapter) => adapter.list(filter, now)),
  )
  const allRows: JobRow[] = results.flat()

  allRows.sort((a, b) => compareRows(a, b, filter.view))

  const hasMore = allRows.length > filter.limit
  const rows = allRows.slice(0, filter.limit)

  let nextCursor: string | null = null
  if (hasMore && rows.length > 0) {
    const lastKept = rows[rows.length - 1]!
    nextCursor = encodeCursor({
      t: sortTimeOf(lastKept, filter.view),
      id: lastKept.id,
    })
  }

  return {
    rows,
    nextCursor,
  }
}
