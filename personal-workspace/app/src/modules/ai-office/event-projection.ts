import type { EventRecord, TaskState } from "./types"

export interface NodeUsage {
  inputTokens: number
  outputTokens: number
  costUsd: number | null
}

function usageOf(v: unknown): NodeUsage | undefined {
  const u = v as Partial<NodeUsage> | null | undefined
  return u && typeof u.inputTokens === "number" && typeof u.outputTokens === "number"
    ? { inputTokens: u.inputTokens, outputTokens: u.outputTokens, costUsd: typeof u.costUsd === "number" ? u.costUsd : null }
    : undefined
}

export const MISSION_STAGES = [
  "requirements", "planning", "architecture", "ux-research", "wireframe", "design-system",
  "design-validation", "implementation", "verification", "security", "git", "final-review", "deployment",
] as const

export type NodeStatus = "idle" | "running" | "completed" | "failed" | "blocked"
export type EdgeStatus = "idle" | "transferring" | "completed" | "failed"

export interface MissionState {
  lastEventId: string | null
  nodes: Record<string, { status: NodeStatus; cli?: string; role?: string; startedAt?: string; usage?: NodeUsage }>
  edges: Record<string, EdgeStatus>
  tasks: Record<string, { key: string; title: string; state: TaskState }>
  log: EventRecord[]
}

const LOG_MAX = 500

export function initialMissionState(): MissionState {
  return { lastEventId: null, nodes: {}, edges: {}, tasks: {}, log: [] }
}

function safeIso(v: unknown): string | undefined {
  const d = new Date(v as string)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined)

export function projectEvents(state: MissionState, events: EventRecord[]): MissionState {
  let last = state.lastEventId === null ? null : BigInt(state.lastEventId)
  const nodes = { ...state.nodes }
  const edges = { ...state.edges }
  const tasks = { ...state.tasks }
  const added: EventRecord[] = []

  for (const e of events) {
    const id = BigInt(e.id)
    if (last !== null && id <= last) continue
    last = id
    added.push(e)
    const p = e.payload ?? {}
    const stage = str(p.stage)
    switch (e.type) {
      case "run.started":
        if (stage)
          nodes[stage] = { status: "running", cli: str(p.cli), role: str(p.role), startedAt: safeIso(e.createdAt) }
        break
      case "run.completed":
        if (stage) nodes[stage] = { ...nodes[stage], status: "completed", usage: usageOf(p.usage) }
        break
      case "run.failed":
        if (stage) nodes[stage] = { ...nodes[stage], status: "failed" }
        break
      case "task.blocked":
        if (stage) nodes[stage] = { ...nodes[stage], status: "blocked" }
        break
      case "handoff.created":
      case "handoff.accepted":
      case "handoff.rejected": {
        const from = str(p.fromStage)
        const to = str(p.toStage)
        if (from && to)
          edges[`${from}->${to}`] =
            e.type === "handoff.created" ? "transferring" : e.type === "handoff.accepted" ? "completed" : "failed"
        break
      }
    }
    if (e.taskId) {
      const next =
        e.type === "task.state_changed" ? (str(p.to) as TaskState | undefined)
        : e.type === "task.blocked" ? "BLOCKED"
        : undefined
      if (e.type === "task.created" || next) {
        const prev = tasks[e.taskId]
        tasks[e.taskId] = {
          key: str(p.key) ?? prev?.key ?? e.taskId,
          title: str(p.title) ?? prev?.title ?? "",
          state: next ?? (str(p.state) as TaskState | undefined) ?? prev?.state ?? "DRAFT",
        }
      }
    }
  }

  if (!added.length) return state
  return {
    lastEventId: last === null ? null : last.toString(),
    nodes,
    edges,
    tasks,
    log: [...state.log, ...added].slice(-LOG_MAX),
  }
}
