import "server-only"

import { randomUUID } from "node:crypto"
import type { Prisma, PrismaClient } from "@/generated/prisma/client"

import {
  dateOnlyToDbDate,
  dbDateToDateOnly,
  getTodayDateOnly,
  isValidDateOnly,
} from "./date"
import {
  TASK_BOARD_DEFAULT_PAGE_SIZE,
  TASK_BOARD_MAX_PAGE_SIZE,
  TASK_CHECKLIST_MAX_ITEMS,
  TASK_COMMENT_DEFAULT_PAGE_SIZE,
  TASK_COMMENT_MAX_PAGE_SIZE,
  TASK_HISTORY_DEFAULT_PAGE_SIZE,
  TASK_HISTORY_MAX_PAGE_SIZE,
  TASK_HOME_GROUP_LIMIT,
  TASK_LIST_DEFAULT_PAGE_SIZE,
  TASK_LIST_MAX_PAGE_SIZE,
  TASK_PRIORITY_RANK,
  TASK_STATUSES,
  formatTicketKey,
  normalizeTicketKey,
  type AddChecklistItemInput,
  type AddTaskCommentInput,
  type ArchiveTaskInput,
  type ChangeTaskStatusInput,
  type CreateTaskInput,
  type DeleteChecklistItemInput,
  type RestoreTaskInput,
  type TaskArchiveFilter,
  type TaskAttentionFilter,
  type TaskBoardColumnDTO,
  type TaskBoardFilters,
  type TaskBoardResult,
  type TaskChecklistItemDTO,
  type TaskCommentDTO,
  type TaskCommentPageDTO,
  type TaskDetailOptions,
  type TaskDetailDTO,
  type TaskHistoryAction,
  type TaskHistoryField,
  type TaskHistoryPageDTO,
  type TaskListQuery,
  type TaskListResult,
  type TaskPriority,
  type TaskRepoResult,
  type TaskSort,
  type TaskStatus,
  type TaskSummaryDTO,
  type TaskType,
  type TodayTasksSummaryDTO,
  type ToggleChecklistItemInput,
  type UpdateChecklistItemInput,
  type UpdateTaskInput,
} from "./types"
import {
  AddChecklistItemInputSchema,
  AddTaskCommentInputSchema,
  ChangeTaskStatusInputSchema,
  CreateTaskInputSchema,
  ToggleChecklistItemInputSchema,
  UpdateChecklistItemInputSchema,
  UpdateTaskInputSchema,
  VersionOnlyInputSchema,
  validateWithSchema,
} from "./validation"

type DbOrTx = PrismaClient | Prisma.TransactionClient

type LockedTaskRow = {
  assignedAgent: string | null
  id: string
  ownerId: string
  ticketNumber: bigint
  ticketKey: string
  title: string
  description: string
  type: string
  status: string
  priority: string
  priorityRank: number
  dueDate: string | null
  version: number
  archivedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

type TaskRowWithRelations = {
  assignedAgent: string | null
  id: string
  ticketNumber: bigint
  ticketKey: string
  title: string
  type: string
  status: string
  priority: string
  dueDate: Date | null
  version: number
  archivedAt: Date | null
  createdAt: Date
  updatedAt: Date
  labels: Array<{ label: { name: string } }>
  _count: { comments: number }
}

function assertOwnerId(ownerId: string): void {
  if (typeof ownerId !== "string" || ownerId.trim().length === 0) {
    throw new Error("OWNER_ID_REQUIRED")
  }
}

function clampPage(page: number | undefined): number {
  if (typeof page !== "number" || !Number.isFinite(page)) return 1
  return Math.max(1, Math.trunc(page))
}

function clampPageSize(
  pageSize: number | undefined,
  defaultSize: number,
  maxSize: number
): number {
  if (typeof pageSize !== "number" || !Number.isFinite(pageSize)) {
    return defaultSize
  }
  return Math.min(maxSize, Math.max(1, Math.trunc(pageSize)))
}

function resolveTodayDate(todayDate?: string): string {
  if (todayDate !== undefined) {
    if (!isValidDateOnly(todayDate)) {
      throw new Error("INVALID_TODAY_DATE")
    }
    return todayDate
  }
  return getTodayDateOnly()
}

function toHistoryMetadata(
  raw: Prisma.JsonValue | null
): Record<string, string | boolean | number | null> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const result: Record<string, string | boolean | number | null> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (
      v === null ||
      typeof v === "string" ||
      typeof v === "boolean" ||
      typeof v === "number"
    ) {
      result[k] = v
    }
  }
  return Object.keys(result).length > 0 ? result : null
}

function buildOrderBy(
  sort: TaskSort | undefined
): Prisma.TaskOrderByWithRelationInput[] {
  switch (sort) {
    case "updated_asc":
      return [{ updatedAt: "asc" }, { ticketNumber: "asc" }]
    case "created_desc":
      return [{ createdAt: "desc" }, { ticketNumber: "desc" }]
    case "due_asc":
      return [
        { dueDate: { sort: "asc", nulls: "last" } },
        { ticketNumber: "asc" },
      ]
    case "due_desc":
      return [
        { dueDate: { sort: "desc", nulls: "last" } },
        { ticketNumber: "desc" },
      ]
    case "priority_desc":
      return [{ priorityRank: "desc" }, { ticketNumber: "asc" }]
    case "priority_asc":
      return [{ priorityRank: "asc" }, { ticketNumber: "asc" }]
    case "updated_desc":
    default:
      return [{ updatedAt: "desc" }, { ticketNumber: "desc" }]
  }
}

function buildAttentionConditions(
  attention: TaskAttentionFilter,
  todayDb: Date
): Prisma.TaskWhereInput[] {
  const base: Prisma.TaskWhereInput[] = [{ archivedAt: null }]

  switch (attention) {
    case "overdue":
      base.push({ status: { not: "done" } }, { dueDate: { lt: todayDb } })
      break
    case "today":
      base.push({ status: { not: "done" } }, { dueDate: todayDb })
      break
    case "in_progress":
      base.push(
        { status: "in_progress" },
        { OR: [{ dueDate: null }, { dueDate: { gt: todayDb } }] }
      )
      break
  }

  return base
}

