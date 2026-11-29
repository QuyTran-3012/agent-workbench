"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { X } from "lucide-react"
import {
  BaseEdge,
  getSmoothStepPath,
  Handle,
  Position,
  ReactFlow,
  type EdgeProps,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react"

import type {
  EdgeStatus,
  NodeStatus,
  StageNode,
} from "@/modules/ai-office/event-projection"
import {
  buildFlowLayout,
  DEFAULT_EXECUTION_STAGES,
  DEFAULT_PLANNING_STAGES,
  FLOW_VERTICAL_BREAKPOINT,
  LANE_GAP,
  MAX_PER_ROW,
  NODE_HEIGHT,
  resolveEdgeStatus,
  resolveFlowLayoutMode,
  ROW_GAP,
  STAGE_LANE,
  type BuildFlowLayoutOptions,
  type BuildFlowLayoutResult,
  type FlowLayoutLabels,
  type FlowLayoutMode,
  type FlowOrientation,
  type FlowSelection,
  type FlowStageNodeData,
  type LaneId,
  type LaneTitleNodeData,
} from "@/modules/ai-office/flow-layout"
import type { AgentRunAttempt } from "@/modules/ai-office/agent-run-files"
import { NODE_STATUS_STYLE, StatusIndicator } from "./status-indicator"
import { fetchStageAttempts, type StageAttemptsLabels } from "./stage-attempts"
import { formatLatestAttemptLine, sortAttemptsNewestFirst } from "./stage-history"

export {
  buildFlowLayout,
  DEFAULT_EXECUTION_STAGES,
  DEFAULT_PLANNING_STAGES,
  FLOW_VERTICAL_BREAKPOINT,
  LANE_GAP,
  MAX_PER_ROW,
  NODE_HEIGHT,
  resolveEdgeStatus,
  resolveFlowLayoutMode,
  ROW_GAP,
  STAGE_LANE,
  type BuildFlowLayoutOptions,
  type BuildFlowLayoutResult,
  type FlowLayoutLabels,
  type FlowLayoutMode,
  type FlowOrientation,
  type FlowSelection,
  type FlowStageNodeData,
  type LaneId,
  type LaneTitleNodeData,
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

export interface FlowCanvasLabels extends FlowLayoutLabels {
  edge: Record<EdgeStatus, string>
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

export interface FlowDetailsPanelProps {
  selection: FlowSelection
  nodes: Record<string, StageNode>
  edges?: Record<string, EdgeStatus>
  edgeArtifacts?: Record<string, string[]>
  labels: FlowCanvasLabels
  contextId?: string
  contextKind?: "task" | "request"
  latestAttempt?: AgentRunAttempt | null
  onClose: () => void
}

function LatestAttemptBadge({ attempt }: { attempt: AgentRunAttempt }) {
  const line = formatLatestAttemptLine(attempt)
  return (
    <p
      data-testid="panel-latest-attempt"
      title={line}
      className="truncate border-t pt-1.5 text-xs text-muted-foreground"
    >
      {line}
    </p>
  )
}

function LatestAttemptFetcher({
  contextId,
  contextKind,
  stage,
}: {
  contextId: string
  contextKind: "task" | "request"
  stage: string
}) {
  const fetchKey = `${contextId}:${contextKind}:${stage}`
  const [fetched, setFetched] = useState<{
    key: string
    attempt: AgentRunAttempt | null
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchStageAttempts(contextId, contextKind, stage)
      .then((res) => {
        if (cancelled) return
        const first = sortAttemptsNewestFirst(res.attempts)[0]
        setFetched({
          key: fetchKey,
          attempt: first ? { ...first.attempt, attempt: first.displayNumber } : null,
        })
      })
      .catch(() => {
        if (!cancelled) {
          setFetched({ key: fetchKey, attempt: null })
        }
      })
    return () => {
      cancelled = true
    }
  }, [fetchKey, contextId, contextKind, stage])

  if (fetched?.key !== fetchKey || !fetched.attempt) return null
  return <LatestAttemptBadge attempt={fetched.attempt} />
}

export function FlowDetailsPanel({
  selection,
  nodes,
  edges = {},
  edgeArtifacts = {},
  labels,
  contextId,
  contextKind,
  latestAttempt,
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

      {isNode && latestAttempt && <LatestAttemptBadge attempt={latestAttempt} />}
      {isNode && latestAttempt === undefined && contextId && stage && (
        <LatestAttemptFetcher
          contextId={contextId}
          contextKind={contextKind ?? "task"}
          stage={stage}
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

export const FLOW_FIT_VIEW_OPTIONS = { maxZoom: 1 } as const
const CANVAS_FIT_VIEW_OPTIONS = { ...FLOW_FIT_VIEW_OPTIONS, padding: 0.05 } as const
const FLOW_MIN_ZOOM = 0.85

const RELEASE_NODE_IDS = new Set(["lane-title-release", "push", "deployment"])

function omitBrowserQaFromLayout(
  layout: BuildFlowLayoutResult,
  opts: {
    nodes: Record<string, StageNode>
    edges: Record<string, EdgeStatus>
    currentSelection?: FlowSelection | null
    onSelect?: (selection: FlowSelection | null) => void
  }
): BuildFlowLayoutResult {
  const hasBrowserQa = layout.flowNodes.some((n) => n.id === "browser-qa")
  if (!hasBrowserQa) return layout

  const shift = NODE_HEIGHT + LANE_GAP
  const flowNodes = layout.flowNodes
    .filter((n) => n.id !== "browser-qa" && n.id !== "lane-title-browser-qa")
    .map((n) =>
      RELEASE_NODE_IDS.has(n.id)
        ? { ...n, position: { ...n.position, y: n.position.y - shift } }
        : n
    )

  const incoming = layout.flowEdges.find((e) => e.target === "browser-qa")
  const outgoing = layout.flowEdges.find((e) => e.source === "browser-qa")
  const flowEdges = layout.flowEdges.filter(
    (e) => e.source !== "browser-qa" && e.target !== "browser-qa"
  )

  if (incoming && outgoing) {
    const from = incoming.source
    const to = outgoing.target
    const edgeKey = `${from}->${to}`
    const fromStatus: NodeStatus = opts.nodes[from]?.status ?? "idle"
    const toStatus: NodeStatus = opts.nodes[to]?.status ?? "idle"
    const rawEdgeStatus = resolveEdgeStatus(opts.edges[edgeKey], fromStatus, toStatus)
    const edgeStatus =
      rawEdgeStatus === "completed" && fromStatus === "idle" ? "idle" : rawEdgeStatus
    const isEdgeSelected =
      opts.currentSelection?.type === "edge" && opts.currentSelection.edgeId === edgeKey

    flowEdges.push({
      id: edgeKey,
      source: from,
      target: to,
      sourceHandle: "bottom",
      targetHandle: "top",
      type: "handoff-edge",
      animated: edgeStatus === "transferring",
      data: {
        status: edgeStatus,
        from,
        to,
        fromStatus,
        toStatus,
        isSelected: isEdgeSelected,
        onSelect: (edgeId: string, f: string, t: string) =>
          opts.onSelect?.({ type: "edge", edgeId, from: f, to: t }),
      },
    })
  }

  const remainingLanes = flowNodes.filter((n) => n.type === "laneTitleNode")
  const stageNodes = flowNodes.filter((n) => n.type === "stageNode")
  let canvasHeight: number
  if (remainingLanes.length === 0 || stageNodes.length === 0) {
    canvasHeight = 200
  } else if (layout.orientation === "vertical") {
    const firstTitleY = Math.min(...remainingLanes.map((n) => n.position.y))
    const lastNodeBottom = Math.max(...stageNodes.map((n) => n.position.y)) + NODE_HEIGHT
    canvasHeight = Math.max(200, Math.ceil((lastNodeBottom - firstTitleY + 20) / 0.9))
  } else if (remainingLanes.length === 1) {
    const lastStageY = Math.max(...stageNodes.map((n) => n.position.y))
    canvasHeight = lastStageY + NODE_HEIGHT + 40
  } else {
    canvasHeight = Math.max(390, layout.canvasHeight - shift)
  }

  return {
    ...layout,
    flowNodes,
    flowEdges,
    canvasHeight,
  }
}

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
  showBrowserQa?: boolean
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
  showBrowserQa = true,
}: FlowCanvasProps) {
  const [internalSelected, setInternalSelected] = useState<FlowSelection | null>(
    initialSelected ?? null
  )
  const [isFlowInitialized, setIsFlowInitialized] = useState(false)
  const [containerWidth, setContainerWidth] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const flowInstanceRef = useRef<ReactFlowInstance | null>(null)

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
    const el = containerRef.current
    if (!el) return

    const updateWidth = (rawWidth: number) => {
      const next = Math.round(rawWidth)
      if (next > 0) {
        setContainerWidth((prev) => (prev === next ? prev : next))
      }
    }

    const rafId = requestAnimationFrame(() => {
      updateWidth(el.getBoundingClientRect().width)
    })

    if (typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(rafId)
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateWidth(entry.contentRect.width)
      }
    })
    observer.observe(el)

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [])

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
  const { flowNodes, flowEdges, canvasHeight, orientation, maxPerRow } = useMemo(() => {
    const layout = buildFlowLayout({
      lanes,
      nodes,
      edges,
      labels,
      defaultPlanningStages,
      currentSelection,
      onSelect: handleSelect,
      contextKind,
      containerWidth,
    })
    if (showBrowserQa) return layout
    return omitBrowserQaFromLayout(layout, {
      nodes,
      edges,
      currentSelection,
      onSelect: handleSelect,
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
    containerWidth,
    showBrowserQa,
  ])

  const flowKey = useMemo(() => {
    return flowNodes
      .filter((n) => n.type === "stageNode")
      .map((n) => n.id)
      .join(",")
  }, [flowNodes])

  useEffect(() => {
    if (!isFlowInitialized || !flowInstanceRef.current) return
    const rafId = requestAnimationFrame(() => {
      flowInstanceRef.current?.fitView(CANVAS_FIT_VIEW_OPTIONS)
    })
    return () => cancelAnimationFrame(rafId)
  }, [isFlowInitialized, containerWidth, orientation, maxPerRow, flowKey])

  return (
    <div
      data-testid="flow-canvas"
      data-orientation={orientation}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          handleSelect(null)
        }
      }}
      className={`flex flex-col gap-3 ${className}`}
    >
      <div
        ref={containerRef}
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
          fitViewOptions={CANVAS_FIT_VIEW_OPTIONS}
          minZoom={FLOW_MIN_ZOOM}
          maxZoom={FLOW_FIT_VIEW_OPTIONS.maxZoom}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={true}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          panOnScroll={false}
          preventScrolling={false}
          onInit={(instance) => {
            flowInstanceRef.current = instance
            setIsFlowInitialized(true)
          }}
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
