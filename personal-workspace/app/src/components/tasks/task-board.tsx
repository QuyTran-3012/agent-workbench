"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react"
import {
  AlertCircle,
  GripVertical,
  Loader2,
} from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  changeTaskStatusAction,
  listTaskBoardColumnAction,
} from "@/modules/tasks/actions"
import {
  buildTaskDetailHref,
  buildTasksUrl,
  getTasksMessages,
  translateTaskErrorResult,
} from "@/modules/tasks/messages"
import {
  TASK_STATUSES,
  type TaskBoardColumnDTO,
  type TaskBoardFilters,
  type TaskBoardResult,
  type TaskListQuery,
  type TaskStatus,
  type TaskSummaryDTO,
} from "@/modules/tasks/types"

import {
  TaskDueDateBadge,
  TaskPriorityBadge,
  TaskTypeBadge,
} from "./task-badge"
import { TaskStatusMenu } from "./task-status-menu"

export type TaskBoardProps = {
  locale: Locale
  initialBoard: TaskBoardResult
  query: TaskListQuery
  todayDate: string
  availableLabels: string[]
  mobileStatus?: TaskStatus
}

function computeValidStatuses(query: TaskListQuery): TaskStatus[] {
  let list = [...TASK_STATUSES]

  if (query.attention === "in_progress") {
    list = list.filter((s) => s === "in_progress")
  } else if (query.attention === "overdue" || query.attention === "today") {
    list = list.filter((s) => s !== "done")
  }

  if (query.status) {
    const rawStatuses = Array.isArray(query.status) ? query.status : [query.status]
    const validFiltered = rawStatuses.filter((s): s is TaskStatus => TASK_STATUSES.includes(s))
    if (validFiltered.length > 0) {
      list = list.filter((s) => validFiltered.includes(s))
    }
  }

  return list.length > 0 ? list : [...TASK_STATUSES]
}

type PendingMoveRestoreTarget = {
  shouldRestore: boolean
  status: TaskStatus
  ticket: TaskSummaryDTO
  incrementTotalOnRestore: boolean
}

type PendingMoveState = {
  ticket: TaskSummaryDTO
  optimisticTicket: TaskSummaryDTO
  fromStatus: TaskStatus
  toStatus: TaskStatus
  queryKey: string
  restoreTarget: PendingMoveRestoreTarget
}

type BoardState = {
  revision: number
  columns: Record<TaskStatus, TaskBoardColumnDTO>
  pendingMoves: Record<string, PendingMoveState>
}

type ColumnLoadingToken = {
  revision: number
  requestId: number
}

function cloneColumnsShallow(
  columns: Record<TaskStatus, TaskBoardColumnDTO>
): Record<TaskStatus, TaskBoardColumnDTO> {
  return {
    backlog: { ...columns.backlog, items: [...columns.backlog.items] },
    to_do: { ...columns.to_do, items: [...columns.to_do.items] },
    in_progress: { ...columns.in_progress, items: [...columns.in_progress.items] },
    in_review: { ...columns.in_review, items: [...columns.in_review.items] },
    done: { ...columns.done, items: [...columns.done.items] },
  }
}

/**
 * Reconcile a fresh server board snapshot against currently pending optimistic moves.
 * Guarantees each ticket appears in AT MOST ONE column with accurate per-column totals,
 * while respecting query/filter changes and keeping pending move restore targets consistent.
 */