function normalizeFilterArray<T extends string>(
  value: T | T[] | undefined
): T[] {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

function buildTaskWhere(
  ownerId: string,
  query: TaskListQuery,
  todayDate: string
): Prisma.TaskWhereInput {
  const conditions: Prisma.TaskWhereInput[] = [{ ownerId }]
  if (query.assignedAgent)
    conditions.push({ assignedAgent: query.assignedAgent })
  const todayDb = dateOnlyToDbDate(todayDate)

  if (query.attention) {
    conditions.push(...buildAttentionConditions(query.attention, todayDb))
  } else {
    conditions.push(
      query.archive === "archived"
        ? { archivedAt: { not: null } }
        : { archivedAt: null }
    )
  }

  const types = normalizeFilterArray(query.type)
  if (types.length === 1) {
    conditions.push({ type: types[0] })
  } else if (types.length > 1) {
    conditions.push({ type: { in: types } })
  }

  const statuses = normalizeFilterArray(query.status)
  if (statuses.length === 1) {
    conditions.push({ status: statuses[0] })
  } else if (statuses.length > 1) {
    conditions.push({ status: { in: statuses } })
  }

  const priorities = normalizeFilterArray(query.priority)
  if (priorities.length === 1) {
    conditions.push({ priority: priorities[0] })
  } else if (priorities.length > 1) {
    conditions.push({ priority: { in: priorities } })
  }

  if (query.due && query.due !== "all") {
    if (query.due === "overdue") {
      conditions.push({ status: { not: "done" } }, { dueDate: { lt: todayDb } })
    } else if (query.due === "today") {
      conditions.push({ dueDate: todayDb })
    } else if (query.due === "no_due") {
      conditions.push({ dueDate: null })
    }
  }

  const labelFilter = query.label?.trim().toLowerCase()
  if (labelFilter) {
    conditions.push({
      labels: {
        some: {
          label: {
            ownerId,
            nameNormalized: labelFilter,
          },
        },
      },
    })
  }

  const q = query.q?.trim()
  if (q) {
    conditions.push({
      OR: [
        { ticketKey: { contains: q, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
      ],
    })
  }

  return conditions.length === 1 ? conditions[0] : { AND: conditions }
}

async function getChecklistCountsByTaskIds(
  db: DbOrTx,
  taskIds: string[]
): Promise<Map<string, { total: number; done: number }>> {
  const counts = new Map<string, { total: number; done: number }>()
  if (taskIds.length === 0) return counts

  const grouped = await db.taskChecklistItem.groupBy({
    by: ["taskId", "completed"],
    where: { taskId: { in: taskIds } },
    _count: { _all: true },
  })

  for (const row of grouped) {
    const entry = counts.get(row.taskId) ?? { total: 0, done: 0 }
    const count = row._count._all
    entry.total += count
    if (row.completed) {
      entry.done += count
    }
    counts.set(row.taskId, entry)
  }

  return counts
}

function mapSummaryRow(
  row: TaskRowWithRelations,
  checklistCounts: Map<string, { total: number; done: number }>
): TaskSummaryDTO {
  const checklist = checklistCounts.get(row.id) ?? { total: 0, done: 0 }
  return {
    id: row.id,
    ticketNumber: Number(row.ticketNumber),
    ticketKey: row.ticketKey,
    title: row.title,
    assignedAgent: row.assignedAgent,
    type: row.type as TaskType,
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    dueDate: dbDateToDateOnly(row.dueDate),
    labels: row.labels.map((item) => item.label.name),
    version: row.version,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    checklistTotal: checklist.total,
    checklistDone: checklist.done,
    commentCount: row._count.comments,
  }
}

const taskSummarySelect = {
  assignedAgent: true,
  id: true,
  ticketNumber: true,
  ticketKey: true,
  title: true,
  type: true,
  status: true,
  priority: true,
  dueDate: true,
  version: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  labels: {
    orderBy: { position: "asc" as const },
    select: {
      label: {
        select: { name: true },
      },
    },
  },
  _count: {
    select: { comments: true },
  },
} satisfies Prisma.TaskSelect

async function lockTaskForUpdate(
  tx: Prisma.TransactionClient,
  ownerId: string,
  taskId: string
): Promise<LockedTaskRow | null> {
  if (!taskId) return null
  const rows = await tx.$queryRaw<LockedTaskRow[]>`
    SELECT
      id,
      owner_id AS "ownerId",
      assigned_agent AS "assignedAgent",
      ticket_number AS "ticketNumber",
      ticket_key AS "ticketKey",
      title,
      description,
      type,
      status,
      priority,
      priority_rank AS "priorityRank",
      to_char(due_date, 'YYYY-MM-DD') AS "dueDate",
      version,
      archived_at AS "archivedAt",
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM tasks
    WHERE id = ${taskId} AND owner_id = ${ownerId}
    FOR UPDATE
  `
  return rows[0] ?? null
}

async function syncTicketLabels(
  tx: Prisma.TransactionClient,
  ownerId: string,
  taskId: string,
  labels: string[]
): Promise<string[]> {
  await tx.taskTicketLabel.deleteMany({ where: { taskId } })
  if (labels.length === 0) return []

  const sortedForUpsert = [...labels].sort((a, b) =>
    a.toLowerCase().localeCompare(b.toLowerCase())
  )
  const idByNormalized = new Map<string, { id: string; name: string }>()

  for (const labelName of sortedForUpsert) {
    const normalized = labelName.toLowerCase()
    const rows = await tx.$queryRaw<Array<{ id: string; name: string }>>`
      INSERT INTO task_labels (id, owner_id, name, name_normalized, created_at)
      VALUES (${randomUUID()}, ${ownerId}, ${labelName}, ${normalized}, now())
      ON CONFLICT (owner_id, name_normalized)
      DO UPDATE SET name = task_labels.name
      RETURNING id, name
    `
    idByNormalized.set(normalized, rows[0])
  }

  const attachedNames: string[] = []
  for (let position = 0; position < labels.length; position++) {
    const entry = idByNormalized.get(labels[position].toLowerCase())!
    attachedNames.push(entry.name)
    await tx.taskTicketLabel.create({
      data: {
        taskId,
        labelId: entry.id,
        position,
      },
    })
  }

  return attachedNames
}

async function recordHistory(
  tx: Prisma.TransactionClient,
  entries: Array<{
    taskId: string
    actorId: string
    action: TaskHistoryAction
    field?: TaskHistoryField | null
    oldValue?: string | null
    newValue?: string | null
    metadata?: Prisma.InputJsonValue
  }>
): Promise<void> {
  if (entries.length === 0) return
  await tx.taskHistory.createMany({
    data: entries.map((entry) => ({
      taskId: entry.taskId,
      actorId: entry.actorId,
      action: entry.action,
      field: entry.field ?? null,
      oldValue: entry.oldValue ?? null,
      newValue: entry.newValue ?? null,
      metadata: entry.metadata ?? undefined,
    })),
  })
}

async function readTaskHistoryPage(
  db: DbOrTx,
  taskId: string,
  page: number,
  pageSize: number
): Promise<TaskHistoryPageDTO> {
  const safePage = clampPage(page)
  const safePageSize = clampPageSize(
    pageSize,
    TASK_HISTORY_DEFAULT_PAGE_SIZE,
    TASK_HISTORY_MAX_PAGE_SIZE
  )

  const total = await db.taskHistory.count({ where: { taskId } })
  const totalPages = Math.max(1, Math.ceil(total / safePageSize))
  const rows = await db.taskHistory.findMany({
    where: { taskId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
    select: {
      id: true,
      taskId: true,
      actorId: true,
      action: true,
      field: true,
      oldValue: true,
      newValue: true,
      metadata: true,
      createdAt: true,
      actor: { select: { name: true } },
    },
  })

  return {
    items: rows.map((row) => ({
      id: row.id,
      taskId: row.taskId,
      actorId: row.actorId,
      actorName: row.actor.name,
      action: row.action as TaskHistoryAction,
      field: (row.field as TaskHistoryField | null) ?? null,
      oldValue: row.oldValue,
      newValue: row.newValue,
      metadata: toHistoryMetadata(row.metadata),
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  }
}

async function readTaskCommentPage(
  db: DbOrTx,
  taskId: string,
  page: number,
  pageSize: number
): Promise<TaskCommentPageDTO> {
  const safePage = clampPage(page)
  const safePageSize = clampPageSize(
    pageSize,
    TASK_COMMENT_DEFAULT_PAGE_SIZE,
    TASK_COMMENT_MAX_PAGE_SIZE
  )
  const total = await db.taskComment.count({ where: { taskId } })
  const rows = await db.taskComment.findMany({
    where: { taskId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
    select: {
      id: true,
      taskId: true,
      authorId: true,
      body: true,
      createdAt: true,
      author: { select: { name: true } },
    },
  })
  return {
    items: rows.map((comment) => ({
      id: comment.id,
      taskId: comment.taskId,
      authorId: comment.authorId,
      authorName: comment.author.name,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
    })),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages: Math.max(1, Math.ceil(total / safePageSize)),
  }
}

export async function listTaskComments(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  page = 1,
  pageSize = TASK_COMMENT_DEFAULT_PAGE_SIZE
): Promise<TaskCommentPageDTO | null> {
  assertOwnerId(ownerId)
  if (!taskId) return null
  const exists = await db.task.findFirst({
    where: { id: taskId, ownerId },
    select: { id: true },
  })
  if (!exists) return null
  return await readTaskCommentPage(db, taskId, page, pageSize)
}

async function readTaskDetailSequential(
  db: DbOrTx,
  ownerId: string,
  where: { id: string } | { ticketKey: string },
  options?: TaskDetailOptions
): Promise<TaskDetailDTO | null> {
  const task = await db.task.findFirst({
    where: { ...where, ownerId },
    select: {
      id: true,
      ownerId: true,
      ticketNumber: true,
      ticketKey: true,
      title: true,
      description: true,
      assignedAgent: true,
      type: true,
      status: true,
      priority: true,
      dueDate: true,
      version: true,
      archivedAt: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: { name: true } },
    },
  })

  if (!task) return null

  const labelRows = await db.taskTicketLabel.findMany({
    where: { taskId: task.id },
    orderBy: { position: "asc" },
    select: { label: { select: { name: true } } },
  })

  const checklistRows = await db.taskChecklistItem.findMany({
    where: { taskId: task.id },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      taskId: true,
      title: true,
      completed: true,
      position: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  const commentsPage = await readTaskCommentPage(
    db,
    task.id,
    options?.commentPage ?? 1,
    options?.commentPageSize ?? TASK_COMMENT_DEFAULT_PAGE_SIZE
  )

  const history = await readTaskHistoryPage(
    db,
    task.id,
    options?.historyPage ?? 1,
    options?.historyPageSize ?? TASK_HISTORY_DEFAULT_PAGE_SIZE
  )

  const checklist: TaskChecklistItemDTO[] = checklistRows.map((item) => ({
    id: item.id,
    taskId: item.taskId,
    title: item.title,
    completed: item.completed,
    position: item.position,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }))

  const checklistDone = checklist.reduce(
    (acc, item) => acc + (item.completed ? 1 : 0),
    0
  )

  return {
    id: task.id,
    ownerId: task.ownerId,
    ownerName: task.owner.name,
    ticketNumber: Number(task.ticketNumber),
    ticketKey: task.ticketKey,
    title: task.title,
    description: task.description,
    assignedAgent: task.assignedAgent,
    type: task.type as TaskType,
    status: task.status as TaskStatus,
    priority: task.priority as TaskPriority,
    dueDate: dbDateToDateOnly(task.dueDate),
    labels: labelRows.map((r) => r.label.name),
    version: task.version,
    archivedAt: task.archivedAt ? task.archivedAt.toISOString() : null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    checklistTotal: checklist.length,
    checklistDone,
    commentCount: commentsPage.total,
    checklist,
    comments: commentsPage.items,
    commentsPagination: {
      total: commentsPage.total,
      page: commentsPage.page,
      pageSize: commentsPage.pageSize,
      totalPages: commentsPage.totalPages,
    },
    history,
  }
}

export async function createTask(
  db: PrismaClient,
  ownerId: string,
  input: CreateTaskInput
): Promise<TaskRepoResult<TaskDetailDTO>> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(CreateTaskInputSchema, input)
  if (!parsed.ok) return parsed

  const data = parsed.data
  const detail = await db.$transaction(async (tx) => {
    const seqRows = await tx.$queryRaw<Array<{ nextNumber: bigint }>>`
      SELECT nextval(pg_get_serial_sequence('tasks', 'ticket_number')) AS "nextNumber"
    `
    const ticketNumber = seqRows[0].nextNumber
    const ticketKey = formatTicketKey(ticketNumber)

    const created = await tx.task.create({
      data: {
        ownerId,
        ticketNumber,
        ticketKey,
        title: data.title,
        description: data.description,
        assignedAgent: data.assignedAgent,
        type: data.type,
        status: data.status,
        priority: data.priority,
        priorityRank: TASK_PRIORITY_RANK[data.priority],
        dueDate: data.dueDate ? dateOnlyToDbDate(data.dueDate) : null,
        version: 1,
      },
      select: { id: true },
    })

    if (data.labels.length > 0) {
      await syncTicketLabels(tx, ownerId, created.id, data.labels)
    }

    await recordHistory(tx, [
      {
        taskId: created.id,
        actorId: ownerId,
        action: "created",
        newValue: data.status,
      },
    ])

    return (await readTaskDetailSequential(tx, ownerId, { id: created.id }))!
  })

  return { ok: true, data: detail }
}

export async function getTaskById(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  options?: TaskDetailOptions
): Promise<TaskDetailDTO | null> {
  assertOwnerId(ownerId)
  if (typeof taskId !== "string" || taskId.trim().length === 0) return null
  return await readTaskDetailSequential(db, ownerId, { id: taskId }, options)
}

export async function getTaskByKey(
  db: PrismaClient,
  ownerId: string,
  ticketKey: string,
  options?: TaskDetailOptions
): Promise<TaskDetailDTO | null> {
  assertOwnerId(ownerId)
  const normalizedKey = normalizeTicketKey(ticketKey)
  if (!normalizedKey) return null
  return await readTaskDetailSequential(
    db,
    ownerId,
    { ticketKey: normalizedKey },
    options
  )
}

export async function listTasks(
  db: PrismaClient,
  ownerId: string,
  query: TaskListQuery = {}
): Promise<TaskListResult> {
  assertOwnerId(ownerId)

  const todayDate = resolveTodayDate(query.todayDate)
  const page = clampPage(query.page)
  const pageSize = clampPageSize(
    query.pageSize,
    TASK_LIST_DEFAULT_PAGE_SIZE,
    TASK_LIST_MAX_PAGE_SIZE
  )
  const where = buildTaskWhere(ownerId, query, todayDate)
  const orderBy = buildOrderBy(query.sort)

  const total = await db.task.count({ where })
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  if (total === 0) {
    return { items: [], total: 0, page, pageSize, totalPages }
  }

  const rows = await db.task.findMany({
    where,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: taskSummarySelect,
  })

  const checklistCounts = await getChecklistCountsByTaskIds(
    db,
    rows.map((r) => r.id)
  )

  return {
    items: rows.map((r) => mapSummaryRow(r, checklistCounts)),
    total,
    page,
    pageSize,
    totalPages,
  }
}

export async function listTaskLabels(
  db: PrismaClient,
  ownerId: string,
  options?: { archive?: TaskArchiveFilter }
): Promise<string[]> {
  assertOwnerId(ownerId)

  const archiveWhere: Prisma.TaskWhereInput =
    options?.archive === "archived"
      ? { archivedAt: { not: null } }
      : { archivedAt: null }

  const rows = await db.taskLabel.findMany({
    where: {
      ownerId,
      tickets: {
        some: {
          task: {
            ownerId,
            ...archiveWhere,
          },
        },
      },
    },
    orderBy: [{ name: "asc" }],
    select: { name: true },
  })

  return rows.map((row) => row.name)
}

export async function listTaskBoardColumn(
  db: PrismaClient,
  ownerId: string,
  status: TaskStatus,
  filters: TaskBoardFilters = {},
  page = 1,
  pageSize = TASK_BOARD_DEFAULT_PAGE_SIZE
): Promise<TaskBoardColumnDTO> {
  assertOwnerId(ownerId)

  const safePage = clampPage(page)
  const safePageSize = clampPageSize(
    pageSize,
    TASK_BOARD_DEFAULT_PAGE_SIZE,
    TASK_BOARD_MAX_PAGE_SIZE
  )

  const allowedStatuses = normalizeFilterArray(filters.status)
  if (allowedStatuses.length > 0 && !allowedStatuses.includes(status)) {
    return {
      status,
      items: [],
      total: 0,
      page: safePage,
      pageSize: safePageSize,
      hasMore: false,
    }
  }

  const result = await listTasks(db, ownerId, {
    ...filters,
    status,
    archive: "active",
    page: safePage,
    pageSize: safePageSize,
  })

  return {
    status,
    items: result.items,
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    hasMore: result.page * result.pageSize < result.total,
  }
}

export async function getTaskBoard(
  db: PrismaClient,
  ownerId: string,
  filters: TaskBoardFilters = {},
  pageSize = TASK_BOARD_DEFAULT_PAGE_SIZE
): Promise<TaskBoardResult> {
  assertOwnerId(ownerId)

  const columns = {} as Record<TaskStatus, TaskBoardColumnDTO>
  for (const status of TASK_STATUSES) {
    columns[status] = await listTaskBoardColumn(
      db,
      ownerId,
      status,
      filters,
      1,
      pageSize
    )
  }

  return { columns }
}

export async function getTodayTasksSummary(
  db: PrismaClient,
  ownerId: string,
  options?: { todayDate?: string; now?: Date; limit?: number }
): Promise<TodayTasksSummaryDTO> {
  assertOwnerId(ownerId)

  const todayDate = options?.todayDate
    ? resolveTodayDate(options.todayDate)
    : getTodayDateOnly(options?.now)
  const todayDb = dateOnlyToDbDate(todayDate)
  const limit = clampPageSize(
    options?.limit,
    TASK_HOME_GROUP_LIMIT,
    TASK_HOME_GROUP_LIMIT
  )

  const anyTicket = await db.task.findFirst({
    where: { ownerId },
    select: { id: true },
  })
  const hasAnyTickets = Boolean(anyTicket)

  if (!hasAnyTickets) {
    return {
      todayDate,
      hasAnyTickets: false,
      overdue: { items: [], total: 0 },
      today: { items: [], total: 0 },
      inProgress: { items: [], total: 0 },
    }
  }

  const overdueWhere: Prisma.TaskWhereInput = {
    AND: [{ ownerId }, ...buildAttentionConditions("overdue", todayDb)],
  }
  const todayWhere: Prisma.TaskWhereInput = {
    AND: [{ ownerId }, ...buildAttentionConditions("today", todayDb)],
  }
  const inProgressWhere: Prisma.TaskWhereInput = {
    AND: [{ ownerId }, ...buildAttentionConditions("in_progress", todayDb)],
  }

  const overdueTotal = await db.task.count({ where: overdueWhere })
  const overdueRows =
    overdueTotal > 0
      ? await db.task.findMany({
          where: overdueWhere,
          orderBy: [{ dueDate: "asc" }, { ticketNumber: "asc" }],
          take: limit,
          select: taskSummarySelect,
        })
      : []

  const todayTotal = await db.task.count({ where: todayWhere })
  const todayRows =
    todayTotal > 0
      ? await db.task.findMany({
          where: todayWhere,
          orderBy: [{ priorityRank: "desc" }, { ticketNumber: "asc" }],
          take: limit,
          select: taskSummarySelect,
        })
      : []

  const inProgressTotal = await db.task.count({ where: inProgressWhere })
  const inProgressRows =
    inProgressTotal > 0
      ? await db.task.findMany({
          where: inProgressWhere,
          orderBy: [{ updatedAt: "desc" }, { ticketNumber: "asc" }],
          take: limit,
          select: taskSummarySelect,
        })
      : []

  const allIds = [...overdueRows, ...todayRows, ...inProgressRows].map(
    (row) => row.id
  )
  const checklistCounts = await getChecklistCountsByTaskIds(db, allIds)

  return {
    todayDate,
    hasAnyTickets: true,
    overdue: {
      items: overdueRows.map((r) => mapSummaryRow(r, checklistCounts)),
      total: overdueTotal,
    },
    today: {
      items: todayRows.map((r) => mapSummaryRow(r, checklistCounts)),
      total: todayTotal,
    },
    inProgress: {
      items: inProgressRows.map((r) => mapSummaryRow(r, checklistCounts)),
      total: inProgressTotal,
    },
  }
}

export async function listTaskHistory(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  page = 1,
  pageSize = TASK_HISTORY_DEFAULT_PAGE_SIZE
): Promise<TaskHistoryPageDTO | null> {
  assertOwnerId(ownerId)
  if (!taskId) return null

  const exists = await db.task.findFirst({
    where: { id: taskId, ownerId },
    select: { id: true },
  })
  if (!exists) return null

  return await readTaskHistoryPage(db, taskId, page, pageSize)
}

export async function updateTask(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  input: UpdateTaskInput,
  claimAgent?: string,
  executorAgent?: string,
  requireInReviewForDone?: boolean
): Promise<TaskRepoResult<TaskDetailDTO>> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(UpdateTaskInputSchema, input)
  if (!parsed.ok) return parsed

  const next = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (
      executorAgent &&
      (task.assignedAgent !== executorAgent || task.status !== "in_progress")
    )
      return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== next.expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    if (
      requireInReviewForDone &&
      next.status === "done" &&
      task.status !== "in_review"
    ) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "NOT_READY",
        currentVersion: task.version,
      }
    }

    if (
      claimAgent &&
      (task.status !== "to_do" ||
        task.assignedAgent !== claimAgent ||
        !task.description.trim())
    ) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "NOT_READY",
        currentVersion: task.version,
      }
    }

    const currentLabelRows = await tx.taskTicketLabel.findMany({
      where: { taskId },
      orderBy: { position: "asc" },
      select: { label: { select: { name: true } } },
    })
    const currentLabels = currentLabelRows.map((r) => r.label.name)

    const updateData: Prisma.TaskUpdateInput = {}
    const historyEntries: Array<{
      taskId: string
      actorId: string
      action: TaskHistoryAction
      field?: TaskHistoryField
      oldValue?: string | null
      newValue?: string | null
      metadata?: Prisma.InputJsonValue
    }> = []

    if (next.title !== undefined && next.title !== task.title) {
      updateData.title = next.title
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "title",
        oldValue: task.title,
        newValue: next.title,
      })
    }

    if (
      next.description !== undefined &&
      next.description !== task.description
    ) {
      updateData.description = next.description
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "description",
        oldValue: null,
        newValue: null,
      })
    }

    if (
      next.assignedAgent !== undefined &&
      next.assignedAgent !== task.assignedAgent
    ) {
      updateData.assignedAgent = next.assignedAgent
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "assignedAgent",
        oldValue: task.assignedAgent,
        newValue: next.assignedAgent,
        metadata: {
          executorAgent: task.assignedAgent,
          agent: next.assignedAgent,
        },
      })
    }

    if (next.type !== undefined && next.type !== task.type) {
      updateData.type = next.type
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "type",
        oldValue: task.type,
        newValue: next.type,
      })
    }

    if (next.status !== undefined && next.status !== task.status) {
      updateData.status = next.status
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "status",
        oldValue: task.status,
        newValue: next.status,
        metadata: {
          agent: claimAgent ?? executorAgent ?? task.assignedAgent,
        },
      })
    }

    if (next.priority !== undefined && next.priority !== task.priority) {
      updateData.priority = next.priority
      updateData.priorityRank = TASK_PRIORITY_RANK[next.priority]
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "priority",
        oldValue: task.priority,
        newValue: next.priority,
      })
    }

    if (next.dueDate !== undefined && next.dueDate !== task.dueDate) {
      updateData.dueDate = next.dueDate ? dateOnlyToDbDate(next.dueDate) : null
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "dueDate",
        oldValue: task.dueDate,
        newValue: next.dueDate,
      })
    }

    let labelsChanged = false
    if (next.labels !== undefined) {
      const sameLength = next.labels.length === currentLabels.length
      const sameOrder =
        sameLength &&
        next.labels.every(
          (val, idx) => val.toLowerCase() === currentLabels[idx].toLowerCase()
        )
      if (!sameOrder) {
        labelsChanged = true
      }
    }

    if (historyEntries.length === 0 && !labelsChanged) {
      const detail = (await readTaskDetailSequential(tx, ownerId, {
        id: taskId,
      }))!
      return { ok: true, data: detail }
    }

    if (labelsChanged && next.labels !== undefined) {
      const attachedNames = await syncTicketLabels(
        tx,
        ownerId,
        taskId,
        next.labels
      )
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "labels",
        oldValue: currentLabels.length > 0 ? currentLabels.join(", ") : null,
        newValue: attachedNames.length > 0 ? attachedNames.join(", ") : null,
      })
    }

    await tx.task.update({
      where: { id: taskId },
      data: {
        ...updateData,
        version: { increment: 1 },
      },
      select: { id: true },
    })

    await recordHistory(tx, historyEntries)

    const detail = (await readTaskDetailSequential(tx, ownerId, {
      id: taskId,
    }))!
    return { ok: true, data: detail }
  })
}

