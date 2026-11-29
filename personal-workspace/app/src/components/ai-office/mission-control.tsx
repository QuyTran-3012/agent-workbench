"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronDown } from "lucide-react"

import { createMissionStore, useMissionStore } from "@/modules/ai-office/client-store"
import { shortId, taskDisplayName } from "@/modules/ai-office/display-name"
import {
  MISSION_STAGES,
  eventContext,
  selectLanes,
  selectNodes,
  type EdgeStatus,
  type MissionState,
  type NodeStatus,
} from "@/modules/ai-office/event-projection"
import { EVENT_TYPES, type EventRecord } from "@/modules/ai-office/types"
import { AgentNode } from "./agent-node"
import { ExecutionTimeline } from "./execution-timeline"
import { FlowCanvas, STAGE_LANE, type FlowCanvasLabels } from "./flow-canvas"
import { HandoffEdge } from "./handoff-edge"
import { InputRequestDialog, type InputRequestDialogLabels } from "./input-request-dialog"
import { SummaryMetrics } from "./summary-metrics"
import { TaskBoard } from "./task-board"
import { TerminalViewer } from "./terminal-viewer"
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
  contextGroups?: Array<{ id: string; title: string; planId?: string; tasks: Array<{ id: string; key: string; title: string; state: string }> }>
  contextStats?: Record<string, ContextRunStats>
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
  rawState: MissionState
): { planId: string; taskId: string } {
  if (contextGroups) {
    if (!initialContext || initialContext === "project") {
      return { planId: "project", taskId: "" }
    }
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

export function MissionControl({ initialState, projectId, labels, live = true, initialContext, contextGroups, contextStats }: MissionControlProps) {
  const store = useMemo(() => createMissionStore(initialState), [initialState])
  const initialSelection = useMemo(
    () => resolveInitialPlanAndTask(initialContext, contextGroups, initialState),
    [initialContext, contextGroups, initialState]
  )
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialSelection.planId)
  const [selectedTaskId, setSelectedTaskId] = useState<string>(initialSelection.taskId)
  const [taskFilter, setTaskFilter] = useState<"all" | "errors" | "needsYou">("all")
  const [openInputTaskId, setOpenInputTaskId] = useState<string | null>(null)

  const rawState = useMissionStore(store, (s) => s)
  const edges = rawState.edges
  const tasks = rawState.tasks
  const log = rawState.log
  const allNodes = rawState.nodes

  const planLabel = labels.plan ?? "Plan"
  const legacyOptions = useMemo(
    () => (contextGroups ? null : getLegacyContextOptions(rawState, planLabel)),
    [contextGroups, rawState, planLabel]
  )

  const planOptions = useMemo(
    () => (contextGroups ? contextGroups.map(({ id, title }) => ({ id, title })) : (legacyOptions?.planOptions ?? [])),
    [contextGroups, legacyOptions]
  )

  const currentPlanId = useMemo(() => {
    if (selectedPlanId === "project") return "project"
    return planOptions.some((opt) => opt.id === selectedPlanId) ? selectedPlanId : "project"
  }, [selectedPlanId, planOptions])

  const activePlanGroup = useMemo(() => {
    if (!contextGroups || currentPlanId === "project") return undefined
    return contextGroups.find((group) => group.id === currentPlanId)
  }, [contextGroups, currentPlanId])

  const taskOptions = useMemo(() => {
    if (contextGroups) {
      if (!activePlanGroup) return []
      return activePlanGroup.tasks.map((task) => ({
        id: task.id,
        label: taskDisplayName(task),
      }))
    }
    return legacyOptions?.taskOptions ?? []
  }, [contextGroups, activePlanGroup, legacyOptions])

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
  const hasLanes = Boolean(
    (lanes.execution && lanes.execution.length > 0) ||
    (lanes.planning && lanes.planning.length > 0)
  )

  const mobileGroups = useMemo(() => {
    if (!hasLanes) return []

    const planningStages = lanes.planning ?? []
    const isTaskContext = Boolean(lanes.execution)
    const rawExec = lanes.execution ?? []
    const executionStages = isTaskContext
      ? rawExec.filter((s) => (STAGE_LANE[s] ?? "execution") === "execution")
      : []
    const browserQaStages = isTaskContext ? ["browser-qa"] : []
    const releaseStages = isTaskContext ? ["push", "deployment"] : []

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
  }, [hasLanes, lanes, labels.lanes])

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
  const edgeKeys = Object.keys(edges)

  const selectedPlanGroup = useMemo(() => {
    if (!contextGroups || currentContext === "project") return undefined
    return contextGroups.find(
      (group) => group.id === currentContext || group.tasks.some((t) => t.id === currentContext)
    )
  }, [contextGroups, currentContext])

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

  const isProjectContext = currentContext === "project"
  const isRequestContext = Boolean(
    !isProjectContext && contextGroups?.some((group) => group.id === currentContext)
  )
  const isTaskContext = !isProjectContext && !isRequestContext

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

  // Tile 1: count of runs matching current context (task-scoped -> plan-scoped -> project-scoped)
  const runsCount = useMemo(() => {
    if (contextStats) {
      let total = 0
      if (scopedContextIds) {
        for (const id of scopedContextIds) {
          total += contextStats[id]?.runs ?? 0
        }
      } else {
        for (const stat of Object.values(contextStats)) {
          total += stat.runs
        }
      }
      if (log && log.length > 0 && initialState.lastEventId !== null) {
        const baseline = BigInt(initialState.lastEventId)
        for (const e of log) {
          if (e.type !== "run.started") continue
          if (BigInt(e.id) <= baseline) continue
          if (!scopedContextIds || scopedContextIds.has(eventContext(e))) {
            total += 1
          }
        }
      }
      return total
    }
    if (!log || log.length === 0) return 0
    return log.filter((e) => {
      if (e.type !== "run.started") return false
      if (!scopedContextIds) return true
      return scopedContextIds.has(eventContext(e))
    }).length
  }, [contextStats, scopedContextIds, log, initialState.lastEventId])

  // Tile 2: running nodes in selected context (task, plan, or project)
  const runningCount = useMemo(
    () => scopedNodes.filter((n) => n.status === "running").length,
    [scopedNodes]
  )

  // Tile 3: tasks in NEEDS_INPUT in selected plan (or all contexts)
  const needsInputTasksCount = useMemo(
    () => Object.values(scopedTasks ?? {}).filter((t) => t.state === "NEEDS_INPUT").length,
    [scopedTasks]
  )

  // Tile 4: tasks in state failed/blocked in selected plan (excludes NEEDS_INPUT)
  const failedTasksCount = useMemo(
    () => Object.values(scopedTasks ?? {}).filter((t) => t.state === "FAILED" || t.state === "BLOCKED").length,
    [scopedTasks]
  )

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

  // Filter tasks for task board if needs-you or error tile clicked
  const displayedTasks = useMemo(() => {
    if (taskFilter === "all") return scopedTasks
    const res: MissionState["tasks"] = {}
    for (const [id, t] of Object.entries(scopedTasks ?? {})) {
      if (taskFilter === "needsYou" && t.state === "NEEDS_INPUT") {
        res[id] = t
      } else if (taskFilter === "errors" && (t.state === "FAILED" || t.state === "BLOCKED")) {
        res[id] = t
      }
    }
    return res
  }, [scopedTasks, taskFilter])

  const canvasContextKind: "task" | "request" | undefined = isProjectContext
    ? undefined
    : isRequestContext
      ? "request"
      : "task"
  const canvasContextId = isProjectContext ? undefined : currentContext

  return (
    <div className="flex flex-col gap-4" data-testid="mission-control">
      <SummaryMetrics
        items={[
          { label: labels.metrics.runs, value: runsCount, testId: "metric-runs" },
          { label: labels.metrics.running, value: runningCount, testId: "metric-running" },
          {
            label: labels.metrics.needsYou ?? "Cần bạn",
            value: needsInputTasksCount,
            onClick: () => setTaskFilter((p) => (p === "needsYou" ? "all" : "needsYou")),
            active: taskFilter === "needsYou",
            testId: "metric-needs-you",
          },
          {
            label: labels.metrics.failed,
            value: failedTasksCount,
            onClick: () => setTaskFilter((p) => (p === "errors" ? "all" : "errors")),
            active: taskFilter === "errors",
            testId: "metric-failed",
          },
          { label: labels.metrics.tokensCost, value: tokensCostValue, testId: "metric-tokens-cost" },
        ]}
      />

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
              contextGroups?.some((group) => group.id === currentContext)
                ? "request"
                : tasks && currentContext in tasks
                  ? "task"
                  : "project"
            }
            taskState={tasks?.[currentContext]?.state}
            planId={contextGroups?.find((group) => group.id === currentContext)?.planId}
            taskStates={
              selectedPlanGroup && isRequestContext
                ? selectedPlanGroup.tasks.map((t) => tasks?.[t.id]?.state ?? t.state)
                : undefined
            }
            labels={labels.overviewActions}
          />
        </div>
      </div>

      {/* Desktop view: ReactFlow canvas (md and up) */}
      <div className="hidden md:block">
        <FlowCanvas
          nodes={nodes}
          edges={edges}
          edgeArtifacts={rawState.edgeArtifacts}
          labels={labels}
          lanes={hasLanes ? lanes : undefined}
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
      {edgeKeys.length > 0 && (
        <ul className="flex flex-col gap-1">
          {edgeKeys.map((k) => {
            const [from, to] = k.split("->")
            return (
              <HandoffEdge key={k} from={stageLabel(from)} to={stageLabel(to)} status={edges[k]} label={labels.edge[edges[k]]} />
            )
          })}
        </ul>
      )}
      <TaskBoard
        tasks={displayedTasks}
        title={labels.board}
        stateLabels={labels.taskStates}
        onOpenInput={(taskId) => setOpenInputTaskId(taskId)}
        inputOpenLabel={labels.input?.open}
      />
      <ExecutionTimeline nodes={nodes} title={labels.timeline} stageLabel={stageLabel} />
      <TerminalViewer log={log} title={labels.terminal} empty={labels.empty} />
      <InputRequestDialog
        taskId={openInputTaskId ?? ""}
        open={openInputTaskId !== null}
        onOpenChange={(open) => {
          if (!open) setOpenInputTaskId(null)
        }}
        inputKind={openInputTaskId ? tasks?.[openInputTaskId]?.inputKind : undefined}
        itemLabels={openInputTaskId ? tasks?.[openInputTaskId]?.itemLabels : undefined}
        labels={labels.input}
      />
    </div>
  )
}
