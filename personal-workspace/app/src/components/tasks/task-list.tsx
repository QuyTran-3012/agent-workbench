"use client"

import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  ListTodo,
  LoaderCircle,
  MoreHorizontal,
  SearchX,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState, useTransition } from "react"

import {
  TaskDueDateBadge,
  TaskLabelBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badge"
import { TaskCreateDialog } from "@/components/tasks/task-create-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { archiveTaskAction, restoreTaskAction } from "@/modules/tasks/actions"
import {
  buildTaskDetailHref,
  buildTasksUrl,
  getTasksMessages,
  hasActiveTaskFilters,
  translateTaskErrorResult,
} from "@/modules/tasks/messages"
import {
  TASK_LIST_DEFAULT_PAGE_SIZE,
  TASK_LIST_MAX_PAGE_SIZE,
  type TaskListQuery,
  type TaskListResult,
  type TaskSummaryDTO,
} from "@/modules/tasks/types"

export type TaskListProps = {
  locale: Locale
  query: TaskListQuery
  data: TaskListResult
  todayDate: string
  availableLabels: string[]
  onNavigate?: (url: string) => void
  onRequestCreate?: () => void
}

type ConfirmMutation = {
  mode: "archive" | "restore"
  task: TaskSummaryDTO
}

export function TaskList({
  locale,
  query,
  data,
  todayDate,
  availableLabels,
  onNavigate,
  onRequestCreate,
}: TaskListProps) {
  const router = useRouter()
  const [navPending, startTransition] = useTransition()
  const t = getTasksMessages(locale)

  const [confirmMutation, setConfirmMutation] =
    useState<ConfirmMutation | null>(null)
  const [mutationPending, setMutationPending] = useState(false)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [statusBanner, setStatusBanner] = useState<string | null>(null)
  const actionLockRef = useRef(false)

  const currentListUrl = buildTasksUrl(query)
  const isArchivedView = !query.attention && query.archive === "archived"
  const filtersActive = hasActiveTaskFilters(query)

  function navigateToUrl(url: string) {
    if (onNavigate) {
      onNavigate(url)
      return
    }
    startTransition(() => {
      router.push(url)
    })
  }

  function handleClearFilters() {
    navigateToUrl(
      buildTasksUrl({
        archive: isArchivedView ? "archived" : "active",
        sort: query.sort,
        pageSize: query.pageSize,
      })
    )
  }

  function handleViewActive() {
    navigateToUrl(
      buildTasksUrl({
        archive: "active",
        sort: query.sort,
        pageSize: query.pageSize,
      })
    )
  }

  function openConfirm(mode: "archive" | "restore", task: TaskSummaryDTO) {
    setMutationError(null)
    setConfirmMutation({ mode, task })
  }

  async function executeConfirmMutation() {
    if (!confirmMutation || actionLockRef.current || mutationPending) return

    actionLockRef.current = true
    setMutationPending(true)
    setMutationError(null)

    const { mode, task } = confirmMutation
    try {
      const result =
        mode === "archive"
          ? await archiveTaskAction(task.id, { expectedVersion: task.version })
          : await restoreTaskAction(task.id, { expectedVersion: task.version })

      if (!result.ok) {
        setMutationError(translateTaskErrorResult(result, locale))
        return
      }

      setConfirmMutation(null)
      setStatusBanner(
        mode === "archive"
          ? t.list.archivedSuccess(task.ticketKey)
          : t.list.restoredSuccess(task.ticketKey)
      )
      startTransition(() => {
        router.refresh()
      })
    } catch {
      setMutationError(t.errors.network)
    } finally {
      actionLockRef.current = false
      setMutationPending(false)
    }
  }

  const page = data.page
  const pageSize = data.pageSize || TASK_LIST_DEFAULT_PAGE_SIZE
  const totalPages = Math.max(1, data.totalPages)
  const fromItem = data.total === 0 ? 0 : (page - 1) * pageSize + 1
  const toItem = Math.min(data.total, page * pageSize)

  return (
    <div className="flex flex-col gap-4">
      {statusBanner ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-lg border border-chart-2/40 bg-chart-2/10 px-4 py-2.5 text-sm text-foreground"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="size-4 shrink-0 text-chart-2"
              aria-hidden="true"
            />
            <span>{statusBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {t.createDialog.success.close}
          </button>
        </div>
      ) : null}

      {data.items.length === 0 ? (
        <EmptyTaskState
          locale={locale}
          isArchivedView={isArchivedView}
          filtersActive={filtersActive}
          availableLabels={availableLabels}
          onClearFilters={handleClearFilters}
          onViewActive={handleViewActive}
          onRequestCreate={onRequestCreate}
        />
      ) : (
        <>
          {/* Desktop & Tablet Table (>= 768px) */}
          <div
            className={cn(
              "relative hidden overflow-x-auto rounded-xl border border-border bg-card md:block",
              navPending && "opacity-75 transition-opacity"
            )}
          >
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">{t.list.tableCaption}</caption>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    {t.list.columns.key}
                  </th>
                  <th scope="col" className="min-w-56 w-full px-4 py-3">
                    {t.list.columns.title}
                  </th>
                  <th
                    scope="col"
                    className="hidden px-4 py-3 whitespace-nowrap lg:table-cell"
                  >
                    {t.list.columns.type}
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    {t.list.columns.status}
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    {t.list.columns.priority}
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    {t.list.columns.dueDate}
                  </th>
                  <th
                    scope="col"
                    className="hidden px-4 py-3 whitespace-nowrap lg:table-cell"
                  >
                    {t.list.columns.labels}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-right whitespace-nowrap"
                  >
                    <span className="sr-only">{t.list.columns.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((task) => {
                  const detailHref = buildTaskDetailHref(
                    task.ticketKey,
                    currentListUrl
                  )
                  const visibleLabels = task.labels.slice(0, 2)
                  const extraLabelCount =
                    task.labels.length - visibleLabels.length

                  return (
                    <tr
                      key={task.id}
                      className="min-h-13 transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-medium whitespace-nowrap text-muted-foreground">
                        {task.ticketKey}
                      </td>
                      <td className="min-w-56 px-4 py-3">
                        <Link
                          href={detailHref}
                          prefetch={false}
                          className="line-clamp-2 [overflow-wrap:anywhere] font-medium text-foreground underline-offset-4 outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
                        >
                          {task.title}
                        </Link>
                      </td>
                      <td className="hidden px-4 py-3 whitespace-nowrap lg:table-cell">
                        <TaskTypeBadge type={task.type} locale={locale} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <TaskStatusBadge status={task.status} locale={locale} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <TaskPriorityBadge
                          priority={task.priority}
                          locale={locale}
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <TaskDueDateBadge
                          dueDate={task.dueDate}
                          status={task.status}
                          todayDate={todayDate}
                          locale={locale}
                        />
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        {task.labels.length > 0 ? (
                          <div className="flex max-w-48 flex-wrap items-center gap-1">
                            {visibleLabels.map((lbl) => (
                              <TaskLabelBadge key={lbl} label={lbl} />
                            ))}
                            {extraLabelCount > 0 ? (
                              <span className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                                {t.list.moreLabels(extraLabelCount)}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <TaskRowActionsMenu
                          locale={locale}
                          task={task}
                          detailHref={detailHref}
                          onArchive={() => openConfirm("archive", task)}
                          onRestore={() => openConfirm("restore", task)}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (< 768px) */}
          <ul
            aria-label={t.list.tableCaption}
            className={cn(
              "flex flex-col gap-3 md:hidden",
              navPending && "opacity-75 transition-opacity"
            )}
          >
            {data.items.map((task) => {
              const detailHref = buildTaskDetailHref(
                task.ticketKey,
                currentListUrl
              )
              const visibleLabels = task.labels.slice(0, 3)
              const extraLabelCount = task.labels.length - visibleLabels.length

              return (
                <li
                  key={task.id}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium text-muted-foreground">
                        {task.ticketKey}
                      </span>
                      <TaskStatusBadge status={task.status} locale={locale} />
                    </div>
                    <TaskRowActionsMenu
                      locale={locale}
                      task={task}
                      detailHref={detailHref}
                      mobile
                      onArchive={() => openConfirm("archive", task)}
                      onRestore={() => openConfirm("restore", task)}
                    />
                  </div>

                  <div className="mt-2">
                    <Link
                      href={detailHref}
                      prefetch={false}
                      className="line-clamp-2 [overflow-wrap:anywhere] text-base font-medium text-foreground underline-offset-4 outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
                    >
                      {task.title}
                    </Link>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <TaskPriorityBadge
                      priority={task.priority}
                      locale={locale}
                    />
                    <TaskTypeBadge type={task.type} locale={locale} />
                    <TaskDueDateBadge
                      dueDate={task.dueDate}
                      status={task.status}
                      todayDate={todayDate}
                      locale={locale}
                    />
                  </div>

                  {task.labels.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {visibleLabels.map((lbl) => (
                        <TaskLabelBadge key={lbl} label={lbl} />
                      ))}
                      {extraLabelCount > 0 ? (
                        <span className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                          {t.list.moreLabels(extraLabelCount)}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>

          {/* Pagination Footer */}
          <nav
            aria-label={t.list.pageIndicator(page, totalPages)}
            className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted-foreground tabular-nums">
                {t.list.paginationSummary(fromItem, toItem, data.total)}
              </p>

              <select
                aria-label={t.list.pageSizeLabel}
                value={pageSize}
                disabled={navPending}
                onChange={(e) => {
                  const nextSize = Number(e.target.value)
                  navigateToUrl(
                    buildTasksUrl({
                      ...query,
                      page: 1,
                      pageSize: nextSize,
                    })
                  )
                }}
                className="h-10 rounded-lg border border-input bg-card px-2.5 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring md:h-8"
              >
                <option value={TASK_LIST_DEFAULT_PAGE_SIZE}>
                  {t.list.rowsPerPage(TASK_LIST_DEFAULT_PAGE_SIZE)}
                </option>
                <option value={TASK_LIST_MAX_PAGE_SIZE}>
                  {t.list.rowsPerPage(TASK_LIST_MAX_PAGE_SIZE)}
                </option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={navPending || page <= 1}
                onClick={() =>
                  navigateToUrl(
                    buildTasksUrl({
                      ...query,
                      page: Math.max(1, page - 1),
                    })
                  )
                }
                className="min-h-11 gap-1.5 bg-card px-3 md:min-h-9"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                <span>{t.list.previousPage}</span>
              </Button>

              <span className="px-2 text-sm font-medium text-muted-foreground tabular-nums">
                {t.list.pageIndicator(page, totalPages)}
              </span>

              <Button
                type="button"
                variant="outline"
                disabled={navPending || page >= totalPages}
                onClick={() =>
                  navigateToUrl(
                    buildTasksUrl({
                      ...query,
                      page: Math.min(totalPages, page + 1),
                    })
                  )
                }
                className="min-h-11 gap-1.5 bg-card px-3 md:min-h-9"
              >
                <span>{t.list.nextPage}</span>
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </nav>
        </>
      )}

      {/* Archive / Restore Confirmation Dialog */}
      <Dialog
        open={confirmMutation !== null}
        onOpenChange={(open) => {
          if (!open && !mutationPending) {
            setConfirmMutation(null)
            setMutationError(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          {confirmMutation ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {confirmMutation.mode === "archive"
                    ? t.confirmArchive.title(confirmMutation.task.ticketKey)
                    : t.confirmRestore.title(confirmMutation.task.ticketKey)}
                </DialogTitle>
                <DialogDescription>
                  {confirmMutation.mode === "archive"
                    ? t.confirmArchive.description(confirmMutation.task.title)
                    : t.confirmRestore.description(confirmMutation.task.title)}
                </DialogDescription>
              </DialogHeader>

              {mutationError ? (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{mutationError}</span>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setConfirmMutation(null)
                        setMutationError(null)
                        startTransition(() => {
                          router.refresh()
                        })
                      }}
                      className="min-h-9 bg-background text-foreground"
                    >
                      {confirmMutation.mode === "archive"
                        ? t.confirmArchive.reloadList
                        : t.confirmRestore.reloadList}
                    </Button>
                  </div>
                </div>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutationPending}
                  onClick={() => {
                    setConfirmMutation(null)
                    setMutationError(null)
                  }}
                  className="min-h-11 md:min-h-9"
                >
                  {confirmMutation.mode === "archive"
                    ? t.confirmArchive.cancel
                    : t.confirmRestore.cancel}
                </Button>
                <Button
                  type="button"
                  variant={
                    confirmMutation.mode === "archive"
                      ? "destructive"
                      : "default"
                  }
                  disabled={mutationPending}
                  onClick={executeConfirmMutation}
                  className="min-h-11 gap-2 md:min-h-9"
                >
                  {mutationPending ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>
                    {confirmMutation.mode === "archive"
                      ? mutationPending
                        ? t.confirmArchive.pending
                        : t.confirmArchive.confirm
                      : mutationPending
                        ? t.confirmRestore.pending
                        : t.confirmRestore.confirm}
                  </span>
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function TaskRowActionsMenu({
  locale,
  task,
  detailHref,
  mobile = false,
  onArchive,
  onRestore,
}: {
  locale: Locale
  task: TaskSummaryDTO
  detailHref: string
  mobile?: boolean
  onArchive: () => void
  onRestore: () => void
}) {
  const t = getTasksMessages(locale)
  const isArchived = task.archivedAt !== null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size={mobile ? "icon" : "icon-sm"}
            aria-label={t.list.actionsFor(task.ticketKey)}
            className={cn(mobile && "size-11")}
          />
        }
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem
          render={<Link href={detailHref} prefetch={false} />}
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          <span>{t.list.viewDetail}</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {isArchived ? (
          <DropdownMenuItem onClick={onRestore}>
            <ArchiveRestore className="size-4" aria-hidden="true" />
            <span>{t.list.restoreAction}</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem variant="destructive" onClick={onArchive}>
            <Archive className="size-4" aria-hidden="true" />
            <span>{t.list.archiveAction}</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function EmptyTaskState({
  locale,
  isArchivedView,
  filtersActive,
  availableLabels,
  onClearFilters,
  onViewActive,
  onRequestCreate,
}: {
  locale: Locale
  isArchivedView: boolean
  filtersActive: boolean
  availableLabels: string[]
  onClearFilters: () => void
  onViewActive: () => void
  onRequestCreate?: () => void
}) {
  const t = getTasksMessages(locale)

  if (filtersActive) {
    return (
      <section className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-12 text-center">
        <div className="flex size-11 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
          <SearchX className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-foreground">
          {t.list.emptyFilteredTitle}
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
          {t.list.emptyFilteredDescription}
        </p>
        <div className="mt-5">
          <Button
            type="button"
            variant="outline"
            onClick={onClearFilters}
            className="min-h-11 px-4 md:min-h-9"
          >
            {t.list.emptyFilteredAction}
          </Button>
        </div>
      </section>
    )
  }

  if (isArchivedView) {
    return (
      <section className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-12 text-center">
        <div className="flex size-11 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
          <FolderOpen className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-foreground">
          {t.list.emptyArchivedTitle}
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
          {t.list.emptyArchivedDescription}
        </p>
        <div className="mt-5">
          <Button
            type="button"
            variant="outline"
            onClick={onViewActive}
            className="min-h-11 px-4 md:min-h-9"
          >
            {t.list.emptyArchivedAction}
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-12 text-center">
      <div className="flex size-11 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
        <ListTodo className="size-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-foreground">
        {t.list.emptyNoTicketsTitle}
      </h2>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
        {t.list.emptyNoTicketsDescription}
      </p>
      <div className="mt-5">
        {onRequestCreate ? (
          <Button
            type="button"
            variant="default"
            onClick={onRequestCreate}
            className="min-h-11 px-4 md:min-h-9"
          >
            {t.list.emptyNoTicketsAction}
          </Button>
        ) : (
          <TaskCreateDialog
            locale={locale}
            availableLabels={availableLabels}
          />
        )}
      </div>
    </section>
  )
}