export async function changeTaskStatus(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  input: ChangeTaskStatusInput
): Promise<TaskRepoResult<TaskSummaryDTO>> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(ChangeTaskStatusInputSchema, input)
  if (!parsed.ok) return parsed

  const { status: nextStatus, expectedVersion } = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    if (task.status !== nextStatus) {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: nextStatus,
          version: { increment: 1 },
        },
        select: { id: true },
      })

      await recordHistory(tx, [
        {
          taskId,
          actorId: ownerId,
          action: "field_changed",
          field: "status",
          oldValue: task.status,
          newValue: nextStatus,
        },
      ])
    }

    const updated = await tx.task.findFirstOrThrow({
      where: { id: taskId, ownerId },
      select: taskSummarySelect,
    })
    const checklistCounts = await getChecklistCountsByTaskIds(tx, [taskId])

    return { ok: true, data: mapSummaryRow(updated, checklistCounts) }
  })
}

export async function archiveTask(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  input: ArchiveTaskInput
): Promise<TaskRepoResult<TaskDetailDTO>> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(VersionOnlyInputSchema, input)
  if (!parsed.ok) return parsed

  const { expectedVersion } = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    await tx.task.update({
      where: { id: taskId },
      data: {
        archivedAt: new Date(),
        version: { increment: 1 },
      },
      select: { id: true },
    })

    await recordHistory(tx, [
      {
        taskId,
        actorId: ownerId,
        action: "archived",
      },
    ])

    const detail = (await readTaskDetailSequential(tx, ownerId, {
      id: taskId,
    }))!
    return { ok: true, data: detail }
  })
}

