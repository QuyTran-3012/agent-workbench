import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"
import type { EdgeStatus, NodeStatus } from "@/modules/ai-office/event-projection"
import { AgentNode } from "./agent-node"
import { HandoffEdge } from "./handoff-edge"
import { formatBatchStatus, mapBatchesToFlow } from "./batch-flow-mapper"

export function toNodeStatus(status?: string): NodeStatus {
  switch (status) {
    case "running":
      return "running"
    case "succeeded":
    case "completed":
      return "completed"
    case "failed":
      return "failed"
    case "waiting_for_user":
    case "partial":
      return "blocked"
    default:
      return "idle"
  }
}

export function toEdgeStatus(status?: string): EdgeStatus {
  switch (status) {
    case "running":
      return "transferring"
    case "succeeded":
    case "completed":
      return "completed"
    case "failed":
      return "failed"
    default:
      return "idle"
  }
}

export function BatchFlow({
  batches,
  vi,
}: {
  batches: CrawlBatchSummaryItem[]
  vi: boolean
}) {
  const { nodes, edges } = mapBatchesToFlow(batches, vi)

  if (batches.length === 0) {
    return null
  }

  const hasRunning = batches.some((b) => b.status === "running")

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-foreground">
          {vi ? "Sơ đồ luồng đợt crawl" : "Crawl Batch Flow"}
        </h2>
        <p className="text-xs text-muted-foreground">
          {vi
            ? "Mô hình quan hệ giữa bộ điều phối crawl, các đợt xử lý và nguồn thu thập."
            : "Relationship model between crawl dispatcher, batches, and source extractions."}
        </p>
      </div>

      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {nodes
          .filter((n) => n.data.kind !== "empty")
          .map((node) => {
            const isDispatcher = node.data.kind === "dispatcher"
            const status: NodeStatus = isDispatcher
              ? hasRunning
                ? "running"
                : "completed"
              : toNodeStatus(node.data.status)

            const statusLabel = isDispatcher
              ? hasRunning
                ? vi
                  ? "Đang điều phối"
                  : "Dispatching"
                : vi
                ? "Sẵn sàng"
                : "Ready"
              : formatBatchStatus(node.data.status, vi)

            const cli = node.data.batchId ? `${node.data.batchId.slice(0, 13)}…` : undefined

            return (
              <AgentNode
                key={node.id}
                stage={node.id}
                stageLabel={node.data.title}
                status={status}
                statusLabel={statusLabel}
                cli={cli}
                role={node.data.subtitle}
              />
            )
          })}
      </ol>

      {edges.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-3 border-t">
          <span className="text-xs font-medium text-muted-foreground">
            {vi ? "Liên kết luồng xử lý" : "Flow Connections"}
          </span>
          <ul className="flex flex-col gap-1">
            {edges.map((edge) => {
              const fromNode = nodes.find((n) => n.id === edge.source)
              const toNode = nodes.find((n) => n.id === edge.target)
              const fromLabel = fromNode?.data.title ?? edge.source
              const toLabel = toNode?.data.title ?? edge.target
              const edgeStatus = toEdgeStatus(toNode?.data.status)
              const label = formatBatchStatus(toNode?.data.status, vi)

              return (
                <HandoffEdge
                  key={edge.id}
                  from={fromLabel}
                  to={toLabel}
                  status={edgeStatus}
                  label={label}
                />
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
