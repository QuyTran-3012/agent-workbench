"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronDown } from "lucide-react"

import { createMissionStore, useMissionStore } from "@/modules/ai-office/client-store"
import { shortId, taskDisplayName } from "@/modules/ai-office/display-name"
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
  STAGE_LANE,
  type FlowCanvasLabels,
} from "./flow-canvas"
import { type InputRequestDialogLabels } from "./input-request-dialog"
import { PlanProgress } from "./plan-progress"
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

function getLegacyContextOptions(state: MissionState, planLabel: string) {
  const planSet = new Set<string>()
  const taskMap = new Map<string, { id: string; label: string }>()

  for (const [id, task] of Object.entries(state.tasks ?? {})) {
    taskMap.set(id, {
      id,
      label: taskDisplayName({ id, key: task.key, title: task.title }),
    })
  }

  for (const k of Object.keys(state.nodes ?? {})) {
    const idx = k.indexOf(":")
    if (idx > 0) {
      const ctx = k.slice(0, idx)
      if (!taskMap.has(ctx)) planSet.add(ctx)
    }
  }
  if (state.latestContext && !taskMap.has(state.latestContext)) {
    planSet.add(state.latestContext)
  }

  const planOptions = Array.from(planSet)
    .filter((id) => id !== "project")
    .sort((a, b) => a.localeCompare(b))
    .map((id) => ({
      id,
      title: `${planLabel} · ${shortId(id)}`,
    }))

  const taskOptions = Array.from(taskMap.values()).sort((a, b) => a.id.localeCompare(b.id))
  return { planOptions, taskOptions }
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

export function MissionControl({ initialState, projectId, labels, live = true, initialContext, contextGroups, contextStats, usesIntegrationBranch = false }: MissionControlProps) {
  const store = useMemo(() => createMissionStore(initialState), [initialState])
  const initialSelection = useMemo(
    () => resolveInitialPlanAndTask(initialContext, contextGroups, initialState, { usesIntegrationBranch }),
    [initialContext, contextGroups, initialState, usesIntegrationBranch]
  )
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialSelection.planId)
  const [selectedTaskId, setSelectedTaskId] = useState<string>(initialSelection.taskId)

  const rawState = useMissionStore(store, (s) => s)
  const tasks = rawState.tasks
  const log = rawState.log
  const allNodes = rawState.nodes

  const planLabel = labels.plan ?? "Plan"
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

  const legacyOptions = useMemo(
    () => (liveContextGroups ? null : getLegacyContextOptions(rawState, planLabel)),
    [liveContextGroups, rawState, planLabel]
  )

  const planOptions = useMemo(
    () => (liveContextGroups ? liveContextGroups.map(({ id, title }) => ({ id, title })) : (legacyOptions?.planOptions ?? [])),
    [liveContextGroups, legacyOptions]
  )

  const currentPlanId = useMemo(() => {
    if (selectedPlanId === "project") return "project"
    return planOptions.some((opt) => opt.id === selectedPlanId) ? selectedPlanId : "project"
  }, [selectedPlanId, planOptions])

  const activePlanGroup = useMemo(() => {
    if (!liveContextGroups || currentPlanId === "project") return undefined
    return liveContextGroups.find((group) => group.id === currentPlanId)
  }, [liveContextGroups, currentPlanId])

  const taskOptions = useMemo(() => {
    if (liveContextGroups) {
      if (!activePlanGroup) return []
      return activePlanGroup.tasks.map((task) => {
        const blockedBy =
          task.state !== "COMPLETED" && task.state !== "CANCELLED"
            ? computeBlockedBy(task.dependsOn, usesIntegrationBranch)
            : []
        const baseLabel = taskDisplayName(task)
        return {
          id: task.id,
          label: blockedBy.length > 0 ? `${baseLabel} (Chờ ${blockedBy.join(", ")})` : baseLabel,
        }
      })
    }
    return legacyOptions?.taskOptions ?? []
  }, [liveContextGroups, activePlanGroup, legacyOptions, usesIntegrationBranch])

  const currentTaskId = useMemo(() => {
    if (!selectedTaskId) return ""
    return taskOptions.some((opt) => opt.id === selectedTaskId) ? selectedTaskId : ""
  }, [selectedTaskId, taskOptions])

  const isTaskSelectDisabled = contextGroups ? currentPlanId === "project" : taskOptions.length === 0
  const currentContext = currentTaskId || currentPlanId

  const handlePlanChange = (nextPlanId: string) => {
    setSelectedPlanId(nextPlanId)
    setSelectedTaskId("")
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

  return (
    <div className="flex flex-col gap-4" data-testid="mission-control">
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

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3" data-testid="context-control-row">
          <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
            <label htmlFor="mission-plan-select" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider shrink-0">
              {labels.planSelect ?? "Plan"}
            </label>
            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[200px] sm:max-w-[280px]">
              <select
                id="mission-plan-select"
                data-testid="plan-selector"
                aria-label={labels.planSelect ?? "Plan"}
                value={currentPlanId}
                onChange={(e) => handlePlanChange(e.target.value)}
                className="w-full min-w-0 truncate appearance-none pr-10 bg-background border rounded px-2.5 py-1.5 sm:py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
              >
                <option value="project">{labels.allPlans ?? "Tất cả plan"}</option>
                {planOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.title}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" aria-hidden="true" />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
            <label htmlFor="mission-task-select" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider shrink-0">
              {labels.taskSelect ?? "Task"}
            </label>
            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[200px] sm:max-w-[280px]">
              <select
                id="mission-task-select"
                data-testid="task-selector"
                aria-label={labels.taskSelect ?? "Task"}
                value={currentTaskId}
                disabled={isTaskSelectDisabled}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="w-full min-w-0 truncate appearance-none pr-10 bg-background border rounded px-2.5 py-1.5 sm:py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:[color-scheme:dark] [color-scheme:light]"
              >
                <option value="">{labels.allPlanTasks ?? "Tất cả task của plan"}</option>
                {taskOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" aria-hidden="true" />
            </div>
          </div>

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
        </div>
      </div>

      {liveContextGroups && liveContextGroups.length > 0 && (
        <PlanProgress
          plans={liveContextGroups}
          selectedPlanId={currentPlanId}
          onSelectPlan={handlePlanChange}
          usesIntegrationBranch={usesIntegrationBranch}
        />
      )}

      {currentTaskId && (
        <div className="flex items-center">
          <button
            type="button"
            data-testid="plan-stages-link"
            onClick={() => setSelectedTaskId("")}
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