export async function restoreTask(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  input: RestoreTaskInput
): Promise<TaskRepoResult<TaskDetailDTO>> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(VersionOnlyInputSchema, input)
  if (!parsed.ok) return parsed

  const { expectedVersion } = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt === null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "NOT_ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    await tx.task.update({
      where: { id: taskId },
      data: {
        archivedAt: null,
        version: { increment: 1 },
      },
      select: { id: true },
    })

    await recordHistory(tx, [
      {
        taskId,
        actorId: ownerId,
        action: "restored",
      },
    ])

    const detail = (await readTaskDetailSequential(tx, ownerId, {
      id: taskId,
    }))!
    return { ok: true, data: detail }
  })
}

export async function addChecklistItem(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  input: AddChecklistItemInput
): Promise<
  TaskRepoResult<{
    item: TaskChecklistItemDTO
    version: number
    updatedAt: string
  }>
> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(AddChecklistItemInputSchema, input)
  if (!parsed.ok) return parsed

  const { title, expectedVersion } = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    const currentCount = await tx.taskChecklistItem.count({ where: { taskId } })
    if (currentCount >= TASK_CHECKLIST_MAX_ITEMS) {
      return {
        ok: false,
        code: "VALIDATION",
        message: "CHECKLIST_LIMIT_REACHED",
        fieldErrors: { title: "CHECKLIST_LIMIT_REACHED" },
      }
    }

    const agg = await tx.taskChecklistItem.aggregate({
      where: { taskId },
      _max: { position: true },
    })
    const nextPosition = (agg._max.position ?? -1) + 1

    const item = await tx.taskChecklistItem.create({
      data: {
        taskId,
        title,
        completed: false,
        position: nextPosition,
      },
    })

    const updatedTask = await tx.task.update({
      where: { id: taskId },
      data: { version: { increment: 1 } },
      select: { version: true, updatedAt: true },
    })

    await recordHistory(tx, [
      {
        taskId,
        actorId: ownerId,
        action: "checklist_added",
        newValue: item.title,
        metadata: { itemId: item.id },
      },
    ])

    return {
      ok: true,
      data: {
        item: {
          id: item.id,
          taskId: item.taskId,
          title: item.title,
          completed: item.completed,
          position: item.position,
          createdAt: item.createdAt.toISOString(),
          updatedAt: item.updatedAt.toISOString(),
        },
        version: updatedTask.version,
        updatedAt: updatedTask.updatedAt.toISOString(),
      },
    }
  })
}

