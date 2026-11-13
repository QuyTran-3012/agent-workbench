import { z } from "zod"

import { isValidDateOnly } from "./date"
import {
  TASK_ARCHIVE_FILTERS,
  TASK_ATTENTION_FILTERS,
  TASK_CHECKLIST_TITLE_MAX_LENGTH,
  TASK_COMMENT_MAX_LENGTH,
  TASK_DESCRIPTION_MAX_LENGTH,
  TASK_DUE_FILTERS,
  TASK_LABELS_MAX_COUNT,
  TASK_LABEL_MAX_LENGTH,
  TASK_LIST_DEFAULT_PAGE_SIZE,
  TASK_LIST_MAX_PAGE_SIZE,
  TASK_PRIORITIES,
  TASK_SEARCH_MAX_LENGTH,
  TASK_SORT_OPTIONS,
  TASK_STATUSES,
  TASK_TITLE_MAX_LENGTH,
  TASK_TYPES,
  TASK_VIEWS,
  type TaskArchiveFilter,
  type TaskAttentionFilter,
  type TaskDueFilter,
  type TaskListQuery,
  type TaskPriority,
  type TaskSort,
  type TaskStatus,
  type TaskType,
  type TaskView,
} from "./types"

const TaskTypeSchema = z.enum(TASK_TYPES)
const TaskViewSchema = z.enum(TASK_VIEWS)
const TaskStatusSchema = z.enum(TASK_STATUSES)
const TaskPrioritySchema = z.enum(TASK_PRIORITIES)
const TaskSortSchema = z.enum(TASK_SORT_OPTIONS)
const TaskDueFilterSchema = z.enum(TASK_DUE_FILTERS)
const TaskArchiveFilterSchema = z.enum(TASK_ARCHIVE_FILTERS)
const TaskAttentionFilterSchema = z.enum(TASK_ATTENTION_FILTERS)

export const AssignedAgentSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(64)
  .regex(/^[a-z][a-z0-9-]*$/)
  .nullable()

export const ExpectedVersionSchema = z.number().int().min(1)

export const TaskTitleSchema = z
  .string()
  .trim()
  .min(1, "TITLE_REQUIRED")
  .max(TASK_TITLE_MAX_LENGTH, "TITLE_TOO_LONG")

export const TaskDescriptionSchema = z
  .string()
  .max(TASK_DESCRIPTION_MAX_LENGTH, "DESCRIPTION_TOO_LONG")

export const TaskDueDateSchema = z
  .union([z.string(), z.null()])
  .transform((val) => {
    if (val === null) return null
    const trimmed = val.trim()
    return trimmed === "" ? null : trimmed
  })
  .refine((val) => val === null || isValidDateOnly(val), {
    message: "INVALID_DUE_DATE",
  })

export const TaskLabelsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "LABEL_EMPTY")
      .max(TASK_LABEL_MAX_LENGTH, "LABEL_TOO_LONG")
  )
  .max(TASK_LABELS_MAX_COUNT, "LABELS_TOO_MANY")
  .transform((labels) => {
    const seen = new Set<string>()
    const deduped: string[] = []
    for (const label of labels) {
      const key = label.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        deduped.push(label)
      }
    }
    return deduped
  })

export const CreateTaskInputSchema = z.object({
  assignedAgent: AssignedAgentSchema.optional().default(null),
  title: TaskTitleSchema,
  description: TaskDescriptionSchema.optional().default(""),
  type: TaskTypeSchema.optional().default("task"),
  status: TaskStatusSchema.optional().default("to_do"),
  priority: TaskPrioritySchema.optional().default("medium"),
  dueDate: TaskDueDateSchema.optional().default(null),
  labels: TaskLabelsSchema.optional().default([]),
})

export const UpdateTaskInputSchema = z.object({
  assignedAgent: AssignedAgentSchema.optional(),
  expectedVersion: ExpectedVersionSchema,
  title: TaskTitleSchema.optional(),
  description: TaskDescriptionSchema.optional(),
  type: TaskTypeSchema.optional(),
  status: TaskStatusSchema.optional(),
  priority: TaskPrioritySchema.optional(),
  dueDate: TaskDueDateSchema.optional(),
  labels: TaskLabelsSchema.optional(),
})

export const ChangeTaskStatusInputSchema = z.object({
  status: TaskStatusSchema,
  expectedVersion: ExpectedVersionSchema,
})

export const VersionOnlyInputSchema = z.object({
  expectedVersion: ExpectedVersionSchema,
})

export const AddChecklistItemInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "CHECKLIST_TITLE_REQUIRED")
    .max(TASK_CHECKLIST_TITLE_MAX_LENGTH, "CHECKLIST_TITLE_TOO_LONG"),
  expectedVersion: ExpectedVersionSchema,
})

export const UpdateChecklistItemInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "CHECKLIST_TITLE_REQUIRED")
      .max(TASK_CHECKLIST_TITLE_MAX_LENGTH, "CHECKLIST_TITLE_TOO_LONG")
      .optional(),
    completed: z.boolean().optional(),
    expectedVersion: ExpectedVersionSchema,
  })
  .refine((val) => val.title !== undefined || val.completed !== undefined, {
    message: "CHECKLIST_UPDATE_EMPTY",
  })

export const ToggleChecklistItemInputSchema = z.object({
  completed: z.boolean(),
  expectedVersion: ExpectedVersionSchema,
})

export const AddTaskCommentInputSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "COMMENT_REQUIRED")
    .max(TASK_COMMENT_MAX_LENGTH, "COMMENT_TOO_LONG"),
  expectedVersion: ExpectedVersionSchema,
})

