import "server-only"

import { z } from "zod"

import { prisma } from "@/server/db"

import { getTasksUser, type TasksUser } from "./access"
import { isValidDateOnly } from "./date"
import {
  addChecklistItem,
  addTaskComment,
  archiveTask,
  changeTaskStatus,
  claimTaskReview,
  completeTaskReview,
  createTask,
  deleteChecklistItem,
  getTaskBoard,
  getTaskById,
  getTaskByKey,
  getTodayTasksSummary,
  listTaskBoardColumn,
  listTaskComments,
  listTaskHistory,
  listTaskLabels,
  listTasks,
  restoreTask,
  toggleChecklistItem,
  updateChecklistItem,
  updateTask,
} from "./repository"
import {
  TASK_ARCHIVE_FILTERS,
  TASK_BOARD_MAX_PAGE_SIZE,
  TASK_COMMENT_MAX_PAGE_SIZE,
  TASK_HISTORY_MAX_PAGE_SIZE,
  TASK_LIST_MAX_PAGE_SIZE,
  TASK_STATUSES,
  normalizeTicketKey,
  type TaskArchiveFilter,
  type TaskBoardColumnDTO,
  type TaskBoardFilters,
  type TaskBoardResult,
  type TaskChecklistItemDTO,
  type TaskCommentDTO,
  type TaskCommentPageDTO,
  type TaskConflictReason,
  type TaskDetailDTO,
  type TaskDetailOptions,
  type TaskHistoryPageDTO,
  type TaskListQuery,
  type TaskListResult,
  type TaskMutationVersionInfo,
  type TaskStatus,
  type TaskSummaryDTO,
  type TodayTasksSummaryDTO,
} from "./types"
import {
  AddChecklistItemInputSchema,
  AddTaskCommentInputSchema,
  AssignedAgentSchema,
  ChangeTaskStatusInputSchema,
  CreateTaskInputSchema,
  TaskListQuerySchema,
  ToggleChecklistItemInputSchema,
  UpdateChecklistItemInputSchema,
  UpdateTaskInputSchema,
  VersionOnlyInputSchema,
  validateWithSchema,
} from "./validation"

export type TaskServiceErrorCode =
  "VALIDATION" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT"

export type TaskServiceFailure =
  | {
      ok: false
      code: "VALIDATION"
      message: string
      fieldErrors?: Record<string, string>
    }
  | { ok: false; code: "FORBIDDEN"; message: string }
  | { ok: false; code: "NOT_FOUND" }
  | {
      ok: false
      code: "CONFLICT"
      reason: TaskConflictReason
      currentVersion?: number
    }

export type TaskServiceResult<T> = { ok: true; data: T } | TaskServiceFailure

export type TaskChecklistMutationData = TaskMutationVersionInfo & {
  item: TaskChecklistItemDTO
}

export type TaskChecklistDeleteMutationData = TaskMutationVersionInfo & {
  deletedId: string
}

export type TaskCommentMutationData = TaskMutationVersionInfo & {
  comment: TaskCommentDTO
}

export type TaskListCommentsOptions = {
  page?: number
  pageSize?: number
}

export type TaskListHistoryOptions = {
  page?: number
  pageSize?: number
}

export type TaskBoardQueryOptions = {
  filters?: TaskBoardFilters
  pageSize?: number
}

export type TaskBoardColumnQueryInput = {
  status: TaskStatus
  filters?: TaskBoardFilters
  page?: number
  pageSize?: number
}

export type TodayTasksQueryOptions = {
  todayDate?: string
  limit?: number
}

export type TaskLabelsQueryOptions = {
  archive?: TaskArchiveFilter
}

const TaskIdSchema = z
  .string()
  .trim()
  .min(1, "TASK_ID_REQUIRED")
  .max(128, "TASK_ID_INVALID")

const ChecklistItemIdSchema = z
  .string()
  .trim()
  .min(1, "CHECKLIST_ITEM_ID_REQUIRED")
  .max(128, "CHECKLIST_ITEM_ID_INVALID")

const TicketKeySchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const normalized = normalizeTicketKey(value)
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message: "INVALID_TICKET_KEY",
      })
      return z.NEVER
    }
    return normalized
  })

