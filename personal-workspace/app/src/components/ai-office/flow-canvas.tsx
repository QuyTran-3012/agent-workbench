"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { X } from "lucide-react"
import {
  BaseEdge,
  getSmoothStepPath,
  Handle,
  Panel,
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
import { StatusIndicator } from "./status-indicator"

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
  "git",
  "final-review",
  "deployment",
]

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
  } = data

  const ring = isSelected
    ? "border-primary ring-2 ring-primary shadow-sm"
    : status === "running"
      ? "border-primary ring-2 ring-primary animate-pulse motion-reduce:animate-none"
      : status === "failed"
        ? "border-destructive"
        : "border-border"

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
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          handleClick()
        }
      }}
      className={`flex min-w-[190px] max-w-[210px] cursor-pointer flex-col gap-1 rounded-lg border bg-card p-3 text-card-foreground shadow-xs transition-shadow focus-visible:outline-2 focus-visible:outline-ring ${ring}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="!size-2 !bg-muted-foreground opacity-60"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        className="!size-2 !bg-muted-foreground opacity-60"
      />
      <span className="truncate text-sm font-semibold">{stageLabel}</span>
      <StatusIndicator status={status} label={statusLabel} />
      {(cli || role) && (
        <span className="truncate text-xs text-muted-foreground">
          {[role, cli].filter(Boolean).join(" / ")}
        </span>
      )}
      {usage && (
        <span data-testid={`usage-${stage}`} className="truncate text-xs text-muted-foreground">
          {`${usage.inputTokens.toLocaleString("en-US")} in / ${usage.outputTokens.toLocaleString("en-US")} out`}
          {usage.costUsd !== null && ` · $${usage.costUsd.toFixed(4)}`}
        </span>
      )}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="!size-2 !bg-muted-foreground opacity-60"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className="!size-2 !bg-muted-foreground opacity-60"
      />
    </div>
  )
}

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
  const isAnimated = status === "transferring"
  const isSelected = Boolean(data?.isSelected)
  const from = (data?.from as string) ?? ""
  const to = (data?.to as string) ?? ""
  const onSelect = data?.onSelect as
    | ((edgeId: string, from: string, to: string) => void)
    | undefined

  let strokeColor = "#94a3b8" // grey otherwise
  if (status === "completed") {
    strokeColor = "#10b981" // green when completed
  } else if (status === "failed") {
    strokeColor = "#ef4444" // red when failed
  } else if (status === "transferring") {
    strokeColor = "#3b82f6" // animated transferring
  }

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
        className={isAnimated ? "animated" : undefined}
        style={{
          stroke: isSelected ? "#3b82f6" : strokeColor,
          strokeWidth: isSelected ? 3 : 2,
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
    planning: string
    execution: string
  }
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
  onClose: () => void
}

export function FlowDetailsPanel({
  selection,
  nodes,
  edges = {},
  edgeArtifacts = {},
  labels,
  onClose,
}: FlowDetailsPanelProps) {
  const isNode = selection.type === "node"
  const stage = isNode ? selection.stage : undefined
  const node = stage ? nodes[stage] : undefined
  const status = isNode ? (node?.status ?? "idle") : undefined
  const statusLabel = status ? (labels.status[status] ?? status) : ""

  const edgeStatus = !isNode ? (edges[selection.edgeId] ?? "idle") : undefined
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
      className="absolute right-3 top-3 z-30 flex max-h-[360px] w-72 flex-col gap-2 overflow-y-auto rounded-lg border bg-background/95 p-3.5 shadow-md backdrop-blur-xs sm:w-80"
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
}: FlowCanvasProps) {
  const [internalSelected, setInternalSelected] = useState<FlowSelection | null>(
    initialSelected ?? null
  )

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

  const planningStages = lanes?.planning ?? defaultPlanningStages
  const executionStages = lanes?.execution ?? DEFAULT_EXECUTION_STAGES

  const planningTitle = labels.lanes?.planning ?? "Planning"
  const executionTitle = labels.lanes?.execution ?? "Execution"

  // Precomputed fixed positions layout
  const { flowNodes, flowEdges } = useMemo(() => {
    const stageLabel = (s: string) => labels.stages[s] ?? s
    const statusOf = (s: string): NodeStatus => nodes[s]?.status ?? "idle"

    const listNodes: Node<FlowStageNodeData>[] = []
    const listEdges: Edge[] = []

    const X_START = 40
    const X_GAP = 240
    const Y_LANE_1 = 60
    const Y_LANE_2 = 230

    // Planning Lane
    planningStages.forEach((stage, idx) => {
      const isSelected =
        currentSelection?.type === "node" && currentSelection.stage === stage

      listNodes.push({
        id: stage,
        type: "stageNode",
        position: { x: X_START + idx * X_GAP, y: Y_LANE_1 },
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
          onSelect: (stg: string) => handleSelect({ type: "node", stage: stg }),
        },
      })

      if (idx < planningStages.length - 1) {
        const nextStage = planningStages[idx + 1]
        const edgeKey = `${stage}->${nextStage}`
        const edgeStatus = edges[edgeKey] ?? "idle"
        const isEdgeSelected =
          currentSelection?.type === "edge" && currentSelection.edgeId === edgeKey

        listEdges.push({
          id: edgeKey,
          source: stage,
          target: nextStage,
          sourceHandle: "right",
          targetHandle: "left",
          type: "handoff-edge",
          animated: edgeStatus === "transferring",
          data: {
            status: edgeStatus,
            from: stage,
            to: nextStage,
            isSelected: isEdgeSelected,
            onSelect: (edgeId: string, from: string, to: string) =>
              handleSelect({ type: "edge", edgeId, from, to }),
          },
        })
      }
    })

    // Edge from last planning stage to first execution stage
    if (planningStages.length > 0 && executionStages.length > 0) {
      const lastPlanning = planningStages[planningStages.length - 1]
      const firstExecution = executionStages[0]
      const edgeKey = `${lastPlanning}->${firstExecution}`
      const edgeStatus = edges[edgeKey] ?? "idle"
      const isEdgeSelected =
        currentSelection?.type === "edge" && currentSelection.edgeId === edgeKey

      listEdges.push({
        id: edgeKey,
        source: lastPlanning,
        target: firstExecution,
        sourceHandle: "bottom",
        targetHandle: "top",
        type: "handoff-edge",
        animated: edgeStatus === "transferring",
        data: {
          status: edgeStatus,
          from: lastPlanning,
          to: firstExecution,
          isSelected: isEdgeSelected,
          onSelect: (edgeId: string, from: string, to: string) =>
            handleSelect({ type: "edge", edgeId, from, to }),
        },
      })
    }

    // Execution Lane
    executionStages.forEach((stage, idx) => {
      const isSelected =
        currentSelection?.type === "node" && currentSelection.stage === stage

      listNodes.push({
        id: stage,
        type: "stageNode",
        position: { x: X_START + idx * X_GAP, y: Y_LANE_2 },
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
          onSelect: (stg: string) => handleSelect({ type: "node", stage: stg }),
        },
      })

      if (idx < executionStages.length - 1) {
        const nextStage = executionStages[idx + 1]
        const edgeKey = `${stage}->${nextStage}`
        const edgeStatus = edges[edgeKey] ?? "idle"
        const isEdgeSelected =
          currentSelection?.type === "edge" && currentSelection.edgeId === edgeKey

        listEdges.push({
          id: edgeKey,
          source: stage,
          target: nextStage,
          sourceHandle: "right",
          targetHandle: "left",
          type: "handoff-edge",
          animated: edgeStatus === "transferring",
          data: {
            status: edgeStatus,
            from: stage,
            to: nextStage,
            isSelected: isEdgeSelected,
            onSelect: (edgeId: string, from: string, to: string) =>
              handleSelect({ type: "edge", edgeId, from, to }),
          },
        })
      }
    })

    return { flowNodes: listNodes, flowEdges: listEdges }
  }, [
    planningStages,
    executionStages,
    nodes,
    edges,
    labels,
    currentSelection,
    handleSelect,
  ])

  return (
    <div
      data-testid="flow-canvas"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          handleSelect(null)
        }
      }}
      className={`relative h-[390px] w-full rounded-xl border bg-card/40 ${className}`}
    >
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={true}
        onNodeClick={(_evt, node) =>
          handleSelect({ type: "node", stage: node.id })
        }
        onEdgeClick={(_evt, edge) =>
          handleSelect({
            type: "edge",
            edgeId: edge.id,
            from: edge.source,
            to: edge.target,
          })
        }
        panOnDrag
        zoomOnScroll
        proOptions={{ hideAttribution: true }}
      >
        <Panel
          position="top-left"
          className="pointer-events-none !m-3 flex flex-col gap-[140px] text-xs font-semibold uppercase tracking-wider text-muted-foreground"
        >
          <div
            data-testid="lane-title-planning"
            className="rounded border border-border/60 bg-background/90 px-2 py-0.5 shadow-xs backdrop-blur-xs"
          >
            {planningTitle}
          </div>
          <div
            data-testid="lane-title-execution"
            className="rounded border border-border/60 bg-background/90 px-2 py-0.5 shadow-xs backdrop-blur-xs"
          >
            {executionTitle}
          </div>
        </Panel>
      </ReactFlow>

      {currentSelection && (
        <FlowDetailsPanel
          selection={currentSelection}
          nodes={nodes}
          edges={edges}
          edgeArtifacts={edgeArtifacts}
          labels={labels}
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
