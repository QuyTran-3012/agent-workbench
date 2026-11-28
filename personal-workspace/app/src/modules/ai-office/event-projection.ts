import { RELEASE_STATES, type EventRecord, type TaskState } from "./types"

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
  "requirements", "architecture", "planning", "ui-design", "ux-research", "wireframe", "design-system",
  "design-validation", "implementation", "verification", "security", "final-review", "git", "deployment",
] as const

export type NodeStatus = "idle" | "running" | "completed" | "failed" | "blocked"
export type EdgeStatus = "idle" | "transferring" | "completed" | "failed"

export type StageNode = {
  status: NodeStatus
  cli?: string
  role?: string
  startedAt?: string
  usage?: NodeUsage
}

export type ProjectedTaskInputKind = "missing_env" | "approve_db_delete"

export interface ProjectedTask {
  key: string
  title: string
  state: TaskState
  inputKind?: ProjectedTaskInputKind
  itemLabels?: string[]
  reason?: string
}

export interface MissionState {
  lastEventId: string | null
  latestContext?: string | null
  nodes: Record<string, StageNode>
  edges: Record<string, EdgeStatus>
  edgeArtifacts?: Record<string, string[]>
  tasks: Record<string, ProjectedTask>
  lanes?: Record<string, { planning?: string[]; execution?: string[] }>
  log: EventRecord[]
}

const LOG_MAX = 500

export function initialMissionState(): MissionState {
  return { lastEventId: null, latestContext: null, nodes: {}, edges: {}, edgeArtifacts: {}, tasks: {}, lanes: {}, log: [] }
}

function safeIso(v: unknown): string | undefined {
  const d = new Date(v as string)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : undefined)

function extractArtifacts(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const res: string[] = []
  for (const item of raw) {
    if (typeof item === "string" && item.length > 0) {
      res.push(item)
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>
      if (typeof obj.path === "string" && obj.path.length > 0) {
        res.push(obj.path)
      } else if (typeof obj.name === "string" && obj.name.length > 0) {
        res.push(obj.name)
      }
    }
  }
  return res
}

export function eventContext(e: EventRecord): string {
  const p = (e.payload ?? {}) as Record<string, unknown>
  const taskId = str(e.taskId) ?? str(p.taskId)
  if (taskId) return taskId
  const reqId = str(e.requestId) ?? str(p.requestId)
  if (reqId) return reqId
  const planId = str(p.planId)
  if (planId) return planId
  return "project"
}

export function nodeKey(context: string, stage: string): string {
  return `${context}:${stage}`
}

export interface NodeContextFilter {
  taskId?: string
  requestId?: string
}

const selectorCache = new WeakMap<
  MissionState,
  Map<string, Record<string, StageNode>>
>()

function resolveTargetContext(projection: MissionState, ctx?: NodeContextFilter): string {
  let targetContext = ctx?.taskId ?? ctx?.requestId
  if (!targetContext) {
    if (projection.latestContext) {
      targetContext = projection.latestContext
    } else if (projection.log && projection.log.length > 0) {
      for (let i = projection.log.length - 1; i >= 0; i--) {
        const c = eventContext(projection.log[i])
        if (c) {
          targetContext = c
          break
        }
      }
    }
  }
  return targetContext ?? "project"
}

export function selectNodes(
  projection: MissionState,
  ctx?: NodeContextFilter
): Record<string, StageNode> {
  if (!projection) return {}
  const targetContext = resolveTargetContext(projection, ctx)

  let perContext = selectorCache.get(projection)
  if (!perContext) {
    perContext = new Map()
    selectorCache.set(projection, perContext)
  }
  let cached = perContext.get(targetContext)
  if (!cached) {
    const prefix = `${targetContext}:`
    cached = {}
    for (const [k, v] of Object.entries(projection.nodes ?? {})) {
      if (k.startsWith(prefix)) {
        cached[k.slice(prefix.length)] = v
      }
    }
    perContext.set(targetContext, cached)
  }
  return cached
}

export function selectLanes(
  state: MissionState,
  ctx?: NodeContextFilter
): { planning?: string[]; execution?: string[] } {
  if (!state) return {}
  const targetContext = resolveTargetContext(state, ctx)
  return state.lanes?.[targetContext] ?? {}
}

function parseStageArray(val: unknown): string[] | undefined {
  if (!Array.isArray(val)) return undefined
  for (const item of val) {
    if (typeof item !== "string" || item.length === 0) return undefined
  }
  return [...val]
}

function releaseStateToNodeStatus(to: string): NodeStatus | undefined {
  if (!RELEASE_STATES.includes(to as (typeof RELEASE_STATES)[number])) return undefined
  if (to === "DEPLOYING" || to === "ROLLING_BACK") return "running"
  if (to === "DEPLOYED") return "completed"
  if (to === "FAILED" || to === "ROLLED_BACK") return "failed"
  return undefined
}

