"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { X } from "lucide-react"
import {
  BaseEdge,
  getSmoothStepPath,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react"

import type {
  EdgeStatus,
  NodeStatus,
  NodeUsage,
  StageNode,
} from "@/modules/ai-office/event-projection"
import { NODE_STATUS_STYLE, StatusIndicator } from "./status-indicator"
import { StageAttempts, type StageAttemptsLabels } from "./stage-attempts"

export type LaneId = "planning" | "execution" | "browser-qa" | "release"

export const STAGE_LANE: Record<string, LaneId> = {
  requirements: "planning",
  architecture: "planning",
  planning: "planning",
  "ui-design": "planning",
  "ux-research": "planning",
  wireframe: "planning",
  "design-system": "planning",
  "design-validation": "planning",
  implementation: "execution",
  verification: "execution",
  security: "execution",
  git: "execution",
  "final-review": "execution",
  "browser-qa": "browser-qa",
  push: "release",
  deployment: "release",
}

export const DEFAULT_PLANNING_STAGES = [
  "requirements",
  "architecture",
  "planning",
  "ui-design",
  "design-validation",
]

export const DEFAULT_EXECUTION_STAGES = [
  "implementation",
  "verification",
  "security",
  "final-review",
  "git",
  "deployment",
]

export const NODE_HEIGHT = 100
export const LANE_GAP = 80
export const ROW_GAP = 140
export const MAX_PER_ROW = 5

export function resolveEdgeStatus(
  explicit: EdgeStatus | undefined,
  fromStatus: NodeStatus,
  toStatus: NodeStatus
): EdgeStatus {
  if (explicit && explicit !== "idle") {
    return explicit
  }
  if (fromStatus === "completed" && toStatus === "completed") {
    return "completed"
  }
  return "idle"
}

export interface FlowStageNodeData extends Record<string, unknown> {
  stage: string
  stageLabel: string
  status: NodeStatus
  statusLabel: string
  cli?: string
  role?: string
  startedAt?: string
  usage?: NodeUsage
  isSelected?: boolean
  onSelect?: (stage: string) => void
  isDimmed?: boolean
  caption?: string
}

export interface LaneTitleNodeData extends Record<string, unknown> {
  laneId: string
  title: string
}

export function LaneTitleNode({ data }: NodeProps<Node<LaneTitleNodeData>>) {
  const { laneId, title } = data
  return (
    <div
      data-testid={`lane-title-${laneId}`}
      className="pointer-events-none rounded border border-border/60 bg-background/90 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground shadow-xs backdrop-blur-xs select-none"
    >
      {title}
    </div>
  )
}

export function FlowStageNode({ data }: NodeProps<Node<FlowStageNodeData>>) {
  const {
    stage,
    stageLabel,
    status,
    statusLabel,
    cli,
    role,
    usage,
    isSelected = false,
    onSelect,
    isDimmed = false,
    caption,
  } = data

  const statusStyle = NODE_STATUS_STYLE[status]
  const selectedClass = isSelected
    ? "ring-2 ring-primary ring-offset-2 ring-offset-background shadow-md"
    : ""
  const dimmedClass = isDimmed ? "opacity-50" : ""

  const handleClick = () => {
    onSelect?.(stage)
  }

  return (
    <div
      tabIndex={0}
      role="button"
      aria-pressed={isSelected}
      data-testid={`node-${stage}`}
      data-status={status}
      data-selected={isSelected ? "true" : "false"}
      data-dimmed={isDimmed ? "true" : "false"}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          handleClick()
        }
      }}
      className={`relative flex min-w-[150px] max-w-[168px] cursor-pointer flex-col gap-0.5 rounded-md px-2.5 py-2 shadow-xs transition-shadow focus-visible:outline-2 focus-visible:outline-ring ${statusStyle.card} ${selectedClass} ${dimmedClass}`}
    >
      {status === "running" && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px rounded-[inherit] ring-2 ring-primary/45 animate-pulse motion-reduce:animate-none"
        />
      )}
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="!size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        className="!size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
      />
      <span className={`truncate text-[13px] font-semibold leading-tight ${statusStyle.title}`.trim()}>
        {stageLabel}
      </span>
      <StatusIndicator status={status} label={statusLabel} />
      {caption && (
        <span
          data-testid={`caption-${stage}`}
          className="truncate text-[11px] font-medium text-muted-foreground"
        >
          {caption}
        </span>
      )}
      {(cli || role) && (
        <span className="truncate text-[11px] text-muted-foreground">
          {[role, cli].filter(Boolean).join(" / ")}
        </span>
      )}
      {usage && (
        <span data-testid={`usage-${stage}`} className="truncate text-[11px] text-muted-foreground">
          {`${usage.inputTokens.toLocaleString("en-US")} in / ${usage.outputTokens.toLocaleString("en-US")} out`}
          {usage.costUsd !== null && ` · $${usage.costUsd.toFixed(4)}`}
        </span>
      )}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="!size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className="!size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
      />
    </div>
  )
}