export async function updateChecklistItem(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  itemId: string,
  input: UpdateChecklistItemInput
): Promise<
  TaskRepoResult<{
    item: TaskChecklistItemDTO
    version: number
    updatedAt: string
  }>
> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(UpdateChecklistItemInputSchema, input)
  if (!parsed.ok) return parsed

  const { title, completed, expectedVersion } = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    const existing = await tx.taskChecklistItem.findFirst({
      where: { id: itemId, taskId },
    })
    if (!existing) return { ok: false, code: "NOT_FOUND" }

    const titleChanged = title !== undefined && title !== existing.title
    const completedChanged =
      completed !== undefined && completed !== existing.completed

    if (!titleChanged && !completedChanged) {
      return {
        ok: true,
        data: {
          item: {
            id: existing.id,
            taskId: existing.taskId,
            title: existing.title,
            completed: existing.completed,
            position: existing.position,
            createdAt: existing.createdAt.toISOString(),
            updatedAt: existing.updatedAt.toISOString(),
          },
          version: task.version,
          updatedAt: task.updatedAt.toISOString(),
        },
      }
    }

    const updatedItem = await tx.taskChecklistItem.update({
      where: { id: existing.id },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(completed !== undefined ? { completed } : {}),
      },
    })

    const updatedTask = await tx.task.update({
      where: { id: taskId },
      data: { version: { increment: 1 } },
      select: { version: true, updatedAt: true },
    })

    const historyEntries: Array<{
      taskId: string
      actorId: string
      action: TaskHistoryAction
      oldValue?: string | null
      newValue?: string | null
      metadata?: Prisma.InputJsonValue
    }> = []

    if (titleChanged) {
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "checklist_updated",
        oldValue: existing.title,
        newValue: updatedItem.title,
        metadata: { itemId: updatedItem.id },
      })
    }

    if (completedChanged) {
      historyEntries.push({
        taskId,
        actorId: ownerId,
        action: "checklist_toggled",
        oldValue: String(existing.completed),
        newValue: String(updatedItem.completed),
        metadata: { itemId: updatedItem.id, title: updatedItem.title },
      })
    }

    await recordHistory(tx, historyEntries)

    return {
      ok: true,
      data: {
        item: {
          id: updatedItem.id,
          taskId: updatedItem.taskId,
          title: updatedItem.title,
          completed: updatedItem.completed,
          position: updatedItem.position,
          createdAt: updatedItem.createdAt.toISOString(),
          updatedAt: updatedItem.updatedAt.toISOString(),
        },
        version: updatedTask.version,
        updatedAt: updatedTask.updatedAt.toISOString(),
      },
    }
  })
}

