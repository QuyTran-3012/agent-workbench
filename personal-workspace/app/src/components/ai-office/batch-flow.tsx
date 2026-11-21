"use client"

import { useMemo } from "react"
import {
  Handle,
  Position,
  ReactFlow,
  type NodeProps,
} from "@xyflow/react"

import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"
import type { EdgeStatus, NodeStatus } from "@/modules/ai-office/event-projection"
import { HandoffEdge } from "./handoff-edge"
import {
  formatBatchStatus,
  mapBatchesToFlow,
  type CrawlFlowNode,
} from "./batch-flow-mapper"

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

function CrawlCustomNode({ id, data }: NodeProps<CrawlFlowNode>) {
  return (
    <div
      tabIndex={0}
      data-testid={`node-${id}`}
      className="flex min-w-[200px] max-w-[260px] flex-col gap-1 rounded-lg border bg-card p-3 text-card-foreground shadow-xs focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2 !bg-muted-foreground opacity-60"
      />
      <span className="truncate text-sm font-semibold">{data.title}</span>
      <span className="truncate text-xs text-muted-foreground">{data.subtitle}</span>
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2 !bg-muted-foreground opacity-60"
      />
    </div>
  )
}

export function BatchFlow({
  batches,
  vi,
}: {
  batches: CrawlBatchSummaryItem[]
  vi: boolean
}) {
  const { nodes, edges } = useMemo(
    () => mapBatchesToFlow(batches, vi),
    [batches, vi]
  )

  const nodeTypes = useMemo(
    () => ({
      crawlNode: CrawlCustomNode,
    }),
    []
  )

  if (batches.length === 0) {
    return null
  }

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

      <div className="relative h-[420px] w-full rounded-xl border bg-background/50">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll
          proOptions={{ hideAttribution: true }}
        />
      </div>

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
