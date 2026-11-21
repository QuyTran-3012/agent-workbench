import { describe, expect, it } from "vitest"
import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"
import { computeBatchSummaryCounts } from "./batch-summary"

function makeBatch(
  id: string,
  status: CrawlBatchSummaryItem["status"]
): CrawlBatchSummaryItem {
  return {
    id,
    mode: "incremental_sync",
    triggerType: "manual",
    status,
    idempotencyKey: null,
    scheduledSlot: null,
    cancelRequestedAt: null,
    cancelRequestedById: null,
    discoveredCount: 10,
    processedCount: 10,
    createdCount: 5,
    updatedCount: 5,
    unchangedCount: 0,
    needsReviewCount: 0,
    mediaReadyCount: 0,
    mediaPendingCount: 0,
    mediaMissingCount: 0,
    mediaFailedCount: 0,
    errorCount: 0,
    restrictedCount: 0,
    startedAt: null,
    finishedAt: null,
    createdAt: "2026-11-19T00:00:00Z",
    updatedAt: "2026-11-19T00:00:00Z",
    triggeredBy: null,
    sourceRuns: [],
  }
}

describe("computeBatchSummaryCounts", () => {
  it("returns zero counts for empty batch list", () => {
    const counts = computeBatchSummaryCounts([])
    expect(counts).toEqual({
      total: 0,
      running: 0,
      failed: 0,
      done: 0,
    })
  })

  it("handles undefined gracefully", () => {
    const counts = computeBatchSummaryCounts(undefined)
    expect(counts).toEqual({
      total: 0,
      running: 0,
      failed: 0,
      done: 0,
    })
  })

  it("accurately counts running, failed, and succeeded batches", () => {
    const batches = [
      makeBatch("b1", "running"),
      makeBatch("b2", "running"),
      makeBatch("b3", "succeeded"),
      makeBatch("b4", "succeeded"),
      makeBatch("b5", "failed"),
      makeBatch("b6", "waiting_for_user"),
      makeBatch("b7", "queued"),
    ]

    const counts = computeBatchSummaryCounts(batches)
    expect(counts).toEqual({
      total: 7,
      running: 2,
      failed: 1,
      done: 2,
    })
  })
})
