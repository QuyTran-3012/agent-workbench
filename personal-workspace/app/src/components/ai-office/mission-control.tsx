"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"

import { createMissionStore, useMissionStore } from "@/modules/ai-office/client-store"
import type { AgentRunAttempt } from "@/modules/ai-office/agent-run-files"
import { shortId } from "@/modules/ai-office/display-name"
import {
  MISSION_STAGES,
  eventContext,
  selectEdgeArtifacts,
  selectEdges,
  selectLanes,
  selectNodes,
  type EdgeStatus,
  type MissionState,
  type NodeStatus,
} from "@/modules/ai-office/event-projection"
import {
  computeBlockedBy,
  pickDefaultPlanId,
  type PlanProgressGroup,
} from "@/modules/ai-office/plan-progress"
import { EVENT_TYPES, type EventRecord } from "@/modules/ai-office/types"
import { ActivityTabs } from "./activity-tabs"
import { AgentNode } from "./agent-node"
import {
  DEFAULT_EXECUTION_STAGES,
  DEFAULT_PLANNING_STAGES,
  FlowCanvas,
  FlowDetailsPanel,
  STAGE_LANE,
  type FlowCanvasLabels,
  type FlowSelection,
} from "./flow-canvas"
import { type InputRequestDialogLabels } from "./input-request-dialog"
import { PlanTree } from "./plan-tree"
import { StageHistory } from "./stage-history"
import { SummaryMetrics } from "./summary-metrics"
import { OverviewActions, type OverviewActionsLabels } from "./overview-actions"

export interface MissionLabels {
  stages: Record<string, string>
  status: Record<NodeStatus, string>
  edge: Record<EdgeStatus, string>
  metrics: { runs: string; running: string; needsYou?: string; failed: string; tokensCost: string; events?: string }
  input?: InputRequestDialogLabels & { open?: string }
  board: string
  taskStates: Record<string, string>
  terminal: string
  timeline: string
  empty: string
  contextSelect: string
  contextPlanning: string
  contextTasks: string
  plan?: string
  planSelect?: string
  taskSelect?: string
  allPlans?: string
  allPlanTasks?: string
  onDemandCaption?: string
  lanes?: {
    planning: string
    execution: string
    browserQa?: string
    release?: string
    caption?: string
  }
  panel?: FlowCanvasLabels["panel"]
  overviewActions?: OverviewActionsLabels
}

export interface ContextRunStats {
  runs: number
  inputTokens: number
  outputTokens: number
  costUsd: number | null
  hasUsage?: boolean
}

export interface MissionControlProps {
  initialState: MissionState
  projectId: string
  labels: MissionLabels
  /** Set false to skip opening the EventSource (server render tests). */
  live?: boolean
  initialContext?: string
  contextGroups?: PlanProgressGroup[]
  contextStats?: Record<string, ContextRunStats>
  usesIntegrationBranch?: boolean
  initialFlowSelection?: FlowSelection | null
}

function determineLatestContext(state: MissionState): string {
  if (state.latestContext) return state.latestContext
  if (state.log && state.log.length > 0) {
    for (let i = state.log.length - 1; i >= 0; i--) {
      const c = eventContext(state.log[i])
      if (c) return c
    }
  }
  return "project"
}

function getLegacyContextGroups(state: MissionState, planLabel: string, allPlansLabel: string): PlanProgressGroup[] {
  const planSet = new Set<string>()
  const taskEntries = Object.entries(state.tasks ?? {}).sort(([a], [b]) => a.localeCompare(b))
  const taskIds = new Set(taskEntries.map(([id]) => id))

  for (const k of Object.keys(state.nodes ?? {})) {
    const idx = k.indexOf(":")
    if (idx > 0) {
      const ctx = k.slice(0, idx)
      if (!taskIds.has(ctx)) planSet.add(ctx)
    }
  }
  if (state.latestContext && !taskIds.has(state.latestContext)) {
    planSet.add(state.latestContext)
  }

  const groups: PlanProgressGroup[] = Array.from(planSet)
    .filter((id) => id !== "project")
    .sort((a, b) => a.localeCompare(b))
    .map((id) => ({
      id,
      title: `${planLabel} · ${shortId(id)}`,
      tasks: [],
    }))

  if (taskEntries.length > 0) {
    groups.push({
      id: "project",
      title: allPlansLabel,
      tasks: taskEntries.map(([id, task]) => ({
        id,
        key: task.key ?? shortId(id),
        title: task.title ?? id,
        state: task.state,
      })),
    })
  }

  return groups
}

