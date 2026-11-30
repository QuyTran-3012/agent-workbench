import { z } from "zod"
import { EXECUTION_STAGES } from "./adapters/types"
import {
  AgentExtraCheckInputSchema,
  AgentHandoffSupplySchema,
  HandoffChangeItemSchema,
  HandoffManifestV2Schema,
  LegacyHandoffV1Schema,
} from "./handoff-contract"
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
  description: z.string().max(20000).optional().nullable(),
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

export const DependencyMapItemSchema = z.object({
  task: z.string().min(1, "Task key is required"),
  dependsOn: z.array(z.string().min(1, "Dependency task key is required")),
})

export const DependencyMapSchema = z.array(DependencyMapItemSchema)
export type DependencyMapItem = z.infer<typeof DependencyMapItemSchema>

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

export const DesignApprovalInputSchema = z.object({
  planId: z.string().min(1, "Plan ID is required"),
  digest: z
    .string()
    .regex(SHA256_REGEX, "Design approval digest must match 64-character SHA-256"),
  actorId: z.string().min(1, "Actor ID is required"),
  channel: z.enum(CHANNELS).default("web"),
  action: z.enum(APPROVAL_ACTIONS).default("approve"),
})

export type DesignApprovalInput = z.input<typeof DesignApprovalInputSchema>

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

export const TaskContractSchema = z.object({
  taskId: z.string().min(1),
  key: z.string().min(1),
  title: z.string().min(1),
  acceptance: z.array(z.string()),
  worktreePath: z.string().min(1),
  branch: z.string().min(1),
  stage: z.string().min(1),
  role: z.string().min(1),
  allowedPaths: z.array(z.string()),
})

/** Legacy V1 handoff.json written by the agent; hashes are re-verified against the files. */
export const HandoffFileSchema = z.object({
  schemaVersion: z.literal(1).optional(),
  fromRole: z.string().min(1),
  toRole: z.string().min(1),
  artifacts: z.array(ArtifactReferenceSchema),
  claimedChecks: z.record(z.string(), z.unknown()).default({}),
  changes: z.array(HandoffChangeItemSchema).max(200).optional(),
  remainingRisks: z.array(z.string().min(1).max(1000)).max(50).optional(),
  blockers: z.array(z.string().min(1).max(1000)).max(50).optional(),
  nextStep: z.string().max(1000).nullable().optional(),
  extraChecks: z.array(AgentExtraCheckInputSchema).max(50).optional(),
})
export type HandoffFile = z.infer<typeof HandoffFileSchema>

export { AgentHandoffSupplySchema, HandoffManifestV2Schema, LegacyHandoffV1Schema }
export const HandoffContractV2Schema = HandoffManifestV2Schema

export const TaskTransitionInputSchema = z.object({
  taskId: z.string().min(1),
  expectedVersion: z.number().int().min(1),
  targetState: z.enum(TASK_STATES),
  actorId: z.string().min(1),
  reason: z.string().optional(),
})

// -------------------------------------------------------------
// Tasks.json Schema and Cycle Detection (T6)
// -------------------------------------------------------------

export const MAX_TASKS_JSON_SIZE_BYTES = 2 * 1024 * 1024 // 2 MB
export const MAX_TASKS_PER_PLAN = 50

const TaskMetadataListSchema = z.array(z.string().trim().min(1).max(80)).max(32)
  .transform((values) => [...new Set(values.map((value) => value.toLowerCase()))])

export const TaskPlanItemSchema = z.object({
  key: z
    .string()
    .min(1)
    .regex(/^TASK-\d+$/i, "Task key must match TASK-<n> format (e.g. TASK-1, TASK-001)"),
  title: z.string().min(1).max(250),
  phase: z.string().min(1).default("implementation"),
  assignedRole: z.string().min(1).default("developer"),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  dependencies: z
    .array(z.string().regex(/^TASK-\d+$/i, "Dependency must match TASK-<n> format"))
    .default([]),
  externalDependencies: z
    .array(z.string().regex(/^TASK-\d+$/i, "External dependency must match TASK-<n> format"))
    .default([]),
  inputs: z.array(z.string()).default([]),
  outputs: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  qualityGates: z.array(z.string()).default([]),
  description: z.string().optional().nullable(),
  allowedFiles: z.array(z.string()).default([]),
  verification: z.array(z.string()).default([]),
  // Keys must be real stage IDs: a typo like "Implementation" would otherwise be ignored silently.
  stageContext: z.partialRecord(z.enum(EXECUTION_STAGES), z.object({
    documents: z.array(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.(md|json)$/)).max(8).default([]),
  })).optional(),
  verificationScripts: z.object({
    appDir: z.string().min(1).max(240),
    scripts: z.array(z.enum(["lint", "typecheck", "test", "build"])).min(1).max(4),
  }).optional(),
  browserQa: z.object({
    appDir: z.string().min(1).max(240),
    routes: z.array(z.string().regex(/^\/(?!\/)[^\s\\]*$/)).min(1).max(8),
  }).optional(),
  workflow: z.string().min(1).optional(),
  requiresUi: z.boolean().optional(),
  touchesBackend: z.boolean().optional(),
  tags: TaskMetadataListSchema.optional(),
  productCases: TaskMetadataListSchema.optional(),
  risk: z.enum(["low", "medium", "high"]).default("medium"),
  workflowReason: z.string().max(500).optional(),
})

export type TaskPlanItem = z.infer<typeof TaskPlanItemSchema>

/**
 * Validates array or object-wrapped tasks.json, enforces unique keys,
 * valid dependency targets and absence of cyclic dependencies.
 */
