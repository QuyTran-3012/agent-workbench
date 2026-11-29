"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { X } from "lucide-react"
import {
  BaseEdge,
  getSmoothStepPath,
  Handle,
  Position,
  ReactFlow,
  useReactFlow,
  type EdgeProps,
  type Node,
  type NodeProps,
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
  VERTICAL_LANE_GAP,
  VERTICAL_NODE_HEIGHT,
  VERTICAL_ROW_GAP,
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
import {
  ElapsedTimer,
  formatElapsedSeconds,
  NODE_STATUS_STYLE,
  RunningProgressBar,
  StatusIndicator,
} from "./status-indicator"
import { fetchStageAttempts } from "./stage-attempts"
import {
  formatLatestAttemptLine,
  sortAttemptsNewestFirst,
  type StageHistoryLabels,
} from "./stage-history"

export {
  buildFlowLayout,
  DEFAULT_EXECUTION_STAGES,
  DEFAULT_PLANNING_STAGES,
  FLOW_VERTICAL_BREAKPOINT,
  formatElapsedSeconds,
  LANE_GAP,
  MAX_PER_ROW,
  NODE_HEIGHT,
  resolveEdgeStatus,
  resolveFlowLayoutMode,
  ROW_GAP,
  STAGE_LANE,
  VERTICAL_LANE_GAP,
  VERTICAL_NODE_HEIGHT,
  VERTICAL_ROW_GAP,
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
    startedAt,
    usage,
    isSelected = false,
    onSelect,
    isDimmed = false,
    caption,
  } = data

  const statusStyle = NODE_STATUS_STYLE[status]
  const isRunning = status === "running"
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
      className={`ai-stage-node relative flex min-w-[150px] max-w-[168px] cursor-pointer flex-col gap-0.5 rounded-md px-2.5 py-2 shadow-xs transition-shadow focus-visible:outline-2 focus-visible:outline-ring ${isRunning ? "pb-3" : ""} ${statusStyle.card} ${selectedClass} ${dimmedClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="!z-10 !size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        className="!z-10 !size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
      />
      <span className={`relative z-[1] truncate text-[13px] font-semibold leading-tight ${statusStyle.title}`.trim()}>
        {stageLabel}
      </span>
      <div className="relative z-[1] flex items-center justify-between gap-1.5">
        <StatusIndicator status={status} label={statusLabel} />
        {isRunning && startedAt && (
          <ElapsedTimer
            startedAt={startedAt}
            isRunning
            testId={`elapsed-${stage}`}
            className="text-[11px] font-medium text-primary"
          />
        )}
      </div>
      {caption && (
        <span
          data-testid={`caption-${stage}`}
          className="relative z-[1] truncate text-[11px] font-medium text-muted-foreground"
        >
          {caption}
        </span>
      )}
      {(cli || role) && (
        <span className="relative z-[1] truncate text-[11px] text-muted-foreground">
          {[role, cli].filter(Boolean).join(" / ")}
        </span>
      )}
      {usage && (
        <span data-testid={`usage-${stage}`} className="relative z-[1] truncate text-[11px] text-muted-foreground">
          {`${usage.inputTokens.toLocaleString("en-US")} in / ${usage.outputTokens.toLocaleString("en-US")} out`}
          {usage.costUsd !== null && ` · $${usage.costUsd.toFixed(4)}`}
        </span>
      )}
      {isRunning && <RunningProgressBar testId={`progress-${stage}`} />}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="!z-10 !size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className="!z-10 !size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground opacity-80 transition-transform hover:scale-125"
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
  const toStatus = data?.toStatus as NodeStatus | undefined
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
      } else if (toStatus === "running" || status === "transferring") {
        edgeVisual = "running"
      } else if (fromStatus === "completed") {
        edgeVisual = "completed"
      }
    } else if (status === "failed") {
      edgeVisual = "failed"
    } else if (toStatus === "running" || status === "transferring") {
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
      data-status={edgeVisual}
      data-selected={isSelected ? "true" : "false"}
      className="react-flow__edge-custom ai-stage-edge cursor-pointer"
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
        className={isAnimated ? "animated motion-reduce:animate-none" : undefined}
        style={{
          stroke: isSelected ? "#3b82f6" : strokeColor,
          strokeWidth: isSelected ? 3 : 2,
          ...(isAnimated ? { strokeDasharray: "2 10", strokeLinecap: "round" as const } : {}),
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
    stageAttempts?: StageHistoryLabels
  }
}

export interface FlowDetailsPanelProps {
  id?: string
  selection: FlowSelection
  nodes: Record<string, StageNode>
  edges?: Record<string, EdgeStatus>
  edgeArtifacts?: Record<string, string[]>
  labels: FlowCanvasLabels
  contextId?: string
  contextKind?: "task" | "request"
  latestAttempt?: AgentRunAttempt | null
  className?: string
  onClose: () => void
}

export type FlowDetailsBarProps = FlowDetailsPanelProps

function formatShortLocalTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
}

function LatestAttemptBadge({
  attempt,
  labels,
}: {
  attempt: AgentRunAttempt
  labels?: StageHistoryLabels
}) {
  const line = formatLatestAttemptLine(attempt, 1, labels)
  return (
    <span
      data-testid="panel-latest-attempt"
      title={line}
      className="inline-flex max-w-full items-center truncate rounded border bg-background/80 px-2 py-0.5 text-xs font-medium text-foreground tabular-nums"
    >
      {line}
    </span>
  )
}

function LatestAttemptFetcher({
  contextId,
  contextKind,
  stage,
  labels,
}: {
  contextId: string
  contextKind: "task" | "request"
  stage: string
  labels?: StageHistoryLabels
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
  return <LatestAttemptBadge attempt={fetched.attempt} labels={labels} />
}

/**
 * Docked details panel rendered inside the stage flow frame when a node or edge is selected.
 */
export function FlowDetailsPanel({
  id,
  selection,
  nodes,
  edges = {},
  edgeArtifacts = {},
  labels,
  contextId,
  contextKind,
  latestAttempt,
  className = "",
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
      id={id}
      role="region"
      aria-label={title}
      data-testid="flow-details-panel"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          onClose()
        }
      }}
      className={`flex w-full min-w-0 flex-col gap-3 overflow-y-auto bg-muted/40 p-3 text-xs ${className}`.trim()}
    >
      <div className="flex min-w-0 items-start justify-between gap-2 border-b border-border/60 pb-2.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span
              data-testid="panel-heading"
              className="truncate text-sm font-semibold text-foreground"
            >
              {isNode ? (labels.stages[stage!] ?? stage) : `${fromLabel} → ${toLabel}`}
            </span>
            {isNode ? (
              <span
                data-testid="panel-node-status"
                className="inline-flex shrink-0 items-center rounded-full border bg-background px-2 py-0.5"
              >
                <span className="sr-only">{`${panelLabels.status ?? "Status"}: `}</span>
                <StatusIndicator status={status!} label={statusLabel} />
              </span>
            ) : (
              <span
                data-testid="panel-edge-status"
                className="inline-flex shrink-0 items-center rounded-full border bg-background px-2 py-0.5"
              >
                <span className="sr-only">{`${panelLabels.status ?? "Status"}: `}</span>
                <StatusIndicator status={edgeStatus!} label={edgeStatusLabel} />
              </span>
            )}
          </div>
          {isNode && status === "running" && node?.startedAt && (
            <div>
              <ElapsedTimer
                startedAt={node.startedAt}
                isRunning
                testId="panel-node-elapsed"
                className="inline-flex rounded border bg-background px-1.5 py-0.5 text-xs font-medium text-primary"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          data-testid="panel-close-btn"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {isNode ? (
        <div className="flex min-w-0 flex-col gap-2.5">
          <dl className="flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <dt className="shrink-0 text-muted-foreground">{panelLabels.status ?? "Status"}</dt>
              <dd className="min-w-0 truncate font-medium text-foreground">{statusLabel}</dd>
            </div>

            {node?.cli && (
              <div className="flex min-w-0 items-baseline justify-between gap-2">
                <dt className="shrink-0 text-muted-foreground">{panelLabels.cli ?? "CLI"}</dt>
                <dd data-testid="panel-node-cli" className="min-w-0 truncate font-mono font-medium text-foreground">
                  {node.cli}
                </dd>
              </div>
            )}

            {node?.role && (
              <div className="flex min-w-0 items-baseline justify-between gap-2">
                <dt className="shrink-0 text-muted-foreground">{panelLabels.role ?? "Role"}</dt>
                <dd data-testid="panel-node-role" className="min-w-0 truncate font-medium text-foreground">
                  {node.role}
                </dd>
              </div>
            )}

            {node?.startedAt && (
              <div className="flex min-w-0 items-baseline justify-between gap-2">
                <dt className="shrink-0 text-muted-foreground">{panelLabels.startedAt ?? "Started at"}</dt>
                <dd className="min-w-0 truncate">
                  <time
                    dateTime={node.startedAt}
                    title={node.startedAt}
                    suppressHydrationWarning
                    data-testid="panel-node-started-at"
                    className="font-mono text-foreground tabular-nums"
                  >
                    {formatShortLocalTime(node.startedAt)}
                  </time>
                </dd>
              </div>
            )}

            {node?.usage && (
              <div className="flex min-w-0 items-baseline justify-between gap-2">
                <dt className="shrink-0 text-muted-foreground">{panelLabels.usage ?? "Usage"}</dt>
                <dd data-testid="panel-node-usage" className="min-w-0 text-right text-muted-foreground tabular-nums">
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

          {latestAttempt && (
            <LatestAttemptBadge attempt={latestAttempt} labels={panelLabels.stageAttempts} />
          )}
          {latestAttempt === undefined && contextId && stage && (
            <LatestAttemptFetcher
              contextId={contextId}
              contextKind={contextKind ?? "task"}
              stage={stage}
              labels={panelLabels.stageAttempts}
            />
          )}
        </div>
      ) : (
        <dl className="flex min-w-0 flex-col gap-2.5">
          <div className="flex min-w-0 items-baseline justify-between gap-2">
            <dt className="shrink-0 text-muted-foreground">{panelLabels.from ?? "From"}</dt>
            <dd className="min-w-0 truncate font-medium text-foreground">{fromLabel}</dd>
          </div>

          <div className="flex min-w-0 items-baseline justify-between gap-2">
            <dt className="shrink-0 text-muted-foreground">{panelLabels.to ?? "To"}</dt>
            <dd className="min-w-0 truncate font-medium text-foreground">{toLabel}</dd>
          </div>

          <div className="flex min-w-0 items-baseline justify-between gap-2">
            <dt className="shrink-0 text-muted-foreground">{panelLabels.status ?? "Status"}</dt>
            <dd className="min-w-0 truncate font-medium text-foreground">{edgeStatusLabel}</dd>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <dt className="text-muted-foreground">{panelLabels.artifacts ?? "Artifacts"}</dt>
            <dd className="min-w-0">
              {artifacts.length > 0 ? (
                <ul
                  data-testid="panel-edge-artifacts"
                  className="flex min-w-0 flex-col gap-1 font-mono text-xs"
                >
                  {artifacts.map((art) => (
                    <li
                      key={art}
                      title={art}
                      className="max-w-full truncate rounded border bg-background/80 px-1.5 py-0.5 text-foreground"
                    >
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

export const FlowDetailsBar = FlowDetailsPanel

export const FLOW_FIT_VIEW_OPTIONS = { maxZoom: 1 } as const
const CANVAS_FIT_VIEW_OPTIONS = { ...FLOW_FIT_VIEW_OPTIONS, padding: 0.05 } as const
export const FLOW_MIN_ZOOM = 0.6
export const FLOW_PANEL_SIDE_BREAKPOINT = 900

export type FlowPanelLayout = "side" | "stacked"

/**
 * Picks side-by-side details panel docking at >= 900px and stacked below 900px.
 */
export function resolveFlowPanelLayout(containerWidth?: number | null): FlowPanelLayout {
  if (containerWidth === undefined || containerWidth === null || containerWidth <= 0) {
    return "side"
  }
  return containerWidth >= FLOW_PANEL_SIDE_BREAKPOINT ? "side" : "stacked"
}

function FlowResizeFitter({
  wrapperRef,
  isInitialized,
  layoutSignature,
}: {
  wrapperRef: RefObject<HTMLDivElement | null>
  isInitialized: boolean
  layoutSignature: string
}) {
  const { fitView } = useReactFlow()

  // Re-fit when node layout or container orientation changes after initialization.
  useEffect(() => {
    if (!isInitialized) return
    const rafId = requestAnimationFrame(() => {
      void fitView(CANVAS_FIT_VIEW_OPTIONS)
    })
    return () => cancelAnimationFrame(rafId)
  }, [fitView, isInitialized, layoutSignature])

  // Re-fit whenever the diagram wrapper resizes (panel open/close, window resize, side<->stacked).
  useEffect(() => {
    const el = wrapperRef.current
    if (!el || typeof ResizeObserver === "undefined") return

    let rafId: number | null = null
    let prevWidth = Math.round(el.getBoundingClientRect().width)
    let prevHeight = Math.round(el.getBoundingClientRect().height)

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const nextWidth = Math.round(entry.contentRect.width)
      const nextHeight = Math.round(entry.contentRect.height)
      if (nextWidth === prevWidth && nextHeight === prevHeight) return
      prevWidth = nextWidth
      prevHeight = nextHeight
      if (nextWidth <= 0 || nextHeight <= 0) return

      if (rafId !== null) {
        cancelAnimationFrame(rafId)
      }
      rafId = requestAnimationFrame(() => {
        rafId = null
        void fitView(CANVAS_FIT_VIEW_OPTIONS)
      })
    })

    observer.observe(el)

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
      }
      observer.disconnect()
    }
  }, [fitView, wrapperRef])

  return null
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
  latestAttempt?: AgentRunAttempt | null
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
  latestAttempt,
  showBrowserQa = true,
}: FlowCanvasProps) {
  const [internalSelected, setInternalSelected] = useState<FlowSelection | null>(
    initialSelected ?? null
  )
  const [isFlowInitialized, setIsFlowInitialized] = useState(false)
  const [containerSize, setContainerSize] = useState<{ width: number; height: number } | null>(null)
  const [frameWidth, setFrameWidth] = useState<number | null>(null)
  const containerWidth = containerSize?.width ?? null
  const containerHeight = containerSize?.height ?? null
  const frameRef = useRef<HTMLDivElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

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
    const frameEl = frameRef.current
    if (!el && !frameEl) return

    const updateSize = (rawWidth: number, rawHeight: number) => {
      const width = Math.round(rawWidth)
      const height = Math.round(rawHeight)
      if (width > 0 || height > 0) {
        setContainerSize((prev) => {
          const nextWidth = width > 0 ? width : (prev?.width ?? 0)
          const nextHeight = height > 0 ? height : (prev?.height ?? 0)
          if (prev && prev.width === nextWidth && prev.height === nextHeight) {
            return prev
          }
          return { width: nextWidth, height: nextHeight }
        })
      }
    }

    const updateFrameWidth = (rawWidth: number) => {
      const width = Math.round(rawWidth)
      if (width > 0) {
        setFrameWidth((prev) => (prev === width ? prev : width))
      }
    }

    const rafId = requestAnimationFrame(() => {
      if (el) {
        const rect = el.getBoundingClientRect()
        updateSize(rect.width, rect.height)
      }
      if (frameEl) {
        updateFrameWidth(frameEl.getBoundingClientRect().width)
      }
    })

    if (typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(rafId)
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === el) {
          updateSize(entry.contentRect.width, entry.contentRect.height)
        } else if (entry.target === frameEl) {
          updateFrameWidth(entry.contentRect.width)
        }
      }
    })
    if (el) observer.observe(el)
    if (frameEl) observer.observe(frameEl)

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
    return buildFlowLayout({
      lanes,
      nodes,
      edges,
      labels,
      defaultPlanningStages,
      currentSelection,
      onSelect: handleSelect,
      contextKind,
      containerWidth,
      showBrowserQa,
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

  const panelLayout = resolveFlowPanelLayout(frameWidth)
  const layoutSignature = `${flowKey}|${orientation}|${maxPerRow}|${canvasHeight}|${panelLayout}|${Boolean(detailsInline && currentSelection)}`
  const minCanvasHeight =
    containerHeight !== null && containerHeight > 0 && canvasHeight * FLOW_MIN_ZOOM > containerHeight
      ? orientation === "vertical"
        ? canvasHeight
        : Math.ceil(canvasHeight * FLOW_MIN_ZOOM)
      : undefined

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
      className={`flex h-full min-h-0 flex-col gap-3 ${className}`.trim()}
    >
      <div
        ref={frameRef}
        data-testid="flow-frame"
        data-panel-layout={panelLayout}
        className="@container/flow flex h-full min-h-[420px] w-full min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card/40"
      >
        <div
          data-testid="flow-layout"
          className="flex h-full min-h-[420px] w-full min-w-0 flex-1 flex-col @min-[900px]/flow:flex-row"
        >
          <div
            ref={containerRef}
            data-testid="flow-diagram-wrapper"
            className="relative flex min-h-[420px] w-full min-w-0 flex-1 flex-col self-stretch overflow-y-auto p-2"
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

            <div
              className="relative h-full min-h-[404px] w-full flex-1"
              style={minCanvasHeight ? { minHeight: minCanvasHeight } : undefined}
            >
              <div className="absolute inset-0 h-full w-full">
                <ReactFlow
                  key={flowKey}
                  nodes={flowNodes}
                  edges={flowEdges}
                  nodeTypes={nodeTypes}
                  edgeTypes={edgeTypes}
                  className="h-full w-full"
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
                  onInit={() => {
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
                >
                  <FlowResizeFitter
                    wrapperRef={containerRef}
                    isInitialized={isFlowInitialized}
                    layoutSignature={layoutSignature}
                  />
                </ReactFlow>
              </div>
            </div>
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
              latestAttempt={latestAttempt}
              onClose={() => handleSelect(null)}
              className="min-h-0 border-t border-border @min-[900px]/flow:h-full @min-[900px]/flow:w-[300px] @min-[900px]/flow:shrink-0 @min-[900px]/flow:self-stretch @min-[900px]/flow:border-t-0 @min-[900px]/flow:border-l"
            />
          )}
        </div>
      </div>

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