const TaskDetailOptionsSchema = z
  .object({
    historyPage: z.number().int().min(1).optional(),
    historyPageSize: z
      .number()
      .int()
      .min(1)
      .max(TASK_HISTORY_MAX_PAGE_SIZE)
      .optional(),
    commentPage: z.number().int().min(1).optional(),
    commentPageSize: z
      .number()
      .int()
      .min(1)
      .max(TASK_COMMENT_MAX_PAGE_SIZE)
      .optional(),
  })
  .optional()

const TaskCommentsOptionsSchema = z
  .object({
    page: z.number().int().min(1).optional(),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(TASK_COMMENT_MAX_PAGE_SIZE)
      .optional(),
  })
  .optional()

const TaskHistoryOptionsSchema = z
  .object({
    page: z.number().int().min(1).optional(),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(TASK_HISTORY_MAX_PAGE_SIZE)
      .optional(),
  })
  .optional()

const TaskBoardFiltersSchema = TaskListQuerySchema.omit({
  archive: true,
  page: true,
  pageSize: true,
})

const TaskBoardQueryOptionsSchema = z
  .object({
    filters: TaskBoardFiltersSchema.optional(),
    pageSize: z.number().int().min(1).max(TASK_BOARD_MAX_PAGE_SIZE).optional(),
  })
  .optional()

const TaskBoardColumnQuerySchema = z.object({
  status: z.enum(TASK_STATUSES),
  filters: TaskBoardFiltersSchema.optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(TASK_BOARD_MAX_PAGE_SIZE).optional(),
})

const TodayTasksQueryOptionsSchema = z
  .object({
    todayDate: z
      .string()
      .refine(isValidDateOnly, { message: "INVALID_TODAY_DATE" })
      .optional(),
    limit: z.number().int().min(1).max(TASK_LIST_MAX_PAGE_SIZE).optional(),
  })
  .optional()

const TaskLabelsQueryOptionsSchema = z
  .object({
    archive: z.enum(TASK_ARCHIVE_FILTERS).optional(),
  })
  .optional()

const ReviewClaimInputSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    agent: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9-]{0,63}$/)
      .optional(),
  })
  .strict()

const ReviewApproveInputSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    agent: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9-]{0,63}$/)
      .optional(),
    evidence: z.string().trim().max(10000).optional(),
    comment: z.string().trim().max(10000).optional(),
  })
  .strict()

const ReviewRejectInputSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    agent: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9-]{0,63}$/)
      .optional(),
    reason: z.string().trim().min(1).max(10000).optional(),
    comment: z.string().trim().max(10000).optional(),
    reassignTo: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9-]{0,63}$/)
      .optional(),
  })
  .strict()
  .refine(
    (val) =>
      Boolean(
        (val.reason && val.reason.trim()) ||
          (val.comment && val.comment.trim())
      ),
    {
      message: "REVIEW_REASON_REQUIRED",
    }
  )

const FORBIDDEN_FAILURE: TaskServiceFailure = {
  ok: false,
  code: "FORBIDDEN",
  message: "TASKS_ACCESS_DENIED",
}

function resolveReviewerAgent(
  _user: TasksUser,
  inputAgent?: string
): string {
  if (inputAgent && inputAgent.trim()) {
    return inputAgent.trim().toLowerCase()
  }
  return "reviewer"
}

export async function createTaskForUser(
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const parsed = validateWithSchema(CreateTaskInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return createTask(prisma, user.id, parsed.data)
}

export async function getTaskByIdForUser(
  taskId: unknown,
  rawOptions?: TaskDetailOptions
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const optsParsed = validateWithSchema(TaskDetailOptionsSchema, rawOptions)
  if (!optsParsed.ok) return optsParsed

  const detail = await getTaskById(
    prisma,
    user.id,
    idParsed.data,
    optsParsed.data
  )
  if (!detail) return { ok: false, code: "NOT_FOUND" }

  return { ok: true, data: detail }
}

export async function getTaskByKeyForUser(
  ticketKey: unknown,
  rawOptions?: TaskDetailOptions
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const keyParsed = validateWithSchema(TicketKeySchema, ticketKey)
  if (!keyParsed.ok) return keyParsed

  const optsParsed = validateWithSchema(TaskDetailOptionsSchema, rawOptions)
  if (!optsParsed.ok) return optsParsed

  const detail = await getTaskByKey(
    prisma,
    user.id,
    keyParsed.data,
    optsParsed.data
  )
  if (!detail) return { ok: false, code: "NOT_FOUND" }

  return { ok: true, data: detail }
}

export async function listTasksForUser(
  rawQuery?: TaskListQuery
): Promise<TaskServiceResult<TaskListResult>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const parsed = validateWithSchema(TaskListQuerySchema.optional(), rawQuery)
  if (!parsed.ok) return parsed

  const result = await listTasks(prisma, user.id, parsed.data)
  return { ok: true, data: result }
}