const EDGE_STROKE = {
  completed: "#10b981", // green
  running: "#14b8a6",   // teal
  failed: "#ef4444",    // red
  blocked: "#f59e0b",   // amber
  idle: "#94a3b8",      // grey
} as const

export function HandoffFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
}: EdgeProps) {
  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 8,
  })

  const status = (data?.status as EdgeStatus) ?? "idle"
  const isSelected = Boolean(data?.isSelected)
  const from = (data?.from as string) ?? ""
  const to = (data?.to as string) ?? ""
  const fromStatus = data?.fromStatus as NodeStatus | undefined
  const isNeutralEdge = from === "git" && to === "final-review"
  const onSelect = data?.onSelect as
    | ((edgeId: string, from: string, to: string) => void)
    | undefined

  let edgeVisual: keyof typeof EDGE_STROKE = "idle"
  if (!isNeutralEdge) {
    if (fromStatus !== undefined) {
      if (status === "failed" || fromStatus === "failed") {
        edgeVisual = "failed"
      } else if (fromStatus === "blocked") {
        edgeVisual = "blocked"
      } else if (fromStatus === "running" || status === "transferring") {
        edgeVisual = "running"
      } else if (fromStatus === "completed") {
        edgeVisual = "completed"
      }
    } else if (status === "failed") {
      edgeVisual = "failed"
    } else if (status === "transferring") {
      edgeVisual = "running"
    } else if (status === "completed") {
      edgeVisual = "completed"
    }
  }

  const strokeColor = EDGE_STROKE[edgeVisual]
  const isAnimated = edgeVisual === "running"

  const handleClick = () => {
    onSelect?.(id, from, to)
  }

  return (
    <g
      data-testid={`edge-${id}`}
      data-status={status}
      data-selected={isSelected ? "true" : "false"}
      className="react-flow__edge-custom cursor-pointer"
      tabIndex={0}
      role="button"
      aria-label={`Handoff from ${from} to ${to}`}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          handleClick()
        }
      }}
    >
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={24}
        className="cursor-pointer"
      />
      <BaseEdge
        id={id}
        path={edgePath}
        className={
          isAnimated
            ? "animated animate-[dashdraw_0.5s_linear_infinite] motion-reduce:animate-none"
            : undefined
        }
        style={{
          stroke: isSelected ? "#3b82f6" : strokeColor,
          strokeWidth: isSelected ? 3 : 2,
          ...(isAnimated ? { strokeDasharray: "6 4" } : {}),
          ...style,
        }}
        markerEnd={markerEnd}
      />
    </g>
  )
}

export interface FlowCanvasLabels {
  stages: Record<string, string>
  status: Record<NodeStatus, string>
  edge: Record<EdgeStatus, string>
  lanes?: {
    planning?: string
    execution?: string
    browserQa?: string
    release?: string
    caption?: string
  }
  onDemandCaption?: string
  panel?: {
    title?: string
    handoffTitle?: string
    status?: string
    cli?: string
    role?: string
    startedAt?: string
    usage?: string
    tokens?: string
    cost?: string
    from?: string
    to?: string
    artifacts?: string
    noArtifacts?: string
    close?: string
    stageAttempts?: StageAttemptsLabels
  }
}