export async function toggleChecklistItem(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  itemId: string,
  input: ToggleChecklistItemInput
): Promise<
  TaskRepoResult<{
    item: TaskChecklistItemDTO
    version: number
    updatedAt: string
  }>
> {
  const parsed = validateWithSchema(ToggleChecklistItemInputSchema, input)
  if (!parsed.ok) return parsed

  return await updateChecklistItem(db, ownerId, taskId, itemId, {
    completed: parsed.data.completed,
    expectedVersion: parsed.data.expectedVersion,
  })
}

export async function deleteChecklistItem(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  itemId: string,
  input: DeleteChecklistItemInput
): Promise<
  TaskRepoResult<{
    deletedId: string
    version: number
    updatedAt: string
  }>
> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(VersionOnlyInputSchema, input)
  if (!parsed.ok) return parsed

  const { expectedVersion } = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    const existing = await tx.taskChecklistItem.findFirst({
      where: { id: itemId, taskId },
      select: { id: true, title: true },
    })
    if (!existing) return { ok: false, code: "NOT_FOUND" }

    await tx.taskChecklistItem.delete({ where: { id: existing.id } })

    const updatedTask = await tx.task.update({
      where: { id: taskId },
      data: { version: { increment: 1 } },
      select: { version: true, updatedAt: true },
    })

    await recordHistory(tx, [
      {
        taskId,
        actorId: ownerId,
        action: "checklist_deleted",
        oldValue: existing.title,
        metadata: { itemId: existing.id },
      },
    ])

    return {
      ok: true,
      data: {
        deletedId: existing.id,
        version: updatedTask.version,
        updatedAt: updatedTask.updatedAt.toISOString(),
      },
    }
  })
}

