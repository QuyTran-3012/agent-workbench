import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"
import { BatchFlow, toEdgeStatus, toNodeStatus } from "./batch-flow"

const mockBatch: CrawlBatchSummaryItem = {
  id: "batch-101",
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
      id: "run-201",
      sourceId: "src-1",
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
}

describe("toNodeStatus mapping", () => {
  it("maps status strings correctly", () => {
    expect(toNodeStatus("running")).toBe("running")
    expect(toNodeStatus("succeeded")).toBe("completed")
    expect(toNodeStatus("completed")).toBe("completed")
    expect(toNodeStatus("failed")).toBe("failed")
    expect(toNodeStatus("waiting_for_user")).toBe("blocked")
    expect(toNodeStatus("partial")).toBe("blocked")
    expect(toNodeStatus("queued")).toBe("idle")
    expect(toNodeStatus(undefined)).toBe("idle")
  })
})

describe("toEdgeStatus mapping", () => {
  it("maps edge status strings correctly", () => {
    expect(toEdgeStatus("running")).toBe("transferring")
    expect(toEdgeStatus("succeeded")).toBe("completed")
    expect(toEdgeStatus("completed")).toBe("completed")
    expect(toEdgeStatus("failed")).toBe("failed")
    expect(toEdgeStatus("waiting_for_user")).toBe("idle")
    expect(toEdgeStatus("queued")).toBe("idle")
    expect(toEdgeStatus(undefined)).toBe("idle")
  })
})

describe("BatchFlow component", () => {
  it("returns null when batches array is empty", () => {
    const html = renderToString(<BatchFlow batches={[]} vi={true} />)
    expect(html).toBe("")
  })

  it("renders dispatcher, batch and source run nodes with flow connections", () => {
    const html = renderToString(<BatchFlow batches={[mockBatch]} vi={true} />)
    expect(html).toContain("Sơ đồ luồng đợt crawl")
    expect(html).toContain("Bộ điều phối Crawl")
    expect(html).toContain("Đợt: incremental_sync")
    expect(html).toContain("PromptHero")
    expect(html).toContain("Liên kết luồng xử lý")
    expect(html).toContain("data-testid=\"node-crawler-dispatcher\"")
    expect(html).toContain("data-testid=\"node-batch-batch-101\"")
    expect(html).toContain("data-testid=\"node-run-run-201\"")
  })

  it("renders in English properly", () => {
    const html = renderToString(<BatchFlow batches={[mockBatch]} vi={false} />)
    expect(html).toContain("Crawl Batch Flow")
    expect(html).toContain("Crawl Dispatcher")
    expect(html).toContain("Batch: incremental_sync")
    expect(html).toContain("Flow Connections")
  })
})
