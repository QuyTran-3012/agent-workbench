import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"

export interface BatchSummaryCounts {
  total: number
  running: number
  failed: number
  done: number
}

/**
 * Computes summary counts (total, running, failed, done) for a list of crawl batches.
 * Pure logic function for clean testing and component reuse.
 */
export function computeBatchSummaryCounts(
  batches: CrawlBatchSummaryItem[] = []
): BatchSummaryCounts {
  let running = 0
  let failed = 0
  let done = 0

  for (const batch of batches) {
    if (batch.status === "running") {
      running += 1
    } else if (batch.status === "failed") {
      failed += 1
    } else if (batch.status === "succeeded") {
      done += 1
    }
  }

  return {
    total: batches.length,
    running,
    failed,
    done,
  }
}