export async function addTaskComment(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  input: AddTaskCommentInput,
  executorAgent?: string
): Promise<
  TaskRepoResult<{
    comment: TaskCommentDTO
    version: number
    updatedAt: string
  }>
> {
  assertOwnerId(ownerId)

  const parsed = validateWithSchema(AddTaskCommentInputSchema, input)
  if (!parsed.ok) return parsed

  const { body, expectedVersion } = parsed.data

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (
      executorAgent &&
      (task.assignedAgent !== executorAgent || task.status !== "in_progress")
    )
      return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }

    const author = await tx.user.findUniqueOrThrow({
      where: { id: ownerId },
      select: { name: true },
    })

    const created = await tx.taskComment.create({
      data: {
        taskId,
        authorId: ownerId,
        body,
      },
    })

    const updatedTask = await tx.task.update({
      where: { id: taskId },
      data: { version: { increment: 1 } },
      select: { version: true, updatedAt: true },
    })

    await recordHistory(tx, [
      {
        taskId,
        actorId: ownerId,
        action: "comment_added",
        metadata: { commentId: created.id },
      },
    ])

    return {
      ok: true,
      data: {
        comment: {
          id: created.id,
          taskId: created.taskId,
          authorId: created.authorId,
          authorName: author.name,
          body: created.body,
          createdAt: created.createdAt.toISOString(),
        },
        version: updatedTask.version,
        updatedAt: updatedTask.updatedAt.toISOString(),
      },
    }
  })
}

export async function determineExecutorFromHistory(
  db: DbOrTx,
  taskId: string
): Promise<string | null> {
  const historyEntries = await db.taskHistory.findMany({
    where: { taskId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  })

  // 1. Kiểm tra entry chuyển assignedAgent gần nhất khi reviewer nhận review
  for (const entry of historyEntries) {
    if (entry.field === "assignedAgent" && entry.oldValue && entry.oldValue.trim()) {
      const meta = toHistoryMetadata(entry.metadata)
      if (
        meta?.executorAgent &&
        typeof meta.executorAgent === "string" &&
        meta.executorAgent.trim()
      ) {
        return meta.executorAgent.trim()
      }
      if (entry.oldValue.trim() !== entry.newValue?.trim()) {
        return entry.oldValue.trim()
      }
    }
  }

  // 2. Kiểm tra entry chuyển status sang in_review gần nhất
  for (const entry of historyEntries) {
    if (entry.field === "status" && entry.newValue === "in_review") {
      const meta = toHistoryMetadata(entry.metadata)
      if (meta?.agent && typeof meta.agent === "string" && meta.agent.trim()) {
        return meta.agent.trim()
      }
    }
  }

  // 3. Kiểm tra entry chuyển status sang in_progress (claim) gần nhất
  for (const entry of historyEntries) {
    if (entry.field === "status" && entry.newValue === "in_progress") {
      const meta = toHistoryMetadata(entry.metadata)
      if (meta?.agent && typeof meta.agent === "string" && meta.agent.trim()) {
        return meta.agent.trim()
      }
    }
  }

  return null
}

export async function claimTaskReview(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  reviewerAgent: string,
  expectedVersion: number
): Promise<TaskRepoResult<TaskDetailDTO>> {
  assertOwnerId(ownerId)
  if (!reviewerAgent || !reviewerAgent.trim()) {
    return { ok: false, code: "VALIDATION", message: "REVIEWER_AGENT_REQUIRED" }
  }

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }
    if (task.status !== "in_review") {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "NOT_READY",
        currentVersion: task.version,
      }
    }

    if (task.assignedAgent === reviewerAgent) {
      const detail = (await readTaskDetailSequential(tx, ownerId, {
        id: taskId,
      }))!
      return { ok: true, data: detail }
    }

    const previousAssignee = task.assignedAgent

    await tx.task.update({
      where: { id: taskId },
      data: {
        assignedAgent: reviewerAgent,
        version: { increment: 1 },
      },
      select: { id: true },
    })

    await recordHistory(tx, [
      {
        taskId,
        actorId: ownerId,
        action: "field_changed",
        field: "assignedAgent",
        oldValue: previousAssignee,
        newValue: reviewerAgent,
        metadata: {
          role: "reviewer",
          agent: reviewerAgent,
          executorAgent: previousAssignee,
          actionType: "review_claimed",
        },
      },
    ])

    const detail = (await readTaskDetailSequential(tx, ownerId, {
      id: taskId,
    }))!
    return { ok: true, data: detail }
  })
}

