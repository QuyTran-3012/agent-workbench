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

export interface MissionControlProps {
  initialState: MissionState
  projectId: string
  labels: MissionLabels
  /** Set false to skip opening the EventSource (server render tests). */
  live?: boolean
  initialContext?: string
  contextGroups?: Array<{ id: string; title: string; planId?: string; tasks: Array<{ id: string; key: string; title: string }> }>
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

function getContextOptions(state: MissionState, planLabel: string): Array<{ id: string; label: string }> {
  const set = new Set<string>()
  for (const k of Object.keys(state.nodes ?? {})) {
    const idx = k.indexOf(":")
    if (idx > 0) {
      set.add(k.slice(0, idx))
    }
  }
  for (const taskId of Object.keys(state.tasks ?? {})) {
    set.add(taskId)
  }
  if (state.latestContext) {
    set.add(state.latestContext)
  }
  if (set.size === 0) {
    set.add("project")
  }

  const latest = determineLatestContext(state)
  const list = Array.from(set)
  list.sort((a, b) => {
    if (a === latest) return -1
    if (b === latest) return 1
    return a.localeCompare(b)
  })

  return list.map((id) => {
    const task = state.tasks?.[id] ?? Object.values(state.tasks ?? {}).find((t) => t.key === id)
    if (task) {
      return {
        id,
        label: taskDisplayName({ id, key: task.key, title: task.title }),
      }
    }
    return {
      id,
      label: `${planLabel} · ${shortId(id)}`,
    }
  })
}

export function MissionControl({ initialState, projectId, labels, live = true, initialContext, contextGroups }: MissionControlProps) {
  const store = useMemo(() => createMissionStore(initialState), [initialState])
  const [selectedContext, setSelectedContext] = useState<string | null>(initialContext ?? null)
  const [taskFilter, setTaskFilter] = useState<"all" | "errors" | "needsYou">("all")
  const [openInputTaskId, setOpenInputTaskId] = useState<string | null>(null)

  const rawState = useMissionStore(store, (s) => s)
  const edges = rawState.edges
  const tasks = rawState.tasks
  const log = rawState.log
  const allNodes = rawState.nodes

  const planLabel = labels.plan ?? "Plan"
  const contextOptions = useMemo(() => contextGroups
    ? contextGroups.flatMap(({ id, title, tasks }) => [
        { id, label: title },
        ...tasks.map((task) => ({ id: task.id, label: taskDisplayName(task) })),
      ])
    : getContextOptions(rawState, planLabel), [contextGroups, rawState, planLabel])
  const latestCtx = determineLatestContext(rawState)
  const currentContext = [selectedContext, latestCtx].find((id) =>
    contextOptions.some((option) => option.id === id)
  ) ?? contextOptions[0]?.id ?? "project"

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

  const scopedNodes = useMemo(() => {
    const entries = Object.entries(allNodes ?? {})
    if (!planContextIds) return entries.map(([, n]) => n)
    return entries
      .filter(([k]) => {
        const idx = k.indexOf(":")
        const ctx = idx > 0 ? k.slice(0, idx) : ""
        return planContextIds.has(ctx)
      })
      .map(([, n]) => n)
  }, [allNodes, planContextIds])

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

  // Tile 1: count of run.started events matching current context (or all runs of selected plan / project)
  const runsCount = useMemo(() => {
    if (!log || log.length === 0) return 0
    return log.filter((e) => {
      if (e.type !== "run.started") return false
      if (currentContext === "project") return true
      if (selectedPlanGroup && currentContext === selectedPlanGroup.id && planContextIds) {
        return planContextIds.has(eventContext(e))
      }
      return eventContext(e) === currentContext
    }).length
  }, [log, currentContext, selectedPlanGroup, planContextIds])

  // Tile 2: running nodes in selected plan (or all contexts when no plan is selected)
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

  // Tile 5: sum of usage (tokens and costUsd if present) over completed nodes in selected plan (or project)
  const tokensCostValue = useMemo(() => {
    let hasUsage = false
    let totalTokens = 0
    let totalCost: number | null = null
    for (const node of scopedNodes) {
      if (node.status === "completed" && node.usage) {
        hasUsage = true
        totalTokens += (node.usage.inputTokens || 0) + (node.usage.outputTokens || 0)
        if (typeof node.usage.costUsd === "number") {
          totalCost = (totalCost ?? 0) + node.usage.costUsd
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
  }, [scopedNodes])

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

  const isProjectContext = currentContext === "project"
  const isRequestContext = Boolean(
    !isProjectContext && contextGroups?.some((group) => group.id === currentContext)
  )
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

      {contextOptions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="mission-context-select" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {labels.contextSelect}
            </label>
            <div className="relative min-w-[220px]">
              <select
                id="mission-context-select"
                data-testid="context-selector"
                aria-label={labels.contextSelect}
                value={currentContext}
                onChange={(e) => setSelectedContext(e.target.value)}
                className="w-full appearance-none pr-10 bg-background border rounded px-2.5 py-1 text-xs focus:ring-1 focus:ring-primary focus:outline-none dark:[color-scheme:dark] [color-scheme:light]"
              >
                {contextGroups && (
                  <>
                    <optgroup label={labels.contextPlanning}>
                      {contextGroups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.title}
                        </option>
                      ))}
                    </optgroup>
                    {(selectedPlanGroup ? [selectedPlanGroup] : contextGroups)
                      .filter((group) => group.tasks.length > 0)
                      .map((group) => (
                        <optgroup
                          key={group.id}
                          label={`${labels.contextTasks} · ${group.title}`}
                        >
                          {group.tasks.map((task) => (
                            <option key={task.id} value={task.id}>
                              {taskDisplayName(task)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                  </>
                )}
                {!contextGroups && contextOptions.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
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
              labels={labels.overviewActions}
            />
          </div>
        </div>

      )}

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