function reconcileBoardState(
  prev: BoardState,
  freshColumns: Record<TaskStatus, TaskBoardColumnDTO>,
  nextQueryKey: string,
  isQueryChanged: boolean,
  validStatuses: TaskStatus[]
): BoardState {
  const merged = cloneColumnsShallow(freshColumns)
  const nextPendingMoves: Record<string, PendingMoveState> = {}

  for (const [ticketId, move] of Object.entries(prev.pendingMoves)) {
    let foundInFreshStatus: TaskStatus | null = null
    let foundInFreshTicket: TaskSummaryDTO | null = null

    for (const s of TASK_STATUSES) {
      const match = merged[s].items.find((item) => item.id === ticketId)
      if (match) {
        foundInFreshStatus = s
        foundInFreshTicket = match
        break
      }
    }

    if (isQueryChanged) {
      // Do not inject tickets excluded by a new search/filter
      if (!foundInFreshTicket || !foundInFreshStatus) {
        nextPendingMoves[ticketId] = {
          ...move,
          queryKey: nextQueryKey,
          restoreTarget: {
            shouldRestore: false,
            status: move.fromStatus,
            ticket: move.ticket,
            incrementTotalOnRestore: false,
          },
        }
        continue
      }

      // If the new status filter excludes the optimistic destination column, respect the filter
      if (!validStatuses.includes(move.toStatus)) {
        nextPendingMoves[ticketId] = {
          ...move,
          queryKey: nextQueryKey,
          restoreTarget: {
            shouldRestore: true,
            status: foundInFreshStatus,
            ticket: foundInFreshTicket,
            incrementTotalOnRestore: false,
          },
        }
        continue
      }
    }

    // Remove ticket from EVERY column other than move.toStatus and adjust their totals
    for (const s of TASK_STATUSES) {
      if (s === move.toStatus) continue
      const col = merged[s]
      const filtered = col.items.filter((item) => item.id !== ticketId)
      if (filtered.length !== col.items.length) {
        merged[s] = {
          ...col,
          items: filtered,
          total: Math.max(0, col.total - (col.items.length - filtered.length)),
        }
      }
    }

    // Place ticket once in move.toStatus
    const targetCol = merged[move.toStatus]
    const alreadyInTarget = targetCol.items.some((item) => item.id === ticketId)
    if (!alreadyInTarget) {
      merged[move.toStatus] = {
        ...targetCol,
        items: [move.optimisticTicket, ...targetCol.items],
        total: targetCol.total + 1,
      }
    }

    // Compute accurate restore target if the pending move later conflicts/fails
    let nextRestoreTarget: PendingMoveRestoreTarget
    if (foundInFreshStatus && foundInFreshTicket) {
      nextRestoreTarget = {
        shouldRestore: true,
        status: foundInFreshStatus,
        ticket: foundInFreshTicket,
        // If snapshot already put it at move.toStatus, its total at toStatus already includes it;
        // if snapshot put it at another status, we decremented that status's total above so restore needs +1.
        incrementTotalOnRestore: foundInFreshStatus !== move.toStatus,
      }
    } else {
      const sourceHasMore = merged[move.fromStatus]?.hasMore ?? false
      nextRestoreTarget = {
        shouldRestore: sourceHasMore,
        status: move.fromStatus,
        ticket: move.ticket,
        // Snapshot total at fromStatus was never decremented when item wasn't in page 1
        incrementTotalOnRestore: false,
      }
    }

    nextPendingMoves[ticketId] = {
      ...move,
      queryKey: nextQueryKey,
      restoreTarget: nextRestoreTarget,
    }
  }

  return {
    revision: prev.revision + 1,
    columns: merged,
    pendingMoves: nextPendingMoves,
  }
}

/**
 * Roll back ONLY the failed/conflicted ticket using its reconciled restoreTarget,
 * preserving concurrent optimistic updates or completed moves of unrelated tickets.
 */