export type FlowSelection =
  | { type: "node"; stage: string }
  | { type: "edge"; edgeId: string; from: string; to: string }

export interface FlowDetailsPanelProps {
  selection: FlowSelection
  nodes: Record<string, StageNode>
  edges?: Record<string, EdgeStatus>
  edgeArtifacts?: Record<string, string[]>
  labels: FlowCanvasLabels
  contextId?: string
  contextKind?: "task" | "request"
  onClose: () => void
}

export function FlowDetailsPanel({
  selection,
  nodes,
  edges = {},
  edgeArtifacts = {},
  labels,
  contextId,
  contextKind,
  onClose,
}: FlowDetailsPanelProps) {
  const isNode = selection.type === "node"
  const stage = isNode ? selection.stage : undefined
  const node = stage ? nodes[stage] : undefined
  const status = isNode ? (node?.status ?? "idle") : undefined
  const statusLabel = status ? (labels.status[status] ?? status) : ""

  const fromStatus = !isNode ? (nodes[selection.from]?.status ?? "idle") : "idle"
  const toStatus = !isNode ? (nodes[selection.to]?.status ?? "idle") : "idle"
  const edgeStatus = !isNode
    ? resolveEdgeStatus(edges[selection.edgeId], fromStatus, toStatus)
    : undefined
  const edgeStatusLabel = edgeStatus ? (labels.edge[edgeStatus] ?? edgeStatus) : ""
  const fromLabel = !isNode ? (labels.stages[selection.from] ?? selection.from) : ""
  const toLabel = !isNode ? (labels.stages[selection.to] ?? selection.to) : ""
  const artifacts = !isNode ? (edgeArtifacts[selection.edgeId] ?? []) : []

  const panelLabels = labels.panel ?? {}
  const title = isNode
    ? (panelLabels.title ?? "Stage details")
    : (panelLabels.handoffTitle ?? "Handoff summary")
  const closeLabel = panelLabels.close ?? "Close"

  return (
    <div
      role="dialog"
      aria-label={title}
      data-testid="flow-details-panel"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          onClose()
        }
      }}
      className="flex w-full flex-col gap-2 rounded-lg border bg-background p-4 shadow-xs"
    >
      <div className="flex items-center justify-between border-b pb-2">
        <div className="flex min-w-0 flex-col pr-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </span>
          <span
            data-testid="panel-heading"
            className="truncate text-sm font-bold text-foreground"
          >
            {isNode ? (labels.stages[stage!] ?? stage) : `${fromLabel} → ${toLabel}`}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          data-testid="panel-close-btn"
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {isNode && (
        <dl className="flex flex-col gap-1.5 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">{panelLabels.status ?? "Status"}</dt>
            <dd data-testid="panel-node-status">
              <StatusIndicator status={status!} label={statusLabel} />
            </dd>
          </div>
          {node?.cli && (
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">{panelLabels.cli ?? "CLI"}</dt>
              <dd data-testid="panel-node-cli" className="font-mono font-medium">
                {node.cli}
              </dd>
            </div>
          )}
          {node?.role && (
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">{panelLabels.role ?? "Role"}</dt>
              <dd data-testid="panel-node-role" className="font-medium">
                {node.role}
              </dd>
            </div>
          )}
          {node?.startedAt && (
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">{panelLabels.startedAt ?? "Started at"}</dt>
              <dd data-testid="panel-node-started-at" className="font-mono text-muted-foreground">
                {node.startedAt}
              </dd>
            </div>
          )}
          {node?.usage && (
            <div className="flex flex-col gap-0.5 border-t pt-1.5">
              <dt className="text-muted-foreground">{panelLabels.usage ?? "Usage"}</dt>
              <dd data-testid="panel-node-usage" className="text-muted-foreground">
                <span>
                  {`${node.usage.inputTokens.toLocaleString("en-US")} in / ${node.usage.outputTokens.toLocaleString("en-US")} out`}
                </span>
                {node.usage.costUsd !== null && (
                  <span className="ml-1 font-semibold text-foreground">
                    · ${node.usage.costUsd.toFixed(4)}
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>
      )}

      {isNode && contextId && (
        <StageAttempts
          contextId={contextId}
          contextKind={contextKind ?? "task"}
          stage={stage!}
          labels={panelLabels.stageAttempts}
        />
      )}

      {!isNode && (
        <dl className="flex flex-col gap-1.5 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">{panelLabels.from ?? "From"}</dt>
            <dd data-testid="panel-edge-from" className="font-medium">
              {fromLabel}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">{panelLabels.to ?? "To"}</dt>
            <dd data-testid="panel-edge-to" className="font-medium">
              {toLabel}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">{panelLabels.status ?? "Status"}</dt>
            <dd data-testid="panel-edge-status" className="font-medium">
              {edgeStatusLabel}
            </dd>
          </div>
          <div className="flex flex-col gap-1 border-t pt-1.5">
            <dt className="text-muted-foreground">{panelLabels.artifacts ?? "Artifacts"}</dt>
            <dd>
              {artifacts.length > 0 ? (
                <ul
                  data-testid="panel-edge-artifacts"
                  className="list-inside list-disc space-y-0.5 font-mono text-xs"
                >
                  {artifacts.map((art) => (
                    <li key={art} className="truncate">
                      {art}
                    </li>
                  ))}
                </ul>
              ) : (
                <span
                  data-testid="panel-edge-no-artifacts"
                  className="text-muted-foreground"
                >
                  {panelLabels.noArtifacts ?? "None"}
                </span>
              )}
            </dd>
          </div>
        </dl>
      )}
    </div>
  )
}

export interface BuildFlowLayoutOptions {
  lanes?: {
    planning?: string[]
    execution?: string[]
  }
  nodes: Record<string, StageNode>
  edges?: Record<string, EdgeStatus>
  labels: FlowCanvasLabels
  defaultPlanningStages: string[]
  currentSelection?: FlowSelection | null
  onSelect?: (selection: FlowSelection | null) => void
  contextKind?: "task" | "request"
}

export function buildFlowLayout({
  lanes,
  nodes,
  edges = {},
  labels,
  defaultPlanningStages,
  currentSelection,
  onSelect,
  contextKind,
}: BuildFlowLayoutOptions): { flowNodes: Node[]; flowEdges: Edge[]; canvasHeight: number } {
  const stageLabel = (s: string) => labels.stages[s] ?? s
  const statusOf = (s: string): NodeStatus => nodes[s]?.status ?? "idle"
  const onDemandCaption = labels.onDemandCaption ?? labels.lanes?.caption ?? "Chạy khi bạn yêu cầu"

  const isLanesProvided = lanes !== undefined
  const isTaskContext = contextKind === "task" || Boolean(lanes?.execution)

  const planningStages =
    contextKind === "task"
      ? []
      : isLanesProvided
        ? (lanes.planning ?? [])
        : defaultPlanningStages

  let executionStages: string[] = []
  if (isLanesProvided) {
    if (lanes.execution) {
      executionStages = lanes.execution.filter((s) => (STAGE_LANE[s] ?? "execution") === "execution")
    } else if (contextKind === "task") {
      executionStages = DEFAULT_EXECUTION_STAGES.filter((s) => (STAGE_LANE[s] ?? "execution") === "execution")
    }
  } else if (contextKind === "task") {
    executionStages = DEFAULT_EXECUTION_STAGES.filter((s) => (STAGE_LANE[s] ?? "execution") === "execution")
  } else {
    executionStages = DEFAULT_EXECUTION_STAGES
  }

  const browserQaStages = isTaskContext ? ["browser-qa"] : []
  const releaseStages = isTaskContext ? ["push", "deployment"] : []

  const candidateLanes = [
    {
      laneId: "planning" as const,
      title: labels.lanes?.planning ?? "Planning",
      stages: planningStages,
    },
    {
      laneId: "execution" as const,
      title: labels.lanes?.execution ?? "Execution",
      stages: executionStages,
    },
    {
      laneId: "browser-qa" as const,
      title: labels.lanes?.browserQa ?? "Browser QA",
      stages: browserQaStages,
    },
    {
      laneId: "release" as const,
      title: labels.lanes?.release ?? "Release",
      stages: releaseStages,
    },
  ]

  const drawnLanes = candidateLanes.filter((l) => l.stages.length > 0)

  const listNodes: Node[] = []
  const listEdges: Edge[] = []

  const X_START = 40
  const X_GAP = 220
  const Y_START = 60
  const rowOf = (idx: number) => Math.floor(idx / MAX_PER_ROW)
  const colOf = (idx: number) => idx % MAX_PER_ROW

  let prevLaneLastStage: string | null = null
  let prevLaneLastX = X_START
  let currentY = Y_START

  drawnLanes.forEach((lane, laneIdx) => {
    let startX = X_START
    if (isLanesProvided && laneIdx > 0) {
      startX = prevLaneLastX
    }

    // Lane title node placed above the lane's first node
    listNodes.push({
      id: `lane-title-${lane.laneId}`,
      type: "laneTitleNode",
      position: { x: startX, y: currentY - 30 },
      selectable: false,
      draggable: false,
      data: {
        laneId: lane.laneId,
        title: lane.title,
      },
    })

    // Inter-lane edge from previous lane last node to current lane first node
    if (prevLaneLastStage && lane.stages.length > 0) {
      const firstStage = lane.stages[0]
      const edgeKey = `${prevLaneLastStage}->${firstStage}`
      const fromStatus = statusOf(prevLaneLastStage)
      const toStatus = statusOf(firstStage)
      const rawEdgeStatus = resolveEdgeStatus(
        edges[edgeKey],
        fromStatus,
        toStatus
      )
      const edgeStatus =
        rawEdgeStatus === "completed" && fromStatus === "idle"
          ? "idle"
          : rawEdgeStatus
      const isEdgeSelected =
        currentSelection?.type === "edge" && currentSelection.edgeId === edgeKey

      listEdges.push({
        id: edgeKey,
        source: prevLaneLastStage,
        target: firstStage,
        sourceHandle: "bottom",
        targetHandle: "top",
        type: "handoff-edge",
        animated: edgeStatus === "transferring",
        data: {
          status: edgeStatus,
          from: prevLaneLastStage,
          to: firstStage,
          fromStatus,
          toStatus,
          isSelected: isEdgeSelected,
          onSelect: (edgeId: string, from: string, to: string) =>
            onSelect?.({ type: "edge", edgeId, from, to }),
        },
      })
    }

    let lastNodeX = startX
    let laneRowCount = 1

    lane.stages.forEach((stage, idx) => {
      const isSelected =
        currentSelection?.type === "node" && currentSelection.stage === stage

      const row = rowOf(idx)
      const col = colOf(idx)
      if (row > 0) {
        laneRowCount = Math.max(laneRowCount, row + 1)
      }

      const nodeX = startX + col * X_GAP
      const nodeY = currentY + row * ROW_GAP

      lastNodeX = nodeX

      const isBrowserQaDimmed = stage === "browser-qa" && statusOf("browser-qa") === "idle"
      const isReleaseDimmed =
        (stage === "push" || stage === "deployment") &&
        statusOf("push") === "idle" &&
        statusOf("deployment") === "idle"
      const isDimmed = isBrowserQaDimmed || isReleaseDimmed

      listNodes.push({
        id: stage,
        type: "stageNode",
        position: { x: nodeX, y: nodeY },
        data: {
          stage,
          stageLabel: stageLabel(stage),
          status: statusOf(stage),
          statusLabel: labels.status[statusOf(stage)] ?? statusOf(stage),
          cli: nodes[stage]?.cli,
          role: nodes[stage]?.role,
          startedAt: nodes[stage]?.startedAt,
          usage: nodes[stage]?.usage,
          isSelected,
          onSelect: (stg: string) => onSelect?.({ type: "node", stage: stg }),
          isDimmed,
          caption: isDimmed ? onDemandCaption : undefined,
        },
      })

      if (idx < lane.stages.length - 1) {
        const nextStage = lane.stages[idx + 1]
        const nextRow = rowOf(idx + 1)
        const edgeKey = `${stage}->${nextStage}`
        const isNeutralEdge = stage === "git" && nextStage === "final-review"
        const fromStatus = statusOf(stage)
        const toStatus = statusOf(nextStage)
        const rawEdgeStatus = isNeutralEdge
          ? "idle"
          : resolveEdgeStatus(
              edges[edgeKey],
              fromStatus,
              toStatus
            )
        const edgeStatus =
          rawEdgeStatus === "completed" && fromStatus === "idle"
            ? "idle"
            : rawEdgeStatus
        const isEdgeSelected =
          currentSelection?.type === "edge" && currentSelection.edgeId === edgeKey

        const isWrapping = nextRow > row
        listEdges.push({
          id: edgeKey,
          source: stage,
          target: nextStage,
          sourceHandle: isWrapping ? "bottom" : "right",
          targetHandle: isWrapping ? "top" : "left",
          type: "handoff-edge",
          animated: edgeStatus === "transferring",
          data: {
            status: edgeStatus,
            from: stage,
            to: nextStage,
            fromStatus,
            toStatus,
            isSelected: isEdgeSelected,
            onSelect: (edgeId: string, from: string, to: string) =>
              onSelect?.({ type: "edge", edgeId, from, to }),
          },
        })
      }
    })

    prevLaneLastStage = lane.stages[lane.stages.length - 1]
    prevLaneLastX = lastNodeX
    currentY += (laneRowCount - 1) * ROW_GAP + NODE_HEIGHT + LANE_GAP
  })

  const canvasHeight =
    drawnLanes.length === 0
      ? 200
      : drawnLanes.length === 1
        ? currentY - LANE_GAP + 40
        : Math.max(390, currentY + 40)

  return { flowNodes: listNodes, flowEdges: listEdges, canvasHeight }
}

export const FLOW_FIT_VIEW_OPTIONS = { maxZoom: 1 } as const

export interface FlowCanvasProps {
  lanes?: {
    planning?: string[]
    execution?: string[]
  }
  nodes: Record<string, StageNode>
  edges?: Record<string, EdgeStatus>
  edgeArtifacts?: Record<string, string[]>
  labels: FlowCanvasLabels
  className?: string
  selected?: FlowSelection | null
  onSelect?: (selection: FlowSelection | null) => void
  initialSelected?: FlowSelection | null
  contextId?: string
  contextKind?: "task" | "request"
  detailsInline?: boolean
}

export function FlowCanvas({
  lanes,
  nodes,
  edges = {},
  edgeArtifacts = {},
  labels,
  className = "",
  selected: propSelected,
  onSelect: propOnSelect,
  initialSelected,
  contextId,
  contextKind,
  detailsInline = true,
}: FlowCanvasProps) {
  const [internalSelected, setInternalSelected] = useState<FlowSelection | null>(
    initialSelected ?? null
  )
  const [isFlowInitialized, setIsFlowInitialized] = useState(false)

  const isControlled = propSelected !== undefined
  const currentSelection = isControlled ? propSelected : internalSelected

  const handleSelect = useCallback(
    (sel: FlowSelection | null) => {
      if (!isControlled) {
        setInternalSelected(sel)
      }
      propOnSelect?.(sel)
    },
    [isControlled, propOnSelect]
  )

  useEffect(() => {
    if (!currentSelection) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleSelect(null)
      }
    }
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", handleKeyDown)
      return () => window.removeEventListener("keydown", handleKeyDown)
    }
  }, [currentSelection, handleSelect])

  const nodeTypes = useMemo(
    () => ({
      stageNode: FlowStageNode,
      "stage-node": FlowStageNode,
      laneTitleNode: LaneTitleNode,
      "lane-title-node": LaneTitleNode,
    }),
    []
  )

  const edgeTypes = useMemo(
    () => ({
      "handoff-edge": HandoffFlowEdge,
      handoffEdge: HandoffFlowEdge,
    }),
    []
  )

  const defaultPlanningStages = useMemo(() => {
    const hasOld = Boolean(nodes["ux-research"] || nodes["wireframe"] || nodes["design-system"])
    const hasNew = Boolean(nodes["ui-design"])
    if (hasOld && !hasNew) {
      return [
        "requirements",
        "architecture",
        "planning",
        "ux-research",
        "wireframe",
        "design-system",
        "design-validation",
      ]
    }
    if (hasOld && hasNew) {
      return [
        "requirements",
        "architecture",
        "planning",
        "ui-design",
        "ux-research",
        "wireframe",
        "design-system",
        "design-validation",
      ]
    }
    return DEFAULT_PLANNING_STAGES
  }, [nodes])

  // Precomputed fixed positions layout
  const { flowNodes, flowEdges, canvasHeight } = useMemo(() => {
    return buildFlowLayout({
      lanes,
      nodes,
      edges,
      labels,
      defaultPlanningStages,
      currentSelection,
      onSelect: handleSelect,
      contextKind,
    })
  }, [
    lanes,
    defaultPlanningStages,
    nodes,
    edges,
    labels,
    currentSelection,
    handleSelect,
    contextKind,
  ])

  const flowKey = useMemo(() => {
    return flowNodes
      .filter((n) => n.type === "stageNode")
      .map((n) => n.id)
      .join(",")
  }, [flowNodes])

  return (
    <div
      data-testid="flow-canvas"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          handleSelect(null)
        }
      }}
      className={`flex flex-col gap-3 ${className}`}
    >
      <div
        style={{ height: canvasHeight }}
        className="relative w-full rounded-xl border bg-card/40"
      >
        {!isFlowInitialized && (
          <div
            data-testid="flow-canvas-skeleton"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-around p-8"
          >
            <div className="flex w-full items-center justify-around gap-4">
              <div className="h-20 w-44 rounded-lg border border-border/50 bg-muted/40 animate-pulse motion-reduce:animate-none" />
              <div className="h-20 w-44 rounded-lg border border-border/50 bg-muted/40 animate-pulse motion-reduce:animate-none" />
              <div className="h-20 w-44 rounded-lg border border-border/50 bg-muted/40 animate-pulse motion-reduce:animate-none" />
              <div className="h-20 w-44 rounded-lg border border-border/50 bg-muted/40 animate-pulse motion-reduce:animate-none" />
            </div>
          </div>
        )}

        <ReactFlow
          key={flowKey}
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={FLOW_FIT_VIEW_OPTIONS}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={true}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          panOnScroll={false}
          preventScrolling={false}
          onInit={() => setIsFlowInitialized(true)}
          onNodeClick={(_evt, node) => {
            if (node.type === "stageNode") {
              handleSelect({ type: "node", stage: node.id })
            }
          }}
          onEdgeClick={(_evt, edge) =>
            handleSelect({
              type: "edge",
              edgeId: edge.id,
              from: edge.source,
              to: edge.target,
            })
          }
          proOptions={{ hideAttribution: true }}
        />
      </div>

      {detailsInline && currentSelection && (
        <FlowDetailsPanel
          selection={currentSelection}
          nodes={nodes}
          edges={edges}
          edgeArtifacts={edgeArtifacts}
          labels={labels}
          contextId={contextId}
          contextKind={contextKind}
          onClose={() => handleSelect(null)}
        />
      )}

      {/* Accessible edge summary for SSR and assistive tech */}
      <div className="sr-only" data-testid="flow-edges-summary">
        {flowEdges.map((e) => (
          <span
            key={e.id}
            data-testid={`edge-${e.id}`}
            data-status={e.data?.status ?? "idle"}
          >
            {e.source} → {e.target}: {String(e.data?.status ?? "idle")}
          </span>
        ))}
      </div>
    </div>
  )
}