export function resolveInitialPlanAndTask(
  initialContext: string | undefined,
  contextGroups: MissionControlProps["contextGroups"],
  rawState: MissionState,
  opts?: { usesIntegrationBranch?: boolean }
): { planId: string; taskId: string } {
  if (contextGroups) {
    if (initialContext === "project") {
      return { planId: "project", taskId: "" }
    }
    if (initialContext) {
      const matchingGroup = contextGroups.find((g) => g.id === initialContext)
      if (matchingGroup) {
        return { planId: matchingGroup.id, taskId: "" }
      }
      const parentGroup = contextGroups.find((g) => g.tasks.some((t) => t.id === initialContext))
      if (parentGroup) {
        return { planId: parentGroup.id, taskId: initialContext }
      }
      return { planId: "project", taskId: "" }
    }
    return {
      planId: pickDefaultPlanId(contextGroups, opts),
      taskId: "",
    }
  }

  const target = initialContext ?? determineLatestContext(rawState)
  if (!target || target === "project") {
    return { planId: "project", taskId: "" }
  }
  if (rawState.tasks && target in rawState.tasks) {
    return { planId: "project", taskId: target }
  }
  return { planId: target, taskId: "" }
}

export function buildPlanSelectionUrl(
  pathname: string,
  search: string,
  projectId: string,
  planId: string
): string {
  const params = new URLSearchParams(search)
  params.set("project", projectId)
  if (planId === "project") {
    params.delete("request")
  } else {
    params.set("request", planId)
  }
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

export function MissionControl({ initialState, projectId, labels, live = true, initialContext, contextGroups, contextStats, usesIntegrationBranch = false, initialFlowSelection = null }: MissionControlProps) {
  const store = useMemo(() => createMissionStore(initialState), [initialState])
  const initialSelection = useMemo(
    () => resolveInitialPlanAndTask(initialContext, contextGroups, initialState, { usesIntegrationBranch }),
    [initialContext, contextGroups, initialState, usesIntegrationBranch]
  )
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialSelection.planId)
  const [selectedTaskId, setSelectedTaskId] = useState<string>(initialSelection.taskId)
  const [flowSelection, setFlowSelection] = useState<FlowSelection | null>(initialFlowSelection)
  const [latestAttemptInfo, setLatestAttemptInfo] = useState<{
    key: string
    attempt: AgentRunAttempt | null
  } | null>(null)
  const [mobileTreeOpen, setMobileTreeOpen] = useState<boolean>(true)

  const rawState = useMissionStore(store, (s) => s)
  const tasks = rawState.tasks
  const log = rawState.log
  const allNodes = rawState.nodes

  const planLabel = labels.plan ?? "Plan"
  const allPlansLabel = labels.allPlans ?? "Tất cả plan"
  const liveContextGroups = useMemo(() => {
    if (!contextGroups) return undefined
    return contextGroups.map((group) => {
      const groupTasks = group.tasks.map((task) => ({
        ...task,
        state: tasks?.[task.id]?.state ?? task.state,
      }))
      const stateByKey = new Map(groupTasks.map((t) => [t.key, t.state]))
      return {
        ...group,
        tasks: groupTasks.map((task) => ({
          ...task,
          ...(task.dependsOn
            ? {
                dependsOn: task.dependsOn.map((dep) => ({
                  ...dep,
                  state: stateByKey.get(dep.key) ?? dep.state,
                })),
              }
            : {}),
        })),
      }
    })
  }, [contextGroups, tasks])

  const legacyContextGroups = useMemo(
    () => (liveContextGroups ? null : getLegacyContextGroups(rawState, planLabel, allPlansLabel)),
    [liveContextGroups, rawState, planLabel, allPlansLabel]
  )

  const treePlans = useMemo(
    () => liveContextGroups ?? legacyContextGroups ?? [],
    [liveContextGroups, legacyContextGroups]
  )

  const currentPlanId = useMemo(() => {
    if (selectedPlanId === "project") return "project"
    return treePlans.some((group) => group.id === selectedPlanId) ? selectedPlanId : "project"
  }, [selectedPlanId, treePlans])

  const activePlanGroup = useMemo(() => {
    if (!liveContextGroups || currentPlanId === "project") return undefined
    return liveContextGroups.find((group) => group.id === currentPlanId)
  }, [liveContextGroups, currentPlanId])

  const currentTaskId = useMemo(() => {
    if (!selectedTaskId) return ""
    if (liveContextGroups) {
      return activePlanGroup?.tasks.some((t) => t.id === selectedTaskId) ? selectedTaskId : ""
    }
    return tasks && selectedTaskId in tasks ? selectedTaskId : ""
  }, [selectedTaskId, liveContextGroups, activePlanGroup, tasks])

  const currentContext = currentTaskId || currentPlanId

  const syncPlanUrl = (nextPlanId: string) => {
    if (typeof window !== "undefined") {
      const nextUrl = buildPlanSelectionUrl(
        window.location.pathname,
        window.location.search,
        projectId,
        nextPlanId
      )
      window.history.replaceState(null, "", nextUrl)
    }
  }

  const handlePlanChange = (nextPlanId: string) => {
    setSelectedPlanId(nextPlanId)
    setSelectedTaskId("")
    setFlowSelection(null)
    syncPlanUrl(nextPlanId)
  }

  const handleTaskSelect = (nextPlanId: string, nextTaskId: string) => {
    setSelectedPlanId(nextPlanId)
    setSelectedTaskId(nextTaskId)
    setFlowSelection(null)
    if (nextPlanId !== currentPlanId) {
      syncPlanUrl(nextPlanId)
    }
  }

  const contextFilter = useMemo(() => ({ taskId: currentContext, requestId: currentContext }), [currentContext])
  const nodes = useMemo(() => selectNodes(rawState, contextFilter), [rawState, contextFilter])
  const lanes = useMemo(() => selectLanes(rawState, contextFilter), [rawState, contextFilter])
  const isProjectContext = currentContext === "project"
  const isRequestContext = Boolean(
    !isProjectContext && liveContextGroups?.some((group) => group.id === currentContext)
  )
  const isTaskContext = !isProjectContext && !isRequestContext

  const diagramLanes = useMemo(() => {
    if (currentTaskId) {
      return {
        execution:
          lanes.execution && lanes.execution.length > 0
            ? lanes.execution
            : DEFAULT_EXECUTION_STAGES,
      }
    }
    if (isRequestContext) {
      return {
        planning:
          lanes.planning && lanes.planning.length > 0
            ? lanes.planning
            : DEFAULT_PLANNING_STAGES,
      }
    }
    return lanes
  }, [currentTaskId, isRequestContext, lanes])

  const hasLanes = Boolean(
    (diagramLanes.execution && diagramLanes.execution.length > 0) ||
    (diagramLanes.planning && diagramLanes.planning.length > 0)
  )

  const mobileGroups = useMemo(() => {
    if (!hasLanes) return []

    const planningStages = diagramLanes.planning ?? []
    const isTaskLane = Boolean(diagramLanes.execution)
    const rawExec = diagramLanes.execution ?? []
    const executionStages = isTaskLane
      ? rawExec.filter((s) => (STAGE_LANE[s] ?? "execution") === "execution")
      : []
    const browserQaStages = isTaskLane ? ["browser-qa"] : []
    const releaseStages = isTaskLane ? ["push", "deployment"] : []

    const groups: Array<{
      laneId: "planning" | "execution" | "browser-qa" | "release"
      title: string
      stages: string[]
    }> = [
      {
        laneId: "planning",
        title: labels.lanes?.planning ?? "Planning",
        stages: planningStages,
      },
      {
        laneId: "execution",
        title: labels.lanes?.execution ?? "Execution",
        stages: executionStages,
      },
      {
        laneId: "browser-qa",
        title: labels.lanes?.browserQa ?? "Browser QA",
        stages: browserQaStages,
      },
      {
        laneId: "release",
        title: labels.lanes?.release ?? "Release",
        stages: releaseStages,
      },
    ]

    return groups.filter((g) => g.stages.length > 0)
  }, [hasLanes, diagramLanes, labels.lanes])

  useEffect(() => {
    if (!live) return
    const qs = new URLSearchParams({ project: projectId })
    if (initialState.lastEventId) qs.set("lastEventId", initialState.lastEventId)
    // On reconnect the browser resends Last-Event-ID itself, which the route prefers.
    const es = new EventSource(`/api/ai-office/events?${qs}`)
    const onMsg = (m: MessageEvent) => {
      try {
        store.enqueue(JSON.parse(m.data) as EventRecord)
      } catch {
        // ignore malformed frame
      }
    }
    for (const t of EVENT_TYPES) es.addEventListener(t, onMsg as EventListener)
    return () => es.close()
  }, [live, projectId, initialState.lastEventId, store])

  const stageLabel = (s: string) => labels.stages[s] ?? s
  const statusOf = (s: string): NodeStatus => nodes[s]?.status ?? "idle"

  const selectedPlanGroup = useMemo(() => {
    if (!liveContextGroups || currentContext === "project") return undefined
    return liveContextGroups.find(
      (group) => group.id === currentContext || group.tasks.some((t) => t.id === currentContext)
    )
  }, [liveContextGroups, currentContext])

  const planContextIds = useMemo(() => {
    if (!selectedPlanGroup) return null
    const ids = new Set<string>([selectedPlanGroup.id])
    for (const t of selectedPlanGroup.tasks) ids.add(t.id)
    return ids
  }, [selectedPlanGroup])

  const planTaskIds = useMemo(() => {
    if (!selectedPlanGroup) return null
    return new Set<string>(selectedPlanGroup.tasks.map((t) => t.id))
  }, [selectedPlanGroup])

  const scopedContextIds = useMemo(() => {
    if (isProjectContext) return null
    if (isRequestContext && planContextIds) return planContextIds
    if (isTaskContext) return new Set<string>([currentContext])
    return null
  }, [isProjectContext, isRequestContext, isTaskContext, planContextIds, currentContext])

  const scopedNodes = useMemo(() => {
    const entries = Object.entries(allNodes ?? {})
    if (!scopedContextIds) return entries.map(([, n]) => n)
    return entries
      .filter(([k]) => {
        const idx = k.indexOf(":")
        const ctx = idx > 0 ? k.slice(0, idx) : ""
        return scopedContextIds.has(ctx)
      })
      .map(([, n]) => n)
  }, [allNodes, scopedContextIds])

  const scopedTasks = useMemo(() => {
    if (!planTaskIds) return tasks
    const res: MissionState["tasks"] = {}
    for (const [id, t] of Object.entries(tasks ?? {})) {
      if (planTaskIds.has(id)) {
        res[id] = t
      }
    }
    return res
  }, [tasks, planTaskIds])

  // Tile 1: running nodes in selected context (task, plan, or project)
  const runningCount = useMemo(
    () => scopedNodes.filter((n) => n.status === "running").length,
    [scopedNodes]
  )

  // Tile 2: tasks in NEEDS_INPUT in selected plan (or all contexts)
  const needsInputTasksCount = useMemo(
    () => Object.values(scopedTasks ?? {}).filter((t) => t.state === "NEEDS_INPUT").length,
    [scopedTasks]
  )

  // Tile 3: tasks in state failed/blocked in selected plan (excludes NEEDS_INPUT)
  const failedTasksCount = useMemo(
    () => Object.values(scopedTasks ?? {}).filter((t) => t.state === "FAILED" || t.state === "BLOCKED").length,
    [scopedTasks]
  )

  // Tile 4: APPROVED tasks ready to run in selected plan (or all plans)
  const readyTasksCount = useMemo(() => {
    if (liveContextGroups) {
      const targetTasks = selectedPlanGroup
        ? selectedPlanGroup.tasks
        : liveContextGroups.flatMap((g) => g.tasks)
      return targetTasks.filter((t) => t.state === "APPROVED").length
    }
    return Object.values(scopedTasks ?? {}).filter((t) => t.state === "APPROVED").length
  }, [liveContextGroups, selectedPlanGroup, scopedTasks])

  // Tile 5: sum of usage (tokens and costUsd if present) in selected context (task, plan, or project)
  const tokensCostValue = useMemo(() => {
    let hasUsage = false
    let totalTokens = 0
    let totalCost: number | null = null
    if (contextStats) {
      const statsList = scopedContextIds
        ? Array.from(scopedContextIds).map((id) => contextStats[id]).filter((s): s is ContextRunStats => Boolean(s))
        : Object.values(contextStats)
      for (const stat of statsList) {
        const statHasUsage = stat.hasUsage ?? (stat.inputTokens > 0 || stat.outputTokens > 0 || stat.costUsd !== null)
        if (statHasUsage) {
          hasUsage = true
          totalTokens += stat.inputTokens + stat.outputTokens
          if (typeof stat.costUsd === "number") {
            totalCost = (totalCost ?? 0) + stat.costUsd
          }
        }
      }
    } else {
      for (const node of scopedNodes) {
        if (node.status === "completed" && node.usage) {
          hasUsage = true
          totalTokens += (node.usage.inputTokens || 0) + (node.usage.outputTokens || 0)
          if (typeof node.usage.costUsd === "number") {
            totalCost = (totalCost ?? 0) + node.usage.costUsd
          }
        }
      }
    }
    if (!hasUsage) return "- "
    const tokensStr = totalTokens.toLocaleString("en-US")
    if (totalCost !== null) {
      const costStr = totalCost < 0.01 && totalCost > 0 ? `$${totalCost.toFixed(4)}` : `$${totalCost.toFixed(2)}`
      return `${tokensStr} / ${costStr}`
    }
    return tokensStr
  }, [contextStats, scopedContextIds, scopedNodes])

  const canvasContextKind: "task" | "request" | undefined = isProjectContext
    ? undefined
    : isRequestContext
      ? "request"
      : "task"
  const canvasContextId = isProjectContext ? undefined : currentContext

  const selectedTaskItem = useMemo(
    () => (isTaskContext ? selectedPlanGroup?.tasks.find((t) => t.id === currentContext) : undefined),
    [isTaskContext, selectedPlanGroup, currentContext]
  )
  const selectedTaskBlockedBy = useMemo(() => {
    if (!selectedTaskItem || selectedTaskItem.state === "COMPLETED" || selectedTaskItem.state === "CANCELLED") {
      return undefined
    }
    const deps = computeBlockedBy(selectedTaskItem.dependsOn, usesIntegrationBranch)
    return deps.length > 0 ? deps : undefined
  }, [selectedTaskItem, usesIntegrationBranch])
  const hideStageDiagram = Boolean(liveContextGroups && isProjectContext)

  const activityEdges = useMemo(() => {
    if (!scopedContextIds) return {}
    return selectEdges(rawState, scopedContextIds)
  }, [rawState, scopedContextIds])

  const flowEdges = useMemo(() => {
    if (isProjectContext) return {}
    if (isRequestContext) return selectEdges(rawState, [currentContext])
    return activityEdges
  }, [isProjectContext, isRequestContext, rawState, currentContext, activityEdges])

  const flowEdgeArtifacts = useMemo(() => {
    if (isProjectContext) return {}
    if (isRequestContext) return selectEdgeArtifacts(rawState, [currentContext])
    if (!scopedContextIds) return {}
    return selectEdgeArtifacts(rawState, scopedContextIds)
  }, [isProjectContext, isRequestContext, rawState, currentContext, scopedContextIds])

  const activityNodes = useMemo(() => {
    if (!scopedContextIds) return {}
    if (isTaskContext) return nodes
    const merged: MissionState["nodes"] = {}
    for (const [k, n] of Object.entries(allNodes ?? {})) {
      const idx = k.indexOf(":")
      if (idx <= 0) continue
      const ctx = k.slice(0, idx)
      if (!scopedContextIds.has(ctx)) continue
      const stage = k.slice(idx + 1)
      const prev = merged[stage]
      if (!prev || (n.startedAt && (!prev.startedAt || n.startedAt > prev.startedAt))) {
        merged[stage] = n
      }
    }
    return merged
  }, [scopedContextIds, isTaskContext, nodes, allNodes])

  const activityLog = useMemo(() => {
    if (!scopedContextIds) return []
    return log.filter((e) => scopedContextIds.has(e.contextId ?? eventContext(e)))
  }, [log, scopedContextIds])

  const showTreeColumn = treePlans.length > 0 || !isProjectContext
  const showDetailsColumn = !hideStageDiagram && Boolean(flowSelection)
  const selectedNodeHistoryKey =
    !hideStageDiagram && flowSelection?.type === "node" && canvasContextId
      ? `${canvasContextId}:${flowSelection.stage}`
      : null

  // Three columns need 300 + 420 + 340 + 32px gaps = 1092px (~1380px viewport with sidebar).
  const workspaceGridClass = showTreeColumn
    ? showDetailsColumn
      ? "grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)] @min-[1092px]/workspace:grid-cols-[300px_minmax(420px,1fr)_340px]"
      : "grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]"
    : showDetailsColumn
      ? "grid min-w-0 grid-cols-1 items-start gap-4 @min-[776px]/workspace:grid-cols-[minmax(420px,1fr)_340px]"
      : "grid min-w-0 grid-cols-1 items-start gap-4"

  const rightPaneGridClass = showDetailsColumn
    ? showTreeColumn
      ? "grid min-w-0 grid-cols-1 items-start gap-4 @min-[1092px]/workspace:contents"
      : "grid min-w-0 grid-cols-1 items-start gap-4 @min-[776px]/workspace:contents"
    : "grid min-w-0 grid-cols-1 items-start gap-4"

  return (
    <div className="@container/workspace flex min-w-0 w-full flex-col gap-4" data-testid="mission-control">
      <div className="flex flex-col gap-1.5">
        <SummaryMetrics
          items={[
            { label: labels.metrics.running, value: runningCount, testId: "metric-running" },
            {
              label: labels.metrics.needsYou ?? "Cần bạn",
              value: needsInputTasksCount,
              testId: "metric-needs-you",
            },
            {
              label: labels.metrics.failed,
              value: failedTasksCount,
              testId: "metric-failed",
            },
            { label: "Chờ chạy", value: readyTasksCount, testId: "metric-ready" },
          ]}
        />
        <p
          data-testid="metric-tokens-cost"
          className="text-xs text-muted-foreground tabular-nums whitespace-nowrap overflow-hidden text-ellipsis"
        >
          {`${labels.metrics.tokensCost}: ${tokensCostValue}`}
        </p>
      </div>

      <div
        data-testid="mission-workspace"
        className={workspaceGridClass}
      >
        {showTreeColumn && (
          <aside
            data-testid="mission-col-tree"
            className="flex w-full min-w-0 flex-col gap-2 rounded-lg border bg-card/50 p-2.5"
          >
            <button
              type="button"
              data-testid="mobile-tree-toggle"
              aria-expanded={mobileTreeOpen}
              onClick={() => setMobileTreeOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
            >
              <span>{labels.planSelect ?? "Plan"}</span>
              {mobileTreeOpen ? (
                <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>

            <div className={`${mobileTreeOpen ? "flex" : "hidden"} min-w-0 flex-col gap-2 lg:flex`}>
              <OverviewActions
                key={currentContext}
                context={currentContext}
                kind={
                  isRequestContext
                    ? "request"
                    : selectedTaskItem || (tasks && currentContext in tasks)
                      ? "task"
                      : "project"
                }
                taskState={selectedTaskItem?.state ?? tasks?.[currentContext]?.state}
                planId={liveContextGroups?.find((group) => group.id === currentContext)?.planId}
                taskStates={
                  selectedPlanGroup && isRequestContext
                    ? selectedPlanGroup.tasks.map((t) => t.state)
                    : undefined
                }
                blockedBy={selectedTaskBlockedBy}
                labels={labels.overviewActions}
              />

              {treePlans.length > 0 && (
                <div className="min-w-0 max-h-[60vh] overflow-y-auto lg:max-h-[calc(100vh-14rem)]">
                  <PlanTree
                    plans={treePlans}
                    selectedPlanId={currentPlanId}
                    selectedTaskId={currentTaskId}
                    onSelectPlan={handlePlanChange}
                    onSelectTask={handleTaskSelect}
                    usesIntegrationBranch={usesIntegrationBranch}
                  />
                </div>
              )}
            </div>
          </aside>
        )}

        <div className={rightPaneGridClass}>
          <div
            data-testid="mission-col-diagram"
            className="flex min-w-0 flex-col gap-3"
          >
            {currentTaskId && (
              <div className="flex items-center">
                <button
                  type="button"
                  data-testid="plan-stages-link"
                  onClick={() => {
                    setSelectedTaskId("")
                    setFlowSelection(null)
                  }}
                  className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  Giai đoạn plan: đã xong
                </button>
              </div>
            )}

            {hideStageDiagram ? (
              <p
                data-testid="select-plan-hint"
                className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground"
              >
                Chọn một plan để xem sơ đồ
              </p>
            ) : (
              <>
                {/* Desktop view: ReactFlow canvas (md and up) */}
                <div className="hidden md:block">
                  <FlowCanvas
                    nodes={nodes}
                    edges={flowEdges}
                    edgeArtifacts={flowEdgeArtifacts}
                    labels={labels}
                    lanes={hasLanes ? diagramLanes : undefined}
                    contextId={canvasContextId}
                    contextKind={canvasContextKind}
                    selected={flowSelection}
                    onSelect={setFlowSelection}
                    detailsInline={false}
                  />
                </div>

                {/* Mobile view: stage cards list (below md) */}
                {hasLanes ? (
                  <div className="flex flex-col gap-4 md:hidden" data-testid="mobile-stage-groups">
                    {mobileGroups.map((group) => (
                      <div key={group.laneId} className="flex flex-col gap-2">
                        <h3
                          data-testid={`mobile-lane-title-${group.laneId}`}
                          className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                          {group.title}
                        </h3>
                        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {group.stages.map((s) => {
                            const isBrowserQaDimmed = s === "browser-qa" && statusOf("browser-qa") === "idle"
                            const isReleaseDimmed =
                              (s === "push" || s === "deployment") &&
                              statusOf("push") === "idle" &&
                              statusOf("deployment") === "idle"
                            const isDimmed = isBrowserQaDimmed || isReleaseDimmed
                            return (
                              <div key={s} className={isDimmed ? "opacity-50" : ""}>
                                <AgentNode
                                  stage={s}
                                  stageLabel={stageLabel(s)}
                                  status={statusOf(s)}
                                  statusLabel={labels.status[statusOf(s)] ?? statusOf(s)}
                                  cli={nodes[s]?.cli}
                                  role={nodes[s]?.role}
                                  usage={nodes[s]?.usage}
                                />
                              </div>
                            )
                          })}
                        </ol>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:hidden">
                    {MISSION_STAGES.map((s) => (
                      <AgentNode
                        key={s}
                        stage={s}
                        stageLabel={stageLabel(s)}
                        status={statusOf(s)}
                        statusLabel={labels.status[statusOf(s)] ?? statusOf(s)}
                        cli={nodes[s]?.cli}
                        role={nodes[s]?.role}
                        usage={nodes[s]?.usage}
                      />
                    ))}
                  </ol>
                )}
              </>
            )}
          </div>

          {showDetailsColumn && flowSelection && (
            <aside
              data-testid="mission-col-details"
              className="w-full min-w-0"
            >
              <FlowDetailsPanel
                selection={flowSelection}
                nodes={nodes}
                edges={flowEdges}
                edgeArtifacts={flowEdgeArtifacts}
                labels={labels}
                contextId={canvasContextId}
                contextKind={canvasContextKind}
                latestAttempt={
                  selectedNodeHistoryKey
                    ? latestAttemptInfo?.key === selectedNodeHistoryKey
                      ? latestAttemptInfo.attempt
                      : null
                    : undefined
                }
                onClose={() => setFlowSelection(null)}
              />
            </aside>
          )}
        </div>
      </div>
      {selectedNodeHistoryKey && flowSelection?.type === "node" && canvasContextId && (
        <StageHistory
          key={selectedNodeHistoryKey}
          contextId={canvasContextId}
          contextKind={canvasContextKind ?? "task"}
          stage={flowSelection.stage}
          stageLabel={stageLabel(flowSelection.stage)}
          labels={labels.panel?.stageAttempts}
          onLatestAttempt={(attempt) =>
            setLatestAttemptInfo({ key: selectedNodeHistoryKey, attempt })
          }
        />
      )}
      <ActivityTabs
        hasContext={!isProjectContext}
        edges={activityEdges}
        nodes={activityNodes}
        log={activityLog}
        stageLabel={stageLabel}
        edgeLabels={labels.edge}
        emptyLogLabel={labels.empty}
      />
    </div>
  )
}
