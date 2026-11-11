export const TASK_TYPES = ["task", "bug", "improvement"] as const
export type TaskType = (typeof TASK_TYPES)[number]

export const TASK_VIEWS = ["list", "board"] as const
export type TaskView = (typeof TASK_VIEWS)[number]

export const TASK_STATUSES = [
  "backlog",
  "to_do",
  "in_progress",
  "in_review",
  "done",
] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

export const TASK_PRIORITY_RANK: Record<TaskPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
}

export const TASK_SORT_OPTIONS = [
  "updated_desc",
  "updated_asc",
  "created_desc",
  "due_asc",
  "due_desc",
  "priority_desc",
  "priority_asc",
] as const
export type TaskSort = (typeof TASK_SORT_OPTIONS)[number]

export const TASK_DUE_FILTERS = ["all", "overdue", "today", "no_due"] as const
export type TaskDueFilter = (typeof TASK_DUE_FILTERS)[number]

export const TASK_ARCHIVE_FILTERS = ["active", "archived"] as const
export type TaskArchiveFilter = (typeof TASK_ARCHIVE_FILTERS)[number]

export const TASK_ATTENTION_FILTERS = [
  "overdue",
  "today",
  "in_progress",
] as const
export type TaskAttentionFilter = (typeof TASK_ATTENTION_FILTERS)[number]

export const TASK_HISTORY_ACTIONS = [
  "created",
  "field_changed",
  "archived",
  "restored",
  "checklist_added",
  "checklist_updated",
  "checklist_toggled",
  "checklist_deleted",
  "comment_added",
] as const
export type TaskHistoryAction = (typeof TASK_HISTORY_ACTIONS)[number]

export const TASK_HISTORY_FIELDS = [
  "title",
  "description",
  "assignedAgent",
  "type",
  "status",
  "priority",
  "dueDate",
  "labels",
] as const
export type TaskHistoryField = (typeof TASK_HISTORY_FIELDS)[number]

export const TASK_TITLE_MAX_LENGTH = 200
export const TASK_DESCRIPTION_MAX_LENGTH = 20_000
export const TASK_LABELS_MAX_COUNT = 10
export const TASK_LABEL_MAX_LENGTH = 40
export const TASK_COMMENT_MAX_LENGTH = 5_000
export const TASK_CHECKLIST_MAX_ITEMS = 100
export const TASK_CHECKLIST_TITLE_MAX_LENGTH = 500
export const TASK_SEARCH_MAX_LENGTH = 100

export const TASK_LIST_DEFAULT_PAGE_SIZE = 20
export const TASK_LIST_MAX_PAGE_SIZE = 50
export const TASK_BOARD_DEFAULT_PAGE_SIZE = 20
export const TASK_BOARD_MAX_PAGE_SIZE = 50
export const TASK_HISTORY_DEFAULT_PAGE_SIZE = 20
export const TASK_HISTORY_MAX_PAGE_SIZE = 50
export const TASK_COMMENT_DEFAULT_PAGE_SIZE = 20
export const TASK_COMMENT_MAX_PAGE_SIZE = 50
export const TASK_HOME_GROUP_LIMIT = 5

const TICKET_KEY_PATTERN = /^TASK-\d{3,}$/

export function formatTicketKey(ticketNumber: number | bigint): string {
  const value =
    typeof ticketNumber === "bigint" ? ticketNumber : BigInt(ticketNumber)
  return `TASK-${value.toString().padStart(3, "0")}`
}

export function normalizeTicketKey(raw: string): string | null {
  if (typeof raw !== "string") return null
  const normalized = raw.trim().toUpperCase()
  if (!TICKET_KEY_PATTERN.test(normalized)) return null
  return normalized
}

export type TaskSummaryDTO = {
  assignedAgent: string | null
  id: string
  ticketNumber: number
  ticketKey: string
  title: string
  type: TaskType
  status: TaskStatus
  priority: TaskPriority
  dueDate: string | null
  labels: string[]
  version: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  checklistTotal: number
  checklistDone: number
  commentCount: number
}

export type TaskChecklistItemDTO = {
  id: string
  taskId: string
  title: string
  completed: boolean
  position: number
  createdAt: string
  updatedAt: string
}

