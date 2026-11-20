"use client"

import { useEffect, useMemo } from "react"

import { createMissionStore, useMissionStore } from "@/modules/ai-office/client-store"
import {
  MISSION_STAGES,
  type EdgeStatus,
  type MissionState,
  type NodeStatus,
} from "@/modules/ai-office/event-projection"
import { EVENT_TYPES, type EventRecord } from "@/modules/ai-office/types"
import { AgentNode } from "./agent-node"
import { ExecutionTimeline } from "./execution-timeline"
import { HandoffEdge } from "./handoff-edge"
import { SummaryMetrics } from "./summary-metrics"
import { TaskBoard } from "./task-board"
import { TerminalViewer } from "./terminal-viewer"

export interface MissionLabels {
  stages: Record<string, string>
  status: Record<NodeStatus, string>
  edge: Record<EdgeStatus, string>
  metrics: { stages: string; running: string; failed: string; events: string }
  board: string
  taskStates: Record<string, string>
  terminal: string
  timeline: string
  empty: string
}

export interface MissionControlProps {
  initialState: MissionState
  projectId: string
  labels: MissionLabels
  /** Set false to skip opening the EventSource (server render tests). */
  live?: boolean
}

export function MissionControl({ initialState, projectId, labels, live = true }: MissionControlProps) {
  const store = useMemo(() => createMissionStore(initialState), [initialState])
  const nodes = useMissionStore(store, (s) => s.nodes)
  const edges = useMissionStore(store, (s) => s.edges)
  const tasks = useMissionStore(store, (s) => s.tasks)
  const log = useMissionStore(store, (s) => s.log)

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
  const count = (st: NodeStatus) => MISSION_STAGES.filter((s) => statusOf(s) === st).length
  const edgeKeys = Object.keys(edges)

  return (
    <div className="flex flex-col gap-4" data-testid="mission-control">
      <SummaryMetrics
        items={[
          { label: labels.metrics.stages, value: MISSION_STAGES.length },
          { label: labels.metrics.running, value: count("running") },
          { label: labels.metrics.failed, value: count("failed") },
          { label: labels.metrics.events, value: log.length },
        ]}
      />
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {MISSION_STAGES.map((s) => (
          <AgentNode
            key={s}
            stage={s}
            stageLabel={stageLabel(s)}
            status={statusOf(s)}
            statusLabel={labels.status[statusOf(s)]}
            cli={nodes[s]?.cli}
            role={nodes[s]?.role}
            usage={nodes[s]?.usage}
          />
        ))}
      </ol>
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
      <TaskBoard tasks={tasks} title={labels.board} stateLabels={labels.taskStates} />
      <ExecutionTimeline nodes={nodes} title={labels.timeline} stageLabel={stageLabel} />
      <TerminalViewer log={log} title={labels.terminal} empty={labels.empty} />
    </div>
  )
}