export function projectEvents(state: MissionState, events: EventRecord[]): MissionState {
  let last = state.lastEventId === null ? null : BigInt(state.lastEventId)
  let latestContext = state.latestContext ?? null
  const nodes = { ...state.nodes }
  const edges = { ...state.edges }
  const edgeArtifacts = { ...state.edgeArtifacts }
  const tasks = { ...state.tasks }
  const lanes: Record<string, { planning?: string[]; execution?: string[] }> = {
    ...(state.lanes ?? {}),
  }
  const added: EventRecord[] = []

  for (const e of events) {
    const id = BigInt(e.id)
    if (last !== null && id <= last) continue
    last = id
    added.push(e)

    const ctx = eventContext(e)
    latestContext = ctx

    const p = e.payload ?? {}
    const stage = str(p.stage)
    switch (e.type) {
      case "run.started":
        if (stage)
          nodes[nodeKey(ctx, stage)] = { status: "running", cli: str(p.cli), role: str(p.role), startedAt: safeIso(e.createdAt) }
        break
      case "run.completed":
        if (stage) {
          const k = nodeKey(ctx, stage)
          nodes[k] = { ...nodes[k], status: "completed", usage: usageOf(p.usage) }
        }
        break
      case "run.failed":
        if (stage) {
          const k = nodeKey(ctx, stage)
          nodes[k] = { ...nodes[k], status: "failed" }
        }
        break
      case "task.blocked":
        if (stage) {
          const k = nodeKey(ctx, stage)
          nodes[k] = { ...nodes[k], status: "blocked" }
        }
        break
      case "handoff.created":
      case "handoff.accepted":
      case "handoff.rejected": {
        const from = str(p.fromStage)
        const to = str(p.toStage)
        if (from && to) {
          const edgeKey = `${from}->${to}`
          edges[edgeKey] =
            e.type === "handoff.created" ? "transferring" : e.type === "handoff.accepted" ? "completed" : "failed"
          const arts = extractArtifacts(p.artifacts)
          if (arts.length > 0) {
            edgeArtifacts[edgeKey] = arts
          }
        }
        break
      }
      case "workflow.resolved": {
        const stages = parseStageArray(p.stages)
        if (stages) {
          lanes[ctx] = { ...lanes[ctx], execution: stages }
        }
        break
      }
      case "plan.stages_resolved": {
        const stages = parseStageArray(p.stages)
        if (stages) {
          lanes[ctx] = { ...lanes[ctx], planning: stages }
        }
        break
      }
      case "task.pushed": {
        const k = nodeKey(ctx, "push")
        nodes[k] = { ...nodes[k], status: "completed" }
        break
      }
      case "release.state_changed": {
        const to = str(p.to)
        if (to) {
          const status = releaseStateToNodeStatus(to)
          if (status) {
            const k = nodeKey(ctx, "deployment")
            nodes[k] = { ...nodes[k], status }
          }
        }
        break
      }
    }
    if (e.taskId) {
      if (e.type === "task.needs_input") {
        const prev = tasks[e.taskId]
        const rawKind = p.inputKind
        const inputKind: ProjectedTaskInputKind | undefined =
          rawKind === "missing_env" || rawKind === "approve_db_delete"
            ? rawKind
            : prev?.inputKind
        const itemLabels = Array.isArray(p.itemLabels)
          ? p.itemLabels.filter((x): x is string => typeof x === "string" && x.length > 0)
          : prev?.itemLabels
        const reason = str(p.reason) ?? prev?.reason
        tasks[e.taskId] = {
          key: str(p.key) ?? prev?.key ?? e.taskId,
          title: str(p.title) ?? prev?.title ?? "",
          state: "NEEDS_INPUT",
          ...(inputKind ? { inputKind } : {}),
          ...(itemLabels ? { itemLabels } : {}),
          ...(reason ? { reason } : {}),
        }
      } else {
        const next =
          e.type === "task.state_changed" ? (str(p.to) as TaskState | undefined)
          : e.type === "task.blocked" ? "BLOCKED"
          : e.type === "task.cancelled" ? "CANCELLED"
          : undefined
        if (e.type === "task.created" || next) {
          const prev = tasks[e.taskId]
          const nextState = next ?? (str(p.state) as TaskState | undefined) ?? prev?.state ?? "DRAFT"
          const keepInput = nextState === "NEEDS_INPUT"
          tasks[e.taskId] = {
            key: str(p.key) ?? prev?.key ?? e.taskId,
            title: str(p.title) ?? prev?.title ?? "",
            state: nextState,
            ...(keepInput && prev?.inputKind ? { inputKind: prev.inputKind } : {}),
            ...(keepInput && prev?.itemLabels ? { itemLabels: prev.itemLabels } : {}),
            ...(keepInput && prev?.reason ? { reason: prev.reason } : {}),
          }
        }
      }
    }
  }

  if (!added.length) return state.lanes ? state : { ...state, lanes: {} }
  return {
    lastEventId: last === null ? null : last.toString(),
    latestContext,
    nodes,
    edges,
    edgeArtifacts,
    tasks,
    lanes,
    log: [...state.log, ...added].slice(-LOG_MAX),
  }
}