export type TaskCommentDTO = {
  id: string
  taskId: string
  authorId: string
  authorName: string
  body: string
  createdAt: string
}

export type TaskHistoryEntryDTO = {
  id: string
  taskId: string
  actorId: string
  actorName: string
  action: TaskHistoryAction
  field: TaskHistoryField | null
  oldValue: string | null
  newValue: string | null
  metadata: Record<string, string | boolean | number | null> | null
  createdAt: string
}

export type TaskHistoryPageDTO = {
  items: TaskHistoryEntryDTO[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type TaskCommentPageDTO = {
  items: TaskCommentDTO[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type TaskDetailOptions = {
  historyPage?: number
  historyPageSize?: number
  commentPage?: number
  commentPageSize?: number
}

export type TaskDetailDTO = TaskSummaryDTO & {
  description: string
  ownerId: string
  ownerName: string
  checklist: TaskChecklistItemDTO[]
  comments: TaskCommentDTO[]
  commentsPagination: Omit<TaskCommentPageDTO, "items">
  history: TaskHistoryPageDTO
}

export type TaskListQuery = {
  assignedAgent?: string
  q?: string
  type?: TaskType | TaskType[]
  status?: TaskStatus | TaskStatus[]
  priority?: TaskPriority | TaskPriority[]
  label?: string
  due?: TaskDueFilter
  archive?: TaskArchiveFilter
  attention?: TaskAttentionFilter
  sort?: TaskSort
  page?: number
  pageSize?: number
  todayDate?: string
  view?: TaskView
  mobileStatus?: TaskStatus
}

export type TaskListResult = {
  items: TaskSummaryDTO[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type TaskBoardFilters = Omit<
  TaskListQuery,
  "archive" | "page" | "pageSize" | "view" | "mobileStatus"
>

export type TaskBoardColumnDTO = {
  status: TaskStatus
  items: TaskSummaryDTO[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export type TaskBoardResult = {
  columns: Record<TaskStatus, TaskBoardColumnDTO>
}

export type TodayTasksGroupDTO = {
  items: TaskSummaryDTO[]
  total: number
}

export type TodayTasksSummaryDTO = {
  todayDate: string
  hasAnyTickets: boolean
  overdue: TodayTasksGroupDTO
  today: TodayTasksGroupDTO
  inProgress: TodayTasksGroupDTO
}

export type CreateTaskInput = {
  assignedAgent?: string | null
  title: string
  description?: string
  type?: TaskType
  status?: TaskStatus
  priority?: TaskPriority
  dueDate?: string | null
  labels?: string[]
}

export type UpdateTaskInput = {
  assignedAgent?: string | null
  expectedVersion: number
  title?: string
  description?: string
  type?: TaskType
  status?: TaskStatus
  priority?: TaskPriority
  dueDate?: string | null
  labels?: string[]
}

export type ChangeTaskStatusInput = {
  status: TaskStatus
  expectedVersion: number
}

export type ArchiveTaskInput = {
  expectedVersion: number
}

export type RestoreTaskInput = {
  expectedVersion: number
}

export type AddChecklistItemInput = {
  title: string
  expectedVersion: number
}

export type UpdateChecklistItemInput = {
  title?: string
  completed?: boolean
  expectedVersion: number
}

export type ToggleChecklistItemInput = {
  completed: boolean
  expectedVersion: number
}

export type DeleteChecklistItemInput = {
  expectedVersion: number
}

export type AddTaskCommentInput = {
  body: string
  expectedVersion: number
}

export type TaskMutationVersionInfo = {
  version: number
  updatedAt: string
}

export type TaskRepoErrorCode = "VALIDATION" | "NOT_FOUND" | "CONFLICT"
export type TaskConflictReason =
  "VERSION_MISMATCH" | "ARCHIVED" | "NOT_ARCHIVED" | "NOT_READY"

export type TaskRepoFailure =
  | {
      ok: false
      code: "VALIDATION"
      message: string
      fieldErrors?: Record<string, string>
    }
  | { ok: false; code: "NOT_FOUND" }
  | {
      ok: false
      code: "CONFLICT"
      reason: TaskConflictReason
      currentVersion?: number
    }

export type TaskRepoResult<T> = { ok: true; data: T } | TaskRepoFailure
