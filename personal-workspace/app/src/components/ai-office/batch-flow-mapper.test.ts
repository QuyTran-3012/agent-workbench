import { describe, expect, it } from "vitest"
import {
  formatBatchStatus,
  mapBatchesToFlow,
} from "./batch-flow-mapper"
import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"

describe("batch-flow-mapper", () => {
  it("formats status accurately in vi and en", () => {
    expect(formatBatchStatus("succeeded", true)).toBe("Hoàn tất")
    expect(formatBatchStatus("succeeded", false)).toBe("Completed")
    expect(formatBatchStatus("completed", true)).toBe("Hoàn tất")
    expect(formatBatchStatus("running", true)).toBe("Đang chạy")
    expect(formatBatchStatus("waiting_for_user", true)).toBe("Chờ duyệt")
    expect(formatBatchStatus("failed", false)).toBe("Failed")
    expect(formatBatchStatus("unknown_status", true)).toBe("unknown_status")
  })

  it("returns empty-state node when batch list is empty", () => {
    const result = mapBatchesToFlow([], true)
    expect(result.nodes).toHaveLength(1)
    expect(result.nodes[0].data.kind).toBe("empty")
    expect(result.nodes[0].data.title).toContain("Chưa có đợt crawl nào")
    expect(result.edges).toHaveLength(0)
  })

  it("maps crawl batches and source runs into connected React Flow nodes and edges", () => {
    const mockBatches: CrawlBatchSummaryItem[] = [
      {
        id: "batch-1",
        mode: "incremental_sync",
        triggerType: "manual",
        status: "succeeded",
        idempotencyKey: null,
        scheduledSlot: null,
        cancelRequestedAt: null,
        cancelRequestedById: null,
        discoveredCount: 20,
        processedCount: 20,
        createdCount: 15,
        updatedCount: 5,
        unchangedCount: 0,
        needsReviewCount: 0,
        mediaReadyCount: 10,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
        errorCount: 0,
        restrictedCount: 0,
        startedAt: "2026-11-14T00:00:00Z",
        finishedAt: "2026-11-14T00:05:00Z",
        createdAt: "2026-11-14T00:00:00Z",
        updatedAt: "2026-11-14T00:05:00Z",
        triggeredBy: null,
        sourceRuns: [
          {
            id: "run-101",
            sourceId: "src-ph",
            sourceKey: "prompthero",
            sourceDisplayName: "PromptHero",
            mode: "incremental_sync",
            status: "succeeded",
            phase: "extraction",
            scheduledSlot: null,
            discoveredCount: 20,
            processedCount: 20,
            createdCount: 15,
            updatedCount: 5,
            unchangedCount: 0,
            needsReviewCount: 0,
            mediaReadyCount: 10,
            mediaPendingCount: 0,
            mediaMissingCount: 0,
            mediaFailedCount: 0,
            errorCount: 0,
            restrictedCount: 0,
            errorCode: null,
            errorSummary: null,
            startedAt: "2026-11-14T00:00:00Z",
            finishedAt: "2026-11-14T00:05:00Z",
          },
        ],
      },
      {
        id: "batch-2",
        mode: "check_new",
        triggerType: "scheduler",
        status: "waiting_for_user",
        idempotencyKey: null,
        scheduledSlot: null,
        cancelRequestedAt: null,
        cancelRequestedById: null,
        discoveredCount: 5,
        processedCount: 2,
        createdCount: 0,
        updatedCount: 0,
        unchangedCount: 0,
        needsReviewCount: 0,
        mediaReadyCount: 0,
        mediaPendingCount: 0,
        mediaMissingCount: 0,
        mediaFailedCount: 0,
        errorCount: 0,
        restrictedCount: 0,
        startedAt: "2026-11-14T01:00:00Z",
        finishedAt: null,
        createdAt: "2026-11-14T01:00:00Z",
        updatedAt: "2026-11-14T01:02:00Z",
        triggeredBy: null,
        sourceRuns: [],
      },
    ]

    const result = mapBatchesToFlow(mockBatches, true)

    // Expected nodes: 1 dispatcher + 2 batches + 1 source run = 4 nodes
    expect(result.nodes).toHaveLength(4)

    const dispatcherNode = result.nodes.find((n) => n.id === "crawler-dispatcher")
    expect(dispatcherNode).toBeDefined()
    expect(dispatcherNode?.data.kind).toBe("dispatcher")
    expect(dispatcherNode?.data.isSnapshot).toBe(true)

    const batch1Node = result.nodes.find((n) => n.id === "batch-batch-1")
    expect(batch1Node).toBeDefined()
    expect(batch1Node?.data.kind).toBe("batch")
    expect(batch1Node?.data.batchHref).toBe("/resources/crawling-data/jobs/batch-1")
    expect(batch1Node?.data.status).toBe("succeeded")
    expect(batch1Node?.data.discoveredCount).toBe(20)
    expect(batch1Node?.data.processedCount).toBe(20)

    const run1Node = result.nodes.find((n) => n.id === "run-run-101")
    expect(run1Node).toBeDefined()
    expect(run1Node?.data.kind).toBe("sourceRun")
    expect(run1Node?.data.title).toBe("PromptHero")
    expect(run1Node?.data.batchHref).toBe("/resources/crawling-data/jobs/batch-1")

    // Expected edges:
    // dispatcher -> batch-1
    // batch-1 -> run-101
    // dispatcher -> batch-2
    // total = 3 edges
    expect(result.edges).toHaveLength(3)

    const dispToBatch1 = result.edges.find(
      (e) => e.source === "crawler-dispatcher" && e.target === "batch-batch-1"
    )
    expect(dispToBatch1).toBeDefined()

    const batch1ToRun1 = result.edges.find(
      (e) => e.source === "batch-batch-1" && e.target === "run-run-101"
    )
    expect(batch1ToRun1).toBeDefined()
  })
})
