"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  History,
  RotateCcw,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { listTaskHistoryAction } from "@/modules/tasks/actions"
import { formatDateTimeInVietnam } from "@/modules/tasks/date"
import {
  getTasksMessages,
  translateTaskErrorResult,
} from "@/modules/tasks/messages"
import type {
  TaskHistoryEntryDTO,
  TaskHistoryPageDTO,
} from "@/modules/tasks/types"

export type TaskHistoryProps = {
  locale: Locale
  taskId: string
  initialHistory: TaskHistoryPageDTO
  syncError?: string | null
  onRetrySync?: () => void
  isSyncing?: boolean
}

export function TaskHistory({
  locale,
  taskId,
  initialHistory,
  syncError,
  onRetrySync,
  isSyncing = false,
}: TaskHistoryProps) {
  const t = getTasksMessages(locale)
  const [history, setHistory] = useState<TaskHistoryEntryDTO[]>(
    initialHistory.items
  )
  const [page, setPage] = useState(initialHistory.page)
  const [pageSize, setPageSize] = useState(initialHistory.pageSize)
  const [total, setTotal] = useState(initialHistory.total)
  const [totalPages, setTotalPages] = useState(initialHistory.totalPages)
  const [isPending, startTransition] = useTransition()
  const [loadError, setLoadError] = useState<string | null>(null)
  const [failedPage, setFailedPage] = useState<number | null>(null)

  // Track latest pagination request ID to prevent slow out-of-order responses from overwriting new data
  const requestIdRef = useRef(0)

  // Synchronize when parent passes fresh history (e.g. reload latest, save, mutations)
  // Stores previous prop to adjust state during render (React recommended pattern)
  const [prevInitialHistory, setPrevInitialHistory] = useState(initialHistory)

  if (initialHistory !== prevInitialHistory) {
    setPrevInitialHistory(initialHistory)
    setHistory(initialHistory.items)
    setPage(initialHistory.page)
    setPageSize(initialHistory.pageSize)
    setTotal(initialHistory.total)
    setTotalPages(initialHistory.totalPages)
    setLoadError(null)
    setFailedPage(null)
  }

  // Invalidate any in-flight pagination requests when parent passes fresh snapshot props
  useEffect(() => {
    requestIdRef.current += 1
  }, [initialHistory])

  function handlePageChange(targetPage: number) {
    if (targetPage < 1 || targetPage > totalPages || isPending) return

    setLoadError(null)
    setFailedPage(null)
    const reqId = ++requestIdRef.current

    startTransition(async () => {
      try {
        const res = await listTaskHistoryAction(taskId, {
          page: targetPage,
          pageSize,
        })
        if (reqId !== requestIdRef.current) return

        if (!res.ok) {
          const errMsg = translateTaskErrorResult(res, locale)
          setLoadError(errMsg)
          setFailedPage(targetPage)
          return
        }

        setHistory(res.data.items)
        setPage(res.data.page)
        setTotal(res.data.total)
        setTotalPages(res.data.totalPages)
        setLoadError(null)
        setFailedPage(null)
      } catch {
        if (reqId !== requestIdRef.current) return
        const errMsg = t.history.loadError || t.errors.network
        setLoadError(errMsg)
        setFailedPage(targetPage)
      }
    })
  }

  function formatHistoryDetails(entry: TaskHistoryEntryDTO) {
    switch (entry.action) {
      case "created":
        return t.history.actions.created
      case "archived":
        return t.history.actions.archived
      case "restored":
        return t.history.actions.restored
      case "comment_added":
        return t.history.actions.comment_added
      case "checklist_added": {
        const title = entry.metadata?.title || entry.newValue
        return `${t.history.actions.checklist_added}${title ? `: "${title}"` : ""}`
      }
      case "checklist_updated": {
        const title = entry.metadata?.title || entry.newValue
        return `${t.history.actions.checklist_updated}${title ? `: "${title}"` : ""}`
      }
      case "checklist_toggled": {
        const title = entry.metadata?.title || entry.newValue
        const completed =
          entry.metadata?.completed ?? (entry.newValue === "true")
        const statusText = completed
          ? locale === "vi"
            ? "hoàn thành"
            : "completed"
          : locale === "vi"
            ? "chưa hoàn thành"
            : "incomplete"
        return `${t.history.actions.checklist_toggled}${title ? ` "${title}"` : ""} -> ${statusText}`
      }
      case "checklist_deleted": {
        const title = entry.metadata?.title || entry.oldValue
        return `${t.history.actions.checklist_deleted}${title ? `: "${title}"` : ""}`
      }
      case "field_changed": {
        const fieldName =
          entry.field && t.history.fields[entry.field]
            ? t.history.fields[entry.field]
            : entry.field ?? ""

        const oldVal = entry.oldValue
        const newVal = entry.newValue

        if (oldVal && newVal) {
          return `${t.history.actions.field_changed} ${fieldName} ${t.history.fromTo(oldVal, newVal)}`
        }
        if (newVal) {
          return `${t.history.actions.field_changed} ${fieldName} ${t.history.setInitial(newVal)}`
        }
        if (oldVal) {
          return `${t.history.actions.field_changed} ${fieldName} (${t.history.cleared(oldVal)})`
        }
        return `${t.history.actions.field_changed} ${fieldName}`
      }
      default:
        return entry.action
    }
  }

  return (
    <section
      aria-labelledby="history-heading"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="size-4.5 text-muted-foreground" aria-hidden="true" />
          <h2
            id="history-heading"
            className="text-base font-semibold text-foreground"
          >
            {t.history.title}
          </h2>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            ({total})
          </span>
        </div>

        {totalPages > 1 ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {t.history.pagination(page, totalPages, total)}
            </span>
            <div className="flex items-center gap-0.5 ml-1">
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={page <= 1 || isPending}
                onClick={() => handlePageChange(page - 1)}
                aria-label={t.history.prevPage}
                className="size-7 bg-background"
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={page >= totalPages || isPending}
                onClick={() => handlePageChange(page + 1)}
                aria-label={t.history.nextPage}
                className="size-7 bg-background"
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Sync error banner with retry */}
      {syncError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{syncError}</span>
          </div>
          {onRetrySync ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSyncing}
              onClick={onRetrySync}
              className="h-7 border-destructive/40 bg-background px-2.5 text-xs text-foreground hover:bg-muted shrink-0"
            >
              <RotateCcw
                className={cn("size-3 mr-1", isSyncing ? "animate-spin" : "")}
              />
              {t.errorRetry}
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Load error banner with retry */}
      {loadError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          {failedPage !== null ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(failedPage)}
              className="h-7 border-destructive/40 bg-background px-2.5 text-xs text-foreground hover:bg-muted shrink-0"
            >
              <RotateCcw className="size-3 mr-1" />
              {t.errorRetry}
            </Button>
          ) : null}
        </div>
      ) : null}

      {history.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          {t.history.empty}
        </p>
      ) : (
        <div
          className={cn(
            "flex flex-col divide-y divide-border/60 transition-opacity",
            isPending ? "opacity-50" : ""
          )}
        >
          {history.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col gap-1 py-2.5 text-xs first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold text-foreground">
                  {entry.actorName}
                </span>
                <time
                  dateTime={entry.createdAt}
                  className="text-muted-foreground tabular-nums text-[11px]"
                >
                  {formatDateTimeInVietnam(entry.createdAt, locale)}
                </time>
              </div>
              <p className="text-foreground/90 break-words leading-relaxed">
                {formatHistoryDetails(entry)}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
