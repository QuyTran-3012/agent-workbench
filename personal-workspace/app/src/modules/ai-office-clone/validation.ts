import { z } from "zod"
import {
  APPROVAL_ACTIONS,
  APPROVAL_SCOPES,
  CHANNELS,
  HANDOFF_STATUSES,
  REQUEST_STATES,
  TASK_PRIORITIES,
  TASK_STATES,
} from "./types"

export const SHA256_REGEX = /^[a-f0-9]{64}$/i

export const ArtifactReferenceSchema = z.object({
  path: z.string().min(1, "Artifact path is required"),
  type: z.string().min(1, "Artifact type is required"),
  sha256: z
    .string()
    .regex(SHA256_REGEX, "SHA256 must be a 64-character hex string"),
})

export const ProjectCreateSchema = z.object({
  key: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z0-9-_]+$/i, "Project key must be alphanumeric or hyphen/underscore"),
  name: z.string().min(1).max(100),
  repoRoot: z.string().min(1),
  defaultBranch: z.string().min(1).default("main"),
  protectedBranches: z.array(z.string()).default(["main"]),
  concurrencyLimit: z.number().int().min(1).max(10).default(1),
  deployConfig: z.record(z.string(), z.unknown()).optional().nullable(),
  ownerId: z.string().min(1),
})

export const RequestCreateSchema = z.object({
  projectId: z.string().min(1),
  source: z.enum(CHANNELS).default("web"),
  title: z.string().min(1).max(200),
  body: z.string().min(1),
  workflowId: z.string().optional().nullable(),
  requiresUi: z.boolean().default(false),
  state: z.enum(REQUEST_STATES).default("DRAFT"),
  createdBy: z.string().min(1),
})

export const PlanCreateSchema = z.object({
  requestId: z.string().min(1),
  planVersion: z.number().int().min(1),
  digest: z
    .string()
    .regex(SHA256_REGEX, "Plan digest must be a 64-character SHA-256 hex string"),
  status: z.enum(["draft", "active", "superseded"]).default("draft"),
  artifactDir: z.string().optional().nullable(),
  createdByRunId: z.string().optional().nullable(),
})

export const TaskCreateSchema = z.object({
  projectId: z.string().min(1),
  planId: z.string().min(1),
  key: z
    .string()
    .min(1)
    .regex(/^TASK-\d+$/i, "Task key must match TASK-<n> format"),
  title: z.string().min(1).max(250),
  phase: z.string().min(1).default("planning"),
  assignedRole: z.string().min(1).default("developer"),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  state: z.enum(TASK_STATES).default("DRAFT"),
  branch: z.string().optional().nullable(),
  worktreePath: z.string().optional().nullable(),
  linkedTaskId: z.string().optional().nullable(),
})

export const TaskDependencySchema = z.object({
  taskId: z.string().min(1),
  dependsOnTaskId: z.string().min(1),
})

export const ApprovalInputSchema = z.object({
  scope: z.enum(APPROVAL_SCOPES),
  targetId: z.string().min(1),
  planVersion: z.number().int().min(1).optional().nullable(),
  digest: z
    .string()
    .regex(SHA256_REGEX, "Approval digest must match 64-character SHA-256"),
  taskIds: z.array(z.string().min(1)).optional(),
  actorId: z.string().min(1),
  channel: z.enum(CHANNELS).default("web"),
  action: z.enum(APPROVAL_ACTIONS).default("approve"),
}).superRefine((approval, ctx) => {
  if (approval.scope !== "plan") return

  if (approval.planVersion == null) {
    ctx.addIssue({
      code: "custom",
      path: ["planVersion"],
      message: "Plan approvals require an exact plan version",
    })
  }

  if (!approval.taskIds?.length) {
    ctx.addIssue({
      code: "custom",
      path: ["taskIds"],
      message: "Plan approvals require at least one exact task ID",
    })
  } else if (new Set(approval.taskIds).size !== approval.taskIds.length) {
    ctx.addIssue({
      code: "custom",
      path: ["taskIds"],
      message: "Task IDs must be unique",
    })
  }
})

export const StartTaskInputSchema = z.object({
  taskId: z.string().min(1),
  actorId: z.string().min(1),
  expectedVersion: z.number().int().min(1),
  idempotencyKey: z.string().min(1),
  profileSnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
  policySnapshot: z.record(z.string(), z.unknown()).optional().nullable(),
})

export const HandoffContractSchema = z.object({
  taskId: z.string().min(1),
  fromRunId: z.string().min(1),
  fromRole: z.string().min(1),
  toRole: z.string().min(1),
  artifacts: z.array(ArtifactReferenceSchema).default([]),
  claimedChecks: z.record(z.string(), z.unknown()).default({}),
  status: z.enum(HANDOFF_STATUSES).default("created"),
})

export const TaskTransitionInputSchema = z.object({
  taskId: z.string().min(1),
  expectedVersion: z.number().int().min(1),
  targetState: z.enum(TASK_STATES),
  actorId: z.string().min(1),
  reason: z.string().optional(),
})

export type ProjectCreateInput = z.input<typeof ProjectCreateSchema>
export type RequestCreateInput = z.input<typeof RequestCreateSchema>
export type PlanCreateInput = z.input<typeof PlanCreateSchema>
export type TaskCreateInput = z.input<typeof TaskCreateSchema>
export type TaskDependencyInput = z.input<typeof TaskDependencySchema>
export type ApprovalInput = z.input<typeof ApprovalInputSchema>
export type StartTaskInput = z.input<typeof StartTaskInputSchema>
export type HandoffContractInput = z.input<typeof HandoffContractSchema>
export type TaskTransitionInput = z.input<typeof TaskTransitionInputSchema>