export async function listTaskLabelsForUser(
  rawOptions?: TaskLabelsQueryOptions
): Promise<TaskServiceResult<string[]>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const parsed = validateWithSchema(TaskLabelsQueryOptionsSchema, rawOptions)
  if (!parsed.ok) return parsed

  const labels = await listTaskLabels(prisma, user.id, parsed.data)
  return { ok: true, data: labels }
}

export async function listTaskBoardColumnForUser(
  rawInput: TaskBoardColumnQueryInput
): Promise<TaskServiceResult<TaskBoardColumnDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const parsed = validateWithSchema(TaskBoardColumnQuerySchema, rawInput)
  if (!parsed.ok) return parsed

  const column = await listTaskBoardColumn(
    prisma,
    user.id,
    parsed.data.status,
    parsed.data.filters,
    parsed.data.page,
    parsed.data.pageSize
  )
  return { ok: true, data: column }
}

export async function getTaskBoardForUser(
  rawOptions?: TaskBoardQueryOptions
): Promise<TaskServiceResult<TaskBoardResult>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const parsed = validateWithSchema(TaskBoardQueryOptionsSchema, rawOptions)
  if (!parsed.ok) return parsed

  const board = await getTaskBoard(
    prisma,
    user.id,
    parsed.data?.filters,
    parsed.data?.pageSize
  )
  return { ok: true, data: board }
}

export async function getTodayTasksSummaryForUser(
  rawOptions?: TodayTasksQueryOptions
): Promise<TaskServiceResult<TodayTasksSummaryDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const parsed = validateWithSchema(TodayTasksQueryOptionsSchema, rawOptions)
  if (!parsed.ok) return parsed

  const summary = await getTodayTasksSummary(prisma, user.id, parsed.data)
  return { ok: true, data: summary }
}

export async function listTaskHistoryForUser(
  taskId: unknown,
  rawOptions?: TaskListHistoryOptions
): Promise<TaskServiceResult<TaskHistoryPageDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const optsParsed = validateWithSchema(TaskHistoryOptionsSchema, rawOptions)
  if (!optsParsed.ok) return optsParsed

  const pageData = await listTaskHistory(
    prisma,
    user.id,
    idParsed.data,
    optsParsed.data?.page,
    optsParsed.data?.pageSize
  )
  if (!pageData) return { ok: false, code: "NOT_FOUND" }

  return { ok: true, data: pageData }
}

export async function listTaskCommentsForUser(
  taskId: unknown,
  rawOptions?: TaskListCommentsOptions
): Promise<TaskServiceResult<TaskCommentPageDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const optsParsed = validateWithSchema(TaskCommentsOptionsSchema, rawOptions)
  if (!optsParsed.ok) return optsParsed

  const pageData = await listTaskComments(
    prisma,
    user.id,
    idParsed.data,
    optsParsed.data?.page,
    optsParsed.data?.pageSize
  )
  if (!pageData) return { ok: false, code: "NOT_FOUND" }

  return { ok: true, data: pageData }
}

export async function updateTaskForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(UpdateTaskInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return updateTask(prisma, user.id, idParsed.data, parsed.data)
}

export async function claimTaskReviewForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(ReviewClaimInputSchema, rawInput)
  if (!parsed.ok) return parsed

  const reviewerAgent = resolveReviewerAgent(user, parsed.data.agent)

  return claimTaskReview(
    prisma,
    user.id,
    idParsed.data,
    reviewerAgent,
    parsed.data.expectedVersion
  )
}