function rollbackPendingMoveInColumns(
  current: Record<TaskStatus, TaskBoardColumnDTO>,
  ticketId: string,
  shouldRestore: boolean,
  restoreTarget: PendingMoveRestoreTarget
): Record<TaskStatus, TaskBoardColumnDTO> {
  const next = cloneColumnsShallow(current)
  const targetStatus = shouldRestore ? restoreTarget.status : null

  // 1. Remove from every column other than targetStatus and decrement their totals
  for (const s of TASK_STATUSES) {
    if (s === targetStatus) continue
    const col = next[s]
    const filtered = col.items.filter((item) => item.id !== ticketId)
    if (filtered.length !== col.items.length) {
      next[s] = {
        ...col,
        items: filtered,
        total: Math.max(0, col.total - (col.items.length - filtered.length)),
      }
    }
  }

  // 2. Restore into targetStatus if warranted
  if (shouldRestore && targetStatus) {
    const col = next[targetStatus]
    const alreadyInTarget = col.items.some((item) => item.id === ticketId)
    if (alreadyInTarget) {
      next[targetStatus] = {
        ...col,
        items: col.items.map((item) =>
          item.id === ticketId ? restoreTarget.ticket : item
        ),
      }
    } else {
      next[targetStatus] = {
        ...col,
        items: [restoreTarget.ticket, ...col.items],
        total: col.total + (restoreTarget.incrementTotalOnRestore ? 1 : 0),
      }
    }
  }

  return next
}