export type CompleteTaskReviewInput = {
  outcome: "approved" | "rejected"
  reviewerAgent: string
  expectedVersion: number
  comment?: string
  reassignTo?: string
}

export async function completeTaskReview(
  db: PrismaClient,
  ownerId: string,
  taskId: string,
  input: CompleteTaskReviewInput
): Promise<TaskRepoResult<TaskDetailDTO>> {
  assertOwnerId(ownerId)
  const { outcome, reviewerAgent, expectedVersion, comment, reassignTo } = input

  if (!reviewerAgent || !reviewerAgent.trim()) {
    return { ok: false, code: "VALIDATION", message: "REVIEWER_AGENT_REQUIRED" }
  }

  if (outcome === "rejected" && (!comment || !comment.trim())) {
    return {
      ok: false,
      code: "VALIDATION",
      message: "REVIEW_REASON_REQUIRED",
    }
  }

  return await db.$transaction(async (tx) => {
    const task = await lockTaskForUpdate(tx, ownerId, taskId)
    if (!task) return { ok: false, code: "NOT_FOUND" }
    if (task.archivedAt !== null) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: task.version,
      }
    }
    if (task.version !== expectedVersion) {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: task.version,
      }
    }
    if (task.status !== "in_review") {
      return {
        ok: false,
        code: "CONFLICT",
        reason: "NOT_READY",
        currentVersion: task.version,
      }
    }

    if (outcome === "approved") {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "done",
          assignedAgent: reviewerAgent,
          version: { increment: 1 },
        },
        select: { id: true },
      })

      const historyEntries: Array<{
        taskId: string
        actorId: string
        action: TaskHistoryAction
        field?: TaskHistoryField
        oldValue?: string | null
        newValue?: string | null
        metadata?: Prisma.InputJsonValue
      }> = [
        {
          taskId,
          actorId: ownerId,
          action: "field_changed",
          field: "status",
          oldValue: "in_review",
          newValue: "done",
          metadata: {
            role: "reviewer",
            agent: reviewerAgent,
            outcome: "approved",
          },
        },
      ]

      if (task.assignedAgent !== reviewerAgent) {
        historyEntries.push({
          taskId,
          actorId: ownerId,
          action: "field_changed",
          field: "assignedAgent",
          oldValue: task.assignedAgent,
          newValue: reviewerAgent,
          metadata: {
            role: "reviewer",
            agent: reviewerAgent,
          },
        })
      }

      if (comment && comment.trim()) {
        const commentRecord = await tx.taskComment.create({
          data: {
            taskId,
            authorId: ownerId,
            body: comment.startsWith(`[${reviewerAgent}`)
              ? comment.trim()
              : `[${reviewerAgent} review: approved]\n${comment.trim()}`,
          },
        })
        historyEntries.push({
          taskId,
          actorId: ownerId,
          action: "comment_added",
          metadata: { commentId: commentRecord.id, agent: reviewerAgent },
        })
      }

      await recordHistory(tx, historyEntries)

      const detail = (await readTaskDetailSequential(tx, ownerId, {
        id: taskId,
      }))!
      return { ok: true, data: detail }
    } else {
      let targetExecutor = reassignTo?.trim()
      if (!targetExecutor) {
        targetExecutor =
          (await determineExecutorFromHistory(tx, taskId)) ?? undefined
      }

      if (!targetExecutor) {
        return {
          ok: false,
          code: "CONFLICT",
          reason: "NOT_READY",
          message: "EXECUTOR_NOT_DETERMINED",
          currentVersion: task.version,
        }
      }

      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "to_do",
          assignedAgent: targetExecutor,
          version: { increment: 1 },
        },
        select: { id: true },
      })

      const feedbackBody = comment!.startsWith(`[${reviewerAgent}`)
        ? comment!.trim()
        : `[${reviewerAgent} review: changes requested]\n${comment!.trim()}`

      const commentRecord = await tx.taskComment.create({
        data: {
          taskId,
          authorId: ownerId,
          body: feedbackBody,
        },
      })

      await recordHistory(tx, [
        {
          taskId,
          actorId: ownerId,
          action: "field_changed",
          field: "status",
          oldValue: "in_review",
          newValue: "to_do",
          metadata: {
            role: "reviewer",
            agent: reviewerAgent,
            outcome: "rejected",
          },
        },
        {
          taskId,
          actorId: ownerId,
          action: "field_changed",
          field: "assignedAgent",
          oldValue: task.assignedAgent,
          newValue: targetExecutor,
          metadata: {
            role: "reviewer",
            agent: reviewerAgent,
            returnedTo: targetExecutor,
          },
        },
        {
          taskId,
          actorId: ownerId,
          action: "comment_added",
          metadata: { commentId: commentRecord.id, agent: reviewerAgent },
        },
      ])

      const detail = (await readTaskDetailSequential(tx, ownerId, {
        id: taskId,
      }))!
      return { ok: true, data: detail }
    }
  })
}