export const TaskListQuerySchema = z.object({
  assignedAgent: AssignedAgentSchema.unwrap().optional(),
  q: z.string().trim().max(TASK_SEARCH_MAX_LENGTH).optional(),
  type: z.union([TaskTypeSchema, z.array(TaskTypeSchema)]).optional(),
  status: z.union([TaskStatusSchema, z.array(TaskStatusSchema)]).optional(),
  priority: z
    .union([TaskPrioritySchema, z.array(TaskPrioritySchema)])
    .optional(),
  label: z.string().trim().min(1).max(TASK_LABEL_MAX_LENGTH).optional(),
  due: TaskDueFilterSchema.optional(),
  archive: TaskArchiveFilterSchema.optional(),
  attention: TaskAttentionFilterSchema.optional(),
  sort: TaskSortSchema.optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(TASK_LIST_MAX_PAGE_SIZE).optional(),
  todayDate: z
    .string()
    .refine(isValidDateOnly, { message: "INVALID_TODAY_DATE" })
    .optional(),
  view: TaskViewSchema.optional(),
  mobileStatus: TaskStatusSchema.optional(),
})

export type ValidationSuccess<T> = { ok: true; data: T }
export type ValidationFailure = {
  ok: false
  code: "VALIDATION"
  message: string
  fieldErrors: Record<string, string>
}

export function zodErrorsToMap(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_root"
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message
    }
  }
  return fieldErrors
}

export function validateWithSchema<T>(
  schema: z.ZodType<T>,
  raw: unknown
): ValidationSuccess<T> | ValidationFailure {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const fieldErrors = zodErrorsToMap(parsed.error)
    const firstMessage = parsed.error.issues[0]?.message ?? "INVALID_TASK_INPUT"
    return {
      ok: false,
      code: "VALIDATION",
      message: firstMessage,
      fieldErrors,
    }
  }
  return { ok: true, data: parsed.data }
}

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value
  if (Array.isArray(value) && value.length > 0) return value[0]
  return undefined
}

function arrayParams(value: string | string[] | undefined): string[] {
  if (typeof value === "string") {
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  }
  if (Array.isArray(value)) {
    return value
      .flatMap((v) => v.split(","))
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

function pickValidEnumList<T extends string>(
  raw: string | string[] | undefined,
  allowed: readonly T[]
): T[] | undefined {
  const values = arrayParams(raw)
  const valid: T[] = []
  const seen = new Set<string>()
  for (const v of values) {
    if ((allowed as readonly string[]).includes(v) && !seen.has(v)) {
      seen.add(v)
      valid.push(v as T)
    }
  }
  return valid.length > 0 ? valid : undefined
}

function pickSingleEnum<T extends string>(
  raw: string | string[] | undefined,
  allowed: readonly T[]
): T | undefined {
  const v = firstParam(raw)?.trim()
  if (!v) return undefined
  return (allowed as readonly string[]).includes(v) ? (v as T) : undefined
}

/**
 * Safely parses URL searchParams for /tasks list & board pages, resetting any
 * invalid values to safe defaults without throwing.
 */
export function sanitizeTaskListQuery(
  raw: Record<string, string | string[] | undefined>
): Required<
  Pick<TaskListQuery, "archive" | "due" | "sort" | "page" | "pageSize" | "view">
> &
  Omit<TaskListQuery, "archive" | "due" | "sort" | "page" | "pageSize" | "view"> {
  const rawQ = firstParam(raw.q)?.trim()
  const q = rawQ ? rawQ.slice(0, TASK_SEARCH_MAX_LENGTH) : undefined

  const type = pickValidEnumList<TaskType>(raw.type, TASK_TYPES)
  const status = pickValidEnumList<TaskStatus>(raw.status, TASK_STATUSES)
  const priority = pickValidEnumList<TaskPriority>(
    raw.priority,
    TASK_PRIORITIES
  )

  const rawLabel = firstParam(raw.label)?.trim()
  const label =
    rawLabel && rawLabel.length <= TASK_LABEL_MAX_LENGTH ? rawLabel : undefined

  const due = pickSingleEnum<TaskDueFilter>(raw.due, TASK_DUE_FILTERS) ?? "all"
  const archive =
    pickSingleEnum<TaskArchiveFilter>(raw.archive, TASK_ARCHIVE_FILTERS) ??
    "active"
  const attention = pickSingleEnum<TaskAttentionFilter>(
    raw.attention,
    TASK_ATTENTION_FILTERS
  )
  const sort =
    pickSingleEnum<TaskSort>(raw.sort, TASK_SORT_OPTIONS) ?? "updated_desc"

  const rawPage = Number(firstParam(raw.page))
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1

  const rawPageSize = Number(firstParam(raw.pageSize))
  const pageSize =
    Number.isInteger(rawPageSize) &&
    rawPageSize >= 1 &&
    rawPageSize <= TASK_LIST_MAX_PAGE_SIZE
      ? rawPageSize
      : TASK_LIST_DEFAULT_PAGE_SIZE

  const view =
    pickSingleEnum<TaskView>(raw.view, TASK_VIEWS) ??
    (archive === "archived" ? "list" : "board")
  const mobileStatus = pickSingleEnum<TaskStatus>(
    raw.mobileStatus,
    TASK_STATUSES
  )

  return {
    q,
    type,
    status,
    priority,
    label,
    due,
    archive: attention ? "active" : archive,
    attention,
    sort,
    page,
    pageSize,
    view,
    ...(mobileStatus ? { mobileStatus } : {}),
  }
}
