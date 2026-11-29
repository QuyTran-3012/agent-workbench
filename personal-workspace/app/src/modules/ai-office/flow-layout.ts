import type { Edge, Node } from "@xyflow/react"

import type {
  EdgeStatus,
  NodeStatus,
  NodeUsage,
  StageNode,
} from "@/modules/ai-office/event-projection"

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
export const VERTICAL_NODE_HEIGHT = 80
export const VERTICAL_LANE_GAP = 56
export const VERTICAL_ROW_GAP = 120
export const MAX_PER_ROW = 5
export const FLOW_VERTICAL_BREAKPOINT = 720

export type FlowOrientation = "horizontal" | "vertical"

export interface FlowLayoutMode {
  orientation: FlowOrientation
  maxPerRow: number
}

/**
 * Picks vertical stacking below 720px and wraps wide horizontal rows
 * so fitView stays between 0.85 and 1.0 without clipping nodes.
 */
export function resolveFlowLayoutMode(containerWidth?: number | null): FlowLayoutMode {
  if (containerWidth === undefined || containerWidth === null || containerWidth <= 0) {
    return { orientation: "horizontal", maxPerRow: MAX_PER_ROW }
  }
  if (containerWidth < FLOW_VERTICAL_BREAKPOINT) {
    return { orientation: "vertical", maxPerRow: 1 }
  }
  if (containerWidth < 820) {
    return { orientation: "horizontal", maxPerRow: 3 }
  }
  if (containerWidth < 1000) {
    return { orientation: "horizontal", maxPerRow: 4 }
  }
  return { orientation: "horizontal", maxPerRow: MAX_PER_ROW }
}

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

export interface FlowLayoutLabels {
  stages: Record<string, string>
  status: Record<NodeStatus, string>
  lanes?: {
    planning?: string
    execution?: string
    browserQa?: string
    release?: string
    caption?: string
  }
  onDemandCaption?: string
}

export type FlowSelection =
  | { type: "node"; stage: string }
  | { type: "edge"; edgeId: string; from: string; to: string }

export interface BuildFlowLayoutOptions {
  lanes?: {
    planning?: string[]
    execution?: string[]
  }
  nodes: Record<string, StageNode>
  edges?: Record<string, EdgeStatus>
  labels: FlowLayoutLabels
  defaultPlanningStages: string[]
  currentSelection?: FlowSelection | null
  onSelect?: (selection: FlowSelection | null) => void
  contextKind?: "task" | "request"
  containerWidth?: number | null
  showBrowserQa?: boolean
}

export interface BuildFlowLayoutResult {
  flowNodes: Node[]
  flowEdges: Edge[]
  canvasHeight: number
  orientation: FlowOrientation
  maxPerRow: number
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
  containerWidth,
  showBrowserQa = true,
}: BuildFlowLayoutOptions): BuildFlowLayoutResult {
  const { orientation, maxPerRow } = resolveFlowLayoutMode(containerWidth)
  const isVertical = orientation === "vertical"
  const nodeHeight = isVertical ? VERTICAL_NODE_HEIGHT : NODE_HEIGHT
  const laneGap = isVertical ? VERTICAL_LANE_GAP : LANE_GAP
  const rowGap = isVertical ? VERTICAL_ROW_GAP : ROW_GAP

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

  const browserQaStages = isTaskContext && showBrowserQa ? ["browser-qa"] : []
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
  const rowOf = (idx: number) => Math.floor(idx / maxPerRow)
  const colOf = (idx: number) => idx % maxPerRow

  let prevLaneLastStage: string | null = null
  let prevLaneLastX = X_START
  let currentY = Y_START

  drawnLanes.forEach((lane, laneIdx) => {
    let startX = X_START
    if (!isVertical && isLanesProvided && laneIdx > 0) {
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
      const nodeY = currentY + row * rowGap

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
    currentY += (laneRowCount - 1) * rowGap + nodeHeight + laneGap
  })

  let canvasHeight: number
  if (drawnLanes.length === 0) {
    canvasHeight = 200
  } else if (isVertical) {
    const firstTitleY = Y_START - 30
    const lastNodeBottom = currentY - laneGap
    const contentSpan = lastNodeBottom - firstTitleY
    // Keep vertical bounds within 90% of canvas height so fitView stays at zoom 1 with padding 0.05.
    canvasHeight = Math.max(200, Math.ceil((contentSpan + 20) / 0.9))
  } else if (drawnLanes.length === 1) {
    canvasHeight = currentY - laneGap + 40
  } else {
    canvasHeight = Math.max(390, currentY + 40)
  }

  return {
    flowNodes: listNodes,
    flowEdges: listEdges,
    canvasHeight,
    orientation,
    maxPerRow,
  }
}
