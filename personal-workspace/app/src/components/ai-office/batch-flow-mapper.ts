import type { Edge, Node } from "@xyflow/react"
import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"

export type CrawlFlowNodeData = {
  kind: "dispatcher" | "batch" | "sourceRun" | "empty"
  id: string
  title: string
  subtitle: string
  status?: string
  mode?: string
  discoveredCount?: number
  processedCount?: number
  createdCount?: number
  updatedCount?: number
  errorCount?: number
  batchId?: string
  sourceRunId?: string
  sourceKey?: string
  batchHref?: string
  isSnapshot?: boolean
}

export type CrawlFlowNode = Node<CrawlFlowNodeData, "crawlNode">

export const CRAWL_FLOW_EDGE_STYLE = {
  stroke: "#8b5cf6",
  strokeWidth: 1.5,
}

export function formatBatchStatus(status?: string, vi = true): string {
  switch (status) {
    case "succeeded":
    case "completed":
      return vi ? "Hoàn tất" : "Completed"
    case "running":
      return vi ? "Đang chạy" : "Running"
    case "waiting_for_user":
      return vi ? "Chờ duyệt" : "Awaiting user"
    case "failed":
      return vi ? "Thất bại" : "Failed"
    case "queued":
      return vi ? "Trong hàng đợi" : "Queued"
    case "cancelled":
      return vi ? "Đã hủy" : "Cancelled"
    case "partial":
      return vi ? "Một phần" : "Partial"
    default:
      return status ?? (vi ? "Không rõ" : "Unknown")
  }
}

/**
 * Maps existing crawl batches into React Flow nodes and edges.
 * Each batch is displayed with its execution status, progress metrics, and associated source runs.
 * Note: Data represents a snapshot captured at page load time.
 */
export function mapBatchesToFlow(
  batches: CrawlBatchSummaryItem[],
  vi = true
): { nodes: CrawlFlowNode[]; edges: Edge[] } {
  if (!batches || batches.length === 0) {
    return {
      nodes: [
        {
          id: "empty-state",
          type: "crawlNode",
          position: { x: 300, y: 180 },
          data: {
            kind: "empty",
            id: "empty-state",
            title: vi ? "Chưa có đợt crawl nào" : "No Crawl Batches",
            subtitle: vi
              ? "Hệ thống chưa ghi nhận đợt crawl nào gần đây."
              : "No recent crawl batches recorded in system.",
            isSnapshot: true,
          },
        },
      ],
      edges: [],
    }
  }

  const nodes: CrawlFlowNode[] = []
  const edges: Edge[] = []

  // Central Dispatcher node
  const totalDiscovered = batches.reduce((sum, b) => sum + b.discoveredCount, 0)
  const totalProcessed = batches.reduce((sum, b) => sum + b.processedCount, 0)

  nodes.push({
    id: "crawler-dispatcher",
    type: "crawlNode",
    position: { x: 40, y: Math.max(120, (batches.length * 150) / 2 - 40) },
    data: {
      kind: "dispatcher",
      id: "crawler-dispatcher",
      title: vi ? "Bộ điều phối Crawl" : "Crawl Dispatcher",
      subtitle: vi
        ? `${batches.length} đợt gần đây · ${totalProcessed}/${totalDiscovered} items`
        : `${batches.length} recent batches · ${totalProcessed}/${totalDiscovered} items`,
      isSnapshot: true,
    },
  })

  // Map each batch and its source runs
  batches.forEach((batch, batchIndex) => {
    const batchNodeId = `batch-${batch.id}`
    const batchY = batchIndex * 180 + 40
    const batchX = 360

    const statusText = formatBatchStatus(batch.status, vi)
    const progressText = `${batch.processedCount}/${batch.discoveredCount}`

    nodes.push({
      id: batchNodeId,
      type: "crawlNode",
      position: { x: batchX, y: batchY },
      data: {
        kind: "batch",
        id: batch.id,
        batchId: batch.id,
        title: vi ? `Đợt: ${batch.mode}` : `Batch: ${batch.mode}`,
        subtitle: `${statusText} (${progressText})`,
        status: batch.status,
        mode: batch.mode,
        discoveredCount: batch.discoveredCount,
        processedCount: batch.processedCount,
        createdCount: batch.createdCount,
        updatedCount: batch.updatedCount,
        errorCount: batch.errorCount,
        batchHref: `/resources/crawling-data/jobs/${batch.id}`,
        isSnapshot: true,
      },
    })

    edges.push({
      id: `edge-dispatcher-${batch.id}`,
      source: "crawler-dispatcher",
      target: batchNodeId,
      type: "smoothstep",
      style: CRAWL_FLOW_EDGE_STYLE,
    })

    // Map source runs under each batch
    if (batch.sourceRuns && batch.sourceRuns.length > 0) {
      batch.sourceRuns.forEach((run, runIndex) => {
        const runNodeId = `run-${run.id}`
        const runY =
          batchY + (runIndex - (batch.sourceRuns.length - 1) / 2) * 85
        const runX = 720

        nodes.push({
          id: runNodeId,
          type: "crawlNode",
          position: { x: runX, y: runY },
          data: {
            kind: "sourceRun",
            id: run.id,
            batchId: batch.id,
            sourceRunId: run.id,
            sourceKey: run.sourceKey,
            title: run.sourceDisplayName || run.sourceKey,
            subtitle: `${run.phase} · ${formatBatchStatus(run.status, vi)} (${run.processedCount}/${run.discoveredCount})`,
            status: run.status,
            discoveredCount: run.discoveredCount,
            processedCount: run.processedCount,
            createdCount: run.createdCount,
            updatedCount: run.updatedCount,
            errorCount: run.errorCount,
            batchHref: `/resources/crawling-data/jobs/${batch.id}`,
            isSnapshot: true,
          },
        })

        edges.push({
          id: `edge-${batch.id}-${run.id}`,
          source: batchNodeId,
          target: runNodeId,
          type: "smoothstep",
          style: CRAWL_FLOW_EDGE_STYLE,
        })
      })
    }
  })

  return { nodes, edges }
}