export async function approveTaskReviewForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(ReviewApproveInputSchema, rawInput)
  if (!parsed.ok) return parsed

  const reviewerAgent = resolveReviewerAgent(user, parsed.data.agent)

  return completeTaskReview(prisma, user.id, idParsed.data, {
    outcome: "approved",
    reviewerAgent,
    expectedVersion: parsed.data.expectedVersion,
    comment: parsed.data.evidence ?? parsed.data.comment,
  })
}

export async function rejectTaskReviewForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(ReviewRejectInputSchema, rawInput)
  if (!parsed.ok) return parsed

  const reviewerAgent = resolveReviewerAgent(user, parsed.data.agent)

  return completeTaskReview(prisma, user.id, idParsed.data, {
    outcome: "rejected",
    reviewerAgent,
    expectedVersion: parsed.data.expectedVersion,
    comment: parsed.data.reason ?? parsed.data.comment,
    reassignTo: parsed.data.reassignTo,
  })
}

export async function changeTaskStatusForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskSummaryDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(ChangeTaskStatusInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return changeTaskStatus(prisma, user.id, idParsed.data, parsed.data)
}

export async function claimTaskForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const id = validateWithSchema(TaskIdSchema, taskId)
  if (!id.ok) return id
  const parsed = validateWithSchema(
    z
      .object({
        agent: AssignedAgentSchema.unwrap(),
        expectedVersion: z.number().int().min(1),
      })
      .strict(),
    rawInput
  )
  if (!parsed.ok) return parsed

  return updateTask(
    prisma,
    user.id,
    id.data,
    { expectedVersion: parsed.data.expectedVersion, status: "in_progress" },
    parsed.data.agent
  )
}

export async function archiveTaskForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(VersionOnlyInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return archiveTask(prisma, user.id, idParsed.data, parsed.data)
}

export async function restoreTaskForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskDetailDTO>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(VersionOnlyInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return restoreTask(prisma, user.id, idParsed.data, parsed.data)
}

export async function addChecklistItemForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskChecklistMutationData>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(AddChecklistItemInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return addChecklistItem(prisma, user.id, idParsed.data, parsed.data)
}

export async function updateChecklistItemForUser(
  taskId: unknown,
  itemId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskChecklistMutationData>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const taskIdParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!taskIdParsed.ok) return taskIdParsed

  const itemIdParsed = validateWithSchema(ChecklistItemIdSchema, itemId)
  if (!itemIdParsed.ok) return itemIdParsed

  const parsed = validateWithSchema(UpdateChecklistItemInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return updateChecklistItem(
    prisma,
    user.id,
    taskIdParsed.data,
    itemIdParsed.data,
    parsed.data
  )
}

export async function toggleChecklistItemForUser(
  taskId: unknown,
  itemId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskChecklistMutationData>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const taskIdParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!taskIdParsed.ok) return taskIdParsed

  const itemIdParsed = validateWithSchema(ChecklistItemIdSchema, itemId)
  if (!itemIdParsed.ok) return itemIdParsed

  const parsed = validateWithSchema(ToggleChecklistItemInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return toggleChecklistItem(
    prisma,
    user.id,
    taskIdParsed.data,
    itemIdParsed.data,
    parsed.data
  )
}

export async function deleteChecklistItemForUser(
  taskId: unknown,
  itemId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskChecklistDeleteMutationData>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const taskIdParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!taskIdParsed.ok) return taskIdParsed

  const itemIdParsed = validateWithSchema(ChecklistItemIdSchema, itemId)
  if (!itemIdParsed.ok) return itemIdParsed

  const parsed = validateWithSchema(VersionOnlyInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return deleteChecklistItem(
    prisma,
    user.id,
    taskIdParsed.data,
    itemIdParsed.data,
    parsed.data
  )
}

export async function addTaskCommentForUser(
  taskId: unknown,
  rawInput: unknown
): Promise<TaskServiceResult<TaskCommentMutationData>> {
  const user = await getTasksUser()
  if (!user) return FORBIDDEN_FAILURE

  const idParsed = validateWithSchema(TaskIdSchema, taskId)
  if (!idParsed.ok) return idParsed

  const parsed = validateWithSchema(AddTaskCommentInputSchema, rawInput)
  if (!parsed.ok) return parsed

  return addTaskComment(
    prisma,
    user.id,
    idParsed.data,
    parsed.data
  )
}