export function TaskBoard({
  locale,
  initialBoard,
  query,
  todayDate,
}: TaskBoardProps) {
  const t = getTasksMessages(locale)

  const currentQueryKey = JSON.stringify(query)

  // Unified board snapshot + pending optimistic moves state (R2a & R3)
  const [boardState, setBoardState] = useState<BoardState>(() => ({
    revision: 0,
    columns: initialBoard.columns,
    pendingMoves: {},
  }))
  const [loadingColumns, setLoadingColumns] = useState<
    Partial<Record<TaskStatus, ColumnLoadingToken>>
  >({})

  // Refs ONLY accessed inside effects & async/event handlers (never during render)
  const loadMoreRequestIdRef = useRef(0)
  const committedRevisionRef = useRef(0)
  const inFlightIdsRef = useRef<Set<string>>(new Set())

  // Track parent props to synchronize fresh server snapshots (R2 & R4)
  const [prevInitialBoard, setPrevInitialBoard] = useState(initialBoard)
  const [prevQueryKey, setPrevQueryKey] = useState(currentQueryKey)

  // Mobile column selector
  const validStatuses = computeValidStatuses(query)
  const initialMobileStatus: TaskStatus =
    query.mobileStatus && validStatuses.includes(query.mobileStatus)
      ? query.mobileStatus
      : validStatuses[0] || "to_do"

  const [mobileStatus, setMobileStatus] = useState<TaskStatus>(initialMobileStatus)

  // Synchronize refs after commit (R2b)
  useEffect(() => {
    committedRevisionRef.current = boardState.revision
  }, [boardState.revision])

  useEffect(() => {
    loadMoreRequestIdRef.current += 1
  }, [initialBoard, currentQueryKey])

  // Synchronize when parent passes a fresh board snapshot or query changes
  if (initialBoard !== prevInitialBoard || currentQueryKey !== prevQueryKey) {
    const isQueryChanged = currentQueryKey !== prevQueryKey
    setPrevInitialBoard(initialBoard)
    setPrevQueryKey(currentQueryKey)
    setLoadingColumns({})

    setBoardState((prev) =>
      reconcileBoardState(
        prev,
        initialBoard.columns,
        currentQueryKey,
        isQueryChanged,
        validStatuses
      )
    )

    // Ensure mobileStatus remains valid under new query/filter
    if (query.mobileStatus && validStatuses.includes(query.mobileStatus)) {
      if (mobileStatus !== query.mobileStatus) {
        setMobileStatus(query.mobileStatus)
      }
    } else if (!validStatuses.includes(mobileStatus)) {
      const fallback = validStatuses[0] || "to_do"
      setMobileStatus(fallback)
      const newUrl = buildTasksUrl({
        ...query,
        view: "board",
        mobileStatus: fallback,
      })
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", newUrl)
      }
    }
  }

  const columns = boardState.columns
  const pendingMoves = boardState.pendingMoves

  // Drag and drop state
  const [draggedTicket, setDraggedTicket] = useState<{
    ticket: TaskSummaryDTO
    fromStatus: TaskStatus
  } | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null)

  // Announcements & messages
  const [announcement, setAnnouncement] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const isArchived = query.archive === "archived"

  // Base filters for column pagination - strictly includes status & attention (R4)
  const boardFilters: TaskBoardFilters = {
    q: query.q,
    type: query.type,
    priority: query.priority,
    status: query.status,
    attention: query.attention,
    label: query.label,
    due: query.due,
    sort: query.sort,
    todayDate,
  }

  // Handle mobile column tab switch & update URL returnTo
  function handleMobileStatusChange(newStatus: TaskStatus) {
    setMobileStatus(newStatus)
    const newUrl = buildTasksUrl({
      ...query,
      view: "board",
      mobileStatus: newStatus,
    })
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", newUrl)
    }
  }

  // Load more tickets in a specific column with epoch/revision cancellation (R2b)
  async function handleLoadMore(status: TaskStatus) {
    const col = columns[status]
    if (!col || col.hasMore === false || loadingColumns[status]) return

    const reqRevision = boardState.revision
    const reqId = ++loadMoreRequestIdRef.current
    setLoadingColumns((prev) => ({
      ...prev,
      [status]: { revision: reqRevision, requestId: reqId },
    }))
    setErrorMessage(null)

    try {
      const nextPage = col.page + 1
      const res = await listTaskBoardColumnAction({
        status,
        page: nextPage,
        pageSize: col.pageSize,
        filters: boardFilters,
      })

      // Discard stale response if snapshot/query changed or a newer request took over
      if (
        reqId !== loadMoreRequestIdRef.current ||
        committedRevisionRef.current !== reqRevision
      ) {
        return
      }

      if (!res.ok) {
        setErrorMessage(translateTaskErrorResult(res, locale))
        return
      }

      setBoardState((prev) => {
        if (prev.revision !== reqRevision) return prev
        const currentCol = prev.columns[status]
        if (!currentCol) return prev

        // Avoid duplicate tickets that were optimistically moved or already rendered
        const excludedIds = new Set<string>(Object.keys(prev.pendingMoves))
        for (const item of currentCol.items) {
          excludedIds.add(item.id)
        }
        const appendedItems = res.data.items.filter(
          (item) => !excludedIds.has(item.id)
        )

        return {
          ...prev,
          columns: {
            ...prev.columns,
            [status]: {
              ...currentCol,
              page: res.data.page,
              total: res.data.total,
              hasMore: res.data.hasMore,
              items: [...currentCol.items, ...appendedItems],
            },
          },
        }
      })
    } catch {
      if (
        reqId === loadMoreRequestIdRef.current &&
        committedRevisionRef.current === reqRevision
      ) {
        setErrorMessage(t.errors.network)
      }
    } finally {
      setLoadingColumns((prev) => {
        const entry = prev[status]
        if (entry && entry.revision === reqRevision && entry.requestId === reqId) {
          const next = { ...prev }
          delete next[status]
          return next
        }
        return prev
      })
    }
  }

  // Move ticket status (Optimistic with Reconcile & Per-Ticket Rollback - R2a & R3)
  const moveTicketStatus = useCallback(
    async (
      ticket: TaskSummaryDTO,
      fromStatus: TaskStatus,
      toStatus: TaskStatus
    ) => {
      if (fromStatus === toStatus || isArchived) return
      if (inFlightIdsRef.current.has(ticket.id)) return

      inFlightIdsRef.current.add(ticket.id)
      setErrorMessage(null)

      const optimisticTicket: TaskSummaryDTO = {
        ...ticket,
        status: toStatus,
      }

      // 1. Record pending move & perform optimistic column transition atomically
      setBoardState((prev) => {
        const sourceCol = prev.columns[fromStatus]
        const targetCol = prev.columns[toStatus]
        if (!sourceCol || !targetCol) return prev

        const sourceItems = sourceCol.items.filter(
          (item) => item.id !== ticket.id
        )
        const targetItems = [
          optimisticTicket,
          ...targetCol.items.filter((item) => item.id !== ticket.id),
        ]

        return {
          ...prev,
          columns: {
            ...prev.columns,
            [fromStatus]: {
              ...sourceCol,
              items: sourceItems,
              total: Math.max(0, sourceCol.total - 1),
            },
            [toStatus]: {
              ...targetCol,
              items: targetItems,
              total: targetCol.total + 1,
            },
          },
          pendingMoves: {
            ...prev.pendingMoves,
            [ticket.id]: {
              ticket,
              optimisticTicket,
              fromStatus,
              toStatus,
              queryKey: currentQueryKey,
              restoreTarget: {
                shouldRestore: true,
                status: fromStatus,
                ticket,
                incrementTotalOnRestore: true,
              },
            },
          },
        }
      })

      // NOTE (R3): Do NOT announce success before the server confirms!

      try {
        const res = await changeTaskStatusAction(ticket.id, {
          status: toStatus,
          expectedVersion: ticket.version,
        })

        if (!res.ok) {
          // 2. PER-TICKET ROLLBACK (R2a & R3):
          // Roll back ONLY this specific ticket using its latest reconciled restoreTarget.
          setBoardState((prev) => {
            const pending = prev.pendingMoves[ticket.id]
            const nextPending = { ...prev.pendingMoves }
            delete nextPending[ticket.id]

            if (!pending) {
              return { ...prev, pendingMoves: nextPending }
            }

            const shouldRestore =
              res.code !== "NOT_FOUND" && pending.restoreTarget.shouldRestore

            return {
              ...prev,
              columns: rollbackPendingMoveInColumns(
                prev.columns,
                ticket.id,
                shouldRestore,
                pending.restoreTarget
              ),
              pendingMoves: nextPending,
            }
          })

          if (res.code === "CONFLICT") {
            setErrorMessage(t.board.moveConflict)
          } else {
            setErrorMessage(
              translateTaskErrorResult(res, locale) || t.board.moveError
            )
          }
          return
        }

        // 3. SERVER CONFIRMED SUCCESS:
        // Update version/updatedAt in target column and enforce single-column presence
        setBoardState((prev) => {
          const pending = prev.pendingMoves[ticket.id]
          const nextPending = { ...prev.pendingMoves }
          delete nextPending[ticket.id]

          if (!pending) {
            return { ...prev, pendingMoves: nextPending }
          }

          const nextColumns = cloneColumnsShallow(prev.columns)
          for (const s of TASK_STATUSES) {
            const col = nextColumns[s]
            if (s === toStatus) {
              if (col.items.some((item) => item.id === ticket.id)) {
                nextColumns[s] = {
                  ...col,
                  items: col.items.map((item) =>
                    item.id === ticket.id
                      ? {
                          ...item,
                          status: toStatus,
                          version: res.data.version,
                          updatedAt: res.data.updatedAt,
                        }
                      : item
                  ),
                }
              }
            } else {
              const filtered = col.items.filter((item) => item.id !== ticket.id)
              if (filtered.length !== col.items.length) {
                nextColumns[s] = {
                  ...col,
                  items: filtered,
                  total: Math.max(
                    0,
                    col.total - (col.items.length - filtered.length)
                  ),
                }
              }
            }
          }

          return {
            ...prev,
            columns: nextColumns,
            pendingMoves: nextPending,
          }
        })

        // Announce move ONLY after server confirmation (R3)
        const announceText = t.board.movedSuccessAnnouncement(
          ticket.ticketKey,
          t.statuses[toStatus]
        )
        setAnnouncement(announceText)
      } catch {
        // Roll back ONLY this ticket on network failure
        setBoardState((prev) => {
          const pending = prev.pendingMoves[ticket.id]
          const nextPending = { ...prev.pendingMoves }
          delete nextPending[ticket.id]

          if (!pending) {
            return { ...prev, pendingMoves: nextPending }
          }

          return {
            ...prev,
            columns: rollbackPendingMoveInColumns(
              prev.columns,
              ticket.id,
              pending.restoreTarget.shouldRestore,
              pending.restoreTarget
            ),
            pendingMoves: nextPending,
          }
        })
        setErrorMessage(t.board.moveError)
      } finally {
        inFlightIdsRef.current.delete(ticket.id)
      }
    },
    [isArchived, locale, t, currentQueryKey]
  )

  // Drag Event Handlers
  function handleDragStart(
    e: DragEvent<HTMLDivElement>,
    ticket: TaskSummaryDTO,
    fromStatus: TaskStatus
  ) {
    if (isArchived || Boolean(pendingMoves[ticket.id])) {
      e.preventDefault()
      return
    }

    setDraggedTicket({ ticket, fromStatus })
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", ticket.id)
  }

  function handleDragOver(e: DragEvent<HTMLElement>, status: TaskStatus) {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
    if (dragOverColumn !== status) {
      setDragOverColumn(status)
    }
  }

  function handleDragLeave(e: DragEvent<HTMLElement>, status: TaskStatus) {
    if (
      e.currentTarget.contains(e.relatedTarget as Node) ||
      dragOverColumn !== status
    ) {
      return
    }
    setDragOverColumn(null)
  }

  function handleDrop(e: DragEvent<HTMLElement>, targetStatus: TaskStatus) {
    e.preventDefault()
    setDragOverColumn(null)

    if (!draggedTicket) return
    const { ticket, fromStatus } = draggedTicket
    setDraggedTicket(null)

    if (fromStatus === targetStatus) return

    moveTicketStatus(ticket, fromStatus, targetStatus)
  }

  function handleDragEnd() {
    setDraggedTicket(null)
    setDragOverColumn(null)
  }

  const returnToUrl = buildTasksUrl({
    ...query,
    view: "board",
    mobileStatus,
  })

  return (
    <div className="flex flex-col gap-4">
      {/* Live Region for Screen Reader Announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {announcement}
      </div>

      {/* Error Alert Banner */}
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs font-medium text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {/* Archived Notice Banner */}
      {isArchived ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-border bg-muted/60 p-3 text-xs text-muted-foreground"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{t.board.archivedNotice}</span>
        </div>
      ) : null}

      {/* Mobile Column Selector (< 768px) */}
      <div className="flex flex-col gap-2 md:hidden">
        <label
          htmlFor="mobile-board-column-select"
          className="text-xs font-semibold text-muted-foreground"
        >
          {t.board.mobileStatusSelectLabel}
        </label>
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1">
          {validStatuses.map((status) => {
            const col = columns[status]
            const isSelected = mobileStatus === status
            return (
              <button
                key={status}
                type="button"
                onClick={() => handleMobileStatusChange(status)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <span>{t.statuses[status]}</span>
                <span
                  className={cn(
                    "tabular-nums text-[11px]",
                    isSelected ? "opacity-90" : "text-muted-foreground"
                  )}
                >
                  {col ? col.total : 0}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Desktop Board Layout (5 Columns with Horizontal Scroll Container) */}
      <div className="hidden md:block w-full overflow-x-auto pb-4">
        <div className="flex min-w-[1240px] gap-4 items-start">
          {TASK_STATUSES.map((status) => {
            const col = columns[status]
            const isColumnDragOver = dragOverColumn === status
            const isLoadingMore = Boolean(loadingColumns[status])

            return (
              <section
                key={status}
                aria-label={t.statuses[status]}
                onDragOver={(e) => handleDragOver(e, status)}
                onDragLeave={(e) => handleDragLeave(e, status)}
                onDrop={(e) => handleDrop(e, status)}
                className={cn(
                  "flex min-w-[240px] flex-1 flex-col rounded-xl border bg-muted/30 p-3 transition-colors",
                  isColumnDragOver
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "border-border/80"
                )}
              >
                {/* Column Header */}
                <div className="mb-3 flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-bold tracking-tight text-foreground uppercase">
                      {t.statuses[status]}
                    </h2>
                    <span className="rounded-md border border-border/80 bg-background px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {col ? col.total : 0}
                    </span>
                  </div>
                </div>

                {/* Cards Container */}
                <div className="flex flex-col gap-2.5 min-h-[160px]">
                  {col && col.items.length > 0 ? (
                    col.items.map((ticket) => {
                      const isInFlight = Boolean(pendingMoves[ticket.id])
                      const isDragging = draggedTicket?.ticket.id === ticket.id
                      const detailHref = buildTaskDetailHref(
                        ticket.ticketKey,
                        returnToUrl
                      )

                      return (
                        <article
                          key={ticket.id}
                          className={cn(
                            "group relative flex flex-col gap-2 rounded-lg border border-border/80 bg-card p-3 shadow-2xs transition-all hover:border-border hover:shadow-xs",
                            isInFlight && "opacity-60 pointer-events-none",
                            isDragging && "opacity-40 border-dashed border-primary"
                          )}
                        >
                          {/* Top Row: Ticket Key + Badges + Action Menu */}
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              {/* Drag Handle */}
                              {!isArchived && (
                                <div
                                  draggable="true"
                                  onDragStart={(e) =>
                                    handleDragStart(e, ticket, status)
                                  }
                                  onDragEnd={handleDragEnd}
                                  title={t.board.dragHandleLabel}
                                  aria-label={t.board.dragHandleLabel}
                                  className="cursor-grab active:cursor-grabbing text-muted-foreground/60 hover:text-foreground inline-flex items-center justify-center p-0.5 rounded"
                                >
                                  <GripVertical className="size-3.5" />
                                </div>
                              )}
                              <Link
                                href={detailHref}
                                className="font-mono text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline"
                              >
                                {ticket.ticketKey}
                              </Link>
                              <TaskTypeBadge
                                type={ticket.type}
                                locale={locale}
                              />
                            </div>

                            {/* Keyboard/Mobile Status Menu */}
                            {!isArchived && (
                              <TaskStatusMenu
                                locale={locale}
                                ticketKey={ticket.ticketKey}
                                currentStatus={status}
                                disabled={isInFlight}
                                onStatusChange={(nextStatus) =>
                                  moveTicketStatus(ticket, status, nextStatus)
                                }
                              />
                            )}
                          </div>

                          {/* Card Title Link */}
                          <h3 className="line-clamp-2 text-xs font-medium text-foreground leading-snug">
                            <Link
                              href={detailHref}
                              className="hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring rounded"
                            >
                              {ticket.title}
                            </Link>
                          </h3>

                          {/* Footer: Priority + Due Date + Labels */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/40 text-[11px]">
                            <TaskPriorityBadge
                              priority={ticket.priority}
                              locale={locale}
                            />
                            {ticket.dueDate ? (
                              <TaskDueDateBadge
                                dueDate={ticket.dueDate}
                                status={ticket.status}
                                todayDate={todayDate}
                                locale={locale}
                              />
                            ) : null}

                            {/* Labels preview (max 2 + count) */}
                            {ticket.labels.length > 0 ? (
                              <div className="flex items-center gap-1 ml-auto">
                                {ticket.labels.slice(0, 2).map((lbl) => (
                                  <span
                                    key={lbl}
                                    className="inline-flex items-center rounded border border-border/70 bg-muted/40 px-1 py-0.2 text-[10px] text-muted-foreground"
                                  >
                                    {lbl}
                                  </span>
                                ))}
                                {ticket.labels.length > 2 ? (
                                  <span className="text-[10px] text-muted-foreground">
                                    +{ticket.labels.length - 2}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </article>
                      )
                    })
                  ) : (
                    <div className="flex h-32 flex-col items-center justify-center rounded-lg border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground">
                      <span>{t.board.emptyColumn}</span>
                    </div>
                  )}
                </div>

                {/* Load More Button */}
                {col && col.hasMore ? (
                  <div className="mt-3 pt-2 border-t border-border/60">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isLoadingMore}
                      onClick={() => handleLoadMore(status)}
                      className="h-8 w-full text-xs text-muted-foreground hover:text-foreground"
                    >
                      {isLoadingMore ? (
                        <Loader2 className="size-3.5 animate-spin mr-1.5" />
                      ) : null}
                      <span>
                        {isLoadingMore
                          ? t.board.loadingMore
                          : t.board.loadMore}
                      </span>
                    </Button>
                  </div>
                ) : null}
              </section>
            )
          })}
        </div>
      </div>

      {/* Mobile Single Column View (< 768px) */}
      <div className="flex flex-col gap-3 md:hidden">
        {(() => {
          const col = columns[mobileStatus]
          const isLoadingMore = Boolean(loadingColumns[mobileStatus])

          if (!col || col.items.length === 0) {
            return (
              <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground bg-card">
                <span>{t.board.emptyColumn}</span>
              </div>
            )
          }

          return (
            <div className="flex flex-col gap-2.5">
              {col.items.map((ticket) => {
                const isInFlight = Boolean(pendingMoves[ticket.id])
                const detailHref = buildTaskDetailHref(
                  ticket.ticketKey,
                  returnToUrl
                )

                return (
                  <article
                    key={ticket.id}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border border-border/80 bg-card p-4 shadow-2xs",
                      isInFlight && "opacity-60 pointer-events-none"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={detailHref}
                          className="font-mono text-xs font-bold text-muted-foreground hover:text-foreground"
                        >
                          {ticket.ticketKey}
                        </Link>
                        <TaskTypeBadge type={ticket.type} locale={locale} />
                      </div>
                      {!isArchived && (
                        <TaskStatusMenu
                          locale={locale}
                          ticketKey={ticket.ticketKey}
                          currentStatus={mobileStatus}
                          disabled={isInFlight}
                          onStatusChange={(nextStatus) =>
                            moveTicketStatus(ticket, mobileStatus, nextStatus)
                          }
                        />
                      )}
                    </div>

                    <h3 className="text-sm font-medium text-foreground leading-snug">
                      <Link href={detailHref} className="hover:underline">
                        {ticket.title}
                      </Link>
                    </h3>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-border/40 text-xs">
                      <TaskPriorityBadge
                        priority={ticket.priority}
                        locale={locale}
                      />
                      {ticket.dueDate ? (
                        <TaskDueDateBadge
                          dueDate={ticket.dueDate}
                          status={ticket.status}
                          todayDate={todayDate}
                          locale={locale}
                        />
                      ) : null}

                      {ticket.labels.length > 0 ? (
                        <div className="flex items-center gap-1 ml-auto">
                          {ticket.labels.slice(0, 2).map((lbl) => (
                            <span
                              key={lbl}
                              className="inline-flex items-center rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            >
                              {lbl}
                            </span>
                          ))}
                          {ticket.labels.length > 2 ? (
                            <span className="text-[10px] text-muted-foreground">
                              +{ticket.labels.length - 2}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </article>
                )
              })}

              {col.hasMore ? (
                <div className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isLoadingMore}
                    onClick={() => handleLoadMore(mobileStatus)}
                    className="h-9 w-full text-xs"
                  >
                    {isLoadingMore ? (
                      <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    ) : null}
                    <span>
                      {isLoadingMore
                        ? t.board.loadingMore
                        : t.board.loadMore}
                    </span>
                  </Button>
                </div>
              ) : null}
            </div>
          )
        })()}
      </div>
    </div>
  )
}