export const TasksJsonSchema = z
  .union([
    z.array(TaskPlanItemSchema),
    z.object({
      tasks: z.array(TaskPlanItemSchema),
    }).transform((obj) => obj.tasks),
  ])
  .superRefine((tasks, ctx) => {
    if (tasks.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "tasks.json must contain at least one task",
      })
      return
    }

    if (tasks.length > MAX_TASKS_PER_PLAN) {
      ctx.addIssue({
        code: "custom",
        message: `tasks.json exceeds maximum allowed ${MAX_TASKS_PER_PLAN} tasks (got ${tasks.length})`,
      })
      return
    }

    // 1. Uniqueness of keys (case-insensitive)
    const keyMap = new Map<string, string>() // normalizedKey -> originalKey
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i]
      const normKey = task.key.toUpperCase()
      if (keyMap.has(normKey)) {
        ctx.addIssue({
          code: "custom",
          path: [i, "key"],
          message: `Duplicate task key detected: '${task.key}'`,
        })
      } else {
        keyMap.set(normKey, task.key)
      }
    }

    // 2. Dependency resolution and self-dependency checks
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i]
      const normKey = task.key.toUpperCase()

      for (let j = 0; j < task.dependencies.length; j++) {
        const depKey = task.dependencies[j]
        const normDep = depKey.toUpperCase()

        if (normKey === normDep) {
          ctx.addIssue({
            code: "custom",
            path: [i, "dependencies", j],
            message: `Task '${task.key}' cannot depend on itself`,
          })
          continue
        }

        if (!keyMap.has(normDep)) {
          ctx.addIssue({
            code: "custom",
            path: [i, "dependencies", j],
            message: `Task '${task.key}' depends on non-existent task '${depKey}'`,
          })
        }
      }

      for (let j = 0; j < task.externalDependencies.length; j++) {
        const extKey = task.externalDependencies[j]
        const normExt = extKey.toUpperCase()

        if (keyMap.has(normExt)) {
          ctx.addIssue({
            code: "custom",
            path: [i, "externalDependencies", j],
            message: `Task '${task.key}' lists '${extKey}' in externalDependencies, which belongs to the same plan (use dependencies)`,
          })
        }
      }
    }

    // 3. Cyclic dependency detection via DFS
    const adj = new Map<string, string[]>()
    for (const task of tasks) {
      adj.set(task.key.toUpperCase(), task.dependencies.map((d) => d.toUpperCase()))
    }

    const visited = new Map<string, 0 | 1 | 2>() // 0: unvisited, 1: visiting, 2: visited
    for (const key of adj.keys()) {
      visited.set(key, 0)
    }

    const cyclePath: string[] = []
    function hasCycle(node: string): boolean {
      visited.set(node, 1)
      cyclePath.push(node)

      const neighbors = adj.get(node) ?? []
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) continue
        const state = visited.get(neighbor)
        if (state === 1) {
          cyclePath.push(neighbor)
          return true
        }
        if (state === 0) {
          if (hasCycle(neighbor)) return true
        }
      }

      cyclePath.pop()
      visited.set(node, 2)
      return false
    }

    for (const key of adj.keys()) {
      if (visited.get(key) === 0) {
        if (hasCycle(key)) {
          ctx.addIssue({
            code: "custom",
            message: `Cyclic dependency detected in tasks.json: ${cyclePath.join(" -> ")}`,
          })
          break
        }
      }
    }
  })

export class TasksJsonValidationError extends Error {
  constructor(message: string, public readonly issues?: z.ZodIssue[]) {
    super(message)
    this.name = "TasksJsonValidationError"
  }
}

/**
 * Safely parses and validates tasks.json string.
 */
export function parseAndValidateTasksJson(
  rawContent: string,
  options?: { maxSizeBytes?: number }
): TaskPlanItem[] {
  const maxBytes = options?.maxSizeBytes ?? MAX_TASKS_JSON_SIZE_BYTES
  const byteLength = Buffer.byteLength(rawContent, "utf8")
  if (byteLength > maxBytes) {
    throw new TasksJsonValidationError(
      `tasks.json size (${byteLength} bytes) exceeds limit of ${maxBytes} bytes`
    )
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawContent)
  } catch (err) {
    throw new TasksJsonValidationError(
      `Invalid JSON in tasks.json: ${err instanceof Error ? err.message : String(err)}`
    )
  }

  const result = TasksJsonSchema.safeParse(parsed)
  if (!result.success) {
    // tasks.json accepts an array or { tasks: [...] }, so zod reports one opaque "root: Invalid input" for the union.
    // Show the real problems of the closest alternative (the array form unless the file is an object).
    const flatten = (issues: z.core.$ZodIssue[]): z.core.$ZodIssue[] =>
      issues.flatMap((issue) => {
        if (issue.code !== "invalid_union") return [issue]
        const branches = (issue as unknown as { errors: z.core.$ZodIssue[][] }).errors
        const preferred = Array.isArray(parsed) ? branches[0] : branches[branches.length - 1]
        return flatten(preferred ?? [])
      })
    const errorDetails = flatten(result.error.issues)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ")
    throw new TasksJsonValidationError(`tasks.json validation failed: ${errorDetails}`, result.error.issues)
  }

  return result.data
}

export type ProjectCreateInput = z.input<typeof ProjectCreateSchema>
export type RequestCreateInput = z.input<typeof RequestCreateSchema>
export type PlanCreateInput = z.input<typeof PlanCreateSchema>
export type TaskCreateInput = z.input<typeof TaskCreateSchema>
export type TaskDependencyInput = z.input<typeof TaskDependencySchema>
export type ApprovalInput = z.input<typeof ApprovalInputSchema>
export type StartTaskInput = z.input<typeof StartTaskInputSchema>
export type HandoffContractInput = z.input<typeof HandoffContractSchema>
export type TaskTransitionInput = z.input<typeof TaskTransitionInputSchema>
