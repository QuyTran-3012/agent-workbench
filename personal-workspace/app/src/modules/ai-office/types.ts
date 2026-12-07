export const TASK_STATES = [
  "DRAFT",
  "PLANNED",
  "WAITING_APPROVAL",
  "APPROVED",
  "QUEUED",
  "RUNNING",
  "VERIFYING",
  "REVIEWING",
  "COMPLETED",
  "BLOCKED",
  "FAILED",
  "NEEDS_INPUT",
  "CANCEL_REQUESTED",
  "CANCELLED",
  "PAUSE_REQUESTED",
  "PAUSED",
] as const

export type TaskState = (typeof TASK_STATES)[number]

export const RELEASE_STATES = [
  "DRAFT",
  "WAITING_DEPLOY_APPROVAL",
  "DEPLOYING",
  "DEPLOYED",
  "FAILED",
  "ROLLING_BACK",
  "ROLLED_BACK",
] as const

export type ReleaseState = (typeof RELEASE_STATES)[number]

export const APPROVAL_SCOPES = [
  "plan",
  "task",
  "design",
  "push",
  "release",
  "production",
  "db_delete",
] as const

export type ApprovalScope = (typeof APPROVAL_SCOPES)[number]

export const INPUT_KINDS = ["missing_env", "approve_db_delete"] as const
export type InputKind = (typeof INPUT_KINDS)[number]

export const APPROVAL_ACTIONS = ["approve", "revoke"] as const
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number]

export const CHANNELS = ["web", "telegram"] as const
export type Channel = (typeof CHANNELS)[number]

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

export const REQUEST_STATES = [
  "DRAFT",
  "ANALYZING",
  "PLANNED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const
export type RequestState = (typeof REQUEST_STATES)[number]

export const PLAN_STATUSES = ["draft", "active", "superseded"] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

export const TASK_RUN_STATUSES = [
  "pending",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const
export type TaskRunStatus = (typeof TASK_RUN_STATUSES)[number]

export const AGENT_RUN_STATUSES = [
  "running",
  "succeeded",
  "failed",
  "timed_out",
  "cancelled",
] as const
export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number]

export const HANDOFF_STATUSES = ["created", "accepted", "rejected"] as const
export type HandoffStatus = (typeof HANDOFF_STATUSES)[number]

export const ERROR_KINDS = [
  "quota",
  "auth",
  "test_fail",
  "crash",
  "timeout",
  "blocked",
] as const
export type ErrorKind = (typeof ERROR_KINDS)[number]

export const EVENT_TYPES = [
  "project.created",
  "project.updated",
  "request.created",
  "request.state_changed",
  "plan.created",
  "plan.superseded",
  "approval.recorded",
  "approval.revoked",
  "task.created",
  "task.state_changed",
  "task.started",
  "task.blocked",
  "task.unblocked",
  "task.paused",
  "task.resumed",
  "task.cancelled",
  "task.failed",
  "task.needs_input",
  "task.completed",
  "task.integrated",
  "task.integration_failed",
  "task.deployed",
  "task.deployment_failed",
  "handoff.created",
  "handoff.accepted",
  "handoff.rejected",
  "run.started",
  "run.completed",
  "run.failed",
  "audit.logged",
  "agent.progress",
  "test.failed",
  "stage.skipped",
  "skill.loaded",
  "cli.checked",
  "task.pushed",
  "graph.warning",
] as const
export type EventType = (typeof EVENT_TYPES)[number]

export interface ArtifactReference {
  path: string
  type: string
  sha256: string
}

export interface ClaimedChecks {
  exitCode?: number
  testPassCount?: number
  testFailCount?: number
  artifactsVerified?: boolean
  lintPassed?: boolean
  typecheckPassed?: boolean
  [key: string]: unknown
}

export interface HandoffPayload {
  taskId: string
  fromRunId: string
  fromRole: string
  toRole: string
  artifacts: ArtifactReference[]
  claimedChecks: ClaimedChecks
}

export interface ApprovalRecord {
  id: string
  scope: ApprovalScope
  targetId: string
  planVersion: number | null
  digest: string
  taskIds: string[]
  actorId: string
  channel: Channel
  action: ApprovalAction
  createdAt: Date
}

export interface AuditLogEntry {
  id: string
  actor: string
  action: string
  target: string
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
  createdAt: Date
}

export interface EventRecord {
  id: string // Serialized BigInt for SSE client safety
  projectId: string
  requestId?: string | null
  taskId?: string | null
  runId?: string | null
  type: EventType | string
  payload: Record<string, unknown>
  createdAt: Date
}
